"use client";

import React from "react";
import { Gauge } from "lucide-react";
import { Panel, Stat } from "@/components/ui";
import { useCountUp } from "@/lib/motion";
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
  const shown = useCountUp(clamped);
  const color = scoreHex(clamped);

  // Tick marks every 10%
  const ticks = Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI * (1 - i / 10);
    return {
      x1: 110 + Math.cos(a) * 100,
      y1: 120 - Math.sin(a) * 100,
      x2: 110 + Math.cos(a) * (i % 5 === 0 ? 92 : 95),
      y2: 120 - Math.sin(a) * (i % 5 === 0 ? 92 : 95),
      major: i % 5 === 0,
    };
  });

  return (
    <Panel title="Attention score" description="Live weighted focus estimate" icon={Gauge}>
      <div className="relative flex justify-center">
        <svg
          viewBox="0 0 220 132"
          className="relative w-full max-w-[260px]"
          role="img"
          aria-label={`Attention ${clamped.toFixed(1)} percent, ${stateLabel}`}
        >
          <defs>
            <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#5b4bf5" />
              <stop offset="60%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor={color} />
            </linearGradient>
          </defs>
          {ticks.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.major ? "rgba(30,36,64,0.35)" : "rgba(30,36,64,0.14)"}
              strokeWidth={t.major ? 2 : 1}
            />
          ))}
          <path
            d="M 24 120 A 86 86 0 0 1 196 120"
            fill="none"
            stroke="rgba(30,36,64,0.07)"
            strokeWidth={14}
            strokeLinecap="round"
          />
          <path
            d="M 24 120 A 86 86 0 0 1 196 120"
            fill="none"
            stroke="url(#gaugeGrad)"
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={ARC_LEN}
            strokeDashoffset={ARC_LEN * (1 - clamped / 100)}
           
            style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.22,1,0.36,1)" }}
          />
          <text
            x="110"
            y="98"
            textAnchor="middle"
            fill="#0f1430"
            style={{ fontSize: 34, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
          >
            {shown.toFixed(1)}%
          </text>
          <text x="110" y="120" textAnchor="middle" fill={color} style={{ fontSize: 12, fontWeight: 600 }}>
            {stateLabel}
          </text>
        </svg>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat size="sm" label="Gaze" value={gazePose ? gazePose.gaze_direction : "—"} />
        <Stat size="sm" label="Yaw" value={gazePose ? signed(gazePose.yaw) : "—"} />
        <Stat size="sm" label="Pitch" value={gazePose ? signed(gazePose.pitch) : "—"} />
        <Stat size="sm" label="EAR / MAR" value={gazePose ? `${gazePose.avg_ear} / ${gazePose.mar}` : "—"} />
      </div>
    </Panel>
  );
}
