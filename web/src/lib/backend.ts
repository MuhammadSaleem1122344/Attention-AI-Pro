export function getDefaultBackendUrl(): string {
  if (typeof window === "undefined") {
    return process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  // When exported Next.js is served directly by FastAPI, use same origin automatically
  if (window.location.port !== "3000") {
    return window.location.origin;
  }
  return "http://127.0.0.1:8000";
}

export function toWebSocketUrl(httpBaseUrl: string, path = "/ws/attention"): string {
  const full = apiUrl(httpBaseUrl, path); // includes this browser's ?sid=
  if (full.startsWith("https://")) return `wss://${full.slice("https://".length)}`;
  if (full.startsWith("http://")) return `ws://${full.slice("http://".length)}`;
  return `ws://${full}`;
}

/**
 * Private, random id for this browser. The server keeps a separate session per id, so on a
 * public server nobody sees anyone else's results. It is not linked to any personal data.
 */
export function getSessionId(): string {
  if (typeof window === "undefined") return "";
  const KEY = "attentionai.sid";
  try {
    let sid = window.localStorage.getItem(KEY);
    if (!sid || !/^[A-Za-z0-9_-]{8,64}$/.test(sid)) {
      sid =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      window.localStorage.setItem(KEY, sid);
    }
    return sid;
  } catch {
    return "";
  }
}

/** API URL for this browser's session (works for fetch, downloads and WebSockets). */
export function apiUrl(base: string, path: string): string {
  const clean = base.replace(/\/+$/, "");
  const sid = getSessionId();
  if (!sid) return `${clean}${path}`;
  return `${clean}${path}${path.includes("?") ? "&" : "?"}sid=${encodeURIComponent(sid)}`;
}
