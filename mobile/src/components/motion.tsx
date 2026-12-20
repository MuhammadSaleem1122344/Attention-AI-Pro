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
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { colors, gradients } from "@/lib/theme";

const native = Platform.OS !== "web";

export function tapHaptic() {
  if (Platform.OS === "web") return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/* ---------- Animated aurora backdrop ---------- */

function Orb({
  color,
  size,
  style,
  duration,
  dx,
  dy,
}: {
  color: string;
  size: number;
  style: StyleProp<ViewStyle>;
  duration: number;
  dx: number;
  dy: number;
}) {
  const t = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(t, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [t, duration]);

  const id = `orb-${color.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", width: size, height: size },
        style,
        {
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
            { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) },
          ],
        },
      ]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.5} />
            <Stop offset="0.45" stopColor={color} stopOpacity={0.18} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** Full-screen gradient with slowly drifting colour glows. Sits behind content. */
export function AuroraBackdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={gradients.backdrop}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Orb color="#7c5cff" size={460} style={{ top: -160, left: -140 }} duration={9000} dx={60} dy={40} />
      <Orb color="#22d3ee" size={380} style={{ top: 220, right: -170 }} duration={11000} dx={-50} dy={70} />
      <Orb color="#f472b6" size={340} style={{ bottom: -140, left: -60 }} duration={13000} dx={70} dy={-50} />
      <LinearGradient
        colors={["transparent", "rgba(7,10,34,0.55)"]}
        style={StyleSheet.absoluteFill}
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
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(11,16,48,0.35)" }]} />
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
          colors={["transparent", "rgba(34,211,238,0.28)", "rgba(34,211,238,0.9)"]}
          style={{ flex: 1 }}
        />
        <View style={{ height: 2, backgroundColor: colors.accent2 }} />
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
