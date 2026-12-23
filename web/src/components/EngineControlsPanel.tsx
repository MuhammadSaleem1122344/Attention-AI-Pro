"use client";

import React from "react";
import { SlidersHorizontal } from "lucide-react";
import { Panel, Switch } from "@/components/ui";
import type { StudioConfig } from "@/types/attention";

function Group({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="label mb-2">{legend}</legend>
      {children}
    </fieldset>
  );
}

export function EngineControlsPanel({
  config,
  onChange,
  showInterval = false,
  description,
}: {
  config: StudioConfig;
  onChange: (patch: Partial<StudioConfig>) => void;
  showInterval?: boolean;
  description?: string;
}) {
  return (
    <Panel title="Analysis settings" description={description} icon={SlidersHorizontal} gradient="cyan">
      <form className="flex flex-col gap-5" onSubmit={(e) => e.preventDefault()}>
        <Group legend="Engines">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Switch
              label="YOLOv8 objects"
              checked={config.use_yolo}
              onChange={(v) => onChange({ use_yolo: v })}
            />
            <Switch
              label="Grad-CAM"
              checked={config.use_tf}
              onChange={(v) => onChange({ use_tf: v })}
            />
            <Switch
              label="CLAHE lighting"
              checked={config.use_clahe}
              onChange={(v) => onChange({ use_clahe: v })}
            />
          </div>
        </Group>

        <Group legend="Overlays on the image">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Switch
              label="Heatmap"
              checked={config.show_heatmap}
              onChange={(v) => onChange({ show_heatmap: v })}
            />
            <Switch
              label="Object boxes"
              checked={config.show_yolo_boxes}
              onChange={(v) => onChange({ show_yolo_boxes: v })}
            />
            <Switch
              label="Face landmarks & iris"
              checked={config.show_landmarks}
              onChange={(v) => onChange({ show_landmarks: v })}
            />
            <Switch
              label="Gaze arrow"
              checked={config.show_gaze}
              onChange={(v) => onChange({ show_gaze: v })}
            />
            <Switch
              label="Head pose axes"
              checked={config.show_pose}
              onChange={(v) => onChange({ show_pose: v })}
            />
            <Switch
              label="Face box"
              checked={config.show_bbox}
              onChange={(v) => onChange({ show_bbox: v })}
            />
            <Switch
              label="Score HUD"
              checked={config.show_hud}
              onChange={(v) => onChange({ show_hud: v })}
            />
          </div>
        </Group>

        <Group legend="Heatmap">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm text-ink-300">Source</span>
              <select
                value={config.heatmap_mode}
                onChange={(e) =>
                  onChange({ heatmap_mode: e.target.value as StudioConfig["heatmap_mode"] })
                }
                className="field"
              >
                <option value="hybrid">Hybrid (Grad-CAM + landmarks)</option>
                <option value="gradcam">Grad-CAM only</option>
                <option value="saliency">Landmark saliency only</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="flex justify-between text-sm text-ink-300">
                Opacity
                <span className="tabular-nums text-ink-100">
                  {Math.round(config.heatmap_alpha * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0.15}
                max={0.75}
                step={0.05}
                value={config.heatmap_alpha}
                onChange={(e) => onChange({ heatmap_alpha: Number(e.target.value) })}
                className="h-9 w-full"
              />
            </label>
          </div>
        </Group>

        {showInterval && (
          <Group legend="Stream">
            <label className="flex flex-col gap-1.5">
              <span className="flex justify-between gap-3 text-sm text-ink-300">
                Run YOLO / Grad-CAM every
                <span className="shrink-0 tabular-nums text-ink-100">
                  {config.heavy_interval} {config.heavy_interval === 1 ? "frame" : "frames"}
                </span>
              </span>
              <input
                type="range"
                min={1}
                max={10}
                value={config.heavy_interval}
                onChange={(e) => onChange({ heavy_interval: Number(e.target.value) })}
                className="h-9 w-full"
              />
            </label>
          </Group>
        )}

        <Group legend="Alerts">
          <Switch
            label="Beep on phone or drowsiness"
            checked={config.audio_alert}
            onChange={(v) => onChange({ audio_alert: v })}
          />
        </Group>
      </form>
    </Panel>
  );
}
