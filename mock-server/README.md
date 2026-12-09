# Server giả lập (mock server)

Giả lập đúng **7 API Route của Backend Next.js** (BACKEND-CODE-FULL-v2.md) để thử frontend FinGuard qua HTTP thật.
Không cần `npm install`: chỉ dùng thư viện có sẵn của Node 20 trở lên.

## Chạy

```bash
node mock-server/server.mjs            # giữ dữ liệu cũ trong mock-server/data.json
node mock-server/server.mjs --reset    # xóa sạch dữ liệu rồi chạy (user demo được nạp lại)
PORT=4000 node mock-server/server.mjs  # đổi cổng (frontend chỉ tự nối khi cổng là 3000; cổng khác dùng ?api=same)
BACKEND_URL=http://localhost:3001 node mock-server/server.mjs   # chuyển tiếp /api/* sang Backend Next.js thật
node mock-server/test-contract.mjs     # kiểm thử hợp đồng 7 API (tự chạy server ở cổng 3999, dữ liệu tạm)
API=http://localhost:3001 USER_ID=1 node mock-server/test-contract.mjs   # cùng bộ test với Backend thật
```

Mở http://localhost:3000: server phục vụ luôn frontend, `js/config.js` thấy cổng 3000 nên đặt `USE_MOCK = false` và gọi `/api/*` cùng địa chỉ, với `userId = "demo"` (user demo có sẵn 90 ngày dữ liệu).

Với `BACKEND_URL`, server chỉ còn phục vụ trang tĩnh và làm reverse proxy: frontend và Backend chung một địa chỉ, không vướng CORS.

## 7 API

| Phương thức | Đường dẫn | Gửi lên | Trả về |
|---|---|---|---|
| POST | `/api/ocr/extract` | multipart `file`, `mode` = `bnpl` \| `expense` \| `income` | `{ mode, data, parseCheck? }` (parseCheck chỉ có với expense) |
| POST | `/api/bnpl/analyze` | `{ userId, newBnpl, savingDays? }` | `{ cashflow, health, nudgeMessage }` |
| POST | `/api/bnpl/confirm` | `{ userId, plan, decision: pending_48h \| saving_jar \| active, savingJarOptions? }` | `{ ok, bnplCart, goal }` |
| POST | `/api/transactions/expense` | `{ userId, ocrJson, linkedBnplCartId? }` | `{ ok, expense }`; `400 { ok:false, reason }`; `409` trùng mã giao dịch |
| POST | `/api/transactions/income` | `{ userId, incomeJson }` | `{ ok, income }`; `400 { ok:false, reason: NOT_AN_INCOME \| MISSING_AMOUNT }`; `409` |
| POST | `/api/goals/deposit` | `{ userId, goalId, amount }` | `{ ok, goalId, savedAmount, targetAmount, remainingAmount, isCompleted }`; `400`; `404` |
| GET | `/api/dashboard?userId=` | | `{ profile, cashflow, health, activeDebts, pending48hList, savingJars }` |

Lỗi khác trả `{ error: "..." }` với mã `400` / `404` / `500`, giống Backend.

## Ảnh thử: tên tệp chọn tình huống

Server không gọi Gemini; `/api/ocr/extract` trả JSON mẫu sau 1,2 giây, chọn theo tên tệp:

| mode | Tên tệp chứa | Kết quả |
|---|---|---|
| bnpl | (mặc định) | `cart` SPayLater, giày 1.260.000 đ, 3 kỳ, **thiếu `dueDayOfMonth`** |
| bnpl | `other`, `khong-hop-le` | `screenType: "other"` |
| bnpl | `order`, `da-chot` | `order_confirmation` MoMo Trả sau |
| bnpl | `danger`, `laptop` | Kredivo laptop 12 kỳ |
| expense | (mặc định) | Cơm tấm 45.000 đ MoMo, hôm nay |
| expense | `tien-vao`, `not-deduction` / `no-amount` / `future` / `tra-gop` | `NOT_A_DEDUCTION` / `MISSING_AMOUNT` / `FUTURE_DATE` / trả góp 350.000 đ |
| income | (mặc định) / `tien-ra` / `no-amount` | 500.000 đ trợ cấp / `isIncome: false` / thiếu số tiền |

## Cách hoạt động

7 API chạy chính `FG.backendLocal` (js/store.js) trong sandbox `node:vm`, tính bằng engine `cashflow.ts` + `anomaly.ts` của Backend (bản JS ở `js/engine.js`, biên dịch nguyên văn từ hai tệp này trên nhánh `main`). Vì vậy JSON của server, của chế độ giả lập trong trình duyệt và của Backend thật cùng cấu trúc. Dữ liệu nằm ở `mock-server/data.json` (đã có trong `.gitignore`).
