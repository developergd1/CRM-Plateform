'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { parseEmployeeRoute, buildEmployeeUrl } from '@/lib/routes';
import { GrowthIndiaLogo } from '@/components/brand/GrowthIndiaLogo';
import { EmployeeAttendanceView } from './EmployeeAttendanceView';
import { formatTo12Hour } from '@/components/common/TimePicker12';
import {
  User,
  Building2,
  Phone,
  Mail,
  MapPin,
  Calendar,
  ShieldCheck,
  LogOut,
  Briefcase,
  Sparkles,
  FileText,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  FolderLock,
  CreditCard,
  LifeBuoy,
  LayoutDashboard,
  CheckSquare,
  FileCheck,
  ArrowUpRight,
  Plus,
  Play,
  Square,
  ExternalLink,
  Clock,
  Menu,
  X,
} from 'lucide-react';
import { clientCache } from '@/lib/client-cache';
import { EmployeeTasksView } from '@/components/tasks/EmployeeTasksView';
import { LeaveView } from '@/components/leave/LeaveView';
import { EmployeeRegularizationView } from './EmployeeRegularizationView';
import { EmployeeDocumentsView } from './EmployeeDocumentsView';
import { EmployeePayrollView } from './EmployeePayrollView';
import { EmployeeHelpdeskView } from './EmployeeHelpdeskView';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { PresenceTracker } from '../presence/PresenceTracker';

