"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Download,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { EngineControlsPanel } from "@/components/EngineControlsPanel";
import { GradCamPanel } from "@/components/GradCamPanel";
import { HeadPose3DWidget } from "@/components/HeadPose3DWidget";
import { KpiStrip } from "@/components/KpiStrip";
import { RadialGauge } from "@/components/RadialGauge";
import { SignalBars } from "@/components/SignalBars";
import { SplitCompareSlider } from "@/components/SplitCompareSlider";
import { YoloAuditPanel } from "@/components/YoloAuditPanel";
import { useStudio } from "@/context/StudioContext";
import type { AttentionTelemetry } from "@/types/attention";

export default function PhotoSessionPage() {
  const {
    backendUrl,
    config,
    updateConfig,
    photoTelemetry,
    recordTelemetry,
    resetSession,
    history,
  } = useStudio();

  const [analyzing, setAnalyzing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [alertBanner, setAlertBanner] = useState<{
    message: string;
    kind: "error" | "warn";
  } | null>(null);

  const [snapOpen, setSnapOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const snapVideoRef = useRef<HTMLVideoElement | null>(null);
  const snapStreamRef = useRef<MediaStream | null>(null);

  const closeSnapshot = useCallback(() => {
    if (snapStreamRef.current) {
      snapStreamRef.current.getTracks().forEach((t) => t.stop());
      snapStreamRef.current = null;
    }
    setSnapOpen(false);
  }, []);

  useEffect(() => {
    return () => closeSnapshot();
  }, [closeSnapshot]);

  const analyzeUserPhoto = async (file: File) => {
    setAlertBanner(null);
    setAnalyzing(true);
    try {
      const clean = backendUrl.replace(/\/+$/, "");
      const form = new FormData();
      form.append("file", file);
      form.append("use_yolo", String(config.use_yolo));
      form.append("use_tf", String(config.use_tf));
      form.append("use_clahe", String(config.use_clahe));
      form.append("show_heatmap", String(config.show_heatmap));
      form.append("heatmap_mode", config.heatmap_mode);
      form.append("heatmap_alpha", String(config.heatmap_alpha));
      form.append("show_yolo_boxes", String(config.show_yolo_boxes));
      form.append("show_landmarks", String(config.show_landmarks));
      form.append("show_gaze", String(config.show_gaze));
      form.append("show_pose", String(config.show_pose));
      form.append("show_bbox", String(config.show_bbox));
      form.append("show_hud", String(config.show_hud));

      const resp = await fetch(`${clean}/api/analyze/photo`, {
        method: "POST",
        body: form,
      });
      const data = await resp.json();

      if (!resp.ok || data.allowed === false) {
        setAlertBanner({
          kind: "error",
          message:
            data.error ||
            data.detail ||
            "Only user face pictures are allowed. Non-user images are strictly rejected.",
        });
        return;
      }

      const typed = data as AttentionTelemetry;
      recordTelemetry(typed);

      if (typed.drowsy_alert || typed.yolo_scene?.phone_detected) {
        setAlertBanner({
          kind: "warn",
          message: typed.yolo_scene?.phone_detected
            ? "Phone Distraction Detected in user photo!"
            : "Visual Fatigue / Closed Eyes Detected in user photo!",
        });
      }
    } catch (err) {
      setAlertBanner({
        kind: "error",
        message: `Backend request failed (${backendUrl}): ${(err as Error).message}`,
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const openSnapshotCamera = async () => {
    setAlertBanner(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      snapStreamRef.current = stream;
      setSnapOpen(true);
      setTimeout(() => {
        if (snapVideoRef.current) snapVideoRef.current.srcObject = stream;
      }, 40);
    } catch (err) {
      setAlertBanner({
        kind: "error",
        message: `Camera permission error: ${(err as Error).message}`,
      });
    }
  };

  const captureSnapshot = () => {
    const vid = snapVideoRef.current;
    if (!vid) return;
    const canvas = document.createElement("canvas");
    canvas.width = vid.videoWidth || 640;
    canvas.height = vid.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        closeSnapshot();
        if (blob) {
          analyzeUserPhoto(new File([blob], "user_snapshot.jpg", { type: "image/jpeg" }));
        }
      },
      "image/jpeg",
      0.92
    );
  };

  const cleanBase = backendUrl.replace(/\/+$/, "");
  const photoHistory = history.filter((h) => h.mode === "photo");

  return (
    <div className="flex flex-col gap-5">
      {/* Page Title Bar */}
      <div className="card-3d flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">
            Complete User Photo Analysis Session
          </h1>
          <p className="mt-0.5 text-xs text-slate-300">
            Upload your portrait photo to run MediaPipe, YOLOv8, TensorFlow Grad-CAM, 3D head pose, and coaching in one complete view.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            User-Face Only Guard Active
          </span>
          <a
            href={`${cleanBase}/api/report/json`}
            download="photo_attention_report.json"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400"
          >
            <Download className="h-3.5 w-3.5" /> JSON
          </a>
          <a
            href={`${cleanBase}/api/report/csv`}
            download="photo_attention_report.csv"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <button
            type="button"
            onClick={resetSession}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Guard Rejection / Alert Banner */}
      {alertBanner && (
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold ${
            alertBanner.kind === "warn"
              ? "border-amber-500/45 bg-amber-500/15 text-amber-200"
              : "border-rose-500/50 bg-rose-500/15 text-rose-200"
          }`}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{alertBanner.message}</span>
        </div>
      )}

      {/* KPI Strip */}
      <KpiStrip data={photoTelemetry} />

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.08fr_1fr]">
        {/* Left Column: Uploader, Annotated Output, 3D Widget, Controls */}
        <div className="flex flex-col gap-4">
          <div className="card-3d rounded-2xl p-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files?.[0]) analyzeUserPhoto(e.dataTransfer.files[0]);
              }}
              className={`mb-3 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-5 text-center transition ${
                dragOver
                  ? "border-sky-400 bg-sky-500/10"
                  : "border-sky-500/35 bg-slate-950/60"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    analyzeUserPhoto(e.target.files[0]);
                    e.target.value = "";
                  }
                }}
              />
              <div className="text-sm font-bold text-white">
                Upload Your Face Picture (or Drag &amp; Drop)
              </div>
              <div className="text-xs text-slate-400">
                Strictly User-Face Only (JPG, PNG, WEBP) — non-user pictures are blocked automatically
              </div>
              <div className="mt-1.5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-sky-500/20 disabled:opacity-50"
                >
                  {analyzing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {analyzing ? "Analyzing User Photo..." : "Choose User Photo"}
                </button>
                <button
                  type="button"
                  onClick={openSnapshotCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400/50"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Capture Snapshot
                </button>
              </div>
            </div>

            {snapOpen && (
              <div className="mb-3 flex flex-col gap-2 rounded-xl border border-slate-700 bg-slate-950 p-3">
                <video
                  ref={snapVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full rounded-lg bg-black"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={captureSnapshot}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Capture &amp; Analyze
                  </button>
                  <button
                    type="button"
                    onClick={closeSnapshot}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="flex min-h-[340px] items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950/90 p-2">
              {photoTelemetry?.annotated_image ? (
                <SplitCompareSlider
                  originalSrc={photoTelemetry.original_image}
                  annotatedSrc={photoTelemetry.annotated_image}
                />
              ) : (
                <div className="p-8 text-center text-slate-400">
                  <div className="mb-2 text-3xl">👤</div>
                  <p className="text-sm font-medium text-slate-300">
                    Upload your face photo to start a complete Photo Session.
                  </p>
                </div>
              )}
            </div>
          </div>

          <EngineControlsPanel config={config} onChange={updateConfig} />
        </div>

        {/* Right Column: 3D Pose, Gauge, Signal Bars, Expressions, Reasons & Coaching */}
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <RadialGauge
              score={photoTelemetry?.attention_score ?? 0}
              stateLabel={photoTelemetry?.state_label ?? "Ready"}
              gazePose={photoTelemetry?.gaze_pose ?? null}
            />
            <HeadPose3DWidget
              gazePose={photoTelemetry?.gaze_pose ?? null}
              attentionScore={photoTelemetry?.attention_score ?? 0}
            />
          </div>

          <div className="card-3d rounded-2xl p-4">
            <SignalBars
              title="Multimodal Signal Contributions"
              data={photoTelemetry?.component_scores}
            />
          </div>

          <div className="card-3d rounded-2xl p-4">
            <SignalBars
              title={`Expression Profile${
                photoTelemetry?.expression ? ` (${photoTelemetry.expression.dominant})` : ""
              }`}
              data={photoTelemetry?.expression?.scores}
              gradientClass="from-teal-400 to-emerald-400"
            />

            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800 pt-3.5 sm:grid-cols-2">
              <div>
                <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-sky-400">
                  Diagnostic Reasons
                </h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                  {photoTelemetry?.reasons?.length ? (
                    photoTelemetry.reasons.map((r, i) => <li key={i}>{r}</li>)
                  ) : (
                    <li className="text-slate-500">Upload a user photo to inspect reasons.</li>
                  )}
                </ul>
              </div>
              <div>
                <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                  AI Coaching Tips
                </h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-sky-100">
                  {photoTelemetry?.coaching_tips?.length ? (
                    photoTelemetry.coaching_tips.map((t, i) => <li key={i}>{t}</li>)
                  ) : (
                    <li className="text-slate-500">Coaching tips appear after analysis.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Complete Photo Session Deep Dive: Grad-CAM + YOLO Audit + Session Log */}
      <GradCamPanel data={photoTelemetry} />
      <YoloAuditPanel data={photoTelemetry} />

      <div className="card-3d rounded-2xl p-4">
        <div className="mb-2 text-sm font-bold text-slate-100">
          Verified User Photo Session Log ({photoHistory.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Photo File</th>
                <th className="py-2 pr-3">Score</th>
                <th className="py-2 pr-3">State</th>
                <th className="py-2 pr-3">Persona</th>
                <th className="py-2 pr-3">Fatigue</th>
                <th className="py-2">Latency</th>
              </tr>
            </thead>
            <tbody>
              {photoHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-5 text-center text-slate-400">
                    No user photos analyzed in this session yet.
                  </td>
                </tr>
              ) : (
                photoHistory.map((row) => (
                  <tr key={row.idx} className="border-b border-slate-800/60">
                    <td className="py-2 pr-3 text-slate-400">{row.idx}</td>
                    <td className="py-2 pr-3 text-slate-200">{row.source}</td>
                    <td className="py-2 pr-3 font-bold text-sky-300">{row.score.toFixed(1)}%</td>
                    <td className="py-2 pr-3 text-slate-200">{row.state}</td>
                    <td className="py-2 pr-3 text-slate-300">{row.persona}</td>
                    <td className="py-2 pr-3 text-amber-300">{row.fatigue.toFixed(1)}%</td>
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
