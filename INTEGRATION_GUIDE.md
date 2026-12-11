# Cắm frontend FinGuard vào Backend thật (3 bước)

Frontend gọi Backend qua đúng một chỗ: `js/api.js` (`FG.backend.*`, 7 API của `BACKEND-CODE-FULL-v2.md`). Không trang nào gọi Supabase trực tiếp.

## Bước 1. Kiểm Backend bằng test hợp đồng

Chạy Backend Next.js (vd. `npm run dev` ở cổng 3001), rồi ở thư mục frontend:

```bash
API=http://localhost:3001 USER_ID=<id-user-demo> node mock-server/test-contract.mjs
```

Test gọi đủ 7 route với các tình huống đúng và lỗi (400 `{ ok:false, reason }`, 404, 409...). Route nào lệch tên trường hay mã lỗi sẽ hiện `FAIL` kèm JSON thật. Các test OCR theo tên tệp chỉ chạy với mock (Backend thật đọc nội dung ảnh).

## Bước 2. Đặt frontend vào `public/` của app Next.js

Chép toàn bộ nhánh này (trừ `.gitignore`, `INTEGRATION_GUIDE.md`) vào `public/`. `js/config.js` tự nhận Backend cùng địa chỉ khi trang chạy ở `localhost:3000` hoặc `*.vercel.app`, không cần sửa code. Backend ở domain khác thì đặt `API_BASE_URL` trong `js/config.js`, hoặc mở `.../auth.html?api=http://localhost:3001` (lưu vào localStorage); `?mock=1` để bỏ ghi đè.

- Đăng ký / đăng nhập / đăng xuất gọi `/api/auth/register | login | logout`. Tài khoản đăng nhập qua Backend gửi `userId` = `users.id` của chính nó; không còn `USER_ID` cố định.
- Tài khoản demo (`demo@finguard.vn`) và tài khoản khách luôn chạy giả lập trên máy, kể cả khi có Backend.
- Địa chỉ không có `/api/auth/*` (404/405, vd. mock-server chưa nối Backend, hosting tĩnh): đăng ký / đăng nhập tự dùng tài khoản trên máy.

## Bước 3. Frontend khác domain với Backend: xử lý CORS (chọn 1)

- **Backend thêm CORS** cho `/api/*` (`Access-Control-Allow-Origin` = domain frontend, cho phép `POST`, `Content-Type`), hoặc
- **Chạy chung địa chỉ** qua mock-server làm proxy: `BACKEND_URL=http://localhost:3001 node mock-server/server.mjs`, mở http://localhost:3000. Frontend gọi `/api/*` cùng địa chỉ, server chuyển tiếp nguyên văn sang Backend.

## Ghi chú

- Sau khi Backend lưu thành công, frontend ghi một bản sao vào dữ liệu trên máy để các trang chưa có API (Sổ giao dịch, Mục tiêu, Tổng quan) cập nhật ngay. Thẻ sức khỏe ví và danh sách khoản nợ trong Review Card lấy từ `GET /api/dashboard`.
- Không có Backend (Live Server, GitHub Pages, Vercel tĩnh, mở file): 7 API chạy ngay trong trình duyệt bằng cùng engine `cashflow.ts` + `anomaly.ts` (`js/engine.js`, bản JS biên dịch nguyên văn từ hai tệp này trên nhánh `main`). Khi Backend sửa engine trên `main`, cần biên dịch lại `js/engine.js` để kết quả giả lập khớp Backend.
- Backend cần làm trước: tạo 7 route `app/api/**`; thêm cột `bnplCart.itemPrice`, `bnplCart.cooldownUntil`, `goals.bnplCartId`, `goals.name`, `goals.dailySavingAmount`; đổi `bnplCartLog.bnplCardId` thành `bnplCartId`; giữ `merchant` trong `expenseSchema`; truyền `estimatedDailySpend` vào `buildUserProfile`; tạo user demo và báo `userId`.
