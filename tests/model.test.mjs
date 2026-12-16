import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  makeBackup,
  validateBackup,
  changes,
  clone,
  selectRelease,
  archivedFirmwareFile,
  sitePreset,
  supportedCode,
  storageAddress,
  encodeKeymap,
  decodeKeymap,
} from "../site/model.js";
const data = JSON.parse(
  readFileSync(new URL("../site/data.json", import.meta.url)),
);
test("both complete profiles round-trip, including Hold and virtual cells", () => {
  for (const profile of ["jp", "en"]) {
    const backup = makeBackup(
      profile,
      { flags: 6, en: 1, jp: 16 },
      data.defaults[profile],
    );
    const restored = validateBackup(JSON.parse(JSON.stringify(backup)), data);
    assert.deepEqual(restored, backup);
    restored.keymap[0][0] = 5;
    assert.notEqual(restored.keymap[0][0], backup.keymap[0][0]);
  }
});
test("foreign firmware, malformed maps, settings and unsupported QMK functions are rejected", () => {
  const original = makeBackup(
    "jp",
    { flags: 6, en: 0, jp: 0 },
    data.defaults.jp,
  );
  for (const mutate of [
    (x) => (x.uid[0] = 0),
    (x) => (x.version = 99),
    (x) => x.keymap.pop(),
    (x) => x.keymap[0].pop(),
    (x) => (x.settings.en = 32),
    (x) => (x.settings.flags = -1),
    (x) => (x.keymap[0][0] = 0x5700),
    (x) => (x.keymap[0][0] = 1.5),
    (x) => (x.profile = "unknown"),
  ]) {
    const value = clone(original);
    mutate(value);
    assert.throws(() => validateBackup(value, data));
  }
});
test("the adapter action palette matches all shipped assignments", () => {
  for (const layers of Object.values(data.defaults))
    for (const layer of layers)
      for (const code of layer)
        assert.ok(supportedCode(code), `unsupported ${code.toString(16)}`);
  for (const k of data.keycodes.filter(
    (k) =>
      k.name.startsWith("MO(") ||
      k.name.startsWith("MJI_") ||
      k.name.startsWith("STN_"),
  ))
    assert.ok(supportedCode(k.value), k.name);
  assert.equal(supportedCode(0x5700), false);
  assert.equal(supportedCode(NaN), false);
});
test("physical and virtual positions are unique and map to the firmware matrix", () => {
  assert.equal(data.physical.length, 31);
  assert.equal(data.pairs.length, 26);
  const physical = new Set(data.physical.map((p) => p.row * 12 + p.col));
  const virtual = new Set(data.pairs.map((p) => p.logical));
  assert.equal(physical.size, 31);
  assert.equal(virtual.size, 26);
  for (const p of data.pairs) {
    assert.ok(physical.has(p.a) && physical.has(p.b));
    assert.ok(!physical.has(p.logical));
  }
  assert.equal(data.layouts.length, 18);
});
test("diffs preserve exact Tap/Hold layers and virtual coordinates", () => {
  const after = clone(data.defaults.jp);
  after[0][24] = 7;
  after[6][24] = 0xe1;
  assert.deepEqual(changes(data.defaults.jp, after), [
    { layer: 0, row: 2, col: 0, code: 7 },
    { layer: 6, row: 2, col: 0, code: 0xe1 },
  ]);
});
test("the archive offers only firmware for the Studio language, including legacy layouts", () => {
  for (const [family, name, profile, expected] of [
    ["RMK", "mejiro31-rmk.uf2", "jp", { layout: null }],
    ["RMK", "mejiro31-rmk-en.uf2", "en", { layout: null }],
    ["RMK", "mejiro31-rmk-all-up.uf2", "jp", { layout: null, variant: "All Up" }],
    ["QMK", "mejiro31_jp.uf2", "jp", { layout: null }],
    ["QMK", "mejiro31_en.uf2", "en", { layout: null }],
    ["QMK", "mejiro31_jp_eucalyn-biacco.uf2", "jp", { layout: "EUCALYN-BIACCO" }],
    ["QMK", "jeebis_mejiro31_en_qwerty.uf2", "en", { layout: "QWERTY" }],
    ["QMK", "jeebis_mejiro31_via.uf2", "jp", { layout: null, variant: "VIA" }],
  ]) {
    assert.deepEqual(archivedFirmwareFile(family, name, profile), expected);
    assert.equal(archivedFirmwareFile(family, name, profile === "jp" ? "en" : "jp"), null);
  }
  for (const name of ["unknown.uf2", "../mejiro31_jp.uf2", "mejiro31_jp.uf2.sha256"])
    assert.equal(archivedFirmwareFile("QMK", name, "jp"), null);
});

