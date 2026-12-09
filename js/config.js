// Cấu hình nối Backend cho frontend FinGuard. Đổi 2 dòng API_BASE_URL + USER_ID là cắm được Backend thật.
//
// - USE_MOCK = true : không cần server. 7 API chạy ngay trong trình duyệt (js/store.js -> FG.backendLocal) bằng đúng
//   engine cashflow.ts + anomaly.ts của Backend (js/engine.js), trả JSON cùng cấu trúc với Backend thật.
// - USE_MOCK = false: gọi thẳng 7 API Route của Backend Next.js: API_BASE_URL + '/api/...', gửi kèm USER_ID.
//
// Ghi đè nhanh không cần sửa code (lưu lại trong localStorage cho các lần mở sau):
//   ?api=http://localhost:3001&userId=1   -> dùng Backend thật ở địa chỉ đó với user id 1
//   ?api=same                              -> Backend cùng địa chỉ với trang (vd. mock-server làm proxy)
//   ?mock=1                                -> quay lại chế độ giả lập, xóa ghi đè
window.FG = window.FG || {};
(function () {
  // ======== 2 DÒNG CẦN ĐỔI KHI CẮM BACKEND THẬT ========
  const API_BASE_URL = ''; // vd. 'https://finguard-backend.vercel.app' ('' = tự chọn theo cách mở trang)
  const USER_ID = 'demo'; // id của user demo trong bảng users trên Supabase
  // =====================================================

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
  if (q.get('mock') === '1') ['fg_api_base', 'fg_user_id'].forEach((k) => store.set(k, null));
  if (q.get('api')) store.set('fg_api_base', q.get('api') === 'same' ? location.origin : q.get('api').replace(/\/+$/, ''));
  if (q.get('userId')) store.set('fg_user_id', q.get('userId'));

  // Mở qua mock-server (node mock-server/server.mjs -> http://localhost:3000): gọi API thật của server đó
  const viaMockServer = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port === '3000';
  const base = store.get('fg_api_base') || API_BASE_URL || (viaMockServer ? location.origin : '');

  FG.config = {
    API_BASE_URL: base,
    USE_MOCK: !base,
    USER_ID: store.get('fg_user_id') || USER_ID,
  };
})();
