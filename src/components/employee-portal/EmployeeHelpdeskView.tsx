'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  LifeBuoy,
  Plus,
  Send,
  CheckCircle2,
  Clock,
  AlertCircle,
  MessageSquare,
  FileText,
  ShieldCheck,
  RefreshCw,
  Search,
  Filter,
  X,
} from 'lucide-react';

export const EmployeeHelpdeskView: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'requests' | 'tickets'>('requests');
  const [tickets, setTickets] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [requestTypes, setRequestTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showReqModal, setShowReqModal] = useState(false);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [alertMsg, setAlertMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form states
  const [reqType, setReqType] = useState('PROFILE_UPDATE');
  const [reqSubject, setReqSubject] = useState('');
  const [reqDescription, setReqDescription] = useState('');

  const [ticketCategory, setTicketCategory] = useState('LEAVE_ATTENDANCE');
  const [ticketPriority, setTicketPriority] = useState('MEDIUM');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [reqRes, tktRes] = await Promise.all([
        fetch('/api/hrm/requests'),
        fetch('/api/hrm/helpdesk'),
      ]);
      if (reqRes.ok) {
        const reqJson = await reqRes.json();
        setRequests(reqJson.requests || []);
        const typesList = reqJson.types || [];
        setRequestTypes(typesList);
        if (typesList.length > 0 && !typesList.some((t: any) => t.id === reqType)) {
          setReqType(typesList[0].id);
        }
      }
      if (tktRes.ok) {
        const tktJson = await tktRes.json();
        setTickets(tktJson.tickets || []);
      }
    } catch (e) {
      console.error('Error fetching HR requests:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqSubject || !reqDescription) return;

    try {
      const res = await fetch('/api/hrm/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CREATE',
          requestTypeId: reqType,
          requestType: reqType,
          title: reqSubject.trim(),
          subject: reqSubject.trim(),
          description: reqDescription.trim(),
          employeeId: user?.employeeId,
          employeeName: user?.fullName,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setAlertMsg({ type: 'success', text: 'HR formal request submitted successfully.' });
        setShowReqModal(false);
        setReqSubject('');
        setReqDescription('');
        fetchData();
      } else {
        setAlertMsg({ type: 'error', text: data.error || 'Failed to submit request.' });
      }
    } catch (e) {
      setAlertMsg({ type: 'error', text: 'Network error submitting request.' });
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject || !ticketDescription) return;

    try {
      const res = await fetch('/api/hrm/helpdesk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: ticketSubject.trim(),
          category: ticketCategory,
          priority: ticketPriority,
          description: ticketDescription.trim(),
          employeeId: user?.employeeId,
          employeeName: user?.fullName,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setAlertMsg({ type: 'success', text: 'Helpdesk support ticket created successfully.' });
        setShowTicketModal(false);
        setTicketSubject('');
        setTicketDescription('');
        fetchData();
      } else {
        setAlertMsg({ type: 'error', text: data.error || 'Failed to create ticket.' });
      }
    } catch (e) {
      setAlertMsg({ type: 'error', text: 'Network error creating ticket.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <h2 className="text-2xl font-black text-slate-900">HR Requests &amp; Helpdesk Support</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'requests'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Formal HR Requests ({requests.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'tickets'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Helpdesk Tickets ({tickets.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all shadow-sm cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-growth-teal' : 'text-slate-500'}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => setShowTicketModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-bold transition-all cursor-pointer"
          >
            <LifeBuoy className="w-4 h-4" />
            <span>Raise Support Ticket</span>
          </button>
          <button
            onClick={() => setShowReqModal(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-bold shadow-md shadow-teal-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New HR Request</span>
          </button>
        </div>
      </div>

      {alertMsg && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border flex items-center justify-between animate-in fade-in ${
            alertMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <span>{alertMsg.text}</span>
          <button onClick={() => setAlertMsg(null)} className="text-xs font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Formal HR Requests or Helpdesk Tickets List Container */}
      {activeTab === 'tickets' ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
          {loading ? (
            <div className="py-16 text-center text-slate-400 flex flex-col items-center gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-growth-teal" />
              <span className="text-xs font-bold">Loading support tickets...</span>
            </div>
          ) : tickets.length === 0 ? (
            <div className="py-16 text-center text-slate-400 space-y-2">
              <LifeBuoy className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="font-bold text-slate-700 text-sm">No Helpdesk Tickets</h4>
              <p className="text-xs text-slate-500">
                Need IT assets, payroll clarification, or workplace support? Click &quot;Raise Support Ticket&quot;.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {tickets.map((tkt, idx) => (
                <div
                  key={tkt.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-teal-300 transition-all space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded border border-teal-100">
                        {tkt.ticketNumber || `HR-TKT-${idx + 1}`}
                      </span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {tkt.category || 'GENERAL'}
                      </span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                        {tkt.priority || 'MEDIUM'}
                      </span>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold w-fit ${
                      tkt.status === 'RESOLVED' || tkt.status === 'CLOSED'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}>
                      {tkt.status || 'OPEN'}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm">{tkt.subject}</h4>
                  <p className="text-xs text-slate-600">{tkt.description}</p>
                  {tkt.comments?.length > 0 && (
                    <div className="pt-2 mt-2 border-t border-slate-200/70 space-y-1.5">
                      {tkt.comments.map((c: any, cIdx: number) => (
                        <div key={cIdx} className="text-xs bg-white p-2.5 rounded-xl border border-slate-200">
                          <span className="font-bold text-slate-800">{c.authorName || c.author || 'Support'}: </span>
                          <span className="text-slate-600">{c.message || c.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
        {loading ? (
          <div className="py-16 text-center text-slate-400 flex flex-col items-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-growth-teal" />
            <span className="text-xs font-bold">Loading records...</span>
          </div>
        ) : requests.length === 0 ? (
          <div className="py-16 text-center text-slate-400 space-y-2">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <h4 className="font-bold text-slate-700 text-sm">No Formal HR Requests</h4>
            <p className="text-xs text-slate-500">
              You haven&apos;t submitted any formal HR requests yet. Click &quot;New HR Request&quot; to apply for documents, verifications, or updates.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((req, idx) => (
              <div
                key={req.id}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-teal-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-growth-teal bg-teal-50 px-2.5 py-0.5 rounded border border-teal-100">
                      {req.reqNumber || req.requestNumber || `HR-REQ-${idx + 1}`}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">{req.subject}</h4>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{req.description}</p>
                  <span className="text-xs text-slate-500 block">
                    Type: <strong className="text-slate-700">{(req.type?.name || req.type || 'HR Request').replace(/_/g, ' ')}</strong> • Date: {req.createdAt ? new Date(req.createdAt).toLocaleDateString() : '—'}
                  </span>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider self-start sm:self-center shrink-0 ${
                    req.status === 'APPROVED' || req.status === 'COMPLETED'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : req.status === 'REJECTED'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {req.status || 'PENDING'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* New Request Modal */}
      {showReqModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center font-bold shadow-xs">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Submit Formal HR Request</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{user?.fullName} • <span className="font-mono text-teal-700 font-bold">{user?.employeeId}</span></p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReqModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRequest} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Request Type *</label>
                <select
                  value={reqType}
                  onChange={(e) => setReqType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold focus:bg-white focus:outline-none"
                >
                  {requestTypes.length > 0 ? (
                    requestTypes.map((t: any) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="PROFILE_UPDATE">Profile / Personal Detail Correction</option>
                      <option value="DOCUMENT_REQUEST">Document Request (Bonafide / Experience)</option>
                      <option value="EMPLOYMENT_VERIFICATION">Employment Verification</option>
                      <option value="SALARY_CERTIFICATE">Salary Certificate / Loan Proof</option>
                      <option value="LEAVE_ADJUSTMENT">Leave / Attendance Adjustment Inquiry</option>
                      <option value="OTHER">Other Official Request</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Request for Bonafide Certificate"
                  value={reqSubject}
                  onChange={(e) => setReqSubject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Detailed Explanation *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Provide complete context and details for HR..."
                  value={reqDescription}
                  onChange={(e) => setReqDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={!reqSubject.trim() || !reqDescription.trim()}
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
                >
                  Submit Request
                </button>
                <button
                  type="button"
                  onClick={() => setShowReqModal(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Ticket Modal */}
      {showTicketModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 text-slate-900 shadow-2xl space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600">
                  <LifeBuoy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Raise Helpdesk Ticket</h3>
                  <p className="text-xs text-slate-500">Submit a support request to IT / HR operations</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTicket} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold focus:bg-white focus:outline-none"
                  >
                    <option value="LEAVE_ATTENDANCE">Leave / Attendance</option>
                    <option value="PAYROLL">Payroll / Salary</option>
                    <option value="WORKPLACE">Workplace / Facilities</option>
                    <option value="IT_ASSETS">IT / Hardware</option>
                    <option value="GRIEVANCE">General Grievance</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority *</label>
                  <select
                    value={ticketPriority}
                    onChange={(e) => setTicketPriority(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-bold focus:bg-white focus:outline-none"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Issue with timesheet calculation"
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Explain the issue clearly..."
                  value={ticketDescription}
                  onChange={(e) => setTicketDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={!ticketSubject.trim() || !ticketDescription.trim()}
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-sm cursor-pointer disabled:opacity-50"
                >
                  Submit Ticket
                </button>
                <button
                  type="button"
                  onClick={() => setShowTicketModal(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
