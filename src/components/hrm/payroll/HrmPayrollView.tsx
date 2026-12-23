'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  DollarSign,
  Lock,
  Play,
  Check,
  ChevronRight,
  Download,
  Printer,
  ShieldCheck,
  Plus,
  RefreshCw,
  Search,
  Filter,
  Eye,
  Sliders,
  Receipt,
  CreditCard,
  Building,
  AlertCircle,
  HelpCircle,
  TrendingUp,
  XCircle,
  Share2,
  FileSpreadsheet,
  Pencil,
} from 'lucide-react';
import {
  downloadPayslipPdf,
  sharePayslipSummary,
  downloadBillCycleExcel,
  downloadBillCyclePdf,
} from '@/lib/payroll-export';
import {
  PayrollPeriodItem,
  PayrollRecordItem,
  SalaryStructureItem,
  SalaryComponentItem,
  EmployeeSalaryAssignmentItem,
  ReimbursementClaimItem,
  EmployeeLoanItem,
  StatutoryRuleItem,
  ControlledAdjustmentItem,
  PayrollExceptionItem,
} from '@/types/hrm';

interface HrmPayrollViewProps {
  onNavigate?: (tab: string) => void;
}

export const HrmPayrollView: React.FC<HrmPayrollViewProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'periods' | 'records' | 'structures' | 'components' | 'assignments' | 'adjustments' | 'exceptions' | 'compliance' | 'payslips' | 'reimbursements' | 'loans'
  >('dashboard');

  const [periods, setPeriods] = useState<PayrollPeriodItem[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<PayrollPeriodItem | null>(null);
  const [selectedPeriodDetail, setSelectedPeriodDetail] = useState<any | null>(null);
  const [structures, setStructures] = useState<SalaryStructureItem[]>([]);
  const [components, setComponents] = useState<SalaryComponentItem[]>([]);
  const [assignments, setAssignments] = useState<EmployeeSalaryAssignmentItem[]>([]);
  const [reimbursements, setReimbursements] = useState<ReimbursementClaimItem[]>([]);
  const [loans, setLoans] = useState<EmployeeLoanItem[]>([]);
  const [statutoryRules, setStatutoryRules] = useState<StatutoryRuleItem[]>([]);
  const [adjustments, setAdjustments] = useState<ControlledAdjustmentItem[]>([]);
  const [exceptions, setExceptions] = useState<PayrollExceptionItem[]>([]);
  const [payslips, setPayslips] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Sub-filter for compliance
  const [complianceType, setComplianceType] = useState<'PF' | 'ESI' | 'TDS' | 'PT'>('PF');

  // Filter & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPayslip, setSelectedPayslip] = useState<any | null>(null);
  const [excActionModal, setExcActionModal] = useState<{ id: string; action: 'RESOLVE' | 'WAIVE' } | null>(null);
  const [excNotesInput, setExcNotesInput] = useState('');

  // New Period Modal
  const [showNewPeriodModal, setShowNewPeriodModal] = useState(false);
  const [newMonth, setNewMonth] = useState<number>(new Date().getMonth() + 1);
  const [newYear, setNewYear] = useState<number>(new Date().getFullYear());

  // Assign Structure Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [assignStructId, setAssignStructId] = useState('');
  const [assignCtc, setAssignCtc] = useState<number>(600000);

  // New Adjustment Modal
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [adjEmpId, setAdjEmpId] = useState('');
  const [adjType, setAdjType] = useState('BONUS');
  const [adjAmount, setAdjAmount] = useState<number>(5000);
  const [adjReason, setAdjReason] = useState('');

  // New Statutory Rule Modal
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [ruleType, setRuleType] = useState<'PF' | 'ESI' | 'TDS' | 'PT'>('PF');
  const [ruleState, setRuleState] = useState('ALL');
  const [ruleEmpRate, setRuleEmpRate] = useState<number>(12);
  const [ruleEmprRate, setRuleEmprRate] = useState<number>(12);
  const [ruleCeiling, setRuleCeiling] = useState<number>(15000);
  const [ruleThreshold, setRuleThreshold] = useState<number>(0);

  // New Reimbursement Modal
  const [showReimbModal, setShowReimbModal] = useState(false);
  const [reimbEmpId, setReimbEmpId] = useState('');
  const [reimbCategory, setReimbCategory] = useState('TRAVEL');
  const [reimbTitle, setReimbTitle] = useState('');
  const [reimbAmount, setReimbAmount] = useState<number>(1500);

  // New Loan Modal
  const [showLoanModal, setShowLoanModal] = useState(false);
  const [loanEmpId, setLoanEmpId] = useState('');
  const [loanPrincipal, setLoanPrincipal] = useState<number>(20000);
  const [loanEmi, setLoanEmi] = useState<number>(5000);
  const [loanTenure, setLoanTenure] = useState<number>(4);
  const [loanPurpose, setLoanPurpose] = useState('');

  // Structure Create/Edit Modal
  const [showStructModal, setShowStructModal] = useState(false);
  const [editingStructId, setEditingStructId] = useState<string | null>(null);
  const [structCode, setStructCode] = useState('');
  const [structName, setStructName] = useState('');
  const [structDesc, setStructDesc] = useState('');
  const [structCompIds, setStructCompIds] = useState<string[]>([]);

  // Component Create/Edit Modal
  const [showCompModal, setShowCompModal] = useState(false);
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [compCode, setCompCode] = useState('');
  const [compName, setCompName] = useState('');
  const [compType, setCompType] = useState<'EARNING' | 'DEDUCTION'>('EARNING');
  const [compCalcType, setCompCalcType] = useState<'PERCENTAGE' | 'FIXED' | 'FORMULA'>('FIXED');
  const [compPct, setCompPct] = useState<number>(10);
  const [compTaxable, setCompTaxable] = useState<boolean>(true);
  const [compStatutory, setCompStatutory] = useState<boolean>(false);

  // Attendance & LOP Policy Modal
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [policyLopMode, setPolicyLopMode] = useState<'WORKING_DAYS' | 'CALENDAR_DAYS' | 'PAYABLE_DAYS'>('WORKING_DAYS');
  const [policyWorkingDays, setPolicyWorkingDays] = useState<number>(26);
  const [policyAutoAbsent, setPolicyAutoAbsent] = useState<boolean>(true);
  const [policyHoldZero, setPolicyHoldZero] = useState<boolean>(true);
  const [policyHalfDayRatio, setPolicyHalfDayRatio] = useState<number>(0.5);
  const [policyOtRate, setPolicyOtRate] = useState<number>(250);
  const [policyOtMult, setPolicyOtMult] = useState<number>(1.5);

  const fetchPayrollData = async () => {
    try {
      setLoading(true);
      const [periodsRes, structRes, assignRes, reimbRes, loansRes, rulesRes, adjRes, slipsRes] = await Promise.all([
        fetch('/api/hrm/payroll/periods'),
        fetch('/api/hrm/payroll/structures'),
        fetch('/api/hrm/payroll/assignments'),
        fetch('/api/hrm/payroll/reimbursements'),
        fetch('/api/hrm/payroll/loans'),
        fetch('/api/hrm/compliance/rules'),
        fetch('/api/hrm/payroll/adjustments'),
        fetch('/api/hrm/payroll/payslips'),
      ]);

      if (periodsRes.ok) {
        const data = await periodsRes.json();
        setPeriods(data.periods || []);
        if (data.periods?.length > 0 && !selectedPeriod) {
          setSelectedPeriod(data.periods[0]);
          loadPeriodDetail(data.periods[0].id);
        }
      }

      if (structRes.ok) {
        const data = await structRes.json();
        setStructures(data.structures || []);
        setComponents(data.components || []);
        if (data.structures?.length > 0 && !assignStructId) {
          setAssignStructId(data.structures[0].id);
        }
      }

      if (assignRes.ok) {
        const data = await assignRes.json();
        setAssignments(data.assignments || []);
      }

      if (reimbRes.ok) {
        const data = await reimbRes.json();
        setReimbursements(data.claims || []);
      }

      if (loansRes.ok) {
        const data = await loansRes.json();
        setLoans(data.loans || []);
      }

      if (rulesRes.ok) {
        const data = await rulesRes.json();
        setStatutoryRules(data.rules || []);
      }

      if (adjRes.ok) {
        const data = await adjRes.json();
        setAdjustments(data.adjustments || []);
      }

      if (slipsRes.ok) {
        const data = await slipsRes.json();
        setPayslips(data.payslips || []);
      }
    } catch (err) {
      console.error('Failed to fetch payroll data:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadPeriodDetail = async (periodId: string) => {
    try {
      const [res, excRes] = await Promise.all([
        fetch(`/api/hrm/payroll/periods/${periodId}`),
        fetch(`/api/hrm/payroll/exceptions?periodId=${periodId}`),
      ]);
      if (res.ok) {
        const data = await res.json();
        setSelectedPeriodDetail(data.period);
      }
      if (excRes.ok) {
        const data = await excRes.json();
        setExceptions(data.exceptions || []);
      }
    } catch (err) {
      console.error('Failed to load period detail:', err);
    }
  };

  useEffect(() => {
    fetchPayrollData();
  }, []);

  const handleCreatePeriod = async () => {
    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: newMonth, year: newYear }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowNewPeriodModal(false);
        setSuccessMessage(`Created period ${data.period?.periodCode}`);
        await fetchPayrollData();
      } else {
        setErrorMessage(data.error || 'Failed to create period');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };


  const handleProcessPeriod = async (periodId: string) => {
    if (!confirm('Run 5-step deterministic payroll engine? This will compute gross earnings, statutory PF/ESI/TDS/PT rules, LOP days, overtime, approved adjustments, and audit exceptions.')) return;
    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccessMessage(`Processed ${data.period?.recordsCount} employee records. Discovered ${data.period?.exceptionCount || 0} audit exception(s).`);
        await fetchPayrollData();
        await loadPeriodDetail(periodId);
        setActiveTab('records');
      } else {
        setErrorMessage(data.error || 'Failed to process period');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 5000);
    }
  };

  const handleApprovePeriod = async (periodId: string) => {
    if (!confirm('Approve this payroll period? Note: Approval will be rejected if blocking exceptions are open.')) return;
    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccessMessage('Payroll period administratively approved.');
        await fetchPayrollData();
        await loadPeriodDetail(periodId);
      } else {
        setErrorMessage(data.error || 'Failed to approve period');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 5000);
    }
  };

  const handleFinalizePeriod = async (periodId: string) => {
    if (!confirm('Permanently finalize and lock this payroll period? This action generates official tamper-proof payslips, records adjustments, and locks all figures against further edits.')) return;
    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccessMessage('Payroll period permanently finalized and locked. Official payslips published.');
        await fetchPayrollData();
        await loadPeriodDetail(periodId);
        setActiveTab('payslips');
      } else {
        setErrorMessage(data.error || 'Failed to finalize period');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 5000);
    }
  };

  const handleAssignStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignEmpId || !assignStructId || !assignCtc) return;

    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: assignEmpId,
          structureId: assignStructId,
          baseCtcAnnual: assignCtc,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowAssignModal(false);
        setSuccessMessage(`Assigned structure to employee ${assignEmpId}`);
        await fetchPayrollData();
      } else {
        setErrorMessage(data.error || 'Failed to assign salary structure');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };


  const handleCreateAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjEmpId || !adjAmount || !adjReason) return;

    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/adjustments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: adjEmpId,
          type: adjType,
          amount: adjAmount,
          reason: adjReason,
          effectivePeriodCode:
            selectedPeriod?.periodCode ||
            periods[0]?.periodCode ||
            `PAY-${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowAdjustmentModal(false);
        setSuccessMessage(`Created ${adjType} adjustment for ₹${adjAmount}`);
        await fetchPayrollData();
      } else {
        setErrorMessage(data.error || 'Failed to create adjustment');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };


  const handleReviewAdjustment = async (adjId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      setProcessing(true);
      const res = await fetch(`/api/hrm/payroll/adjustments/${adjId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      if (res.ok) {
        setSuccessMessage(`Adjustment ${decision.toLowerCase()}`);
        await fetchPayrollData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };

  const handleResolveException = async (excId: string, action: 'RESOLVE' | 'WAIVE') => {
    setExcActionModal({ id: excId, action });
    setExcNotesInput('');
  };

  const submitExceptionAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excActionModal || !excNotesInput.trim()) return;
    const { id: excId, action } = excActionModal;
    const resolution = excNotesInput.trim();
    setExcActionModal(null);

    try {
      setProcessing(true);
      const res = await fetch('/api/hrm/payroll/exceptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, exceptionId: excId, resolution }),
      });
      if (res.ok) {
        setSuccessMessage(`Exception ${action === 'RESOLVE' ? 'resolved' : 'waived'}`);
        if (selectedPeriod) await loadPeriodDetail(selectedPeriod.id);
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorMessage(err.error || 'Failed to update exception');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };

  const handleSubmitReimbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reimbEmpId || !reimbTitle || !reimbAmount) return;
    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/reimbursements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: reimbEmpId,
          category: reimbCategory,
          title: reimbTitle,
          amount: reimbAmount,
          claimDate: new Date().toISOString(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowReimbModal(false);
        setReimbTitle('');
        setSuccessMessage('Reimbursement claim submitted');
        await fetchPayrollData();
      } else {
        setErrorMessage(data.error || 'Failed to submit reimbursement');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };


  const handleReviewReimbursement = async (claimId: string, decision: 'APPROVE' | 'REJECT') => {
    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/reimbursements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: decision, claimId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSuccessMessage(`Reimbursement ${decision === 'APPROVE' ? 'approved' : 'rejected'}`);
        await fetchPayrollData();
      } else {
        setErrorMessage(data.error || 'Failed to update reimbursement');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };


  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loanEmpId || !loanPrincipal || !loanEmi || !loanTenure) return;
    try {
      setProcessing(true);
      setErrorMessage(null);
      const res = await fetch('/api/hrm/payroll/loans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: loanEmpId,
          principalAmount: loanPrincipal,
          monthlyInstallment: loanEmi,
          totalInstallments: loanTenure,
          purpose: loanPurpose,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowLoanModal(false);
        setLoanPurpose('');
        setSuccessMessage(`Loan disbursed (₹${loanPrincipal.toLocaleString()})`);
        await fetchPayrollData();
      } else {
        setErrorMessage(data.error || 'Failed to disburse loan');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };

  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!structName.trim() || (!editingStructId && !structCode.trim())) return;
    try {
      setProcessing(true);
      setErrorMessage(null);
      const isEdit = Boolean(editingStructId);
      const res = await fetch('/api/hrm/payroll/structures', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: 'STRUCTURE',
          ...(isEdit ? { id: editingStructId } : { code: structCode.trim() }),
          name: structName.trim(),
          description: structDesc.trim(),
          componentIds: structCompIds,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowStructModal(false);
        setEditingStructId(null);
        setSuccessMessage(isEdit ? 'Salary structure updated' : 'New salary structure created');
        await fetchPayrollData();
      } else {
        setErrorMessage(data.error || 'Failed to save salary structure');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };

  const handleSaveComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim() || (!editingCompId && !compCode.trim())) return;
    try {
      setProcessing(true);
      setErrorMessage(null);
      const isEdit = Boolean(editingCompId);
      const res = await fetch('/api/hrm/payroll/structures', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: 'COMPONENT',
          ...(isEdit ? { id: editingCompId } : { code: compCode.trim() }),
          name: compName.trim(),
          type: compType,
          calculationType: compCalcType,
          percentageValue: compCalcType === 'PERCENTAGE' ? compPct : null,
          isTaxable: compTaxable,
          isStatutory: compStatutory,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowCompModal(false);
        setEditingCompId(null);
        setSuccessMessage(isEdit ? 'Salary component updated' : 'New salary component added');
        await fetchPayrollData();
      } else {
        setErrorMessage(data.error || 'Failed to save salary component');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setProcessing(true);
      const res = await fetch('/api/hrm/compliance/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleType,
          state: ruleState,
          employeeRate: ruleEmpRate,
          employerRate: ruleEmprRate,
          ceiling: ruleCeiling,
          threshold: ruleThreshold,
          effectiveFrom: new Date(),
        }),
      });
      if (res.ok) {
        setShowRuleModal(false);
        setSuccessMessage(`Saved versioned rule for ${ruleType}`);
        await fetchPayrollData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };

  const handleOpenPolicyModal = async () => {
    setShowPolicyModal(true);
    try {
      const res = await fetch('/api/hrm/config');
      if (res.ok) {
        const data = await res.json();
        const c = data.config;
        if (c) {
          if (c.lopPolicy) setPolicyLopMode(c.lopPolicy);
          if (c.workingDaysPerMonth) setPolicyWorkingDays(c.workingDaysPerMonth);
          setPolicyAutoAbsent(c.autoMarkAbsent !== false);
          setPolicyHoldZero(c.holdZeroAttendancePay !== false);
          if (typeof c.halfDayRatio === 'number') setPolicyHalfDayRatio(c.halfDayRatio);
          if (c.overtimeRatePerHour !== undefined) setPolicyOtRate(c.overtimeRatePerHour);
          if (c.overtimeMultiplier !== undefined) setPolicyOtMult(c.overtimeMultiplier);
        }
      }
    } catch {
      // keep defaults
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setProcessing(true);
      const res = await fetch('/api/hrm/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lopPolicy: policyLopMode,
          workingDaysPerMonth: policyWorkingDays,
          autoMarkAbsent: policyAutoAbsent,
          holdZeroAttendancePay: policyHoldZero,
          halfDayRatio: policyHalfDayRatio,
          overtimeRatePerHour: policyOtRate,
          overtimeMultiplier: policyOtMult,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowPolicyModal(false);
        setSuccessMessage('Attendance & LOP Deduction Policy updated');
      } else {
        setErrorMessage(data.error || 'Failed to save policy');
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setProcessing(false);
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black text-[#111111] tracking-tight">Payroll &amp; Statutory Compliance Engine</h1>
            <span className="text-xs font-mono font-bold bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/30 px-2.5 py-0.5 rounded-md">
              EPFO • ESIC • TDS • PT Verified
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowNewPeriodModal(true)}
            className="px-4 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Payroll Run</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdjustmentModal(true)}
            className="px-4 py-2.5 border border-slate-300/80 hover:bg-[#F0FDFA] text-slate-800 text-sm font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <DollarSign className="w-4 h-4 text-emerald-600" />
            <span>Add Adjustment</span>
          </button>
          <button
            type="button"
            onClick={handleOpenPolicyModal}
            className="px-4 py-2.5 border border-slate-300/80 hover:bg-[#F0FDFA] text-slate-800 text-sm font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Configure Auto-Absent, Half-Day & LOP Rules"
          >
            <Sliders className="w-4 h-4 text-[#0D9488]" />
            <span>Attendance &amp; LOP Rules</span>
          </button>
          <button
            type="button"
            onClick={() => fetchPayrollData()}
            className="p-2.5 border border-slate-300/80 rounded-xl hover:bg-[#F0FDFA] text-slate-700 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Alerts */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Module Navigation Tabs (Exact Section 3 Hierarchy) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[#E2E8F0]">
        {[
          { id: 'dashboard', label: 'Payroll Dashboard', icon: TrendingUp },
          { id: 'periods', label: 'Payroll Runs', icon: Calendar },
          { id: 'records', label: 'Processed Records', icon: FileText },
          { id: 'structures', label: 'Salary Structures', icon: Sliders },
          { id: 'components', label: 'Salary Components', icon: DollarSign },
          { id: 'assignments', label: 'Employee Salary', icon: CreditCard },
          { id: 'adjustments', label: 'Controlled Adjustments', icon: DollarSign },
          { id: 'exceptions', label: 'Audit Exceptions', icon: AlertTriangle },
          { id: 'compliance', label: 'Compliance (PF/ESI/TDS/PT)', icon: ShieldCheck },
          { id: 'payslips', label: 'Payslips', icon: Receipt },
          { id: 'reimbursements', label: 'Reimbursements', icon: Receipt },
          { id: 'loans', label: 'Loans & Advances', icon: Building },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-[#0D9488] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0D9488] hover:bg-[#F0FDFA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              {tab.id === 'exceptions' && exceptions.filter((e) => e.status === 'OPEN' && e.severity === 'BLOCKING').length > 0 && (
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse ml-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {/* VIEW 1: PAYROLL DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Current Period</span>
              <p className="text-2xl font-black text-slate-900 mt-1.5">{selectedPeriodDetail?.periodCode || selectedPeriod?.periodCode || 'PAY-2026-10'}</p>
              <span className={`inline-block w-fit mt-2 px-2.5 py-0.5 rounded text-xs font-bold ${
                selectedPeriodDetail?.status === 'FINALIZED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}>
                {selectedPeriodDetail?.status || 'DRAFT'}
              </span>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Gross Payroll</span>
              <p className="text-2xl font-black text-slate-900 mt-1.5">₹{(selectedPeriodDetail?.totalGrossPay || 0).toLocaleString()}</p>
              <span className="text-xs text-slate-600 font-medium mt-1.5 block">Staff Processed: {selectedPeriodDetail?.recordsCount || 0}</span>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Statutory & Other Deductions</span>
              <p className="text-2xl font-black text-rose-600 mt-1.5">-₹{(selectedPeriodDetail?.totalDeductions || 0).toLocaleString()}</p>
              <span className="text-xs text-slate-600 font-medium mt-1.5 block">EPF + ESIC + PT + TDS + Loans</span>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs flex flex-col justify-between h-full">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Total Net Disbursement</span>
              <p className="text-2xl font-black text-[#0D9488] mt-1.5">₹{(selectedPeriodDetail?.totalNetPay || 0).toLocaleString()}</p>
              <span className="text-xs text-emerald-700 font-semibold mt-1.5 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Ready for Electronic Export
              </span>
            </div>
          </div>

          {/* Quick Execution Banner */}
          {selectedPeriod && (
            <div className="bg-white border border-[#E2E8F0] border-l-4 border-l-[#0D9488] rounded-2xl p-6 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-5">
              <div className="space-y-2 max-w-xl">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono uppercase px-2.5 py-0.5 rounded-lg bg-[#F0FDFA] text-[#0D9488] border border-[#0D9488]/25 font-bold">
                    Active Period: {selectedPeriod.periodCode}
                  </span>
                  <span className={`text-xs font-bold uppercase px-2.5 py-0.5 rounded-lg ${
                    selectedPeriod.status === 'FINALIZED'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : selectedPeriod.status === 'APPROVED'
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}>
                    {selectedPeriod.status}
                  </span>
                </div>
                <h3 className="text-lg font-black tracking-tight text-slate-900">
                  Execute Payroll Calculation &amp; Sign-off
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Calculates attendance LOP, overtime, statutory PF/ESIC/PT/TDS deductions, flags exceptions, and publishes employee payslips.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleProcessPeriod(selectedPeriod.id)}
                  disabled={processing || selectedPeriod.status === 'FINALIZED'}
                  className="px-4 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-45 text-white text-sm font-bold rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Calculate Payroll</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleApprovePeriod(selectedPeriod.id)}
                  disabled={processing || selectedPeriod.status === 'APPROVED' || selectedPeriod.status === 'FINALIZED'}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-sm font-bold rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Approve Run</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleFinalizePeriod(selectedPeriod.id)}
                  disabled={processing || selectedPeriod.status === 'FINALIZED'}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-sm font-bold rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>Finalize &amp; Lock</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedPeriodDetail?.records?.length}
                  onClick={() => downloadBillCycleExcel(selectedPeriodDetail, user?.companyName || 'Growth India Enterprise')}
                  className="px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 text-emerald-800 border border-emerald-200 text-sm font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Download Complete Bill Cycle Excel (.xlsx)"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Bill Cycle Excel</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedPeriodDetail?.records?.length}
                  onClick={() => downloadBillCyclePdf(selectedPeriodDetail, user?.companyName || 'Growth India Enterprise')}
                  className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-45 text-slate-800 border border-slate-300 text-sm font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Download Complete Bill Cycle PDF"
                >
                  <Download className="w-4 h-4" />
                  <span>Bill Cycle PDF</span>
                </button>

                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('attendance')}
                    className="px-3.5 py-2.5 bg-[#F0FDFA] hover:bg-teal-100 text-[#0D9488] border border-[#0D9488]/30 text-sm font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="View & Sync Workforce Attendance & Leaves"
                  >
                    <Clock className="w-4 h-4" />
                    <span>Attendance &amp; Leaves</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: PAYROLL RUNS / PERIODS */}
      {activeTab === 'periods' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Period Code</th>
                  <th className="py-3 px-4">Month / Year</th>
                  <th className="py-3 px-4">Staff Count</th>
                  <th className="py-3 px-4">Gross Total</th>
                  <th className="py-3 px-4">Net Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {periods.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900">{p.periodCode}</td>
                    <td className="py-3 px-4">{p.month} / {p.year}</td>
                    <td className="py-3 px-4">{p.recordsCount || p.totalEmployees}</td>
                    <td className="py-3 px-4 font-semibold">₹{(p.totalGrossPay || p.totalGross || 0).toLocaleString()}</td>
                    <td className="py-3 px-4 font-black text-[#0D9488]">₹{(p.totalNetPay || p.totalNet || 0).toLocaleString()}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        p.status === 'FINALIZED' ? 'bg-emerald-50 text-emerald-700' : p.status === 'APPROVED' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPeriod(p);
                          loadPeriodDetail(p.id);
                          setActiveTab('records');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#0D9488] hover:text-white font-bold text-[11px] transition-colors cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: PROCESSED RECORDS */}
      {activeTab === 'records' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400">Inspecting Period</span>
              <p className="text-base font-black text-slate-900">{selectedPeriodDetail?.periodCode || selectedPeriod?.periodCode || 'None'}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Search staff name or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="px-3 py-1.5 border border-[#E2E8F0] rounded-xl text-xs w-64 focus:outline-none focus:border-[#0D9488]"
              />
              <button
                type="button"
                disabled={!selectedPeriodDetail?.records?.length}
                onClick={() => downloadBillCycleExcel(selectedPeriodDetail, user?.companyName || 'Growth India Enterprise')}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white disabled:opacity-40 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={!selectedPeriodDetail?.records?.length}
                onClick={() => downloadBillCyclePdf(selectedPeriodDetail, user?.companyName || 'Growth India Enterprise')}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-800 text-slate-700 hover:text-white disabled:opacity-40 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Bill Cycle PDF</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Base CTC</th>
                  <th className="py-3 px-4">Pay / LOP Days</th>
                  <th className="py-3 px-4">LOP Deduction</th>
                  <th className="py-3 px-4">Gross Earnings</th>
                  <th className="py-3 px-4">Deductions</th>
                  <th className="py-3 px-4">Reimbursements</th>
                  <th className="py-3 px-4">Net Salary</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {((selectedPeriodDetail?.records || []) as any[])
                  .filter((r) =>
                    !searchTerm ||
                    r.employee?.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    r.employee?.employeeId?.toLowerCase().includes(searchTerm.toLowerCase())
                  )
                  .map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 block">{r.employee?.fullName}</span>
                        <span className="text-[10px] font-mono text-slate-400">{r.employee?.employeeId}</span>
                      </td>
                      <td className="py-3 px-4">₹{r.baseSalary?.toLocaleString()}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                        {r.payableDays ?? 26}d / <span className={r.lopDays > 0 ? 'text-rose-600 font-bold' : 'text-slate-500'}>{r.lopDays ?? 0} LOP</span>
                      </td>
                      <td className="py-3 px-4 text-rose-600">-₹{r.lopDeduction?.toLocaleString()}</td>
                      <td className="py-3 px-4 font-semibold">₹{r.grossPay?.toLocaleString()}</td>
                      <td className="py-3 px-4 text-rose-600">-₹{r.totalDeductions?.toLocaleString()}</td>
                      <td className="py-3 px-4 text-emerald-600">+₹{r.reimbursements?.toLocaleString()}</td>
                      <td className="py-3 px-4 font-black text-[#0D9488]">₹{r.netPay?.toLocaleString()}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            downloadPayslipPdf(
                              {
                                ...r,
                                periodCode: selectedPeriodDetail?.periodCode,
                                payslipNumber: r.payslip?.payslipNumber || `DRAFT-${r.employee?.employeeId}`,
                              },
                              user?.companyName || 'Growth India Enterprise'
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#0D9488]/10 hover:bg-[#0D9488] text-[#0D9488] hover:text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const status = await sharePayslipSummary(
                              { ...r, periodCode: selectedPeriodDetail?.periodCode },
                              user?.companyName || 'Growth India Enterprise'
                            );
                            setSuccessMessage(status === 'shared' ? 'Payslip shared!' : 'Payslip summary copied to clipboard for sharing!');
                            setTimeout(() => setSuccessMessage(null), 3000);
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-700 text-slate-600 hover:text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center"
                          title="Copy / Share Payslip Summary"
                        >
                          <Share2 className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 4: SALARY STRUCTURES */}
      {activeTab === 'structures' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">Salary Structures (Pay Templates)</h3>
              <p className="text-xs text-slate-600 max-w-2xl">
                Salary Structures define grade-wise CTC templates (e.g., Executive, Tech, Intern) and link which Earnings &amp; Deductions apply when you assign a salary to an employee.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingStructId(null);
                setStructCode('');
                setStructName('');
                setStructDesc('');
                setStructCompIds(components.map((c) => c.id));
                setShowStructModal(true);
              }}
              className="px-4 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-sm font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Structure</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {structures.map((s) => (
              <div key={s.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#0D9488] bg-[#0D9488]/10 px-2.5 py-0.5 rounded">
                      {s.code}
                    </span>
                    <span className="text-xs font-bold uppercase text-slate-500">
                      {s._count?.assignments || 0} Staff Assigned
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{s.name}</h3>
                    <p className="text-xs text-slate-600 mt-1">{s.description || 'Indian corporate grade structure'}</p>
                  </div>

                  {/* Linked Components Preview */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Linked Components ({s.components?.length || 0})
                    </span>
                    {s.components && s.components.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {s.components.map((sc: any) => (
                          <span
                            key={sc.id}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                              sc.component?.type === 'DEDUCTION'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {sc.component?.name || sc.component?.code}
                            {sc.component?.percentageValue ? ` (${sc.component.percentageValue}%)` : ''}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No components linked yet — click Edit to link components.</p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStructId(s.id);
                      setStructCode(s.code || "");
                      setStructName(s.name);
                      setStructDesc(s.description || '');
                      setStructCompIds((s.components || []).map((sc: any) => sc.componentId || sc.component?.id).filter(Boolean));
                      setShowStructModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Structure</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAssignStructId(s.id);
                      setShowAssignModal(true);
                    }}
                    className="text-[#0D9488] font-bold hover:underline cursor-pointer"
                  >
                    Assign to Employee &rarr;
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 5: SALARY COMPONENTS */}
      {activeTab === 'components' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">Salary Components (Earnings &amp; Deductions)</h3>
              <p className="text-xs text-slate-600 max-w-2xl">
                Building blocks of every payslip. You can edit existing percentages or add custom components like Medical Allowance, LTA, Meal Voucher, Shift Allowance, Gratuity, or Labour Welfare Fund.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCompId(null);
                setCompCode('');
                setCompName('');
                setCompType('EARNING');
                setCompCalcType('FIXED');
                setCompPct(10);
                setCompTaxable(true);
                setCompStatutory(false);
                setShowCompModal(true);
              }}
              className="px-4 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-sm font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Component</span>
            </button>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Calculation Method</th>
                  <th className="py-3 px-4">Taxable</th>
                  <th className="py-3 px-4">Statutory</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {components.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.code}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{c.name}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        c.type === 'EARNING' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}>
                        {c.type}
                      </span>
                    </td>
                    <td className="py-3 px-4">{c.calculationType} ({c.percentageValue ? `${c.percentageValue}%` : 'Standard'})</td>
                    <td className="py-3 px-4 font-semibold">{c.isTaxable ? 'YES' : 'NO'}</td>
                    <td className="py-3 px-4 font-semibold">{c.isStatutory ? 'YES' : 'NO'}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCompId(c.id);
                          setCompCode(c.code);
                          setCompName(c.name);
                          setCompType((c.type as any) === 'DEDUCTION' ? 'DEDUCTION' : 'EARNING');
                          setCompCalcType((c.calculationType as any) || 'FIXED');
                          setCompPct(c.percentageValue || 0);
                          setCompTaxable(Boolean(c.isTaxable));
                          setCompStatutory(Boolean(c.isStatutory));
                          setShowCompModal(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#0D9488] hover:text-white text-slate-700 font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 6: EMPLOYEE SALARY ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-xs">
            <span className="text-sm font-bold text-slate-800">Active Employee Salary Structures ({assignments.length})</span>
            <button
              type="button"
              onClick={() => {
                if (!assignStructId && structures[0]?.id) setAssignStructId(structures[0].id);
                setShowAssignModal(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Assign Salary</span>
            </button>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Structure</th>
                  <th className="py-3 px-4">Annual Base CTC</th>
                  <th className="py-3 px-4">Monthly Gross</th>
                  <th className="py-3 px-4">Effective From</th>
                  <th className="py-3 px-4">Bank Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {assignments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">{a.employee?.fullName}</span>
                      <span className="text-[10px] font-mono text-slate-400">{a.employee?.employeeId}</span>
                    </td>
                    <td className="py-3 px-4">{a.structure?.name}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">₹{((a.baseCtcAnnual || a.annualCtc || 0)).toLocaleString()}</td>
                    <td className="py-3 px-4 font-black text-[#0D9488]">₹{((a.grossSalaryMonthly || a.monthlyCtc || 0)).toLocaleString()}</td>
                    <td className="py-3 px-4 font-mono">{new Date(a.effectiveFrom).toLocaleDateString()}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{a.employee?.bankAccountNumber || 'N/A'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 7: CONTROLLED ADJUSTMENTS */}
      {activeTab === 'adjustments' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Period</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {adjustments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      No controlled adjustments recorded. Click &quot;Add Adjustment&quot; above.
                    </td>
                  </tr>
                ) : (
                  adjustments.map((adj) => (
                    <tr key={adj.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-slate-900">{adj.employeeName || adj.employeeId}</td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                          {adj.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-black text-slate-900">₹{adj.amount.toLocaleString()}</td>
                      <td className="py-3 px-4 text-slate-600 truncate max-w-xs">{adj.reason}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{adj.effectivePeriodCode}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          adj.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700' : adj.status === 'REJECTED' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                        }`}>
                          {adj.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {adj.status === 'PENDING' && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleReviewAdjustment(adj.id, 'APPROVED')}
                              className="px-2 py-1 bg-emerald-600 text-white rounded-lg font-bold text-[10px]"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewAdjustment(adj.id, 'REJECTED')}
                              className="px-2 py-1 bg-rose-600 text-white rounded-lg font-bold text-[10px]"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 8: AUDIT EXCEPTIONS */}
      {activeTab === 'exceptions' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-xs flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Blocking Anomaly & Audit Exception Register</h3>
              <p className="text-xs text-slate-500">Unresolved blocking exceptions will halt period sign-off</p>
            </div>
            <span className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-1 rounded-xl">
              {exceptions.filter((e) => e.status === 'OPEN' && e.severity === 'BLOCKING').length} Blocking Open
            </span>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {exceptions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No audit exceptions detected. Payroll run is clean.
                    </td>
                  </tr>
                ) : (
                  exceptions.map((exc) => (
                    <tr key={exc.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          exc.severity === 'BLOCKING' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {exc.severity}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-800">{exc.exceptionType}</td>
                      <td className="py-3 px-4 font-semibold">{exc.employeeName || 'Period Wide'}</td>
                      <td className="py-3 px-4 text-slate-600 truncate max-w-sm">{exc.reason}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          exc.status === 'OPEN' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                        }`}>
                          {exc.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {exc.status === 'OPEN' && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleResolveException(exc.id, 'RESOLVE')}
                              className="px-2 py-1 bg-[#0D9488] text-white rounded-lg font-bold text-[10px]"
                            >
                              Resolve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResolveException(exc.id, 'WAIVE')}
                              className="px-2 py-1 border border-slate-200 text-slate-600 rounded-lg font-bold text-[10px]"
                            >
                              Waive
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 9: STATUTORY COMPLIANCE (PF / ESI / TDS / PT) */}
      {activeTab === 'compliance' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Versioned Statutory Rule Engine</h3>
              <p className="text-xs text-slate-500">Configurable rate schedules for PF, ESI, TDS provisional slabs, and State PT</p>
            </div>
            <button
              type="button"
              onClick={() => setShowRuleModal(true)}
              className="px-3.5 py-2 bg-[#0D9488] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 self-start md:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Configure Statutory Rule</span>
            </button>
          </div>

          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2">
            {(['PF', 'ESI', 'TDS', 'PT'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setComplianceType(type)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  complianceType === type ? 'bg-[#0D9488] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {type === 'PF' ? 'Employees Provident Fund (PF)' : type === 'ESI' ? 'Employees State Insurance (ESI)' : type === 'TDS' ? 'Tax Deducted at Source (TDS)' : 'Professional Tax (PT)'}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Jurisdiction / State</th>
                  <th className="py-3 px-4">Employee Rate</th>
                  <th className="py-3 px-4">Employer Rate</th>
                  <th className="py-3 px-4">Ceiling / Cap</th>
                  <th className="py-3 px-4">Wage Threshold</th>
                  <th className="py-3 px-4">Version</th>
                  <th className="py-3 px-4">Effective Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {statutoryRules.filter((r) => r.ruleType === complianceType).map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-bold text-slate-900">{r.state || 'All India'}</td>
                    <td className="py-3 px-4 font-black text-slate-800">{r.employeeRate}%</td>
                    <td className="py-3 px-4">{r.employerRate ? `${r.employerRate}%` : '—'}</td>
                    <td className="py-3 px-4">{r.ceiling ? `₹${r.ceiling.toLocaleString()}` : 'No cap'}</td>
                    <td className="py-3 px-4">{r.threshold ? `₹${r.threshold.toLocaleString()}` : 'None'}</td>
                    <td className="py-3 px-4 font-mono font-bold text-[#0D9488]">v{r.version}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{new Date(r.effectiveFrom).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 10: PAYSLIPS */}
      {activeTab === 'payslips' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Payslip #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Period</th>
                  <th className="py-3 px-4">Gross Earnings</th>
                  <th className="py-3 px-4">Deductions</th>
                  <th className="py-3 px-4">Net Salary</th>
                  <th className="py-3 px-4">Published</th>
                  <th className="py-3 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {payslips.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.payslipNumber}</td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">{p.employee?.fullName}</span>
                      <span className="text-[10px] font-mono text-slate-400">{p.employee?.employeeId}</span>
                    </td>
                    <td className="py-3 px-4 font-mono">{p.periodCode}</td>
                    <td className="py-3 px-4">₹{p.grossEarnings?.toLocaleString()}</td>
                    <td className="py-3 px-4 text-rose-600">-₹{p.totalDeductions?.toLocaleString()}</td>
                    <td className="py-3 px-4 font-black text-[#0D9488]">₹{p.netSalary?.toLocaleString()}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                        Published
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedPayslip(p)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#0D9488] hover:text-white font-bold text-[11px] transition-colors cursor-pointer"
                      >
                        View Slip
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadPayslipPdf(p, user?.companyName || 'Growth India Enterprise')}
                        className="px-2.5 py-1 rounded-lg bg-[#0D9488]/10 hover:bg-[#0D9488] text-[#0D9488] hover:text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const status = await sharePayslipSummary(p, user?.companyName || 'Growth India Enterprise');
                          setSuccessMessage(status === 'shared' ? 'Payslip shared!' : 'Payslip summary copied to clipboard for sharing!');
                          setTimeout(() => setSuccessMessage(null), 3000);
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-700 text-slate-600 hover:text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center"
                        title="Share Payslip"
                      >
                        <Share2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 11 & 12: REIMBURSEMENTS & LOANS */}
      {activeTab === 'reimbursements' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-xs">
            <span className="text-sm font-bold text-slate-800">Reimbursement Claims ({reimbursements.length})</span>
            <button
              type="button"
              onClick={() => setShowReimbModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Submit Claim</span>
            </button>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Claim #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {reimbursements.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.claimNumber}</td>
                    <td className="py-3 px-4">{c.employee?.fullName}</td>
                    <td className="py-3 px-4">{c.category}</td>
                    <td className="py-3 px-4 font-bold text-[#0D9488]">₹{c.amount.toLocaleString()}</td>
                    <td className="py-3 px-4 text-slate-600">{c.title || c.description}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        String(c.status) === 'APPROVED' || String(c.status) === 'PAID'
                          ? 'bg-emerald-50 text-emerald-700'
                          : c.status === 'REJECTED'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {c.status === 'SUBMITTED' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReviewReimbursement(c.id, 'APPROVE')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white font-bold text-xs transition-colors cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewReimbursement(c.id, 'REJECT')}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white font-bold text-xs transition-colors cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'loans' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-xs">
            <span className="text-sm font-bold text-slate-800">Active Employee Loans & Advances ({loans.length})</span>
            <button
              type="button"
              onClick={() => setShowLoanModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Issue Loan / Advance</span>
            </button>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-3 px-4">Loan #</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Principal</th>
                  <th className="py-3 px-4">Monthly EMI</th>
                  <th className="py-3 px-4">Balance Remaining</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {loans.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{l.loanNumber}</td>
                    <td className="py-3 px-4">{l.employee?.fullName}</td>
                    <td className="py-3 px-4">₹{l.principalAmount.toLocaleString()}</td>
                    <td className="py-3 px-4 font-bold text-rose-600">₹{l.monthlyInstallment.toLocaleString()}</td>
                    <td className="py-3 px-4 font-black text-slate-900">₹{l.totalBalanceRemaining.toLocaleString()}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        String(l.status) === 'CLOSED' || String(l.status) === 'COMPLETED' ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'
                      }`}>
                        {l.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: NEW PAYROLL RUN */}
      {showNewPeriodModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Initialize Monthly Payroll Period</h3>
            <p className="text-xs text-slate-500">Sets up a new calculation period for all eligible employees.</p>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-bold text-slate-700">Month (1 - 12)</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={newMonth}
                  onChange={(e) => setNewMonth(Number(e.target.value))}
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700">Year</label>
                <input
                  type="number"
                  value={newYear}
                  onChange={(e) => setNewYear(Number(e.target.value))}
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewPeriodModal(false)}
                className="px-4 py-2 border border-[#E2E8F0] text-slate-600 rounded-xl font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreatePeriod}
                disabled={processing}
                className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer"
              >
                Create Period
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ASSIGN SALARY STRUCTURE */}
      {showAssignModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form noValidate onSubmit={handleAssignStructure} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Assign Salary Structure to Employee</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Employee ID or Code</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. GI-EMP-000002"
                  value={assignEmpId}
                  onChange={(e) => setAssignEmpId(e.target.value)}
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700">Select Structure</label>
                <select
                  value={assignStructId}
                  onChange={(e) => setAssignStructId(e.target.value)}
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold bg-white"
                >
                  {structures.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700">Annual Base CTC (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={assignCtc}
                  onChange={(e) => setAssignCtc(Number(e.target.value))}
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="px-4 py-2 border border-[#E2E8F0] text-slate-600 rounded-xl font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processing}
                className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer"
              >
                Save Assignment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: ADD CONTROLLED ADJUSTMENT */}
      {showAdjustmentModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form noValidate onSubmit={handleCreateAdjustment} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Add Controlled Payroll Adjustment</h3>
            <p className="text-xs text-slate-500">Every manual adjustment requires explicit reason and approval workflow.</p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Employee ID</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. GI-EMP-000002"
                  value={adjEmpId}
                  onChange={(e) => setAdjEmpId(e.target.value)}
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-mono font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Adjustment Type</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value)}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold bg-white"
                  >
                    <option value="BONUS">Bonus (Earning)</option>
                    <option value="COMMISSION">Commission (Earning)</option>
                    <option value="INCENTIVE">Incentive (Earning)</option>
                    <option value="ARREAR">Arrear (Earning)</option>
                    <option value="ADVANCE">Advance (Deduction)</option>
                    <option value="ONE_TIME_DEDUCTION">One-time Deduction</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">Audit Reason</label>
                <textarea
                  required
                  rows={2}
                  placeholder="Mandatory justification for this adjustment"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdjustmentModal(false)}
                className="px-4 py-2 border border-[#E2E8F0] text-slate-600 rounded-xl font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processing}
                className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer"
              >
                Submit Adjustment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: STATUTORY RULE CONFIGURATION */}
      {showRuleModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form noValidate onSubmit={handleCreateRule} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Configure Versioned Statutory Rule</h3>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Rule Type</label>
                  <select
                    value={ruleType}
                    onChange={(e) => setRuleType(e.target.value as any)}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold bg-white"
                  >
                    <option value="PF">EPF (Provident Fund)</option>
                    <option value="ESI">ESIC (State Insurance)</option>
                    <option value="TDS">TDS (Income Tax)</option>
                    <option value="PT">Professional Tax (PT)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">State / Territory</label>
                  <input
                    type="text"
                    value={ruleState}
                    onChange={(e) => setRuleState(e.target.value)}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Employee Rate (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ruleEmpRate}
                    onChange={(e) => setRuleEmpRate(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Employer Rate (%)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ruleEmprRate}
                    onChange={(e) => setRuleEmprRate(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Wage Ceiling (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ruleCeiling}
                    onChange={(e) => setRuleCeiling(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Wage Threshold (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ruleThreshold}
                    onChange={(e) => setRuleThreshold(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRuleModal(false)}
                className="px-4 py-2 border border-[#E2E8F0] text-slate-600 rounded-xl font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processing}
                className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer"
              >
                Save Versioned Rule
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 5: OFFICIAL PAYSLIP DETAIL MODAL */}
      {selectedPayslip && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-8 space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-[10px] font-mono text-[#0D9488] font-black uppercase">Growth India Technologies Enterprise</span>
                <h3 className="text-xl font-black text-slate-900">Official Payslip Statement</h3>
                <p className="text-xs text-slate-500 font-mono">Period: {selectedPayslip.periodCode} • {selectedPayslip.payslipNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayslip(null)}
                className="text-slate-400 hover:text-slate-600 p-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Employee Details</span>
                <p className="font-bold text-slate-900 mt-0.5">{selectedPayslip.employee?.fullName}</p>
                <p className="text-slate-500 font-mono">{selectedPayslip.employee?.employeeId} • {selectedPayslip.employee?.designation}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Statutory & Bank</span>
                <p className="font-mono text-slate-700 mt-0.5">PAN: {selectedPayslip.employee?.panNumber || 'N/A'}</p>
                <p className="font-mono text-slate-700">Bank: {selectedPayslip.employee?.bankAccountNumber || 'Direct Transfer'}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <h4 className="font-bold uppercase text-slate-600 text-[10px] border-b border-slate-200 pb-1.5">Earnings Breakdown</h4>
                {selectedPayslip.payrollRecord?.earningsItems?.length > 0 ? (
                  selectedPayslip.payrollRecord.earningsItems.map((e: any) => (
                    <div key={e.id} className="flex justify-between">
                      <span className="text-slate-600">{e.componentName}</span>
                      <span className="font-bold text-slate-900 font-mono">₹{(e.actualAmount || 0).toLocaleString()}</span>
                    </div>
                  ))
                ) : null}
                {(selectedPayslip.payrollRecord?.reimbursements || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Approved Reimbursements</span>
                    <span className="font-bold font-mono">+₹{selectedPayslip.payrollRecord.reimbursements.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-slate-200 font-bold">
                  <span className="text-slate-900">Gross Earnings</span>
                  <span className="font-black text-[#0D9488] font-mono">₹{selectedPayslip.grossEarnings?.toLocaleString()}</span>
                </div>
              </div>

              <div className="space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <h4 className="font-bold uppercase text-slate-600 text-[10px] border-b border-slate-200 pb-1.5">Statutory & Other Deductions</h4>
                {selectedPayslip.payrollRecord?.deductionItems?.length > 0 ? (
                  selectedPayslip.payrollRecord.deductionItems.map((d: any) => (
                    <div key={d.id} className="flex justify-between">
                      <span className="text-slate-600">{d.componentName}</span>
                      <span className="font-bold text-slate-900 font-mono">₹{(d.amount || 0).toLocaleString()}</span>
                    </div>
                  ))
                ) : null}
                <div className="flex justify-between pt-2 border-t border-slate-200 font-bold">
                  <span className="text-slate-900">Total Deductions</span>
                  <span className="font-black text-rose-600 font-mono">-₹{selectedPayslip.totalDeductions?.toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-[#0D9488]/10 border border-[#0D9488]/30 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-[#0D9488]">Net Disbursed Salary</span>
                <h4 className="text-2xl font-black text-slate-900 mt-0.5">₹{selectedPayslip.netSalary?.toLocaleString()}</h4>
                <p className="text-xs text-slate-600 italic mt-0.5">{selectedPayslip.netSalaryWords || selectedPayslip.netPayInWords}</p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-black bg-[#0D9488] text-white">
                Tamper-Proof
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const status = await sharePayslipSummary(selectedPayslip, user?.companyName || 'Growth India Enterprise');
                  setSuccessMessage(status === 'shared' ? 'Payslip shared!' : 'Payslip summary copied to clipboard for sharing!');
                  setTimeout(() => setSuccessMessage(null), 3000);
                }}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
              <button
                type="button"
                onClick={() => downloadPayslipPdf(selectedPayslip, user?.companyName || 'Growth India Enterprise')}
                className="px-4 py-2 border border-[#0D9488] text-[#0D9488] hover:bg-[#F0FDFA] rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPayslip(null)}
                className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: SUBMIT REIMBURSEMENT CLAIM */}
      {showReimbModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReimbursement} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Submit Expense Reimbursement</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Employee ID (e.g. emp-gamm-05419)</label>
                <input
                  type="text"
                  required
                  value={reimbEmpId}
                  onChange={(e) => setReimbEmpId(e.target.value)}
                  placeholder="Enter employee ID..."
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Category</label>
                  <select
                    value={reimbCategory}
                    onChange={(e) => setReimbCategory(e.target.value)}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  >
                    <option value="TRAVEL">Travel</option>
                    <option value="FOOD">Food & Meals</option>
                    <option value="MEDICAL">Medical</option>
                    <option value="EQUIPMENT">Equipment / WFH</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={reimbAmount}
                    onChange={(e) => setReimbAmount(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">Title / Description</label>
                <input
                  type="text"
                  required
                  value={reimbTitle}
                  onChange={(e) => setReimbTitle(e.target.value)}
                  placeholder="e.g. Client site travel cab fare"
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowReimbModal(false)} className="px-4 py-2 text-slate-600 font-bold text-xs cursor-pointer">Cancel</button>
              <button type="submit" disabled={processing} className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer">Submit Claim</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 7: ISSUE LOAN / ADVANCE */}
      {showLoanModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateLoan} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Issue Employee Loan / Salary Advance</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700">Employee ID (e.g. emp-gamm-05419)</label>
                <input
                  type="text"
                  required
                  value={loanEmpId}
                  onChange={(e) => setLoanEmpId(e.target.value)}
                  placeholder="Enter employee ID..."
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700">Principal (₹)</label>
                  <input
                    type="number"
                    min={100}
                    required
                    value={loanPrincipal}
                    onChange={(e) => setLoanPrincipal(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Monthly EMI (₹)</label>
                  <input
                    type="number"
                    min={100}
                    required
                    value={loanEmi}
                    onChange={(e) => setLoanEmi(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Tenure (Months)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={loanTenure}
                    onChange={(e) => setLoanTenure(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700">Purpose (Optional)</label>
                <input
                  type="text"
                  value={loanPurpose}
                  onChange={(e) => setLoanPurpose(e.target.value)}
                  placeholder="e.g. Medical emergency advance"
                  className="w-full mt-1 px-3 py-2 border border-[#E2E8F0] rounded-xl"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowLoanModal(false)} className="px-4 py-2 text-slate-600 font-bold text-xs cursor-pointer">Cancel</button>
              <button type="submit" disabled={processing} className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer">Disburse Loan</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 8: CREATE / EDIT SALARY STRUCTURE */}
      {showStructModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveStructure} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">
              {editingStructId ? 'Edit Salary Structure' : 'Create New Salary Structure'}
            </h3>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Structure Code *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingStructId)}
                    placeholder="e.g. STR-SALES"
                    value={structCode}
                    onChange={(e) => setStructCode(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Structure Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter structure name"
                    value={structName}
                    onChange={(e) => setStructName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Description</label>
                <input
                  type="text"
                  placeholder="Enter description"
                  value={structDesc}
                  onChange={(e) => setStructDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1.5">Link Salary Components</label>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                  {components.map((c) => {
                    const checked = structCompIds.includes(c.id);
                    return (
                      <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer p-1 hover:bg-white rounded">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setStructCompIds((prev) =>
                              checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                            )
                          }
                        />
                        <span className="font-semibold text-slate-800 truncate">{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowStructModal(false)} className="px-4 py-2 text-slate-600 font-bold text-xs cursor-pointer">Cancel</button>
              <button type="submit" disabled={processing} className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer">
                {editingStructId ? 'Update Structure' : 'Create Structure'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 9: CREATE / EDIT SALARY COMPONENT */}
      {showCompModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveComponent} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">
              {editingCompId ? 'Edit Salary Component' : 'Add Salary Component'}
            </h3>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Code *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingCompId)}
                    placeholder="e.g. MEDICAL"
                    value={compCode}
                    onChange={(e) => setCompCode(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Type *</label>
                  <select
                    value={compType}
                    onChange={(e) => setCompType(e.target.value as any)}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  >
                    <option value="EARNING">EARNING</option>
                    <option value="DEDUCTION">DEDUCTION</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Component Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Enter component name"
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Calculation Method</label>
                  <select
                    value={compCalcType}
                    onChange={(e) => setCompCalcType(e.target.value as any)}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  >
                    <option value="FIXED">FIXED</option>
                    <option value="PERCENTAGE">PERCENTAGE</option>
                    <option value="FORMULA">FORMULA</option>
                  </select>
                </div>
                {compCalcType === 'PERCENTAGE' && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Percentage (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={compPct}
                      onChange={(e) => setCompPct(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                    />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={compTaxable} onChange={(e) => setCompTaxable(e.target.checked)} />
                  <span>Taxable</span>
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={compStatutory} onChange={(e) => setCompStatutory(e.target.checked)} />
                  <span>Statutory Compliance</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCompModal(false)} className="px-4 py-2 text-slate-600 font-bold text-xs cursor-pointer">Cancel</button>
              <button type="submit" disabled={processing} className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer">
                {editingCompId ? 'Update Component' : 'Add Component'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 10: ATTENDANCE & LOP DEDUCTION POLICY */}
      {showPolicyModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSavePolicy} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Attendance Automation &amp; LOP Deduction Rules</h3>
            <p className="text-xs text-slate-500">Customize how missing punches, absent days, half-days, and overtime affect monthly payroll.</p>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">LOP Calculation Base</label>
                  <select
                    value={policyLopMode}
                    onChange={(e) => setPolicyLopMode(e.target.value as any)}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  >
                    <option value="WORKING_DAYS">Working Days / Month</option>
                    <option value="CALENDAR_DAYS">Calendar Days (30/31)</option>
                    <option value="PAYABLE_DAYS">Payable Days (Excl. Weekends)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Working Days / Month</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={policyWorkingDays}
                    onChange={(e) => setPolicyWorkingDays(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Half-Day LOP Ratio</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={1}
                    value={policyHalfDayRatio}
                    onChange={(e) => setPolicyHalfDayRatio(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">OT Rate / Hr (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={policyOtRate}
                    onChange={(e) => setPolicyOtRate(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">OT Multiplier</label>
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    value={policyOtMult}
                    onChange={(e) => setPolicyOtMult(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl font-bold"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2.5 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policyAutoAbsent}
                    onChange={(e) => setPolicyAutoAbsent(e.target.checked)}
                  />
                  <span>Auto-mark Absent on missed working days (no punch-in &amp; no approved leave)</span>
                </label>
                <label className="flex items-center gap-2.5 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policyHoldZero}
                    onChange={(e) => setPolicyHoldZero(e.target.checked)}
                  />
                  <span>Hold pay release if employee has 0 present days in the billing cycle</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowPolicyModal(false)} className="px-4 py-2 text-slate-600 font-bold text-xs cursor-pointer">Cancel</button>
              <button type="submit" disabled={processing} className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer">
                Save Policy
              </button>
            </div>
          </form>
        </div>
      )}

      {excActionModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={submitExceptionAction} className="bg-white border border-[#E2E8F0] rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <h3 className="text-sm font-black text-slate-900">
              {excActionModal.action === 'RESOLVE' ? 'Resolve Payroll Exception' : 'Waive Payroll Exception'}
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {excActionModal.action === 'RESOLVE' ? 'Resolution Notes *' : 'Waiver Justification *'}
              </label>
              <textarea
                rows={3}
                required
                value={excNotesInput}
                onChange={(e) => setExcNotesInput(e.target.value)}
                placeholder="Enter auditable notes..."
                className="w-full px-3 py-2 border border-[#E2E8F0] rounded-xl text-xs focus:border-[#0D9488] outline-hidden"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExcActionModal(null)}
                className="px-4 py-2 text-slate-600 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processing || !excNotesInput.trim()}
                className="px-4 py-2 bg-[#0D9488] text-white rounded-xl font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Confirm {excActionModal.action === 'RESOLVE' ? 'Resolve' : 'Waive'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
