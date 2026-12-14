"use client";

import React from "react";
import { Download, RotateCcw } from "lucide-react";
import { GradCamPanel } from "@/components/GradCamPanel";
import { TimelineReportsPanel } from "@/components/TimelineReportsPanel";
import { YoloAuditPanel } from "@/components/YoloAuditPanel";
import { useStudio } from "@/context/StudioContext";

export default function AnalyticsPage() {
  const {
    backendUrl,
    latestTelemetry,
    photoTelemetry,
    summary,
    timeline,
    history,
    resetSession,
  } = useStudio();

  const cleanBase = backendUrl.replace(/\/+$/, "");

  return (
    <div className="flex flex-col gap-5">
      <div className="card-3d flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">
            Deep Analytics, Grad-CAM, YOLO Audit &amp; Reports
          </h1>
          <p className="mt-0.5 text-xs text-slate-300">
            Inspect neural saliency maps, workspace distraction objects, live Attention vs. Fatigue trends, and download session reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${cleanBase}/api/report/json`}
            download="attention_report.json"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400"
          >
            <Download className="h-3.5 w-3.5" />
            Download JSON
          </a>
          <a
            href={`${cleanBase}/api/report/csv`}
            download="attention_report.csv"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </a>
          <button
            type="button"
            onClick={resetSession}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Session
          </button>
        </div>
      </div>

      <GradCamPanel data={photoTelemetry || latestTelemetry} />
      <YoloAuditPanel data={latestTelemetry} />
      <TimelineReportsPanel timeline={timeline} summary={summary} history={history} />
    </div>
  );
}