test("downloads use the newest full Vial release, never old firmware or a foreign host", () => {
  assert.equal(selectRelease([], "jp", "graphite"), null);
  const filename = "mejiro31_jp.uf2";
  const asset = {
    name: filename,
    size: 1000,
    browser_download_url: `https://github.com/JEEBIS27/Mejiro31/releases/download/vial-v1.0.0/${filename}`,
  };
  const release = { tag_name: "vial-v1.0.0", assets: [asset] };
  assert.equal(
    selectRelease([{ tag_name: "v0.4.2", assets: [] }, release], "jp", "qwerty")
      .filename,
    filename,
  );
  assert.equal(
    selectRelease(
      [{ tag_name: "vial-v2.0.0", assets: [] }, release],
      "jp",
      "qwerty",
    ),
    null,
  );
  assert.equal(
    selectRelease([{ ...release, prerelease: true }], "jp", "qwerty"),
    null,
  );
  assert.throws(() =>
    selectRelease(
      [
        {
          ...release,
          assets: [
            { ...asset, browser_download_url: "https://example.com/a.uf2" },
          ],
        },
      ],
      "jp",
      "qwerty",
    ),
  );
});

test("extra combos round-trip through separate storage without changing physical positions", () => {
  const map = clone(data.defaults.jp);
  map[4][53] = 0x29;
  map[9][50] = 0xe2;
  assert.deepEqual(storageAddress(4, 53), { layer: 12, row: 2, col: 5 });
  assert.deepEqual(storageAddress(9, 50), { layer: 13, row: 1, col: 8 });
  assert.deepEqual(storageAddress(0, 1), { layer: 0, row: 0, col: 1 });
  assert.deepEqual(decodeKeymap(encodeKeymap(map)), map);
});
test("legacy backups gain six unassigned combo slots without changing old assignments", () => {
  const old = makeBackup(
    "jp",
    { flags: 6, en: 1, jp: 0 },
    data.defaults.jp.map((l) => l.slice(0, 48)),
  );
  old.version = 1;
  const next = validateBackup(old, data);
  assert.equal(next.version, 4);
  assert.deepEqual(
    next.keymap.map((l) => l.slice(0, 48)),
    old.keymap,
  );
  assert.ok(
    next.keymap.every(
      (l) => l.length === 58 && l.slice(48).every((c) => c === 0),
    ),
  );
});

test("timing settings round-trip in backups and reject invalid hold thresholds", () => {
  const timing = { combo: 120, continuation: 45, hold: 280 };
  const backup = makeBackup(
    "jp",
    { flags: 6, en: 0, jp: 0, firstUp: true, timing },
    data.defaults.jp,
  );
  assert.deepEqual(validateBackup(backup, data).settings.timing, timing);
  backup.settings.timing.hold = 40;
  assert.throws(() => validateBackup(backup, data), /判定時間/);
  backup.settings.timing = { ...timing, combo: 1001 };
  assert.throws(() => validateBackup(backup, data), /判定時間/);
});

