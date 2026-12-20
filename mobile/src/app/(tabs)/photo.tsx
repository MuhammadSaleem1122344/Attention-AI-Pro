import React, { useEffect, useState } from "react";
import { Image, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import {
  DeepModelCard,
  ExpressionCard,
  HistoryList,
  InsightsCard,
  KpiGrid,
  ObjectsCard,
  ResultViewer,
  ScoreAndPose,
  SignalsCard,
} from "@/components/analysis";
import { FadeIn, GradientTile, PressableScale, ScanOverlay } from "@/components/motion";
import { Badge, Banner, Card, Columns, Screen } from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { AnalysisRejected, analyzePhoto } from "@/lib/api";
import { ensureCameraPermission, ensureLibraryPermission, prepareForUpload } from "@/lib/media";
import { colors, glow, gradients, radius, space, type } from "@/lib/theme";

type Notice = { kind: "error" | "warn" | "ok"; message: string } | null;
type Stage = "idle" | "preparing" | "uploading";

const PICK_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  quality: 0.9,
  allowsEditing: false,
  exif: false,
};

function ActionTile({
  icon,
  title,
  subtitle,
  colorsFrom,
  onPress,
  disabled,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  subtitle: string;
  colorsFrom: readonly [string, string, ...string[]];
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[styles.tile, disabled && { opacity: 0.5 }]}
    >
      <GradientTile colors={colorsFrom} size={52} radius={16} style={glow(colorsFrom[0])}>
        <Feather name={icon} size={24} color={colors.white} />
      </GradientTile>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={type.heading}>{title}</Text>
        <Text style={[type.small, { marginTop: 2 }]} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.textFaint} />
    </PressableScale>
  );
}

