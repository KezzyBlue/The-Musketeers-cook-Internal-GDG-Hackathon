// Cấu hình nối Backend cho frontend FinGuard.
//
// - Có Backend (API_BASE_URL khác rỗng): đăng ký / đăng nhập qua /api/auth/*, tài khoản đó gọi 7 API Route của
//   Backend Next.js (API_BASE_URL + '/api/...') với userId của chính nó.
// - Không có Backend, hoặc tài khoản demo / khách: 7 API chạy ngay trong trình duyệt (js/store.js -> FG.backendLocal)
//   bằng đúng engine cashflow.ts + anomaly.ts của Backend (js/engine.js), trả JSON cùng cấu trúc với Backend thật.
//
// Backend được chọn tự động:
//   - localhost:3000 (`next dev` hoặc mock-server) và *.vercel.app (app Next.js đã deploy) -> Backend cùng địa chỉ
//   - Live Server, GitHub Pages, mở file trực tiếp                                          -> giả lập
// Ghi đè nhanh không cần sửa code (lưu lại trong localStorage cho các lần mở sau):
//   ?api=http://localhost:3001   -> dùng Backend ở địa chỉ đó
//   ?api=same                    -> Backend cùng địa chỉ với trang
//   ?mock=1                      -> bỏ ghi đè, quay lại tự chọn
window.FG = window.FG || {};
(function () {
  // ================= PHẦN BACKEND ĐIỀN =================
  // Địa chỉ Backend, vd. "https://finguard.vercel.app". Để "" = tự chọn như trên.
  const API_BASE_URL = "";

  // Đường dẫn 7 API (README-FRONTEND-v3.md, mục 1.1). Để "" = dùng đường dẫn mặc định ghi bên cạnh.
  const API_PATHS = {
    ocrExtract: "", //   POST /api/ocr/extract           FormData { file, mode }
    bnplAnalyze: "", //  POST /api/bnpl/analyze          { userId, newBnpl, savingDays? }
    bnplConfirm: "", //  POST /api/bnpl/confirm          { userId, plan, decision, savingJarOptions? }
    expense: "", //      POST /api/transactions/expense  { userId, ocrJson, linkedBnplCartId? }
    income: "", //       POST /api/transactions/income   { userId, incomeJson }
    goalDeposit: "", //  POST /api/goals/deposit         { userId, goalId, amount }
    dashboard: "", //    GET  /api/dashboard?userId=
  };
  // ====================================================

  const q = new URLSearchParams(location.search);
  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set: (k, v) => {
      try {
        v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
      } catch (e) {}
    },
  };
  if (q.get('mock') === '1') store.set('fg_api_base', null);
  if (q.get('api')) store.set('fg_api_base', q.get('api') === 'same' ? location.origin : q.get('api').replace(/\/+$/, ''));

  const sameOrigin =
    (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port === '3000') || /\.vercel\.app$/.test(location.hostname);
  const base = store.get('fg_api_base') || API_BASE_URL || (sameOrigin ? location.origin : '');

  // Chỉ tài khoản đăng nhập qua Backend (user.remote) mới gọi API thật; demo / khách / tài khoản trên máy luôn giả lập
  let user = null;
  try {
    user = (JSON.parse(store.get('fg_session')) || {}).user || null;
  } catch (e) {}

  FG.config = {
    API_BASE_URL: base,
    API_PATHS,
    HAS_BACKEND: !!base,
    USE_MOCK: !base || !(user && user.remote),
  };
})();
