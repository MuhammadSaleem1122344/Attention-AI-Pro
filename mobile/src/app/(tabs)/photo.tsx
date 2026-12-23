import React, { useEffect, useState } from "react";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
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
import { Badge, Banner, Button, Card, Columns, Screen, useLayout } from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { AnalysisRejected, analyzePhoto } from "@/lib/api";
import { scoreShareText, shareOnWhatsApp, siteUrl } from "@/lib/share";
import { ensureCameraPermission, ensureLibraryPermission, prepareForUpload } from "@/lib/media";
import { colors, gradients, radius, shadow, space, type } from "@/lib/theme";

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
      <GradientTile colors={colorsFrom} size={52} radius={16}>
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
  const { width } = useLayout();
  const [lastAsset, setLastAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [notice, setNotice] = useState<Notice>(null);
  const [preview, setPreview] = useState<{ uri: string; ratio: number } | null>(null);
  const [previewH, setPreviewH] = useState(320);
  const busy = stage !== "idle";

  const run = async (asset: ImagePicker.ImagePickerAsset) => {
    setNotice(null);
    setLastAsset(asset);
    setPreview({ uri: asset.uri, ratio: asset.width && asset.height ? asset.width / asset.height : 3 / 4 });
    setStage("preparing");
    try {
      const image = await prepareForUpload(asset);
      setStage("uploading");
      const data = await analyzePhoto(backendUrl, image, config);
      recordTelemetry(data);
      setPreview(null);
      setLastAsset(null);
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
            : `${(err as Error).message} ${
                connection === "offline"
                  ? "The phone can't reach the AI server: check Settings → Server, and run allow-phone-access.cmd on the PC."
                  : "Press Retry to try again."
              }`,
      });
    } finally {
      setStage("idle");
      setPreview(null);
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
      subtitle="Selfie or any picture from your gallery"
      icon="camera"
      right={<Badge label="Any photo" tone="good" icon="check" />}
    >
      {/* Capture card */}
      <View style={styles.hero}>
        <LinearGradient
          colors={["#f1efff", "#ffffff", "#eaf6fd"]}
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
                Pictures are analyzed in memory and never saved. A clear, front-facing face gives the best result.
              </Text>
            </View>
          </View>
        )}
      </View>

      {notice && (
        <Banner
          kind={notice.kind}
          message={notice.message}
          onClose={() => setNotice(null)}
          action={
            notice.kind === "error" && lastAsset ? (
              <Button label="Retry upload" icon="refresh-cw" size="sm" variant="secondary" onPress={() => run(lastAsset)} />
            ) : undefined
          }
        />
      )}

      {data && (
        <>
          <KpiGrid data={data} />
          {data.face_detected && (
            <Button
              label="Share my score on WhatsApp"
              icon="message-circle"
              variant="secondary"
              onPress={() =>
                shareOnWhatsApp(scoreShareText(data.attention_score, data.state_label, siteUrl(backendUrl)))
              }
            />
          )}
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
    borderColor: colors.border,
    padding: space.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
    ...(shadow as object),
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
    backgroundColor: colors.surface,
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
    backgroundColor: colors.stage,
    borderWidth: 1,
    borderColor: "rgba(14,165,233,0.45)",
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
    backgroundColor: colors.stageSoft,
  },
  previewStatusText: { color: colors.white, fontSize: 12, fontWeight: "700" },
});
