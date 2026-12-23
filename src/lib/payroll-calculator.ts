export interface SalaryStructureComponentInput {
  defaultAmount?: number | null;
  component: {
    code: string;
    name: string;
    type: string; // 'EARNING' | 'DEDUCTION'
    calculationType: string; // 'PERCENTAGE' | 'FIXED' | 'FORMULA'
    percentageValue?: number | null;
    isActive?: boolean;
  };
}

export interface EarningLineItem {
  code: string;
  name: string;
  amount: number;
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Computes actual scheduled working days in a calendar month from configured workDays & holidays.
 */
export function countScheduledWorkDaysInMonth(
  year: number,
  month: number,
  workDays: string[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  holidayDates: Set<string> = new Set()
): number {
  const daysInMonth = new Date(year, month, 0).getDate();
  const workDaySet = new Set(workDays.map((d) => d.trim().toLowerCase()));
  const monthStr = String(month).padStart(2, '0');
  let scheduled = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, month - 1, day);
    const dayName = DAY_NAMES[dt.getDay()];
    const dateStr = `${year}-${monthStr}-${String(day).padStart(2, '0')}`;
    if (workDaySet.has(dayName) && !holidayDates.has(dateStr)) {
      scheduled++;
    }
  }

  return Math.max(1, scheduled);
}

/**
 * Evaluates configured SalaryStructure earning components dynamically against adjustedGross,
 * falling back cleanly to Basic (50%), HRA (40% of Basic), and balancing Special Allowance.
 */
export function calculateStructureEarnings(params: {
  adjustedGross: number;
  baseMonthly: number;
  components?: SalaryStructureComponentInput[];
}): {
  basicAmount: number;
  hraAmount: number;
  specialAllowance: number;
  earningsList: EarningLineItem[];
} {
  const { adjustedGross, baseMonthly, components } = params;
  const activeEarnings = (components || []).filter(
    (sc) => sc?.component && sc.component.type === 'EARNING' && sc.component.isActive !== false
  );

  if (activeEarnings.length === 0) {
    const basicAmount = Math.round(adjustedGross * 0.5);
    const hraAmount = Math.round(basicAmount * 0.4);
    const specialAllowance = Math.max(0, adjustedGross - (basicAmount + hraAmount));
    return {
      basicAmount,
      hraAmount,
      specialAllowance,
      earningsList: [
        { code: 'BASIC', name: 'Basic Salary', amount: basicAmount },
        { code: 'HRA', name: 'House Rent Allowance', amount: hraAmount },
        { code: 'SPECIAL_ALLOWANCE', name: 'Special Allowance', amount: specialAllowance },
      ],
    };
  }

  const prorationRatio = baseMonthly > 0 ? Math.max(0, adjustedGross / baseMonthly) : 1;
  const earningsList: EarningLineItem[] = [];
  let basicAmount = 0;
  let hraAmount = 0;
  let specialAllowance = 0;

  // Pass 1: Determine Basic Salary first (needed for percentage-of-basic HRA)
  const basicComp = activeEarnings.find((sc) => sc.component.code === 'BASIC');
  if (basicComp) {
    if (basicComp.component.calculationType === 'PERCENTAGE') {
      const pct = Number(basicComp.component.percentageValue ?? 50);
      basicAmount = Math.round(adjustedGross * (pct / 100));
    } else if (basicComp.component.calculationType === 'FIXED' && (basicComp.defaultAmount || 0) > 0) {
      basicAmount = Math.round((basicComp.defaultAmount || 0) * prorationRatio);
    } else {
      basicAmount = Math.round(adjustedGross * 0.5);
    }
    earningsList.push({
      code: basicComp.component.code,
      name: basicComp.component.name,
      amount: basicAmount,
    });
  } else {
    basicAmount = Math.round(adjustedGross * 0.5);
  }

  // Pass 2: Evaluate non-balancing earning components
  let runningTotal = basicComp ? basicAmount : 0;
  const formulaComponents: SalaryStructureComponentInput[] = [];

  for (const sc of activeEarnings) {
    const comp = sc.component;
    if (comp.code === 'BASIC') continue;
    if (comp.calculationType === 'FORMULA' || comp.code === 'SPECIAL_ALLOWANCE') {
      formulaComponents.push(sc);
      continue;
    }

    let amount = 0;
    if (comp.calculationType === 'PERCENTAGE') {
      const pct = Number(comp.percentageValue ?? 0);
      const baseForPct = comp.code === 'HRA' ? basicAmount : adjustedGross;
      amount = Math.round(baseForPct * (pct / 100));
    } else {
      amount = Math.round((sc.defaultAmount || 0) * prorationRatio);
    }

    // Clamp so summed non-balancing components never exceed adjustedGross
    amount = Math.max(0, Math.min(amount, Math.max(0, adjustedGross - runningTotal)));
    runningTotal += amount;
    if (comp.code === 'HRA') hraAmount = amount;
    earningsList.push({ code: comp.code, name: comp.name, amount });
  }

  // Pass 3: Allocate remainder to balancing formula component (e.g. SPECIAL_ALLOWANCE)
  const remainder = Math.max(0, adjustedGross - runningTotal);
  if (formulaComponents.length > 0) {
    const primaryFormula = formulaComponents[0];
    specialAllowance = remainder;
    earningsList.push({
      code: primaryFormula.component.code,
      name: primaryFormula.component.name,
      amount: remainder,
    });
  } else if (remainder > 0) {
    specialAllowance = remainder;
    earningsList.push({
      code: 'SPECIAL_ALLOWANCE',
      name: 'Special Allowance',
      amount: remainder,
    });
  }

  return { basicAmount, hraAmount, specialAllowance, earningsList };
}

