import { DefaultTheme, ThemeProvider, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { DeviceFrame } from "@/components/DeviceFrame";
import { StudioProvider } from "@/context/StudioContext";
import { colors } from "@/lib/theme";

const theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.bg,
    card: colors.surface,
    border: colors.border,
    primary: colors.accent,
    text: colors.text,
  },
};

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <StudioProvider>
        <StatusBar style="dark" />
        <DeviceFrame>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Screen name="(tabs)" />
          </Stack>
        </DeviceFrame>
      </StudioProvider>
    </ThemeProvider>
  );
}
