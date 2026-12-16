import { shortcutHomeModes } from "./shortcuts.js?v=20261126-prism";
import { t } from "./locale.js?v=20261211-conversion-keys";
import { validateRules } from "./rules.js?v=20261203-dictionary-assignments";
export const ROWS = 4,
  COLS = 12,
  LAYERS = 12;
export const KEY_COUNT = 58,
  STORAGE_LAYERS = 16;
export const UID = [77, 51, 49, 87, 69, 66, 48, 49];
export const clone = (value) => structuredClone(value);
export const DEFAULT_TIMING = Object.freeze({
  combo: 100,
  continuation: 50,
  hold: 500,
});
export const DEFAULT_REPEAT = Object.freeze({ enabled: false, delay: 200, interval: 30 });
export const HOST_MODES = ["default", "standard", "mac"];
export const RMK_LAYOUT_COUNT = 18;

export function validateRepeat(repeat) {
  if (!repeat || typeof repeat.enabled !== "boolean" ||
      !Number.isInteger(repeat.delay) || repeat.delay < 1 || repeat.delay > 5000 ||
      !Number.isInteger(repeat.interval) || repeat.interval < 1 || repeat.interval > 1000)
    throw Error(t("リピートの開始時間は1〜5000ms、間隔は1〜1000msで指定してください。"));
}
export function validateTiming(timing) {
  if (
    !timing ||
    !Number.isInteger(timing.combo) ||
    timing.combo < 1 ||
    timing.combo > 1000 ||
    !Number.isInteger(timing.continuation) ||
    timing.continuation < 1 ||
    timing.continuation > 1000 ||
    !Number.isInteger(timing.hold) ||
    timing.hold <= timing.continuation ||
    timing.hold > 2000
  )
    throw Error(
      "判定時間はコンボ・連続入力が1〜1000ms、長押しが連続入力より長く2000ms以下になるよう指定してください。",
    );
  return timing;
}
export const OUTPUT_GAPS = Object.freeze([0, 2, 5, 10]);
export function validateSettings(settings, data) {
  if (settings?.strokeReleaseSymbols !== undefined &&
      (!Number.isInteger(settings.strokeReleaseSymbols) || settings.strokeReleaseSymbols < 0 || settings.strokeReleaseSymbols > 15))
    throw Error("記号での保留解除設定が不正です。");
  if (settings?.timing !== undefined) validateTiming(settings.timing);
  if (settings?.repeat !== undefined) validateRepeat(settings.repeat);
  if (
    !settings ||
    (settings.hostMode !== undefined && !HOST_MODES.includes(settings.hostMode)) ||
    (settings.shortcutHome !== undefined && !shortcutHomeModes.includes(settings.shortcutHome)) ||
    (settings.modifierOrder !== undefined &&
      (!Number.isInteger(settings.modifierOrder) || settings.modifierOrder < 0 || settings.modifierOrder > 24)) ||
    !Number.isInteger(settings.flags) ||
    settings.flags < 0 ||
    settings.flags > 7 ||
    (settings.strokeDelay !== undefined &&
      (!Number.isInteger(settings.strokeDelay) || settings.strokeDelay < 0 || settings.strokeDelay > 7)) ||
    (settings.firstUp !== undefined && typeof settings.firstUp !== "boolean") ||
    (settings.outputMode !== undefined &&
      !["romaji", "jis-kana"].includes(settings.outputMode)) ||
    (settings.outputGap !== undefined && !OUTPUT_GAPS.includes(settings.outputGap)) ||
    (settings.conversionKeys !== undefined && typeof settings.conversionKeys !== "boolean") ||
    (settings.autoImeSwitch !== undefined &&
      typeof settings.autoImeSwitch !== "boolean") ||
    (settings.immediateSokuon !== undefined &&
      typeof settings.immediateSokuon !== "boolean") ||
    !["en", "jp"].every(
      (k) =>
        Number.isInteger(settings[k]) &&
        settings[k] >= 0 &&
        settings[k] < data.layouts.length,
    )
  )
    throw Error(t("設定値がこのファームウェアに対応していません。"));
}
export function supportedCode(code) {
  if (!Number.isInteger(code) || code < 0 || code > 65535) return false;
  return (
    code <= 0xff ||
    (code >= 0x100 && code <= 0x1fff) ||
    (code >= 0x5220 && code <= 0x5225) ||
    code === 0x52a2 || // MO(0..5), OSM(LSFT)
    code === 0x7c00 ||
    (code >= 0x7e00 && code <= 0x7e06) || // boot, Mejiro
    (code >= 0x74c0 && code <= 0x74e9)
  ); // STN usages in the pinned firmware.
}
// QMK embeds consumer/system usages in the low byte of modified bindings too.
export function rmkAssignableCode(code) {
  if (!supportedCode(code)) return false;
  const usage = code & 255;
  if (code > 0x1fff || usage < 0xa5 || usage > 0xc2) return true;
  return (usage >= 0xa8 && usage <= 0xac) || [0xae, 0xbd, 0xbe].includes(usage);
}
export function validateBackup(value, data) {
  if (
    !value ||
    value.format !== "mejiro31-web" ||
    ![1, 2, 3, 4].includes(value.version) ||
    !Array.isArray(value.uid) ||
    value.uid.join() !== UID.join() ||
    !["jp", "en"].includes(value.profile)
  )
    throw Error(t("Mejiro31用の設定ファイルではありません。"));
  validateSettings(value.settings, data);
  if (
    !Array.isArray(value.keymap) ||
    value.keymap.length !== LAYERS ||
    !value.keymap.every(
      (layer) =>
        Array.isArray(layer) &&
        layer.length ===
          (value.version === 1
            ? ROWS * COLS
            : value.version < 4
              ? 54
              : KEY_COUNT) &&
        layer.every((code) => supportedCode(code)),
    )
  )
    throw Error("キーマップのサイズまたはキーコードが対応していません。");
  const result = clone(value);
  if (result.version === 1) {
    result.keymap = result.keymap.map((layer) => [
      ...layer,
      ...Array(6).fill(0),
    ]);
    result.version = 2;
  }
  if (result.version < 3) {
    result.settings.firstUp ??= true;
    result.rules = [];
    result.version = 3;
  }
  if (result.version < 4) {
    result.keymap = result.keymap.map((layer) => [...layer, 0, 0, 0, 0]);
    result.version = 4;
  }
  validateRules(result.rules);
  if (typeof result.settings.firstUp !== "boolean")
    throw Error("First upの設定値が不正です。");
  return result;
}
export function makeBackup(profile, settings, keymap, rules = []) {
  return {
    format: "mejiro31-web",
    version: 4,
    uid: UID,
    profile,
    settings: { ...clone(settings), firstUp: settings.firstUp ?? true },
    keymap: clone(keymap),
    rules: clone(validateRules(rules)),
  };
}
export function changes(before, after) {
  const result = [];
  for (let l = 0; l < LAYERS; l++)
    for (let i = 0; i < KEY_COUNT; i++)
      if (before[l][i] !== after[l][i])
        result.push({
          layer: l,
          row: Math.floor(i / COLS),
          col: i % COLS,
          code: after[l][i],
        });
  return result;
}
// Keep the downloadable firmware defaults separate from the site's presets.
export function sitePreset(data, profile) {
  if (profile !== "en") return clone(data.defaults[profile]);
  const code = name => data.keycodes.find(key => key.name === name).value;
  const inherited = code("KC_TRNS");
  const japaneseActions = new Set(["MJI_MEJIRO", "MJI_JIS", "KC_LNG1", "KC_LNG2"].map(code));
  return data.defaults.en.map(layer => layer.map(key => japaneseActions.has(key) ? inherited : key));
}

