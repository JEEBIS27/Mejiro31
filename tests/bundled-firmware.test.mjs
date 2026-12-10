import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { selectBundledFirmware } from "../site/model.js";
const site = process.env.MEJIRO31_TEST_SITE
  ? pathToFileURL(resolve(process.env.MEJIRO31_TEST_SITE) + "/")
  : new URL("../site/", import.meta.url);
const root = new URL("firmware/", site);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", root)));
test("all bundled variants select real UF2 files with matching checksums", () => {
  for (const profile of ["jp", "en"])
    for (const layout of ["qwerty"]) {
      const asset = selectBundledFirmware(manifest, profile, layout);
      assert.ok(asset);
      const bytes = readFileSync(new URL(asset.filename, root));
      assert.equal(bytes.length, asset.size);
      assert.equal(
        createHash("sha256").update(bytes).digest("hex"),
        asset.sha256,
      );
      assert.equal(bytes.readUInt32LE(28), 0xe48bff56);
    }
  assert.equal(manifest.assets.length, 2);
  assert.equal(selectBundledFirmware(manifest, "jp", "graphite"), null);
  assert.equal(selectBundledFirmware(manifest, "jp", "dvorak"), null);
  assert.equal(selectBundledFirmware(manifest, "jp", "../qwerty"), null);
});
test("bundled Vial images match the keyboard, Engine and Vial pins", () => {
  if (manifest.format !== "mejiro31-firmware-v1") return;
  const pins = JSON.parse(readFileSync(new URL("../firmware/sources.json", import.meta.url)));
  for (const asset of manifest.assets) {
    const metadata = JSON.parse(readFileSync(new URL(asset.filename + ".json", root)));
    assert.equal(metadata.sha256, asset.sha256);
    assert.equal(metadata.sources.engine, pins.engine.ref);
    assert.equal(metadata.sources.keyboard_head, pins.keyboard.ref);
    assert.equal(metadata.sources.vial, pins.vial.ref);
  }
});

test("an unavailable profile has no substitute download", () => {
  for (const profile of ["jp", "en"]) {
    const incomplete = structuredClone(manifest);
    incomplete.assets = incomplete.assets.filter(a => a.filename !== `mejiro31_${profile}.uf2`);
    assert.equal(selectBundledFirmware(incomplete, profile), null);
  }
  assert.equal(selectBundledFirmware(null, "jp"), null);
});

test("invalid bundled metadata never becomes a download link", () => {
  const copy = structuredClone(manifest);
  copy.assets[0].sha256 = "invalid";
  const [, profile] = /mejiro31_(jp|en)\.uf2/.exec(copy.assets[0].filename);
  const layout = "qwerty";
  assert.throws(() => selectBundledFirmware(copy, profile, layout));
});

test("site standard Tap/Hold maps match the defaults inside each distributed UF2", () => {
  const data = JSON.parse(
    readFileSync(new URL("data.json", site)),
  );
  for (const profile of ["jp", "en"]) {
    const uf2 = readFileSync(
      new URL(`mejiro31_${profile}.uf2`, root),
    );
    const blocks = [];
    for (let offset = 0; offset < uf2.length; offset += 512)
      blocks.push({
        address: uf2.readUInt32LE(offset + 12),
        bytes: uf2.subarray(
          offset + 32,
          offset + 32 + uf2.readUInt32LE(offset + 16),
        ),
      });
    blocks.sort((a, b) => a.address - b.address);
    const start = blocks[0].address;
    const last = blocks.at(-1);
    const image = Buffer.alloc(last.address + last.bytes.length - start, 255);
    for (const block of blocks) block.bytes.copy(image, block.address - start);
    if (manifest.format === "mejiro31-firmware-v2") {
      // The firmware stores {tap, hold} together for each of the five normal layers.
      // Steno and virtual positions are generated on boot and checked via WebHID in uf2_studio.
      assert.match(manifest.revision, /^[a-f0-9]{40}$/);
      assert.equal(manifest.repository, "Mejiro31-Firmware");
      assert.ok(image.includes(Buffer.from("Mejiro31 RMK")));
      const expected = Buffer.alloc(5 * 48 * 4);
      const layers = data.defaults[profile];
      for (let l = 0; l < 5; l++) {
        for (let i = 0; i < 48; i++) {
          const offset = (l * 48 + i) * 4;
          expected.writeUInt16LE(layers[l][i], offset);
          expected.writeUInt16LE(layers[l + 6][i], offset + 2);
        }
      }
      assert.ok(image.includes(expected), profile + " firmware default bindings differ");
      continue;
    }
    const expected = Buffer.alloc(12 * 48 * 2);
    data.defaults[profile].forEach((layer, l) =>
      layer
        .slice(0, 48)
        .forEach((code, i) => expected.writeUInt16LE(code, (l * 48 + i) * 2)),
    );
    assert.ok(
      image.includes(expected),
      `${profile}: regenerate site defaults when firmware defaults change`,
    );
  }
});
