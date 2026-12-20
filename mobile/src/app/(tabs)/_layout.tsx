import { StyleSheet, View, type ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { tapHaptic } from "@/components/motion";
import { useStudio } from "@/context/StudioContext";
import { colors, gradients } from "@/lib/theme";

type IconName = React.ComponentProps<typeof Feather>["name"];

function icon(name: IconName) {
  function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return (
      <View style={styles.iconWrap}>
        {focused ? (
          <LinearGradient
            colors={["rgba(124,92,255,0.45)", "rgba(34,211,238,0.25)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.iconPill}
          />
        ) : null}
        <Feather name={name} size={size - 3} color={color as string} />
      </View>
    );
  }
  return TabIcon;
}

function TabBarBackground() {
  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={["#111745", "#0a0e2c"]} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={gradients.primary}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.topLine}
      />
    </View>
  );
}

export default function TabsLayout() {
  const { connection } = useStudio();
  return (
    <Tabs
      screenListeners={{ tabPress: () => tapHaptic() }}
      screenOptions={{
        headerShown: false,
        animation: "shift",
        tabBarActiveTintColor: colors.white,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarBackground: TabBarBackground,
        tabBarStyle: {
          backgroundColor: "transparent",
          borderTopWidth: 0,
          height: undefined,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700", marginTop: 2 },
        sceneStyle: { backgroundColor: colors.bgDeep },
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
          tabBarIcon: icon("sliders"),
          tabBarBadge: connection === "offline" ? "!" : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.bad, color: colors.white, fontSize: 10 },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: { width: 46, height: 28, alignItems: "center", justifyContent: "center" },
  iconPill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: 14 },
  topLine: { position: "absolute", top: 0, left: 0, right: 0, height: 1, opacity: 0.5 },
});