export function selectRelease(releases, profile, layout = "qwerty") {
  if (!["jp", "en"].includes(profile) || layout !== "qwerty") return null;
  if (!Array.isArray(releases))
    throw Error("リリース情報を取得できませんでした。");
  const filename = `mejiro31_${profile}.uf2`;
  // A latest release without the selected asset must never silently fall back
  // to an older binary. All variants are published together by our workflow.
  const release = releases.find((release) => {
    if (release.draft || release.prerelease) return false;
    const match = /^(vial-)?v(\d+)\.(\d+)\.(\d+)$/.exec(release.tag_name);
    return match && (match[1] || Number(match[2]) > 0 || Number(match[3]) >= 5);
  });
  const asset = release?.assets?.find((a) => a.name === filename);
  if (!asset) return null;
  const expected = `https://github.com/JEEBIS27/Mejiro31/releases/download/${encodeURIComponent(release.tag_name)}/${filename}`;
  if (asset.browser_download_url !== expected)
    throw Error("ダウンロード先を確認できませんでした。");
  return { url: expected, filename, tag: release.tag_name, version: release.tag_name.replace(/^vial-/, ""), size: asset.size };
}

// Older releases use several naming schemes. Never substitute a different
// language when the requested profile is missing or the name is unfamiliar.
export function archivedFirmwareFile(family, name, profile) {
  if (typeof name !== "string" || !["jp", "en"].includes(profile)) return null;
  if (family === "RMK") {
    if (profile === "en") return name === "mejiro31-rmk-en.uf2" ? { layout: null } : null;
    if (name === "mejiro31-rmk.uf2") return { layout: null };
    if (name === "mejiro31-rmk-all-up.uf2") return { layout: null, variant: "All Up" };
    return null;
  }
  if (family !== "QMK") return null;
  const match = /^(?:jeebis_)?mejiro31_(jp|en)(?:_([a-z0-9-]+))?\.uf2$/.exec(name);
  if (match && match[1] === profile) return { layout: match[2]?.toUpperCase() ?? null };
  // The original Japanese builds predate the English profile.
  if (profile === "jp" && /^(?:jeebis_)?mejiro31_(default|via)\.uf2$/.test(name))
    return { layout: null, variant: name.endsWith("_via.uf2") ? "VIA" : "標準" };
  return null;
}

