import React, { useState } from "react";
import { Alert, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import Constants from "expo-constants";
import {
  Badge,
  Banner,
  Button,
  Card,
  IconButton,
  ListTile,
  Screen,
  SectionLabel,
  Segmented,
  Stepper,
  SwitchRow,
} from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { checkHealth, cleanBase, guessBackendUrl } from "@/lib/api";
import { QUALITY, serverKind, type LiveQuality } from "@/lib/prefs";
import { colors, font, radius, space, type } from "@/lib/theme";
import type { StudioConfig } from "@/lib/types";

function confirm(title: string, message: string, onYes: () => void) {
  if (Platform.OS === "web") {
    if ((globalThis as unknown as { confirm?: (m: string) => boolean }).confirm?.(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Yes", style: "destructive", onPress: onYes },
  ]);
}

export default function SettingsScreen() {
  const {
    backendUrl,
    setBackendUrl,
    connection,
    latencyMs,
    config,
    updateConfig,
    resetConfig,
    prefs,
    updatePrefs,
    clearLocalData,
  } = useStudio();
  const [draft, setDraft] = useState(backendUrl);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ kind: "ok" | "error"; message: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  // Follow the saved URL when it changes (restored on launch or auto-switched).
  const [syncedUrl, setSyncedUrl] = useState(backendUrl);
  if (syncedUrl !== backendUrl) {
    setSyncedUrl(backendUrl);
    setDraft(backendUrl);
  }

  const normalize = (raw: string) => {
    const v = raw.trim();
    if (!v) return v;
    return /^https?:\/\//i.test(v) ? cleanBase(v) : `http://${cleanBase(v)}`;
  };

  const test = async (url: string) => {
    setTesting(true);
    setResult(null);
    const res = await checkHealth(url, 6000);
    setBackendUrl(url);
    setResult(
      res.ok
        ? { kind: "ok", message: `Connected in ${res.latencyMs} ms. Live tracking and photos will use this server.` }
        : { kind: "error", message: `${res.reason ?? "The server did not answer."}` }
    );
    setTesting(false);
  };

  const set = (patch: Partial<StudioConfig>) => updateConfig(patch);
  const kind = serverKind(backendUrl);

  return (
    <Screen title="Settings" subtitle="Server, live camera and AI options" icon="settings">
      {/* ---------- Server ---------- */}
      <View>
        <SectionLabel>Server</SectionLabel>
        <Card>
          <View style={styles.serverHead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={type.heading}>AI server address</Text>
              <Text style={type.small}>{kind.label}</Text>
            </View>
            <Badge
              label={
                connection === "online"
                  ? `Online${latencyMs != null ? ` · ${latencyMs} ms` : ""}`
                  : connection === "checking"
                  ? "Checking"
                  : "Offline"
              }
              tone={connection === "online" ? "good" : connection === "checking" ? "warn" : "bad"}
              icon={connection === "online" ? "check" : connection === "checking" ? "loader" : "x"}
            />
          </View>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            inputMode="url"
            returnKeyType="done"
            onSubmitEditing={() => test(normalize(draft))}
            placeholder="http://192.168.1.5:8000 or https://…"
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            accessibilityLabel="Server address"
          />
          <View style={styles.actions}>
            <Button
              label="Save & test"
              icon="check-circle"
              onPress={() => test(normalize(draft))}
              loading={testing}
              disabled={!normalize(draft)}
              style={{ flexGrow: 1 }}
            />
            <Button
              label="This computer"
              icon="monitor"
              variant="tonal"
              onPress={() => setDraft(guessBackendUrl())}
              style={{ flexGrow: 1 }}
            />
          </View>
          {result && (
            <View style={{ marginTop: space.md }}>
              <Banner
                kind={result.kind}
                message={result.message}
                onClose={() => setResult(null)}
                action={
                  result.kind === "error" ? (
                    <Button label="How to fix" icon="help-circle" size="sm" variant="secondary" onPress={() => setShowHelp(true)} />
                  ) : undefined
                }
              />
            </View>
          )}
        </Card>
      </View>

      {prefs.servers.length > 0 && (
        <Card title="Saved servers" subtitle="Tap to switch. Public links work from anywhere." icon="server">
          {prefs.servers.map((url, i) => {
            const k = serverKind(url);
            const current = cleanBase(url) === cleanBase(backendUrl);
            return (
              <ListTile
                key={url}
                icon={k.icon}
                iconTint={current ? colors.good : colors.accent}
                title={cleanBase(url).replace(/^https?:\/\//, "")}
                subtitle={current ? `${k.label} · in use` : k.label}
                onPress={current ? undefined : () => test(url)}
                trailing={
                  <IconButton
                    icon="trash-2"
                    label="Remove server"
                    tone={colors.textFaint}
                    onPress={() => updatePrefs({ servers: prefs.servers.filter((s) => s !== url) })}
                  />
                }
                last={i === prefs.servers.length - 1}
              />
            );
          })}
        </Card>
      )}

      <Card>
        <SwitchRow
          icon="shuffle"
          label="Auto-switch server"
          description="If this server stops answering, use another saved server that works"
          value={prefs.autoSwitchServer}
          onChange={(v) => updatePrefs({ autoSwitchServer: v })}
        />
        <ListTile
          icon="help-circle"
          iconTint={colors.accent2}
          title="How to connect your phone"
          subtitle="Wi-Fi, firewall and public link"
          onPress={() => setShowHelp((s) => !s)}
          trailing={<IconButton icon={showHelp ? "chevron-up" : "chevron-down"} label="Toggle help" onPress={() => setShowHelp((s) => !s)} />}
          last
        />
        {showHelp && (
          <View style={styles.help}>
            {[
              ["1", "On the PC run:  .venv\\Scripts\\python.exe server.py"],
              ["2", "Double-click allow-phone-access.cmd in the project folder and press Yes (opens the firewall)."],
              ["3", "Phone and PC on the same Wi-Fi. Use the “Mobile app address” the server prints, e.g. http://192.168.1.5:8000"],
              ["4", "Anywhere, any network: start the server with  set PUBLIC=1  and paste the https://….trycloudflare.com link here."],
            ].map(([n, t]) => (
              <View key={n} style={styles.helpRow}>
                <View style={styles.helpNum}>
                  <Text style={styles.helpNumText}>{n}</Text>
                </View>
                <Text style={[type.body, { flex: 1 }]}>{t}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* ---------- Live ---------- */}
      <View>
        <SectionLabel>Live camera</SectionLabel>
        <Card>
          <Text style={[styles.rowTitle, { marginBottom: space.sm }]}>Stream quality</Text>
          <Segmented<LiveQuality>
            options={[
              { value: "saver", label: "Saver", icon: "battery" },
              { value: "balanced", label: "Balanced", icon: "sliders" },
              { value: "sharp", label: "Sharp", icon: "aperture" },
            ]}
            value={prefs.liveQuality}
            onChange={(v) => updatePrefs({ liveQuality: v })}
          />
          <Text style={[type.small, { marginTop: 6, marginBottom: space.md }]}>{QUALITY[prefs.liveQuality].hint}</Text>

          <Text style={[styles.rowTitle, { marginBottom: space.sm }]}>Start with</Text>
          <Segmented<"front" | "back">
            options={[
              { value: "front", label: "Front camera", icon: "user" },
              { value: "back", label: "Back camera", icon: "camera" },
            ]}
            value={prefs.defaultCamera}
            onChange={(v) => updatePrefs({ defaultCamera: v })}
          />
          <View style={{ height: space.sm }} />
          <SwitchRow
            icon="refresh-cw"
            label="Auto-reconnect"
            description="Keeps live tracking running if Wi-Fi or the server drops for a moment"
            value={prefs.autoReconnect}
            onChange={(v) => updatePrefs({ autoReconnect: v })}
          />
          <SwitchRow
            icon="sun"
            iconTint={colors.warn}
            label="Keep screen on"
            description="While live tracking is running"
            value={prefs.keepAwake}
            onChange={(v) => updatePrefs({ keepAwake: v })}
          />
          <SwitchRow
            icon="bell"
            iconTint={colors.bad}
            label="Vibrate on alerts"
            description="Phone in view or drowsiness detected"
            value={config.audio_alert}
            onChange={(v) => set({ audio_alert: v })}
          />
          <Stepper
            icon="cpu"
            iconTint={colors.violet}
            label="Heavy AI every"
            description="YOLO / Grad-CAM — higher is faster"
            value={config.heavy_interval}
            display={`${config.heavy_interval} fr`}
            min={1}
            max={10}
            step={1}
            onChange={(v) => set({ heavy_interval: v })}
            last
          />
        </Card>
      </View>

      {/* ---------- Wellbeing ---------- */}
      <View>
        <SectionLabel>Focus & wellbeing</SectionLabel>
        <Card>
          <Stepper
            icon="target"
            iconTint={colors.good}
            label="Focus goal"
            description="Celebrate when a live session reaches it"
            value={prefs.focusGoalMin}
            display={prefs.focusGoalMin ? `${prefs.focusGoalMin} min` : "Off"}
            min={0}
            max={120}
            step={5}
            onChange={(v) => updatePrefs({ focusGoalMin: v })}
          />
          <Stepper
            icon="eye"
            iconTint={colors.accent2}
            label="Eye-break reminder"
            description="20-20-20 rule: look far away for 20 s"
            value={prefs.breakReminderMin}
            display={prefs.breakReminderMin ? `${prefs.breakReminderMin} min` : "Off"}
            min={0}
            max={60}
            step={5}
            onChange={(v) => updatePrefs({ breakReminderMin: v })}
            last
          />
        </Card>
      </View>

      {/* ---------- Engines ---------- */}
      <View>
        <SectionLabel>AI engines</SectionLabel>
        <Card>
          <SwitchRow
            icon="box"
            iconTint="#2563eb"
            label="YOLOv8 objects"
            description="Detects phones and other people"
            value={config.use_yolo}
            onChange={(v) => set({ use_yolo: v })}
          />
          <SwitchRow
            icon="activity"
            iconTint={colors.orange}
            label="Grad-CAM"
            description="TensorFlow focus map (slower)"
            value={config.use_tf}
            onChange={(v) => set({ use_tf: v })}
          />
          <SwitchRow
            icon="sunrise"
            iconTint={colors.warn}
            label="Lighting fix (CLAHE)"
            description="Improves dark or uneven photos"
            value={config.use_clahe}
            onChange={(v) => set({ use_clahe: v })}
            last
          />
        </Card>
      </View>

      {/* ---------- Overlays ---------- */}
      <View>
        <SectionLabel>Result image overlays</SectionLabel>
        <Card>
          <SwitchRow label="Heatmap" value={config.show_heatmap} onChange={(v) => set({ show_heatmap: v })} />
          <SwitchRow label="Object boxes" value={config.show_yolo_boxes} onChange={(v) => set({ show_yolo_boxes: v })} />
          <SwitchRow label="Face landmarks & iris" value={config.show_landmarks} onChange={(v) => set({ show_landmarks: v })} />
          <SwitchRow label="Gaze arrow" value={config.show_gaze} onChange={(v) => set({ show_gaze: v })} />
          <SwitchRow label="Head pose axes" value={config.show_pose} onChange={(v) => set({ show_pose: v })} />
          <SwitchRow label="Face box" value={config.show_bbox} onChange={(v) => set({ show_bbox: v })} />
          <SwitchRow label="Score HUD" value={config.show_hud} onChange={(v) => set({ show_hud: v })} />
          <Text style={[styles.rowTitle, { marginTop: space.md, marginBottom: space.sm }]}>Heatmap source</Text>
          <Segmented
            options={[
              { value: "hybrid", label: "Hybrid" },
              { value: "gradcam", label: "Grad-CAM" },
              { value: "saliency", label: "Landmarks" },
            ]}
            value={config.heatmap_mode}
            onChange={(v) => set({ heatmap_mode: v })}
          />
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
      </View>

      {/* ---------- App ---------- */}
      <View>
        <SectionLabel>App</SectionLabel>
        <Card>
          <SwitchRow
            icon="smartphone"
            label="Haptic feedback"
            description="Small vibration on taps"
            value={prefs.haptics}
            onChange={(v) => updatePrefs({ haptics: v })}
          />
          <ListTile icon="rotate-ccw" title="Restore default AI settings" subtitle="Engines and overlays" onPress={resetConfig} />
          <ListTile
            icon="trash-2"
            danger
            title="Clear local data"
            subtitle="Settings, saved servers and this session's history on the phone"
            onPress={() =>
              confirm("Clear local data?", "This resets all app settings and saved servers on this phone.", () => {
                clearLocalData();
              })
            }
          />
          <ListTile
            icon="info"
            iconTint={colors.textMuted}
            title="AttentionAI Pro"
            subtitle={`Version ${Constants.expoConfig?.version ?? "1.0.0"} · MediaPipe · YOLOv8 · TensorFlow`}
            last
          />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  serverHead: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.md },
  input: {
    height: 48,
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
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: "600" },
  help: { gap: space.md, paddingTop: space.md },
  helpRow: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  helpNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  helpNumText: { color: colors.accent, fontWeight: "800", fontSize: 12 },
});
