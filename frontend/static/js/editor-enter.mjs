// What a plain Enter does in the editor.
//
// macOS Korean IME (한글) reports the Enter that should break the line as a
// composition key: `isComposing` and/or `keyCode` 229. CodeMirror drops those
// keys (it is still composing, and on Safari it also drops the Enter that
// arrives just after compositionend). A plain textarea still breaks the line,
// because Hangul does not use Enter to pick a conversion candidate the way
// Japanese does. Claiming that key with preventDefault and insertText makes
// it worse: during composition execCommand reports success and inserts
// nothing, and the editor then stops the event before CodeMirror sees it.
//
// Leaving the composing Enter alone is also wrong on Chrome: the browser
// default then writes two line breaks into the contenteditable, and
// CodeMirror keeps both. preventDefault stops that pair. The newline itself
// is inserted after compositionend, through the editor, once. If
// compositionend never arrives, a short fallback still inserts that one
// newline. Extra breaks that already landed are collapsed back to one.
//
// Japanese/Chinese confirmation is left alone. Only a composition that is
// Hangul, or a line that already contains Hangul before the caret, becomes a
// newline. The second keydown macOS Chrome fires for the same physical Enter
// is swallowed for a few milliseconds so the line breaks once.

const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/;

// Long enough for the echo keydown of one physical Enter, short enough that
// a deliberate second press still breaks the line.
export const IME_ENTER_ECHO_MS = 80;

// Safari delivers compositionend, then the Enter keydown, a few milliseconds
// apart. The committed syllable is sometimes not in the document yet.
const RECENT_COMPOSITION_MS = 100;

// Chrome can commit a Korean composition on Enter without a compositionend
// the editor sees. Long enough for that event, short enough that the caret
// does not sit on the same line.
export const IME_ENTER_FALLBACK_MS = 120;

export function lineIndentAt(value, cursorPos) {
  const text = String(value ?? "");
  const cursor = Math.max(0, Math.min(cursorPos ?? 0, text.length));
  const lineStart = text.lastIndexOf("\n", cursor - 1) + 1;
  let lineEnd = text.indexOf("\n", cursor);
  if (lineEnd === -1) lineEnd = text.length;
  return text.slice(lineStart, lineEnd).match(/^[ \t]*/)[0];
}

export function lineHasHangulBeforeCursor(value, cursorPos) {
  const text = String(value ?? "");
  const cursor = Math.max(0, Math.min(cursorPos ?? 0, text.length));
  const lineStart = text.lastIndexOf("\n", cursor - 1) + 1;
  return HANGUL.test(text.slice(lineStart, cursor));
}

export function isKoreanEnterContext(value, cursorPos, compositionData) {
  const data = compositionData || "";
  if (data.includes("\n") || data.includes("\r")) return false;
  if (HANGUL.test(data)) return true;
  return lineHasHangulBeforeCursor(value, cursorPos);
}

// The newline to insert after a Korean composition, including the line's
// indent, or null when this composition should not break the line.
export function newlineAfterKoreanComposition(value, cursorPos, compositionData) {
  if (!isKoreanEnterContext(value, cursorPos, compositionData)) return null;
  return "\n" + lineIndentAt(value, cursorPos);
}

function lineCount(text) {
  return String(text ?? "").split("\n").length;
}

// True when nothing since `beforeValue` has already broken the line, so the
// deferred Korean Enter still needs to insert one.
export function imeNewlineStillNeeded(beforeValue, afterValue) {
  return lineCount(afterValue) <= lineCount(beforeValue);
}

function applyEdits(value, edits) {
  let next = value;
  let cursorShift = 0;
  for (const edit of edits) {
    next = next.slice(0, edit.from) + edit.insert + next.slice(edit.to);
    cursorShift += edit.insert.length - (edit.to - edit.from);
  }
  return { next, cursorShift };
}

// One Korean Enter must add exactly one line. Chrome's default action during
// composition can add two, and a missing indent on a nested item is the same
// break landing short. Returns the edits that restore that one break, or
// null when the document already has it.
export function koreanEnterRepair(beforeValue, afterValue, cursorPos, compositionData, indent, beforeCursor = null) {
  const before = String(beforeValue ?? "");
  const after = String(afterValue ?? "");
  let cursor = Math.max(0, Math.min(cursorPos ?? after.length, after.length));
  const startCursor = beforeCursor == null ? before.length : beforeCursor;
  if (!isKoreanEnterContext(after, cursor, compositionData) &&
      !isKoreanEnterContext(before, startCursor, compositionData)) {
    return null;
  }
  const added = lineCount(after) - lineCount(before);
  const wantIndent = indent ?? lineIndentAt(before, startCursor);
  const edits = [];

  if (added <= 0) {
    const text = "\n" + wantIndent;
    return { edits: [{ from: cursor, to: cursor, insert: text }], cursor: cursor + text.length };
  }

  if (added > 1) {
    let extra = added - 1;
    let from = cursor;
    while (extra > 0 && from > 0 && after[from - 1] === "\n") {
      from -= 1;
      extra -= 1;
    }
    if (from < cursor) {
      edits.push({ from, to: cursor, insert: "" });
      cursor = from;
    }
    if (extra > 0) {
      const collapsed = applyEdits(after, edits).next;
      let end = collapsed.lastIndexOf("\n");
      let start = end;
      while (extra > 0 && start > 0 && collapsed[start - 1] === "\n") {
        start -= 1;
        extra -= 1;
      }
      if (start < end) {
        edits.push({ from: start, to: end, insert: "" });
        if (cursor > start) cursor -= end - start;
      }
    }
  }

  const current = applyEdits(after, edits).next;
  const lineStart = current.lastIndexOf("\n", cursor - 1) + 1;
  if (lineStart > 0 && wantIndent && !current.slice(lineStart).startsWith(wantIndent)) {
    edits.push({ from: lineStart, to: lineStart, insert: wantIndent });
    if (cursor >= lineStart) cursor += wantIndent.length;
  }

  if (!edits.length) return null;
  return { edits, cursor };
}

