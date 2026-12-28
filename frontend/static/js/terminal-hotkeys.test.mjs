import assert from "node:assert/strict";
import test from "node:test";
import {
  TERMINAL_FOCUS_MESSAGE,
  TERMINAL_HOTKEY_MESSAGE,
  isTrustedTerminalHotkeySource,
  parseTerminalHotkey,
  parseTerminalHotkeyMessage,
  resolveTerminalHotkeyTarget,
  terminalFrameTargetOrigin,
} from "./terminal-hotkeys.mjs";

function chord(overrides = {}) {
  return {
    type: "keydown",
    key: "ArrowRight",
    code: "ArrowRight",
    ctrlKey: true,
    altKey: true,
    shiftKey: false,
    metaKey: false,
    isComposing: false,
    ...overrides,
  };
}

test("Ctrl+Alt+ArrowLeft/Right parse as previous and next", () => {
  assert.deepEqual(parseTerminalHotkey(chord({ key: "ArrowLeft", code: "ArrowLeft" })), {
    action: "prev",
  });
  assert.deepEqual(parseTerminalHotkey(chord()), { action: "next" });
});

test("digits match e.code Digit1..Digit9 even when e.key is a macOS Option symbol", () => {
  const macOptionKeys = ["¡", "™", "£", "¢", "∞", "§", "¶", "•", "ª"];
  for (let n = 1; n <= 9; n += 1) {
    assert.deepEqual(
      parseTerminalHotkey(
        chord({
          key: macOptionKeys[n - 1],
          code: `Digit${n}`,
        })
      ),
      { action: "select", index: n - 1 }
    );
  }
});

test("Digit matching ignores a Korean IME e.key and still uses e.code", () => {
  assert.deepEqual(
    parseTerminalHotkey(chord({ key: "ㄱ", code: "Digit1" })),
    { action: "select", index: 0 }
  );
  assert.deepEqual(
    parseTerminalHotkey(chord({ key: "Process", code: "Digit9" })),
    { action: "select", index: 8 }
  );
});

test("modifier guards reject Meta, Shift, composition, and missing Ctrl+Alt", () => {
  assert.equal(parseTerminalHotkey(chord({ metaKey: true })), null);
  assert.equal(parseTerminalHotkey(chord({ shiftKey: true })), null);
  assert.equal(parseTerminalHotkey(chord({ isComposing: true })), null);
  assert.equal(parseTerminalHotkey(chord({ ctrlKey: false })), null);
  assert.equal(parseTerminalHotkey(chord({ altKey: false })), null);
  assert.equal(parseTerminalHotkey(chord({ ctrlKey: false, altKey: false })), null);
  assert.equal(parseTerminalHotkey(chord({ code: "Digit0", key: "0" })), null);
  assert.equal(parseTerminalHotkey(chord({ code: "Numpad1", key: "1" })), null);
  assert.equal(parseTerminalHotkey(null), null);
});

test("prev/next wrap around the tab list and select ignores an index past the last tab", () => {
  assert.equal(resolveTerminalHotkeyTarget(3, 0, { action: "prev" }), 2);
  assert.equal(resolveTerminalHotkeyTarget(3, 2, { action: "next" }), 0);
  assert.equal(resolveTerminalHotkeyTarget(3, 1, { action: "next" }), 2);
  assert.equal(resolveTerminalHotkeyTarget(3, 1, { action: "select", index: 0 }), 0);
  assert.equal(resolveTerminalHotkeyTarget(3, 1, { action: "select", index: 2 }), 2);
  assert.equal(resolveTerminalHotkeyTarget(3, 1, { action: "select", index: 3 }), null);
  assert.equal(resolveTerminalHotkeyTarget(3, 1, { action: "select", index: 8 }), null);
  assert.equal(resolveTerminalHotkeyTarget(1, 0, { action: "prev" }), 0);
  assert.equal(resolveTerminalHotkeyTarget(0, 0, { action: "next" }), null);
});

test("postMessage payloads parse prev, next, and select, and reject junk", () => {
  assert.equal(TERMINAL_HOTKEY_MESSAGE, "mark-vector:terminal-hotkey");
  assert.equal(TERMINAL_FOCUS_MESSAGE, "mark-vector:terminal-focus");
  assert.deepEqual(parseTerminalHotkeyMessage({ type: TERMINAL_HOTKEY_MESSAGE, action: "prev" }), {
    action: "prev",
  });
  assert.deepEqual(parseTerminalHotkeyMessage({ type: TERMINAL_HOTKEY_MESSAGE, action: "next" }), {
    action: "next",
  });
  assert.deepEqual(
    parseTerminalHotkeyMessage({ type: TERMINAL_HOTKEY_MESSAGE, action: "select", index: 4 }),
    { action: "select", index: 4 }
  );
  assert.equal(parseTerminalHotkeyMessage({ type: "other", action: "next" }), null);
  assert.equal(parseTerminalHotkeyMessage({ type: TERMINAL_HOTKEY_MESSAGE, action: "select" }), null);
  assert.equal(
    parseTerminalHotkeyMessage({ type: TERMINAL_HOTKEY_MESSAGE, action: "select", index: 9 }),
    null
  );
  assert.equal(
    parseTerminalHotkeyMessage({ type: TERMINAL_HOTKEY_MESSAGE, action: "select", index: 1.5 }),
    null
  );
  assert.equal(parseTerminalHotkeyMessage("mark-vector:terminal-hotkey"), null);
});

test("postMessage source verification accepts only a mounted iframe contentWindow", () => {
  const trusted = { id: "trusted-window" };
  const other = { id: "other-window" };
  const frames = [
    { contentWindow: trusted },
    { contentWindow: { id: "second-window" } },
  ];
  assert.equal(isTrustedTerminalHotkeySource(trusted, frames), true);
  assert.equal(isTrustedTerminalHotkeySource(other, frames), false);
  assert.equal(isTrustedTerminalHotkeySource(null, frames), false);
  assert.equal(isTrustedTerminalHotkeySource(trusted, []), false);
  assert.equal(isTrustedTerminalHotkeySource(trusted, [{ contentWindow: null }]), false);
});

test("iframe postMessage targetOrigin uses a validated http(s) origin", () => {
  assert.equal(terminalFrameTargetOrigin("http://localhost:7681/term"), "http://localhost:7681");
  assert.equal(terminalFrameTargetOrigin("https://mac.tailnet.ts.net:7681/"), "https://mac.tailnet.ts.net:7681");
  assert.equal(terminalFrameTargetOrigin("javascript:alert(1)"), "");
  assert.equal(terminalFrameTargetOrigin("not a url"), "");
  assert.equal(terminalFrameTargetOrigin(""), "");
});
