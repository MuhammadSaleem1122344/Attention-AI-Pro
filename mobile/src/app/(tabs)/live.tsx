import React, { useCallback, useEffect, useRef, useState } from "react";
import { Image, Linking, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import { File } from "expo-file-system";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import {
  InsightsCard,
  KpiGrid,
  ObjectsCard,
  ScoreAndPose,
  SignalsCard,
} from "@/components/analysis";
import {
  Badge,
  Banner,
  Button,
  Card,
  Columns,
  EmptyState,
  Screen,
  Segmented,
} from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { cleanBase, toWebSocketUrl } from "@/lib/api";
import { colors, radius, scoreColor, space, type } from "@/lib/theme";
import type { AttentionTelemetry } from "@/lib/types";

type StreamState = "idle" | "connecting" | "streaming";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pick a capture size near 640 px so frames stay small and fast to send. */
function pickPictureSize(sizes: string[]): string | undefined {
  const parsed = sizes
    .map((s) => {
      const m = /^(\d+)x(\d+)$/.exec(s);
      return m ? { s, max: Math.max(Number(m[1]), Number(m[2])) } : null;
    })
    .filter((x): x is { s: string; max: number } => !!x && x.max >= 480);
  if (parsed.length === 0) return undefined;
  parsed.sort((a, b) => Math.abs(a.max - 640) - Math.abs(b.max - 640));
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

export default function LiveScreen() {
  const { backendUrl, config, liveTelemetry, recordTelemetry } = useStudio();
  const [permission, requestPermission] = useCameraPermissions();
  const { width } = useWindowDimensions();

  const [focused, setFocused] = useState(true);
  const [state, setState] = useState<StreamState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [fps, setFps] = useState(0);
  const [view, setView] = useState<"analysis" | "camera">("analysis");
  const [pictureSize, setPictureSize] = useState<string | undefined>();
  const [cameraReady, setCameraReady] = useState(false);

  const cameraRef = useRef<CameraView | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const runningRef = useRef(false);
  const cameraReadyRef = useRef(false);
  const pendingRef = useRef<(() => void) | null>(null);
  const timesRef = useRef<number[]>([]);
  const configRef = useRef(config);

  const stop = useCallback(() => {
    runningRef.current = false;
    pendingRef.current?.();
    pendingRef.current = null;
    const ws = socketRef.current;
    socketRef.current = null;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
    timesRef.current = [];
    setFps(0);
    setState("idle");
    deactivateKeepAwake("live").catch(() => undefined);
  }, []);

  // Release the camera and socket when leaving the tab.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        cameraReadyRef.current = false;
        setCameraReady(false);
        stop();
      };
    }, [stop])
  );

  useEffect(() => () => stop(), [stop]);

  // Push settings changes to an open stream.
  useEffect(() => {
    configRef.current = config;
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "config", config }));
    }
  }, [config]);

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
        const pic = await cam.takePictureAsync({ quality: 0.4, base64: true, shutterSound: false });
        uri = pic.uri;
        base64 = pic.base64;
      } catch {
        await sleep(250);
        continue;
      }
      deleteQuietly(uri);
      if (!base64 || !runningRef.current || ws.readyState !== WebSocket.OPEN) continue;

      const reply = new Promise<void>((resolve) => {
        pendingRef.current = resolve;
        setTimeout(resolve, 8000);
      });
      ws.send(JSON.stringify({ type: "frame", image: `data:image/jpeg;base64,${base64}` }));
      await reply;
    }
  };

  const start = async () => {
    if (state !== "idle") return;
    setError(null);
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setError(
          res.canAskAgain || Platform.OS === "web"
            ? "Camera permission is needed for live tracking."
            : "Camera access is blocked. Tap \"Open Settings\" below and allow the camera."
        );
        return;
      }
    }

    setState("connecting");
    const url = toWebSocketUrl(backendUrl);
    const ws = new WebSocket(url);
    socketRef.current = ws;

    ws.onopen = () => {
      if (socketRef.current !== ws) return;
      ws.send(JSON.stringify({ type: "config", config: configRef.current }));
      runningRef.current = true;
      timesRef.current = [];
      setState("streaming");
      activateKeepAwakeAsync("live").catch(() => undefined);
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
        const now = Date.now();
        timesRef.current = [...timesRef.current, now].filter((t) => now - t <= 3000);
        const t = timesRef.current;
        setFps(t.length > 1 ? ((t.length - 1) * 1000) / (t[t.length - 1] - t[0]) : 0);
        recordTelemetry(msg as unknown as AttentionTelemetry);
        pendingRef.current?.();
        pendingRef.current = null;
      } else if (msg.type === "error") {
        setError(msg.detail || "The backend could not process a frame.");
        pendingRef.current?.();
        pendingRef.current = null;
      }
    };

    ws.onerror = () => {
      if (socketRef.current !== ws) return;
      setError(`Could not connect to ${cleanBase(backendUrl)}. Check that the backend is running.`);
      stop();
    };

    ws.onclose = () => {
      if (socketRef.current === ws) stop();
    };
  };

  const onCameraReady = async () => {
    cameraReadyRef.current = true;
    setCameraReady(true);
    if (pictureSize) return;
    try {
      const sizes = (await cameraRef.current?.getAvailablePictureSizesAsync()) ?? [];
      const chosen = pickPictureSize(sizes);
      if (chosen) setPictureSize(chosen);
    } catch {
      // keep default size
    }
  };

  const data = liveTelemetry;
  const streaming = state === "streaming";
  const alert = streaming && data
    ? data.yolo_scene?.phone_detected
      ? "Phone in view — put it away to stay focused."
      : data.drowsy_alert
      ? "Your eyes have been closed for a while. Take a short break?"
      : null
    : null;

  const stageMaxH = width >= 900 ? 620 : 520;

  const stage = (
    <Card padded={false}>
      <View style={[styles.stage, { maxHeight: stageMaxH }]}>
        {focused && permission?.granted ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing="front"
            animateShutter={false}
            pictureSize={pictureSize}
            onCameraReady={onCameraReady}
            onMountError={(e) => setError(`Camera error: ${e.message}`)}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <EmptyState
              icon="video-off"
              title={permission?.granted === false && !permission.canAskAgain ? "Camera blocked" : "Camera off"}
              message={
                permission?.granted === false && !permission.canAskAgain
                  ? "Allow camera access for this app in your phone settings."
                  : "Press Start to open the front camera and begin tracking."
              }
              action={
                permission?.granted === false && !permission.canAskAgain && Platform.OS !== "web" ? (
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
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}
            resizeMode="contain"
            fadeDuration={0}
          />
        ) : null}

        {streaming && (
          <View style={styles.hudTop} pointerEvents="none">
            <View style={styles.hudPill}>
              <View
                style={[
                  styles.hudDot,
                  { backgroundColor: data?.face_detected ? scoreColor(data.attention_score) : colors.textFaint },
                ]}
              />
              <Text style={styles.hudScore}>
                {data?.face_detected ? `${data.attention_score.toFixed(0)}%` : "No face"}
              </Text>
            </View>
            <View style={styles.hudPill}>
              <Text style={styles.hudMeta}>
                {fps.toFixed(1)} fps · {data ? `${Math.round(data.latency_ms)} ms` : "— ms"}
              </Text>
            </View>
          </View>
        )}

        {alert && (
          <View style={styles.hudBottom} pointerEvents="none">
            <Banner kind="warn" message={alert} />
          </View>
        )}
      </View>

      <View style={styles.controls}>
        {state === "idle" ? (
          <Button
            label="Start live tracking"
            icon="play"
            onPress={start}
            size="lg"
            style={{ flexGrow: 1 }}
          />
        ) : (
          <Button
            label={state === "connecting" ? "Connecting…" : "Stop"}
            icon="square"
            variant="danger"
            onPress={stop}
            loading={state === "connecting"}
            size="lg"
            style={{ flexGrow: 1 }}
          />
        )}
        <View style={{ flexGrow: 1, flexBasis: 200, justifyContent: "center" }}>
          <Segmented
            options={[
              { value: "analysis", label: "Analysis view" },
              { value: "camera", label: "Camera only" },
            ]}
            value={view}
            onChange={setView}
          />
        </View>
      </View>
    </Card>
  );

  return (
    <Screen
      title="Live tracking"
      subtitle="Front camera, streamed to the backend over WebSocket."
      right={
        <Badge
          label={streaming ? "Live" : state === "connecting" ? "Connecting" : "Standby"}
          tone={streaming ? "good" : state === "connecting" ? "warn" : "neutral"}
          icon={streaming ? "radio" : "pause"}
        />
      }
    >
      {error && <Banner kind="error" message={error} onClose={() => setError(null)} />}

      <Columns ratio={[1.1, 1]} breakpoint={900}>
        {stage}
        <View style={{ gap: space.lg }}>
          <KpiGrid data={data} />
          <SignalsCard data={data} title="Live signals" />
        </View>
      </Columns>

      <ScoreAndPose data={data} idleLabel="Standby" />

      <Columns>
        <InsightsCard data={data} />
        <ObjectsCard data={data} />
      </Columns>

      <Text style={[type.small, { textAlign: "center" }]}>
        {cameraReady || !streaming
          ? `The frame rate depends on your Wi-Fi and computer. YOLOv8 and Grad-CAM run every ${config.heavy_interval} frame${config.heavy_interval === 1 ? "" : "s"}; change this in Settings.`
          : "Starting camera…"}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: "100%",
    aspectRatio: 3 / 4,
    backgroundColor: colors.bgDeep,
    overflow: "hidden",
    alignSelf: "center",
  },
  center: { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(7,10,34,0.6)" },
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
    backgroundColor: "rgba(11,16,48,0.8)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    height: 28,
  },
  hudDot: { width: 8, height: 8, borderRadius: 4 },
  hudScore: { color: colors.text, fontWeight: "700", fontSize: 14, fontVariant: ["tabular-nums"] },
  hudMeta: { color: colors.textSecondary, fontSize: 12, fontVariant: ["tabular-nums"] },
  hudBottom: { position: "absolute", left: space.md, right: space.md, bottom: space.md },
  controls: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    padding: space.lg,
  },
});
