import Constants from "expo-constants";
import { filePart } from "@/lib/media";
import { getSessionId } from "@/lib/session";
import type { AttentionTelemetry, ImprovementPlan, SessionSummary, StudioConfig } from "@/lib/types";

export function cleanBase(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/**
 * Best guess for the backend address. In development the phone already talks to the
 * laptop running Metro, so the backend is most likely on the same machine, port 8000.
 */
export function guessBackendUrl(): string {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig
      ?.debuggerHost;
  const host = hostUri?.split(":")[0];
  if (host && host !== "localhost" && host !== "127.0.0.1") {
    return `http://${host}:8000`;
  }
  return "http://192.168.1.10:8000";
}

/** Backend URL for a path, tagged with this install's anonymous session id. */
export function apiUrl(baseUrl: string, path: string): string {
  const sep = path.includes("?") ? "&" : "?";
  return `${cleanBase(baseUrl)}${path}${sep}sid=${encodeURIComponent(getSessionId())}`;
}

export function toWebSocketUrl(httpBaseUrl: string, path = "/ws/attention"): string {
  const full = apiUrl(httpBaseUrl, path);
  if (full.startsWith("https://")) return `wss://${full.slice(8)}`;
  if (full.startsWith("http://")) return `ws://${full.slice(7)}`;
  return `ws://${full}`;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export type HealthResult = {
  ok: boolean;
  summary?: SessionSummary;
  /** Round-trip time in ms when the server answered. */
  latencyMs?: number;
  /** Public https link announced by the server (PUBLIC=1), if any. */
  publicUrl?: string | null;
  /** Why it failed, in plain words. */
  reason?: string;
};

export async function checkHealth(baseUrl: string, timeoutMs = 4000): Promise<HealthResult> {
  const started = Date.now();
  try {
    const res = await fetchWithTimeout(apiUrl(baseUrl, "/api/health"), {}, timeoutMs);
    if (!res.ok) return { ok: false, reason: `The server answered with an error (${res.status}).` };
    const json = await res.json();
    return { ok: true, summary: json.summary, latencyMs: Date.now() - started, publicUrl: json.public_url ?? null };
  } catch (err) {
    const aborted = (err as Error).name === "AbortError";
    return {
      ok: false,
      reason: aborted
        ? "No answer in time. The PC may be off, on another network, or blocking the connection (firewall)."
        : "Could not connect. Check the address, that server.py is running, and the PC firewall.",
    };
  }
}

export class AnalysisRejected extends Error {}

function errorText(data: unknown, status: number): string {
  if (data && typeof data === "object") {
    const d = data as { error?: unknown; detail?: unknown };
    if (typeof d.error === "string") return d.error;
    if (typeof d.detail === "string") return d.detail;
    if (Array.isArray(d.detail)) return "The server could not read the request.";
  }
  return `The server returned an error (${status}).`;
}

export async function analyzePhoto(
  baseUrl: string,
  image: { uri: string; name?: string | null; mimeType?: string | null },
  config: StudioConfig
): Promise<AttentionTelemetry> {
  const form = new FormData();
  const part = await filePart({
    uri: image.uri,
    name: "photo.jpg", // the original file name is never sent
    mimeType: image.mimeType || "image/jpeg",
  });
  if (part.filename) form.append("file", part.value, part.filename);
  else form.append("file", part.value);

  const fields: (keyof StudioConfig)[] = [
    "use_yolo",
    "use_tf",
    "use_clahe",
    "show_heatmap",
    "heatmap_mode",
    "heatmap_alpha",
    "show_yolo_boxes",
    "show_landmarks",
    "show_gaze",
    "show_pose",
    "show_bbox",
    "show_hud",
  ];
  for (const key of fields) form.append(key, String(config[key]));

  let res: Response;
  try {
    res = await fetchWithTimeout(
      apiUrl(baseUrl, "/api/analyze/photo"),
      { method: "POST", body: form },
      90000
    );
  } catch (err) {
    const aborted = (err as Error).name === "AbortError";
    throw new Error(
      aborted
        ? "The analysis took too long. Check that the backend is running."
        : `Could not reach the backend at ${cleanBase(baseUrl)}.`
    );
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok || !data || (data as AttentionTelemetry).allowed === false) {
    const msg = errorText(data, res.status);
    if (res.status === 422) throw new AnalysisRejected(msg);
    throw new Error(msg);
  }
  return data as AttentionTelemetry;
}

export async function resetBackendSession(baseUrl: string): Promise<void> {
  try {
    await fetchWithTimeout(apiUrl(baseUrl, "/api/session/reset"), { method: "POST" }, 5000);
  } catch {
    // offline: local state is still cleared
  }
}

export function reportUrl(baseUrl: string, kind: "json" | "csv"): string {
  return apiUrl(baseUrl, `/api/report/${kind}`);
}

export async function fetchImprovementPlan(baseUrl: string): Promise<ImprovementPlan | null> {
  try {
    const res = await fetchWithTimeout(apiUrl(baseUrl, "/api/report/insights"), {}, 8000);
    if (!res.ok) return null;
    return (await res.json()) as ImprovementPlan;
  } catch {
    return null;
  }
}
