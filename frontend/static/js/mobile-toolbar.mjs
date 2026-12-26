// Phone command bar: one row, with the less-used tools in a labeled menu.
// Desktop keeps the original DOM order. The real controls are moved, not
// copied, so dictation, save, and toggle state stay on the same nodes.

import { t } from "./i18n.js";

const NARROW = "(max-width: 700px)";

const OVERFLOW_IDS = [
  "dictation-lang",
  "dictation-engine",
  "storage-btn",
  "inline-complete-btn",
  "remote-btn",
  "thread-toggle-btn",
  "edit-target-btn",
  "run-all-lean-editor-btn",
  "fold-all-a",
  "unfold-all-a",
  "view-mode-btn",
  "discuss-toggle-btn",
  "split-toggle-btn",
  "publish-btn",
  "export-x-article-btn",
];

const BAR_IDS = ["dictation-btn", "dictation-record-btn"];

const LABEL_KEYS = {
  "dictation-lang": "editor.dictationLang",
  "dictation-engine": "editor.dictationEngine",
  "storage-btn": "storage.open",
  "inline-complete-btn": "editor.inlineComplete",
  "thread-toggle-btn": "editor.thread",
  "run-all-lean-editor-btn": "lean.runAll",
  "fold-all-a": "editor.foldAll",
  "unfold-all-a": "editor.unfoldAll",
  "view-mode-btn": "editor.viewModeTitle",
  "discuss-toggle-btn": "discuss.toggle",
  "split-toggle-btn": "editor.splitView",
  "publish-btn": "editor.publish",
  "export-x-article-btn": "xArticle.shortTitle",
};

const homes = new Map();
let menuOpen = false;

function bar() {
  return document.querySelector("#editor-column .editor-commandbar");
}

function remember(node) {
  if (!node || homes.has(node)) return;
  homes.set(node, { parent: node.parentElement, next: node.nextSibling });
}

function restore(node) {
  const home = homes.get(node);
  if (!home || !home.parent) return;
  if (node.parentElement === home.parent && node.nextSibling === home.next) return;
  home.parent.insertBefore(node, home.next);
}

function labelFor(node) {
  const text = node.querySelector(".btn-label")?.textContent?.trim();
  if (text) return text;
  const key = LABEL_KEYS[node.id];
  if (key) return t(key);
  return node.getAttribute("title") || node.getAttribute("aria-label") || node.id;
}

function decorate(node) {
  node.classList.add("editor-more-item");
  if (node.matches("select")) {
    let row = node.closest(".editor-more-select");
    if (!row) {
      row = document.createElement("label");
      row.className = "editor-more-select";
      const caption = document.createElement("span");
      caption.className = "editor-more-caption";
      node.replaceWith(row);
      row.append(caption, node);
    }
    row.querySelector(".editor-more-caption").textContent = labelFor(node);
    return row;
  }
  let caption = node.querySelector(":scope > .editor-more-caption");
  if (!caption) {
    caption = document.createElement("span");
    caption.className = "editor-more-caption";
    node.appendChild(caption);
  }
  caption.textContent = labelFor(node);
  return node;
}

function undecorate(node) {
  node.classList.remove("editor-more-item");
  node.querySelector(":scope > .editor-more-caption")?.remove();
  const row = node.closest(".editor-more-select");
  if (row) row.replaceWith(node);
}

function syncDictationAvailability() {
  const group = document.getElementById("dictation-group");
  const commandbar = bar();
  const menu = document.getElementById("editor-more-menu");
  const unavailable = !group || group.hidden;
  commandbar?.classList.toggle("dictation-unavailable", unavailable);
  menu?.classList.toggle("dictation-unavailable", unavailable);
}

function syncMoreState() {
  const more = document.getElementById("editor-more-btn");
  if (!more) return;
  const active = OVERFLOW_IDS.some((id) => document.getElementById(id)?.getAttribute("aria-pressed") === "true");
  more.classList.toggle("has-active", active);
}

function placeMenu() {
  const more = document.getElementById("editor-more-btn");
  const menu = document.getElementById("editor-more-menu");
  if (!more || !menu || menu.hidden) return;
  const rect = more.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 16);
  menu.style.width = `${width}px`;
  const height = menu.getBoundingClientRect().height;
  let left = rect.right - width;
  let top = rect.bottom + 4;
  if (left < 8) left = 8;
  if (left + width > window.innerWidth - 8) left = window.innerWidth - 8 - width;
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - 4 - height);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

