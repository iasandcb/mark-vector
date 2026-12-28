import assert from "node:assert/strict";
import test from "node:test";
import {
  TERMINAL_ADDRESS_BAR_STORAGE_KEY,
  activateAdjacentTerminalTab,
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
  terminalTabsFramePlan,
} from "./terminal-tabs.mjs";

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
    snapshot() {
      return { ...data };
    },
  };
}

const DEFAULT_URL = "http://localhost:7681/";

test("the address bar starts shown and persists hide/show in storage", () => {
  const storage = memoryStorage();
  assert.equal(TERMINAL_ADDRESS_BAR_STORAGE_KEY, "mark-vector:terminal-address-bar");
  assert.equal(loadAddressBarHidden(storage), false);
  assert.equal(saveAddressBarHidden(storage, true), true);
  assert.equal(storage.snapshot()[TERMINAL_ADDRESS_BAR_STORAGE_KEY], "hidden");
  assert.equal(loadAddressBarHidden(storage), true);
  assert.equal(saveAddressBarHidden(storage, false), false);
  assert.equal(storage.snapshot()[TERMINAL_ADDRESS_BAR_STORAGE_KEY], "shown");
  assert.equal(loadAddressBarHidden(storage), false);
});

test("a missing or blocked address-bar preference stays shown", () => {
  assert.equal(loadAddressBarHidden(memoryStorage({ [TERMINAL_ADDRESS_BAR_STORAGE_KEY]: "nope" })), false);
  const blocked = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("blocked");
    },
  };
  assert.equal(loadAddressBarHidden(blocked), false);
  assert.equal(saveAddressBarHidden(blocked, true), true);
});

test("no terminal iframe is planned until the Terminal panel is opened", () => {
  let state = createTerminalTabsState();
  assert.deepEqual(terminalTabsFramePlan(state, "preview"), {
    showPanel: false,
    mountAny: false,
    mountedIds: [],
    activeId: null,
  });
  state = ensureInitialTerminalTab(state, DEFAULT_URL);
  assert.equal(state.tabs.length, 1);
  assert.equal(state.tabs[0].mounted, false);
  assert.deepEqual(terminalTabsFramePlan(state, "terminal"), {
    showPanel: true,
    mountAny: false,
    mountedIds: [],
    activeId: "t1",
  });
});

test("opening the panel mounts the first tab and later tabs keep their own sessions", () => {
  let state = markTerminalPaneOpened(ensureInitialTerminalTab(createTerminalTabsState(), DEFAULT_URL));
  state = markTerminalTabMounted(state, "t1");
  state = addTerminalTab(state, "https://localhost:7681/");
  state = markTerminalTabMounted(state, "t2");
  assert.equal(state.tabs.length, 2);
  assert.equal(activeTerminalTab(state).id, "t2");
  assert.deepEqual(terminalTabsFramePlan(state, "preview").mountedIds, ["t1", "t2"]);
  assert.equal(terminalTabsFramePlan(state, "preview").showPanel, false);
  state = activateTerminalTab(state, "t1");
  assert.equal(activeTerminalTab(state).url, DEFAULT_URL);
  assert.equal(state.tabs.find((tab) => tab.id === "t2").mounted, true);
});

test("saving a URL updates only the active tab", () => {
  let state = ensureInitialTerminalTab(createTerminalTabsState(), DEFAULT_URL);
  state = addTerminalTab(state, DEFAULT_URL);
  state = setActiveTerminalTabUrl(state, "https://mac.tailnet.ts.net:7681/");
  assert.equal(state.tabs[0].url, DEFAULT_URL);
  assert.equal(state.tabs[1].url, "https://mac.tailnet.ts.net:7681/");
});

test("closing the active tab switches to an adjacent tab", () => {
  let state = ensureInitialTerminalTab(createTerminalTabsState(), DEFAULT_URL);
  state = addTerminalTab(state, DEFAULT_URL);
  state = addTerminalTab(state, DEFAULT_URL);
  state = activateTerminalTab(state, "t2");
  const closedMiddle = closeTerminalTab(state, "t2", DEFAULT_URL);
  assert.equal(closedMiddle.closed.id, "t2");
  assert.equal(closedMiddle.recreated, false);
  assert.deepEqual(closedMiddle.state.tabs.map((tab) => tab.id), ["t1", "t3"]);
  assert.equal(closedMiddle.state.activeId, "t3");

  const closedLast = closeTerminalTab(closedMiddle.state, "t3", DEFAULT_URL);
  assert.equal(closedLast.state.activeId, "t1");
  assert.deepEqual(closedLast.state.tabs.map((tab) => tab.id), ["t1"]);
});

test("closing an inactive tab leaves the active tab alone", () => {
  let state = ensureInitialTerminalTab(createTerminalTabsState(), DEFAULT_URL);
  state = addTerminalTab(state, DEFAULT_URL);
  const closed = closeTerminalTab(state, "t1", DEFAULT_URL);
  assert.equal(closed.state.activeId, "t2");
  assert.deepEqual(closed.state.tabs.map((tab) => tab.id), ["t2"]);
});

test("adjacent terminal tabs wrap around in both directions", () => {
  let state = ensureInitialTerminalTab(createTerminalTabsState(), DEFAULT_URL);
  state = addTerminalTab(state, DEFAULT_URL);
  state = addTerminalTab(state, DEFAULT_URL);
  assert.equal(activeTerminalTabIndex(state), 2);
  state = activateAdjacentTerminalTab(state, 1);
  assert.equal(activeTerminalTab(state).id, "t1");
  state = activateAdjacentTerminalTab(state, -1);
  assert.equal(activeTerminalTab(state).id, "t3");
  state = activateAdjacentTerminalTab(state, -1);
  assert.equal(activeTerminalTab(state).id, "t2");
});

test("direct index activation ignores an index past the last tab", () => {
  let state = ensureInitialTerminalTab(createTerminalTabsState(), DEFAULT_URL);
  state = addTerminalTab(state, DEFAULT_URL);
  state = activateTerminalTabAtIndex(state, 0);
  assert.equal(activeTerminalTab(state).id, "t1");
  const unchanged = activateTerminalTabAtIndex(state, 8);
  assert.equal(unchanged.activeId, "t1");
  assert.equal(activateTerminalTabAtIndex(state, -1).activeId, "t1");
});

test("closing the last tab recreates a fresh first tab", () => {
  let state = markTerminalPaneOpened(ensureInitialTerminalTab(createTerminalTabsState(), DEFAULT_URL));
  state = markTerminalTabMounted(state, "t1");
  const closed = closeTerminalTab(state, "t1", "https://localhost:7681/");
  assert.equal(closed.recreated, true);
  assert.equal(closed.closed.id, "t1");
  assert.equal(closed.state.tabs.length, 1);
  assert.equal(closed.state.tabs[0].id, "t2");
  assert.notEqual(closed.state.tabs[0].id, closed.closed.id);
  assert.equal(closed.state.tabs[0].seq, 1);
  assert.equal(closed.state.tabs[0].url, "https://localhost:7681/");
  assert.equal(closed.state.tabs[0].mounted, false);
  assert.equal(closed.state.paneOpened, true);
  assert.equal(closed.state.nextSeq, 2);
});
