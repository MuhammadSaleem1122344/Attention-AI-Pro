"use client";

import React from "react";
import {
  Activity,
  Camera,
  Download,
  Eye,
  Flame,
  Image as ImageIcon,
  RotateCcw,
  ScanFace,
  Server,
  ShieldAlert,
  Sliders,
  Volume2,
} from "lucide-react";
import type { StudioConfig } from "@/types/attention";

interface SidebarControlsProps {
  mode: "photo" | "ws";
  onModeChange: (mode: "photo" | "ws") => void;
  config: StudioConfig;
  onConfigChange: (patch: Partial<StudioConfig>) => void;
  backendUrl: string;
  onBackendUrlChange: (url: string) => void;
  backendConnected: boolean;
  onResetSession: () => void;
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-300 hover:text-white">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 cursor-pointer rounded border-slate-600 accent-sky-400"
      />
    </label>
  );
}

export function SidebarControls({
  mode,
  onModeChange,
  config,
  onConfigChange,
  backendUrl,
  onBackendUrlChange,
  backendConnected,
  onResetSession,
}: SidebarControlsProps) {
  const cleanBase = backendUrl.replace(/\/+$/, "");

  return (
    <aside className="flex w-full flex-col gap-3.5 border-b border-slate-800/80 bg-slate-950/95 p-4 lg:sticky lg:top-0 lg:h-screen lg:w-76 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
      {/* Brand */}
      <div className="flex items-center gap-3 border-b border-slate-800/80 pb-3.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-lg shadow-sky-500/20">
          <ScanFace className="h-5 w-5" />
        </div>
        <div>
          <div className="text-sm font-bold tracking-tight text-white">AttentionAI Pro</div>
          <div className="text-[11px] text-slate-400">Next.js CV Engagement Studio</div>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
          <Activity className="h-3.5 w-3.5" />
          Input Mode
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onModeChange("photo")}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
              mode === "photo"
                ? "border-sky-400/70 bg-gradient-to-r from-sky-500/20 to-indigo-500/20 text-white"
                : "border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200"
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            User Photo
          </button>
          <button
            type="button"
            onClick={() => onModeChange("ws")}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
              mode === "ws"
                ? "border-sky-400/70 bg-gradient-to-r from-sky-500/20 to-indigo-500/20 text-white"
                : "border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            WebSocket
          </button>
        </div>
      </div>

      {/* AI Engines */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
          <Sliders className="h-3.5 w-3.5" />
          AI Engines
        </div>
        <ToggleRow
          label="YOLOv8 Distraction Guard"
          checked={config.use_yolo}
          onChange={(v) => onConfigChange({ use_yolo: v })}
        />
        <ToggleRow
          label="TensorFlow Grad-CAM"
          checked={config.use_tf}
          onChange={(v) => onConfigChange({ use_tf: v })}
        />
        <ToggleRow
          label="CLAHE Lighting Fix"
          checked={config.use_clahe}
          onChange={(v) => onConfigChange({ use_clahe: v })}
        />
        {mode === "ws" && (
          <div className="pt-1">
            <div className="mb-1 flex justify-between text-[11px] text-slate-400">
              <span>YOLO/TF Refresh Interval</span>
              <strong className="text-slate-200">{config.heavy_interval} frames</strong>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={config.heavy_interval}
              onChange={(e) => onConfigChange({ heavy_interval: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>
        )}
      </div>

      {/* Visual Overlays */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
          <Flame className="h-3.5 w-3.5" />
          Visual Overlays
        </div>
        <ToggleRow
          label="Attention Heatmap"
          checked={config.show_heatmap}
          onChange={(v) => onConfigChange({ show_heatmap: v })}
        />
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-400">Heatmap Source</span>
          <select
            value={config.heatmap_mode}
            onChange={(e) =>
              onConfigChange({
                heatmap_mode: e.target.value as StudioConfig["heatmap_mode"],
              })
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
            onChange={(e) => onConfigChange({ heatmap_alpha: Number(e.target.value) })}
            className="w-full accent-sky-400"
          />
        </div>
        <ToggleRow
          label="YOLO Object Boxes"
          checked={config.show_yolo_boxes}
          onChange={(v) => onConfigChange({ show_yolo_boxes: v })}
        />
        <ToggleRow
          label="Face Landmarks & Iris"
          checked={config.show_landmarks}
          onChange={(v) => onConfigChange({ show_landmarks: v })}
        />
        <ToggleRow
          label="Eye Gaze Arrow"
          checked={config.show_gaze}
          onChange={(v) => onConfigChange({ show_gaze: v })}
        />
        <ToggleRow
          label="3D Head Pose Axes"
          checked={config.show_pose}
          onChange={(v) => onConfigChange({ show_pose: v })}
        />
        <ToggleRow
          label="Face Corner Box"
          checked={config.show_bbox}
          onChange={(v) => onConfigChange({ show_bbox: v })}
        />
        <ToggleRow
          label="Top Telemetry HUD"
          checked={config.show_hud}
          onChange={(v) => onConfigChange({ show_hud: v })}
        />
      </div>

      {/* Backend Endpoint & Alerts */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
            <Server className="h-3.5 w-3.5" />
            Backend API
          </div>
          <span
            className={`text-[10px] font-semibold ${
              backendConnected ? "text-emerald-400" : "text-amber-400"
            }`}
          >
            {backendConnected ? "● Online" : "○ Checking"}
          </span>
        </div>
        <input
          type="text"
          value={backendUrl}
          onChange={(e) => onBackendUrlChange(e.target.value)}
          placeholder="http://127.0.0.1:8000"
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400"
        />
        <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <Volume2 className="h-3.5 w-3.5 text-amber-400" />
            Audio Alert (Phone/Drowsy)
          </span>
          <input
            type="checkbox"
            checked={config.audio_alert}
            onChange={(e) => onConfigChange({ audio_alert: e.target.checked })}
            className="h-4 w-4 cursor-pointer rounded border-slate-600 accent-sky-400"
          />
        </label>
      </div>

      {/* Export & Reset */}
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <a
            href={`${cleanBase}/api/report/json`}
            download="attention_report.json"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-sky-400/50 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </a>
          <a
            href={`${cleanBase}/api/report/csv`}
            download="attention_report.csv"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-sky-400/50 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </a>
        </div>
        <button
          type="button"
          onClick={onResetSession}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Session Data
        </button>
      </div>
    </aside>
  );
}
