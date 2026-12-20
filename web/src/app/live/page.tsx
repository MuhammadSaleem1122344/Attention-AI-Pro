"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Play, Square, Wifi, WifiOff } from "lucide-react";
import { EngineControlsPanel } from "@/components/EngineControlsPanel";
import { HeadPose3DWidget } from "@/components/HeadPose3DWidget";
import { KpiStrip } from "@/components/KpiStrip";
import { RadialGauge } from "@/components/RadialGauge";
import { SignalBars } from "@/components/SignalBars";
import { useStudio } from "@/context/StudioContext";
import { toWebSocketUrl } from "@/lib/backend";
import { canUseLiveCamera, describeCameraError, insecureCameraMessage, openCamera } from "@/lib/camera";
import type { AttentionTelemetry, StudioConfig } from "@/types/attention";

export default function LiveWebSocketPage() {
  const { backendUrl, config, updateConfig, liveTelemetry, recordTelemetry } = useStudio();

  const [wsConnected, setWsConnected] = useState(false);
  const [wsStreaming, setWsStreaming] = useState(false);
  const [wsFps, setWsFps] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const wsVideoRef = useRef<HTMLVideoElement | null>(null);
  const wsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wsStreamRef = useRef<MediaStream | null>(null);
  const wsTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wsPendingRef = useRef<boolean>(false);
  const wsTimesRef = useRef<number[]>([]);

  const stopStream = useCallback(() => {
    if (wsTimerRef.current) {
      clearInterval(wsTimerRef.current);
      wsTimerRef.current = null;
    }
    if (wsRef.current) {
      if (
        wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING
      ) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }
    if (wsStreamRef.current) {
      wsStreamRef.current.getTracks().forEach((t) => t.stop());
      wsStreamRef.current = null;
    }
    wsPendingRef.current = false;
    setWsConnected(false);
    setWsStreaming(false);
    setWsFps(0);
  }, []);

  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  const handleLiveConfigChange = (patch: Partial<StudioConfig>) => {
    updateConfig(patch);
    const merged = { ...config, ...patch };
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "config", config: merged }));
    }
  };

  const startStream = async () => {
    setErrorMsg(null);
    if (!canUseLiveCamera()) {
      setErrorMsg(insecureCameraMessage());
      return;
    }
    try {
      const stream = await openCamera({ facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } });
      wsStreamRef.current = stream;
      if (wsVideoRef.current) {
        wsVideoRef.current.srcObject = stream;
        await wsVideoRef.current.play();
      }
    } catch (err) {
      setErrorMsg(await describeCameraError(err));
      return;
    }

    const wsUrl = toWebSocketUrl(backendUrl, "/ws/attention");
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      setWsConnected(true);
      setWsStreaming(true);
      wsPendingRef.current = false;
      wsTimesRef.current = [];
      socket.send(JSON.stringify({ type: "config", config }));

      wsTimerRef.current = setInterval(() => {
        const vid = wsVideoRef.current;
        const canvas = wsCanvasRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN || wsPendingRef.current) return;
        if (!vid || !canvas || vid.readyState < 2) return;

        const w = vid.videoWidth || 640;
        const h = vid.videoHeight || 480;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(vid, -w, 0, w, h);
        ctx.restore();

        const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
        wsPendingRef.current = true;
        socket.send(JSON.stringify({ type: "frame", image: dataUrl }));
      }, 90);
    };

    socket.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === "telemetry") {
        wsPendingRef.current = false;
        const now = performance.now();
        wsTimesRef.current = [...wsTimesRef.current, now].filter((t) => now - t <= 1500);
        const times = wsTimesRef.current;
        const fps =
          times.length > 1
            ? ((times.length - 1) * 1000) / (times[times.length - 1] - times[0])
            : 0;
        setWsFps(fps);
        recordTelemetry(msg as AttentionTelemetry);
      } else if (msg.type === "error") {
        wsPendingRef.current = false;
        setErrorMsg(msg.detail || "WebSocket processing error.");
      }
    };

    socket.onerror = () => {
      setErrorMsg(`WebSocket connection failed (${wsUrl}). Ensure FastAPI server is running.`);
      stopStream();
    };

    socket.onclose = () => {
      stopStream();
    };
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Bar */}
      <div className="card-3d flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <div>
          <h1 className="text-xl font-bold text-white sm:text-2xl">
            Live WebSocket Camera Studio
          </h1>
          <p className="mt-0.5 text-xs text-slate-300">
            Bidirectional real-time streaming over <code className="text-sky-300">/ws/attention</code> with live config sync, 3D head telemetry, and phone/drowsiness alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              wsConnected
                ? "border-sky-400/50 bg-sky-500/15 text-sky-300"
                : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
          >
            {wsConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {wsConnected ? "WS Connected" : "WS Standby"}
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-bold text-sky-400">
            {wsFps.toFixed(1)} FPS
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-200">
            {liveTelemetry ? `${liveTelemetry.latency_ms} ms` : "— ms"}
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-3 text-sm font-semibold text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {(liveTelemetry?.drowsy_alert || liveTelemetry?.yolo_scene?.phone_detected) && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 px-4 py-3 text-sm font-semibold text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {liveTelemetry.yolo_scene?.phone_detected
              ? "Phone Distraction Alert: Put away your cell phone to restore focus!"
              : "Drowsiness Alert: Prolonged eye closure detected!"}
          </span>
        </div>
      )}

      <KpiStrip data={liveTelemetry} />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.12fr_1fr]">
        {/* Left Video Stage & Controls */}
        <div className="flex flex-col gap-4">
          <div className="card-3d rounded-2xl p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={wsStreaming}
                onClick={startStream}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-sky-500/20 disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5" />
                Start WebSocket Stream
              </button>
              <button
                type="button"
                disabled={!wsStreaming}
                onClick={stopStream}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200 disabled:opacity-45"
              >
                <Square className="h-3.5 w-3.5" />
                Stop Stream
              </button>
            </div>

            <video ref={wsVideoRef} autoPlay playsInline muted className="hidden" />
            <canvas ref={wsCanvasRef} className="hidden" />

            <div className="flex min-h-[360px] items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-950 p-2">
              {liveTelemetry?.annotated_image ? (
                <img
                  src={liveTelemetry.annotated_image}
                  alt="Live WebSocket Stream"
                  className="block h-auto w-full rounded-lg object-contain"
                />
              ) : (
                <div className="p-8 text-center text-slate-400">
                  <div className="mb-2 text-3xl">🎥</div>
                  <p className="text-sm font-medium text-slate-300">
                    Click &ldquo;Start WebSocket Stream&rdquo; to begin real-time tracking.
                  </p>
                </div>
              )}
            </div>
          </div>

          <EngineControlsPanel
            config={config}
            onChange={handleLiveConfigChange}
            showInterval={true}
          />
        </div>

        {/* Right Live Telemetry */}
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <RadialGauge
              score={liveTelemetry?.attention_score ?? 0}
              stateLabel={liveTelemetry?.state_label ?? "Standby"}
              gazePose={liveTelemetry?.gaze_pose ?? null}
            />
            <HeadPose3DWidget
              gazePose={liveTelemetry?.gaze_pose ?? null}
              attentionScore={liveTelemetry?.attention_score ?? 0}
            />
          </div>

          <div className="card-3d rounded-2xl p-4">
            <h3 className="mb-3 text-sm font-bold text-slate-100">Live Signal Contributions</h3>
            <SignalBars
              data={liveTelemetry?.component_scores}
            />
          </div>

          <div className="card-3d rounded-2xl p-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-sky-400">
              Live Coaching &amp; Reasons
            </h4>
            <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
              {liveTelemetry?.reasons?.length ? (
                liveTelemetry.reasons.map((r, i) => <li key={i}>{r}</li>)
              ) : (
                <li className="text-slate-500">Waiting for live frames...</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
