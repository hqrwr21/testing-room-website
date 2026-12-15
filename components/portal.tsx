'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Image from 'next/image';
import {
  Activity,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  Lock,
  Moon,
  RotateCcw,
  Search,
  ShieldAlert,
  Sun,
  Unlock,
} from 'lucide-react';
import FilmPlayer, { type FilmPlayerHandle } from '@/components/film-player';
import { ADMIN_POLL_INTERVAL_MS, HEARTBEAT_INTERVAL_MS, PLAYBACK_REFRESH_AFTER_MS } from '@/lib/constants';
import { formatCountdown, type SponsorStatus } from '@/lib/timer';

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
  accessMinutes: number;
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

type LogEntry = {
  id: string;
  eventType: string;
  deviceInfo: string;
  ipHashPrefix: string;
  createdAt: string;
};

type LogsModal = {
  code: string;
  sponsorName: string;
  logs: LogEntry[];
  loading: boolean;
  error: string;
};

type SponsorPayload = {
  code: string;
  sponsorName: string;
  status: SponsorStatus;
  remainingMs: number;
  expiresAt: string | null;
  activatedAt: string | null;
  views: number;
  lastDevice: string;
  revoked: boolean;
  accessMinutes: number;
};

const ADMIN_FILTERS: Array<'ALL' | SponsorStatus | 'REVOKED'> = [
  'ALL',
  'ACTIVE',
  'UNUSED',
  'EXPIRED',
  'REVOKED',
];

function mapSponsor(raw: SponsorPayload): SponsorRecord {
  return {
    code: raw.code,
    sponsorName: raw.sponsorName,
    status: raw.status,
    remainingMs: raw.remainingMs,
    expiresAt: raw.expiresAt ? Date.parse(raw.expiresAt) : null,
    activatedAt: raw.activatedAt,
    views: raw.views,
    lastDevice: raw.lastDevice || '—',
    revoked: raw.revoked,
    accessMinutes: raw.accessMinutes,
  };
}

