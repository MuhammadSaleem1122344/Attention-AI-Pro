/**
 * App-only preferences (never sent to the backend). Stored on the phone.
 */

export type LiveQuality = "saver" | "balanced" | "sharp";

export interface AppPrefs {
  /** Picture size / JPEG quality used for live frames. */
  liveQuality: LiveQuality;
  /** Camera used when live tracking starts. */
  defaultCamera: "front" | "back";
  /** Keep the screen on while live tracking. */
  keepAwake: boolean;
  /** Small vibration on taps. */
  haptics: boolean;
  /** Reconnect automatically if the live connection drops. */
  autoReconnect: boolean;
  /** If the current server stops answering, switch to another saved server that works. */
  autoSwitchServer: boolean;
  /** Focus goal for a live session, in minutes (0 = off). */
  focusGoalMin: number;
  /** Eye-break reminder (20-20-20 rule) every N minutes of live tracking (0 = off). */
  breakReminderMin: number;
  /** Servers that worked before; newest first. */
  servers: string[];
}

export const DEFAULT_PREFS: AppPrefs = {
  liveQuality: "balanced",
  defaultCamera: "front",
  keepAwake: true,
  haptics: true,
  autoReconnect: true,
  autoSwitchServer: true,
  focusGoalMin: 25,
  breakReminderMin: 20,
  servers: [],
};

/** Capture settings per quality preset. */
export const QUALITY: Record<LiveQuality, { jpeg: number; target: number; label: string; hint: string }> = {
  saver: { jpeg: 0.3, target: 480, label: "Data saver", hint: "Smallest frames, best on slow or mobile data" },
  balanced: { jpeg: 0.45, target: 640, label: "Balanced", hint: "Good accuracy and speed on Wi-Fi" },
  sharp: { jpeg: 0.6, target: 960, label: "Sharp", hint: "Most detail, needs a fast connection" },
};

export function addServer(list: string[], url: string): string[] {
  const clean = url.trim().replace(/\/+$/, "");
  if (!clean) return list;
  return [clean, ...list.filter((u) => u !== clean)].slice(0, 6);
}

export function serverKind(url: string): { label: string; icon: "globe" | "wifi" | "monitor" } {
  if (/^https:\/\//i.test(url)) return { label: "Public link", icon: "globe" };
  if (/localhost|127\.0\.0\.1/.test(url)) return { label: "This device", icon: "monitor" };
  return { label: "Wi-Fi (same network)", icon: "wifi" };
}
