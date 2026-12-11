window.FG = window.FG || {};
(function (FG) {
  class ApiError extends Error {
    constructor(status, data) {
      super((data && (data.error || data.message)) || 'Máy chủ trả về lỗi ' + status + '.');
      this.status = status;
      this.data = data || {};
      this.reason = this.data.reason || null;
    }
  }
  FG.ApiError = ApiError;

  async function request(method, path, body) {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    let res;
    try {
      res = await fetch(FG.config.API_BASE_URL + path, {
        method,
        headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
      });
    } catch (e) {
      throw new ApiError(0, { error: 'Không kết nối được Backend (' + (FG.config.API_BASE_URL || 'chưa cấu hình') + '). Kiểm tra server hoặc CORS.' });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data);
    return data;
  }
  const DEFAULT_PATHS = {
    ocrExtract: '/api/ocr/extract',
    bnplAnalyze: '/api/bnpl/analyze',
    bnplConfirm: '/api/bnpl/confirm',
    expense: '/api/transactions/expense',
    income: '/api/transactions/income',
    goalDeposit: '/api/goals/deposit',
    dashboard: '/api/dashboard',
  };
  const path = (k) => ((FG.config && FG.config.API_PATHS) || {})[k] || DEFAULT_PATHS[k];
  FG.api = { request, path };

  const local = () => FG.backendLocal;
  const remote = () => !FG.config.USE_MOCK;
  const userId = () => (FG.auth.currentUser() || {}).id;

  FG.backend = {
    userId,
    ocrExtract(file, mode, name) {
      if (!remote()) return local().ocrExtract(file, mode, name || file.name || 'image.jpg');
      const fd = new FormData();
      fd.append('file', file, name || file.name || 'image.jpg');
      fd.append('mode', mode);
      return request('POST', path('ocrExtract'), fd);
    },
    analyzeBnpl(newBnpl, savingDays) {
      const body = { userId: userId(), newBnpl, savingDays };
      return remote() ? request('POST', path('bnplAnalyze'), body) : local().analyze(body);
    },
    async confirmBnpl(plan, decision, savingJarOptions) {
      const body = { userId: userId(), plan, decision, savingJarOptions };
      if (!remote()) return local().confirm(body);
      const res = await request('POST', path('bnplConfirm'), body);
      await local().mirror.confirm(body, res);
      return res;
    },
    async saveExpense(ocrJson, extra) {
      extra = extra || {};
      const body = { userId: userId(), ocrJson };
      if (extra.linkedBnplCartId != null && extra.linkedBnplCartId !== '') body.linkedBnplCartId = extra.linkedBnplCartId;
      if (!remote()) return local().saveExpense(body, extra);
      const res = await request('POST', path('expense'), body);
      await local().mirror.expense(body, res, extra);
      return res;
    },
    async saveIncome(incomeJson, extra) {
      const body = { userId: userId(), incomeJson };
      if (!remote()) return local().saveIncome(body, extra || {});
      const res = await request('POST', path('income'), body);
      await local().mirror.income(body, res, extra || {});
      return res;
    },
    async depositGoal(goalId, amount) {
      const rid = remote() ? local().remoteGoalId(goalId) : null;
      if (rid == null) return local().deposit({ userId: userId(), goalId, amount });
      const res = await request('POST', path('goalDeposit'), { userId: userId(), goalId: rid, amount });
      await local().mirror.deposit(goalId, res);
      return res;
    },
    dashboard() {
      return remote() ? request('GET', path('dashboard') + '?userId=' + encodeURIComponent(userId())) : local().dashboard({ userId: userId() });
    },
  };
})(window.FG);
