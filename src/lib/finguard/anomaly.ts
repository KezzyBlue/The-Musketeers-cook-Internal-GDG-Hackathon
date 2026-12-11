// Đầu vào : UserFinancialProfile + kết quả runCashflowEngine + danh sách giao
//           dịch chi tiêu (lấy từ JSON OCR theo expenseSchema của Gemini)
// Đầu ra  : danh sách alerts có mã, mức độ, thông điệp và bằng chứng (evidence)
//
// Ba nhóm kiểm tra:
//   1. DEBT      : nợ dồn cùng lúc, tỷ lệ trả nợ / thu nhập (DSR), tổng nợ còn lại
//   2. SPENDING  : chi tiêu quá nhịp, danh mục vượt thói quen, giao dịch bất thường
//   3. CASHFLOW  : tín hiệu lấy từ engine dòng tiền (thủng sẵn, sát ngưỡng...)
//
// Mọi con số đều giải thích được. AI chỉ dùng để diễn đạt lại alerts.
// =============================================================================

import type {
  BnplPlanInput,
  CashflowSimulationResult,
  UserFinancialProfile,
} from "./cashflow";

// ----------------------------------------------------------------------------
// 1. Kiểu dữ liệu giao dịch (khớp với expenseSchema của Gemini)
// ----------------------------------------------------------------------------

export type ExpenseCategory =
  | "Ăn uống"
  | "Cà phê"
  | "Mua sắm"
  | "Di chuyển / Xăng xe"
  | "Nhà ở / Điện nước"
  | "Internet / Điện thoại"
  | "Giải trí"
  | "Y tế"
  | "Giáo dục"
  | "Chuyển tiền"
  | "Trả nợ / Trả góp"
  | "Khác";

export type PaymentMethod =
  | "MOMO"
  | "ZALOPAY"
  | "BANK"
  | "CARD"
  | "CASH"
  | "SPAYLATER"
  | "MOMO_TRA_SAU"
  | "OTHER";

/** JSON thô Gemini trả về theo expenseSchema */
export interface OcrExpenseJson {
  isDeduction: boolean;
  amount?: number | null;
  merchant?: string | null;
  category?: ExpenseCategory | null;
  paymentMethod?: PaymentMethod | null;
  transactionDate?: string | null;
  transactionTime?: string | null;
  transactionId?: string | null;
}

/** Giao dịch đã làm sạch, lưu DB và dùng để phân tích */
export interface ExpenseTransaction {
  id?: string;
  amount: number; // VNĐ, dương
  merchant?: string | null;
  category: ExpenseCategory | null;
  paymentMethod: PaymentMethod | null;
  transactionDate: string; // YYYY-MM-DD
  transactionTime?: string | null; // HH:mm
  transactionId?: string | null; // mã giao dịch, dùng lọc trùng
}

export type OcrParseResult =
  | { ok: true; tx: ExpenseTransaction }
  | {
      ok: false;
      reason:
        | "NOT_A_DEDUCTION"
        | "MISSING_AMOUNT"
        | "MISSING_DATE"
        | "INVALID_DATE"
        | "FUTURE_DATE";
    };

// ----------------------------------------------------------------------------
// 2. Kiểu dữ liệu đầu ra
// ----------------------------------------------------------------------------

export type Severity = "INFO" | "WARNING" | "DANGER";

export type AlertCode =
  // nợ
  | "HIGH_DSR"
  | "NEW_BNPL_RAISES_DSR"
  | "MANY_ACTIVE_DEBTS"
  | "DEBT_CLUSTER"
  | "HIGH_TOTAL_DEBT"
  // chi tiêu
  | "NO_FLEXIBLE_BUDGET"
  | "BUDGET_EXCEEDED"
  | "SPENDING_PACE"
  | "CATEGORY_OVERSPEND"
  | "LARGE_TRANSACTION"
  | "OUTLIER_TRANSACTION"
  | "DAILY_SPIKE"
  | "POSSIBLE_DUPLICATE"
  | "BNPL_RELIANCE"
  // dòng tiền
  | "CASHFLOW_ALREADY_SHORT"
  | "CASHFLOW_NEW_BNPL_DEFICIT"
  | "CASHFLOW_TIGHT"
  // dữ liệu
  | "MISSING_INCOME"
  | "NOT_ENOUGH_HISTORY";

export type Evidence = Record<string, string | number | boolean | null | string[]>;

export interface HealthAlert {
  code: AlertCode;
  severity: Severity;
  title: string;
  message: string;
  evidence: Evidence;
}

