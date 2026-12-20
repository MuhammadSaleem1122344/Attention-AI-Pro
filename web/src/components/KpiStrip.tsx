"use client";

import React from "react";
import { scoreTextClass } from "@/lib/score";
import type { AttentionTelemetry } from "@/types/attention";

export function KpiStrip({ data }: { data: AttentionTelemetry | null }) {
  const score = data?.attention_score ?? 0;
  const detected = data?.face_detected ?? false;

  const cards = [
    {
      label: "Attention",
      value: data ? (detected ? `${score.toFixed(1)}%` : "No face") : "—",
      valueClass: data && detected ? scoreTextClass(score) : "text-ink-300",
      sub: data?.state_label ?? "Waiting for input",
    },
    {
      label: "Focus persona",
      value: data?.focus_persona ?? "—",
      valueClass: "text-ink-100",
      sub: data ? `Stability ${data.stability_score.toFixed(0)}%` : "Stability —",
    },
    {
      label: "Fatigue",
      value: data ? `${data.fatigue_index.toFixed(1)}%` : "—",
      valueClass:
        data && data.fatigue_index >= 65
          ? "text-rose-400"
          : data && data.fatigue_index >= 40
          ? "text-amber-300"
          : "text-ink-100",
      sub: `${data?.blink_count ?? 0} blinks`,
    },
    {
      label: "Posture & image",
      value: data?.posture_distance ?? "—",
      valueClass: "text-ink-100",
      sub: data?.quality
        ? `${data.quality.quality_label} · sharpness ${data.quality.sharpness_score}%`
        : "Image quality —",
    },
    {
      label: "Deep engagement",
      value: data?.tf_attention
        ? `${data.tf_attention.deep_engagement_score.toFixed(1)}%`
        : data
        ? "Off"
        : "—",
      valueClass: "text-ink-100",
      sub: data?.yolo_scene
        ? data.yolo_scene.phone_detected
          ? "Phone detected"
          : `${data.yolo_scene.people_count} person(s), no distractions`
        : "Workspace —",
      subClass: data?.yolo_scene?.phone_detected ? "text-rose-300" : undefined,
    },
  ];

  return (
    <section
      aria-label="Latest reading"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="panel min-w-0 px-4 py-3.5 last:col-span-2 sm:last:col-span-1"
        >
          <div className="truncate text-xs text-ink-400">{card.label}</div>
          <div
            className={`mt-1 truncate text-lg font-semibold tabular-nums sm:text-xl ${card.valueClass}`}
          >
            {card.value}
          </div>
          <div className={`mt-0.5 truncate text-xs ${card.subClass ?? "text-ink-500"}`}>
            {card.sub}
          </div>
        </div>
      ))}
    </section>
  );
}
