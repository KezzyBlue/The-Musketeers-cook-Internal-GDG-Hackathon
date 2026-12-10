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