export const EmployeePortalShell: React.FC = () => {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isWorkOpen, setIsWorkOpen] = useState(true);
  const cacheKey = user?.employeeId ? `emp_profile_${user.employeeId}` : null;
  const initialProfile = cacheKey ? clientCache.get<any>(cacheKey, 30 * 60 * 1000) : null;
  const [employeeProfile, setEmployeeProfile] = useState<any>(() => initialProfile);
  const [loading, setLoading] = useState(() => !initialProfile);

  const parsedRoute = parseEmployeeRoute(pathname, searchParams);
  const activeTab = parsedRoute.tab;

  const setActiveTab = (nextTab: string) => {
    router.push(buildEmployeeUrl(nextTab));
  };

  // Redirect legacy /employee?tab=... URLs cleanly to canonical paths
  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (pathname === '/employee' && tabParam) {
      router.replace(buildEmployeeUrl(tabParam));
    }
  }, [pathname, searchParams, router]);

  useEffect(() => {
    const fetchProfile = async (force = false) => {
      if (!user?.employeeId) return;
      if (!force && initialProfile) return;
      try {
        const res = await fetch(`/api/employees/${user.employeeId}`);
        if (res.ok) {
          const data = await res.json();
          setEmployeeProfile(data.employee);
          if (cacheKey) clientCache.set(cacheKey, data.employee);
        }
      } catch (e) {
        console.error('Error fetching employee profile:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [user?.employeeId, cacheKey, initialProfile]);

  const emp = employeeProfile || user;

  const navItems = [
    { id: 'dashboard', label: 'Dashboard Overview', icon: LayoutDashboard },
    { id: 'work-today', label: 'Attendance & Clock', icon: Calendar },
    { id: 'work-tasks', label: 'My Tasks', icon: CheckSquare },
    { id: 'work-leave', label: 'Leave Applications', icon: Coffee },
    { id: 'payroll', label: 'Payroll & Payslips', icon: CreditCard },
    { id: 'helpdesk', label: 'Formal HR Requests', icon: LifeBuoy },
  ];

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

      {/* LEFT SIDEBAR (Clean Modern White Theme + Responsive Drawer) */}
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

        {/* Employee Status Badge */}
        <div className="mx-4 mt-4 p-3 bg-teal-50 border border-teal-200 rounded-xl flex items-center gap-2.5 shadow-xs">
          <div className="w-2.5 h-2.5 rounded-full bg-teal-600 animate-pulse shrink-0" />
          <span className="text-xs font-extrabold text-teal-950 uppercase tracking-wider">Employee Portal</span>
        </div>

        {/* Navigation Links Area */}
        <div className="flex-1 overflow-y-auto py-4 px-3.5 space-y-1.5">
          {navItems.map((item) => {
            const ItemIcon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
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
              </button>
            );
          })}
        </div>

        {/* DOWN-LEFT PROFILE CARD (Clickable to open My Profile) + QUICK SIGN OUT */}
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
                setActiveTab('profile');
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-3 text-left rounded-xl p-1.5 -m-1.5 hover:bg-teal-50/70 transition-all cursor-pointer group"
              title="Click to open My Profile"
            >
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-base shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                {user?.fullName?.charAt(0) || 'E'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-sm font-bold text-slate-900 truncate leading-snug group-hover:text-teal-700 transition-colors" title={user?.fullName}>
                    {user?.fullName || 'Staff Member'}
                  </p>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
                <p className="text-xs text-slate-600 truncate leading-snug mt-0.5" title={emp?.designation || user?.designation}>
                  {emp?.designation || user?.designation || 'Staff'}
                </p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200 truncate">
                    {user?.employeeId}
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-sm font-semibold text-slate-700 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-all cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50 text-slate-800">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between shrink-0 shadow-sm sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="title-interactive-hover text-lg sm:text-xl font-extrabold text-slate-900 truncate">
              {activeTab === 'dashboard' && 'Employee Workspace Dashboard'}
              {activeTab === 'profile' && 'Personal & Employment Profile'}
              {activeTab === 'work-today' && 'Attendance, Timesheet & Punch Telemetry'}
              {activeTab === 'work-tasks' && 'My Assigned Tasks & Deliverables'}
              {activeTab === 'work-leave' && 'Leave Applications & Entitlements'}
              {activeTab === 'work-regularization' && 'Attendance Regularization Workflow'}
              {activeTab === 'documents' && 'Personal Document Vault & KYC'}
              {activeTab === 'payroll' && 'Salary Structures, Slips & Disbursements'}
              {activeTab === 'helpdesk' && 'Employee Helpdesk & Formal HR Requests'}
            </h1>
            <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
              {emp?.client?.companyName || user?.companyName || 'Assigned Workplace'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell variant="light" />
          </div>
        </header>

        {/* Main Content Scrollable Area */}
        <main className="responsive-main flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-slate-50 text-slate-800 space-y-6">
          <div className="w-full max-w-[1600px] mx-auto space-y-6">
            {parsedRoute.isUnknown ? (
              <div className="max-w-md mx-auto my-12 bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-sm">
                <h2 className="text-base font-black text-slate-900">Route Not Found</h2>
                <p className="text-xs text-slate-500">
                  The workspace page <span className="font-mono font-bold text-slate-800">{pathname}</span> does not exist.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className="px-4 py-2 bg-teal-600 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Return to Dashboard
                </button>
              </div>
            ) : activeTab === 'dashboard' ? (
              <div className="space-y-6">
                {/* Welcome Card (Shown only on Dashboard Overview) */}
                <div className="card-premium interactive-box-hover bg-white rounded-3xl p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-slate-200">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center font-black text-2xl text-teal-700 shadow-xs shrink-0">
                      {user?.fullName?.charAt(0) || 'E'}
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="title-interactive-hover text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                          {user?.fullName}
                        </h1>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-emerald-50 border border-emerald-200 rounded-full text-xs font-bold text-emerald-700 shrink-0">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          ACTIVE
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 font-medium">
                        {emp?.designation || user?.designation} • {emp?.departmentName || user?.departmentName}
                      </p>
                    </div>
                  </div>

                  <div className="card-premium interactive-box-hover bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1 cursor-pointer flex flex-col justify-center shrink-0">
                    <div className="text-xs font-medium text-slate-500">Assigned Shift Window</div>
                    <div className="font-bold text-teal-700 flex items-center gap-2 text-sm sm:text-base font-mono">
                      <Clock className="w-4 h-4 text-teal-600 shrink-0" />
                      <span>
                        {emp?.shiftStartTime === 'FLEXIBLE'
                          ? 'Flexible Hours'
                          : `${formatTo12Hour(emp?.shiftStartTime || '10:00')} – ${formatTo12Hour(emp?.shiftEndTime || '19:00')}`}
                      </span>
                    </div>
                  </div>
                </div>
                {/* Dashboard Metrics / Quick Stat Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {/* Today Attendance Stat */}
                  <div
                    onClick={() => setActiveTab('work-today')}
                    className="card-premium interactive-box-hover bg-white p-6 rounded-2xl border border-slate-200 shadow-sm cursor-pointer hover:border-growth-teal/50 transition group flex flex-col justify-between h-full"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-growth-teal group-hover:scale-105 transition">
                        <Calendar className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-growth-teal flex items-center gap-1 group-hover:translate-x-0.5 transition">
                        Open <ArrowUpRight className="w-4 h-4" />
                      </span>
                    </div>
                    <div className="mt-4">
                      <div className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Daily Attendance</div>
                      <div className="text-xl font-black text-slate-900 mt-1">Punch & Clock</div>
                      <div className="text-xs text-emerald-700 font-semibold mt-1.5 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Shift Live Tracking
                      </div>
                    </div>
                  </div>

                  {/* Tasks Stat */}
                  <div
                    onClick={() => setActiveTab('work-tasks')}
                    className="card-premium interactive-box-hover bg-white p-6 rounded-2xl border border-slate-200 shadow-sm cursor-pointer hover:border-indigo-400/50 transition group flex flex-col justify-between h-full"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 group-hover:scale-105 transition">
                        <CheckSquare className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-indigo-600 flex items-center gap-1 group-hover:translate-x-0.5 transition">
                        View <ArrowUpRight className="w-4 h-4" />
                      </span>
                    </div>
                    <div className="mt-4">
                      <div className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Assigned Tasks</div>
                      <div className="text-xl font-black text-slate-900 mt-1">My Deliverables</div>
                      <div className="text-xs text-slate-500 font-medium mt-1.5">
                        TODO & In Progress
                      </div>
                    </div>
                  </div>

                  {/* Leave & Entitlements */}
                  <div
                    onClick={() => setActiveTab('work-leave')}
                    className="card-premium interactive-box-hover bg-white p-6 rounded-2xl border border-slate-200 shadow-sm cursor-pointer hover:border-amber-400/50 transition group flex flex-col justify-between h-full"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 group-hover:scale-105 transition">
                        <Coffee className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-amber-600 flex items-center gap-1 group-hover:translate-x-0.5 transition">
                        Apply <ArrowUpRight className="w-4 h-4" />
                      </span>
                    </div>
                    <div className="mt-4">
                      <div className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Leave & Offs</div>
                      <div className="text-xl font-black text-slate-900 mt-1">Leave Applications</div>
                      <div className="text-xs text-slate-500 font-medium mt-1.5">
                        Status & Balance
                      </div>
                    </div>
                  </div>

                  {/* Payroll & Payslips */}
                  <div
                    onClick={() => setActiveTab('payroll')}
                    className="card-premium interactive-box-hover bg-white p-6 rounded-2xl border border-slate-200 shadow-sm cursor-pointer hover:border-emerald-400/50 transition group flex flex-col justify-between h-full"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 group-hover:scale-105 transition">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 group-hover:translate-x-0.5 transition">
                        View <ArrowUpRight className="w-4 h-4" />
                      </span>
                    </div>
                    <div className="mt-4">
                      <div className="text-xs text-slate-500 font-semibold uppercase tracking-wide">Compensation</div>
                      <div className="text-xl font-black text-slate-900 mt-1">Payroll & Payslips</div>
                      <div className="text-xs text-slate-500 font-medium mt-1.5">
                        Salary Slips & Breakdown
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dashboard Today Punch View & Daily Sheet */}
                <EmployeeAttendanceView />
              </div>
            ) : activeTab === 'work-today' ? (
              <EmployeeAttendanceView />
            ) : activeTab === 'work-tasks' ? (
              <div className="h-[800px] flex flex-col bg-white rounded-3xl shadow-sm border border-slate-200">
                <EmployeeTasksView />
              </div>
            ) : activeTab === 'work-leave' ? (
              <LeaveView />
            ) : activeTab === 'work-regularization' ? (
              <EmployeeRegularizationView />
            ) : activeTab === 'documents' ? (
              <EmployeeDocumentsView />
            ) : activeTab === 'payroll' ? (
              <EmployeePayrollView />
            ) : activeTab === 'helpdesk' ? (
              <EmployeeHelpdeskView />
            ) : activeTab === 'profile' ? (
              <div className="space-y-6">
                {/* Profile Information Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                  {/* Personal Information */}
                  <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col cursor-pointer">
                    <div className="flex items-center gap-3 pb-4 border-b border-slate-200 mb-4">
                      <div className="p-2.5 rounded-xl bg-teal-50 text-growth-teal border border-teal-100">
                        <User className="w-5 h-5" />
                      </div>
                      <h3 className="title-interactive-hover text-lg font-black text-slate-900">Personal Profile</h3>
                    </div>

                    <div className="space-y-3.5 text-sm flex-1">
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Full Name</span>
                        <span className="font-bold text-slate-900 text-right">{emp?.fullName || user?.fullName}</span>
                      </div>

                      {emp?.fatherMotherName && (
                        <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                          <span className="text-slate-500 font-medium">Father&apos;s / Mother&apos;s Name</span>
                          <span className="font-bold text-slate-800 text-right">{emp.fatherMotherName}</span>
                        </div>
                      )}

                      {emp?.dob && (
                        <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                          <span className="text-slate-500 font-medium">Date of Birth</span>
                          <span className="font-bold text-slate-800 text-right">{new Date(emp.dob).toLocaleDateString()}</span>
                        </div>
                      )}

                      {emp?.gender && (
                        <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                          <span className="text-slate-500 font-medium">Gender</span>
                          <span className="font-bold text-slate-800 text-right">{emp.gender}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Mobile Phone</span>
                        <span className="font-bold text-slate-800 text-right">{emp?.phone || '—'}</span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Registered Email</span>
                        <span className="font-bold text-growth-teal text-right break-all">{user?.email}</span>
                      </div>

                      {emp?.panMasked && (
                        <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                          <span className="text-slate-500 font-medium">PAN Number</span>
                          <span className="font-mono font-bold text-growth-gold text-right">{emp.panMasked}</span>
                        </div>
                      )}

                      {(emp?.aadhaarMasked || emp?.aadharNumber) && (
                        <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                          <span className="text-slate-500 font-medium">Aadhar Number</span>
                          <span className="font-mono font-bold text-slate-800 text-right">{emp.aadhaarMasked || emp.aadharNumber}</span>
                        </div>
                      )}

                      {emp?.address && (
                        <div className="pt-1.5">
                          {emp.address.includes('Temporary:') || emp.address.includes('Permanent:') ? (
                            <div className="space-y-2">
                              {emp.address.split('\n').map((line: string, idx: number) => {
                                const isTemp = line.startsWith('Temporary:');
                                const isPerm = line.startsWith('Permanent:');
                                const label = isTemp ? 'Temporary Address' : isPerm ? 'Permanent Address' : 'Address';
                                const val = line.replace(/^(Temporary|Permanent):\s*/, '');
                                return (
                                  <div key={idx}>
                                    <span className="text-slate-500 block mb-0.5 text-xs uppercase tracking-wider font-semibold">{label}</span>
                                    <span className="font-medium text-slate-800">{val}</span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                              <span className="text-slate-500 font-medium shrink-0">Address</span>
                              <span className="font-medium text-slate-800 sm:text-right">{emp.address}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Employment & Job Details */}
                  <div className="card-premium interactive-box-hover bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col cursor-pointer">
                    <div className="flex items-center gap-3 pb-4 border-b border-slate-200 mb-4">
                      <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 border border-amber-100">
                        <Briefcase className="w-5 h-5" />
                      </div>
                      <h3 className="title-interactive-hover text-lg font-black text-slate-900">Employment Information</h3>
                    </div>

                    <div className="space-y-3.5 text-sm flex-1">
                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Employee ID</span>
                        <span className="font-mono font-bold text-growth-teal text-right">{user?.employeeId}</span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Client / Employer</span>
                        <span className="font-bold text-slate-900 text-right">{emp?.client?.companyName || user?.companyName || 'Internal'}</span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Department</span>
                        <span className="font-bold text-slate-800 text-right">{emp?.departmentName || user?.departmentName || 'General Operations'}</span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Designation</span>
                        <span className="font-bold text-slate-800 text-right">{emp?.designation || user?.designation}</span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Job Location</span>
                        <span className="font-bold text-slate-800 text-right">{emp?.jobLocation || emp?.location || 'Headquarters'}</span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Date of Joining</span>
                        <span className="font-bold text-slate-800 text-right">
                          {emp?.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '—'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-4 py-1.5 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Employment Type</span>
                        <span className="font-bold text-slate-800 text-right">{emp?.employmentType || 'Full-Time'}</span>
                      </div>

                      <div className="flex items-center justify-between gap-4 pt-1.5">
                        <span className="text-slate-500 font-medium">Account Status</span>
                        <span className="px-2.5 py-1 rounded-md text-xs font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {emp?.status || 'ACTIVE'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Security & Governance Notice */}
                <div className="panel-premium p-5 bg-amber-50/70 border border-amber-200 rounded-2xl text-sm text-amber-900 flex items-start gap-3.5 shadow-sm">
                  <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-900">Platform Security & Governance Notice:</span>
                    <p className="mt-1 leading-relaxed text-slate-700">
                      Your profile is verified and active. Employees are strictly prohibited from onboarding other personnel. Disciplinary actions or policy breaches can lead to immediate account access revocation by Client or Platform Administrators.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <EmployeeAttendanceView />
            )}

            {/* Background continuous work tracking telemetry when viewing other internal tabs */}
            {activeTab !== 'work-today' && activeTab !== 'dashboard' && (
              <div className="hidden" aria-hidden="true">
                <EmployeeAttendanceView />
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
