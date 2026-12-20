import React, { useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { HeadPoseView, ScoreGauge, SignalBars } from "@/components/charts";
import {
  Badge,
  Banner,
  BulletList,
  Card,
  Columns,
  Grid,
  Segmented,
  SectionLabel,
  Stat,
} from "@/components/ui";
import { colors, fatigueColor, radius, scoreColor, space, type } from "@/lib/theme";
import type { AttentionTelemetry, HistoryRow } from "@/lib/types";

const signed = (v: number) => `${v >= 0 ? "+" : ""}${v}°`;

/* ---------- KPI row ---------- */

export function KpiGrid({ data }: { data: AttentionTelemetry | null }) {
  const detected = data?.face_detected ?? false;
  const score = data?.attention_score ?? 0;
  return (
    <Grid phone={2} tablet={4}>
      <Stat
        label="Attention"
        value={data ? (detected ? `${score.toFixed(1)}%` : "No face") : "—"}
        color={data && detected ? scoreColor(score) : colors.textSecondary}
        hint={data?.state_label ?? "Waiting for input"}
      />
      <Stat
        label="Fatigue"
        value={data ? `${data.fatigue_index.toFixed(1)}%` : "—"}
        color={data ? fatigueColor(data.fatigue_index) : colors.text}
        hint={`${data?.blink_count ?? 0} blinks`}
      />
      <Stat
        label="Focus persona"
        value={data?.focus_persona ?? "—"}
        hint={data ? `Stability ${data.stability_score.toFixed(0)}%` : "Stability —"}
      />
      <Stat
        label="Posture"
        value={data?.posture_distance ?? "—"}
        hint={data?.quality ? `${data.quality.quality_label} image` : "Image quality —"}
      />
    </Grid>
  );
}

/* ---------- Score + pose ---------- */

export function ScoreAndPose({
  data,
  idleLabel,
  stacked,
}: {
  data: AttentionTelemetry | null;
  idleLabel: string;
  stacked?: boolean;
}) {
  const pose = data?.gaze_pose ?? null;
  const scoreCard = (
      <Card title="Attention score">
        <ScoreGauge score={data?.attention_score ?? 0} label={data?.state_label ?? idleLabel} />
        <View style={{ marginTop: space.md }}>
          <Grid phone={2} tablet={2}>
            <Stat label="Gaze" value={pose?.gaze_direction ?? "—"} />
            <Stat label="EAR / MAR" value={pose ? `${pose.avg_ear} / ${pose.mar}` : "—"} />
          </Grid>
        </View>
      </Card>
  );
  const poseCard = (
      <Card
        title="Head pose & gaze"
        right={<Badge label={pose ? "Measured" : "No data"} tone={pose ? "accent" : "neutral"} />}
      >
        <HeadPoseView pose={pose} score={data?.attention_score ?? 0} />
        <View style={{ marginTop: space.md }}>
          <Grid phone={3} tablet={3}>
            <Stat label="Yaw" value={pose ? signed(pose.yaw) : "—"} />
            <Stat label="Pitch" value={pose ? signed(pose.pitch) : "—"} />
            <Stat label="Roll" value={pose ? signed(pose.roll) : "—"} />
          </Grid>
        </View>
      </Card>
  );
  return stacked ? (
    <View style={{ gap: space.lg }}>
      {scoreCard}
      {poseCard}
    </View>
  ) : (
    <Columns>
      {scoreCard}
      {poseCard}
    </Columns>
  );
}

/* ---------- Result image viewer ---------- */

type View_ = "overlay" | "original" | "gradcam" | "saliency";

export function ResultViewer({ data }: { data: AttentionTelemetry }) {
  const options = useMemo(() => {
    const o: { value: View_; label: string }[] = [{ value: "overlay", label: "Result" }];
    if (data.original_image) o.push({ value: "original", label: "Original" });
    if (data.gradcam_image) o.push({ value: "gradcam", label: "Grad-CAM" });
    if (data.saliency_image) o.push({ value: "saliency", label: "Saliency" });
    return o;
  }, [data]);
  const [view, setView] = useState<View_>("overlay");
  const active = options.some((o) => o.value === view) ? view : "overlay";

  const src =
    active === "original"
      ? data.original_image
      : active === "gradcam"
      ? data.gradcam_image
      : active === "saliency"
      ? data.saliency_image
      : data.annotated_image;

  return (
    <View style={{ gap: space.md }}>
      {options.length > 1 && <Segmented options={options} value={active} onChange={setView} />}
      <AspectImage uri={src ?? data.annotated_image} />
    </View>
  );
}

export function AspectImage({ uri, maxHeight = 520 }: { uri: string; maxHeight?: number }) {
  const [ratio, setRatio] = useState(4 / 3);
  return (
    <View style={styles.imageFrame}>
      <Image
        source={{ uri }}
        onLoad={(e) => {
          const s = e.nativeEvent.source;
          if (s?.width && s?.height) setRatio(s.width / s.height);
        }}
        style={{ width: "100%", aspectRatio: ratio, maxHeight }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/* ---------- Detail cards ---------- */

export function InsightsCard({ data }: { data: AttentionTelemetry | null }) {
  return (
    <Card title="What the model saw">
      <Columns breakpoint={600}>
        <View>
          <SectionLabel>Reasons</SectionLabel>
          <BulletList items={data?.reasons} empty="Reasons appear after an analysis." />
        </View>
        <View>
          <SectionLabel>Coaching tips</SectionLabel>
          <BulletList items={data?.coaching_tips} empty="Tips appear after an analysis." />
        </View>
      </Columns>
    </Card>
  );
}

export function SignalsCard({ data, title = "Signal contributions" }: { data: AttentionTelemetry | null; title?: string }) {
  return (
    <Card title={title} subtitle="How each signal affects the attention score">
      <SignalBars data={data?.component_scores} />
    </Card>
  );
}

export function ExpressionCard({ data }: { data: AttentionTelemetry | null }) {
  const expr = data?.expression;
  return (
    <Card
      title="Expression"
      right={expr ? <Badge label={expr.dominant} tone="accent" /> : undefined}
    >
      <SignalBars data={expr?.scores} color={colors.good} empty="No expression data yet." />
      {expr?.region_attention_share && Object.keys(expr.region_attention_share).length > 0 && (
        <View style={{ marginTop: space.xl }}>
          <SectionLabel>Attention by face region</SectionLabel>
          <SignalBars data={expr.region_attention_share} color={colors.violet} />
        </View>
      )}
    </Card>
  );
}

export function DeepModelCard({ data }: { data: AttentionTelemetry | null }) {
  const tf = data?.tf_attention;
  return (
    <Card title="Grad-CAM (TensorFlow)" subtitle="MobileNetV2 activation analysis">
      {tf ? (
        <>
          <Grid phone={3} tablet={3}>
            <Stat label="Engagement" value={`${tf.deep_engagement_score}%`} />
            <Stat label="Clarity" value={`${tf.face_clarity_score}%`} />
            <Stat label="Upper face" value={`${Math.round(tf.upper_face_focus_ratio * 100)}%`} />
          </Grid>
          {tf.summary_note ? <Text style={[type.body, { marginTop: space.xs }]}>{tf.summary_note}</Text> : null}
        </>
      ) : (
        <Text style={[type.body, { color: colors.textFaint }]}>
          Turn on Grad-CAM in Settings to see deep-model scores.
        </Text>
      )}
    </Card>
  );
}

export function ObjectsCard({ data }: { data: AttentionTelemetry | null }) {
  const yolo = data?.yolo_scene;
  if (!yolo) {
    return (
      <Card title="Workspace objects (YOLOv8)">
        <Text style={[type.body, { color: colors.textFaint }]}>
          Turn on YOLOv8 in Settings to check the workspace for phones and other people.
        </Text>
      </Card>
    );
  }
  return (
    <Card title="Workspace objects (YOLOv8)">
      <View style={{ gap: space.md }}>
        {yolo.phone_detected ? (
          <Banner kind="error" message="A phone is visible in the frame." />
        ) : yolo.multi_person_present ? (
          <Banner kind="warn" message={`${yolo.people_count} people are in the frame.`} />
        ) : (
          <Banner kind="ok" message="No distracting objects found." />
        )}
        <Grid phone={3} tablet={3}>
          <Stat label="People" value={yolo.people_count} />
          <Stat label="Distractors" value={yolo.distractor_labels.length || "None"} />
          <Stat
            label="Penalty"
            value={`−${yolo.distraction_penalty}`}
            color={yolo.distraction_penalty > 0 ? colors.bad : colors.text}
          />
        </Grid>
        {yolo.objects.length > 0 && (
          <View>
            {yolo.objects.map((o, i) => (
              <View key={`${o.label}-${i}`} style={[styles.listRow, i > 0 && styles.listDivider]}>
                <Feather
                  name={o.category === "distractor" ? "alert-circle" : o.category === "person" ? "user" : "box"}
                  size={16}
                  color={o.category === "distractor" ? colors.bad : o.category === "person" ? colors.accent : colors.textMuted}
                />
                <Text style={[styles.listTitle, { flex: 1 }]} numberOfLines={1}>
                  {o.label}
                </Text>
                <Text style={type.small}>{o.category}</Text>
                <Text style={styles.listValue}>{(o.confidence * 100).toFixed(0)}%</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </Card>
  );
}

/* ---------- History ---------- */

export function HistoryList({ rows, empty }: { rows: HistoryRow[]; empty: string }) {
  if (rows.length === 0) {
    return <Text style={[type.body, { color: colors.textFaint }]}>{empty}</Text>;
  }
  return (
    <View>
      {rows.map((r, i) => (
        <View key={r.idx} style={[styles.historyRow, i > 0 && styles.listDivider]}>
          <View style={[styles.historyIcon]}>
            <Feather name={r.mode === "photo" ? "image" : "video"} size={15} color={colors.textMuted} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.listTitle} numberOfLines={1}>
              {r.state} · {r.persona}
            </Text>
            <Text style={type.small} numberOfLines={1}>
              #{r.idx} · {r.mode === "photo" ? r.source : "Live"} · gaze {r.gaze} · {r.latency_ms} ms
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[styles.listValue, { color: scoreColor(r.score) }]}>{r.score.toFixed(1)}%</Text>
            <Text style={type.small}>fatigue {r.fatigue.toFixed(0)}%</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  imageFrame: {
    backgroundColor: colors.inset,
    borderRadius: radius.md,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  listRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 10 },
  listDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  listTitle: { color: colors.text, fontSize: 14, fontWeight: "500" },
  listValue: { color: colors.text, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  historyRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 12 },
  historyIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.raised,
    alignItems: "center",
    justifyContent: "center",
  },
});
