"use client";
import { useEffect, useState } from "react";
import type { getDictionary } from "@/lib/i18n";
import { buildLinePath, formatAxis, labelStep, showLabel, yCeiling, type ChartPoint } from "./chartMath";

interface RevenueChartProps {
  points: ChartPoint[];
  mode: "bar" | "area";
  peakIndex: number;
  formatVnd: (amount: number) => string;
  dict: ReturnType<typeof getDictionary>["analytics"];
}

const TICKS = [1, 0.75, 0.5, 0.25, 0];

function usePlotWidth() {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, [el]);
  return { ref: setEl, width };
}

// RevenueChart draws bars or a line on one shared grid so axis labels and values line up.
export default function RevenueChart({ points, mode, peakIndex, formatVnd, dict }: RevenueChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const { ref, width } = usePlotWidth();
  const count = points.length;
  const ceiling = yCeiling(Math.max(...points.map((p) => p.revenue), 0));
  const step = labelStep(count, width);
  const { line, area } = buildLinePath(points.map((p) => p.revenue), ceiling);
  const hasPeak = count > 0 && points[peakIndex]?.revenue > 0;
  const tooltipSide = (idx: number) =>
    idx < count * 0.15 ? "left-0" : idx > count * 0.85 ? "right-0" : "left-1/2 -translate-x-1/2";

  if (count === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-slate-400">{dict.chartEmpty}</div>
    );
  }
  return (
    <div className="flex" role="img" aria-label={dict.chartTitle}>
      <div className="relative mr-2 h-56 w-12 shrink-0 text-right font-mono text-[10px] text-slate-400 select-none">
        {TICKS.map((t) => (
          <span
            key={t}
            data-testid="y-tick"
            style={{ bottom: `${t * 100}%` }}
            className="absolute right-0 translate-y-1/2 whitespace-nowrap"
          >
            {formatAxis(ceiling * t, dict.axisMillion, dict.axisThousand)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div ref={ref} className="relative h-56 border-b border-slate-300">
          {TICKS.slice(0, 4).map((t) => (
            <div
              key={t}
              style={{ bottom: `${t * 100}%` }}
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-200"
            />
          ))}
          {mode === "area" && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <path d={area} fill="#0284c7" fillOpacity="0.08" />
              <path d={line} fill="none" stroke="#0284c7" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
          <div className="absolute inset-0 flex" onMouseLeave={() => setActive(null)}>
            {points.map((p, idx) => {
              const pct = Math.min(p.revenue / ceiling, 1) * 100;
              const isActive = active === idx;
              return (
                <div
                  key={p.ymd}
                  data-testid="chart-col"
                  data-date={p.date}
                  data-revenue={p.revenue}
                  data-orders={p.orderCount}
                  onMouseEnter={() => setActive(idx)}
                  onClick={() => setActive(isActive ? null : idx)}
                  className={`relative h-full flex-1 cursor-pointer ${isActive ? "bg-sky-50" : ""}`}
                >
                  {mode === "bar" ? (
                    <div
                      style={{ height: `${pct}%` }}
                      className={`absolute bottom-0 left-1/2 w-[70%] max-w-8 -translate-x-1/2 rounded-t-sm ${
                        p.revenue === 0 ? "bg-slate-200" : hasPeak && idx === peakIndex ? "bg-sky-800" : "bg-sky-600"
                      }`}
                    />
                  ) : (
                    <span
                      style={{ bottom: `${pct}%` }}
                      className={`absolute left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-sky-600 ${
                        isActive ? "bg-sky-600" : "bg-white"
                      }`}
                    />
                  )}
                  {isActive && (
                    <div
                      role="tooltip"
                      className={`pointer-events-none absolute top-1 z-20 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-center text-white ${tooltipSide(idx)}`}
                    >
                      <span className="block text-[10px] text-slate-400">{p.date}</span>
                      <span className="block text-xs font-bold">{formatVnd(p.revenue)}</span>
                      <span className="block font-mono text-[10px] text-slate-300">
                        {p.orderCount} {dict.chartOrdersSuffix}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex h-6 pt-1">
          {points.map((p, idx) => (
            <div key={p.ymd} className="relative flex-1">
              {showLabel(idx, count, step) && (
                <span
                  data-testid="x-label"
                  className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] ${
                    active === idx ? "font-bold text-sky-700" : "text-slate-500"
                  }`}
                >
                  {p.date}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
