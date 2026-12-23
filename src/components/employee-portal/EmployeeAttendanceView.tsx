'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useWorkTracker } from '@/hooks/useWorkTracker';
import {
  Clock,
  Play,
  Square,
  Coffee,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Info,
  UserCheck,
  Loader2,
  RefreshCw,
  Activity,
  Download,
  Edit3,
  X,
  Send,
} from 'lucide-react';
import { formatTo12Hour, formatClockTime } from '@/components/common/TimePicker12';
import { clientCache } from '@/lib/client-cache';
import { exportAttendanceToExcel } from '@/lib/excel-export';

export const EmployeeAttendanceView: React.FC = () => {
  const { user } = useAuth();
  const todayCacheKey = `emp_today_${user?.employeeId || 'emp'}`;
  const initialToday = clientCache.get<any>(todayCacheKey, 10 * 60 * 1000);
  const [loading, setLoading] = useState(() => !initialToday);
  const [actionLoading, setActionLoading] = useState(false);
  const [todayData, setTodayData] = useState<any>(() => initialToday);
  const [historyData, setHistoryData] = useState<any>(null);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [selectedBreakType, setSelectedBreakType] = useState<string>('TEA');
  const [actionMessage, setActionMessage] = useState<{text: string, type: 'success' | 'error'} | null>(null);

  const showMessage = (text: string, type: 'success' | 'error' = 'success') => {
    setActionMessage({ text, type });
    setTimeout(() => setActionMessage(null), 5000);
  };

  // Month selector & filters for daily-wise attendance sheet
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [timeFilter, setTimeFilter] = useState<'MONTH' | 'LAST_7' | 'LAST_15' | 'TODAY'>('MONTH');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PRESENT' | 'HALF_DAY' | 'ABSENT' | 'LATE' | 'ON_LEAVE'>('ALL');

  // Embedded Attendance Correction (Regularization) Modal State
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [corrDate, setCorrDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [corrInTime, setCorrInTime] = useState('10:00');
  const [corrOutTime, setCorrOutTime] = useState('19:00');
  const [corrReason, setCorrReason] = useState('');
  const [corrSubmitting, setCorrSubmitting] = useState(false);

  const openCorrectionForDate = (dateStr?: string) => {
    if (dateStr) setCorrDate(dateStr);
    setShowCorrectionModal(true);
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!corrDate || !corrReason.trim()) {
      showMessage('Please select a date and provide a reason for correction.', 'error');
      return;
    }
    setCorrSubmitting(true);
    try {
      const res = await fetch('/api/attendance/regularization', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: corrDate,
          requestedCheckIn: corrInTime ? `${corrDate}T${corrInTime}:00+05:30` : undefined,
          requestedCheckOut: corrOutTime ? `${corrDate}T${corrOutTime}:00+05:30` : undefined,
          reason: corrReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit correction request.');
      showMessage('Attendance correction request submitted for approval!');
      setShowCorrectionModal(false);
      setCorrReason('');
    } catch (err: any) {
      showMessage(err.message || 'Error submitting correction request.', 'error');
    } finally {
      setCorrSubmitting(false);
    }
  };

  // Clock ticker (only updates local UI time)
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch today's attendance & active session
  const fetchTodayData = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh) {
      const cached = clientCache.get<any>(todayCacheKey, 10 * 60 * 1000);
      if (cached) {
        setTodayData(cached);
        setLoading(false);
        return;
      }
    }
    try {
      const res = await fetch('/api/attendance/today');
      if (res.ok) {
        const data = await res.json();
        setTodayData(data);
        clientCache.set(todayCacheKey, data);
      }
    } catch (e) {
      console.error('Failed to load today attendance:', e);
    } finally {
      setLoading(false);
    }
  }, [todayCacheKey]);

  // Fetch monthly history
  const fetchHistory = useCallback(async (forceRefresh = false) => {
    const histCacheKey = `emp_hist_${user?.employeeId || 'emp'}_${selectedMonth}`;
    if (!forceRefresh) {
      const cached = clientCache.get<any>(histCacheKey, 15 * 60 * 1000);
      if (cached) {
        setHistoryData(cached);
        return;
      }
    }
    try {
      const res = await fetch(`/api/attendance/history?month=${selectedMonth}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data);
        clientCache.set(histCacheKey, data);
      }
    } catch (e) {
      console.error('Failed to load attendance history:', e);
    }
  }, [selectedMonth, user?.employeeId]);

  useEffect(() => {
    fetchTodayData();
    fetchHistory();
  }, [fetchTodayData, fetchHistory]);

  const activeSessionId = todayData?.activeSession?.sessionId;
  const attendance = todayData?.attendance;
  const activeBreak = attendance?.breaks?.find((b: any) => !b.breakEndTime);
  const isCheckedIn = Boolean(attendance?.checkInTime && !attendance?.checkOutTime);
  const isCheckedOut = Boolean(attendance?.checkInTime && attendance?.checkOutTime);
  const isNotCheckedIn = !attendance?.checkInTime;

  const totalCompletedBreakSeconds = (attendance?.breaks || []).reduce((acc: number, b: any) => {
    if (b.breakStartTime && b.breakEndTime) {
      return acc + Math.max(0, Math.floor((new Date(b.breakEndTime).getTime() - new Date(b.breakStartTime).getTime()) / 1000));
    }
    return acc;
  }, 0);

  // Authoritative active seconds: seamlessly accounts for real elapsed time since check-in
  const serverActiveSeconds = (() => {
    const rawSessSec = todayData?.activeSession?.activeSeconds;
    const attWorkSec = todayData?.attendance?.totalWorkMinutes ? todayData.attendance.totalWorkMinutes * 60 : 0;
    const base = rawSessSec !== undefined ? rawSessSec : attWorkSec;

    if (isCheckedIn && !isCheckedOut && !activeBreak && attendance?.checkInTime) {
      const elapsedSinceCheckIn = Math.max(
        0,
        Math.floor((Date.now() - new Date(attendance.checkInTime).getTime()) / 1000) - totalCompletedBreakSeconds
      );
      return Math.max(base, elapsedSinceCheckIn);
    }
    return base;
  })();

  // Continuous background work telemetry:
  // - High-precision Web Worker + wall-clock ticker continues even when on other tabs or slides
  // - Never stops on tab switch, only terminates when browser tab is completely closed or checked out
  const { isIdle, activeSeconds, dismissIdleWarning, flushHeartbeat } = useWorkTracker({
    sessionId: activeSessionId,
    enabled: isCheckedIn && !isCheckedOut && !activeBreak,
    idleThresholdMinutes: todayData?.policy?.idleThresholdMinutes || 5,
    heartbeatIntervalSec: 12,
    initialActiveSeconds: serverActiveSeconds,
  });

  // Handlers (immediate state update from response + background sync for instant responsiveness)
  const handleCheckIn = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/check-in', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Check-in failed');
      showMessage(data.message || 'Checked in successfully! Work tracking active.');
      setTodayData((prev: any) => ({
        ...(prev || {}),
        attendance: data.attendance || prev?.attendance,
        activeSession: data.workSession || prev?.activeSession,
      }));
      clientCache.remove(todayCacheKey);
      void Promise.all([fetchTodayData(true), fetchHistory(true)]);
    } catch (err: any) {
      showMessage(err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    setActionLoading(true);
    try {
      void flushHeartbeat(false);
      const res = await fetch('/api/attendance/check-out', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Check-out failed');
      showMessage(data.message || 'Checked out successfully! Work session ended.');
      setTodayData((prev: any) => ({
        ...(prev || {}),
        attendance: data.attendance || prev?.attendance,
        metrics: data.metrics || prev?.metrics,
      }));
      clientCache.remove(todayCacheKey);
      void Promise.all([fetchTodayData(true), fetchHistory(true)]);
    } catch (err: any) {
      showMessage(err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleStartBreak = async () => {
    setActionLoading(true);
    try {
      void flushHeartbeat(false);
      const res = await fetch('/api/attendance/break/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ breakType: selectedBreakType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start break');
      showMessage(`Started ${selectedBreakType} break.`);
      if (data.break) {
        setTodayData((prev: any) => {
          if (!prev?.attendance) return prev;
          return {
            ...prev,
            attendance: {
              ...prev.attendance,
              breaks: [...(prev.attendance.breaks || []), data.break],
            },
          };
        });
      }
      clientCache.remove(todayCacheKey);
      void fetchTodayData(true);
    } catch (err: any) {
      showMessage(err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEndBreak = async () => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/attendance/break/end', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to end break');
      showMessage('Break ended successfully! Work resumed.');
      if (data.break) {
        setTodayData((prev: any) => {
          if (!prev?.attendance) return prev;
          return {
            ...prev,
            attendance: {
              ...prev.attendance,
              totalBreakMinutes: data.totalBreakMinutes ?? prev.attendance.totalBreakMinutes,
              breaks: (prev.attendance.breaks || []).map((b: any) =>
                b.id === data.break.id ? data.break : b
              ),
            },
          };
        });
      }
      clientCache.remove(todayCacheKey);
      void fetchTodayData(true);
    } catch (err: any) {
      showMessage(err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-growth-teal mr-3" />
        <span className="text-xs font-bold">Loading Attendance & Telemetry System...</span>
      </div>
    );
  }

  const metrics = todayData?.metrics;
  const policy = todayData?.policy;
  const loginTimestamp = todayData?.activeSession?.loginTimestamp;

  const formatSecondsToClock = (totalSec: number) => {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  };

  return (
    <div className="space-y-6">
      {/* Idle Detection Warning Modal */}
      {isIdle && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-amber-300 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in duration-200 text-slate-800">
            <div className="flex items-center gap-3 text-amber-600">
              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200">
                <AlertTriangle className="w-6 h-6 animate-bounce" />
              </div>
              <div>
                <h3 className="font-black text-lg text-slate-900">Inactivity Detected</h3>
                <p className="text-xs text-amber-700">No mouse or keyboard activity for 5+ minutes</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your session has switched to <strong className="text-amber-600">IDLE</strong>. Idle minutes are separated from active working time per platform governance policy.
            </p>
            <button
              onClick={dismissIdleWarning}
              className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm rounded-xl transition shadow-sm cursor-pointer"
            >
              I&apos;m Back (Resume Active Tracking)
            </button>
          </div>
        </div>
      )}

      {/* UNIFIED TODAY'S WORK & ATTENDANCE CARD (Zero Repetition) */}
      <div
        className={`panel-premium rounded-3xl p-6 shadow-sm border space-y-6 transition-colors ${
          isNotCheckedIn
            ? 'bg-gradient-to-br from-rose-50/70 via-white to-white border-rose-200'
            : isCheckedIn
            ? 'bg-gradient-to-br from-emerald-50/60 via-white to-white border-teal-200'
            : activeBreak
            ? 'bg-gradient-to-br from-amber-50/60 via-white to-white border-amber-200'
            : 'bg-white border-slate-200'
        }`}
      >
        {/* Top Row: Live Status + Clock + Login vs Check-In Times */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-xs border ${
                isNotCheckedIn
                  ? 'bg-rose-100/70 text-rose-600 border-rose-200'
                  : isCheckedIn
                  ? 'bg-emerald-100/70 text-emerald-700 border-emerald-200'
                  : activeBreak
                  ? 'bg-amber-100/70 text-amber-700 border-amber-200'
                  : 'bg-teal-50 text-growth-teal border-teal-200'
              }`}
            >
              <Clock className="w-7 h-7" />
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold border ${
                    isNotCheckedIn
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : isCheckedIn
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : activeBreak
                      ? 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse'
                      : 'bg-teal-100 text-teal-800 border-teal-300'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isNotCheckedIn
                        ? 'bg-rose-600 animate-pulse'
                        : isCheckedIn
                        ? 'bg-emerald-600 animate-pulse'
                        : activeBreak
                        ? 'bg-amber-600'
                        : 'bg-teal-600'
                    }`}
                  />
                  {isNotCheckedIn
                    ? 'NOT CHECKED IN • WORK NOT COUNTING'
                    : isCheckedIn
                    ? 'ON DUTY • ACTIVE TRACKING'
                    : activeBreak
                    ? `ON BREAK (${activeBreak.breakType})`
                    : 'WORK COMPLETED FOR TODAY'}
                </span>
              </div>

              <div className="flex items-baseline gap-3 flex-wrap">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 font-mono tracking-tight">
                  {isCheckedIn ? formatSecondsToClock(activeSeconds) : formatClockTime(currentTime, true)}
                </h2>
                <span className="text-sm text-slate-600 font-medium">
                  {currentTime.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
              </div>
            </div>
          </div>

          {/* Right Side: Session Login vs Work Check-In Info Boxes */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
            <div className="bg-slate-50 px-4 py-3 rounded-2xl border border-slate-200">
              <span className="text-slate-500 block text-xs font-semibold">Session Login</span>
              <span className="font-mono font-black text-slate-900 text-sm mt-0.5 block">
                {loginTimestamp ? formatClockTime(loginTimestamp) : '—'}
              </span>
            </div>

            <div
              className={`px-4 py-3 rounded-2xl border ${
                isNotCheckedIn
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span className="block text-xs font-semibold">Work Check-In</span>
              <span className="font-mono font-black text-sm mt-0.5 block">
                {attendance?.checkInTime ? formatClockTime(attendance.checkInTime) : 'Pending'}
              </span>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-slate-50 px-4 py-3 rounded-2xl border border-slate-200">
              <span className="text-slate-500 block text-xs font-semibold">Work Check-Out</span>
              <span className="font-mono font-black text-slate-900 text-sm mt-0.5 block">
                {attendance?.checkOutTime ? formatClockTime(attendance.checkOutTime) : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Action Controls Row */}
        <div className="pt-4 border-t border-slate-200/80 flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 items-stretch">
            {/* CHECK IN / RESUME BUTTON */}
            <button
              type="button"
              disabled={actionLoading || (isCheckedIn && !isCheckedOut)}
              onClick={handleCheckIn}
              className={`interactive-btn-hover flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl font-bold text-sm transition-all shadow-xs cursor-pointer ${
                isCheckedIn && !isCheckedOut
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                  : isNotCheckedIn
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-teal-600 hover:bg-teal-700 text-white'
              }`}
            >
              {actionLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isCheckedIn && !isCheckedOut ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Active Since {formatClockTime(attendance.checkInTime)}</span>
                </>
              ) : isCheckedOut ? (
                <>
                  <Play className="w-4 h-4 fill-white shrink-0" />
                  <span>Punch In Again (Resume)</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white shrink-0" />
                  <span>Start Work (Check-In)</span>
                </>
              )}
            </button>

            {/* BREAK CONTROLS */}
            {activeBreak ? (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleEndBreak}
                className="interactive-btn-hover flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl font-bold text-sm bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition-all animate-pulse cursor-pointer"
              >
                <Coffee className="w-4 h-4 shrink-0" />
                <span>End {activeBreak.breakType} Break</span>
              </button>
            ) : (
              <div className="flex gap-2 items-stretch">
                <select
                  disabled={!isCheckedIn || isCheckedOut || actionLoading}
                  value={selectedBreakType}
                  onChange={(e) => setSelectedBreakType(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-sm rounded-2xl px-3 text-slate-800 font-semibold focus:outline-none focus:border-teal-500 disabled:opacity-50"
                >
                  <option value="TEA">Tea (15m)</option>
                  <option value="LUNCH">Lunch (45m)</option>
                  <option value="PERSONAL">Personal</option>
                  <option value="OTHER">Other</option>
                </select>
                <button
                  type="button"
                  disabled={!isCheckedIn || isCheckedOut || actionLoading}
                  onClick={handleStartBreak}
                  className="interactive-btn-hover flex-1 flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-bold text-sm bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-xs cursor-pointer"
                >
                  <Coffee className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Take Break</span>
                </button>
              </div>
            )}

            {/* CHECK OUT BUTTON */}
            <button
              type="button"
              disabled={!isCheckedIn || isCheckedOut || actionLoading}
              onClick={handleCheckOut}
              className={`interactive-btn-hover flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl font-bold text-sm transition-all shadow-xs ${
                isCheckedOut
                  ? 'bg-slate-100 text-slate-600 border border-slate-200'
                  : !isCheckedIn
                  ? 'bg-slate-50 text-slate-400 border border-slate-200 cursor-not-allowed'
                  : 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
              }`}
            >
              {isCheckedOut ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>Checked Out ({formatClockTime(attendance.checkOutTime)})</span>
                </>
              ) : (
                <>
                  <Square className="w-4 h-4 fill-white shrink-0" />
                  <span>Check Out (End Day)</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            disabled={actionLoading}
            onClick={() => {
              fetchTodayData(true);
              fetchHistory(true);
            }}
            title="Refresh Attendance Data"
            className="interactive-btn-hover flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-2xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50 transition shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${actionLoading ? 'animate-spin text-growth-teal' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* ACTION MESSAGE TOAST */}
        {actionMessage && (
          <div
            className={`p-3.5 rounded-xl border text-sm font-bold flex items-center gap-2 animate-in fade-in duration-200 ${
              actionMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}
          >
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <Info className="w-4 h-4 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
        )}
      </div>

      {/* TODAY'S METRICS CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Attendance Duration */}
        <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-2xl p-4 space-y-1 shadow-sm cursor-pointer relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-2 opacity-[0.03] group-hover:opacity-5 transition-opacity">
            <Clock className="w-12 h-12 text-slate-900" />
          </div>
          <span className="text-slate-700 text-[10px] font-bold uppercase tracking-wider block relative z-10">Attendance Hours</span>
          <div className="text-xl font-black text-slate-900 font-mono relative z-10">
            {metrics ? `${Math.floor(metrics.attendanceMinutes / 60)}h ${metrics.attendanceMinutes % 60}m` : '0h 0m'}
          </div>
          <span className="text-[10px] text-slate-600 block relative z-10">Check-in to Check-out</span>
        </div>

        {/* Active Work Time */}
        <div className="card-premium interactive-box-hover bg-white border border-emerald-200 rounded-2xl p-4 space-y-1 shadow-sm cursor-pointer relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent pointer-events-none" />
          <div className="absolute top-0 right-0 p-2 opacity-[0.03] group-hover:opacity-[0.08] transition-opacity">
            <Activity className="w-12 h-12 text-emerald-600" />
          </div>
          <span className="text-emerald-800 text-[10px] font-bold uppercase tracking-wider block relative z-10">Active Working</span>
          <div className="text-xl font-black text-emerald-700 font-mono relative z-10">
            {metrics ? `${Math.floor(metrics.activeSeconds / 3600)}h ${Math.floor((metrics.activeSeconds % 3600) / 60)}m` : '0h 0m'}
          </div>
          <span className="text-[10px] text-emerald-700 block relative z-10">Active input time</span>
        </div>

        {/* Idle Time */}
        <div className="card-premium interactive-box-hover bg-white border border-amber-200 rounded-2xl p-4 space-y-1 shadow-sm cursor-pointer relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent pointer-events-none" />
          <div className="absolute top-0 right-0 p-2 opacity-[0.03] group-hover:opacity-[0.08] transition-opacity">
            <AlertTriangle className="w-12 h-12 text-amber-600" />
          </div>
          <span className="text-amber-800 text-[10px] font-bold uppercase tracking-wider block relative z-10">Idle Time</span>
          <div className="text-xl font-black text-amber-700 font-mono relative z-10">
            {metrics ? `${Math.floor(metrics.idleSeconds / 3600)}h ${Math.floor((metrics.idleSeconds % 3600) / 60)}m` : '0h 0m'}
          </div>
          <span className="text-[10px] text-amber-700 block relative z-10">&gt;5m inactivity</span>
        </div>

        {/* Total Break */}
        <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-2xl p-4 space-y-1 shadow-sm cursor-pointer relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-slate-500/5 to-transparent pointer-events-none" />
          <div className="absolute top-0 right-0 p-2 opacity-[0.03] group-hover:opacity-[0.08] transition-opacity">
            <Coffee className="w-12 h-12 text-slate-600" />
          </div>
          <span className="text-slate-700 text-[10px] font-bold uppercase tracking-wider block relative z-10">Total Break</span>
          <div className="text-xl font-black text-slate-900 font-mono relative z-10">
            {metrics ? `${metrics.totalBreakMinutes}m` : '0m'}
          </div>
          <span className="text-[10px] text-slate-600 block relative z-10">Tea & Lunch</span>
        </div>

        {/* Net Work Time */}
        <div className="card-premium interactive-box-hover bg-white border border-teal-200 rounded-2xl p-4 space-y-1 shadow-sm cursor-pointer relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-teal-500/5 to-transparent pointer-events-none" />
          <div className="absolute top-0 right-0 p-2 opacity-[0.03] group-hover:opacity-[0.08] transition-opacity">
            <CheckCircle2 className="w-12 h-12 text-teal-600" />
          </div>
          <span className="text-teal-800 text-[10px] font-bold uppercase tracking-wider block relative z-10">Net Work Time</span>
          <div className="text-xl font-black text-teal-800 font-mono relative z-10">
            {metrics ? `${Math.floor(metrics.netWorkMinutes / 60)}h ${metrics.netWorkMinutes % 60}m` : '0h 0m'}
          </div>
          <span className="text-[10px] text-teal-700 block relative z-10">Excluding breaks</span>
        </div>

        {/* Status / Overtime */}
        <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-2xl p-4 space-y-1 shadow-sm cursor-pointer relative overflow-hidden group">
          <span className="text-slate-700 text-[10px] font-bold uppercase tracking-wider block relative z-10">Status / Overtime</span>
          <div className="text-base font-black text-slate-900 truncate relative z-10" title={attendance?.status || 'N/A'}>
            {attendance?.status || '—'}
          </div>
          <span className="text-[10px] text-growth-teal font-bold block relative z-10">
            {metrics?.overtimeMinutes ? `+${metrics.overtimeMinutes}m Overtime` : 'Standard'}
          </span>
        </div>
      </div>

      {/* MONTHLY ATTENDANCE SUMMARY & DAILY-WISE SHEET */}
      <div className="panel-premium bg-white border border-slate-200 rounded-3xl p-6 shadow-card space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <h3 className="title-interactive-hover text-xl font-black text-slate-900 flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-growth-teal" />
            <span>Daily Attendance & Work Summary</span>
          </h3>

          {/* Time & Month Filter Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              {[
                { id: 'TODAY', label: 'Today' },
                { id: 'LAST_7', label: 'Last 7 Days' },
                { id: 'LAST_15', label: 'Last 15 Days' },
                { id: 'MONTH', label: 'Full Month' },
              ].map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeFilter(tf.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    timeFilter === tf.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                setTimeFilter('MONTH');
              }}
              className="bg-slate-50 border border-slate-200 rounded-xl text-sm px-3 py-1.5 text-slate-800 focus:bg-white focus:outline-none focus:border-teal-500 font-mono font-semibold"
            />

            <button
              type="button"
              onClick={() => openCorrectionForDate()}
              className="interactive-btn-hover flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Request Correction</span>
            </button>
          </div>
        </div>

        {(() => {
          const [yrStr, moStr] = selectedMonth.split('-');
          const yr = Number(yrStr);
          const mo = Number(moStr);
          const daysInMonth = new Date(yr, mo, 0).getDate();
          const now = new Date();
          const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          const isCurrentMonth = now.getFullYear() === yr && now.getMonth() + 1 === mo;
          const isFutureMonth = yr > now.getFullYear() || (yr === now.getFullYear() && mo > now.getMonth() + 1);
          const maxDay = isFutureMonth ? 0 : isCurrentMonth ? now.getDate() : daysInMonth;

          const recordMap = new Map<string, any>();
          (historyData?.records || []).forEach((r: any) => {
            if (r.date) recordMap.set(r.date, r);
          });

          const defaultShiftStart = todayData?.employee?.shiftStartTime || policy?.shiftStartTime || '10:00';
          const defaultShiftEnd = todayData?.employee?.shiftEndTime || policy?.shiftEndTime || '19:00';
          const defaultShiftLabel =
            defaultShiftStart === 'FLEXIBLE'
              ? 'Flexible Hours'
              : `${formatTo12Hour(defaultShiftStart)} – ${formatTo12Hour(defaultShiftEnd)}`;

          const allDailyRows: any[] = [];
          let fullDayCount = 0;
          let halfDayCount = 0;
          let absentCount = 0;
          let lateCount = 0;
          let onLeaveCount = 0;

          for (let d = maxDay; d >= 1; d--) {
            const dateStr = `${yrStr}-${moStr}-${String(d).padStart(2, '0')}`;
            const dateObj = new Date(yr, mo - 1, d);
            const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
            const isSunday = dateObj.getDay() === 0;
            const rec = recordMap.get(dateStr);

            let status = 'ABSENT';
            if (rec) {
              status = rec.status || (rec.checkInTime ? 'PRESENT' : 'ABSENT');
            } else if (isSunday) {
              status = 'WEEKEND';
            } else if (dateStr === todayStr) {
              status = 'NOT_CHECKED_IN';
            }

            if (status === 'PRESENT') fullDayCount++;
            else if (status === 'HALF_DAY') halfDayCount++;
            else if (status === 'ABSENT') absentCount++;
            else if (status === 'LATE') lateCount++;
            else if (status === 'ON_LEAVE') onLeaveCount++;

            const recShiftStart = rec?.employee?.shiftStartTime || defaultShiftStart;
            const recShiftEnd = rec?.employee?.shiftEndTime || defaultShiftEnd;
            const shiftWindow =
              recShiftStart === 'FLEXIBLE'
                ? 'Flexible'
                : rec?.employee?.shiftStartTime
                ? `${formatTo12Hour(recShiftStart)} – ${formatTo12Hour(recShiftEnd)}`
                : defaultShiftLabel;

            allDailyRows.push({
              id: rec?.id || dateStr,
              date: dateStr,
              dayName,
              shiftWindow,
              checkInTime: rec?.checkInTime || null,
              checkOutTime: rec?.checkOutTime || null,
              totalWorkMinutes: rec?.totalWorkMinutes || 0,
              totalBreakMinutes: rec?.totalBreakMinutes || 0,
              overtimeMinutes: rec?.overtimeMinutes || 0,
              status,
            });
          }

          // Apply time filter
          let timeFiltered = allDailyRows;
          if (timeFilter === 'TODAY') {
            timeFiltered = allDailyRows.filter((r) => r.date === todayStr);
          } else if (timeFilter === 'LAST_7') {
            timeFiltered = allDailyRows.slice(0, 7);
          } else if (timeFilter === 'LAST_15') {
            timeFiltered = allDailyRows.slice(0, 15);
          }

          // Apply status filter
          const visibleRows =
            statusFilter === 'ALL'
              ? timeFiltered
              : timeFiltered.filter((r) => r.status === statusFilter);

          return (
            <>
              {/* Monthly KPI Cards (Clickable Status Filters) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'PRESENT' ? 'ALL' : 'PRESENT')}
                  className={`card-premium text-left bg-emerald-50/50 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    statusFilter === 'PRESENT' ? 'border-emerald-600 ring-2 ring-emerald-500/20' : 'border-emerald-200'
                  }`}
                >
                  <span className="text-emerald-800 text-xs uppercase font-bold block">Full Day</span>
                  <span className="text-2xl font-black text-emerald-700 font-mono mt-1 block">{fullDayCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'HALF_DAY' ? 'ALL' : 'HALF_DAY')}
                  className={`card-premium text-left bg-yellow-50/60 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    statusFilter === 'HALF_DAY' ? 'border-yellow-600 ring-2 ring-yellow-500/20' : 'border-yellow-300'
                  }`}
                >
                  <span className="text-yellow-800 text-xs uppercase font-bold block">Half Day</span>
                  <span className="text-2xl font-black text-yellow-700 font-mono mt-1 block">{halfDayCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'ABSENT' ? 'ALL' : 'ABSENT')}
                  className={`card-premium text-left bg-rose-50/60 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    statusFilter === 'ABSENT' ? 'border-rose-600 ring-2 ring-rose-500/20' : 'border-rose-200'
                  }`}
                >
                  <span className="text-rose-800 text-xs uppercase font-bold block">Absent</span>
                  <span className="text-2xl font-black text-rose-700 font-mono mt-1 block">{absentCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'LATE' ? 'ALL' : 'LATE')}
                  className={`card-premium text-left bg-amber-50/50 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    statusFilter === 'LATE' ? 'border-amber-600 ring-2 ring-amber-500/20' : 'border-amber-200'
                  }`}
                >
                  <span className="text-amber-800 text-xs uppercase font-bold block">Late</span>
                  <span className="text-2xl font-black text-amber-700 font-mono mt-1 block">{lateCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'ON_LEAVE' ? 'ALL' : 'ON_LEAVE')}
                  className={`card-premium text-left bg-purple-50/50 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    statusFilter === 'ON_LEAVE' ? 'border-purple-600 ring-2 ring-purple-500/20' : 'border-purple-200'
                  }`}
                >
                  <span className="text-purple-800 text-xs uppercase font-bold block">On Leave</span>
                  <span className="text-2xl font-black text-purple-700 font-mono mt-1 block">{onLeaveCount}</span>
                </button>

                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                  <span className="text-teal-800 text-xs uppercase font-bold block">Work Hours</span>
                  <span className="text-2xl font-black text-teal-700 font-mono mt-1 block">
                    {historyData?.summary?.totalWorkHours ?? 0}h
                  </span>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                  <span className="text-amber-800 text-xs uppercase font-bold block">Overtime</span>
                  <span className="text-2xl font-black text-amber-700 font-mono mt-1 block">
                    {historyData?.summary?.totalOvertimeHours ?? 0}h
                  </span>
                </div>
              </div>

              {/* Color Legend + Active Filter Reset */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4 font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Full Day
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" /> Half Day
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Absent
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Late
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> On Leave
                  </span>
                </div>

                {statusFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter('ALL')}
                    className="text-xs font-bold text-teal-700 hover:underline cursor-pointer"
                  >
                    Clear Status Filter ({statusFilter.replace('_', ' ')})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const excelRows = visibleRows.map((rec: any) => ({
                      Date: rec.date,
                      Day: rec.dayName,
                      EmployeeId: user?.employeeId || '',
                      EmployeeName: user?.fullName || '',
                      AssignedShift: rec.shiftWindow,
                      CheckIn: rec.checkInTime ? formatClockTime(rec.checkInTime) : '—',
                      CheckOut: rec.checkOutTime ? formatClockTime(rec.checkOutTime) : '—',
                      WorkHours: rec.totalWorkMinutes > 0 ? `${Math.floor(rec.totalWorkMinutes / 60)}h ${rec.totalWorkMinutes % 60}m` : '—',
                      Breaks: rec.totalBreakMinutes > 0 ? `${rec.totalBreakMinutes}m` : '0m',
                      Status: rec.status === 'PRESENT' ? 'FULL DAY' : rec.status.replace('_', ' '),
                      Overtime: rec.overtimeMinutes > 0 ? `+${rec.overtimeMinutes}m` : '0m',
                    }));
                    exportAttendanceToExcel(
                      excelRows,
                      `My_Attendance_${user?.employeeId || 'EMP'}_${selectedMonth}.xlsx`,
                      'My Attendance'
                    );
                  }}
                  disabled={visibleRows.length === 0}
                  className="interactive-btn-hover flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50 ml-auto"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>
              </div>

              {/* Daily-Wise History Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-100 text-slate-800 uppercase text-xs tracking-wider border-b border-slate-200 font-bold">
                    <tr>
                      <th className="py-3.5 px-4">Date</th>
                      <th className="py-3.5 px-4">Assigned Shift</th>
                      <th className="py-3.5 px-4">Check-In</th>
                      <th className="py-3.5 px-4">Check-Out</th>
                      <th className="py-3.5 px-4">Work Hours</th>
                      <th className="py-3.5 px-4">Breaks</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Overtime</th>
                      <th className="py-3.5 px-4 text-right">Correction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans text-slate-700">
                    {visibleRows.length > 0 ? (
                      visibleRows.map((rec: any) => {
                        const inTime = rec.checkInTime ? formatClockTime(rec.checkInTime) : '—';
                        const outTime = rec.checkOutTime ? formatClockTime(rec.checkOutTime) : '—';
                        const workHrs =
                          rec.totalWorkMinutes > 0
                            ? `${Math.floor(rec.totalWorkMinutes / 60)}h ${rec.totalWorkMinutes % 60}m`
                            : '—';

                        let badgeColor = 'bg-emerald-50 text-emerald-800 border-emerald-300';
                        let dotColor = 'bg-emerald-500';
                        let rowBg = '';
                        let displayStatus = 'FULL DAY';

                        if (rec.status === 'LATE') {
                          badgeColor = 'bg-amber-50 text-amber-800 border-amber-300';
                          dotColor = 'bg-amber-500';
                          displayStatus = 'LATE';
                        } else if (rec.status === 'HALF_DAY') {
                          badgeColor = 'bg-yellow-50 text-yellow-800 border-yellow-400';
                          dotColor = 'bg-yellow-400';
                          rowBg = 'bg-yellow-50/20';
                          displayStatus = 'HALF DAY';
                        } else if (rec.status === 'ABSENT') {
                          badgeColor = 'bg-rose-50 text-rose-700 border-rose-300';
                          dotColor = 'bg-rose-500';
                          rowBg = 'bg-rose-50/25';
                          displayStatus = 'ABSENT';
                        } else if (rec.status === 'ON_LEAVE') {
                          badgeColor = 'bg-purple-50 text-purple-800 border-purple-300';
                          dotColor = 'bg-purple-500';
                          displayStatus = 'ON LEAVE';
                        } else if (rec.status === 'WEEKEND') {
                          badgeColor = 'bg-slate-100 text-slate-600 border-slate-300';
                          dotColor = 'bg-slate-400';
                          rowBg = 'bg-slate-50/50';
                          displayStatus = 'WEEKEND';
                        } else if (rec.status === 'NOT_CHECKED_IN') {
                          badgeColor = 'bg-rose-50 text-rose-700 border-rose-200';
                          dotColor = 'bg-rose-400';
                          displayStatus = 'NOT CHECKED IN';
                        }

                        return (
                          <tr key={rec.id} className={`interactive-row-hover hover:bg-teal-50/30 transition ${rowBg}`}>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="font-mono font-bold text-slate-900">{rec.date}</span>
                              <span className="ml-2 text-xs font-semibold text-slate-500">({rec.dayName})</span>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                              {rec.shiftWindow}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-slate-800 whitespace-nowrap">{inTime}</td>
                            <td className="py-3.5 px-4 font-mono text-slate-800 whitespace-nowrap">{outTime}</td>
                            <td className="py-3.5 px-4 font-mono text-teal-700 font-bold whitespace-nowrap">
                              {rec.status === 'ON_LEAVE' || rec.status === 'ABSENT' || rec.status === 'WEEKEND' ? '—' : workHrs}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                              {rec.totalBreakMinutes > 0 ? `${rec.totalBreakMinutes}m` : '—'}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black border uppercase tracking-wider ${badgeColor}`}>
                                <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                                {displayStatus}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-amber-700 font-semibold whitespace-nowrap">
                              {rec.overtimeMinutes > 0 ? `+${rec.overtimeMinutes}m` : '—'}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              {rec.status !== 'WEEKEND' && (
                                <button
                                  type="button"
                                  onClick={() => openCorrectionForDate(rec.date)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200 hover:border-teal-200 text-xs font-bold transition cursor-pointer"
                                  title={`Request correction for ${rec.date}`}
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Correct</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-500 font-medium">
                          No attendance records found for this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          );
        })()}
      </div>

      {/* Embedded Attendance Correction Modal */}
      {showCorrectionModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="panel-premium bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-black text-slate-900">Request Attendance Correction</h3>
              <button
                type="button"
                onClick={() => setShowCorrectionModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCorrection} className="space-y-4 text-sm">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Attendance Date</label>
                <input
                  type="date"
                  required
                  value={corrDate}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setCorrDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correct Check-In</label>
                  <input
                    type="time"
                    value={corrInTime}
                    onChange={(e) => setCorrInTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correct Check-Out</label>
                  <input
                    type="time"
                    value={corrOutTime}
                    onChange={(e) => setCorrOutTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Reason for Correction</label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Missed punch-in due to network issue / client meeting..."
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:outline-none focus:border-teal-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCorrectionModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={corrSubmitting}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{corrSubmitting ? 'Submitting...' : 'Submit Correction'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
