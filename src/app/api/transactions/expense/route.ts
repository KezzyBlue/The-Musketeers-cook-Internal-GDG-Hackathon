import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { resolveUserId } from "@/lib/auth";
import { parseExpenseOcr, type OcrExpenseJson } from "@/lib/finguard/anomaly";
import { getTodayISO } from "@/lib/finguard/backend-helpers";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId: bodyUserId, ocrJson, linkedBnplCartId } = body as {
      userId?: string;
      ocrJson: OcrExpenseJson;
      linkedBnplCartId?: number | string; // Truyền lên nếu category === "Trả nợ / Trả góp"
    };
    const userId = resolveUserId(req, bodyUserId);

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
      const paymentMethod = tx.paymentMethod ?? "OTHER";
      const { data: existing } = await supabaseAdmin
        .from("expense")
        .select("id")
        .eq("userId", userId)
        .eq("paymentMethod", paymentMethod)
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
        merchant: ocrJson.merchant?.trim() || null,
        category: tx.category ?? "Khác",
        paymentMethod: tx.paymentMethod ?? "OTHER",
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
          amount: tx.amount,
          date: tx.transactionDate,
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
