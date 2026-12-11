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

export async function DELETE(req: NextRequest) {
  try {
    const goalId = req.nextUrl.searchParams.get("goalId");
    const userId = resolveUserId(req, req.nextUrl.searchParams.get("userId"));

    if (!userId) {
      return NextResponse.json({ error: "Bạn cần đăng nhập để xóa Hũ tích lũy." }, { status: 401 });
    }
    if (!goalId || !/^\d+$/.test(goalId)) {
      return NextResponse.json({ error: "Mã Hũ tích lũy không hợp lệ." }, { status: 400 });
    }

    const { data: goal, error: findError } = await supabaseAdmin
      .from("goals")
      .select("id")
      .eq("id", goalId)
      .eq("userId", userId)
      .maybeSingle();

    if (findError) throw findError;
    if (!goal) {
      return NextResponse.json({ error: "Không tìm thấy Hũ tích lũy." }, { status: 404 });
    }

    const { error: archiveError } = await supabaseAdmin
      .from("goals")
      .update({ isArchived: true })
      .eq("id", goalId)
      .eq("userId", userId);

    if (archiveError) throw archiveError;

    return NextResponse.json({ ok: true, goalId });
  } catch (error: unknown) {
    console.error("Archive Goal Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Lỗi xóa Hũ tích lũy." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const goalId = req.nextUrl.searchParams.get("goalId");
    const userId = resolveUserId(req, req.nextUrl.searchParams.get("userId"));

    if (!userId) {
      return NextResponse.json({ error: "Bạn cần đăng nhập để khóa Hũ tích lũy." }, { status: 401 });
    }
    if (!goalId || !/^\d+$/.test(goalId)) {
      return NextResponse.json({ error: "Mã Hũ tích lũy không hợp lệ." }, { status: 400 });
    }

    const { data: goal, error: findError } = await supabaseAdmin
      .from("goals")
      .select("id, isArchived")
      .eq("id", goalId)
      .eq("userId", userId)
      .maybeSingle();

    if (findError) throw findError;
    if (!goal || goal.isArchived) {
      return NextResponse.json({ error: "Không tìm thấy Hũ tích lũy đang hoạt động." }, { status: 404 });
    }

    const { error: closeError } = await supabaseAdmin
      .from("goals")
      .update({ isClosed: true })
      .eq("id", goalId)
      .eq("userId", userId);

    if (closeError) throw closeError;

    return NextResponse.json({ ok: true, goalId, isClosed: true });
  } catch (error: unknown) {
    console.error("Close Goal Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Lỗi khóa Hũ tích lũy." },
      { status: 500 }
    );
  }
}
