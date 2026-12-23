import { Platform } from "react-native";

/**
 * Light "porcelain" palette: soft off-white screens, solid white cards with gentle
 * elevation, an indigo → sky brand gradient. No blur or glow anywhere, so it stays
 * fast on every phone. Camera and photo areas use the dark `stage` colour.
 */
export const colors = {
  bg: "#f4f6fb",
  bgDeep: "#f1f4fa",
  inset: "#f3f5fa",
  surface: "#ffffff",
  surfaceAlt: "#f6f7fb",
  surfaceSolid: "#ffffff",
  raised: "#eceff6",
  border: "#e4e8f1",
  borderStrong: "#d3d9e6",
  text: "#121733",
  textSecondary: "#3d4560",
  textMuted: "#626b86",
  textFaint: "#8f97ae",
  accent: "#5b4bf5",
  accent2: "#0ea5e9",
  accent3: "#ec4899",
  accentSoft: "rgba(91, 75, 245, 0.10)",
  good: "#10b981",
  goodSoft: "#e7f8f1",
  warn: "#d97706",
  warnSoft: "#fef5e4",
  orange: "#f97316",
  bad: "#e11d48",
  badSoft: "#fdecef",
  violet: "#7c3aed",
  white: "#ffffff",
  /** Dark area behind camera previews and result images. */
  stage: "#0b1028",
  stageSoft: "rgba(11, 16, 40, 0.72)",
};

/** Gradients used by buttons, icon tiles and the home header. */
export const gradients = {
  primary: ["#5b4bf5", "#4f6bff", "#0ea5e9"] as const,
  violet: ["#7c3aed", "#5b4bf5"] as const,
  cyan: ["#06b6d4", "#2563eb"] as const,
  pink: ["#ec4899", "#8b5cf6"] as const,
  green: ["#10b981", "#0891b2"] as const,
  amber: ["#f59e0b", "#f97316"] as const,
  danger: ["#f43f5e", "#e11d48"] as const,
  header: ["#4338ca", "#5b4bf5", "#0ea5e9"] as const,
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };

export const radius = { sm: 8, md: 12, lg: 18, xl: 26, pill: 999 };

export const font = {
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
};

/** Material-style card elevation (soft, no glow). */
export const shadow = Platform.select({
  ios: {
    shadowColor: "#1a2050",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  android: { elevation: 2, shadowColor: "#1a2050" },
  default: { boxShadow: "0 1px 2px rgba(16,24,64,0.05), 0 6px 18px -8px rgba(16,24,64,0.14)" },
}) as object;

/** Slightly stronger lift for primary buttons and floating elements. */
export const glow = (color: string) =>
  Platform.select({
    ios: { shadowColor: color, shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
    android: { elevation: 4, shadowColor: color },
    default: { boxShadow: `0 8px 18px -8px ${color}99` },
  }) as object;

export const type = {
  display: { fontSize: 26, fontWeight: "800" as const, color: colors.text, letterSpacing: -0.6 },
  title: { fontSize: 20, fontWeight: "800" as const, color: colors.text, letterSpacing: -0.3 },
  heading: { fontSize: 15, fontWeight: "700" as const, color: colors.text, letterSpacing: -0.1 },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  small: { fontSize: 12, color: colors.textMuted },
  label: {
    fontSize: 11,
    fontWeight: "800" as const,
    color: colors.textMuted,
    letterSpacing: 1.1,
    textTransform: "uppercase" as const,
  },
};

export function scoreColor(score: number): string {
  if (score >= 75) return colors.good;
  if (score >= 50) return "#e0a106";
  if (score >= 30) return colors.orange;
  return colors.bad;
}

export function fatigueColor(value: number): string {
  if (value >= 65) return colors.bad;
  if (value >= 40) return colors.warn;
  return colors.text;
}
