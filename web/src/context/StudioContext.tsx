"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { apiUrl, getDefaultBackendUrl } from "@/lib/backend";
import type { TimelinePoint } from "@/components/TimelineReportsPanel";
import type {
  AttentionTelemetry,
  HistoryRow,
  SessionSummary,
  StudioConfig,
} from "@/types/attention";

const DEFAULT_CONFIG: StudioConfig = {
  use_yolo: true,
  use_tf: true,
  use_clahe: true,
  heavy_interval: 3,
  show_heatmap: true,
  heatmap_mode: "hybrid",
  heatmap_alpha: 0.45,
  show_yolo_boxes: true,
  show_landmarks: true,
  show_gaze: true,
  show_pose: true,
  show_bbox: true,
  show_hud: true,
  audio_alert: false,
};

interface StudioContextValue {
  backendUrl: string;
  setBackendUrl: (url: string) => void;
  backendConnected: boolean;
  config: StudioConfig;
  updateConfig: (patch: Partial<StudioConfig>) => void;
  photoTelemetry: AttentionTelemetry | null;
  liveTelemetry: AttentionTelemetry | null;
  latestTelemetry: AttentionTelemetry | null;
  summary: SessionSummary | null;
  timeline: TimelinePoint[];
  history: HistoryRow[];
  recordTelemetry: (data: AttentionTelemetry) => void;
  resetSession: () => Promise<void>;
  refreshHealth: () => Promise<void>;
  playAlertTone: () => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [backendUrl, setBackendUrl] = useState<string>("http://127.0.0.1:8000");
  const [backendConnected, setBackendConnected] = useState<boolean>(false);
  const [config, setConfig] = useState<StudioConfig>(DEFAULT_CONFIG);

  const [photoTelemetry, setPhotoTelemetry] = useState<AttentionTelemetry | null>(null);
  const [liveTelemetry, setLiveTelemetry] = useState<AttentionTelemetry | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);

  const lastBeepRef = useRef<number>(0);
  // Monotonic row id: history is capped at 40 rows, so its length can't be used as a key.
  const historyCounterRef = useRef<number>(0);

  useEffect(() => {
    setBackendUrl(getDefaultBackendUrl());
  }, []);

  const refreshHealth = useCallback(async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const clean = backendUrl.replace(/\/+$/, "");
      const res = await fetch(apiUrl(clean, "/api/health"), { signal: controller.signal });
      if (res.ok) {
        const json = await res.json();
        setBackendConnected(true);
        if (json.summary) setSummary(json.summary);
      } else {
        setBackendConnected(false);
      }
    } catch {
      setBackendConnected(false);
    } finally {
      clearTimeout(timeout);
    }
  }, [backendUrl]);

  // Wait until the URL stops changing before checking, then keep the status current.
  useEffect(() => {
    const first = setTimeout(refreshHealth, 400);
    const poll = setInterval(refreshHealth, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [refreshHealth]);

  const updateConfig = useCallback((patch: Partial<StudioConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const playAlertTone = useCallback(() => {
    if (!config.audio_alert) return;
    const now = Date.now();
    if (now - lastBeepRef.current < 3500) return;
    lastBeepRef.current = now;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 540;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      // Browsers cap the number of open AudioContexts, so release each one.
      osc.onended = () => {
        ctx.close().catch(() => undefined);
      };
      osc.start();
      osc.stop(ctx.currentTime + 0.16);
    } catch {
      // ignore autoplay restriction
    }
  }, [config.audio_alert]);

  const recordTelemetry = useCallback(
    (data: AttentionTelemetry) => {
      setBackendConnected(true);
      if (data.mode === "photo") {
        setPhotoTelemetry(data);
      } else {
        setLiveTelemetry(data);
      }
      if (data.summary) setSummary(data.summary);

      if (data.drowsy_alert || data.yolo_scene?.phone_detected) {
        playAlertTone();
      }

      if (data.face_detected) {
        setTimeline((prev) => [
          ...prev.slice(-149),
          { attention: data.attention_score, fatigue: data.fatigue_index },
        ]);
        historyCounterRef.current += 1;
        const idx = historyCounterRef.current;
        setHistory((prev) => [
          {
            idx,
            mode: data.mode,
            source: data.source,
            score: data.attention_score,
            state: data.state_label,
            persona: data.focus_persona,
            fatigue: data.fatigue_index,
            gaze: data.gaze_pose?.gaze_direction ?? "—",
            latency_ms: data.latency_ms,
          },
          ...prev.slice(0, 39),
        ]);
      }
    },
    [playAlertTone]
  );

  const resetSession = useCallback(async () => {
    try {
      const clean = backendUrl.replace(/\/+$/, "");
      await fetch(apiUrl(clean, "/api/session/reset"), { method: "POST" });
    } catch {
      // ignore if offline
    }
    setPhotoTelemetry(null);
    setLiveTelemetry(null);
    setTimeline([]);
    setHistory([]);
    historyCounterRef.current = 0;
    setSummary(null);
  }, [backendUrl]);

  const latestTelemetry = liveTelemetry || photoTelemetry;

  return (
    <StudioContext.Provider
      value={{
        backendUrl,
        setBackendUrl,
        backendConnected,
        config,
        updateConfig,
        photoTelemetry,
        liveTelemetry,
        latestTelemetry,
        summary,
        timeline,
        history,
        recordTelemetry,
        resetSession,
        refreshHealth,
        playAlertTone,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
}

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error("useStudio must be used inside StudioProvider.");
  }
  return ctx;
}
