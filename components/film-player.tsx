'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import {
  enterContainerFullscreen,
  exitNativeFullscreen,
  lockLandscape,
  nativeFullscreenElement,
  unlockOrientation,
} from '@/lib/fullscreen';
import { chooseHlsEngine } from '@/lib/hls-engine';

export type FilmPlayerHandle = {
  halt: () => void;
};

type FilmPlayerProps = {
  sponsorCode: string;
  hlsUrl: string | null;
  playbackId: string | null;
  drmLicenseToken: string | null;
  lowFx: boolean;
  onNeedFreshToken?: () => void;
};

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = String(Math.floor(total / 60)).padStart(2, '0');
  const secs = String(total % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function SponsorWatermark({ sponsorCode }: { sponsorCode: string }) {
  return (
    <div className="absolute inset-0 z-10 pointer-events-none select-none flex flex-col justify-between p-4 sm:p-10 opacity-[0.065]">
      <div className="flex justify-between gap-2 font-mono text-[9px] sm:text-sm tracking-[0.2em] sm:tracking-[0.35em] text-[#F2F2F0] uppercase">
        <span>{sponsorCode}</span>
        <span>{sponsorCode}</span>
      </div>
      <div className="flex justify-center -rotate-6 font-mono text-xs sm:text-2xl tracking-[0.22em] sm:tracking-[0.45em] text-[#F2F2F0] uppercase text-center">
        <span>{sponsorCode} // CONFIDENTIAL</span>
      </div>
      <div className="flex justify-between gap-2 font-mono text-[9px] sm:text-sm tracking-[0.2em] sm:tracking-[0.35em] text-[#F2F2F0] uppercase">
        <span>{sponsorCode}</span>
        <span>{sponsorCode}</span>
      </div>
    </div>
  );
}

const FilmPlayer = forwardRef<FilmPlayerHandle, FilmPlayerProps>(function FilmPlayer(
  { sponsorCode, hlsUrl, playbackId, drmLicenseToken, lowFx, onNeedFreshToken },
  ref,
) {
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const resumeAt = useRef(0);
  const recoveries = useRef(0);
  const onNeedFreshTokenRef = useRef(onNeedFreshToken);
  onNeedFreshTokenRef.current = onNeedFreshToken;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentLabel, setCurrentLabel] = useState('00:00');
  const [durationLabel, setDurationLabel] = useState('--:--');
  const [streamError, setStreamError] = useState('');
  const [cssFullscreen, setCssFullscreen] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const cssFullscreenRef = useRef(false);
  const historyPushed = useRef(false);
  const isFullscreen = cssFullscreen || nativeFullscreen;

  const halt = () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
  };

  useImperativeHandle(ref, () => ({ halt }), []);

  useEffect(() => {
    cssFullscreenRef.current = cssFullscreen;
  }, [cssFullscreen]);

  useEffect(() => {
    const syncNative = () => {
      const shell = playerContainerRef.current;
      const active = nativeFullscreenElement(document);
      setNativeFullscreen(Boolean(shell && active === shell));
    };
    document.addEventListener('fullscreenchange', syncNative);
    document.addEventListener('webkitfullscreenchange', syncNative);
    return () => {
      document.removeEventListener('fullscreenchange', syncNative);
      document.removeEventListener('webkitfullscreenchange', syncNative);
    };
  }, []);

  useEffect(() => {
    if (!cssFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('tr-player-fullscreen');
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') leaveCssFullscreen();
    };
    const onPop = () => {
      if (!historyPushed.current && !cssFullscreenRef.current) return;
      historyPushed.current = false;
      setCssFullscreen(false);
      unlockOrientation();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('popstate', onPop);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove('tr-player-fullscreen');
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
    };
  }, [cssFullscreen]);

  const leaveCssFullscreen = () => {
    setCssFullscreen(false);
    unlockOrientation();
    if (historyPushed.current) {
      historyPushed.current = false;
      history.back();
    }
  };

  const enterCssFullscreen = () => {
    setCssFullscreen(true);
    if (!historyPushed.current) {
      history.pushState({ trPlayerFullscreen: true }, '');
      historyPushed.current = true;
    }
    void lockLandscape();
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !hlsUrl) return;
    let cancelled = false;
    let detachNative: (() => void) | null = null;
    let hls: { destroy: () => void; loadSource: (url: string) => void } | null = null;
    let nativeEncryptedHandler: ((event: MediaEncryptedEvent) => void) | null = null;
    let nativeReadyHandler: (() => void) | null = null;

    const seekBack = () => {
      if (resumeAt.current > 0 && Number.isFinite(video.duration)) {
        video.currentTime = Math.min(resumeAt.current, Math.max(0, video.duration - 0.25));
      }
    };

    const beginPlayback = async () => {
      try {
        await video.play();
        return;
      } catch {
        // Unmuted autoplay is blocked without a fresh user gesture. Muted play is allowed.
      }
      video.muted = true;
      setIsMuted(true);
      try {
        await video.play();
      } catch {
        video.muted = false;
        setIsMuted(false);
        setIsPlaying(false);
      }
    };

    const startNativePlayback = (drm: boolean) => {
      if (drm && (!playbackId || !drmLicenseToken)) {
        setStreamError('DRM PLAYBACK CONFIGURATION IS INCOMPLETE.');
        setIsPlaying(false);
        return;
      }

      if (drm && playbackId && drmLicenseToken) {
        const encodedId = encodeURIComponent(playbackId);
        const token = encodeURIComponent(drmLicenseToken);
        const certificateUrl = `https://license.mux.com/appcert/fairplay/${encodedId}?token=${token}`;
        const licenseUrl = `https://license.mux.com/license/fairplay/${encodedId}?token=${token}`;

        nativeEncryptedHandler = async (event) => {
          try {
            if (!event.initData) throw new Error('FairPlay initialization data is missing.');
            const access = await navigator.requestMediaKeySystemAccess('com.apple.fps', [{
              initDataTypes: [event.initDataType],
              videoCapabilities: [{ contentType: 'application/vnd.apple.mpegurl', robustness: '' }],
              distinctiveIdentifier: 'not-allowed',
              persistentState: 'not-allowed',
              sessionTypes: ['temporary'],
            }]);
            const keys = await access.createMediaKeys();
            const certificateResponse = await fetch(certificateUrl);
            if (!certificateResponse.ok) throw new Error('FairPlay certificate request failed.');
            await keys.setServerCertificate(new Uint8Array(await certificateResponse.arrayBuffer()));
            await video.setMediaKeys(keys);

            const session = keys.createSession();
            const challenge = await new Promise<ArrayBuffer>((resolve, reject) => {
              session.addEventListener('message', (messageEvent) => {
                resolve((messageEvent as MediaKeyMessageEvent).message);
              }, { once: true });
              void session.generateRequest(event.initDataType, event.initData!).catch(reject);
            });
            const licenseResponse = await fetch(licenseUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/octet-stream' },
              body: challenge,
            });
            if (!licenseResponse.ok) throw new Error('FairPlay license request failed.');
            await session.update(await licenseResponse.arrayBuffer());
            if (resumeAt.current > 0) seekBack();
            void beginPlayback();
          } catch {
            setStreamError('DRM LICENSE FAILED // TRY A SUPPORTED BROWSER.');
            setIsPlaying(false);
          }
        };
        video.addEventListener('encrypted', nativeEncryptedHandler);
      }

      nativeReadyHandler = () => {
        if (resumeAt.current > 0) seekBack();
        if (!drm) void beginPlayback();
      };
      const onError = () => {
        setStreamError(drm ? 'DRM SIGNAL LOST // STREAM REJECTED' : 'SIGNAL LOST // STREAM REJECTED');
        setIsPlaying(false);
      };
      detachNative = () => {
        if (nativeReadyHandler) video.removeEventListener('loadedmetadata', nativeReadyHandler);
        video.removeEventListener('error', onError);
      };
      video.addEventListener('loadedmetadata', nativeReadyHandler, { once: true });
      video.addEventListener('error', onError);
      video.src = hlsUrl;
    };

    const start = async () => {
      recoveries.current = 0;
      setStreamError('');
      const resume = resumeAt.current > 0;
      const drmEnabled = Boolean(drmLicenseToken);
      const { default: Hls } = await import('hls.js');
      if (cancelled) return;

      if (drmEnabled && !playbackId) {
        setStreamError('DRM PLAYBACK CONFIGURATION IS INCOMPLETE.');
        setIsPlaying(false);
        return;
      }

      const engine = chooseHlsEngine({
        hlsJsSupported: Hls.isSupported(),
        nativeHls: video.canPlayType('application/vnd.apple.mpegurl'),
      });

      if (engine === 'native') {
        startNativePlayback(drmEnabled);
        return;
      }

      if (engine === 'none') {
        setStreamError(drmEnabled
          ? 'DRM PLAYBACK REQUIRES A COMPATIBLE BROWSER.'
          : 'THIS BROWSER CANNOT PLAY HLS.');
        setIsPlaying(false);
        return;
      }

      const encodedId = playbackId ? encodeURIComponent(playbackId) : '';
      const token = drmLicenseToken ? encodeURIComponent(drmLicenseToken) : '';
      const drmSystems = drmEnabled && encodedId && token ? {
        'com.widevine.alpha': {
          licenseUrl: `https://license.mux.com/license/widevine/${encodedId}?token=${token}`,
        },
        'com.microsoft.playready': {
          licenseUrl: `https://license.mux.com/license/playready/${encodedId}?token=${token}`,
        },
        'com.apple.fps': {
          licenseUrl: `https://license.mux.com/license/fairplay/${encodedId}?token=${token}`,
          serverCertificateUrl: `https://license.mux.com/appcert/fairplay/${encodedId}?token=${token}`,
        },
      } : undefined;
      const player = new Hls({
        enableWorker: true,
        capLevelToPlayerSize: true,
        ...(drmSystems ? { emeEnabled: true, drmSystems } : {}),
      });
      if (cancelled) {
        player.destroy();
        return;
      }
      hls = player;
      player.attachMedia(video);
      player.on(Hls.Events.MANIFEST_PARSED, () => {
        if (resume) seekBack();
        void beginPlayback();
      });
      player.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          player.recoverMediaError();
          return;
        }
        if (recoveries.current < 2) {
          recoveries.current += 1;
          onNeedFreshTokenRef.current?.();
          return;
        }
        setStreamError(drmEnabled ? 'DRM SIGNAL LOST // STREAM REJECTED' : 'SIGNAL LOST // STREAM REJECTED');
        setIsPlaying(false);
      });
      player.loadSource(hlsUrl);
    };

    void start();
    return () => {
      cancelled = true;
      detachNative?.();
      hls?.destroy();
      if (nativeEncryptedHandler) video.removeEventListener('encrypted', nativeEncryptedHandler);
      if (nativeReadyHandler) video.removeEventListener('loadedmetadata', nativeReadyHandler);
      video.pause();
    };
  }, [drmLicenseToken, hlsUrl, playbackId]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => setIsPlaying(false));
    } else {
      video.pause();
    }
  };

  const handleFullscreen = async () => {
    const shell = playerContainerRef.current;
    if (!shell) return;
    if (nativeFullscreenElement(document)) {
      await exitNativeFullscreen(document);
      unlockOrientation();
      return;
    }
    if (cssFullscreenRef.current) {
      leaveCssFullscreen();
      return;
    }
    const mode = await enterContainerFullscreen(shell);
    if (mode === 'native') {
      void lockLandscape();
      return;
    }
    enterCssFullscreen();
  };

  if (!hlsUrl) {
    return (
      <div
        ref={playerContainerRef}
        data-fx={lowFx ? 'low' : 'full'}
        className={`player-shell relative w-full bg-[#0D0D0B] border border-[#C8102E]/60 shadow-2xl overflow-hidden ${
          cssFullscreen ? 'player-shell-css-fullscreen' : ''
        }`}
      >
        <div className="absolute top-0 left-0 right-0 z-20 flex items-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 bg-gradient-to-b from-black/90 to-transparent pointer-events-none">
          <span className="inline-block w-2 h-2 rounded-full bg-[#C8102E] shrink-0" />
          <span className="font-mono text-[9px] sm:text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#F2F2F0]/90 uppercase truncate">
            PRE-RELEASE MASTER // WORKPRINT
          </span>
        </div>
        <div className="player-stage relative w-full aspect-video flex items-center justify-center overflow-hidden bg-black">
          <SponsorWatermark sponsorCode={sponsorCode} />
          <div className="relative z-20 px-6 text-center">
            <p className="font-mono text-sm sm:text-base tracking-[0.28em] uppercase text-[#C8102E]">
              VIDEO NOT CONFIGURED
            </p>
            <p className="mt-3 font-mono text-[10px] sm:text-[11px] tracking-[0.18em] uppercase text-[#F2F2F0]/55">
              COUNTDOWN AND WATERMARK REMAIN ACTIVE
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={playerContainerRef}
      data-fx={lowFx ? 'low' : 'full'}
      className={`player-shell relative w-full bg-[#0D0D0B] border border-[#C8102E]/60 shadow-2xl overflow-hidden group ${
        cssFullscreen ? 'player-shell-css-fullscreen' : ''
      }`}
    >
      <div className="absolute top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 bg-gradient-to-b from-black/90 to-transparent pointer-events-none">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-[#C8102E] animate-pulse shrink-0" />
        </div>
      </div>

      <div
        onClick={togglePlay}
        className="player-stage relative w-full aspect-video cursor-pointer flex items-center justify-center overflow-hidden bg-black"
      >
        <video
          ref={videoRef}
          className="absolute inset-0 w-full h-full bg-black object-contain"
          playsInline
          webkit-playsinline="true"
          autoPlay
          muted={isMuted}
          controls={false}
          controlsList="nodownload noplaybackrate"
          disablePictureInPicture
          disableRemotePlayback
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={(event) => {
            const video = event.currentTarget;
            resumeAt.current = video.currentTime;
            const duration = video.duration;
            setCurrentLabel(formatClock(video.currentTime));
            if (Number.isFinite(duration) && duration > 0) {
              setDurationLabel(formatClock(duration));
              setProgress((video.currentTime / duration) * 100);
            }
          }}
          onLoadedMetadata={(event) => {
            const duration = event.currentTarget.duration;
            if (Number.isFinite(duration)) setDurationLabel(formatClock(duration));
          }}
        />

        <SponsorWatermark sponsorCode={sponsorCode} />

        {streamError && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 px-6">
            <p className="font-mono text-xs sm:text-sm tracking-[0.22em] uppercase text-[#C8102E] text-center">
              {streamError}
            </p>
          </div>
        )}

        {!isPlaying && !streamError && (
          <div className="absolute inset-0 z-20 bg-black/65 flex flex-col items-center justify-center backdrop-blur-[2px]">
            <div className="w-16 h-16 sm:w-20 sm:h-20 border-2 border-[#C8102E] bg-[#181816] flex items-center justify-center text-[#C8102E] hover:bg-[#C8102E] hover:text-[#181816] transition-colors">
              <Play className="w-8 h-8 fill-current ml-1" />
            </div>
            <span className="mt-3 font-mono text-xs tracking-[0.25em] text-[#F2F2F0] uppercase">
              SCREENING PAUSED // TAP TO RESUME
            </span>
          </div>
        )}
      </div>

      <div className="relative z-20 bg-[#11110F] border-t border-[#C8102E]/40 px-4 py-3">
        <div
          onClick={(event) => {
            const video = videoRef.current;
            if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
            video.currentTime = ratio * video.duration;
            resumeAt.current = video.currentTime;
            setProgress(ratio * 100);
          }}
          className="w-full h-11 cursor-pointer mb-1 relative touch-manipulation"
        >
          <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 bg-[#262623]">
            <div className="h-full bg-[#C8102E] transition-all duration-150" style={{ width: `${progress}%` }} />
          </div>
          <div
            className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-[#F2F2F0] border border-[#C8102E]"
            style={{ left: `calc(${progress}% - 6px)` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={togglePlay}
              className="flex items-center gap-2 text-xs font-mono tracking-widest uppercase text-[#F2F2F0] hover:text-[#C8102E] transition-colors min-h-11 min-w-11 px-1 touch-manipulation"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !isMuted;
                setIsMuted(next);
                if (videoRef.current) videoRef.current.muted = next;
              }}
              className="flex items-center gap-1.5 text-xs font-mono tracking-widest uppercase text-[#F2F2F0]/80 hover:text-[#C8102E] transition-colors min-h-11 min-w-11 px-1 touch-manipulation"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-[#C8102E]" /> : <Volume2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{isMuted ? 'MUTED' : 'MONO SCORE'}</span>
            </button>

            <span className="font-mono text-xs text-[#C8102E] tracking-wider">
              {currentLabel} <span className="text-[#F2F2F0]/40">/ {durationLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleFullscreen}
              className="flex items-center gap-1.5 text-xs font-mono tracking-widest uppercase text-[#F2F2F0] hover:text-[#C8102E] transition-colors min-h-11 px-2 touch-manipulation"
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              <Maximize2 className="w-4 h-4" />
              <span>{isFullscreen ? 'EXIT' : 'FULLSCREEN'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

export default FilmPlayer;
