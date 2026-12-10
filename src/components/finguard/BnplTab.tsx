"use client";

import { useState } from "react";
import type { BnplPlanInput } from "@/lib/finguard/cashflow";
import { CashflowChart } from "./CashflowChart";
import {
  BNPL_PROVIDERS,
  formatVnd,
  type BnplAnalyzeResponse,
  type BnplOcrResponse,
} from "./types";

interface BnplTabProps {
  userId: string;
  onSuccessRefresh: () => void;
}

const DEFAULT_PLAN: BnplPlanInput = {
  provider: "SPAYLATER",
  itemName: "Tai nghe Bluetooth",
  itemPrice: 2_400_000,
  totalPayable: 2_550_000,
  selectedTerm: 3,
  amountPerTerm: 850_000,
  dueDayOfMonth: 10,
};

export function BnplTab({ userId, onSuccessRefresh }: BnplTabProps) {
  const [plan, setPlan] = useState<BnplPlanInput>(DEFAULT_PLAN);
  const [savingDays, setSavingDays] = useState<string>("");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [analyzeLoading, setAnalyzeLoading] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [ocrRaw, setOcrRaw] = useState<BnplOcrResponse["data"] | null>(null);
  const [analysis, setAnalysis] = useState<BnplAnalyzeResponse | null>(null);

  async function handleOcrUpload(file: File | null) {
    if (!file) return;
    setOcrLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "bnpl");

      const res = await fetch("/api/ocr/extract", { method: "POST", body: formData });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lỗi trích xuất ảnh BNPL.");

      const data = (json as BnplOcrResponse).data;
      setOcrRaw(data);
      setPlan((prev) => ({
        ...prev,
        provider: data.provider || prev.provider,
        itemName: data.itemName ?? prev.itemName,
        itemPrice: data.itemPrice ?? prev.itemPrice,
        totalPayable: data.totalPayable ?? prev.totalPayable,
        selectedTerm: data.selectedTerm ?? prev.selectedTerm,
        amountPerTerm: data.amountPerTerm ?? prev.amountPerTerm,
        dueDayOfMonth: data.dueDayOfMonth ?? prev.dueDayOfMonth,
      }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi OCR.");
    } finally {
      setOcrLoading(false);
    }
  }

  async function handleAnalyze() {
    setAnalyzeLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/bnpl/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          newBnpl: plan,
          savingDays: savingDays ? Number(savingDays) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lỗi phân tích BNPL.");
      setAnalysis(json as BnplAnalyzeResponse);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi phân tích.");
    } finally {
      setAnalyzeLoading(false);
    }
  }

  async function handleConfirm(decision: "pending_48h" | "saving_jar" | "active") {
    setConfirmLoading(decision);
    setError(null);
    setSuccessMsg(null);
    try {
      const savingJarOptions =
        decision === "saving_jar" && analysis
          ? {
              targetAmount: analysis.cashflow.savingJarPlan.targetAmount,
              dailySavingAmount: analysis.cashflow.savingJarPlan.dailySavingAmount,
              initialCapital: analysis.cashflow.savingJarPlan.initialCapital,
            }
          : undefined;

      const res = await fetch("/api/bnpl/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          plan,
          decision,
          savingJarOptions,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Lỗi lưu quyết định BNPL.");

      const labelMap = {
        pending_48h: "Đã lưu vào danh sách Hoãn 48h.",
        saving_jar: "Đã tạo Hũ tích lũy mới cho món hàng này.",
        active: "Đã ghi nhận khoản nợ BNPL mới (active).",
      };
      setSuccessMsg(labelMap[decision]);
      onSuccessRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Lỗi xác nhận.");
    } finally {
      setConfirmLoading(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: OCR + Review Card */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-zinc-900">
              1. Ảnh chụp / Review Card BNPL
            </h2>
            <button
              type="button"
              onClick={() => {
                setPlan(DEFAULT_PLAN);
                setOcrRaw(null);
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
                : "Chọn ảnh giỏ hàng / lịch trả góp để OCR tự động"}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={ocrLoading}
              onChange={(e) => handleOcrUpload(e.target.files?.[0] ?? null)}
            />
          </label>

          {ocrRaw && (
            <div className="rounded-lg bg-zinc-50 p-2.5 text-xs text-zinc-600">
              <span className="font-semibold">OCR ScreenType:</span> {ocrRaw.screenType || "N/A"} |{" "}
              <span className="font-semibold">0% lãi:</span>{" "}
              {ocrRaw.isZeroInterest == null ? "Không rõ" : ocrRaw.isZeroInterest ? "Có" : "Không"}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">Nhà cung cấp</label>
              <select
                value={plan.provider}
                onChange={(e) => setPlan({ ...plan, provider: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              >
                {BNPL_PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">Tên sản phẩm</label>
              <input
                type="text"
                value={plan.itemName ?? ""}
                onChange={(e) => setPlan({ ...plan, itemName: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                Giá mua thẳng (itemPrice)
              </label>
              <input
                type="number"
                value={plan.itemPrice ?? ""}
                onChange={(e) =>
                  setPlan({
                    ...plan,
                    itemPrice: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                Tổng phải trả (totalPayable)
              </label>
              <input
                type="number"
                value={plan.totalPayable}
                onChange={(e) => setPlan({ ...plan, totalPayable: Number(e.target.value) })}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                Số kỳ trả góp (selectedTerm)
              </label>
              <input
                type="number"
                min={1}
                value={plan.selectedTerm}
                onChange={(e) => setPlan({ ...plan, selectedTerm: Number(e.target.value) })}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                Tiền mỗi kỳ (amountPerTerm)
              </label>
              <input
                type="number"
                min={0}
                value={plan.amountPerTerm}
                onChange={(e) => setPlan({ ...plan, amountPerTerm: Number(e.target.value) })}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                Ngày đến hạn (1-31)
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={plan.dueDayOfMonth}
                onChange={(e) => setPlan({ ...plan, dueDayOfMonth: Number(e.target.value) })}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                Số ngày tích lũy (tùy chọn)
              </label>
              <input
                type="number"
                min={1}
                placeholder="Mặc định tự gợi ý"
                value={savingDays}
                onChange={(e) => setSavingDays(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={analyzeLoading}
            onClick={handleAnalyze}
            className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {analyzeLoading ? "Đang phân tích..." : "Phân tích dòng tiền (POST /api/bnpl/analyze)"}
          </button>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {successMsg}
            </div>
          )}
        </div>

        {/* Right: Analysis Result + Confirm Actions */}
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-zinc-900">2. Kết quả phân tích & Quyết định</h2>

          {!analysis ? (
            <div className="rounded-lg border border-dashed border-zinc-200 p-8 text-center text-sm text-zinc-500">
              Bấm <strong>Phân tích dòng tiền</strong> để xem mô phỏng 60 ngày, cảnh báo và lời khuyên từ Gemini.
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`rounded-lg border p-3.5 ${
                  analysis.cashflow.isSafe
                    ? "border-emerald-200 bg-emerald-50"
                    : "border-rose-200 bg-rose-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-zinc-900">
                    Trạng thái: {analysis.cashflow.status} ({analysis.cashflow.cause})
                  </span>
                  <span className="text-xs font-medium text-zinc-600">
                    Health Score: {analysis.health.healthScore}/100 ({analysis.health.severity})
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-zinc-800">{analysis.cashflow.warningMessage}</p>
              </div>

              {analysis.nudgeMessage && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                    Lời khuyên từ Gemini Nudge
                  </p>
                  <p className="mt-1 text-sm text-amber-950">{analysis.nudgeMessage}</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-1">
                  <p className="font-semibold text-zinc-900">Phương án Hũ tích lũy</p>
                  <p>Mục tiêu: {formatVnd(analysis.cashflow.savingJarPlan.targetAmount)}</p>
                  <p>Vốn dư sẵn: {formatVnd(analysis.cashflow.savingJarPlan.initialCapital)}</p>
                  <p>
                    Cần tiết kiệm:{" "}
                    <strong>{formatVnd(analysis.cashflow.savingJarPlan.dailySavingAmount)}/ngày</strong>{" "}
                    trong {analysis.cashflow.savingJarPlan.daysToSave} ngày
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-1">
                  <p className="font-semibold text-zinc-900">Phương án Cắt giảm (Compensation)</p>
                  <p>Trạng thái: {analysis.cashflow.compensationStatus}</p>
                  {analysis.cashflow.compensationPlan ? (
                    <p>
                      Cần cắt:{" "}
                      <strong>
                        {formatVnd(analysis.cashflow.compensationPlan.weeklyCutTarget)}/tuần
                      </strong>{" "}
                      ({analysis.cashflow.compensationPlan.weeksCount} tuần)
                    </p>
                  ) : (
                    <p>Không cần cắt giảm hoặc không đủ thời gian bù.</p>
                  )}
                </div>
              </div>

              {/* Confirm Actions */}
              <div className="pt-2">
                <p className="mb-2 text-xs font-medium text-zinc-600">
                  Xác nhận quyết định (POST /api/bnpl/confirm):
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={confirmLoading !== null}
                    onClick={() => handleConfirm("pending_48h")}
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    {confirmLoading === "pending_48h" ? "Đang lưu..." : "Hoãn 48h"}
                  </button>
                  <button
                    type="button"
                    disabled={confirmLoading !== null}
                    onClick={() => handleConfirm("saving_jar")}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    {confirmLoading === "saving_jar" ? "Đang lưu..." : "Tạo Hũ tích lũy"}
                  </button>
                  <button
                    type="button"
                    disabled={confirmLoading !== null}
                    onClick={() => handleConfirm("active")}
                    className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {confirmLoading === "active" ? "Đang lưu..." : "Vẫn mua (Active)"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {analysis && (
        <CashflowChart
          timeline={analysis.cashflow.timeline}
          showScenario={true}
          title="So sánh dòng tiền: Không mua vs Có đơn BNPL mới"
        />
      )}
    </div>
  );
}
