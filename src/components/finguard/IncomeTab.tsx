"use client";

import { useState } from "react";
import {
  INCOME_CATEGORIES,
  getLocalTodayISO,
  type IncomeOcrResponse,
  type OcrIncomeJson,
} from "./types";

interface IncomeTabProps {
  userId: string;
  onSuccessRefresh: () => void;
}

function createSampleIncome(): OcrIncomeJson {
  return {
    isIncome: true,
    amount: 1_500_000,
    sender: "Cong ty ABC",
    incomeCategory: "Lương / Làm thêm",
    transactionDate: getLocalTodayISO(),
    transactionTime: "09:15",
    transactionId: `INC-${Date.now()}`,
  };
}

export function IncomeTab({ userId, onSuccessRefresh }: IncomeTabProps) {
  const [form, setForm] = useState<OcrIncomeJson>(createSampleIncome);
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
      formData.append("mode", "income");

      const res = await fetch("/api/ocr/extract", { method: "POST", body: formData });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lỗi trích xuất ảnh thu nhập.");

      setForm((json as IncomeOcrResponse).data);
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
      const res = await fetch("/api/transactions/income", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, incomeJson: form }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || json.reason || "Lỗi lưu thu nhập.");
      }

      setResult(json);
      onSuccessRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi lưu thu nhập.");
    } finally {
      setSaveLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-zinc-900">
            Ghi nhận Thu nhập (OCR + Save)
          </h2>
          <button
            type="button"
            onClick={() => {
              setForm(createSampleIncome());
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
              : "Chọn ảnh biến động nhận tiền"}
          </span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={ocrLoading}
            onChange={(e) => handleOcrUpload(e.target.files?.[0] ?? null)}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-2 sm:col-span-2">
            <input
              id="isIncome"
              type="checkbox"
              checked={form.isIncome}
              onChange={(e) => setForm({ ...form, isIncome: e.target.checked })}
              className="h-4 w-4 rounded border-zinc-300"
            />
            <label htmlFor="isIncome" className="text-xs font-medium text-zinc-700">
              Là giao dịch nhận tiền (isIncome)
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
            <label className="mb-1 block text-xs font-medium text-zinc-600">Nguồn thu</label>
            <select
              value={form.incomeCategory ?? "Khác"}
              onChange={(e) => setForm({ ...form, incomeCategory: e.target.value })}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            >
              {INCOME_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">Người gửi</label>
            <input
              type="text"
              value={form.sender ?? ""}
              onChange={(e) => setForm({ ...form, sender: e.target.value || null })}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600">
              Ngày nhận (YYYY-MM-DD)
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
        </div>

        <button
          type="button"
          disabled={saveLoading}
          onClick={handleSave}
          className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {saveLoading ? "Đang lưu..." : "Lưu Thu nhập (POST /api/transactions/income)"}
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
            Bấm <strong>Lưu Thu nhập</strong> để xem response từ backend và tự động cộng vào số dư Dashboard.
          </div>
        )}
      </div>
    </div>
  );
}
