import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { readThemeChoice, resolveTheme, themeText, THEME_CHOICES } from "./theme.js";

test("system follows the OS and an explicit choice wins", () => {
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("nope", true), "dark");
});

test("a missing or broken store stays on system", () => {
  assert.equal(readThemeChoice({ getItem: () => null }), "system");
  assert.equal(readThemeChoice({ getItem: () => "sepia" }), "system");
  assert.equal(readThemeChoice({ getItem: () => "dark" }), "dark");
  assert.equal(readThemeChoice({ getItem() { throw new Error("denied"); } }), "system");
  assert.deepEqual(THEME_CHOICES, ["system", "light", "dark"]);
});

test("dark-mode default link color cannot override button text", () => {
  const css = fs.readFileSync(new URL("../css/theme.css", import.meta.url), "utf8");
  assert.match(css, /:where\(html\[data-theme="dark"\] a\)\s*\{\s*color:\s*var\(--accent\);/);
  assert.doesNotMatch(css, /html\[data-theme="dark"\] :where\(a\)/);
});

test("landing labels match the i18n dictionary in every locale", () => {
  const i18n = fs.readFileSync(new URL("./i18n.js", import.meta.url), "utf8");
  const pages = ["index.html", "landing.html", "login.html", "public.html"].map((name) =>
    fs.readFileSync(new URL(`../../${name}`, import.meta.url), "utf8"));
  for (const lang of ["en", "ko", "ja"]) {
    for (const id of ["label", "system", "light", "dark"]) {
      const text = themeText(id, lang);
      assert.match(i18n, new RegExp(`"theme\\.${id}": "${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
    }
  }
  for (const html of pages) {
    assert.match(html, /mark-vector:theme/);
    assert.match(html, /\/static\/css\/theme\.css/);
    assert.match(html, /theme-select-slot/);
  }
});
