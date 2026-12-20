"use client";

import React from "react";

export function SignalBars({
  data,
  barClass = "bg-accent",
  emptyText = "No data yet.",
}: {
  data: Record<string, number> | null | undefined;
  barClass?: string;
  emptyText?: string;
}) {
  const entries = data ? Object.entries(data) : [];

  if (entries.length === 0) {
    return <p className="text-sm text-ink-500">{emptyText}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {entries.map(([label, rawVal]) => {
        const val = Math.max(0, Math.min(100, Number(rawVal) || 0));
        return (
          <div key={label} className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink-300">{label}</span>
              <span className="shrink-0 font-medium tabular-nums text-ink-100">
                {val.toFixed(1)}%
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-ink-800">
              <div
                className={`h-full rounded-full ${barClass} transition-[width] duration-300`}
                style={{ width: `${val}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
