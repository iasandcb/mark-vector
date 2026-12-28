// Detect a Markdown fenced code block at a cursor offset and format the
// terminal command that runs it. Fence rules follow CommonMark: 0–3 leading
// spaces, 3+ backticks or tildes, an optional info string on the opener,
// and a closer of the same character that is at least as long. Nested
// fences are not a thing — a shorter inner fence is just body text.

export const RUN_CODE_HOTKEY_CODE = "Enter";

const SHELL_LANGS = new Set(["bash", "sh", "zsh", "shell", "console"]);
const HEREDOC_BASE = "__MV_PY_EOF__";
const OPEN_FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/;

export function parseRunCodeHotkey(event) {
  if (!event) return false;
  return Boolean(
    event.ctrlKey &&
      event.altKey &&
      !event.metaKey &&
      !event.shiftKey &&
      event.code === RUN_CODE_HOTKEY_CODE
  );
}

function normalizeNewlines(text) {
  return String(text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function splitLines(text) {
  const source = normalizeNewlines(text);
  const lines = [];
  let start = 0;
  for (let i = 0; i <= source.length; i += 1) {
    if (i === source.length || source[i] === "\n") {
      lines.push({ text: source.slice(start, i), start, end: i });
      start = i + 1;
    }
  }
  return { source, lines };
}

function lineIndexAt(lines, offset) {
  if (!lines.length) return 0;
  const clamped = Math.max(0, offset);
  for (let i = 0; i < lines.length; i += 1) {
    if (clamped <= lines[i].end) return i;
  }
  return lines.length - 1;
}

function parseOpenFence(line) {
  const match = OPEN_FENCE.exec(line);
  if (!match) return null;
  const marker = match[2];
  const info = match[3] ?? "";
  // CommonMark: a backtick fence info string cannot contain a backtick.
  if (marker[0] === "`" && info.includes("`")) return null;
  return {
    char: marker[0],
    length: marker.length,
    indent: match[1].length,
    info: info.trim(),
  };
}

function isCloseFence(line, open) {
  const match = /^( {0,3})(`{3,}|~{3,})[ \t]*$/.exec(line);
  if (!match) return false;
  const marker = match[2];
  return marker[0] === open.char && marker.length >= open.length;
}

function firstInfoToken(info) {
  const token = String(info || "")
    .trim()
    .split(/\s+/)[0];
  return token ? token.toLowerCase() : "";
}

function findClosingLine(lines, openIndex, open) {
  for (let i = openIndex + 1; i < lines.length; i += 1) {
    if (isCloseFence(lines[i].text, open)) return i;
  }
  return -1;
}

// Cursor on the opening or closing fence counts as inside that block.
// `cursor` is a document offset (CodeMirror `selection.main.head`).
export function extractFencedCodeBlockAt(text, cursor) {
  const { source, lines } = splitLines(text);
  if (!lines.length) return null;
  const offset = Number.isFinite(cursor) ? cursor : 0;
  const cursorLine = lineIndexAt(lines, Math.min(Math.max(0, offset), source.length));

  let index = 0;
  while (index < lines.length) {
    const open = parseOpenFence(lines[index].text);
    if (!open) {
      index += 1;
      continue;
    }
    const closeIndex = findClosingLine(lines, index, open);
    const lastInside = closeIndex < 0 ? lines.length - 1 : closeIndex;
    if (cursorLine >= index && cursorLine <= lastInside) {
      const bodyLines = [];
      const bodyEnd = closeIndex < 0 ? lines.length : closeIndex;
      for (let i = index + 1; i < bodyEnd; i += 1) bodyLines.push(lines[i].text);
      return {
        lang: firstInfoToken(open.info),
        info: open.info,
        code: bodyLines.join("\n"),
        openLine: index,
        closeLine: closeIndex,
        fenceChar: open.char,
        fenceLength: open.length,
      };
    }
    index = closeIndex < 0 ? lines.length : closeIndex + 1;
  }
  return null;
}

export function isBlankCode(code) {
  return !String(code ?? "").trim();
}

function lineMatchesDelimiter(code, delimiter) {
  return normalizeNewlines(code)
    .split("\n")
    .some((line) => line === delimiter);
}

export function pickPythonHeredocDelimiter(code) {
  const body = String(code ?? "");
  if (!body.includes(HEREDOC_BASE) && !lineMatchesDelimiter(body, HEREDOC_BASE)) {
    return HEREDOC_BASE;
  }
  for (let n = 1; n < 10000; n += 1) {
    const candidate = `__MV_PY_EOF_${n}__`;
    if (!body.includes(candidate) && !lineMatchesDelimiter(body, candidate)) {
      return candidate;
    }
  }
  return `__MV_PY_EOF_${Date.now()}__`;
}

export function formatTerminalCommand(lang, code) {
  const body = String(code ?? "");
  const tag = String(lang || "").toLowerCase();
  if (SHELL_LANGS.has(tag)) return body;
  const delimiter = pickPythonHeredocDelimiter(body);
  const trailer = body.endsWith("\n") || body.length === 0 ? "" : "\n";
  return `python3 - <<'${delimiter}'\n${body}${trailer}${delimiter}`;
}

export function commandForCursor(text, cursor) {
  const block = extractFencedCodeBlockAt(text, cursor);
  if (!block) return { ok: false, reason: "no-block" };
  if (isBlankCode(block.code)) return { ok: false, reason: "empty", block };
  return {
    ok: true,
    block,
    command: formatTerminalCommand(block.lang, block.code),
  };
}
