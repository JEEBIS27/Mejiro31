// RMK studio protocol v1. Coordinates here are logical positions, including combos.
import { DEFAULT_REPEAT, DEFAULT_TIMING, HOST_MODES, KEY_COUNT, LAYERS, OUTPUT_GAPS, RMK_LAYOUT_COUNT, supportedCode, validateSettings } from "./model.js?v=20261211-conversion-keys";
import { decodeRule, encodeRule, RULE_CAPACITY, validateRules } from "./rules.js?v=20261203-dictionary-assignments";

import { shortcutHomeModes } from "./shortcuts.js?v=20261126-prism";
import { t } from "./locale.js?v=20261211-conversion-keys";

const dictionaryOffset = 16 + 2 * KEY_COUNT * LAYERS;
const recordSize = 144;
export const maxSize = dictionaryOffset + recordSize * RULE_CAPACITY;

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) {
    crc ^= b;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

export function validateRmkSettings(settings, data, { strokeDelayMax = 7, hostModeSupported = true, strokeReleaseSymbols = 15, immediateSokuonSupported = true, autoImeSwitchSupported = true, outputSupported = true, shortcutsSupported = true, conversionKeysSupported = true } = {}) {
  validateSettings(settings, data);
  if (settings.en >= RMK_LAYOUT_COUNT || settings.jp >= RMK_LAYOUT_COUNT)
    throw Error(t("この配列はRMKファームウェアに対応していません。"));
  if ((settings.strokeDelay ?? 0) > strokeDelayMax)
    throw Error(t("この打鍵数を保留するには対応ファームウェアが必要です。"));
  if ((settings.strokeReleaseSymbols ?? 0) & ~strokeReleaseSymbols)
    throw Error(t("このファームウェアでは選んだ記号で保留を解除できません。"));
  if (!hostModeSupported && (settings.hostMode ?? "default") !== "default")
    throw Error(t("このファームウェアはRMKのOS設定に対応していません。"));
  if ((!shortcutsSupported && ((settings.shortcutHome ?? "auto") !== "auto" || (settings.modifierOrder ?? 0) !== 0)) ||
      (!conversionKeysSupported && settings.conversionKeys) ||
      (!autoImeSwitchSupported && settings.autoImeSwitch === false) ||
      (!immediateSokuonSupported && settings.immediateSokuon) ||
      (!outputSupported && ((settings.outputMode ?? "romaji") !== "romaji" || (settings.outputGap ?? 0) !== 0)))
    throw Error(t("このRMKファームウェアは、選択した設定に対応していません。"));
}

export function encodeProfile({ settings, keymap, rules }, data) {
  validateRmkSettings(settings, data);
  validateRules(rules);
  if (!Array.isArray(keymap) || keymap.length !== LAYERS ||
      !keymap.every(row => Array.isArray(row) && row.length === KEY_COUNT && row.every(supportedCode)))
    throw Error(t("キーマップのサイズまたはキーコードが不正です。"));
  const bytes = new Uint8Array(dictionaryOffset + rules.length * recordSize);
  const view = new DataView(bytes.buffer);
  const timing = settings.timing ?? DEFAULT_TIMING;
  const repeat = settings.repeat ?? DEFAULT_REPEAT;
  const modifierOrder = settings.modifierOrder ?? 0;
  const shortcutHome = shortcutHomeModes.indexOf(settings.shortcutHome ?? "auto");
  bytes.set([
    settings.flags | ((settings.strokeDelay ?? 0) << 3),
    settings.en | ((modifierOrder & 7) << 5),
    settings.jp | ((modifierOrder >> 3) << 5),
    Number(settings.firstUp ?? true) | ((settings.strokeReleaseSymbols ?? 0) << 1) | (shortcutHome << 5) | (Number(!!settings.conversionKeys) << 7),
  ]);
  view.setUint16(4, timing.combo, true);
  view.setUint16(6, timing.continuation, true);
  view.setUint16(8, timing.hold, true);
  bytes[10] = Number(repeat.enabled) | (HOST_MODES.indexOf(settings.hostMode ?? "default") << 1) |
    (Number(!!settings.immediateSokuon) << 3) | (Number(settings.autoImeSwitch === false) << 4) |
    (Number(settings.outputMode === "jis-kana") << 5) | (OUTPUT_GAPS.indexOf(settings.outputGap ?? 0) << 6);
  bytes[11] = rules.length;
  view.setUint16(12, repeat.delay, true);
  view.setUint16(14, repeat.interval, true);
  keymap.flat().forEach((key, i) => view.setUint16(16 + i * 2, key, true));
  rules.forEach((rule, i) => bytes.set(encodeRule(rule), dictionaryOffset + i * recordSize));
  return bytes;
}

export function decodeProfile(bytes, data) {
  if (bytes.length < dictionaryOffset || bytes.length !== dictionaryOffset + bytes[11] * recordSize || bytes.length > maxSize ||
      (bytes[0] >> 3) > 7 || ((bytes[3] >> 5) & 3) >= shortcutHomeModes.length || ((bytes[10] >> 1) & 3) >= HOST_MODES.length) throw Error(t("本体の設定形式が一致しません。"));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = i => view.getUint16(i, true);
  const settings = {
    flags: bytes[0] & 7, en: bytes[1] & 31, jp: bytes[2] & 31, firstUp: !!(bytes[3] & 1),
    timing: { combo: word(4), continuation: word(6), hold: word(8) },
    repeat: { enabled: !!(bytes[10] & 1), delay: word(12), interval: word(14) },
  };
  if (bytes[0] >> 3) settings.strokeDelay = bytes[0] >> 3;
  if (bytes[3] & 0x80) settings.conversionKeys = true;
  const releaseSymbols = (bytes[3] >> 1) & 15;
  if (releaseSymbols) settings.strokeReleaseSymbols = releaseSymbols;
  const shortcutHome = (bytes[3] >> 5) & 3;
  if (shortcutHome) settings.shortcutHome = shortcutHomeModes[shortcutHome];
  const modifierOrder = (bytes[1] >> 5) | ((bytes[2] >> 5) << 3);
  if (modifierOrder) settings.modifierOrder = modifierOrder;
  const options = bytes[10];
  const host = (options >> 1) & 3;
  if (host) settings.hostMode = HOST_MODES[host];
  if (options & 8) settings.immediateSokuon = true;
  if (options & 16) settings.autoImeSwitch = false;
  if (options & 32) settings.outputMode = "jis-kana";
  if (options >> 6) settings.outputGap = OUTPUT_GAPS[options >> 6];
  validateRmkSettings(settings, data);
  const keymap = Array.from({length: LAYERS}, (_, layer) =>
    Array.from({length: KEY_COUNT}, (_, i) => word(16 + 2 * (layer * KEY_COUNT + i))));
  if (!keymap.every(row => row.every(supportedCode))) throw Error(t("未対応のキーコードです。"));
  const rules = Array.from({length: bytes[11]}, (_, i) => {
    const offset = dictionaryOffset + i * recordSize;
    return decodeRule(bytes.subarray(offset, offset + recordSize));
  });
  return {keymap, settings, rules: validateRules(rules)};
}

function packet(op, offset = 0, count = 0, tag = 0) {
  const bytes = new Uint8Array(32);
  bytes.set([0xfa, 3, op, 0, offset & 255, offset >> 8, count, tag]);
  return bytes;
}

async function exchange(client, request) {
  const answer = await client.request(request);
  if ([0, 1, 2, 4, 5, 6].some(i => request[i] !== answer[i]) ||
      (request[2] !== 2 && answer[7] !== request[7])) throw Error(t("RMKの応答が一致しません。再接続してください。"));
  if (answer[3] === 1) throw Error(t("キーボードのロックを解除してください。"));
  if (answer[3] === 2) throw Error(t("本体の設定が変更されたか、設定値が無効です。再接続して確認してください。"));
  if (answer[3]) throw Error(t("本体のフラッシュへの保存に失敗しました。"));
  return answer;
}

export async function readProfile(client, progress = () => {}) {
  const meta = await exchange(client, packet(0));
  const view = new DataView(meta.buffer, meta.byteOffset, meta.byteLength);
  const length = view.getUint16(8,true), revision = view.getUint32(10,true);
  if (length < dictionaryOffset || length > maxSize) throw Error(t("本体の設定サイズが不正です。"));
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i += 24) {
    const n = Math.min(24, length - i);
    bytes.set((await exchange(client, packet(1,i,n))).subarray(8,8+n), i);
    progress((i+n)/length);
  }
  if (crc32(bytes) !== revision) throw Error(t("読み込み中に設定が変わりました。再接続してください。"));
  const profile = decodeProfile(bytes,client.data);
  if (client.conversionKeysSupported) profile.settings.conversionKeys ??= false;
  client.revision = revision;
  return profile;
}

export async function saveProfile(client, profile, progress = () => {}) {
  const bytes = encodeProfile(profile,client.data);
  const begin = packet(2, bytes.length);
  const view = new DataView(begin.buffer);
  view.setUint32(8, crc32(bytes), true);
  view.setUint32(12, client.revision, true);
  const tag = (await exchange(client, begin))[7];
  for (let i = 0; i < bytes.length; i += 24) {
    const chunk = bytes.subarray(i,i+24);
    const write = packet(3,i,chunk.length,tag);
    write.set(chunk,8);
    await exchange(client,write);
    progress(0.5 * (i+chunk.length)/bytes.length);
  }
  await exchange(client,packet(4,0,0,tag));
  const actual = await readProfile(client,p => progress(0.5 + p*0.5));
  const checked = encodeProfile(actual,client.data);
  if (checked.length !== bytes.length || checked.some((b,i) => bytes[i] !== b))
    throw Error(t("保存後の読み戻しが一致しません。"));
  return actual;
}
