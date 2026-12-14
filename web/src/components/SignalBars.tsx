"use client";

import React from "react";

export function SignalBars({
  title,
  data,
  gradientClass = "from-sky-400 to-indigo-400",
}: {
  title?: string;
  data: Record<string, number> | null | undefined;
  gradientClass?: string;
}) {
  const entries = data ? Object.entries(data) : [];

  return (
    <div>
      {title && <div className="mb-2.5 text-sm font-bold text-slate-100">{title}</div>}
      {entries.length === 0 ? (
        <div className="text-xs text-slate-400">No signal data available yet.</div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {entries.map(([label, rawVal]) => {
            const val = Math.max(0, Math.min(100, Number(rawVal) || 0));
            return (
              <div key={label} className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">{label}</span>
                  <strong className="text-slate-100">{val.toFixed(1)}%</strong>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-800/90">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${gradientClass} transition-all duration-300`}
                    style={{ width: `${val}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
