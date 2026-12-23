import React, { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { colors, gradients } from "@/lib/theme";

const native = Platform.OS !== "web";

let hapticsOn = true;

/** Turned off from Settings → Haptic feedback. */
export function setHapticsEnabled(on: boolean) {
  hapticsOn = on;
}

export function tapHaptic() {
  if (Platform.OS === "web" || !hapticsOn) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/* ---------- Screen backdrop ---------- */

/** Light screen background with a faint brand tint at the top. Solid colours only, no blur. */
export function AuroraBackdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />
      <LinearGradient
        colors={["rgba(91,75,245,0.07)", "rgba(14,165,233,0.03)", "rgba(244,246,251,0)"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.4, y: 1 }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 320 }}
      />
    </View>
  );
}

/* ---------- Entrance animation ---------- */

/** Fades and slides its child in. Replays whenever `trigger` changes. */
export function FadeIn({
  children,
  delay = 0,
  trigger,
  offset = 16,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  trigger?: unknown;
  offset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    v.setValue(0);
    const anim = Animated.timing(v, {
      toValue: 1,
      duration: 480,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: native,
    });
    anim.start();
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [offset, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/* ---------- Press feedback ---------- */

export function PressableScale({
  children,
  style,
  scaleTo = 0.97,
  haptic = true,
  onPress,
  disabled,
  ...rest
}: Omit<PressableProps, "style" | "children"> & {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  haptic?: boolean;
}) {
  const s = useState(() => new Animated.Value(1))[0];
  const to = (value: number) =>
    Animated.spring(s, { toValue: value, useNativeDriver: native, speed: 40, bounciness: 6 }).start();
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (haptic) tapHaptic();
        onPress?.(e);
      }}
    >
      <Animated.View style={[style, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/* ---------- Status indicators ---------- */

export function PulseDot({ color = colors.good, size = 8 }: { color?: string; size?: number }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: native })
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: color,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.8] }) }],
        }}
      />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

/** A glowing line sweeping top-to-bottom, shown over a photo while it is analyzed. */
export function ScanOverlay({ height }: { height: number }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
        Animated.timing(v, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(11,16,40,0.25)" }]} />
      <Animated.View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          height: 90,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-60, Math.max(0, height - 30)] }) }],
        }}
      >
        <LinearGradient
          colors={["transparent", "rgba(56,189,248,0.25)", "rgba(56,189,248,0.85)"]}
          style={{ flex: 1 }}
        />
        <View style={{ height: 2, backgroundColor: "#38bdf8" }} />
      </Animated.View>
    </View>
  );
}

/** Rounded square filled with a gradient, used behind icons. */
export function GradientTile({
  colors: c = gradients.primary,
  size = 40,
  radius = 12,
  children,
  style,
}: {
  colors?: readonly [string, string, ...string[]];
  size?: number;
  radius?: number;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <LinearGradient
      colors={c}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ width: size, height: size, borderRadius: radius, alignItems: "center", justifyContent: "center" }, style]}
    >
      {children}
    </LinearGradient>
  );
}
