import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  PREVIEW_VIEWS,
  normalizePreviewView,
  previewViewShowsAnalysis,
  terminalFramePlan,
} from "./preview-view.mjs";

const html = fs.readFileSync(new URL("../../index.html", import.meta.url), "utf8");

test("unknown preview views fall back to Preview", () => {
  assert.deepEqual(PREVIEW_VIEWS, ["preview", "evaluate", "formalize", "terminal"]);
  assert.equal(normalizePreviewView("terminal"), "terminal");
  assert.equal(normalizePreviewView("evaluate"), "evaluate");
  assert.equal(normalizePreviewView("nope"), "preview");
  assert.equal(normalizePreviewView(undefined), "preview");
});

test("only Evaluate and Formalize show the analysis panel", () => {
  assert.equal(previewViewShowsAnalysis("evaluate"), true);
  assert.equal(previewViewShowsAnalysis("formalize"), true);
  assert.equal(previewViewShowsAnalysis("preview"), false);
  assert.equal(previewViewShowsAnalysis("terminal"), false);
});

test("the terminal iframe loads on first open and stays mounted afterwards", () => {
  assert.deepEqual(terminalFramePlan({ view: "preview", loaded: false }), {
    show: false,
    load: false,
    keepMounted: false,
  });
  assert.deepEqual(terminalFramePlan({ view: "terminal", loaded: false }), {
    show: true,
    load: true,
    keepMounted: true,
  });
  assert.deepEqual(terminalFramePlan({ view: "preview", loaded: true }), {
    show: false,
    load: false,
    keepMounted: true,
  });
  assert.deepEqual(terminalFramePlan({ view: "terminal", loaded: true }), {
    show: true,
    load: false,
    keepMounted: true,
  });
});

test("the editor page offers Preview and Terminal tabs and does not load an iframe up front", () => {
  assert.match(html, /data-view="preview"/);
  assert.match(html, /data-view="terminal"/);
  assert.match(html, /id="terminal-view"/);
  assert.match(html, /id="terminal-frames"/);
  assert.match(html, /id="terminal-tabs"/);
  assert.match(html, /id="terminal-add-btn"/);
  assert.match(html, /id="terminal-address-toggle"/);
  assert.match(html, /id="terminal-url-input"/);
  assert.doesNotMatch(html, /<iframe[^>]*terminal-frame/);
  assert.doesNotMatch(html, /id="terminal-open-btn"/);
  const pane = fs.readFileSync(new URL("./terminal-pane.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(pane, /window\.open/);
  assert.match(pane, /mark-vector:terminal-focus|TERMINAL_FOCUS_MESSAGE/);
  assert.match(pane, /isTrustedTerminalHotkeySource/);
});
