import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import { FadeIn, GradientTile } from "@/components/motion";
import { Card, IconButton } from "@/components/ui";
import type { ImprovementPlan, Recommendation } from "@/lib/types";
import { colors, gradients, radius, space, type } from "@/lib/theme";

const GRADE_COLOR: Record<string, string> = {
  A: colors.good,
  B: colors.accent2,
  C: colors.warn,
  D: colors.orange,
  E: colors.bad,
};

const PRIORITY: Record<Recommendation["priority"], { fg: string; bg: string }> = {
  high: { fg: colors.bad, bg: colors.badSoft },
  medium: { fg: colors.warn, bg: colors.warnSoft },
  low: { fg: colors.accent2, bg: "rgba(34,211,238,0.14)" },
};

function GradeRing({ grade, score }: { grade: string; score: number }) {
  const size = 104;
  const r = 44;
  const c = 2 * Math.PI * r;
  const color = GRADE_COLOR[grade] ?? colors.accent;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox="0 0 104 104" style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx="52" cy="52" r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={9} fill="none" />
        <Circle
          cx="52"
          cy="52"
          r={r}
          stroke={color}
          strokeWidth={9}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c}`}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(100, score)) / 100)}
        />
      </Svg>
      <Text style={{ color, fontSize: 34, fontWeight: "800" }}>{grade}</Text>
      <Text style={[type.small, { marginTop: -2 }]}>{score.toFixed(0)}/100</Text>
    </View>
  );
}

export function AiPlanCard({
  plan,
  loading,
  onRefresh,
}: {
  plan: ImprovementPlan | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <Card
      title="AI improvement plan"
      subtitle="What to do better, based on your session"
      right={
        loading ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <IconButton icon="refresh-cw" label="Refresh plan" onPress={onRefresh} />
        )
      }
      style={{ borderColor: "rgba(139,123,255,0.35)" }}
    >
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(124,92,255,0.22)", "rgba(34,211,238,0.06)", "transparent"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {!plan ? (
        <Text style={type.body}>
          {loading ? "Building your plan…" : "Could not load the plan. Check the backend connection."}
        </Text>
      ) : (
        <View style={{ gap: space.lg }}>
          <View style={styles.hero}>
            {plan.ready && plan.grade && plan.focus_score != null ? (
              <GradeRing grade={plan.grade} score={plan.focus_score} />
            ) : (
              <GradientTile size={64} radius={20}>
                <Feather name="zap" size={26} color={colors.white} />
              </GradientTile>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.eyebrow}>Overall focus grade</Text>
              <Text style={styles.headline}>{plan.headline}</Text>
            </View>
          </View>

          {plan.strengths.length > 0 && (
            <View style={styles.chips}>
              {plan.strengths.map((s) => (
                <View key={s} style={styles.chip}>
                  <Feather name="check-circle" size={12} color={colors.good} />
                  <Text style={styles.chipText}>{s}</Text>
                </View>
              ))}
            </View>
          )}

          {plan.recommendations.length > 0 && (
            <View style={{ gap: space.sm }}>
              <Text style={type.label}>What to improve, in order of impact</Text>
              {plan.recommendations.map((r, i) => (
                <FadeIn key={r.area} delay={i * 80}>
                  <View style={styles.rec}>
                    <View style={styles.recHead}>
                      <Text style={type.heading}>
                        {i + 1}. {r.area}
                      </Text>
                      <View style={[styles.prio, { backgroundColor: PRIORITY[r.priority].bg }]}>
                        <Text style={[styles.prioText, { color: PRIORITY[r.priority].fg }]}>{r.priority}</Text>
                      </View>
                    </View>
                    <Text style={type.small}>{r.finding}</Text>
                    <Text style={[type.body, { color: colors.text }]}>
                      <Text style={{ color: colors.accent, fontWeight: "700" }}>Do this: </Text>
                      {r.action}
                    </Text>
                    <Text style={[type.small, { color: colors.good }]}>Goal: {r.target}</Text>
                  </View>
                </FadeIn>
              ))}
            </View>
          )}

          <View style={{ gap: space.sm }}>
            <Text style={type.label}>What you need for the best results</Text>
            {plan.requirements.map((q) => (
              <View key={q.item} style={styles.req}>
                <Feather name="check" size={14} color={colors.accent2} style={{ marginTop: 2 }} />
                <Text style={[type.body, { flex: 1 }]}>
                  <Text style={{ color: colors.text, fontWeight: "700" }}>{q.item}: </Text>
                  {q.detail}
                </Text>
              </View>
            ))}
          </View>

          {plan.next_goals.length > 0 && (
            <View style={{ gap: space.sm }}>
              <Text style={type.label}>Goals for your next session</Text>
              {plan.next_goals.map((g, i) => (
                <View key={g} style={styles.goal}>
                  <GradientTile colors={gradients.pink} size={24} radius={12}>
                    <Text style={{ color: colors.white, fontSize: 12, fontWeight: "800" }}>{i + 1}</Text>
                  </GradientTile>
                  <Text style={[type.body, { flex: 1, color: colors.text }]}>{g}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: space.lg },
  eyebrow: { ...type.label, color: colors.accent2 },
  headline: { color: colors.text, fontSize: 16, fontWeight: "700", lineHeight: 22, marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.goodSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: { color: colors.good, fontSize: 12, fontWeight: "600" },
  rec: {
    gap: 6,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.inset,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  prio: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  prioText: { fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  req: { flexDirection: "row", gap: space.sm },
  goal: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
