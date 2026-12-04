import { exportRecordsToExcel } from './excel-export';

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatINR(amount: number | undefined | null): string {
  return `₹${Math.round(Number(amount || 0)).toLocaleString('en-IN')}`;
}

function openPrintHtmlWindow(html: string, title: string): boolean {
  const win = window.open('', '_blank', 'width=980,height=760');
  if (!win) {
    return false;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.document.title = title;
  setTimeout(() => {
    win.focus();
    win.print();
  }, 250);
  return true;
}

/**
 * Generates and opens a clean A4 Payslip PDF view for an employee (works for both Finalized Payslips & Processed Records).
 */
export function downloadPayslipPdf(item: any, companyName = 'Growth India Enterprise'): boolean {
  const emp = item.employee || {};
  const record = item.payrollRecord || item;
  const periodCode = item.periodCode || record.periodCode || 'MONTHLY';
  const payslipNumber = item.payslipNumber || `DRAFT-${emp.employeeId || 'EMP'}`;
  const gross = item.grossEarnings ?? item.grossPay ?? record.totalEarnings ?? 0;
  const deductionsTotal = item.totalDeductions ?? record.totalDeductions ?? 0;
  const reimbursements = record.reimbursements ?? 0;
  const netPay = item.netSalary ?? item.netPay ?? record.netPay ?? 0;
  const netWords = item.netSalaryWords || item.netPayInWords || '';

  const earningsItems: Array<{ componentName: string; amount: number }> =
    record.earningsItems?.length > 0
      ? record.earningsItems.map((e: any) => ({
          componentName: e.componentName,
          amount: e.actualAmount ?? e.amount ?? 0,
        }))
      : record.earnings?.length > 0
      ? record.earnings.map((e: any) => ({
          componentName: e.componentName,
          amount: e.amount ?? 0,
        }))
      : [
          { componentName: 'Basic Salary', amount: record.basic ?? Math.round(gross * 0.5) },
          { componentName: 'House Rent Allowance (HRA)', amount: record.hra ?? Math.round(gross * 0.2) },
          { componentName: 'Special Allowance', amount: record.allowances ?? Math.round(gross * 0.3) },
        ];

  const deductionItems: Array<{ componentName: string; amount: number }> =
    record.deductionItems?.length > 0
      ? record.deductionItems.map((d: any) => ({
          componentName: d.componentName,
          amount: d.amount ?? 0,
        }))
      : record.deductions?.length > 0
      ? record.deductions.map((d: any) => ({
          componentName: d.componentName,
          amount: d.amount ?? 0,
        }))
      : [
          { componentName: 'Provident Fund (PF)', amount: record.pfEmployee ?? 0 },
          { componentName: 'Professional Tax (PT)', amount: record.pt ?? 0 },
          { componentName: 'TDS / Income Tax', amount: record.tds ?? 0 },
          ...(record.esiEmployee ? [{ componentName: 'ESIC (0.75%)', amount: record.esiEmployee }] : []),
        ];

  const earningsRows = earningsItems
    .map(
      (e) =>
        `<tr><td>${escapeHtml(e.componentName)}</td><td class="amt">${formatINR(e.amount)}</td></tr>`
    )
    .join('') +
    (reimbursements > 0
      ? `<tr class="reimb"><td>Approved Reimbursements</td><td class="amt">+${formatINR(reimbursements)}</td></tr>`
      : '');

  const deductionRows = deductionItems
    .map(
      (d) =>
        `<tr><td>${escapeHtml(d.componentName)}</td><td class="amt">${formatINR(d.amount)}</td></tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Payslip_${escapeHtml(emp.employeeId || 'Employee')}_${escapeHtml(periodCode)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
    .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 24px; max-width: 780px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0d9488; padding-bottom: 14px; margin-bottom: 18px; }
    .org { font-size: 18px; font-weight: 800; color: #0f172a; }
    .sub { font-size: 11px; color: #0d9488; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; margin-top: 2px; }
    .meta { text-align: right; font-size: 12px; color: #475569; }
    .meta strong { color: #0f172a; display: block; font-size: 13px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-bottom: 18px; font-size: 12px; }
    .grid div p { margin: 3px 0; color: #334155; }
    .grid .label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 4px; }
    .tables { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #e2e8f0; }
    th { background: #f1f5f9; text-align: left; padding: 8px 10px; font-size: 11px; text-transform: uppercase; color: #475569; border-bottom: 1px solid #cbd5e1; }
    td { padding: 7px 10px; border-bottom: 1px solid #f1f5f9; }
    .amt { text-align: right; font-family: monospace; font-weight: 700; }
    .total-row td { background: #f8fafc; font-weight: 800; border-top: 1px solid #cbd5e1; }
    .reimb td { color: #047857; font-weight: 600; }
    .net-box { background: #f0fdfa; border: 1px solid #5eead4; border-radius: 10px; padding: 16px; display: flex; justify-content: space-between; align-items: center; }
    .net-amt { font-size: 24px; font-weight: 900; color: #0f766e; font-family: monospace; }
    .words { font-size: 11px; color: #475569; font-style: italic; margin-top: 4px; }
    .footer { margin-top: 22px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <div class="org">${escapeHtml(companyName)}</div>
        <div class="sub">Official Salary Payslip Statement</div>
      </div>
      <div class="meta">
        <strong>Period: ${escapeHtml(periodCode)}</strong>
        <span>Slip #: ${escapeHtml(payslipNumber)}</span>
      </div>
    </div>

    <div class="grid">
      <div>
        <div class="label">Employee Information</div>
        <p><strong>${escapeHtml(emp.fullName || 'Employee')}</strong> (${escapeHtml(emp.employeeId || 'N/A')})</p>
        <p>Designation: ${escapeHtml(emp.designation || 'Staff')}</p>
        <p>Payable Days: ${escapeHtml(record.payableDays ?? 26)} &bull; LOP Days: ${escapeHtml(record.unpaidDays ?? record.lopDays ?? 0)}</p>
      </div>
      <div>
        <div class="label">Statutory &amp; Bank Details</div>
        <p>PAN: ${escapeHtml(emp.panNumber || 'N/A')}</p>
        <p>Bank A/C: ${escapeHtml(emp.bankAccount || emp.bankAccountNumber || 'Direct Transfer')}</p>
        <p>IFSC: ${escapeHtml(emp.bankIfsc || emp.bankIfscCode || 'N/A')}</p>
      </div>
    </div>

    <div class="tables">
      <table>
        <thead><tr><th>Earnings</th><th class="amt">Amount</th></tr></thead>
        <tbody>
          ${earningsRows}
          <tr class="total-row"><td>Gross Earnings</td><td class="amt">${formatINR(gross)}</td></tr>
        </tbody>
      </table>
      <table>
        <thead><tr><th>Deductions</th><th class="amt">Amount</th></tr></thead>
        <tbody>
          ${deductionRows}
          <tr class="total-row"><td>Total Deductions</td><td class="amt">-${formatINR(deductionsTotal)}</td></tr>
        </tbody>
      </table>
    </div>

    <div class="net-box">
      <div>
        <div class="sub">Net Disbursed Salary</div>
        <div class="net-amt">${formatINR(netPay)}</div>
        ${netWords ? `<div class="words">${escapeHtml(netWords)}</div>` : ''}
      </div>
      <div style="font-size:11px;font-weight:700;color:#047857;background:#fff;padding:6px 12px;border-radius:999px;border:1px solid #a7f3d0;">
        System Verified Statement
      </div>
    </div>

    <div class="footer">
      <span>Generated via Growth India HRM &amp; Payroll Engine</span>
      <span>Computer-generated document — no physical signature required</span>
    </div>
  </div>
</body>
</html>`;

  return openPrintHtmlWindow(html, `Payslip_${emp.employeeId || 'Employee'}_${periodCode}`);
}

/**
 * Copies a shareable payslip summary (and uses Web Share API when available).
 */
export async function sharePayslipSummary(item: any, companyName = 'Growth India Enterprise'): Promise<'shared' | 'copied'> {
  const emp = item.employee || {};
  const record = item.payrollRecord || item;
  const periodCode = item.periodCode || record.periodCode || 'MONTHLY';
  const gross = item.grossEarnings ?? item.grossPay ?? record.totalEarnings ?? 0;
  const deductions = item.totalDeductions ?? record.totalDeductions ?? 0;
  const net = item.netSalary ?? item.netPay ?? record.netPay ?? 0;
  const slipNo = item.payslipNumber || `DRAFT-${emp.employeeId || 'EMP'}`;

  const text = [
    `${companyName} — Salary Payslip (${periodCode})`,
    `Employee: ${emp.fullName || 'Employee'} (${emp.employeeId || 'N/A'})`,
    `Slip #: ${slipNo}`,
    `Gross Earnings: ${formatINR(gross)}`,
    `Total Deductions: ${formatINR(deductions)}`,
    `Net Payable: ${formatINR(net)}`,
  ].join('\n');

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: `Payslip ${periodCode} - ${emp.fullName || ''}`, text });
      return 'shared';
    } catch {
      // Fallback to clipboard if user cancels or share fails
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  }
  return 'copied';
}

