// Terminal tab in the preview pane. The iframe stays unloaded until the
// tab is opened, then remains in the document so a later Preview visit
// does not tear the session down.

import { t } from "./i18n.js";
import {
  loadTerminalUrl,
  resetTerminalUrl,
  saveTerminalUrl,
} from "./terminal-url.mjs";

export function mountTerminalPane() {
  const view = document.getElementById("terminal-view");
  const input = document.getElementById("terminal-url-input");
  const resetBtn = document.getElementById("terminal-reset-btn");
  const reloadBtn = document.getElementById("terminal-reload-btn");
  const openBtn = document.getElementById("terminal-open-btn");
  const errorEl = document.getElementById("terminal-url-error");
  const frame = document.getElementById("terminal-frame");
  const placeholder = document.getElementById("terminal-placeholder");
  const form = document.getElementById("terminal-url-form");

  let loaded = false;
  let currentUrl = loadTerminalUrl(localStorage);

  function setError(message) {
    errorEl.hidden = !message;
    errorEl.textContent = message || "";
  }

  function fillInput() {
    input.value = currentUrl;
  }

  function applyUrl(url) {
    currentUrl = url;
    fillInput();
    setError("");
    if (loaded) frame.src = url;
  }

  function ensureLoaded() {
    if (loaded) return;
    loaded = true;
    placeholder.hidden = true;
    frame.hidden = false;
    frame.src = currentUrl;
  }

  function saveFromInput() {
    const saved = saveTerminalUrl(localStorage, input.value);
    if (!saved.ok) {
      setError(t("terminal.invalidUrl"));
      return;
    }
    applyUrl(saved.url);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveFromInput();
  });
  resetBtn.addEventListener("click", () => {
    applyUrl(resetTerminalUrl(localStorage));
  });
  reloadBtn.addEventListener("click", () => {
    ensureLoaded();
    frame.src = currentUrl;
  });
  openBtn.addEventListener("click", () => {
    window.open(currentUrl, "_blank", "noopener,noreferrer");
  });

  fillInput();
  frame.title = t("terminal.frameTitle");

  return {
    show() {
      view.hidden = false;
      ensureLoaded();
    },
    hide() {
      view.hidden = true;
    },
    isLoaded() {
      return loaded;
    },
  };
}
