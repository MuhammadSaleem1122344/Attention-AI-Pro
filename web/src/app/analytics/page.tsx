"use client";

import React from "react";
import { Download, RotateCcw } from "lucide-react";
import { AiInsightsPanel } from "@/components/AiInsightsPanel";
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
            Reports &amp; <span className="text-gradient">AI Improvement Plan</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-300">
            Your focus grade, what to improve and how, attention vs. fatigue trends, Grad-CAM and YOLO audits. Downloads include the AI plan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${cleanBase}/api/report/json`}
            download="attention_report.json"
            className="btn btn-secondary btn-sm"
          >
            <Download className="h-3.5 w-3.5" />
            Full report (JSON + AI plan)
          </a>
          <a
            href={`${cleanBase}/api/report/csv`}
            download="attention_report.csv"
            className="btn btn-secondary btn-sm"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </a>
          <button
            type="button"
            onClick={resetSession}
            className="btn btn-danger btn-sm"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Session
          </button>
        </div>
      </div>

      <AiInsightsPanel />
      <TimelineReportsPanel timeline={timeline} summary={summary} history={history} />
      <GradCamPanel data={photoTelemetry || latestTelemetry} />
      <YoloAuditPanel data={latestTelemetry} />
    </div>
  );
}
