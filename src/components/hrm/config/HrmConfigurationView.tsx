'use client';

import React, { useState, useEffect } from 'react';
import { HrmTenant } from '@/lib/hrmStore';
import {
  Sliders,
  ShieldCheck,
  Clock,
  Target,
  CheckCircle2,
  Save,
  RotateCcw,
  Plus,
  Calendar,
  AlertCircle,
  HelpCircle,
  Percent,
  Check,
  Building,
} from 'lucide-react';

type ConfigTab = 'payroll' | 'statutory' | 'workpay' | 'pms' | 'approvals';

interface HrmConfigurationViewProps {
  currentTenant: HrmTenant;
  urlTab?: ConfigTab;
  onTabChange?: (tab: ConfigTab) => void;
}

export const HrmConfigurationView: React.FC<HrmConfigurationViewProps> = ({
  currentTenant,
  urlTab,
  onTabChange,
}) => {
  const [localTab, setLocalTab] = useState<ConfigTab>(urlTab || 'payroll');
  const activeTab: ConfigTab = urlTab || localTab;
  const setActiveTab = (tab: ConfigTab) => {
    setLocalTab(tab);
    if (onTabChange) onTabChange(tab);
  };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Configuration Form State
  const [config, setConfig] = useState({
    workingDaysPerMonth: 26,
    lopPolicy: 'WORKING_DAYS' as 'WORKING_DAYS' | 'CALENDAR_DAYS' | 'PAYABLE_DAYS',
    payCycle: 'MONTHLY',
    overtimeRatePerHour: 200,
    overtimeMultiplier: 1.5,
    overtimeRequiresApproval: true,
    pmsReviewFrequency: 'QUARTERLY',
    pmsRatingScale: 5,
    requireHrApprovalForLeave: true,
    requireAdminSignoffForPayroll: true,
  });

  // Statutory Rules State
  const [statutoryRules, setStatutoryRules] = useState<any[]>([]);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    ruleType: 'PF' as 'PF' | 'ESI' | 'TDS' | 'PT',
    country: 'India',
    state: 'Maharashtra',
    employeeRate: 12,
    employerRate: 12,
    ceilingAmount: 15000,
    thresholdAmount: 0,
    effectiveFrom: new Date().toISOString().split('T')[0],
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const fetchConfigData = async () => {
    try {
      setLoading(true);
      const [configRes, rulesRes] = await Promise.all([
        fetch('/api/hrm/config'),
        fetch('/api/hrm/compliance/rules'),
      ]);

      if (configRes.ok) {
        const cData = await configRes.json();
        if (cData.config) {
          setConfig({
            workingDaysPerMonth: cData.config.workingDaysPerMonth ?? 26,
            lopPolicy: cData.config.lopPolicy ?? 'WORKING_DAYS',
            payCycle: cData.config.payCycle ?? 'MONTHLY',
            overtimeRatePerHour: cData.config.overtimeRatePerHour ?? 200,
            overtimeMultiplier: cData.config.overtimeMultiplier ?? 1.5,
            overtimeRequiresApproval: cData.config.overtimeRequiresApproval ?? true,
            pmsReviewFrequency: cData.config.pmsReviewFrequency ?? 'QUARTERLY',
            pmsRatingScale: cData.config.pmsRatingScale ?? 5,
            requireHrApprovalForLeave: cData.config.requireHrApprovalForLeave ?? true,
            requireAdminSignoffForPayroll: cData.config.requireAdminSignoffForPayroll ?? true,
          });
        }
      }

      if (rulesRes.ok) {
        const rData = await rulesRes.json();
        setStatutoryRules(rData.rules || []);
      }
    } catch (err) {
      console.error('Failed to load configuration:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigData();
  }, [currentTenant]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await fetch('/api/hrm/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });

      if (res.ok) {
        showToast('HRM policy configuration saved and active for subsequent payroll calculations.');
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to save configuration');
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateStatutoryRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/hrm/compliance/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...ruleForm,
          employeeRate: Number(ruleForm.employeeRate),
          employerRate: Number(ruleForm.employerRate),
          ceiling: ruleForm.ceilingAmount ? Number(ruleForm.ceilingAmount) : null,
          threshold: ruleForm.thresholdAmount ? Number(ruleForm.thresholdAmount) : null,
        }),
      });

      if (res.ok) {
        showToast('New versioned statutory rule added.');
        setShowRuleModal(false);
        await fetchConfigData();
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to save rule');
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to save rule');
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-600 text-white shadow-xl text-sm font-bold animate-slideDown">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl px-6 py-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">HRM &amp; Payroll Configuration</h1>
          <span className="px-2.5 py-1 rounded-lg text-xs font-black uppercase bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/20">
            Deterministic Governance
          </span>
        </div>

        <button
          onClick={handleSaveConfig}
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold transition-all shadow-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving Policies...' : 'Save Configuration'}</span>
        </button>
      </div>

      {/* Configuration Tabs matching Section 35 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 bg-white p-2 rounded-2xl border border-[#E2E8F0] shadow-xs">
        {[
          { id: 'payroll', label: 'Payroll Rules & LOP', icon: Sliders },
          { id: 'statutory', label: 'Statutory Rules Engine', icon: ShieldCheck, badge: statutoryRules.length },
          { id: 'workpay', label: 'Work & Overtime', icon: Clock },
          { id: 'pms', label: 'PMS / Goal Policies', icon: Target },
          { id: 'approvals', label: 'Approval Settings', icon: CheckCircle2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as ConfigTab)}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#0D9488] text-white shadow-xs'
                  : 'text-slate-700 hover:text-[#0D9488] hover:bg-[#F0FDFA]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#0D9488]/10 text-[#0D9488]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PAYROLL RULES & LOP */}
      {activeTab === 'payroll' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs w-full space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Configurable LOP &amp; Pay Cycle Engine</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm">
            <div>
              <label className="block font-bold text-slate-800 mb-1.5">LOP Calculation Policy *</label>
              <select
                value={config.lopPolicy}
                onChange={(e: any) => setConfig({ ...config, lopPolicy: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-slate-900 font-semibold focus:outline-hidden focus:border-[#0D9488]"
              >
                <option value="WORKING_DAYS">Working Days (Base Salary / 26 Working Days)</option>
                <option value="CALENDAR_DAYS">Calendar Days (Base Salary / Total Days in Month [28-31])</option>
                <option value="PAYABLE_DAYS">Payable Days (Base Salary / Scheduled Payable Days)</option>
              </select>
              <p className="text-xs text-slate-500 mt-1.5">
                Formula: LOP = (Applicable Base / Policy Days) × Unpaid Days
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Standard Working Days Per Month</label>
              <input
                type="number"
                min="20"
                max="31"
                value={config.workingDaysPerMonth}
                onChange={(e) => setConfig({ ...config, workingDaysPerMonth: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-hidden focus:border-[#0D9488]"
              />
              <p className="text-xs text-slate-500 mt-1.5">Used when policy is set to Working Days (default 26)</p>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Pay Cycle Frequency</label>
              <select
                value={config.payCycle}
                onChange={(e) => setConfig({ ...config, payCycle: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-slate-900 font-semibold focus:outline-hidden focus:border-[#0D9488]"
              >
                <option value="MONTHLY">Monthly (1st to end of month)</option>
                <option value="BI_WEEKLY">Bi-Weekly (Every 14 days)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STATUTORY RULES ENGINE (PF, ESI, TDS, PT) */}
      {activeTab === 'statutory' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white px-6 py-4 rounded-2xl border border-[#E2E8F0] shadow-xs">
            <h3 className="text-base font-bold text-slate-900">Versioned Statutory Rule Engine</h3>

            <button
              onClick={() => setShowRuleModal(true)}
              className="px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Versioned Statutory Rule</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {statutoryRules.map((rule) => (
              <div
                key={rule.id}
                className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs space-y-3 flex flex-col justify-between hover:border-[#0D9488] transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase px-2.5 py-0.5 rounded-md bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/20">
                      {rule.ruleType}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                        rule.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {rule.isActive ? 'ACTIVE' : 'HISTORICAL'}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-bold text-slate-900">
                      {rule.ruleType === 'PF' && 'Employees Provident Fund (EPF)'}
                      {rule.ruleType === 'ESI' && 'Employee State Insurance (ESIC)'}
                      {rule.ruleType === 'TDS' && 'Tax Deducted at Source (TDS)'}
                      {rule.ruleType === 'PT' && `Professional Tax (${rule.state || 'State'})`}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {rule.state ? `${rule.state}, ` : ''}{rule.country || 'India'}
                    </p>
                  </div>

                  <div className="space-y-2 pt-2.5 border-t border-slate-100 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Employee Deduction</span>
                      <strong className="text-slate-900 font-mono">{rule.employeeRate}%</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Employer Contribution</span>
                      <strong className="text-slate-900 font-mono">{rule.employerRate}%</strong>
                    </div>
                    {rule.ceilingAmount && (
                      <div className="flex justify-between">
                        <span className="text-slate-600">Ceiling Limit</span>
                        <strong className="text-slate-900 font-mono">₹{rule.ceilingAmount.toLocaleString('en-IN')}</strong>
                      </div>
                    )}
                    {rule.thresholdAmount && (
                      <div className="flex justify-between">
                        <span className="text-slate-600">Threshold Wage</span>
                        <strong className="text-slate-900 font-mono">₹{rule.thresholdAmount.toLocaleString('en-IN')}</strong>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 font-mono flex items-center justify-between">
                  <span>From: {new Date(rule.effectiveFrom).toLocaleDateString()}</span>
                  <span>{rule.effectiveTo ? `To: ${new Date(rule.effectiveTo).toLocaleDateString()}` : 'Indefinite'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: WORK & OVERTIME POLICIES */}
      {activeTab === 'workpay' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs w-full space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Work Hours &amp; Overtime Policies</h3>
          </div>

          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block font-bold text-slate-800 mb-1.5">Standard Hourly Overtime Rate (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={config.overtimeRatePerHour}
                  onChange={(e) => setConfig({ ...config, overtimeRatePerHour: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-hidden focus:border-[#0D9488]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1.5">Overtime Multiplier (e.g. 1.5x)</label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="3"
                  value={config.overtimeMultiplier}
                  onChange={(e) => setConfig({ ...config, overtimeMultiplier: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-hidden focus:border-[#0D9488]"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4">
              <div>
                <strong className="text-slate-900 text-sm block">Require Manager Overtime Approval</strong>
                <p className="text-xs text-slate-600 mt-0.5">
                  When enabled, unapproved overtime hours are flagged in payroll exceptions and excluded from calculation.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.overtimeRequiresApproval}
                onChange={(e) => setConfig({ ...config, overtimeRequiresApproval: e.target.checked })}
                className="w-5 h-5 accent-[#0D9488] cursor-pointer shrink-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PMS / GOAL POLICIES */}
      {activeTab === 'pms' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs w-full space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Performance Management System (PMS) Policies</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Review Frequency</label>
              <select
                value={config.pmsReviewFrequency}
                onChange={(e) => setConfig({ ...config, pmsReviewFrequency: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-slate-900 font-semibold focus:outline-hidden focus:border-[#0D9488]"
              >
                <option value="QUARTERLY">Quarterly (Q1, Q2, Q3, Q4)</option>
                <option value="BI_ANNUAL">Bi-Annual (Every 6 Months)</option>
                <option value="ANNUAL">Annual (FY End Calibration)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Rating Calibration Scale</label>
              <select
                value={config.pmsRatingScale}
                onChange={(e) => setConfig({ ...config, pmsRatingScale: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white text-slate-900 font-semibold focus:outline-hidden focus:border-[#0D9488]"
              >
                <option value={5}>5-Star Scale (1.0 to 5.0)</option>
                <option value={10}>10-Point Scale (1.0 to 10.0)</option>
              </select>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/60 text-sm text-amber-900 space-y-1">
            <strong className="block font-bold">Important Business Constraint:</strong>
            <p className="text-xs text-amber-800 leading-relaxed">
              In adherence to Section 31 &amp; 32: Performance score must NEVER automatically change employee salary. Only an explicitly approved appraisal decision can trigger payroll adjustments or salary revisions.
            </p>
          </div>
        </div>
      )}

      {/* TAB 5: APPROVAL SETTINGS & GATES */}
      {activeTab === 'approvals' && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs w-full space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Governance &amp; Approval Sign-off Gates</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4">
              <div>
                <strong className="text-slate-900 text-sm block">Require HR Approval For Leave Applications</strong>
                <p className="text-xs text-slate-600 mt-1">
                  Approved leaves update leave balance ledgers and unpaid leaves flow automatically into LOP deduction.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.requireHrApprovalForLeave}
                onChange={(e) => setConfig({ ...config, requireHrApprovalForLeave: e.target.checked })}
                className="w-5 h-5 accent-[#0D9488] cursor-pointer shrink-0"
              />
            </div>

            <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4">
              <div>
                <strong className="text-slate-900 text-sm block">Require Admin Sign-off for Payroll Finalization</strong>
                <p className="text-xs text-slate-600 mt-1">
                  Finalization permanently locks the payroll period. Blocking exceptions prevent finalization until resolved.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.requireAdminSignoffForPayroll}
                onChange={(e) => setConfig({ ...config, requireAdminSignoffForPayroll: e.target.checked })}
                className="w-5 h-5 accent-[#0D9488] cursor-pointer shrink-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD STATUTORY RULE */}
      {showRuleModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Add Versioned Statutory Rule</h3>
              <button onClick={() => setShowRuleModal(false)} className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer text-base">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateStatutoryRule} className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rule Type *</label>
                  <select
                    value={ruleForm.ruleType}
                    onChange={(e: any) => setRuleForm({ ...ruleForm, ruleType: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white cursor-pointer"
                  >
                    <option value="PF">EPF (Provident Fund)</option>
                    <option value="ESI">ESIC (Employee State Insurance)</option>
                    <option value="TDS">TDS (Tax Deducted at Source)</option>
                    <option value="PT">PT (Professional Tax)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State (if PT)</label>
                  <input
                    type="text"
                    value={ruleForm.state}
                    onChange={(e) => setRuleForm({ ...ruleForm, state: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Employee Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={ruleForm.employeeRate}
                    onChange={(e) => setRuleForm({ ...ruleForm, employeeRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Employer Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={ruleForm.employerRate}
                    onChange={(e) => setRuleForm({ ...ruleForm, employerRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ceiling Amount (₹)</label>
                  <input
                    type="number"
                    value={ruleForm.ceilingAmount}
                    onChange={(e) => setRuleForm({ ...ruleForm, ceilingAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Threshold Amount (₹)</label>
                  <input
                    type="number"
                    value={ruleForm.thresholdAmount}
                    onChange={(e) => setRuleForm({ ...ruleForm, thresholdAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Effective From Date</label>
                <input
                  type="date"
                  value={ruleForm.effectiveFrom}
                  onChange={(e) => setRuleForm({ ...ruleForm, effectiveFrom: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRuleModal(false)}
                  className="px-3 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-bold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-xl shadow-xs cursor-pointer"
                >
                  Save Statutory Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
