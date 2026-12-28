import assert from "node:assert/strict";
import test from "node:test";
import {
  commandForCursor,
  extractFencedCodeBlockAt,
  formatTerminalCommand,
  parseRunCodeHotkey,
  pickPythonHeredocDelimiter,
} from "./fenced-code-run.mjs";

function chord(overrides = {}) {
  return {
    type: "keydown",
    key: "Enter",
    code: "Enter",
    ctrlKey: true,
    altKey: true,
    shiftKey: false,
    metaKey: false,
    ...overrides,
  };
}

function offsetOf(text, needle, from = 0) {
  const index = text.indexOf(needle, from);
  assert.notEqual(index, -1, `missing ${JSON.stringify(needle)}`);
  return index;
}

test("Ctrl+Alt+Enter matches e.code even when e.key is not Enter", () => {
  assert.equal(parseRunCodeHotkey(chord()), true);
  assert.equal(parseRunCodeHotkey(chord({ key: "Process" })), true);
  assert.equal(parseRunCodeHotkey(chord({ key: "Unidentified" })), true);
});

test("run-code hotkey rejects Meta, Shift, missing Ctrl+Alt, and other keys", () => {
  assert.equal(parseRunCodeHotkey(chord({ metaKey: true })), false);
  assert.equal(parseRunCodeHotkey(chord({ shiftKey: true })), false);
  assert.equal(parseRunCodeHotkey(chord({ ctrlKey: false })), false);
  assert.equal(parseRunCodeHotkey(chord({ altKey: false })), false);
  assert.equal(parseRunCodeHotkey(chord({ code: "NumpadEnter" })), false);
  assert.equal(parseRunCodeHotkey(null), false);
});

test("extracts a backtick fence, lowercased first info token, and body", () => {
  const text = ["before", "```Python extra", "print(1)", "print(2)", "```", "after"].join("\n");
  const block = extractFencedCodeBlockAt(text, offsetOf(text, "print(1)"));
  assert.equal(block.lang, "python");
  assert.equal(block.code, "print(1)\nprint(2)");
});

test("extracts a tilde fence and treats up to 3 leading spaces as a fence", () => {
  const text = ["  ~~~bash", "echo hi", "  ~~~"].join("\n");
  const block = extractFencedCodeBlockAt(text, offsetOf(text, "echo hi"));
  assert.equal(block.lang, "bash");
  assert.equal(block.code, "echo hi");
});

test("cursor on the opening or closing fence line is inside the block", () => {
  const text = ["```py", "x = 1", "```"].join("\n");
  const open = extractFencedCodeBlockAt(text, offsetOf(text, "```py"));
  const close = extractFencedCodeBlockAt(text, text.lastIndexOf("```"));
  assert.equal(open.code, "x = 1");
  assert.equal(close.code, "x = 1");
  assert.equal(open.lang, "py");
});

test("cursor outside every fence returns null", () => {
  const text = ["intro", "```python", "print(1)", "```", "outro"].join("\n");
  assert.equal(extractFencedCodeBlockAt(text, offsetOf(text, "intro")), null);
  assert.equal(extractFencedCodeBlockAt(text, offsetOf(text, "outro")), null);
});

test("a shorter inner fence stays inside a longer outer fence", () => {
  const text = ["````markdown", "```python", "print(1)", "```", "````"].join("\n");
  const block = extractFencedCodeBlockAt(text, offsetOf(text, "print(1)"));
  assert.equal(block.lang, "markdown");
  assert.equal(block.code, "```python\nprint(1)\n```");
});

test("four leading spaces are not a fence opener", () => {
  const text = ["    ```python", "    print(1)", "    ```"].join("\n");
  assert.equal(extractFencedCodeBlockAt(text, offsetOf(text, "print(1)")), null);
});

test("empty or whitespace-only bodies are detected as empty commands", () => {
  const empty = ["```python", "", "```"].join("\n");
  const blank = ["```python", "   ", "```"].join("\n");
  assert.equal(commandForCursor(empty, offsetOf(empty, "```python")).reason, "empty");
  assert.equal(commandForCursor(blank, offsetOf(blank, "```python")).reason, "empty");
  assert.equal(commandForCursor("no fence", 0).reason, "no-block");
});

test("unclosed fences still count as inside through the end of the document", () => {
  const text = ["```python", "print(1)"].join("\n");
  const block = extractFencedCodeBlockAt(text, offsetOf(text, "print(1)"));
  assert.equal(block.lang, "python");
  assert.equal(block.code, "print(1)");
  assert.equal(block.closeLine, -1);
});

test("shell languages pass the raw body through", () => {
  for (const lang of ["bash", "sh", "zsh", "shell", "console"]) {
    assert.equal(formatTerminalCommand(lang, "echo hi"), "echo hi");
  }
});

test("python and unlabeled fences wrap in a quoted python3 heredoc", () => {
  const expected = "python3 - <<'__MV_PY_EOF__'\nprint(1)\n__MV_PY_EOF__";
  assert.equal(formatTerminalCommand("python", "print(1)"), expected);
  assert.equal(formatTerminalCommand("py", "print(1)"), expected);
  assert.equal(formatTerminalCommand("python3", "print(1)"), expected);
  assert.equal(formatTerminalCommand("", "print(1)"), expected);
});

test("heredoc delimiter bumps when the body already contains the default", () => {
  const code = "print('__MV_PY_EOF__')\n__MV_PY_EOF__";
  assert.equal(pickPythonHeredocDelimiter(code), "__MV_PY_EOF_1__");
  const command = formatTerminalCommand("python", code);
  assert.match(command, /^python3 - <<'__MV_PY_EOF_1__'\n/);
  assert.match(command, /\n__MV_PY_EOF_1__$/);
  assert.equal(command.includes("\n__MV_PY_EOF__\n"), true);
});

test("heredoc delimiter keeps bumping past later collisions", () => {
  const code = ["__MV_PY_EOF__", "__MV_PY_EOF_1__", "print(2)"].join("\n");
  assert.equal(pickPythonHeredocDelimiter(code), "__MV_PY_EOF_2__");
});

test("commandForCursor builds the python wrapper for a cursor inside a block", () => {
  const text = ["```python", "print(1)", "```"].join("\n");
  const result = commandForCursor(text, offsetOf(text, "print(1)"));
  assert.equal(result.ok, true);
  assert.equal(result.command, "python3 - <<'__MV_PY_EOF__'\nprint(1)\n__MV_PY_EOF__");
});
