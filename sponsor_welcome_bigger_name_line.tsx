import React, { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  Ban,
  CheckCircle2,
  Activity,
  Smartphone,
  Monitor,
  Copy,
  Check,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Lock,
  Unlock,
  ShieldAlert,
  ArrowRight,
  Moon,
  Sun,
  FileText,
  Calendar,
  RotateCcw,
  Eye,
  Search,
  Terminal
} from 'lucide-react';

/**
 * TESTING ROOM: A Short Film (Written & Directed by Kael Ang)
 * Sponsor Pre-Access Screening Portal
 * Production Stack: Vercel (Hosting + Edge/API Routes) + Supabase (PostgreSQL + RLS)
 *
 * Key Privacy Convention:
 * - Format: TR-[4-CHAR CROCKFORD BASE32]-[4-CHAR CROCKFORD BASE32]
 * - Non-sequential, zero PII embedded in key, no ambiguous chars (0/O, 1/I/L excluded)
 */

const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000; // 120 hours in milliseconds

type SponsorStatus = 'UNUSED' | 'ACTIVE' | 'EXPIRED';

type SponsorRecord = {
  code: string;
  sponsorName: string;
  status: SponsorStatus;
  remainingMs: number;
  expiresAt: number | null;
  activatedAt: string | null;
  views: number;
  lastDevice: string;
  revoked: boolean;
};

type ViewState = 'GATEKEEPER' | 'SCREENING' | 'EXPIRED' | 'REVOKED' | 'ADMIN';

type ActiveSession = {
  code: string;
  sponsorName: string;
  expiresAt: number;
  expiredTimestamp: string | null;
};

type ConfirmAction = {
  code: string;
  sponsorName: string;
  action: 'RESTORE' | 'KILL';
};

// Single-Step Hidden Admin Key (In production, validate server-side against process.env.ADMIN_MASTER_KEY)
const ADMIN_GATE_KEY = 'TR-ADM-88X4-Q9L2';

// Fixed Registry of Non-Sequential High-Entropy Sponsor Keys (Mirrors Supabase `sponsor_keys` table)
const INITIAL_SPONSOR_REGISTRY: SponsorRecord[] = [
  {
    code: 'TR-9K4M-X7P2',
    sponsorName: 'AURELIA VANCE',
    status: 'UNUSED',
    remainingMs: FIVE_DAYS_MS,
    expiresAt: null,
    activatedAt: null,
    views: 0,
    lastDevice: '—',
    revoked: false
  },
  {
    code: 'TR-4H8N-W2C9',
    sponsorName: 'MARCUS THORNE',
    status: 'ACTIVE',
    remainingMs: ((2 * 24 + 14) * 3600 + 22 * 60 + 10) * 1000,
    expiresAt: Date.now() + ((2 * 24 + 14) * 3600 + 22 * 60 + 10) * 1000,
    activatedAt: 'DEC 11, 2026 // 13:12 UTC',
    views: 2,
    lastDevice: 'MACOS // SAFARI',
    revoked: false
  },
  {
    code: 'TR-7V3R-M6D5',
    sponsorName: 'ELENA ROSTOVA',
    status: 'UNUSED',
    remainingMs: FIVE_DAYS_MS,
    expiresAt: null,
    activatedAt: null,
    views: 0,
    lastDevice: '—',
    revoked: false
  },
  {
    code: 'TR-2P9J-L5F8',
    sponsorName: 'JULIAN MERCER',
    status: 'UNUSED',
    remainingMs: FIVE_DAYS_MS,
    expiresAt: null,
    activatedAt: null,
    views: 0,
    lastDevice: '—',
    revoked: false
  },
  {
    code: 'TR-6B1Q-Z8T4',
    sponsorName: 'VICTOR KAEL',
    status: 'EXPIRED',
    remainingMs: 0,
    expiresAt: Date.now() - 3600000,
    activatedAt: 'DEC 06, 2026 // 21:45 UTC',
    views: 4,
    lastDevice: 'WIN11 // CHROME',
    revoked: false
  }
];

const ADMIN_FILTERS: Array<'ALL' | SponsorStatus | 'REVOKED'> = [
  'ALL',
  'ACTIVE',
  'UNUSED',
  'EXPIRED',
  'REVOKED'
];

const DEMO_STATES: Array<{ id: ViewState; label: string }> = [
  { id: 'GATEKEEPER', label: 'GATE' },
  { id: 'SCREENING', label: '5D' },
  { id: 'EXPIRED', label: 'END' },
  { id: 'REVOKED', label: 'KILL' },
  { id: 'ADMIN', label: 'ADM' }
];

