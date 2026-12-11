window.FG = window.FG || {};
(function (FG) {
  const VARIABLE = ['food', 'coffee', 'transport', 'shopping', 'entertainment', 'health', 'other-expense'];
  const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
  const iso = (y, m, d) => FG.date.iso(new Date(y, m, Math.min(d, daysIn(y, m))));

  function dueDate(firstDue, k) {
    const d = FG.date.parse(firstDue);
    const m = d.getMonth() + k;
    return iso(d.getFullYear() + Math.floor(m / 12), ((m % 12) + 12) % 12, d.getDate());
  }

  function dues(debt) {
    const out = [];
    for (let k = 0; k < debt.count; k++)
      out.push({ date: dueDate(debt.firstDue, k), amount: debt.amount, index: k + 1, total: debt.count, paid: k < (debt.paid || 0) });
    return out;
  }

  function nextDue(debt) {
    return dues(debt).find((d) => !d.paid) || null;
  }

  function firstDueFor(dueDay, today) {
    const t = FG.date.parse(today || FG.date.today());
    let cand = iso(t.getFullYear(), t.getMonth(), dueDay);
    if (FG.date.parse(cand) - t < 5 * 864e5) cand = iso(t.getFullYear(), t.getMonth() + 1, dueDay);
    return cand;
  }

  function firstDueAfter(dueDay, today) {
    const t = today || FG.date.today();
    const d = FG.date.parse(t);
    let c = iso(d.getFullYear(), d.getMonth(), dueDay);
    if (c <= t) c = iso(d.getFullYear(), d.getMonth() + 1, dueDay);
    return c;
  }

  function firstDueFromDay(dueDay, paid) {
    const t = FG.date.today();
    const d = FG.date.parse(t);
    let next = iso(d.getFullYear(), d.getMonth(), dueDay);
    if (next < t) next = iso(d.getFullYear(), d.getMonth() + 1, dueDay);
    return dueDate(next, -(paid || 0));
  }

  function incomesOf(profile) {
    const p = profile || {};
    if (Array.isArray(p.expectedIncomes)) return p.expectedIncomes;
    return p.income > 0 ? [{ name: p.incomeLabel || 'Thu nhập hàng tháng', amount: p.income, dayOfMonth: p.payday || 1 }] : [];
  }

  function dailySpend(profile, txs) {
    if (profile && profile.livingMonthly) return Math.round(profile.livingMonthly / 30);
    const from = FG.date.addDays(FG.date.today(), -30);
    const sum = (txs || [])
      .filter((t) => t.type === 'expense' && t.date > from && VARIABLE.includes(t.category))
      .reduce((a, t) => a + t.amount, 0);
    return Math.round(sum / 30);
  }

  function upcoming(profile, debts, days) {
    const today = FG.date.today();
    const end = FG.date.addDays(today, days);
    const out = [];
    (debts || []).forEach((d) =>
      dues(d)
        .filter((x) => !x.paid && x.date <= end)
        .forEach((x) =>
          out.push({ kind: 'debt', debtId: d.id, date: x.date, amount: x.amount, label: d.platform, item: d.item, index: x.index, total: x.total, overdue: x.date < today })
        )
    );
    const t = FG.date.parse(today);
    for (let m = 0; m <= Math.ceil(days / 28); m++)
      ((profile && profile.fixed) || []).forEach((f) => {
        const date = iso(t.getFullYear(), t.getMonth() + m, f.day);
        if (date >= today && date <= end) out.push({ kind: 'fixed', date, amount: f.amount, label: f.name, overdue: false });
      });
    return out.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
  }

  function forecast(opts) {
    const profile = opts.profile || {};
    const days = opts.days || 30;
    const today = FG.date.today();
    const daily = opts.daily != null ? opts.daily : dailySpend(profile, opts.txs);
    const buffer = profile.buffer || 0;
    const byDate = {};
    const push = (date, ev) => (byDate[date] = byDate[date] || []).push(ev);

    const debts = (opts.debts || []).slice();
    if (opts.extra) debts.push(Object.assign({ id: '__new', paid: 0, isNew: true }, opts.extra));
    debts.forEach((d) =>
      dues(d).forEach((x) => {
        if (x.paid) return;
        const date = x.date < today ? today : x.date;
        push(date, { label: d.platform + (d.item ? ', ' + d.item : ''), amount: -x.amount, kind: d.isNew ? 'new' : 'debt', index: x.index, total: x.total, overdue: x.date < today });
      })
    );
    const t = FG.date.parse(today);
    for (let m = 0; m <= Math.ceil(days / 28) + 1; m++) {
      incomesOf(profile).forEach((x) => push(iso(t.getFullYear(), t.getMonth() + m, x.dayOfMonth), { label: x.name, amount: x.amount, kind: 'income' }));
      (profile.fixed || []).forEach((f) => push(iso(t.getFullYear(), t.getMonth() + m, f.day), { label: f.name, amount: -f.amount, kind: 'fixed' }));
    }

    let bal = opts.start || 0;
    const series = [];
    for (let i = 0; i <= days; i++) {
      const date = FG.date.addDays(today, i);
      const events = (byDate[date] || []).filter((e) => i > 0 || e.kind === 'debt' || e.kind === 'new');
      const plan = profile.plan && date <= profile.plan.until ? profile.plan.perDay : 0;
      if (i > 0 && daily) events.push({ label: 'Chi sinh hoạt', amount: -Math.max(0, daily - plan), kind: 'living' });
      let inc = 0;
      let exp = 0;
      events.forEach((e) => (e.amount > 0 ? (inc += e.amount) : (exp -= e.amount)));
      bal += inc - exp;
      series.push({ date, balance: bal, income: inc, expense: exp, events });
    }
    const min = series.reduce((a, s) => (s.balance < a.balance ? s : a), series[0]);
    const firstNegative = series.find((s) => s.balance < 0) || null;
    const firstBelow = series.find((s) => s.balance < buffer) || null;
    const status = firstNegative ? 'danger' : firstBelow ? 'warning' : 'safe';
    return { series, min, firstNegative, firstBelow, buffer, daily, status };
  }

  function causes(result, date, span) {
    const from = FG.date.addDays(date, -(span == null ? 3 : span));
    const evs = [];
    result.series.filter((s) => s.date > from && s.date <= date).forEach((s) => s.events.forEach((e) => e.amount < 0 && e.kind !== 'living' && evs.push(Object.assign({ date: s.date }, e))));
    return evs.sort((a, b) => a.amount - b.amount);
  }

  FG.cashflow = { incomesOf, dues, nextDue, dueDate, firstDueFor, firstDueAfter, firstDueFromDay, dailySpend, upcoming, forecast, causes };
  FG.STATUS = {
    safe: { label: 'An toàn', cls: 'is-safe' },
    warning: { label: 'Cần chú ý', cls: 'is-warn' },
    danger: { label: 'Nguy cơ âm tiền', cls: 'is-danger' },
  };
})(window.FG);
