'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { canConvertCandidate } from '@/lib/rbac';
import {
  Briefcase,
  Users,
  Plus,
  ChevronRight,
  CheckCircle2,
  Phone,
  Mail,
  Building2,
  Calendar,
  Sparkles,
  UserCheck,
  RefreshCw,
  Search,
  Filter,
  DollarSign,
  ArrowRight,
  Trash2,
  Pencil,
} from 'lucide-react';
import { JobOpeningItem, CandidateItem, CandidateStage } from '@/types/hrm';

export const HrmRecruitmentView: React.FC = () => {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<JobOpeningItem[]>([]);
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showJobModal, setShowJobModal] = useState(false);
  const [showCandidateModal, setShowCandidateModal] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [targetCandidate, setTargetCandidate] = useState<CandidateItem | null>(null);

  // Job form state
  const [jobTitle, setJobTitle] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [openPositions, setOpenPositions] = useState(1);
  const [departmentName, setDepartmentName] = useState('');
  const [employmentType, setEmploymentType] = useState('FULL_TIME');
  const [experienceLevel, setExperienceLevel] = useState('');
  const [salaryRange, setSalaryRange] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [jobRequirements, setJobRequirements] = useState('');
  const [creatingJob, setCreatingJob] = useState(false);
  const [jobFormError, setJobFormError] = useState<string | null>(null);
  const [jobToDelete, setJobToDelete] = useState<JobOpeningItem | null>(null);
  const [deletingJob, setDeletingJob] = useState(false);
  const [deleteJobError, setDeleteJobError] = useState<string | null>(null);

  // Candidate form state
  const [candName, setCandName] = useState('');
  const [candEmail, setCandEmail] = useState('');
  const [candPhone, setCandPhone] = useState('');
  const [selectedJobId, setSelectedJobId] = useState('');
  const [candCompany, setCandCompany] = useState(user?.companyName || '');
  const [candCtc, setCandCtc] = useState<string>('');
  const [candExp, setCandExp] = useState<number>(0);
  const [savingCand, setSavingCand] = useState(false);
  const [candFormError, setCandFormError] = useState<string | null>(null);

  // Conversion form state
  const [offeredCtc, setOfferedCtc] = useState(650000);
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().split('T')[0]);
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [converting, setConverting] = useState(false);
  const [convertSubmitted, setConvertSubmitted] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [jobSubmitted, setJobSubmitted] = useState(false);
  const [candSubmitted, setCandSubmitted] = useState(false);
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null);

  const fetchRecruitment = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/hrm/recruitment');
      if (res.ok) {
        const data = await res.json();
        const loadedJobs = data.jobs || [];
        setJobs(loadedJobs);
        setCandidates(data.candidates || []);
        if (loadedJobs.length > 0 && (!selectedJobId || !loadedJobs.some((j: any) => j.id === selectedJobId))) {
          setSelectedJobId(loadedJobs[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecruitment();
  }, []);

  useEffect(() => {
    if (user?.companyName) {
      setCandCompany(user.companyName);
    }
  }, [user?.companyName]);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setJobSubmitted(true);
    if (!jobTitle.trim() || !departmentName.trim() || !jobLocation.trim() || !openPositions || openPositions < 1) {
      setJobFormError('Please fill in all highlighted required fields.');
      return;
    }

    try {
      setCreatingJob(true);
      setJobFormError(null);
      const res = await fetch('/api/hrm/recruitment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: jobTitle.trim(),
          jobLocation: jobLocation.trim(),
          openPositions,
          departmentName: departmentName.trim(),
          employmentType,
          experienceLevel: experienceLevel.trim(),
          salaryRange: salaryRange.trim(),
          description: jobDescription.trim(),
          requirements: jobRequirements.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowJobModal(false);
        setJobSubmitted(false);
        setJobTitle('');
        setDepartmentName('');
        setJobLocation('');
        setOpenPositions(1);
        setEmploymentType('FULL_TIME');
        setExperienceLevel('');
        setSalaryRange('');
        setJobDescription('');
        setJobRequirements('');
        await fetchRecruitment();
      } else {
        setJobFormError(data.error || 'Failed to publish job opening.');
      }
    } catch (err: any) {
      setJobFormError(err.message || 'Failed to publish job opening.');
    } finally {
      setCreatingJob(false);
    }
  };

  const handleConfirmDeleteJob = async () => {
    if (!jobToDelete) return;
    try {
      setDeletingJob(true);
      setDeleteJobError(null);
      const res = await fetch(`/api/hrm/recruitment?openingId=${encodeURIComponent(jobToDelete.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok) {
        if (selectedJobId === jobToDelete.id) {
          setSelectedJobId('');
        }
        setJobToDelete(null);
        await fetchRecruitment();
      } else {
        setDeleteJobError(data.error || 'Failed to delete job opening.');
      }
    } catch (err: any) {
      setDeleteJobError(err.message || 'Failed to delete job opening.');
    } finally {
      setDeletingJob(false);
    }
  };

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCandSubmitted(true);
    const targetJob = selectedJobId || jobs[0]?.id;
    if (!targetJob) {
      setCandFormError('Please create or select a Target Opening first.');
      return;
    }
    if (!candName.trim() || !candEmail.trim() || !candPhone.trim()) {
      setCandFormError('Please fill in all highlighted required fields.');
      return;
    }

    try {
      setSavingCand(true);
      setCandFormError(null);
      const isEdit = Boolean(editingCandidateId);
      const res = await fetch('/api/hrm/recruitment', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { candidateId: editingCandidateId } : { type: 'CANDIDATE', source: 'EXTERNAL' }),
          jobOpeningId: targetJob,
          fullName: candName.trim(),
          email: candEmail.trim(),
          phone: candPhone.trim(),
          currentCompany: candCompany.trim(),
          expectedCtc: candCtc ? Number(candCtc) : null,
          totalExperienceYears: candExp,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowCandidateModal(false);
        setEditingCandidateId(null);
        setCandSubmitted(false);
        setCandName('');
        setCandEmail('');
        setCandPhone('');
        setCandCompany(user?.companyName || '');
        setCandCtc('');
        await fetchRecruitment();
      } else {
        setCandFormError(data.error || 'Failed to save candidate.');
      }
    } catch (err: any) {
      setCandFormError(err.message || 'Failed to save candidate.');
    } finally {
      setSavingCand(false);
    }
  };

  const handleStageChange = async (candidateId: string, stage: CandidateStage) => {
    try {
      const res = await fetch('/api/hrm/recruitment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'STAGE_UPDATE',
          candidateId,
          stage,
        }),
      });
      if (res.ok) {
        await fetchRecruitment();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleConvertCandidate = async () => {
    if (!targetCandidate) return;
    setConvertSubmitted(true);
    setConvertError(null);

    if (!offeredCtc || offeredCtc <= 0 || !joiningDate.trim() || !bankAccount.trim() || !ifscCode.trim() || !panNumber.trim()) {
      setConvertError('Please fill in all highlighted required fields before provisioning.');
      return;
    }

    try {
      setConverting(true);
      const res = await fetch(`/api/hrm/recruitment/candidates/${targetCandidate.id}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offeredCtc,
          joiningDate,
          bankAccountNumber: bankAccount.trim(),
          bankIfscCode: ifscCode.trim().toUpperCase(),
          panNumber: panNumber.trim().toUpperCase(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setShowConvertModal(false);
        setConvertSubmitted(false);
        setConvertError(null);
        setTargetCandidate(null);
        setBankAccount('');
        setIfscCode('');
        setPanNumber('');
        await fetchRecruitment();
      } else {
        setConvertError(data.error || 'Failed to provision EMS employee.');
      }
    } catch (err: any) {
      setConvertError(err.message || 'Failed to provision EMS employee.');
    } finally {
      setConverting(false);
    }
  };

  const stages: { id: CandidateStage; label: string; color: string }[] = [
    { id: 'APPLIED', label: 'Applied', color: 'bg-slate-100 text-slate-700' },
    { id: 'SCREENING', label: 'Screening', color: 'bg-blue-100 text-blue-800' },
    { id: 'INTERVIEWING', label: 'Interviewing', color: 'bg-amber-100 text-amber-800' },
    { id: 'OFFERED', label: 'Offer Sent', color: 'bg-purple-100 text-purple-800' },
    { id: 'ACCEPTED', label: 'Hired / Converted', color: 'bg-emerald-100 text-emerald-800' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#111111] tracking-tight">Recruitment &amp; Candidate Pipeline</h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => fetchRecruitment()}
              className="p-2.5 border border-slate-300/80 rounded-xl hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => setShowJobModal(true)}
              className="px-4 py-2.5 border border-slate-300/80 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Post Opening</span>
            </button>
            <button
              onClick={() => {
                setEditingCandidateId(null);
                setCandSubmitted(false);
                setCandFormError(null);
                setCandName('');
                setCandEmail('');
                setCandPhone('');
                setCandCompany(user?.companyName || '');
                setCandCtc('');
                setShowCandidateModal(true);
              }}
              className="px-4 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Candidate</span>
            </button>
          </div>
        </div>

        {/* Quick Openings Pill Ribbon */}
        <div className="flex items-center gap-3 mt-5 pt-4 border-t border-[#E5E7E2] overflow-x-auto pb-1">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider shrink-0">Open Jobs:</span>
          {jobs.map((j) => (
            <div
              key={j.id}
              className="px-3.5 py-1.5 bg-[#F5F6F2] border border-[#E5E7E2] rounded-xl text-sm flex items-center gap-2 shrink-0"
            >
              <span className="font-bold text-[#111111]">{j.title}</span>
              <span className="text-xs text-slate-600">({j.openPositions} pos)</span>
              <button
                type="button"
                onClick={() => {
                  setDeleteJobError(null);
                  setJobToDelete(j);
                }}
                className="ml-1 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title={`Delete ${j.title}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* ATS Pipeline Kanban Columns */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {stages.map((stage) => {
          const stageCandidates = candidates.filter((c) =>
            stage.id === 'ACCEPTED'
              ? c.stage === 'ACCEPTED' || (c.stage as string) === 'HIRED'
              : c.stage === stage.id
          );
          return (
            <div key={stage.id} className="bg-[#F5F6F2] rounded-2xl p-4 border border-[#E5E7E2] flex flex-col min-h-[500px]">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E7E2] mb-3">
                <span className="text-sm font-bold text-[#111111]">{stage.label}</span>
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${stage.color}`}>
                  {stageCandidates.length}
                </span>
              </div>

              <div className="space-y-3 flex-1 overflow-y-auto">
                {stageCandidates.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white border border-[#E5E7E2] rounded-xl p-3.5 shadow-xs hover:border-[#0D9488] transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-[#111111] text-sm">{c.fullName}</div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[9px] font-mono text-slate-400">{c.candidateNumber}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCandidateId(c.id);
                            setSelectedJobId(c.jobOpeningId || c.jobOpening?.id || jobs[0]?.id || '');
                            setCandName(c.fullName || '');
                            setCandEmail(c.email || '');
                            setCandPhone(c.phone || '');
                            setCandCompany(c.currentCompany || user?.companyName || '');
                            setCandCtc(c.expectedCtc ? String(c.expectedCtc) : '');
                            setCandSubmitted(false);
                            setCandFormError(null);
                            setShowCandidateModal(true);
                          }}
                          className="p-1 rounded-lg text-slate-400 hover:text-[#0D9488] hover:bg-teal-50 transition-colors cursor-pointer"
                          title="Edit Candidate Details"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {c.jobOpening?.title || 'Open Role'}
                    </p>

                    <div className="mt-2 text-[10px] text-slate-600 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Mail className="w-3 h-3 text-slate-400" />
                        <span className="truncate">{c.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{c.phone}</span>
                      </div>
                    </div>

                    {/* Quick Action Buttons */}
                    <div className="mt-3 pt-2.5 border-t border-[#E5E7E2] flex items-center justify-between">
                      {stage.id !== 'ACCEPTED' && (
                        <div className="flex items-center gap-1">
                          {stage.id === 'APPLIED' && (
                            <button
                              onClick={() => handleStageChange(c.id, 'SCREENING')}
                              className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                            >
                              Screen &rarr;
                            </button>
                          )}
                          {stage.id === 'SCREENING' && (
                            <button
                              onClick={() => handleStageChange(c.id, 'INTERVIEWING')}
                              className="text-[10px] font-bold text-amber-600 hover:underline cursor-pointer"
                            >
                              Interview &rarr;
                            </button>
                          )}
                          {stage.id === 'INTERVIEWING' && (
                            <button
                              onClick={() => handleStageChange(c.id, 'OFFERED')}
                              className="text-[10px] font-bold text-purple-600 hover:underline cursor-pointer"
                            >
                              Offer &rarr;
                            </button>
                          )}
                          {stage.id === 'OFFERED' && (
                            <button
                              onClick={() => {
                                setTargetCandidate(c);
                                setConvertSubmitted(false);
                                setConvertError(null);
                                setShowConvertModal(true);
                              }}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Convert to EMS</span>
                            </button>
                          )}
                        </div>
                      )}

                      {stage.id === 'ACCEPTED' && (
                        <div className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Active in EMS</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* CONVERT CANDIDATE TO EMS EMPLOYEE MODAL */}
      {showConvertModal && targetCandidate && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#E5E7E2] animate-fadeIn">
            <div className="flex items-center gap-2 pb-4 border-b border-[#E5E7E2]">
              <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center text-white">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111111]">Convert Candidate into EMS Employee Master</h3>
                <p className="text-xs text-slate-500">Atomic transition of talent from recruitment into workforce.</p>
              </div>
            </div>

            <div className="space-y-3 mt-4 text-xs">
              <div className="p-3 bg-[#F5F6F2] rounded-xl border border-[#E5E7E2]">
                <p className="font-bold text-[#111111]">{targetCandidate.fullName}</p>
                <p className="text-slate-500">{targetCandidate.email} • {targetCandidate.phone}</p>
                <p className="text-[11px] font-semibold text-teal-700 mt-1">Designation: {targetCandidate.jobOpening?.title}</p>
              </div>

              {convertError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {convertError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Agreed Annual CTC (₹) *</label>
                  <input
                    type="number"
                    value={offeredCtc}
                    onChange={(e) => setOfferedCtc(Number(e.target.value))}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none ${
                      convertSubmitted && (!offeredCtc || offeredCtc <= 0)
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {convertSubmitted && (!offeredCtc || offeredCtc <= 0) && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Joining Date *</label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none ${
                      convertSubmitted && !joiningDate.trim()
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {convertSubmitted && !joiningDate.trim() && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Bank Account Number *</label>
                <input
                  type="text"
                  placeholder="Enter bank account number"
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  className={`w-full p-2.5 border rounded-xl focus:outline-none ${
                    convertSubmitted && !bankAccount.trim()
                      ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                      : 'border-[#E5E7E2] focus:border-[#0D9488]'
                  }`}
                />
                {convertSubmitted && !bankAccount.trim() && (
                  <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">IFSC Code *</label>
                  <input
                    type="text"
                    placeholder="Enter IFSC code"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value)}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none ${
                      convertSubmitted && !ifscCode.trim()
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {convertSubmitted && !ifscCode.trim() && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">PAN Number *</label>
                  <input
                    type="text"
                    placeholder="Enter PAN number"
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value)}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none ${
                      convertSubmitted && !panNumber.trim()
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {convertSubmitted && !panNumber.trim() && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-[#E5E7E2]">
              <button
                type="button"
                onClick={() => {
                  setShowConvertModal(false);
                  setConvertSubmitted(false);
                  setConvertError(null);
                }}
                className="px-3.5 py-2 border border-[#E5E7E2] rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConvertCandidate}
                disabled={converting}
                className="px-4 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{converting ? 'Provisioning...' : 'Provision EMS Employee'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE JOB OPENING MODAL */}
      {showJobModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E5E7E2] max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-[#111111]">Create Job Opening</h3>
            <p className="text-xs text-slate-500 mt-1">Create a private vacancy inside your organization&apos;s recruitment pipeline.</p>

            {jobFormError && (
              <div className="mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {jobFormError}
              </div>
            )}

            <form noValidate onSubmit={handleCreateJob} className="space-y-3.5 mt-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Job Title *</label>
                <input
                  type="text"
                  placeholder="Enter job title"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className={`w-full p-2.5 border rounded-xl focus:outline-none text-slate-900 ${
                    jobSubmitted && !jobTitle.trim()
                      ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                      : 'border-[#E5E7E2] focus:border-[#0D9488]'
                  }`}
                />
                {jobSubmitted && !jobTitle.trim() && (
                  <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Department *</label>
                  <input
                    type="text"
                    placeholder="Enter department"
                    value={departmentName}
                    onChange={(e) => setDepartmentName(e.target.value)}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none text-slate-900 ${
                      jobSubmitted && !departmentName.trim()
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {jobSubmitted && !departmentName.trim() && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Employment Type</label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="w-full p-2.5 border border-[#E5E7E2] rounded-xl focus:outline-none focus:border-[#0D9488] bg-white text-slate-900"
                  >
                    <option value="FULL_TIME">Full-Time</option>
                    <option value="PART_TIME">Part-Time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="INTERNSHIP">Internship</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Location *</label>
                  <input
                    type="text"
                    placeholder="Enter work location"
                    value={jobLocation}
                    onChange={(e) => setJobLocation(e.target.value)}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none text-slate-900 ${
                      jobSubmitted && !jobLocation.trim()
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {jobSubmitted && !jobLocation.trim() && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Open Positions *</label>
                  <input
                    type="number"
                    min={1}
                    value={openPositions}
                    onChange={(e) => setOpenPositions(Number(e.target.value))}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none text-slate-900 ${
                      jobSubmitted && (!openPositions || openPositions < 1)
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {jobSubmitted && (!openPositions || openPositions < 1) && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Experience Required</label>
                  <input
                    type="text"
                    placeholder="Enter required experience"
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                    className="w-full p-2.5 border border-[#E5E7E2] rounded-xl focus:outline-none focus:border-[#0D9488] text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Compensation / CTC Range</label>
                  <input
                    type="text"
                    placeholder="Enter salary or CTC range"
                    value={salaryRange}
                    onChange={(e) => setSalaryRange(e.target.value)}
                    className="w-full p-2.5 border border-[#E5E7E2] rounded-xl focus:outline-none focus:border-[#0D9488] text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Job Description</label>
                <textarea
                  rows={2}
                  placeholder="Enter role responsibilities and summary"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  className="w-full p-2.5 border border-[#E5E7E2] rounded-xl focus:outline-none focus:border-[#0D9488] text-slate-900"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Skills &amp; Qualifications</label>
                <input
                  type="text"
                  placeholder="Enter required skills or qualifications"
                  value={jobRequirements}
                  onChange={(e) => setJobRequirements(e.target.value)}
                  className="w-full p-2.5 border border-[#E5E7E2] rounded-xl focus:outline-none focus:border-[#0D9488] text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-[#E5E7E2]">
                <button
                  type="button"
                  onClick={() => {
                    setShowJobModal(false);
                    setJobFormError(null);
                  }}
                  className="px-3.5 py-2 border border-[#E5E7E2] rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingJob}
                  className="px-4 py-2 bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
                >
                  {creatingJob ? 'Publishing...' : 'Publish Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE CANDIDATE MODAL */}
      {showCandidateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E5E7E2] max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-[#111111]">
              {editingCandidateId ? 'Edit Candidate Details' : 'Add Candidate'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {editingCandidateId
                ? 'Update applicant details and target opening.'
                : 'Register a new applicant to an active job opening.'}
            </p>

            {candFormError && (
              <div className="mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {candFormError}
              </div>
            )}

            <form noValidate onSubmit={handleCreateCandidate} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Target Opening *</label>
                {jobs.length === 0 ? (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-between gap-2">
                    <span className="font-medium">No job openings posted yet.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCandidateModal(false);
                        setShowJobModal(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white font-bold text-xs shrink-0 cursor-pointer"
                    >
                      + Post Opening
                    </button>
                  </div>
                ) : (
                  <select
                    required
                    value={selectedJobId || jobs[0]?.id || ''}
                    onChange={(e) => setSelectedJobId(e.target.value)}
                    className="w-full p-2.5 border border-[#E5E7E2] rounded-xl focus:outline-none focus:border-[#0D9488] bg-white text-slate-900"
                  >
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title}{j.jobLocation ? ` (${j.jobLocation})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Full Name *</label>
                <input
                  type="text"
                  placeholder="Enter full name"
                  value={candName}
                  onChange={(e) => setCandName(e.target.value)}
                  className={`w-full p-2.5 border rounded-xl focus:outline-none text-slate-900 ${
                    candSubmitted && !candName.trim()
                      ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                      : 'border-[#E5E7E2] focus:border-[#0D9488]'
                  }`}
                />
                {candSubmitted && !candName.trim() && (
                  <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Email Address *</label>
                  <input
                    type="email"
                    placeholder="Enter email address"
                    value={candEmail}
                    onChange={(e) => setCandEmail(e.target.value)}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none text-slate-900 ${
                      candSubmitted && !candEmail.trim()
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {candSubmitted && !candEmail.trim() && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Mobile Number *</label>
                  <input
                    type="text"
                    placeholder="Enter mobile number"
                    value={candPhone}
                    onChange={(e) => setCandPhone(e.target.value)}
                    className={`w-full p-2.5 border rounded-xl focus:outline-none text-slate-900 ${
                      candSubmitted && !candPhone.trim()
                        ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50/40'
                        : 'border-[#E5E7E2] focus:border-[#0D9488]'
                    }`}
                  />
                  {candSubmitted && !candPhone.trim() && (
                    <span className="text-[11px] font-semibold text-rose-600 mt-0.5 block">* Required</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Current Company</label>
                  <input
                    type="text"
                    readOnly={Boolean(user?.companyName)}
                    placeholder="Enter current company"
                    value={candCompany}
                    onChange={(e) => setCandCompany(e.target.value)}
                    className={`w-full p-2.5 border border-[#E5E7E2] rounded-xl focus:outline-none ${
                      user?.companyName
                        ? 'bg-slate-100 text-slate-700 font-semibold cursor-not-allowed'
                        : 'focus:border-[#0D9488] text-slate-900'
                    }`}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Expected CTC (₹)</label>
                  <input
                    type="number"
                    placeholder="Enter expected CTC"
                    value={candCtc}
                    onChange={(e) => setCandCtc(e.target.value)}
                    className="w-full p-2.5 border border-[#E5E7E2] rounded-xl focus:outline-none focus:border-[#0D9488] text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-[#E5E7E2]">
                <button
                  type="button"
                  onClick={() => {
                    setShowCandidateModal(false);
                    setEditingCandidateId(null);
                    setCandSubmitted(false);
                    setCandFormError(null);
                  }}
                  className="px-3.5 py-2 border border-[#E5E7E2] rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCand || jobs.length === 0}
                  className="px-4 py-2 bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
                >
                  {savingCand ? 'Saving...' : editingCandidateId ? 'Update Candidate' : 'Save Candidate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* STEP 2: DELETE JOB OPENING CONFIRMATION MODAL */}
      {jobToDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-[#E5E7E2]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111111]">Delete Job Posting?</h3>
                <p className="text-xs text-slate-500 mt-0.5">Step 2 of 2: Confirm permanent removal</p>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="font-bold text-slate-900">{jobToDelete.title}</div>
              <div className="text-slate-600">
                {jobToDelete.openPositions} open position(s){jobToDelete.jobLocation ? ` • ${jobToDelete.jobLocation}` : ''}
              </div>
            </div>

            {deleteJobError && (
              <div className="mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {deleteJobError}
              </div>
            )}

            <p className="text-xs text-slate-600 mt-3">
              Are you sure you want to delete this job posting? Any un-hired applicants linked to this opening will also be removed from the pipeline.
            </p>

            <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-[#E5E7E2]">
              <button
                type="button"
                onClick={() => {
                  setJobToDelete(null);
                  setDeleteJobError(null);
                }}
                className="px-3.5 py-2 border border-[#E5E7E2] rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingJob}
                onClick={handleConfirmDeleteJob}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
              >
                {deletingJob ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
