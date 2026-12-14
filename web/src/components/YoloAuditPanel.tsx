"use client";

import React from "react";
import type { AttentionTelemetry } from "@/types/attention";

export function YoloAuditPanel({ data }: { data: AttentionTelemetry | null }) {
  const yolo = data?.yolo_scene;

  if (!yolo) {
    return (
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-6 text-center text-sm text-slate-400">
        Enable YOLOv8 Distraction Guard and analyze a photo or live stream to audit workspace objects.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4">
      <div className="mb-3 text-sm font-bold text-slate-100">
        YOLOv8 Workspace &amp; Distraction Audit
      </div>

      <div
        className={`mb-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
          yolo.phone_detected
            ? "border-rose-500/45 bg-rose-500/15 text-rose-200"
            : yolo.multi_person_present
            ? "border-amber-500/45 bg-amber-500/15 text-amber-200"
            : "border-emerald-500/40 bg-emerald-500/12 text-emerald-200"
        }`}
      >
        {yolo.phone_detected
          ? "⚠️ Active Phone Distraction Detected in workspace!"
          : yolo.multi_person_present
          ? `👥 ${yolo.people_count} people detected in frame (potential background distraction).`
          : "✅ Workspace clear — no active distractor objects detected."}
      </div>

      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
          <div className="text-[11px] text-slate-400">People in Frame</div>
          <div className="text-lg font-bold text-white">{yolo.people_count}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
          <div className="text-[11px] text-slate-400">Active Distractors</div>
          <div className="text-lg font-bold text-white">
            {yolo.distractor_labels.length > 0 ? yolo.distractor_labels.join(", ") : "None"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
          <div className="text-[11px] text-slate-400">Distraction Penalty</div>
          <div className="text-lg font-bold text-rose-300">-{yolo.distraction_penalty} pts</div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2 pr-3 font-semibold">Object</th>
              <th className="py-2 pr-3 font-semibold">Category</th>
              <th className="py-2 pr-3 font-semibold">Confidence</th>
              <th className="py-2 font-semibold">Bounding Box</th>
            </tr>
          </thead>
          <tbody>
            {yolo.objects.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-slate-400">
                  No tracked COCO workspace objects detected in this frame.
                </td>
              </tr>
            ) : (
              yolo.objects.map((obj, idx) => (
                <tr key={`${obj.label}-${idx}`} className="border-b border-slate-800/60">
                  <td className="py-2 pr-3 font-medium text-slate-100">{obj.label}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        obj.category === "distractor"
                          ? "bg-rose-500/20 text-rose-300"
                          : obj.category === "person"
                          ? "bg-sky-500/20 text-sky-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {obj.category}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-slate-200">{(obj.confidence * 100).toFixed(1)}%</td>
                  <td className="py-2 font-mono text-[11px] text-slate-400">
                    [{obj.bbox.join(", ")}]
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