export interface FinancialHealthReport {
  asOf: string;
  severity: Severity | "OK";
  healthScore: number; // 0-100, mang tính tham khảo
  alerts: HealthAlert[]; // đã sắp DANGER -> WARNING -> INFO
  metrics: {
    monthlyIncome: number;
    monthlyFixed: number;
    monthlyDebt: number;
    flexibleBudget: number;
    dsr: number | null;
    dsrAfterNewBnpl: number | null;
    activeDebtCount: number;
    remainingDebtTotal: number;
    spentMonthToDate: number;
    projectedMonthSpend: number | null;
    safeDailyLimit: number | null;
    transactionCount: number;
  };
}

// ----------------------------------------------------------------------------
// 3. Cấu hình ngưỡng (chỉnh sau khi có dữ liệu thật)
// ----------------------------------------------------------------------------

export interface HealthConfig {
  // Nợ
  dsrWarning: number; // 0.3
  dsrDanger: number; // 0.4
  activeDebtsWarning: number; // 3
  activeDebtsDanger: number; // 5
  clusterWindowDays: number; // 7
  clusterMinCount: number; // >= 3 kỳ trong cửa sổ
  clusterShareWarning: number; // tổng kỳ trong cửa sổ >= 30% thu nhập tháng
  clusterShareDanger: number; // >= 50%
  totalDebtMonthsWarning: number; // nợ còn lại >= 2 tháng thu nhập
  totalDebtMonthsDanger: number; // >= 4 tháng

  // Chi tiêu
  excludedCategories: ExpenseCategory[]; // không tính vào chi tiêu linh hoạt
  minDaysForPace: number; // chỉ dự báo nhịp chi khi đã qua >= N ngày của tháng
  paceDangerRatio: number; // dự báo / ngân sách >= 1.3 là DANGER
  historyMonths: number; // số tháng lịch sử tối đa dùng để so sánh
  minHistoryMonths: number; // cần tối thiểu N tháng đủ dữ liệu
  categoryWarningRatio: number; // 1.5
  categoryDangerRatio: number; // 2
  minCategoryExcess: number; // bỏ qua nếu vượt chưa tới N đồng
  anomalyLookbackDays: number; // chỉ soi giao dịch trong N ngày gần nhất
  minTxForOutlier: number; // cần >= N giao dịch cùng danh mục để so sánh
  madK: number; // 3
  minOutlierAmount: number; // bỏ qua giao dịch nhỏ hơn N đồng
  largeTxShareOfIncome: number; // >= 20% thu nhập tháng là giao dịch lớn
  dailySpikeMultiple: number; // tổng chi 1 ngày >= 3 lần ngân sách ngày
  bnplShareWarning: number; // 0.3
  bnplShareDanger: number; // 0.5

  // Dòng tiền
  nearThresholdShareOfIncome: number; // số dư thấp nhất chỉ cao hơn ngưỡng < 10% thu nhập
  maxAlertsPerCode: number; // chặn spam alert
}

export const DEFAULT_HEALTH_CONFIG: HealthConfig = {
  dsrWarning: 0.3,
  dsrDanger: 0.4,
  activeDebtsWarning: 3,
  activeDebtsDanger: 5,
  clusterWindowDays: 7,
  clusterMinCount: 3,
  clusterShareWarning: 0.3,
  clusterShareDanger: 0.5,
  totalDebtMonthsWarning: 2,
  totalDebtMonthsDanger: 4,

  excludedCategories: ["Trả nợ / Trả góp", "Chuyển tiền", "Nhà ở / Điện nước"],
  minDaysForPace: 5,
  paceDangerRatio: 1.3,
  historyMonths: 3,
  minHistoryMonths: 2,
  categoryWarningRatio: 1.5,
  categoryDangerRatio: 2,
  minCategoryExcess: 200_000,
  anomalyLookbackDays: 14,
  minTxForOutlier: 8,
  madK: 3,
  minOutlierAmount: 100_000,
  largeTxShareOfIncome: 0.2,
  dailySpikeMultiple: 3,
  bnplShareWarning: 0.3,
  bnplShareDanger: 0.5,

  nearThresholdShareOfIncome: 0.1,
  maxAlertsPerCode: 3,
};

const CREDIT_METHODS: PaymentMethod[] = ["SPAYLATER", "MOMO_TRA_SAU"];
const SEVERITY_RANK: Record<Severity, number> = { INFO: 0, WARNING: 1, DANGER: 2 };

// ----------------------------------------------------------------------------
// 4. Helpers
// ----------------------------------------------------------------------------

const vnd = new Intl.NumberFormat("vi-VN");
const fmt = (n: number) => vnd.format(Math.round(n));
const pct = (x: number) => `${Math.round(x * 100)}%`;

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function todayInTimeZone(tz = "Asia/Ho_Chi_Minh"): Date {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return toISODate(parseISO(iso)) === iso; // loại 2026-02-31...
}

