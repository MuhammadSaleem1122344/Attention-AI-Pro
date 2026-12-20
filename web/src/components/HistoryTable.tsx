"use client";

import React from "react";
import { scoreTextClass } from "@/lib/score";
import type { HistoryRow } from "@/types/attention";

export function HistoryTable({
  rows,
  variant = "full",
  emptyText,
}: {
  rows: HistoryRow[];
  variant?: "full" | "photo";
  emptyText: string;
}) {
  const full = variant === "full";
  const colCount = full ? 9 : 7;

  return (
    <div className="overflow-x-auto">
      <table className={`data-table ${full ? "min-w-[760px]" : "min-w-[600px]"}`}>
        <thead>
          <tr>
            <th>#</th>
            {full && <th>Mode</th>}
            <th>{full ? "Source" : "File"}</th>
            <th className="text-right">Score</th>
            <th>State</th>
            <th>Persona</th>
            <th className="text-right">Fatigue</th>
            {full && <th>Gaze</th>}
            <th className="text-right">Latency</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={colCount} className="py-6 text-center text-ink-400">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.idx}>
                <td className="tabular-nums text-ink-500">{row.idx}</td>
                {full && <td className="capitalize text-ink-300">{row.mode}</td>}
                <td className="max-w-[200px] truncate text-ink-300" title={row.source}>
                  {row.source}
                </td>
                <td className={`text-right font-medium tabular-nums ${scoreTextClass(row.score)}`}>
                  {row.score.toFixed(1)}%
                </td>
                <td>{row.state}</td>
                <td className="text-ink-300">{row.persona}</td>
                <td className="text-right tabular-nums text-ink-300">{row.fatigue.toFixed(1)}%</td>
                {full && <td className="text-ink-300">{row.gaze}</td>}
                <td className="text-right tabular-nums text-ink-400">{row.latency_ms} ms</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
