// Theme choice for every page. The inline boot script in each HTML head
// applies the same rules before first paint (no white flash). This module
// paints the system / light / dark control and follows an OS change while
// the choice is "system".
//
// Labels live in i18n.js (en / ko / ja). The landing page keeps its own
// language switch, so LABELS mirrors those strings and is what it uses.

export const THEME_STORAGE_KEY = "mark-vector:theme";
export const THEME_CHOICES = ["system", "light", "dark"];
export const THEME_COLORS = { light: "#f4f6f5", dark: "#111111" };

const LABELS = {
  en: { label: "Theme", system: "System", light: "Light", dark: "Dark" },
  ko: { label: "테마", system: "시스템", light: "밝게", dark: "어둡게" },
  ja: { label: "テーマ", system: "시스템", light: "ライト", dark: "ダーク" },
};

export function readThemeChoice(storage) {
  try {
    const source = storage || localStorage;
    const value = source.getItem(THEME_STORAGE_KEY);
    return THEME_CHOICES.includes(value) ? value : "system";
  } catch {
    return "system";
  }
}

export function resolveTheme(choice, prefersDark) {
  if (choice === "dark") return "dark";
  if (choice === "light") return "light";
  return prefersDark ? "dark" : "light";
}

export function themeText(id, lang) {
  const pack = LABELS[lang] || LABELS.en;
  return pack[id] || LABELS.en[id] || id;
}

export function applyTheme(choice, prefersDark) {
  const resolved = resolveTheme(choice, prefersDark);
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeChoice = choice;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLORS[resolved]);
  return resolved;
}

let watching = false;

export function watchSystemTheme() {
  if (watching || typeof window === "undefined" || !window.matchMedia) return;
  watching = true;
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (readThemeChoice() === "system") applyTheme("system", media.matches);
  };
  if (media.addEventListener) media.addEventListener("change", onChange);
  else if (media.addListener) media.addListener(onChange);
}

export function setThemeChoice(choice) {
  if (!THEME_CHOICES.includes(choice)) return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // The paint still changes for this page; it just will not stick.
  }
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(choice, prefersDark);
}

function fillThemeSelect(select, translate, lang) {
  const text = (id) => (translate ? translate(`theme.${id}`) : themeText(id, lang));
  select.title = text("label");
  select.setAttribute("aria-label", text("label"));
  for (const option of select.options) option.textContent = text(option.value);
}

// `translate` is i18n.t. Without it, `lang` picks the landing-page copy.
export function createThemeSelect(translate, lang) {
  const select = document.createElement("select");
  select.className = "theme-select lang-select";
  const choice = readThemeChoice();
  for (const value of THEME_CHOICES) {
    const option = document.createElement("option");
    option.value = value;
    select.appendChild(option);
  }
  fillThemeSelect(select, translate, lang);
  select.value = choice;
  select.addEventListener("change", () => setThemeChoice(select.value));
  watchSystemTheme();
  return select;
}

export function relabelThemeSelect(select, lang) {
  if (!select) return;
  fillThemeSelect(select, null, lang);
}
