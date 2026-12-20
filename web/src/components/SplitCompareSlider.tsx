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
        alt="Analyzed photo with overlays"
        className="block h-auto w-full rounded-md object-contain"
      />
    );
  }

  const tab = (active: boolean) =>
    `h-7 rounded px-2.5 text-xs font-medium transition-colors ${
      active ? "bg-ink-700 text-ink-50" : "text-ink-400 hover:text-ink-100"
    }`;

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-ink-400">
          {splitMode ? "Drag to compare the original with the overlay" : "Result with overlays"}
        </span>
        <div
          role="group"
          aria-label="View mode"
          className="inline-flex rounded-md border border-ink-700 bg-ink-900 p-0.5"
        >
          <button
            type="button"
            aria-pressed={!splitMode}
            onClick={() => setSplitMode(false)}
            className={tab(!splitMode)}
          >
            Overlay
          </button>
          <button
            type="button"
            aria-pressed={splitMode}
            onClick={() => setSplitMode(true)}
            className={tab(splitMode)}
          >
            Compare
          </button>
        </div>
      </div>

      {!splitMode ? (
        <img
          src={annotatedSrc}
          alt="Analyzed photo with overlays"
          className="block h-auto w-full rounded-md object-contain"
        />
      ) : (
        <div className="relative touch-none overflow-hidden rounded-md">
          <img
            src={annotatedSrc}
            alt="Analyzed photo with overlays"
            className="block h-auto w-full select-none object-contain"
            draggable={false}
          />
          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          >
            <img
              src={originalSrc}
              alt="Original photo"
              className="block h-auto w-full select-none object-contain"
              draggable={false}
            />
          </div>
          <div
            className="pointer-events-none absolute bottom-0 top-0 w-px bg-white"
            style={{ left: `${splitPct}%` }}
          >
            <span className="absolute left-1/2 top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-ink-600 bg-ink-950 text-[10px] text-ink-200">
              ⇆
            </span>
          </div>
          <span className="pointer-events-none absolute left-2 top-2 rounded bg-ink-950/80 px-1.5 py-0.5 text-[11px] text-ink-200">
            Original
          </span>
          <span className="pointer-events-none absolute right-2 top-2 rounded bg-ink-950/80 px-1.5 py-0.5 text-[11px] text-ink-200">
            Overlay
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            aria-label="Comparison position"
            className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
          />
        </div>
      )}
    </div>
  );
}
