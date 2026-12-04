'use client';

import React, { useState, useEffect } from 'react';
import { Calendar, Clock, FileBarChart, Activity, Sparkles, RefreshCw } from 'lucide-react';
import { clientCache } from '@/lib/client-cache';
import { ClientAttendanceView } from './ClientAttendanceView';
import { ClientTimesheetsView } from './ClientTimesheetsView';
import { ClientReportsView } from './ClientReportsView';
import { ClientWorkforceView } from './ClientWorkforceView';

export interface ClientAttendanceHubProps {
  initialSubTab?: string;
  onSubTabChange?: (tab: string) => void;
  onSelectEmployee?: (employeeId: string) => void;
}

export const ClientAttendanceHub: React.FC<ClientAttendanceHubProps> = ({
  initialSubTab = 'attendance',
  onSubTabChange,
  onSelectEmployee,
}) => {
  const [subTab, setSubTab] = useState<string>(() => {
    if (initialSubTab === 'timesheets' || initialSubTab === 'reports' || initialSubTab === 'workforce') {
      return initialSubTab;
    }
    return 'attendance';
  });

  const [suiteRefreshKey, setSuiteRefreshKey] = useState(0);
  const [suiteRefreshing, setSuiteRefreshing] = useState(false);

  const handleRefreshSuite = () => {
    setSuiteRefreshing(true);
    clientCache.clear('client_attendance_');
    clientCache.clear('client_timesheets_');
    clientCache.clear('client_reports_');
    clientCache.clear('client_workforce_');
    setSuiteRefreshKey((prev) => prev + 1);
    setTimeout(() => setSuiteRefreshing(false), 600);
  };

  useEffect(() => {
    if (initialSubTab && ['attendance', 'timesheets', 'reports', 'workforce'].includes(initialSubTab)) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handleSubTabChange = (t: string) => {
    setSubTab(t);
    if (onSubTabChange) {
      onSubTabChange(t);
    }
  };

  const tabs = [
    { id: 'attendance', label: 'Daily Attendance & Shifts', icon: Calendar },
    { id: 'timesheets', label: 'Timesheets & Billable Hours', icon: Clock },
    { id: 'reports', label: 'Governance & Analytics', icon: FileBarChart },
    { id: 'workforce', label: 'Live Telemetry & Radar', icon: Activity, isLive: true },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Sub-Tabs Navigation Bar (Zero Repetition) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2.5 shadow-xs flex items-center gap-2 overflow-x-auto">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isActive = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSubTabChange(t.id)}
              className={`interactive-btn-hover flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
              <span>{t.label}</span>
              {t.isLive && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {/* Render Active View */}
      {subTab === 'attendance' && <ClientAttendanceView key={`hub-attendance-${suiteRefreshKey}`} onSelectEmployee={onSelectEmployee} />}
      {subTab === 'timesheets' && <ClientTimesheetsView key={`hub-timesheets-${suiteRefreshKey}`} onSelectEmployee={onSelectEmployee} />}
      {subTab === 'reports' && <ClientReportsView key={`hub-reports-${suiteRefreshKey}`} />}
      {subTab === 'workforce' && <ClientWorkforceView key={`hub-workforce-${suiteRefreshKey}`} />}
    </div>
  );
};
