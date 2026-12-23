import React, { createContext, useContext, useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { colors, gradients } from "@/lib/theme";

/**
 * On a real phone the app fills the screen. In a desktop browser (Expo web) it is shown
 * inside a phone-shaped frame, so it always looks and behaves like a mobile app.
 */

type Size = { width: number; height: number };
const FrameSize = createContext<Size | null>(null);

/** Width/height of the app's screen: the phone frame on desktop web, the window otherwise. */
export function useAppDimensions(): Size {
  const win = useWindowDimensions();
  const frame = useContext(FrameSize);
  return frame ?? { width: win.width, height: win.height };
}

const BEZEL = 11;
const STATUS_H = 34;
const HOME_H = 22;

function clock() {
  const d = new Date();
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function StatusBarMock() {
  const [time, setTime] = useState(clock);
  useEffect(() => {
    const id = setInterval(() => setTime(clock()), 15000);
    return () => clearInterval(id);
  }, []);
  return (
    <View style={styles.status}>
      <Text style={styles.statusTime}>{time}</Text>
      <View style={styles.island} />
      <View style={styles.statusIcons}>
        <Feather name="bar-chart" size={13} color={colors.text} />
        <Feather name="wifi" size={13} color={colors.text} />
        <View style={styles.battery}>
          <View style={styles.batteryFill} />
        </View>
      </View>
    </View>
  );
}

function SideInfo() {
  const points: [React.ComponentProps<typeof Feather>["name"], string][] = [
    ["camera", "Live camera attention tracking"],
    ["image", "Photo analysis with Grad-CAM"],
    ["award", "AI focus grade and improvement plan"],
    ["smartphone", "Runs in Expo Go on Android and iPhone"],
  ];
  return (
    <View style={styles.side}>
      <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sideLogo}>
        <Feather name="eye" size={26} color={colors.white} />
      </LinearGradient>
      <Text style={styles.sideTitle}>AttentionAI Pro</Text>
      <Text style={styles.sideSub}>Mobile app preview</Text>
      <View style={{ gap: 12, marginTop: 22 }}>
        {points.map(([icon, text]) => (
          <View key={text} style={styles.sidePoint}>
            <View style={styles.sidePointIcon}>
              <Feather name={icon} size={15} color={colors.accent} />
            </View>
            <Text style={styles.sidePointText}>{text}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.sideHint}>
        On your phone: open Expo Go and scan the QR code shown by “npx expo start”.
      </Text>
    </View>
  );
}

export function DeviceFrame({ children }: { children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const framed = Platform.OS === "web" && width >= 560 && height >= 600;
  if (!framed) return <>{children}</>;

  const frameH = Math.min(860, height - 40);
  const frameW = Math.round(Math.min(412, frameH * 0.48));
  const screen = { width: frameW - BEZEL * 2, height: frameH - BEZEL * 2 - STATUS_H - HOME_H };

  return (
    <View style={styles.page}>
      <LinearGradient
        colors={["#eef0ff", "#f4f6fb", "#e8f6fd"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.row}>
        {width >= 1000 ? <SideInfo /> : null}
        <View style={[styles.bezel, { width: frameW, height: frameH }]}>
          <View style={styles.sideButtonA} />
          <View style={styles.sideButtonB} />
          <View style={styles.screen}>
            <StatusBarMock />
            <FrameSize.Provider value={screen}>
              <View style={{ flex: 1, overflow: "hidden" }}>{children}</View>
            </FrameSize.Provider>
            <View style={styles.home}>
              <View style={styles.homeBar} />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 72 },
  bezel: {
    backgroundColor: "#141933",
    borderRadius: 56,
    padding: BEZEL,
    boxShadow: "0 30px 60px -20px rgba(20,25,60,0.35), 0 0 0 2px #2a3157 inset",
  } as object,
  sideButtonA: { position: "absolute", right: -3, top: 150, width: 3, height: 70, borderRadius: 2, backgroundColor: "#2a3157" },
  sideButtonB: { position: "absolute", left: -3, top: 120, width: 3, height: 44, borderRadius: 2, backgroundColor: "#2a3157" },
  screen: { flex: 1, borderRadius: 46, overflow: "hidden", backgroundColor: colors.bg },
  status: {
    height: STATUS_H,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 26,
    backgroundColor: colors.surface,
  },
  statusTime: { fontSize: 14, fontWeight: "700", color: colors.text, width: 60 },
  island: { width: 92, height: 24, borderRadius: 14, backgroundColor: "#0b0e1f", marginTop: 4 },
  statusIcons: { flexDirection: "row", alignItems: "center", gap: 5, width: 60, justifyContent: "flex-end" },
  battery: { width: 22, height: 11, borderRadius: 3, borderWidth: 1.2, borderColor: colors.text, padding: 1 },
  batteryFill: { width: "75%", height: "100%", borderRadius: 1.5, backgroundColor: colors.text },
  home: { height: HOME_H, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  homeBar: { width: 120, height: 5, borderRadius: 3, backgroundColor: "#141933" },
  side: { width: 300 },
  sideLogo: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  sideTitle: { marginTop: 18, fontSize: 30, fontWeight: "800", color: colors.text, letterSpacing: -0.8 },
  sideSub: { marginTop: 4, fontSize: 15, color: colors.textMuted },
  sidePoint: { flexDirection: "row", alignItems: "center", gap: 10 },
  sidePointIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  sidePointText: { fontSize: 14, color: colors.textSecondary, fontWeight: "600" },
  sideHint: { marginTop: 26, fontSize: 12, color: colors.textFaint, lineHeight: 18 },
});
