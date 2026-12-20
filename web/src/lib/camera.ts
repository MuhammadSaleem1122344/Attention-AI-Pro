/**
 * Browsers expose the camera (getUserMedia) only on secure pages: https:// or localhost.
 * Opening the app as http://192.168.x.x:8000 from a phone or another PC hides the camera API.
 */
export function canUseLiveCamera(): boolean {
  if (typeof window === "undefined") return false;
  return !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia);
}

/** The same page over HTTPS (the backend serves it on port 8443). */
export function secureUrl(): string | null {
  if (typeof window === "undefined" || window.location.protocol === "https:") return null;
  const { hostname, pathname } = window.location;
  return `https://${hostname}:8443${pathname}`;
}

export function insecureCameraMessage(): string {
  const url = secureUrl();
  return url
    ? `This browser blocks the camera on plain http:// pages. Open ${url} instead (tap "Advanced → Proceed" on the certificate warning), or use "Take Photo" which opens the phone camera directly.`
    : "This browser does not support camera access.";
}

/** "granted" | "denied" | "prompt", or null when the browser cannot tell. */
export async function cameraPermissionState(): Promise<PermissionState | null> {
  try {
    const status = await navigator.permissions.query({ name: "camera" as PermissionName });
    return status.state;
  } catch {
    return null;
  }
}

function siteSettingsHint(): string {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const origin = typeof window !== "undefined" ? window.location.origin : "this site";
  if (/Edg\//.test(ua)) {
    return `In Edge: click the lock icon left of the address → "Permissions for this site" → Camera → Allow. Or open edge://settings/content/camera and remove ${origin} from "Block".`;
  }
  if (/Firefox\//.test(ua)) {
    return "In Firefox: click the camera icon (crossed out) in the address bar and remove \"Blocked temporarily\" / \"Blocked\", then reload.";
  }
  if (/Android/.test(ua)) {
    return `On Android Chrome: tap the icon left of the address → Permissions → Camera → Allow. If Chrome itself has no camera access: phone Settings → Apps → Chrome → Permissions → Camera → Allow.`;
  }
  if (/iPhone|iPad/.test(ua)) {
    return "On iPhone: tap \"aA\" in the address bar → Website Settings → Camera → Allow. Also check Settings → Safari → Camera.";
  }
  return `In Chrome: click the icon left of the address → "Site settings" → Camera → Allow. Or open chrome://settings/content/camera and remove ${origin} from "Not allowed to use your camera".`;
}

/** Turns getUserMedia errors into instructions the user can act on. */
export async function describeCameraError(err: unknown): Promise<string> {
  const name = (err as { name?: string })?.name || "";
  const message = (err as Error)?.message || String(err);
  if (name === "NotAllowedError" || name === "SecurityError") {
    if (/system/i.test(message)) {
      return "Windows is blocking the camera for the browser. Open Windows Settings → Privacy & security → Camera, turn on \"Camera access\" and \"Let desktop apps access your camera\", then reload.";
    }
    const state = await cameraPermissionState();
    const base =
      state === "denied"
        ? "The browser has BLOCKED the camera for this site, so it no longer asks."
        : "Camera permission was not given (the prompt was blocked or dismissed).";
    return `${base} ${siteSettingsHint()} Then reload the page. Meanwhile you can use "Use device camera" or upload a photo.`;
  }
  return cameraErrorMessage(err);
}

/** Synchronous fallback for non-permission errors. */
export function cameraErrorMessage(err: unknown): string {
  const name = (err as { name?: string })?.name || "";
  const message = (err as Error)?.message || String(err);
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera permission was denied. Click the camera / lock icon in the address bar, set Camera to \"Allow\", then reload the page.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera was found. Connect a webcam, or use \"Choose User Photo\" to upload a picture.";
    case "NotReadableError":
    case "AbortError":
      return "The camera is busy in another app (Zoom, Teams, another tab, or the mobile app). Close it and try again.";
    default:
      return `Could not open the camera: ${message}`;
  }
}

/** Ask for the camera with a fallback to any camera if the preferred settings fail. */
export async function openCamera(video: MediaTrackConstraints | boolean = true): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio: false });
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "OverconstrainedError" || name === "NotFoundError") {
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
    throw err;
  }
}
