import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { MejiroHID } from "../site/hid.js";
import { clone, DEFAULT_REPEAT, rmkAssignableCode, selectBundledFirmware } from "../site/model.js";
import { crc32, decodeProfile, encodeProfile } from "../site/rmk-profile.js";
import { keyChoices } from "../site/key-choices.js";

const data = JSON.parse(readFileSync(new URL("../site/data.json", import.meta.url)));
const original = {
  settings: { flags: 2, en: 0, jp: 0, firstUp: true },
  keymap: data.defaults.en,
  rules: [],
};

class RmkDevice extends EventTarget {
  constructor(image, { profile = 1, defaultMac = 0, depth = 7, symbols = 0, options = 0 } = {}) {
    super();
    this.image = image;
    this.profile = profile;
    this.defaultMac = defaultMac;
    this.depth = depth;
    this.symbols = symbols;
    this.options = options;
    this.opened = true;
    this.unlocked = true;
    this.sent = [];
    this.tag = 0;
  }
  async open() { this.opened = true; }
  async close() { this.opened = false; }
  async sendReport(reportId, bytes) {
    this.sent.push(bytes.slice());
    const reply = bytes.slice();
    const view = new DataView(reply.buffer);
    if (bytes[0] === 0xfe) {
      reply.fill(0);
      if (bytes[1] === 0) {
        reply.set(new TextEncoder().encode("RMK2M31WEB01"));
        reply.set([this.profile, this.defaultMac, this.depth, this.symbols, this.options], 12);
      } else {
        reply[0] = Number(this.unlocked);
      }
    } else {
      if (bytes[0] !== 0xfa || bytes[1] !== 3) throw Error("Unexpected protocol request");
      const offset = view.getUint16(4, true);
      const count = bytes[6];
      const op = bytes[2];
      if (op === 0) {
        view.setUint16(8, this.image.length, true);
        view.setUint32(10, crc32(this.image), true);
      } else if (op === 1) {
        reply.set(this.image.slice(offset, offset + count), 8);
      } else if (!this.unlocked) {
        reply[3] = 1;
      } else if (op === 2) {
        if (view.getUint32(12, true) !== crc32(this.image)) reply[3] = 2;
        else {
          this.pending = new Uint8Array(offset);
          this.pendingCrc = view.getUint32(8, true);
          reply[7] = ++this.tag;
        }
      } else if (op === 3 && bytes[7] === this.tag && this.pending) {
        this.pending.set(bytes.subarray(8, 8 + count), offset);
      } else if (op === 4 && bytes[7] === this.tag && this.pending && this.pendingCrc === crc32(this.pending)) {
        this.image = this.pending;
        this.pending = null;
      } else {
        reply[3] = 2;
      }
    }
    this.dispatchEvent(Object.assign(new Event("inputreport"), { reportId, data: view }));
  }
}

test("RMK reads the selected firmware profile and saves all changes in one transaction", async () => {
  const device = new RmkDevice(encodeProfile(original, data), { defaultMac: 1, symbols: 15, options: 63 });
  const client = new MejiroHID(device, data);
  const settings = await client.identify();
  assert.equal(client.rmk, true);
  assert.equal(client.profile, "en");
  assert.equal(client.defaultMac, true);
  assert.deepEqual(settings.repeat, DEFAULT_REPEAT);
  const before = await client.readConfiguration(settings);
  const next = clone(before);
  next.keymap[0][1] = 0x29;
  next.settings.repeat = { enabled: true, delay: 420, interval: 75 };
  next.settings.hostMode = "standard";
  next.settings.strokeDelay = 3;
  next.settings.strokeReleaseSymbols = 5;
  assert.equal(before.settings.conversionKeys, false);
  next.settings.conversionKeys = true;
  Object.assign(next.settings, { immediateSokuon: true, autoImeSwitch: false, outputMode: "jis-kana", outputGap: 5, shortcutHome: "native", modifierOrder: 24 });
  next.rules = [{ kind: 0, key: "A-", value: "あ", row: "", context: 0, hidden: false }];
  const progress = [];
  assert.deepEqual(await client.saveConfiguration(before, next, value => progress.push(value)), next);
  assert.equal(progress.at(-1), 1);
  assert.deepEqual(decodeProfile(device.image, data), next);
  assert.equal(device.sent.filter(packet => packet[0] === 0xfa && packet[2] === 4).length, 1);
  await client.close();
});

