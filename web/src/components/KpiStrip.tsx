"use client";

import React from "react";
import { Activity, Brain, Eye, Gauge, ScanFace } from "lucide-react";
import { IconTile, type GradientName } from "@/components/ui";
import { useCountUp } from "@/lib/motion";
import { scoreHex } from "@/lib/score";
import type { AttentionTelemetry } from "@/types/attention";

function KpiCard({
  label,
  icon,
  gradient,
  value,
  suffix = "",
  text,
  sub,
  subClass,
  bar,
  barColor,
  delay,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: GradientName;
  value?: number | null;
  suffix?: string;
  text?: string;
  sub: string;
  subClass?: string;
  bar?: number | null;
  barColor?: string;
  delay: number;
}) {
  const animated = useCountUp(value ?? 0);
  return (
    <div
      className="panel group min-w-0 animate-fade-up overflow-hidden px-4 py-4 hover:-translate-y-0.5 last:col-span-2 sm:last:col-span-1"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-ink-400">{label}</div>
          <div className="mt-1.5 truncate text-2xl font-bold tabular-nums text-ink-50">
            {value != null ? `${animated.toFixed(1)}${suffix}` : text ?? "—"}
          </div>
        </div>
        <IconTile icon={icon} gradient={gradient} size="sm" className="transition-transform duration-300 group-hover:scale-110" />
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-800">
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out"
          style={{
            width: `${Math.max(0, Math.min(100, bar ?? 0))}%`,
            background: barColor ?? "linear-gradient(90deg,#5b4bf5,#0ea5e9)",
            boxShadow: bar ? `0 0 10px ${barColor ?? "#5b4bf5"}` : undefined,
          }}
        />
      </div>
      <div className={`mt-2 truncate text-xs ${subClass ?? "text-ink-500"}`}>{sub}</div>
    </div>
  );
}

export function KpiStrip({ data }: { data: AttentionTelemetry | null }) {
  const detected = data?.face_detected ?? false;
  const score = data?.attention_score ?? 0;
  const fatigue = data?.fatigue_index ?? 0;

  return (
    <section aria-label="Latest reading" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      <KpiCard
        label="Attention"
        icon={Gauge}
        gradient="aurora"
        value={data && detected ? score : null}
        suffix="%"
        text={data ? "No face" : "—"}
        bar={detected ? score : 0}
        barColor={detected ? scoreHex(score) : undefined}
        sub={data?.state_label ?? "Waiting for input"}
        delay={0}
      />
      <KpiCard
        label="Focus persona"
        icon={Brain}
        gradient="violet"
        text={data?.focus_persona ?? "—"}
        bar={data?.stability_score ?? 0}
        sub={data ? `Stability ${data.stability_score.toFixed(0)}%` : "Stability —"}
        delay={60}
      />
      <KpiCard
        label="Fatigue"
        icon={Eye}
        gradient="amber"
        value={data ? fatigue : null}
        suffix="%"
        bar={fatigue}
        barColor={fatigue >= 65 ? "#f43f5e" : fatigue >= 40 ? "#f59e0b" : "#10b981"}
        sub={`${data?.blink_count ?? 0} blinks`}
        subClass={fatigue >= 65 ? "text-rose-600" : undefined}
        delay={120}
      />
      <KpiCard
        label="Posture & image"
        icon={ScanFace}
        gradient="cyan"
        text={data?.posture_distance ?? "—"}
        bar={data?.quality?.sharpness_score ?? 0}
        sub={
          data?.quality
            ? `${data.quality.quality_label} · sharpness ${data.quality.sharpness_score}%`
            : "Image quality —"
        }
        delay={180}
      />
      <KpiCard
        label="Deep engagement"
        icon={Activity}
        gradient="pink"
        value={data?.tf_attention ? data.tf_attention.deep_engagement_score : null}
        suffix="%"
        text={data ? "Off" : "—"}
        bar={data?.tf_attention?.deep_engagement_score ?? 0}
        sub={
          data?.yolo_scene
            ? data.yolo_scene.phone_detected
              ? "Phone detected"
              : `${data.yolo_scene.people_count} person(s), no distractions`
            : "Workspace —"
        }
        subClass={data?.yolo_scene?.phone_detected ? "text-rose-600" : undefined}
        delay={240}
      />
    </section>
  );
}
