"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Camera,
  Download,
  History,
  ImageIcon,
  Lightbulb,
  Loader2,
  RotateCcw,
  ScanFace,
  Smile,
  Upload,
  X,
} from "lucide-react";
import { EngineControlsPanel } from "@/components/EngineControlsPanel";
import { GradCamPanel } from "@/components/GradCamPanel";
import { HeadPose3DWidget } from "@/components/HeadPose3DWidget";
import { HistoryTable } from "@/components/HistoryTable";
import { KpiStrip } from "@/components/KpiStrip";
import { RadialGauge } from "@/components/RadialGauge";
import { SignalBars } from "@/components/SignalBars";
import { SplitCompareSlider } from "@/components/SplitCompareSlider";
import { Alert, Badge, BulletList, IconTile, PageHeader, Panel } from "@/components/ui";
import { YoloAuditPanel } from "@/components/YoloAuditPanel";
import { useStudio } from "@/context/StudioContext";
import { apiUrl } from "@/lib/backend";
import { PrivacyNote, ShareWhatsApp, siteUrl } from "@/components/ShareWhatsApp";
import { canUseLiveCamera, describeCameraError, insecureCameraMessage, openCamera } from "@/lib/camera";
import type { AttentionTelemetry } from "@/types/attention";

type Banner = { message: string; kind: "error" | "warn" | "ok"; cameraFallback?: boolean } | null;

