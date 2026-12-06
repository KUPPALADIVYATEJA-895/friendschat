import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Eye,
  EyeOff,
  X,
  RefreshCw,
  Trash2,
  LogOut,
  Lock,
  Copy,
  Check,
  LayoutGrid,
  Radio,
  ListFilter,
  Search,
  Monitor,
  Smartphone,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import type { AdminMonitoringData } from '../types.ts';
import { safeGetStorage, safeSetStorage } from '../utils/safeStorage.ts';

interface AdminPortalProps {
  isOpen: boolean;
  onClose: () => void;
}

type PortalSection = 'overview' | 'rooms' | 'activity';
type ActivityRange = 'all' | 'today' | 'yesterday' | '1week' | '1month';

export const AdminPortal: React.FC<AdminPortalProps> = ({ isOpen, onClose }) => {
  // Auth state - Password authentication (admin1234)
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('fc_admin_token') || null;
    } catch {
      return null;
    }
  });
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  // Navigation & view filters
  const [activeSection, setActiveSection] = useState<PortalSection>('overview');
  const [roomSearch, setRoomSearch] = useState('');
  const [activitySearch, setActivitySearch] = useState('');
  const [timeFilter, setTimeFilter] = useState<ActivityRange>('all');
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  // Telemetry state
  const [data, setData] = useState<AdminMonitoringData | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedDateIndex, setSelectedDateIndex] = useState<number | null>(null);
  const pauseSelfPingRef = useRef(false);

  // Resume normal visitor heartbeats once the admin closes the portal after a Clear All
  useEffect(() => {
    if (!isOpen) {
      pauseSelfPingRef.current = false;
    }
  }, [isOpen]);

  // Periodic FriendChat user heartbeat (tracks real active users & saves daily/weekly/monthly reports)
  useEffect(() => {
    const pingSession = async () => {
      if (pauseSelfPingRef.current) return;
      try {
        let vId = safeGetStorage('fc_visitor_id');
        if (!vId) {
          vId = 'v_' + Math.random().toString(36).substring(2, 11);
          safeSetStorage('fc_visitor_id', vId);
        }
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
          navigator.userAgent
        );
        await fetch('/api/analytics/ping', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ visitorId: vId, isMobile }),
        });
      } catch {}
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        pingSession();
      }
    };

    pingSession();
    const interval = setInterval(pingSession, 25000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Fetch admin monitoring statistics
  const fetchStats = useCallback(async () => {
    if (!adminToken) return;
    setIsRefreshing(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/stats', {
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      });
      if (res.status === 401) {
        setAdminToken(null);
        try {
          sessionStorage.removeItem('fc_admin_token');
        } catch {}
        setErrorMsg('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok) throw new Error('Unable to load monitoring metrics');
      const stats = (await res.json()) as AdminMonitoringData;
      setData(stats);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to reach monitoring service';
      setErrorMsg(message);
    } finally {
      setIsRefreshing(false);
    }
  }, [adminToken]);

  // Poll stats when open and authenticated
  useEffect(() => {
    if (isOpen && adminToken) {
      fetchStats();
      const timer = setInterval(fetchStats, 10000);
      return () => clearInterval(timer);
    }
  }, [isOpen, adminToken, fetchStats]);

  // Password sign-in
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setErrorMsg('Please enter the admin password.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: password.trim() }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Incorrect password.');

      setAdminToken(json.token);
      try {
        sessionStorage.setItem('fc_admin_token', json.token);
      } catch {}
      setPassword('');
      setErrorMsg(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Incorrect password.';
      setErrorMsg(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Sign out
  const handleLogout = () => {
    setAdminToken(null);
    try {
      sessionStorage.removeItem('fc_admin_token');
    } catch {}
    setPassword('');
    setConfirmingReset(false);
    setSuccessMsg(null);
    setErrorMsg(null);
    setActiveSection('overview');
  };

  // Clear all monitoring data (two-step inline confirmation)
  const handleResetData = async () => {
    if (!adminToken) return;
    if (!confirmingReset) {
      setConfirmingReset(true);
      return;
    }

    setConfirmingReset(false);
    try {
      pauseSelfPingRef.current = true;
      const res = await fetch('/api/admin/reset-data', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        setSelectedDateIndex(null);
        if (json?.stats) {
          setData(json.stats);
        } else {
          await fetchStats();
        }
        setSuccessMsg('All monitoring data cleared and saved.');
        setTimeout(() => setSuccessMsg(null), 3000);
      }
    } catch {
      pauseSelfPingRef.current = false;
      setErrorMsg('Failed to clear monitoring data.');
    }
  };

  // Copy direct room link
  const handleCopyLink = (linkId: string, url: string) => {
    const fullUrl = url.startsWith('http') ? url : `${window.location.origin}${url}`;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedLinkId(linkId);
    setTimeout(() => {
      setCopiedLinkId((prev) => (prev === linkId ? null : prev));
    }, 2200);
  };

  const cleanHostName = (rawHost?: string) => {
    if (!rawHost || !rawHost.trim() || rawHost.trim().toLowerCase() === 'anonymous host') {
      return 'Room Host';
    }
    const trimmed = rawHost.trim();
    if (trimmed.includes('@')) {
      const handle = trimmed.split('@')[0];
      return handle.replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    }
    return trimmed;
  };

  const formatTimeAgo = (timestamp: number) => {
    const diffSec = Math.floor((Date.now() - timestamp) / 1000);
    if (diffSec < 60) return `${Math.max(1, diffSec)}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHrs = Math.floor(diffMin / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  if (!isOpen) return null;

  // Derived analytics metrics
  const daysList = data?.visitorsLast14Days || [];
  const defaultLastIndex = Math.max(0, daysList.length - 1);
  const activeDateIndex =
    selectedDateIndex !== null && selectedDateIndex >= 0 && selectedDateIndex < daysList.length
      ? selectedDateIndex
      : defaultLastIndex;

  const selectedDateRecord = daysList[activeDateIndex] || null;
  const isTodaySelected = activeDateIndex === defaultLastIndex;

  const maxDailyVisits = Math.max(4, ...daysList.map((d) => d.count));

  const desktopCount = data?.deviceSplit?.desktop ?? 0;
  const mobileCount = data?.deviceSplit?.mobile ?? 0;
  const deviceTotal = data?.deviceSplit?.total ?? 0;
  const desktopPct = deviceTotal > 0 ? Math.round((desktopCount / deviceTotal) * 100) : 0;
  const mobilePct = deviceTotal > 0 ? 100 - desktopPct : 0;

  const ringCircumference = 2 * Math.PI * 38; // ~238.76
  const desktopDash = deviceTotal > 0 ? (desktopCount / deviceTotal) * ringCircumference : 0;
  const mobileDash = deviceTotal > 0 ? (mobileCount / deviceTotal) * ringCircumference : 0;

  const activeRoomsList = (data?.topRooms || []).filter((room) => {
    const q = roomSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      room.name.toLowerCase().includes(q) ||
      cleanHostName(room.hostName).toLowerCase().includes(q)
    );
  });

  const filteredActivities = (data?.recentActivity || []).filter((act) => {
    const now = Date.now();
    const diff = now - act.timestamp;
    const oneDay = 24 * 60 * 60 * 1000;

    if (timeFilter === 'today' && diff > oneDay) return false;
    if (timeFilter === 'yesterday' && (diff <= oneDay || diff > 2 * oneDay)) return false;
    if (timeFilter === '1week' && diff > 7 * oneDay) return false;
    if (timeFilter === '1month' && diff > 30 * oneDay) return false;

    const q = activitySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (act.roomName || '').toLowerCase().includes(q) ||
      act.title.toLowerCase().includes(q) ||
      act.detail.toLowerCase().includes(q) ||
      cleanHostName(act.hostName).toLowerCase().includes(q)
    );
  });

  const weeklyMax = Math.max(1, ...(data?.weeklyReport || []).map((w) => w.count));
  const monthlyMax = Math.max(1, ...(data?.monthlyReport || []).map((m) => m.count));

  const sectionMeta: Record<PortalSection, { title: string; subtitle: string }> = {
    overview: {
      title: 'Overview',
      subtitle: 'Live FriendChat users, daily trends, and saved reports',
    },
    rooms: {
      title: 'Active Rooms',
      subtitle: 'Currently active rooms and invite links',
    },
    activity: {
      title: 'Activity Log',
      subtitle: 'Recent room creation, joins, and session events',
    },
  };

  return (
    <div
      id="admin-monitoring-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/75 overflow-y-auto not-italic"
    >
      <div
        id="admin-monitoring-modal"
        className="relative w-full max-w-6xl my-auto rounded-2xl bg-[#20251F] border border-[#41483E] text-[#EAE8DE] overflow-hidden flex flex-col max-h-[92vh] shadow-2xl not-italic"
      >
        {!adminToken ? (
          /* FLAT CHARCOAL & SAGE SIGN-IN VIEW */
          <div className="relative p-6 sm:p-12 flex flex-col items-center justify-center min-h-[460px] bg-[#20251F]">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close monitoring portal"
              className="absolute top-4 right-4 p-2 rounded-lg bg-[#272D27] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] hover:border-[#78866B] transition-colors cursor-pointer not-italic"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-full max-w-sm flex flex-col">
              <div className="w-11 h-11 rounded-xl bg-[#30392F] border border-[#41483E] flex items-center justify-center mb-5">
                <Lock className="w-5 h-5 text-[#78A88A]" />
              </div>

              <h2 className="text-xl font-semibold text-[#EAE8DE] tracking-tight mb-1">
                Monitoring Portal
              </h2>
              <p className="text-sm text-[#A9AEA2] mb-6">
                Enter the admin password to view live site analytics and room activity.
              </p>

              {errorMsg && (
                <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#2A2220] border border-[#B58B69]/50 text-[#EAE8DE] text-xs flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-[#B58B69]" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handlePasswordLogin} className="flex flex-col gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="admin-portal-password"
                      className="text-xs font-medium text-[#EAE8DE]"
                    >
                      Admin Password
                    </label>
                    <span className="text-xs font-mono text-[#A9AEA2]">admin1234</span>
                  </div>

                  <div className="relative">
                    <input
                      id="admin-portal-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      autoFocus
                      required
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#272D27] border border-[#41483E] text-[#EAE8DE] placeholder:text-[#A9AEA2]/60 text-sm focus:outline-none focus:border-[#78866B] not-italic"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A9AEA2] hover:text-[#EAE8DE] cursor-pointer not-italic"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !password}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#78866B] hover:bg-[#879779] text-[#EAE8DE] font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40 not-italic"
                >
                  {isLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* FRESH MONITORING WORKSPACE (60-30-10 DEEP CHARCOAL + FOREST GREY + SAGE) */
          <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden bg-[#20251F]">
            {/* Left Sidebar Navigation (Desktop) */}
            <aside className="hidden md:flex md:w-56 shrink-0 flex-col justify-between bg-[#272D27] border-r border-[#41483E] p-4">
              <div>
                <div className="px-2.5 pt-1 pb-5 border-b border-[#41483E]">
                  <div className="text-sm font-semibold text-[#EAE8DE] tracking-tight">
                    Monitoring Portal
                  </div>
                  <div className="text-xs text-[#A9AEA2] mt-0.5">Site &amp; Room Analytics</div>
                </div>

                <nav className="mt-4 flex flex-col gap-1" aria-label="Monitoring sections">
                  <button
                    type="button"
                    onClick={() => setActiveSection('overview')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap not-italic ${
                      activeSection === 'overview'
                        ? 'bg-[#30392F] text-[#EAE8DE] border border-[#41483E]'
                        : 'text-[#A9AEA2] hover:text-[#EAE8DE] hover:bg-[#30392F]/50 border border-transparent'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4 shrink-0 text-[#78A88A]" />
                    <span>Overview</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('rooms')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap not-italic ${
                      activeSection === 'rooms'
                        ? 'bg-[#30392F] text-[#EAE8DE] border border-[#41483E]'
                        : 'text-[#A9AEA2] hover:text-[#EAE8DE] hover:bg-[#30392F]/50 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Radio className="w-4 h-4 shrink-0 text-[#78A88A]" />
                      <span>Active Rooms</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#A9AEA2]">
                      {data?.topRooms?.length ?? 0}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('activity')}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap not-italic ${
                      activeSection === 'activity'
                        ? 'bg-[#30392F] text-[#EAE8DE] border border-[#41483E]'
                        : 'text-[#A9AEA2] hover:text-[#EAE8DE] hover:bg-[#30392F]/50 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <ListFilter className="w-4 h-4 shrink-0 text-[#78A88A]" />
                      <span>Activity Log</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#A9AEA2]">
                      {data?.recentActivity?.length ?? 0}
                    </span>
                  </button>
                </nav>
              </div>

              <div className="pt-4 border-t border-[#41483E]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-[#A9AEA2] hover:text-[#EAE8DE] hover:bg-[#30392F] transition-colors cursor-pointer not-italic"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Sign Out</span>
                </button>
              </div>
            </aside>

            {/* Right Main Viewport */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0">
              {/* Top Header Bar */}
              <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#41483E] bg-[#20251F]">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <h1 className="text-lg font-semibold text-[#EAE8DE] tracking-tight truncate">
                      {sectionMeta[activeSection].title}
                    </h1>
                    <span className="text-xs text-[#A9AEA2] flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          (data?.liveNow ?? 0) > 0 ? 'bg-[#78A88A]' : 'bg-[#41483E]'
                        }`}
                      />
                      <span className="font-mono tabular-nums text-[#EAE8DE]">
                        {data?.liveNow ?? 0}
                      </span>
                      <span>live now</span>
                    </span>
                  </div>
                  <p className="text-xs text-[#A9AEA2] mt-0.5 hidden sm:block">
                    {sectionMeta[activeSection].subtitle}
                  </p>
                </div>

                {/* Action Controls */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={fetchStats}
                    disabled={isRefreshing}
                    title="Refresh data"
                    className="p-2 rounded-lg bg-[#272D27] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] hover:border-[#78866B] transition-colors cursor-pointer disabled:opacity-50 not-italic"
                  >
                    <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                  </button>

                  <button
                    id="btn-clear-all-monitoring"
                    type="button"
                    onClick={handleResetData}
                    onBlur={() => setConfirmingReset(false)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap not-italic ${
                      confirmingReset
                        ? 'bg-[#B58B69] border-[#B58B69] text-[#20251F]'
                        : 'bg-[#272D27] border-[#41483E] text-[#EAE8DE] hover:border-[#B58B69] hover:text-[#B58B69]'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{confirmingReset ? 'Confirm clear all' : 'Clear all'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Sign Out"
                    className="md:hidden p-2 rounded-lg bg-[#272D27] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] transition-colors cursor-pointer not-italic"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close portal"
                    className="p-2 rounded-lg bg-[#272D27] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] hover:border-[#78866B] transition-colors cursor-pointer not-italic"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </header>

              {/* Mobile Navigation Tabs */}
              <div className="md:hidden flex items-center gap-1 px-4 py-2 bg-[#272D27] border-b border-[#41483E]">
                {(
                  [
                    { id: 'overview', label: 'Overview' },
                    { id: 'rooms', label: `Rooms (${data?.topRooms?.length ?? 0})` },
                    { id: 'activity', label: `Activity (${data?.recentActivity?.length ?? 0})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSection(tab.id)}
                    className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap not-italic ${
                      activeSection === tab.id
                        ? 'bg-[#78866B] text-[#EAE8DE]'
                        : 'text-[#A9AEA2] hover:text-[#EAE8DE]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Scrollable Content Area */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                {/* Inline Feedback Banner */}
                {successMsg && (
                  <div className="px-4 py-2.5 rounded-lg bg-[#30392F] border border-[#78A88A]/50 text-[#EAE8DE] text-xs flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#78A88A] shrink-0" />
                      <span>{successMsg}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSuccessMsg(null)}
                      className="text-[#A9AEA2] hover:text-[#EAE8DE] cursor-pointer not-italic"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div className="px-4 py-2.5 rounded-lg bg-[#2A2220] border border-[#B58B69]/50 text-[#EAE8DE] text-xs flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#B58B69] shrink-0" />
                      <span>{errorMsg}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setErrorMsg(null)}
                      className="text-[#A9AEA2] hover:text-[#EAE8DE] cursor-pointer not-italic"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* SECTION 1: OVERVIEW */}
                {activeSection === 'overview' && (
                  <>
                    {/* 4-Column KPI Row */}
                    <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="p-4 rounded-xl bg-[#30392F] border border-[#41483E]">
                        <div className="text-xs text-[#A9AEA2]">Today</div>
                        <div className="text-2xl font-semibold text-[#EAE8DE] font-mono tabular-nums mt-2">
                          {data?.todayVisitors ?? 0}
                        </div>
                        <div className="text-xs text-[#A9AEA2] mt-1">Unique visitors</div>
                      </div>

                      <div className="p-4 rounded-xl bg-[#30392F] border border-[#41483E]">
                        <div className="text-xs text-[#A9AEA2]">Last 7 Days</div>
                        <div className="text-2xl font-semibold text-[#EAE8DE] font-mono tabular-nums mt-2">
                          {data?.thisWeekVisitors ?? 0}
                        </div>
                        <div className="text-xs text-[#A9AEA2] mt-1">Unique visitors</div>
                      </div>

                      <div className="p-4 rounded-xl bg-[#30392F] border border-[#41483E]">
                        <div className="text-xs text-[#A9AEA2]">This Month</div>
                        <div className="text-2xl font-semibold text-[#EAE8DE] font-mono tabular-nums mt-2">
                          {data?.thisMonthVisitors ?? 0}
                        </div>
                        <div className="text-xs text-[#A9AEA2] mt-1">
                          Last month: <span className="font-mono tabular-nums">{data?.lastMonthVisitors ?? 0}</span>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-[#30392F] border border-[#41483E]">
                        <div className="text-xs text-[#A9AEA2]">Active Rooms</div>
                        <div className="text-2xl font-semibold text-[#78A88A] font-mono tabular-nums mt-2">
                          {data?.topRooms?.length ?? 0}
                        </div>
                        <div className="text-xs text-[#A9AEA2] mt-1">
                          Events logged: <span className="font-mono tabular-nums">{data?.recentActivity?.length ?? 0}</span>
                        </div>
                      </div>
                    </section>

                    {/* Primary Charts Row: 14-Day Visitors + Device Split Donut */}
                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      {/* 14-Day Visitor Bar Chart */}
                      <div className="lg:col-span-8 p-5 rounded-xl bg-[#272D27] border border-[#41483E] flex flex-col justify-between">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#41483E]">
                          <div>
                            <h2 className="text-sm font-semibold text-[#EAE8DE]">
                              Visitors — Last 14 Days
                            </h2>
                            <p className="text-xs text-[#A9AEA2] mt-0.5">
                              Unique FriendChat users per day
                            </p>
                          </div>

                          <div className="flex items-center gap-3 text-xs text-[#A9AEA2]">
                            <span>
                              {selectedDateRecord?.label || 'Today'}
                              {isTodaySelected ? ' (Today)' : ''}:{' '}
                              <span className="text-[#EAE8DE] font-mono tabular-nums font-medium">
                                {selectedDateRecord?.count ?? 0} user(s)
                              </span>
                            </span>
                            {!isTodaySelected && (
                              <button
                                type="button"
                                onClick={() => setSelectedDateIndex(defaultLastIndex)}
                                className="text-[#78A88A] hover:underline cursor-pointer not-italic"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="relative h-48 pt-6 flex items-end gap-1.5 sm:gap-2">
                          {/* Subtle horizontal guide lines */}
                          <div className="absolute inset-x-0 top-6 bottom-6 flex flex-col justify-between pointer-events-none">
                            <div className="border-t border-[#41483E]/50 w-full" />
                            <div className="border-t border-[#41483E]/50 w-full" />
                            <div className="border-t border-[#41483E]/50 w-full" />
                            <div className="border-t border-[#41483E] w-full" />
                          </div>

                          {daysList.map((d, idx) => {
                            const isSelected = activeDateIndex === idx;
                            const barHeightPct =
                              d.count > 0 ? Math.max(12, Math.round((d.count / maxDailyVisits) * 100)) : 4;

                            return (
                              <button
                                key={d.date || idx}
                                type="button"
                                onClick={() => setSelectedDateIndex(idx)}
                                title={`${d.label}: ${d.count} visitors`}
                                className="relative z-10 flex-1 h-full flex flex-col items-center justify-end group cursor-pointer focus:outline-none not-italic"
                              >
                                <span
                                  className={`text-[10px] font-mono tabular-nums mb-1 transition-opacity ${
                                    isSelected || d.count > 0
                                      ? 'text-[#EAE8DE] opacity-100'
                                      : 'text-[#A9AEA2] opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  {d.count}
                                </span>

                                <div className="w-full flex-1 flex items-end justify-center pb-0.5">
                                  <div
                                    style={{ height: `${barHeightPct}%` }}
                                    className={`w-full max-w-[20px] rounded-t transition-colors ${
                                      d.count > 0
                                        ? isSelected
                                          ? 'bg-[#78A88A]'
                                          : 'bg-[#78866B] group-hover:bg-[#78A88A]'
                                        : isSelected
                                          ? 'bg-[#41483E] border border-[#78866B]'
                                          : 'bg-[#30392F] group-hover:bg-[#41483E]'
                                    }`}
                                  />
                                </div>

                                <span
                                  className={`text-[10px] font-mono tabular-nums mt-1.5 ${
                                    isSelected
                                      ? 'text-[#EAE8DE] font-semibold'
                                      : 'text-[#A9AEA2]'
                                  }`}
                                >
                                  {d.label.split(' ')[1] || d.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Device Breakdown Donut */}
                      <div className="lg:col-span-4 p-5 rounded-xl bg-[#272D27] border border-[#41483E] flex flex-col justify-between">
                        <div className="pb-4 border-b border-[#41483E]">
                          <h2 className="text-sm font-semibold text-[#EAE8DE]">Devices</h2>
                          <p className="text-xs text-[#A9AEA2] mt-0.5">Desktop vs mobile sessions</p>
                        </div>

                        <div className="flex flex-col items-center justify-center py-4">
                          <div className="relative w-36 h-36 flex items-center justify-center">
                            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                              <circle
                                cx="50"
                                cy="50"
                                r="38"
                                stroke="#30392F"
                                strokeWidth="12"
                                fill="transparent"
                              />
                              {desktopDash > 0 && (
                                <circle
                                  cx="50"
                                  cy="50"
                                  r="38"
                                  stroke="#78866B"
                                  strokeWidth="12"
                                  strokeDasharray={`${desktopDash} ${ringCircumference}`}
                                  strokeDashoffset="0"
                                  fill="transparent"
                                />
                              )}
                              {mobileDash > 0 && (
                                <circle
                                  cx="50"
                                  cy="50"
                                  r="38"
                                  stroke="#B58B69"
                                  strokeWidth="12"
                                  strokeDasharray={`${mobileDash} ${ringCircumference}`}
                                  strokeDashoffset={-desktopDash}
                                  fill="transparent"
                                />
                              )}
                            </svg>

                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                              <span className="text-xl font-semibold font-mono tabular-nums text-[#EAE8DE]">
                                {deviceTotal}
                              </span>
                              <span className="text-[11px] text-[#A9AEA2]">Total</span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2.5 pt-3 border-t border-[#41483E] text-xs">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-2 text-[#EAE8DE]">
                              <span className="w-2.5 h-2.5 rounded-sm bg-[#78866B]" />
                              <Monitor className="w-3.5 h-3.5 text-[#A9AEA2]" />
                              <span>Desktop</span>
                            </span>
                            <span className="font-mono tabular-nums text-[#A9AEA2]">
                              {desktopCount} ({desktopPct}%)
                            </span>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-2 text-[#EAE8DE]">
                              <span className="w-2.5 h-2.5 rounded-sm bg-[#B58B69]" />
                              <Smartphone className="w-3.5 h-3.5 text-[#A9AEA2]" />
                              <span>Mobile</span>
                            </span>
                            <span className="font-mono tabular-nums text-[#A9AEA2]">
                              {mobileCount} ({mobilePct}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Secondary Row: Saved Weekly Report + Saved Monthly Report */}
                    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Weekly Report */}
                      <div className="p-5 rounded-xl bg-[#272D27] border border-[#41483E] flex flex-col justify-between">
                        <div className="flex items-center justify-between pb-4 border-b border-[#41483E]">
                          <div>
                            <h2 className="text-sm font-semibold text-[#EAE8DE]">Weekly Report</h2>
                            <p className="text-xs text-[#A9AEA2] mt-0.5">
                              Saved daily users over the last 7 days
                            </p>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-[#A9AEA2]">
                            {data?.weeklyReport?.reduce((sum, w) => sum + w.count, 0) ?? 0} visits
                          </span>
                        </div>

                        <div className="space-y-2.5 pt-4">
                          {(data?.weeklyReport || []).map((w) => {
                            const barPct =
                              w.count > 0 ? Math.max(6, Math.round((w.count / weeklyMax) * 100)) : 0;
                            return (
                              <div key={w.day} className="flex items-center gap-3 text-xs">
                                <span className="w-8 text-[#A9AEA2] font-mono">{w.day}</span>
                                <div className="flex-1 h-2 rounded-full bg-[#20251F] overflow-hidden">
                                  <div
                                    style={{ width: `${barPct}%` }}
                                    className="h-full rounded-full bg-[#78866B] transition-all duration-300"
                                  />
                                </div>
                                <span className="w-16 text-right font-mono tabular-nums text-[#EAE8DE]">
                                  {w.count}{' '}
                                  <span className="text-[#A9AEA2]">({w.percent}%)</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Monthly Report */}
                      <div className="p-5 rounded-xl bg-[#272D27] border border-[#41483E] flex flex-col justify-between">
                        <div className="flex items-center justify-between pb-4 border-b border-[#41483E]">
                          <div>
                            <h2 className="text-sm font-semibold text-[#EAE8DE]">Monthly Report</h2>
                            <p className="text-xs text-[#A9AEA2] mt-0.5">
                              Saved weekly breakdown for this month
                            </p>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-[#A9AEA2]">
                            {data?.thisMonthVisitors ?? 0} unique
                          </span>
                        </div>

                        <div className="space-y-4 pt-4">
                          {(data?.monthlyReport || []).map((m) => {
                            const barPct =
                              m.count > 0
                                ? Math.max(6, Math.round((m.count / monthlyMax) * 100))
                                : 0;
                            return (
                              <div key={m.week}>
                                <div className="flex items-center justify-between text-xs mb-1.5">
                                  <span className="text-[#EAE8DE]">{m.week}</span>
                                  <span className="font-mono tabular-nums text-[#A9AEA2]">
                                    {m.count} ({m.percent}%)
                                  </span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-[#20251F] overflow-hidden">
                                  <div
                                    style={{ width: `${barPct}%` }}
                                    className="h-full rounded-full bg-[#78A88A] transition-all duration-300"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  </>
                )}

                {/* SECTION 2: ACTIVE ROOMS */}
                {activeSection === 'rooms' && (
                  <section className="rounded-xl bg-[#272D27] border border-[#41483E] overflow-hidden">
                    <div className="p-4 border-b border-[#41483E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-sm font-semibold text-[#EAE8DE]">
                        Live Rooms ({activeRoomsList.length})
                      </div>

                      <div className="relative w-full sm:w-64">
                        <Search className="w-3.5 h-3.5 text-[#A9AEA2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={roomSearch}
                          onChange={(e) => setRoomSearch(e.target.value)}
                          placeholder="Search rooms or hosts"
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#20251F] border border-[#41483E] text-xs text-[#EAE8DE] placeholder:text-[#A9AEA2]/60 focus:outline-none focus:border-[#78866B] not-italic"
                        />
                      </div>
                    </div>

                    {activeRoomsList.length === 0 ? (
                      <div className="p-10 text-center">
                        <p className="text-sm text-[#EAE8DE]">No active rooms recorded</p>
                        <p className="text-xs text-[#A9AEA2] mt-1">
                          Rooms created after clearing will appear here in real time.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-[#41483E] text-[#A9AEA2] bg-[#20251F]/60">
                              <th className="py-2.5 px-4 font-medium">Room</th>
                              <th className="py-2.5 px-4 font-medium">Host</th>
                              <th className="py-2.5 px-4 font-medium text-right">Members</th>
                              <th className="py-2.5 px-4 font-medium">Status</th>
                              <th className="py-2.5 px-4 font-medium text-right">Invite</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#41483E]/70">
                            {activeRoomsList.map((room) => {
                              const isCopied = copiedLinkId === `room-${room.id}`;
                              return (
                                <tr
                                  key={room.id}
                                  className="hover:bg-[#30392F]/60 transition-colors"
                                >
                                  <td className="py-3 px-4 font-medium text-[#EAE8DE]">
                                    {room.name}
                                  </td>
                                  <td className="py-3 px-4 text-[#A9AEA2]">
                                    {cleanHostName(room.hostName)}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#EAE8DE]">
                                    {room.visits}
                                  </td>
                                  <td className="py-3 px-4">
                                    <span className="text-[#78A88A]">Active</span>
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleCopyLink(`room-${room.id}`, room.roomLink)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#30392F] border border-[#41483E] hover:border-[#78866B] text-[#EAE8DE] transition-colors cursor-pointer not-italic"
                                    >
                                      {isCopied ? (
                                        <>
                                          <Check className="w-3 h-3 text-[#78A88A]" />
                                          <span>Copied</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3 h-3 text-[#A9AEA2]" />
                                          <span>Copy link</span>
                                        </>
                                      )}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* SECTION 3: ACTIVITY LOG */}
                {activeSection === 'activity' && (
                  <section className="rounded-xl bg-[#272D27] border border-[#41483E] overflow-hidden">
                    <div className="p-4 border-b border-[#41483E] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#20251F] border border-[#41483E]">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'today', label: 'Today' },
                            { id: 'yesterday', label: 'Yesterday' },
                            { id: '1week', label: '7 Days' },
                            { id: '1month', label: '30 Days' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setTimeFilter(tab.id)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap not-italic ${
                              timeFilter === tab.id
                                ? 'bg-[#78866B] text-[#EAE8DE]'
                                : 'text-[#A9AEA2] hover:text-[#EAE8DE]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full lg:w-64">
                        <Search className="w-3.5 h-3.5 text-[#A9AEA2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={activitySearch}
                          onChange={(e) => setActivitySearch(e.target.value)}
                          placeholder="Filter activity"
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#20251F] border border-[#41483E] text-xs text-[#EAE8DE] placeholder:text-[#A9AEA2]/60 focus:outline-none focus:border-[#78866B] not-italic"
                        />
                      </div>
                    </div>

                    {filteredActivities.length === 0 ? (
                      <div className="p-10 text-center">
                        <p className="text-sm text-[#EAE8DE]">No activity recorded</p>
                        <p className="text-xs text-[#A9AEA2] mt-1">
                          Room events will appear here automatically as sessions happen.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#41483E]/70">
                        {filteredActivities.map((act) => {
                          const roomLinkUrl = act.roomLink || (act.roomId ? `/room/${act.roomId}` : null);
                          const isCopied = copiedLinkId === act.id;
                          return (
                            <div
                              key={act.id}
                              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#30392F]/50 transition-colors text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium text-[#EAE8DE]">
                                    {act.roomName || act.title}
                                  </span>
                                  <span className="text-[#A9AEA2]">·</span>
                                  <span className="text-[#A9AEA2]">{act.title}</span>
                                  {act.hostName && (
                                    <>
                                      <span className="text-[#A9AEA2]">·</span>
                                      <span className="text-[#A9AEA2]">
                                        Host: {cleanHostName(act.hostName)}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <div className="text-[#A9AEA2] mt-0.5 truncate">{act.detail}</div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                {roomLinkUrl && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyLink(act.id, roomLinkUrl)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#30392F] border border-[#41483E] hover:border-[#78866B] text-[#EAE8DE] transition-colors cursor-pointer not-italic"
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="w-3 h-3 text-[#78A88A]" />
                                        <span>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3 text-[#A9AEA2]" />
                                        <span>Copy link</span>
                                      </>
                                    )}
                                  </button>
                                )}

                                <span className="text-[#A9AEA2] capitalize">{act.device}</span>
                                <span className="font-mono tabular-nums text-[#EAE8DE]">
                                  {formatTimeAgo(act.timestamp)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
