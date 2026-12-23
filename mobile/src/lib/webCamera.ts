import { Platform } from "react-native";

/**
 * Browser camera helpers for when this app runs in a web browser (Expo web).
 *
 * expo-camera only reports "denied" on web, whatever the cause. Browsers refuse the camera
 * for different reasons (plain http:// page, site blocked, camera busy, no camera), and each
 * needs a different fix, so we ask the browser directly and explain the real cause.
 */

export type WebCameraIssue = "insecure" | "blocked" | "busy" | "none" | "unknown";

export type WebCameraResult = { ok: true } | { ok: false; issue: WebCameraIssue; message: string };

type Nav = {
  userAgent?: string;
  mediaDevices?: { getUserMedia?: (c: unknown) => Promise<{ getTracks(): { stop(): void }[] }> };
};

function browserEnv(): { secure: boolean; host: string; nav: Nav } {
  const g = globalThis as unknown as {
    isSecureContext?: boolean;
    location?: { hostname?: string };
    navigator?: Nav;
  };
  return { secure: g.isSecureContext !== false, host: g.location?.hostname ?? "", nav: g.navigator ?? {} };
}

function siteSettingsHint(ua: string): string {
  if (/Edg\//.test(ua)) return "Click the lock icon next to the address → Permissions for this site → Camera → Allow, then reload.";
  if (/Firefox\//.test(ua)) return "Click the camera icon in the address bar → remove the block, then reload.";
  if (/iPhone|iPad/.test(ua)) return "Open Settings → Safari → Camera → Allow (or tap \"aA\" in the address bar → Website Settings → Camera → Allow), then reload.";
  if (/Android/.test(ua)) return "Tap the settings icon left of the address → Permissions → Camera → Allow, then reload the page.";
  return "Click the icon left of the address → Site settings → Camera → Allow, then reload.";
}

/** The https address of the AttentionAI web app on the backend, where the camera always works. */
export function webAppCameraUrl(backendUrl: string): string {
  const base = backendUrl.trim().replace(/\/+$/, "");
  const m = /^(https?):\/\/([^/:]+)(?::(\d+))?/i.exec(base);
  if (!m) return `${base}/live/`;
  const [, scheme, host, port] = m;
  if (scheme.toLowerCase() === "https") return `${base}/live/`;
  if (host === "localhost" || host === "127.0.0.1") return `http://${host}${port ? `:${port}` : ""}/live/`;
  return `https://${host}:8443/live/`;
}

/** True when the camera cannot work at all because the page is plain http on a network address. */
export function isInsecureWebPage(): boolean {
  if (Platform.OS !== "web") return false;
  const { secure, host } = browserEnv();
  return !secure && host !== "localhost" && host !== "127.0.0.1";
}

/** Opens (and immediately releases) the browser camera so the permission prompt appears. */
export async function requestWebCamera(): Promise<WebCameraResult> {
  if (Platform.OS !== "web") return { ok: true };
  const { nav } = browserEnv();
  const ua = nav.userAgent ?? "";

  if (isInsecureWebPage() || !nav.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      issue: "insecure",
      message:
        "This page was opened over plain http://, and browsers switch the camera off on such pages — no setting can allow it. " +
        "Use the installed app (Expo Go) on your phone, or tap \"Open web app with camera\" below: it runs over https, so the camera works.",
    };
  }

  try {
    const stream = await nav.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true };
  } catch (err) {
    const name = (err as { name?: string })?.name ?? "";
    if (name === "NotAllowedError" || name === "SecurityError") {
      return {
        ok: false,
        issue: "blocked",
        message: `This browser has blocked the camera for this site. ${siteSettingsHint(ua)}`,
      };
    }
    if (name === "NotReadableError" || name === "AbortError" || name === "TrackStartError") {
      return {
        ok: false,
        issue: "busy",
        message: "The camera is being used by another app or tab. Close it (video calls, other camera tabs) and try again.",
      };
    }
    if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") {
      return { ok: false, issue: "none", message: "No camera was found on this device." };
    }
    return {
      ok: false,
      issue: "unknown",
      message: `The browser could not open the camera${name ? ` (${name})` : ""}. Reload the page and try again.`,
    };
  }
}
