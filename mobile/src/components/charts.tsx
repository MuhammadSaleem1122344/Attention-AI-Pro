import React, { useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Ellipse, Line, Path, Polyline, Text as SvgText } from "react-native-svg";
import { colors, scoreColor, space, type } from "@/lib/theme";
import type { GazePoseData, TimelinePoint } from "@/lib/types";

/* ---------- Score gauge ---------- */

const ARC_LEN = 270.18;

export function ScoreGauge({
  score,
  label,
  size = 220,
}: {
  score: number;
  label: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, score || 0));
  const offset = ARC_LEN * (1 - clamped / 100);
  return (
    <View
      style={{ alignItems: "center" }}
      accessible
      accessibilityLabel={`Attention ${clamped.toFixed(1)} percent, ${label}`}
    >
      <Svg width={size} height={size * 0.6} viewBox="0 0 220 132">
        <Path
          d="M 24 120 A 86 86 0 0 1 196 120"
          fill="none"
          stroke={colors.raised}
          strokeWidth={12}
          strokeLinecap="round"
        />
        <Path
          d="M 24 120 A 86 86 0 0 1 196 120"
          fill="none"
          stroke={scoreColor(clamped)}
          strokeWidth={12}
          strokeLinecap="round"
          strokeDasharray={`${ARC_LEN}`}
          strokeDashoffset={offset}
        />
        <SvgText
          x="110"
          y="98"
          textAnchor="middle"
          fill={colors.text}
          fontSize="30"
          fontWeight="700"
        >
          {`${clamped.toFixed(1)}%`}
        </SvgText>
        <SvgText x="110" y="120" textAnchor="middle" fill={colors.textMuted} fontSize="12">
          {label}
        </SvgText>
      </Svg>
    </View>
  );
}

/* ---------- Head pose wireframe ---------- */

type P3 = { x: number; y: number; z: number };

const HEAD_VERTS: P3[] = [
  { x: 0, y: -56, z: 18 }, { x: 40, y: -40, z: 14 }, { x: 46, y: 4, z: 12 },
  { x: 30, y: 46, z: 16 }, { x: 0, y: 62, z: 22 }, { x: -30, y: 46, z: 16 },
  { x: -46, y: 4, z: 12 }, { x: -40, y: -40, z: 14 },
  { x: 0, y: -52, z: -28 }, { x: 40, y: -22, z: -28 }, { x: 34, y: 34, z: -26 },
  { x: -34, y: 34, z: -26 }, { x: -40, y: -22, z: -28 },
  { x: -18, y: -12, z: 30 }, { x: 18, y: -12, z: 30 }, { x: 0, y: 8, z: 42 },
  { x: -16, y: 30, z: 26 }, { x: 16, y: 30, z: 26 },
];

const HEAD_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0],
  [8, 9], [9, 10], [10, 11], [11, 12], [12, 8],
  [0, 8], [1, 9], [3, 10], [5, 11], [7, 12],
  [13, 15], [14, 15], [13, 14], [16, 17], [15, 16], [15, 17],
];

export function HeadPoseView({
  pose,
  score = 0,
  height = 190,
}: {
  pose: GazePoseData | null;
  score?: number;
  height?: number;
}) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const h = height;

  const yaw = ((pose?.yaw ?? 0) * Math.PI) / 180;
  const pitch = ((pose?.pitch ?? 0) * Math.PI) / 180;
  const roll = ((pose?.roll ?? 0) * Math.PI) / 180;
  const fit = Math.min(w || 1, h) / 170;

  const rotate = (p: P3): P3 => {
    const y1 = p.y * Math.cos(pitch) - p.z * Math.sin(pitch);
    const z1 = p.z * Math.cos(pitch) + p.y * Math.sin(pitch);
    const x2 = p.x * Math.cos(yaw) + z1 * Math.sin(yaw);
    const z2 = z1 * Math.cos(yaw) - p.x * Math.sin(yaw);
    const x3 = x2 * Math.cos(roll) - y1 * Math.sin(roll);
    const y3 = y1 * Math.cos(roll) + x2 * Math.sin(roll);
    return { x: x3, y: y3, z: z2 };
  };
  const project = (p: P3) => {
    const s = 240 / (240 + p.z + 120);
    return { x: w / 2 + p.x * s * 1.45 * fit, y: h / 2 + p.y * s * 1.45 * fit };
  };

  const pts = HEAD_VERTS.map(rotate).map(project);
  const stroke = pose ? scoreColor(score) : colors.textFaint;
  const ray = project(rotate({ x: (pose?.gaze_x ?? 0) * 55, y: -12 + (pose?.gaze_y ?? 0) * 45, z: 110 }));
  const eyeMid = { x: (pts[13].x + pts[14].x) / 2, y: (pts[13].y + pts[14].y) / 2 };
  const ringR = Math.min(w || 1, h) * 0.42;

  return (
    <View
      onLayout={onLayout}
      style={{ height: h, width: "100%" }}
      accessible
      accessibilityLabel={
        pose
          ? `Head pose yaw ${pose.yaw}, pitch ${pose.pitch}, roll ${pose.roll} degrees`
          : "Head pose, waiting for data"
      }
    >
      {w > 0 && (
        <Svg width={w} height={h}>
          <Ellipse cx={w / 2} cy={h / 2} rx={ringR} ry={ringR} stroke={colors.border} fill="none" />
          <Ellipse cx={w / 2} cy={h / 2} rx={ringR} ry={ringR * 0.3} stroke={colors.border} fill="none" />
          {HEAD_EDGES.map(([a, b], i) => (
            <Line
              key={i}
              x1={pts[a].x}
              y1={pts[a].y}
              x2={pts[b].x}
              y2={pts[b].y}
              stroke={stroke}
              strokeWidth={1.5}
            />
          ))}
          {pose && (
            <>
              <Line x1={eyeMid.x} y1={eyeMid.y} x2={ray.x} y2={ray.y} stroke={colors.accent} strokeWidth={2} />
              <Circle cx={ray.x} cy={ray.y} r={3.5} fill={colors.accent} />
            </>
          )}
          <Circle cx={pts[13].x} cy={pts[13].y} r={3} fill={colors.accent} />
          <Circle cx={pts[14].x} cy={pts[14].y} r={3} fill={colors.accent} />
          <Circle cx={pts[15].x} cy={pts[15].y} r={3} fill={colors.text} />
        </Svg>
      )}
    </View>
  );
}

