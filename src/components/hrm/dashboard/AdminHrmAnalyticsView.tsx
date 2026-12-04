'use client';

import React, { useEffect, useState } from 'react';
import {
  Building2,
  Users,
  Banknote,
  TrendingUp,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Search,
  RefreshCw,
  Calendar,
  LifeBuoy,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

interface AdminHrmAnalyticsViewProps {
  initialFocus?: 'overview' | 'payroll';
}

export const AdminHrmAnalyticsView: React.FC<AdminHrmAnalyticsViewProps> = ({
  initialFocus = 'overview',
}) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'ALL' | 'HRM' | 'CMS_ONLY'>('ALL');
  const [viewMode, setViewMode] = useState<'overview' | 'payroll'>(initialFocus);

  useEffect(() => {
    setViewMode(initialFocus);
  }, [initialFocus]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hrm/admin-analytics');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (e) {
      console.error('Failed to load admin HRM analytics:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const summary = data?.summary || {};
  const statutory = summary.statutorySummary || {};
  const clients: any[] = data?.clients || [];
  const trend: any[] = data?.monthlyPayrollTrend || [];

  const filteredClients = clients.filter((c) => {
    if (moduleFilter === 'HRM' && !c.hrmEnabled) return false;
    if (moduleFilter === 'CMS_ONLY' && c.hrmEnabled) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.companyName?.toLowerCase().includes(q) ||
        c.clientId?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const formatINR = (val: number) => `₹${Math.round(val || 0).toLocaleString('en-IN')}`;

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-slate-500 text-sm">
        Loading Platform HRM & Payroll Analytics...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-200">
              Platform Admin Command
            </span>
            <span className="text-xs text-slate-400 font-mono">Multi-Tenant Telemetry</span>
          </div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
            {viewMode === 'payroll'
              ? 'Platform Payroll & Statutory Analytics'
              : 'Admin HRM & Client Workforce Analytics'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Aggregated cross-client HRM adoption, workforce attendance health, and payroll volume across all organizations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === 'overview' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              Workforce Overview
            </button>
            <button
              type="button"
              onClick={() => setViewMode('payroll')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === 'payroll' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              Payroll & Statutory
            </button>
          </div>
          <button
            type="button"
            onClick={fetchAnalytics}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-teal-400 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">HRM Subscribed Clients</span>
            <Building2 className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {summary.hrmClientsCount || 0} <span className="text-xs font-semibold text-slate-400">/ {summary.totalClients || 0} total</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Clients with active HRM Suite access</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">Platform Active Staff</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {summary.totalActiveStaff || 0}{' '}
            <span className="text-xs font-semibold text-emerald-600">
              ({summary.presentToday || 0} present today)
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Across all client organizations</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">Total Net Payroll Volume</span>
            <Banknote className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{formatINR(summary.totalNetVolume)}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.finalizedCycles || 0} finalized / {summary.totalPayrollCycles || 0} total cycles
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">Open Leaves & Helpdesk</span>
            <LifeBuoy className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {(summary.pendingLeaves || 0) + (summary.openSupport || 0)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.pendingLeaves || 0} pending leaves • {summary.openSupport || 0} open tickets/requests
          </p>
        </div>
      </div>

      {/* Statutory & Trend Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-teal-600" />
                <span>Platform Monthly Payroll Volume (All Clients)</span>
              </h3>
              <p className="text-xs text-slate-500">Gross vs Net payout trend across recent cycles</p>
            </div>
          </div>
          {trend.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: any) => formatINR(Number(v))} />
                  <Bar dataKey="gross" name="Gross Payroll" fill="#0d9488" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="net" name="Net Payable" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400">
              No payroll cycles processed across clients yet.
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <span>Statutory Compliance Totals</span>
          </h3>
          <p className="text-xs text-slate-500">Aggregated statutory filings across client payrolls</p>
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-xs font-bold text-slate-700">EPF (Emp + Empr)</span>
              <span className="text-sm font-black text-slate-900">{formatINR(statutory.pfTotal)}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-xs font-bold text-slate-700">ESIC (Emp + Empr)</span>
              <span className="text-sm font-black text-slate-900">{formatINR(statutory.esiTotal)}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-xs font-bold text-slate-700">Professional Tax (PT)</span>
              <span className="text-sm font-black text-slate-900">{formatINR(statutory.ptTotal)}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-xs font-bold text-slate-700">TDS Withheld</span>
              <span className="text-sm font-black text-slate-900">{formatINR(statutory.tdsTotal)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Per-Client HRM & Payroll Analytics Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900">Client-Wise HRM & Payroll Breakdown</h3>
            <p className="text-xs text-slate-500">
              Read-only administrative overview of each organization&apos;s staff utilization, attendance, and payroll cycles.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search client..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value as any)}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-xl bg-white"
            >
              <option value="ALL">All Clients</option>
              <option value="HRM">HRM Enabled</option>
              <option value="CMS_ONLY">CMS Only</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">Plan & Modules</th>
                <th className="py-3 px-4">Staff / Quota</th>
                <th className="py-3 px-4">Present / Att %</th>
                <th className="py-3 px-4">Leaves / Tickets</th>
                <th className="py-3 px-4">Latest Payroll Cycle</th>
                <th className="py-3 px-4 text-right">Net Disbursed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredClients.length > 0 ? (
                filteredClients.map((c) => (
                  <tr key={c.id} className="hover:bg-teal-50/20 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{c.companyName}</div>
                      <div className="text-[11px] font-mono text-teal-700">{c.clientId}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-700">{c.plan}</div>
                      <div className="flex items-center gap-1 mt-1">
                        {c.assignedModules.map((m: string) => (
                          <span
                            key={m}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              m === 'HRM'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-teal-50 text-teal-700 border border-teal-200'
                            }`}
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono">
                      <span className="font-bold text-slate-900">{c.activeStaff}</span>
                      <span className="text-slate-400"> / {c.maxEmployees}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="font-bold text-slate-900">{c.presentToday} today</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{c.attendanceRate}% month avg</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Calendar className="w-3.5 h-3.5 text-amber-500" />
                        <span>{c.pendingLeaves} leaves</span>
                        <span className="text-slate-300">•</span>
                        <Clock className="w-3.5 h-3.5 text-indigo-500" />
                        <span>{c.openSupport} open</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {c.latestPeriod ? (
                        <div>
                          <span className="font-mono font-bold text-slate-900">{c.latestPeriod.periodCode}</span>
                          <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                            {c.latestPeriod.status}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">No cycles yet</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                      {formatINR(c.totalPayrollDisbursed)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No matching client organizations found.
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