export function selectBundledFirmware(manifest, profile, layout = "qwerty") {
  const rmk = manifest?.format === "mejiro31-firmware-v2";
  if ((!rmk && manifest?.format !== "mejiro31-firmware-v1") || !Array.isArray(manifest.assets))
    return null;
  if (rmk && (manifest.repository !== "Mejiro31-Firmware" || !/^[a-f0-9]{40}$/.test(manifest.revision)))
    throw Error(t("同梱ファームウェアの情報が不正です。"));
  if (!["jp", "en"].includes(profile) || layout !== "qwerty") return null;
  const filename = `mejiro31_${profile}.uf2`;
  const asset = manifest.assets.find((a) => a.filename === filename);
  if (!asset) return null;
  if (
    !/^[a-f0-9]{64}$/.test(asset.sha256) ||
    !Number.isInteger(asset.size) ||
    asset.size <= 0 ||
    asset.size % 512 !== 0
  )
    throw Error("同梱ファームウェアの情報が不正です。");
  return {
    ...asset,
    url: `./firmware/${filename}`,
    tag: rmk || manifest.preview ? "試作ファームウェア" : "サイト同梱版",
    ...(rmk && /^v\d+\.\d+\.\d+$/.test(manifest.version) ? { version: manifest.version } : {}),
    bundled: true,
  };
}

// Extra logical keys use two storage layers; the physical 4x12 matrix is unchanged.
export function storageAddress(layer, logical) {
  if (
    !Number.isInteger(layer) ||
    layer < 0 ||
    layer >= LAYERS ||
    !Number.isInteger(logical) ||
    logical < 0 ||
    logical >= KEY_COUNT
  )
    throw Error("不正なキー位置です。");
  if (logical < 48)
    return { layer, row: Math.floor(logical / COLS), col: logical % COLS };
  if (logical >= 54) {
    const index = (layer % 6) * 4 + logical - 54;
    return {
      layer: layer < 6 ? 14 : 15,
      row: Math.floor(index / COLS),
      col: index % COLS,
    };
  }
  const index = (layer % 6) * 6 + logical - 48;
  return {
    layer: layer < 6 ? 12 : 13,
    row: Math.floor(index / COLS),
    col: index % COLS,
  };
}
export function encodeKeymap(keymap) {
  const bytes = new Uint8Array(STORAGE_LAYERS * ROWS * COLS * 2);
  for (let layer = 0; layer < LAYERS; layer++)
    for (let key = 0; key < KEY_COUNT; key++) {
      const a = storageAddress(layer, key),
        i = ((a.layer * ROWS + a.row) * COLS + a.col) * 2;
      bytes[i] = keymap[layer][key] >> 8;
      bytes[i + 1] = keymap[layer][key] & 255;
    }
  return bytes;
}
export function decodeKeymap(bytes) {
  if (bytes.length !== STORAGE_LAYERS * ROWS * COLS * 2)
    throw Error("保存領域のサイズが一致しません。");
  return Array.from({ length: LAYERS }, (_, layer) =>
    Array.from({ length: KEY_COUNT }, (_, key) => {
      const a = storageAddress(layer, key),
        i = ((a.layer * ROWS + a.row) * COLS + a.col) * 2;
      return bytes[i] * 256 + bytes[i + 1];
    }),
  );
}
