import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { KpiGrid } from "@/components/analysis";
import { GradientTile, PressableScale } from "@/components/motion";
import {
  Banner,
  Button,
  Card,
  Columns,
  Grid,
  Screen,
  Stat,
  StatusDot,
  type IconName,
} from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { cleanBase } from "@/lib/api";
import { colors, glow, gradients, radius, space, type } from "@/lib/theme";

const WS_GRADIENTS = [gradients.primary, gradients.pink, gradients.green] as const;
const ENGINE_GRADIENTS = [gradients.violet, gradients.cyan, gradients.pink, gradients.green] as const;

const WORKSPACES: { href: "/photo" | "/live" | "/reports"; icon: IconName; title: string; desc: string }[] = [
  {
    href: "/photo",
    icon: "image",
    title: "Photo analysis",
    desc: "Take or choose a face photo for a full report: score, head pose, Grad-CAM and objects.",
  },
  {
    href: "/live",
    icon: "video",
    title: "Live tracking",
    desc: "Stream the front camera to the backend and watch attention and fatigue update in real time.",
  },
  {
    href: "/reports",
    icon: "file-text",
    title: "Reports",
    desc: "Session trend, history and a shareable PDF report.",
  },
];

const ENGINES: { icon: IconName; name: string; detail: string }[] = [
  { icon: "layers", name: "MediaPipe face mesh", detail: "478 landmarks, iris gaze, blinks, expressions" },
  { icon: "box", name: "YOLOv8", detail: "Phones and other people in view" },
  { icon: "activity", name: "TensorFlow Grad-CAM", detail: "MobileNetV2 activation map" },
  { icon: "shield", name: "User-face check", detail: "Rejects photos without a clear user face" },
];

export default function HomeScreen() {
  const { connection, backendUrl, refreshHealth, latestTelemetry, summary } = useStudio();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshHealth();
    setRefreshing(false);
  };

  return (
    <Screen
      title="AttentionAI Pro"
      subtitle="Attention, gaze and fatigue analysis"
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <PressableScale
        onPress={() => router.navigate("/settings")}
        accessibilityRole="button"
        accessibilityLabel="Backend connection settings"
        style={styles.connection}
      >
        <StatusDot state={connection} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.connTitle}>
            {connection === "online"
              ? "Backend connected"
              : connection === "checking"
              ? "Checking backend…"
              : "Backend not reachable"}
          </Text>
          <Text style={styles.connUrl} numberOfLines={1}>
            {cleanBase(backendUrl)}
          </Text>
        </View>
        <Feather name="chevron-right" size={18} color={colors.textFaint} />
      </PressableScale>

      {connection === "offline" && (
        <Banner
          kind="warn"
          message="Start the backend on your computer with HOST=0.0.0.0, make sure the phone is on the same Wi-Fi, then set the address in Settings."
        />
      )}

      <Columns ratio={[1.3, 1]}>
        <Card padded={false} style={{ borderColor: "rgba(139,123,255,0.35)" }}>
          <LinearGradient
            colors={["rgba(124,92,255,0.35)", "rgba(34,211,238,0.12)", "rgba(244,114,182,0.08)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.hero}>
            <GradientTile size={48} radius={16} style={[{ marginBottom: space.sm }, glow(colors.accent)]}>
              <Feather name="eye" size={24} color={colors.white} />
            </GradientTile>
            <Text style={type.title}>Start an analysis</Text>
            <Text style={type.body}>
              Use a single photo for a detailed breakdown, or the live camera to track focus over time.
            </Text>
            <View style={styles.heroActions}>
              <Button label="Analyze a photo" icon="camera" onPress={() => router.navigate("/photo")} style={{ flexGrow: 1 }} />
              <Button
                label="Go live"
                icon="video"
                variant="secondary"
                onPress={() => router.navigate("/live")}
                style={{ flexGrow: 1 }}
              />
            </View>
          </View>
        </Card>

        <Card title="This session">
          <Grid phone={2} tablet={2}>
            <Stat label="Analyses" value={summary?.total_frames ?? 0} />
            <Stat label="Avg. attention" value={`${summary?.avg_attention_score ?? 0}%`} />
            <Stat label="Avg. fatigue" value={`${summary?.avg_fatigue_index ?? 0}%`} />
            <Stat
              label="Phone alerts"
              value={summary?.phone_alerts ?? 0}
              color={summary?.phone_alerts ? colors.bad : colors.text}
            />
          </Grid>
        </Card>
      </Columns>

      <View>
        <Text style={[type.label, { marginBottom: space.sm }]}>Latest reading</Text>
        <KpiGrid data={latestTelemetry} />
      </View>

      <View>
        <Text style={[type.label, { marginBottom: space.sm }]}>Workspaces</Text>
        <Grid phone={1} tablet={3} gap={space.md}>
          {WORKSPACES.map((w, i) => (
            <PressableScale
              key={w.href}
              onPress={() => router.navigate(w.href)}
              accessibilityRole="button"
              style={styles.workspace}
            >
              <GradientTile colors={WS_GRADIENTS[i % 3]} size={44} radius={14}>
                <Feather name={w.icon} size={20} color={colors.white} />
              </GradientTile>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={type.heading}>{w.title}</Text>
                <Text style={[type.small, { marginTop: 3, lineHeight: 17 }]}>{w.desc}</Text>
              </View>
              <Feather name="arrow-right" size={16} color={colors.textMuted} />
            </PressableScale>
          ))}
        </Grid>
      </View>

      <Card title="Processing pipeline" subtitle="Runs on the backend; nothing is processed on the phone">
        <Grid phone={1} tablet={2} gap={space.md}>
          {ENGINES.map((e, i) => (
            <View key={e.name} style={styles.engine}>
              <GradientTile colors={ENGINE_GRADIENTS[i % 4]} size={32} radius={10}>
                <Feather name={e.icon} size={15} color={colors.white} />
              </GradientTile>
              <View style={{ flex: 1 }}>
                <Text style={styles.engineName}>{e.name}</Text>
                <Text style={type.small}>{e.detail}</Text>
              </View>
            </View>
          ))}
        </Grid>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  connection: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  connTitle: { color: colors.text, fontSize: 14, fontWeight: "600" },
  connUrl: { color: colors.textMuted, fontSize: 12, marginTop: 1 },
  hero: { padding: space.xl, gap: space.sm },
  heroActions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.md },
  workspace: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    minHeight: 88,
  },
  engine: {
    flexDirection: "row",
    gap: space.md,
    alignItems: "center",
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.inset,
  },
  engineName: { color: colors.text, fontSize: 14, fontWeight: "600", marginBottom: 2 },
});
