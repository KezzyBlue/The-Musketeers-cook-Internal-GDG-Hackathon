import type {
  BnplPlanInput,
  CashflowSimulationResult,
  UserFinancialProfile,
} from "@/lib/finguard/cashflow";
import type {
  ExpenseCategory,
  FinancialHealthReport,
  OcrExpenseJson,
  OcrParseResult,
  PaymentMethod,
} from "@/lib/finguard/anomaly";

export interface ActiveDebtRow {
  id: number | string;
  provider: string;
  itemName: string | null;
  totalPayable: number;
  selectedTerm: number;
  remainingTerms: number;
  amountPerTerm: number;
  dueDayOfMonth: number;
  debtStatus: string;
  cooldownUntil?: string | null;
}

export interface SavingJarItem {
  id: number | string;
  bnplCartId: number | string | null;
  name: string;
  targetAmount: number;
  savedAmount: number;
  remainingAmount: number;
  dailySavingAmount: number;
  progressPercent: number;
}

export interface DashboardData {
  profile: UserFinancialProfile;
  cashflow: CashflowSimulationResult;
  health: FinancialHealthReport;
  activeDebts: ActiveDebtRow[];
  pending48hList: ActiveDebtRow[];
  savingJars: SavingJarItem[];
}

export interface BnplAnalyzeResponse {
  cashflow: CashflowSimulationResult;
  health: FinancialHealthReport;
  nudgeMessage: string | null;
}

export interface OcrIncomeJson {
  isIncome: boolean;
  amount?: number | null;
  sender?: string | null;
  incomeCategory?: string | null;
  transactionDate?: string | null;
  transactionTime?: string | null;
  transactionId?: string | null;
}

export interface ExpenseOcrResponse {
  mode: "expense";
  data: OcrExpenseJson;
  parseCheck: OcrParseResult;
}

export interface IncomeOcrResponse {
  mode: "income";
  data: OcrIncomeJson;
}

export interface BnplOcrResponse {
  mode: "bnpl";
  data: Partial<BnplPlanInput> & {
    screenType?: string;
    isZeroInterest?: boolean | null;
  };
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "Ăn uống",
  "Cà phê",
  "Mua sắm",
  "Di chuyển / Xăng xe",
  "Nhà ở / Điện nước",
  "Internet / Điện thoại",
  "Giải trí",
  "Y tế",
  "Giáo dục",
  "Chuyển tiền",
  "Trả nợ / Trả góp",
  "Khác",
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  "MOMO",
  "ZALOPAY",
  "BANK",
  "CARD",
  "CASH",
  "SPAYLATER",
  "MOMO_TRA_SAU",
  "OTHER",
];

export const INCOME_CATEGORIES = [
  "Lương / Làm thêm",
  "Gia đình trợ cấp",
  "Học bổng / Thưởng",
  "Thu nợ / Hoàn tiền",
  "Khác",
];

export const BNPL_PROVIDERS = [
  "SPAYLATER",
  "MOMO_TRA_SAU",
  "TIKTOK_PAYLATER",
  "HOME_PAYLATER",
  "KREDIVO",
  "FUNDIIN",
  "OTHER",
];

const vndFormatter = new Intl.NumberFormat("vi-VN");

export function formatVnd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "0 ₫";
  return `${vndFormatter.format(Math.round(value))} ₫`;
}

export function getLocalTodayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
