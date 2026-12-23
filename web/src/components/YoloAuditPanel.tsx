"use client";

import React from "react";
import { Boxes } from "lucide-react";
import { Alert, EmptyState, Panel, Stat } from "@/components/ui";
import type { AttentionTelemetry } from "@/types/attention";

const CATEGORY_STYLES: Record<string, string> = {
  distractor: "border-rose-500/30 text-rose-600",
  person: "border-accent/30 text-accent",
  context: "border-ink-600 text-ink-300",
};

export function YoloAuditPanel({ data }: { data: AttentionTelemetry | null }) {
  const yolo = data?.yolo_scene;

  if (!yolo) {
    return (
      <Panel title="Workspace objects (YOLOv8)" icon={Boxes} gradient="cyan">
        <EmptyState icon={Boxes}>
          Turn on YOLOv8 objects and analyze a photo or live stream to list the objects in view.
        </EmptyState>
      </Panel>
    );
  }

  return (
    <Panel title="Workspace objects (YOLOv8)" icon={Boxes} gradient="cyan">
      <div className="mb-4">
        {yolo.phone_detected ? (
          <Alert kind="error">A phone is visible in the frame.</Alert>
        ) : yolo.multi_person_present ? (
          <Alert kind="warn">
            {yolo.people_count} people are in the frame. Others in the background can distract.
          </Alert>
        ) : (
          <Alert kind="ok">No distracting objects found.</Alert>
        )}
      </div>

      <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Stat label="People in frame" value={yolo.people_count} />
        <Stat
          label="Distractors"
          value={yolo.distractor_labels.length > 0 ? yolo.distractor_labels.join(", ") : "None"}
        />
        <Stat
          label="Score penalty"
          value={`−${yolo.distraction_penalty} pts`}
          valueClass={yolo.distraction_penalty > 0 ? "text-rose-600" : "text-ink-100"}
        />
      </div>

      <div className="overflow-x-auto">
        <table className="data-table min-w-[520px]">
          <thead>
            <tr>
              <th>Object</th>
              <th>Category</th>
              <th className="text-right">Confidence</th>
              <th className="text-right">Box (x1, y1, x2, y2)</th>
            </tr>
          </thead>
          <tbody>
            {yolo.objects.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-ink-400">
                  No objects detected in this frame.
                </td>
              </tr>
            ) : (
              yolo.objects.map((obj, idx) => (
                <tr key={`${obj.label}-${idx}`}>
                  <td className="font-medium text-ink-100">{obj.label}</td>
                  <td>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs ${
                        CATEGORY_STYLES[obj.category] ?? CATEGORY_STYLES.context
                      }`}
                    >
                      {obj.category}
                    </span>
                  </td>
                  <td className="text-right tabular-nums">{(obj.confidence * 100).toFixed(1)}%</td>
                  <td className="text-right font-mono text-xs text-ink-400">
                    {obj.bbox.join(", ")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