function addDaysISO(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function sum(values: number[]): number {
  return values.reduce((s, v) => s + v, 0);
}

function topBy<T>(items: T[], key: (t: T) => number, n: number): T[] {
  return [...items].sort((a, b) => key(b) - key(a)).slice(0, n);
}

// ----------------------------------------------------------------------------
// 5. Làm sạch dữ liệu OCR
// ----------------------------------------------------------------------------

/**
 * Chuyển JSON Gemini -> ExpenseTransaction. Trả lý do nếu không dùng được,
 * để UI hỏi lại người dùng thay vì lưu dữ liệu sai.
 */
export function parseExpenseOcr(
  json: OcrExpenseJson,
  opts: { defaultDate?: string; maxDate?: string } = {}
): OcrParseResult {
  if (!json.isDeduction) return { ok: false, reason: "NOT_A_DEDUCTION" };

  const amount = json.amount;
  if (amount == null || !Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: "MISSING_AMOUNT" };
  }

  const date = json.transactionDate ?? opts.defaultDate ?? null;
  if (!date) return { ok: false, reason: "MISSING_DATE" };
  if (!isValidISODate(date)) return { ok: false, reason: "INVALID_DATE" };
  // OCR hay sai năm (bill tháng 12 quét vào tháng 1 bị gắn năm hiện tại) -> hỏi lại
  if (opts.maxDate && date > opts.maxDate) return { ok: false, reason: "FUTURE_DATE" };

  return {
    ok: true,
    tx: {
      amount: Math.round(amount),
      category: json.category ?? null,
      paymentMethod: json.paymentMethod ?? null,
      transactionDate: date,
      transactionTime: json.transactionTime ?? null,
      transactionId: json.transactionId?.trim() || null,
    },
  };
}

