import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import Svg, { Circle } from "react-native-svg";
import { KpiGrid } from "@/components/analysis";
import { GradientTile, PressableScale } from "@/components/motion";
import {
  Banner,
  Card,
  Grid,
  ListTile,
  Screen,
  SectionLabel,
  Stat,
  StatusDot,
  type IconName,
} from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { cleanBase } from "@/lib/api";
import { serverKind } from "@/lib/prefs";
import { colors, gradients, radius, shadow, space, type } from "@/lib/theme";

const QUICK: { href: "/photo" | "/live" | "/reports" | "/settings"; icon: IconName; label: string; grad: readonly [string, string, ...string[]] }[] = [
  { href: "/photo", icon: "camera", label: "Selfie", grad: gradients.pink },
  { href: "/live", icon: "video", label: "Go live", grad: gradients.primary },
  { href: "/reports", icon: "award", label: "AI plan", grad: gradients.green },
  { href: "/settings", icon: "settings", label: "Settings", grad: gradients.amber },
];

const ENGINES: { icon: IconName; name: string; detail: string; tint: string }[] = [
  { icon: "layers", name: "MediaPipe face mesh", detail: "478 landmarks, iris gaze, blinks", tint: colors.violet },
  { icon: "box", name: "YOLOv8", detail: "Phones and other people in view", tint: "#2563eb" },
  { icon: "activity", name: "TensorFlow Grad-CAM", detail: "Neural focus map", tint: colors.orange },
  { icon: "shield", name: "Face quality check", detail: "Flags unclear faces, analyzes every photo", tint: colors.good },
];

const TIPS = [
  "Put your phone face-down and out of reach — it is the #1 focus breaker.",
  "Every 20 minutes, look 20 feet away for 20 seconds to rest your eyes.",
  "Sit with soft light in front of you, not a bright window behind you.",
  "Work in 25-minute blocks with a 5-minute break between them.",
  "Keep the screen at eye level, about an arm's length away.",
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function ScoreRing({ score }: { score: number | null }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = score == null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  return (
    <View style={{ width: 84, height: 84, alignItems: "center", justifyContent: "center" }}>
      <Svg width={84} height={84} style={StyleSheet.absoluteFill}>
        <Circle cx={42} cy={42} r={r} stroke="rgba(255,255,255,0.22)" strokeWidth={8} fill="none" />
        <Circle
          cx={42}
          cy={42}
          r={r}
          stroke={colors.white}
          strokeWidth={8}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - pct)}
          transform="rotate(-90 42 42)"
        />
      </Svg>
      <Text style={styles.ringValue}>{score == null ? "—" : Math.round(score)}</Text>
      <Text style={styles.ringLabel}>focus</Text>
    </View>
  );
}

