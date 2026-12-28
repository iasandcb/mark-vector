// Terminal tab in the preview pane. Iframes stay unloaded until the
// Terminal panel is opened, then each in-panel tab keeps its own iframe
// so switching tabs or visiting Preview does not tear a session down.

import { t } from "./i18n.js";
import {
  loadTerminalUrl,
  resetTerminalUrl,
  saveTerminalUrl,
} from "./terminal-url.mjs";
import {
  activateTerminalTab,
  activeTerminalTab,
  addTerminalTab,
  closeTerminalTab,
  createTerminalTabsState,
  ensureInitialTerminalTab,
  loadAddressBarHidden,
  markTerminalPaneOpened,
  markTerminalTabMounted,
  saveAddressBarHidden,
  setActiveTerminalTabUrl,
} from "./terminal-tabs.mjs";

export function mountTerminalPane() {
  const view = document.getElementById("terminal-view");
  const tabsEl = document.getElementById("terminal-tabs");
  const addBtn = document.getElementById("terminal-add-btn");
  const addressToggle = document.getElementById("terminal-address-toggle");
  const input = document.getElementById("terminal-url-input");
  const resetBtn = document.getElementById("terminal-reset-btn");
  const reloadBtn = document.getElementById("terminal-reload-btn");
  const errorEl = document.getElementById("terminal-url-error");
  const framesEl = document.getElementById("terminal-frames");
  const placeholder = document.getElementById("terminal-placeholder");
  const form = document.getElementById("terminal-url-form");

  let state = createTerminalTabsState();
  let preferredUrl = loadTerminalUrl(localStorage);
  let addressHidden = loadAddressBarHidden(localStorage);
  const frames = new Map();

  function setError(message) {
    errorEl.hidden = !message;
    errorEl.textContent = message || "";
  }

  function fillInput() {
    const tab = activeTerminalTab(state);
    input.value = tab ? tab.url : preferredUrl;
  }

  function applyAddressBar() {
    view.classList.toggle("address-hidden", addressHidden);
    form.hidden = addressHidden;
    addressToggle.setAttribute("aria-expanded", addressHidden ? "false" : "true");
    addressToggle.setAttribute("aria-pressed", addressHidden ? "false" : "true");
    const label = addressHidden ? t("terminal.showAddress") : t("terminal.hideAddress");
    addressToggle.textContent = label;
    addressToggle.title = label;
    addressToggle.setAttribute("aria-label", label);
  }

  function tabLabel(tab) {
    return t("terminal.tabLabel", { n: String(tab.seq) });
  }

  function renderTabs() {
    tabsEl.replaceChildren();
    for (const tab of state.tabs) {
      const item = document.createElement("div");
      item.className = "terminal-session-tab" + (tab.id === state.activeId ? " active" : "");
      item.dataset.tabId = tab.id;

      const select = document.createElement("button");
      select.type = "button";
      select.className = "terminal-session-tab-btn";
      select.setAttribute("role", "tab");
      select.setAttribute("aria-selected", tab.id === state.activeId ? "true" : "false");
      select.textContent = tabLabel(tab);
      select.addEventListener("click", () => activateTab(tab.id));

      const close = document.createElement("button");
      close.type = "button";
      close.className = "terminal-session-tab-close";
      close.dataset.tabId = tab.id;
      close.textContent = "×";
      const closeLabel = t("terminal.closeTab", { name: tabLabel(tab) });
      close.title = closeLabel;
      close.setAttribute("aria-label", closeLabel);
      close.addEventListener("click", (event) => {
        event.stopPropagation();
        closeTab(tab.id);
      });

      item.append(select, close);
      tabsEl.append(item);
    }
    const active = tabsEl.querySelector(".terminal-session-tab.active");
    if (active) active.scrollIntoView({ inline: "nearest", block: "nearest" });
  }

  function ensureFrame(tab) {
    if (!state.paneOpened) return null;
    let frame = frames.get(tab.id);
    if (frame) return frame;
    frame = document.createElement("iframe");
    frame.className = "terminal-frame";
    frame.dataset.tabId = tab.id;
    frame.referrerPolicy = "no-referrer";
    frame.setAttribute("allow", "clipboard-read; clipboard-write");
    frame.title = tabLabel(tab);
    frame.src = tab.url;
    framesEl.append(frame);
    frames.set(tab.id, frame);
    state = markTerminalTabMounted(state, tab.id);
    return frame;
  }

  function syncFrames() {
    const liveIds = new Set(state.tabs.map((tab) => tab.id));
    for (const [id, frame] of frames) {
      if (!liveIds.has(id)) {
        frame.remove();
        frames.delete(id);
      }
    }
    if (!state.paneOpened) {
      placeholder.hidden = false;
      return;
    }
    placeholder.hidden = true;
    for (const tab of state.tabs) {
      const shouldMount = tab.mounted || tab.id === state.activeId;
      if (!shouldMount) continue;
      const frame = ensureFrame(tab);
      const active = tab.id === state.activeId;
      frame.hidden = !active;
      frame.title = tabLabel(tab);
    }
  }

  function render() {
    if (!state.tabs.length && state.paneOpened) {
      state = ensureInitialTerminalTab(state, preferredUrl);
    }
    renderTabs();
    fillInput();
    applyAddressBar();
    syncFrames();
  }

  function activateTab(id) {
    state = activateTerminalTab(state, id);
    setError("");
    render();
  }

  function closeTab(id) {
    const result = closeTerminalTab(state, id, preferredUrl);
    state = result.state;
    setError("");
    render();
  }

  function applyUrlToActive(url) {
    preferredUrl = url;
    state = setActiveTerminalTabUrl(state, url);
    fillInput();
    setError("");
    const tab = activeTerminalTab(state);
    if (tab && state.paneOpened) {
      const frame = ensureFrame(tab);
      frame.src = url;
    }
    renderTabs();
  }

  function saveFromInput() {
    const saved = saveTerminalUrl(localStorage, input.value);
    if (!saved.ok) {
      setError(t("terminal.invalidUrl"));
      return;
    }
    applyUrlToActive(saved.url);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveFromInput();
  });
  resetBtn.addEventListener("click", () => {
    applyUrlToActive(resetTerminalUrl(localStorage));
  });
  reloadBtn.addEventListener("click", () => {
    const tab = activeTerminalTab(state);
    if (!tab) return;
    if (!state.paneOpened) {
      state = markTerminalPaneOpened(ensureInitialTerminalTab(state, preferredUrl));
    }
    const frame = ensureFrame(activeTerminalTab(state));
    frame.src = activeTerminalTab(state).url;
    render();
  });
  addBtn.addEventListener("click", () => {
    if (!state.paneOpened) {
      state = markTerminalPaneOpened(ensureInitialTerminalTab(state, preferredUrl));
    } else {
      if (!state.tabs.length) state = ensureInitialTerminalTab(state, preferredUrl);
      state = addTerminalTab(state, preferredUrl);
    }
    setError("");
    render();
  });
  addressToggle.addEventListener("click", () => {
    addressHidden = saveAddressBarHidden(localStorage, !addressHidden);
    applyAddressBar();
  });

  applyAddressBar();
  fillInput();

  return {
    show() {
      view.hidden = false;
      if (!state.paneOpened) {
        state = markTerminalPaneOpened(ensureInitialTerminalTab(state, preferredUrl));
      }
      render();
    },
    hide() {
      view.hidden = true;
    },
    isLoaded() {
      return state.paneOpened;
    },
  };
}