test("thumb combos use new storage without changing old extension addresses", () => {
  const map = clone(data.defaults.jp);
  map[0][54] = 0x29; map[6][54] = 0xe2;
  map[4][57] = 0x28;
  assert.deepEqual(storageAddress(0,54), {layer:14,row:0,col:0});
  assert.deepEqual(storageAddress(6,54), {layer:15,row:0,col:0});
  assert.deepEqual(decodeKeymap(encodeKeymap(map)), map);
  const backup = makeBackup('jp',{flags:6,en:0,jp:0},map);
  backup.version=3; backup.keymap=backup.keymap.map(layer=>layer.slice(0,54));
  const migrated=validateBackup(backup,data);
  assert.equal(migrated.version,4);
  assert.ok(migrated.keymap.every(layer=>layer.length===58 && layer.slice(54).every(code=>code===0)));
});

test("immediate sokuon is saved in backups and must be a boolean when present", () => {
  const backup = makeBackup("jp", { flags: 6, en: 0, jp: 0, immediateSokuon: true }, data.defaults.jp);
  assert.equal(validateBackup(backup, data).settings.immediateSokuon, true);
  backup.settings.immediateSokuon = 1;
  assert.throws(() => validateBackup(backup, data), /設定値/);
  delete backup.settings.immediateSokuon;
  assert.equal(validateBackup(backup, data).settings.immediateSokuon, undefined);
});

test("the optional automatic IME switch field round-trips as a boolean", () => {
  const backup = makeBackup("jp", { flags: 6, en: 0, jp: 0, autoImeSwitch: false }, data.defaults.jp);
  assert.equal(validateBackup(backup, data).settings.autoImeSwitch, false);
  backup.settings.autoImeSwitch = 0;
  assert.throws(() => validateBackup(backup, data));
  delete backup.settings.autoImeSwitch;
  assert.equal(validateBackup(backup, data).settings.autoImeSwitch, undefined);
});

test("output settings survive backup, with only named modes and supported spacings", () => {
  const backup = makeBackup("jp", { flags: 6, en: 0, jp: 0, outputMode: "jis-kana", outputGap: 10 }, data.defaults.jp);
  assert.equal(validateBackup(backup, data).settings.outputMode, "jis-kana");
  assert.equal(validateBackup(backup, data).settings.outputGap, 10);
  backup.settings.outputGap = 20;
  assert.throws(() => validateBackup(backup, data));
  backup.settings.outputGap = 5;
  backup.settings.outputMode = "kana";
  assert.throws(() => validateBackup(backup, data));
  delete backup.settings.outputMode;
  delete backup.settings.outputGap;
  assert.equal(validateBackup(backup, data).settings.outputMode, undefined);
});

test("stable firmware release tags supply the download version", () => {
  const filename = "mejiro31_en.uf2";
  const tags = ["v0.5.4", "v0.5.3", "v0.5.2"];
  const releases = tags.map((tag_name) => ({
    tag_name, prerelease: tag_name === "v0.5.4",
    assets: [{ name: filename, size: 656384,
      browser_download_url: `https://github.com/JEEBIS27/Mejiro31/releases/download/${tag_name}/${filename}` }],
  }));
  assert.equal(selectRelease(releases, "en").version, "v0.5.3");
});

test("English site presets inherit Japanese-specific actions and keep Plover access", () => {
  const english = sitePreset(data, "en");
  assert.equal(english[2][0], 1);
  assert.equal(english[3][0], 1);
  assert.equal(english[4][0], 1);
  assert.equal(english[0][29], data.defaults.en[0][29]);
  assert.equal(english[2][11], data.defaults.en[2][11]);
  assert.notEqual(data.defaults.en[2][0], 1);
  assert.deepEqual(sitePreset(data, "jp"), data.defaults.jp);
});