export default function HomeScreen() {
  const { connection, backendUrl, refreshHealth, latestTelemetry, summary, latencyMs, serverNotice, clearServerNotice } =
    useStudio();
  const [refreshing, setRefreshing] = useState(false);
  const [hello] = useState(greeting);
  const [tip] = useState(() => TIPS[new Date().getDate() % TIPS.length]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshHealth();
    setRefreshing(false);
  };

  const score = latestTelemetry?.face_detected ? latestTelemetry.attention_score : null;
  const kind = serverKind(backendUrl);

  return (
    <Screen
      title="AttentionAI Pro"
      subtitle={hello}
      icon="eye"
      refreshing={refreshing}
      onRefresh={onRefresh}
      right={<StatusDot state={connection} />}
    >
      {/* Hero */}
      <View style={[styles.hero, shadow as object]}>
        <LinearGradient colors={gradients.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.heroCircleA} />
        <View style={styles.heroCircleB} />
        <View style={styles.heroRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroEyebrow}>Your focus today</Text>
            <Text style={styles.heroTitle}>
              {score == null ? "Let's measure your focus" : score >= 75 ? "You're in the zone" : score >= 50 ? "Good, keep going" : "Time to refocus"}
            </Text>
            <Text style={styles.heroSub}>
              {summary?.total_frames
                ? `${summary.total_frames} analyses · avg ${summary.avg_attention_score}%`
                : "Take a selfie or go live to start."}
            </Text>
          </View>
          <ScoreRing score={score} />
        </View>
        <PressableScale onPress={() => router.navigate("/live")} style={styles.heroCta} accessibilityRole="button">
          <Feather name="play" size={16} color={colors.accent} />
          <Text style={styles.heroCtaText}>Start live tracking</Text>
        </PressableScale>
      </View>

      {/* Quick actions */}
      <View style={styles.quickRow}>
        {QUICK.map((q) => (
          <PressableScale
            key={q.href}
            onPress={() => router.navigate(q.href)}
            accessibilityRole="button"
            accessibilityLabel={q.label}
            style={styles.quick}
          >
            <GradientTile colors={q.grad} size={52} radius={18}>
              <Feather name={q.icon} size={22} color={colors.white} />
            </GradientTile>
            <Text style={styles.quickLabel}>{q.label}</Text>
          </PressableScale>
        ))}
      </View>

      {serverNotice && <Banner kind="info" message={serverNotice} onClose={clearServerNotice} />}

      {/* Connection */}
      <Card>
        <ListTile
          icon={kind.icon}
          iconTint={connection === "online" ? colors.good : connection === "offline" ? colors.bad : colors.warn}
          title={
            connection === "online"
              ? `Connected${latencyMs != null ? ` · ${latencyMs} ms` : ""}`
              : connection === "checking"
              ? "Checking server…"
              : "Server not reachable"
          }
          subtitle={`${kind.label} · ${cleanBase(backendUrl)}`}
          onPress={() => router.navigate("/settings")}
          last
        />
      </Card>

      {connection === "offline" && (
        <Banner
          kind="warn"
          message="The phone can't reach the AI server. On the PC: run server.py, then double-click allow-phone-access.cmd (firewall). Or use a public link in Settings."
        />
      )}

      <View>
        <SectionLabel>This session</SectionLabel>
        <Grid phone={2} tablet={4}>
          <Stat label="Analyses" value={summary?.total_frames ?? 0} />
          <Stat label="Avg. attention" value={`${summary?.avg_attention_score ?? 0}%`} color={colors.accent} />
          <Stat label="Avg. fatigue" value={`${summary?.avg_fatigue_index ?? 0}%`} />
          <Stat
            label="Phone alerts"
            value={summary?.phone_alerts ?? 0}
            color={summary?.phone_alerts ? colors.bad : colors.text}
          />
        </Grid>
      </View>

      <View>
        <SectionLabel>Latest reading</SectionLabel>
        <KpiGrid data={latestTelemetry} />
      </View>

      {/* Tip of the day */}
      <View style={styles.tip}>
        <View style={styles.tipIcon}>
          <Feather name="zap" size={18} color="#b45309" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.tipTitle}>Focus tip of the day</Text>
          <Text style={[type.body, { marginTop: 2 }]}>{tip}</Text>
        </View>
      </View>

      <Card title="AI engines" subtitle="Run on your server — nothing is processed by third parties" icon="cpu">
        {ENGINES.map((e, i) => (
          <ListTile key={e.name} icon={e.icon} iconTint={e.tint} title={e.name} subtitle={e.detail} last={i === ENGINES.length - 1} />
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, overflow: "hidden", padding: space.xl, gap: space.lg },
  heroCircleA: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -70,
    top: -90,
    backgroundColor: "rgba(255,255,255,0.10)",
  },
  heroCircleB: {
    position: "absolute",
    width: 140,
    height: 140,
    borderRadius: 70,
    left: -50,
    bottom: -70,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  heroEyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 12, fontWeight: "700", letterSpacing: 0.4 },
  heroTitle: { color: colors.white, fontSize: 22, fontWeight: "800", letterSpacing: -0.4, marginTop: 4 },
  heroSub: { color: "rgba(255,255,255,0.8)", fontSize: 13, marginTop: 6 },
  heroCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.white,
  },
  heroCtaText: { color: colors.accent, fontWeight: "800", fontSize: 15 },
  ringValue: { color: colors.white, fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
  ringLabel: { color: "rgba(255,255,255,0.75)", fontSize: 10, fontWeight: "700", marginTop: -2 },
  quickRow: { flexDirection: "row", justifyContent: "space-between" },
  quick: { alignItems: "center", gap: 6, width: 72 },
  quickLabel: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  tip: {
    flexDirection: "row",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: "#fff8eb",
    borderWidth: 1,
    borderColor: "#fde6b8",
  },
  tipIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "#fdecc8",
    alignItems: "center",
    justifyContent: "center",
  },
  tipTitle: { fontSize: 14, fontWeight: "800", color: "#92400e" },
});
