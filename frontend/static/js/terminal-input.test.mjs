import assert from "node:assert/strict";
import test from "node:test";
import {
  TERMINAL_INPUT_MESSAGE,
  TERMINAL_READY_MESSAGE,
  createTerminalInputQueue,
  parseTerminalInputMessage,
  parseTerminalReadyMessage,
  postTerminalInput,
  terminalInputPayload,
} from "./terminal-input.mjs";

test("input and ready message types match the iframe contract", () => {
  assert.equal(TERMINAL_INPUT_MESSAGE, "mark-vector:terminal-input");
  assert.equal(TERMINAL_READY_MESSAGE, "mark-vector:terminal-ready");
  assert.deepEqual(terminalInputPayload("python3 -", true), {
    type: TERMINAL_INPUT_MESSAGE,
    text: "python3 -",
    execute: true,
  });
});

test("parseTerminalInputMessage accepts text payloads and rejects junk", () => {
  assert.deepEqual(
    parseTerminalInputMessage({ type: TERMINAL_INPUT_MESSAGE, text: "echo hi", execute: true }),
    { type: TERMINAL_INPUT_MESSAGE, text: "echo hi", execute: true }
  );
  assert.equal(parseTerminalInputMessage({ type: TERMINAL_INPUT_MESSAGE, execute: true }), null);
  assert.equal(parseTerminalInputMessage({ type: "other", text: "x" }), null);
  assert.equal(parseTerminalReadyMessage({ type: TERMINAL_READY_MESSAGE }), true);
  assert.equal(parseTerminalReadyMessage({ type: TERMINAL_INPUT_MESSAGE }), false);
});

test("queued input waits until the iframe is ready, then flushes once", () => {
  const queue = createTerminalInputQueue();
  const payload = terminalInputPayload("print(1)", true);
  queue.queue("t1", payload);
  assert.equal(queue.takeFlush("t1"), null);
  queue.markReady("t1");
  assert.deepEqual(queue.takeFlush("t1"), payload);
  queue.markLoaded("t1");
  assert.equal(queue.takeFlush("t1"), null);
});

test("load fallback flushes a pending payload without a second send on ready", () => {
  const queue = createTerminalInputQueue();
  const payload = terminalInputPayload("echo hi", true);
  queue.queue("t1", payload);
  queue.markLoaded("t1");
  assert.deepEqual(queue.takeFlush("t1"), payload);
  queue.markReady("t1");
  assert.equal(queue.takeFlush("t1"), null);
});

test("already-ready iframes send immediately and drop a stale pending payload", () => {
  const queue = createTerminalInputQueue();
  queue.markReady("t1");
  const first = terminalInputPayload("one", true);
  const second = terminalInputPayload("two", true);
  queue.queue("t1", first);
  assert.deepEqual(queue.takeImmediate("t1", second), second);
  assert.equal(queue.takeFlush("t1"), null);
});

test("reloading a tab clears readiness so the next payload queues again", () => {
  const queue = createTerminalInputQueue();
  queue.markReady("t1");
  queue.markLoaded("t1");
  queue.markUnready("t1");
  const payload = terminalInputPayload("print(2)", true);
  assert.equal(queue.takeImmediate("t1", payload), null);
  assert.equal(queue.peek().payload, payload);
  queue.markReady("t1");
  assert.deepEqual(queue.takeFlush("t1"), payload);
});

test("postTerminalInput uses the iframe origin and reports a missing window", () => {
  const sent = [];
  const frame = {
    contentWindow: {
      postMessage(payload, origin) {
        sent.push({ payload, origin });
      },
    },
  };
  const payload = terminalInputPayload("python3 -", true);
  assert.equal(postTerminalInput(frame, "http://localhost:7681", payload), true);
  assert.deepEqual(sent, [{ payload, origin: "http://localhost:7681" }]);
  assert.equal(postTerminalInput({ contentWindow: null }, "http://localhost:7681", payload), false);
  assert.equal(postTerminalInput(frame, "", payload), false);
});
