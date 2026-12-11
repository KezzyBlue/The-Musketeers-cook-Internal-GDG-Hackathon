// Cấu hình nối Backend cho frontend FinGuard.
//
// - Khi chạy trong Next.js, frontend gọi API cùng origin (không cần cấu hình CORS).
// - ?mock=1 chuyển sang dữ liệu giả lập trên trình duyệt.
// - ?api=http://localhost:3001&userId=123 dùng Backend ở máy chủ khác.
//
// Ghi đè nhanh không cần sửa code (lưu lại trong localStorage cho các lần mở sau):
//   ?api=http://localhost:3001&userId=1   -> dùng Backend thật ở địa chỉ đó với user id 1
//   ?api=same                              -> Backend cùng địa chỉ với trang (vd. mock-server làm proxy)
//   ?mock=1                                -> quay lại chế độ giả lập, xóa ghi đè
window.FG = window.FG || {};
(function () {
  const API_BASE_URL = '';
  const USER_ID = '';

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
  if (q.get('mock') === '1') {
    ['fg_api_base', 'fg_user_id'].forEach((k) => store.set(k, null));
    store.set('fg_force_mock', '1');
  }
  if (q.get('api')) {
    store.set('fg_api_base', q.get('api') === 'same' ? location.origin : q.get('api').replace(/\/+$/, ''));
    store.set('fg_force_mock', null);
  }
  if (q.get('userId')) store.set('fg_user_id', q.get('userId'));

  const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
  const forceMock = store.get('fg_force_mock') === '1';
  const base = forceMock ? '' : store.get('fg_api_base') || API_BASE_URL || (isHttp ? location.origin : '');

  FG.config = {
    API_BASE_URL: base,
    USE_MOCK: !base,
    USER_ID: store.get('fg_user_id') || USER_ID || null,
  };
})();
