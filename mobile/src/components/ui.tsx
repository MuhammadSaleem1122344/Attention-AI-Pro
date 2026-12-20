import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { AuroraBackdrop, FadeIn, GradientTile, PressableScale, PulseDot, tapHaptic } from "@/components/motion";
import { colors, glow, gradients, radius, space, type } from "@/lib/theme";

export type IconName = React.ComponentProps<typeof Feather>["name"];

/* ---------- Layout ---------- */

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= 768;
  return {
    width,
    height,
    isTablet,
    isWide: width >= 1080,
    isLandscape: width > height,
    gutter: isTablet ? 24 : 16,
  };
}

export function Screen({
  title,
  subtitle,
  right,
  children,
  refreshing,
  onRefresh,
  scroll = true,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { gutter } = useLayout();

  // Replay the entrance animation each time the tab comes into focus.
  // Stagger only right after focus; content that appears later fades in without delay.
  const [focusKey, setFocusKey] = useState(0);
  const [fresh, setFresh] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocusKey((k) => k + 1);
      setFresh(true);
      const t = setTimeout(() => setFresh(false), 800);
      return () => clearTimeout(t);
    }, [])
  );

  const header = (
    <FadeIn trigger={focusKey} offset={10} style={[styles.header, { paddingTop: insets.top + space.lg }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.eyebrow}>
          <LinearGradient
            colors={gradients.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.eyebrowBar}
          />
          <Text style={styles.eyebrowText}>AttentionAI Pro</Text>
        </View>
        <Text style={type.display} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.body, { marginTop: 2 }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </FadeIn>
  );

  const animated = React.Children.map(children, (child, i) =>
    React.isValidElement(child) ? (
      <FadeIn trigger={focusKey} delay={fresh ? Math.min(i, 8) * 70 + 60 : 0}>
        {child}
      </FadeIn>
    ) : null
  );

  const body = (
    <View style={[styles.content, { paddingHorizontal: gutter }]}>
      {header}
      <View style={{ gap: space.lg }}>{animated}</View>
    </View>
  );

  if (!scroll) {
    return (
      <View style={styles.screen}>
        <AuroraBackdrop />
        {body}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <AuroraBackdrop />
      <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: space.xxl * 2 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={colors.textMuted}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surfaceSolid}
          />
        ) : undefined
      }
    >
      {body}
      </ScrollView>
    </View>
  );
}

