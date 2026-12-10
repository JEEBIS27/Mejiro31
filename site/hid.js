import { shortcutHomeModes } from "./shortcuts.js?v=20261126-prism";
import { t } from "./locale.js?v=20261211-conversion-keys";
import { readProfile, saveProfile, validateRmkSettings } from "./rmk-profile.js?v=20261211-conversion-keys";
import {
  UID,
  DEFAULT_REPEAT,
  rmkAssignableCode,
  validateTiming,
  COLS,
  ROWS,
  STORAGE_LAYERS,
  OUTPUT_GAPS,
  storageAddress,
  decodeKeymap,
  validateSettings,
  changes,
} from "./model.js?v=20261211-conversion-keys";
import {
  decodeRule,
  encodeRule,
  ruleId,
  validateRules,
  RULE_CAPACITY,
} from "./rules.js?v=20261203-dictionary-assignments";
const SIGNATURE = Array.from("M31WEB01", (c) => c.charCodeAt(0));
const RULE_SIGNATURE = Array.from("M31RUL01", (c) => c.charCodeAt(0));
const fail = (message) => {
  throw Error(message);
};
export class MejiroHID {
  constructor(device, data) {
    this.device = device;
    this.data = data;
    this.queue = Promise.resolve();
    this.pending = null;
    this.closed = false;
    this.identified = false;
    this.onReport = (event) => {
      if (event.reportId !== 0 || !this.pending || event.data.byteLength !== 32)
        return;
      this.pending.resolve(
        new Uint8Array(event.data.buffer, event.data.byteOffset, 32).slice(),
      );
      this.pending = null;
    };
    device.addEventListener("inputreport", this.onReport);
  }
  async request(payload) {
    const operation = this.queue.then(async () => {
      if (this.closed || !this.device.opened)
        fail("接続が切れています。もう一度接続してください。");
      const bytes = new Uint8Array(32);
      bytes.set(payload);
      let timer;
      const answer = new Promise((resolve, reject) => {
        timer = setTimeout(() => {
          this.pending = null;
          this.closed = true;
          reject(
            Error(
              "キーボードが応答しません。再接続して設定を読み直してください。",
            ),
          );
        }, 2000);
        this.pending = { resolve, reject };
      });
      try {
        // Install the waiter before sending, so even a synchronous reply is kept.
        await this.device.sendReport(0, bytes);
        return await answer;
      } catch (error) {
        this.closed = true;
        this.pending?.reject(error);
        await answer.catch(() => {});
        throw error;
      } finally {
        clearTimeout(timer);
        this.pending = null;
      }
    });
    this.queue = operation.catch(() => {});
    return operation;
  }
  async echo(payload) {
    const result = await this.request(payload);
    if (
      result[0] !== payload[0] ||
      payload.slice(1, 4).some((v, i) => result[i + 1] !== v)
    ) {
      this.closed = true;
      fail("応答が一致しません。再接続してください。");
    }
    return result;
  }
  async identify() {
    const id = await this.request([0xfe, 0]);
    const versionTag = String.fromCharCode(...id.subarray(0, 4));
    if (["RMK1", "RMK2"].includes(versionTag) && UID.every((value, i) => id[i + 4] === value)) {
      this.rmk = true;
      this.timingSupported = true;
      this.hostModeSupported = versionTag === "RMK2";
      if (this.hostModeSupported && (id[12] > 1 || id[13] > 1))
        fail(t("未対応のRMKプロファイルです。"));
      this.defaultMac = this.hostModeSupported && id[13] === 1;
      this.strokeDelayMax = id[14] <= 7 ? id[14] : 0;
      this.strokeReleaseSymbols = this.strokeDelayMax ? id[15] & 15 : 0;
      const options = this.hostModeSupported ? id[16] : 0;
      this.immediateSokuonSupported = !!(options & 1);
      this.autoImeSwitchSupported = !!(options & 2);
      this.outputSupported = (options & 12) === 12;
      this.shortcutsSupported = !!(options & 16);
      this.conversionKeysSupported = !!(options & 32);
      this.profile = this.hostModeSupported && id[12] === 1 ? "en" : "jp";
      this.ruleCapacity = RULE_CAPACITY;
      this.initialRmkConfiguration = await readProfile(this);
      this.identified = true;
      return this.initialRmkConfiguration.settings;
    }
    const protocol = new DataView(id.buffer).getUint32(0, true);
    if (protocol !== 6 || UID.some((v, i) => id[4 + i] !== v))
      fail(t("設定スタジオに対応したMejiro31のVial版またはRMK版を書き込んでください。"));
    const version = await this.request([1]);
    if (version[0] !== 1 || ![9, 12].includes(version[1] * 256 + version[2]))
      fail("対応していないVIAプロトコルです。");
    const layers = await this.request([0x11]);
    if (layers[0] !== 0x11 || layers[1] !== STORAGE_LAYERS)
      fail(
        "コンボ拡張に対応した最新のMejiro31ファームウェアを書き込んでください（保存領域の構成が異なります）。",
      );
    const settings = await this.settings();
    Object.assign(settings, await this.strokeDelay());
    this.identified = true;
    return settings;
  }
  async readConfiguration(settings, progress = () => {}) {
    if (this.rmk) {
      const configuration = this.initialRmkConfiguration;
      this.initialRmkConfiguration = null;
      if (!configuration) return readProfile(this, progress);
      progress(1);
      return configuration;
    }
    settings = { ...settings, ...await this.shortcuts() };
    const keymap = await this.readKeymap(progress);
    const rules = await this.readRules(progress);
    return { settings, keymap, rules };
  }
  validateConfigurationSettings(settings) {
    if (settings.conversionKeys && !this.conversionKeysSupported)
      fail(t("本体に保存するには対応ファームウェアが必要です。"));
    if (this.rmk) {
      validateRmkSettings(settings, this.data, this);
    } else {
      if ((settings.strokeReleaseSymbols ?? 0) & ~(this.strokeReleaseSymbols ?? 0))
        fail(t("このファームウェアでは選んだ記号で保留を解除できません。"));
      if ((settings.hostMode ?? "default") !== "default")
        fail(t("このファームウェアはRMKのOS設定に対応していません。"));
      if (settings.repeat && Object.keys(DEFAULT_REPEAT).some(key => settings.repeat[key] !== DEFAULT_REPEAT[key]))
        fail(t("このVialファームウェアはダブルタップのリピート設定に対応していません。"));
    }
  }
  async saveConfiguration(before, after, progress = () => {}) {
    if (this.rmk) {
      const { repeat, hostMode, conversionKeys, strokeReleaseSymbols, shortcutHome, modifierOrder, immediateSokuon, autoImeSwitch, outputMode, outputGap } = before.settings;
      after = { ...after, settings: { repeat, hostMode, conversionKeys, strokeReleaseSymbols, shortcutHome, modifierOrder, immediateSokuon, autoImeSwitch, outputMode, outputGap, ...after.settings } };
    }
    this.validateConfigurationSettings(after.settings);
    if (this.rmk) {
      if (changes(before.keymap, after.keymap).some(({ code }) => !rmkAssignableCode(code)))
        fail(t("RMKで出力できないメディアキーまたはシステムキーが含まれています。"));
      return saveProfile(this, after, progress);
    }
    const result = await this.save(before.keymap, after.keymap, after.settings, progress);
    const rules = await this.saveRules(before.rules, after.rules, progress);
    return { ...result, rules };
  }
  async shortcuts(next) {
    // Older firmware returns status 2 to the read probe.
    const desiredHome = next ? shortcutHomeModes.indexOf(next.shortcutHome ?? "auto") : 0;
    const desiredOrder = next?.modifierOrder ?? 0;
    const op = next ? 8 : 7;
    const result = await this.request([0xfa, 1, op, 0, ...SIGNATURE, desiredHome, desiredOrder]);
    if (result[0] !== 0xfa || result[1] !== 1 || result[2] !== op ||
        SIGNATURE.some((value, i) => value !== result[i + 4]))
      fail("Shortcut settings response did not match.");
    if (!next && result[3] === 2) {
      this.shortcutsSupported = false;
      return {};
    }
    if (result[3] || !shortcutHomeModes[result[12]] || result[13] > 24 || result[14] > 1)
      fail("Could not read or save shortcut settings.");
    if (next && (result[12] !== desiredHome || result[13] !== desiredOrder))
      fail("Saved shortcut settings did not match.");
    this.shortcutsSupported = true;
    this.appleHost = !!result[14];
    return { shortcutHome: shortcutHomeModes[result[12]], modifierOrder: result[13] };
  }
  async strokeDelay(depth, symbols, conversionKeys) {
    const op = depth === undefined ? 10 : 9;
    const packet = new Uint8Array(32);
    packet.set([0xfa, 1, op, 0, ...SIGNATURE]);
    if (depth !== undefined) packet[27] = depth;
    if (conversionKeys !== undefined) {
      packet[30] = 0x43;
      packet[31] = Number(conversionKeys);
    }
    if (symbols !== undefined) {
      packet[28] = 0x53;
      packet[29] = symbols;
    }
    const result = await this.request(packet);
    if (result[0] !== 0xfa || result[1] !== 1 || result[2] !== op ||
        SIGNATURE.some((value, index) => value !== result[index + 4]))
      fail(t("打鍵保留設定の応答が一致しません。"));
    if (op === 10 && result[3] === 2) {
      this.conversionKeysSupported = false;
      this.strokeDelayMax = 0;
      this.strokeReleaseSymbols = 0;
      return {};
    }
    if (result[3] === 1) fail("キーボードのロックを解除してください。");
    const supportsConversion = result[30] === 0x43;
    if ((supportsConversion && result[31] > 1) || (conversionKeys !== undefined && (!supportsConversion || !!result[31] !== conversionKeys)))
      fail(t("設定を適用できませんでした。"));
    this.conversionKeysSupported = supportsConversion;
    const supportsSymbols = result[28] === 0x53;
    if ((supportsSymbols && result[29] > 15) || (symbols !== undefined && (!supportsSymbols || result[29] !== symbols)) ||
        result[3] || result[26] < 1 || result[26] > 7 || result[27] > result[26] ||
        (depth !== undefined && result[27] !== depth))
      fail(t("打鍵保留設定を読み書きできませんでした。"));
    this.strokeDelayMax = result[26];
    this.strokeReleaseSymbols = supportsSymbols ? 15 : 0;
    return { strokeDelay: result[27], ...(supportsConversion ? { conversionKeys: !!result[31] } : {}), ...(supportsSymbols ? { strokeReleaseSymbols: result[29] } : {}) };
  }

