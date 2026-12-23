import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Image, Linking, Platform, StyleSheet, Text, Vibration, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import { File } from "expo-file-system";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { InsightsCard, KpiGrid, ObjectsCard, ScoreAndPose, SignalsCard } from "@/components/analysis";
import { PressableScale, PulseDot, tapHaptic } from "@/components/motion";
import { Badge, Banner, Button, Card, EmptyState, Grid, Screen, Stat, useLayout } from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { cleanBase, toWebSocketUrl } from "@/lib/api";
import { QUALITY } from "@/lib/prefs";
import { colors, gradients, radius, scoreColor, space, type } from "@/lib/theme";
import type { AttentionTelemetry } from "@/lib/types";
import { isInsecureWebPage, requestWebCamera, webAppCameraUrl, type WebCameraIssue } from "@/lib/webCamera";

type Phase = "idle" | "connecting" | "streaming" | "reconnecting" | "paused";
type Facing = "front" | "back";
type SessionReport = { seconds: number; avg: number; frames: number; alerts: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pick a capture size near the target so frames stay small and fast to send. */
function pickPictureSize(sizes: string[], target: number): string | undefined {
  const parsed = sizes
    .map((s) => {
      const m = /^(\d+)x(\d+)$/.exec(s);
      return m ? { s, max: Math.max(Number(m[1]), Number(m[2])) } : null;
    })
    .filter((x): x is { s: string; max: number } => !!x && x.max >= 360);
  if (parsed.length === 0) return undefined;
  parsed.sort((a, b) => Math.abs(a.max - target) - Math.abs(b.max - target));
  return parsed[0].s;
}

function deleteQuietly(uri?: string) {
  if (!uri || !uri.startsWith("file:")) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // best effort cleanup of temporary frames
  }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function vibrate(pattern: number[]) {
  if (Platform.OS !== "web") Vibration.vibrate(pattern);
}

export default function LiveScreen() {
  const { backendUrl, config, prefs, liveTelemetry, recordTelemetry, refreshHealth } = useStudio();
  const [permission, requestPermission] = useCameraPermissions();
  const { width } = useLayout();

  const [focused, setFocused] = useState(true);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [camIssue, setCamIssue] = useState<WebCameraIssue | null>(null);
  const [fps, setFps] = useState(0);
  const [view, setView] = useState<"analysis" | "camera">("analysis");
  const [pictureSize, setPictureSize] = useState<string | undefined>();
  const [facing, setFacing] = useState<Facing>(prefs.defaultCamera);
  const [attempt, setAttempt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState<{ kind: "ok" | "info"; message: string } | null>(null);
  const [report, setReport] = useState<SessionReport | null>(null);
  const insecureWeb = isInsecureWebPage();

  const cameraRef = useRef<CameraView | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const runningRef = useRef(false);
  const cameraReadyRef = useRef(false);
  const pendingRef = useRef<(() => void) | null>(null);
  const timesRef = useRef<number[]>([]);
  const configRef = useRef(config);
  const prefsRef = useRef(prefs);
  const urlRef = useRef(backendUrl);
  const wantLiveRef = useRef(false);
  const focusedRef = useRef(true);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptRef = useRef(0);
  const statsRef = useRef({ startedAt: 0, activeMs: 0, lastTick: 0, scoreSum: 0, frames: 0, alerts: 0 });
  const goalDoneRef = useRef(false);
  const lastBreakRef = useRef(0);

  useEffect(() => {
    configRef.current = config;
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "config", config }));
  }, [config]);
  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);
  useEffect(() => {
    urlRef.current = backendUrl;
  }, [backendUrl]);

  /* ---------- Connection ---------- */

  const closeSocket = useCallback(() => {
    runningRef.current = false;
    pendingRef.current?.();
    pendingRef.current = null;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    const ws = socketRef.current;
    socketRef.current = null;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) ws.close();
    timesRef.current = [];
    setFps(0);
  }, []);

  const captureLoop = async (ws: WebSocket) => {
    while (runningRef.current && socketRef.current === ws) {
      const cam = cameraRef.current;
      if (!cam || !cameraReadyRef.current) {
        await sleep(150);
        continue;
      }
      let uri: string | undefined;
      let base64: string | undefined;
      try {
        const pic = await cam.takePictureAsync({
          quality: QUALITY[prefsRef.current.liveQuality].jpeg,
          base64: true,
          shutterSound: false,
        });
        uri = pic.uri;
        base64 = pic.base64;
      } catch {
        await sleep(250);
        continue;
      }
      deleteQuietly(uri);
      // Web returns the frame as a data URL; native returns raw base64.
      const image = base64
        ? base64.startsWith("data:")
          ? base64
          : `data:image/jpeg;base64,${base64}`
        : uri?.startsWith("data:")
        ? uri
        : null;
      if (!image || !runningRef.current || ws.readyState !== WebSocket.OPEN) continue;

      const reply = new Promise<void>((resolve) => {
        pendingRef.current = resolve;
        setTimeout(resolve, 8000);
      });
      ws.send(JSON.stringify({ type: "frame", image }));
      await reply;
    }
  };

  const connect = () => {
    if (!wantLiveRef.current || !focusedRef.current) return;
    closeSocket();
    setPhase(attemptRef.current > 0 ? "reconnecting" : "connecting");
    const url = toWebSocketUrl(urlRef.current);
    let opened = false;
    const ws = new WebSocket(url);
    socketRef.current = ws;

    ws.onopen = () => {
      if (socketRef.current !== ws) return;
      opened = true;
      attemptRef.current = 0;
      setAttempt(0);
      setError(null);
      ws.send(JSON.stringify({ type: "config", config: configRef.current }));
      runningRef.current = true;
      timesRef.current = [];
      setPhase("streaming");
      captureLoop(ws);
    };

    ws.onmessage = (event) => {
      if (socketRef.current !== ws) return;
      let msg: { type?: string; detail?: string };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (msg.type === "telemetry") {
        const data = msg as unknown as AttentionTelemetry;
        const now = Date.now();
        timesRef.current = [...timesRef.current, now].filter((t) => now - t <= 3000);
        const t = timesRef.current;
        setFps(t.length > 1 ? ((t.length - 1) * 1000) / (t[t.length - 1] - t[0]) : 0);
        recordTelemetry(data);
        const st = statsRef.current;
        if (data.face_detected) {
          st.scoreSum += data.attention_score;
          st.frames += 1;
        }
        if (data.drowsy_alert || data.yolo_scene?.phone_detected) st.alerts += 1;
        pendingRef.current?.();
        pendingRef.current = null;
      } else if (msg.type === "error") {
        pendingRef.current?.();
        pendingRef.current = null;
      }
    };

    ws.onerror = () => undefined; // onclose follows and decides what to do

    ws.onclose = () => {
      if (socketRef.current !== ws) return;
      socketRef.current = null;
      runningRef.current = false;
      pendingRef.current?.();
      pendingRef.current = null;
      setFps(0);
      if (!wantLiveRef.current || !focusedRef.current) return;

      attemptRef.current += 1;
      const n = attemptRef.current;
      setAttempt(n);
      if (n >= 2 || !opened) {
        setError(
          `Can't reach the AI server at ${cleanBase(urlRef.current)}. ` +
            (prefsRef.current.autoReconnect
              ? "Retrying automatically… Make sure server.py is running and the PC firewall allows the phone (allow-phone-access.cmd)."
              : "Check that server.py is running, then press Start again.")
        );
      }
      if (!prefsRef.current.autoReconnect) {
        wantLiveRef.current = false;
        setPhase("idle");
        return;
      }
      setPhase("reconnecting");
      const delay = Math.min(1000 * 2 ** Math.min(n - 1, 3), 8000);
      retryTimerRef.current = setTimeout(async () => {
        await refreshHealth(); // may auto-switch to another saved server
        connect();
      }, delay);
    };
  };

  /* ---------- Session lifecycle ---------- */

  const finishSession = useCallback(() => {
    const st = statsRef.current;
    if (st.lastTick) st.activeMs += Date.now() - st.lastTick;
    st.lastTick = 0;
    const seconds = Math.round(st.activeMs / 1000);
    if (seconds >= 5) {
      setReport({ seconds, avg: st.frames ? st.scoreSum / st.frames : 0, frames: st.frames, alerts: st.alerts });
    }
  }, []);

  const stop = useCallback(() => {
    const wasLive = wantLiveRef.current;
    wantLiveRef.current = false;
    attemptRef.current = 0;
    setAttempt(0);
    closeSocket();
    setPhase("idle");
    deactivateKeepAwake("live").catch(() => undefined);
    if (wasLive) finishSession();
  }, [closeSocket, finishSession]);

  const start = async () => {
    if (wantLiveRef.current) return;
    tapHaptic();
    setError(null);
    setCamIssue(null);
    setReport(null);
    setNotice(null);
    if (Platform.OS === "web") {
      const res = await requestWebCamera();
      if (!res.ok) {
        setCamIssue(res.issue);
        setError(res.message);
        return;
      }
    }
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setError(
          res.canAskAgain || Platform.OS === "web"
            ? "Camera permission is needed for live tracking. Tap Start and choose Allow."
            : 'Camera access is blocked. Tap "Open Settings" and allow the camera for this app.'
        );
        return;
      }
    }
    statsRef.current = { startedAt: Date.now(), activeMs: 0, lastTick: Date.now(), scoreSum: 0, frames: 0, alerts: 0 };
    goalDoneRef.current = false;
    lastBreakRef.current = 0;
    setElapsed(0);
    wantLiveRef.current = true;
    attemptRef.current = 0;
    if (prefsRef.current.keepAwake) activateKeepAwakeAsync("live").catch(() => undefined);
    connect();
  };

  // Pause when the tab loses focus; resume automatically when it comes back.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      focusedRef.current = true;
      if (wantLiveRef.current) {
        statsRef.current.lastTick = Date.now();
        connect();
      }
      return () => {
        setFocused(false);
        focusedRef.current = false;
        cameraReadyRef.current = false;
        if (wantLiveRef.current) {
          const st = statsRef.current;
          if (st.lastTick) st.activeMs += Date.now() - st.lastTick;
          st.lastTick = 0;
          closeSocket();
          setPhase("paused");
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [closeSocket])
  );

  // Same for the app going to the background and coming back.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (!wantLiveRef.current) return;
      if (s === "active" && focusedRef.current) {
        statsRef.current.lastTick = Date.now();
        connect();
      } else if (s === "background") {
        const st = statsRef.current;
        if (st.lastTick) st.activeMs += Date.now() - st.lastTick;
        st.lastTick = 0;
        closeSocket();
        setPhase("paused");
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeSocket]);

  useEffect(() => () => stop(), [stop]);

  // Session clock, focus goal and eye-break reminders.
  useEffect(() => {
    if (phase !== "streaming") return;
    const id = setInterval(() => {
      const st = statsRef.current;
      const secs = Math.round((st.activeMs + (st.lastTick ? Date.now() - st.lastTick : 0)) / 1000);
      setElapsed(secs);
      const p = prefsRef.current;
      if (p.focusGoalMin && !goalDoneRef.current && secs >= p.focusGoalMin * 60) {
        goalDoneRef.current = true;
        vibrate([0, 120, 80, 120, 80, 240]);
        setNotice({ kind: "ok", message: `Focus goal reached: ${p.focusGoalMin} minutes of live focus. Great work!` });
      }
      if (p.breakReminderMin) {
        const sinceBreak = secs - lastBreakRef.current;
        if (sinceBreak >= p.breakReminderMin * 60) {
          lastBreakRef.current = secs;
          vibrate([0, 200]);
          setNotice({ kind: "info", message: "Eye break: look at something 20 feet (6 m) away for 20 seconds." });
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  const onCameraReady = async () => {
    cameraReadyRef.current = true;
    if (pictureSize) return;
    try {
      const sizes = (await cameraRef.current?.getAvailablePictureSizesAsync()) ?? [];
      const chosen = pickPictureSize(sizes, QUALITY[prefsRef.current.liveQuality].target);
      if (chosen) setPictureSize(chosen);
    } catch {
      // keep default size
    }
  };

  const flip = () => {
    tapHaptic();
    cameraReadyRef.current = false;
    setPictureSize(undefined);
    setFacing((f) => (f === "front" ? "back" : "front"));
  };

  /* ---------- Render ---------- */

  const data = liveTelemetry;
  const live = phase !== "idle";
  const streaming = phase === "streaming";
  const alert = streaming && data
    ? data.yolo_scene?.phone_detected
      ? "Phone in view — put it away to stay focused."
      : data.drowsy_alert
      ? "Your eyes have been closed for a while. Take a short break?"
      : null
    : null;
  const goalSecs = prefs.focusGoalMin * 60;
  const blocked = permission?.granted === false && !permission.canAskAgain;
  const statusText =
    phase === "streaming"
      ? `Live · ${fps.toFixed(1)} fps`
      : phase === "connecting"
      ? "Connecting to the AI server…"
      : phase === "reconnecting"
      ? `Reconnecting… (attempt ${attempt})`
      : phase === "paused"
      ? "Paused — resumes when you return"
      : "Ready";

  return (
    <Screen
      title="Live tracking"
      subtitle={statusText}
      icon="video"
      right={
        <Badge
          label={streaming ? "LIVE" : phase === "idle" ? "Standby" : phase === "paused" ? "Paused" : "Connecting"}
          tone={streaming ? "bad" : phase === "idle" ? "neutral" : "warn"}
          icon={streaming ? "radio" : phase === "idle" ? "pause" : "loader"}
        />
      }
    >
      {error && (
        <Banner
          kind={phase === "reconnecting" ? "warn" : "error"}
          message={error}
          onClose={() => {
            setError(null);
            setCamIssue(null);
          }}
          action={
            camIssue === "insecure" ? (
              <Button
                label="Open web app with camera"
                icon="external-link"
                size="sm"
                onPress={() => Linking.openURL(webAppCameraUrl(backendUrl)).catch(() => undefined)}
              />
            ) : camIssue === "blocked" ? (
              <Button
                label="Reload page"
                icon="rotate-cw"
                size="sm"
                variant="secondary"
                onPress={() => (globalThis as unknown as { location?: { reload(): void } }).location?.reload()}
              />
            ) : blocked && Platform.OS !== "web" ? (
              <Button
                label="Open Settings"
                icon="settings"
                size="sm"
                variant="secondary"
                onPress={() => Linking.openSettings().catch(() => undefined)}
              />
            ) : phase === "reconnecting" ? (
              <Button
                label="Retry now"
                icon="refresh-cw"
                size="sm"
                variant="secondary"
                onPress={() => {
                  attemptRef.current = Math.max(1, attemptRef.current);
                  connect();
                }}
              />
            ) : undefined
          }
        />
      )}

      {notice && <Banner kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}

      {/* Camera stage */}
      <View style={[styles.stage, { maxHeight: width >= 700 ? 620 : 540 }]}>
        {focused && permission?.granted && live ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            mirror={facing === "front"}
            animateShutter={false}
            pictureSize={pictureSize}
            onCameraReady={onCameraReady}
            onMountError={(e) => setError(`Camera error: ${e.message}`)}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <LinearGradient colors={["#141a3d", "#0b1028"]} style={StyleSheet.absoluteFill} />
            <EmptyState
              dark
              icon={insecureWeb ? "lock" : blocked ? "video-off" : "video"}
              title={
                insecureWeb
                  ? "Camera not available on http://"
                  : blocked
                  ? "Camera blocked"
                  : phase === "paused"
                  ? "Paused"
                  : "Camera is off"
              }
              message={
                insecureWeb
                  ? "Browsers only allow the camera on https:// pages. Use the Expo Go app, or open the web app with camera."
                  : blocked
                  ? "Allow camera access for this app in your phone settings."
                  : "Press Start, allow the camera and look at the screen."
              }
              action={
                insecureWeb ? (
                  <Button
                    label="Open web app with camera"
                    icon="external-link"
                    size="sm"
                    onPress={() => Linking.openURL(webAppCameraUrl(backendUrl)).catch(() => undefined)}
                  />
                ) : blocked && Platform.OS !== "web" ? (
                  <Button
                    label="Open Settings"
                    icon="settings"
                    size="sm"
                    variant="secondary"
                    onPress={() => Linking.openSettings().catch(() => undefined)}
                  />
                ) : undefined
              }
            />
          </View>
        )}

        {view === "analysis" && streaming && data?.annotated_image ? (
          <Image
            source={{ uri: data.annotated_image }}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.stage }]}
            resizeMode="contain"
            fadeDuration={0}
          />
        ) : null}

        {/* Face guide while connecting */}
        {live && !streaming && focused && permission?.granted ? <View style={styles.faceGuide} pointerEvents="none" /> : null}

        {/* HUD */}
        {live && (
          <View style={styles.hudTop} pointerEvents="none">
            <View style={styles.hudPill}>
              {streaming ? <PulseDot color="#f43f5e" size={8} /> : <Feather name="loader" size={12} color={colors.white} />}
              <Text style={styles.hudText}>{streaming ? "LIVE" : phase === "paused" ? "PAUSED" : "…"}</Text>
              <Text style={styles.hudMeta}>{mmss(elapsed)}</Text>
            </View>
            <View style={styles.hudPill}>
              <View
                style={[
                  styles.hudDot,
                  { backgroundColor: data?.face_detected ? scoreColor(data.attention_score) : "rgba(255,255,255,0.5)" },
                ]}
              />
              <Text style={styles.hudText}>
                {streaming && data?.face_detected ? `${data.attention_score.toFixed(0)}%` : "No face"}
              </Text>
            </View>
          </View>
        )}

        {/* Stage controls */}
        {live && (
          <View style={styles.hudBottom}>
            {alert ? (
              <View style={styles.alertPill}>
                <Feather name="alert-triangle" size={14} color="#fde68a" />
                <Text style={styles.alertText} numberOfLines={2}>
                  {alert}
                </Text>
              </View>
            ) : null}
            <View style={styles.controlRow}>
              <View style={styles.toggle}>
                {(["analysis", "camera"] as const).map((v) => (
                  <PressableScale
                    key={v}
                    onPress={() => setView(v)}
                    style={[styles.toggleBtn, view === v && styles.toggleBtnOn]}
                    accessibilityRole="button"
                  >
                    <Feather name={v === "analysis" ? "layers" : "eye"} size={13} color={view === v ? colors.accent : colors.white} />
                    <Text style={[styles.toggleText, view === v && { color: colors.accent }]}>
                      {v === "analysis" ? "AI view" : "Camera"}
                    </Text>
                  </PressableScale>
                ))}
              </View>
              {Platform.OS !== "web" ? (
                <PressableScale onPress={flip} style={styles.roundBtn} accessibilityRole="button" accessibilityLabel="Switch camera">
                  <Feather name="refresh-cw" size={17} color={colors.white} />
                </PressableScale>
              ) : null}
            </View>
          </View>
        )}
      </View>

      {/* Start / stop */}
      {live ? (
        <Button label="Stop session" icon="square" variant="danger" size="lg" onPress={stop} />
      ) : (
        <Button label="Start live tracking" icon="play" size="lg" onPress={start} />
      )}

      {/* Session strip */}
      {live && (
        <Card>
          <Grid phone={3} tablet={3}>
            <Stat label="Time" value={mmss(elapsed)} />
            <Stat
              label="Focus"
              value={data?.face_detected ? `${data.attention_score.toFixed(0)}%` : "—"}
              color={data?.face_detected ? scoreColor(data.attention_score) : colors.text}
            />
            <Stat label="Speed" value={`${fps.toFixed(1)} fps`} />
          </Grid>
          {goalSecs > 0 && (
            <View style={{ marginTop: space.sm }}>
              <View style={styles.goalHead}>
                <Text style={type.small}>Focus goal · {prefs.focusGoalMin} min</Text>
                <Text style={[type.small, { color: colors.accent, fontWeight: "700" }]}>
                  {Math.min(100, Math.round((elapsed / goalSecs) * 100))}%
                </Text>
              </View>
              <View style={styles.goalTrack}>
                <LinearGradient
                  colors={gradients.primary}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.goalFill, { width: `${Math.min(100, (elapsed / goalSecs) * 100)}%` }]}
                />
              </View>
            </View>
          )}
        </Card>
      )}

      {/* Session report after stopping */}
      {report && !live && (
        <Card title="Session complete" subtitle="Summary of your last live session" icon="award" iconColors={gradients.green}>
          <Grid phone={2} tablet={4}>
            <Stat label="Duration" value={mmss(report.seconds)} />
            <Stat label="Avg. focus" value={`${report.avg.toFixed(0)}%`} color={scoreColor(report.avg)} />
            <Stat label="Frames" value={report.frames} />
            <Stat label="Alerts" value={report.alerts} color={report.alerts ? colors.bad : colors.text} />
          </Grid>
          <Text style={[type.small, { marginTop: space.sm }]}>
            {report.avg >= 75
              ? "Excellent focus. Keep the same setup next time."
              : report.avg >= 50
              ? "Good session. Fewer distractions will push you higher."
              : "Focus was low. Check lighting, put the phone away and sit facing the screen."}{" "}
            Open Reports for your full AI plan.
          </Text>
        </Card>
      )}

      <KpiGrid data={data} />
      <SignalsCard data={data} title="Live signals" />
      <ScoreAndPose data={data} idleLabel="Standby" />
      <InsightsCard data={data} />
      <ObjectsCard data={data} />

      <Text style={[type.small, { textAlign: "center" }]}>
        Speed depends on your Wi-Fi and computer. Change quality and AI options in Settings.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: "100%",
    aspectRatio: 3 / 4,
    backgroundColor: colors.stage,
    borderRadius: radius.xl,
    overflow: "hidden",
    alignSelf: "center",
  },
  center: { alignItems: "center", justifyContent: "center" },
  faceGuide: {
    position: "absolute",
    top: "16%",
    bottom: "22%",
    left: "16%",
    right: "16%",
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(255,255,255,0.45)",
  },
  hudTop: {
    position: "absolute",
    top: space.md,
    left: space.md,
    right: space.md,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  hudPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.stageSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    height: 30,
  },
  hudDot: { width: 8, height: 8, borderRadius: 4 },
  hudText: { color: colors.white, fontWeight: "800", fontSize: 13, fontVariant: ["tabular-nums"] },
  hudMeta: { color: "rgba(255,255,255,0.75)", fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  hudBottom: { position: "absolute", left: space.md, right: space.md, bottom: space.md, gap: space.sm },
  alertPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(146,64,14,0.85)",
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  alertText: { color: "#fffbeb", fontSize: 13, fontWeight: "600", flex: 1 },
  controlRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  toggle: { flexDirection: "row", backgroundColor: colors.stageSoft, borderRadius: radius.pill, padding: 3 },
  toggleBtn: { flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 12, borderRadius: radius.pill },
  toggleBtnOn: { backgroundColor: colors.white },
  toggleText: { color: colors.white, fontSize: 12, fontWeight: "700" },
  roundBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.stageSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  goalHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  goalTrack: { height: 8, borderRadius: 4, backgroundColor: colors.raised, overflow: "hidden" },
  goalFill: { height: "100%", borderRadius: 4 },
});
