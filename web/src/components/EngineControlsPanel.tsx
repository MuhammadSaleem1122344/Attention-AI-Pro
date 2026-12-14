"use client";

import React from "react";
import { Flame, Sliders, Volume2 } from "lucide-react";
import type { StudioConfig } from "@/types/attention";

function ToggleChip({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 cursor-pointer accent-sky-400"
      />
    </label>
  );
}

export function EngineControlsPanel({
  config,
  onChange,
  showInterval = false,
}: {
  config: StudioConfig;
  onChange: (patch: Partial<StudioConfig>) => void;
  showInterval?: boolean;
}) {
  return (
    <div className="card-3d rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-400">
          <Sliders className="h-3.5 w-3.5" />
          CV Engine &amp; Overlay Controls
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-amber-300">
          <Volume2 className="h-3.5 w-3.5" />
          Audio Alert
          <input
            type="checkbox"
            checked={config.audio_alert}
            onChange={(e) => onChange({ audio_alert: e.target.checked })}
            className="h-3.5 w-3.5 accent-amber-400"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <ToggleChip
          label="YOLOv8 Guard"
          checked={config.use_yolo}
          onChange={(v) => onChange({ use_yolo: v })}
        />
        <ToggleChip
          label="TF Grad-CAM"
          checked={config.use_tf}
          onChange={(v) => onChange({ use_tf: v })}
        />
        <ToggleChip
          label="CLAHE Fix"
          checked={config.use_clahe}
          onChange={(v) => onChange({ use_clahe: v })}
        />
        <ToggleChip
          label="Heatmap"
          checked={config.show_heatmap}
          onChange={(v) => onChange({ show_heatmap: v })}
        />
        <ToggleChip
          label="YOLO Boxes"
          checked={config.show_yolo_boxes}
          onChange={(v) => onChange({ show_yolo_boxes: v })}
        />
        <ToggleChip
          label="Landmarks"
          checked={config.show_landmarks}
          onChange={(v) => onChange({ show_landmarks: v })}
        />
        <ToggleChip
          label="Gaze Arrow"
          checked={config.show_gaze}
          onChange={(v) => onChange({ show_gaze: v })}
        />
        <ToggleChip
          label="3D Pose Axes"
          checked={config.show_pose}
          onChange={(v) => onChange({ show_pose: v })}
        />
        <ToggleChip
          label="Corner HUD"
          checked={config.show_hud}
          onChange={(v) => onChange({ show_hud: v })}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1 text-[11px] text-slate-400">
            <Flame className="h-3 w-3 text-sky-400" />
            Heatmap Source
          </span>
          <select
            value={config.heatmap_mode}
            onChange={(e) =>
              onChange({ heatmap_mode: e.target.value as StudioConfig["heatmap_mode"] })
            }
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
          >
            <option value="hybrid">Hybrid (TF + Landmarks)</option>
            <option value="gradcam">TensorFlow Grad-CAM</option>
            <option value="saliency">Landmark Saliency</option>
          </select>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-[11px] text-slate-400">
            <span>Heatmap Opacity</span>
            <strong className="text-slate-200">{config.heatmap_alpha.toFixed(2)}</strong>
          </div>
          <input
            type="range"
            min={0.15}
            max={0.75}
            step={0.05}
            value={config.heatmap_alpha}
            onChange={(e) => onChange({ heatmap_alpha: Number(e.target.value) })}
            className="w-full accent-sky-400"
          />
        </div>
      </div>

      {showInterval && (
        <div className="mt-2.5">
          <div className="mb-1 flex justify-between text-[11px] text-slate-400">
            <span>YOLO/TensorFlow Refresh Interval</span>
            <strong className="text-slate-200">{config.heavy_interval} frames</strong>
          </div>
          <input
            type="range"
            min={1}
            max={10}
            value={config.heavy_interval}
            onChange={(e) => onChange({ heavy_interval: Number(e.target.value) })}
            className="w-full accent-sky-400"
          />
        </div>
      )}
    </div>
  );
}
