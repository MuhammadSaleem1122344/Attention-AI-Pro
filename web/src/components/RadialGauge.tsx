"use client";

import React from "react";
import { Panel, Stat } from "@/components/ui";
import { scoreHex } from "@/lib/score";
import type { GazePoseData } from "@/types/attention";

const ARC_LEN = 270.18;

const signed = (v: number) => `${v >= 0 ? "+" : ""}${v}°`;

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

  return (
    <Panel title="Attention score">
      <div className="flex justify-center">
        <svg
          viewBox="0 0 220 132"
          className="w-full max-w-[240px]"
          role="img"
          aria-label={`Attention ${clamped.toFixed(1)} percent, ${stateLabel}`}
        >
          <path
            d="M 24 120 A 86 86 0 0 1 196 120"
            fill="none"
            stroke="#2a2c32"
            strokeWidth={12}
            strokeLinecap="round"
          />
          <path
            d="M 24 120 A 86 86 0 0 1 196 120"
            fill="none"
            stroke={scoreHex(clamped)}
            strokeWidth={12}
            strokeLinecap="round"
            strokeDasharray={ARC_LEN}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 300ms ease, stroke 300ms ease" }}
          />
          <text
            x="110"
            y="98"
            textAnchor="middle"
            fill="#f7f7f8"
            style={{ fontSize: 30, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
          >
            {clamped.toFixed(1)}%
          </text>
          <text x="110" y="120" textAnchor="middle" fill="#8f939c" style={{ fontSize: 12 }}>
            {stateLabel}
          </text>
        </svg>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat size="sm" label="Gaze" value={gazePose ? gazePose.gaze_direction : "—"} />
        <Stat size="sm" label="Yaw" value={gazePose ? signed(gazePose.yaw) : "—"} />
        <Stat size="sm" label="Pitch" value={gazePose ? signed(gazePose.pitch) : "—"} />
        <Stat
          size="sm"
          label="EAR / MAR"
          value={gazePose ? `${gazePose.avg_ear} / ${gazePose.mar}` : "—"}
        />
      </div>
    </Panel>
  );
}
