# Bộ Code Mẫu Hoàn Chỉnh Cho Backend FinGuard (Next.js App Router + Supabase + Gemini)

Tài liệu này cung cấp **kiến trúc thư mục, giải thích từng luồng dữ liệu và code chạy được ngay** cho toàn bộ Backend của FinGuard. Đội ngũ Backend **không cần đọc hay sửa logic tính toán bên trong** 3 file lõi (`schema.ts`, `cashflow.ts`, `anomaly.ts`) — chỉ cần đặt chúng vào đúng thư mục và copy các file dưới đây vào dự án Next.js.

---

## Phần 0: Sơ đồ File (Cái nào Dùng chung, Cái nào File riêng?)

Trong **Next.js App Router**, mỗi API endpoint bắt buộc là **một file `route.ts` riêng** nằm trong thư mục trùng với đường dẫn URL của nó. Toàn bộ Backend gồm **12 file** chia thành 3 nhóm:

* **Nhóm 1 — 3 file lõi tính toán (Không sửa code bên trong):**
  * `src/lib/finguard/schema.ts` *(đổi tên từ `schema.txt`)*
  * `src/lib/finguard/cashflow.ts` *(đổi tên từ `cashflow.txt`, giữ đúng tên `cashflow.ts` để `anomaly.ts` import được)*
  * `src/lib/finguard/anomaly.ts` *(đổi tên từ `anomaly.txt`)*
* **Nhóm 2 — 2 file kết nối dùng chung (Viết 1 lần, 7 API bên dưới gọi lại):**
  * `src/lib/supabaseAdmin.ts` — Kết nối Supabase bằng quyền server.
  * `src/lib/finguard/backend-helpers.ts` — Chứa hàm chuyển đổi tên cột DB sang Engine (`buildUserProfile`, `mapExpenseRows`) và 2 hàm gọi Gemini (`extractImageToJson`, `generateNudgeMessage`).
* **Nhóm 3 — 7 file API Route riêng biệt (Mỗi luồng là 1 file `route.ts`):**
  * `src/app/api/ocr/extract/route.ts` $\rightarrow$ `POST /api/ocr/extract`
  * `src/app/api/bnpl/analyze/route.ts` $\rightarrow$ `POST /api/bnpl/analyze`
  * `src/app/api/bnpl/confirm/route.ts` $\rightarrow$ `POST /api/bnpl/confirm`
  * `src/app/api/transactions/expense/route.ts` $\rightarrow$ `POST /api/transactions/expense`
  * `src/app/api/transactions/income/route.ts` $\rightarrow$ `POST /api/transactions/income`
  * `src/app/api/goals/deposit/route.ts` $\rightarrow$ `POST /api/goals/deposit`
  * `src/app/api/dashboard/route.ts` $\rightarrow$ `GET /api/dashboard`

### Thứ tự ghép code 3 bước cho đỡ rối
1. **Bước 1 (Dựng nền):** Lấy API Key, cài thư viện, bỏ 3 file Nhóm 1 vào `src/lib/finguard/`, tạo 2 file Nhóm 2. Đảm bảo không có lỗi đỏ TypeScript.
2. **Bước 2 (Ghép luồng Demo chính trước):** Tạo 3 file route `ocr/extract`, `bnpl/analyze`, `bnpl/confirm`. Test quét 1 ảnh giỏ hàng $\rightarrow$ trả biểu đồ & lời khuyên $\rightarrow$ lưu vào Supabase.
3. **Bước 3 (Ghép các luồng còn lại):** Tạo nốt 4 file route `dashboard`, `goals/deposit`, `transactions/expense`, `transactions/income`.

---

## Phần 1: Lấy API Key & Cài đặt Môi trường

### 1.1. Cách lấy API Key

1. **Lấy `GEMINI_API_KEY` (Google AI Studio):**
   * Truy cập trang Google AI Studio (`aistudio.google.com`) và đăng nhập bằng tài khoản Google.
   * Chọn **Get API key** ở góc trái (hoặc **Create API key**), chọn dự án Google Cloud bất kỳ (hoặc tạo mới).
   * Copy chuỗi key (bắt đầu bằng `AIza...`). Gói miễn phí của `gemini-2.5-flash` đủ dùng cho toàn bộ quá trình phát triển và demo Hackathon.

2. **Lấy thông tin kết nối Supabase:**
   * Truy cập dự án của nhóm trên Supabase Dashboard (`supabase.com/dashboard`).
   * Vào mục **Project Settings** (biểu tượng bánh răng) $\rightarrow$ **API**.
   * Copy **Project URL** (gán vào `NEXT_PUBLIC_SUPABASE_URL`).
   * Copy **service_role secret** (gán vào `SUPABASE_SERVICE_ROLE_KEY`). *Lưu ý: Chỉ dùng `service_role` ở Backend (API Routes), tuyệt đối không đẩy ra Frontend.*

