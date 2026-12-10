"use client";

import { useState } from "react";
import type { DailyCashflowPoint } from "@/lib/finguard/cashflow";
import { formatVnd } from "./types";

interface CashflowChartProps {
  timeline: DailyCashflowPoint[];
  showScenario?: boolean;
  title?: string;
}

export function CashflowChart({
  timeline,
  showScenario = false,
  title = "Mô phỏng dòng tiền 60 ngày",
}: CashflowChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!timeline || timeline.length === 0) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-sm text-zinc-500">
        Chưa có dữ liệu dòng tiền để hiển thị.
      </div>
    );
  }

  const width = 760;
  const height = 260;
  const padLeft = 72;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues = timeline.flatMap((p) =>
    showScenario
      ? [p.balance, p.baselineBalance, p.minLivingBudget]
      : [p.baselineBalance, p.minLivingBudget]
  );
  const rawMin = Math.min(...allValues, 0);
  const rawMax = Math.max(...allValues, 1);
  const padding = Math.max((rawMax - rawMin) * 0.1, 100_000);
  const yMin = rawMin - padding;
  const yMax = rawMax + padding;
  const yRange = yMax - yMin || 1;

  const xOf = (idx: number) =>
    padLeft + (idx / Math.max(1, timeline.length - 1)) * plotW;
  const yOf = (val: number) =>
    padTop + ((yMax - val) / yRange) * plotH;

  const buildPath = (accessor: (p: DailyCashflowPoint) => number) =>
    timeline
      .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(accessor(p)).toFixed(1)}`)
      .join(" ");

  const baselinePath = buildPath((p) => p.baselineBalance);
  const scenarioPath = showScenario ? buildPath((p) => p.balance) : "";
  const minBudgetY = yOf(timeline[0].minLivingBudget);
  const zeroY = yMin <= 0 && yMax >= 0 ? yOf(0) : null;

  const yTicks = [yMin, (yMin + yMax) / 2, yMax];
  const hovered = hoverIdx != null ? timeline[hoverIdx] : null;

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600" />
            {showScenario ? "Không mua (Baseline)" : "Số dư dự kiến"}
          </span>
          {showScenario && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-600" />
              Có đơn BNPL mới
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-amber-500" />
            Ngưỡng sống tối thiểu
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[520px] select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal grid + Y labels */}
          {yTicks.map((tick, idx) => {
            const y = yOf(tick);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e4e4e7"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-zinc-500 text-[10px]"
                >
                  {Math.round(tick / 1000).toLocaleString("vi-VN")}k
                </text>
              </g>
            );
          })}

          {/* Zero line */}
          {zeroY !== null && (
            <line
              x1={padLeft}
              y1={zeroY}
              x2={width - padRight}
              y2={zeroY}
              stroke="#d4d4d8"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Min living budget dashed line */}
          <line
            x1={padLeft}
            y1={minBudgetY}
            x2={width - padRight}
            y2={minBudgetY}
            stroke="#f59e0b"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />

          {/* Baseline line */}
          <path
            d={baselinePath}
            fill="none"
            stroke="#2563eb"
            strokeWidth="2.2"
          />

          {/* Scenario line */}
          {showScenario && (
            <path
              d={scenarioPath}
              fill="none"
              stroke="#e11d48"
              strokeWidth="2.2"
            />
          )}

          {/* X-axis labels */}
          {[0, Math.floor(timeline.length / 2), timeline.length - 1].map((idx) => (
            <text
              key={idx}
              x={xOf(idx)}
              y={height - 10}
              textAnchor={idx === 0 ? "start" : idx === timeline.length - 1 ? "end" : "middle"}
              className="fill-zinc-500 text-[10px]"
            >
              {timeline[idx].date.slice(5)}
            </text>
          ))}

          {/* Hover vertical guide & points */}
          {hoverIdx !== null && hovered && (
            <g>
              <line
                x1={xOf(hoverIdx)}
                y1={padTop}
                x2={xOf(hoverIdx)}
                y2={height - padBottom}
                stroke="#71717a"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={xOf(hoverIdx)}
                cy={yOf(hovered.baselineBalance)}
                r="4"
                fill="#2563eb"
              />
              {showScenario && (
                <circle
                  cx={xOf(hoverIdx)}
                  cy={yOf(hovered.balance)}
                  r="4"
                  fill="#e11d48"
                />
              )}
            </g>
          )}

          {/* Invisible hover columns */}
          {timeline.map((_, idx) => {
            const colW = plotW / timeline.length;
            return (
              <rect
                key={idx}
                x={xOf(idx) - colW / 2}
                y={padTop}
                width={colW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            );
          })}
        </svg>
      </div>

      {hovered && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
          <span className="font-medium">
            Ngày {hovered.date} (Ngày +{hovered.dayIndex})
          </span>
          <div className="flex flex-wrap gap-4">
            <span>
              Baseline: <strong className="text-blue-700">{formatVnd(hovered.baselineBalance)}</strong>
            </span>
            {showScenario && (
              <span>
                Có BNPL: <strong className="text-rose-700">{formatVnd(hovered.balance)}</strong>
              </span>
            )}
            <span>
              Ngưỡng: <strong>{formatVnd(hovered.minLivingBudget)}</strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
