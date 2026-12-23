import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Platform, Vibration } from "react-native";
import { setHapticsEnabled } from "@/components/motion";
import { checkHealth, cleanBase, guessBackendUrl, resetBackendSession } from "@/lib/api";
import { resetSessionId } from "@/lib/session";
import { addServer, DEFAULT_PREFS, type AppPrefs } from "@/lib/prefs";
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
const KEY_PREFS = "settings.prefs";

export type ConnectionState = "checking" | "online" | "offline";

interface StudioContextValue {
  ready: boolean;
  backendUrl: string;
  setBackendUrl: (url: string) => void;
  connection: ConnectionState;
  refreshHealth: () => Promise<boolean>;
  latencyMs: number | null;
  /** Set when the app switched to another saved server by itself. */
  serverNotice: string | null;
  clearServerNotice: () => void;
  prefs: AppPrefs;
  updatePrefs: (patch: Partial<AppPrefs>) => void;
  clearLocalData: () => Promise<void>;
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
  const connectionRef = useRef<ConnectionState>("checking");
  useEffect(() => {
    connectionRef.current = connection;
  }, [connection]);
  const [config, setConfig] = useState<StudioConfig>(DEFAULT_CONFIG);
  const [prefs, setPrefs] = useState<AppPrefs>(DEFAULT_PREFS);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [serverNotice, setServerNotice] = useState<string | null>(null);
  const prefsRef = useRef(prefs);
  useEffect(() => {
    prefsRef.current = prefs;
    setHapticsEnabled(prefs.haptics);
  }, [prefs]);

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
      const [savedUrl, savedConfig, savedPrefs] = await Promise.all([
        loadJSON<string>(KEY_URL),
        loadJSON<Partial<StudioConfig>>(KEY_CONFIG),
        loadJSON<Partial<AppPrefs>>(KEY_PREFS),
      ]);
      if (savedUrl) setBackendUrlState(savedUrl);
      if (savedConfig) setConfig({ ...DEFAULT_CONFIG, ...savedConfig });
      if (savedPrefs) setPrefs({ ...DEFAULT_PREFS, ...savedPrefs });
      setReady(true);
    })();
  }, []);

  const updatePrefs = useCallback((patch: Partial<AppPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveJSON(KEY_PREFS, next);
      return next;
    });
  }, []);

  const rememberServer = useCallback((url: string) => {
    setPrefs((prev) => {
      const servers = addServer(prev.servers, url);
      if (servers.join("|") === prev.servers.join("|")) return prev;
      const next = { ...prev, servers };
      saveJSON(KEY_PREFS, next);
      return next;
    });
  }, []);

  const setBackendUrl = useCallback((url: string) => {
    urlRef.current = url;
    setBackendUrlState(url);
    setConnection("checking");
    saveJSON(KEY_URL, url);
  }, []);

  const busyRef = useRef(false);
  const refreshHealth = useCallback(async () => {
    if (busyRef.current) return connectionRef.current === "online";
    busyRef.current = true;
    try {
      const current = urlRef.current;
      const res = await checkHealth(current);
      if (res.ok) {
        setConnection("online");
        setLatencyMs(res.latencyMs ?? null);
        if (res.summary) setSummary(res.summary);
        rememberServer(current);
        if (res.publicUrl) rememberServer(res.publicUrl);
        return true;
      }
      // Current server is down: try the other saved servers (e.g. the public link).
      if (prefsRef.current.autoSwitchServer) {
        for (const other of prefsRef.current.servers) {
          if (cleanBase(other) === cleanBase(current)) continue;
          const alt = await checkHealth(other, 3500);
          if (alt.ok && urlRef.current === current) {
            urlRef.current = other;
            setBackendUrlState(other);
            saveJSON(KEY_URL, other);
            setConnection("online");
            setLatencyMs(alt.latencyMs ?? null);
            if (alt.summary) setSummary(alt.summary);
            setServerNotice(`${cleanBase(current)} stopped answering, so the app switched to ${cleanBase(other)}.`);
            return true;
          }
        }
      }
      setConnection("offline");
      setLatencyMs(null);
      return false;
    } finally {
      busyRef.current = false;
    }
  }, [rememberServer]);

  const clearServerNotice = useCallback(() => setServerNotice(null), []);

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

    if ((data.drowsy_alert || data.yolo_scene?.phone_detected) && alertsOnRef.current && Platform.OS !== "web") {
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

  const clearLocalData = useCallback(async () => {
    // Wipe this phone's scores on the server too, then start a fresh anonymous id.
    await resetBackendSession(urlRef.current);
    resetSessionId();
    setConfig(DEFAULT_CONFIG);
    setPrefs(DEFAULT_PREFS);
    await Promise.all([saveJSON(KEY_CONFIG, DEFAULT_CONFIG), saveJSON(KEY_PREFS, DEFAULT_PREFS)]);
    setPhotoTelemetry(null);
    setLiveTelemetry(null);
    setTimeline([]);
    setHistory([]);
    historyCounterRef.current = 0;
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
      latencyMs,
      serverNotice,
      clearServerNotice,
      prefs,
      updatePrefs,
      clearLocalData,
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
      latencyMs,
      serverNotice,
      clearServerNotice,
      prefs,
      updatePrefs,
      clearLocalData,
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