  async checkStrokeDelay(settings) {
    if (!settings.strokeDelay) return;
    if (this.strokeDelayMax === undefined) await this.strokeDelay();
    if (settings.strokeDelay > this.strokeDelayMax)
      fail(t("この打鍵数を保留するには対応ファームウェアが必要です。"));
  }
  async settings(next) {
    if (next) {
      validateSettings(next, this.data);
      await this.checkImmediateSokuonSupport(next);
      await this.checkAutoImeSwitchSupport(next);
      await this.checkOutputSupport(next);
    }
    const expectedFirstUp = next?.firstUp ?? true;
    const result = await this.request([
      0xfa,
      1,
      next ? 1 : 0,
      0,
      ...SIGNATURE,
      ...(next ? [next.flags, next.en, next.jp] : []),
    ]);
    if (
      result[0] !== 0xfa ||
      result[1] !== 1 ||
      result[2] !== (next ? 1 : 0) ||
      SIGNATURE.some((v, i) => result[i + 4] !== v)
    )
      fail("専用設定プロトコルに対応していません。");
    if (result[3] !== 0)
      fail(
        [
          "",
          "キーボードのロックを解除してください。",
          "設定を適用できませんでした。",
          "キーボードの準備が完了していません。",
        ][result[3]] || "設定通信に失敗しました。",
      );
    if (
      result[15] > 1 ||
      (result[26] === 1 && result[27] > 1) ||
      (result[28] === 1 && result[29] > 1) ||
      (result[30] === 1 && result[31] > 7) ||
      result[16] !== STORAGE_LAYERS ||
      result[17] !== this.data.layouts.length
    )
      fail("サイトとファームウェアの設定定義が一致しません。");
    let settings = {
      flags: result[12],
      en: result[13],
      jp: result[14],
      firstUp: !!result[18],
    };
    this.immediateSokuonSupported = result[26] === 1;
    if (this.immediateSokuonSupported) {
      settings.immediateSokuon = !!result[27];
      const desired = next?.immediateSokuon ?? false;
      if (next && settings.immediateSokuon !== desired)
        settings.immediateSokuon = await this.setImmediateSokuon(desired);
    }
    this.autoImeSwitchSupported = result[28] === 1;
    if (this.autoImeSwitchSupported) {
      settings.autoImeSwitch = !!result[29];
      if (next?.autoImeSwitch !== undefined && settings.autoImeSwitch !== next.autoImeSwitch)
        settings.autoImeSwitch = await this.setAutoImeSwitch(next.autoImeSwitch);
    }
    this.outputSupported = result[30] === 1;
    if (this.outputSupported) {
      let options = result[31];
      const mode = next?.outputMode ?? (options & 1 ? "jis-kana" : "romaji");
      const gap = next?.outputGap ?? OUTPUT_GAPS[options >> 1];
      const desired = Number(mode === "jis-kana") | (OUTPUT_GAPS.indexOf(gap) << 1);
      if (desired !== options) options = await this.setOutput(desired);
      settings.outputMode = options & 1 ? "jis-kana" : "romaji";
      settings.outputGap = OUTPUT_GAPS[options >> 1];
    }
    if (next && settings.firstUp !== expectedFirstUp) {
      settings = {
        ...settings,
        firstUp: await this.setFirstUp(expectedFirstUp),
      };
    }
    this.timingSupported = result[19] === 1;
    if (this.timingSupported)
      settings.timing = {
        combo: result[20] | (result[21] << 8),
        continuation: result[22] | (result[23] << 8),
        hold: result[24] | (result[25] << 8),
      };
    if (next?.timing) {
      if (!this.timingSupported)
        fail(t("判定時間の変更には最新のUF2を書き込んでください。"));
      if (
        ["combo", "continuation", "hold"].some(
          (key) => settings.timing[key] !== next.timing[key],
        )
      )
        settings.timing = await this.setTiming(next.timing);
    }
    if (this.strokeDelayMax) {
      const current = await this.strokeDelay();
      const depth = next?.strokeDelay ?? current.strokeDelay;
      const symbols = this.strokeReleaseSymbols ? next?.strokeReleaseSymbols ?? current.strokeReleaseSymbols : undefined;
      const conversion = next?.conversionKeys ?? current.conversionKeys;
      Object.assign(settings, depth !== current.strokeDelay || symbols !== current.strokeReleaseSymbols || (this.conversionKeysSupported && conversion !== current.conversionKeys)
        ? await this.strokeDelay(depth, symbols, this.conversionKeysSupported ? conversion : undefined)
        : current);
    }
    validateSettings(settings, this.data);
    this.profile = result[15] ? "en" : "jp";
    return settings;
  }
  async checkOutputSupport(settings) {
    if (settings.outputMode !== "jis-kana" && !settings.outputGap) return;
    if (this.outputSupported === undefined) await this.settings();
    if (!this.outputSupported)
      fail("出力方式や送信間隔を変更するには対応ファームウェアが必要です。");
  }
  async setOutput(options) {
    if (!Number.isInteger(options) || options < 0 || options > 7)
      fail("出力設定値が不正です。");
    const packet = new Uint8Array(32);
    packet.set([0xfa, 1, 6, 0, ...SIGNATURE]);
    packet[31] = options;
    const result = await this.request(packet);
    if (result[0] !== 0xfa || result[1] !== 1 || result[2] !== 6 ||
        SIGNATURE.some((v, i) => result[i + 4] !== v))
      fail("出力設定の応答が一致しません。");
    if (result[3] === 1) fail("キーボードのロックを解除してください。");
    if (result[3] !== 0 || result[30] !== 1 || result[31] !== options)
      fail("出力設定を保存できませんでした。");
    return result[31];
  }
  async checkAutoImeSwitchSupport(settings) {
    if (settings.autoImeSwitch !== false) return;
    if (this.autoImeSwitchSupported === undefined) await this.settings();
    if (!this.autoImeSwitchSupported)
      fail("IMEの自動切り替えをオフにするには対応ファームウェアが必要です。");
  }
  async setAutoImeSwitch(enabled) {
    if (typeof enabled !== "boolean") fail("IME切り替えの設定値が不正です。");
    const packet = new Uint8Array(32);
    packet.set([0xfa, 1, 5, 0, ...SIGNATURE]);
    packet[29] = Number(enabled);
    const result = await this.request(packet);
    if (
      result[0] !== 0xfa ||
      result[1] !== 1 ||
      result[2] !== 5 ||
      SIGNATURE.some((v, i) => result[i + 4] !== v)
    )
      fail("IME切り替え設定の応答が一致しません。");
    if (result[3] === 1) fail("キーボードのロックを解除してください。");
    if (result[3] !== 0 || result[28] !== 1 || result[29] !== Number(enabled))
      fail("IME切り替え設定を保存できませんでした。");
    return !!result[29];
  }
  async checkImmediateSokuonSupport(settings) {
    if (!settings.immediateSokuon) return;
    if (this.immediateSokuonSupported === undefined) await this.settings();
    if (!this.immediateSokuonSupported)
      fail("この設定を使うには対応ファームウェアを書き込んでください。");
  }
  async setImmediateSokuon(enabled) {
    if (typeof enabled !== "boolean") fail("促音の設定値が不正です。");
    const packet = new Uint8Array(32);
    packet.set([0xfa, 1, 4, 0, ...SIGNATURE]);
    packet[27] = Number(enabled);
    const result = await this.request(packet);
    if (
      result[0] !== 0xfa ||
      result[1] !== 1 ||
      result[2] !== 4 ||
      SIGNATURE.some((v, i) => result[i + 4] !== v)
    )
      fail("促音設定の応答が一致しません。");
    if (result[3] === 1) fail("キーボードのロックを解除してください。");
    if (result[3] !== 0 || result[26] !== 1 || result[27] !== Number(enabled))
      fail("促音設定を保存できませんでした。");
    return !!result[27];
  }
  async setTiming(timing) {
    validateTiming(timing);
    const packet = Array(26).fill(0);
    packet.splice(0, 12, 0xfa, 1, 3, 0, ...SIGNATURE);
    [timing.combo, timing.continuation, timing.hold].forEach((value, i) => {
      packet[20 + i * 2] = value & 255;
      packet[21 + i * 2] = value >> 8;
    });
    const result = await this.request(packet);
    if (
      result[0] !== 0xfa ||
      result[1] !== 1 ||
      result[2] !== 3 ||
      SIGNATURE.some((v, i) => result[i + 4] !== v)
    )
      fail("判定時間の応答が一致しません。");
    if (result[3] === 1) fail("キーボードのロックを解除してください。");
    if (
      result[3] !== 0 ||
      result[19] !== 1 ||
      packet.slice(20, 26).some((v, i) => result[20 + i] !== v)
    )
      fail("判定時間を保存できませんでした。");
    return { ...timing };
  }
  async setFirstUp(enabled) {
    if (typeof enabled !== "boolean") fail("First upの設定値が不正です。");
    const packet = [0xfa, 1, 2, 0, ...SIGNATURE];
    packet[18] = Number(enabled);
    const result = await this.request(packet);
    if (
      result[0] !== 0xfa ||
      result[1] !== 1 ||
      result[2] !== 2 ||
      SIGNATURE.some((v, i) => result[i + 4] !== v)
    )
      fail("First up設定の応答が一致しません。");
    if (result[3] === 1) fail("キーボードのロックを解除してください。");
    if (result[3] !== 0 || result[18] !== Number(enabled))
      fail("First up設定を保存できませんでした。");
    return !!result[18];
  }
  async ruleRequest(
    op,
    { index = 0, chunk = 0, bytes = null, action = 0 } = {},
  ) {
    const packet = new Uint8Array(32);
    packet.set([0xfa, 2, op, 0, ...RULE_SIGNATURE]);
    if (op === 1) {
      packet[12] = index;
      packet[13] = chunk;
    }
    if (op === 3) {
      packet[12] = chunk;
      packet.set(bytes, 16);
    }
    if (op === 4) packet[12] = action;
    const result = await this.request(packet);
    if (
      result[0] !== 0xfa ||
      result[1] !== 2 ||
      result[2] !== op ||
      RULE_SIGNATURE.some((v, i) => result[i + 4] !== v)
    )
      fail("辞書通信に対応したファームウェアを書き込んでください。");
    if (result[3] !== 0)
      fail(
        [
          "",
          "キーボードのロックを解除してください。",
          "辞書項目が不正です。",
          "キーボードの準備が完了していません。",
          `辞書は${this.ruleCapacity || 24}件まで登録できます。`,
          "辞書を本体に保存できませんでした。",
        ][result[3]] || "辞書通信に失敗しました。",
      );
    return result;
  }
  async readRules(progress = () => {}) {
    const info = await this.ruleRequest(0);
    if (
      (info[13] < 24 || info[13] > RULE_CAPACITY) ||
      info[14] !== 1 ||
      info[15] !== 32 ||
      info[16] !== 96 ||
      info[17] !== 8
    )
      fail("サイトとファームウェアの辞書形式が一致しません。");
    this.ruleCapacity = info[13];
    const rules = [];
    for (let index = 0; index < info[12]; index++) {
      const bytes = new Uint8Array(144);
      for (let chunk = 0; chunk < 9; chunk++) {
        const result = await this.ruleRequest(1, { index, chunk });
        bytes.set(result.subarray(16, 32), chunk * 16);
      }
      rules.push(decodeRule(bytes));
      progress((index + 1) / info[12]);
    }
    return validateRules(rules);
  }
  async writeRule(action, rule) {
    const bytes = encodeRule(rule);
    await this.ruleRequest(2);
    for (let chunk = 0; chunk < 9; chunk++)
      await this.ruleRequest(3, {
        chunk,
        bytes: bytes.subarray(chunk * 16, (chunk + 1) * 16),
      });
    await this.ruleRequest(4, { action });
  }
  async saveRules(before, after, progress = () => {}) {
    validateRules(before);
    validateRules(after);
    if (after.length > (this.ruleCapacity || 24))
      fail(`このファームウェアでは辞書は${this.ruleCapacity || 24}件まで登録できます。最新のUF2に更新してください。`);
    if (!(await this.unlockStatus())[0])
      fail("キーボードのロックを解除してください。");
    const previous = new Map(before.map((rule) => [ruleId(rule), rule]));
    const desired = new Map(after.map((rule) => [ruleId(rule), rule]));
    const edits = [];
    for (const [id, rule] of previous)
      if (!desired.has(id)) edits.push([2, rule]);
    for (const [id, rule] of desired)
      if (
        !previous.has(id) ||
        String(encodeRule(previous.get(id))) !== String(encodeRule(rule))
      )
        edits.push([rule.hidden ? 1 : 0, rule]);
    for (let i = 0; i < edits.length; i++) {
      await this.writeRule(...edits[i]);
      progress((i + 1) / edits.length);
    }
    const actual = await this.readRules();
    const order = (a, b) => ruleId(a).localeCompare(ruleId(b));
    if (
      JSON.stringify(
        [...actual].sort(order).map((rule) => [...encodeRule(rule)]),
      ) !==
      JSON.stringify(
        [...after].sort(order).map((rule) => [...encodeRule(rule)]),
      )
    )
      fail("辞書の保存結果が一致しません。再接続して確認してください。");
    return actual;
  }
  async readKeymap(progress = () => {}) {
    const bytes = new Uint8Array(STORAGE_LAYERS * ROWS * COLS * 2);
    for (let offset = 0; offset < bytes.length; offset += 28) {
      const size = Math.min(28, bytes.length - offset);
      const result = await this.echo([0x12, offset >> 8, offset & 255, size]);
      bytes.set(result.subarray(4, 4 + size), offset);
      progress(Math.min(1, (offset + size) / bytes.length));
    }
    return decodeKeymap(bytes);
  }
  async unlockStatus() {
    return this.request([0xfe, 5]);
  }
  async unlockStart() {
    await this.request([0xfe, 6]);
  }
  async unlockPoll() {
    return this.request([0xfe, 7]);
  }
  async lock() {
    await this.request([0xfe, 8]);
  }
  async save(before, after, settings, progress = () => {}) {
    if (!(await this.unlockStatus())[0])
      fail("キーボードのロックを解除してください。");
    validateSettings(settings, this.data);
    await this.checkImmediateSokuonSupport(settings);
    await this.checkAutoImeSwitchSupport(settings);
    await this.checkOutputSupport(settings);
    if (this.shortcutsSupported === false &&
        ((settings.shortcutHome ?? "auto") !== "auto" || settings.modifierOrder))
      fail(t("本体に保存するには対応ファームウェアが必要です。"));
    if (settings.timing) {
      validateTiming(settings.timing);
      if (this.timingSupported === undefined) await this.settings();
      if (!this.timingSupported)
        fail(t("判定時間の変更には最新のUF2を書き込んでください。"));
    }
    await this.checkStrokeDelay(settings);
    if (settings.conversionKeys && this.conversionKeysSupported === undefined) await this.strokeDelay();
    this.validateConfigurationSettings(settings);
    const edits = changes(before, after);
    for (let i = 0; i < edits.length; i++) {
      const { code } = edits[i];
      const { layer, row, col } = storageAddress(
        edits[i].layer,
        edits[i].row * COLS + edits[i].col,
      );
      const result = await this.echo([
        5,
        layer,
        row,
        col,
        code >> 8,
        code & 255,
      ]);
      if (result[4] !== code >> 8 || result[5] !== (code & 255))
        fail("書き込みの応答が一致しません。");
      progress(edits.length ? ((i + 1) / edits.length) * 0.5 : 0.5);
    }
    await this.settings(settings);
    const actualSettings = await this.settings();
    if (this.shortcutsSupported) {
      await this.shortcuts(settings);
      Object.assign(actualSettings, await this.shortcuts());
    }
    const actual = await this.readKeymap((p) => progress(0.5 + p * 0.5));
    if (
      changes(after, actual).length ||
      (settings.conversionKeys !== undefined && !!actualSettings.conversionKeys !== settings.conversionKeys) ||
      (settings.outputMode !== undefined &&
        (actualSettings.outputMode ?? "romaji") !== settings.outputMode) ||
      (settings.outputGap !== undefined && (actualSettings.outputGap ?? 0) !== settings.outputGap) ||
      (settings.strokeDelay !== undefined && (actualSettings.strokeDelay ?? 0) !== settings.strokeDelay) ||
      (settings.strokeReleaseSymbols !== undefined && (actualSettings.strokeReleaseSymbols ?? 0) !== settings.strokeReleaseSymbols) ||
      (settings.autoImeSwitch !== undefined &&
        (actualSettings.autoImeSwitch ?? true) !== settings.autoImeSwitch) ||
      (actualSettings.immediateSokuon ?? false) !==
        (settings.immediateSokuon ?? false) ||
      (settings.timing &&
        ["combo", "continuation", "hold"].some(
          (key) => actualSettings.timing?.[key] !== settings.timing[key],
        )) ||
      ["flags", "en", "jp", "firstUp"].some(
        (key) =>
          actualSettings[key] !==
          (key === "firstUp" ? (settings.firstUp ?? true) : settings[key]),
      )
    )
      fail(
        "保存結果が一致しません。設定をエクスポートし、再接続して確認してください。",
      );
    return { keymap: actual, settings: actualSettings };
  }
  async close() {
    this.closed = true;
    this.pending?.reject(Error("接続を終了しました。"));
    this.pending = null;
    this.device.removeEventListener("inputreport", this.onReport);
    if (this.device.opened) await this.device.close();
  }
}
export async function connectKeyboard(data) {
  if (!globalThis.navigator?.hid)
    fail(
      "接続にはデスクトップ版ChromeまたはEdgeなど、WebHID対応ブラウザーを使用してください。",
    );
  const [device] = await navigator.hid.requestDevice({
    filters: [
      { vendorId: 0x2784, productId: 1, usagePage: 0xff60, usage: 0x61 },
    ],
  });
  if (!device) return null;
  try {
    await device.open();
  } catch (error) {
    throw Error(
      "キーボードのUSB接続を開けませんでした。Vial・VIAなど他の設定アプリや接続中のタブを閉じ、抜き差しして再試行してください。Linuxではhidrawのudevアクセス権限も確認してください。UF2の互換性は接続を開いた後に判定します。" +
        `（${error.message}）`,
    );
  }
  const client = new MejiroHID(device, data);
  try {
    const settings = await client.identify();
    return { client, settings };
  } catch (error) {
    await client.close();
    throw error;
  }
}
