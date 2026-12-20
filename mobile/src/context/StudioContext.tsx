import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Vibration } from "react-native";
import { checkHealth, guessBackendUrl, resetBackendSession } from "@/lib/api";
import { loadJSON, saveJSON } from "@/lib/storage";
import type {
  AttentionTelemetry,
  HistoryRow,
  SessionSummary,
  StudioConfig,
  TimelinePoint,
} from "@/lib/types";

export const DEFAULT_CONFIG: StudioConfig = {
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
  audio_alert: true,
};

const KEY_URL = "settings.backendUrl";
const KEY_CONFIG = "settings.config";

export type ConnectionState = "checking" | "online" | "offline";

interface StudioContextValue {
  ready: boolean;
  backendUrl: string;
  setBackendUrl: (url: string) => void;
  connection: ConnectionState;
  refreshHealth: () => Promise<boolean>;
  config: StudioConfig;
  updateConfig: (patch: Partial<StudioConfig>) => void;
  resetConfig: () => void;
  photoTelemetry: AttentionTelemetry | null;
  liveTelemetry: AttentionTelemetry | null;
  latestTelemetry: AttentionTelemetry | null;
  summary: SessionSummary | null;
  timeline: TimelinePoint[];
  history: HistoryRow[];
  recordTelemetry: (data: AttentionTelemetry) => void;
  resetSession: () => Promise<void>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [backendUrl, setBackendUrlState] = useState<string>(guessBackendUrl());
  const [connection, setConnection] = useState<ConnectionState>("checking");
  const [config, setConfig] = useState<StudioConfig>(DEFAULT_CONFIG);

  const [photoTelemetry, setPhotoTelemetry] = useState<AttentionTelemetry | null>(null);
  const [liveTelemetry, setLiveTelemetry] = useState<AttentionTelemetry | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);

  const historyCounterRef = useRef(0);
  const lastAlertRef = useRef(0);
  const urlRef = useRef(backendUrl);
  useEffect(() => {
    urlRef.current = backendUrl;
  }, [backendUrl]);

  // Restore saved settings.
  useEffect(() => {
    (async () => {
      const [savedUrl, savedConfig] = await Promise.all([
        loadJSON<string>(KEY_URL),
        loadJSON<Partial<StudioConfig>>(KEY_CONFIG),
      ]);
      if (savedUrl) setBackendUrlState(savedUrl);
      if (savedConfig) setConfig({ ...DEFAULT_CONFIG, ...savedConfig });
      setReady(true);
    })();
  }, []);

  const setBackendUrl = useCallback((url: string) => {
    setBackendUrlState(url);
    setConnection("checking");
    saveJSON(KEY_URL, url);
  }, []);

  const refreshHealth = useCallback(async () => {
    const res = await checkHealth(urlRef.current);
    setConnection(res.ok ? "online" : "offline");
    if (res.summary) setSummary(res.summary);
    return res.ok;
  }, []);

  // Check when the URL settles, then every 15 s while the app is in the foreground.
  useEffect(() => {
    if (!ready) return;
    const first = setTimeout(refreshHealth, 500);
    const poll = setInterval(() => {
      if (AppState.currentState === "active") refreshHealth();
    }, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [backendUrl, ready, refreshHealth]);

  const updateConfig = useCallback((patch: Partial<StudioConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveJSON(KEY_CONFIG, next);
      return next;
    });
  }, []);

  const resetConfig = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
    saveJSON(KEY_CONFIG, DEFAULT_CONFIG);
  }, []);

  const alertsOnRef = useRef(config.audio_alert);
  useEffect(() => {
    alertsOnRef.current = config.audio_alert;
  }, [config.audio_alert]);

  const recordTelemetry = useCallback((data: AttentionTelemetry) => {
    setConnection("online");
    if (data.mode === "photo") setPhotoTelemetry(data);
    else setLiveTelemetry(data);
    if (data.summary) setSummary(data.summary);

    if ((data.drowsy_alert || data.yolo_scene?.phone_detected) && alertsOnRef.current) {
      const now = Date.now();
      if (now - lastAlertRef.current > 3500) {
        lastAlertRef.current = now;
        Vibration.vibrate([0, 180, 120, 180]);
      }
    }

    if (data.face_detected) {
      setTimeline((prev) => [
        ...prev.slice(-149),
        { attention: data.attention_score, fatigue: data.fatigue_index, t: Date.now() },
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
        ...prev.slice(0, 49),
      ]);
    }
  }, []);

  const resetSession = useCallback(async () => {
    await resetBackendSession(urlRef.current);
    setPhotoTelemetry(null);
    setLiveTelemetry(null);
    setTimeline([]);
    setHistory([]);
    historyCounterRef.current = 0;
    setSummary(null);
  }, []);

  const value = useMemo<StudioContextValue>(
    () => ({
      ready,
      backendUrl,
      setBackendUrl,
      connection,
      refreshHealth,
      config,
      updateConfig,
      resetConfig,
      photoTelemetry,
      liveTelemetry,
      latestTelemetry: liveTelemetry || photoTelemetry,
      summary,
      timeline,
      history,
      recordTelemetry,
      resetSession,
    }),
    [
      ready,
      backendUrl,
      setBackendUrl,
      connection,
      refreshHealth,
      config,
      updateConfig,
      resetConfig,
      photoTelemetry,
      liveTelemetry,
      summary,
      timeline,
      history,
      recordTelemetry,
      resetSession,
    ]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error("useStudio must be used inside StudioProvider.");
  return ctx;
}
