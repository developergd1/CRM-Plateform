'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { buildAdminClientUrl } from '@/lib/routes';
import {
  Building2,
  Users,
  Shield,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Edit,
  Layers,
  Activity,
  Calendar,
  Phone,
  Mail,
  MapPin,
  RefreshCw,
  Lock,
  Eye,
  EyeOff,
  Copy,
  Check,
} from 'lucide-react';
import { CmsClientEmsView } from './CmsClientEmsView';

interface CmsSelectedClientShellProps {
  clientId: string;
  onBack: () => void;
  initialTab?: string;
  initialEmsTab?: string;
}

export const CmsSelectedClientShell: React.FC<CmsSelectedClientShellProps> = ({
  clientId,
  onBack,
  initialTab = 'profile',
  initialEmsTab = 'employees',
}) => {
  const router = useRouter();
  const [client, setClient] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const activeTab: string = initialTab === 'workforce' ? 'ems' : initialTab;

  const setActiveTab = (tab: string, emsSub?: string) => {
    router.push(buildAdminClientUrl(clientId, tab, emsSub || initialEmsTab));
  };

  // Module configuration state
  const [assignedModules, setAssignedModules] = useState<string[]>(['CMS']);
  const [savingModules, setSavingModules] = useState(false);
  const [pendingModuleConfirm, setPendingModuleConfirm] = useState<{
    moduleCode: 'CMS' | 'HRM';
    action: 'GRANT' | 'DECLINE';
    nextModules: string[];
  } | null>(null);

  // Subscription and employee quota state
  const [selectedPlan, setSelectedPlan] = useState<string>('STANDARD');
  const [maxEmployees, setMaxEmployees] = useState<number>(100);
  const [savingSubscription, setSavingSubscription] = useState(false);

  // Password reset modal
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);

  // Toast
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchClientDetails = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/clients/${clientId}`);
      if (!res.ok) throw new Error('Client organization not found');
      const data = await res.json();
      if (data.success && data.client) {
        setClient(data.client);
        const raw = Array.isArray(data.client.assignedModules) && data.client.assignedModules.length > 0
          ? data.client.assignedModules
          : ['CMS'];
        const clean: string[] = Array.from(
          new Set<string>(
            (raw as string[])
              .map((m) => (m.toUpperCase() === 'EMS' ? 'CMS' : m.toUpperCase()))
              .filter((m) => ['CMS', 'HRM'].includes(m))
          )
        );
        setAssignedModules(clean.length > 0 ? clean : ['CMS']);
        setSelectedPlan(data.client.subscriptionPlan || 'STANDARD');
        setMaxEmployees(data.client.maxEmployees || 100);
      } else {
        throw new Error(data.error || 'Failed to load client details');
      }
    } catch (err: any) {
      console.error('Error fetching client profile:', err);
      setError(err.message || 'Error loading client');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClientDetails();
  }, [clientId]);

  const handlePlanChange = (plan: string) => {
    setSelectedPlan(plan);
    const defaults: Record<string, number> = {
      TRIAL: 2,
      STARTER: 25,
      STANDARD: 100,
      ENTERPRISE: 1000,
    };
    if (defaults[plan]) {
      setMaxEmployees(defaults[plan]);
    }
  };

  const handleSaveSubscription = async () => {
    if (!maxEmployees || maxEmployees < 1) {
      showToast('Please enter a valid employee onboarding limit (minimum 1).', 'error');
      return;
    }
    try {
      setSavingSubscription(true);
      const res = await fetch(`/api/clients/${clientId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscriptionPlan: selectedPlan,
          maxEmployees: Number(maxEmployees),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update subscription quota');

      showToast(`Subscription plan (${selectedPlan}) & employee limit (${maxEmployees}) updated successfully!`);
      setClient((prev: any) => ({
        ...prev,
        subscriptionPlan: selectedPlan,
        maxEmployees: Number(maxEmployees),
      }));
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingSubscription(false);
    }
  };

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const requestModuleToggle = (moduleCode: 'CMS' | 'HRM') => {
    const exists = assignedModules.includes(moduleCode);
    if (exists && assignedModules.length === 1) {
      showToast('Client must have at least one assigned module.', 'error');
      return;
    }
    const nextModules = exists
      ? assignedModules.filter((m) => m !== moduleCode)
      : [...assignedModules, moduleCode];

    setPendingModuleConfirm({
      moduleCode,
      action: exists ? 'DECLINE' : 'GRANT',
      nextModules,
    });
  };

  const confirmModuleAccessChange = async () => {
    if (!pendingModuleConfirm) return;
    const { moduleCode, action, nextModules } = pendingModuleConfirm;

    try {
      setSavingModules(true);
      const res = await fetch(`/api/clients/${clientId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedModules: nextModules }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update modules');

      setAssignedModules(nextModules);
      setClient((prev: any) => ({ ...prev, assignedModules: nextModules }));
      setPendingModuleConfirm(null);
      showToast(
        action === 'GRANT'
          ? `${moduleCode} module access granted successfully!`
          : `${moduleCode} module access declined / revoked successfully!`
      );
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingModules(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword.trim()) return;

    try {
      setSavingPassword(true);
      const res = await fetch(`/api/clients/${clientId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: newPassword.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');

      setPasswordNotice(`Password updated to "${newPassword.trim()}". Copy and provide to client.`);
      showToast('Client portal password updated successfully!');
      setNewPassword('');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading && !client) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#0D9488] animate-spin" />
        <p className="text-xs font-semibold text-slate-500">Loading client organization profile...</p>
      </div>
    );
  }

  if (error || !client) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-rose-200 text-center space-y-4 max-w-md mx-auto my-12">
        <h2 className="text-base font-bold text-rose-800">Client Profile Unavailable</h2>
        <p className="text-xs text-slate-600">{error || 'Unable to locate client record.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl"
        >
          ← Return to All Clients
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between shadow-md transition-all ${toastMsg.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
        >
          <span>{toastMsg.text}</span>
          <button type="button" onClick={() => setToastMsg(null)} className="text-slate-400 hover:text-slate-700">
            ×
          </button>
        </div>
      )}

      {/* Client Overview Header */}
      <div className="bg-white px-6 py-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2.5 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
              {client.companyName}
            </h1>
            <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
              {client.clientId}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${client.status === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${client.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
              />
              <span>{client.status}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-sm text-slate-700 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-50 border border-slate-200/80">
              <span className="text-slate-500 font-medium">Contact:</span>
              <strong className="text-slate-900">{client.contactPerson}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-50 border border-slate-200/80 font-mono text-xs font-bold text-slate-800">
              {client.mobile}
            </span>
            {client.email && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-700">
                {client.email}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-700">
              {client.industry || 'General Industry'}
            </span>
          </div>
        </div>
      </div>

      {/* Primary Section Tabs (Compact Equal-Height Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => setActiveTab('profile')}
          className={`group relative px-5 py-4 rounded-2xl border-2 transition-all duration-200 shadow-xs cursor-pointer flex items-center justify-between gap-3 ${activeTab === 'profile'
            ? 'bg-white border-[#0D9488] ring-2 ring-[#0D9488]/20 shadow-sm'
            : 'bg-white hover:bg-slate-50/70 border-slate-200 hover:border-[#0D9488]/60'
            }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all ${activeTab === 'profile'
                ? 'bg-[#0D9488] text-white'
                : 'bg-[#0D9488]/10 text-[#0D9488]'
                }`}
            >
              <Building2 className="w-5 h-5" />
            </div>
            <h3
              className={`text-base font-black tracking-tight ${activeTab === 'profile' ? 'text-[#0D9488]' : 'text-slate-900'
                }`}
            >
              Client Account &amp; Profile
            </h3>
          </div>
          {activeTab === 'profile' && (
            <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0D9488] text-white shrink-0">
              Active
            </span>
          )}
        </div>

        <div
          onClick={() => setActiveTab('modules')}
          className={`group relative px-5 py-4 rounded-2xl border-2 transition-all duration-200 shadow-xs cursor-pointer flex items-center justify-between gap-3 ${activeTab === 'modules'
            ? 'bg-white border-[#0D9488] ring-2 ring-[#0D9488]/20 shadow-sm'
            : 'bg-white hover:bg-slate-50/70 border-slate-200 hover:border-[#0D9488]/60'
            }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all ${activeTab === 'modules'
                ? 'bg-[#0D9488] text-white'
                : 'bg-[#0D9488]/10 text-[#0D9488]'
                }`}
            >
              <Layers className="w-5 h-5" />
            </div>
            <h3
              className={`text-base font-black tracking-tight ${activeTab === 'modules' ? 'text-[#0D9488]' : 'text-slate-900'
                }`}
            >
              Assigned Modules
            </h3>
          </div>
          <span
            className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full shrink-0 ${activeTab === 'modules'
              ? 'bg-[#0D9488] text-white'
              : 'bg-[#0D9488]/10 text-[#0D9488]'
              }`}
          >
            {assignedModules.length} Subscribed
          </span>
        </div>

        <div
          onClick={() => setActiveTab('ems')}
          className={`group relative px-5 py-4 rounded-2xl border-2 transition-all duration-200 shadow-xs cursor-pointer flex items-center justify-between gap-3 ${activeTab === 'ems'
            ? 'bg-white border-[#0D9488] ring-2 ring-[#0D9488]/20 shadow-sm'
            : 'bg-white hover:bg-slate-50/70 border-slate-200 hover:border-[#0D9488]/60'
            }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all ${activeTab === 'ems'
                ? 'bg-[#0D9488] text-white'
                : 'bg-[#0D9488]/10 text-[#0D9488]'
                }`}
            >
              <Users className="w-5 h-5" />
            </div>
            <h3
              className={`text-base font-black tracking-tight ${activeTab === 'ems' ? 'text-[#0D9488]' : 'text-slate-900'
                }`}
            >
              Client-Specific EMS
            </h3>
          </div>
          {activeTab === 'ems' && (
            <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0D9488] text-white shrink-0">
              Active
            </span>
          )}
        </div>
      </div>

      {/* TAB CONTENT */}

      {/* 1. Profile & Account Tab */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Organization Legal Entity Details */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
            <h2 className="text-base font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-3">
              Organization Entity Details
            </h2>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <dt className="text-slate-500 text-xs font-bold">Entity Type</dt>
                <dd className="font-bold text-slate-900 mt-1">{client.companyType || 'Private Limited'}</dd>
              </div>
              <div>
                <dt className="text-slate-500 text-xs font-bold">GST Number</dt>
                <dd className="font-mono font-bold text-slate-900 mt-1">{client.gstNumber || 'N/A'}</dd>
              </div>
              <div>
                <dt className="text-slate-500 text-xs font-bold">Date Onboarded</dt>
                <dd className="font-bold text-slate-900 mt-1">
                  {client.dateAdded ? new Date(client.dateAdded).toLocaleDateString('en-IN') : 'N/A'}
                </dd>
              </div>
              <div className="sm:col-span-3">
                <dt className="text-slate-500 text-xs font-bold">Corporate Registered Address</dt>
                <dd className="font-medium text-slate-800 mt-1">{client.address || 'No address registered'}</dd>
              </div>
              {client.remarks && (
                <div className="sm:col-span-3">
                  <dt className="text-slate-500 text-xs font-bold">Onboarding Scope / Remarks</dt>
                  <dd className="font-medium text-slate-700 mt-1">{client.remarks}</dd>
                </div>
              )}
            </dl>
          </div>

          {/* Client Portal Account & Security */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5 flex flex-col justify-between">
            <div className="space-y-5">
              <h2 className="text-base font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-3">
                Portal Authentication &amp; Security Account
              </h2>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-slate-500 text-xs font-bold">Login Access Status</dt>
                  <dd className="mt-1">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold ${client.user?.isActive !== false && client.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                    >
                      {client.user?.isActive !== false && client.status === 'ACTIVE'
                        ? 'LOGIN ENABLED'
                        : 'LOGIN DISABLED'}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 text-xs font-bold">Credential Encryption</dt>
                  <dd className="font-bold text-slate-900 mt-1">Bcrypt One-Way Hash</dd>
                </div>
              </dl>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 leading-relaxed">
                Password credentials are stored securely via one-way cryptographic bcrypt hash. To issue new access credentials, use the password reset tool below.
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>Change / Reset Client Password</span>
            </button>
          </div>

          {/* 3. Subscription Tier & Employee Onboarding Quota Governance Card */}
          <div className="col-span-1 md:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-base font-black uppercase tracking-wider text-slate-900">
                  Subscription Tier &amp; Employee Onboarding Quota
                </h2>
                <span className="px-2.5 py-1 rounded-md text-xs font-extrabold uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-200">
                  Platform Administrator Authority
                </span>
              </div>

              <button
                type="button"
                onClick={handleSaveSubscription}
                disabled={savingSubscription}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Check className="w-4 h-4" />
                <span>{savingSubscription ? 'Saving Quota...' : 'Save Plan & Limit'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
              {/* Plan Selector */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  Subscription Tier
                </label>
                <select
                  value={selectedPlan}
                  onChange={(e) => handlePlanChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                >
                  <option value="TRIAL">Evaluation Trial (Default: 2 Employees)</option>
                  <option value="STARTER">Starter Plan (Default: 25 Employees)</option>
                  <option value="STANDARD">Growth Standard (Default: 100 Employees)</option>
                  <option value="ENTERPRISE">Enterprise HRM Suite (Default: 1,000 Employees)</option>
                  <option value="CUSTOM">Custom Enterprise Quota</option>
                </select>
              </div>

              {/* Max Employee Limit Input */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  Employee Onboard Limit *
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={maxEmployees}
                    onChange={(e) => setMaxEmployees(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-black text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                    placeholder=""
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                    staff max
                  </span>
                </div>
              </div>

              {/* Current Utilization Progress */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold text-slate-700">Current Usage</span>
                    <span className="font-mono font-black text-[#0D9488]">
                      {Math.min(100, Math.round(((client._count?.employees || 0) / (maxEmployees || 1)) * 100))}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden mt-2">
                    <div
                      className={`h-full rounded-full transition-all ${(client._count?.employees || 0) >= (maxEmployees || 1)
                        ? 'bg-rose-500'
                        : (client._count?.employees || 0) >= (maxEmployees || 1) * 0.85
                          ? 'bg-amber-500'
                          : 'bg-[#0D9488]'
                        }`}
                      style={{
                        width: `${Math.min(100, Math.round(((client._count?.employees || 0) / (maxEmployees || 1)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="text-[11px] font-bold text-slate-700 mt-2">
                  <span className="text-slate-900 font-black">{client._count?.employees || 0}</span> onboarded of{' '}
                  <span className="text-slate-900 font-black">{maxEmployees}</span> slots allowed
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Assigned Modules Tab */}
      {activeTab === 'modules' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <h2 className="text-base font-black uppercase tracking-wider text-slate-900">
              Software Engine Entitlements
            </h2>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
              <Shield className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Click a module to Grant or Decline access (2-Step Verification)</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* CMS Module */}
            <div
              onClick={() => requestModuleToggle('CMS')}
              className={`p-6 rounded-2xl border-2 cursor-pointer transition-all ${assignedModules.includes('CMS')
                ? 'border-[#0D9488] bg-[#0D9488]/5 shadow-xs'
                : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-base font-black uppercase tracking-wider text-slate-900">CMS</span>
                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full ${assignedModules.includes('CMS')
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-slate-100 text-slate-500'
                    }`}
                >
                  {assignedModules.includes('CMS') ? 'ENABLED' : 'DISABLED'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-800">Client Management System</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Workforce directory, attendance time clocking, leave quotas, project tasks, and document vault.
              </p>
            </div>

            {/* HRM Module */}
            <div
              onClick={() => requestModuleToggle('HRM')}
              className={`p-6 rounded-2xl border-2 cursor-pointer transition-all ${assignedModules.includes('HRM')
                ? 'border-[#0D9488] bg-[#0D9488]/5 shadow-xs'
                : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-base font-black uppercase tracking-wider text-slate-900">HRM</span>
                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full ${assignedModules.includes('HRM')
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-slate-100 text-slate-500'
                    }`}
                >
                  {assignedModules.includes('HRM') ? 'ENABLED' : 'DISABLED'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-800">Enterprise Human Resources</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Recruitment ATS, automated payroll, salary slips, performance reviews, and OKRs.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3. Client-Specific EMS Tab */}
      {activeTab === 'ems' && (
        <CmsClientEmsView
          client={client}
          urlClientId={clientId}
          initialTab={initialEmsTab}
          onBackToClientProfile={() => setActiveTab('profile')}
        />
      )}

      {/* 2-STEP MODULE ACCESS CONFIRMATION MODAL */}
      {pendingModuleConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5 animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Shield
                  className={`w-5 h-5 ${pendingModuleConfirm.action === 'GRANT' ? 'text-[#0D9488]' : 'text-rose-600'
                    }`}
                />
                <span>
                  {pendingModuleConfirm.action === 'GRANT'
                    ? `Grant ${pendingModuleConfirm.moduleCode} Access?`
                    : `Decline / Revoke ${pendingModuleConfirm.moduleCode} Access?`}
                </span>
              </h3>
              <button
                type="button"
                disabled={savingModules}
                onClick={() => setPendingModuleConfirm(null)}
                className="text-slate-400 hover:text-slate-700 text-lg leading-none cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="space-y-2 text-sm text-slate-700 leading-relaxed">
              <p>
                {pendingModuleConfirm.action === 'GRANT' ? (
                  <>
                    Are you sure you want to <strong>grant</strong>{' '}
                    <span className="font-mono font-bold text-[#0D9488]">
                      {pendingModuleConfirm.moduleCode}
                    </span>{' '}
                    module access to <strong>{client.companyName}</strong>?
                  </>
                ) : (
                  <>
                    Are you sure you want to <strong>decline / revoke</strong>{' '}
                    <span className="font-mono font-bold text-rose-600">
                      {pendingModuleConfirm.moduleCode}
                    </span>{' '}
                    module access from <strong>{client.companyName}</strong>?
                  </>
                )}
              </p>
              <p className="text-xs text-slate-500">
                {pendingModuleConfirm.action === 'GRANT'
                  ? 'Confirming will immediately enable this module in the client portal.'
                  : 'Confirming will immediately disable this module in the client portal.'}
              </p>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={savingModules}
                onClick={() => setPendingModuleConfirm(null)}
                className="px-4 py-2.5 text-sm text-slate-700 font-bold bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                No, Cancel
              </button>
              <button
                type="button"
                disabled={savingModules}
                onClick={confirmModuleAccessChange}
                className={`px-5 py-2.5 text-sm text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${pendingModuleConfirm.action === 'GRANT'
                  ? 'bg-[#0D9488] hover:bg-[#0F766E]'
                  : 'bg-rose-600 hover:bg-rose-700'
                  }`}
              >
                {savingModules
                  ? 'Updating...'
                  : pendingModuleConfirm.action === 'GRANT'
                    ? 'Yes, Grant Access'
                    : 'Yes, Decline Access'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#0D9488]" />
                <span>Reset Client Portal Password</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowPasswordModal(false);
                  setPasswordNotice(null);
                }}
                className="text-slate-400 hover:text-slate-700 text-lg leading-none"
              >
                ×
              </button>
            </div>

            {passwordNotice ? (
              <div className="space-y-4 text-xs">
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 font-medium">
                  {passwordNotice}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordModal(false);
                    setPasswordNotice(null);
                  }}
                  className="w-full py-2 bg-slate-900 text-white font-bold rounded-xl"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Enter New Password
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. NewPassword#2026"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Password will be hashed immediately in the database.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="px-5 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    {savingPassword ? 'Updating...' : 'Set New Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