function setMenuOpen(open) {
  const more = document.getElementById("editor-more-btn");
  const menu = document.getElementById("editor-more-menu");
  if (!more || !menu) return;
  menuOpen = open && !more.hidden;
  menu.hidden = !menuOpen;
  more.setAttribute("aria-expanded", menuOpen ? "true" : "false");
  more.classList.toggle("menu-open", menuOpen);
  if (menuOpen) {
    if (menu.parentElement !== document.body) document.body.appendChild(menu);
    for (const id of OVERFLOW_IDS) {
      const node = document.getElementById(id);
      if (node) decorate(node);
    }
    placeMenu();
  }
}

function onPointerDown(event) {
  if (!menuOpen) return;
  const menu = document.getElementById("editor-more-menu");
  const more = document.getElementById("editor-more-btn");
  if (menu?.contains(event.target) || more?.contains(event.target)) return;
  setMenuOpen(false);
}

function onKeydown(event) {
  if (event.key === "Escape" && menuOpen) {
    setMenuOpen(false);
    document.getElementById("editor-more-btn")?.focus();
  }
}

function onMenuClick(event) {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  // Selects stay open so language and engine can both be changed.
  setMenuOpen(false);
}

export function syncMobileToolbar() {
  const narrow = window.matchMedia(NARROW).matches;
  const commandbar = bar();
  const actions = commandbar?.querySelector(".editor-actions");
  const save = document.getElementById("save-btn");
  const more = document.getElementById("editor-more-btn");
  const menu = document.getElementById("editor-more-menu");
  const group = document.getElementById("dictation-group");
  if (!commandbar || !actions || !save || !more || !menu || !group) return;

  for (const id of [...OVERFLOW_IDS, ...BAR_IDS]) remember(document.getElementById(id));
  remember(group);

  if (narrow) {
    setMenuOpen(false);
    for (const id of OVERFLOW_IDS) {
      const node = document.getElementById(id);
      if (node) menu.appendChild(decorate(node));
    }
    // Mic and the record control stay on the bar so listening and the
    // recording timer remain visible without opening the menu.
    actions.insertBefore(document.getElementById("dictation-btn"), save.closest(".editor-primary-actions"));
    actions.insertBefore(document.getElementById("dictation-record-btn"), save.closest(".editor-primary-actions"));
    more.hidden = false;
    commandbar.classList.add("mobile-tools");
  } else {
    setMenuOpen(false);
    for (const id of OVERFLOW_IDS) {
      const node = document.getElementById(id);
      if (!node) continue;
      undecorate(node);
      restore(node);
    }
    for (const id of BAR_IDS) {
      const node = document.getElementById(id);
      if (node) restore(node);
    }
    restore(group);
    more.hidden = true;
    commandbar.classList.remove("mobile-tools");
    if (menu.parentElement !== commandbar.parentElement) {
      commandbar.after(menu);
    }
  }
  syncDictationAvailability();
  syncMoreState();
}

export function mountMobileToolbar() {
  const more = document.getElementById("editor-more-btn");
  const menu = document.getElementById("editor-more-menu");
  const group = document.getElementById("dictation-group");
  if (!more || !menu) return;
  more.hidden = true;
  menu.hidden = true;
  more.addEventListener("click", (event) => {
    event.stopPropagation();
    setMenuOpen(!menuOpen);
  });
  menu.addEventListener("click", onMenuClick);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("keydown", onKeydown, true);
  window.addEventListener("resize", () => {
    if (menuOpen) placeMenu();
  });
  const media = window.matchMedia(NARROW);
  media.addEventListener("change", syncMobileToolbar);
  const observer = new MutationObserver(() => {
    syncDictationAvailability();
    syncMoreState();
    if (menuOpen) placeMenu();
  });
  if (group) observer.observe(group, { attributes: true, attributeFilter: ["hidden"] });
  for (const id of OVERFLOW_IDS) {
    const node = document.getElementById(id);
    if (node) observer.observe(node, { attributes: true, attributeFilter: ["hidden", "aria-pressed", "disabled"] });
  }
  syncMobileToolbar();
}
