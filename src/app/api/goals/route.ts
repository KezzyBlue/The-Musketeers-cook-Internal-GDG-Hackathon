import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { resolveUserId } from "@/lib/auth";
import { getTodayISO } from "@/lib/finguard/backend-helpers";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const userId = resolveUserId(req, body.userId);
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
    const targetAmount = Math.round(Number(body.targetAmount));
    const days = Number(body.days);

    if (!userId) {
      return NextResponse.json({ error: "Bạn cần đăng nhập để tạo Hũ tích lũy." }, { status: 401 });
    }
    if (!name || !Number.isSafeInteger(targetAmount) || targetAmount <= 0) {
      return NextResponse.json({ error: "Tên hũ và số tiền mục tiêu phải hợp lệ." }, { status: 400 });
    }
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      return NextResponse.json({ error: "Thời gian tích lũy phải từ 1 đến 3650 ngày." }, { status: 400 });
    }

    const dailySavingAmount = Math.ceil(targetAmount / days / 1000) * 1000;
    const { data: goal, error } = await supabaseAdmin
      .from("goals")
      .insert({
        userId,
        bnplCartId: null,
        name,
        amount: targetAmount,
        dailySavingAmount,
        createdAt: getTodayISO(),
      })
      .select()
      .single();

    if (error || !goal) throw error || new Error("Không thể lưu Hũ tích lũy vào cơ sở dữ liệu.");

    return NextResponse.json({ ok: true, goal }, { status: 201 });
  } catch (error: unknown) {
    console.error("Create Goal Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Lỗi tạo Hũ tích lũy." },
      { status: 500 }
    );
  }
}