export default function PhotoScreen() {
  const { backendUrl, config, photoTelemetry, recordTelemetry, history, connection } = useStudio();
  const { width } = useWindowDimensions();
  const [stage, setStage] = useState<Stage>("idle");
  const [notice, setNotice] = useState<Notice>(null);
  const [preview, setPreview] = useState<{ uri: string; ratio: number } | null>(null);
  const [previewH, setPreviewH] = useState(320);
  const busy = stage !== "idle";

  const run = async (asset: ImagePicker.ImagePickerAsset) => {
    setNotice(null);
    setPreview({ uri: asset.uri, ratio: asset.width && asset.height ? asset.width / asset.height : 3 / 4 });
    setStage("preparing");
    try {
      const image = await prepareForUpload(asset);
      setStage("uploading");
      const data = await analyzePhoto(backendUrl, image, config);
      recordTelemetry(data);
      setPreview(null);
      if (data.guard_note) {
        setNotice({ kind: "warn", message: `Analyzed, but: ${data.guard_note} Results may be less accurate.` });
      } else if (data.yolo_scene?.phone_detected) {
        setNotice({ kind: "warn", message: "A phone was detected in the photo." });
      } else if (data.drowsy_alert) {
        setNotice({ kind: "warn", message: "Closed eyes or signs of fatigue were detected." });
      } else {
        setNotice({ kind: "ok", message: "Analysis complete. Scroll down for the full breakdown." });
      }
    } catch (err) {
      setNotice({
        kind: "error",
        message:
          err instanceof AnalysisRejected
            ? `Photo rejected: ${err.message}`
            : `${(err as Error).message}${connection === "offline" ? " Open Settings to set the backend address." : ""}`,
      });
    } finally {
      setStage("idle");
    }
  };

  // Android may destroy the app while the camera is open; recover the photo it took.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    ImagePicker.getPendingResultAsync()
      .then((res) => {
        if (res && "assets" in res && !res.canceled && res.assets?.[0]) run(res.assets[0]);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = async (source: "library" | "camera") => {
    if (busy) return;
    setNotice(null);
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === "camera") {
        if (!(await ensureCameraPermission())) {
          setNotice({ kind: "error", message: "Camera permission is off. Allow it in Settings to take a photo." });
          return;
        }
        result = await ImagePicker.launchCameraAsync({ ...PICK_OPTIONS, cameraType: ImagePicker.CameraType.front });
      } else {
        await ensureLibraryPermission();
        result = await ImagePicker.launchImageLibraryAsync(PICK_OPTIONS);
      }
      if (!result.canceled && result.assets?.[0]) await run(result.assets[0]);
    } catch (err) {
      const msg = (err as Error).message || "";
      setNotice({
        kind: "error",
        message: /camera.*(not available|unavailable)|simulator/i.test(msg)
          ? "No camera is available on this device. Choose a photo from the gallery instead."
          : `Could not open the ${source === "camera" ? "camera" : "gallery"}: ${msg}`,
      });
    }
  };

  const photoHistory = history.filter((h) => h.mode === "photo");
  const data = photoTelemetry;

  return (
    <Screen
      title="Photo analysis"
      subtitle="One clear photo of your face, looking at the screen."
      right={<Badge label="Face check" tone="good" icon="shield" />}
    >
      {/* Capture card */}
      <View style={styles.hero}>
        <LinearGradient
          colors={["rgba(124,92,255,0.28)", "rgba(34,211,238,0.10)", "rgba(255,255,255,0.03)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {preview ? (
          <FadeIn>
            <View
              style={[styles.previewFrame, { aspectRatio: Math.max(0.6, Math.min(1.5, preview.ratio)) }]}
              onLayout={(e) => setPreviewH(e.nativeEvent.layout.height)}
            >
              <Image source={{ uri: preview.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              {busy ? <ScanOverlay height={previewH} /> : null}
              <View style={styles.previewStatus}>
                <Feather name={stage === "preparing" ? "crop" : "upload-cloud"} size={14} color={colors.white} />
                <Text style={styles.previewStatusText}>
                  {stage === "preparing" ? "Optimizing photo…" : "Uploading & analyzing…"}
                </Text>
              </View>
            </View>
            <Text style={[type.small, { textAlign: "center", marginTop: space.md }]}>
              Running face mesh{config.use_yolo ? ", YOLOv8" : ""}
              {config.use_tf ? " and Grad-CAM" : ""}. This can take a few seconds.
            </Text>
          </FadeIn>
        ) : (
          <View style={{ gap: space.md }}>
            <View style={styles.heroHead}>
              <GradientTile colors={gradients.primary} size={44} radius={14}>
                <Feather name="aperture" size={22} color={colors.white} />
              </GradientTile>
              <View style={{ flex: 1 }}>
                <Text style={type.title}>Capture your focus</Text>
                <Text style={type.small}>Good light · face the camera · no sunglasses</Text>
              </View>
            </View>
            <View style={styles.tiles}>
              <ActionTile
                icon="camera"
                title="Take a selfie"
                subtitle="Opens the front camera"
                colorsFrom={gradients.primary}
                onPress={() => pick("camera")}
                disabled={busy}
              />
              <ActionTile
                icon="image"
                title="Choose from gallery"
                subtitle="JPG, PNG or HEIC"
                colorsFrom={gradients.pink}
                onPress={() => pick("library")}
                disabled={busy}
              />
            </View>
            <View style={styles.privacy}>
              <Feather name="lock" size={12} color={colors.textMuted} />
              <Text style={[type.small, { flex: 1 }]}>
                Any picture is analyzed. A clear, front-facing face gives the most accurate result.
              </Text>
            </View>
          </View>
        )}
      </View>

      {notice && <Banner kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}

      {data && (
        <>
          <KpiGrid data={data} />
          <Columns ratio={[1.15, 1]} breakpoint={900}>
            <Card title="Result" subtitle={data.source}>
              <ResultViewer data={data} />
            </Card>
            <ScoreAndPose data={data} idleLabel="Ready" stacked={width >= 900} />
          </Columns>
          <Columns>
            <SignalsCard data={data} />
            <ExpressionCard data={data} />
          </Columns>
          <InsightsCard data={data} />
          <Columns>
            <DeepModelCard data={data} />
            <ObjectsCard data={data} />
          </Columns>
        </>
      )}

      <Card title="Photos this session" right={<Badge label={String(photoHistory.length)} tone="accent" />}>
        <HistoryList rows={photoHistory} empty="No photos analyzed yet. Take a selfie to begin." />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: "rgba(139,123,255,0.35)",
    padding: space.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  heroHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: {
    flexGrow: 1,
    flexBasis: 260,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.inset,
    borderWidth: 1,
    borderColor: colors.border,
  },
  privacy: { flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "center" },
  previewFrame: {
    width: "100%",
    maxHeight: 460,
    alignSelf: "center",
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.inset,
    borderWidth: 1,
    borderColor: "rgba(34,211,238,0.45)",
  },
  previewStatus: {
    position: "absolute",
    left: space.md,
    bottom: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: "rgba(11,16,48,0.8)",
  },
  previewStatusText: { color: colors.white, fontSize: 12, fontWeight: "700" },
});
