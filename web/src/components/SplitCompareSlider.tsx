"use client";

import React, { useState } from "react";

export function SplitCompareSlider({
  originalSrc,
  annotatedSrc,
}: {
  originalSrc?: string | null;
  annotatedSrc: string;
}) {
  const [splitMode, setSplitMode] = useState(false);
  const [splitPct, setSplitPct] = useState(50);

  if (!originalSrc) {
    return (
      <img
        src={annotatedSrc}
        alt="Annotated User Analysis"
        className="block h-auto w-full rounded-xl object-contain"
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] font-medium text-slate-400">
          {splitMode ? "Drag slider to compare Original vs CV Overlay" : "Multimodal CV Output"}
        </span>
        <button
          type="button"
          onClick={() => setSplitMode((v) => !v)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition hover:border-sky-400"
        >
          {splitMode ? "Full Annotated View" : "Split Compare (Original vs AI)"}
        </button>
      </div>

      {!splitMode ? (
        <img
          src={annotatedSrc}
          alt="Annotated User Analysis"
          className="block h-auto w-full rounded-xl object-contain"
        />
      ) : (
        <div className="relative overflow-hidden rounded-xl border border-slate-800">
          <img
            src={annotatedSrc}
            alt="Annotated Output"
            className="block h-auto w-full select-none object-contain"
          />
          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          >
            <img
              src={originalSrc}
              alt="Original User Photo"
              className="block h-auto w-full select-none object-contain"
            />
          </div>
          <div
            className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)]"
            style={{ left: `${splitPct}%` }}
          />
          <input
            type="range"
            min={0}
            max={100}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            aria-label="Comparison split slider"
            className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
          />
        </div>
      )}
    </div>
  );
}