export interface StatutoryRuleConfig {
  employeeRate: number;
  threshold?: number | null;
  rateType?: string | null;
  slabConfigJson?: string | null;
  applicableConditions?: string | null;
  isActive?: boolean;
}

/**
 * Calculates monthly TDS using the active database StatutoryRule (slab/flat/fixed)
 * and prior YTD FY figures when available.
 */
export function calculateTdsDeduction(params: {
  totalGrossEarnings: number;
  tdsRule?: StatutoryRuleConfig | null;
  remainingMonthsInFy?: number;
  priorTaxableIncomeYtd?: number;
  priorTdsPaidYtd?: number;
}): number {
  const {
    totalGrossEarnings,
    tdsRule,
    remainingMonthsInFy = 12,
    priorTaxableIncomeYtd = 0,
    priorTdsPaidYtd = 0,
  } = params;

  if (!tdsRule || tdsRule.isActive === false || totalGrossEarnings <= 0) {
    return 0;
  }

  if (tdsRule.rateType === 'FIXED') {
    if (tdsRule.threshold && totalGrossEarnings <= tdsRule.threshold) return 0;
    return Math.max(0, Math.round(tdsRule.employeeRate || 0));
  }

  let conditions: Record<string, any> = {};
  if (tdsRule.applicableConditions) {
    try {
      conditions = JSON.parse(tdsRule.applicableConditions);
    } catch {
      conditions = {};
    }
  }

  // Support explicit flat percentage withholding rules when configured without New Tax Regime slabs
  if (
    tdsRule.rateType === 'PERCENTAGE' &&
    conditions.regime === 'FLAT_PERCENTAGE'
  ) {
    if (tdsRule.threshold && totalGrossEarnings <= tdsRule.threshold) return 0;
    return Math.max(0, Math.round(totalGrossEarnings * ((tdsRule.employeeRate || 0) / 100)));
  }

  // Indian New Tax Regime (Section 115BAC) annualized with YTD tracking
  const monthsLeft = Math.max(1, Math.min(12, remainingMonthsInFy));
  const projectedAnnualGross = priorTaxableIncomeYtd + totalGrossEarnings * monthsLeft;
  const standardDeduction = typeof conditions.standardDeduction === 'number' ? conditions.standardDeduction : 75000;
  const rebateLimit = typeof conditions.rebateLimit === 'number' ? conditions.rebateLimit : 1200000;
  const cessPercent = typeof conditions.cessRate === 'number' ? conditions.cessRate : 4;
  const taxableIncome = Math.max(0, projectedAnnualGross - standardDeduction);

  if (taxableIncome <= rebateLimit) {
    return 0;
  }

  let annualTax = 0;
  let usedCustomSlabs = false;
  if (tdsRule.slabConfigJson) {
    try {
      const slabs = JSON.parse(tdsRule.slabConfigJson);
      if (Array.isArray(slabs) && slabs.length > 0) {
        usedCustomSlabs = true;
        for (const s of slabs) {
          const minW = Number(s.min ?? s.from ?? 0);
          const maxW = Number(s.max ?? s.to ?? Infinity);
          const rate = Number(s.rate ?? s.percent ?? 0) / 100;
          if (taxableIncome > minW) {
            annualTax += (Math.min(taxableIncome, maxW) - minW) * rate;
          }
        }
      }
    } catch {
      usedCustomSlabs = false;
    }
  }

  if (!usedCustomSlabs) {
    if (taxableIncome > 2400000) annualTax += (taxableIncome - 2400000) * 0.30;
    if (taxableIncome > 2000000) annualTax += (Math.min(taxableIncome, 2400000) - 2000000) * 0.25;
    if (taxableIncome > 1600000) annualTax += (Math.min(taxableIncome, 2000000) - 1600000) * 0.20;
    if (taxableIncome > 1200000) annualTax += (Math.min(taxableIncome, 1600000) - 1200000) * 0.15;
    annualTax += Math.max(0, Math.min(taxableIncome, 1200000) - 800000) * 0.10;
    annualTax += Math.max(0, Math.min(taxableIncome, 800000) - 400000) * 0.05;
  }

  // Marginal relief above ₹12,00,000 rebate threshold
  const excessOverRebate = taxableIncome - rebateLimit;
  if (annualTax > excessOverRebate) {
    annualTax = excessOverRebate;
  }

  const totalAnnualTaxWithCess = annualTax * (1 + cessPercent / 100);
  const remainingAnnualTax = Math.max(0, totalAnnualTaxWithCess - priorTdsPaidYtd);
  return Math.round(remainingAnnualTax / monthsLeft);
}

/**
 * Computes Indian Financial Year months elapsed/remaining (April = 12 left, March = 1 left).
 */
export function getIndianFyMonthsRemaining(month: number): number {
  // Indian FY runs April (month=4) to March (month=3)
  if (month >= 4) {
    return 12 - (month - 4);
  }
  return 4 - month;
}