### 1.2. Cài thư viện & Tạo file `.env.local`

Chạy lệnh cài đặt thư viện ở thư mục gốc của dự án Next.js:

```bash
npm install @google/genai @supabase/supabase-js
```

Tạo file `.env.local` ở thư mục gốc:

```env
GEMINI_API_KEY=AIzaSy_dien_key_cua_ban_vao_day
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

---

## Phần 2: File Kết nối Dùng Chung (Tạo 2 file riêng này trước)

* **Giải thích:** Thay vì để 7 API Route phải tự kết nối lại Supabase hay tự viết lại hàm gọi Gemini, ta gom hết vào 2 file dùng chung này.

### 2.1. File `src/lib/supabaseAdmin.ts`

```typescript
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Client dành riêng cho Backend (API Routes) để đọc/ghi DB không bị chặn bởi RLS
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false },
});
```

### 2.2. File `src/lib/finguard/backend-helpers.ts`

```typescript
import { GoogleGenAI } from "@google/genai";
import { bnplCartSchema, expenseSchema, incomeSchema } from "./schema";
import {
  type UserFinancialProfile,
  type BnplPlanInput,
  type CashflowSimulationResult,
  type DebtStatus,
} from "./cashflow";
import {
  type ExpenseTransaction,
  type FinancialHealthReport,
} from "./anomaly";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

/**
 * Lấy ngày hôm nay dạng YYYY-MM-DD theo múi giờ Việt Nam (tránh lệch ngày khi deploy Vercel UTC).
 */
export function getTodayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Chuyển dữ liệu thô từ bảng `users` và `bnplCart` trên Supabase
 * sang đúng kiểu UserFinancialProfile mà cashflow.ts và anomaly.ts yêu cầu.
 */
export function buildUserProfile(userRow: any, bnplRows: any[]): UserFinancialProfile {
  return {
    currentBalance: Number(userRow.balance ?? 0),
    minLivingBudget: Number(userRow.minLivingBudget ?? 0),
    // expectedIncome và fixedExpenses trên DB cần là cột kiểu jsonb lưu mảng [{ name, amount, dayOfMonth }]
    expectedIncomes: Array.isArray(userRow.expectedIncome) ? userRow.expectedIncome : [],
    fixedExpenses: Array.isArray(userRow.fixedExpenses) ? userRow.fixedExpenses : [],
    existingDebts: (bnplRows ?? []).map((d) => ({
      id: String(d.id),
      provider: d.provider,
      itemName: d.itemName ?? null,
      totalPayable: Number(d.totalPayable),
      itemPrice: d.itemPrice != null ? Number(d.itemPrice) : undefined,
      selectedTerm: Number(d.selectedTerm),
      remainingTerms:
        d.remainingTerms != null ? Number(d.remainingTerms) : Number(d.selectedTerm),
      amountPerTerm: Number(d.amountPerTerm),
      dueDayOfMonth: Number(d.dueDayOfMonth),
      status: d.debtStatus as DebtStatus,
    })),
  };
}

/**
 * Chuyển các dòng từ bảng `expense` sang mảng ExpenseTransaction[] cho anomaly.ts.
 */
export function mapExpenseRows(rows: any[]): ExpenseTransaction[] {
  return (rows ?? []).map((r) => ({
    id: r.id != null ? String(r.id) : undefined,
    amount: Number(r.amount),
    category: r.category ?? null,
    paymentMethod: r.paymentMethod ?? null,
    transactionDate: r.transactionDate, // Chuỗi YYYY-MM-DD
    transactionTime: r.transactionTime ?? null,
    transactionId: r.transactionId ?? null,
  }));
}

/**
 * Gọi Gemini 2.5 Flash OCR ảnh chụp màn hình -> trả về JSON chuẩn theo schema.ts.
 */
export async function extractImageToJson(
  base64Image: string,
  mimeType: string,
  mode: "bnpl" | "expense" | "income",
  todayISO: string
) {
  const schemaMap = {
    bnpl: bnplCartSchema,
    expense: expenseSchema,
    income: incomeSchema,
  };

  const promptMap = {
    bnpl: `Trích xuất thông tin đơn hàng hoặc lịch trả góp BNPL từ ảnh chụp màn hình. Ngày hôm nay là ${todayISO}. Không tự suy đoán các trường không hiển thị trên ảnh.`,
    expense: `Trích xuất thông tin giao dịch chi tiêu bị trừ tiền từ ảnh biên lai/biến động số dư. Ngày hôm nay là ${todayISO}. Nếu ảnh chỉ ghi ngày/tháng mà thiếu năm, hãy dùng năm hiện tại của ${todayISO}.`,
    income: `Trích xuất thông tin giao dịch nhận tiền (thu nhập) từ ảnh biến động số dư. Ngày hôm nay là ${todayISO}. Nếu ảnh chỉ ghi ngày/tháng mà thiếu năm, hãy dùng năm hiện tại của ${todayISO}.`,
  };

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        inlineData: {
          mimeType,
          data: base64Image,
        },
      },
      { text: promptMap[mode] },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: schemaMap[mode],
      temperature: 0.1, // Giữ thấp để OCR bóc tách chính xác, không bịa số
    },
  });

  if (!response.text) {
    throw new Error("Gemini không trả về nội dung OCR.");
  }

  return JSON.parse(response.text);
}