function isImeEvent(event) {
  return !!(event.isComposing || event.keyCode === 229);
}

function isNewlineKey(event) {
  if (!event || event.metaKey || event.ctrlKey) return false;
  if (event.key === "Enter") return true;
  // macOS sometimes reports the confirming Enter as "Process" while `code`
  // stays Enter and keyCode stays 229.
  return (event.code === "Enter" || event.code === "NumpadEnter") && isImeEvent(event);
}

export function editorEnterPlan(event, { value = "", selectionStart = 0, compositionData = "", pendingIme = false } = {}, now = 0, echoUntil = 0) {
  if (!isNewlineKey(event)) return { type: "passthrough", prevent: false };
  if (echoUntil && now < echoUntil) return { type: "swallow", prevent: true };
  // The extra Enter macOS delivers before compositionend. Indent carry-over
  // must not grab it: execCommand during composition reports success and
  // inserts nothing, and preventDefault then leaves no newline at all.
  if (pendingIme && !event.isComposing) return { type: "swallow", prevent: true };

  const indent = lineIndentAt(value, selectionStart);
  const text = "\n" + indent;
  const ime = isImeEvent(event);
  if (ime && event.isComposing) {
    // Korean: keep the browser from writing two breaks, then insert one
    // after the composition ends. Japanese/Chinese still confirm on Enter.
    const korean = isKoreanEnterContext(value, selectionStart, compositionData);
    return { type: "ime-defer", prevent: korean };
  }
  if (ime && isKoreanEnterContext(value, selectionStart, compositionData)) {
    return { type: "insert", prevent: true, text, direct: true, echo: true };
  }
  if (ime) return { type: "passthrough", prevent: false };
  // An indented line (a nested "* " or "- " under a numbered item, or a
  // tab) must not go through execCommand. On macOS Chrome that command
  // returns true and inserts nothing, and preventDefault has already
  // stopped CodeMirror from breaking the line. A numbered item has no
  // indent, so it never entered this branch and Enter kept working.
  if (indent) return { type: "insert", prevent: true, text, direct: true };
  return { type: "native", prevent: false };
}

export function createEditorEnterController({
  read,
  insert,
  replace = null,
  now = () => 0,
  schedule = (fn) => fn(),
  hold = () => () => {},
}) {
  let deferred = false;
  let deferredValue = "";
  let deferredCursor = 0;
  let deferredIndent = "";
  let deferredData = "";
  let echoUntil = 0;
  let recentData = "";
  let recentAt = -1e15;
  let openData = "";
  let cancelDefer = () => {};

  const compositionData = () => openData || (now() - recentAt < RECENT_COMPOSITION_MS ? recentData : "");

  const applyRepair = (beforeValue, data, indent, beforeCursor) => {
    const current = read();
    if (current.disabled) return false;
    const repair = koreanEnterRepair(beforeValue, current.value, current.selectionStart, data, indent, beforeCursor);
    if (!repair) return !imeNewlineStillNeeded(beforeValue, current.value);
    echoUntil = now() + IME_ENTER_ECHO_MS;
    if (typeof replace === "function") {
      for (const edit of repair.edits) replace(edit.from, edit.to, edit.insert);
      return true;
    }
    if (repair.edits.length === 1 && repair.edits[0].from === repair.edits[0].to) {
      insert(repair.edits[0].insert);
      return true;
    }
    return false;
  };

  const finishDeferred = (data) => {
    if (!deferred) return;
    cancelDefer();
    cancelDefer = () => {};
    deferred = false;
    const pendingValue = deferredValue;
    const pendingCursor = deferredCursor;
    const pendingIndent = deferredIndent;
    const pendingData = data || deferredData;
    const doc = read();
    if (doc.disabled) return;
    if (newlineAfterKoreanComposition(doc.value, doc.selectionStart, pendingData) != null) {
      echoUntil = now() + IME_ENTER_ECHO_MS;
    }
    schedule(() => {
      applyRepair(pendingValue, pendingData, pendingIndent, pendingCursor);
    });
  };

  return {
    keydown(event) {
      const doc = read();
      if (doc.disabled) return { type: "passthrough", prevent: false };
      const plan = editorEnterPlan(event, {
        value: doc.value,
        selectionStart: doc.selectionStart,
        compositionData: compositionData(),
        pendingIme: deferred,
      }, now(), echoUntil);
      if (plan.type === "ime-defer") {
        cancelDefer();
        deferred = true;
        deferredValue = doc.value;
        deferredCursor = doc.selectionStart;
        deferredIndent = lineIndentAt(doc.value, doc.selectionStart);
        deferredData = compositionData();
        // Chrome may insert the breaks, or insert none, without a
        // compositionend. Settle on exactly one Korean newline either way.
        cancelDefer = hold(() => {
          finishDeferred(deferredData);
        }, IME_ENTER_FALLBACK_MS) || (() => {});
        return plan;
      }
      if (plan.type === "insert" && plan.direct) {
        insert(plan.text);
        if (plan.echo) echoUntil = now() + IME_ENTER_ECHO_MS;
      }
      return plan;
    },
    compositionstart(event) {
      openData = (event && event.data) || "";
    },
    compositionupdate(event) {
      openData = (event && event.data) || openData;
    },
    compositionend(event) {
      const data = (event && event.data) || openData || "";
      openData = "";
      recentData = data;
      recentAt = now();
      finishDeferred(data);
    },
  };
}