test("repeat settings survive Studio JSON and legacy backups use the repeat defaults on RMK", async () => {
  const { encodeProfile, decodeProfile } = await import("../site/rmk-profile.js");
  const defaults = { enabled: false, delay: 200, interval: 30 };
  const original = makeBackup("jp", { flags: 6, en: 1, jp: 0 }, data.defaults.jp);
  function roundTrip(backup) {
    const parsed = validateBackup(JSON.parse(JSON.stringify(backup)), data);
    return decodeProfile(encodeProfile(parsed, data), data);
  }
  assert.deepEqual(roundTrip(original).settings.repeat, defaults);
  for (const [delay, interval] of [[1, 1], [5000, 1000]]) {
    const repeat = { enabled: true, delay, interval };
    const backup = makeBackup("jp", { ...original.settings, repeat }, original.keymap);
    assert.deepEqual(roundTrip(backup).settings.repeat, repeat);
  }
  for (const invalid of [{ delay: 0 }, { delay: 5001 }, { interval: 0 }, { interval: 1001 }, { enabled: 1 }]) {
    const backup = clone(original);
    backup.settings.repeat = { ...defaults, ...invalid };
    assert.throws(() => roundTrip(backup), /リピート/);
  }
});

test("old profiles and all host modes round-trip independently of repeat", async () => {
  const { encodeProfile, decodeProfile } = await import("../site/rmk-profile.js");
  const profile = makeBackup("en", { flags: 2, en: 0, jp: 0 }, data.defaults.en);
  for (const hostMode of [undefined, "default", "standard", "mac"]) {
    for (const enabled of [true, false]) {
      profile.settings.hostMode = hostMode;
      profile.settings.repeat = { enabled, delay: 200, interval: 30 };
      const bytes = encodeProfile(profile, data);
      const settings = decodeProfile(bytes, data).settings;
      assert.equal(settings.hostMode ?? "default", hostMode ?? "default");
      assert.equal(settings.repeat.enabled, enabled);
      bytes[10] = 6;
      assert.throws(() => decodeProfile(bytes, data));
    }
  }
  profile.settings.hostMode = "auto";
  assert.throws(() => encodeProfile(profile, data), /設定値がこのファームウェアに対応していません/);
});

test("RMK preserves held stroke depth and existing flags in the same profile", async () => {
  const { encodeProfile, decodeProfile } = await import("../site/rmk-profile.js");
  const original = makeBackup("jp", { flags: 7, en: 1, jp: 0 }, data.defaults.jp);
  const legacy = encodeProfile(original, data);
  assert.equal(legacy[0], 7);
  for (const depth of [0, 2, 7]) {
    const backup = makeBackup("jp", { ...original.settings, strokeDelay: depth }, original.keymap);
    const image = encodeProfile(validateBackup(backup, data), data);
    assert.equal(image[0], 7 | (depth << 3));
    assert.deepEqual(image.subarray(1), legacy.subarray(1));
    const settings = decodeProfile(image, data).settings;
    assert.equal(settings.flags, 7);
    assert.equal(settings.strokeDelay ?? 0, depth);
  }
  assert.throws(() => encodeProfile({
    ...original, settings: { ...original.settings, strokeDelay: 8 },
  }, data));
});

test("RMK release symbols round-trip without changing First Up or stroke delay", async () => {
  const { encodeProfile, decodeProfile } = await import("../site/rmk-profile.js");
  for (const firstUp of [false, true]) {
    const settings = {
      flags: 7, en: 1, jp: 0, firstUp, strokeDelay: 1, strokeReleaseSymbols: 10,
      shortcutHome: "native", conversionKeys: true,
    };
    const profile = validateBackup(makeBackup("jp", settings, data.defaults.jp), data);
    const image = encodeProfile(profile, data);
    const actual = decodeProfile(image, data).settings;
    assert.equal(actual.firstUp, firstUp);
    assert.equal(actual.strokeDelay, 1);
    assert.equal(actual.strokeReleaseSymbols, 10);
    assert.equal(actual.shortcutHome, "native");
    assert.equal(actual.conversionKeys, true);
    image[3] |= 0x60; // Shortcut mode 3 is reserved.
    assert.throws(() => decodeProfile(image, data));
  }
});
