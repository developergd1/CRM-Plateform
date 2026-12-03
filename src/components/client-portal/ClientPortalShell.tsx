'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { GrowthIndiaLogo } from '@/components/brand/GrowthIndiaLogo';
import {
  Building2,
  Users,
  UserPlus,
  ShieldAlert,
  ShieldCheck,
  History,
  Search,
  Eye,
  LogOut,
  Calendar,
  Phone,
  Mail,
  MapPin,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  Lock,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Key,
  Edit,
  LayoutDashboard,
  Activity,
  Clock,
  ChevronDown,
  ChevronUp,
  Ban,
  FileText,
  FileBarChart,
  LayoutGrid,
  List,
  Share2,
  Briefcase,
  Layers,
  FolderLock,
  CreditCard,
  Target,
  Download,
  FileCheck2,
  PieChart,
  LifeBuoy,
  FileSpreadsheet,
  Menu,
  X,
} from 'lucide-react';
import { AddEmployeeModal } from '@/components/employees/AddEmployeeModal';
import { EmployeeOnboardingWizard } from '@/components/employees/EmployeeOnboardingWizard';
import { EditEmployeeModal } from '@/components/employees/EditEmployeeModal';
import { EmployeeDetailDrawer } from '@/components/employees/EmployeeDetailDrawer';
import { PasswordResetRequestsModal } from '@/components/auth/PasswordResetRequestsModal';
import { ClientAttendanceHub } from './ClientAttendanceHub';
import { ClientRequestsView } from './ClientRequestsView';
import { LeaveView } from '../leave/LeaveView';
import { EmployeeItem } from '@/types';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { TaskManager } from '../tasks/TaskManager';
import { SharedAccessManager } from '../sharing/SharedAccessManager';
import { PresenceTracker } from '../presence/PresenceTracker';
import { ClientDocumentsView } from './ClientDocumentsView';
import { ClientSubscriptionView } from './ClientSubscriptionView';


// HRM Views
import { HrmDashboardView } from '../hrm/dashboard/HrmDashboardView';
import { HrmPayrollView } from '../hrm/payroll/HrmPayrollView';
import { HrmRecruitmentView } from '../hrm/recruitment/HrmRecruitmentView';
import { HrmPerformanceView } from '../hrm/performance/HrmPerformanceView';
import { HrmOrganizationView } from '../hrm/organization/HrmOrganizationView';
import { HrmHelpdeskView } from '../hrm/helpdesk/HrmHelpdeskView';
import { EmployeeLifecycleView } from '../lifecycle/EmployeeLifecycleView';

import { clientCache } from '@/lib/client-cache';
import { exportRecordsToExcel } from '@/lib/excel-export';

export interface ClientPortalShellProps {
  initialTab?: string;
}

export const normalizeClientTab = (rawTab: string | null | undefined): string => {
  if (!rawTab) return 'overview';
  const t = rawTab.toLowerCase().trim();
  if (t === 'dashboard' || t === 'dash-overview' || t === 'overview') return 'overview';
  if (t === 'employees' || t === 'dash-employees') return 'employees';
  if (t === 'onboarding' || t === 'employee-onboarding' || t === 'onboard-employee') return 'onboarding';
  if (t === 'workforce' || t === 'dash-workforce' || t === 'live-workforce') return 'attendance';
  if (t === 'attendance' || t === 'dash-attendance') return 'attendance';
  if (t === 'timesheets' || t === 'dash-timesheets') return 'attendance';
  if (t === 'reports' || t === 'dash-reports') return 'attendance';
  if (t === 'requests' || t === 'dash-requests' || t === 'password-requests') return 'requests';
  if (t === 'history' || t === 'block-history') return 'history';
  if (t === 'leave' || t === 'leaves' || t === 'dash-leave') return 'leave';
  if (t === 'tasks' || t === 'dash-tasks') return 'tasks';
  if (t === 'shared-access' || t === 'team' || t === 'invite' || t === 'shared') return 'shared-access';
  if (t === 'documents' || t === 'vault' || t === 'docs') return 'documents';
  if (t === 'subscription' || t === 'billing' || t === 'plan') return 'subscription';


  // HRM tabs
  if (t === 'hrm' || t === 'hrm-dashboard') return 'hrm-dashboard';
  if (t === 'hrm-payroll' || t === 'payroll') return 'hrm-payroll';
  if (t === 'hrm-recruitment' || t === 'recruitment') return 'hrm-recruitment';
  if (t === 'hrm-performance' || t === 'performance') return 'hrm-performance';
  if (t === 'hrm-organization' || t === 'organization') return 'hrm-organization';
  if (t === 'hrm-helpdesk' || t === 'helpdesk') return 'hrm-helpdesk';
  if (t === 'hrm-lifecycle' || t === 'lifecycle') return 'hrm-lifecycle';

  return t;
};

export type ClientSectionId = 'GATEWAY' | 'WORKSPACE' | 'EMS' | 'HRM' | 'SECURITY';

export const getSectionForTab = (rawTab: string | null | undefined): ClientSectionId => {
  if (!rawTab) return 'GATEWAY';
  const t = rawTab.toLowerCase().trim();
  if (t === 'gateway') return 'GATEWAY';
  if (['overview', 'employees', 'onboarding', 'attendance', 'timesheets', 'reports', 'workforce', 'leave', 'tasks', 'documents'].includes(t)) return 'WORKSPACE';
  if (t.startsWith('hrm-') || t === 'hrm') return 'HRM';
  if (['subscription', 'history', 'requests', 'shared-access'].includes(t)) return 'SECURITY';
  return 'WORKSPACE';
};