/** Side-by-side on tablets / landscape, stacked on phones. */
export function Columns({
  children,
  ratio,
  breakpoint = 768,
}: {
  children: React.ReactNode;
  ratio?: number[];
  breakpoint?: number;
}) {
  const { width } = useWindowDimensions();
  const items = React.Children.toArray(children).filter(Boolean);
  if (width < breakpoint) {
    return <View style={{ gap: space.lg }}>{items}</View>;
  }
  return (
    <View style={{ flexDirection: "row", gap: space.lg, alignItems: "flex-start" }}>
      {items.map((child, i) => (
        <View key={i} style={{ flex: ratio?.[i] ?? 1, minWidth: 0, gap: space.lg }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** Wrapping grid with a fixed number of columns that adapts to width. */
export function Grid({
  children,
  phone = 2,
  tablet = 4,
  gap = space.sm,
}: {
  children: React.ReactNode;
  phone?: number;
  tablet?: number;
  gap?: number;
}) {
  const { isTablet } = useLayout();
  const cols = isTablet ? tablet : phone;
  const items = React.Children.toArray(children).filter(Boolean);
  const basis = `${100 / cols}%` as const;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -gap / 2 }}>
      {items.map((child, i) => (
        <View
          key={i}
          style={{ width: basis, paddingHorizontal: gap / 2, paddingBottom: gap }}
        >
          {child}
        </View>
      ))}
    </View>
  );
}

/* ---------- Surfaces ---------- */

export function Card({
  title,
  subtitle,
  right,
  children,
  style,
  padded = true,
}: {
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  return (
    <View style={[styles.card, padded && { padding: space.lg }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(255,255,255,0.07)", "rgba(255,255,255,0)"]}
        style={styles.cardSheen}
      />
      {title || right ? (
        <View style={[styles.cardHeader, !padded && { padding: space.lg, paddingBottom: 0 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {title ? <Text style={type.heading}>{title}</Text> : null}
            {subtitle ? <Text style={[type.small, { marginTop: 2 }]}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text style={[type.label, { marginBottom: space.sm }]}>{children}</Text>;
}

export function Stat({
  label,
  value,
  color = colors.text,
  hint,
}: {
  label: string;
  value: string | number;
  color?: string;
  hint?: string;
}) {
  return (
    <View style={styles.stat}>
      <Text style={type.small} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[styles.statValue, { color }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value}
      </Text>
      {hint ? (
        <Text style={[type.small, { color: colors.textFaint }]} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function Badge({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  tone?: "neutral" | "good" | "warn" | "bad" | "accent";
  icon?: IconName;
}) {
  const palette = {
    neutral: { fg: colors.textSecondary, bg: colors.raised },
    good: { fg: colors.good, bg: colors.goodSoft },
    warn: { fg: colors.warn, bg: colors.warnSoft },
    bad: { fg: colors.bad, bg: colors.badSoft },
    accent: { fg: colors.accent, bg: colors.accentSoft },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      {icon ? <Feather name={icon} size={12} color={palette.fg} /> : null}
      <Text style={[styles.badgeText, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function StatusDot({ state }: { state: "online" | "offline" | "checking" }) {
  const c = state === "online" ? colors.good : state === "offline" ? colors.bad : colors.warn;
  if (state !== "offline") return <PulseDot color={c} size={9} />;
  return <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c }} />;
}

/* ---------- Controls ---------- */

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  size = "md",
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost" | "accent";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const v = {
    primary: { bg: "transparent", fg: colors.white, border: "transparent", grad: gradients.primary },
    accent: { bg: "transparent", fg: colors.white, border: "transparent", grad: gradients.violet },
    secondary: { bg: colors.surfaceAlt, fg: colors.text, border: colors.borderStrong, grad: null },
    danger: { bg: "transparent", fg: colors.white, border: "transparent", grad: gradients.danger },
    ghost: { bg: "transparent", fg: colors.textSecondary, border: "transparent", grad: null },
  }[variant];
  const h = size === "sm" ? 38 : size === "lg" ? 54 : 46;
  const isDisabled = disabled || loading;

  return (
    <PressableScale
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      style={[
        styles.button,
        {
          height: h,
          backgroundColor: v.bg,
          borderColor: v.border,
          opacity: isDisabled ? 0.5 : 1,
          paddingHorizontal: size === "sm" ? 14 : 18,
        },
        v.grad && !isDisabled ? glow(v.grad[0]) : null,
        style,
      ]}
    >
      {v.grad ? (
        <LinearGradient
          colors={v.grad}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.md }]}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator size="small" color={v.fg} />
      ) : icon ? (
        <Feather name={icon} size={size === "sm" ? 15 : 17} color={v.fg} />
      ) : null}
      <Text
        style={{ color: v.fg, fontWeight: "700", fontSize: size === "sm" ? 13 : 15, letterSpacing: 0.1 }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  tone = colors.textSecondary,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  tone?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.7 }]}
    >
      <Feather name={icon} size={18} color={tone} />
    </Pressable>
  );
}

export function SwitchRow({
  label,
  description,
  value,
  onChange,
  last,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      style={[styles.row, !last && styles.rowDivider]}
    >
      <View style={{ flex: 1, minWidth: 0, paddingRight: space.md }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {description ? <Text style={[type.small, { marginTop: 2 }]}>{description}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.raised, true: colors.accent }}
        thumbColor={colors.white}
        ios_backgroundColor={colors.raised}
      />
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              if (!active) tapHaptic();
              onChange(o.value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && styles.segmentActive]}
          >
            {active ? (
              <LinearGradient
                colors={["rgba(124,92,255,0.6)", "rgba(34,211,238,0.35)"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[StyleSheet.absoluteFill, { borderRadius: radius.sm }]}
              />
            ) : null}
            <Text
              style={{
                color: active ? colors.text : colors.textMuted,
                fontSize: 13,
                fontWeight: "600",
              }}
              numberOfLines={1}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stepper({
  label,
  value,
  display,
  onChange,
  min,
  max,
  step,
  last,
}: {
  label: string;
  value: number;
  display: string;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  last?: boolean;
}) {
  const round = (v: number) => Math.round(v * 100) / 100;
  const dec = () => onChange(round(Math.max(min, value - step)));
  const inc = () => onChange(round(Math.min(max, value + step)));
  return (
    <View
      style={[styles.row, !last && styles.rowDivider]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: display }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => (e.nativeEvent.actionName === "increment" ? inc() : dec())}
    >
      <Text style={[styles.rowLabel, { flex: 1 }]}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          onPress={dec}
          disabled={value <= min}
          hitSlop={6}
          style={[styles.stepBtn, value <= min && { opacity: 0.35 }]}
        >
          <Feather name="minus" size={16} color={colors.text} />
        </Pressable>
        <Text style={styles.stepValue}>{display}</Text>
        <Pressable
          onPress={inc}
          disabled={value >= max}
          hitSlop={6}
          style={[styles.stepBtn, value >= max && { opacity: 0.35 }]}
        >
          <Feather name="plus" size={16} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

/* ---------- Feedback ---------- */

export function Banner({
  kind,
  message,
  onClose,
}: {
  kind: "error" | "warn" | "ok" | "info";
  message: string;
  onClose?: () => void;
}) {
  const p = {
    error: { fg: colors.bad, bg: colors.badSoft, icon: "x-circle" as IconName },
    warn: { fg: colors.warn, bg: colors.warnSoft, icon: "alert-triangle" as IconName },
    ok: { fg: colors.good, bg: colors.goodSoft, icon: "check-circle" as IconName },
    info: { fg: colors.accent, bg: colors.accentSoft, icon: "info" as IconName },
  }[kind];
  return (
    <View
      style={[styles.banner, { backgroundColor: p.bg, borderColor: p.fg + "55" }]}
      accessibilityRole="alert"
    >
      <View style={[styles.bannerStripe, { backgroundColor: p.fg }]} />
      <Feather name={p.icon} size={16} color={p.fg} style={{ marginTop: 1 }} />
      <Text style={{ flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 }}>{message}</Text>
      {onClose ? <IconButton icon="x" label="Dismiss" onPress={onClose} /> : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: IconName;
  title: string;
  message?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <GradientTile size={56} radius={18} style={[styles.emptyIcon, glow(colors.accent)]}>
        <Feather name={icon} size={24} color={colors.white} />
      </GradientTile>
      <Text style={[type.heading, { textAlign: "center" }]}>{title}</Text>
      {message ? (
        <Text style={[type.body, { textAlign: "center", maxWidth: 360 }]}>{message}</Text>
      ) : null}
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </View>
  );
}

export function BulletList({ items, empty }: { items?: string[]; empty: string }) {
  if (!items || items.length === 0) {
    return <Text style={[type.body, { color: colors.textFaint }]}>{empty}</Text>;
  }
  return (
    <View style={{ gap: space.sm }}>
      {items.map((item, i) => (
        <View key={i} style={{ flexDirection: "row", gap: space.sm }}>
          <View style={styles.bullet} />
          <Text style={[type.body, { flex: 1 }]}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgDeep },
  eyebrow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  eyebrowBar: { width: 18, height: 3, borderRadius: 2 },
  eyebrowText: { ...type.label, color: colors.accent2, letterSpacing: 1.6 },
  content: { width: "100%", maxWidth: 1180, alignSelf: "center" },
  header: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space.md,
    paddingBottom: space.xl,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: space.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  cardSheen: { position: "absolute", top: 0, left: 0, right: 0, height: 90 },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    marginBottom: space.md,
  },
  stat: {
    backgroundColor: colors.inset,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  statValue: { fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    height: 24,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
  badgeText: { fontSize: 12, fontWeight: "600" },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    paddingVertical: 8,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLabel: { color: colors.text, fontSize: 15 },
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.inset,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 3,
  },
  segment: {
    flex: 1,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    paddingHorizontal: 6,
  },
  segmentActive: { overflow: "hidden" },
  stepper: { flexDirection: "row", alignItems: "center", gap: space.sm },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.raised,
    alignItems: "center",
    justifyContent: "center",
  },
  stepValue: {
    minWidth: 64,
    textAlign: "center",
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: "hidden",
    paddingLeft: space.md + 4,
  },
  bannerStripe: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.lg },
  emptyIcon: { marginBottom: space.sm },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: 7 },
});
