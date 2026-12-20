import { Platform } from "react-native";

/**
 * "Midnight aurora" palette: a deep indigo base (not pure black) with violet and
 * cyan accents. Surfaces are translucent so the animated backdrop glows through.
 */
export const colors = {
  bg: "#0b1030",
  bgDeep: "#070a22",
  inset: "rgba(6, 9, 30, 0.55)",
  surface: "rgba(255, 255, 255, 0.055)",
  surfaceAlt: "rgba(255, 255, 255, 0.08)",
  surfaceSolid: "#121842",
  raised: "rgba(255, 255, 255, 0.10)",
  border: "rgba(255, 255, 255, 0.09)",
  borderStrong: "rgba(255, 255, 255, 0.18)",
  text: "#f4f5ff",
  textSecondary: "#c4c8ea",
  textMuted: "#9ba1cc",
  textFaint: "#6f76a6",
  accent: "#8b7bff",
  accent2: "#22d3ee",
  accent3: "#f472b6",
  accentSoft: "rgba(139, 123, 255, 0.18)",
  good: "#34d399",
  goodSoft: "rgba(52, 211, 153, 0.14)",
  warn: "#fbbf24",
  warnSoft: "rgba(251, 191, 36, 0.14)",
  orange: "#fb923c",
  bad: "#fb7185",
  badSoft: "rgba(251, 113, 133, 0.14)",
  violet: "#a78bfa",
  white: "#ffffff",
};

/** Gradients used by buttons, icons and the backdrop. */
export const gradients = {
  primary: ["#7c5cff", "#5b7cff", "#22d3ee"] as const,
  violet: ["#a78bfa", "#7c5cff"] as const,
  cyan: ["#22d3ee", "#3b82f6"] as const,
  pink: ["#f472b6", "#a855f7"] as const,
  green: ["#34d399", "#06b6d4"] as const,
  danger: ["#fb7185", "#e11d48"] as const,
  backdrop: ["#141a4a", "#0d1236", "#080b26"] as const,
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };

export const radius = { sm: 8, md: 12, lg: 20, xl: 28, pill: 999 };

export const font = {
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
};

export const shadow = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  android: { elevation: 0 },
  default: {},
});

export const glow = (color: string) =>
  Platform.select({
    ios: { shadowColor: color, shadowOpacity: 0.55, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
    android: { elevation: 6, shadowColor: color },
    default: {},
  });

export const type = {
  display: { fontSize: 28, fontWeight: "800" as const, color: colors.text, letterSpacing: -0.6 },
  title: { fontSize: 21, fontWeight: "700" as const, color: colors.text, letterSpacing: -0.3 },
  heading: { fontSize: 15, fontWeight: "700" as const, color: colors.text, letterSpacing: -0.1 },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  small: { fontSize: 12, color: colors.textMuted },
  label: {
    fontSize: 11,
    fontWeight: "700" as const,
    color: colors.textMuted,
    letterSpacing: 1.1,
    textTransform: "uppercase" as const,
  },
};

export function scoreColor(score: number): string {
  if (score >= 75) return colors.good;
  if (score >= 50) return colors.warn;
  if (score >= 30) return colors.orange;
  return colors.bad;
}

export function fatigueColor(value: number): string {
  if (value >= 65) return colors.bad;
  if (value >= 40) return colors.warn;
  return colors.text;
}
