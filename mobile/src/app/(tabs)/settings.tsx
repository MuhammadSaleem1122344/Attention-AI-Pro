import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import Constants from "expo-constants";
import {
  Banner,
  Button,
  Card,
  Columns,
  Screen,
  Segmented,
  StatusDot,
  Stepper,
  SwitchRow,
} from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { checkHealth, cleanBase, guessBackendUrl } from "@/lib/api";
import { colors, font, radius, space, type } from "@/lib/theme";
import type { StudioConfig } from "@/lib/types";

export default function SettingsScreen() {
  const { backendUrl, setBackendUrl, connection, config, updateConfig, resetConfig } = useStudio();
  const [draft, setDraft] = useState(backendUrl);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ kind: "ok" | "error"; message: string } | null>(null);

  // Follow the saved URL when it changes (e.g. restored from storage on launch).
  const [syncedUrl, setSyncedUrl] = useState(backendUrl);
  if (syncedUrl !== backendUrl) {
    setSyncedUrl(backendUrl);
    setDraft(backendUrl);
  }

  const normalized = (() => {
    const v = draft.trim();
    if (!v) return v;
    return /^https?:\/\//i.test(v) ? cleanBase(v) : `http://${cleanBase(v)}`;
  })();

  const save = async () => {
    setTesting(true);
    setResult(null);
    const res = await checkHealth(normalized);
    setBackendUrl(normalized);
    setResult(
      res.ok
        ? { kind: "ok", message: "Connected. The backend is reachable." }
        : {
            kind: "error",
            message:
              "Saved, but the backend did not answer. Check the IP address, that the server was started with HOST=0.0.0.0, and that both devices are on the same Wi-Fi.",
          }
    );
    setTesting(false);
  };

  const set = (patch: Partial<StudioConfig>) => updateConfig(patch);

  return (
    <Screen title="Settings" subtitle="Backend connection and analysis options.">
      <Card title="Backend server" right={<StatusDot state={connection} />}>
        <Text style={[type.small, { marginBottom: space.sm }]}>
          Address of the computer running server.py, for example http://192.168.1.5:8000
        </Text>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          inputMode="url"
          returnKeyType="done"
          onSubmitEditing={save}
          placeholder="http://192.168.1.5:8000"
          placeholderTextColor={colors.textFaint}
          style={styles.input}
          accessibilityLabel="Backend URL"
        />
        <View style={styles.actions}>
          <Button
            label="Save & test"
            icon="check"
            onPress={save}
            loading={testing}
            disabled={!normalized}
            style={{ flexGrow: 1 }}
          />
          <Button
            label="Use this computer"
            icon="monitor"
            variant="secondary"
            onPress={() => setDraft(guessBackendUrl())}
            style={{ flexGrow: 1 }}
          />
        </View>
        {result && (
          <View style={{ marginTop: space.md }}>
            <Banner kind={result.kind} message={result.message} />
          </View>
        )}
      </Card>

      <Columns>
        <Card title="Engines">
          <SwitchRow
            label="YOLOv8 objects"
            description="Detects phones and other people"
            value={config.use_yolo}
            onChange={(v) => set({ use_yolo: v })}
          />
          <SwitchRow
            label="Grad-CAM"
            description="TensorFlow activation map (slower)"
            value={config.use_tf}
            onChange={(v) => set({ use_tf: v })}
          />
          <SwitchRow
            label="CLAHE lighting fix"
            description="Improves dark or uneven photos"
            value={config.use_clahe}
            onChange={(v) => set({ use_clahe: v })}
            last
          />
        </Card>

        <Card title="Live tracking">
          <Stepper
            label="Run YOLO / Grad-CAM every"
            value={config.heavy_interval}
            display={`${config.heavy_interval} frame${config.heavy_interval === 1 ? "" : "s"}`}
            min={1}
            max={10}
            step={1}
            onChange={(v) => set({ heavy_interval: v })}
          />
          <SwitchRow
            label="Vibrate on alerts"
            description="When a phone or drowsiness is detected"
            value={config.audio_alert}
            onChange={(v) => set({ audio_alert: v })}
            last
          />
        </Card>
      </Columns>

      <Card title="Overlays on the result image">
        <Columns breakpoint={700}>
          <View>
            <SwitchRow label="Heatmap" value={config.show_heatmap} onChange={(v) => set({ show_heatmap: v })} />
            <SwitchRow label="Object boxes" value={config.show_yolo_boxes} onChange={(v) => set({ show_yolo_boxes: v })} />
            <SwitchRow label="Face landmarks & iris" value={config.show_landmarks} onChange={(v) => set({ show_landmarks: v })} />
            <SwitchRow label="Gaze arrow" value={config.show_gaze} onChange={(v) => set({ show_gaze: v })} last />
          </View>
          <View>
            <SwitchRow label="Head pose axes" value={config.show_pose} onChange={(v) => set({ show_pose: v })} />
            <SwitchRow label="Face box" value={config.show_bbox} onChange={(v) => set({ show_bbox: v })} />
            <SwitchRow label="Score HUD" value={config.show_hud} onChange={(v) => set({ show_hud: v })} last />
          </View>
        </Columns>

        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <Text style={type.label}>Heatmap source</Text>
          <Segmented
            options={[
              { value: "hybrid", label: "Hybrid" },
              { value: "gradcam", label: "Grad-CAM" },
              { value: "saliency", label: "Landmarks" },
            ]}
            value={config.heatmap_mode}
            onChange={(v) => set({ heatmap_mode: v })}
          />
        </View>
        <Stepper
          label="Heatmap opacity"
          value={config.heatmap_alpha}
          display={`${Math.round(config.heatmap_alpha * 100)}%`}
          min={0.15}
          max={0.75}
          step={0.05}
          onChange={(v) => set({ heatmap_alpha: v })}
          last
        />
      </Card>

      <View style={styles.footer}>
        <Button label="Restore default settings" icon="rotate-ccw" variant="ghost" onPress={resetConfig} />
        <Text style={type.small}>AttentionAI Pro {Constants.expoConfig?.version ?? ""}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.inset,
    color: colors.text,
    paddingHorizontal: space.md,
    fontFamily: font.mono,
    fontSize: 14,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.md },
  footer: { alignItems: "center", gap: space.sm, paddingTop: space.sm },
});