/**
 * Gọi Gemini Nudge sinh đoạn nhắc nhở tâm lý dựa trên kết quả của cashflow + anomaly.
 * Chỉ gọi Gemini khi severity là WARNING hoặc DANGER để tiết kiệm quota.
 */
export async function generateNudgeMessage(
  newBnpl: BnplPlanInput,
  cashflow: CashflowSimulationResult,
  health: FinancialHealthReport
): Promise<string> {
  if (health.severity !== "WARNING" && health.severity !== "DANGER") {
    return cashflow.warningMessage;
  }

  const topAlerts = health.alerts
    .slice(0, 3)
    .map((a) => `- [${a.severity}] ${a.title}: ${a.message}`)
    .join("\n");

  const prompt = `Bạn là trợ lý tài chính FinGuard. Hãy viết MỘT đoạn nhắc nhở ngắn (tối đa 3 câu, khoảng 60-80 từ) bằng tiếng Việt tự nhiên, thẳng thắn nhưng đồng cảm với người trẻ sắp mua trả góp.

Thông tin đơn hàng đang cân nhắc:
- Sản phẩm: ${newBnpl.itemName ?? "Đơn hàng"} (${newBnpl.provider})
- Tổng trả góp: ${newBnpl.totalPayable.toLocaleString("vi-VN")}đ (${newBnpl.selectedTerm} kỳ, mỗi kỳ ${newBnpl.amountPerTerm.toLocaleString("vi-VN")}đ)

Kết quả mô phỏng dòng tiền:
- Mức độ rủi ro: ${health.severity} (Điểm sức khỏe ví: ${health.healthScore}/100)
- Cảnh báo dòng tiền: ${cashflow.warningMessage}
- Phương án Hũ tích lũy thay thế: cần để dành ${cashflow.savingJarPlan.dailySavingAmount.toLocaleString("vi-VN")}đ/ngày trong ${cashflow.savingJarPlan.daysToSave} ngày.

Các cảnh báo bất thường nổi bật:
${topAlerts || "- Không có cảnh báo chi tiêu bổ sung."}

Yêu cầu: Không dùng gạch đầu dòng, không lặp lại máy móc toàn bộ con số, nhấn mạnh vào rủi ro thủng ví/áp lực trả nợ và gợi ý nhẹ nhàng chuyển sang Hoãn 48 giờ hoặc Hũ tích lũy.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: { temperature: 0.7 },
    });

    return response.text?.trim() || cashflow.warningMessage;
  } catch (error) {
    // Fallback an toàn nếu Gemini lỗi hoặc timeout
    console.error("Gemini Nudge error:", error);
    return cashflow.warningMessage;
  }
}
```

---

## Phần 3: Code Chi tiết Từng Luồng API Route (Mỗi luồng là 1 file `route.ts` riêng)

> **Lưu ý về `userId`:** Trong các file mẫu dưới đây, `userId` được nhận từ `body` hoặc `searchParams` để nhóm test nhanh. Khi ghép Supabase Auth, chỉ cần lấy `userId` từ session ở đầu mỗi hàm.

### Luồng 0: Quét ảnh lấy dữ liệu thô (`POST /api/ocr/extract`)

* **Giải thích luồng:** Người dùng chụp ảnh (giỏ hàng BNPL, hóa đơn chi tiêu, hoặc biến động cộng tiền) rồi gửi lên. API này **chưa lưu gì vào Database**, chỉ chuyển ảnh sang Gemini để bóc tách chữ thành JSON và trả về cho Frontend hiển thị lên Review Card cho user kiểm tra/sửa lại. Riêng với ảnh chi tiêu, Backend chạy thử trước hàm `parseExpenseOcr` để báo luôn nếu ảnh bị mờ số tiền hoặc chụp nhầm ảnh không phải trừ tiền.
* **File riêng:** `src/app/api/ocr/extract/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { extractImageToJson, getTodayISO } from "@/lib/finguard/backend-helpers";
import { parseExpenseOcr } from "@/lib/finguard/anomaly";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const mode = formData.get("mode") as "bnpl" | "expense" | "income" | null;

    if (!file || !mode || !["bnpl", "expense", "income"].includes(mode)) {
      return NextResponse.json(
        { error: "Thiếu file ảnh hoặc mode không hợp lệ (bnpl | expense | income)." },
        { status: 400 }
      );
    }

    // Chuyển File sang Base64 để gửi cho Gemini
    const arrayBuffer = await file.arrayBuffer();
    const base64Image = Buffer.from(arrayBuffer).toString("base64");
    const mimeType = file.type || "image/jpeg";
    const todayISO = getTodayISO();

    // Gọi Gemini OCR
    const data = await extractImageToJson(base64Image, mimeType, mode, todayISO);

    // Nếu là luồng chi tiêu, chạy kiểm duyệt thử bằng parseExpenseOcr để Frontend gắn cảnh báo lên Review Card
    if (mode === "expense") {
      const parseCheck = parseExpenseOcr(data, { maxDate: todayISO });
      return NextResponse.json({ mode, data, parseCheck });
    }

    return NextResponse.json({ mode, data });
  } catch (error: any) {
    console.error("OCR Extract Error:", error);
    return NextResponse.json(
      { error: error.message || "Lỗi trích xuất ảnh từ Gemini." },
      { status: 500 }
    );
  }
}
```

---

### Luồng 1A: Phân tích Rủi ro Đơn BNPL (`POST /api/bnpl/analyze`)

* **Giải thích luồng:** Sau khi user điền đủ các ô còn thiếu trên Review Card (số kỳ, tiền mỗi kỳ, ngày đến hạn), Frontend gửi dữ liệu đó lên đây. Backend lấy hồ sơ `users`, sổ nợ `bnplCart`, và chi tiêu 120 ngày gần nhất trong `expense` từ Supabase; dịch qua `buildUserProfile` và `mapExpenseRows`; chạy `runCashflowEngine` trước rồi truyền kết quả vào `analyzeFinancialHealth`; cuối cùng gọi `generateNudgeMessage` (chỉ gọi Gemini khi `WARNING` hoặc `DANGER`) và trả hết về cho Frontend vẽ biểu đồ Recharts.
* **File riêng:** `src/app/api/bnpl/analyze/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  buildUserProfile,
  mapExpenseRows,
  generateNudgeMessage,
  getTodayISO,
} from "@/lib/finguard/backend-helpers";
import { runCashflowEngine, type BnplPlanInput } from "@/lib/finguard/cashflow";
import { analyzeFinancialHealth } from "@/lib/finguard/anomaly";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, newBnpl, savingDays } = body as {
      userId: string;
      newBnpl: BnplPlanInput;
      savingDays?: number;
    };

    if (!userId || !newBnpl) {
      return NextResponse.json({ error: "Thiếu userId hoặc thông tin newBnpl." }, { status: 400 });
    }

    // 1. Kiểm tra các trường bắt buộc của newBnpl trước khi đưa vào cashflow.ts (tránh lỗi RangeError)
    if (
      !Number.isFinite(newBnpl.totalPayable) ||
      newBnpl.totalPayable < 0 ||
      !Number.isFinite(newBnpl.amountPerTerm) ||
      newBnpl.amountPerTerm < 0 ||
      !Number.isInteger(newBnpl.selectedTerm) ||
      newBnpl.selectedTerm < 1 ||
      !Number.isInteger(newBnpl.dueDayOfMonth) ||
      newBnpl.dueDayOfMonth < 1 ||
      newBnpl.dueDayOfMonth > 31
    ) {
      return NextResponse.json(
        {
          error:
            "Vui lòng điền đủ số tiền, số kỳ trả góp (>= 1) và ngày đến hạn hàng tháng (1-31) trên Review Card.",
        },
        { status: 400 }
      );
    }

    // 2. Lấy mốc ngày cách đây 120 ngày để query đủ lịch sử cho anomaly.ts (cần >= 2 tháng)
    const todayISO = getTodayISO();
    const pastDate = new Date(todayISO);
    pastDate.setDate(pastDate.getDate() - 120);
    const fromDateISO = pastDate.toISOString().slice(0, 10);

    // 3. Query song song 3 bảng từ Supabase
    const [userRes, bnplRes, expenseRes] = await Promise.all([
      supabaseAdmin.from("users").select("*").eq("id", userId).single(),
      supabaseAdmin.from("bnplCart").select("*").eq("userId", userId),
      supabaseAdmin
        .from("expense")
        .select("*")
        .eq("userId", userId)
        .gte("transactionDate", fromDateISO),
    ]);

    if (userRes.error || !userRes.data) {
      return NextResponse.json({ error: "Không tìm thấy hồ sơ người dùng." }, { status: 404 });
    }

    // 4. Map dữ liệu sang chuẩn đầu vào của Engine
    const profile = buildUserProfile(userRes.data, bnplRes.data ?? []);
    const transactions = mapExpenseRows(expenseRes.data ?? []);

    // 5. Chạy tuần tự: cashflow.ts TRƯỚC -> anomaly.ts SAU
    const cashflow = runCashflowEngine(profile, newBnpl, { savingDays });
    const health = analyzeFinancialHealth({
      profile,
      cashflow,
      transactions,
      newBnpl,
    });

    // 6. Gọi Gemini Nudge viết lời khuyên tâm lý (chỉ gọi khi WARNING / DANGER)
    const nudgeMessage = await generateNudgeMessage(newBnpl, cashflow, health);

    return NextResponse.json({
      cashflow,
      health,
      nudgeMessage,
    });
  } catch (error: any) {
    console.error("BNPL Analyze Error:", error);
    return NextResponse.json(
      { error: error.message || "Lỗi phân tích dòng tiền BNPL." },
      { status: 500 }
    );
  }
}
```

---

### Luồng 1B & 4A: Lưu Lựa chọn BNPL hoặc Tạo Hũ Tích lũy (`POST /api/bnpl/confirm`)

* **Giải thích luồng:** Sau khi xem cảnh báo, user bấm 1 trong 3 nút trên giao diện. Backend lưu món hàng vào `bnplCart` với `debtStatus` tương ứng: `"pending_48h"` (kèm mốc giờ `cooldownUntil` = hiện tại + 48 giờ), `"saving_jar"` (đồng thời tạo mục tiêu bên bảng `goals` và ghi sẵn vốn dư `initialCapital` vào `saveGoals` nếu có), hoặc `"active"` (để tính vào nợ hàng tháng).
* **File riêng:** `src/app/api/bnpl/confirm/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { BnplPlanInput, DebtStatus } from "@/lib/finguard/cashflow";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      plan,
      decision,
      savingJarOptions,
    } = body as {
      userId: string;
      plan: BnplPlanInput;
      decision: Exclude<DebtStatus, "paid_off">; // "pending_48h" | "saving_jar" | "active"
      savingJarOptions?: {
        targetAmount: number;
        dailySavingAmount: number;
        initialCapital?: number;
      };
    };

    if (!userId || !plan || !decision) {
      return NextResponse.json({ error: "Thiếu dữ liệu xác nhận." }, { status: 400 });
    }

    // 1. Chuẩn bị dữ liệu lưu bảng bnplCart
    const cooldownUntil =
      decision === "pending_48h"
        ? new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
        : null;

    const { data: savedCart, error: cartError } = await supabaseAdmin
      .from("bnplCart")
      .insert({
        userId,
        provider: plan.provider,
        itemName: plan.itemName,
        totalPayable: plan.totalPayable,
        itemPrice: plan.itemPrice ?? null,
        selectedTerm: plan.selectedTerm,
        remainingTerms: decision === "active" ? (plan.remainingTerms ?? plan.selectedTerm) : 0,
        amountPerTerm: plan.amountPerTerm,
        dueDayOfMonth: plan.dueDayOfMonth,
        debtStatus: decision,
        cooldownUntil,
      })
      .select()
      .single();

    if (cartError || !savedCart) {
      throw cartError || new Error("Không thể lưu vào bảng bnplCart.");
    }

    // 2. Nếu user chọn "saving_jar" -> Tạo thêm mục tiêu trong bảng goals (Luồng 4)
    let createdGoal = null;
    if (decision === "saving_jar") {
      const targetAmount = savingJarOptions?.targetAmount ?? plan.itemPrice ?? plan.totalPayable;
      const dailySavingAmount = savingJarOptions?.dailySavingAmount ?? 0;

      const { data: goalData, error: goalError } = await supabaseAdmin
        .from("goals")
        .insert({
          userId,
          bnplCartId: savedCart.id,
          name: plan.itemName || `Hũ tích lũy (${plan.provider})`,
          amount: targetAmount,
          dailySavingAmount,
        })
        .select()
        .single();

      if (goalError || !goalData) {
        throw goalError || new Error("Không thể tạo mục tiêu trong bảng goals.");
      }
      createdGoal = goalData;

      // (Tùy chọn) Ghi nhận vốn dư sẵn có (initialCapital) vào saveGoals nếu > 0
      const initialCap = savingJarOptions?.initialCapital ?? 0;
      if (initialCap > 0) {
        await supabaseAdmin.from("saveGoals").insert({
          goalId: goalData.id,
          userId,
          amount: Math.min(initialCap, targetAmount),
        });
      }
    }

    return NextResponse.json({
      ok: true,
      bnplCart: savedCart,
      goal: createdGoal,
    });
  } catch (error: any) {
    console.error("BNPL Confirm Error:", error);
    return NextResponse.json(
      { error: error.message || "Lỗi lưu lựa chọn BNPL." },
      { status: 500 }
    );
  }
}
```

---

### Luồng 2: Ghi nhận Chi tiêu & Đóng kỳ nợ BNPL (`POST /api/transactions/expense`)

* **Giải thích luồng:** Nhận JSON chi tiêu từ Review Card $\rightarrow$ ép chạy qua cổng kiểm duyệt `parseExpenseOcr` (chặn ảnh không phải trừ tiền, thiếu tiền, sai ngày) $\rightarrow$ lọc trùng `transactionId` $\rightarrow$ lưu vào bảng `expense` và trừ tiền vào `users.balance`. Nếu là giao dịch thuộc danh mục `"Trả nợ / Trả góp"` có gắn `linkedBnplCartId`, Backend ghi thêm lịch sử vào `bnplCartLog` và trừ `remainingTerms` đi `1` (nếu về `0` thì tự đổi sang `"paid_off"`).
* **File riêng:** `src/app/api/transactions/expense/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseExpenseOcr, type OcrExpenseJson } from "@/lib/finguard/anomaly";
import { getTodayISO } from "@/lib/finguard/backend-helpers";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, ocrJson, linkedBnplCartId } = body as {
      userId: string;
      ocrJson: OcrExpenseJson;
      linkedBnplCartId?: number | string; // Truyền lên nếu category === "Trả nợ / Trả góp"
    };

    if (!userId || !ocrJson) {
      return NextResponse.json({ error: "Thiếu userId hoặc dữ liệu chi tiêu." }, { status: 400 });
    }

    // 1. Kiểm duyệt bắt buộc bằng parseExpenseOcr trong anomaly.ts
    const parsed = parseExpenseOcr(ocrJson, { maxDate: getTodayISO() });
    if (!parsed.ok) {
      return NextResponse.json(
        { ok: false, reason: parsed.reason },
        { status: 400 }
      );
    }

    const tx = parsed.tx;

    // 2. Lọc trùng giao dịch nếu hóa đơn có mã transactionId
    if (tx.transactionId) {
      const { data: existing } = await supabaseAdmin
        .from("expense")
        .select("id")
        .eq("userId", userId)
        .eq("paymentMethod", tx.paymentMethod)
        .eq("transactionId", tx.transactionId)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { ok: false, reason: "DUPLICATE_TRANSACTION", error: "Giao dịch này đã được ghi nhận trước đó." },
          { status: 409 }
        );
      }
    }

    // 3. Lưu vào bảng expense
    const { data: savedExpense, error: expError } = await supabaseAdmin
      .from("expense")
      .insert({
        userId,
        amount: tx.amount,
        category: tx.category,
        paymentMethod: tx.paymentMethod,
        transactionDate: tx.transactionDate,
        transactionTime: tx.transactionTime,
        transactionId: tx.transactionId,
      })
      .select()
      .single();

    if (expError) throw expError;

    // 4. Trừ trực tiếp số tiền vào users.balance
    const { data: userRow } = await supabaseAdmin
      .from("users")
      .select("balance")
      .eq("id", userId)
      .single();

    if (userRow) {
      const newBalance = Number(userRow.balance ?? 0) - tx.amount;
      await supabaseAdmin
        .from("users")
        .update({ balance: newBalance })
        .eq("id", userId);
    }

    // 5. Nếu là giao dịch trả nợ BNPL -> Ghi bnplCartLog và giảm remainingTerms đi 1
    if (tx.category === "Trả nợ / Trả góp" && linkedBnplCartId) {
      const { data: debtRow } = await supabaseAdmin
        .from("bnplCart")
        .select("id, remainingTerms")
        .eq("id", linkedBnplCartId)
        .eq("userId", userId)
        .single();

      if (debtRow) {
        await supabaseAdmin.from("bnplCartLog").insert({
          bnplCartId: debtRow.id,
          userId,
          amount: tx.amount,
          paidDate: tx.transactionDate,
        });

        const nextTerms = Math.max(0, Number(debtRow.remainingTerms ?? 1) - 1);
        await supabaseAdmin
          .from("bnplCart")
          .update({
            remainingTerms: nextTerms,
            debtStatus: nextTerms === 0 ? "paid_off" : "active",
          })
          .eq("id", debtRow.id);
      }
    }

    return NextResponse.json({ ok: true, expense: savedExpense });
  } catch (error: any) {
    console.error("Save Expense Error:", error);
    return NextResponse.json(
      { error: error.message || "Lỗi lưu chi tiêu." },
      { status: 500 }
    );
  }
}
```

---

### Luồng 3: Ghi nhận Thu nhập (`POST /api/transactions/income`)

* **Giải thích luồng:** Nhận JSON thu nhập từ Review Card, kiểm tra đúng là giao dịch cộng tiền (`isIncome === true`) và số tiền dương $\rightarrow$ lọc trùng `transactionId` $\rightarrow$ lưu vào bảng `income` và cộng tiền trực tiếp vào `users.balance`.
* **File riêng:** `src/app/api/transactions/income/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, incomeJson } = body;

    if (!userId || !incomeJson) {
      return NextResponse.json({ error: "Thiếu userId hoặc dữ liệu thu nhập." }, { status: 400 });
    }

    if (!incomeJson.isIncome) {
      return NextResponse.json({ ok: false, reason: "NOT_AN_INCOME" }, { status: 400 });
    }

    const amount = Number(incomeJson.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ ok: false, reason: "MISSING_AMOUNT" }, { status: 400 });
    }

    // 1. Lọc trùng theo transactionId nếu có
    if (incomeJson.transactionId) {
      const { data: existing } = await supabaseAdmin
        .from("income")
        .select("id")
        .eq("userId", userId)
        .eq("transactionId", incomeJson.transactionId)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { ok: false, reason: "DUPLICATE_TRANSACTION" },
          { status: 409 }
        );
      }
    }

    // 2. Lưu vào bảng income
    const { data: savedIncome, error: incError } = await supabaseAdmin
      .from("income")
      .insert({
        userId,
        amount: Math.round(amount),
        sender: incomeJson.sender ?? null,
        incomeCategory: incomeJson.incomeCategory ?? "Khác",
        transactionDate: incomeJson.transactionDate,
        transactionTime: incomeJson.transactionTime ?? null,
        transactionId: incomeJson.transactionId?.trim() || null,
      })
      .select()
      .single();

    if (incError) throw incError;

    // 3. Cộng tiền vào users.balance
    const { data: userRow } = await supabaseAdmin
      .from("users")
      .select("balance")
      .eq("id", userId)
      .single();

    if (userRow) {
      const newBalance = Number(userRow.balance ?? 0) + Math.round(amount);
      await supabaseAdmin
        .from("users")
        .update({ balance: newBalance })
        .eq("id", userId);
    }

    return NextResponse.json({ ok: true, income: savedIncome });
  } catch (error: any) {
    console.error("Save Income Error:", error);
    return NextResponse.json(
      { error: error.message || "Lỗi lưu thu nhập." },
      { status: 500 }
    );
  }
}
```

---

### Luồng 4B: Nạp tiền vào Hũ Tích lũy (`POST /api/goals/deposit`)

* **Giải thích luồng:** Khi user bấm nút **"+ Nạp vào hũ hôm nay"**, Backend ghi 1 dòng số tiền nạp vào bảng `saveGoals`, sau đó cộng tổng toàn bộ số tiền đã nạp của hũ đó (`savedAmount`). Nếu `savedAmount >= goals.amount` (đã đủ tiền mua thẳng), Backend tự động đổi `bnplCart.debtStatus` sang `"paid_off"` và báo về giao diện chúc mừng.
* **File riêng:** `src/app/api/goals/deposit/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, goalId, amount } = body as {
      userId: string;
      goalId: number | string;
      amount: number;
    };

    const depositAmount = Math.round(Number(amount));
    if (!userId || !goalId || !Number.isFinite(depositAmount) || depositAmount <= 0) {
      return NextResponse.json({ error: "Số tiền nạp vào hũ không hợp lệ." }, { status: 400 });
    }

    // 1. Lấy thông tin mục tiêu trong bảng goals
    const { data: goal, error: goalError } = await supabaseAdmin
      .from("goals")
      .select("*")
      .eq("id", goalId)
      .eq("userId", userId)
      .single();

    if (goalError || !goal) {
      return NextResponse.json({ error: "Không tìm thấy Hũ tích lũy." }, { status: 404 });
    }

    // 2. Insert giao dịch nạp vào bảng saveGoals
    const { error: saveError } = await supabaseAdmin.from("saveGoals").insert({
      goalId: goal.id,
      userId,
      amount: depositAmount,
    });

    if (saveError) throw saveError;

    // 3. Tính lại tổng số tiền đã tích lũy được cho hũ này
    const { data: allDeposits } = await supabaseAdmin
      .from("saveGoals")
      .select("amount")
      .eq("goalId", goal.id);

    const savedAmount = (allDeposits ?? []).reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
    const targetAmount = Number(goal.amount ?? 0);
    const isCompleted = targetAmount > 0 && savedAmount >= targetAmount;

    // 4. Nếu đã đủ tiền mua thẳng -> Chuyển trạng thái món hàng trong bnplCart sang "paid_off"
    if (isCompleted && goal.bnplCartId) {
      await supabaseAdmin
        .from("bnplCart")
        .update({ debtStatus: "paid_off" })
        .eq("id", goal.bnplCartId);
    }

    return NextResponse.json({
      ok: true,
      goalId: goal.id,
      savedAmount,
      targetAmount,
      remainingAmount: Math.max(0, targetAmount - savedAmount),
      isCompleted,
    });
  } catch (error: any) {
    console.error("Goal Deposit Error:", error);
    return NextResponse.json(
      { error: error.message || "Lỗi nạp tiền vào hũ tích lũy." },
      { status: 500 }
    );
  }
}
```

---

### Luồng 4C: API Trang chủ Dashboard (`GET /api/dashboard`)

* **Giải thích luồng:** Khi user vừa mở app (Màn hình 4 & Màn hình 5), Frontend gọi API này 1 lần. Backend lấy thông tin user, nợ cũ, chi tiêu 120 ngày, các món đang hoãn 48h và các hũ `goals`/`saveGoals`. Vì lúc này chưa có đơn BNPL mới nào, Backend truyền một `dummyBnpl` giá trị `0` vào `runCashflowEngine` để lấy đường dòng tiền 60 ngày hiện tại, chạy tiếp `analyzeFinancialHealth` để lấy điểm sức khỏe `healthScore` và các cảnh báo chi tiêu, rồi trả tất cả về cho Frontend.
* **File riêng:** `src/app/api/dashboard/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { buildUserProfile, mapExpenseRows, getTodayISO } from "@/lib/finguard/backend-helpers";
import { runCashflowEngine, type BnplPlanInput } from "@/lib/finguard/cashflow";
import { analyzeFinancialHealth } from "@/lib/finguard/anomaly";

export async function GET(req: NextRequest) {
  try {
    const userId = req.nextUrl.searchParams.get("userId");
    if (!userId) {
      return NextResponse.json({ error: "Thiếu userId." }, { status: 400 });
    }

    const todayISO = getTodayISO();
    const pastDate = new Date(todayISO);
    pastDate.setDate(pastDate.getDate() - 120);
    const fromDateISO = pastDate.toISOString().slice(0, 10);

    // 1. Query song song toàn bộ dữ liệu của user
    const [userRes, bnplRes, expenseRes, goalsRes, saveGoalsRes] = await Promise.all([
      supabaseAdmin.from("users").select("*").eq("id", userId).single(),
      supabaseAdmin.from("bnplCart").select("*").eq("userId", userId),
      supabaseAdmin
        .from("expense")
        .select("*")
        .eq("userId", userId)
        .gte("transactionDate", fromDateISO),
      supabaseAdmin.from("goals").select("*").eq("userId", userId),
      supabaseAdmin.from("saveGoals").select("*").eq("userId", userId),
    ]);

    if (userRes.error || !userRes.data) {
      return NextResponse.json({ error: "Không tìm thấy người dùng." }, { status: 404 });
    }

    const bnplRows = bnplRes.data ?? [];
    const profile = buildUserProfile(userRes.data, bnplRows);
    const transactions = mapExpenseRows(expenseRes.data ?? []);

    // 2. Truyền một đơn BNPL rỗng hợp lệ để lấy Baseline 60 ngày và đánh giá sức khỏe tổng thể
    const dummyBnpl: BnplPlanInput = {
      provider: "NONE",
      itemName: null,
      totalPayable: 0,
      amountPerTerm: 0,
      selectedTerm: 1,
      dueDayOfMonth: 1,
    };

    const cashflow = runCashflowEngine(profile, dummyBnpl);
    const health = analyzeFinancialHealth({ profile, cashflow, transactions });

    // 3. Lọc danh sách nợ active và danh sách hoãn 48h
    const activeDebts = bnplRows.filter((d) => d.debtStatus === "active" && Number(d.remainingTerms) > 0);
    const pending48hList = bnplRows.filter((d) => d.debtStatus === "pending_48h");

    // 4. Tính tiến độ từng Hũ tích lũy từ bảng saveGoals
    const saveTotalsByGoal = new Map<string, number>();
    for (const s of saveGoalsRes.data ?? []) {
      const key = String(s.goalId);
      saveTotalsByGoal.set(key, (saveTotalsByGoal.get(key) ?? 0) + Number(s.amount ?? 0));
    }

    const savingJars = (goalsRes.data ?? []).map((g) => {
      const savedAmount = saveTotalsByGoal.get(String(g.id)) ?? 0;
      const targetAmount = Number(g.amount ?? 0);
      return {
        id: g.id,
        bnplCartId: g.bnplCartId,
        name: g.name,
        targetAmount,
        savedAmount,
        remainingAmount: Math.max(0, targetAmount - savedAmount),
        dailySavingAmount: Number(g.dailySavingAmount ?? 0),
        progressPercent:
          targetAmount > 0 ? Math.min(100, Math.round((savedAmount / targetAmount) * 100)) : 0,
      };
    });

    return NextResponse.json({
      profile,
      cashflow,
      health,
      activeDebts,
      pending48hList,
      savingJars,
    });
  } catch (error: any) {
    console.error("Dashboard Error:", error);
    return NextResponse.json(
      { error: error.message || "Lỗi tải dữ liệu Dashboard." },
      { status: 500 }
    );
  }
}
```
