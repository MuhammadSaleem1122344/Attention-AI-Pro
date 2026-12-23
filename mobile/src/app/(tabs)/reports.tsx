import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Linking, Platform, StyleSheet, Text, View } from "react-native";
import { AiPlanCard } from "@/components/AiPlanCard";
import { HistoryList } from "@/components/analysis";
import { Legend, SignalBars, TrendChart } from "@/components/charts";
import {
  Badge,
  Banner,
  Button,
  Card,
  Columns,
  Grid,
  Screen,
  Stat,
  SwitchRow,
} from "@/components/ui";
import { useStudio } from "@/context/StudioContext";
import { fetchImprovementPlan, reportUrl } from "@/lib/api";
import { gradeShareText, shareOnWhatsApp, siteUrl } from "@/lib/share";
import type { ImprovementPlan } from "@/lib/types";
import { exportReportPdf, previewReport } from "@/lib/pdf";
import { colors, space, type } from "@/lib/theme";

export default function ReportsScreen() {
  const {
    backendUrl,
    summary,
    timeline,
    history,
    photoTelemetry,
    liveTelemetry,
    resetSession,
    refreshHealth,
  } = useStudio();

  const [includeImages, setIncludeImages] = useState(true);
  const [busy, setBusy] = useState<"pdf" | "print" | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; message: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const latest = timeline[timeline.length - 1];

  const [plan, setPlan] = useState<ImprovementPlan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const loadPlan = useCallback(async () => {
    setPlanLoading(true);
    setPlan(await fetchImprovementPlan(backendUrl));
    setPlanLoading(false);
  }, [backendUrl]);
  const frames = summary?.total_frames ?? 0;
  // Refresh the plan when the session gets new readings (debounced).
  useEffect(() => {
    const t = setTimeout(loadPlan, 300);
    return () => clearTimeout(t);
  }, [loadPlan, frames]);

  const distribution = useMemo(() => {
    const dist = summary?.state_distribution ?? {};
    const total = Object.values(dist).reduce((a, b) => a + b, 0);
    if (!total) return null;
    return Object.fromEntries(
      Object.entries(dist)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => [k, (v / total) * 100])
    );
  }, [summary]);

  const reportInput = {
    summary,
    timeline,
    history,
    photo: photoTelemetry,
    live: liveTelemetry,
    includeImages,
    plan,
  };

  const onExportPdf = async () => {
    setBusy("pdf");
    setNotice(null);
    try {
      const res = await exportReportPdf(reportInput);
      if (!res.shared) setNotice({ kind: "ok", message: `PDF saved to ${res.uri}` });
    } catch (err) {
      setNotice({ kind: "error", message: `Could not create the PDF: ${(err as Error).message}` });
    } finally {
      setBusy(null);
    }
  };

  const onPrint = async () => {
    setBusy("print");
    setNotice(null);
    try {
      await previewReport(reportInput);
    } catch (err) {
      const msg = (err as Error).message;
      if (!/cancel/i.test(msg)) setNotice({ kind: "error", message: `Could not print: ${msg}` });
    } finally {
      setBusy(null);
    }
  };

  const openRaw = (kind: "json" | "csv") => {
    Linking.openURL(reportUrl(backendUrl, kind)).catch(() =>
      setNotice({ kind: "error", message: "Could not open the download link." })
    );
  };

  const confirmReset = () => {
    const run = async () => {
      await resetSession();
      setNotice({ kind: "ok", message: "Session data cleared." });
    };
    if (Platform.OS === "web") {
      run();
      return;
    }
    Alert.alert(
      "Clear session data?",
      "This removes all analyses, the trend and the summary from this session on the phone and on the backend.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Clear", style: "destructive", onPress: run },
      ]
    );
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshHealth(), loadPlan()]);
    setRefreshing(false);
  };

  const hasData = (summary?.total_frames ?? 0) > 0 || history.length > 0;

  return (
    <Screen
      title="Reports"
      subtitle="AI plan, trends and downloads"
      icon="bar-chart-2"
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {notice && <Banner kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}

      <AiPlanCard plan={plan} loading={planLoading} onRefresh={loadPlan} />
      {plan?.ready && plan.grade && (
        <Button
          label="Share my grade on WhatsApp"
          icon="message-circle"
          variant="secondary"
          onPress={() => shareOnWhatsApp(gradeShareText(plan.grade ?? "", plan.focus_score, siteUrl(backendUrl)))}
        />
      )}

      <Card
        title="PDF report"
        subtitle="AI improvement plan, summary, trend chart, history and the latest photo analysis"
        right={<Badge label="New" tone="accent" />}
      >
        <SwitchRow
          label="Include analysis images"
          description="Adds the overlay and Grad-CAM image of the latest photo. Makes the file larger."
          value={includeImages}
          onChange={setIncludeImages}
          last
        />
        <View style={styles.actions}>
          <Button
            label="Export & share PDF"
            icon="share"
            onPress={onExportPdf}
            loading={busy === "pdf"}
            disabled={!!busy || !hasData}
            style={styles.action}
          />
          <Button
            label="Print"
            icon="printer"
            variant="secondary"
            onPress={onPrint}
            loading={busy === "print"}
            disabled={!!busy || !hasData}
            style={styles.action}
          />
        </View>
        {!hasData && (
          <Text style={[type.small, { marginTop: space.sm }]}>
            Analyze a photo or run live tracking first to create a report.
          </Text>
        )}
      </Card>

      <Card title="Summary">
        <Grid phone={2} tablet={4}>
          <Stat label="Frames / photos" value={summary?.total_frames ?? 0} />
          <Stat label="Avg. attention" value={`${summary?.avg_attention_score ?? 0}%`} />
          <Stat label="Avg. fatigue" value={`${summary?.avg_fatigue_index ?? 0}%`} />
          <Stat
            label="Range"
            value={summary ? `${summary.min_attention_score}–${summary.max_attention_score}%` : "—"}
          />
          <Stat label="Blinks" value={summary?.total_blinks ?? 0} />
          <Stat label="Faces found" value={summary?.faces_detected ?? 0} />
          <Stat
            label="Drowsy alerts"
            value={summary?.drowsy_alerts ?? 0}
            color={summary?.drowsy_alerts ? colors.warn : colors.text}
          />
          <Stat
            label="Phone alerts"
            value={summary?.phone_alerts ?? 0}
            color={summary?.phone_alerts ? colors.bad : colors.text}
          />
        </Grid>
      </Card>

      <Columns ratio={[1.5, 1]} breakpoint={900}>
        <Card title="Attention and fatigue" subtitle="Last 80 analyzed frames, in percent">
          <View style={{ gap: space.md }}>
            <Legend
              items={[
                { label: "Attention", color: colors.accent, value: latest ? `${latest.attention.toFixed(0)}%` : undefined },
                { label: "Fatigue", color: colors.orange, value: latest ? `${latest.fatigue.toFixed(0)}%` : undefined },
              ]}
            />
            <TrendChart points={timeline} />
          </View>
        </Card>
        <Card title="Time in each state">
          <SignalBars data={distribution} color={colors.violet} empty="No states recorded yet." />
        </Card>
      </Columns>

      <Card title="Recent analyses" right={<Badge label={String(history.length)} />}>
        <HistoryList rows={history} empty="Nothing analyzed in this session yet." />
      </Card>

      <Card title="Raw data" subtitle="Full session log from the backend">
        <View style={styles.actions}>
          <Button label="JSON" icon="download" variant="secondary" onPress={() => openRaw("json")} style={styles.action} />
          <Button label="CSV" icon="download" variant="secondary" onPress={() => openRaw("csv")} style={styles.action} />
          <Button label="Clear session" icon="trash-2" variant="danger" onPress={confirmReset} style={styles.action} />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.md },
  action: { flexGrow: 1, flexBasis: 140 },
});
