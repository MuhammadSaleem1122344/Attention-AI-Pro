"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Eye,
  Layers,
  Lightbulb,
  Play,
  RefreshCw,
  Square,
  SwitchCamera,
  Video,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { Alert, Badge, BulletList, IconTile, PageHeader, Panel } from "@/components/ui";
import { EngineControlsPanel } from "@/components/EngineControlsPanel";
import { HeadPose3DWidget } from "@/components/HeadPose3DWidget";
import { KpiStrip } from "@/components/KpiStrip";
import { RadialGauge } from "@/components/RadialGauge";
import { SignalBars } from "@/components/SignalBars";
import { useStudio } from "@/context/StudioContext";
import { toWebSocketUrl } from "@/lib/backend";
import { canUseLiveCamera, describeCameraError, insecureCameraMessage, openCamera } from "@/lib/camera";
import type { AttentionTelemetry, StudioConfig } from "@/types/attention";

type Facing = "user" | "environment";

export default function LiveWebSocketPage() {
  const { backendUrl, config, updateConfig, liveTelemetry, recordTelemetry } = useStudio();

  const [cameraOn, setCameraOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsFps, setWsFps] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [facing, setFacing] = useState<Facing>("user");
  const [view, setView] = useState<"ai" | "camera">("ai");
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingRef = useRef(false);
  const timesRef = useRef<number[]>([]);
  const facingRef = useRef<Facing>("user");
  const configRef = useRef(config);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  /* ---------- Camera ---------- */

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }, []);

  const startCamera = useCallback(async (mode: Facing) => {
    const stream = await openCamera({ facingMode: mode, width: { ideal: 640 }, height: { ideal: 480 } });
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = stream;
    facingRef.current = mode;
    setFacing(mode);
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => undefined);
    }
    setCameraOn(true);
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setHasMultipleCameras(devices.filter((d) => d.kind === "videoinput").length > 1);
    } catch {
      setHasMultipleCameras(false);
    }
  }, []);

  /* ---------- Connection ---------- */

  const disconnect = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) ws.close();
    pendingRef.current = false;
    timesRef.current = [];
    setWsConnected(false);
    setWsFps(0);
  }, []);

  const stopAll = useCallback(() => {
    disconnect();
    stopCamera();
  }, [disconnect, stopCamera]);

  useEffect(() => () => stopAll(), [stopAll]);

  const sendFrame = useCallback((socket: WebSocket) => {
    const vid = videoRef.current;
    const canvas = canvasRef.current;
    if (socket.readyState !== WebSocket.OPEN || pendingRef.current) return;
    if (!vid || !canvas || vid.readyState < 2) return;
    const w = vid.videoWidth || 640;
    const h = vid.videoHeight || 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    if (facingRef.current === "user") {
      // Mirror the selfie camera so the result matches what the user sees.
      ctx.scale(-1, 1);
      ctx.drawImage(vid, -w, 0, w, h);
    } else {
      ctx.drawImage(vid, 0, 0, w, h);
    }
    ctx.restore();
    pendingRef.current = true;
    socket.send(JSON.stringify({ type: "frame", image: canvas.toDataURL("image/jpeg", 0.78) }));
  }, []);

  const connect = useCallback(() => {
    disconnect();
    const wsUrl = toWebSocketUrl(backendUrl, "/ws/attention");
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      if (wsRef.current !== socket) return;
      setWsConnected(true);
      setErrorMsg(null);
      socket.send(JSON.stringify({ type: "config", config: configRef.current }));
      timerRef.current = setInterval(() => sendFrame(socket), 90);
    };

    socket.onmessage = (event) => {
      let msg: { type?: string; detail?: string };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === "telemetry") {
        pendingRef.current = false;
        const now = performance.now();
        timesRef.current = [...timesRef.current, now].filter((x) => now - x <= 1500);
        const times = timesRef.current;
        setWsFps(times.length > 1 ? ((times.length - 1) * 1000) / (times[times.length - 1] - times[0]) : 0);
        recordTelemetry(msg as unknown as AttentionTelemetry);
      } else if (msg.type === "error") {
        pendingRef.current = false;
        setErrorMsg(msg.detail || "The AI server could not process a frame.");
      }
    };

    socket.onerror = () => {
      if (wsRef.current !== socket) return;
      setErrorMsg(
        `Could not connect to the AI server (${backendUrl}). The camera keeps running — check that server.py is running, then press Retry.`
      );
      disconnect();
    };

    socket.onclose = () => {
      if (wsRef.current === socket) disconnect();
    };
  }, [backendUrl, disconnect, recordTelemetry, sendFrame]);

  const start = async () => {
    setErrorMsg(null);
    if (!canUseLiveCamera()) {
      setErrorMsg(insecureCameraMessage());
      return;
    }
    setStarting(true);
    try {
      await startCamera(facingRef.current);
    } catch (err) {
      setErrorMsg(await describeCameraError(err));
      setStarting(false);
      return;
    }
    setStarting(false);
    connect();
  };

  const flipCamera = async () => {
    const next: Facing = facingRef.current === "user" ? "environment" : "user";
    try {
      await startCamera(next);
    } catch (err) {
      setErrorMsg(await describeCameraError(err));
    }
  };

  const handleLiveConfigChange = (patch: Partial<StudioConfig>) => {
    updateConfig(patch);
    const merged = { ...config, ...patch };
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "config", config: merged }));
    }
  };

  const t = liveTelemetry;
  const showOverlay = view === "ai" && wsConnected && !!t?.annotated_image;
  const alert =
    wsConnected && t
      ? t.yolo_scene?.phone_detected
        ? "Phone in view — put it away to stay focused."
        : t.drowsy_alert
        ? "Your eyes have been closed for a while. Take a short break?"
        : null
      : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Real-time"
        title="Live"
        highlight="tracking"
        icon={Video}
        description="Your camera runs on screen while the AI reads attention, gaze, head pose and fatigue several times per second."
        actions={
          <>
            <Badge tone={wsConnected ? "good" : cameraOn ? "warn" : "neutral"} pulse={wsConnected || cameraOn}>
              {wsConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {wsConnected ? "AI live" : cameraOn ? "Camera only" : "Standby"}
            </Badge>
            <Badge tone="accent">{wsFps.toFixed(1)} FPS</Badge>
            <Badge>{t && wsConnected ? `${Math.round(t.latency_ms)} ms` : "— ms"}</Badge>
          </>
        }
      />

      {errorMsg && (
        <Alert
          kind="error"
          action={
            <>
              {cameraOn && !wsConnected && (
                <button type="button" onClick={connect} className="btn btn-primary btn-sm">
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </button>
              )}
              <button type="button" onClick={() => setErrorMsg(null)} className="opacity-70 hover:opacity-100" aria-label="Dismiss">
                <X className="h-4 w-4" />
              </button>
            </>
          }
        >
          {errorMsg}
        </Alert>
      )}
      {alert && <Alert kind="warn">{alert}</Alert>}

      <KpiStrip data={t} />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.12fr_1fr]">
        <div className="flex flex-col gap-5">
          <section className="panel overflow-hidden p-3 sm:p-5">
            <canvas ref={canvasRef} className="hidden" />

            {/* Stage: the live camera is always visible; the AI overlay sits on top. */}
            <div
              className={`relative aspect-[3/4] w-full overflow-hidden rounded-2xl border transition-colors duration-700 sm:aspect-[4/3] ${
                cameraOn
                  ? "border-transparent bg-[#0b1028]"
                  : "border-dashed border-ink-600 bg-gradient-to-br from-[#f3f1ff] via-white to-[#eaf6fd]"
              }`}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
                  cameraOn ? "opacity-100" : "opacity-0"
                } ${facing === "user" ? "-scale-x-100" : ""}`}
              />
              {showOverlay && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={t!.annotated_image}
                  alt="AI analysis overlay"
                  className="absolute inset-0 h-full w-full animate-fade-in object-cover"
                />
              )}

              {!cameraOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center">
                  <div className="relative">
                    <span className="absolute inset-0 animate-pulse-ring rounded-2xl bg-accent/30" />
                    <IconTile icon={Video} size="lg" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-ink-50">{starting ? "Opening camera…" : "Camera is off"}</p>
                    <p className="mt-1 max-w-xs text-xs text-ink-400">
                      Press Start and allow camera access. Sit facing the screen in good light.
                    </p>
                  </div>
                </div>
              )}

              {/* Face guide while the AI is connecting */}
              {cameraOn && !showOverlay && (
                <div className="pointer-events-none absolute inset-[14%] rounded-[45%] border-2 border-dashed border-white/40" />
              )}

              {/* HUD */}
              {cameraOn && (
                <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-between gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0b1028]/70 px-3 py-1.5 text-xs font-bold text-white">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-rose-500" />
                      <span className="relative h-2 w-2 rounded-full bg-rose-500" />
                    </span>
                    {wsConnected ? "LIVE" : "CAMERA"}
                  </span>
                  <span className="rounded-full border border-white/15 bg-[#0b1028]/70 px-3 py-1.5 text-xs font-bold tabular-nums text-white">
                    {!wsConnected ? "Connecting AI…" : t?.face_detected ? `${t.attention_score.toFixed(0)}% focus` : "No face"}
                  </span>
                </div>
              )}

              {/* Camera controls */}
              {cameraOn && (
                <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
                  <div className="flex rounded-full border border-white/15 bg-[#0b1028]/70 p-1">
                    {(
                      [
                        { v: "ai", label: "AI view", icon: Layers },
                        { v: "camera", label: "Camera", icon: Eye },
                      ] as const
                    ).map((o) => (
                      <button
                        key={o.v}
                        type="button"
                        onClick={() => setView(o.v)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                          view === o.v ? "bg-gradient-to-r from-[#5b4bf5] to-[#0ea5e9] text-white" : "text-white/70 hover:text-white"
                        }`}
                      >
                        <o.icon className="h-3.5 w-3.5" /> {o.label}
                      </button>
                    ))}
                  </div>
                  {hasMultipleCameras && (
                    <button
                      type="button"
                      onClick={flipCamera}
                      aria-label="Switch camera"
                      className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-[#0b1028]/70 text-white transition-transform duration-300 hover:rotate-180"
                    >
                      <SwitchCamera className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              {!cameraOn ? (
                <button type="button" onClick={start} disabled={starting} className="btn btn-primary h-12 flex-1 text-[15px]">
                  <Play className="h-4 w-4" /> {starting ? "Opening camera…" : "Start live tracking"}
                </button>
              ) : (
                <button type="button" onClick={stopAll} className="btn btn-danger h-12 flex-1 text-[15px]">
                  <Square className="h-4 w-4" /> Stop
                </button>
              )}
            </div>
          </section>

          <EngineControlsPanel config={config} onChange={handleLiveConfigChange} showInterval={true} />
        </div>

        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <RadialGauge score={t?.attention_score ?? 0} stateLabel={t?.state_label ?? "Standby"} gazePose={t?.gaze_pose ?? null} />
            <HeadPose3DWidget gazePose={t?.gaze_pose ?? null} attentionScore={t?.attention_score ?? 0} />
          </div>

          <Panel title="Live signals" description="Contribution of each signal right now" icon={Activity}>
            <SignalBars data={t?.component_scores} emptyText="Start live tracking to see signals." />
          </Panel>

          <Panel title="Live coaching" description="Reasons and tips for the current frame" icon={Lightbulb} gradient="amber">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-accent-cyan">Reasons</h4>
                <BulletList items={t?.reasons} empty="Waiting for live frames…" />
              </div>
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-600">Tips</h4>
                <BulletList items={t?.coaching_tips} tone="good" empty="Tips appear while tracking." />
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
