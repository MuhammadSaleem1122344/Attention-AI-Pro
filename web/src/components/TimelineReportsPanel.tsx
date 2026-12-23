"use client";

import React, { useEffect, useRef, useState } from "react";
import { HistoryTable } from "@/components/HistoryTable";
import { Activity, ClipboardList } from "lucide-react";
import { Panel, Stat } from "@/components/ui";
import type { HistoryRow, SessionSummary } from "@/types/attention";

export interface TimelinePoint {
  attention: number;
  fatigue: number;
}

const CHART_HEIGHT = 220;
const SERIES = [
  { key: "attention" as const, label: "Attention", color: "#5b4bf5" },
  { key: "fatigue" as const, label: "Fatigue", color: "#f97316" },
];

export function TimelineReportsPanel({
  timeline,
  summary,
  history,
}: {
  timeline: TimelinePoint[];
  summary: SessionSummary | null;
  history: HistoryRow[];
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(0);

  // Redraw when the container is resized (rotation, window resize, sidebar, etc.)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver((entries) => {
      setWidth(Math.round(entries[0].contentRect.width));
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const height = CHART_HEIGHT;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const left = 36;
    const right = 8;
    const top = 10;
    const bottom = 14;
    const plotW = width - left - right;
    const plotH = height - top - bottom;
    const yFor = (v: number) => top + plotH - (Math.max(0, Math.min(100, v)) / 100) * plotH;

    ctx.font = "11px ui-monospace, SFMono-Regular, monospace";
    ctx.textBaseline = "middle";
    for (let pct = 0; pct <= 100; pct += 25) {
      const y = yFor(pct);
      ctx.strokeStyle = pct === 0 ? "rgba(30,36,64,0.18)" : "rgba(30,36,64,0.07)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, Math.round(y) + 0.5);
      ctx.lineTo(width - right, Math.round(y) + 0.5);
      ctx.stroke();
      ctx.fillStyle = "#8a93aa";
      ctx.textAlign = "right";
      ctx.fillText(`${pct}`, left - 8, y);
    }

    if (timeline.length < 2) {
      ctx.fillStyle = "#8a93aa";
      ctx.font = "13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Analyze at least two frames to see the trend.", left + plotW / 2, top + plotH / 2);
      return;
    }

    const slice = timeline.slice(-80);
    const xFor = (i: number) => left + (i / Math.max(1, slice.length - 1)) * plotW;

    for (const s of SERIES) {
      // Soft gradient area under each line
      const grad = ctx.createLinearGradient(0, top, 0, top + plotH);
      grad.addColorStop(0, s.color + "55");
      grad.addColorStop(1, s.color + "00");
      ctx.fillStyle = grad;
      ctx.beginPath();
      slice.forEach((pt, i) => {
        const x = xFor(i);
        const y = yFor(pt[s.key]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(xFor(slice.length - 1), top + plotH);
      ctx.lineTo(xFor(0), top + plotH);
      ctx.closePath();
      ctx.fill();

      ctx.shadowColor = s.color;
      ctx.shadowBlur = 0;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      slice.forEach((pt, i) => {
        const x = xFor(i);
        const y = yFor(pt[s.key]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }, [timeline, width]);

  const latest = timeline[timeline.length - 1];

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Attention and fatigue over time"
        description="Last 80 analyzed frames, in percent"
        icon={Activity}
        actions={
          <div className="flex flex-wrap items-center gap-4 text-xs text-ink-300">
            {SERIES.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
                {s.label}
                {latest && (
                  <span className="tabular-nums text-ink-100">{latest[s.key].toFixed(0)}%</span>
                )}
              </span>
            ))}
          </div>
        }
      >
        <canvas
          ref={canvasRef}
          className="block w-full"
          style={{ height: CHART_HEIGHT }}
          role="img"
          aria-label="Line chart of attention and fatigue over the last analyzed frames"
        />
      </Panel>

      <Panel title="Session summary" icon={ClipboardList} gradient="violet">
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <Stat label="Frames / photos" value={summary?.total_frames ?? 0} />
          <Stat label="Avg. attention" value={`${summary?.avg_attention_score ?? 0}%`} />
          <Stat label="Avg. fatigue" value={`${summary?.avg_fatigue_index ?? 0}%`} />
          <Stat label="Blinks" value={summary?.total_blinks ?? 0} />
          <Stat
            label="Phone alerts"
            value={summary?.phone_alerts ?? 0}
            valueClass={summary?.phone_alerts ? "text-rose-600" : "text-ink-100"}
          />
        </div>

        <div className="label mb-2">Recent analyses</div>
        <HistoryTable rows={history} emptyText="Nothing analyzed in this session yet." />
      </Panel>
    </div>
  );
}
