"use client";

import React from "react";
import type { AttentionTelemetry } from "@/types/attention";

function getScoreColorClass(score: number, detected: boolean): string {
  if (!detected) return "text-slate-400";
  if (score >= 75) return "text-emerald-400";
  if (score >= 50) return "text-yellow-400";
  if (score >= 30) return "text-orange-400";
  return "text-rose-400";
}

export function KpiStrip({ data }: { data: AttentionTelemetry | null }) {
  const score = data?.attention_score ?? 0;
  const detected = data?.face_detected ?? false;

  const cards = [
    {
      label: "Attention Score",
      value: data ? (detected ? `${score.toFixed(1)}%` : "No Face") : "—",
      valueClass: data ? getScoreColorClass(score, detected) : "text-slate-300",
      sub: data?.state_label ?? "Waiting for user input",
    },
    {
      label: "Focus Persona",
      value: data?.focus_persona ?? "—",
      valueClass: "text-sky-300",
      sub: data ? `Stability: ${data.stability_score.toFixed(0)}%` : "Stability: —",
    },
    {
      label: "Fatigue Index",
      value: data ? `${data.fatigue_index.toFixed(1)}%` : "—",
      valueClass:
        data && data.fatigue_index >= 65
          ? "text-rose-400"
          : data && data.fatigue_index >= 40
          ? "text-amber-300"
          : "text-slate-100",
      sub: `Blinks: ${data?.blink_count ?? 0}`,
    },
    {
      label: "Posture & Quality",
      value: data?.posture_distance ?? "—",
      valueClass: "text-slate-100",
      sub: data?.quality
        ? `${data.quality.quality_label} · Sharpness ${data.quality.sharpness_score}%`
        : "Clarity / Light: —",
    },
    {
      label: "TF Deep & YOLO",
      value: data?.tf_attention
        ? `${data.tf_attention.deep_engagement_score.toFixed(1)}%`
        : data
        ? "TF Off"
        : "—",
      valueClass: "text-indigo-300",
      sub: data?.yolo_scene
        ? data.yolo_scene.phone_detected
          ? "⚠️ Phone Detected"
          : `${data.yolo_scene.people_count} person(s) · Clean`
        : "Workspace: —",
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-3.5 shadow-sm transition hover:border-slate-700"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {card.label}
          </div>
          <div className={`mt-1 truncate text-xl font-bold ${card.valueClass}`}>{card.value}</div>
          <div className="mt-0.5 truncate text-xs text-slate-400">{card.sub}</div>
        </div>
      ))}
    </section>
  );
}
