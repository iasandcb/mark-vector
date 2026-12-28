import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_TERMINAL_URL,
  TERMINAL_URL_STORAGE_KEY,
  loadTerminalUrl,
  normalizeTerminalUrl,
  resetTerminalUrl,
  saveTerminalUrl,
} from "./terminal-url.mjs";

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
    snapshot() {
      return { ...data };
    },
  };
}

test("the default terminal URL is the local ttyd address", () => {
  assert.equal(DEFAULT_TERMINAL_URL, "http://localhost:7681/");
  assert.equal(TERMINAL_URL_STORAGE_KEY, "mark-vector:terminal-url");
});

test("http and https URLs are accepted and normalized", () => {
  assert.deepEqual(normalizeTerminalUrl("http://localhost:7681/"), {
    ok: true,
    url: "http://localhost:7681/",
  });
  assert.deepEqual(normalizeTerminalUrl("  https://localhost:7681  "), {
    ok: true,
    url: "https://localhost:7681/",
  });
  assert.deepEqual(normalizeTerminalUrl("https://mac.tailnet.ts.net:7681/"), {
    ok: true,
    url: "https://mac.tailnet.ts.net:7681/",
  });
});

test("javascript, data, and other non-http schemes are rejected", () => {
  for (const raw of [
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html,hi",
    "file:///etc/passwd",
    "vbscript:msgbox(1)",
    "blob:http://localhost/1",
    "ftp://localhost:7681/",
  ]) {
    const parsed = normalizeTerminalUrl(raw);
    assert.equal(parsed.ok, false, raw);
    assert.equal(parsed.reason, "scheme", raw);
  }
});

test("empty and malformed values are rejected", () => {
  assert.equal(normalizeTerminalUrl("").ok, false);
  assert.equal(normalizeTerminalUrl("   ").reason, "empty");
  assert.equal(normalizeTerminalUrl("localhost:7681").ok, false);
  assert.equal(normalizeTerminalUrl("not a url").ok, false);
  assert.equal(normalizeTerminalUrl(null).ok, false);
});

test("a saved URL is persisted and loaded back", () => {
  const storage = memoryStorage();
  const saved = saveTerminalUrl(storage, "https://localhost:7681/");
  assert.equal(saved.ok, true);
  assert.equal(storage.snapshot()[TERMINAL_URL_STORAGE_KEY], "https://localhost:7681/");
  assert.equal(loadTerminalUrl(storage), "https://localhost:7681/");
});

test("an invalid save leaves the previous stored URL alone", () => {
  const storage = memoryStorage({ [TERMINAL_URL_STORAGE_KEY]: "http://localhost:7681/" });
  const saved = saveTerminalUrl(storage, "javascript:alert(1)");
  assert.equal(saved.ok, false);
  assert.equal(loadTerminalUrl(storage), "http://localhost:7681/");
});

test("a corrupt stored value falls back to the default, and reset restores it", () => {
  const storage = memoryStorage({ [TERMINAL_URL_STORAGE_KEY]: "javascript:alert(1)" });
  assert.equal(loadTerminalUrl(storage), DEFAULT_TERMINAL_URL);
  saveTerminalUrl(storage, "https://example.test:7681/");
  assert.equal(resetTerminalUrl(storage), DEFAULT_TERMINAL_URL);
  assert.equal(storage.snapshot()[TERMINAL_URL_STORAGE_KEY], undefined);
  assert.equal(loadTerminalUrl(storage), DEFAULT_TERMINAL_URL);
});
