'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { buildAdminClientUrl } from '@/lib/routes';
import {
  Users,
  UserPlus,
  CheckSquare,
  Clock,
  Calendar,
  ShieldCheck,
  Building2,
  ChevronRight,
  Layers,
  ArrowLeft,
  UserCheck,
} from 'lucide-react';
import { EmployeesView } from '../employees/EmployeesView';
import { EmployeeOnboardingWizard } from '../employees/EmployeeOnboardingWizard';
import { TaskManager } from '../tasks/TaskManager';
import { AdminAttendanceView } from '../attendance/AdminAttendanceView';
import { LeaveView } from '../leave/LeaveView';
import { BlockHistoryView } from '../employees/BlockHistoryView';

export interface CmsClientEmsViewProps {
  client: any;
  urlClientId?: string;
  onBackToClientProfile?: () => void;
  initialTab?: string;
}

export const CmsClientEmsView: React.FC<CmsClientEmsViewProps> = ({
  client,
  urlClientId,
  onBackToClientProfile,
  initialTab = 'employees',
}) => {
  const router = useRouter();
  const emsTab = initialTab || 'employees';
  const setEmsTab = (nextTab: string) => {
    router.push(buildAdminClientUrl(urlClientId || client.clientId || client.id, 'ems', nextTab));
  };

  const navItems = [
    { id: 'employees', label: 'Employees', icon: Users, desc: 'Client workforce directory' },
    { id: 'onboarding', label: 'Employee Onboarding', icon: UserPlus, desc: 'Generate GI-EMP-XXXXXX' },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare, desc: 'Client-scoped task pipeline' },
    { id: 'attendance', label: 'Attendance', icon: Clock, desc: 'Daily punch logs & hours' },
    { id: 'leave', label: 'Leave', icon: Calendar, desc: 'Applications & approvals' },
    { id: 'workforce', label: 'Workforce Mgmt', icon: ShieldCheck, desc: 'Lifecycle & block history' },
  ];

  return (
    <div className="space-y-5">
      {/* EMS Sub-Navigation Tabs (Duplicate Client Header Removed) */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-1.5 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = emsTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setEmsTab(item.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#0D9488] text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content Display (Strictly Scoped) */}
      <div className="min-h-[500px]">
        {/* 1. Employees Directory */}
        {emsTab === 'employees' && (
          <EmployeesView
            onNavigateToOnboarding={() => setEmsTab('onboarding')}
            initialClientId={client.id}
            hideClientFilter={true}
          />
        )}

        {/* 2. Employee Onboarding Wizard */}
        {emsTab === 'onboarding' && (
          <div className="space-y-4">
            <div className="p-3.5 bg-[#0D9488]/5 border border-[#0D9488]/20 rounded-xl text-xs text-[#0D9488] font-bold flex items-center justify-between">
              <span>Onboarding employee directly to: {client.companyName} ({client.clientId})</span>
              <button
                type="button"
                onClick={() => setEmsTab('employees')}
                className="text-xs text-slate-600 hover:text-slate-900 underline"
              >
                Back to Employees List
              </button>
            </div>
            <EmployeeOnboardingWizard
              initialClientId={client.id}
              onSuccess={() => setEmsTab('employees')}
              onCancel={() => setEmsTab('employees')}
            />
          </div>
        )}

        {/* 4. Tasks Management */}
        {emsTab === 'tasks' && (
          <TaskManager
            initialClientId={client.id}
            hideClientFilter={true}
          />
        )}

        {/* 5. Attendance Hub */}
        {emsTab === 'attendance' && (
          <AdminAttendanceView
            initialTab="workforce"
            initialClientId={client.id}
            hideClientFilter={true}
          />
        )}

        {/* 6. Leave Applications */}
        {emsTab === 'leave' && (
          <LeaveView
            initialClientId={client.id}
            hideClientFilter={true}
          />
        )}

        {/* 8. Workforce Management (Block/Unblock & Lifecycle) */}
        {emsTab === 'workforce' && (
          <BlockHistoryView
            initialClientId={client.id}
          />
        )}
      </div>
    </div>
  );
};