export const ClientPortalShell: React.FC<ClientPortalShellProps> = ({ initialTab = 'overview' }) => {
  const { user, loading: authLoading, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        if (typeof window !== 'undefined') window.location.href = '/';
      } else if (user.role !== 'CLIENT') {
        if (typeof window !== 'undefined') {
          window.location.href = user.role === 'EMPLOYEE' ? '/employee' : '/growthIndia';
        }
      }
    }
  }, [user, authLoading]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } catch (e) {
      console.error('Logout error:', e);
    } finally {
      if (typeof window !== 'undefined') {
        window.location.href = '/';
      }
    }
  };

  const getInitialSubTab = (): string => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('tab');
      if (p && ['attendance', 'timesheets', 'reports', 'workforce'].includes(p.toLowerCase())) {
        return p.toLowerCase();
      }
    }
    if (initialTab && ['attendance', 'timesheets', 'reports', 'workforce'].includes(initialTab.toLowerCase())) {
      return initialTab.toLowerCase();
    }
    return 'attendance';
  };

  const getInitialTab = (): string => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('tab');
      if (param) return normalizeClientTab(param);
    }
    return normalizeClientTab(initialTab);
  };

  const getInitialSection = (): ClientSectionId => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('tab');
      if (p) {
        if (p.toLowerCase() === 'gateway') return 'GATEWAY';
        if (!['overview', 'dashboard'].includes(p.toLowerCase())) {
          return getSectionForTab(p);
        }
      }
      try {
        const saved = localStorage.getItem('gi_client_selected_section') as ClientSectionId;
        if (saved && ['WORKSPACE', 'EMS', 'HRM', 'SECURITY'].includes(saved)) {
          return saved;
        }
      } catch {}
    }
    return 'GATEWAY';
  };

  const [activeTab, setActiveTab] = useState<string>(getInitialTab);
  const [selectedSection, setSelectedSection] = useState<ClientSectionId>(getInitialSection);
  const [sectionDropdownOpen, setSectionDropdownOpen] = useState(false);
  const sectionDropdownRef = React.useRef<HTMLDivElement>(null);
  const [attendanceSubTab, setAttendanceSubTab] = useState<string>(getInitialSubTab);
  const [empViewMode, setEmpViewMode] = useState<'grid' | 'table'>('table');

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (sectionDropdownRef.current && !sectionDropdownRef.current.contains(e.target as Node)) {
        setSectionDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync tab with browser back and forward buttons
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get('tab') || (e.state && e.state.tab) || initialTab || 'gateway';
      const rawLower = tabParam.toLowerCase();
      if (rawLower === 'gateway') {
        setSelectedSection('GATEWAY');
        return;
      }
      if (['attendance', 'timesheets', 'reports', 'workforce'].includes(rawLower)) {
        setAttendanceSubTab(rawLower);
      }
      const canonical = normalizeClientTab(tabParam);
      setActiveTab(canonical);
      setSelectedSection(getSectionForTab(canonical));
    };

    const handlePortalNavigate = (e: Event) => {
      const customEvent = e as CustomEvent<{ url?: string }>;
      const url = customEvent?.detail?.url;
      if (!url) return;
      try {
        const parsed = new URL(url, window.location.origin);
        const tabParam = parsed.searchParams.get('tab');
        if (tabParam) {
          selectTab(tabParam);
        }
      } catch (err) {}
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('portal-navigate', handlePortalNavigate);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('portal-navigate', handlePortalNavigate);
    };
  }, [initialTab]);

  const selectTab = (tabId: string, subTab?: string) => {
    const rawLower = tabId.toLowerCase();
    if (rawLower === 'gateway') {
      setSelectedSection('GATEWAY');
      try { localStorage.removeItem('gi_client_selected_section'); } catch {}
      if (typeof window !== 'undefined') {
        const currentUrl = new URL(window.location.href);
        currentUrl.searchParams.set('tab', 'gateway');
        window.history.pushState({ tab: 'gateway' }, '', currentUrl.toString());
      }
      return;
    }
    if (['attendance', 'timesheets', 'reports', 'workforce'].includes(rawLower)) {
      setAttendanceSubTab(subTab || rawLower);
    }
    const canonical = normalizeClientTab(tabId);
    setActiveTab(canonical);
    const targetSec = getSectionForTab(canonical);
    setSelectedSection(targetSec);
    try {
      localStorage.setItem('gi_client_selected_section', targetSec);
    } catch {}
    if (typeof window !== 'undefined') {
      const currentUrl = new URL(window.location.href);
      const urlTab = subTab || (canonical === 'attendance' ? (subTab || attendanceSubTab || 'attendance') : canonical);
      if (currentUrl.searchParams.get('tab') !== urlTab) {
        currentUrl.searchParams.set('tab', urlTab);
        window.history.pushState({ tab: urlTab }, '', currentUrl.toString());
      }
    }
  };

  const handleSelectSection = (secId: ClientSectionId, defaultTab?: string) => {
    setSelectedSection(secId);
    try {
      localStorage.setItem('gi_client_selected_section', secId);
    } catch {}
    if (defaultTab) {
      selectTab(defaultTab);
    }
  };

  // Search & Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const cacheKey = `client_portal_${user?.clientId || 'cli'}_${search}_${statusFilter}`;
  const initialCached = clientCache.get<any>(`client_portal_${user?.clientId || 'cli'}__`);
  const [employees, setEmployees] = useState<EmployeeItem[]>(() => initialCached?.employees || []);
  const [blockHistories, setBlockHistories] = useState<any[]>(() => initialCached?.histories || []);
  const [loading, setLoading] = useState(() => !initialCached);
  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeItem | null>(null);
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);

  // Block Modal state
  const [blockTarget, setBlockTarget] = useState<any | null>(null);
  const [blockReason, setBlockReason] = useState('Client Workplace Policy Infraction');
  const [blockRemarks, setBlockRemarks] = useState('');

  // Unblock Modal state
  const [unblockTarget, setUnblockTarget] = useState<any | null>(null);
  const [unblockReason, setUnblockReason] = useState('Client clearance and duty reinstatement');
  const [unblockRemarks, setUnblockRemarks] = useState('');

  // Password Reset Requests Modal & Quick Reset state
  const [showResetRequests, setShowResetRequests] = useState(false);
  const [pendingResetCount, setPendingResetCount] = useState(0);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);
  const [quickResetEmp, setQuickResetEmp] = useState<any | null>(null);
  const [quickPassword, setQuickPassword] = useState('');
  const [quickResetLoading, setQuickResetLoading] = useState(false);
  const [quickResetResult, setQuickResetResult] = useState<string | null>(null);


  const [actionLoading, setActionLoading] = useState(false);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [sectionRefreshing, setSectionRefreshing] = useState(false);
  const [attendanceRefreshKey, setAttendanceRefreshKey] = useState(0);

  const fetchResetRequestsCount = async () => {
    try {
      const res = await fetch('/api/auth/password-reset-requests');
      if (res.ok) {
        const data = await res.json();
        setPendingResetCount(data.pendingCount || 0);
      }
    } catch (e) {
      console.error('Error fetching reset count:', e);
    }
  };

  const fetchPendingLeaveCount = async () => {
    try {
      const res = await fetch('/api/leave?status=PENDING');
      if (res.ok) {
        const data = await res.json();
        setPendingLeaveCount((data.requests || []).length);
      }
    } catch (e) {
      console.error('Error fetching pending leave count:', e);
    }
  };

  const handleRefreshCurrentSection = async () => {
    setSectionRefreshing(true);
    try {
      clientCache.clear('client_portal_');
      clientCache.clear('client_attendance_');
      clientCache.clear('client_timesheets_');
      clientCache.clear('client_reports_');
      clientCache.clear('client_workforce_');
      setAttendanceRefreshKey(prev => prev + 1);

      await Promise.all([
        fetchData(true),
        fetchResetRequestsCount(),
        fetchPendingLeaveCount(),
      ]);
      setAlertMsg('Section data refreshed successfully.');
      setTimeout(() => setAlertMsg(null), 3000);
    } catch (e) {
      console.error('Section refresh error:', e);
    } finally {
      setSectionRefreshing(false);
    }
  };

  const fetchData = async (forceRefresh = false) => {
    if (!forceRefresh) {
      const cached = clientCache.get<any>(cacheKey, 2 * 60 * 1000);
      if (cached) {
        setEmployees(cached.employees || []);
        setBlockHistories(cached.histories || []);
        setLoading(false);
      }
    } else {
      setLoading(true);
    }

    try {
      const [empRes, histRes] = await Promise.all([
        fetch(`/api/employees?search=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`),
        fetch('/api/employees/block-history'),
      ]);

      if (empRes.ok && histRes.ok) {
        const [empData, histData] = await Promise.all([empRes.json(), histRes.json()]);
        const emps = empData.employees || [];
        const hists = histData.histories || [];
        setEmployees(emps);
        setBlockHistories(hists);
        clientCache.set(cacheKey, { employees: emps, histories: hists });
      }
    } catch (e) {
      console.error('Error fetching client portal data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 250);
    return () => clearTimeout(timer);
  }, [search, statusFilter]);

  useEffect(() => {
    fetchResetRequestsCount();
    fetchPendingLeaveCount();
  }, []);

  const handleBlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTarget) return;

    setActionLoading(true);
    try {
      const res = await fetch(`/api/employees/${blockTarget.id}/block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: blockReason,
          remarks: blockRemarks,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setAlertMsg(`${blockTarget.fullName} (${blockTarget.employeeId}) has been BLOCKED.`);
        setBlockTarget(null);
        setBlockRemarks('');
        clientCache.clear('client_portal_');
        await fetchData(true);
        setTimeout(() => setAlertMsg(null), 4500);
      } else {
        setAlertMsg(`Error: ${data.error || 'Failed to block employee'}`);
      }
    } catch (e) {
      setAlertMsg('Network error while blocking employee');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnblockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unblockTarget) return;

    setActionLoading(true);
    try {
      const res = await fetch(`/api/employees/${unblockTarget.id}/unblock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: unblockReason,
          remarks: unblockRemarks,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setAlertMsg(`${unblockTarget.fullName} (${unblockTarget.employeeId}) is now UNBLOCKED & ACTIVE.`);
        setUnblockTarget(null);
        setUnblockRemarks('');
        clientCache.clear('client_portal_');
        await fetchData(true);
        setTimeout(() => setAlertMsg(null), 4500);
      } else {
        setAlertMsg(`Error: ${data.error || 'Failed to unblock employee'}`);
      }
    } catch (e) {
      setAlertMsg('Network error while unblocking employee');
    } finally {
      setActionLoading(false);
    }
  };

  const handleQuickPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickResetEmp) return;

    setQuickResetLoading(true);
    setQuickResetResult(null);
    try {
      const generatedPwd = quickPassword.trim() || `Emp#${Math.floor(1000 + Math.random() * 9000)}`;
      const res = await fetch(`/api/employees/${quickResetEmp.employeeId || quickResetEmp.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: generatedPwd }),
      });
      const data = await res.json();
      if (res.ok) {
        setQuickResetResult(generatedPwd);
        setAlertMsg(`Password for ${quickResetEmp.fullName} (${quickResetEmp.employeeId}) has been reset.`);
      } else {
        alert(data.error || 'Failed to reset password');
      }
    } catch (e) {
      alert('Network error resetting password');
    } finally {
      setQuickResetLoading(false);
    }
  };

  const totalStaff = employees.length;
  const activeStaff = employees.filter((e) => e.status === 'ACTIVE' && !e.isBlocked).length;
  const blockedStaff = employees.filter((e) => e.status === 'BLOCKED' || e.isBlocked).length;

  interface ClientNavItem {
    id: string;
    label: string;
    icon: React.ElementType;
    isLive?: boolean;
    badge?: number;
  }

  interface ClientNavSection {
    id: ClientSectionId;
    title: string;
    items: ClientNavItem[];
  }

  // Dynamic module navigation based on client entitlements
  const assigned = ((user as any)?.assignedModules && (user as any).assignedModules.length > 0)
    ? (user as any).assignedModules.map((m: string) => m.toUpperCase())
    : ['CMS'];

  const userDelegatedPerms: string[] = (user as any)?.delegatedPermissions || [];
  const hasEMS = assigned.includes('CMS') || assigned.includes('EMS') || (user?.isDelegated && userDelegatedPerms.some((p) => ['overview', 'employees', 'attendance', 'tasks', 'documents', 'onboarding'].includes(p)));
  const hasHRM = assigned.includes('HRM') || (user?.isDelegated && userDelegatedPerms.some((p) => p.startsWith('hrm-')));

  const navSections: ClientNavSection[] = [
    {
      id: 'WORKSPACE' as ClientSectionId,
      title: 'WORKFORCE & TEAM',
      items: [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        ...(hasEMS ? [
          { id: 'employees', label: `My Employees (${totalStaff})`, icon: Users },
          { id: 'onboarding', label: 'Employee Onboarding', icon: UserPlus },
          { id: 'attendance', label: 'Attendance & Timesheets', icon: Calendar },
          { id: 'leave', label: 'Leave Management', icon: Briefcase, badge: pendingLeaveCount },
          { id: 'tasks', label: 'Tasks & Follow-ups', icon: Activity },
        ] : []),
      ],
    },
    ...(hasHRM ? [{
      id: 'HRM' as ClientSectionId,
      title: 'HUMAN RESOURCES (HRM)',
      items: [
        { id: 'hrm-dashboard', label: 'HRM Dashboard', icon: LayoutDashboard },
        { id: 'hrm-lifecycle', label: 'Staff Lifecycle', icon: Users },
        { id: 'hrm-recruitment', label: 'Recruitment & Jobs', icon: Briefcase },
        { id: 'hrm-payroll', label: 'Payroll & Compensation', icon: CreditCard },
        { id: 'hrm-performance', label: 'Performance & Goals', icon: Target },
        { id: 'hrm-helpdesk', label: 'Employee Helpdesk', icon: LifeBuoy },
        { id: 'hrm-organization', label: 'Organization Units', icon: Building2 },
      ],
    }] : []),
    {
      id: 'SECURITY' as ClientSectionId,
      title: 'SECURITY & GOVERNANCE',
      items: [
        { id: 'subscription', label: 'Subscription & Quota', icon: CreditCard },
        ...(hasEMS ? [
          { id: 'history', label: `Block History (${blockHistories.length})`, icon: Ban },
          { id: 'requests', label: 'Password Requests', icon: KeyRound, badge: pendingResetCount },
        ] : []),
        { id: 'shared-access', label: 'Shared Access / Team', icon: Share2 },
      ],
    },
  ];

  const availableSections = [
    {
      id: 'WORKSPACE' as ClientSectionId,
      code: 'CMS',
      title: 'Workforce & Team',
      subtitle: 'Overview, Staff, Attendance, Leaves & Tasks',
      icon: Calendar,
      defaultTab: 'overview',
      optionsSummary: 'Overview • Employees • Attendance • Tasks',
    },
    ...(hasHRM ? [{
      id: 'HRM' as ClientSectionId,
      code: 'HRM',
      title: 'HR & Payroll',
      subtitle: 'Recruitment ATS, Payroll, Lifecycle & PMS',
      icon: Users,
      defaultTab: 'hrm-dashboard',
      optionsSummary: 'HRM Dashboard • Lifecycle • Payroll • ATS',
    }] : []),
    {
      id: 'SECURITY' as ClientSectionId,
      code: 'SECURITY',
      title: 'Access & Security',
      subtitle: 'Subscriptions, Access Control & Logs',
      icon: ShieldCheck,
      defaultTab: 'subscription',
      optionsSummary: 'Subscriptions • Block History • Password Queue',
    },
  ];

  const currentSectionMeta = availableSections.find((s) => s.id === selectedSection) || availableSections[0];
  const activeSectionNav = navSections.find((s) => s.id === selectedSection);

  const isAllowed = (tabId: string) => {
    if (!user?.isDelegated) return true;
    if (!user?.delegatedPermissions || user.delegatedPermissions.length === 0) return false;
    return user.delegatedPermissions.includes(tabId);
  };

  useEffect(() => {
    if (user?.isDelegated && user.delegatedPermissions && user.delegatedPermissions.length > 0) {
      if (!isAllowed(activeTab)) {
        for (const sec of navSections) {
          const firstAllowed = sec.items.find((item) => isAllowed(item.id));
          if (firstAllowed) {
            setActiveTab(firstAllowed.id);
            break;
          }
        }
      }
    }
  }, [user?.isDelegated, user?.delegatedPermissions, activeTab]);

  if (authLoading || !user || user.role !== 'CLIENT') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center space-y-4">
        <GrowthIndiaLogo size="lg" />
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-slate-200 border-t-teal-600" />
        <p className="text-xs text-slate-500 font-medium">Verifying Client Workspace Access...</p>
      </div>
    );
  }

  // 1. GATEWAY MODE: Big, bold Title-based boxes that float in from left and right
  if (selectedSection === 'GATEWAY') {
    return (
      <div className="h-screen max-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between overflow-hidden font-sans select-none w-full">
        {/* Subtle brand ambient glow */}
        <div className="absolute top-0 right-1/4 w-[450px] h-[450px] bg-[#0D9488]/5 rounded-full blur-[140px] pointer-events-none" />

        {/* Top Header Bar */}
        <header className="h-16 flex items-center justify-between border-b border-slate-200 bg-white shrink-0 px-4 md:px-6 z-20">
          <div className="flex items-center gap-3">
            <GrowthIndiaLogo size="sm" />
            <span className="text-slate-300 hidden sm:inline">|</span>
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#0D9488] bg-[#0D9488]/10 px-2.5 py-0.5 rounded-full border border-[#0D9488]/20">
                Client Workspace Hub
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Password Reset Requests Button */}
            <button
              type="button"
              onClick={() => setShowResetRequests(true)}
              className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border shadow-xs transition-all bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200 cursor-pointer"
              title="Password Reset Requests"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span className="hidden sm:inline">Reset Requests</span>
              {pendingResetCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black animate-pulse shadow-xs">
                  {pendingResetCount}
                </span>
              )}
            </button>

            {/* Notification Bell */}
            <NotificationBell variant="light" />

            {/* User details */}
            <div className="text-right hidden md:flex flex-col justify-center py-0.5">
              <p className="text-sm font-bold text-slate-900 leading-snug">{user?.fullName || 'Client Administrator'}</p>
              <p className="text-xs font-medium text-slate-600 leading-snug">{user?.companyName || user?.clientId}</p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#0D9488] text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
              {user?.fullName?.charAt(0) || 'C'}
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all border border-slate-200 hover:border-rose-200 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Content Area (Clean Minimal Hub matching CMS Modules) */}
        <main className="flex-1 flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 overflow-y-auto z-10">
          <div className="max-w-5xl w-full mx-auto my-auto">
            <div
              className={`grid gap-4 lg:gap-5 ${
                availableSections.length <= 2
                  ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto'
                  : availableSections.length === 3
                  ? 'grid-cols-1 sm:grid-cols-3 max-w-4xl mx-auto'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {availableSections.map((sec, idx) => {
                const isLeft = idx < Math.ceil(availableSections.length / 2);
                const SecIcon = sec.icon;
                const cleanTitle = sec.title;

                return (
                  <div
                    key={sec.id}
                    onClick={() => handleSelectSection(sec.id, sec.defaultTab)}
                    className={`${
                      isLeft ? 'animate-flow-left' : 'animate-flow-right'
                    } group relative bg-white hover:bg-slate-50/70 border border-slate-200 hover:border-[#0D9488] rounded-2xl p-6 transition-all duration-300 shadow-sm hover:shadow-xl hover:-translate-y-1.5 cursor-pointer flex flex-col justify-between items-center text-center`}
                  >
                    {/* Top Icon */}
                    <div className="w-12 h-12 rounded-xl bg-[#0D9488]/10 border border-[#0D9488]/20 flex items-center justify-center text-[#0D9488] group-hover:scale-110 group-hover:bg-[#0D9488] group-hover:text-white transition-all duration-300 shadow-xs mb-3">
                      <SecIcon className="w-6 h-6" />
                    </div>

                    {/* Clean Bold Title Only */}
                    <div className="my-auto py-3">
                      <h2 className="text-xl font-black text-slate-900 group-hover:text-[#0D9488] tracking-tight transition-colors">
                        {cleanTitle}
                      </h2>
                    </div>

                    {/* Launch Button */}
                    <div className="w-full pt-3">
                      <div className="w-full py-2.5 px-3 rounded-xl bg-slate-100 group-hover:bg-[#0D9488] text-slate-700 group-hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all duration-300 shadow-xs group-hover:shadow-md">
                        <span>Open Module</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform duration-300" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </main>

        {/* Clean Bottom Footer */}
        <footer className="h-10 flex items-center justify-between border-t border-slate-200 text-[11px] text-slate-500 bg-white shrink-0 px-4 md:px-6">
          <span className="font-semibold text-slate-700">Growth India Platform Suite</span>
          <span className="text-slate-500 font-medium">Enterprise Client Portal</span>
        </footer>

        {/* Password Reset Requests Modal */}
        <PasswordResetRequestsModal
          isOpen={showResetRequests}
          onClose={() => {
            setShowResetRequests(false);
            fetchResetRequestsCount();
          }}
          userRole="CLIENT"
          onPasswordResetSuccess={() => {
            fetchResetRequestsCount();
          }}
        />
      </div>
    );
  }

  // 2. OPERATING SECTION WORKSPACE VIEW
  return (
    <div className="flex h-screen bg-slate-100/70 overflow-hidden font-sans">
      <PresenceTracker activeTab={activeTab} />

      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* LEFT SIDEBAR (Clean Light Theme + Responsive Drawer matching Employee Portal) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white text-slate-800 flex flex-col shrink-0 border-r border-slate-200 select-none transform transition-all duration-300 ease-out lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200 bg-white">
          <GrowthIndiaLogo size="sm" />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Suite Badge */}
        <div className="mx-4 mt-4 p-3 bg-teal-50 border border-teal-200 rounded-xl flex items-center gap-2.5 shadow-xs">
          <currentSectionMeta.icon className="w-4 h-4 text-teal-700 shrink-0" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-teal-950 truncate">
            {currentSectionMeta.code === 'EMS' ? 'CMS' : currentSectionMeta.code} Suite
          </span>
        </div>

        {/* Navigation Links Area */}
        <div className="flex-1 overflow-y-auto py-4 px-3.5 space-y-1.5">
          {activeSectionNav?.items.filter((item) => isAllowed(item.id)).map((item) => {
            const ItemIcon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  selectTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 cursor-pointer group ${
                  isActive
                    ? 'bg-teal-600 text-white font-bold shadow-sm'
                    : 'text-slate-700 hover:text-teal-800 hover:bg-teal-50/80 hover:translate-x-0.5'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <ItemIcon
                    className={`w-5 h-5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                      isActive ? 'text-white' : 'text-slate-500 group-hover:text-teal-600'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.isLive && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                  {Boolean(item.badge && item.badge > 0) && (
                    <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
                      isActive ? 'bg-white text-teal-700' : 'bg-teal-600 text-white animate-pulse'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* DOWN-LEFT PROFILE CARD (Clickable to open Client Profile) + QUICK SIGN OUT */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/80 space-y-2.5">
          <div
            className={`p-3 rounded-2xl bg-white border transition-all shadow-xs space-y-3 ${
              activeTab === 'profile'
                ? 'border-teal-500 ring-2 ring-teal-500/20'
                : 'border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                selectTab('profile');
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-3 text-left rounded-xl p-1.5 -m-1.5 hover:bg-teal-50/70 transition-all cursor-pointer group"
              title="Click to open Organization & Profile"
            >
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-base shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                {user?.fullName?.charAt(0) || 'C'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-sm font-bold text-slate-900 truncate leading-snug group-hover:text-teal-700 transition-colors" title={user?.fullName}>
                    {user?.fullName || 'Client User'}
                  </p>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200 truncate">
                    {user?.clientId || 'CLI-0000'}
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-semibold text-slate-700 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-all cursor-pointer disabled:opacity-50"
              title="Sign Out to Login"
            >
              <LogOut className="w-4 h-4" />
              <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50 text-slate-800">
        {/* Top Header (Clean Left Title + Right Controls & Back Button) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shrink-0 shadow-xs sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              {user?.companyName || 'Client Workspace'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Password Reset Requests Button */}
            <button
              type="button"
              onClick={() => selectTab('requests')}
              className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border shadow-xs transition-all cursor-pointer ${
                activeTab === 'requests'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
              }`}
              title="View Employee Password Reset Requests"
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Reset Requests</span>
              {pendingResetCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black animate-pulse">
                  {pendingResetCount}
                </span>
              )}
            </button>

            <NotificationBell variant="light" />

            <button
              type="button"
              onClick={() => selectTab('onboarding')}
              className="interactive-btn-hover hidden sm:flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Onboard Staff</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedSection('GATEWAY');
                try { localStorage.removeItem('gi_client_selected_section'); } catch {}
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-rose-600 text-[#0D9488] hover:text-white border border-teal-200 hover:border-rose-600 text-xs font-bold transition-all shrink-0 cursor-pointer"
              title="Back to Modules"
            >
              <span>Back to Modules</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Alert banner */}
        {alertMsg && (
          <div className="mx-6 mt-4 p-3.5 bg-teal-50 border border-teal-200 rounded-2xl text-xs text-teal-800 font-bold shadow-sm animate-in fade-in">
            {alertMsg}
          </div>
        )}

        {/* Scrollable Main Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-slate-50 text-slate-800 space-y-6">
          <div className="w-full max-w-[1600px] mx-auto space-y-6">
            {(activeTab === 'overview' || activeTab === 'dashboard' || activeTab === 'dash-overview') && (
              <div className="space-y-6">
                {/* Welcome Banner (Clean & Non-Repetitive) */}
                <div className="card-premium interactive-box-hover bg-white rounded-3xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 border border-slate-200">
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => selectTab('employees')}
                      className="text-2xl sm:text-3xl font-black text-left text-slate-900 hover:text-teal-700 transition-all flex items-center gap-2 group/c cursor-pointer"
                      title="View all employees enrolled under your company"
                    >
                      <span className="title-interactive-hover">{user?.companyName}</span>
                      <ArrowUpRight className="w-5 h-5 text-teal-600 opacity-70 group-hover/c:opacity-100 group-hover/c:translate-x-0.5 group-hover/c:-translate-y-0.5 transition-all" />
                    </button>
                    <p className="text-sm text-slate-600 font-medium">
                      Managed by <span className="font-bold text-slate-800">{user?.fullName}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-full text-xs font-bold text-emerald-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      ACTIVE ORGANIZATION
                    </span>
                  </div>
                </div>

                {/* KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div
                    onClick={() => selectTab('employees')}
                    className="card-premium interactive-box-hover bg-white border border-slate-200 hover:border-teal-500 rounded-2xl p-5 shadow-sm flex items-center justify-between cursor-pointer group transition-all"
                  >
                    <div>
                      <div className="text-xs text-slate-500 font-bold group-hover:text-teal-700 transition-colors flex items-center gap-1">
                        <span>Total Onboarded Staff</span>
                        <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <div className="text-3xl font-black text-slate-900 mt-1">{totalStaff}</div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Users className="w-6 h-6" />
                    </div>
                  </div>

                  <div
                    onClick={() => selectTab('workforce')}
                    className="card-premium interactive-box-hover bg-white border border-slate-200 hover:border-emerald-500 rounded-2xl p-5 shadow-sm flex items-center justify-between cursor-pointer group transition-all"
                  >
                    <div>
                      <div className="text-xs text-emerald-600 font-bold group-hover:text-emerald-700 transition-colors flex items-center gap-1">
                        <span>Active Employees</span>
                        <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <div className="text-3xl font-black text-emerald-600 mt-1">{activeStaff}</div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                  </div>

                  <div
                    onClick={() => selectTab('history')}
                    className="card-premium interactive-box-hover bg-white border border-slate-200 hover:border-rose-400 rounded-2xl p-5 shadow-sm flex items-center justify-between cursor-pointer group transition-all"
                  >
                    <div>
                      <div className="text-xs text-rose-600 font-bold group-hover:text-rose-700 transition-colors flex items-center gap-1">
                        <span>Blocked Staff</span>
                        <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <div className="text-3xl font-black text-rose-600 mt-1">{blockedStaff}</div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <ShieldAlert className="w-6 h-6" />
                    </div>
                  </div>
                </div>

                {/* Quick Staff Table */}
                <div className="panel-premium bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="title-interactive-hover text-sm font-black text-slate-900">Company Staff Roster</h3>
                      <p className="subtitle-interactive-hover text-xs text-slate-500 mt-0.5">Recently assigned active personnel</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (employees.length === 0) return;
                          exportRecordsToExcel(
                            employees.map((emp) => ({
                              EmployeeId: emp.employeeId,
                              FullName: emp.fullName,
                              Mobile: emp.phone || '',
                              Department: emp.departmentName || '',
                              Designation: emp.designation || '',
                              JoiningDate: emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '',
                              Status: emp.status,
                            })),
                            `Company_Staff_Roster.xlsx`,
                            'Staff Roster'
                          );
                        }}
                        className="interactive-btn-hover flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
                        title="Export Staff Roster to Excel"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export Excel</span>
                      </button>

                      <button
                        onClick={() => fetchData(true)}
                        disabled={loading}
                        className="interactive-btn-hover flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
                        title="Refresh Staff Roster"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-growth-teal' : 'text-slate-500'}`} />
                        <span>Refresh</span>
                      </button>
                      <button
                        onClick={() => selectTab('employees')}
                        className="interactive-btn-hover text-xs font-bold text-growth-teal hover:underline cursor-pointer"
                      >
                        View All Employees →
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-black tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4">Employee ID</th>
                          <th className="py-3 px-4">Name</th>
                          <th className="py-3 px-4">Designation</th>
                          <th className="py-3 px-4">Department</th>
                          <th className="py-3 px-4">Mobile</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {employees.slice(0, 5).map((emp) => (
                          <tr key={emp.id} className="interactive-row-hover hover:bg-teal-50/20 transition-all cursor-pointer">
                            <td className="py-3 px-4 font-mono font-bold text-growth-teal">{emp.employeeId}</td>
                            <td className="py-3 px-4">
                              <span className="title-interactive-hover font-bold text-slate-900 inline-block">{emp.fullName}</span>
                            </td>
                            <td className="py-3 px-4 text-slate-600">{emp.designation}</td>
                            <td className="py-3 px-4 text-slate-500">{emp.departmentName}</td>
                            <td className="py-3 px-4 text-slate-600">{emp.phone}</td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                                  emp.status === 'BLOCKED' || emp.isBlocked
                                    ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                    : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                                }`}
                              >
                                {emp.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => setSelectedEmpId(emp.employeeId)}
                                className="interactive-btn-hover p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 transition"
                                title="View Profile"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {employees.length === 0 && (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-400">
                              No employees onboarded under this company yet. Click &quot;Onboard Staff&quot; to begin.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {(activeTab === 'employees' || activeTab === 'dash-employees') && (
              <div className="space-y-4">
                <div className="panel-premium flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-slate-200 p-4 rounded-2xl shadow-sm">
                  <div className="relative w-full sm:w-80">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search by ID, name, mobile, designation..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-300/80 rounded-xl text-sm text-slate-900 placeholder-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-growth-teal"
                    />
                  </div>

                  <div className="flex items-center gap-2.5 w-full sm:w-auto">
                    {/* View Mode Toggle */}
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setEmpViewMode('grid')}
                        className={`interactive-btn-hover flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                          empViewMode === 'grid'
                            ? 'bg-white text-growth-teal shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <LayoutGrid className="w-4 h-4" />
                        <span>Grid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmpViewMode('table')}
                        className={`interactive-btn-hover flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                          empViewMode === 'table'
                            ? 'bg-white text-growth-teal shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <List className="w-4 h-4" />
                        <span>Table</span>
                      </button>
                    </div>

                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3.5 py-2.5 bg-slate-50 border border-slate-300/80 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-growth-teal"
                    >
                      <option value="">All Statuses</option>
                      <option value="ACTIVE">Active</option>
                      <option value="BLOCKED">Blocked</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        if (employees.length === 0) return;
                        exportRecordsToExcel(
                          employees.map((emp) => ({
                            EmployeeId: emp.employeeId,
                            FullName: emp.fullName,
                            Mobile: emp.phone || '',
                            Department: emp.departmentName || '',
                            Designation: emp.designation || '',
                            JoiningDate: emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '',
                            Status: emp.status,
                          })),
                          `My_Employees_Directory.xlsx`,
                          'Employees'
                        );
                      }}
                      className="interactive-btn-hover flex items-center gap-1.5 px-4 py-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-sm font-bold rounded-xl transition-all shadow-sm shrink-0 cursor-pointer"
                      title="Export Employees to Excel"
                    >
                      <Download className="w-4 h-4" />
                      <span>Export Excel</span>
                    </button>

                    <button
                      onClick={() => fetchData(true)}
                      disabled={loading}
                      className="interactive-btn-hover flex items-center gap-1.5 px-4 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-300/80 text-sm font-bold rounded-xl transition-all shadow-sm shrink-0 cursor-pointer"
                      title="Refresh Employees List"
                    >
                      <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-growth-teal' : 'text-slate-600'}`} />
                      <span>Refresh</span>
                    </button>

                    <button
                      onClick={() => selectTab('onboarding')}
                      className="interactive-btn-hover flex items-center gap-1.5 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold rounded-xl shadow-xs transition-all shrink-0 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Onboard Staff</span>
                    </button>
                  </div>
                </div>

                {/* Card Grid View */}
                {empViewMode === 'grid' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {employees.map((emp) => {
                      const isBlocked = emp.status === 'BLOCKED' || emp.isBlocked;
                      return (
                        <div
                          key={emp.id}
                          className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4 hover:border-teal-500/50 transition-all flex flex-col justify-between"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white font-black text-sm flex items-center justify-center shadow-xs shrink-0">
                                  {emp.fullName?.charAt(0) || 'E'}
                                </div>
                                <div className="min-w-0">
                                  <span className="font-mono text-xs font-extrabold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                                    {emp.employeeId}
                                  </span>
                                  <h4 className="title-interactive-hover text-base font-black text-slate-900 mt-1 truncate">
                                    {emp.fullName}
                                  </h4>
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider shrink-0 ${
                                  isBlocked
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                              >
                                {emp.status}
                              </span>
                            </div>

                            <div className="space-y-2 text-sm text-slate-700 pt-2.5 border-t border-slate-100">
                              <div className="flex items-center justify-between">
                                <span className="text-slate-500 font-medium">Designation:</span>
                                <span className="font-bold text-slate-900 truncate ml-2">{emp.designation || '—'}</span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-500 font-medium">Department:</span>
                                <span className="font-semibold text-slate-800 truncate ml-2">{emp.departmentName || 'General'}</span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-500 font-medium">Mobile:</span>
                                <a href={`tel:${emp.phone}`} className="font-mono text-teal-700 hover:underline font-bold">
                                  {emp.phone || '—'}
                                </a>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-500 font-medium">Joined:</span>
                                <span className="font-medium text-slate-700">
                                  {emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '—'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setSelectedEmpId(emp.employeeId)}
                                className="interactive-btn-hover p-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl border border-slate-200 transition cursor-pointer"
                                title="View Profile Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setEditingEmployee(emp)}
                                className="interactive-btn-hover p-2 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-xl border border-teal-200 transition cursor-pointer"
                                title="Edit Profile"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setQuickResetEmp(emp);
                                  setQuickPassword(`Emp#${Math.floor(1000 + Math.random() * 9000)}`);
                                  setQuickResetResult(null);
                                }}
                                className="interactive-btn-hover p-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-xl transition cursor-pointer"
                                title="Reset Password"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {isBlocked ? (
                              <button
                                onClick={() => setUnblockTarget(emp)}
                                className="interactive-btn-hover px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-xl transition shadow-sm cursor-pointer"
                              >
                                Unblock
                              </button>
                            ) : (
                              <button
                                onClick={() => setBlockTarget(emp)}
                                className="interactive-btn-hover px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-xl transition shadow-sm cursor-pointer"
                              >
                                Block Staff
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {employees.length === 0 && (
                      <div className="col-span-full py-12 text-center text-slate-400">
                        No employees found matching criteria.
                      </div>
                    )}
                  </div>
                )}

                {/* Table View */}
                {empViewMode === 'table' && (
                  <div className="panel-premium bg-white border border-slate-200 rounded-3xl shadow-card overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-100/80 text-slate-700 uppercase text-xs font-black tracking-wider border-b border-slate-200">
                          <tr>
                            <th className="py-4 px-4">Employee ID</th>
                            <th className="py-4 px-4">Full Name</th>
                            <th className="py-4 px-4">Mobile</th>
                            <th className="py-4 px-4">Department</th>
                            <th className="py-4 px-4">Designation</th>
                            <th className="py-4 px-4">Joining Date</th>
                            <th className="py-4 px-4">Status</th>
                            <th className="py-4 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-800">
                          {employees.map((emp) => {
                            const isBlocked = emp.status === 'BLOCKED' || emp.isBlocked;
                            return (
                              <tr key={emp.id} className="interactive-row-hover hover:bg-teal-50/30 transition-all cursor-pointer">
                                <td className="py-4 px-4">
                                  <button
                                    onClick={() => setSelectedEmpId(emp.employeeId)}
                                    className="font-mono font-bold text-growth-teal hover:underline text-left cursor-pointer"
                                  >
                                    {emp.employeeId}
                                  </button>
                                </td>
                                <td className="py-4 px-4">
                                  <span className="title-interactive-hover font-bold text-slate-900 inline-block">{emp.fullName}</span>
                                </td>
                                <td className="py-4 px-4 text-slate-700 font-medium">{emp.phone}</td>
                                <td className="py-4 px-4 text-slate-700">{emp.departmentName}</td>
                                <td className="py-4 px-4 text-slate-700">{emp.designation}</td>
                                <td className="py-4 px-4 text-slate-600 font-medium">
                                  {new Date(emp.joiningDate).toLocaleDateString()}
                                </td>
                                <td className="py-4 px-4">
                                  <span
                                    className={`px-2.5 py-1 rounded-md text-xs font-black uppercase tracking-wider ${
                                      isBlocked
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    }`}
                                  >
                                    {emp.status}
                                  </span>
                                </td>
                                <td className="py-4 px-4 text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      onClick={() => setSelectedEmpId(emp.employeeId)}
                                      className="interactive-btn-hover p-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 cursor-pointer"
                                      title="View Profile & History"
                                    >
                                      <Eye className="w-4 h-4" />
                                    </button>

                                    <button
                                      onClick={() => setEditingEmployee(emp)}
                                      className="interactive-btn-hover p-2 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-lg border border-teal-200 transition-all cursor-pointer"
                                      title="Edit Employee Details & Password"
                                    >
                                      <Edit className="w-4 h-4" />
                                    </button>

                                    <button
                                      onClick={() => {
                                        setQuickResetEmp(emp);
                                        setQuickPassword(`Emp#${Math.floor(1000 + Math.random() * 9000)}`);
                                        setQuickResetResult(null);
                                      }}
                                      className="interactive-btn-hover p-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg transition-all cursor-pointer"
                                      title="Quick Reset Password"
                                    >
                                      <KeyRound className="w-4 h-4" />
                                    </button>

                                    {isBlocked ? (
                                      <button
                                        onClick={() => setUnblockTarget(emp)}
                                        className="interactive-btn-hover px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                                      >
                                        Unblock
                                      </button>
                                    ) : (
                                      <button
                                        onClick={() => setBlockTarget(emp)}
                                        className="interactive-btn-hover px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                                      >
                                        Block
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {employees.length === 0 && (
                            <tr>
                              <td colSpan={8} className="py-12 text-center text-slate-500 text-sm">
                                No employees found matching criteria.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'onboarding' && (
              <div className="space-y-4">
                <div className="p-4 bg-teal-50 border border-teal-200 rounded-2xl text-sm text-teal-900 font-bold flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-teal-600 animate-pulse" />
                    <span>
                      Onboarding employee directly to: <strong>{user?.companyName || 'My Organization'}</strong> ({user?.clientId})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectTab('employees')}
                    className="text-sm text-teal-800 hover:text-teal-950 underline font-bold cursor-pointer"
                  >
                    Back to Staff List
                  </button>
                </div>
                <EmployeeOnboardingWizard
                  initialClientId={user?.clientId}
                  initialClientName={user?.companyName}
                  onSuccess={() => {
                    clientCache.clear('client_portal_');
                    fetchData(true);
                    selectTab('employees');
                  }}
                  onCancel={() => selectTab('employees')}
                />
              </div>
            )}

            {activeTab === 'history' && (
              <div className="panel-premium bg-white border border-slate-200 rounded-3xl p-6 shadow-card space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="title-interactive-hover text-sm font-black text-slate-900">Employee Block / Unblock Audit Log</h3>
                    <p className="subtitle-interactive-hover text-xs text-slate-500 mt-0.5">Historical governance and security action records</p>
                  </div>
                  <div className="flex items-center gap-2.5 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => {
                        if (blockHistories.length === 0) return;
                        exportRecordsToExcel(
                          blockHistories.map((h) => ({
                            DateTime: new Date(h.actionDate).toLocaleString(),
                            EmployeeId: h.employee?.employeeId || h.employeeId,
                            EmployeeName: h.employee?.fullName || '',
                            Action: h.actionType,
                            Reason: h.reason || '',
                            Remarks: h.remarks || '',
                            ActionBy: h.actionBy || '',
                          })),
                          `Block_Unblock_History.xlsx`,
                          'Block History'
                        );
                      }}
                      className="interactive-btn-hover flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm cursor-pointer"
                      title="Export Block History to Excel"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Excel</span>
                    </button>

                    <button
                      onClick={() => fetchData(true)}
                      disabled={loading}
                      className="interactive-btn-hover flex items-center gap-1.5 px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition-all shadow-sm cursor-pointer"
                      title="Refresh History Logs"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-growth-teal' : 'text-slate-500'}`} />
                      <span>Refresh History</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-black tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-3.5 px-4">Date & Time</th>
                        <th className="py-3.5 px-4">Employee ID</th>
                        <th className="py-3.5 px-4">Employee Name</th>
                        <th className="py-3.5 px-4">Action</th>
                        <th className="py-3.5 px-4">Reason</th>
                        <th className="py-3.5 px-4">Remarks</th>
                        <th className="py-3.5 px-4">Action By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {blockHistories.map((h) => (
                        <tr key={h.id} className="interactive-row-hover hover:bg-teal-50/20 transition cursor-pointer">
                          <td className="py-3.5 px-4 text-slate-500">{new Date(h.actionDate).toLocaleString()}</td>
                          <td className="py-3.5 px-4 font-mono font-bold text-growth-teal">
                            {h.employee?.employeeId || h.employeeId}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="title-interactive-hover font-bold text-slate-900 inline-block">{h.employee?.fullName || '—'}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                h.actionType === 'BLOCK'
                                  ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                  : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                              }`}
                            >
                              {h.actionType}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-800 font-medium">{h.reason}</td>
                          <td className="py-3.5 px-4 text-slate-500">{h.remarks || '—'}</td>
                          <td className="py-3.5 px-4 text-amber-700 font-bold">{h.actionBy}</td>
                        </tr>
                      ))}
                      {blockHistories.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">
                            No block/unblock actions recorded for this company.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'attendance' && (
              <ClientAttendanceHub
                key={`hub-${attendanceRefreshKey}`}
                initialSubTab={attendanceSubTab}
                onSubTabChange={(sub) => {
                  setAttendanceSubTab(sub);
                  if (typeof window !== 'undefined') {
                    const currentUrl = new URL(window.location.href);
                    currentUrl.searchParams.set('tab', sub);
                    window.history.pushState({ tab: sub }, '', currentUrl.toString());
                  }
                }}
              />
            )}
            {activeTab === 'leave' && <LeaveView />}
            {activeTab === 'tasks' && <TaskManager />}
            {activeTab === 'requests' && <ClientRequestsView key="client-requests" />}
            {activeTab === 'shared-access' && <SharedAccessManager role="CLIENT" />}
            {activeTab === 'subscription' && <ClientSubscriptionView />}
            {activeTab === 'profile' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                  {/* Organization Details */}
                  <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col">
                    <div className="flex items-center gap-3 pb-4 border-b border-slate-200 mb-4">
                      <div className="p-2.5 rounded-xl bg-teal-50 text-growth-teal border border-teal-100">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <h3 className="title-interactive-hover text-lg font-black text-slate-900">Organization Profile</h3>
                    </div>

                    <div className="space-y-3.5 text-sm flex-1">
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Company Name</span>
                        <span className="font-bold text-slate-900 text-right">{user?.companyName || '—'}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Client ID</span>
                        <span className="font-mono font-bold text-growth-teal text-right">{user?.clientId || '—'}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Total Onboarded Staff</span>
                        <span className="font-bold text-slate-800 text-right">{totalStaff} Employees</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Active Staff</span>
                        <span className="font-bold text-emerald-700 text-right">{activeStaff} Active</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 pt-1.5">
                        <span className="text-slate-500 font-medium">Assigned Modules</span>
                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          {assigned.map((mod: string) => (
                            <span
                              key={mod}
                              className="px-2.5 py-0.5 rounded-md text-xs font-black uppercase bg-teal-50 text-teal-800 border border-teal-200"
                            >
                              {mod === 'EMS' ? 'CMS' : mod}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Contact & Account Details */}
                  <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col">
                    <div className="flex items-center gap-3 pb-4 border-b border-slate-200 mb-4">
                      <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 border border-amber-100">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <h3 className="title-interactive-hover text-lg font-black text-slate-900">Account & Contact Info</h3>
                    </div>

                    <div className="space-y-3.5 text-sm flex-1">
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Contact Person</span>
                        <span className="font-bold text-slate-900 text-right">{user?.fullName || '—'}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Registered Email</span>
                        <span className="font-bold text-growth-teal text-right break-all">{user?.email || '—'}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Portal Role</span>
                        <span className="font-bold text-slate-800 text-right">{user?.roleDisplayName || 'Corporate Client'}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 pt-1.5">
                        <span className="text-slate-500 font-medium">Account Status</span>
                        <span className="px-2.5 py-1 rounded-md text-xs font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ACTIVE
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}


            {/* HRM VIEWS */}
            {activeTab === 'hrm-dashboard' && (
              <HrmDashboardView
                onNavigate={(tab) => selectTab(tab)}
              />
            )}
            {activeTab === 'hrm-lifecycle' && (
              <EmployeeLifecycleView />
            )}
            {activeTab === 'hrm-recruitment' && (
              <HrmRecruitmentView />
            )}
            {activeTab === 'hrm-payroll' && (
              <HrmPayrollView />
            )}
            {activeTab === 'hrm-performance' && (
              <HrmPerformanceView
                currentTenant={{
                  id: user?.clientId || 'default',
                  name: user?.companyName || 'My Organization',
                  departments: [],
                  designations: [],
                } as any}
              />
            )}
            {activeTab === 'hrm-helpdesk' && (
              <HrmHelpdeskView
                currentTenant={{
                  id: user?.clientId || 'default',
                  name: user?.companyName || 'My Organization',
                  slug: (user?.companyName || 'org').toLowerCase().replace(/\s+/g, '-'),
                  industry: 'Enterprise Client',
                  plan: 'Enterprise Suite',
                  contactEmail: user?.email || 'client@growthindia.in',
                  timezone: 'Asia/Kolkata (IST)',
                  currency: 'INR (₹)',
                  locations: ['Headquarters (Primary)', 'Regional Center'],
                  workDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
                  departments: [],
                  designations: [],
                } as any}
              />
            )}
            {activeTab === 'hrm-organization' && (
              <HrmOrganizationView
                currentTenant={{
                  id: user?.clientId || 'default',
                  name: user?.companyName || 'My Organization',
                  slug: (user?.companyName || 'org').toLowerCase().replace(/\s+/g, '-'),
                  industry: 'Enterprise Client',
                  plan: 'Enterprise Suite',
                  contactEmail: user?.email || 'client@growthindia.in',
                  timezone: 'Asia/Kolkata (IST)',
                  currency: 'INR (₹)',
                  locations: ['Headquarters (Primary)', 'Regional Center'],
                  workDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
                  departments: [],
                  designations: [],
                } as any}
              />
            )}
          </div>
        </main>
      </div>

      {/* Block Confirmation Modal */}
      {blockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 text-slate-900 shadow-2xl space-y-4 animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center font-bold">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black">Block Employee Account</h3>
                <p className="text-xs text-slate-500">{blockTarget.fullName} ({blockTarget.employeeId})</p>
              </div>
            </div>

            <p className="text-xs text-slate-600">
              Are you sure you want to block this employee? Their login will be immediately disabled and active sessions revoked.
            </p>

            <form onSubmit={handleBlockSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Block Reason *</label>
                <select
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-1 focus:ring-rose-500"
                >
                  <option value="Client Workplace Policy Infraction">Client Workplace Policy Infraction</option>
                  <option value="Absence without Prior Notice">Absence without Prior Notice</option>
                  <option value="Performance & Compliance Review">Performance & Compliance Review</option>
                  <option value="Temporary Security Suspension">Temporary Security Suspension</option>
                  <option value="Contract Termination / Hold">Contract Termination / Hold</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Additional Remarks</label>
                <textarea
                  rows={2}
                  placeholder="Specific details regarding this block action..."
                  value={blockRemarks}
                  onChange={(e) => setBlockRemarks(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:bg-white focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-sm"
                >
                  {actionLoading ? 'Blocking...' : 'Confirm Block'}
                </button>
                <button
                  type="button"
                  onClick={() => setBlockTarget(null)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl border border-slate-200"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unblock Confirmation Modal */}
      {unblockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 text-slate-900 shadow-2xl space-y-4 animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center font-bold">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black">Unblock Employee Account</h3>
                <p className="text-xs text-slate-500">{unblockTarget.fullName} ({unblockTarget.employeeId})</p>
              </div>
            </div>

            <p className="text-xs text-slate-600">
              Are you sure you want to unblock this employee? Their status will return to ACTIVE and login will be restored.
            </p>

            <form onSubmit={handleUnblockSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Unblock Reason / Remarks *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Compliance verified and reinstated by client"
                  value={unblockReason}
                  onChange={(e) => setUnblockReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm"
                >
                  {actionLoading ? 'Unblocking...' : 'Confirm Unblock'}
                </button>
                <button
                  type="button"
                  onClick={() => setUnblockTarget(null)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl border border-slate-200"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Password Reset Modal for Staff */}
      {quickResetEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 text-slate-900 shadow-2xl space-y-4 animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center font-bold">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Reset Employee Password</h3>
                <p className="text-xs text-slate-500 mt-0.5">{quickResetEmp.fullName} • <span className="font-mono text-teal-700 font-bold">{quickResetEmp.employeeId}</span></p>
              </div>
            </div>

            {quickResetResult ? (
              <div className="space-y-4">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs space-y-2">
                  <p className="text-emerald-800 font-bold">Password successfully updated!</p>
                  <p className="text-slate-600">Share this new credential with the employee:</p>
                  <div className="p-2.5 bg-white border border-teal-200 rounded-xl font-mono text-teal-800 font-bold text-sm tracking-wider flex items-center justify-between shadow-xs">
                    <span>{quickResetResult}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(quickResetResult)}
                      className="text-xs text-teal-700 hover:text-teal-900 hover:underline font-bold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuickResetEmp(null);
                    setQuickResetResult(null);
                  }}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs shadow-xs transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleQuickPasswordReset} className="space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-slate-700">New Password *</label>
                    <button
                      type="button"
                      onClick={() => setQuickPassword(`Emp#${Math.floor(1000 + Math.random() * 9000)}`)}
                      className="text-xs text-teal-600 hover:text-teal-700 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Auto-Generate</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={quickPassword}
                    onChange={(e) => setQuickPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-growth-teal"
                    placeholder="Enter new password (min 4 chars)"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Employee will use this password alongside their Employee ID or Email to sign in.
                  </p>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={quickResetLoading || !quickPassword.trim()}
                    className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
                  >
                    {quickResetLoading ? 'Updating...' : 'Set & Update Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickResetEmp(null)}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl border border-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Password Reset Requests Manager Modal */}
      <PasswordResetRequestsModal
        isOpen={showResetRequests}
        onClose={() => {
          setShowResetRequests(false);
          fetchResetRequestsCount();
        }}
        userRole="CLIENT"
        onPasswordResetSuccess={() => {
          fetchResetRequestsCount();
          fetchData();
        }}
      />

      {/* Add Employee Modal for Client */}
      <AddEmployeeModal
        isOpen={showAddEmployee}
        onClose={() => setShowAddEmployee(false)}
        onEmployeeCreated={() => {
          clientCache.clear('client_portal_');
          fetchData(true);
        }}
        preselectedClientId={user?.clientId}
        defaultClientId={user?.clientId}
      />

      {/* Edit Employee Modal for Client */}
      {editingEmployee && (
        <EditEmployeeModal
          isOpen={true}
          employee={editingEmployee}
          onClose={() => setEditingEmployee(null)}
          onEmployeeUpdated={() => {
            clientCache.clear('client_portal_');
            fetchData(true);
          }}
        />
      )}

      {/* Employee Detail Drawer */}
      <EmployeeDetailDrawer
        employeeId={selectedEmpId}
        onClose={() => setSelectedEmpId(null)}
        onRefresh={() => {
          clientCache.clear('client_portal_');
          fetchData(true);
        }}
      />
    </div>
  );
};