test("RMK rejects unavailable settings, unsupported key edits, and stale or locked writes", async () => {
  const device = new RmkDevice(encodeProfile(original, data), { depth: 2 });
  const client = new MejiroHID(device, data);
  const before = await client.readConfiguration(await client.identify());
  const sent = device.sent.length;
  for (const settings of [{ conversionKeys: true }, { outputGap: 2 }, { outputMode: "jis-kana" }, { immediateSokuon: true }, { autoImeSwitch: false }, { strokeDelay: 3 }, { strokeReleaseSymbols: 1 }, { modifierOrder: 1 },
    { repeat: { enabled: true, delay: 0, interval: 30 } }]) {
    await assert.rejects(client.saveConfiguration(before, { ...before, settings: { ...before.settings, ...settings } }));
  }
  const edit = clone(before);
  edit.keymap[0][1] = 0x1a5;
  await assert.rejects(client.saveConfiguration(before, edit), /RMK/);
  assert.equal(device.sent.length, sent);
  edit.keymap[0][1] = 0x29;
  device.unlocked = false;
  await assert.rejects(client.saveConfiguration(before, edit), /ロック/);
  device.unlocked = true;
  const fresh = clone(before);
  fresh.settings.repeat.delay = 300;
  device.image = encodeProfile(fresh, data);
  await assert.rejects(client.saveConfiguration(before, edit), /再接続/);
  assert.deepEqual(decodeProfile(device.image, data), fresh);
  await client.close();
});

test("Vial rejects non-default RMK options before sending a write", async () => {
  const device = new RmkDevice(encodeProfile(original, data));
  const client = new MejiroHID(device, data);
  const next = clone(original);
  next.settings.repeat = { ...DEFAULT_REPEAT, enabled: true };
  await assert.rejects(client.saveConfiguration(original, next), /Vial/);
  next.settings.repeat = DEFAULT_REPEAT;
  next.settings.hostMode = "mac";
  await assert.rejects(client.saveConfiguration(original, next), /RMK/);
  assert.equal(device.sent.length, 0);
  await client.close();
});

test("RMK choices filter only unimplemented media and system usages", () => {
  const implemented = [0xa8, 0xa9, 0xaa, 0xab, 0xac, 0xae, 0xbd, 0xbe];
  const rmk = keyChoices(data, String, { rmk: true }).map(choice => choice.value);
  const qmk = keyChoices(data, String).map(choice => choice.value);
  for (let usage = 0xa5; usage <= 0xc2; usage++) {
    assert.equal(rmkAssignableCode(usage), implemented.includes(usage));
    assert.equal(rmkAssignableCode(0x100 | usage), implemented.includes(usage));
    assert.equal(rmk.includes(usage), implemented.includes(usage));
    assert.ok(qmk.includes(usage));
  }
});

test("RMK preview downloads recognize only the recorded firmware repository and revision", () => {
  const manifest = {
    format: "mejiro31-firmware-v2", repository: "Mejiro31-Firmware", revision: "a".repeat(40),
    assets: [{ filename: "mejiro31_en.uf2", size: 512, sha256: "b".repeat(64) }],
  };
  assert.equal(selectBundledFirmware(manifest, "en").bundled, true);
  assert.equal(selectBundledFirmware(manifest, "en").tag, "試作ファームウェア");
  assert.equal(selectBundledFirmware(manifest, "jp"), null);
  assert.throws(() => selectBundledFirmware({ ...manifest, revision: "HEAD" }, "en"));
});
