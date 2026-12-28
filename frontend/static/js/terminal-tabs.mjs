// In-panel terminal tabs for the preview pane. Each tab keeps its own URL
// and, once mounted, its own iframe. Nothing is mounted until the Terminal
// panel tab is opened the first time. Tab ids are never reused, so closing
// the last tab can start a fresh session instead of reviving the old iframe.

export const TERMINAL_ADDRESS_BAR_STORAGE_KEY = "mark-vector:terminal-address-bar";

export function loadAddressBarHidden(storage) {
  try {
    return storage.getItem(TERMINAL_ADDRESS_BAR_STORAGE_KEY) === "hidden";
  } catch {
    return false;
  }
}

export function saveAddressBarHidden(storage, hidden) {
  const next = Boolean(hidden);
  try {
    storage.setItem(TERMINAL_ADDRESS_BAR_STORAGE_KEY, next ? "hidden" : "shown");
  } catch {
    // storage unavailable - the choice still applies for this page
  }
  return next;
}

export function createTerminalTabsState() {
  return {
    tabs: [],
    activeId: null,
    nextSeq: 1,
    nextId: 1,
    paneOpened: false,
  };
}

function makeTab(state, seq, url) {
  const id = `t${state.nextId}`;
  return {
    tab: { id, seq, url, mounted: false },
    nextId: state.nextId + 1,
  };
}

export function activeTerminalTab(state) {
  return state.tabs.find((tab) => tab.id === state.activeId) || null;
}

export function ensureInitialTerminalTab(state, url) {
  if (state.tabs.length) return state;
  const created = makeTab(state, 1, url);
  return {
    ...state,
    tabs: [created.tab],
    activeId: created.tab.id,
    nextSeq: 2,
    nextId: created.nextId,
  };
}

export function markTerminalPaneOpened(state) {
  if (state.paneOpened) return state;
  return { ...state, paneOpened: true };
}

export function addTerminalTab(state, url) {
  const seq = state.nextSeq;
  const created = makeTab(state, seq, url);
  return {
    ...state,
    tabs: [...state.tabs, created.tab],
    activeId: created.tab.id,
    nextSeq: seq + 1,
    nextId: created.nextId,
  };
}

export function activateTerminalTab(state, id) {
  if (!state.tabs.some((tab) => tab.id === id) || state.activeId === id) return state;
  return { ...state, activeId: id };
}

export function activeTerminalTabIndex(state) {
  return state.tabs.findIndex((tab) => tab.id === state.activeId);
}

export function activateAdjacentTerminalTab(state, delta) {
  const count = state.tabs.length;
  if (!count || !Number.isInteger(delta) || delta === 0) return state;
  const current = activeTerminalTabIndex(state);
  const from = current < 0 ? 0 : current;
  const next = ((from + delta) % count + count) % count;
  return activateTerminalTab(state, state.tabs[next].id);
}

export function activateTerminalTabAtIndex(state, index) {
  if (!Number.isInteger(index) || index < 0 || index >= state.tabs.length) return state;
  return activateTerminalTab(state, state.tabs[index].id);
}

export function setActiveTerminalTabUrl(state, url) {
  if (!state.activeId) return state;
  return {
    ...state,
    tabs: state.tabs.map((tab) => (tab.id === state.activeId ? { ...tab, url } : tab)),
  };
}

export function markTerminalTabMounted(state, id) {
  return {
    ...state,
    tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, mounted: true } : tab)),
  };
}

export function closeTerminalTab(state, id, fallbackUrl) {
  const index = state.tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return { state, closed: null, recreated: false };

  const closed = state.tabs[index];
  const remaining = state.tabs.filter((tab) => tab.id !== id);

  if (remaining.length === 0) {
    const created = makeTab(state, 1, fallbackUrl);
    return {
      state: {
        ...state,
        tabs: [created.tab],
        activeId: created.tab.id,
        nextSeq: 2,
        nextId: created.nextId,
      },
      closed,
      recreated: true,
    };
  }

  let activeId = state.activeId;
  if (activeId === id) {
    const neighbor = remaining[index] || remaining[index - 1];
    activeId = neighbor.id;
  }

  return {
    state: { ...state, tabs: remaining, activeId },
    closed,
    recreated: false,
  };
}

export function terminalTabsFramePlan(state, view) {
  const showPanel = view === "terminal";
  const opened = Boolean(state.paneOpened);
  return {
    showPanel,
    mountAny: opened,
    mountedIds: opened ? state.tabs.filter((tab) => tab.mounted).map((tab) => tab.id) : [],
    activeId: state.activeId,
  };
}
