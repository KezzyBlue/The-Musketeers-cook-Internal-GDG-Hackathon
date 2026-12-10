"use client";

import { useCallback, useEffect, useState } from "react";
import { AuthPanel, type AuthUser } from "@/components/finguard/AuthPanel";
import { DashboardTab } from "@/components/finguard/DashboardTab";
import { BnplTab } from "@/components/finguard/BnplTab";
import { ExpenseTab } from "@/components/finguard/ExpenseTab";
import { IncomeTab } from "@/components/finguard/IncomeTab";
import type { DashboardData } from "@/components/finguard/types";

type TabId = "dashboard" | "bnpl" | "expense" | "income";

const TABS: { id: TabId; label: string }[] = [
  { id: "dashboard", label: "Dashboard & Hũ tích lũy" },
  { id: "bnpl", label: "Kiểm tra BNPL" },
  { id: "expense", label: "Ghi nhận Chi tiêu" },
  { id: "income", label: "Ghi nhận Thu nhập" },
];

export default function Home() {
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [demoMode, setDemoMode] = useState(false);

  const [userId, setUserId] = useState("1");
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async (targetUserId: string, updateUrl = true) => {
    const trimmed = targetUserId.trim();
    if (!trimmed) {
      setError("Vui lòng nhập userId.");
      return;
    }

    setLoading(true);
    setError(null);
    if (updateUrl && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("userId", trimmed);
      window.history.replaceState(null, "", url.toString());
    }

    try {
      const res = await fetch(`/api/dashboard?userId=${encodeURIComponent(trimmed)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Không thể tải Dashboard.");
      }
      setDashboardData(json as DashboardData);
    } catch (err: unknown) {
      setDashboardData(null);
      setError(err instanceof Error ? err.message : "Lỗi kết nối API Dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const urlUserId = params.get("userId")?.trim();

    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        const json = await res.json();
        return json.user as AuthUser;
      })
      .then(async (user) => {
        if (cancelled) return;
        if (user) {
          const uid = String(user.id);
          setCurrentUser(user);
          setUserId(uid);
          setAuthChecked(true);
          const dashRes = await fetch(`/api/dashboard?userId=${encodeURIComponent(uid)}`, {
            cache: "no-store",
          });
          const dashJson = await dashRes.json();
          if (!cancelled) {
            if (dashRes.ok) {
              setDashboardData(dashJson as DashboardData);
              setError(null);
            } else {
              setError(dashJson.error || "Không thể tải Dashboard.");
            }
          }
          return;
        }

        if (urlUserId) {
          setDemoMode(true);
          setUserId(urlUserId);
          setAuthChecked(true);
          const dashRes = await fetch(`/api/dashboard?userId=${encodeURIComponent(urlUserId)}`, {
            cache: "no-store",
          });
          const dashJson = await dashRes.json();
          if (!cancelled) {
            if (dashRes.ok) {
              setDashboardData(dashJson as DashboardData);
              setError(null);
            } else {
              setError(dashJson.error || "Không thể tải Dashboard.");
            }
          }
          return;
        }

        setAuthChecked(true);
      })
      .catch(() => {
        if (!cancelled) {
          setAuthChecked(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setDemoMode(false);
    setDashboardData(null);
    setError(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("userId");
      window.history.replaceState(null, "", url.toString());
    }
  }

  function handleAuthSuccess(user: AuthUser) {
    const uid = String(user.id);
    setCurrentUser(user);
    setDemoMode(false);
    setUserId(uid);
    fetchDashboard(uid, false);
  }

  function handleEnterDemoMode() {
    setDemoMode(true);
    fetchDashboard(userId, true);
  }

  const isReady = Boolean(currentUser || demoMode);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      {/* Header */}
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900">FinGuard MVP</h1>
            <p className="text-xs text-zinc-500">
              Auth, Dashboard, OCR, BNPL Cashflow/Anomaly, Chi tiêu, Thu nhập & Hũ tích lũy
            </p>
          </div>

          {currentUser ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-right">
                <p className="text-sm font-semibold text-zinc-900">
                  {currentUser.name}{" "}
                  <span className="font-mono text-xs font-normal text-zinc-500">
                    #{currentUser.id}
                  </span>
                </p>
                <p className="text-xs text-zinc-500">{currentUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => fetchDashboard(String(currentUser.id), false)}
                disabled={loading}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                {loading ? "Đang tải..." : "Làm mới"}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
              >
                Đăng xuất
              </button>
            </div>
          ) : demoMode ? (
            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchDashboard(userId, true);
                }}
                className="flex items-center gap-2"
              >
                <label htmlFor="userIdInput" className="text-xs font-medium text-zinc-600">
                  Demo User ID:
                </label>
                <input
                  id="userIdInput"
                  type="text"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="VD: 1"
                  className="w-24 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm outline-none focus:border-zinc-900"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {loading ? "Đang tải..." : "Tải dữ liệu"}
                </button>
              </form>
              <button
                type="button"
                onClick={() => {
                  setDemoMode(false);
                  setDashboardData(null);
                  setError(null);
                }}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Đăng nhập / Đăng ký
              </button>
            </div>
          ) : null}
        </div>

        {/* Navigation Tabs */}
        {isReady && (
          <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "border-zinc-900 text-zinc-900"
                      : "border-transparent text-zinc-500 hover:text-zinc-800"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {!authChecked ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
            Đang kiểm tra phiên đăng nhập...
          </div>
        ) : !isReady ? (
          <AuthPanel
            onAuthSuccess={handleAuthSuccess}
            onEnterDemoMode={handleEnterDemoMode}
          />
        ) : (
          <>
            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                <strong>Lỗi Dashboard:</strong> {error}
              </div>
            )}

            {activeTab === "dashboard" && (
              <DashboardTab
                userId={userId}
                data={dashboardData}
                loading={loading}
                onRefresh={() => fetchDashboard(userId, !currentUser)}
              />
            )}

            {activeTab === "bnpl" && (
              <BnplTab
                userId={userId}
                onSuccessRefresh={() => fetchDashboard(userId, !currentUser)}
              />
            )}

            {activeTab === "expense" && (
              <ExpenseTab
                userId={userId}
                activeDebts={dashboardData?.activeDebts ?? []}
                onSuccessRefresh={() => fetchDashboard(userId, !currentUser)}
              />
            )}

            {activeTab === "income" && (
              <IncomeTab
                userId={userId}
                onSuccessRefresh={() => fetchDashboard(userId, !currentUser)}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
