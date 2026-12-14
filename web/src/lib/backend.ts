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
  const clean = httpBaseUrl.replace(/\/+$/, "");
  if (clean.startsWith("https://")) {
    return `wss://${clean.slice("https://".length)}${path}`;
  }
  if (clean.startsWith("http://")) {
    return `ws://${clean.slice("http://".length)}${path}`;
  }
  return `ws://${clean}${path}`;
}