/**
 * Exports the complete Bill Cycle / Payroll Period register to an Excel (.xlsx) workbook.
 */
export function downloadBillCycleExcel(periodDetail: any, companyName = 'Growth India Enterprise'): boolean {
  const records: any[] = periodDetail?.records || [];
  if (records.length === 0) return false;

  const rows = records.map((r) => ({
    Period: periodDetail.periodCode,
    Organization: companyName,
    EmployeeID: r.employee?.employeeId || '',
    EmployeeName: r.employee?.fullName || '',
    Designation: r.employee?.designation || '',
    PayableDays: r.payableDays ?? 26,
    LOPDays: r.lopDays ?? r.unpaidDays ?? 0,
    BaseMonthlyCTC: r.baseSalary ?? r.baseGross ?? 0,
    Basic: r.basic ?? 0,
    HRA: r.hra ?? 0,
    SpecialAllowance: r.allowances ?? 0,
    OvertimePay: r.overtimePay ?? 0,
    BonusAdjustments: r.bonus ?? 0,
    LOPDeduction: r.lopDeduction ?? 0,
    GrossEarnings: r.grossPay ?? r.totalEarnings ?? 0,
    PFEmployee: r.pfEmployee ?? 0,
    PFEmployer: r.pfEmployer ?? 0,
    ESIEmployee: r.esiEmployee ?? 0,
    ESIEmployer: r.esiEmployer ?? 0,
    PT: r.pt ?? 0,
    TDS: r.tds ?? 0,
    OtherLoanDeductions: r.otherDeductions ?? 0,
    TotalDeductions: r.totalDeductions ?? 0,
    Reimbursements: r.reimbursements ?? 0,
    NetPay: r.netPay ?? 0,
    Status: r.status || 'PROCESSED',
  }));

  rows.push({
    Period: periodDetail.periodCode,
    Organization: 'TOTAL',
    EmployeeID: `${records.length} Staff`,
    EmployeeName: '',
    Designation: '',
    PayableDays: '' as any,
    LOPDays: records.reduce((s, r) => s + (r.lopDays ?? r.unpaidDays ?? 0), 0),
    BaseMonthlyCTC: records.reduce((s, r) => s + (r.baseSalary ?? r.baseGross ?? 0), 0),
    Basic: records.reduce((s, r) => s + (r.basic ?? 0), 0),
    HRA: records.reduce((s, r) => s + (r.hra ?? 0), 0),
    SpecialAllowance: records.reduce((s, r) => s + (r.allowances ?? 0), 0),
    OvertimePay: records.reduce((s, r) => s + (r.overtimePay ?? 0), 0),
    BonusAdjustments: records.reduce((s, r) => s + (r.bonus ?? 0), 0),
    LOPDeduction: records.reduce((s, r) => s + (r.lopDeduction ?? 0), 0),
    GrossEarnings: records.reduce((s, r) => s + (r.grossPay ?? r.totalEarnings ?? 0), 0),
    PFEmployee: records.reduce((s, r) => s + (r.pfEmployee ?? 0), 0),
    PFEmployer: records.reduce((s, r) => s + (r.pfEmployer ?? 0), 0),
    ESIEmployee: records.reduce((s, r) => s + (r.esiEmployee ?? 0), 0),
    ESIEmployer: records.reduce((s, r) => s + (r.esiEmployer ?? 0), 0),
    PT: records.reduce((s, r) => s + (r.pt ?? 0), 0),
    TDS: records.reduce((s, r) => s + (r.tds ?? 0), 0),
    OtherLoanDeductions: records.reduce((s, r) => s + (r.otherDeductions ?? 0), 0),
    TotalDeductions: records.reduce((s, r) => s + (r.totalDeductions ?? 0), 0),
    Reimbursements: records.reduce((s, r) => s + (r.reimbursements ?? 0), 0),
    NetPay: records.reduce((s, r) => s + (r.netPay ?? 0), 0),
    Status: periodDetail.status || 'DRAFT',
  });

  return exportRecordsToExcel(rows, `Payroll_Bill_Cycle_${periodDetail.periodCode}`, 'Payroll Register');
}

