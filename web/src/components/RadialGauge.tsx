"use client";

import React from "react";
import type { GazePoseData } from "@/types/attention";

const ARC_LEN = 270.18;

function getStrokeColor(score: number): string {
  if (score >= 75) return "#22c55e";
  if (score >= 50) return "#eab308";
  if (score >= 30) return "#f97316";
  return "#ef4444";
}

export function RadialGauge({
  score,
  stateLabel,
  gazePose,
}: {
  score: number;
  stateLabel: string;
  gazePose: GazePoseData | null;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const offset = ARC_LEN * (1 - clamped / 100);
  const stroke = getStrokeColor(clamped);

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4">
      <div className="mb-2 text-sm font-bold text-slate-100">
        Attention Gauge &amp; Head / Eye Telemetry
      </div>
      <div className="flex justify-center">
        <svg viewBox="0 0 220 142" className="h-36 w-56">
          <path
            d="M 24 120 A 86 86 0 0 1 196 120"
            fill="none"
            stroke="rgba(148,163,184,0.16)"
            strokeWidth={16}
            strokeLinecap="round"
          />
          <path
            d="M 24 120 A 86 86 0 0 1 196 120"
            fill="none"
            stroke={stroke}
            strokeWidth={16}
            strokeLinecap="round"
            strokeDasharray={ARC_LEN}
            strokeDashoffset={offset}
            className="transition-all duration-300"
          />
          <text
            x="110"
            y="95"
            textAnchor="middle"
            className="fill-slate-100 text-[28px] font-extrabold"
          >
            {clamped.toFixed(1)}%
          </text>
          <text
            x="110"
            y="119"
            textAnchor="middle"
            className="fill-slate-400 text-[11px] font-semibold"
          >
            {stateLabel}
          </text>
        </svg>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
          <div className="text-[11px] text-slate-400">Eye Gaze</div>
          <div className="text-sm font-bold text-white">
            {gazePose ? gazePose.gaze_direction : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
          <div className="text-[11px] text-slate-400">Yaw</div>
          <div className="text-sm font-bold text-white">
            {gazePose ? `${gazePose.yaw >= 0 ? "+" : ""}${gazePose.yaw}°` : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
          <div className="text-[11px] text-slate-400">Pitch</div>
          <div className="text-sm font-bold text-white">
            {gazePose ? `${gazePose.pitch >= 0 ? "+" : ""}${gazePose.pitch}°` : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
          <div className="text-[11px] text-slate-400">EAR / MAR</div>
          <div className="text-sm font-bold text-white">
            {gazePose ? `${gazePose.avg_ear} / ${gazePose.mar}` : "—"}
          </div>
        </div>
      </div>
    </div>
  );
}
