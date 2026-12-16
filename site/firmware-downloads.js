import { english, t } from "./locale.js?v=20261217-downloads";
import { archivedFirmwareFile, selectBundledFirmware } from "./model.js?v=20261217-downloads";
import { setIcon } from "./ui.js?v=20261217-downloads";

const repositories = { QMK: "Mejiro31", RMK: "Mejiro31-Firmware" };
const releaseStatus = document.getElementById("release-status");

async function downloadFirmware(button, asset) {
  button.setAttribute("aria-busy", "true");
  button.disabled = true;
  releaseStatus.textContent = t("UF2を確認中…");
  try {
    const response = await fetch(asset.url, { cache: "no-store" });
    if (!response.ok) throw Error(t("UF2を取得できませんでした。再読み込みしてお試しください。"));
    const bytes = await response.arrayBuffer();
    const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
      .map(byte => byte.toString(16).padStart(2, "0")).join("");
    if (bytes.byteLength !== asset.size || digest !== asset.sha256)
      throw Error(t("UF2の検証に失敗しました。書き込まず、ファイルを再配置してください。"));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
    link.download = asset.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    releaseStatus.textContent = english
      ? `Download started for ${asset.filename}.`
      : `${asset.filename} のダウンロードを開始しました。`;
  } catch (error) {
    releaseStatus.textContent = error instanceof TypeError
      ? t("UF2を取得できませんでした。再読み込みしてお試しください。") : error.message;
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

async function loadCurrent() {
  const response = await fetch("./firmware/manifest.json", { cache: "no-store" });
  if (!response.ok) throw Error();
  const manifest = await response.json();
  if (manifest.format !== "mejiro31-firmware-v2") throw Error();
  const asset = selectBundledFirmware(manifest, english ? "en" : "jp");
  if (!asset) throw Error();
  const { version } = asset;
  document.getElementById("firmware-version").textContent = version ?? t("試作ファームウェア");
  if (version) {
    document.getElementById("firmware-notes").href = `https://github.com/JEEBIS27/Mejiro31-Firmware/releases/tag/${version}`;
    document.getElementById("firmware-current-label").hidden = false;
  }
  document.getElementById("firmware-size").textContent =
    `${english ? "English" : "日本語版"} · ${Math.round(asset.size / 1024)} KB`;
  releaseStatus.textContent = "";
  const button = document.getElementById("download");
  button.title = asset.filename;
  button.onclick = () => downloadFirmware(button, asset);
  button.disabled = false;
  return version;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function releaseRow(family, release, currentVersion) {
  const tag = release.tag_name;
  if (release.draft || !Array.isArray(release.assets) || !/^[\w.-]+$/.test(tag) ||
      (family === "RMK" && tag === currentVersion)) return null;
  const base = `https://github.com/JEEBIS27/${repositories[family]}/releases`;
  const groups = new Map();
  for (const asset of release.assets) {
    const file = archivedFirmwareFile(family, asset.name, english ? "en" : "jp");
    if (!file || asset.browser_download_url !== `${base}/download/${tag}/${asset.name}`) continue;
    const { layout, variant } = file;
    const label = t(variant ?? "ダウンロード");
    const link = element("a", "firmware-file", label);
    link.href = asset.browser_download_url;
    link.title = asset.name;
    link.setAttribute("aria-label", [label, layout, family, tag, "UF2"].filter(Boolean).join(" "));
    setIcon(link, "download");
    if (!groups.has(layout)) groups.set(layout, element("div", "firmware-files"));
    const group = groups.get(layout);
    if (!variant) group.prepend(link);
    else group.append(link);
  }
  if (!groups.size) return null;
  const row = element("div", "firmware-release");
  const heading = element("div", "firmware-release-heading");
  const notes = element("a", "firmware-tag", tag);
  notes.href = `${base}/tag/${tag}`;
  notes.target = "_blank";
  notes.rel = "noopener";
  heading.append(notes);
  if (release.prerelease) heading.append(element("span", "", t("試験版")));
  if (release.published_at) heading.append(element("time", "", release.published_at.slice(0, 10)));
  row.append(heading);
  if (groups.has(null)) {
    row.append(groups.get(null));
    groups.delete(null);
  }
  if (groups.size) {
    const variants = element("details", "firmware-layouts");
    variants.append(element("summary", "", t("配列を選ぶ")));
    for (const [layout, links] of groups) {
      const variant = element("div", "firmware-variant");
      variant.append(element("strong", "", layout), links);
      variants.append(variant);
    }
    row.append(variants);
  }
  return row;
}

function initArchive(currentVersion) {
  const list = document.getElementById("firmware-list");
  const status = document.getElementById("archive-status");
  const source = document.getElementById("archive-source");
  const buttons = document.querySelectorAll(".firmware-families button");
  const cache = new Map();
  let selected;
  async function show(button) {
    const family = button.textContent;
    if (selected === family) return;
    selected = family;
    for (const toggle of buttons) toggle.setAttribute("aria-pressed", String(toggle === button));
    source.href = `https://github.com/JEEBIS27/${repositories[family]}/releases`;
    source.querySelector("span").textContent = t(family + "のリリース一覧");
    list.replaceChildren();
    status.textContent = t("過去のバージョンを確認中…");
    try {
      if (!cache.has(family)) {
        const response = await fetch(`https://api.github.com/repos/JEEBIS27/${repositories[family]}/releases?per_page=100`);
        if (!response.ok) throw Error();
        const releases = await response.json();
        const rows = releases.map(release => releaseRow(family, release, currentVersion)).filter(Boolean);
        const visible = rows.slice(0, 3);
        if (rows.length > 3) {
          const older = element("details", "firmware-older");
          older.append(element("summary", "", t("さらに古いバージョン")), ...rows.slice(3));
          visible.push(older);
        }
        cache.set(family, visible);
      }
      if (family !== selected) return;
      const rows = cache.get(family);
      status.textContent = rows.length ? "" : t("過去のバージョンはありません。");
      list.replaceChildren(...rows);
    } catch {
      if (family !== selected) return;
      selected = null;
      status.textContent = t("一覧を取得できませんでした。下のリンクからGitHubで確認できます。");
    }
  }
  for (const button of buttons) {
    button.onclick = () => show(button);
  }
  show(buttons[0]);
}

export async function initFirmwareDownloads() {
  if (document.getElementById("firmware").hidden) {
    window.addEventListener("hashchange", initFirmwareDownloads, { once: true });
    return;
  }
  let version;
  try {
    version = await loadCurrent();
  } catch {
    releaseStatus.textContent = t("UF2を確認できませんでした。「更新内容」からダウンロードできます。");
  }
  initArchive(version);
}
