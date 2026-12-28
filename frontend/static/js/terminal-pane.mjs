// Terminal tab in the preview pane. Iframes stay unloaded until the
// Terminal panel is opened, then each in-panel tab keeps its own iframe
// so switching tabs or visiting Preview does not tear a session down.

import { t } from "./i18n.js";
import {
  TERMINAL_FOCUS_MESSAGE,
  isTrustedTerminalHotkeySource,
  parseTerminalHotkey,
  parseTerminalHotkeyMessage,
  resolveTerminalHotkeyTarget,
  terminalFrameTargetOrigin,
} from "./terminal-hotkeys.mjs";
import {
  createTerminalInputQueue,
  parseTerminalReadyMessage,
  postTerminalInput,
  terminalInputPayload,
} from "./terminal-input.mjs";
import {
  loadTerminalUrl,
  resetTerminalUrl,
  saveTerminalUrl,
} from "./terminal-url.mjs";
import {
  activateTerminalTab,
  activateTerminalTabAtIndex,
  activeTerminalTab,
  activeTerminalTabIndex,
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

function overlayOpen() {
  for (const id of ["quick-open-overlay", "content-search-overlay", "shortcuts-overlay"]) {
    const overlay = document.getElementById(id);
    if (overlay && !overlay.hidden) return true;
  }
  return false;
}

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
  const inputQueue = createTerminalInputQueue();
  const loadFlushTimers = new Map();
  let restoreEditorFocus = null;
  let restoreArmedAt = 0;

  function armRestoreFocus(fn) {
    restoreEditorFocus = typeof fn === "function" ? fn : null;
    restoreArmedAt = Date.now();
    scheduleEditorFocus();
  }

  function keepEditorFocus() {
    if (!restoreEditorFocus) return;
    if (Date.now() - restoreArmedAt > 5000) {
      restoreEditorFocus = null;
      return;
    }
    try {
      restoreEditorFocus();
    } catch {
      // The editor may have been torn down while the iframe was loading.
    }
  }

  function scheduleEditorFocus() {
    keepEditorFocus();
    setTimeout(keepEditorFocus, 0);
    setTimeout(keepEditorFocus, 100);
    setTimeout(keepEditorFocus, 300);
  }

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

  function tabSwitchHint() {
    return t("terminal.tabSwitchHint");
  }

  function applyDiscoverability() {
    const hint = tabSwitchHint();
    tabsEl.title = hint;
    tabsEl.setAttribute("aria-description", hint);
    addBtn.title = `${t("terminal.openTitle")} · ${hint}`;
  }

  function renderTabs() {
    tabsEl.replaceChildren();
    const hint = tabSwitchHint();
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
      select.title = `${tabLabel(tab)} · ${hint}`;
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
    frame.addEventListener("load", () => {
      inputQueue.markLoaded(tab.id);
      flushTerminalInput(tab.id);
      scheduleEditorFocus();
      const previous = loadFlushTimers.get(tab.id);
      if (previous) clearTimeout(previous);
      loadFlushTimers.set(
        tab.id,
        setTimeout(() => {
          inputQueue.markLoaded(tab.id);
          flushTerminalInput(tab.id);
          scheduleEditorFocus();
        }, 50)
      );
    });
    frame.src = tab.url;
    framesEl.append(frame);
    frames.set(tab.id, frame);
    state = markTerminalTabMounted(state, tab.id);
    return frame;
  }

  function frameOrigin(tab, frame) {
    return terminalFrameTargetOrigin(tab && tab.url) || terminalFrameTargetOrigin(frame && frame.src);
  }

  function flushTerminalInput(tabId) {
    const payload = inputQueue.takeFlush(tabId);
    if (!payload) return false;
    const tab = state.tabs.find((item) => item.id === tabId);
    const frame = frames.get(tabId);
    const origin = frameOrigin(tab, frame);
    const sent = postTerminalInput(frame, origin, payload);
    if (sent) scheduleEditorFocus();
    return sent;
  }

  function sendInput(text, { execute = true, restoreFocus } = {}) {
    armRestoreFocus(restoreFocus);
    if (!state.paneOpened) {
      state = markTerminalPaneOpened(ensureInitialTerminalTab(state, preferredUrl));
    } else if (!state.tabs.length) {
      state = ensureInitialTerminalTab(state, preferredUrl);
    }
    render();
    const tab = activeTerminalTab(state);
    if (!tab) return false;
    const frame = frames.get(tab.id) || ensureFrame(tab);
    if (!frame) return false;
    const payload = terminalInputPayload(text, execute);
    const immediate = inputQueue.takeImmediate(tab.id, payload);
    if (immediate) {
      const sent = postTerminalInput(frame, frameOrigin(tab, frame), immediate);
      scheduleEditorFocus();
      return sent;
    }
    scheduleEditorFocus();
    return true;
  }

  function syncFrames() {
    const liveIds = new Set(state.tabs.map((tab) => tab.id));
    for (const [id, frame] of frames) {
      if (!liveIds.has(id)) {
        frame.remove();
        frames.delete(id);
        inputQueue.markUnready(id);
        const timer = loadFlushTimers.get(id);
        if (timer) clearTimeout(timer);
        loadFlushTimers.delete(id);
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
    applyDiscoverability();
    renderTabs();
    fillInput();
    applyAddressBar();
    syncFrames();
  }

  function focusActiveTerminalFrame() {
    const tab = activeTerminalTab(state);
    if (!tab) return;
    const frame = frames.get(tab.id) || ensureFrame(tab);
    if (!frame) return;
    try {
      frame.focus();
    } catch {
      // Some browsers refuse iframe.focus(); the postMessage below still runs.
    }
    const origin = terminalFrameTargetOrigin(tab.url) || terminalFrameTargetOrigin(frame.src);
    if (!origin) return;
    const sendFocus = () => {
      if (!frame.contentWindow) return;
      try {
        frame.contentWindow.postMessage({ type: TERMINAL_FOCUS_MESSAGE }, origin);
      } catch {
        // A navigated or unloaded frame can reject postMessage.
      }
    };
    sendFocus();
    frame.addEventListener("load", sendFocus, { once: true });
  }

  function activateTab(id) {
    state = activateTerminalTab(state, id);
    setError("");
    render();
  }

  function applyHotkeyCommand(command) {
    if (view.hidden || overlayOpen() || !command) return false;
    if (!state.paneOpened) {
      state = markTerminalPaneOpened(ensureInitialTerminalTab(state, preferredUrl));
    }
    const target = resolveTerminalHotkeyTarget(
      state.tabs.length,
      activeTerminalTabIndex(state),
      command
    );
    if (target == null) return false;
    state = activateTerminalTabAtIndex(state, target);
    setError("");
    render();
    focusActiveTerminalFrame();
    return true;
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
      inputQueue.markUnready(tab.id);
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
    inputQueue.markUnready(activeTerminalTab(state).id);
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

  document.addEventListener(
    "keydown",
    (event) => {
      if (view.hidden) return;
      const command = parseTerminalHotkey(event);
      if (!command) return;
      if (!applyHotkeyCommand(command)) return;
      event.preventDefault();
    },
    true
  );

  window.addEventListener("message", (event) => {
    if (!isTrustedTerminalHotkeySource(event.source, frames.values())) return;
    if (parseTerminalReadyMessage(event.data)) {
      for (const [id, frame] of frames) {
        if (frame && frame.contentWindow === event.source) {
          inputQueue.markReady(id);
          flushTerminalInput(id);
          break;
        }
      }
      return;
    }
    if (view.hidden) return;
    const command = parseTerminalHotkeyMessage(event.data);
    if (!command) return;
    applyHotkeyCommand(command);
  });

  applyDiscoverability();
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
    sendInput,
  };
}