export default function App() {
  const [viewState, setViewState] = useState<ViewState>('GATEKEEPER');
  const [codeInput, setCodeInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [lightsOff, setLightsOff] = useState(false);
  const [lowFx, setLowFx] = useState(false);
  const [isErrorGlitching, setIsErrorGlitching] = useState(false);
  const [isEnteringChamber, setIsEnteringChamber] = useState(false);
  const [sponsorRegistry, setSponsorRegistry] = useState<SponsorRecord[]>([]);
  const [welcomeSponsor, setWelcomeSponsor] = useState<{
    sponsorName: string;
    code: string;
    isFirstActivation: boolean;
  } | null>(null);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminFilter, setAdminFilter] = useState<'ALL' | SponsorStatus | 'REVOKED'>('ALL');
  const [localTick, setLocalTick] = useState(() => Date.now());
  const [clock, setClock] = useState({ serverNow: 0, syncedAt: 0 });
  const [confirmActionModal, setConfirmActionModal] = useState<ConfirmAction | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<ActiveSession>({
    code: '',
    sponsorName: '',
    expiresAt: 0,
    expiredTimestamp: null,
  });
  const [activeTab, setActiveTab] = useState('statement');
  const [hlsUrl, setHlsUrl] = useState<string | null>(null);
  const [issueName, setIssueName] = useState('');
  const [issueCode, setIssueCode] = useState('');
  const [issueMinutes, setIssueMinutes] = useState('');
  const [issueBusy, setIssueBusy] = useState(false);
  const [issueNotice, setIssueNotice] = useState('');
  const [adminError, setAdminError] = useState('');
  const [logsModal, setLogsModal] = useState<LogsModal | null>(null);

  const phonePreview = false;
  const playerRef = useRef<FilmPlayerHandle>(null);
  const hlsUrlRef = useRef<string | null>(null);
  const tokenAppliedAt = useRef(0);
  const elapsedProbe = useRef(false);
  const refreshSessionRef = useRef<(force?: boolean) => Promise<void>>(async () => {});
  const refreshSponsorsRef = useRef<() => Promise<void>>(async () => {});

  const nowTick = clock.syncedAt ? clock.serverNow + (localTick - clock.syncedAt) : localTick;

  const applyServerNow = (iso: string) => {
    const syncedAt = Date.now();
    const serverNow = Date.parse(iso);
    if (Number.isNaN(serverNow)) return;
    setClock({ serverNow, syncedAt });
    setLocalTick(syncedAt);
  };

  useEffect(() => {
    const handleContextMenu = (event: globalThis.MouseEvent) => {
      event.preventDefault();
    };
    document.addEventListener('contextmenu', handleContextMenu);
    return () => document.removeEventListener('contextmenu', handleContextMenu);
  }, []);

  useEffect(() => {
    const ticker = setInterval(() => setLocalTick(Date.now()), 1000);
    return () => clearInterval(ticker);
  }, []);

  const triggerRejectionGlitch = (message: string) => {
    setErrorMessage(message);
    setIsErrorGlitching(false);
    requestAnimationFrame(() => setIsErrorGlitching(true));
    setTimeout(() => setIsErrorGlitching(false), 650);
  };

  async function refreshSponsors() {
    try {
      const response = await fetch('/api/admin/sponsors', { cache: 'no-store' });
      if (response.status === 401 || response.status === 403) {
        setViewState('GATEKEEPER');
        return;
      }
      if (!response.ok) return;
      const data = await response.json();
      applyServerNow(data.serverNow);
      setSponsorRegistry((data.sponsors as SponsorPayload[]).map(mapSponsor));
    } catch {
      // The next poll retries. A background failure should not cover the ledger.
    }
  }

  async function refreshSession(force = false) {
    let response: Response;
    try {
      response = await fetch('/api/session/heartbeat', { cache: 'no-store' });
    } catch {
      return;
    }
    const data = await response.json().catch(() => ({}));
    if (response.status === 403) {
      playerRef.current?.halt();
      setHlsUrl(null);
      hlsUrlRef.current = null;
      setActiveSession((prev) => ({
        code: data.code || prev.code,
        sponsorName: data.sponsorName || prev.sponsorName,
        expiresAt: Date.now(),
        expiredTimestamp: 'TERMINATED BY DIRECTORATE',
      }));
      setLightsOff(false);
      setViewState('REVOKED');
      return;
    }
    if (response.status === 410) {
      playerRef.current?.halt();
      setHlsUrl(null);
      hlsUrlRef.current = null;
      setActiveSession((prev) => ({
        code: data.code || prev.code,
        sponsorName: data.sponsorName || prev.sponsorName,
        expiresAt: Date.now(),
        expiredTimestamp: 'WINDOW CONCLUDED',
      }));
      setLightsOff(false);
      setViewState('EXPIRED');
      return;
    }
    if (response.status === 401) {
      playerRef.current?.halt();
      setHlsUrl(null);
      hlsUrlRef.current = null;
      setLightsOff(false);
      setViewState('GATEKEEPER');
      if (data?.status === 'SUPERSEDED') setErrorMessage(data.error);
      return;
    }
    if (!response.ok || !data.expiresAt) return;
    applyServerNow(data.serverNow);
    setActiveSession((prev) => ({
      code: data.code || prev.code,
      sponsorName: data.sponsorName || prev.sponsorName,
      expiresAt: Date.parse(data.expiresAt),
      expiredTimestamp: null,
    }));
    applyPlaybackUrl(typeof data.refreshedHlsUrl === 'string' ? data.refreshedHlsUrl : null, force);
  }

  function applyPlaybackUrl(url: string | null, force = false) {
    if (!url) {
      hlsUrlRef.current = null;
      tokenAppliedAt.current = 0;
      setHlsUrl(null);
      return;
    }
    const age = Date.now() - tokenAppliedAt.current;
    if (force || !hlsUrlRef.current || age > PLAYBACK_REFRESH_AFTER_MS) {
      hlsUrlRef.current = url;
      tokenAppliedAt.current = Date.now();
      setHlsUrl(url);
    }
  }

  refreshSessionRef.current = refreshSession;
  refreshSponsorsRef.current = refreshSponsors;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const admin = await fetch('/api/admin/sponsors', { cache: 'no-store' });
        if (cancelled) return;
        if (admin.ok) {
          const data = await admin.json();
          applyServerNow(data.serverNow);
          setSponsorRegistry((data.sponsors as SponsorPayload[]).map(mapSponsor));
          setViewState('ADMIN');
          return;
        }
        const heartbeat = await fetch('/api/session/heartbeat', { cache: 'no-store' });
        if (cancelled) return;
        if (heartbeat.ok) {
          const data = await heartbeat.json();
          applyServerNow(data.serverNow);
          applyPlaybackUrl(typeof data.refreshedHlsUrl === 'string' ? data.refreshedHlsUrl : null, true);
          setActiveSession({
            code: data.code,
            sponsorName: data.sponsorName,
            expiresAt: Date.parse(data.expiresAt),
            expiredTimestamp: null,
          });
          setViewState('SCREENING');
          return;
        }
        if (heartbeat.status === 403 || heartbeat.status === 410) {
          const data = await heartbeat.json().catch(() => ({}));
          setActiveSession({
            code: data.code || '',
            sponsorName: data.sponsorName || '',
            expiresAt: Date.now(),
            expiredTimestamp: heartbeat.status === 410 ? 'WINDOW CONCLUDED' : 'TERMINATED BY DIRECTORATE',
          });
          setViewState(heartbeat.status === 410 ? 'EXPIRED' : 'REVOKED');
        }
      } catch {
        // The gate stays up when the API cannot be reached.
      }
    })();
    return () => {
      cancelled = true;
    };
    // Session restore runs once on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (viewState !== 'SCREENING') return;
    const ping = () => {
      void refreshSessionRef.current(false);
    };
    const id = setInterval(ping, HEARTBEAT_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') ping();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [viewState]);

  useEffect(() => {
    if (viewState !== 'ADMIN') return;
    void refreshSponsorsRef.current();
    const id = setInterval(() => {
      void refreshSponsorsRef.current();
    }, ADMIN_POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [viewState]);

  const remainingMs = Math.max(0, activeSession.expiresAt - nowTick);

  useEffect(() => {
    if (viewState !== 'SCREENING' || remainingMs > 0) {
      elapsedProbe.current = false;
      return;
    }
    if (elapsedProbe.current) return;
    elapsedProbe.current = true;
    void refreshSessionRef.current(false);
  }, [viewState, remainingMs]);

  const handleCodeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const rawCode = codeInput.trim();
    if (!rawCode) {
      triggerRejectionGlitch('KEY REQUIRED.');
      return;
    }
    setIsVerifying(true);
    setErrorMessage('');
    try {
      const response = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: rawCode }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 429 || response.status === 401 || response.status === 400) {
        triggerRejectionGlitch(data.error || 'ACCESS DENIED // INVALID KEY.');
        return;
      }
      if (response.status === 403) {
        setIsEnteringChamber(true);
        window.setTimeout(() => {
          setIsEnteringChamber(false);
          setActiveSession({
            code: data.code || rawCode.toUpperCase(),
            sponsorName: data.sponsorName || '',
            expiresAt: Date.now(),
            expiredTimestamp: 'TERMINATED BY DIRECTORATE',
          });
          setViewState('REVOKED');
        }, 420);
        return;
      }
      if (response.status === 410) {
        setIsEnteringChamber(true);
        window.setTimeout(() => {
          setIsEnteringChamber(false);
          setActiveSession({
            code: data.code || rawCode.toUpperCase(),
            sponsorName: data.sponsorName || '',
            expiresAt: Date.now(),
            expiredTimestamp: 'WINDOW CONCLUDED',
          });
          setViewState('EXPIRED');
        }, 420);
        return;
      }
      if (!response.ok || !data.role) {
        triggerRejectionGlitch(data.error || 'SERVICE UNAVAILABLE.');
        return;
      }
      if (data.role === 'ADMIN') {
        setIsEnteringChamber(true);
        window.setTimeout(() => {
          setIsEnteringChamber(false);
          setCodeInput('');
          setViewState('ADMIN');
        }, 380);
        return;
      }
      applyServerNow(data.session.serverNow);
      applyPlaybackUrl(data.playback?.hlsUrl ?? null, true);
      const nextSession: ActiveSession = {
        code: data.session.code,
        sponsorName: data.session.sponsorName,
        expiresAt: Date.parse(data.session.expiresAt),
        expiredTimestamp: null,
      };
      setWelcomeSponsor({
        sponsorName: data.session.sponsorName,
        code: data.session.code,
        isFirstActivation: Boolean(data.isFirstActivation),
      });
      window.setTimeout(() => {
        setIsEnteringChamber(true);
        window.setTimeout(() => {
          setIsEnteringChamber(false);
          setWelcomeSponsor(null);
          setActiveSession(nextSession);
          setCodeInput('');
          setViewState('SCREENING');
        }, 420);
      }, 2200);
    } catch {
      triggerRejectionGlitch('UPLINK FAILED // RETRY.');
    } finally {
      setIsVerifying(false);
    }
  };

  const requestSponsorRevokeToggle = (sponsor: SponsorRecord) => {
    setConfirmActionModal({
      code: sponsor.code,
      sponsorName: sponsor.sponsorName,
      action: sponsor.revoked ? 'RESTORE' : 'KILL',
    });
  };

  const executeConfirmedRevokeToggle = async () => {
    if (!confirmActionModal) return;
    setAdminError('');
    try {
      const response = await fetch(
        `/api/admin/sponsors/${encodeURIComponent(confirmActionModal.code)}/toggle-revoke`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: confirmActionModal.action }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (data.serverNow) applyServerNow(data.serverNow);
      if (data.sponsor) {
        const mapped = mapSponsor(data.sponsor as SponsorPayload);
        setSponsorRegistry((prev) => prev.map((item) => (item.code === mapped.code ? mapped : item)));
      } else if (!response.ok) {
        setAdminError(data.error || 'OVERRIDE FAILED.');
      }
      if (!response.ok && data.error && data.sponsor) setAdminError(data.error);
      setConfirmActionModal(null);
    } catch {
      setAdminError('UPLINK FAILED // RETRY.');
    }
  };

  const handleLockSession = async () => {
    playerRef.current?.halt();
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // The gate is local even if the network drop fails.
    }
    setLightsOff(false);
    setWelcomeSponsor(null);
    setHlsUrl(null);
    hlsUrlRef.current = null;
    setViewState('GATEKEEPER');
    setCodeInput('');
    setErrorMessage('');
  };

  const handleCopyWatermarkId = (code: string) => {
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 1800);
    const write = navigator.clipboard?.writeText(code);
    if (write) {
      write.catch(() => {
        const textarea = document.createElement('textarea');
        textarea.value = code;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      });
      return;
    }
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
      // The copied badge still confirms the click.
    }
  };

  const issueKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIssueBusy(true);
    setAdminError('');
    setIssueNotice('');
    try {
      const payload: { sponsorName: string; code?: string; accessMinutes?: number } = {
        sponsorName: issueName.trim(),
      };
      if (issueCode.trim()) payload.code = issueCode.trim();
      if (issueMinutes.trim()) payload.accessMinutes = Number(issueMinutes.trim());
      const response = await fetch('/api/admin/sponsors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setAdminError(data.error || 'ISSUE FAILED.');
        return;
      }
      setIssueName('');
      setIssueCode('');
      setIssueMinutes('');
      setIssueNotice(`ISSUED // ${data.sponsor.code} // ${data.sponsor.accessMinutes} MIN`);
      if (data.serverNow) applyServerNow(data.serverNow);
      if (data.sponsor) {
        const mapped = mapSponsor(data.sponsor as SponsorPayload);
        setSponsorRegistry((prev) => [...prev, mapped]);
      }
      void refreshSponsorsRef.current();
    } catch {
      setAdminError('UPLINK FAILED // RETRY.');
    } finally {
      setIssueBusy(false);
    }
  };

  const openLogs = async (sponsor: SponsorRecord) => {
    setLogsModal({
      code: sponsor.code,
      sponsorName: sponsor.sponsorName,
      logs: [],
      loading: true,
      error: '',
    });
    try {
      const response = await fetch(`/api/admin/sponsors/${encodeURIComponent(sponsor.code)}/logs`, {
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setLogsModal({
          code: sponsor.code,
          sponsorName: sponsor.sponsorName,
          logs: [],
          loading: false,
          error: data.error || 'LOGS UNAVAILABLE.',
        });
        return;
      }
      setLogsModal({
        code: data.code,
        sponsorName: data.sponsorName,
        logs: data.logs,
        loading: false,
        error: '',
      });
    } catch {
      setLogsModal({
        code: sponsor.code,
        sponsorName: sponsor.sponsorName,
        logs: [],
        loading: false,
        error: 'UPLINK FAILED // RETRY.',
      });
    }
  };

  const { days, hours, minutes, seconds } = formatCountdown(remainingMs);
  const isTheaterDimmed = viewState === 'SCREENING' && lightsOff;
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
                  {viewState === 'SCREENING' && 'WINDOW ACTIVE'}
                  {viewState === 'EXPIRED' && 'SESSION TERMINATED'}
                  {viewState === 'REVOKED' && 'SECURITY OVERRIDE // REVOKED'}
                </span>
              )}

              {/* Global Low FX / Performance Toggle (Available on all views) */}
              <button
                type="button"
                onClick={() => setLowFx(!lowFx)}
                title="Reduce visual effects for smoother playback while keeping security and watermarks active"
                className={`font-mono text-[9px] sm:text-[10px] tracking-[0.14em] sm:tracking-[0.22em] uppercase px-2 sm:px-2.5 min-h-11 border transition-colors cursor-pointer shrink-0 touch-manipulation ${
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
                  className="border border-[#C8102E]/60 hover:bg-[#C8102E] text-[#C8102E] hover:text-[#181816] font-mono text-[9px] sm:text-[10px] tracking-[0.14em] sm:tracking-[0.22em] uppercase px-2 sm:px-3 min-h-11 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 touch-manipulation"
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
          <div className="relative flex-1 w-full flex items-center justify-center">
            {!phonePreview && (
              <div className="pointer-events-none absolute inset-0 z-0 hidden items-center justify-between px-2 lg:flex xl:px-8">
                <Image
                  src="/logos/LXK%20-%20MAIN%20LOGO%20-%20WHITE.png"
                  alt="LXK Productions"
                  width={1080}
                  height={1081}
                  sizes="(min-width: 1280px) 192px, 128px"
                  className="h-32 w-32 object-contain opacity-50 xl:h-48 xl:w-48"
                />
                <Image
                  src="/logos/STUDIO%20BYTES%20LOGO%20-%20WHITE%20RED.png"
                  alt="Studio Bytes"
                  width={4000}
                  height={4412}
                  sizes="(min-width: 1280px) 192px, 128px"
                  className="h-32 w-32 object-contain opacity-50 xl:h-48 xl:w-48"
                />
              </div>
            )}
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
                    ? 'INITIALIZING SCREENING WINDOW...'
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
                      aria-label="Sponsor access key"
                      autoComplete="off"
                      spellCheck="false"
                      className={`w-full bg-[#181816] border border-[#C8102E]/50 focus:border-[#C8102E] text-center font-mono ${
                        phonePreview ? 'text-base tracking-[0.14em]' : 'text-base sm:text-lg tracking-[0.14em] sm:tracking-[0.28em]'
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
          <FilmPlayer
            ref={playerRef}
            sponsorCode={activeSession.code}
            hlsUrl={hlsUrl}
            lowFx={lowFx}
            onNeedFreshToken={() => {
              void refreshSessionRef.current(true);
            }}
          />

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
                className={`font-mono text-[11px] tracking-[0.22em] uppercase px-4 min-h-11 border flex items-center gap-2 transition-colors cursor-pointer touch-manipulation ${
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
                        WHEN TWO STRANGERS
                      </strong>{' '}
                        are subjected to a seemingly ordinary image test, their spontaneous responses expose how easily perception can be shaped by what we are taught to see.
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
                ACTIVE WINDOWS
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


          <form onSubmit={issueKey} className="bg-[#11110F]/95 border border-[#C8102E]/40 p-4 mb-6 grid grid-cols-1 md:grid-cols-[1.4fr_1fr_0.7fr_auto] gap-3 items-end">
            <label className="block">
              <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#F2F2F0]/45">SPONSOR NAME</span>
              <input
                value={issueName}
                onChange={(event) => setIssueName(event.target.value)}
                placeholder="NAME OR COMPANY"
                aria-label="Sponsor name"
                className="mt-2 w-full bg-[#181816] border border-[#C8102E]/40 focus:border-[#C8102E] text-[#F2F2F0] font-mono text-xs tracking-[0.14em] px-3 py-3 uppercase focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#F2F2F0]/45">KEY (OPTIONAL)</span>
              <input
                value={issueCode}
                onChange={(event) => setIssueCode(event.target.value)}
                placeholder="TR-XXXX-XXXX"
                aria-label="Optional sponsor key"
                className="mt-2 w-full bg-[#181816] border border-[#C8102E]/40 focus:border-[#C8102E] text-[#F2F2F0] font-mono text-xs tracking-[0.14em] px-3 py-3 uppercase focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#F2F2F0]/45">MINUTES</span>
              <input
                value={issueMinutes}
                onChange={(event) => setIssueMinutes(event.target.value)}
                inputMode="numeric"
                placeholder="7200"
                aria-label="Access minutes"
                className="mt-2 w-full bg-[#181816] border border-[#C8102E]/40 focus:border-[#C8102E] text-[#F2F2F0] font-mono text-xs tracking-[0.14em] px-3 py-3 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={issueBusy}
              className="bg-[#C8102E] hover:bg-[#e01435] disabled:opacity-60 text-[#181816] font-black text-xs tracking-[0.18em] uppercase px-4 py-3"
            >
              {issueBusy ? 'ISSUING...' : 'ISSUE KEY'}
            </button>
            {(issueNotice || adminError) && (
              <p className={`md:col-span-4 font-mono text-[11px] tracking-[0.16em] uppercase ${adminError ? 'text-[#C8102E]' : 'text-[#22C55E]'}`}>
                {adminError || issueNotice}
              </p>
            )}
          </form>

          {/* Anti-Piracy Key Lookup & Status Filter */}
          <div className="bg-[#11110F]/95 border border-[#C8102E]/40 p-4 mb-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#C8102E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="TRACE KEY OR SPONSOR..."
                aria-label="Trace key or sponsor"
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
                        <span className="text-[#F2F2F0]/45 text-xs">{t.days}D : {t.hours}H : {t.minutes}M : {t.seconds}S STANDBY</span>
                      ) : (
                        <span className="text-[#F2F2F0]/35 text-xs">00D:00H:00M:00S</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void openLogs(sponsor)}
                    className="w-full flex items-center justify-between gap-2 pt-2 border-t border-[#C8102E]/20 text-[11px] text-[#F2F2F0]/60 hover:text-[#C8102E] cursor-pointer"
                  >
                    <span>LOGS // PLAYS: {sponsor.views}</span>
                    <span className="truncate max-w-[175px]">{sponsor.lastDevice}</span>
                  </button>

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
                            {t.days}D : {t.hours}H : {t.minutes}M : {t.seconds}S STANDBY
                          </span>
                        ) : (
                          <span className="text-[#F2F2F0]/35 tracking-widest">
                            00D : 00H : 00M : 00S
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-[11px] text-[#F2F2F0]/60">
                        <button
                          type="button"
                          onClick={() => void openLogs(sponsor)}
                          className="text-left hover:text-[#C8102E] cursor-pointer"
                        >
                          <div>LOGS // PLAYS: {sponsor.views}</div>
                          <div className="text-[10px] text-[#F2F2F0]/40 truncate max-w-[220px]">
                            {sponsor.lastDevice}
                          </div>
                        </button>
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
              PRE-ACCESS WINDOW CONCLUDED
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


      {logsModal && (
        <div className="fixed inset-0 z-50 bg-[#080807]/90 backdrop-blur-sm flex items-center justify-center px-4">
          <div className="max-w-lg w-full bg-[#11110F] border-2 border-[#C8102E] p-6 sm:p-8 shadow-[0_0_70px_rgba(200,16,46,0.35)] relative max-h-[80vh] overflow-y-auto">
            <div className="font-mono text-xs tracking-[0.24em] uppercase text-[#C8102E] mb-2">DEVICE LOGS</div>
            <h3 className="text-xl font-black uppercase tracking-tight text-[#F2F2F0]">{logsModal.sponsorName}</h3>
            <p className="mt-1 font-mono text-xs text-[#C8102E]">{logsModal.code}</p>
            {logsModal.loading && <p className="mt-4 font-mono text-xs tracking-[0.16em] uppercase text-[#F2F2F0]/60">READING LEDGER...</p>}
            {logsModal.error && <p className="mt-4 font-mono text-xs tracking-[0.16em] uppercase text-[#C8102E]">{logsModal.error}</p>}
            {!logsModal.loading && !logsModal.error && logsModal.logs.length === 0 && (
              <p className="mt-4 font-mono text-xs tracking-[0.16em] uppercase text-[#F2F2F0]/50">NO EVENTS YET.</p>
            )}
            <ul className="mt-4 space-y-2">
              {logsModal.logs.map((entry) => (
                <li key={entry.id} className="bg-[#181816] border border-[#C8102E]/30 px-3 py-2 font-mono text-[11px] text-[#F2F2F0]/80">
                  <div className="text-[#C8102E]">{entry.eventType}</div>
                  <div>{entry.deviceInfo}</div>
                  <div className="text-[#F2F2F0]/45">{entry.createdAt}{entry.ipHashPrefix ? ` // ${entry.ipHashPrefix}` : ''}</div>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setLogsModal(null)}
              className="mt-5 w-full py-3 border border-[#F2F2F0]/25 text-[#F2F2F0]/80 font-mono text-xs tracking-[0.2em] uppercase"
            >
              CLOSE
            </button>
          </div>
        </div>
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
        <footer className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-8 pb-8 pt-4 text-center space-y-1.5 border-t border-[#C8102E]/15">
          {viewState === 'SCREENING' && (
            <p
              className={`font-mono ${
                phonePreview ? 'text-[9px] tracking-[0.12em]' : 'text-[9px] sm:text-[10px] tracking-[0.12em] sm:tracking-[0.22em]'
              } uppercase text-[#F2F2F0]/55 leading-relaxed`}
            >
              SYSTEMS &amp; UI BY // JOHN HARRY PASCUAL &amp; PAUL WILSON TAN
            </p>
          )}
          <div className="flex justify-center gap-8 py-3 lg:hidden" aria-label="Production logos">
            <Image
              src="/logos/LXK%20-%20MAIN%20LOGO%20-%20WHITE.png"
              alt="LXK Productions"
              width={1080}
              height={1081}
              className="h-14 w-14 object-contain opacity-50"
            />
            <Image
              src="/logos/STUDIO%20BYTES%20LOGO%20-%20WHITE%20RED.png"
              alt="Studio Bytes"
              width={4000}
              height={4412}
              className="h-14 w-14 object-contain opacity-50"
            />
          </div>
          <p
            className={`font-mono ${
              phonePreview ? 'text-[9px] tracking-[0.12em]' : 'text-[9px] sm:text-[10px] tracking-[0.12em] sm:tracking-[0.22em]'
            } uppercase text-[#C8102E]/75`}
          >
            © 2026 LEXIKAM PRODUCTIONS // ALL RIGHTS RESERVED
          </p>
        </footer>
      )}
      </div>
    </div>
  );
}