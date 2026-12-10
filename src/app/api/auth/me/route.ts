import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getSessionFromRequest, sanitizeUserRow } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const { data: userRow, error } = await supabaseAdmin
      .from("users")
      .select("*")
      .eq("id", session.userId)
      .maybeSingle();

    if (error) throw error;
    if (!userRow) {
      return NextResponse.json({ error: "Không tìm thấy tài khoản." }, { status: 401 });
    }

    return NextResponse.json({
      ok: true,
      user: sanitizeUserRow(userRow as Record<string, unknown>),
    });
  } catch (error: unknown) {
    console.error("Auth Me Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Lỗi kiểm tra phiên đăng nhập." },
      { status: 500 }
    );
  }
}
