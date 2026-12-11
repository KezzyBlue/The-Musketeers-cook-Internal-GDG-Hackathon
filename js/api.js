// Lớp nối Backend: 7 API Route của Backend Next.js (BACKEND-CODE-FULL-v2.md). Mọi trang chỉ gọi FG.backend.*
//   POST /api/ocr/extract           FormData { file, mode: "bnpl"|"expense"|"income" } -> { mode, data, parseCheck? }
//   POST /api/bnpl/analyze          { userId, newBnpl, savingDays? }                    -> { cashflow, health, nudgeMessage }
//   POST /api/bnpl/confirm          { userId, plan, decision, savingJarOptions? }       -> { ok, bnplCart, goal }
//   POST /api/transactions/expense  { userId, ocrJson, linkedBnplCartId? }              -> { ok, expense } | 400 { ok:false, reason } | 409
//   POST /api/transactions/income   { userId, incomeJson }                              -> { ok, income }  | 400 | 409
//   POST /api/goals/deposit         { userId, goalId, amount }                          -> { ok, goalId, savedAmount, targetAmount, remainingAmount, isCompleted }
//   GET  /api/dashboard?userId=     -> { profile, cashflow, health, activeDebts, pending48hList, savingJars }
// Đăng nhập: POST /api/auth/register | /api/auth/login | /api/auth/logout (gọi từ FG.auth, js/store.js).
// USE_MOCK = true: cùng 7 hàm chạy trong trình duyệt (FG.backendLocal, js/store.js), cùng cấu trúc JSON, cùng mã lỗi.
// USE_MOCK = false: sau khi Backend lưu thành công, bản sao được ghi vào dữ liệu trên máy (FG.backendLocal.mirror)
// để các trang chưa có API (Sổ giao dịch, Mục tiêu, Tổng quan) cập nhật ngay.
window.FG = window.FG || {};
(function (FG) {
  // Lỗi có mã HTTP và thân JSON của Backend: err.status (400, 404, 409, 500), err.data ({ ok:false, reason } | { error })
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
        // FormData: KHÔNG tự đặt Content-Type, trình duyệt tự thêm boundary multipart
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
  // Đường dẫn 7 API: điền trong FG.config.API_PATHS (js/config.js); để "" thì dùng mặc định dưới đây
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
  // Tài khoản Backend: id là users.id trên Supabase; tài khoản trên máy: id cục bộ
  const userId = () => (FG.auth.currentUser() || {}).id;

  FG.backend = {
    userId,
    // file: Blob/File ảnh, name: tên tệp (mock đọc tên tệp để chọn tình huống thử, vd. "...-other.png")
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
    // extra: { linkedBnplCartId, note, account } — note/account chỉ lưu trên máy (Backend chưa có cột)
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
    // goalId: id hũ trên máy. Hũ do Backend tạo (qua /bnpl/confirm) mang remoteId; hũ tự tạo trên máy thì nạp tại chỗ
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
