import Storage from "expo-sqlite/kv-store";

/**
 * A random, anonymous id for this install. The backend keeps each id's scores
 * apart, so nobody else using the same server can see this phone's results.
 * It contains no personal data, and pictures are never stored on the server.
 */
const KEY = "attentionai.sid";
let cached: string | null = null;

function randomId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  let out = "";
  for (let i = 0; i < 32; i += 1) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

export function getSessionId(): string {
  if (cached) return cached;
  try {
    const saved = Storage.getItemSync(KEY);
    if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved)) {
      cached = saved;
      return saved;
    }
  } catch {
    // storage unavailable: fall through to an in-memory id
  }
  cached = randomId();
  try {
    Storage.setItemSync(KEY, cached);
  } catch {
    // keep the in-memory id
  }
  return cached;
}

/** Start over with a new anonymous id (used by "Clear local data"). */
export function resetSessionId(): string {
  cached = null;
  try {
    Storage.removeItemSync(KEY);
  } catch {
    // ignore
  }
  return getSessionId();
}
