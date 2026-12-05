'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Users,
  ShieldAlert,
  ArrowUpRight,
  RefreshCw,
  Plus,
  Layers,
  ChevronRight,
  UserCheck,
  BarChart3,
  PieChart as PieChartIcon,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';

interface CmsDashboardViewProps {
  onNavigateTab: (tab: string, clientId?: string) => void;
}

export const CmsDashboardView: React.FC<CmsDashboardViewProps> = ({ onNavigateTab }) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/cms/dashboard');
      if (!res.ok) {
        throw new Error('Failed to load CMS dashboard statistics');
      }
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      } else {
        throw new Error(json.error || 'Failed to load metrics');
      }
    } catch (err: any) {
      console.error('Error fetching CMS metrics:', err);
      setError(err.message || 'Error loading dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  if (loading && !data) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[420px] space-y-3">
        <div className="w-9 h-9 rounded-full border-2 border-slate-200 border-t-[#0D9488] animate-spin" />
        <p className="text-sm font-semibold text-slate-600">Loading CMS Dashboard...</p>
      </div>
    );
  }

  const kpis = data?.kpis || {
    totalClients: 0,
    activeClients: 0,
    inactiveClients: 0,
    totalEmployees: 0,
    activeEmployees: 0,
    inactiveEmployees: 0,
    blockedEmployees: 0,
  };

  const moduleDist = data?.moduleDistribution || { CMS: 0, EMS: 0, HRM: 0, totalSubscribedClients: 0 };
  const recentClients = data?.recentClients || [];
  const clientWiseSummary = data?.clientWiseSummary || [];
  const recentActivity = data?.recentActivity || [];

  const cmsCount = moduleDist.CMS ?? moduleDist.EMS ?? kpis.totalClients ?? 0;
  const hrmCount = moduleDist.HRM ?? 0;
  const activeRate = kpis.totalClients > 0 ? Math.round((kpis.activeClients / kpis.totalClients) * 100) : 0;

  // Graph 1: Top Organizations by Staff Count (top 8 with staff)
  const workforceChartData = [...clientWiseSummary]
    .filter((c: any) => (c.employeeCount || 0) > 0)
    .sort((a: any, b: any) => (b.employeeCount || 0) - (a.employeeCount || 0))
    .slice(0, 8)
    .map((c: any) => ({
      name: c.companyName?.length > 15 ? `${c.companyName.slice(0, 13)}…` : c.companyName || c.clientId,
      fullName: c.companyName || c.clientId,
      staff: c.employeeCount || 0,
    }));

  // Graph 2: Platform Breakdown (Clients, Modules, Staff)
  const platformChartData = [
    { name: 'Active Clients', value: kpis.activeClients || 0, color: '#0d9488' },
    { name: 'Inactive Clients', value: kpis.inactiveClients || 0, color: '#94a3b8' },
    { name: 'CMS Module', value: cmsCount, color: '#0284c7' },
    { name: 'HRM Module', value: hrmCount, color: '#7c3aed' },
    { name: 'Active Staff', value: kpis.activeEmployees || 0, color: '#10b981' },
  ];

  return (
    <div className="w-full space-y-6 pb-8">
      {/* Top Action Header (Clean Title Only) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white px-6 py-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            Client Management System (CMS)
          </h1>
          <span className="text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/25">
            Admin Governance
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={fetchDashboardData}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold rounded-xl border border-slate-200 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-slate-600 ${loading ? 'animate-spin text-[#0D9488]' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('cms-onboarding')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Onboard New Client</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700 font-semibold">
          {error}
        </div>
      )}

      {/* Row 1: 4 Balanced KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div
          onClick={() => onNavigateTab('cms-clients')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-[#0D9488] transition-all cursor-pointer group flex flex-col justify-between min-h-[132px]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Total Clients</span>
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black text-slate-900 font-mono">{kpis.totalClients}</div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 mt-1.5">
              <span className="text-emerald-700 font-bold">{kpis.activeClients} Active</span>
              <span>•</span>
              <span>{kpis.inactiveClients} Inactive</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('cms-clients')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-[#0D9488] transition-all cursor-pointer group flex flex-col justify-between min-h-[132px]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Total Employees</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black text-slate-900 font-mono">{kpis.totalEmployees}</div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 mt-1.5">
              <span className="text-emerald-700 font-bold">{kpis.activeEmployees} Active</span>
              <span>•</span>
              <span>{kpis.inactiveEmployees} Inactive</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Active Clients</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black text-slate-900 font-mono">{kpis.activeClients}</div>
            <div className="text-xs font-bold text-emerald-700 mt-1.5">{activeRate}% Active Rate</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between min-h-[132px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Blocked Staff</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-3xl font-black text-rose-700 font-mono">{kpis.blockedEmployees}</div>
            <div className="text-xs font-semibold text-slate-600 mt-1.5">Governance Suspended</div>
          </div>
        </div>
      </div>

      {/* Row 2: Visual Analytics Graphs (Side by Side, Equal Height) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Platform Distribution Graph */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-[#0D9488]" />
              <span>CMS &amp; HRM Platform Distribution</span>
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
                CMS: {cmsCount}
              </span>
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200">
                HRM: {hrmCount}
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={platformChartData} margin={{ top: 10, right: 16, left: -10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: '12px', borderColor: '#cbd5e1', fontSize: '13px', fontWeight: 600 }}
                />
                <Bar dataKey="value" name="Count" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {platformChartData.map((entry, idx) => (
                    <Cell key={`cell-${idx}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Top Organizations by Workforce Scale */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#0D9488]" />
              <span>Top Organizations by Workforce</span>
            </h2>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
              {kpis.totalEmployees} Total Staff
            </span>
          </div>

          {workforceChartData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workforceChartData} margin={{ top: 10, right: 16, left: -10, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} />
                  <YAxis tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} allowDecimals={false} />
                  <Tooltip
                    formatter={(value: any) => [`${value} Staff`, 'Workforce']}
                    labelFormatter={(_label: any, payload: any) => payload?.[0]?.payload?.fullName || _label}
                    contentStyle={{ borderRadius: '12px', borderColor: '#cbd5e1', fontSize: '13px', fontWeight: 600 }}
                  />
                  <Bar dataKey="staff" name="Staff Count" fill="#0d9488" radius={[8, 8, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              No organization workforce data available.
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Organizations Table (2/3) & Recently Onboarded + Audit Trail (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Left Column (2/3): Client-wise Workforce Summary Table */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col h-full">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0D9488]" />
              <span>Organizations &amp; Workforce Scale</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('cms-clients')}
              className="text-sm font-bold text-[#0D9488] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View All Clients</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-xs font-extrabold text-slate-600 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Client ID</th>
                  <th className="py-3.5 px-4">Organization</th>
                  <th className="py-3.5 px-4">Industry</th>
                  <th className="py-3.5 px-4">Workforce</th>
                  <th className="py-3.5 px-4">Modules</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {clientWiseSummary.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      No client organizations found.
                    </td>
                  </tr>
                ) : (
                  clientWiseSummary.map((c: any) => {
                    const mods: string[] = Array.from(
                      new Set<string>(
                        ((c.assignedModules as string[]) || ['CMS'])
                          .map((m) => (m.toUpperCase() === 'EMS' ? 'CMS' : m.toUpperCase()))
                          .filter((m) => ['CMS', 'HRM'].includes(m))
                      )
                    );
                    return (
                      <tr
                        key={c.id}
                        onClick={() => onNavigateTab('cms-selected-client', c.id)}
                        className="interactive-row-hover hover:bg-teal-50/30 transition cursor-pointer"
                      >
                        <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-900 whitespace-nowrap">{c.clientId}</td>
                        <td className="py-3.5 px-4">
                          <div className="title-interactive-hover font-bold text-slate-900 text-sm inline-block">{c.companyName}</div>
                          <div className="text-xs text-slate-600 flex items-center gap-1.5 mt-0.5">
                            <span
                              className={`w-2 h-2 rounded-full ${c.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                            />
                            <span>{c.status}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">{c.industry}</td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                            {c.employeeCount} staff
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {mods.map((m) => (
                              <span
                                key={m}
                                className={`text-xs font-extrabold uppercase px-2 py-0.5 rounded-md border ${m === 'HRM'
                                  ? 'bg-purple-50 text-purple-800 border-purple-200'
                                  : 'bg-teal-50 text-teal-800 border-teal-200'
                                  }`}
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onNavigateTab('cms-selected-client', c.id)}
                            className="px-3 py-1.5 text-xs font-bold bg-[#0D9488]/10 hover:bg-[#0D9488]/20 text-[#0D9488] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Open Profile
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column (1/3): Recently Onboarded & Audit Event Trail */}
        <div className="flex flex-col gap-5 h-full">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                Recently Onboarded
              </h2>
              <span className="text-xs font-bold text-slate-500 font-mono">Last 5</span>
            </div>

            <div className="space-y-2.5">
              {recentClients.length === 0 ? (
                <p className="text-sm text-slate-500 py-3 text-center">No recent onboardings.</p>
              ) : (
                recentClients.slice(0, 5).map((rc: any) => (
                  <div
                    key={rc.id}
                    onClick={() => onNavigateTab('cms-selected-client', rc.id)}
                    className="p-3.5 rounded-xl border border-slate-200/80 hover:border-[#0D9488]/50 hover:bg-slate-50 transition-all cursor-pointer flex items-center justify-between"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-sm font-bold text-slate-900 truncate">{rc.companyName}</div>
                      <div className="text-xs text-slate-600 font-mono mt-0.5 truncate">
                        {rc.clientId} • {rc.contactPerson}
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3.5 flex-1 flex flex-col">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
              Audit Event Trail
            </h2>
            <div className="space-y-3">
              {recentActivity.length === 0 ? (
                <p className="text-sm text-slate-500 py-3 text-center">No recent audit logs.</p>
              ) : (
                recentActivity.slice(0, 5).map((log: any) => (
                  <div key={log.id} className="text-xs border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-xs text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                        {log.action}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">
                        {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 mt-1.5 truncate font-medium">
                      {log.entityType} ID: {log.entityId || 'N/A'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
