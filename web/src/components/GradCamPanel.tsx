"use client";

import React from "react";
import { Flame } from "lucide-react";
import { SignalBars } from "@/components/SignalBars";
import { EmptyState, Panel, Stat } from "@/components/ui";
import type { AttentionTelemetry } from "@/types/attention";

function ImageFrame({ src, alt, empty }: { src?: string | null; alt: string; empty: string }) {
  return (
    <div className="flex min-h-[200px] items-center justify-center overflow-hidden rounded-md border border-ink-800 bg-ink-950 sm:min-h-[260px]">
      {src ? (
        <img src={src} alt={alt} className="block h-auto w-full object-contain" />
      ) : (
        <EmptyState>{empty}</EmptyState>
      )}
    </div>
  );
}

export function GradCamPanel({ data }: { data: AttentionTelemetry | null }) {
  if (!data || !data.face_detected) {
    return (
      <Panel title="Grad-CAM & landmark saliency" icon={Flame} gradient="amber">
        <EmptyState icon={Flame}>
          Analyze a photo with a visible face to compare the TensorFlow Grad-CAM map with the
          MediaPipe landmark saliency map.
        </EmptyState>
      </Panel>
    );
  }

  const tf = data.tf_attention;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Panel title="Grad-CAM" description="TensorFlow MobileNetV2 activation map" icon={Flame} gradient="amber">
        <ImageFrame
          src={data.gradcam_image}
          alt="TensorFlow Grad-CAM heatmap"
          empty="Turn on Grad-CAM in the analysis settings and run the analysis again."
        />
        <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
          <Stat
            size="sm"
            label="Deep engagement"
            value={tf ? `${tf.deep_engagement_score}%` : "—"}
          />
          <Stat size="sm" label="Face clarity" value={tf ? `${tf.face_clarity_score}%` : "—"} />
          <Stat
            size="sm"
            label="Upper-face focus"
            value={tf ? `${Math.round(tf.upper_face_focus_ratio * 100)}%` : "—"}
          />
        </div>
        {tf?.summary_note && <p className="mt-3 text-sm text-ink-400">{tf.summary_note}</p>}
      </Panel>

      <Panel title="Landmark saliency" description="MediaPipe face mesh regions" icon={Flame} gradient="pink">
        <ImageFrame
          src={data.saliency_image}
          alt="Landmark saliency heatmap"
          empty="Run a photo analysis to see landmark saliency."
        />
        <div className="mt-4">
          <div className="label mb-3">Attention share by face region</div>
          <SignalBars data={data.expression?.region_attention_share} barClass="bg-violet-400" />
        </div>
      </Panel>
    </div>
  );
}
