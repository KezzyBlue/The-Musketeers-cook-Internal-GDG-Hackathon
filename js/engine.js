(function (root) {
  const cashflow = (function () {

                                                                              
                                
              
                   
                          
                                                                                 
                                                                                          
                                                           
                                                                                
                                                                                            
                                                              
                                                                                                                          
                                                                       
 
                                    
               
                 
                                                                                                        
 
                                       
                                                                                              
                                                                                                                            
                                                                                                                                             
                                                                               
                                                                                                             
                                                                                         
 
                                  
                                                                              
                                                                                            
                                                                                                               
                                                                                                              
 
                             
                                                                                   
                
                                                                                    
 
                                     
                   
                                         
                                                                    
                                                                                                  
                                                                                                              
                                                                                                  
                                                                                       
                                                                       
 
                                                                  
                                                                        
                                           
                            
                  
                       
             
                    
                                    
                       
                           
    
                                                                                              
                 
                 
                     
                          
                     
           
                                                                                 
                                                     
                         
                  
                                                                                                        
                                                                               
                                                                
                       
                              
                                                                      
                                                                                          
    
                                         
                     
                                                                                                      
                                                                      
                                                                  
           
                                 
 
function isSameDayOfMonth(date      , targetDay        )          {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return date.getDate() === Math.min(targetDay, lastDay);
}

function toISODate(date      )         {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(base      , n        )       {
  const d = new Date(base);
  d.setDate(base.getDate() + n);
  return d;
}

function todayInTimeZone(tz = "Asia/Ho_Chi_Minh")       {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const vnd = new Intl.NumberFormat("vi-VN");
const fmt = (n        ) => vnd.format(Math.round(n));
const clamp = (n        , lo        , hi        ) => Math.min(hi, Math.max(lo, n));

function validateInputs(
  profile                      ,
  newBnpl               ,
  horizonDays        
)       {
  const isDay = (n        ) => Number.isInteger(n) && n >= 1 && n <= 31;
  const isMoney = (n        ) => Number.isFinite(n) && n >= 0;

  if (!Number.isInteger(horizonDays) || horizonDays < 1) {
    throw new RangeError("horizonDays phải là số nguyên >= 1");
  }
  if (!Number.isFinite(profile.currentBalance) || !isMoney(profile.minLivingBudget)) {
    throw new RangeError("currentBalance / minLivingBudget không hợp lệ");
  }
  if (profile.estimatedDailySpend !== undefined && !isMoney(profile.estimatedDailySpend)) {
    throw new RangeError("estimatedDailySpend phải là số >= 0");
  }
  for (const it of [...profile.expectedIncomes, ...profile.fixedExpenses]) {
    if (!isMoney(it.amount) || !isDay(it.dayOfMonth)) {
      throw new RangeError(`Khoản thu/chi "${it.name}" có amount hoặc dayOfMonth không hợp lệ`);
    }
  }
  for (const d of [...profile.existingDebts, newBnpl]) {
    if (!isMoney(d.amountPerTerm) || !isMoney(d.totalPayable) || !isDay(d.dueDayOfMonth)) {
      throw new RangeError(`Khoản nợ "${d.provider}" có số tiền hoặc dueDayOfMonth không hợp lệ`);
    }
    if (!Number.isInteger(d.selectedTerm) || d.selectedTerm < 1) {
      throw new RangeError(`Khoản nợ "${d.provider}" có selectedTerm không hợp lệ`);
    }
  }
}

                  
                   
               
                  
                        
                       
 
                  
                 
                                                                
                                                            
 
                      
                  
                      
                           
                               
 
function simulate(
  profile                      ,
  newBnpl                      ,
  ctx            
)         {
  const { startDate, horizonDays, skipTodayEvents, activeDebts } = ctx;

  const termsLeft = activeDebts.map((d) => d.remainingTerms ?? d.selectedTerm);
  let newTermsLeft = newBnpl ? newBnpl.remainingTerms ?? newBnpl.selectedTerm : 0;
  const dailySpend = profile.estimatedDailySpend ?? 0;

  let balance = profile.currentBalance;
  const days           = [];
  let firstDeficitIdx = -1;
  let minIdx = 0;

  for (let dayIndex = 0; dayIndex < horizonDays; dayIndex++) {
    const date = addDays(startDate, dayIndex);
    const dateStr = toISODate(date);
    const events               = [];

    const applyRecurring = !(dayIndex === 0 && skipTodayEvents);

    if (applyRecurring) {
      for (const inc of profile.expectedIncomes) {
        if (isSameDayOfMonth(date, inc.dayOfMonth)) {
          balance += inc.amount;
          events.push({ type: "INCOME", label: inc.name, amount: inc.amount });
        }
      }

      for (const exp of profile.fixedExpenses) {
        if (isSameDayOfMonth(date, exp.dayOfMonth)) {
          balance -= exp.amount;
          events.push({ type: "FIXED_EXPENSE", label: exp.name, amount: -exp.amount });
        }
      }

      if (dailySpend > 0) {
        balance -= dailySpend;
        events.push({
          type: "DAILY_LIVING",
          label: "Sinh hoạt hàng ngày (ước tính)",
          amount: -dailySpend,
        });
      }

      activeDebts.forEach((debt, idx) => {
        if (termsLeft[idx] > 0 && isSameDayOfMonth(date, debt.dueDayOfMonth)) {
          balance -= debt.amountPerTerm;
          termsLeft[idx] -= 1;
          events.push({
            type: "EXISTING_DEBT",
            label: `${debt.provider}${debt.itemName ? ` (${debt.itemName})` : ""}`,
            amount: -debt.amountPerTerm,
          });
        }
      });
    }

    if (newBnpl && newTermsLeft > 0) {
      const started = newBnpl.firstDueDate ? dateStr >= newBnpl.firstDueDate : dayIndex > 0;
      if (started && isSameDayOfMonth(date, newBnpl.dueDayOfMonth)) {
        balance -= newBnpl.amountPerTerm;
        newTermsLeft -= 1;
        events.push({
          type: "NEW_DEBT",
          label: `Đơn mới ${newBnpl.provider}${newBnpl.itemName ? ` (${newBnpl.itemName})` : ""}`,
          amount: -newBnpl.amountPerTerm,
        });
      }
    }

    const deficitAmount =
      balance < profile.minLivingBudget ? profile.minLivingBudget - balance : 0;

    if (deficitAmount > 0 && firstDeficitIdx === -1) firstDeficitIdx = dayIndex;
    if (balance < days[minIdx]?.balance) minIdx = dayIndex;

    days.push({ dayIndex, date: dateStr, balance, deficitAmount, events });
  }

  return { days, firstDeficitIdx, minIdx };
}

function describeFirstDeficit(run        , baseRun               ) {
  if (run.firstDeficitIdx < 0) return null;
  const day = run.days[run.firstDeficitIdx];

  const negatives = day.events.filter((e) => e.amount < 0);
  const causes = [
    ...negatives.filter((e) => e.type === "NEW_DEBT"),
    ...negatives.filter((e) => e.type !== "NEW_DEBT"),
  ].map((e) => e.label);

  if (baseRun) {
    const impact = baseRun.days[day.dayIndex].balance - day.balance;
    const hasNewDebtToday = day.events.some((e) => e.type === "NEW_DEBT");
    if (impact > 0 && !hasNewDebtToday) {
      causes.unshift("Các kỳ trả trước đó của đơn mới");
    }
  }
  if (causes.length === 0) {
    causes.push("Số dư đã thấp hơn ngưỡng từ trước (không có khoản chi mới trong ngày)");
  }

  return {
    date: day.date,
    dayIndex: day.dayIndex,
    deficitAmount: day.deficitAmount,
    causes,
  };
}

function runCashflowEngine(
  profile                      ,
  newBnpl               ,
  options                  = {}
)                           {
  const horizonDays = options.horizonDays ?? 60;
  validateInputs(profile, newBnpl, horizonDays);

  const startDate = options.startDate ? new Date(options.startDate) : todayInTimeZone();
  startDate.setHours(0, 0, 0, 0);

  const activeExistingDebts = profile.existingDebts.filter(
    (d) => (d.status ?? "active") === "active" && (d.remainingTerms ?? d.selectedTerm) > 0
  );

  const ctx             = {
    startDate,
    horizonDays,
    skipTodayEvents: options.todayEventsAlreadyInBalance ?? true,
    activeDebts: activeExistingDebts,
  };

  const base = simulate(profile, null, ctx);
  const sim = simulate(profile, newBnpl, ctx);

  const timeline                       = sim.days.map((d, i) => ({
    dayIndex: d.dayIndex,
    date: d.date,
    balance: d.balance,
    baselineBalance: base.days[i].balance,
    newDebtImpact: base.days[i].balance - d.balance,
    minLivingBudget: profile.minLivingBudget,
    deficitAmount: d.deficitAmount,
    events: d.events,
  }));

  const isSafe = sim.firstDeficitIdx === -1;
  const baselineSafe = base.firstDeficitIdx === -1;
  const cause                = isSafe ? "NONE" : baselineSafe ? "NEW_BNPL" : "ALREADY_SHORT";

  const firstDeficit = describeFirstDeficit(sim, base);
  const baseFirst = describeFirstDeficit(base, null);
  const minPoint = sim.days[sim.minIdx];
  const baseMin = base.days[base.minIdx];

  const extras = sim.days
    .map((d, i) => ({
      dayIndex: d.dayIndex,
      date: d.date,
      extra: d.deficitAmount - base.days[i].deficitAmount,
    }))
    .filter((x) => x.extra > 0);
  const maxExtraDeficit = extras.reduce((m, x) => Math.max(m, x.extra), 0);

  let warningMessage        ;
  if (cause === "NONE") {
    warningMessage = `An toàn! Trong ${horizonDays} ngày tới, số dư thấp nhất là ${fmt(
      minPoint.balance
    )} VNĐ (ngày ${minPoint.date}), vẫn trên ngưỡng sinh hoạt tối thiểu.`;
  } else if (cause === "NEW_BNPL") {
    warningMessage = `Cảnh báo: Nếu chốt đơn này, vào ngày ${firstDeficit .date} bạn sẽ bị thâm hụt ${fmt(
      firstDeficit .deficitAmount
    )} VNĐ ngân sách sinh hoạt do: ${firstDeficit .causes.join(
      ", "
    )}. Nếu không mua, dòng tiền của bạn vẫn an toàn.`;
  } else {
    const worsen =
      maxExtraDeficit > 0
        ? `Đơn mới sẽ làm thiếu hụt nặng thêm tối đa ${fmt(maxExtraDeficit)} VNĐ.`
        : `Đơn mới không làm tình hình xấu thêm trong ${horizonDays} ngày tới.`;
    warningMessage = `Lưu ý: Ngay cả khi không mua, vào ngày ${baseFirst .date} bạn đã thiếu ${fmt(
      baseFirst .deficitAmount
    )} VNĐ so với ngưỡng sinh hoạt. ${worsen}`;
  }

  const monthlyIncome = profile.expectedIncomes.reduce((s, i) => s + i.amount, 0);
  const monthlyFixed = profile.fixedExpenses.reduce((s, e) => s + e.amount, 0);
  const monthlyDailyLiving = (profile.estimatedDailySpend ?? 0) * 30;
  const monthlyExistingDebt = activeExistingDebts.reduce((s, d) => s + d.amountPerTerm, 0);

  const monthlyNetSurplus =
    monthlyIncome - monthlyFixed - monthlyDailyLiving - monthlyExistingDebt;
  const safeDailySaving = Math.max(0, (monthlyNetSurplus * 0.5) / 30);

  const targetAmount = newBnpl.itemPrice ?? newBnpl.totalPayable;
  const initialCapital = Math.max(0, baseMin.balance - profile.minLivingBudget);
  const remainingAmount = Math.max(0, targetAmount - initialCapital);
  const canBuyNow = remainingAmount === 0;

  const autoDaysToSave =
    safeDailySaving > 0 ? clamp(Math.ceil(remainingAmount / safeDailySaving), 7, 90) : 30;
  const rawDays = options.savingDays ?? autoDaysToSave;
  const daysToSave = canBuyNow
    ? 0
    : Number.isFinite(rawDays)
    ? clamp(Math.round(rawDays), 1, 365)
    : autoDaysToSave;
  const dailySavingAmount = canBuyNow ? 0 : Math.ceil(remainingAmount / daysToSave);

  const savingJarPlan = {
    targetAmount,
    initialCapital,
    remainingAmount,
    daysToSave,
    dailySavingAmount,
    canBuyNow,
    isAffordable:
      canBuyNow || (safeDailySaving > 0 && dailySavingAmount <= Math.ceil(safeDailySaving)),
  };

  let compensationStatus                     = "NOT_NEEDED";
  let compensationPlan                                               = null;

  if (extras.length > 0) {
    if (extras.some((x) => x.dayIndex === 0)) {
      compensationStatus = "NO_TIME";
    } else {
      compensationStatus = "AVAILABLE";
      let weeklyCutTarget = 0;
      let binding = extras[0];
      for (const x of extras) {
        const need = Math.ceil((x.extra * 7) / x.dayIndex);
        if (need > weeklyCutTarget) {
          weeklyCutTarget = need;
          binding = x;
        }
      }
      compensationPlan = {
        weeklyCutTarget,
        weeksCount: Math.max(1, Math.ceil(binding.dayIndex / 7)),
        bindingDate: binding.date,
      };
    }
  }

  return {
    status: isSafe ? "SAFE" : "DANGER",
    isSafe,
    cause,
    baseline: {
      isSafe: baselineSafe,
      firstDeficitDate: baseFirst?.date ?? null,
      minBalance: baseMin.balance,
      minBalanceDate: baseMin.date,
    },
    activeExistingDebtsCount: activeExistingDebts.length,
    firstDeficit,
    maxExtraDeficit,
    minBalancePoint: { date: minPoint.date, balance: minPoint.balance },
    warningMessage,
    savingJarPlan,
    compensationStatus,
    compensationPlan,
    timeline,
  };
}

  return { runCashflowEngine };
  })();

  const anomaly = (function () {

             
                
                           
                       
                    
                             
             
            
             
                         
                       
                           
              
          
              
                 
                      
           
                           
          
             
          
          
          
               
                  
            
                                 
                       
                         
                                    
                                       
                                  
                                  
                                
 
                                     
              
                               
                                   
                                      
                                        
                                           
                                                                
 
                            
                                        
     
                
             
                           
                          
                        
                        
                        
      
                                                     
                       
       
              
                         
                       
                  
                     
             
                        
                     
                   
                        
                       
                         
                 
                        
                   
              
                            
                               
                    
            
                    
                         
                                                                                   
                              
                  
                     
                
                  
                     
 
                                        
               
                            
                                                    
                                                            
            
                          
                         
                        
                           
                       
                                   
                            
                               
                             
                                       
                                  
                             
    
 
                               
       
                            
                           
                                  
                                 
                                 
                                                  
                                                                            
                                       
                                                                   
                                              
             
                                                                             
                                                                               
                                                                 
                                                                   
                                                               
                                      
                                   
                                                               
                                                                         
                                                                         
                    
                                                              
                                                                         
                                                                        
                                  
                                 
              
                                                                                          
                                              
 
const DEFAULT_HEALTH_CONFIG               = {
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

const CREDIT_METHODS                  = ["SPAYLATER", "MOMO_TRA_SAU"];
const SEVERITY_RANK                           = { INFO: 0, WARNING: 1, DANGER: 2 };

const vnd = new Intl.NumberFormat("vi-VN");
const fmt = (n        ) => vnd.format(Math.round(n));
const pct = (x        ) => `${Math.round(x * 100)}%`;

function toISODate(d      )         {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function todayInTimeZone(tz = "Asia/Ho_Chi_Minh")       {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function parseISO(iso        )       {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function isValidISODate(iso        )          {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return toISODate(parseISO(iso)) === iso;
}

function addDaysISO(iso        , n        )         {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

function median(values          )         {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function sum(values          )         {
  return values.reduce((s, v) => s + v, 0);
}

function topBy   (items     , key                  , n        )      {
  return [...items].sort((a, b) => key(b) - key(a)).slice(0, n);
}

function parseExpenseOcr(
  json                ,
  opts                                             = {}
)                 {
  if (!json.isDeduction) return { ok: false, reason: "NOT_A_DEDUCTION" };

  const amount = json.amount;
  if (amount == null || !Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: "MISSING_AMOUNT" };
  }

  const date = json.transactionDate ?? opts.defaultDate ?? null;
  if (!date) return { ok: false, reason: "MISSING_DATE" };
  if (!isValidISODate(date)) return { ok: false, reason: "INVALID_DATE" };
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

function dedupeTransactions(txs                      )                       {
  const seen = new Set        ();
  const out                       = [];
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

                                     
function severityByThreshold(value        , warn        , danger        )                  {
  if (value >= danger) return "DANGER";
  if (value >= warn) return "WARNING";
  return null;
}

function analyzeDebts(
  activeDebts                 ,
  cashflow                          ,
  newBnpl                           ,
  monthlyIncome        ,
  monthlyDebt        ,
  cfg              ,
  push      
) {
  let dsr                = null;
  let dsrAfter                = null;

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

                                                                                   
  const debtEvents            = [];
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

  let bestWindow                                                             = null;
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
    const sev                  =
      byShare === "DANGER" ? "DANGER" : byShare ?? (byCount                   );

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

                          
                           
                                     
                                
 
function analyzeSpending(
  txsRaw                      ,
  asOf      ,
  monthlyIncome        ,
  monthlyDebt        ,
  flexibleBudget        ,
  cfg              ,
  push      
)                 {
  const asOfISO = toISODate(asOf);
  const curMonth = asOfISO.slice(0, 7);
  const dayOfMonth = asOf.getDate();
  const daysInMonth = new Date(asOf.getFullYear(), asOf.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - dayOfMonth;

  const all = dedupeTransactions(txsRaw).filter(
    (t) => t.amount > 0 && isValidISODate(t.transactionDate) && t.transactionDate <= asOfISO
  );
  const isExcluded = (t                    ) =>
    cfg.excludedCategories.includes((t.category ?? "Khác")                   );
  const spend = all.filter((t) => !isExcluded(t));
  const catOf = (t                    ) => t.category ?? "Khác";

  const cur = spend.filter((t) => t.transactionDate.startsWith(curMonth));
  const spentMTD = sum(cur.map((t) => t.amount));

  let projected                = null;
  let safeDailyLimit                = null;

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
        const sev                  =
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

  const firstDate = all.length ? all.map((t) => t.transactionDate).sort()[0] : null;
  const byMonthCat = new Map                             ();
  for (const t of spend) {
    const m = t.transactionDate.slice(0, 7);
    if (m >= curMonth) continue;
    const cats = byMonthCat.get(m) ?? new Map                ();
    cats.set(catOf(t), (cats.get(catOf(t)) ?? 0) + t.amount);
    byMonthCat.set(m, cats);
  }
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
    const curByCat = new Map                ();
    for (const t of cur) curByCat.set(catOf(t), (curByCat.get(catOf(t)) ?? 0) + t.amount);

    const findings                                                                          = [];
    for (const [category, spentCat] of curByCat) {
      const projCat = (spentCat / dayOfMonth) * daysInMonth;
      const usual = median(historyMonths.map((m) => byMonthCat.get(m)?.get(category) ?? 0));
      if (usual <= 0) continue;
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

  const windowStart = addDaysISO(asOfISO, -(cfg.anomalyLookbackDays - 1));
  const recent = spend.filter((t) => t.transactionDate >= windowStart);
  const older = spend.filter((t) => t.transactionDate < windowStart);

  const largeHits                       = [];
  const outlierHits                                                                 = [];

  for (const t of recent) {
    const isLarge =
      monthlyIncome > 0 && t.amount >= cfg.largeTxShareOfIncome * monthlyIncome;
    if (isLarge) {
      largeHits.push(t);
      continue;
    }
    const sameCat = older.filter((o) => catOf(o) === catOf(t)).map((o) => o.amount);
    if (sameCat.length < cfg.minTxForOutlier || t.amount < cfg.minOutlierAmount) continue;
    const med = median(sameCat);
    const mad = median(sameCat.map((x) => Math.abs(x - med)));
    const scale = Math.max(1.4826 * mad, 0.25 * med);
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

  if (flexibleBudget > 0) {
    const dailyBudget = flexibleBudget / 30;
    const byDay = new Map                ();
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

  const dupMap = new Map                              ();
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

function analyzeCashflowSignals(
  profile                      ,
  cashflow                          ,
  monthlyIncome        ,
  cfg              ,
  push      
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

                              
                                
                                                                  
                                     
                                                                  
              
                                 
 
function analyzeFinancialHealth(input             )                        {
  const cfg               = { ...DEFAULT_HEALTH_CONFIG, ...input.config };
  const { profile, cashflow, transactions, newBnpl } = input;

  const asOf = input.asOf ? new Date(input.asOf) : todayInTimeZone();
  asOf.setHours(0, 0, 0, 0);

  const alerts                = [];
  const push       = (a) => alerts.push(a);

  const activeDebts = profile.existingDebts.filter(
    (d) => (d.status ?? "active") === "active" && (d.remainingTerms ?? d.selectedTerm) > 0
  );

  const monthlyIncome = sum(profile.expectedIncomes.map((i) => i.amount));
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
  return { analyzeFinancialHealth, parseExpenseOcr, dedupeTransactions, DEFAULT_HEALTH_CONFIG };
  })();

  root.FG = root.FG || {};
  root.FG.engine = Object.assign({}, cashflow, anomaly);
})(typeof window !== 'undefined' ? window : globalThis);
