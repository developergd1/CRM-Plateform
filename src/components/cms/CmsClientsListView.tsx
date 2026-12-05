'use client';

import React, { useState, useEffect } from 'react';
import { useUrlQuerySync } from '@/hooks/useUrlQueryState';
import {
  Building2,
  Search,
  Plus,
  Phone,
  Mail,
  Filter,
  RefreshCw,
  Eye,
  Edit,
  CheckCircle,
  XCircle,
  Ban,
  ShieldCheck,
  Layers,
  ArrowUpRight,
  MoreVertical,
  Activity,
  Check,
} from 'lucide-react';

interface ClientItem {
  id: string;
  clientId: string;
  companyName: string;
  contactPerson: string;
  mobile: string;
  email: string | null;
  industry: string | null;
  companyType?: string | null;
  gstNumber?: string | null;
  status: string;
  dateAdded: string;
  assignedModules?: string[];
  subscriptionPlan?: string;
  maxEmployees?: number;
  _count?: {
    employees: number;
  };
}

interface CmsClientsListViewProps {
  onSelectClient: (clientId: string, initialTab?: string) => void;
  onNavigateToOnboarding: () => void;
}

export const CmsClientsListView: React.FC<CmsClientsListViewProps> = ({
  onSelectClient,
  onNavigateToOnboarding,
}) => {
  const { getParam, setParams } = useUrlQuerySync();
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearchState] = useState(() => getParam('search', ''));
  const [statusFilter, setStatusFilterState] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>(() => {
    const s = getParam('status', 'ALL').toUpperCase();
    return s === 'ACTIVE' || s === 'INACTIVE' ? s : 'ALL';
  });
  const [industryFilter, setIndustryFilterState] = useState<string>(() => getParam('industry', 'ALL') || 'ALL');

  const setSearch = (val: string) => {
    setSearchState(val);
    setParams({ search: val });
  };
  const setStatusFilter = (val: 'ALL' | 'ACTIVE' | 'INACTIVE') => {
    setStatusFilterState(val);
    setParams({ status: val });
  };
  const setIndustryFilter = (val: string) => {
    setIndustryFilterState(val);
    setParams({ industry: val });
  };
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [blockTarget, setBlockTarget] = useState<ClientItem | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [blockStep, setBlockStep] = useState<1 | 2>(1);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchClients = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/clients');
      if (!res.ok) throw new Error('Failed to fetch clients');
      const data = await res.json();
      setClients(data.clients || []);
    } catch (err: any) {
      console.error('Error fetching clients:', err);
      showToast(err.message || 'Error loading client directory', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const openBlockModal = (client: ClientItem) => {
    setBlockTarget(client);
    setBlockReason('');
    setBlockStep(1);
  };

  const handleConfirmBlockToggle = async () => {
    if (!blockTarget) return;
    const isCurrentlyActive = blockTarget.status === 'ACTIVE';
    const newStatus = isCurrentlyActive ? 'INACTIVE' : 'ACTIVE';

    try {
      setActionLoadingId(blockTarget.id);
      const res = await fetch(`/api/clients/${blockTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus,
          ...(blockReason.trim() ? { remarks: blockReason.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update client status');

      showToast(
        isCurrentlyActive
          ? `Client ${blockTarget.clientId} (${blockTarget.companyName}) has been BLOCKED.`
          : `Client ${blockTarget.clientId} (${blockTarget.companyName}) has been UNBLOCKED.`
      );
      setClients((prev) =>
        prev.map((c) => (c.id === blockTarget.id ? { ...c, status: newStatus } : c))
      );
      setBlockTarget(null);
      setBlockReason('');
      setBlockStep(1);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Quick edit modal submission
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;

    try {
      setActionLoadingId(editingClient.id);
      const res = await fetch(`/api/clients/${editingClient.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: editingClient.companyName,
          contactPerson: editingClient.contactPerson,
          mobile: editingClient.mobile,
          email: editingClient.email,
          industry: editingClient.industry,
          companyType: editingClient.companyType,
          assignedModules: editingClient.assignedModules,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update client');

      showToast(`Client ${editingClient.clientId} updated successfully!`);
      setClients((prev) =>
        prev.map((c) => (c.id === editingClient.id ? { ...c, ...editingClient } : c))
      );
      setEditingClient(null);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const industries = Array.from(new Set(clients.map((c) => c.industry).filter(Boolean)));

  const filtered = clients.filter((c) => {
    // Status filter
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    // Industry filter
    if (industryFilter !== 'ALL' && c.industry !== industryFilter) return false;

    // Search query matching: Client ID, Company Name, Contact Person, Mobile, Email
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchesId = c.clientId?.toLowerCase().includes(q);
      const matchesName = c.companyName?.toLowerCase().includes(q);
      const matchesContact = c.contactPerson?.toLowerCase().includes(q);
      const matchesMobile = c.mobile?.toLowerCase().includes(q);
      const matchesEmail = c.email?.toLowerCase().includes(q);
      return matchesId || matchesName || matchesContact || matchesMobile || matchesEmail;
    }

    return true;
  });

  const activeCount = clients.filter((c) => c.status === 'ACTIVE').length;
  const inactiveCount = clients.filter((c) => c.status === 'INACTIVE').length;

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between shadow-md transition-all ${
            toastMsg.type === 'success'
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

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white px-6 py-4 rounded-2xl border border-slate-200 shadow-xs">
        <h1 className="text-xl font-black text-slate-900 tracking-tight">
          Clients &amp; Organizations Directory
        </h1>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={fetchClients}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold rounded-xl border border-slate-200 transition-all cursor-pointer"
            title="Refresh directory"
          >
            <RefreshCw className={`w-4 h-4 text-slate-600 ${loading ? 'animate-spin text-[#0D9488]' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={onNavigateToOnboarding}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Onboard New Client</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by Client ID, Company Name, Contact Person, Mobile, or Email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/10 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none transition-all"
            />
          </div>

          {/* Status Filter Pills */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              All ({clients.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'ACTIVE'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('INACTIVE')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'INACTIVE'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Inactive ({inactiveCount})
            </button>
          </div>

          {/* Industry Filter */}
          {industries.length > 0 && (
            <select
              value={industryFilter}
              onChange={(e) => setIndustryFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:bg-white focus:border-[#0D9488] focus:outline-none"
            >
              <option value="ALL">All Industries</option>
              {industries.map((ind) => (
                <option key={ind as string} value={ind as string}>
                  {ind}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Clients Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                <th className="py-3.5 px-4">Client ID</th>
                <th className="py-3.5 px-4">Company Name</th>
                <th className="py-3.5 px-4">Contact Person</th>
                <th className="py-3.5 px-4">Mobile & Email</th>
                <th className="py-3.5 px-4">Industry</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Assigned Modules</th>
                <th className="py-3.5 px-4">Date Added</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading && clients.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#0D9488] animate-spin" />
                      <span>Loading organizations...</span>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No clients matching your search criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((client) => {
                  const rawModules = Array.isArray(client.assignedModules) && client.assignedModules.length > 0
                    ? client.assignedModules
                    : ['CMS'];
                  const modules = Array.from(
                    new Set(
                      rawModules
                        .map((m) => (m.toUpperCase() === 'EMS' ? 'CMS' : m.toUpperCase()))
                        .filter((m) => ['CMS', 'HRM'].includes(m))
                    )
                  );
                  const displayModules = modules.length > 0 ? modules : ['CMS'];

                  return (
                    <tr
                      key={client.id}
                      onClick={() => onSelectClient(client.id, 'profile')}
                      className="interactive-row-hover hover:bg-teal-50/30 transition cursor-pointer"
                    >
                      {/* Client ID */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-md">
                          {client.clientId}
                        </span>
                      </td>

                      {/* Company Name */}
                      <td className="py-4 px-4">
                        <div className="title-interactive-hover font-bold text-sm text-slate-900">
                          {client.companyName}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-600 mt-1">
                          <span>{client.companyType || 'Private Limited'}</span>
                          <span>•</span>
                          <span className="font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                            {client._count?.employees || 0} / {client.maxEmployees || 100} Staff
                          </span>
                        </div>
                      </td>

                      {/* Contact Person */}
                      <td className="py-4 px-4 text-sm text-slate-800 font-semibold">
                        {client.contactPerson}
                      </td>

                      {/* Contact Details */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-800">
                          <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>{client.mobile}</span>
                        </div>
                        {client.email && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1 truncate max-w-[200px]">
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{client.email}</span>
                          </div>
                        )}
                      </td>

                      {/* Industry */}
                      <td className="py-4 px-4 text-xs font-medium text-slate-700">
                        {client.industry || 'General Services'}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                            client.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              client.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          <span>{client.status}</span>
                        </span>
                      </td>

                      {/* Assigned Modules */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {displayModules.map((m) => (
                            <span
                              key={m}
                              className={`text-xs font-extrabold uppercase px-2 py-0.5 rounded-md border ${
                                m === 'HRM'
                                  ? 'bg-purple-50 text-purple-800 border-purple-200'
                                  : 'bg-teal-50 text-teal-800 border-teal-200'
                              }`}
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Date Added */}
                      <td className="py-4 px-4 text-slate-600 text-xs whitespace-nowrap font-mono">
                        {client.dateAdded ? new Date(client.dateAdded).toLocaleDateString('en-IN') : 'N/A'}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectClient(client.id, 'ems')}
                            className="px-3 py-1.5 text-xs font-bold bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1"
                            title="Open Client-Specific EMS"
                          >
                            <span>Open EMS</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setEditingClient({ ...client, assignedModules: displayModules })}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit Client"
                          >
                            <Edit className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openBlockModal(client)}
                            disabled={actionLoadingId === client.id}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1 border ${
                              client.status === 'ACTIVE'
                                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                            title={client.status === 'ACTIVE' ? 'Block Client Organization' : 'Unblock Client Organization'}
                          >
                            {client.status === 'ACTIVE' ? (
                              <>
                                <Ban className="w-3.5 h-3.5" />
                                <span>Block</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Unblock</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* QUICK EDIT CLIENT MODAL */}
      {editingClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                Edit Client: {editingClient.clientId}
              </h3>
              <button
                type="button"
                onClick={() => setEditingClient(null)}
                className="text-slate-400 hover:text-slate-700 text-lg leading-none"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Company Name</label>
                <input
                  type="text"
                  required
                  value={editingClient.companyName}
                  onChange={(e) => setEditingClient({ ...editingClient, companyName: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    required
                    value={editingClient.contactPerson}
                    onChange={(e) => setEditingClient({ ...editingClient, contactPerson: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mobile</label>
                  <input
                    type="tel"
                    required
                    value={editingClient.mobile}
                    onChange={(e) => setEditingClient({ ...editingClient, mobile: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  value={editingClient.email || ''}
                  onChange={(e) => setEditingClient({ ...editingClient, email: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                />
              </div>

              {/* Module Toggles */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Assigned Modules (CMS & HRM only)</label>
                <div className="grid grid-cols-2 gap-2">
                  {['CMS', 'HRM'].map((mod) => {
                    const currentClean = Array.from(
                      new Set(
                        (editingClient.assignedModules || ['CMS'])
                          .map((m) => (m.toUpperCase() === 'EMS' ? 'CMS' : m.toUpperCase()))
                          .filter((m) => ['CMS', 'HRM'].includes(m))
                      )
                    );
                    const isChecked = currentClean.includes(mod);
                    return (
                      <div
                        key={mod}
                        onClick={() => {
                          const next = isChecked
                            ? currentClean.filter((m) => m !== mod)
                            : [...currentClean, mod];
                          if (next.length > 0) {
                            setEditingClient({ ...editingClient, assignedModules: next });
                          }
                        }}
                        className={`p-2.5 rounded-xl border text-center cursor-pointer font-bold text-xs select-none transition-all ${
                          isChecked
                            ? 'bg-[#0D9488]/10 border-[#0D9488] text-[#0D9488]'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        {mod}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  className="px-4 py-2 text-slate-600 font-bold hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoadingId === editingClient.id}
                  className="px-5 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {actionLoadingId === editingClient.id ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2-Step Block / Unblock Confirmation Modal */}
      {blockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    blockTarget.status === 'ACTIVE'
                      ? 'bg-rose-50 text-rose-600 border border-rose-200'
                      : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                  }`}
                >
                  {blockTarget.status === 'ACTIVE' ? <Ban className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {blockTarget.status === 'ACTIVE' ? 'Block Client Access' : 'Unblock Client Access'}
                  </h3>
                  <p className="text-xs font-mono text-slate-500">
                    Step {blockStep} of 2 • {blockTarget.clientId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBlockTarget(null)}
                className="text-slate-400 hover:text-slate-700 font-bold text-lg cursor-pointer"
              >
                ×
              </button>
            </div>

            {blockStep === 1 ? (
              <div className="space-y-4">
                <div
                  className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                    blockTarget.status === 'ACTIVE'
                      ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  }`}
                >
                  {blockTarget.status === 'ACTIVE' ? (
                    <>
                      Blocking <strong>{blockTarget.companyName}</strong> will immediately suspend their Client Portal login and revoke active sessions.
                    </>
                  ) : (
                    <>
                      Unblocking <strong>{blockTarget.companyName}</strong> will restore their Client Portal access and reactivate their account.
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Reason / Governance Note {blockTarget.status === 'ACTIVE' ? '*' : '(Optional)'}
                  </label>
                  <textarea
                    rows={2}
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder={
                      blockTarget.status === 'ACTIVE'
                        ? 'Enter reason for blocking this client...'
                        : 'Enter note for reactivating this client...'
                    }
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBlockTarget(null)}
                    className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={blockTarget.status === 'ACTIVE' && !blockReason.trim()}
                    onClick={() => setBlockStep(2)}
                    className={`px-5 py-2 text-sm font-bold text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 ${
                      blockTarget.status === 'ACTIVE'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    Continue to Confirm
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-sm">
                  <div className="font-bold text-slate-900">{blockTarget.companyName}</div>
                  <div className="text-xs font-mono text-slate-600">{blockTarget.clientId}</div>
                  {blockReason.trim() && (
                    <div className="text-xs text-slate-700 pt-1 border-t border-slate-200 mt-2">
                      <strong>Reason:</strong> {blockReason.trim()}
                    </div>
                  )}
                </div>

                <p className="text-xs font-semibold text-slate-600">
                  Please confirm this action. You can reverse it later from the directory.
                </p>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBlockStep(1)}
                    className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={actionLoadingId === blockTarget.id}
                    onClick={handleConfirmBlockToggle}
                    className={`px-5 py-2 text-sm font-bold text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 ${
                      blockTarget.status === 'ACTIVE'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {actionLoadingId === blockTarget.id
                      ? 'Updating...'
                      : blockTarget.status === 'ACTIVE'
                      ? 'Confirm Block'
                      : 'Confirm Unblock'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