/* ---------- Signal bars ---------- */

export function SignalBars({
  data,
  color = colors.accent,
  empty = "No data yet.",
}: {
  data?: Record<string, number> | null;
  color?: string;
  empty?: string;
}) {
  const entries = data ? Object.entries(data) : [];
  if (entries.length === 0) {
    return <Text style={[type.body, { color: colors.textFaint }]}>{empty}</Text>;
  }
  return (
    <View style={{ gap: space.md }}>
      {entries.map(([label, raw]) => {
        const v = Math.max(0, Math.min(100, Number(raw) || 0));
        return (
          <View key={label} style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.md }}>
              <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>
                {label}
              </Text>
              <Text style={{ color: colors.text, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
                {v.toFixed(1)}%
              </Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.raised, overflow: "hidden" }}>
              <View style={{ width: `${v}%`, height: "100%", borderRadius: 3, backgroundColor: color }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/* ---------- Trend chart ---------- */

export function TrendChart({
  points,
  height = 200,
}: {
  points: TimelinePoint[];
  height?: number;
}) {
  const [w, setW] = useState(0);
  const left = 30;
  const right = 6;
  const top = 8;
  const bottom = 10;
  const plotW = Math.max(1, w - left - right);
  const plotH = height - top - bottom;
  const yFor = (v: number) => top + plotH - (Math.max(0, Math.min(100, v)) / 100) * plotH;
  const slice = points.slice(-80);
  const xFor = (i: number) => left + (i / Math.max(1, slice.length - 1)) * plotW;
  const line = (key: "attention" | "fatigue") =>
    slice.map((p, i) => `${xFor(i).toFixed(1)},${yFor(p[key]).toFixed(1)}`).join(" ");

  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height, width: "100%" }}
      accessible
      accessibilityLabel="Line chart of attention and fatigue over recent frames"
    >
      {w > 0 && (
        <Svg width={w} height={height}>
          {[0, 25, 50, 75, 100].map((pct) => (
            <React.Fragment key={pct}>
              <Line
                x1={left}
                x2={w - right}
                y1={yFor(pct)}
                y2={yFor(pct)}
                stroke={pct === 0 ? colors.borderStrong : colors.raised}
                strokeWidth={1}
              />
              <SvgText
                x={left - 6}
                y={yFor(pct) + 4}
                fill={colors.textFaint}
                fontSize="10"
                textAnchor="end"
              >
                {pct}
              </SvgText>
            </React.Fragment>
          ))}
          {slice.length >= 2 ? (
            <>
              <Polyline points={line("fatigue")} fill="none" stroke={colors.orange} strokeWidth={2} strokeLinejoin="round" />
              <Polyline points={line("attention")} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinejoin="round" />
            </>
          ) : (
            <SvgText
              x={left + plotW / 2}
              y={top + plotH / 2}
              fill={colors.textMuted}
              fontSize="13"
              textAnchor="middle"
            >
              Analyze at least two frames to see the trend
            </SvgText>
          )}
        </Svg>
      )}
    </View>
  );
}

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.lg }}>
      {items.map((it) => (
        <View key={it.label} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: it.color }} />
          <Text style={type.small}>{it.label}</Text>
          {it.value ? (
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600" }}>{it.value}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
