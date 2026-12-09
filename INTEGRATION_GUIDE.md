# Cắm frontend FinGuard vào Backend thật (3 bước)

Frontend gọi Backend qua đúng một chỗ: `js/api.js` (`FG.backend.*`, 7 API của `BACKEND-CODE-FULL-v2.md`). Không trang nào gọi Supabase trực tiếp.

## Bước 1. Kiểm Backend bằng test hợp đồng

Chạy Backend Next.js (vd. `npm run dev` ở cổng 3001), rồi ở thư mục frontend:

```bash
API=http://localhost:3001 USER_ID=<id-user-demo> node mock-server/test-contract.mjs
```

Test gọi đủ 7 route với các tình huống đúng và lỗi (400 `{ ok:false, reason }`, 404, 409...). Route nào lệch tên trường hay mã lỗi sẽ hiện `FAIL` kèm JSON thật. Các test OCR theo tên tệp chỉ chạy với mock (Backend thật đọc nội dung ảnh).

## Bước 2. Đổi 2 dòng trong `js/config.js`

```js
const API_BASE_URL = 'https://<backend-cua-nhom>.vercel.app'; // '' = chế độ giả lập
const USER_ID = '<id-user-demo>';                              // id trong bảng users
```

`API_BASE_URL` khác rỗng thì `USE_MOCK = false`. Thử nhanh không cần sửa code: mở `.../index.html?api=http://localhost:3001&userId=1` (lưu vào localStorage); `?mock=1` để quay lại giả lập.

## Bước 3. Xử lý CORS (chọn 1)

- **Backend thêm CORS** cho `/api/*` (`Access-Control-Allow-Origin` = domain frontend, cho phép `POST`, `Content-Type`), hoặc
- **Chạy chung địa chỉ** qua mock-server làm proxy: `BACKEND_URL=http://localhost:3001 node mock-server/server.mjs`, mở http://localhost:3000. Frontend gọi `/api/*` cùng địa chỉ, server chuyển tiếp nguyên văn sang Backend.

## Ghi chú

- Sau khi Backend lưu thành công, frontend ghi một bản sao vào dữ liệu trên máy để các trang chưa có API (Sổ giao dịch, Mục tiêu, Tổng quan) cập nhật ngay. Thẻ sức khỏe ví và danh sách khoản nợ trong Review Card lấy từ `GET /api/dashboard`.
- Không có Backend (GitHub Pages, Vercel tĩnh, mở file): để `API_BASE_URL = ''`, 7 API chạy ngay trong trình duyệt bằng cùng engine `cashflow.ts` + `anomaly.ts` (`js/engine.js`, bản JS biên dịch nguyên văn từ hai tệp này trên nhánh `main`). Khi Backend sửa engine trên `main`, cần biên dịch lại `js/engine.js` để kết quả giả lập khớp Backend.
- Backend cần làm trước: tạo 7 route `app/api/**`; thêm cột `bnplCart.itemPrice`, `bnplCart.cooldownUntil`, `goals.bnplCartId`, `goals.name`, `goals.dailySavingAmount`; đổi `bnplCartLog.bnplCardId` thành `bnplCartId`; giữ `merchant` trong `expenseSchema`; truyền `estimatedDailySpend` vào `buildUserProfile`; tạo user demo và báo `userId`.
