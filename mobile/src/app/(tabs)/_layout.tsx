import React, { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View, type ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { tapHaptic } from "@/components/motion";
import { useStudio } from "@/context/StudioContext";
import { colors } from "@/lib/theme";

type IconName = React.ComponentProps<typeof Feather>["name"];

/** Material 3 navigation-bar icon: a pill indicator grows behind the active icon. */
function NavIcon({ name, color, focused }: { name: IconName; color: ColorValue; focused: boolean }) {
  const v = useState(() => new Animated.Value(focused ? 1 : 0))[0];
  useEffect(() => {
    Animated.timing(v, {
      toValue: focused ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [focused, v]);
  return (
    <View style={styles.iconWrap}>
      <Animated.View
        style={[styles.indicator, { opacity: v, transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}
      />
      <Feather name={name} size={20} color={color as string} />
    </View>
  );
}

function icon(name: IconName) {
  function TabIcon({ color, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <NavIcon name={name} color={color} focused={focused} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { connection } = useStudio();
  return (
    <Tabs
      screenListeners={{ tabPress: () => tapHaptic() }}
      screenOptions={{
        headerShown: false,
        animation: "shift",
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
          paddingTop: 8,
          minHeight: 68,
          elevation: 8,
        },
        tabBarItemStyle: { paddingBottom: 4 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700", marginTop: 4 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="photo" options={{ title: "Photo", tabBarIcon: icon("camera") }} />
      <Tabs.Screen name="live" options={{ title: "Live", tabBarIcon: icon("video") }} />
      <Tabs.Screen name="reports" options={{ title: "Reports", tabBarIcon: icon("bar-chart-2") }} />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: icon("settings"),
          tabBarBadge: connection === "offline" ? "!" : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.bad, color: colors.white, fontSize: 10 },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: { width: 60, height: 30, alignItems: "center", justifyContent: "center" },
  indicator: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 15,
    backgroundColor: colors.accentSoft,
  },
});
