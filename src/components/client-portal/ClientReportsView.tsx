'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  FileBarChart,
  Calendar,
  Download,
  TrendingUp,
  Award,
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Building2,
  PieChart,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import { formatClockTime } from '@/components/common/TimePicker12';
import { clientCache } from '@/lib/client-cache';
import { exportRecordsToExcel } from '@/lib/excel-export';

export const ClientReportsView: React.FC = () => {
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const cacheKey = `client_reports_${selectedMonth}`;
  const initialCached = clientCache.get<any>(cacheKey, 2 * 60 * 1000);
  const [loading, setLoading] = useState(() => !initialCached);
  const [data, setData] = useState<any>(() => initialCached);
  const [searchTerm, setSearchTerm] = useState('');
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const fetchReportsData = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh) {
      const cached = clientCache.get<any>(cacheKey, 2 * 60 * 1000);
      if (cached) {
        setData(cached);
        setLoading(false);
      }
    } else {
      setLoading(true);
    }

    try {
      const res = await fetch(`/api/attendance/history?month=${selectedMonth}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        clientCache.set(cacheKey, json);
      }
    } catch (e) {
      console.error('Error fetching client reports:', e);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, cacheKey]);

  useEffect(() => {
    fetchReportsData();
  }, [fetchReportsData]);

  const records = data?.records || [];
  const summary = data?.summary || {
    totalRecords: records.length,
    presentCount: 0,
    lateCount: 0,
    totalWorkHours: 0,
  };

  // Group by employee for performance & compliance stats
  const employeeMap = new Map<string, {
    empId: string;
    fullName: string;
    designation: string;
    department: string;
    presentDays: number;
    lateDays: number;
    totalMinutes: number;
    totalOvertime: number;
  }>();

  records.forEach((r: any) => {
    const emp = r.employee;
    if (!emp) return;
    const key = emp.id || emp.employeeId;
    if (!employeeMap.has(key)) {
      employeeMap.set(key, {
        empId: emp.employeeId,
        fullName: emp.fullName,
        designation: emp.designation,
        department: emp.department?.name || 'Operations',
        presentDays: 0,
        lateDays: 0,
        totalMinutes: 0,
        totalOvertime: 0,
      });
    }
    const stat = employeeMap.get(key)!;
    if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'HALF_DAY') stat.presentDays += 1;
    if (r.status === 'LATE') stat.lateDays += 1;
    stat.totalMinutes += r.totalWorkMinutes || 0;
    stat.totalOvertime += r.overtimeMinutes || 0;
  });

  const employeeStats = Array.from(employeeMap.values()).filter((s) => {
    const q = searchTerm.trim().toLowerCase();
    return (
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.empId.toLowerCase().includes(q) ||
      s.designation.toLowerCase().includes(q)
    );
  });
  const nonAbsentCount = records.filter((r: any) => r.status !== 'ABSENT').length;
  const presentOrHalf = records.filter((r: any) => ['PRESENT', 'LATE', 'WFH', 'HALF_DAY', 'FULL_DAY'].includes(r.status)).length;
  const onTimeRate = presentOrHalf > 0
    ? Math.round(((presentOrHalf - Math.min(presentOrHalf, summary.lateCount || 0)) / presentOrHalf) * 100)
    : 0;
  const attendanceRate = records.length > 0 ? Math.round((nonAbsentCount / records.length) * 100) : 0;

  const exportReport = () => {
    if (employeeStats.length === 0) {
      setReportNotice('No attendance records found to export for the selected month.');
      setTimeout(() => setReportNotice(null), 3500);
      return;
    }
    const excelRows = employeeStats.map((s) => ({
      EmployeeId: s.empId,
      EmployeeName: s.fullName,
      Designation: s.designation,
      Department: s.department,
      PresentDays: s.presentDays,
      LateDays: s.lateDays,
      TotalHours: `${Math.floor(s.totalMinutes / 60)}h ${s.totalMinutes % 60}m`,
      OvertimeHours: `${Math.floor(s.totalOvertime / 60)}h ${s.totalOvertime % 60}m`,
    }));

    exportRecordsToExcel(excelRows, `Client_Governance_Report_${selectedMonth}.xlsx`, 'Governance Report');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="title-interactive-hover text-xl font-black text-slate-900 flex items-center gap-2">
            <FileBarChart className="w-5 h-5 text-growth-teal" />
            <span>Workforce Governance & Compliance Analytics</span>
          </h2>
          <p className="subtitle-interactive-hover text-xs text-slate-500 mt-0.5">
            Executive monthly compliance audit, punctuality indexes, and departmental workforce efficiency
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="Filter by employee name or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-white border border-slate-300/80 rounded-xl text-sm px-3.5 py-2 text-slate-900 placeholder-slate-500 focus:outline-none focus:border-teal-500 shadow-sm w-52 sm:w-64"
          />

          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-white border border-slate-300/80 rounded-xl text-sm px-3.5 py-2 text-slate-900 focus:bg-white focus:outline-none focus:border-teal-500 font-mono shadow-sm"
          />

          <button
            onClick={exportReport}
            className="interactive-btn-hover flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold transition shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={() => fetchReportsData(true)}
            className="interactive-btn-hover flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300/80 text-slate-800 text-sm font-bold transition shadow-sm cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-growth-teal' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Inline Notice */}
      {reportNotice && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{reportNotice}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-600">Attendance Reliability</span>
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-growth-teal flex items-center justify-center font-bold">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-2 font-mono">{attendanceRate}%</div>
          <div className="text-xs text-teal-700 font-semibold mt-1.5 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>High platform punctuality</span>
          </div>
        </div>

        <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-600">On-Time Arrival Rate</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-emerald-600 mt-2 font-mono">{onTimeRate}%</div>
          <div className="text-xs text-slate-600 font-medium mt-1.5">
            {summary.lateCount || 0} late instances in {selectedMonth}
          </div>
        </div>

        <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-600">Cumulative Work Hours</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <Award className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-indigo-700 mt-2 font-mono">{summary.totalWorkHours || 0}h</div>
          <div className="text-xs text-slate-600 font-medium mt-1.5">
            Total staff productive hours logged
          </div>
        </div>

        <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-600">Security &amp; Policy Health</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-2 font-mono">100%</div>
          <div className="text-xs text-emerald-700 font-bold mt-1.5">
            Compliant with corporate terms
          </div>
        </div>
      </div>

      {/* Staff Utilization & Governance Table */}
      <div className="panel-premium bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-card">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="title-interactive-hover text-base font-black text-slate-900">Personnel Performance &amp; Hours Breakdown</h3>
            <p className="subtitle-interactive-hover text-sm text-slate-600 mt-0.5">Summary of attendance consistency and total work hours per assigned employee</p>
          </div>
          <span className="text-xs font-mono font-bold text-growth-teal bg-teal-50 px-3 py-1 rounded-lg border border-teal-200">
            {employeeStats.length} Assigned Staff
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100/80 text-slate-700 uppercase text-xs tracking-wider border-b border-slate-200 font-mono font-bold">
              <tr>
                <th className="py-4 px-4">Employee</th>
                <th className="py-4 px-4">Present Shifts</th>
                <th className="py-4 px-4">Punctuality (Late Days)</th>
                <th className="py-4 px-4">Total Logged Hours</th>
                <th className="py-4 px-4">Overtime Hours</th>
                <th className="py-4 px-4 text-right">Compliance Index</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans text-slate-800">
              {employeeStats.length > 0 ? (
                employeeStats.map((emp) => {
                  const empCompliance = emp.presentDays > 0 ? Math.round(((emp.presentDays - emp.lateDays) / emp.presentDays) * 100) : 100;
                  return (
                    <tr key={emp.empId} className="interactive-row-hover hover:bg-teal-50/30 transition cursor-pointer">
                      <td className="py-4 px-4">
                        <div className="title-interactive-hover font-bold text-slate-900 inline-block">{emp.fullName}</div>
                        <div className="text-xs text-slate-600 font-mono mt-0.5">
                          <span className="text-growth-teal font-bold">{emp.empId}</span> • {emp.designation}
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono font-bold text-emerald-700">
                        {emp.presentDays} Days
                      </td>
                      <td className="py-4 px-4 font-mono">
                        {emp.lateDays > 0 ? (
                          <span className="text-amber-700 font-bold">{emp.lateDays} Late</span>
                        ) : (
                          <span className="text-emerald-700 font-bold">0 Late (Perfect)</span>
                        )}
                      </td>
                      <td className="py-4 px-4 font-mono font-bold text-teal-700">
                        {Math.floor(emp.totalMinutes / 60)}h {emp.totalMinutes % 60}m
                      </td>
                      <td className="py-4 px-4 font-mono text-amber-700 font-semibold">
                        {emp.totalOvertime > 0 ? `+${Math.floor(emp.totalOvertime / 60)}h ${emp.totalOvertime % 60}m` : '—'}
                      </td>
                      <td className="py-4 px-4 text-right">
                        <span className={`px-3 py-1 rounded-full text-xs font-black border ${
                          empCompliance >= 90
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                          {empCompliance}% Punctual
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No workforce activity recorded for {selectedMonth}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
