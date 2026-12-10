"use client";

import { useState } from "react";
import type { OcrExpenseJson, OcrParseResult } from "@/lib/finguard/anomaly";
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  getLocalTodayISO,
  type ActiveDebtRow,
  type ExpenseOcrResponse,
} from "./types";

interface ExpenseTabProps {
  userId: string;
  activeDebts: ActiveDebtRow[];
  onSuccessRefresh: () => void;
}

function createSampleExpense(): OcrExpenseJson {
  return {
    isDeduction: true,
    amount: 65000,
    category: "Ăn uống",
    paymentMethod: "MOMO",
    transactionDate: getLocalTodayISO(),
    transactionTime: "12:30",
    transactionId: `EXP-${Date.now()}`,
  };
}

export function ExpenseTab({ userId, activeDebts, onSuccessRefresh }: ExpenseTabProps) {
  const [form, setForm] = useState<OcrExpenseJson>(createSampleExpense);
  const [linkedBnplCartId, setLinkedBnplCartId] = useState<string>("");
  const [parseCheck, setParseCheck] = useState<OcrParseResult | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);

  async function handleOcrUpload(file: File | null) {
    if (!file) return;
    setOcrLoading(true);
    setError(null);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "expense");

      const res = await fetch("/api/ocr/extract", { method: "POST", body: formData });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lỗi trích xuất ảnh chi tiêu.");

      const typed = json as ExpenseOcrResponse;
      setForm(typed.data);
      setParseCheck(typed.parseCheck);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi OCR.");
    } finally {
      setOcrLoading(false);
    }
  }

  async function handleSave() {
    setSaveLoading(true);
    setError(null);
    setResult(null);
    try {
      const payload: {
        userId: string;
        ocrJson: OcrExpenseJson;
        linkedBnplCartId?: string;
      } = {
        userId,
        ocrJson: form,
      };
      if (form.category === "Trả nợ / Trả góp" && linkedBnplCartId) {
        payload.linkedBnplCartId = linkedBnplCartId;
      }

      const res = await fetch("/api/transactions/expense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || json.reason || "Lỗi lưu chi tiêu.");
      }

      setResult(json);
      onSuccessRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi lưu chi tiêu.");
    } finally {
      setSaveLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-zinc-900">
            Ghi nhận Chi tiêu (OCR + Save)
          </h2>
          <button
            type="button"
            onClick={() => {
              setForm(createSampleExpense());
              setParseCheck(null);
              setResult(null);
              setError(null);
            }}
            className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Điền dữ liệu mẫu
          </button>
        </div>

        <label className="block rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4 text-center cursor-pointer hover:border-zinc-400">
          <span className="text-xs font-medium text-zinc-700">
            {ocrLoading
              ? "Đang gọi Gemini OCR (/api/ocr/extract)..."
              : "Chọn ảnh hóa đơn / biến động trừ tiền"}
          </span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={ocrLoading}
            onChange={(e) => handleOcrUpload(e.target.files?.[0] ?? null)}
          />
        </label>

        {parseCheck && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              parseCheck.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            Kiểm duyệt OCR (<code>parseExpenseOcr</code>):{" "}
            {parseCheck.ok ? "Hợp lệ" : `Không hợp lệ (${parseCheck.reason})`}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-2 sm:col-span-2">
            <input
              id="isDeduction"
              type="checkbox"
              checked={form.isDeduction}
              onChange={(e) => setForm({ ...form, isDeduction: e.target.checked })}
              className="h-4 w-4 rounded border-zinc-300"
            />
            <label htmlFor="isDeduction" className="text-xs font-medium text-zinc-700">
              Là giao dịch trừ tiền (isDeduction)
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Số tiền (VNĐ)</label>
            <input
              type="number"
              value={form.amount ?? ""}
              onChange={(e) =>
                setForm({ ...form, amount: e.target.value ? Number(e.target.value) : null })
              }
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Danh mục</label>
            <select
              value={form.category ?? "Khác"}
              onChange={(e) =>
                setForm({
                  ...form,
                  category: e.target.value as OcrExpenseJson["category"],
                })
              }
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Phương thức</label>
            <select
              value={form.paymentMethod ?? "OTHER"}
              onChange={(e) =>
                setForm({
                  ...form,
                  paymentMethod: e.target.value as OcrExpenseJson["paymentMethod"],
                })
              }
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Ngày giao dịch (YYYY-MM-DD)
            </label>
            <input
              type="date"
              value={form.transactionDate ?? ""}
              onChange={(e) => setForm({ ...form, transactionDate: e.target.value || null })}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Giờ (HH:mm)</label>
            <input
              type="text"
              value={form.transactionTime ?? ""}
              onChange={(e) => setForm({ ...form, transactionTime: e.target.value || null })}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Mã giao dịch (lọc trùng)
            </label>
            <input
              type="text"
              value={form.transactionId ?? ""}
              onChange={(e) => setForm({ ...form, transactionId: e.target.value || null })}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          {form.category === "Trả nợ / Trả góp" && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                Liên kết khoản nợ BNPL (tùy chọn — trừ 1 kỳ nợ)
              </label>
              <select
                value={linkedBnplCartId}
                onChange={(e) => setLinkedBnplCartId(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              >
                <option value="">-- Không liên kết --</option>
                {activeDebts.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    #{d.id} - {d.itemName || d.provider} (còn {d.remainingTerms} kỳ)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={saveLoading}
          onClick={handleSave}
          className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {saveLoading ? "Đang lưu..." : "Lưu Chi tiêu (POST /api/transactions/expense)"}
        </button>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3">
        <h3 className="text-base font-semibold text-zinc-900">Kết quả API Response</h3>
        {result ? (
          <pre className="max-h-[420px] overflow-auto rounded-lg bg-zinc-950 p-4 text-xs text-emerald-300">
            {JSON.stringify(result, null, 2)}
          </pre>
        ) : (
          <div className="rounded-lg border border-dashed border-zinc-200 p-8 text-center text-sm text-zinc-500">
            Bấm <strong>Lưu Chi tiêu</strong> để xem response từ backend và tự động cập nhật số dư Dashboard.
          </div>
        )}
      </div>
    </div>
  );
}
