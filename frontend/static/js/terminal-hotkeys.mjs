// Keyboard shortcuts for in-panel terminal tabs. Digits are matched on
// KeyboardEvent.code (Digit1..Digit9): macOS Option turns those keys into
// symbols such as ¡, and a Korean IME can replace e.key entirely. The
// chord is Ctrl+Alt; Meta, Shift, and IME composition are ignored.

export const TERMINAL_HOTKEY_MESSAGE = "mark-vector:terminal-hotkey";
export const TERMINAL_FOCUS_MESSAGE = "mark-vector:terminal-focus";

const DIGIT_CODE = /^Digit([1-9])$/;

export function parseTerminalHotkey(event) {
  if (!event || event.isComposing) return null;
  if (event.metaKey || event.shiftKey) return null;
  if (!(event.ctrlKey && event.altKey)) return null;

  if (event.code === "ArrowLeft") return { action: "prev" };
  if (event.code === "ArrowRight") return { action: "next" };

  const digit = DIGIT_CODE.exec(event.code || "");
  if (!digit) return null;
  return { action: "select", index: Number(digit[1]) - 1 };
}

export function parseTerminalHotkeyMessage(data) {
  if (!data || typeof data !== "object") return null;
  if (data.type !== TERMINAL_HOTKEY_MESSAGE) return null;
  if (data.action === "prev" || data.action === "next") {
    return { action: data.action };
  }
  if (data.action !== "select") return null;
  if (!Number.isInteger(data.index) || data.index < 0 || data.index > 8) return null;
  return { action: "select", index: data.index };
}

export function isTrustedTerminalHotkeySource(source, frames) {
  if (!source || !frames) return false;
  for (const frame of frames) {
    if (frame && frame.contentWindow === source) return true;
  }
  return false;
}

export function terminalFrameTargetOrigin(url) {
  try {
    const parsed = new URL(String(url || ""));
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // Fall through: an unusable URL must not become a wildcard target.
  }
  return "";
}

export function resolveTerminalHotkeyTarget(tabCount, activeIndex, command) {
  if (!command || !Number.isInteger(tabCount) || tabCount <= 0) return null;
  if (command.action === "select") {
    if (!Number.isInteger(command.index) || command.index < 0 || command.index >= tabCount) {
      return null;
    }
    return command.index;
  }
  const current = Number.isInteger(activeIndex) && activeIndex >= 0 ? activeIndex : 0;
  if (command.action === "prev") return (current - 1 + tabCount) % tabCount;
  if (command.action === "next") return (current + 1) % tabCount;
  return null;
}
