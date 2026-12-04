'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Download,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  Check,
  X,
  AlertCircle,
  RefreshCw,
  Send,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { formatTo12Hour, formatClockTime } from '@/components/common/TimePicker12';
import { clientCache } from '@/lib/client-cache';
import { exportAttendanceToExcel } from '@/lib/excel-export';

export interface ClientAttendanceViewProps {
  onSelectEmployee?: (employeeId: string) => void;
}

export const ClientAttendanceView: React.FC<ClientAttendanceViewProps> = ({ onSelectEmployee }) => {
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const cacheKey = `client_attendance_${selectedMonth}`;
  const initialCached = clientCache.get<any>(cacheKey, 10 * 60 * 1000);
  const [searchTerm, setSearchTerm] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(() => !initialCached);
  const [historyData, setHistoryData] = useState<any>(() => initialCached);

  // Fetch Attendance History
  const fetchHistory = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh) {
      const cached = clientCache.get<any>(cacheKey, 2 * 60 * 1000);
      if (cached) {
        setHistoryData(cached);
        setLoading(false);
      }
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/attendance/history?month=${selectedMonth}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data);
        clientCache.set(cacheKey, data);
      }
    } catch (e) {
      console.error('Error fetching client attendance history:', e);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, cacheKey]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const exportExcel = () => {
    const source = filteredRecords.length > 0 ? filteredRecords : (historyData?.records || []);
    if (source.length === 0) {
      alert('No records available to export.');
      return;
    }

    const excelRows = source.map((r: any) => ({
      Date: r.date,
      EmployeeId: r.employee?.employeeId || '',
      EmployeeName: r.employee?.fullName || '',
      Designation: r.employee?.designation || '',
      CheckIn: r.checkInTime ? formatClockTime(r.checkInTime) : '—',
      CheckOut: r.checkOutTime ? formatClockTime(r.checkOutTime) : '—',
      WorkHours: r.totalWorkMinutes > 0 ? `${Math.floor(r.totalWorkMinutes / 60)}h ${r.totalWorkMinutes % 60}m` : '0h 0m',
      Breaks: `${r.totalBreakMinutes || 0}m`,
      Status: r.status,
      Overtime: r.overtimeMinutes > 0 ? `+${r.overtimeMinutes}m` : '0m',
    }));

    exportAttendanceToExcel(
      excelRows,
      `Attendance_Report_${selectedMonth}.xlsx`,
      'Attendance Report'
    );
  };

  const records = historyData?.records || [];
  const employeeOptions = Array.from(
    new Map(
      records
        .filter((r: any) => r.employee?.employeeId)
        .map((r: any) => [
          r.employee.employeeId,
          { id: r.employee.employeeId, name: r.employee.fullName || r.employee.employeeId },
        ])
    ).values()
  ) as { id: string; name: string }[];

  const filteredRecords = records.filter((r: any) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      r.employee?.fullName?.toLowerCase().includes(q) ||
      r.employee?.employeeId?.toLowerCase().includes(q) ||
      r.employee?.designation?.toLowerCase().includes(q);
    const matchesEmp = employeeFilter === 'ALL' || r.employee?.employeeId === employeeFilter;
    const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
    return matchesSearch && matchesEmp && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* TOP HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="title-interactive-hover text-2xl font-black text-slate-900 flex items-center gap-2.5">
          <Calendar className="w-6 h-6 text-growth-teal" />
          <span>Daily Workforce Attendance</span>
        </h2>

        <div className="flex items-center gap-2.5">
          <button
            onClick={exportExcel}
            className="interactive-btn-hover flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold transition shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={() => fetchHistory(true)}
            className="interactive-btn-hover flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-bold transition shadow-sm cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-growth-teal' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {/* Monthly KPI Summary */}
        {historyData?.summary && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            <div className="card-premium interactive-box-hover bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
              <span className="text-slate-600 text-xs uppercase font-extrabold tracking-wide block">Total Logged</span>
              <span className="text-2xl sm:text-3xl font-black text-slate-900 font-mono mt-1.5 block">{historyData.summary.totalRecords}</span>
            </div>
            <div className="card-premium interactive-box-hover bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
              <span className="text-emerald-700 text-xs uppercase font-extrabold tracking-wide block">Present</span>
              <span className="text-2xl sm:text-3xl font-black text-emerald-600 font-mono mt-1.5 block">{historyData.summary.presentCount}</span>
            </div>
            <div className="card-premium interactive-box-hover bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
              <span className="text-amber-700 text-xs uppercase font-extrabold tracking-wide block">Late Check-Ins</span>
              <span className="text-2xl sm:text-3xl font-black text-amber-600 font-mono mt-1.5 block">{historyData.summary.lateCount}</span>
            </div>
            <div className="card-premium interactive-box-hover bg-white border border-purple-200 p-4 rounded-2xl shadow-sm">
              <span className="text-purple-700 text-xs uppercase font-extrabold tracking-wide block">On Leave</span>
              <span className="text-2xl sm:text-3xl font-black text-purple-600 font-mono mt-1.5 block">{historyData.summary.onLeaveCount || 0}</span>
            </div>
            <div className="card-premium interactive-box-hover bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
              <span className="text-teal-700 text-xs uppercase font-extrabold tracking-wide block">Total Work Hours</span>
              <span className="text-2xl sm:text-3xl font-black text-teal-700 font-mono mt-1.5 block">{historyData.summary.totalWorkHours}h</span>
            </div>
          </div>
        )}

        {/* Filters Bar */}
        <div className="panel-premium flex flex-col sm:flex-row items-center gap-3 bg-white border border-slate-200 p-3.5 rounded-2xl shadow-sm">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-50 border border-slate-300/80 rounded-xl text-sm px-3.5 py-2 text-slate-900 focus:bg-white focus:outline-none focus:border-teal-500 font-mono font-medium"
          />

          <div className="relative flex-1 w-full sm:w-auto">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by employee name or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300/80 rounded-xl pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder-slate-500 focus:bg-white focus:outline-none focus:border-teal-500"
            />
          </div>

          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="bg-slate-50 border border-slate-300/80 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-teal-500 w-full sm:w-auto"
          >
            <option value="ALL">All Employees ({employeeOptions.length})</option>
            {employeeOptions.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.id})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-50 border border-slate-300/80 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-teal-500 w-full sm:w-auto"
          >
            <option value="ALL">All Statuses</option>
            <option value="PRESENT">Full Day (Present)</option>
            <option value="HALF_DAY">Half Day</option>
            <option value="LATE">Late</option>
            <option value="EARLY_EXIT">Early Exit</option>
            <option value="ON_LEAVE">On Leave</option>
            <option value="ABSENT">Absent</option>
          </select>

          {(searchTerm || employeeFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setEmployeeFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 transition cursor-pointer shrink-0"
            >
              Clear
            </button>
          )}
        </div>

        {/* Table */}
        <div className="panel-premium bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100/80 text-slate-700 uppercase text-xs tracking-wider border-b border-slate-200 font-mono font-bold">
                <tr>
                  <th className="py-4 px-4">Date</th>
                  <th className="py-4 px-4">Employee</th>
                  <th className="py-4 px-4">Check-In</th>
                  <th className="py-4 px-4">Check-Out</th>
                  <th className="py-4 px-4">Net Work Time</th>
                  <th className="py-4 px-4">Breaks</th>
                  <th className="py-4 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans text-slate-800">
                {filteredRecords.length > 0 ? (
                  filteredRecords.map((r: any) => {
                    const inStr = r.checkInTime ? formatClockTime(r.checkInTime) : '—';
                    const outStr = r.checkOutTime ? formatClockTime(r.checkOutTime) : '—';
                    const workHrs = `${Math.floor((r.totalWorkMinutes || 0) / 60)}h ${(r.totalWorkMinutes || 0) % 60}m`;

                    let badgeColor = 'bg-emerald-50 text-emerald-800 border-emerald-300';
                    let dotColor = 'bg-emerald-500';
                    let displayStatus = 'FULL DAY';
                    if (r.status === 'WFH') {
                      displayStatus = 'FULL DAY (WFH)';
                    } else if (r.status === 'LATE') {
                      badgeColor = 'bg-amber-50 text-amber-800 border-amber-300';
                      dotColor = 'bg-amber-500';
                      displayStatus = 'LATE';
                    } else if (r.status === 'HALF_DAY') {
                      badgeColor = 'bg-yellow-50 text-yellow-800 border-yellow-400';
                      dotColor = 'bg-yellow-400';
                      displayStatus = 'HALF DAY';
                    } else if (r.status === 'EARLY_EXIT') {
                      badgeColor = 'bg-rose-50 text-rose-700 border-rose-300';
                      dotColor = 'bg-rose-500';
                      displayStatus = 'EARLY EXIT';
                    } else if (r.status === 'ABSENT') {
                      badgeColor = 'bg-rose-50 text-rose-700 border-rose-300';
                      dotColor = 'bg-rose-500';
                      displayStatus = 'ABSENT';
                    } else if (r.status === 'ON_LEAVE') {
                      badgeColor = 'bg-purple-50 text-purple-800 border-purple-300';
                      dotColor = 'bg-purple-500';
                      displayStatus = 'ON LEAVE';
                    }

                    return (
                      <tr
                        key={r.id}
                        onClick={() => {
                          const empId = r.employee?.employeeId || r.employeeId;
                          if (empId && onSelectEmployee) onSelectEmployee(empId);
                        }}
                        className="interactive-row-hover hover:bg-teal-50/30 transition cursor-pointer"
                      >
                        <td className="py-4 px-4 font-mono font-bold text-slate-900">{r.date}</td>
                        <td className="py-4 px-4">
                          <div className="title-interactive-hover font-bold text-slate-900 inline-block">{r.employee?.fullName}</div>
                          <div className="text-xs text-slate-600 font-mono mt-0.5">
                            <span className="text-growth-teal font-bold">{r.employee?.employeeId}</span> • {r.employee?.designation}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-teal-700 font-bold">
                            <Clock className="w-3.5 h-3.5 text-growth-teal" />
                            <span>
                              Shift: {r.employee?.shiftStartTime === 'FLEXIBLE'
                                ? 'Flexible (No Late)'
                                : `${formatTo12Hour(r.employee?.shiftStartTime || '10:00')} - ${formatTo12Hour(r.employee?.shiftEndTime || '19:00')}`}
                            </span>
                          </div>
                        </td>
                        <td className="py-4 px-4 font-mono font-medium text-slate-800">{inStr}</td>
                        <td className="py-4 px-4 font-mono font-medium text-slate-800">{outStr}</td>
                        <td className="py-4 px-4 font-mono text-teal-700 font-bold">{r.status === 'ON_LEAVE' ? '—' : workHrs}</td>
                        <td className="py-4 px-4 font-mono text-slate-600">{r.totalBreakMinutes || 0}m</td>
                        <td className="py-4 px-4">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border uppercase tracking-wider ${badgeColor}`}>
                            <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                            <span>{displayStatus}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No attendance records found for {selectedMonth}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
