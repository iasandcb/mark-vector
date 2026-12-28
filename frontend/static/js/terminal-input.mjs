// Parent → terminal iframe input. The active tab may still be loading when
// the editor asks to run a code block, so payloads wait for
// `mark-vector:terminal-ready` or a short post-load fallback, and each
// queued payload is flushed once.

export const TERMINAL_INPUT_MESSAGE = "mark-vector:terminal-input";
export const TERMINAL_READY_MESSAGE = "mark-vector:terminal-ready";

export function parseTerminalReadyMessage(data) {
  return Boolean(data && typeof data === "object" && data.type === TERMINAL_READY_MESSAGE);
}

export function parseTerminalInputMessage(data) {
  if (!data || typeof data !== "object") return null;
  if (data.type !== TERMINAL_INPUT_MESSAGE) return null;
  if (typeof data.text !== "string") return null;
  return { type: TERMINAL_INPUT_MESSAGE, text: data.text, execute: Boolean(data.execute) };
}

export function terminalInputPayload(text, execute = true) {
  return {
    type: TERMINAL_INPUT_MESSAGE,
    text: String(text ?? ""),
    execute: Boolean(execute),
  };
}

export function createTerminalInputQueue() {
  let pending = null;
  let nextToken = 1;
  const ready = new Set();
  const loaded = new Set();
  const flushedTokens = new Set();

  function canFlush(tabId) {
    return ready.has(tabId) || loaded.has(tabId);
  }

  return {
    queue(tabId, payload) {
      const token = nextToken;
      nextToken += 1;
      pending = { tabId, payload, token };
      return token;
    },
    markReady(tabId) {
      if (tabId) ready.add(tabId);
    },
    markLoaded(tabId) {
      if (tabId) loaded.add(tabId);
    },
    markUnready(tabId) {
      ready.delete(tabId);
      loaded.delete(tabId);
    },
    isReady(tabId) {
      return canFlush(tabId);
    },
    peek() {
      return pending;
    },
    takeFlush(tabId) {
      if (!pending || pending.tabId !== tabId) return null;
      if (!canFlush(tabId)) return null;
      if (flushedTokens.has(pending.token)) {
        pending = null;
        return null;
      }
      flushedTokens.add(pending.token);
      const payload = pending.payload;
      pending = null;
      return payload;
    },
    takeImmediate(tabId, payload) {
      if (!canFlush(tabId)) {
        this.queue(tabId, payload);
        return null;
      }
      pending = null;
      return payload;
    },
  };
}

export function postTerminalInput(frame, origin, payload) {
  if (!frame || !frame.contentWindow || !origin || !payload) return false;
  try {
    frame.contentWindow.postMessage(payload, origin);
    return true;
  } catch {
    return false;
  }
}
