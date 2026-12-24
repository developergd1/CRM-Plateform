'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { buildAdminHrmUrl, AdminHrmTab, HrmConfigTab } from '@/lib/routes';
import { GrowthIndiaLogo } from '@/components/brand/GrowthIndiaLogo';
import { PlatformSwitcherDropdown } from '../admin/PlatformSwitcherDropdown';
import { PlatformProfile } from '../admin/AdminPlatformGateway';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { hrmStore } from '@/lib/hrmStore';
import { AdminHrmAnalyticsView } from './dashboard/AdminHrmAnalyticsView';
import { HrmConfigurationView } from './config/HrmConfigurationView';
import { HrmWorkflowEngineView } from './workflows/HrmWorkflowEngineView';
import {
  BarChart3,
  Banknote,
  Sliders,
  GitPullRequest,
  ArrowLeft,
  LogOut,
  Lock,
} from 'lucide-react';
import { canAdminAccessPlatform, canAccessHrmSection } from '@/lib/rbac';

interface HrmPlatformShellProps {
  onSelectPlatform: (platform: PlatformProfile) => void;
  urlTab?: AdminHrmTab;
  urlConfigTab?: HrmConfigTab;
}

export const HrmPlatformShell: React.FC<HrmPlatformShellProps> = ({
  onSelectPlatform,
  urlTab = 'overview',
  urlConfigTab = 'payroll',
}) => {
  const { user, logout } = useAuth();
  const router = useRouter();
  const currentTenant = hrmStore.tenants[0];
  const activeTab: AdminHrmTab = urlTab;
  const setActiveTab = (tab: AdminHrmTab, configTab?: HrmConfigTab) => {
    router.push(buildAdminHrmUrl(tab, configTab || urlConfigTab));
  };

  const hasHrmAccess = canAdminAccessPlatform(user, 'HRM');

  if (!hasHrmAccess) {
    return (
      <div className="h-screen max-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-5 shadow-xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-black text-slate-900">HRM Analytics Access Restricted</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Your delegated administrator profile does not have authority to access Platform HRM Analytics.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectPlatform('GATEWAY')}
            className="w-full py-2.5 px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer"
          >
            Back to Gateway
          </button>
        </div>
      </div>
    );
  }

  const navTabs: { id: AdminHrmTab; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'HRM & Payroll Analytics', icon: BarChart3 },
    { id: 'configuration', label: 'Global Policy Config', icon: Sliders },
    { id: 'workflows', label: 'Platform Workflows', icon: GitPullRequest },
  ];

  const handleStepBack = () => {
    if (activeTab !== 'overview') {
      setActiveTab('overview');
    } else {
      onSelectPlatform('GATEWAY');
    }
  };

  return (
    <div className="flex flex-col h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans select-none">
      {/* Compact Admin Header Bar (matching CMS header) */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 md:px-5 flex items-center justify-between sticky top-0 z-30 shadow-2xs">
        <div className="flex items-center gap-2.5 md:gap-3">
          <GrowthIndiaLogo size="sm" />
          <span className="text-slate-300 hidden sm:inline">|</span>
          <button
            type="button"
            onClick={handleStepBack}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-slate-700 hover:text-[#0D9488] bg-slate-100 hover:bg-[#0D9488]/10 transition-all cursor-pointer border border-slate-200"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#0D9488]" />
            <span className="hidden sm:inline">{activeTab !== 'overview' ? 'Back to Analytics' : 'Back to Gateway'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <NotificationBell />
          <PlatformSwitcherDropdown currentPlatform="HRM" onSelectPlatform={onSelectPlatform} />
          <div className="hidden md:flex items-center gap-2 pl-2.5 border-l border-slate-200">
            <div className="w-7 h-7 rounded-lg bg-[#0D9488] text-white flex items-center justify-center font-bold text-xs shadow-2xs">
              {user?.fullName?.charAt(0) || 'A'}
            </div>
            <div className="text-left">
              <p className="text-xs font-bold text-slate-900 leading-tight">{user?.fullName || 'System Administrator'}</p>
              <p className="text-[10px] font-mono text-slate-500 leading-tight">{user?.employeeId || 'GI-EMP-000001'}</p>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all border border-slate-200 hover:border-rose-200 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Admin HRM Navigation Tabs */}
      <div className="bg-white border-b border-slate-200 px-4 md:px-6 py-2 flex items-center gap-2 overflow-x-auto shrink-0">
        {navTabs.map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0D9488] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Full-Width Admin Analytics & Governance Workspace */}
      <main className="responsive-main flex-1 p-4 md:p-6 overflow-y-auto bg-slate-50">
        <div className="w-full space-y-6">
          {user?.isDelegated && !canAccessHrmSection(user, activeTab) ? (
            <div className="max-w-md mx-auto my-12 bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-sm">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-base font-black text-slate-900">HRM Section Restricted</h2>
              <p className="text-xs text-slate-500">
                Your delegated profile does not include permission to access this HRM section.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="px-4 py-2 bg-[#0D9488] text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Return to HRM Analytics
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && <AdminHrmAnalyticsView />}
              {activeTab === 'configuration' && (
                <HrmConfigurationView
                  currentTenant={currentTenant}
                  urlTab={urlConfigTab}
                  onTabChange={(cfgTab) => setActiveTab('configuration', cfgTab)}
                />
              )}
              {activeTab === 'workflows' && <HrmWorkflowEngineView currentTenant={currentTenant} />}
            </>
          )}
        </div>
      </main>
    </div>
  );
};
