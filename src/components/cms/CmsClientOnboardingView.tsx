'use client';

import React, { useState } from 'react';
import {
  Building2,
  Users,
  Check,
  Shield,
  KeyRound,
  ArrowRight,
  Sparkles,
  Copy,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';

interface CmsClientOnboardingViewProps {
  onSuccess: (clientId: string) => void;
  onCancel: () => void;
}

export const CmsClientOnboardingView: React.FC<CmsClientOnboardingViewProps> = ({
  onSuccess,
  onCancel,
}) => {
  const [formData, setFormData] = useState({
    companyName: '',
    contactPerson: '',
    mobile: '',
    email: '',
    address: '',
    industry: 'IT & Software Services',
    companyType: 'Private Limited',
    gst: '',
    status: 'ACTIVE',
    remarks: '',
    assignedModules: ['CMS'] as string[],
    customPassword: '',
  });

  const [customIndustry, setCustomIndustry] = useState('');
  const [customCompanyType, setCustomCompanyType] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // One-time credential modal state
  const [createdCredentials, setCreatedCredentials] = useState<{
    clientId: string;
    email: string;
    password: string;
    companyName: string;
    id: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const toggleModule = (mod: string) => {
    setFormData((prev) => {
      const exists = prev.assignedModules.includes(mod);
      if (exists) {
        if (prev.assignedModules.length === 1) {
          // Keep at least one module
          return prev;
        }
        return {
          ...prev,
          assignedModules: prev.assignedModules.filter((m) => m !== mod),
        };
      } else {
        return {
          ...prev,
          assignedModules: [...prev.assignedModules, mod],
        };
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const errors: Record<string, string> = {};

    if (!formData.companyName.trim()) errors.companyName = 'Company Name is required.';
    if (!formData.contactPerson.trim()) errors.contactPerson = 'Contact Person Name is required.';
    const cleanDigits = formData.mobile.replace(/\D/g, '');
    if (cleanDigits.length < 10) errors.mobile = 'Enter a valid 10-digit mobile number.';
    if (formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = 'Enter a valid email address.';
    }
    const cleanGst = formData.gst.trim().toUpperCase();
    if (cleanGst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(cleanGst)) {
      errors.gst = 'Invalid 15-character GSTIN format.';
    }
    if (formData.customPassword.trim() && formData.customPassword.trim().length < 6) {
      errors.customPassword = 'Password must be at least 6 characters.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setErrorMsg('Please fix the highlighted fields before submitting.');
      return;
    }
    setFieldErrors({});

    const finalIndustry = formData.industry === 'Other'
      ? (customIndustry.trim() || 'Other')
      : formData.industry;

    const finalCompanyType = formData.companyType === 'Other'
      ? (customCompanyType.trim() || 'Other')
      : formData.companyType;

    try {
      setSubmitting(true);
      const res = await fetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: formData.companyName.trim(),
          contactPerson: formData.contactPerson.trim(),
          mobile: formData.mobile.trim(),
          email: formData.email.trim() || undefined,
          address: formData.address.trim() || undefined,
          industry: finalIndustry,
          companyType: finalCompanyType,
          gst: formData.gst.trim() || undefined,
          status: formData.status,
          remarks: formData.remarks.trim() || undefined,
          assignedModules: formData.assignedModules,
          customPassword: formData.customPassword.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to onboard client');
      }

      // Display secure one-time credentials
      setCreatedCredentials({
        clientId: data.client.clientId,
        email: data.credentials.email,
        password: data.credentials.password,
        companyName: data.client.companyName,
        id: data.client.id,
      });
    } catch (err: any) {
      console.error('Error onboarding client:', err);
      setErrorMsg(err.message || 'Error occurred while creating client.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCredentials = () => {
    if (!createdCredentials) return;
    const text = `Growth India Platform — Client Portal Credentials\nOrganization: ${createdCredentials.companyName}\nClient ID: ${createdCredentials.clientId}\nLogin Email: ${createdCredentials.email}\nTemporary Password: ${createdCredentials.password}\nLogin URL: ${window.location.origin}/`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="w-full space-y-5 pb-8">
      {/* Header */}
      <div className="bg-white px-6 py-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <h1 className="text-lg md:text-xl font-black text-slate-900 tracking-tight">
            Client Onboarding Wizard
          </h1>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="text-sm font-bold text-slate-700 hover:text-slate-900 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          Cancel
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Form */}
      <form onSubmit={handleSubmit} noValidate autoComplete="off" className="space-y-5">
        {/* Section 1: Organization Details */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-black uppercase tracking-wider text-slate-900">
              1. Organization &amp; Legal Entity Details
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Company Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder=""
                value={formData.companyName}
                onChange={(e) => {
                  setFormData({ ...formData, companyName: e.target.value });
                  if (fieldErrors.companyName) setFieldErrors({ ...fieldErrors, companyName: '' });
                }}
                className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all ${
                  fieldErrors.companyName
                    ? 'border-rose-500 ring-2 ring-rose-500/20'
                    : 'border-slate-300 focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]'
                }`}
              />
              {fieldErrors.companyName && <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.companyName}</p>}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Contact Person Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder=""
                value={formData.contactPerson}
                onChange={(e) => {
                  setFormData({ ...formData, contactPerson: e.target.value });
                  if (fieldErrors.contactPerson) setFieldErrors({ ...fieldErrors, contactPerson: '' });
                }}
                className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all ${
                  fieldErrors.contactPerson
                    ? 'border-rose-500 ring-2 ring-rose-500/20'
                    : 'border-slate-300 focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]'
                }`}
              />
              {fieldErrors.contactPerson && <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.contactPerson}</p>}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                placeholder=""
                value={formData.mobile}
                onChange={(e) => {
                  setFormData({ ...formData, mobile: e.target.value });
                  if (fieldErrors.mobile) setFieldErrors({ ...fieldErrors, mobile: '' });
                }}
                className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all font-mono ${
                  fieldErrors.mobile
                    ? 'border-rose-500 ring-2 ring-rose-500/20'
                    : 'border-slate-300 focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]'
                }`}
              />
              {fieldErrors.mobile && <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.mobile}</p>}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Official Email (Portal Login)
              </label>
              <input
                type="email"
                name="client-official-email"
                autoComplete="off"
                placeholder=""
                value={formData.email}
                onChange={(e) => {
                  setFormData({ ...formData, email: e.target.value });
                  if (fieldErrors.email) setFieldErrors({ ...fieldErrors, email: '' });
                }}
                className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all ${
                  fieldErrors.email
                    ? 'border-rose-500 ring-2 ring-rose-500/20'
                    : 'border-slate-300 focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]'
                }`}
              />
              {fieldErrors.email && <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.email}</p>}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Industry Sector
              </label>
              <select
                value={formData.industry}
                onChange={(e) => {
                  setFormData({ ...formData, industry: e.target.value });
                  if (e.target.value !== 'Other') {
                    setCustomIndustry('');
                  }
                }}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] transition-all"
              >
                <option value="IT & Software Services">IT & Software Services</option>
                <option value="Manufacturing & Industrial">Manufacturing & Industrial</option>
                <option value="Logistics & Supply Chain">Logistics & Supply Chain</option>
                <option value="Healthcare & Pharma">Healthcare & Pharma</option>
                <option value="Financial & Banking">Financial & Banking</option>
                <option value="Retail & E-Commerce">Retail & E-Commerce</option>
                <option value="Construction & Real Estate">Construction & Real Estate</option>
                <option value="Consulting & Professional Services">Consulting & Professional Services</option>
                <option value="Other">Other</option>
              </select>
              {formData.industry === 'Other' && (
                <div className="mt-2 animate-in fade-in slide-in-from-top-1 duration-200">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Specify Industry Sector *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder=""
                    value={customIndustry}
                    onChange={(e) => setCustomIndustry(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] transition-all font-medium"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Company Entity Type
              </label>
              <select
                value={formData.companyType}
                onChange={(e) => {
                  setFormData({ ...formData, companyType: e.target.value });
                  if (e.target.value !== 'Other') {
                    setCustomCompanyType('');
                  }
                }}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] transition-all"
              >
                <option value="Private Limited">Private Limited (Pvt Ltd)</option>
                <option value="Public Limited">Public Limited</option>
                <option value="LLP">Limited Liability Partnership (LLP)</option>
                <option value="Partnership">Partnership Firm</option>
                <option value="Sole Proprietorship">Sole Proprietorship</option>
                <option value="Government / PSU">Government / PSU</option>
                <option value="Other">Other</option>
              </select>
              {formData.companyType === 'Other' && (
                <div className="mt-2 animate-in fade-in slide-in-from-top-1 duration-200">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Specify Entity Type *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder=""
                    value={customCompanyType}
                    onChange={(e) => setCustomCompanyType(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] transition-all font-medium"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                GST Number (Optional)
              </label>
              <input
                type="text"
                placeholder=""
                value={formData.gst}
                onChange={(e) => {
                  setFormData({ ...formData, gst: e.target.value.toUpperCase() });
                  if (fieldErrors.gst) setFieldErrors({ ...fieldErrors, gst: '' });
                }}
                className={`w-full bg-white border rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all font-mono uppercase ${
                  fieldErrors.gst
                    ? 'border-rose-500 ring-2 ring-rose-500/20'
                    : 'border-slate-300 focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]'
                }`}
              />
              {fieldErrors.gst && <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.gst}</p>}
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Account Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] transition-all font-bold"
              >
                <option value="ACTIVE">ACTIVE (Authorized to login)</option>
                <option value="INACTIVE">INACTIVE (Account locked)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Corporate Address
              </label>
              <textarea
                rows={2}
                placeholder=""
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] transition-all"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-bold text-slate-800 mb-1.5">
                Onboarding Remarks / Scope
              </label>
              <input
                type="text"
                placeholder=""
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] transition-all"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Assigned Modules */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <h2 className="text-base font-black uppercase tracking-wider text-slate-900">
              2. Module Subscriptions &amp; Entitlements
            </h2>
            <span className="text-xs font-bold text-[#0D9488] bg-[#0D9488]/10 px-2.5 py-1 rounded-lg">
              {formData.assignedModules.length} selected
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* CMS Card */}
            <div
              onClick={() => toggleModule('CMS')}
              className={`p-5 rounded-xl border-2 cursor-pointer transition-all ${
                formData.assignedModules.includes('CMS')
                  ? 'border-[#0D9488] bg-[#0D9488]/5 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-black text-slate-900 uppercase tracking-wider">CMS</span>
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center ${
                    formData.assignedModules.includes('CMS')
                      ? 'bg-[#0D9488] text-white'
                      : 'border border-slate-300'
                  }`}
                >
                  {formData.assignedModules.includes('CMS') && <Check className="w-3.5 h-3.5" />}
                </div>
              </div>
              <p className="text-sm font-bold text-slate-800">Client Management System</p>
              <p className="text-xs text-slate-600 mt-1 leading-normal">
                Client-specific workforce directory, clock-in tracking, leaves, tasks, and document vault.
              </p>
            </div>

            {/* HRM Card */}
            <div
              onClick={() => toggleModule('HRM')}
              className={`p-5 rounded-xl border-2 cursor-pointer transition-all ${
                formData.assignedModules.includes('HRM')
                  ? 'border-[#0D9488] bg-[#0D9488]/5 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-black text-slate-900 uppercase tracking-wider">HRM</span>
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center ${
                    formData.assignedModules.includes('HRM')
                      ? 'bg-[#0D9488] text-white'
                      : 'border border-slate-300'
                  }`}
                >
                  {formData.assignedModules.includes('HRM') && <Check className="w-3.5 h-3.5" />}
                </div>
              </div>
              <p className="text-sm font-bold text-slate-800">Enterprise Human Resources</p>
              <p className="text-xs text-slate-600 mt-1 leading-normal">
                Recruitment ATS, automated payroll, salary slips, performance reviews, and OKRs.
              </p>
            </div>
          </div>
        </div>

        {/* Section 3: Client Account & Credentials */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-black uppercase tracking-wider text-slate-900">
              3. Client Portal Account &amp; Security Credentials
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-bold text-slate-800">
                  Initial Password (Optional)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
                    let rand = '';
                    for (let i = 0; i < 6; i++) rand += chars[Math.floor(Math.random() * chars.length)];
                    const generated = `GI#${rand}`;
                    setFormData({ ...formData, customPassword: generated });
                    setShowPassword(true);
                    if (fieldErrors.customPassword) setFieldErrors({ ...fieldErrors, customPassword: '' });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0D9488]/10 hover:bg-[#0D9488]/20 text-[#0D9488] text-xs font-bold transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto Generate</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="client-initial-password"
                  autoComplete="new-password"
                  placeholder=""
                  value={formData.customPassword}
                  onChange={(e) => {
                    setFormData({ ...formData, customPassword: e.target.value });
                    if (fieldErrors.customPassword) setFieldErrors({ ...fieldErrors, customPassword: '' });
                  }}
                  className={`w-full bg-white border rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all font-mono ${
                    fieldErrors.customPassword
                      ? 'border-rose-500 ring-2 ring-rose-500/20'
                      : 'border-slate-300 focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.customPassword && (
                <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.customPassword}</p>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/50 flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <div className="text-[11px] text-blue-900 leading-relaxed">
                <strong>Sequential Client ID:</strong> System will automatically generate an immutable ID in the standard format <span className="font-mono font-bold">CLI-XXXXX</span> upon submission.
              </div>
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 text-sm font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <>
                <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                <span>Onboarding Client...</span>
              </>
            ) : (
              <>
                <span>Complete Onboarding & Create Client</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* ONE-TIME SECURE CREDENTIALS MODAL */}
      {createdCredentials && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5 animate-scaleUp">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-slate-900">Client Onboarded Successfully!</h3>
              <p className="text-xs text-slate-500">
                Client profile and login credentials have been provisioned in the database.
              </p>
            </div>

            {/* Credentials Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500">Client ID:</span>
                <span className="font-mono font-bold text-slate-900">{createdCredentials.clientId}</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500">Login ID / Email:</span>
                <span className="font-mono font-bold text-slate-900 select-all">{createdCredentials.email}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Initial Password:</span>
                <span className="font-mono font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded select-all">
                  {createdCredentials.password}
                </span>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 leading-relaxed">
              <strong>Notice:</strong> This password is shown only once and cannot be recovered in plaintext. Please copy and provide it securely to the client representative.
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleCopyCredentials}
                className="w-full py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Credentials Copied to Clipboard!' : 'Copy Full Credentials'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSuccess(createdCredentials.id)}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Open Client Profile & EMS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
