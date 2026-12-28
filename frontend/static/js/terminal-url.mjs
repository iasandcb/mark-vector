// The preview pane's Terminal tab embeds a local (or Tailscale) terminal
// page. The URL is a browser preference: ttyd defaults to
// http://localhost:7681/, Safari on another device often needs the HTTPS
// Tailscale name instead. Only http: and https: are accepted so a stored
// value can never become a javascript: or data: navigation.

export const TERMINAL_URL_STORAGE_KEY = "mark-vector:terminal-url";
export const DEFAULT_TERMINAL_URL = "http://localhost:7681/";

const BLOCKED_SCHEMES = ["javascript:", "data:", "vbscript:", "file:", "blob:"];

export function normalizeTerminalUrl(raw) {
  if (typeof raw !== "string") return { ok: false, reason: "invalid" };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  const lower = trimmed.toLowerCase();
  if (BLOCKED_SCHEMES.some((scheme) => lower.startsWith(scheme))) {
    return { ok: false, reason: "scheme" };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "scheme" };
  }
  if (!parsed.hostname) return { ok: false, reason: "invalid" };
  return { ok: true, url: parsed.href };
}

export function loadTerminalUrl(storage) {
  try {
    const stored = storage.getItem(TERMINAL_URL_STORAGE_KEY);
    const parsed = normalizeTerminalUrl(stored);
    if (parsed.ok) return parsed.url;
  } catch {
    // storage blocked - fall through to the default
  }
  return DEFAULT_TERMINAL_URL;
}

export function saveTerminalUrl(storage, raw) {
  const parsed = normalizeTerminalUrl(raw);
  if (!parsed.ok) return parsed;
  try {
    storage.setItem(TERMINAL_URL_STORAGE_KEY, parsed.url);
  } catch {
    // storage unavailable - the URL still applies for this page
  }
  return parsed;
}

export function resetTerminalUrl(storage) {
  try {
    storage.removeItem(TERMINAL_URL_STORAGE_KEY);
  } catch {
    // storage unavailable - nothing to clear
  }
  return DEFAULT_TERMINAL_URL;
}
