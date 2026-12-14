"use client";

import React from "react";
import { SignalBars } from "@/components/SignalBars";
import type { AttentionTelemetry } from "@/types/attention";

export function GradCamPanel({ data }: { data: AttentionTelemetry | null }) {
  if (!data || !data.face_detected) {
    return (
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-8 text-center text-sm text-slate-400">
        Analyze a valid user photo to inspect **TensorFlow MobileNetV2 Grad-CAM** and **MediaPipe Landmark Saliency** heatmaps side by side.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* TensorFlow Grad-CAM */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4">
        <div className="mb-3 text-sm font-bold text-slate-100">
          TensorFlow MobileNetV2 — True Grad-CAM
        </div>
        <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          {data.gradcam_image ? (
            <img
              src={data.gradcam_image}
              alt="TensorFlow Grad-CAM"
              className="block h-auto w-full object-contain"
            />
          ) : (
            <div className="p-6 text-center text-xs text-slate-400">
              Enable TensorFlow Grad-CAM in the sidebar and run Photo Analysis to view neural activation maps.
            </div>
          )}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
            <div className="text-[11px] text-slate-400">Deep Engagement</div>
            <div className="text-sm font-bold text-white">
              {data.tf_attention ? `${data.tf_attention.deep_engagement_score}%` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
            <div className="text-[11px] text-slate-400">Face Clarity</div>
            <div className="text-sm font-bold text-white">
              {data.tf_attention ? `${data.tf_attention.face_clarity_score}%` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
            <div className="text-[11px] text-slate-400">Upper-Face Focus</div>
            <div className="text-sm font-bold text-white">
              {data.tf_attention
                ? `${Math.round(data.tf_attention.upper_face_focus_ratio * 100)}%`
                : "—"}
            </div>
          </div>
        </div>
        {data.tf_attention && (
          <p className="mt-2.5 text-xs text-slate-400">{data.tf_attention.summary_note}</p>
        )}
      </div>

      {/* Landmark Saliency */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4">
        <div className="mb-3 text-sm font-bold text-slate-100">
          MediaPipe Landmark Attention Saliency
        </div>
        <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          {data.saliency_image ? (
            <img
              src={data.saliency_image}
              alt="Landmark Saliency"
              className="block h-auto w-full object-contain"
            />
          ) : (
            <div className="p-6 text-center text-xs text-slate-400">
              Run Photo Analysis to view landmark region saliency.
            </div>
          )}
        </div>
        <div className="mt-3">
          <SignalBars
            title="Facial Region Attention Share"
            data={data.expression?.region_attention_share}
            gradientClass="from-purple-400 to-pink-500"
          />
        </div>
      </div>
    </div>
  );
}
