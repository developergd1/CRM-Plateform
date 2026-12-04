'use client';

import React, { useState, useEffect } from 'react';
import { HrmTenant } from '@/lib/hrmStore';
import {
  Building2,
  MapPin,
  Calendar,
  Layers,
  Plus,
  ShieldCheck,
  Globe,
  Clock,
  Briefcase,
  CheckCircle2,
  Pencil,
} from 'lucide-react';

const ALL_WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface HrmOrganizationViewProps {
  currentTenant: HrmTenant;
}

export const HrmOrganizationView: React.FC<HrmOrganizationViewProps> = ({ currentTenant }) => {
  const tenant = currentTenant || ({} as any);
  const [departments, setDepartments] = useState<any[]>(tenant.departments || []);
  const [designations, setDesignations] = useState<any[]>(tenant.designations || []);
  const [workDays, setWorkDays] = useState<string[]>(
    Array.isArray(tenant.workDays) && tenant.workDays.length > 0
      ? tenant.workDays
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
  );
  const [workingDaysPerMonth, setWorkingDaysPerMonth] = useState<number>(26);
  const [saving, setSaving] = useState(false);

  const [showDeptModal, setShowDeptModal] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptManager, setNewDeptManager] = useState('');

  const [showWorkDaysModal, setShowWorkDaysModal] = useState(false);
  const [draftWorkDays, setDraftWorkDays] = useState<string[]>(workDays);
  const [draftMonthlyDays, setDraftMonthlyDays] = useState<number>(26);

  const [showDesigModal, setShowDesigModal] = useState(false);
  const [newDesigTitle, setNewDesigTitle] = useState('');
  const [newDesigDept, setNewDesigDept] = useState('');
  const [newDesigLevel, setNewDesigLevel] = useState('Mid-Level');

  const fetchOrgUnits = async () => {
    try {
      const res = await fetch('/api/hrm/organizations?mode=units');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.departments)) setDepartments(data.departments);
        if (Array.isArray(data.designations)) setDesignations(data.designations);
        if (Array.isArray(data.workDays) && data.workDays.length > 0) setWorkDays(data.workDays);
        if (data.workingDaysPerMonth) setWorkingDaysPerMonth(data.workingDaysPerMonth);
      }
    } catch (err) {
      console.error('Failed to load org units:', err);
    }
  };

  useEffect(() => {
    fetchOrgUnits();
  }, [tenant.id]);

  const tenantName = tenant.name || 'Organization Architecture';
  const tenantSlug = tenant.slug || (tenantName ? tenantName.toLowerCase().replace(/\s+/g, '-') : 'org');
  const tenantIndustry = tenant.industry || 'Enterprise Organization';
  const tenantPlan = tenant.plan || 'Enterprise Suite';
  const tenantEmail = tenant.contactEmail || 'admin@growthindia.in';
  const tenantTimezone = tenant.timezone || 'Asia/Kolkata (IST)';
  const tenantCurrency = tenant.currency || 'INR (₹)';
  const locations: string[] = Array.isArray(tenant.locations) && tenant.locations.length > 0
    ? tenant.locations
    : ['Headquarters (Primary)', 'Regional Center'];

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim() || !newDeptCode.trim()) return;
    try {
      setSaving(true);
      const res = await fetch('/api/hrm/organizations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADD_DEPARTMENT',
          name: newDeptName.trim(),
          code: newDeptCode.trim().toUpperCase(),
          manager: newDeptManager.trim() || 'Unassigned',
        }),
      });
      if (res.ok) {
        setShowDeptModal(false);
        setNewDeptName('');
        setNewDeptCode('');
        setNewDeptManager('');
        await fetchOrgUnits();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWorkDays = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftWorkDays.length === 0) return;
    try {
      setSaving(true);
      const res = await fetch('/api/hrm/organizations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_WORK_DAYS',
          workDays: draftWorkDays,
          workingDaysPerMonth: draftMonthlyDays,
        }),
      });
      if (res.ok) {
        setWorkDays(draftWorkDays);
        setWorkingDaysPerMonth(draftMonthlyDays);
        setShowWorkDaysModal(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddDesignation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesigTitle.trim()) return;
    try {
      setSaving(true);
      const res = await fetch('/api/hrm/organizations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADD_DESIGNATION',
          title: newDesigTitle.trim(),
          department: newDesigDept.trim() || departments[0]?.name || 'General',
          level: newDesigLevel,
        }),
      });
      if (res.ok) {
        setShowDesigModal(false);
        setNewDesigTitle('');
        setNewDesigDept('');
        await fetchOrgUnits();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-black text-slate-900">Organization Architecture</h1>
          <span className="text-xs font-black uppercase px-2.5 py-0.5 rounded-full bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/20">
            {tenantSlug}
          </span>
        </div>

        <button
          onClick={() => setShowDeptModal(true)}
          className="px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold transition-all shadow-xs flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Department</span>
        </button>
      </div>

      {/* Organization Meta Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0D9488] text-white flex items-center justify-center font-black text-xl shadow-xs">
              {(tenantName || 'O').charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{tenantName}</h2>
              <p className="text-xs text-slate-500">{tenantIndustry}</p>
              <div className="flex items-center gap-3 mt-1 text-[11px] font-mono text-slate-400">
                <span>Plan: <strong className="text-orange-600">{tenantPlan}</strong></span>
                <span>•</span>
                <span>Contact: {tenantEmail}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
            <div className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>{tenantTimezone}</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <span>{tenantCurrency}</span>
            </div>
          </div>
        </div>

        {/* Operating Locations & Work Days */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6">
          <div>
            <h3 className="text-xs font-extrabold uppercase text-slate-400 mb-3 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Operating Locations & Hubs</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {locations.map((loc) => (
                <span
                  key={loc}
                  className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  {loc}
                </span>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-extrabold uppercase text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>Working Days &amp; Schedule ({workingDaysPerMonth} days/mo)</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDraftWorkDays(workDays);
                  setDraftMonthlyDays(workingDaysPerMonth);
                  setShowWorkDaysModal(true);
                }}
                className="text-xs font-bold text-[#0D9488] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit Schedule</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {workDays.map((day) => (
                <span
                  key={day}
                  className="px-2.5 py-0.5 rounded bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/20 text-xs font-bold"
                >
                  {day.slice(0, 3)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Departments Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-slate-900">Departments Directory</h3>
          </div>
          <span className="text-xs font-mono text-slate-400">{departments.length} departments</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-800">
            <thead className="bg-[#F0FDFA] border-b border-[#E2E8F0] text-xs uppercase font-bold text-slate-700">
              <tr>
                <th className="px-6 py-3.5">Department Name</th>
                <th className="px-6 py-3.5">Code</th>
                <th className="px-6 py-3.5">Reporting Manager</th>
                <th className="px-6 py-3.5">Staff Count</th>
                <th className="px-6 py-3.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {departments.map((dept) => (
                <tr key={dept.id} className="hover:bg-[#F0FDFA]/70 transition-colors">
                  <td className="px-6 py-3.5 font-bold text-slate-900">{dept.name}</td>
                  <td className="px-6 py-3.5 font-mono text-[#0D9488] font-bold">{dept.code}</td>
                  <td className="px-6 py-3.5 text-slate-700">{dept.manager}</td>
                  <td className="px-6 py-3.5 font-semibold text-slate-900">{dept.employees} active</td>
                  <td className="px-6 py-3.5 text-right">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0D9488] bg-[#0D9488]/10 px-2 py-0.5 rounded border border-[#0D9488]/20">
                      <CheckCircle2 className="w-3 h-3" /> Active
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Designations Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-slate-900">Designations &amp; Hierarchy</h3>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-slate-400">{designations.length} designations</span>
            <button
              type="button"
              onClick={() => setShowDesigModal(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#0D9488] hover:text-white text-slate-700 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Designation</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-800">
            <thead className="bg-[#F0FDFA] border-b border-[#E2E8F0] text-xs uppercase font-bold text-slate-700">
              <tr>
                <th className="px-6 py-3.5">Title</th>
                <th className="px-6 py-3.5">Department</th>
                <th className="px-6 py-3.5">Hierarchy Level</th>
                <th className="px-6 py-3.5">Staff Count</th>
                <th className="px-6 py-3.5 text-right">RBAC Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {designations.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-500">
                    No designations found yet. Add a designation or onboard staff.
                  </td>
                </tr>
              ) : designations.map((des) => (
                <tr key={des.id} className="hover:bg-[#F0FDFA]/70 transition-colors">
                  <td className="px-6 py-3.5 font-bold text-slate-900">{des.title}</td>
                  <td className="px-6 py-3.5 text-slate-700">{des.department}</td>
                  <td className="px-6 py-3.5 font-semibold text-[#0D9488]">{des.level}</td>
                  <td className="px-6 py-3.5 font-semibold text-slate-700">{des.staffCount ?? 0} active</td>
                  <td className="px-6 py-3.5 text-right font-mono text-xs text-slate-500">Assigned</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Department Modal */}
      {showDeptModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Create New Department</h3>
              <button
                onClick={() => setShowDeptModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddDept} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Department Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Quality Assurance"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:border-[#0D9488] focus:ring-1 focus:ring-[#0D9488]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. QA"
                    value={newDeptCode}
                    onChange={(e) => setNewDeptCode(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:border-[#0D9488] focus:ring-1 focus:ring-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Manager</label>
                  <input
                    type="text"
                    placeholder="e.g. Rahul Verma"
                    value={newDeptManager}
                    onChange={(e) => setNewDeptManager(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:border-[#0D9488] focus:ring-1 focus:ring-[#0D9488]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDeptModal(false)}
                  className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-xl shadow-xs cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Working Days Modal */}
      {showWorkDaysModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Edit Working Days &amp; Payroll Days</h3>
              <button onClick={() => setShowWorkDaysModal(false)} className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleSaveWorkDays} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">Weekly Working Days</label>
                <div className="flex flex-wrap gap-2">
                  {ALL_WEEK_DAYS.map((day) => {
                    const active = draftWorkDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? draftWorkDays.filter((d) => d !== day)
                            : [...draftWorkDays, day];
                          setDraftWorkDays(next);
                          setDraftMonthlyDays(next.length >= 6 ? 26 : 22);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0D9488] text-white border-[#0D9488]'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {day.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Standard Working Days / Month (for Payroll LOP)</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={draftMonthlyDays}
                  onChange={(e) => setDraftMonthlyDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl focus:outline-hidden focus:border-[#0D9488]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowWorkDaysModal(false)} className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-bold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-xl cursor-pointer">
                  {saving ? 'Saving...' : 'Save Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Designation Modal */}
      {showDesigModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Add Designation &amp; Hierarchy Level</h3>
              <button onClick={() => setShowDesigModal(false)} className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleAddDesignation} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Designation Title *</label>
                <input
                  type="text"
                  required
                  placeholder="Enter designation title"
                  value={newDesigTitle}
                  onChange={(e) => setNewDesigTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:border-[#0D9488]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    placeholder="Enter department"
                    value={newDesigDept}
                    onChange={(e) => setNewDesigDept(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Hierarchy Level</label>
                  <select
                    value={newDesigLevel}
                    onChange={(e) => setNewDesigLevel(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl focus:outline-hidden focus:border-[#0D9488]"
                  >
                    <option value="Executive">Executive</option>
                    <option value="Senior">Senior</option>
                    <option value="Mid-Level">Mid-Level</option>
                    <option value="Associate">Associate</option>
                    <option value="Intern">Intern</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowDesigModal(false)} className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-bold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-xl cursor-pointer">
                  {saving ? 'Saving...' : 'Save Designation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
