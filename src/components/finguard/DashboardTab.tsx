"use client";

import { useState } from "react";
import { CashflowChart } from "./CashflowChart";
import { formatVnd, type DashboardData } from "./types";

interface DashboardTabProps {
  userId: string;
  data: DashboardData | null;
  loading: boolean;
  onRefresh: () => void;
}

const severityBadge: Record<string, string> = {
  OK: "bg-emerald-100 text-emerald-800 border-emerald-200",
  INFO: "bg-sky-100 text-sky-800 border-sky-200",
  WARNING: "bg-amber-100 text-amber-800 border-amber-200",
  DANGER: "bg-rose-100 text-rose-800 border-rose-200",
};

export function DashboardTab({ userId, data, loading, onRefresh }: DashboardTabProps) {
  const [depositAmounts, setDepositAmounts] = useState<Record<string, string>>({});
  const [depositingId, setDepositingId] = useState<string | null>(null);
  const [depositMsg, setDepositMsg] = useState<string | null>(null);

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
        Đang tải dữ liệu Dashboard...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
        Nhập <code>userId</code> hợp lệ ở trên và bấm <strong>Tải dữ liệu</strong> để xem Dashboard.
      </div>
    );
  }

  const { profile, cashflow, health, activeDebts, pending48hList, savingJars } = data;

  async function handleDeposit(goalId: number | string) {
    const key = String(goalId);
    const amount = Number(depositAmounts[key] || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      setDepositMsg("Vui lòng nhập số tiền nạp > 0.");
      return;
    }

    setDepositingId(key);
    setDepositMsg(null);
    try {
      const res = await fetch("/api/goals/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, goalId, amount }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Lỗi nạp tiền vào hũ.");
      }
      setDepositMsg(
        json.isCompleted
          ? "Chúc mừng! Hũ tích lũy đã đủ mục tiêu và chuyển sang trạng thái hoàn thành."
          : `Đã nạp ${formatVnd(amount)} vào hũ. Tổng đã tích lũy: ${formatVnd(json.savedAmount)}.`
      );
      setDepositAmounts((prev) => ({ ...prev, [key]: "" }));
      onRefresh();
    } catch (err: unknown) {
      setDepositMsg(err instanceof Error ? err.message : "Lỗi không xác định.");
    } finally {
      setDepositingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-zinc-500">Số dư hiện tại</p>
          <p className="mt-1 text-2xl font-bold text-zinc-900">
            {formatVnd(profile.currentBalance)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Ngưỡng an toàn: {formatVnd(profile.minLivingBudget)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-zinc-500">Sức khỏe tài chính</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-2xl font-bold text-zinc-900">{health.healthScore}/100</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                severityBadge[health.severity] ?? severityBadge.INFO
              }`}
            >
              {health.severity}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            DSR hiện tại:{" "}
            {health.metrics.dsr != null ? `${Math.round(health.metrics.dsr * 100)}%` : "Chưa rõ"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-zinc-500">Tổng dư nợ BNPL còn lại</p>
          <p className="mt-1 text-2xl font-bold text-zinc-900">
            {formatVnd(health.metrics.remainingDebtTotal)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Đang trả: {health.metrics.activeDebtCount} khoản | Hoãn 48h: {pending48hList.length}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-zinc-500">Chi tiêu tháng này</p>
          <p className="mt-1 text-2xl font-bold text-zinc-900">
            {formatVnd(health.metrics.spentMonthToDate)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Hạn mức ngày an toàn:{" "}
            {health.metrics.safeDailyLimit != null
              ? formatVnd(health.metrics.safeDailyLimit)
              : "N/A"}
          </p>
        </div>
      </div>

      {/* Baseline 60-day Cashflow */}
      <CashflowChart
        timeline={cashflow.timeline}
        showScenario={false}
        title="Dòng tiền Baseline 60 ngày tới (GET /api/dashboard)"
      />

      {/* Alerts */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-zinc-900">
          Cảnh báo từ Anomaly Engine ({health.alerts.length})
        </h3>
        {health.alerts.length === 0 ? (
          <p className="text-sm text-emerald-700">Không có cảnh báo nào.</p>
        ) : (
          <div className="space-y-2">
            {health.alerts.map((alert, i) => (
              <div
                key={`${alert.code}-${i}`}
                className="rounded-lg border border-zinc-200 bg-zinc-50 p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                      severityBadge[alert.severity] ?? severityBadge.INFO
                    }`}
                  >
                    {alert.severity}
                  </span>
                  <span className="font-mono text-xs text-zinc-500">{alert.code}</span>
                  <span className="text-sm font-semibold text-zinc-900">{alert.title}</span>
                </div>
                <p className="mt-1 text-sm text-zinc-700">{alert.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Debts & Pending 48h */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-zinc-900">
            Khoản nợ BNPL đang active ({activeDebts.length})
          </h3>
          {activeDebts.length === 0 ? (
            <p className="text-sm text-zinc-500">Không có khoản nợ BNPL nào đang active.</p>
          ) : (
            <div className="space-y-2">
              {activeDebts.map((debt) => (
                <div
                  key={debt.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium text-zinc-900">
                      {debt.itemName || "Đơn BNPL"} ({debt.provider})
                    </p>
                    <p className="text-xs text-zinc-500">
                      Còn {debt.remainingTerms}/{debt.selectedTerm} kỳ • Đến hạn ngày{" "}
                      {debt.dueDayOfMonth} hàng tháng
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-rose-700">
                      {formatVnd(debt.amountPerTerm)}/kỳ
                    </p>
                    <p className="text-xs text-zinc-500">ID: {debt.id}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-zinc-900">
            Danh sách Hoãn 48h ({pending48hList.length})
          </h3>
          {pending48hList.length === 0 ? (
            <p className="text-sm text-zinc-500">Chưa có món nào đang hoãn 48h.</p>
          ) : (
            <div className="space-y-2">
              {pending48hList.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium text-zinc-900">
                      {item.itemName || "Đơn BNPL"} ({item.provider})
                    </p>
                    <p className="text-xs text-zinc-500">
                      Hết cooldown:{" "}
                      {item.cooldownUntil
                        ? new Date(item.cooldownUntil).toLocaleString("vi-VN")
                        : "N/A"}
                    </p>
                  </div>
                  <p className="font-semibold text-zinc-800">{formatVnd(item.totalPayable)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Saving Jars */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-900">
            Hũ tích lũy ({savingJars.length}) — Test POST /api/goals/deposit
          </h3>
        </div>
        {depositMsg && (
          <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
            {depositMsg}
          </div>
        )}
        {savingJars.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Chưa có Hũ tích lũy nào. Bạn có thể tạo ở tab Kiểm tra BNPL.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {savingJars.map((jar) => {
              const key = String(jar.id);
              return (
                <div key={key} className="rounded-lg border border-zinc-200 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-zinc-900">{jar.name}</span>
                    <span className="text-xs font-medium text-emerald-700">
                      {jar.progressPercent}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${jar.progressPercent}%` }}
                    />
                  </div>
                  <div className="mt-2 flex justify-between text-xs text-zinc-600">
                    <span>Đã có: {formatVnd(jar.savedAmount)}</span>
                    <span>Mục tiêu: {formatVnd(jar.targetAmount)}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="number"
                      min={1000}
                      step={10000}
                      placeholder="Số tiền nạp (VNĐ)"
                      value={depositAmounts[key] ?? ""}
                      onChange={(e) =>
                        setDepositAmounts((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs outline-none focus:border-zinc-900"
                    />
                    <button
                      type="button"
                      disabled={depositingId === key}
                      onClick={() => handleDeposit(jar.id)}
                      className="shrink-0 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                    >
                      {depositingId === key ? "Đang nạp..." : "Nạp hũ"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
