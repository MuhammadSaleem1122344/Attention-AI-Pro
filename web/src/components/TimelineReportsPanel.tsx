"use client";

import React, { useEffect, useRef } from "react";
import type { HistoryRow, SessionSummary } from "@/types/attention";

export interface TimelinePoint {
  attention: number;
  fatigue: number;
}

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 720;
    const height = 200;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(148,163,184,0.14)";
    ctx.lineWidth = 1;
    for (let yPct = 0; yPct <= 100; yPct += 25) {
      const y = height - 22 - (yPct / 100) * (height - 40);
      ctx.beginPath();
      ctx.moveTo(38, y);
      ctx.lineTo(width - 14, y);
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px sans-serif";
      ctx.fillText(`${yPct}%`, 4, y + 4);
    }

    if (timeline.length < 2) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "12px sans-serif";
      ctx.fillText("Analyze 2+ frames or user photos to plot Attention vs Fatigue...", 56, height / 2);
      return;
    }

    const slice = timeline.slice(-80);
    const plotW = width - 54;
    const plotH = height - 40;

    const drawSeries = (key: "attention" | "fatigue", color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      slice.forEach((pt, idx) => {
        const x = 40 + (idx / Math.max(1, slice.length - 1)) * plotW;
        const y = height - 22 - (Math.max(0, Math.min(100, pt[key])) / 100) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };

    drawSeries("attention", "#38bdf8");
    drawSeries("fatigue", "#f97316");

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(width - 196, 8, 10, 10);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText("Attention %", width - 180, 17);
    ctx.fillStyle = "#f97316";
    ctx.fillRect(width - 98, 8, 10, 10);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText("Fatigue %", width - 82, 17);
  }, [timeline]);

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4">
        <div className="mb-3 text-sm font-bold text-slate-100">
          Live Attention vs. Fatigue Telemetry Trend
        </div>
        <canvas
          ref={canvasRef}
          className="h-[200px] w-full rounded-xl border border-slate-800 bg-slate-950"
        />
      </div>

      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4">
        <div className="mb-3 text-sm font-bold text-slate-100">
          Session Summary &amp; Verified User Captures
        </div>
        <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <div className="text-[11px] text-slate-400">Frames / Photos</div>
            <div className="text-lg font-bold text-white">{summary?.total_frames ?? 0}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <div className="text-[11px] text-slate-400">Avg Attention</div>
            <div className="text-lg font-bold text-sky-300">
              {summary?.avg_attention_score ?? 0}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <div className="text-[11px] text-slate-400">Avg Fatigue</div>
            <div className="text-lg font-bold text-amber-300">
              {summary?.avg_fatigue_index ?? 0}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <div className="text-[11px] text-slate-400">Total Blinks</div>
            <div className="text-lg font-bold text-white">{summary?.total_blinks ?? 0}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <div className="text-[11px] text-slate-400">Phone Alerts</div>
            <div className="text-lg font-bold text-rose-300">{summary?.phone_alerts ?? 0}</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3 font-semibold">#</th>
                <th className="py-2 pr-3 font-semibold">Mode</th>
                <th className="py-2 pr-3 font-semibold">Source</th>
                <th className="py-2 pr-3 font-semibold">Score</th>
                <th className="py-2 pr-3 font-semibold">State</th>
                <th className="py-2 pr-3 font-semibold">Persona</th>
                <th className="py-2 pr-3 font-semibold">Fatigue</th>
                <th className="py-2 pr-3 font-semibold">Gaze</th>
                <th className="py-2 font-semibold">Latency</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-400">
                    No verified user analyses logged yet.
                  </td>
                </tr>
              ) : (
                history.map((row) => (
                  <tr key={row.idx} className="border-b border-slate-800/60">
                    <td className="py-2 pr-3 text-slate-400">{row.idx}</td>
                    <td className="py-2 pr-3 text-slate-300">{row.mode}</td>
                    <td className="py-2 pr-3 text-slate-300">{row.source}</td>
                    <td className="py-2 pr-3 font-bold text-sky-300">{row.score.toFixed(1)}%</td>
                    <td className="py-2 pr-3 text-slate-200">{row.state}</td>
                    <td className="py-2 pr-3 text-slate-300">{row.persona}</td>
                    <td className="py-2 pr-3 text-amber-300">{row.fatigue.toFixed(1)}%</td>
                    <td className="py-2 pr-3 text-slate-200">{row.gaze}</td>
                    <td className="py-2 text-slate-400">{row.latency_ms} ms</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