/** Lọc trùng theo transactionId (người dùng quét một bill hai lần). */
export function dedupeTransactions(txs: ExpenseTransaction[]): ExpenseTransaction[] {
  const seen = new Set<string>();
  const out: ExpenseTransaction[] = [];
  for (const t of txs) {
    if (t.transactionId) {
      const key = `${t.paymentMethod ?? ""}|${t.transactionId}`;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(t);
  }
  return out;
}

// ----------------------------------------------------------------------------
// 6. Kiểm tra NỢ
// ----------------------------------------------------------------------------

type Push = (a: HealthAlert) => void;

function severityByThreshold(value: number, warn: number, danger: number): Severity | null {
  if (value >= danger) return "DANGER";
  if (value >= warn) return "WARNING";
  return null;
}

function analyzeDebts(
  activeDebts: BnplPlanInput[],
  cashflow: CashflowSimulationResult,
  newBnpl: BnplPlanInput | undefined,
  monthlyIncome: number,
  monthlyDebt: number,
  cfg: HealthConfig,
  push: Push
) {
  // 6.1 DSR (Debt Service Ratio = Tổng trả nợ hàng tháng / Thu nhập tháng)
  let dsr: number | null = null;
  let dsrAfter: number | null = null;

  if (monthlyIncome > 0) {
    dsr = monthlyDebt / monthlyIncome;
    const sev = severityByThreshold(dsr, cfg.dsrWarning, cfg.dsrDanger);
    if (sev) {
      push({
        code: "HIGH_DSR",
        severity: sev,
        title: "Trả nợ chiếm tỷ lệ cao trong thu nhập",
        message: `Mỗi tháng bạn trả nợ ${fmt(monthlyDebt)} VNĐ, chiếm ${pct(dsr)} thu nhập (${fmt(
          monthlyIncome
        )} VNĐ). Mức an toàn thường dưới ${pct(cfg.dsrWarning)}.`,
        evidence: { dsr, monthlyDebt, monthlyIncome, warn: cfg.dsrWarning, danger: cfg.dsrDanger },
      });
    }

    if (newBnpl) {
      dsrAfter = (monthlyDebt + newBnpl.amountPerTerm) / monthlyIncome;
      const sevAfter = severityByThreshold(dsrAfter, cfg.dsrWarning, cfg.dsrDanger);
      if (sevAfter && dsrAfter > dsr) {
        push({
          code: "NEW_BNPL_RAISES_DSR",
          severity: sevAfter,
          title: "Đơn mới đẩy tỷ lệ trả nợ lên cao",
          message: `Nếu chốt đơn này, tỷ lệ trả nợ / thu nhập tăng từ ${pct(dsr)} lên ${pct(
            dsrAfter
          )} (thêm ${fmt(newBnpl.amountPerTerm)} VNĐ mỗi kỳ).`,
          evidence: { dsrBefore: dsr, dsrAfter, amountPerTerm: newBnpl.amountPerTerm },
        });
      }
    }
  }

  // 6.2 Số khoản nợ đang gánh
  const count = activeDebts.length;
  const countSev = severityByThreshold(count, cfg.activeDebtsWarning, cfg.activeDebtsDanger);
  if (countSev) {
    const providers = [...new Set(activeDebts.map((d) => d.provider))];
    push({
      code: "MANY_ACTIVE_DEBTS",
      severity: countSev,
      title: "Đang gánh nhiều khoản trả sau cùng lúc",
      message: `Bạn đang có ${count} khoản nợ đang hoạt động (${providers.join(", ")}).`,
      evidence: { count, providers },
    });
  }

  // 6.3 Nợ dồn trong cùng một cửa sổ ngày (dựa trên timeline của engine dòng tiền)
  type DebtEvt = { dayIndex: number; date: string; amount: number; label: string };
  const debtEvents: DebtEvt[] = [];
  for (const p of cashflow.timeline) {
    for (const e of p.events) {
      if ((e.type === "EXISTING_DEBT" || e.type === "NEW_DEBT") && e.amount !== 0) {
        debtEvents.push({
          dayIndex: p.dayIndex,
          date: p.date,
          amount: Math.abs(e.amount),
          label: e.label,
        });
      }
    }
  }

  let bestWindow: { start: DebtEvt; items: DebtEvt[]; total: number } | null = null;
  for (const start of debtEvents) {
    const items = debtEvents.filter(
      (e) => e.dayIndex >= start.dayIndex && e.dayIndex < start.dayIndex + cfg.clusterWindowDays
    );
    const total = sum(items.map((i) => i.amount));
    if (!bestWindow || total > bestWindow.total) bestWindow = { start, items, total };
  }

  if (bestWindow) {
    const share = monthlyIncome > 0 ? bestWindow.total / monthlyIncome : 0;
    const byShare =
      monthlyIncome > 0
        ? severityByThreshold(share, cfg.clusterShareWarning, cfg.clusterShareDanger)
        : null;
    const byCount = bestWindow.items.length >= cfg.clusterMinCount ? "WARNING" : null;
    const sev: Severity | null =
      byShare === "DANGER" ? "DANGER" : byShare ?? (byCount as Severity | null);

    if (sev) {
      const last = bestWindow.items[bestWindow.items.length - 1];
      push({
        code: "DEBT_CLUSTER",
        severity: sev,
        title: "Nhiều kỳ trả nợ dồn trong thời gian ngắn",
        message: `Từ ${bestWindow.start.date} đến ${last.date} có ${
          bestWindow.items.length
        } kỳ trả nợ, tổng ${fmt(bestWindow.total)} VNĐ${
          monthlyIncome > 0 ? ` (${pct(share)} thu nhập tháng)` : ""
        }: ${bestWindow.items.map((i) => i.label).join(", ")}.`,
        evidence: {
          from: bestWindow.start.date,
          to: last.date,
          count: bestWindow.items.length,
          total: bestWindow.total,
          items: bestWindow.items.map((i) => `${i.date} ${i.label} ${i.amount}`),
        },
      });
    }
  }

  // 6.4 Tổng nợ còn lại so với thu nhập
  const remaining = sum(
    activeDebts.map((d) => d.amountPerTerm * (d.remainingTerms ?? d.selectedTerm))
  );
  if (monthlyIncome > 0) {
    const months = remaining / monthlyIncome;
    const sev = severityByThreshold(months, cfg.totalDebtMonthsWarning, cfg.totalDebtMonthsDanger);
    if (sev) {
      push({
        code: "HIGH_TOTAL_DEBT",
        severity: sev,
        title: "Tổng nợ còn lại lớn so với thu nhập",
        message: `Tổng nợ còn phải trả là ${fmt(remaining)} VNĐ, tương đương ${months.toFixed(
          1
        )} tháng thu nhập.`,
        evidence: { remaining, monthsOfIncome: Number(months.toFixed(2)) },
      });
    }
  }

  return { dsr, dsrAfter, remaining };
}

// ----------------------------------------------------------------------------
// 7. Kiểm tra CHI TIÊU
// ----------------------------------------------------------------------------

interface SpendingOutput {
  spentMonthToDate: number;
  projectedMonthSpend: number | null;
  safeDailyLimit: number | null;
}

function analyzeSpending(
  txsRaw: ExpenseTransaction[],
  asOf: Date,
  monthlyIncome: number,
  monthlyDebt: number,
  flexibleBudget: number,
  cfg: HealthConfig,
  push: Push
): SpendingOutput {
  const asOfISO = toISODate(asOf);
  const curMonth = asOfISO.slice(0, 7);
  const dayOfMonth = asOf.getDate();
  const daysInMonth = new Date(asOf.getFullYear(), asOf.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - dayOfMonth;

  const all = dedupeTransactions(txsRaw).filter(
    (t) => t.amount > 0 && isValidISODate(t.transactionDate) && t.transactionDate <= asOfISO
  );
  const isExcluded = (t: ExpenseTransaction) =>
    cfg.excludedCategories.includes((t.category ?? "Khác") as ExpenseCategory);
  const spend = all.filter((t) => !isExcluded(t));
  const catOf = (t: ExpenseTransaction) => t.category ?? "Khác";

  const cur = spend.filter((t) => t.transactionDate.startsWith(curMonth));
  const spentMTD = sum(cur.map((t) => t.amount));

  // 7.1 Ngân sách linh hoạt và nhịp chi
  let projected: number | null = null;
  let safeDailyLimit: number | null = null;

  if (monthlyIncome > 0) {
    if (flexibleBudget <= 0) {
      push({
        code: "NO_FLEXIBLE_BUDGET",
        severity: "DANGER",
        title: "Chi cố định và trả nợ đã ăn hết thu nhập",
        message: `Thu nhập ${fmt(monthlyIncome)} VNĐ, nhưng chi cố định và trả nợ đã lên tới ${fmt(
          monthlyIncome - flexibleBudget
        )} VNĐ mỗi tháng, không còn tiền cho sinh hoạt.`,
        evidence: { monthlyIncome, flexibleBudget },
      });
    } else {
      safeDailyLimit =
        daysLeft > 0 ? Math.max(0, (flexibleBudget - spentMTD) / daysLeft) : 0;

      if (spentMTD > flexibleBudget) {
        push({
          code: "BUDGET_EXCEEDED",
          severity: "DANGER",
          title: "Đã chi vượt ngân sách sinh hoạt tháng này",
          message: `Tháng này bạn đã chi ${fmt(spentMTD)} VNĐ, vượt ngân sách linh hoạt ${fmt(
            flexibleBudget
          )} VNĐ (thu nhập trừ chi cố định và nợ).`,
          evidence: { spentMTD, flexibleBudget, daysLeft },
        });
      } else if (dayOfMonth >= cfg.minDaysForPace) {
        projected = (spentMTD / dayOfMonth) * daysInMonth;
        const ratio = projected / flexibleBudget;
        const sev: Severity | null =
          ratio >= cfg.paceDangerRatio ? "DANGER" : ratio > 1 ? "WARNING" : null;
        if (sev) {
          push({
            code: "SPENDING_PACE",
            severity: sev,
            title: "Nhịp chi tiêu hiện tại sẽ vượt ngân sách",
            message: `Với tốc độ chi hiện tại, cuối tháng bạn sẽ chi khoảng ${fmt(
              projected
            )} VNĐ, vượt ngân sách ${fmt(flexibleBudget)} VNĐ. Để về mức an toàn, hạn mức mỗi ngày còn lại khoảng ${fmt(
              safeDailyLimit
            )} VNĐ.`,
            evidence: { spentMTD, projected, flexibleBudget, ratio, safeDailyLimit },
          });
        }
      }
    }
  }

  // 7.2 Danh mục vượt thói quen (so với trung vị các tháng trước của chính người dùng)
  const firstDate = all.length ? all.map((t) => t.transactionDate).sort()[0] : null;
  const byMonthCat = new Map<string, Map<string, number>>();
  for (const t of spend) {
    const m = t.transactionDate.slice(0, 7);
    if (m >= curMonth) continue;
    const cats = byMonthCat.get(m) ?? new Map<string, number>();
    cats.set(catOf(t), (cats.get(catOf(t)) ?? 0) + t.amount);
    byMonthCat.set(m, cats);
  }
  // Tháng đầu tiên có dữ liệu mà người dùng bắt đầu giữa tháng thì chỉ là tháng lẻ -> bỏ
  let historyMonths = [...byMonthCat.keys()].sort().reverse();
  if (firstDate && parseISO(firstDate).getDate() > 3) {
    historyMonths = historyMonths.filter((m) => m !== firstDate.slice(0, 7));
  }
  historyMonths = historyMonths.slice(0, cfg.historyMonths);

  const enoughHistory = historyMonths.length >= cfg.minHistoryMonths;
  if (all.length > 0 && !enoughHistory) {
    push({
      code: "NOT_ENOUGH_HISTORY",
      severity: "INFO",
      title: "Chưa đủ lịch sử để so sánh thói quen chi tiêu",
      message: `Cần ít nhất ${cfg.minHistoryMonths} tháng dữ liệu đầy đủ để so sánh từng danh mục. Hiện chỉ dùng các ngưỡng theo thu nhập.`,
      evidence: { monthsAvailable: historyMonths.length, monthsNeeded: cfg.minHistoryMonths },
    });
  }

  if (enoughHistory && dayOfMonth >= cfg.minDaysForPace) {
    const curByCat = new Map<string, number>();
    for (const t of cur) curByCat.set(catOf(t), (curByCat.get(catOf(t)) ?? 0) + t.amount);

    const findings: { category: string; projected: number; usual: number; ratio: number }[] = [];
    for (const [category, spentCat] of curByCat) {
      const projCat = (spentCat / dayOfMonth) * daysInMonth;
      const usual = median(historyMonths.map((m) => byMonthCat.get(m)?.get(category) ?? 0));
      if (usual <= 0) continue; // danh mục mới, chưa có mốc so sánh
      const ratio = projCat / usual;
      if (ratio >= cfg.categoryWarningRatio && projCat - usual >= cfg.minCategoryExcess) {
        findings.push({ category, projected: projCat, usual, ratio });
      }
    }
    for (const f of topBy(findings, (x) => x.ratio, cfg.maxAlertsPerCode)) {
      push({
        code: "CATEGORY_OVERSPEND",
        severity: f.ratio >= cfg.categoryDangerRatio ? "DANGER" : "WARNING",
        title: `Chi "${f.category}" cao hơn thói quen`,
        message: `Dự báo chi "${f.category}" tháng này khoảng ${fmt(f.projected)} VNĐ, gấp ${f.ratio.toFixed(
          1
        )} lần mức thường lệ của bạn (${fmt(f.usual)} VNĐ/tháng).`,
        evidence: { category: f.category, projected: f.projected, usual: f.usual, ratio: f.ratio },
      });
    }
  }

  // 7.3 Giao dịch bất thường trong N ngày gần nhất
  const windowStart = addDaysISO(asOfISO, -(cfg.anomalyLookbackDays - 1));
  const recent = spend.filter((t) => t.transactionDate >= windowStart);
  const older = spend.filter((t) => t.transactionDate < windowStart);

  const largeHits: ExpenseTransaction[] = [];
  const outlierHits: { tx: ExpenseTransaction; threshold: number; usual: number }[] = [];

  for (const t of recent) {
    const isLarge =
      monthlyIncome > 0 && t.amount >= cfg.largeTxShareOfIncome * monthlyIncome;
    if (isLarge) {
      largeHits.push(t);
      continue;
    }
    // Trung vị + MAD: bền vững hơn trung bình + độ lệch chuẩn khi có giao dịch lớn lẻ
    const sameCat = older.filter((o) => catOf(o) === catOf(t)).map((o) => o.amount);
    if (sameCat.length < cfg.minTxForOutlier || t.amount < cfg.minOutlierAmount) continue;
    const med = median(sameCat);
    const mad = median(sameCat.map((x) => Math.abs(x - med)));
    const scale = Math.max(1.4826 * mad, 0.25 * med); // tránh MAD = 0 khi giá luôn bằng nhau
    const threshold = med + cfg.madK * scale;
    if (t.amount > threshold) outlierHits.push({ tx: t, threshold, usual: med });
  }

  for (const t of topBy(largeHits, (x) => x.amount, cfg.maxAlertsPerCode)) {
    push({
      code: "LARGE_TRANSACTION",
      severity: "WARNING",
      title: "Giao dịch lớn so với thu nhập",
      message: `Khoản chi ${fmt(t.amount)} VNĐ (${catOf(t)}) ngày ${t.transactionDate} chiếm ${pct(
        t.amount / monthlyIncome
      )} thu nhập tháng.`,
      evidence: {
        date: t.transactionDate,
        category: catOf(t),
        amount: t.amount,
        shareOfIncome: t.amount / monthlyIncome,
      },
    });
  }
  for (const h of topBy(outlierHits, (x) => x.tx.amount, cfg.maxAlertsPerCode)) {
    push({
      code: "OUTLIER_TRANSACTION",
      severity: "WARNING",
      title: "Giao dịch bất thường so với thói quen",
      message: `Khoản chi ${fmt(h.tx.amount)} VNĐ (${catOf(h.tx)}) ngày ${
        h.tx.transactionDate
      } cao hơn nhiều so với mức thường thấy (khoảng ${fmt(h.usual)} VNĐ/lần).`,
      evidence: {
        date: h.tx.transactionDate,
        category: catOf(h.tx),
        amount: h.tx.amount,
        usual: h.usual,
        threshold: h.threshold,
      },
    });
  }

  // 7.4 Một ngày chi quá nhiều so với ngân sách ngày
  if (flexibleBudget > 0) {
    const dailyBudget = flexibleBudget / 30;
    const byDay = new Map<string, number>();
    for (const t of recent) {
      byDay.set(t.transactionDate, (byDay.get(t.transactionDate) ?? 0) + t.amount);
    }
    const spikes = [...byDay.entries()]
      .filter(
        ([, total]) =>
          total >= cfg.dailySpikeMultiple * dailyBudget && total >= cfg.minOutlierAmount
      )
      .map(([date, total]) => ({ date, total }));
    for (const s of topBy(spikes, (x) => x.total, cfg.maxAlertsPerCode)) {
      push({
        code: "DAILY_SPIKE",
        severity: "WARNING",
        title: "Một ngày chi tiêu quá nhiều",
        message: `Ngày ${s.date} bạn chi ${fmt(s.total)} VNĐ, gấp ${(s.total / dailyBudget).toFixed(
          1
        )} lần ngân sách trung bình mỗi ngày (${fmt(dailyBudget)} VNĐ).`,
        evidence: { date: s.date, total: s.total, dailyBudget },
      });
    }
  }

  // 7.5 Có thể trùng khi quét hai lần (bill không có mã giao dịch)
  const dupMap = new Map<string, ExpenseTransaction[]>();
  for (const t of recent.filter((x) => !x.transactionId)) {
    const key = [t.transactionDate, t.transactionTime ?? "", t.amount, t.paymentMethod ?? "", catOf(t)].join("|");
    dupMap.set(key, [...(dupMap.get(key) ?? []), t]);
  }
  const dups = [...dupMap.values()].filter((g) => g.length > 1);
  for (const g of topBy(dups, (x) => x[0].amount, cfg.maxAlertsPerCode)) {
    const t = g[0];
    push({
      code: "POSSIBLE_DUPLICATE",
      severity: "INFO",
      title: "Có thể đã ghi trùng một giao dịch",
      message: `Có ${g.length} giao dịch giống hệt nhau (${fmt(t.amount)} VNĐ, ${catOf(t)}, ${
        t.transactionDate
      }) và không có mã giao dịch. Hãy kiểm tra xem có quét trùng bill không.`,
      evidence: { date: t.transactionDate, amount: t.amount, count: g.length },
    });
  }

  // 7.6 Phụ thuộc chi tiêu qua trả sau (BNPL_RELIANCE)
  // Chỉ đo: trong số tiền đã chi tháng này, bao nhiêu % là mua bằng ví trả sau
  // (SPAYLATER, MOMO_TRA_SAU). Cùng một mốc thời gian (từ đầu tháng đến hôm nay).
  // KHÔNG cộng nợ hàng tháng (monthlyDebt) vào đây: nghĩa vụ trả nợ đã được các
  // cảnh báo HIGH_DSR, DEBT_CLUSTER, HIGH_TOTAL_DEBT lo, và monthlyDebt là số của cả
  // tháng nên cộng vào sẽ làm tỷ lệ bị đẩy cao giả tạo ở đầu tháng.
  const creditTx = sum(
    cur.filter((t) => t.paymentMethod && CREDIT_METHODS.includes(t.paymentMethod)).map((t) => t.amount)
  );
  if (creditTx > 0 && spentMTD >= cfg.minOutlierAmount) {
    const share = creditTx / spentMTD;
    const sev = severityByThreshold(share, cfg.bnplShareWarning, cfg.bnplShareDanger);
    if (sev) {
      push({
        code: "BNPL_RELIANCE",
        severity: sev,
        title: "Phụ thuộc nhiều vào chi tiêu trả sau",
        message: `${pct(share)} chi tiêu tháng này (${fmt(creditTx)} / ${fmt(spentMTD)} VNĐ) đi qua ví trả sau.`,
        evidence: { creditTx, spentMTD, share },
      });
    }
  }

  return { spentMonthToDate: spentMTD, projectedMonthSpend: projected, safeDailyLimit };
}

// ----------------------------------------------------------------------------
// 8. Tín hiệu từ engine dòng tiền
// ----------------------------------------------------------------------------

function analyzeCashflowSignals(
  profile: UserFinancialProfile,
  cashflow: CashflowSimulationResult,
  monthlyIncome: number,
  cfg: HealthConfig,
  push: Push
) {
  if (cashflow.cause === "ALREADY_SHORT") {
    push({
      code: "CASHFLOW_ALREADY_SHORT",
      severity: "DANGER",
      title: "Dòng tiền đã thiếu hụt ngay cả khi không mua thêm",
      message: cashflow.warningMessage,
      evidence: {
        firstDeficitDate: cashflow.baseline.firstDeficitDate,
        baselineMinBalance: cashflow.baseline.minBalance,
        maxExtraDeficit: cashflow.maxExtraDeficit,
      },
    });
  } else if (cashflow.cause === "NEW_BNPL") {
    push({
      code: "CASHFLOW_NEW_BNPL_DEFICIT",
      severity: "DANGER",
      title: "Đơn mới sẽ gây thiếu hụt dòng tiền",
      message: cashflow.warningMessage,
      evidence: {
        date: cashflow.firstDeficit?.date ?? null,
        deficitAmount: cashflow.firstDeficit?.deficitAmount ?? null,
        causes: cashflow.firstDeficit?.causes ?? [],
      },
    });
  } else if (monthlyIncome > 0) {
    const buffer = cashflow.minBalancePoint.balance - profile.minLivingBudget;
    if (buffer < cfg.nearThresholdShareOfIncome * monthlyIncome) {
      push({
        code: "CASHFLOW_TIGHT",
        severity: "WARNING",
        title: "Dòng tiền an toàn nhưng rất sát ngưỡng",
        message: `Số dư thấp nhất là ${fmt(cashflow.minBalancePoint.balance)} VNĐ (ngày ${
          cashflow.minBalancePoint.date
        }), chỉ cao hơn ngưỡng sinh hoạt ${fmt(buffer)} VNĐ. Một khoản phát sinh nhỏ cũng có thể làm thủng.`,
        evidence: {
          minBalance: cashflow.minBalancePoint.balance,
          date: cashflow.minBalancePoint.date,
          buffer,
        },
      });
    }
  }
}

// ----------------------------------------------------------------------------
// 9. API chính
// ----------------------------------------------------------------------------

export interface HealthInput {
  profile: UserFinancialProfile;
  cashflow: CashflowSimulationResult; // kết quả runCashflowEngine
  transactions: ExpenseTransaction[];
  newBnpl?: BnplPlanInput; // truyền khi đang cân nhắc một đơn mới
  asOf?: Date;
  config?: Partial<HealthConfig>;
}

export function analyzeFinancialHealth(input: HealthInput): FinancialHealthReport {
  const cfg: HealthConfig = { ...DEFAULT_HEALTH_CONFIG, ...input.config };
  const { profile, cashflow, transactions, newBnpl } = input;

  const asOf = input.asOf ? new Date(input.asOf) : todayInTimeZone();
  asOf.setHours(0, 0, 0, 0);

  const alerts: HealthAlert[] = [];
  const push: Push = (a) => alerts.push(a);

  const activeDebts = profile.existingDebts.filter(
    (d) => (d.status ?? "active") === "active" && (d.remainingTerms ?? d.selectedTerm) > 0
  );

  const monthlyIncome = sum(profile.expectedIncomes.map((i) => i.amount));
  // Lưu ý: profile.fixedExpenses chỉ gồm chi phí cố định tháng (tiền trọ, net, điện nước...),
  // KHÔNG trừ thêm estimatedDailySpend vào flexibleBudget vì spentMTD bên dưới chính là chi tiêu
  // sinh hoạt hàng ngày (ăn uống, cà phê, mua sắm...) được đối chiếu trực tiếp với flexibleBudget.
  const monthlyFixed = sum(profile.fixedExpenses.map((e) => e.amount));
  const monthlyDebt = sum(activeDebts.map((d) => d.amountPerTerm));
  const flexibleBudget = monthlyIncome - monthlyFixed - monthlyDebt;

  if (monthlyIncome <= 0) {
    push({
      code: "MISSING_INCOME",
      severity: "INFO",
      title: "Chưa có dữ liệu thu nhập",
      message:
        "Chưa khai báo thu nhập dự kiến nên các kiểm tra theo tỷ lệ thu nhập (trả nợ, ngân sách, giao dịch lớn) được bỏ qua.",
      evidence: {},
    });
  }

  const debtOut = analyzeDebts(
    activeDebts,
    cashflow,
    newBnpl,
    monthlyIncome,
    monthlyDebt,
    cfg,
    push
  );
  const spendOut = analyzeSpending(
    transactions,
    asOf,
    monthlyIncome,
    monthlyDebt,
    flexibleBudget,
    cfg,
    push
  );
  analyzeCashflowSignals(profile, cashflow, monthlyIncome, cfg, push);

  alerts.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);

  const penalty = alerts.reduce(
    (s, a) => s + (a.severity === "DANGER" ? 25 : a.severity === "WARNING" ? 10 : 0),
    0
  );
  const top = alerts.length ? alerts[0].severity : null;

  return {
    asOf: toISODate(asOf),
    severity: top && top !== "INFO" ? top : alerts.length ? "INFO" : "OK",
    healthScore: Math.max(0, 100 - penalty),
    alerts,
    metrics: {
      monthlyIncome,
      monthlyFixed,
      monthlyDebt,
      flexibleBudget,
      dsr: debtOut.dsr,
      dsrAfterNewBnpl: debtOut.dsrAfter,
      activeDebtCount: activeDebts.length,
      remainingDebtTotal: debtOut.remaining,
      spentMonthToDate: spendOut.spentMonthToDate,
      projectedMonthSpend: spendOut.projectedMonthSpend,
      safeDailyLimit: spendOut.safeDailyLimit,
      transactionCount: transactions.length,
    },
  };
}
