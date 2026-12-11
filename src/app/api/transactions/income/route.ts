import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { resolveUserId } from "@/lib/auth";
import { patchTransaction, deleteTransaction } from "@/lib/finguard/transactions";
import { getTodayISO } from "@/lib/finguard/backend-helpers";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId: bodyUserId, incomeJson } = body;
    const userId = resolveUserId(req, bodyUserId);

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

    const transactionDate = String(incomeJson.transactionDate ?? "");
    if (!transactionDate) {
      return NextResponse.json({ ok: false, reason: "MISSING_DATE" }, { status: 400 });
    }
    const parsedDate = new Date(`${transactionDate}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== transactionDate) {
      return NextResponse.json({ ok: false, reason: "INVALID_DATE" }, { status: 400 });
    }
    if (transactionDate > getTodayISO()) {
      return NextResponse.json({ ok: false, reason: "FUTURE_DATE" }, { status: 400 });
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
        transactionDate,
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

// PATCH /api/transactions/income?id= : sửa giao dịch, users.balance được bù phần chênh lệch
export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const userId = resolveUserId(req, body.userId as string | undefined);
    const r = await patchTransaction("income", userId, req.nextUrl.searchParams.get("id"), body);
    return NextResponse.json(r.body, { status: r.status });
  } catch (error: unknown) {
    console.error("Update Income Error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Lỗi sửa thu nhập." }, { status: 500 });
  }
}

// DELETE /api/transactions/income?id=&userId= : xóa giao dịch, users.balance được tính lại
export async function DELETE(req: NextRequest) {
  try {
    const userId = resolveUserId(req, req.nextUrl.searchParams.get("userId"));
    const r = await deleteTransaction("income", userId, req.nextUrl.searchParams.get("id"));
    return NextResponse.json(r.body, { status: r.status });
  } catch (error: unknown) {
    console.error("Delete Income Error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Lỗi xóa thu nhập." }, { status: 500 });
  }
}
