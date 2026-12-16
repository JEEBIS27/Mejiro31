import { english, languageSetting, localizePage, setSiteLanguage, t } from "./locale.js?v=20261217-downloads";
import { initPageSearch } from "./page-search.js?v=20261127-english-copy";
import { initInputTest } from "./input-test.js?v=20261210-studio-sync";
// View navigation and accessible icon controls, independent of device state.
const paths = {
  external: '<path d="M14 4h6v6M20 4 10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"/>',
  spinner: '<path d="M12 3a9 9 0 1 1-9 9"/>',
  sidebar: '<path d="M4 6 H20 M4 12 H20 M4 18 H20"/>',
  search: '<path d="M15.5 15.5 21 21 M17.5 10.5 A7 7 0 1 1 3.5 10.5 A7 7 0 1 1 17.5 10.5Z"/>',
  reset: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
  gear: '<path d="M10 3h4l.7 2.6 2 .9 2.5-1.2 2 3.4-2 1.9v2.8l2 1.9-2 3.4-2.5-1.2-2 .9L14 21h-4l-.7-2.6-2-.9-2.5 1.2-2-3.4 2-1.9v-2.8l-2-1.9 2-3.4 2.5 1.2 2-.9z"/><circle cx="12" cy="12" r="3"/>',
  moon: '<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  test: '<path d="m4 7 5 5-5 5m8 0h8"/>',
  clear: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 5v2"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M7 15h10"/>',
  sliders:
    '<path d="M4 7h7m4 0h5M4 17h2m4 0h10"/><circle cx="13" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/><path d="M10 10h4v4h-4z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3h.01"/>',
  plug: '<path d="M8 3v5m8-5v5M6 8h12v3a6 6 0 0 1-12 0zm6 9v4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  import: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  export: '<path d="M12 15V3m-4 4 4-4 4 4M4 16v4h16v-4"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  unlock:
    '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0m-4 9v2"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',
};
export function setIcon(element, name, label) {
  element.querySelector(".icon")?.remove();
  if (name === "mejiro") {
    const bird = document.createElement("span");
    bird.className = "icon mejiro-mark";
    bird.setAttribute("aria-hidden", "true");
    element.prepend(bird);
    return;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = paths[name] || paths.help;
  element.prepend(svg);
  if (label) {
    element.setAttribute("aria-label", t(label));
    element.dataset.tip = t(label);
  }
}
localizePage(document);
const languageSelect = document.getElementById("site-language");
languageSelect.value = languageSetting;
languageSelect.addEventListener("change", () => setSiteLanguage(languageSelect.value));
for (const element of document.querySelectorAll("[data-icon]")) {
  setIcon(element, element.dataset.icon);
}
const titles = {
  remap: "キーマップ",
  tester: "入力テスト",
  settings: "キーボード設定",
  "site-settings": "サイトの設定",
  mejiro: "メジロ式設定",
  firmware: "ファームウェア",
  guide: "ヘルプ",
};
const search = initPageSearch();
const sidebar = document.querySelector(".sidebar");
const toggle = document.getElementById("sidebar-toggle");
const drawer = document.getElementById("sidebar-drawer");
const drawerClose = document.getElementById("sidebar-close");
const hideSidebar = document.getElementById("hide-sidebar");
const rail = document.getElementById("page-navigation");
const connection = sidebar.querySelector(".connection");
const narrowLayout = matchMedia("(max-width: 820px)");
const sidebarPreference = "mejiro31-hide-sidebar";
let overlaySidebar;
let inlineExpanded = true;

try {
  hideSidebar.checked = localStorage.getItem(sidebarPreference) === "true";
} catch {}

function updateSidebarToggle() {
  const expanded = overlaySidebar ? drawer.open : inlineExpanded;
  toggle.setAttribute("aria-expanded", String(expanded));
  setIcon(toggle, "sidebar", overlaySidebar ? "メニューを開く" :
    expanded ? "サイドバーをたたむ" : "サイドバーを開く");
}

function updateSidebarLayout() {
  const overlay = narrowLayout.matches || hideSidebar.checked;
  if (overlay === overlaySidebar) return;

  const railHadFocus = rail.contains(document.activeElement);
  overlaySidebar = overlay;
  sidebar.classList.remove("width-motion");
  document.documentElement.toggleAttribute("data-sidebar-overlay", overlay);
  if (overlay) {
    drawer.append(rail);
  } else {
    drawer.close();
    sidebar.insertBefore(rail, connection);
  }
  sidebar.classList.toggle("collapsed", !overlay && !inlineExpanded);
  toggle.setAttribute("aria-controls", overlay ? drawer.id : rail.id);
  if (overlay) toggle.setAttribute("aria-haspopup", "dialog");
  else toggle.removeAttribute("aria-haspopup");
  updateSidebarToggle();
  if (railHadFocus) toggle.focus({ preventScroll: true });
}

toggle.addEventListener("click", () => {
  if (overlaySidebar) {
    drawer.showModal();
    drawerClose.focus({ preventScroll: true });
  } else {
    inlineExpanded = !inlineExpanded;
    sidebar.classList.add("width-motion");
    sidebar.classList.toggle("collapsed", !inlineExpanded);
  }
  positionHighlight();
  updateSidebarToggle();
});
drawerClose.addEventListener("click", () => drawer.close());
drawer.addEventListener("click", event => {
  if (event.target === drawer && event.clientX > drawer.getBoundingClientRect().right) {
    drawer.close();
  } else if (event.target.closest('a[href^="#"]') && !event.defaultPrevented &&
      !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    drawer.close();
  }
});
drawer.addEventListener("close", () => {
  if (overlaySidebar && !drawer.open) {
    toggle.setAttribute("aria-expanded", "false");
    toggle.focus({ preventScroll: true });
  }
});
hideSidebar.addEventListener("change", () => {
  try {
    localStorage.setItem(sidebarPreference, String(hideSidebar.checked));
  } catch {}
  updateSidebarLayout();
});
narrowLayout.addEventListener("change", updateSidebarLayout);
updateSidebarLayout();

const highlight = rail.querySelector(".rail-highlight");
const railLinks = [...rail.querySelectorAll("a")];
for (const link of railLinks) {
  const ink = document.createElement("span");
  ink.className = "rail-active-ink";
  ink.setAttribute("aria-hidden", "true");
  ink.append(...[...link.childNodes].map(node => node.cloneNode(true)));
  link.append(ink);
}
let highlightGeometry;
let highlightedLink;
function positionHighlight(animate = false) {
  const active = rail.querySelector('[aria-current="page"]');
  if (!active?.offsetWidth) return;
  const position = active.offsetTop;
  const width = active.offsetWidth;
  const height = active.offsetHeight;
  const offsets = railLinks.map(link => link.offsetTop);
  const geometry = [width, height, position, ...offsets].join(",");
  if (highlightGeometry === geometry && highlightedLink === active) return;
  rail.toggleAttribute("data-highlight-motion", animate && !!highlightedLink && active !== highlightedLink);
  highlightGeometry = geometry;
  highlightedLink = active;
  railLinks.forEach((link, index) => link.style.setProperty("--row-position", offsets[index] + "px"));
  rail.style.setProperty("--link-width", width + "px");
  rail.style.setProperty("--link-height", height + "px");
  rail.style.setProperty("--rail-lead", position + "px");
  rail.style.setProperty("--rail-trail", position + "px");
  highlight.hidden = false;
}
const railObserver = new ResizeObserver(() => positionHighlight());
railObserver.observe(rail);
for (const link of railLinks) railObserver.observe(link);

function showView() {
  const requested = location.hash.slice(1);
  const view = Object.hasOwn(titles, requested) && !(english && requested === "mejiro")
    ? requested : "remap";
  for (const panel of document.querySelectorAll("[data-panel]")) {
    panel.hidden = panel.dataset.panel !== view;
    panel.inert = panel.hidden;
  }
  for (const link of document.querySelectorAll("[data-view]")) {
    if (link.dataset.view === view) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  positionHighlight(true);
  document.getElementById("view-title").textContent = t(titles[view]);
  search.setPanel(document.getElementById(view), t(titles[view]));
  document.title = `${t(titles[view])} · Mejiro31`;
  document.querySelector("main").scrollTop = 0;
  document.querySelector(".save-bar").toggleAttribute("data-editor", [
    "remap",
    "settings",
    "mejiro",
  ].includes(view));
}
window.addEventListener("hashchange", showView);
showView();
const tooltip = document.getElementById("tooltip");
let owner;
let tipTimer;
function hideTip() {
  clearTimeout(tipTimer);
  tooltip.hidden = true;
  owner?.removeAttribute("aria-describedby");
  owner = null;
}
function showTip(element) {
  hideTip();
  if (!element || drawer.contains(element)) return;
  owner = element;
  tooltip.textContent = element.dataset.tip;
  tooltip.hidden = false;
  element.setAttribute("aria-describedby", "tooltip");
  const box = element.getBoundingClientRect();
  const tip = tooltip.getBoundingClientRect();
  const rail = element.closest(".rail");
  const x = rail ? box.right + 12 : box.left + (box.width - tip.width) / 2;
  const y =
    box.bottom + tip.height + 16 < innerHeight
      ? box.bottom + 8
      : box.top - tip.height - 8;
  tooltip.style.left = `${Math.max(12, Math.min(x, innerWidth - tip.width - 12))}px`;
  tooltip.style.top = `${Math.max(8, y)}px`;
}
document.addEventListener("pointerover", event => {
  const target = event.target.closest("[data-tip]");
  if (!target || target.contains(event.relatedTarget)) return;
  hideTip();
  if (target.closest(".save-actions")) showTip(target);
  else {
    owner = target;
    tipTimer = setTimeout(() => showTip(target), 500);
  }
});
document.addEventListener("pointerout", (e) => {
  if (owner && !owner.contains(e.relatedTarget)) hideTip();
});
document.addEventListener("focusin", (e) =>
  showTip(e.target.closest("[data-tip]")),
);
document.addEventListener("focusout", hideTip);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hideTip();
});
document.addEventListener("click", hideTip);
window.addEventListener("resize", hideTip);
document.addEventListener("scroll", hideTip, true);

const themeChoice = document.getElementById("theme-choice");
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
try {
  const saved = localStorage.getItem("mejiro31-theme");
  if (saved === "light" || saved === "dark") themeChoice.value = saved;
} catch {}
function applyTheme() {
  const dark = themeChoice.value === "system" ? systemTheme.matches : themeChoice.value === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  setIcon(
    document.getElementById("theme-toggle"),
    dark ? "sun" : "moon",
    dark ? "ライトモード" : "ダークモード",
  );
  document
    .getElementById("theme-toggle")
    .setAttribute("aria-pressed", String(dark));
  document.querySelector('meta[name="theme-color"]').content = dark
    ? "#191c20"
    : "#ffffff";
}
function saveTheme() {
  try {
    localStorage.setItem("mejiro31-theme", themeChoice.value);
  } catch {}
  applyTheme();
}
applyTheme();
themeChoice.addEventListener("change", saveTheme);
document.getElementById("theme-toggle").onclick = () => {
  themeChoice.value = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  saveTheme();
};
systemTheme.addEventListener("change", applyTheme);

initInputTest(document, window);