/**
 * Generates and opens a clean landscape PDF print view for the complete Bill Cycle payroll register.
 */
export function downloadBillCyclePdf(periodDetail: any, companyName = 'Growth India Enterprise'): boolean {
  const records: any[] = periodDetail?.records || [];
  if (records.length === 0) return false;

  const totalGross = records.reduce((s, r) => s + (r.grossPay ?? r.totalEarnings ?? 0), 0);
  const totalDed = records.reduce((s, r) => s + (r.totalDeductions ?? 0), 0);
  const totalReimb = records.reduce((s, r) => s + (r.reimbursements ?? 0), 0);
  const totalNet = records.reduce((s, r) => s + (r.netPay ?? 0), 0);

  const tableRows = records
    .map(
      (r) => `<tr>
        <td><strong>${escapeHtml(r.employee?.fullName)}</strong><br/><span style="color:#64748b;font-size:10px">${escapeHtml(r.employee?.employeeId)}</span></td>
        <td class="num">${escapeHtml(r.payableDays ?? 26)} / ${escapeHtml(r.lopDays ?? r.unpaidDays ?? 0)}</td>
        <td class="num">${formatINR(r.basic)}</td>
        <td class="num">${formatINR(r.hra)}</td>
        <td class="num">${formatINR(r.grossPay ?? r.totalEarnings)}</td>
        <td class="num">${formatINR(r.pfEmployee)}</td>
        <td class="num">${formatINR(r.pt)}</td>
        <td class="num">${formatINR(r.tds)}</td>
        <td class="num">${formatINR(r.totalDeductions)}</td>
        <td class="num">${formatINR(r.reimbursements)}</td>
        <td class="num" style="color:#0f766e;font-weight:800">${formatINR(r.netPay)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Bill_Cycle_${escapeHtml(periodDetail.periodCode)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 16px; }
    .top { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0d9488; padding-bottom: 10px; margin-bottom: 14px; }
    h1 { margin: 0; font-size: 18px; }
    .sub { font-size: 11px; color: #0d9488; font-weight: 700; text-transform: uppercase; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; }
    .kpi span { font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 700; display: block; }
    .kpi strong { font-size: 16px; font-family: monospace; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #f1f5f9; padding: 7px 6px; text-align: left; border-bottom: 1px solid #cbd5e1; font-size: 10px; text-transform: uppercase; }
    td { padding: 6px; border-bottom: 1px solid #e2e8f0; }
    .num { text-align: right; font-family: monospace; }
    .tot td { background: #f0fdfa; font-weight: 800; border-top: 2px solid #0d9488; }
  </style>
</head>
<body>
  <div class="top">
    <div>
      <div class="sub">${escapeHtml(companyName)} &bull; Complete Bill Cycle Register</div>
      <h1>Payroll Period: ${escapeHtml(periodDetail.periodCode)} (${escapeHtml(periodDetail.status)})</h1>
    </div>
    <div style="font-size:11px;color:#475569">Staff Processed: <strong>${records.length}</strong></div>
  </div>
  <div class="kpis">
    <div class="kpi"><span>Gross Payroll</span><strong>${formatINR(totalGross)}</strong></div>
    <div class="kpi"><span>Total Deductions</span><strong style="color:#dc2626">-${formatINR(totalDed)}</strong></div>
    <div class="kpi"><span>Reimbursements</span><strong style="color:#047857">+${formatINR(totalReimb)}</strong></div>
    <div class="kpi"><span>Net Payable</span><strong style="color:#0f766e">${formatINR(totalNet)}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Employee</th>
        <th class="num">Pay/LOP</th>
        <th class="num">Basic</th>
        <th class="num">HRA</th>
        <th class="num">Gross</th>
        <th class="num">PF</th>
        <th class="num">PT</th>
        <th class="num">TDS</th>
        <th class="num">Deductions</th>
        <th class="num">Reimb.</th>
        <th class="num">Net Pay</th>
      </tr>
    </thead>
    <tbody>
      ${tableRows}
      <tr class="tot">
        <td>TOTAL (${records.length} Employees)</td>
        <td class="num">-</td>
        <td class="num">${formatINR(records.reduce((s, r) => s + (r.basic ?? 0), 0))}</td>
        <td class="num">${formatINR(records.reduce((s, r) => s + (r.hra ?? 0), 0))}</td>
        <td class="num">${formatINR(totalGross)}</td>
        <td class="num">${formatINR(records.reduce((s, r) => s + (r.pfEmployee ?? 0), 0))}</td>
        <td class="num">${formatINR(records.reduce((s, r) => s + (r.pt ?? 0), 0))}</td>
        <td class="num">${formatINR(records.reduce((s, r) => s + (r.tds ?? 0), 0))}</td>
        <td class="num">${formatINR(totalDed)}</td>
        <td class="num">${formatINR(totalReimb)}</td>
        <td class="num" style="color:#0f766e">${formatINR(totalNet)}</td>
      </tr>
    </tbody>
  </table>
</body>
</html>`;

  return openPrintHtmlWindow(html, `Bill_Cycle_${periodDetail.periodCode}`);
}
