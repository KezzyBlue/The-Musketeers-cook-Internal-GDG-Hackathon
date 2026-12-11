import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { resolveUserId } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId: bodyUserId, goalId, amount } = body as {
      userId?: string;
      goalId: number | string;
      amount: number;
    };
    const userId = resolveUserId(req, bodyUserId);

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
      .eq("isArchived", false)
      .eq("isClosed", false)
      .single();

    if (goalError || !goal) {
      return NextResponse.json({ error: "Không tìm thấy Hũ tích lũy." }, { status: 404 });
    }

    // 2. Insert giao dịch nạp vào bảng saveGoals
    const { error: saveError } = await supabaseAdmin.from("saveGoals").insert({
      goalId: goal.id,
      userId,
      amount: depositAmount,
      date: new Date()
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
