import { Linking, Platform } from "react-native";

const DEFAULT_SITE = "https://attention-ai-pro.onrender.com";

/** Public link to share: env override, else an https backend, else the Render site. */
export function siteUrl(backendUrl?: string): string {
  const fromEnv = process.env.EXPO_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  if (backendUrl && /^https:\/\//.test(backendUrl) && !/\b(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(backendUrl)) {
    return backendUrl.replace(/\/+$/, "");
  }
  return DEFAULT_SITE;
}

/**
 * Open WhatsApp with a ready-to-send message. Uses the app when installed,
 * otherwise the wa.me web link (which also works on desktop).
 * Only text is shared — never a picture.
 */
export async function shareOnWhatsApp(text: string): Promise<void> {
  const encoded = encodeURIComponent(text);
  const web = `https://wa.me/?text=${encoded}`;
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") window.open(web, "_blank", "noopener,noreferrer");
    return;
  }
  try {
    await Linking.openURL(`whatsapp://send?text=${encoded}`);
  } catch {
    await Linking.openURL(web).catch(() => undefined);
  }
}

export function scoreShareText(score: number, label: string, link: string): string {
  return `🎯 My attention score on AttentionAI Pro: ${Math.round(score)}/100 (${label}).\nCheck yours — pictures are never saved:\n${link}`;
}

export function gradeShareText(grade: string, focus: number | null, link: string): string {
  const f = focus == null ? "" : ` · focus ${Math.round(focus)}/100`;
  return `📈 My AttentionAI Pro session grade: ${grade}${f}.\nTry it yourself (pictures are never saved):\n${link}`;
}