// Interactive Experimental Arthouse Film Player (16:9 Canvas Simulation + Custom Controls)
const ExperimentalFilmPlayer = ({ sponsorCode, lowFx }: { sponsorCode: string; lowFx: boolean }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(14); // 0 to 100% of 5:00 runtime
  const [subliminalWord, setSubliminalWord] = useState('OBSERVE');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const playerContainerRef = useRef<HTMLDivElement>(null);

  const testSequenceWords = [
    'OBSERVE',
    'RESPOND',
    'PERCEPTION',
    'MEMORY',
    'FEAR',
    'BIAS',
    'SUBJECT',
    'WHO TAUGHT YOU TO SEE?'
  ];

  // Cycle subliminal image-association test cards while playing
  useEffect(() => {
    if (!isPlaying) return;
    const wordTimer = setInterval(() => {
      setActiveSlideIndex((prev) => {
        const next = (prev + 1) % testSequenceWords.length;
        setSubliminalWord(testSequenceWords[next]);
        return next;
      });
    }, 3200);

    const progressTimer = setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 0 : prev + 0.15));
    }, 450);

    return () => {
      clearInterval(wordTimer);
      clearInterval(progressTimer);
    };
  }, [isPlaying]);

  // Procedural 35mm Black & White Projector Grain & Rorschach / Optical Illusion Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animationFrameId: number;
    let frameCount = 0;

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      if (parent) {
        canvas.width = parent.clientWidth;
        canvas.height = parent.clientHeight;
      }
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const render = () => {
      frameCount++;
      const w = canvas.width;
      const h = canvas.height;

      // Deep monochrome base with slight projector flicker
      const flicker = isPlaying && !lowFx ? Math.random() * 10 : 0;
      ctx.fillStyle = `rgb(${14 + flicker}, ${14 + flicker}, ${13 + flicker})`;
      ctx.fillRect(0, 0, w, h);

      // Clinical corridor perspective lines
      ctx.strokeStyle = 'rgba(242, 242, 240, 0.12)';
      ctx.lineWidth = 1;
      const cx = w / 2;
      const cy = h / 2;
      const boxW = w * 0.34;
      const boxH = h * 0.38;

      ctx.strokeRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(cx - boxW / 2, cy - boxH / 2);
      ctx.moveTo(w, 0);
      ctx.lineTo(cx + boxW / 2, cy - boxH / 2);
      ctx.moveTo(0, h);
      ctx.lineTo(cx - boxW / 2, cy + boxH / 2);
      ctx.moveTo(w, h);
      ctx.lineTo(cx + boxW / 2, cy + boxH / 2);
      ctx.stroke();

      // Symmetrical Rorschach / Psychological Test Inkblot Pulse
      const pulse = isPlaying && !lowFx ? Math.sin(frameCount * 0.04) * 14 : 0;
      ctx.save();
      ctx.translate(cx, cy);

      for (let i = 0; i < 6; i++) {
        const radius = 26 + i * 11 + pulse * (i % 2 === 0 ? 0.5 : -0.4);
        const offsetX = Math.sin(activeSlideIndex + i * 1.4) * 32;
        const offsetY = Math.cos(activeSlideIndex * 0.8 + i) * 22;

        ctx.fillStyle =
          i % 2 === 0
            ? 'rgba(242, 242, 240, 0.85)'
            : 'rgba(24, 24, 22, 0.9)';

        // Left lobe
        ctx.beginPath();
        ctx.arc(-offsetX, offsetY, Math.max(6, radius * 0.55), 0, Math.PI * 2);
        ctx.fill();

        // Mirrored right lobe
        ctx.beginPath();
        ctx.arc(offsetX, offsetY, Math.max(6, radius * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }

      // Brief subliminal crimson flash every ~140 frames (disabled in Low FX mode)
      if (isPlaying && !lowFx && frameCount % 140 < 4) {
        ctx.fillStyle = 'rgba(200, 16, 46, 0.22)';
        ctx.fillRect(-cx, -cy, w, h);
      }

      ctx.restore();

      // Analog 35mm film grain speckles & vertical scratches (disabled in Low FX mode)
      if (isPlaying && !lowFx) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        for (let i = 0; i < 95; i++) {
          const gx = Math.random() * w;
          const gy = Math.random() * h;
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }

        if (Math.random() > 0.72) {
          const scratchX = Math.random() * w;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
          ctx.beginPath();
          ctx.moveTo(scratchX, 0);
          ctx.lineTo(scratchX + (Math.random() - 0.5) * 4, h);
          ctx.stroke();
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [isPlaying, activeSlideIndex, lowFx]);

  const formatFilmTime = (pct: number) => {
    const totalSeconds = Math.floor((pct / 100) * 300); // 5-minute short film (300s)
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const secs = String(totalSeconds % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const handleFullscreen = () => {
    if (!playerContainerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      playerContainerRef.current.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div
      ref={playerContainerRef}
      className="relative w-full bg-[#0D0D0B] border border-[#C8102E]/60 shadow-2xl overflow-hidden group"
    >
      {/* Top Watermark Bar inside Player */}
      <div className="absolute top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 bg-gradient-to-b from-black/90 to-transparent pointer-events-none">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-[#C8102E] animate-pulse shrink-0" />
          <span className="font-mono text-[9px] sm:text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#F2F2F0]/90 uppercase truncate">
            PRE-RELEASE MASTER // WORKPRINT
          </span>
        </div>
      </div>

      {/* 16:9 Screening Viewport */}
      <div
        onClick={() => setIsPlaying(!isPlaying)}
        className="relative w-full aspect-video cursor-pointer flex items-center justify-center overflow-hidden"
      >
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

        {/* Subtle Low-Opacity Watermark Overlay Along the Video */}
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

        {/* Center Clinical Test Prompt Overlay */}
        <div className="relative z-10 text-center px-4 sm:px-6 pointer-events-none select-none max-w-full">
          <p className="font-mono text-[9px] sm:text-xs tracking-[0.18em] sm:tracking-[0.35em] text-[#F2F2F0]/60 uppercase mb-1.5 sm:mb-2">
            STIMULUS 0{activeSlideIndex + 1} / 08 — STATE FIRST WORD
          </p>
          <h3 className="text-xl sm:text-5xl md:text-6xl font-black tracking-tighter text-[#C8102E] uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] break-words">
            {subliminalWord}
          </h3>
        </div>

        {/* Center Play Overlay when Paused */}
        {!isPlaying && (
          <div className="absolute inset-0 z-20 bg-black/65 flex flex-col items-center justify-center backdrop-blur-[2px]">
            <div className="w-16 h-16 sm:w-20 sm:h-20 border-2 border-[#C8102E] bg-[#181816] flex items-center justify-center text-[#C8102E] hover:bg-[#C8102E] hover:text-[#181816] transition-colors">
              <Play className="w-8 h-8 fill-current ml-1" />
            </div>
            <span className="mt-3 font-mono text-xs tracking-[0.25em] text-[#F2F2F0] uppercase">
              SCREENING PAUSED // CLICK TO RESUME
            </span>
          </div>
        )}
      </div>

      {/* Bottom Screening Controls */}
      <div className="relative z-20 bg-[#11110F] border-t border-[#C8102E]/40 px-4 py-3">
        {/* Scrubber Bar */}
        <div
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const clickX = e.clientX - rect.left;
            setProgress(Math.max(0, Math.min(100, (clickX / rect.width) * 100)));
          }}
          className="w-full h-2 bg-[#262623] cursor-pointer mb-3 relative group/bar"
        >
          <div
            className="h-full bg-[#C8102E] transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-[#F2F2F0] border border-[#C8102E]"
            style={{ left: `calc(${progress}% - 6px)` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              className="flex items-center gap-2 text-xs font-mono tracking-widest uppercase text-[#F2F2F0] hover:text-[#C8102E] transition-colors py-1"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMuted(!isMuted)}
              className="flex items-center gap-1.5 text-xs font-mono tracking-widest uppercase text-[#F2F2F0]/80 hover:text-[#C8102E] transition-colors py-1"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-[#C8102E]" /> : <Volume2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{isMuted ? 'MUTED' : 'MONO SCORE'}</span>
            </button>

            <span className="font-mono text-xs text-[#C8102E] tracking-wider">
              {formatFilmTime(progress)} <span className="text-[#F2F2F0]/40">/ 05:00</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden md:inline-block font-mono text-[10px] tracking-[0.2em] text-[#F2F2F0]/50 uppercase">
              MUX / CLOUDFLARE HLS STREAM READY
            </span>
            <button
              type="button"
              onClick={handleFullscreen}
              className="flex items-center gap-1.5 text-xs font-mono tracking-widest uppercase text-[#F2F2F0] hover:text-[#C8102E] transition-colors py-1"
              title="Toggle Fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
              <span className="hidden sm:inline">FULLSCREEN</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  // Application View State: 'GATEKEEPER' | 'SCREENING' | 'EXPIRED' | 'ADMIN'
  const [viewState, setViewState] = useState<ViewState>('GATEKEEPER');
  const [codeInput, setCodeInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [lightsOff, setLightsOff] = useState(false);
  const [lowFx, setLowFx] = useState(false);
  const [isErrorGlitching, setIsErrorGlitching] = useState(false);
  const [isEnteringChamber, setIsEnteringChamber] = useState(false);

  // Sponsor Registry State (Tracks live activation, countdowns, and anti-piracy revocation)
  const [sponsorRegistry, setSponsorRegistry] = useState<SponsorRecord[]>(INITIAL_SPONSOR_REGISTRY);
  const [welcomeSponsor, setWelcomeSponsor] = useState<{
    sponsorName: string;
    code: string;
    isFirstActivation: boolean;
  } | null>(null);

  // Admin Filter & Search State
  const [adminSearch, setAdminSearch] = useState('');
  const [adminFilter, setAdminFilter] = useState<'ALL' | SponsorStatus | 'REVOKED'>('ALL');
  const [nowTick, setNowTick] = useState(Date.now());
  const [confirmActionModal, setConfirmActionModal] = useState<ConfirmAction | null>(null);
  const [phonePreview, setPhonePreview] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  // Disable right-click context menu globally across the portal
  useEffect(() => {
    const handleContextMenu = (e: globalThis.MouseEvent) => {
      e.preventDefault();
    };
    document.addEventListener('contextmenu', handleContextMenu);
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, []);

  // Global 1-second clock tick for live admin countdowns
  useEffect(() => {
    if (viewState !== 'ADMIN') return;
    const ticker = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(ticker);
  }, [viewState]);

  // Active Sponsor Session Data
  const [activeSession, setActiveSession] = useState<ActiveSession>({
    code: 'TR-9K4M-X7P2',
    sponsorName: 'AURELIA VANCE',
    expiresAt: Date.now() + FIVE_DAYS_MS,
    expiredTimestamp: null
  });

  // Live Countdown Tick State
  const [remainingMs, setRemainingMs] = useState(FIVE_DAYS_MS);

  // Screening Room Dossier Tab State
  const [activeTab, setActiveTab] = useState('statement');

  // Countdown Effect when in Screening View
  useEffect(() => {
    if (viewState !== 'SCREENING') return;

    const updateTimer = () => {
      const diff = activeSession.expiresAt - Date.now();
      if (diff <= 0) {
        setRemainingMs(0);
        const expiredTimeStr = new Date().toUTCString().toUpperCase();
        setActiveSession((prev) => ({
          ...prev,
          expiredTimestamp: expiredTimeStr
        }));
        setSponsorRegistry((prev) =>
          prev.map((item) =>
            item.code === activeSession.code
              ? { ...item, status: 'EXPIRED', remainingMs: 0 }
              : item
          )
        );
        setLightsOff(false);
        setViewState('EXPIRED');
      } else {
        setRemainingMs(diff);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [viewState, activeSession.expiresAt, activeSession.code]);

  // Format milliseconds into DD : HH : MM : SS
  const formatCountdown = (ms: number) => {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const days = String(Math.floor(totalSeconds / 86400)).padStart(2, '0');
    const hours = String(Math.floor((totalSeconds % 86400) / 3600)).padStart(2, '0');
    const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return { days, hours, minutes, seconds };
  };

  // Validate and activate sponsor code
  const triggerRejectionGlitch = (msg: string) => {
    setErrorMessage(msg);
    setIsErrorGlitching(false);
    requestAnimationFrame(() => {
      setIsErrorGlitching(true);
    });
    setTimeout(() => {
      setIsErrorGlitching(false);
    }, 650);
  };

  const handleCodeSubmit = (e: FormEvent<HTMLFormElement>, overrideCode: string | null = null) => {
    if (e) e.preventDefault();
    const rawCode = (overrideCode !== null ? overrideCode : codeInput).trim().toUpperCase();

    if (!rawCode) {
      triggerRejectionGlitch('KEY REQUIRED.');
      return;
    }
    // Simulate brief clinical verification handshake (Vercel API -> Supabase lookup)
    setIsVerifying(true);
    setTimeout(() => {
      setIsVerifying(false);

      // 1. Direct Single-Step Hidden Admin Clearance
      if (rawCode === ADMIN_GATE_KEY) {
        setIsEnteringChamber(true);
        setTimeout(() => {
          setIsEnteringChamber(false);
          setCodeInput('');
          setViewState('ADMIN');
        }, 380);
        return;
      }

      // 2. Lookup Fixed Sponsor Registry
      const sponsorRecord = sponsorRegistry.find((s) => s.code === rawCode);

      if (!sponsorRecord) {
        triggerRejectionGlitch('ACCESS DENIED // INVALID KEY.');
        return;
      }

      if (sponsorRecord.revoked) {
        setIsEnteringChamber(true);
        setTimeout(() => {
          setIsEnteringChamber(false);
          setActiveSession({
            code: sponsorRecord.code,
            sponsorName: sponsorRecord.sponsorName,
            expiresAt: Date.now(),
            expiredTimestamp: 'TERMINATED BY DIRECTORATE'
          });
          setViewState('REVOKED');
        }, 420);
        return;
      }

      if (
        sponsorRecord.status === 'EXPIRED' ||
        (sponsorRecord.expiresAt && sponsorRecord.expiresAt <= Date.now())
      ) {
        setIsEnteringChamber(true);
        setTimeout(() => {
          setIsEnteringChamber(false);
          setActiveSession({
            code: sponsorRecord.code,
            sponsorName: sponsorRecord.sponsorName,
            expiresAt: Date.now(),
            expiredTimestamp: 'WINDOW CONCLUDED'
          });
          setViewState('EXPIRED');
        }, 420);
        return;
      }

      // Activate UNUSED key (starts 5-day timer) or resume ACTIVE key
      const now = Date.now();
      const targetExpiry =
        sponsorRecord.status === 'UNUSED'
          ? now + FIVE_DAYS_MS
          : sponsorRecord.expiresAt || now + sponsorRecord.remainingMs;

      const updatedRemaining = Math.max(0, targetExpiry - now);

      setSponsorRegistry((prev) =>
        prev.map((item) =>
          item.code === sponsorRecord.code
            ? {
                ...item,
                status: 'ACTIVE',
                expiresAt: targetExpiry,
                remainingMs: updatedRemaining,
                activatedAt:
                  item.activatedAt ||
                  new Date(now).toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
                views: item.views + 1,
                lastDevice: 'CURRENT SESSION // WEB CLIENT'
              }
            : item
        )
      );

      // Show Clinical Green Sponsor Welcome Banner before transitioning into Screening Room
      setWelcomeSponsor({
        sponsorName: sponsorRecord.sponsorName,
        code: sponsorRecord.code,
        isFirstActivation: sponsorRecord.status === 'UNUSED'
      });

      setTimeout(() => {
        setIsEnteringChamber(true);
        setTimeout(() => {
          setIsEnteringChamber(false);
          setWelcomeSponsor(null);
          setActiveSession({
            code: sponsorRecord.code,
            sponsorName: sponsorRecord.sponsorName,
            expiresAt: targetExpiry,
            expiredTimestamp: null
          });
          setRemainingMs(updatedRemaining);
          setViewState('SCREENING');
        }, 420);
      }, 2200);
    }, 500);
  };

  const requestSponsorRevokeToggle = (sponsor: SponsorRecord) => {
    setConfirmActionModal({
      code: sponsor.code,
      sponsorName: sponsor.sponsorName,
      action: sponsor.revoked ? 'RESTORE' : 'KILL'
    });
  };

  const executeConfirmedRevokeToggle = () => {
    if (!confirmActionModal) return;
    const now = Date.now();
    setSponsorRegistry((prev) =>
      prev.map((item) => {
        if (item.code !== confirmActionModal.code) return item;

        if (confirmActionModal.action === 'KILL') {
          // Freeze/pause remaining time while terminated so time does not tick away
          const currentRemaining =
            item.status === 'ACTIVE' && item.expiresAt
              ? Math.max(0, item.expiresAt - now)
              : item.remainingMs;
          const isNowExpired = currentRemaining <= 0;

          return {
            ...item,
            revoked: !isNowExpired,
            status: isNowExpired ? 'EXPIRED' : item.status,
            remainingMs: currentRemaining,
            expiresAt: null
          };
        } else {
          // Restore access: resume countdown from paused remainingMs (or expire immediately if 0)
          if (item.remainingMs <= 0) {
            return {
              ...item,
              revoked: false,
              status: 'EXPIRED',
              remainingMs: 0,
              expiresAt: null
            };
          }

          const resumedExpiry =
            item.status === 'UNUSED' ? now + FIVE_DAYS_MS : now + item.remainingMs;

          return {
            ...item,
            revoked: false,
            status: 'ACTIVE',
            remainingMs: resumedExpiry - now,
            expiresAt: resumedExpiry
          };
        }
      })
    );
    setConfirmActionModal(null);
  };

  const handleLockSession = () => {
    setLightsOff(false);
    setWelcomeSponsor(null);
    setViewState('GATEKEEPER');
    setCodeInput('');
    setErrorMessage('');
  };

  const handleCopyWatermarkId = (code: string) => {
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 1800);

    try {
      const textarea = document.createElement('textarea');
      textarea.value = code;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    } catch {
      // Fallback visual confirmation still shown via copiedCode state
    }
  };

  // Quick State Switcher Handler (for previewing all states easily)
  const switchDemoState = (targetState: ViewState) => {
    setLightsOff(false);
    setWelcomeSponsor(null);
    if (targetState === 'GATEKEEPER') {
      setViewState('GATEKEEPER');
      setErrorMessage('');
    } else if (targetState === 'SCREENING') {
      const targetExpiry = Date.now() + FIVE_DAYS_MS - 1000;
      setActiveSession({
        code: 'TR-9K4M-X7P2',
        sponsorName: 'AURELIA VANCE',
        expiresAt: targetExpiry,
        expiredTimestamp: null
      });
      setRemainingMs(FIVE_DAYS_MS - 1000);
      setViewState('SCREENING');
    } else if (targetState === 'EXPIRED') {
      setActiveSession({
        code: 'TR-6B1Q-Z8T4',
        sponsorName: 'VICTOR KAEL',
        expiresAt: Date.now(),
        expiredTimestamp: 'DEC 11, 2026 — 21:45:00 UTC'
      });
      setViewState('EXPIRED');
    } else if (targetState === 'REVOKED') {
      setActiveSession({
        code: 'TR-4H8N-W2C9',
        sponsorName: 'MARCUS THORNE',
        expiresAt: Date.now(),
        expiredTimestamp: 'SECURITY OVERRIDE // KEY REVOKED'
      });
      setViewState('REVOKED');
    } else if (targetState === 'ADMIN') {
      setViewState('ADMIN');
    }
  };

  const { days, hours, minutes, seconds } = formatCountdown(remainingMs);
  const isTheaterDimmed = viewState === 'SCREENING' && lightsOff;

  // Filtered sponsor rows for Admin Anti-Piracy Registry
  const filteredSponsors = sponsorRegistry.filter((item) => {
    const matchesSearch =
      item.sponsorName.toLowerCase().includes(adminSearch.toLowerCase()) ||
      item.code.toLowerCase().includes(adminSearch.toLowerCase());
    if (!matchesSearch) return false;
    if (adminFilter === 'ALL') return true;
    if (adminFilter === 'REVOKED') return item.revoked;
    return item.status === adminFilter;
  });

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`min-h-screen transition-colors duration-500 ${
        phonePreview ? 'bg-[#090908] flex items-center justify-center sm:py-6' : ''
      } text-[#C8102E] font-sans selection:bg-[#C8102E] selection:text-[#181816] relative overflow-x-hidden flex flex-col select-none`}
    >
      <div
        className={`transition-all duration-300 flex flex-col relative overflow-x-hidden ${
          phonePreview
            ? 'w-full max-w-[395px] min-h-[844px] max-h-[92vh] overflow-y-auto border-2 border-[#C8102E]/70 shadow-[0_0_80px_rgba(200,16,46,0.25)]'
            : 'min-h-screen w-full flex-1'
        } ${isTheaterDimmed ? 'bg-[#050504]' : 'bg-[#181816]'} ${
          !lowFx && isErrorGlitching ? 'tr-screen-shake tr-error-flash' : ''
        } ${!lowFx && isEnteringChamber ? 'tr-chamber-flash' : ''}`}
      >
      {/* Custom Keyframes for CRT Static, Glitch Text, Screen Shake & Enter Button Sweep */}
      <style>{`
        @keyframes trScreenShake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          12% { transform: translate3d(-10px, 3px, 0) skewX(-1.5deg); }
          25% { transform: translate3d(9px, -4px, 0) skewX(1.5deg); }
          38% { transform: translate3d(-8px, -2px, 0) skewX(-1deg); }
          50% { transform: translate3d(7px, 4px, 0) skewX(1deg); }
          63% { transform: translate3d(-5px, -3px, 0); }
          75% { transform: translate3d(4px, 2px, 0); }
          88% { transform: translate3d(-2px, -1px, 0); }
        }

        @keyframes trStaticShift {
          0% { background-position: 0 0, 0 0; }
          20% { background-position: -35px 18px, 12px -24px; }
          40% { background-position: 28px -32px, -18px 15px; }
          60% { background-position: -22px -14px, 25px 30px; }
          80% { background-position: 32px 22px, -14px -28px; }
          100% { background-position: 0 0, 0 0; }
        }

        @keyframes trScanlineScroll {
          0% { transform: translateY(-100%); }
          100% { transform: translateY(100vh); }
        }

        @keyframes trSubtleGlitch {
          0%, 92%, 100% {
            text-shadow: 0 0 0 transparent;
            transform: translate(0, 0);
          }
          93% {
            text-shadow: -2px 0 #F2F2F0, 2px 0 #8a081d;
            transform: translate(1.5px, 0);
          }
          95% {
            text-shadow: 2px 0 #F2F2F0, -2px 0 #8a081d;
            transform: translate(-1.5px, 0);
          }
          97% {
            text-shadow: -1px 0 #F2F2F0, 1px 0 #8a081d;
            transform: translate(0.5px, 0);
          }
        }

        @keyframes trEnterSweep {
          0% { transform: translateX(-120%) skewX(-20deg); }
          100% { transform: translateX(240%) skewX(-20deg); }
        }

        @keyframes trChamberFlash {
          0% { filter: brightness(1) contrast(1); }
          35% { filter: brightness(2.2) contrast(1.6) invert(0.08); }
          70% { filter: brightness(0.4) contrast(1.4); }
          100% { filter: brightness(1) contrast(1); }
        }

        .tr-screen-shake {
          animation: trScreenShake 0.48s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }

        .tr-chamber-flash {
          animation: trChamberFlash 0.42s ease-out both;
        }

        .tr-static-noise {
          background-image:
            repeating-radial-gradient(circle at 25% 35%, rgba(242, 242, 240, 0.14) 0, rgba(242, 242, 240, 0.14) 1px, transparent 1px, transparent 3px),
            repeating-linear-gradient(0deg, rgba(242, 242, 240, 0.06) 0px, rgba(242, 242, 240, 0.06) 1px, transparent 1px, transparent 3px);
          background-size: 90px 90px, 100% 4px;
          animation: trStaticShift 0.22s steps(2) infinite;
        }

        .tr-scanline-beam {
          animation: trScanlineScroll 7s linear infinite;
        }

        .tr-title-glitch {
          animation: trSubtleGlitch 6.5s infinite;
        }

        .tr-enter-btn {
          position: relative;
          overflow: hidden;
        }

        .tr-enter-btn::after {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 45%;
          height: 100%;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(242, 242, 240, 0.45),
            transparent
          );
          transform: translateX(-140%) skewX(-20deg);
          pointer-events: none;
        }

        .tr-enter-btn:hover::after {
          animation: trEnterSweep 0.75s ease-out;
        }

        @keyframes trEyeBlink {
          0%, 44%, 48%, 92%, 96%, 100% { transform: scaleY(1); }
          46%, 94% { transform: scaleY(0.08); }
        }

        .tr-eye-blink {
          display: inline-flex;
          transform-origin: center;
          animation: trEyeBlink 5.4s infinite ease-in-out;
        }
      `}</style>

      {/* Ambient CRT Static Noise & Rolling Analog Scanline Overlay (Hidden in Low FX Mode) */}
      {!lowFx && (
        <>
          <div
            className={`fixed inset-0 pointer-events-none z-40 tr-static-noise transition-opacity duration-200 ${
              isErrorGlitching
                ? 'opacity-45'
                : isTheaterDimmed
                ? 'opacity-[0.04]'
                : 'opacity-[0.12]'
            }`}
          />
          {!isTheaterDimmed && (
            <div className="fixed inset-x-0 top-0 h-24 pointer-events-none z-40 bg-gradient-to-b from-transparent via-[#F2F2F0]/[0.03] to-transparent tr-scanline-beam" />
          )}
        </>
      )}

      {/* Crimson Static Surge Flash when Wrong / Empty Key is Entered */}
      {!lowFx && isErrorGlitching && (
        <div className="fixed inset-0 pointer-events-none z-50 bg-[#C8102E]/20 mix-blend-screen animate-pulse" />
      )}

      {/* Subtle Clinical Facility Grid, Film Grain & Vignette Atmosphere (Simplified in Low FX Mode) */}
      {!isTheaterDimmed && !lowFx && (
        <>
          <div
            className="fixed inset-0 pointer-events-none z-0 opacity-[0.035]"
            style={{
              backgroundImage:
                'linear-gradient(to right, #F2F2F0 1px, transparent 1px), linear-gradient(to bottom, #F2F2F0 1px, transparent 1px)',
              backgroundSize: '56px 56px'
            }}
          />
          <div
            className="fixed inset-0 pointer-events-none z-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 35%, rgba(8, 8, 7, 0.88) 100%)'
            }}
          />
        </>
      )}

      {/* MINIMAL CRYPTIC HEADER BAR (Accessible across all views) */}
      {!isTheaterDimmed && (
        <header className="relative z-20 border-b border-[#C8102E]/20 bg-[#181816]/90">
          <div className="max-w-7xl mx-auto px-3.5 sm:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${
                  viewState === 'ADMIN' ? 'bg-[#22C55E]' : 'bg-[#C8102E]'
                }`}
              />
              <span
                className={`font-mono ${
                  phonePreview ? 'text-[9px] tracking-[0.12em]' : 'text-[9px] sm:text-[11px] tracking-[0.12em] sm:tracking-[0.28em]'
                } uppercase text-[#C8102E]/90 truncate`}
              >
                {viewState === 'ADMIN'
                  ? 'DIRECTOR OVERSIGHT // LEDGER'
                  : 'ROOM 01 // PRE-RELEASE'}
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {!phonePreview && (
                <span className="hidden sm:inline-block font-mono text-[11px] tracking-[0.25em] uppercase text-[#F2F2F0]/45">
                  {viewState === 'GATEKEEPER' && 'OBSERVATION LOCKED'}
                  {viewState === 'SCREENING' && 'WINDOW ACTIVE // 120H'}
                  {viewState === 'EXPIRED' && 'SESSION TERMINATED'}
                  {viewState === 'REVOKED' && 'SECURITY OVERRIDE // REVOKED'}
                </span>
              )}

              {/* Global Low FX / Performance Toggle (Available on all views) */}
              <button
                type="button"
                onClick={() => setLowFx(!lowFx)}
                title="Reduce visual effects for smoother playback while keeping security and watermarks active"
                className={`font-mono text-[9px] sm:text-[10px] tracking-[0.14em] sm:tracking-[0.22em] uppercase px-2 sm:px-2.5 py-1 border transition-colors cursor-pointer shrink-0 ${
                  lowFx
                    ? 'bg-[#C8102E] border-[#C8102E] text-[#181816] font-bold'
                    : 'border-[#C8102E]/45 text-[#F2F2F0]/70 hover:border-[#C8102E] hover:text-[#C8102E]'
                }`}
              >
                {lowFx ? 'FX: LOW' : 'FX: FULL'}
              </button>

              {viewState === 'SCREENING' && (
                <button
                  type="button"
                  onClick={handleLockSession}
                  className="border border-[#C8102E]/60 hover:bg-[#C8102E] text-[#C8102E] hover:text-[#181816] font-mono text-[9px] sm:text-[10px] tracking-[0.14em] sm:tracking-[0.22em] uppercase px-2 sm:px-3 py-1 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <Unlock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>LOG OUT</span>
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* =====================================================================
          STATE 1: CENTER-FOCUSED GATEKEEPER / RESTRICTED ENTRY
         ===================================================================== */}
      {viewState === 'GATEKEEPER' && (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-between px-4 sm:px-8 pt-8 sm:pt-12 pb-14 sm:pb-8">
          <div className="flex-1 w-full flex items-center justify-center">
            {welcomeSponsor ? (
              <div className="max-w-lg w-full bg-[#11110F]/95 border-2 border-[#22C55E] p-5 sm:p-12 text-center shadow-[0_0_80px_rgba(34,197,94,0.22)] relative">
                <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#F2F2F0]" />
                <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#F2F2F0]" />
                <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#F2F2F0]" />
                <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#F2F2F0]" />

                <div className="w-11 h-11 sm:w-12 sm:h-12 mx-auto border border-[#22C55E] bg-[#22C55E]/15 flex items-center justify-center text-[#22C55E] mb-4 sm:mb-5">
                  <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>

                <p
                  className={`font-mono ${
                    phonePreview ? 'text-[10px] tracking-[0.14em]' : 'text-[10px] sm:text-sm tracking-[0.14em] sm:tracking-[0.24em]'
                  } uppercase text-[#22C55E] leading-relaxed`}
                >
                  THANK YOU FOR YOUR SUPPORT.
                  <br />
                  WELCOME TO THE TESTING ROOM
                </p>

                <h2
                  className={`mt-3 ${
                    phonePreview ? 'text-2xl' : 'text-2xl sm:text-5xl'
                  } font-black tracking-tight uppercase text-[#22C55E] drop-shadow-[0_0_20px_rgba(34,197,94,0.45)] break-words`}
                >
                  [{welcomeSponsor.sponsorName}]
                </h2>

                <div className="mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-[#22C55E]/25 font-mono text-[9px] sm:text-[10px] tracking-[0.16em] sm:tracking-[0.28em] uppercase text-[#22C55E]/75">
                  {welcomeSponsor.isFirstActivation
                    ? 'INITIALIZING 120-HOUR SCREENING WINDOW...'
                    : 'RESUMING ACTIVE SCREENING WINDOW...'}
                </div>
              </div>
            ) : (
              <div className="max-w-md w-full text-center">
                <p
                  className={`font-mono ${
                    phonePreview ? 'text-[9px] tracking-[0.18em]' : 'text-[9px] sm:text-[11px] tracking-[0.18em] sm:tracking-[0.35em]'
                  } uppercase text-[#F2F2F0]/45 mb-3`}
                >
                  WHAT WE ARE TAUGHT TO SEE
                </p>

                <h1
                  className={`tr-title-glitch ${
                    phonePreview ? 'text-4xl' : 'text-4xl sm:text-7xl'
                  } font-black tracking-tighter uppercase text-[#C8102E] leading-[0.88]`}
                >
                  TESTING
                  <br />
                  ROOM.
                </h1>

                <div className="mt-7 sm:mt-10 bg-[#11110F]/95 border border-[#C8102E]/60 p-4 sm:p-8 shadow-[0_0_60px_rgba(200,16,46,0.14)] relative">
                  <span className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#C8102E]" />
                  <span className="absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#C8102E]" />
                  <span className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-[#C8102E]" />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-[#C8102E]" />

                  <div className="flex items-center justify-center gap-2 font-mono text-[10px] sm:text-xs tracking-[0.18em] sm:tracking-[0.28em] uppercase text-[#C8102E] mb-5 sm:mb-6">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>RESTRICTED ENTRY.</span>
                  </div>

                  <form onSubmit={handleCodeSubmit} className="space-y-3.5 sm:space-y-4">
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => {
                        setCodeInput(e.target.value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      placeholder="TR-XXXX-XXXX"
                      autoComplete="off"
                      spellCheck="false"
                      className={`w-full bg-[#181816] border border-[#C8102E]/50 focus:border-[#C8102E] text-center font-mono ${
                        phonePreview ? 'text-xs tracking-[0.14em]' : 'text-xs sm:text-lg tracking-[0.14em] sm:tracking-[0.28em]'
                      } text-[#F2F2F0] placeholder-[#F2F2F0]/20 py-3.5 sm:py-4 px-3 sm:px-4 uppercase focus:outline-none transition-colors`}
                    />

                    {errorMessage && (
                      <div className="flex items-center justify-center gap-2 font-mono text-[10px] sm:text-[11px] tracking-[0.14em] sm:tracking-[0.22em] uppercase text-[#C8102E] py-1">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isVerifying}
                      className={`tr-enter-btn w-full bg-[#C8102E] hover:bg-[#e01435] text-[#181816] font-black text-xs sm:text-sm ${
                        phonePreview ? 'tracking-[0.2em]' : 'tracking-[0.2em] sm:tracking-[0.32em] hover:tracking-[0.34em]'
                      } uppercase py-3.5 sm:py-4 px-4 sm:px-5 flex items-center justify-center gap-2.5 transition-all duration-300 cursor-pointer group`}
                    >
                      <span>{isVerifying ? 'VERIFYING...' : 'ENTER'}</span>
                      <ArrowRight className="w-4 h-4 stroke-[2.75] transition-transform duration-300 group-hover:translate-x-1.5 shrink-0" />
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </main>
      )}

      {/* =====================================================================
          STATE 2: SCREENING ROOM (5-DAY ACTIVE WINDOW)
         ===================================================================== */}
      {viewState === 'SCREENING' && (
        <main
          className={`relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 ${
            isTheaterDimmed ? 'py-6 flex flex-col justify-center' : 'pt-5 sm:pt-8 pb-24'
          }`}
        >
          {/* Countdown Focal Point & Sponsor Welcome (Matches Reference Layout Across All Scalings) */}
          {!isTheaterDimmed && (
            <div className="mb-5 sm:mb-6 bg-[#11110F]/95 border border-[#C8102E]/50 px-4 sm:px-8 py-5 sm:py-6 flex flex-col items-center text-center relative">
              <span className="font-mono text-[9px] sm:text-[11px] tracking-[0.22em] sm:tracking-[0.3em] uppercase text-[#F2F2F0]/55 mb-2">
                SCREENING WINDOW REMAINING
              </span>

              <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-6 mt-1">
                <div
                  className={`font-mono ${
                    phonePreview
                      ? 'text-xl tracking-[0.08em]'
                      : 'text-xl sm:text-4xl md:text-5xl tracking-[0.08em] sm:tracking-[0.16em]'
                  } font-black text-[#C8102E] leading-none`}
                >
                  {days}D : {hours}H : {minutes}M : {seconds}S
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#C8102E]/15 w-full max-w-2xl">
                <div className="font-mono text-[10px] sm:text-xs tracking-[0.16em] sm:tracking-[0.26em] uppercase text-[#22C55E] leading-relaxed">
                  WELCOME TO THE TESTING ROOM
                </div>
                <div
                  className={`mt-1.5 font-mono ${
                    phonePreview ? 'text-lg sm:text-xl' : 'text-lg sm:text-2xl md:text-3xl'
                  } font-black tracking-[0.06em] sm:tracking-[0.12em] uppercase text-[#22C55E] drop-shadow-[0_0_16px_rgba(34,197,94,0.3)] break-words`}
                >
                  [{activeSession.sponsorName}]
                </div>
                <div className="mt-2 font-mono text-[9px] sm:text-[10px] tracking-[0.18em] sm:tracking-[0.26em] uppercase text-[#F2F2F0]/45">
                  KEY: {activeSession.code}
                </div>
              </div>
            </div>
          )}

          {/* 16:9 Experimental Film Player */}
          <ExperimentalFilmPlayer sponsorCode={activeSession.code} lowFx={lowFx} />

          {/* Below Media Player: Lights Off / Lights On Toggle (+ Low FX when dimmed) */}
          <div
            className={`mt-3 flex ${
              phonePreview
                ? 'flex-col items-center text-center gap-2.5'
                : 'flex-col items-center text-center sm:flex-row sm:items-center sm:justify-between sm:text-left gap-3'
            }`}
          >
            <div className="font-mono text-[10px] tracking-[0.2em] sm:tracking-[0.24em] uppercase text-[#F2F2F0]/40">
              {isTheaterDimmed ? `ACTIVE KEY // ${activeSession.code}` : '05:00 // MONOCHROME // 1.85:1'}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {isTheaterDimmed && (
                <button
                  type="button"
                  onClick={() => setLowFx(!lowFx)}
                  className={`font-mono text-[10px] tracking-[0.2em] uppercase px-2.5 py-2 border transition-colors cursor-pointer ${
                    lowFx
                      ? 'bg-[#C8102E] border-[#C8102E] text-[#181816] font-bold'
                      : 'border-[#C8102E]/45 text-[#F2F2F0]/70 hover:border-[#C8102E] hover:text-[#C8102E]'
                  }`}
                >
                  {lowFx ? 'FX: LOW' : 'FX: FULL'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setLightsOff(!lightsOff)}
                className={`font-mono text-[11px] tracking-[0.22em] uppercase px-4 py-2 border flex items-center gap-2 transition-colors cursor-pointer ${
                  lightsOff
                    ? 'bg-[#C8102E] border-[#C8102E] text-[#181816] font-bold'
                    : 'bg-[#11110F] border-[#C8102E]/60 text-[#C8102E] hover:bg-[#C8102E] hover:text-[#181816]'
                }`}
              >
                {lightsOff ? (
                  <>
                    <Sun className="w-3.5 h-3.5" />
                    <span>LIGHTS ON</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" />
                    <span>LIGHTS OFF</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Dossier Tabs & Anti-Piracy Directive (Hidden when Lights Off) */}
          {!isTheaterDimmed && (
            <>
              <div className="mt-7 sm:mt-8 border border-[#C8102E]/40 bg-[#11110F]/95">
                <div className="flex border-b border-[#C8102E]/40">
                  {[
                    { id: 'statement', label: "DIRECTOR'S NOTE", icon: FileText },
                    { id: 'release', label: 'RELEASE SCHEDULE', icon: Calendar }
                  ].map((tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex-1 ${
                          phonePreview ? 'px-2.5 py-3 text-[10px] tracking-[0.12em]' : 'sm:flex-none px-3 sm:px-5 py-3.5 text-[10px] sm:text-[11px] tracking-[0.14em] sm:tracking-[0.22em]'
                        } font-mono uppercase flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer text-center ${
                          activeTab === tab.id
                            ? 'bg-[#C8102E] text-[#181816] font-bold'
                            : 'text-[#F2F2F0]/65 hover:text-[#C8102E]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {activeTab === 'statement' && (
                  <div
                    className={`p-5 sm:p-8 space-y-4 text-xs sm:text-base leading-relaxed text-[#F2F2F0]/85 max-w-3xl ${
                      phonePreview ? 'text-center' : 'text-center sm:text-left'
                    }`}
                  >
                    <p>
                      <strong className="text-[#C8102E] uppercase tracking-wider">
                        TESTING ROOM
                      </strong>{' '}
                      places both participants and audience inside the same clinical perception experiment—examining how bias accumulates quietly through repetition, framing, and what we are conditioned to recognize.
                    </p>
                    <p className="text-[#F2F2F0]/65 text-[11px] sm:text-sm font-mono tracking-wide">
                      Thank you for supporting independent experimental cinema prior to festival and public exhibition.
                    </p>
                  </div>
                )}

                {activeTab === 'release' && (
                  <div className="py-10 sm:py-16 px-4 sm:px-6 text-center">
                    <span className="font-mono text-[10px] sm:text-xs tracking-[0.24em] sm:tracking-[0.32em] uppercase text-[#F2F2F0]/50 block mb-3">
                      OFFICIAL PUBLIC PREMIERE
                    </span>
                    <div
                      className={`${
                        phonePreview ? 'text-2xl' : 'text-2xl sm:text-6xl'
                      } font-black tracking-tight uppercase text-[#C8102E] leading-none`}
                    >
                      JANUARY 15, 2027
                    </div>
                    <p className="mt-4 font-mono text-[11px] sm:text-sm tracking-[0.18em] sm:tracking-[0.24em] uppercase text-[#F2F2F0]/80">
                      FESTIVAL CIRCUIT &amp; DIGITAL EXHIBITION
                    </p>
                  </div>
                )}
              </div>

              {/* Mandatory Sponsor Anti-Piracy & Confidentiality Notice */}
              <div className="mt-5 sm:mt-6 bg-[#11110F] border border-[#C8102E]/60 p-4 sm:p-5 text-center">
                <p className="font-mono text-[10px] sm:text-[11px] tracking-[0.14em] sm:tracking-[0.18em] uppercase text-[#F2F2F0]/85 leading-relaxed">
                  <span className="text-[#C8102E] font-bold">
                    CONFIDENTIAL SPONSOR SCREENER // DO NOT SHARE:
                  </span>{' '}
                  THIS PRE-RELEASE WORKPRINT IS EXCLUSIVELY FOR AUTHORIZED SPONSORS. SCREEN RECORDING, RIPPING, RE-UPLOADING, OR PUBLIC DISTRIBUTION IS STRICTLY PROHIBITED AND TRACEABLE TO YOUR KEY ({activeSession.code}).
                </p>
              </div>
            </>
          )}
        </main>
      )}

      {/* =====================================================================
          STATE 3A: EXPIRED 5-DAY WINDOW VIEW
         ===================================================================== */}
      {viewState === 'EXPIRED' && (
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-10 sm:py-16">
          <div className="max-w-xl w-full bg-[#11110F]/95 border-2 border-[#C8102E] p-6 sm:p-12 text-center shadow-[0_0_70px_rgba(200,16,46,0.2)] relative">
            <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#F2F2F0]" />
            <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#F2F2F0]" />
            <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#F2F2F0]" />
            <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#F2F2F0]" />

            <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto border border-[#C8102E] bg-[#C8102E]/15 flex items-center justify-center text-[#C8102E] mb-5 sm:mb-6">
              <Lock className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>

            <span className="font-mono text-[9px] sm:text-[11px] tracking-[0.18em] sm:tracking-[0.28em] uppercase text-[#C8102E] border border-[#C8102E]/50 px-3 py-1 inline-block mb-4">
              120-HOUR PRE-ACCESS CONCLUDED
            </span>

            <h1
              className={`${
                phonePreview ? 'text-2xl' : 'text-2xl sm:text-5xl'
              } font-black tracking-tight uppercase text-[#C8102E] leading-[0.95]`}
            >
              OBSERVATION
              <br />
              CLOSED.
            </h1>

            {/* Sponsor / Company / Team Recognition */}
            <div className="mt-5 px-3">
              <span className="block font-mono text-[9px] sm:text-[10px] tracking-[0.24em] uppercase text-[#F2F2F0]/45">
                OFFICIAL SPONSOR
              </span>
              <div
                className={`mt-1 ${
                  phonePreview ? 'text-lg' : 'text-lg sm:text-2xl'
                } font-black uppercase tracking-wide text-[#F2F2F0] break-words`}
              >
                {activeSession.sponsorName}
              </div>
            </div>

            <div className="mt-4 inline-block bg-[#181816] border border-[#C8102E]/40 px-3.5 py-2 font-mono text-[11px] sm:text-xs text-[#F2F2F0]/80">
              KEY: <span className="text-[#C8102E] font-bold">{activeSession.code}</span>
            </div>

            <p className="mt-5 text-xs sm:text-base leading-relaxed text-[#F2F2F0]/85 max-w-md mx-auto">
              Thank you, <strong className="text-[#F2F2F0]">{activeSession.sponsorName}</strong>. Your 5-day sponsor pre-access window for{' '}
              <strong className="text-[#C8102E]">Testing Room: A Short Film</strong> has concluded. We deeply appreciate your support in making this film possible.
            </p>

            <div className="mt-6 bg-[#181816] border border-[#C8102E]/60 p-3.5 sm:p-4 text-center">
              <p className="font-mono text-[9px] sm:text-[11px] tracking-[0.14em] sm:tracking-[0.16em] uppercase text-[#F2F2F0]/85 leading-relaxed">
                <span className="text-[#C8102E] font-bold">DO NOT SHARE // ANTI-PIRACY NOTICE:</span>{' '}
                THIS SCREENING WAS STRICTLY FOR AUTHORIZED SPONSORS ONLY. PLEASE REFRAIN FROM PIRACY, RECORDING, OR UNAUTHORIZED DISTRIBUTION PRIOR TO OFFICIAL RELEASE.
              </p>
            </div>

            <div className="mt-7 pt-5 border-t border-[#C8102E]/25 flex justify-center">
              <button
                type="button"
                onClick={handleLockSession}
                className="w-full sm:w-auto bg-[#C8102E] hover:bg-[#a50d25] text-[#181816] font-black text-xs tracking-[0.22em] uppercase px-6 py-3.5 sm:py-4 flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                <span>ENTER ANOTHER KEY</span>
              </button>
            </div>
          </div>
        </main>
      )}

      {/* =====================================================================
          STATE 3B: INTENTIONALLY REVOKED / KILLED ACCESS VIEW
         ===================================================================== */}
      {viewState === 'REVOKED' && (
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-12 sm:py-16">
          <div className="max-w-xl w-full bg-[#11110F]/95 border-2 border-[#C8102E] p-6 sm:p-12 text-center shadow-[0_0_70px_rgba(200,16,46,0.28)] relative">
            <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#F2F2F0]" />
            <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#F2F2F0]" />
            <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#F2F2F0]" />
            <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#F2F2F0]" />

            <div className="w-14 h-14 mx-auto bg-[#C8102E] flex items-center justify-center text-[#181816] mb-6">
              <Ban className="w-7 h-7 stroke-[2.5]" />
            </div>

            <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.28em] uppercase text-[#F2F2F0] bg-[#C8102E]/25 border border-[#C8102E]/60 px-3 py-1 inline-block mb-4">
              CLEARANCE REVOKED // SECURITY LOCK
            </span>

            <h1
              className={`${
                phonePreview ? 'text-2xl tracking-tight' : 'text-2xl sm:text-5xl tracking-tight'
              } font-black uppercase text-[#C8102E] leading-[0.95] break-words`}
            >
              ACCESS
              <br />
              TERMINATED.
            </h1>

            <div className="mt-6 inline-block bg-[#181816] border border-[#C8102E]/50 px-4 py-2 font-mono text-xs text-[#F2F2F0]/85">
              KEY: <span className="text-[#C8102E] font-bold">{activeSession.code}</span>
            </div>

            <p className="mt-6 text-sm sm:text-base leading-relaxed text-[#F2F2F0]/85 max-w-md mx-auto">
              This pre-access screening key has been intentionally deactivated by the production team. Playback privileges for{' '}
              <strong className="text-[#C8102E]">Testing Room: A Short Film</strong> are permanently suspended.
            </p>

            <div className="mt-6 bg-[#181816] border border-[#C8102E]/60 p-4 text-center">
              <p className="font-mono text-[10px] sm:text-[11px] tracking-[0.16em] uppercase text-[#F2F2F0]/85 leading-relaxed">
                <span className="text-[#C8102E] font-bold">ANTI-PIRACY ENFORCEMENT:</span>{' '}
                ALL WATERMARK TELEMETRY ASSOCIATED WITH THIS KEY HAS BEEN LOGGED. UNAUTHORIZED DISTRIBUTION OR CAPTURE IS STRICTLY PROHIBITED.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#C8102E]/25 flex justify-center">
              <button
                type="button"
                onClick={handleLockSession}
                className="w-full sm:w-auto bg-[#C8102E] hover:bg-[#a50d25] text-[#181816] font-black text-xs tracking-[0.24em] uppercase px-6 py-4 flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                <span>RETURN TO GATE</span>
              </button>
            </div>
          </div>
        </main>
      )}

      {/* =====================================================================
          STATE 4: HIDDEN ADMIN OVERSIGHT & ANTI-PIRACY DASHBOARD
         ===================================================================== */}
      {viewState === 'ADMIN' && (
        <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 pt-6 sm:pt-8 pb-24">
          {/* Admin Header & Exit */}
          <div
            className={`flex flex-col ${
              phonePreview ? 'items-center text-center' : 'md:flex-row md:items-end justify-between'
            } gap-4 border-b border-[#C8102E]/40 pb-6 mb-6 sm:mb-8`}
          >
            <div>
              <div
                className={`flex items-center ${
                  phonePreview ? 'justify-center' : 'justify-start'
                } gap-2 font-mono text-[10px] sm:text-xs tracking-[0.2em] sm:tracking-[0.26em] text-[#22C55E] uppercase mb-2`}
              >
                <span className="tr-eye-blink shrink-0">
                  <Eye className="w-4 h-4" />
                </span>
                <span>OBSERVATION CONTROL // LEDGER</span>
              </div>
              <h1
                className={`${
                  phonePreview ? 'text-3xl' : 'text-3xl sm:text-5xl'
                } font-black tracking-tight uppercase text-[#C8102E]`}
              >
                SPONSOR REGISTRY.
              </h1>
            </div>

            <div
              className={`flex flex-wrap items-center ${
                phonePreview ? 'justify-center' : ''
              } gap-3`}
            >
              <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.16em] sm:tracking-[0.2em] uppercase text-[#F2F2F0]/50 border border-[#F2F2F0]/15 px-3 py-2">
                FIXED ALLOCATION: {sponsorRegistry.length} KEYS
              </span>
              <button
                type="button"
                onClick={handleLockSession}
                className="bg-[#C8102E] hover:bg-[#a50d25] text-[#181816] font-black text-xs tracking-[0.22em] uppercase px-4 py-2.5 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>LOCK &amp; EXIT</span>
              </button>
            </div>
          </div>

          {/* Telemetry Summary Cards */}
          <div className={`grid ${phonePreview ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'} gap-4 mb-8`}>
            <div className="bg-[#11110F]/95 border border-[#C8102E]/40 p-4">
              <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#F2F2F0]/50 block">
                TOTAL ALLOCATED KEYS
              </span>
              <span className="text-3xl font-black text-[#F2F2F0] mt-1 block">
                {sponsorRegistry.length}
              </span>
            </div>

            <div className="bg-[#11110F]/95 border border-[#22C55E]/40 p-4">
              <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#22C55E]/80 block">
                ACTIVE WINDOWS (5D)
              </span>
              <span className="text-3xl font-black text-[#22C55E] mt-1 block">
                {
                  sponsorRegistry.filter(
                    (s) => s.status === 'ACTIVE' && !s.revoked
                  ).length
                }
              </span>
            </div>

            <div className="bg-[#11110F]/95 border border-[#F2F2F0]/20 p-4">
              <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#F2F2F0]/50 block">
                UNUSED / STANDBY
              </span>
              <span className="text-3xl font-black text-[#F2F2F0]/85 mt-1 block">
                {
                  sponsorRegistry.filter(
                    (s) => s.status === 'UNUSED' && !s.revoked
                  ).length
                }
              </span>
            </div>

            <div className="bg-[#11110F]/95 border border-[#C8102E]/60 p-4">
              <span className="font-mono text-[10px] tracking-[0.24em] uppercase text-[#C8102E] block">
                EXPIRED / REVOKED
              </span>
              <span className="text-3xl font-black text-[#C8102E] mt-1 block">
                {
                  sponsorRegistry.filter(
                    (s) => s.status === 'EXPIRED' || s.revoked
                  ).length
                }
              </span>
            </div>
          </div>

          {/* Anti-Piracy Key Lookup & Status Filter */}
          <div className="bg-[#11110F]/95 border border-[#C8102E]/40 p-4 mb-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#C8102E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="TRACE KEY OR SPONSOR..."
                className="w-full bg-[#181816] border border-[#C8102E]/40 focus:border-[#C8102E] text-[#F2F2F0] font-mono text-xs tracking-[0.16em] pl-10 pr-4 py-3 uppercase focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ADMIN_FILTERS.map((filterKey) => (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => setAdminFilter(filterKey)}
                  className={`font-mono text-[10px] sm:text-[11px] tracking-[0.18em] uppercase px-3 py-2.5 border transition-colors cursor-pointer ${
                    adminFilter === filterKey
                      ? 'bg-[#C8102E] border-[#C8102E] text-[#181816] font-bold'
                      : 'border-[#C8102E]/35 text-[#F2F2F0]/70 hover:border-[#C8102E]'
                  }`}
                >
                  {filterKey}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Card Stack (< md or Phone Preview) — Identical Aesthetic & Controls for Phone Users */}
          <div className={`${phonePreview ? 'block' : 'md:hidden'} space-y-4`}>
            {filteredSponsors.map((sponsor) => {
              const liveRemaining = sponsor.revoked
                ? sponsor.remainingMs
                : sponsor.status === 'ACTIVE' && sponsor.expiresAt
                ? Math.max(0, sponsor.expiresAt - nowTick)
                : sponsor.remainingMs;
              const isEffectivelyExpired =
                sponsor.status === 'EXPIRED' ||
                (!sponsor.revoked && sponsor.status === 'ACTIVE' && liveRemaining <= 0);
              const t = formatCountdown(liveRemaining);

              return (
                <div
                  key={sponsor.code}
                  className={`bg-[#11110F]/95 border p-4 font-mono text-xs space-y-3.5 ${
                    sponsor.revoked
                      ? 'border-[#C8102E] bg-[#C8102E]/10'
                      : 'border-[#C8102E]/45'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-[#F2F2F0] tracking-wider">
                      {sponsor.sponsorName}
                    </div>
                    <span className="bg-[#181816] border border-[#C8102E]/45 px-2.5 py-1 text-[#C8102E] font-bold text-[11px] tracking-[0.16em] shrink-0">
                      {sponsor.code}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopyWatermarkId(sponsor.code)}
                      className="w-full py-3 px-4 bg-[#181816] border border-[#C8102E]/45 hover:border-[#C8102E] text-[#F2F2F0]/85 hover:text-[#C8102E] text-xs tracking-[0.18em] uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {copiedCode === sponsor.code ? (
                        <>
                          <Check className="w-4 h-4 text-[#22C55E]" />
                          <span className="text-[#22C55E]">COPIED KEY</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>COPY KEY</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#C8102E]/20">
                    <div>
                      <span className="block text-[10px] tracking-[0.2em] text-[#F2F2F0]/45 uppercase mb-1">
                        STATUS
                      </span>
                      {sponsor.revoked ? (
                        <span className="inline-flex items-center gap-1 text-[#C8102E] font-bold text-xs">
                          <Ban className="w-3.5 h-3.5" />
                          REVOKED
                        </span>
                      ) : isEffectivelyExpired ? (
                        <span className="text-[#C8102E]/70 text-xs">EXPIRED</span>
                      ) : sponsor.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 text-[#22C55E] font-bold text-xs">
                          <Activity className="w-3.5 h-3.5 animate-pulse" />
                          ACTIVE
                        </span>
                      ) : (
                        <span className="text-[#F2F2F0]/60 text-xs">UNUSED</span>
                      )}
                    </div>

                    <div>
                      <span className="block text-[10px] tracking-[0.2em] text-[#F2F2F0]/45 uppercase mb-1">
                        TIMER
                      </span>
                      {sponsor.revoked ? (
                        <span className="text-[#C8102E] font-bold text-xs">
                          PAUSED // {t.days}D:{t.hours}H:{t.minutes}M:{t.seconds}S
                        </span>
                      ) : sponsor.status === 'ACTIVE' && !isEffectivelyExpired ? (
                        <span className="text-[#22C55E] font-bold text-xs">
                          {t.days}D:{t.hours}H:{t.minutes}M:{t.seconds}S
                        </span>
                      ) : sponsor.status === 'UNUSED' ? (
                        <span className="text-[#F2F2F0]/45 text-xs">120H STANDBY</span>
                      ) : (
                        <span className="text-[#F2F2F0]/35 text-xs">00D:00H:00M</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#C8102E]/20 text-[11px] text-[#F2F2F0]/60">
                    <span>LOGS // PLAYS: {sponsor.views}</span>
                    <span className="truncate max-w-[175px]">{sponsor.lastDevice}</span>
                  </div>

                  <div className="pt-1">
                    {isEffectivelyExpired ? (
                      <div className="w-full py-3 text-center border border-[#F2F2F0]/15 bg-[#181816] text-[#F2F2F0]/40 text-xs tracking-[0.24em] uppercase font-bold select-none">
                        END
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => requestSponsorRevokeToggle(sponsor)}
                        className={`w-full py-3.5 text-xs font-bold tracking-[0.2em] uppercase border transition-colors cursor-pointer ${
                          sponsor.revoked
                            ? 'border-[#22C55E] text-[#22C55E] hover:bg-[#22C55E] hover:text-[#0B0C0B]'
                            : 'border-[#C8102E] text-[#C8102E] hover:bg-[#C8102E] hover:text-[#181816]'
                        }`}
                      >
                        {sponsor.revoked ? 'RESTORE ACCESS' : 'KILL ACCESS'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Sponsor Anti-Piracy & Timer Table (>= md when not in Phone Preview) */}
          <div className={`${phonePreview ? 'hidden' : 'hidden md:block'} bg-[#11110F]/95 border border-[#C8102E]/50 overflow-x-auto`}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#C8102E]/40 bg-[#181816] font-mono text-[10px] tracking-[0.24em] uppercase text-[#F2F2F0]/60">
                  <th className="py-3.5 px-4">SPONSOR NAME</th>
                  <th className="py-3.5 px-4">KEY</th>
                  <th className="py-3.5 px-4">STATUS</th>
                  <th className="py-3.5 px-4">TIME REMAINING</th>
                  <th className="py-3.5 px-4">LOGS</th>
                  <th className="py-3.5 px-4 text-right">ANTI-PIRACY CONTROL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C8102E]/20 font-mono text-xs">
                {filteredSponsors.map((sponsor) => {
                  const liveRemaining = sponsor.revoked
                    ? sponsor.remainingMs
                    : sponsor.status === 'ACTIVE' && sponsor.expiresAt
                    ? Math.max(0, sponsor.expiresAt - nowTick)
                    : sponsor.remainingMs;
                  const isEffectivelyExpired =
                    sponsor.status === 'EXPIRED' ||
                    (!sponsor.revoked && sponsor.status === 'ACTIVE' && liveRemaining <= 0);
                  const t = formatCountdown(liveRemaining);

                  return (
                    <tr
                      key={sponsor.code}
                      className={`transition-colors ${
                        sponsor.revoked
                          ? 'bg-[#C8102E]/10 opacity-75'
                          : 'hover:bg-[#181816]/80'
                      }`}
                    >
                      <td className="py-4 px-4 font-bold text-[#F2F2F0] tracking-wider">
                        {sponsor.sponsorName}
                      </td>

                      <td className="py-4 px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="bg-[#181816] border border-[#C8102E]/45 px-2.5 py-1 text-[#C8102E] font-bold tracking-[0.2em]">
                            {sponsor.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyWatermarkId(sponsor.code)}
                            className="bg-[#181816] border border-[#F2F2F0]/15 hover:border-[#C8102E] text-[#F2F2F0]/70 hover:text-[#C8102E] px-2 py-1 text-[9px] tracking-[0.18em] uppercase inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Copy Key"
                          >
                            {copiedCode === sponsor.code ? (
                              <>
                                <Check className="w-3 h-3 text-[#22C55E]" />
                                <span className="text-[#22C55E]">COPIED</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>COPY KEY</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        {sponsor.revoked ? (
                          <span className="text-[#C8102E] font-bold tracking-widest">
                            REVOKED
                          </span>
                        ) : isEffectivelyExpired ? (
                          <span className="text-[#C8102E]/70 tracking-widest">
                            EXPIRED
                          </span>
                        ) : sponsor.status === 'ACTIVE' ? (
                          <span className="text-[#22C55E] font-bold tracking-widest">
                            ACTIVE
                          </span>
                        ) : (
                          <span className="text-[#F2F2F0]/60 tracking-widest">
                            UNUSED
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4">
                        {sponsor.revoked ? (
                          <span className="text-[#C8102E] font-bold tracking-widest">
                            PAUSED // {t.days}D : {t.hours}H : {t.minutes}M : {t.seconds}S
                          </span>
                        ) : sponsor.status === 'ACTIVE' && !isEffectivelyExpired ? (
                          <span className="text-[#22C55E] font-bold tracking-widest">
                            {t.days}D : {t.hours}H : {t.minutes}M : {t.seconds}S
                          </span>
                        ) : sponsor.status === 'UNUSED' ? (
                          <span className="text-[#F2F2F0]/45 tracking-widest">
                            120H STANDBY
                          </span>
                        ) : (
                          <span className="text-[#F2F2F0]/35 tracking-widest">
                            00D : 00H : 00M : 00S
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-[11px] text-[#F2F2F0]/60">
                        <div>PLAYS: {sponsor.views}</div>
                        <div className="text-[10px] text-[#F2F2F0]/40 truncate max-w-[220px]">
                          {sponsor.lastDevice}
                        </div>
                      </td>

                      <td className="py-4 px-4 text-right">
                        {isEffectivelyExpired ? (
                          <span className="inline-block px-3.5 py-1.5 text-[10px] tracking-[0.26em] uppercase border border-[#F2F2F0]/15 bg-[#181816] text-[#F2F2F0]/40 font-bold select-none">
                            END
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => requestSponsorRevokeToggle(sponsor)}
                            className={`px-3 py-1.5 text-[10px] tracking-[0.2em] uppercase border transition-colors cursor-pointer ${
                              sponsor.revoked
                                ? 'border-[#22C55E] text-[#22C55E] hover:bg-[#22C55E] hover:text-[#0B0C0B]'
                                : 'border-[#C8102E] text-[#C8102E] hover:bg-[#C8102E] hover:text-[#181816]'
                            }`}
                          >
                            {sponsor.revoked ? 'RESTORE ACCESS' : 'KILL ACCESS'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </main>
      )}

      {/* =====================================================================
          STATE 3A: EXPIRED 5-DAY WINDOW VIEW (WARM AMBER / THANK-YOU PALETTE)
         ===================================================================== */}
      {viewState === 'EXPIRED' && (
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-10 sm:py-16">
          <div className="max-w-xl w-full bg-[#11110F]/95 border-2 border-[#D99B66]/70 p-6 sm:p-12 text-center shadow-[0_0_70px_rgba(217,155,102,0.14)] relative">
            <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#F2F2F0]/80" />
            <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#F2F2F0]/80" />
            <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#F2F2F0]/80" />
            <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#F2F2F0]/80" />

            <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto border border-[#D99B66]/70 bg-[#D99B66]/15 flex items-center justify-center text-[#D99B66] mb-5 sm:mb-6">
              <Lock className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>

            <span className="font-mono text-[9px] sm:text-[11px] tracking-[0.18em] sm:tracking-[0.28em] uppercase text-[#D99B66] border border-[#D99B66]/45 px-3 py-1 inline-block mb-4">
              120-HOUR PRE-ACCESS CONCLUDED
            </span>

            <h1
              className={`${
                phonePreview ? 'text-2xl' : 'text-2xl sm:text-5xl'
              } font-black tracking-tight uppercase text-[#E5B382] leading-[0.95]`}
            >
              OBSERVATION
              <br />
              CLOSED.
            </h1>

            {/* Sponsor / Company / Team Recognition */}
            <div className="mt-5 px-3">
              <span className="block font-mono text-[9px] sm:text-[10px] tracking-[0.24em] uppercase text-[#F2F2F0]/45">
                OFFICIAL SPONSOR
              </span>
              <div
                className={`mt-1 ${
                  phonePreview ? 'text-lg' : 'text-lg sm:text-2xl'
                } font-black uppercase tracking-wide text-[#F2F2F0] break-words`}
              >
                {activeSession.sponsorName}
              </div>
            </div>

            <div className="mt-4 inline-block bg-[#181816] border border-[#D99B66]/40 px-3.5 py-2 font-mono text-[11px] sm:text-xs text-[#F2F2F0]/80">
              KEY: <span className="text-[#D99B66] font-bold">{activeSession.code}</span>
            </div>

            <p className="mt-5 text-xs sm:text-base leading-relaxed text-[#F2F2F0]/85 max-w-md mx-auto">
              Thank you, <strong className="text-[#E5B382]">{activeSession.sponsorName}</strong>. Your 5-day sponsor pre-access window for{' '}
              <strong className="text-[#D99B66]">Testing Room: A Short Film</strong> has concluded. We deeply appreciate your support in making this film possible.
            </p>

            <div className="mt-6 bg-[#181816] border border-[#D99B66]/45 p-3.5 sm:p-4 text-center">
              <p className="font-mono text-[9px] sm:text-[11px] tracking-[0.14em] sm:tracking-[0.16em] uppercase text-[#F2F2F0]/85 leading-relaxed">
                <span className="text-[#D99B66] font-bold">DO NOT SHARE // ANTI-PIRACY NOTICE:</span>{' '}
                THIS SCREENING WAS STRICTLY FOR AUTHORIZED SPONSORS ONLY. PLEASE REFRAIN FROM PIRACY, RECORDING, OR UNAUTHORIZED DISTRIBUTION PRIOR TO OFFICIAL RELEASE.
              </p>
            </div>

            <div className="mt-7 pt-5 border-t border-[#D99B66]/25 flex justify-center">
              <button
                type="button"
                onClick={handleLockSession}
                className="w-full sm:w-auto bg-[#D99B66] hover:bg-[#e5aa73] text-[#181816] font-black text-xs sm:text-xs tracking-[0.22em] uppercase px-6 py-4 flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                <span>ENTER ANOTHER KEY</span>
              </button>
            </div>
          </div>
        </main>
      )}

      {/* =====================================================================
          STATE 3B: INTENTIONALLY REVOKED / KILLED ACCESS VIEW
         ===================================================================== */}
      {viewState === 'REVOKED' && (
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-12 sm:py-16">
          <div className="max-w-xl w-full bg-[#11110F]/95 border-2 border-[#C8102E] p-6 sm:p-12 text-center shadow-[0_0_70px_rgba(200,16,46,0.28)] relative">
            <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#F2F2F0]" />
            <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#F2F2F0]" />
            <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#F2F2F0]" />
            <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#F2F2F0]" />

            <div className="w-14 h-14 mx-auto bg-[#C8102E] flex items-center justify-center text-[#181816] mb-6">
              <Ban className="w-7 h-7 stroke-[2.5]" />
            </div>

            <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.24em] uppercase text-[#F2F2F0] bg-[#C8102E]/25 border border-[#C8102E]/60 px-3 py-1 inline-block mb-4">
              CLEARANCE REVOKED // SECURITY LOCK
            </span>

            <h1
              className={`${
                phonePreview ? 'text-3xl tracking-tight' : 'text-2xl sm:text-5xl tracking-tight'
              } font-black uppercase text-[#C8102E] leading-[0.95] break-words`}
            >
              ACCESS
              <br />
              TERMINATED.
            </h1>

            <div className="mt-6 inline-block bg-[#181816] border border-[#C8102E]/50 px-4 py-2.5 font-mono text-xs sm:text-sm text-[#F2F2F0]/85">
              KEY: <span className="text-[#C8102E] font-bold">{activeSession.code}</span>
            </div>

            <p className="mt-6 text-sm sm:text-base leading-relaxed text-[#F2F2F0]/85 max-w-md mx-auto">
              This pre-access screening key has been intentionally deactivated by the production team. Playback privileges for{' '}
              <strong className="text-[#C8102E]">Testing Room: A Short Film</strong> are permanently suspended.
            </p>

            <div className="mt-6 bg-[#181816] border border-[#C8102E]/60 p-4 text-center">
              <p className="font-mono text-[10px] sm:text-[11px] tracking-[0.16em] uppercase text-[#F2F2F0]/85 leading-relaxed">
                <span className="text-[#C8102E] font-bold">ANTI-PIRACY ENFORCEMENT:</span>{' '}
                ALL WATERMARK TELEMETRY ASSOCIATED WITH THIS KEY HAS BEEN LOGGED. UNAUTHORIZED DISTRIBUTION OR CAPTURE IS STRICTLY PROHIBITED.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#C8102E]/25 flex justify-center">
              <button
                type="button"
                onClick={handleLockSession}
                className="w-full sm:w-auto bg-[#C8102E] hover:bg-[#a50d25] text-[#181816] font-black text-xs tracking-[0.24em] uppercase px-6 py-4 flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                <span>RETURN TO GATE</span>
              </button>
            </div>
          </div>
        </main>
      )}

      {/* =====================================================================
          CONFIRMATION MODAL FOR KILL / RESTORE ACCESS
         ===================================================================== */}
      {confirmActionModal && (
        <div className="fixed inset-0 z-50 bg-[#080807]/90 backdrop-blur-sm flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-[#11110F] border-2 border-[#C8102E] p-6 sm:p-8 shadow-[0_0_70px_rgba(200,16,46,0.35)] relative">
            <span className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#F2F2F0]" />
            <span className="absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#F2F2F0]" />
            <span className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-[#F2F2F0]" />
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-[#F2F2F0]" />

            <div className="flex items-center gap-2.5 font-mono text-xs tracking-[0.24em] uppercase text-[#C8102E] mb-3">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>CONFIRM SECURITY OVERRIDE</span>
            </div>

            <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-[#F2F2F0]">
              {confirmActionModal.action === 'KILL'
                ? 'TERMINATE SPONSOR ACCESS?'
                : 'RESTORE SPONSOR ACCESS?'}
            </h3>

            <div className="mt-4 bg-[#181816] border border-[#C8102E]/40 p-3.5 font-mono text-xs space-y-1">
              <div className="text-[#F2F2F0] font-bold">
                SPONSOR: {confirmActionModal.sponsorName}
              </div>
              <div className="text-[#C8102E]">
                KEY: {confirmActionModal.code}
              </div>
            </div>

            <p className="mt-4 font-mono text-xs leading-relaxed text-[#F2F2F0]/75">
              {confirmActionModal.action === 'KILL'
                ? 'This will immediately sever screening room privileges and lock this key into a permanent ACCESS TERMINATED screen.'
                : 'This will lift the security lock and allow the sponsor to resume their remaining pre-access window.'}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmActionModal(null)}
                className="py-3 px-2 sm:px-4 border border-[#F2F2F0]/25 hover:border-[#F2F2F0] text-[#F2F2F0]/80 hover:text-[#F2F2F0] font-mono text-[10px] sm:text-xs tracking-[0.12em] sm:tracking-[0.2em] uppercase transition-colors cursor-pointer"
              >
                CANCEL
              </button>

              <button
                type="button"
                onClick={executeConfirmedRevokeToggle}
                className={`py-3 px-2 sm:px-4 font-mono text-[10px] sm:text-xs font-black tracking-[0.12em] sm:tracking-[0.2em] uppercase transition-colors cursor-pointer ${
                  confirmActionModal.action === 'KILL'
                    ? 'bg-[#C8102E] hover:bg-[#e01435] text-[#181816]'
                    : 'bg-[#22C55E] hover:bg-[#16a34a] text-[#0B0C0B]'
                }`}
              >
                {confirmActionModal.action === 'KILL' ? 'CONFIRM KILL' : 'CONFIRM RESTORE'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SHARED FOOTER (TRADEMARK ON ALL PAGES; CREDITS ONLY IN 5D)
         ===================================================================== */}
      {!isTheaterDimmed && (
        <footer className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-8 pb-16 sm:pb-8 pt-4 text-center space-y-1.5 border-t border-[#C8102E]/15">
          {viewState === 'SCREENING' && (
            <p
              className={`font-mono ${
                phonePreview ? 'text-[9px] tracking-[0.12em]' : 'text-[9px] sm:text-[10px] tracking-[0.12em] sm:tracking-[0.22em]'
              } uppercase text-[#F2F2F0]/55 leading-relaxed`}
            >
              SYSTEMS &amp; UI BY // JOHN HARRY PASCUAL &amp; PAUL WILSON TAN
            </p>
          )}
          <p
            className={`font-mono ${
              phonePreview ? 'text-[9px] tracking-[0.12em]' : 'text-[9px] sm:text-[10px] tracking-[0.12em] sm:tracking-[0.22em]'
            } uppercase text-[#C8102E]/75`}
          >
            TESTING ROOM™ // ALL RIGHTS RESERVED // 2026
          </p>
        </footer>
      )}

      {/* =====================================================================
          DISCREET CREATOR PREVIEW STATE SWITCHER
         ===================================================================== */}
      {!isTheaterDimmed && (
        <div
          className={`fixed bottom-2.5 sm:bottom-3 ${
            phonePreview ? 'left-1/2 -translate-x-1/2 max-w-[95vw] py-2 px-2.5' : 'right-2 sm:right-3 max-w-[96vw] py-1.5 px-2 sm:px-2.5'
          } z-50 bg-[#0D0D0B]/95 border border-[#C8102E]/40 backdrop-blur-md flex items-center justify-center gap-1.5 overflow-x-auto opacity-85 hover:opacity-100 transition-opacity`}
        >
          <Terminal className="w-3.5 h-3.5 text-[#C8102E] shrink-0 hidden xs:block" />
          {DEMO_STATES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => switchDemoState(item.id)}
              className={`font-mono ${
                phonePreview ? 'text-[10px] px-2 py-1' : 'text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5'
              } tracking-[0.12em] sm:tracking-widest uppercase shrink-0 transition-colors cursor-pointer ${
                viewState === item.id
                  ? 'bg-[#C8102E] text-[#181816] font-bold'
                  : 'text-[#F2F2F0]/60 hover:text-[#C8102E]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <span className="w-px h-3.5 bg-[#C8102E]/30 mx-0.5 shrink-0" />
          <button
            type="button"
            onClick={() => setPhonePreview(!phonePreview)}
            title="Toggle Mobile Phone Viewport Preview"
            className={`font-mono ${
              phonePreview ? 'text-[10px] px-2 py-1' : 'text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5'
            } tracking-[0.12em] sm:tracking-widest uppercase flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
              phonePreview
                ? 'bg-[#22C55E] text-[#0B0C0B] font-bold'
                : 'text-[#F2F2F0]/60 hover:text-[#C8102E]'
            }`}
          >
            {phonePreview ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3 h-3" />}
            <span>{phonePreview ? 'PHONE' : 'DESK'}</span>
          </button>
        </div>
      )}
      </div>
    </div>
  );
}