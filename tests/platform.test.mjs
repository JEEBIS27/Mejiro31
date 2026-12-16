import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { detectPlatform, legendPlatform } from "../site/platform.js";
import { keyName } from "../site/key-names.js";
import { keyChoices, searchChoices } from "../site/key-choices.js";
import { inputEventLabel } from "../site/input-test.js";
import { captureKey } from "../site/key-capture.js";

test("browser detection uses the available OS family and leaves unknown hosts unset", () => {
  for (const [nav, expected] of [
    [{ userAgentData: { platform: "Windows" }, platform: "MacIntel", userAgent: "Macintosh" }, "windows"],
    [{ userAgentData: { platform: "iOS" } }, "mac"], [{ platform: "MacIntel" }, "mac"], [{ platform: "iPad" }, "mac"],
    [{ platform: "Win32" }, "windows"], [{ platform: "Linux x86_64" }, "linux"],
    [{ platform: "Linux arm", userAgent: "Android" }, "standard"],
    [{ userAgentData: { platform: "Chrome OS" } }, "standard"],
    [{ userAgent: "Macintosh" }, "mac"], [{}, undefined],
  ]) assert.equal(detectPlatform(nav)?.legends, expected);
  assert.equal(detectPlatform({}), null);
  assert.equal(detectPlatform({ platform: "Win32" }).mode, "standard");
  assert.equal(detectPlatform({ platform: "iPhone" }).mode, "mac");
});

test("explicit host choice and the RMK build default override local OS hints", () => {
  const mac = detectPlatform({ platform: "MacIntel" });
  const linux = detectPlatform({ platform: "Linux" });
  const rmk = { hostModeSupported: true, defaultMac: false };
  assert.equal(legendPlatform("default", rmk, mac), "standard");
  assert.equal(legendPlatform("mac", rmk, linux), "mac");
  assert.equal(legendPlatform("standard", rmk, linux), "linux");
  assert.equal(legendPlatform("default", { ...rmk, defaultMac: true }, linux), "mac");
  assert.equal(legendPlatform("default", {}, mac), "mac");
  assert.equal(legendPlatform(undefined, null, null), "standard");
});

test("Key legends and input logs use the selected OS conventions", () => {
  const data = JSON.parse(readFileSync(new URL("../site/data.json", import.meta.url)));
  const choices = keyChoices(data, String, { platform: "mac" });
  const shortcut = captureKey({ key: "z", metaKey: true }, { mac: true });
  assert.equal(shortcut, 0x011d);
  assert.ok(searchChoices(choices, "Control Z").some(c => c.value === shortcut));
  assert.equal(keyName(shortcut, "LCTL(KC_Z)", "mac").label, "⌃ Left Control + Z");
  assert.equal(keyName(0xe7, "", "mac").label, "⌘ Right Command");
  assert.equal(keyName(0x0500, "", "mac").label, "⌃ Left Control + ⌥ Left Option");
  assert.equal(keyName(0xe3, "", "linux").label, "Left Super");
  assert.equal(keyName(0xe3, "", "windows").label, "Left Win / Command");
  assert.equal(inputEventLabel({ key: "z", metaKey: true }, "mac"), "⌘ Command + z");
  assert.equal(inputEventLabel({ key: "Control", ctrlKey: true }, "mac"), "⌃ Control");
});