export default function PhotoSessionPage() {
  const { backendUrl, config, updateConfig, photoTelemetry, recordTelemetry, resetSession, history } =
    useStudio();

  const [analyzing, setAnalyzing] = useState(false);
  // Local preview of the picture being analyzed (shown with a scanning animation).
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [banner, setBanner] = useState<Banner>(null);

  const [snapOpen, setSnapOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // Opens the device's own camera app; works even where getUserMedia is blocked.
  const captureInputRef = useRef<HTMLInputElement | null>(null);
  const snapVideoRef = useRef<HTMLVideoElement | null>(null);
  const snapStreamRef = useRef<MediaStream | null>(null);

  const closeSnapshot = useCallback(() => {
    if (snapStreamRef.current) {
      snapStreamRef.current.getTracks().forEach((t) => t.stop());
      snapStreamRef.current = null;
    }
    setSnapOpen(false);
  }, []);

  useEffect(() => () => closeSnapshot(), [closeSnapshot]);

  const analyzeUserPhoto = async (file: File) => {
    setBanner(null);
    setAnalyzing(true);
    const localUrl = URL.createObjectURL(file);
    setPreviewUrl(localUrl);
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

      const resp = await fetch(apiUrl(clean, "/api/analyze/photo"), { method: "POST", body: form });
      let data: (AttentionTelemetry & { detail?: string }) | null = null;
      try {
        data = await resp.json();
      } catch {
        data = null;
      }

      if (!resp.ok || !data || data.allowed === false) {
        setBanner({
          kind: "error",
          message:
            data?.error ||
            (typeof data?.detail === "string" ? data.detail : "") ||
            `The server could not analyze this picture (HTTP ${resp.status}).`,
        });
        return;
      }

      const typed = data as AttentionTelemetry;
      recordTelemetry(typed);

      if (typed.guard_note) {
        setBanner({ kind: "warn", message: `Analyzed, but: ${typed.guard_note} Results may be less accurate.` });
      } else if (typed.yolo_scene?.phone_detected) {
        setBanner({ kind: "warn", message: "A phone was detected in the picture." });
      } else if (typed.drowsy_alert) {
        setBanner({ kind: "warn", message: "Closed eyes or signs of fatigue were detected." });
      } else {
        setBanner({ kind: "ok", message: "Analysis complete — scroll down for the full breakdown." });
      }
    } catch (err) {
      setBanner({
        kind: "error",
        message: `Could not reach the backend at ${backendUrl}. Make sure server.py is running. (${(err as Error).message})`,
      });
    } finally {
      setAnalyzing(false);
      setPreviewUrl(null);
      URL.revokeObjectURL(localUrl);
    }
  };

  const openSnapshotCamera = async () => {
    setBanner(null);
    if (!canUseLiveCamera()) {
      setBanner({ kind: "warn", message: insecureCameraMessage() });
      captureInputRef.current?.click();
      return;
    }
    try {
      const stream = await openCamera({ facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } });
      snapStreamRef.current = stream;
      setSnapOpen(true);
      setTimeout(() => {
        if (snapVideoRef.current) snapVideoRef.current.srcObject = stream;
      }, 40);
    } catch (err) {
      setBanner({ kind: "error", message: await describeCameraError(err), cameraFallback: true });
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
        if (blob) analyzeUserPhoto(new File([blob], "user_snapshot.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.92
    );
  };

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      analyzeUserPhoto(e.target.files[0]);
      e.target.value = "";
    }
  };

  const cleanBase = backendUrl.replace(/\/+$/, "");
  const photoHistory = history.filter((h) => h.mode === "photo");
  const t = photoTelemetry;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Photo session"
        title="Photo"
        highlight="analysis"
        icon={ImageIcon}
        description="Take a selfie or upload any picture. MediaPipe, YOLOv8 and Grad-CAM analyze attention, gaze, head pose, fatigue and expression in seconds."
        actions={
          <>
            <PrivacyNote />
            <a href={apiUrl(cleanBase, "/api/report/json")} download="photo_attention_report.json" className="btn btn-secondary btn-sm">
              <Download className="h-3.5 w-3.5" /> JSON
            </a>
            <a href={apiUrl(cleanBase, "/api/report/csv")} download="photo_attention_report.csv" className="btn btn-secondary btn-sm">
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
            <button type="button" onClick={resetSession} className="btn btn-danger btn-sm">
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </>
        }
      />

      {banner && (
        <Alert
          kind={banner.kind}
          action={
            banner.cameraFallback ? (
              <>
                <button type="button" onClick={() => captureInputRef.current?.click()} className="btn btn-primary btn-sm">
                  <Camera className="h-3.5 w-3.5" /> Use device camera
                </button>
                <button type="button" onClick={() => window.location.reload()} className="btn btn-secondary btn-sm">
                  Reload
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setBanner(null)} className="text-current opacity-70 hover:opacity-100" aria-label="Dismiss">
                <X className="h-4 w-4" />
              </button>
            )
          }
        >
          {banner.message}
        </Alert>
      )}

      <KpiStrip data={t} />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.1fr_1fr]">
        {/* Left: capture + result */}
        <div className="flex flex-col gap-5">
          <section className="panel overflow-hidden p-4 sm:p-5">

            <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={onFile} />
            <input ref={captureInputRef} type="file" accept="image/*" capture="user" hidden onChange={onFile} />

            {/* Drop zone */}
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
              className={`relative mb-4 flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-300 ${
                dragOver
                  ? "scale-[1.01] border-accent-cyan bg-cyan-400/10"
                  : "border-accent/30 bg-gradient-to-br from-[#f5f3ff] via-white to-[#ecf7fd] hover:border-accent/60 hover:shadow-lift"
              }`}
            >
              <IconTile icon={Upload} size="lg" className={dragOver ? "animate-bounce" : ""} />
              <div>
                <div className="text-base font-semibold text-ink-50">Drop a photo here</div>
                <div className="mt-1 text-xs text-ink-400">
                  Any picture works — JPG, PNG, WEBP or HEIC. A clear, front-facing face gives the best result.
                </div>
              </div>
              <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-primary"
                >
                  {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {analyzing ? "Analyzing…" : "Choose photo"}
                </button>
                <button type="button" disabled={analyzing} onClick={openSnapshotCamera} className="btn btn-secondary">
                  <Camera className="h-4 w-4" /> Take photo
                </button>
              </div>
            </div>

            {/* In-page camera */}
            {snapOpen && (
              <div className="mb-4 animate-fade-up overflow-hidden rounded-2xl border border-accent/30 bg-[#0b1028]">
                <div className="relative">
                  <video ref={snapVideoRef} autoPlay playsInline muted className="w-full -scale-x-100 bg-black" />
                  <div className="pointer-events-none absolute inset-6 rounded-[40%] border-2 border-dashed border-white/30" />
                  <div className="absolute left-3 top-3">
                    <Badge tone="bad" pulse>
                      Camera on
                    </Badge>
                  </div>
                </div>
                <div className="flex gap-2 p-3">
                  <button type="button" onClick={captureSnapshot} className="btn btn-primary flex-1">
                    <Camera className="h-4 w-4" /> Capture &amp; analyze
                  </button>
                  <button type="button" onClick={closeSnapshot} className="btn btn-secondary">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Result / preview */}
            <div className="relative flex min-h-[340px] items-center justify-center overflow-hidden rounded-2xl border border-ink-700 bg-ink-850 p-2">
              {analyzing && previewUrl ? (
                <div className="relative w-full animate-fade-in overflow-hidden rounded-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewUrl} alt="Photo being analyzed" className="mx-auto max-h-[460px] w-auto rounded-xl object-contain opacity-80" />
                  <div className="absolute inset-0 bg-[#0b1028]/20" />
                  <div className="absolute inset-x-0 h-24 animate-scan bg-gradient-to-b from-transparent via-cyan-400/25 to-sky-500/70 [box-shadow:0_2px_0_0_#0ea5e9]" />
                  <div className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0b1028]/80 px-3 py-1.5 text-xs font-semibold text-white">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" /> Analyzing face, gaze &amp; posture…
                  </div>
                </div>
              ) : t?.annotated_image ? (
                <div className="w-full animate-fade-in">
                  <SplitCompareSlider originalSrc={t.original_image} annotatedSrc={t.annotated_image} />
                  {t.face_detected && (
                    <div className="mt-3 flex justify-center">
                      <ShareWhatsApp
                        label="Share my score"
                        text={`🎯 AttentionAI Pro rated my focus ${Math.round(t.attention_score)}% — ${t.state_label} (${t.focus_persona}).\n\nTry it yourself: ${siteUrl()}`}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 p-8 text-center">
                  <IconTile icon={ScanFace} size="lg" className="float-slow" />
                  <p className="text-sm font-semibold text-ink-100">Your analyzed photo appears here</p>
                  <p className="max-w-xs text-xs text-ink-400">
                    Drag the slider to compare the original with the AI overlay.
                  </p>
                </div>
              )}
            </div>
          </section>

          <EngineControlsPanel config={config} onChange={updateConfig} />
        </div>

        {/* Right: score, pose, signals, insights */}
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <RadialGauge score={t?.attention_score ?? 0} stateLabel={t?.state_label ?? "Ready"} gazePose={t?.gaze_pose ?? null} />
            <HeadPose3DWidget gazePose={t?.gaze_pose ?? null} attentionScore={t?.attention_score ?? 0} />
          </div>

          <Panel title="Signal contributions" description="How each signal adds to the score" icon={Activity}>
            <SignalBars data={t?.component_scores} emptyText="Analyze a photo to see each signal." />
          </Panel>

          <Panel
            title="Expression profile"
            description={t?.expression ? `Dominant: ${t.expression.dominant}` : "Facial expression estimate"}
            icon={Smile}
            gradient="green"
          >
            <SignalBars
              data={t?.expression?.scores}
              gradient="linear-gradient(90deg,#10b981,#0891b2)"
              emptyText="Expression scores appear after analysis."
            />
          </Panel>

          <Panel title="Insights" description="Why you got this score and what to do" icon={Lightbulb} gradient="amber">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-cyan">Reasons</h4>
                <BulletList items={t?.reasons} empty="Analyze a photo to see the reasons." />
              </div>
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-600">Coaching tips</h4>
                <BulletList items={t?.coaching_tips} tone="good" empty="Tips appear after analysis." />
              </div>
            </div>
          </Panel>
        </div>
      </div>

      <GradCamPanel data={t} />
      <YoloAuditPanel data={t} />

      <Panel
        title="Photos this session"
        description="Every picture analyzed since the last reset"
        icon={History}
        gradient="violet"
        actions={<Badge tone="accent">{photoHistory.length}</Badge>}
      >
        <HistoryTable rows={photoHistory} variant="photo" emptyText="No photos analyzed yet. Take or upload one to begin." />
      </Panel>
    </div>
  );
}
