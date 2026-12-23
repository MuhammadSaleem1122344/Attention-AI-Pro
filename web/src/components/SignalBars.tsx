"use client";

import React, { useEffect, useState } from "react";

const DEFAULT_GRADIENT = "linear-gradient(90deg,#5b4bf5,#0ea5e9)";

export function SignalBars({
  data,
  barClass,
  gradient = DEFAULT_GRADIENT,
  emptyText = "No data yet.",
}: {
  data: Record<string, number> | null | undefined;
  /** Optional Tailwind class for the bar; overrides `gradient`. */
  barClass?: string;
  gradient?: string;
  emptyText?: string;
}) {
  const entries = data ? Object.entries(data) : [];
  // Start at 0 so bars grow in on first render.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  if (entries.length === 0) {
    return <p className="text-sm text-ink-500">{emptyText}</p>;
  }

  return (
    <div className="flex flex-col gap-3.5">
      {entries.map(([label, rawVal]) => {
        const val = Math.max(0, Math.min(100, Number(rawVal) || 0));
        return (
          <div key={label} className="group flex flex-col gap-1.5">
            <div className="flex justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink-300 transition-colors group-hover:text-ink-50">{label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-ink-50">{val.toFixed(1)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-ink-800">
              <div
                className={`h-full rounded-full transition-[width] duration-700 ease-out ${barClass ?? ""}`}
                style={{
                  width: mounted ? `${val}%` : "0%",
                  background: barClass ? undefined : gradient,
                  boxShadow: "0 0 12px rgba(91,75,245,0.25)",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
