"use client";

import React from "react";
import { BarChart3, Download, RotateCcw } from "lucide-react";
import { AiInsightsPanel } from "@/components/AiInsightsPanel";
import { GradCamPanel } from "@/components/GradCamPanel";
import { TimelineReportsPanel } from "@/components/TimelineReportsPanel";
import { PageHeader } from "@/components/ui";
import { YoloAuditPanel } from "@/components/YoloAuditPanel";
import { useStudio } from "@/context/StudioContext";
import { apiUrl } from "@/lib/backend";

export default function AnalyticsPage() {
  const { backendUrl, latestTelemetry, photoTelemetry, summary, timeline, history, resetSession } = useStudio();
  const cleanBase = backendUrl.replace(/\/+$/, "");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Reports"
        title="Reports &"
        highlight="AI improvement plan"
        icon={BarChart3}
        description="Your focus grade, what to improve and how, attention vs. fatigue trends, Grad-CAM and YOLO audits. Downloads include the AI plan."
        actions={
          <>
            <a href={apiUrl(cleanBase, "/api/report/json")} download="attention_report.json" className="btn btn-primary btn-sm">
              <Download className="h-3.5 w-3.5" /> Full report (JSON + AI plan)
            </a>
            <a href={apiUrl(cleanBase, "/api/report/csv")} download="attention_report.csv" className="btn btn-secondary btn-sm">
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
            <button type="button" onClick={resetSession} className="btn btn-danger btn-sm">
              <RotateCcw className="h-3.5 w-3.5" /> Reset session
            </button>
          </>
        }
      />

      <AiInsightsPanel />
      <TimelineReportsPanel timeline={timeline} summary={summary} history={history} />
      <GradCamPanel data={photoTelemetry || latestTelemetry} />
      <YoloAuditPanel data={latestTelemetry} />
    </div>
  );
}
