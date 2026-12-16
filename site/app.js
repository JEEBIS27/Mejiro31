import { replaceButtons } from "./button-motion.js?v=20261127-ime-motion";
import { modifierOrder, modifierOrders } from "./shortcuts.js?v=20261126-prism";
import { detectPlatform, legendPlatform } from "./platform.js?v=20261126-prism";
import { english, t } from "./locale.js?v=20261217-rmk-release";
import { reverseLookup } from "./reverse.js?v=20261126-lexical";
import { hasKanji, lookupSpelling, lookupVerbReading } from "./lexical-lookup.js?v=20261127-verb-reading";
import { grammarSpans } from "./grammar.js?v=20261126-lexical";
import { captureKey, isModifierEvent } from "./key-capture.js";
import {
  dictionaryReading,
  findDictionaryAssignments,
  saveDictionaryAssignment,
  ruleNames,
  searchDictionary,
} from "./dictionary.js?v=20261203-dictionary-assignments";
import { createKeyIcon } from "./key-icons.js?v=20261127-layout-icon";
import { downloadKeymapPNG } from "./keymap-image.js?v=20261127-layout-icon";
import { keyDescription, keyName, macKeySymbol, stenoKeyLegend } from "./key-names.js?v=20261210-studio-sync";
import { setIcon } from "./ui.js?v=20261217-rmk-release";
import {
  keyChoices,
  searchChoices,
} from "./key-choices.js?v=20261210-studio-sync";
import {
  clone,
  DEFAULT_TIMING,
  DEFAULT_REPEAT,
  RMK_LAYOUT_COUNT,
  validateRepeat,
  validateTiming,
  makeBackup,
  validateBackup,
  changes,
  sitePreset,
  selectBundledFirmware,
  supportedCode,
  rmkAssignableCode,
} from "./model.js?v=20261217-rmk-release";
import { connectKeyboard } from "./hid.js?v=20261217-rmk-release";
import { ruleId, validRuleKey } from "./rules.js?v=20261203-dictionary-assignments";
import {
  boardKeys,
  labelFontSize,
  BOARD_WIDTH,
  BOARD_HEIGHT,
} from "./board-layout.js?v=20261031-cap96";
const $ = (id) => document.getElementById(id);
const data = await fetch("./data.json?v=20261127-key-legends")
  .then((r) => {
    if (!r.ok) throw Error(t("設定データを読み込めません。"));
    return r.json();
  })
  .catch((error) => {
    $("status").textContent = error.message;
    throw error;
  });
const presets = { jp: sitePreset(data, "jp"), en: sitePreset(data, "en") };
const detectedOS = detectPlatform(navigator);
const initialProfile = english ? "en" : "jp";
const state = {
  profile: initialProfile,
  settings: {
    flags: english ? 2 : 6,
    en: 0,
    jp: 0,
    firstUp: true,
    strokeDelay: 0,
    immediateSokuon: false,
    autoImeSwitch: true,
    conversionKeys: false,
    outputMode: "romaji",
    outputGap: 0,
    timing: { ...DEFAULT_TIMING },
  },
  rules: [],
  keymap: clone(presets[initialProfile]),
  baseline: null,
  layer: 0,
  selected: 1,
  client: null,
  busy: false,
  saving: false,
  unlocked: false,
  autoSave: false,
  firmwareManifest: null,
  unlockController: null,
  modified: false,
};
const nameToCode = new Map(data.keycodes.map((k) => [k.name, k.value]));
const codeToName = new Map();
for (const { name, value } of data.keycodes)
  if (!codeToName.has(value)) codeToName.set(value, name);
// Prefer concise, familiar names over the long QMK enum aliases.
for (const name of [
  "KC_NO",
  "KC_TRNS",
  "KC_ENT",
  "KC_ESC",
  "KC_BSPC",
  "KC_TAB",
  "KC_SPC",
  "KC_MINS",
  "KC_EQL",
  "KC_LBRC",
  "KC_RBRC",
  "KC_BSLS",
  "KC_SCLN",
  "KC_QUOT",
  "KC_GRV",
  "KC_COMM",
  "KC_DOT",
  "KC_SLSH",
  "KC_LCTL",
  "KC_LSFT",
  "KC_LALT",
  "KC_LGUI",
  "KC_RCTL",
  "KC_RSFT",
  "KC_RALT",
  "KC_RGUI",
  "KC_LNG1",
  "KC_LNG2",
  "KC_DEL",
  "KC_NUBS",
  "KC_NUHS",
])
  if (nameToCode.has(name)) codeToName.set(nameToCode.get(name), name);
const layerLabels = [
  "Keyboard",
  "⇧ Keyboard",
  "Number",
  "⇧ Number",
  "Function",
  "Steno",
];
let statusTimer;
function status(message, type = "") {
  clearTimeout(statusTimer);
  $("status").textContent = message;
  $("status").className = `status ${type}`;
  if (message)
    statusTimer = setTimeout(() => {
      $("status").textContent = "";
      $("status").className = "status";
    }, 5000);
}
function codeName(code) {
  return (
    codeToName.get(code) ||
    `0x${code.toString(16).padStart(4, "0").toUpperCase()}`
  );
}
function activePlatform() {
  return state.client?.rmk
    ? legendPlatform(state.settings.hostMode, state.client, detectedOS)
    : detectedOS?.legends;
}
function displayKeyName(code, fallback = codeName(code)) {
  return keyName(code, fallback, activePlatform());
}
function shortName(code) {
  const keyPlatform = activePlatform();
  const appleSymbol = macKeySymbol(code, keyPlatform);
  if (appleSymbol) return appleSymbol;
  const compactLabels = {
    45: "-",
    46: "=",
    47: "[",
    48: "]",
    49: "\\",
    50: "#",
    51: ";",
    52: "'",
    53: "`",
    54: ",",
    55: ".",
    56: "/",
    57: "Caps",
    75: "Pg↑",
    78: "Pg↓",
  };
  const shifted = {
    30: "!",
    31: "@",
    32: "#",
    33: "$",
    34: "%",
    35: "^",
    36: "&",
    37: "*",
    38: "(",
    39: ")",
    45: "_",
    46: "+",
    47: "{",
    48: "}",
    49: "|",
    51: ":",
    52: '"',
    53: "~",
    54: "<",
    55: ">",
    56: "?",
  };
  if (compactLabels[code]) return compactLabels[code];
  if ((code & 0xff00) === 0x0200 && shifted[code & 0xff])
    return shifted[code & 0xff];
  if (code >= 0x5220 && code <= 0x5225) return ["ABC", "⇧ABC", "123", "⇧123", "Fn", "ST"][code - 0x5220];
  if (code >= 89 && code <= 98) return String(code === 98 ? 0 : code - 88);
  const name = codeName(code);
  const stenoLegend = stenoKeyLegend(name);
  if (stenoLegend) return stenoLegend;
  const specials = {
    KC_NO: "—",
    KC_TRNS: "▽",
    KC_ENT: "Enter",
    KC_SPC: "Space",
    KC_BSPC: "BS",
    KC_DEL: "Del",
    KC_ESC: "Esc",
    KC_TAB: "Tab",
    KC_LEFT: "←",
    KC_RIGHT: "→",
    KC_UP: "↑",
    KC_DOWN: "↓",
    KC_LSFT: "⇧",
    KC_RSFT: "⇧",
    KC_LCTL: "Ctrl",
    KC_LALT: "Alt",
    KC_LGUI: keyPlatform === "linux" ? "Super" : "Win",
    KC_RCTL: "Ctrl",
    KC_RALT: "Alt",
    KC_RGUI: keyPlatform === "linux" ? "Super" : "Win",
    KC_LNG1: "かな",
    KC_LNG2: "英数",
    MJI_MODE: "⇄",
    MJI_JIS: "⇄",
    MJI_MEJIRO: "⇄",
    MJI_STICKY: "⇧",
    MJI_00: "00",
    MJI_000: "000",
  };
  return specials[name] || displayKeyName(code, name).label;
}
function parseCode(text, hold = false) {
  text = text.trim().toUpperCase();
  const modified =
    /^(LCTL|LSFT|LALT|LGUI|RCTL|RSFT|RALT|RGUI)\((KC_[A-Z0-9_]+)\)$/.exec(text);
  const modBits = {
    LCTL: 1,
    LSFT: 2,
    LALT: 4,
    LGUI: 8,
    RCTL: 17,
    RSFT: 18,
    RALT: 20,
    RGUI: 24,
  };
  const base = modified ? nameToCode.get(modified[2]) : undefined;
  const composed =
    base !== undefined && base <= 255
      ? (modBits[modified[1]] << 8) | base
      : undefined;
  const code =
    composed ??
    nameToCode.get(text) ??
    (/^[LR](CTL|SFT|ALT|GUI)$/.test(text)
      ? nameToCode.get(`KC_${text}`)
      : undefined) ??
    (/^0X[0-9A-F]{1,4}$/.test(text) ? Number(text) : NaN);
  if (state.client?.rmk && supportedCode(code) && !rmkAssignableCode(code))
    throw Error(t("RMKで出力できないメディアキーまたはシステムキーが含まれています。"));
  if (!supportedCode(code))
    throw Error(
      `「${text}」はMejiro31で対応していないキーです。候補から選んでください。`,
    );
  if (hold && (code === 0x7e06 || code === 0x52a2))
    throw Error("Sticky ShiftはTap欄に割り当ててください。");
  if (
    code >= 0x74c0 &&
    code <= 0x74e9 &&
    (state.layer !== 5 || data.pairs.some((p) => p.logical === state.selected))
  )
    throw Error("速記キーはStenoレイヤーの物理キーに割り当ててください。");
  if (hold && code >= 0x74c0 && code <= 0x74e9)
    throw Error("速記キーはTap欄に割り当ててください。");
  return code;
}
function pairLabel(p) {
  return [p.a, p.b]
    .map((i) => `${Math.floor(i / 12) + 1}-${(i % 12) + 1}`)
    .join(" + ");
}
const englishLayouts = new Set([
  "qwerty", "graphite", "colemak", "colemak_dh", "dvorak", "workman",
  "handsdown_neu", "sturdy", "engram", "gallium", "canary", "boo",
]);
function fillLayouts(id) {
  $(id).replaceChildren(
    ...data.layouts.flatMap((p, i) => {
      if (english && id === "english-layout" && !englishLayouts.has(p.id)) return [];
      const o = document.createElement("option");
      o.value = i;
      o.textContent = p.label;
      return o;
    }),
  );
}
for (const id of ["english-layout", "japanese-layout"]) fillLayouts(id);
$("layers").replaceChildren(
  ...layerLabels.map((name, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "layer-tab";
    b.setAttribute("role", "tab");
    b.id = `layer-tab-${i}`;
    b.setAttribute("aria-controls", "board");
    b.textContent = name;
    b.onclick = () => {
      state.layer = i;
      render();
    };
    b.onkeydown = (event) => {
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        state.layer =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? 5
              : (i + (event.key === "ArrowLeft" ? 5 : 1)) % 6;
        render();
        $(`layer-tab-${state.layer}`).focus();
      }
    };
    return b;
  }),
);
function confirmAction(message, title = "編集中の設定があります", action = "続ける") {
  return new Promise((resolve) => {
    const dialog = $("confirm-dialog");
    $("confirm-title").textContent = title;
    $("confirm-message").textContent = message;
    dialog.querySelector('[value="continue"]').textContent = action;
    dialog.returnValue = "";
    dialog.addEventListener(
      "close",
      () => resolve(dialog.returnValue === "continue"),
      { once: true },
    );
    dialog.showModal();
  });
}
try {
  state.autoSave = localStorage.getItem("mejiro31-auto-save") === "true";
} catch {}
let autoSaveTimer;
let saveConfirmationTimer;
function queueAutoSave() {
  clearTimeout(autoSaveTimer);
  if (
    state.autoSave &&
    state.client &&
    state.unlocked &&
    !state.busy &&
    isDirty()
  )
    autoSaveTimer = setTimeout(() => saveChanges(), 500);
}
$("auto-save").onchange = (event) => {
  state.autoSave = event.target.checked;
  try {
    localStorage.setItem("mejiro31-auto-save", String(state.autoSave));
  } catch {}
  render();
  queueAutoSave();
  if (state.autoSave && state.client && !state.unlocked)
    status(t("オートセーブを開始するには本体のロックを解除してください。"));
};
function touch() {
  if (!state.baseline) state.modified = true;
  render();
  queueAutoSave();
}
function isDirty() {
  return (
    state.modified ||
    (state.baseline &&
      (changes(state.baseline.keymap, state.keymap).length ||
        ["combo", "continuation", "hold"].some(
          (key) =>
            (state.baseline.settings.timing || DEFAULT_TIMING)[key] !==
            (state.settings.timing || DEFAULT_TIMING)[key],
        ) ||
        (state.baseline.settings.hostMode ?? "default") !== (state.settings.hostMode ?? "default") ||
        Object.keys(DEFAULT_REPEAT).some(key =>
          (state.baseline.settings.repeat ?? DEFAULT_REPEAT)[key] !== (state.settings.repeat ?? DEFAULT_REPEAT)[key],
        ) ||
        (state.baseline.settings.outputMode ?? "romaji") !==
          (state.settings.outputMode ?? "romaji") ||
        (state.baseline.settings.outputGap ?? 0) !== (state.settings.outputGap ?? 0) ||
        !!state.baseline.settings.conversionKeys !== !!state.settings.conversionKeys ||
        (state.baseline.settings.autoImeSwitch ?? true) !==
          (state.settings.autoImeSwitch ?? true) ||
        (state.baseline.settings.immediateSokuon ?? false) !==
          (state.settings.immediateSokuon ?? false) ||
        (state.baseline.settings.shortcutHome ?? "auto") !==
          (state.settings.shortcutHome ?? "auto") ||
        (state.baseline.settings.modifierOrder ?? 0) !== (state.settings.modifierOrder ?? 0) ||
        JSON.stringify(state.baseline.rules) !== JSON.stringify(state.rules) ||
        (state.baseline.settings.strokeDelay ?? 0) !== (state.settings.strokeDelay ?? 0) ||
        (state.baseline.settings.strokeReleaseSymbols ?? 0) !== (state.settings.strokeReleaseSymbols ?? 0) ||
        ["flags", "en", "jp", "firstUp"].some(
          (key) => state.baseline.settings[key] !== state.settings[key],
        )))
  );
}
function keyChanged(map, reference, layer, pos) {
  return [layer, layer + 6].some((l) => map[l][pos] !== reference[l][pos]);
}
$("board").parentElement.onclick = (event) => {
  if (event.target.closest(".key")) return;
  state.selected = null;
  if (document.activeElement?.matches(".key")) document.activeElement.blur();
  render();
};
$("reset-settings").onclick = async () => {
  if (
    !(await confirmAction(
      t("キーマップ・入力設定・メジロ式の辞書を標準設定に戻します。よろしいですか？"),
    ))
  )
    return;
  state.keymap = clone(presets[state.profile]);
  state.settings = {
    flags: state.profile === "en" ? 2 : 6,
    en: 0,
    jp: 0,
    firstUp: true,
    strokeDelay: 0,
    immediateSokuon: false,
    autoImeSwitch: true,
    conversionKeys: false,
    outputMode: "romaji",
    outputGap: 0,
    timing: { ...DEFAULT_TIMING },
  };
  state.rules = [];
  if (state.client && !state.client.timingSupported)
    delete state.settings.timing;
  touch();
};
let reverseRuleSnapshot = null;
let reverseSearchId = 0;
const reverseLabels = ["基本入力", "助詞", "動詞", "一般略語", "ユーザー略語", "マイナー母音・例外かな"];
function showReverseGroup(title, candidates) {
  const section = document.createElement("section");
  section.className = "reverse-group";
  const heading = document.createElement("h3");
  heading.textContent = title;
  section.append(heading);
  if (!candidates.length) {
    const empty = document.createElement("p");
    empty.className = "fine";
    empty.textContent = "候補がありません。";
    section.append(empty);
    return section;
  }
  const display = (candidate) => {
    const row = document.createElement("div");
    row.className = "reverse-candidate";
    const stroke = document.createElement("code");
    stroke.textContent = candidate.strokes;
    const types = document.createElement("small");
    types.className = "fine";
    types.textContent = [
      candidate.reading,
      candidate.verb_class ? "動詞" : candidate.segments.map(([, , kind]) => reverseLabels[kind]).join(" / "),
    ].filter(Boolean).join(" · ");
    row.append(stroke, types);
    return row;
  };
  section.append(display(candidates[0]));
  if (candidates.length > 1) {
    const more = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = `ほかの候補（${candidates.length - 1}件）`;
    more.append(summary, ...candidates.slice(1).map(display));
    section.append(more);
  }
  return section;
}
$("reverse-form").onsubmit = async (event) => {
  event.preventDefault();
  const query = $("reverse-query").value.trim().normalize("NFKC");
  const searchId = ++reverseSearchId;
  const rules = state.rules;
  const current = () => searchId === reverseSearchId && JSON.stringify(rules) === JSON.stringify(state.rules);
  const status = $("reverse-status");
  const results = $("reverse-results");
  results.replaceChildren();
  const spelling = hasKanji(query);
  if (!query || [...query].length > 32 || (!spelling && !/^[\u3041-\u3096ー・、。？]+$/u.test(query))) {
    status.textContent = "ひらがなの読み、または漢字の語を32文字以内で入力してください。";
    return;
  }
  status.textContent = "逆引き中…";
  reverseRuleSnapshot = JSON.stringify(rules);
  try {
    if (spelling) {
      const candidates = await lookupSpelling(query, rules);
      if (!current()) return;
      reverseRuleSnapshot = JSON.stringify(rules);
      status.textContent = candidates.length
        ? `${query}の表記に対応する候補です。`
        : "この表記に対応する一般略語や動詞のストロークがありません。";
      results.replaceChildren(showReverseGroup("表記が一致する候補", candidates));
      return;
    }
    const started = performance.now();
    const useGrammar = $("reverse-grammar").value === "on";
    let grammar = [];
    let grammarUnavailable = false;
    let grammarFailure = "";
    if (useGrammar) {
      status.textContent = "構文解析中…";
      try {
        grammar = await grammarSpans(query);
      } catch (error) {
        grammarUnavailable = true;
        grammarFailure = error.message;
      }
    }
    if (!current()) return;
    const grammarMs = performance.now() - started;
    status.textContent = "ストロークを探索中…";
    await new Promise((resolve) => setTimeout(resolve, 0));
    const found = await reverseLookup(query, grammar, rules);
    if (!current()) return;
    const engineMs = performance.now() - started - grammarMs;
    reverseRuleSnapshot = JSON.stringify(state.rules);
    const note = found.all.length || found.basic_and_particle.length
      ? grammarUnavailable
        ? `${grammarFailure} シンプルな順序で表示します。`
        : found.truncated
          ? "探索上限に達したため、一部の候補を表示します。"
          : "編集した辞書の内容を反映した結果です。"
      : "基本入力と助詞では表せないため、候補がありません。";
    const parseTime = useGrammar ? `解析 ${(grammarMs / 1000).toFixed(2)} 秒・` : "解析なし・";
    status.textContent = `${note} ${parseTime}探索 ${(engineMs / 1000).toFixed(2)} 秒`;
    results.replaceChildren(
      showReverseGroup(useGrammar && !grammarUnavailable ? "文法を考慮した候補" : "ストローク数順の候補", found.all),
      showReverseGroup("基本入力と助詞のみ", found.basic_and_particle),
    );
  } catch (error) {
    if (!current()) return;
    status.textContent = `逆引きに失敗しました: ${error.message}`;
  }
};
let editingRule = null;
let dictionary = [];
let dictionaryError = "";
let dictionaryReady = false;
let dictionaryLimit = 100;
function editRule(rule) {
  editingRule = state.rules.some((entry) => ruleId(entry) === ruleId(rule))
    ? ruleId(rule)
    : null;
  $("rule-kind").value = rule.kind;
  try {
    localStorage.setItem("mejiro31-rule-kind", String(rule.kind));
  } catch {}
  $("rule-key").value = rule.key;
  $("rule-value").value = rule.value;
  $("rule-row").value = rule.row;
  $("rule-context").value = rule.context;
  $("rule-form-title").textContent = "割り当てを編集";
  $("rule-cancel").hidden = false;
  updateRuleFields();
  $("rule-value").focus();
}
let spellingSearch = null;
let readingSearch = null;
function dictionaryAction(rule, label, action, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button";
  button.textContent = label;
  button.disabled = state.busy;
  button.dataset.motionKey = ruleId(rule) + ":" + action;
  button.onclick = handler;
  return button;
}
function builtInRule(rule) {
  return dictionary.find(entry => ruleId(entry) === ruleId(rule));
}
function displayRuleValue(rule) {
  return rule ? dictionaryReading(rule) || "（空文字）" : "（出力なし）";
}
async function disableDictionaryRule(rule) {
  const label = `${rule.key || "（空）"} の「${displayRuleValue(rule)}」`;
  if (!(await confirmAction(
    `${label}の内蔵の割り当てを無効にします。別の入力規則が適用される場合があります。`,
    "内蔵の割り当てを無効にしますか？",
    "この割り当てを使わない",
  ))) return;
  try {
    state.rules = saveDictionaryAssignment(state.rules, {
      kind: rule.kind, key: rule.key, value: "", row: "", context: 0, hidden: true,
    });
    if (editingRule === ruleId(rule)) clearRuleForm();
    touch();
    $("dictionary-search").focus();
  } catch (error) {
    status(error.message, "error");
  }
}
function removeRule(rule, focusId) {
  state.rules = state.rules.filter(entry => ruleId(entry) !== ruleId(rule));
  if (editingRule === ruleId(rule)) clearRuleForm();
  touch();
  $(focusId).focus();
}
function dictionaryResult({ title, description, rule }) {
  const row = document.createElement("div");
  row.className = "rule-item dictionary-result";
  const label = document.createElement("strong");
  label.textContent = title;
  const value = document.createElement("span");
  value.textContent = description;
  row.append(label, value);
  if (rule?.hidden) {
    row.append(dictionaryAction(rule, builtInRule(rule) ? "内蔵の割り当てに戻す" : "無効化を取り消す", "restore", () => removeRule(rule, "dictionary-search")));
  } else if (rule) {
    row.append(dictionaryAction(rule, "出力を変更", "edit", () => editRule(rule)));
    if (!rule.custom)
      row.append(dictionaryAction(rule, "この割り当てを使わない", "disable", () => disableDictionaryRule(rule)));
  }
  return row;
}
function showDictionary(entries, error = dictionaryError) {
  $("dictionary-count").textContent = error ||
    `${entries.length} 件（${Math.min(dictionaryLimit, entries.length)} 件表示）`;
  replaceButtons($("dictionary-results"), entries.slice(0, dictionaryLimit).map(dictionaryResult));
  $("dictionary-more").hidden = entries.length <= dictionaryLimit;
}
function renderDictionary() {
  const query = $("dictionary-search").value.trim().normalize("NFKC");
  const kind = $("dictionary-kind").value;
  if (!query) {
    spellingSearch = null;
    readingSearch = null;
    replaceButtons($("dictionary-results"), []);
    $("dictionary-count").textContent = "";
    $("dictionary-more").hidden = true;
    return;
  }
  if (!ruleNames.includes(query) && kind !== "0" && hasKanji(query) && /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々ー]+$/u.test(query)) {
    readingSearch = null;
    const rules = state.rules;
    const key = JSON.stringify([query, rules]);
    if (spellingSearch?.key !== key) {
      const search = { key };
      spellingSearch = search;
      setTimeout(async () => {
        if (spellingSearch !== search) return;
        try {
          search.candidates = [...query].length <= 32 ? await lookupSpelling(query, rules) : [];
        } catch (error) {
          search.error = error.message;
          search.candidates = [];
        }
        if (spellingSearch === search) renderDictionary();
      }, 180);
    }
    if (!spellingSearch.candidates) {
      showDictionary([], "表記を照合中…");
      return;
    }
    const candidates = spellingSearch.candidates;
    const literalEntries = kind === ""
      ? searchDictionary(dictionary, rules, query, "0").map(editableDictionaryResult) : [];
    // The actual stroke can be a generated verb or a combination of rules.
    const editable = searchDictionary(dictionary, rules);
    const entries = candidates.flatMap((candidate) => {
      const [left, right] = candidate.strokes.split("-");
      const ids = candidate.verb_class ? [[4, candidate.strokes.replace(/\*$/, "")]] : [
        [1, candidate.strokes], [2, left], [3, right?.replace(/\*$/, "")],
      ];
      const related = editable.filter((rule) =>
        !rule.hidden && ids.some(([type, code]) => rule.kind === type && rule.key === code) &&
        dictionaryReading(rule) === candidate.reading);
      const rule = related.find((item) => kind === "" || item.kind === Number(kind));
      if (kind !== "" && Number(kind) !== (candidate.verb_class ? 4 : -1) && !rule) return [];
      return [{
        title: `${candidate.verb_class ? "動詞" : "一般略語"} · ${candidate.strokes}`,
        description: `${query}（${candidate.reading}）`,
        rule,
      }];
    });
    showDictionary([...entries, ...literalEntries], spellingSearch.error ?? "");
    return;
  }
  spellingSearch = null;
  const entries = searchDictionary(dictionary, state.rules, query, kind);
  if ((kind === "" || kind === "4") && /^[\u3041-\u3096ー]{1,32}$/u.test(query)) {
    const rules = state.rules;
    const key = JSON.stringify([query, rules]);
    if (readingSearch?.key !== key) {
      const search = { key };
      readingSearch = search;
      setTimeout(async () => {
        if (readingSearch !== search) return;
        try {
          search.candidates = await lookupVerbReading(query, rules);
        } catch {
          // Local dictionary entries are still available if the engine cannot load.
          search.candidates = [];
        }
        if (readingSearch === search) renderDictionary();
      }, 180);
    }
    if (readingSearch.candidates?.length) {
      const exact = new Map(entries.filter(rule => rule.kind === 4 && !rule.hidden &&
        dictionaryReading(rule) === query).map(rule => [rule.key, rule]));
      const matched = new Set();
      const results = readingSearch.candidates.map(candidate => {
        const rule = exact.get(candidate.strokes.replace(/\*$/, ""));
        if (rule) matched.add(rule.key);
        return { title: `動詞 · ${candidate.strokes}`, description: query, rule };
      });
      showDictionary([...results, ...entries.filter(rule =>
        rule.kind !== 4 || !matched.has(rule.key)).map(editableDictionaryResult)]);
      return;
    }
    showDictionary(entries.map(editableDictionaryResult), !readingSearch.candidates ? "動詞を照合中…" : dictionaryError);
    return;
  }
  readingSearch = null;
  showDictionary(entries.map(editableDictionaryResult));
}
function editableDictionaryResult(rule) {
  return {
    rule,
    title: `${ruleNames[rule.kind]} · ${rule.key || "（空）"}`,
    description: `${rule.hidden ? "無効" : dictionaryReading(rule) || "（空文字）"}${rule.row ? ` · ${rule.row}行` : ""} · ${rule.custom ? "自分の登録" : "内蔵辞書"}`,
  };
}
function updateDictionarySearch(event) {
  if (event.isComposing) return;
  dictionaryLimit = 100;
  renderDictionary();
}
for (const id of ["dictionary-search", "dictionary-kind"])
  $(id).addEventListener("input", updateDictionarySearch);
$("dictionary-search").addEventListener("compositionend", updateDictionarySearch);
$("dictionary-more").onclick = () => {
  dictionaryLimit += 100;
  renderDictionary();
};
fetch("./dictionary.json?v=20261203-dictionary-assignments")
  .then((response) => {
    if (!response.ok) throw Error("辞書の読み込みに失敗しました。");
    return response.json();
  })
  .then((data) => {
    dictionary = data.entries;
    dictionaryReady = true;
    renderRules();
  })
  .catch((error) => {
    dictionaryError = error.message;
    renderRules();
  });
function renderRules() {
  if (reverseRuleSnapshot !== null && reverseRuleSnapshot !== JSON.stringify(state.rules)) {
    reverseRuleSnapshot = null;
    $("reverse-results").replaceChildren();
    $("reverse-status").textContent = "辞書設定が変わりました。再検索してください。";
  }
  renderDictionary();
  renderRuleConflict();
  const list = $("rule-list");
  const rows = [];
  if (!state.rules.length) {
    const empty = document.createElement("p");
    empty.className = "fine";
    empty.textContent = "登録した辞書項目はありません。";
    rows.push(empty);
  }
  for (const rule of state.rules) {
    const item = document.createElement("div");
    item.className = "rule-item";
    const title = document.createElement("strong");
    title.textContent = `${ruleNames[rule.kind]} · ${rule.key || "（空）"}`;
    const value = document.createElement("span");
    const original = builtInRule(rule);
    value.textContent = rule.hidden
      ? `${original ? displayRuleValue(original) + " · " : ""}無効`
      : displayRuleValue(rule);
    item.append(title, value);
    if (!rule.hidden)
      item.append(dictionaryAction(rule, "出力を変更", "edit", () => editRule(rule)));
    item.append(dictionaryAction(rule, original ? "内蔵の割り当てに戻す" : rule.hidden ? "無効化を取り消す" : "削除",
      "remove", () => removeRule(rule, "rule-key")));
    rows.push(item);
  }
  replaceButtons(list, rows);
}
function showDependentSettings(id, visible, control) {
  const panel = $(id);
  if (!visible && panel.contains(document.activeElement)) $(control).focus();
  panel.inert = !visible;
}
function updateRuleFields() {
  const kind = Number($("rule-kind").value);
  // Built-in examples match Mejiro Engine's USERS/ABSTRACT/VERB rule formats.
  const examples = [
    { key: "STK-", value: "こんにちは" },
    { key: "K-KAU", value: "ここ" },
    { key: "K", value: "この" },
    { key: "KAU", value: "こと" },
    { key: "A-", value: "あ", row: "ge" },
  ];
  const example = examples[kind];
  $("rule-key").placeholder = `例：${example.key}`;
  $("rule-value").placeholder = `例：${example.value}`;
  $("rule-row").placeholder = `例：${example.row || "r"}`;
  showDependentSettings("rule-row-options", kind === 4, "rule-kind");
  showDependentSettings("rule-context-options", kind === 1, "rule-kind");
  $("rule-key").required = kind !== 2;
  renderRuleConflict();
}
function readRuleForm() {
  const kind = Number($("rule-kind").value);
  return {
    kind,
    key: $("rule-key").value.trim(),
    value: $("rule-value").value,
    row: kind === 4 ? $("rule-row").value.trim() : "",
    context: kind === 1 ? Number($("rule-context").value) : 0,
    hidden: false,
  };
}
function renderRuleConflict() {
  const rule = readRuleForm();
  const { key, kind } = rule;
  const entered = validRuleKey(kind, key);
  $("rule-conflict").hidden = !entered;
  const submit = $("rule-submit");
  if (!entered) {
    submit.textContent = "新しい割り当てを追加";
    return;
  }
  const { builtin, override, other } = findDictionaryAssignments(dictionary, state.rules, kind, key);
  const current = override ?? builtin;
  const chord = key || "空のストローク";
  $("rule-current").textContent = current
    ? current.hidden
      ? `${chord}の割り当ては無効です${builtin ? `（内蔵辞書は「${displayRuleValue(builtin)}」）` : ""}。`
      : `${chord}は${override ? "登録済み" : "内蔵辞書"}の「${displayRuleValue(current)}」に割り当てられています。`
    : dictionaryReady
      ? `この種類では ${chord} は辞書に登録されていません。`
      : dictionaryError ? "内蔵辞書の割り当てを確認できません。" : "内蔵辞書を照合中…";
  const moved = editingRule && editingRule !== ruleId(rule)
    ? state.rules.find(entry => ruleId(entry) === editingRule) : null;
  const change = [];
  if (current && (rule.value || [2, 3].includes(kind))) {
    change.push(`${current.hidden ? "無効" : displayRuleValue(current)} → ${displayRuleValue(rule)}`);
  }
  if (moved) change.push(`変更元の ${ruleNames[moved.kind]} ${moved.key || "（空）"} の登録は削除されます。`);
  $("rule-change").hidden = !change.length;
  $("rule-change").textContent = change.join(" ");
  $("rule-other").hidden = !other.length;
  $("rule-other").textContent = other.length
    ? `同じストロークの別の種類 · ${other.map(entry =>
      `${ruleNames[entry.kind]}「${entry.hidden ? "無効" : displayRuleValue(entry)}」`).join("、")}`
    : "";
  const label = override || moved ? "登録を更新" : builtin ? "この割り当てを上書き"
    : dictionaryReady ? "新しい割り当てを追加" : "割り当てを登録";
  if (submit.textContent.trim() !== label) submit.textContent = label;
}

function clearRuleForm() {
  editingRule = null;
  const kind = $("rule-kind").value;
  $("rule-form").reset();
  $("rule-kind").value = kind;
  $("rule-form-title").textContent = "新しい割り当てを追加";
  $("rule-cancel").hidden = true;
  updateRuleFields();
}
const ruleKindStorageKey = "mejiro31-rule-kind";
try {
  const saved = localStorage.getItem(ruleKindStorageKey);
  if (["0", "1", "2", "3", "4"].includes(saved)) $("rule-kind").value = saved;
} catch {}
$("rule-kind").onchange = () => {
  try {
    localStorage.setItem(ruleKindStorageKey, $("rule-kind").value);
  } catch {}
  updateRuleFields();
};
for (const id of ["rule-key", "rule-value", "rule-row"]) {
  $(id).addEventListener("input", event => { if (!event.isComposing) renderRuleConflict(); });
  $(id).addEventListener("compositionend", renderRuleConflict);
}
$("rule-cancel").onclick = () => {
  clearRuleForm();
  $("rule-key").focus();
};
$("rule-form").onsubmit = (event) => {
  event.preventDefault();
  try {
    state.rules = saveDictionaryAssignment(state.rules, readRuleForm(), editingRule);
    clearRuleForm();
    touch();
  } catch (error) {
    status(error.message, "error");
  }
};
updateRuleFields();
function updateTimingAppearance(name) {
  const field = $("timing-" + name);
  const changed = Number(field.value) !== DEFAULT_TIMING[name];
  field.classList.toggle("customized", changed);
  $("timing-" + name + "-default").hidden = !changed;
}
const modifierNames = ["Control", "Shift", t("Alt／Option"), t("GUI／Command")];
const modifierFields = modifierNames.map((_, i) => $(`modifier-${i}`));
for (const field of modifierFields) {
  field.replaceChildren(...modifierNames.map((name, i) => new Option(name, i)));
}
function effectiveModifiers() {
  if (state.client?.rmk) return modifierOrder(state.settings.modifierOrder ?? 0, activePlatform() === "mac");
  return modifierOrder(state.settings.modifierOrder ?? 0, state.client?.appleHost ?? (detectedOS?.legends === "mac"));
}
function outputKey(code) {
  const order = effectiveModifiers();
  if (code >= 224 && code <= 231) return 224 + ((code - 224) & 4) + order[(code - 224) & 3];
  if (code > 255 && code < 0x2000) {
    const bits = (code >> 8) & 15;
    let mapped = 0;
    for (let i = 0; i < 4; i++) if (bits & (1 << i)) mapped |= 1 << order[i];
    return (code & 0x10ff) | (mapped << 8);
  }
  return code;
}
function outputLegend(code) {
  const home = state.settings.shortcutHome ?? "auto";
  const apple = state.client?.rmk ? activePlatform() === "mac" : state.client?.appleHost ?? (detectedOS?.legends === "mac");
  const appleHome = home === "apple" || (home === "auto" && apple);
  if (appleHome && (code === 74 || code === 77)) return code === 74 ? "⌘←" : "⌘→";
  return shortName(outputKey(code));
}
function renderShortcutSettings() {
  const unsupported = !!state.client && !state.client.shortcutsSupported;
  const manual = !!state.settings.modifierOrder;
  $("shortcut-home").value = state.settings.shortcutHome ?? "auto";
  showDependentSettings("shortcut-home-options", $("shortcut-home").value === "apple", "shortcut-home");
  $("modifier-mode").value = manual ? "manual" : "auto";
  showDependentSettings("modifier-options", manual, "modifier-mode");
  $("shortcut-support").hidden = !!state.client?.shortcutsSupported;
  for (const id of ["shortcut-home", "modifier-mode"]) $(id).disabled = state.busy || unsupported;
  const order = effectiveModifiers();
  modifierFields.forEach((field, i) => {
    field.value = order[i];
    field.disabled = state.busy || unsupported || !manual;
  });
}
$("shortcut-home").onchange = (event) => {
  state.settings.shortcutHome = event.target.value;
  touch();
};
$("modifier-mode").onchange = (event) => {
  state.settings.modifierOrder = event.target.value === "manual" ? 1 : 0;
  touch();
};
modifierFields.forEach((field, i) => {
  field.onchange = () => {
    const order = [...effectiveModifiers()];
    const other = order.indexOf(Number(field.value));
    [order[i], order[other]] = [order[other], order[i]];
    state.settings.modifierOrder = 1 + modifierOrders.findIndex((candidate) =>
      candidate.every((value, index) => value === order[index]));
    touch();
  };
});
function renderRmkSettings() {
  const rmk = !!state.client?.rmk;
  const hostSupported = !!state.client?.hostModeSupported;
  $("shortcut-settings").hidden = rmk && !state.client.shortcutsSupported;
  $("rmk-settings").hidden = !hostSupported;
  $("rmk-repeat").hidden = !rmk;
  $("host-mode").value = state.settings.hostMode ?? "default";
  $("host-mode").disabled = state.busy || !hostSupported;
  $("host-detected").hidden = !detectedOS;
  const { enabled, delay, interval } = state.settings.repeat ?? DEFAULT_REPEAT;
  $("repeat-enabled").checked = enabled;
  $("repeat-delay").value = delay;
  $("repeat-interval").value = interval;
  $("repeat-enabled").disabled = state.busy || !rmk;
  $("repeat-delay").disabled = $("repeat-interval").disabled = state.busy || !rmk || !enabled;
  showDependentSettings("repeat-options", rmk && enabled, "repeat-enabled");
}
$("host-mode").onchange = () => {
  const selected = $("host-mode").value;
  state.settings.hostMode = selected === "detected" ? detectedOS?.mode ?? "default" : selected;
  touch();
};
for (const id of ["repeat-enabled", "repeat-delay", "repeat-interval"]) {
  $(id).onchange = () => {
    const repeat = {
      enabled: $("repeat-enabled").checked,
      delay: $("repeat-delay").valueAsNumber,
      interval: $("repeat-interval").valueAsNumber,
    };
    try {
      validateRepeat(repeat);
      state.settings.repeat = repeat;
      touch();
    } catch (error) {
      renderRmkSettings();
      status(error.message, "error");
    }
  };
}
function render() {
  const keyPlatform = activePlatform();
  const mac = keyPlatform === "mac";
  renderShortcutSettings();
  renderRmkSettings();
  if (state.layer === 5 && data.pairs.some((p) => p.logical === state.selected))
    state.selected = 1;
  const pair = data.pairs.find((p) => p.logical === state.selected);
  $("board").parentElement.inert = state.busy;
  $("layers").inert = state.busy;
  $("board").setAttribute("role", "tabpanel");
  $("board").setAttribute("aria-labelledby", `layer-tab-${state.layer}`);
  for (const [i, b] of [...$("layers").children].entries()) {
    b.setAttribute("aria-selected", String(i === state.layer));
    b.tabIndex = i === state.layer ? 0 : -1;
    const reference = state.baseline?.keymap || presets[state.profile];
    b.classList.toggle(
      "dirty",
      state.keymap[i].some((_, pos) =>
        keyChanged(state.keymap, reference, i, pos),
      ),
    );
  }
  $("layer-heading").textContent = layerLabels[state.layer].toUpperCase();
  replaceButtons($("board"), boardKeys(data, state.layer).map((key) => {
      const pos = key.logical;
      const code = state.keymap[state.layer][pos];
      const hold = state.keymap[state.layer + 6][pos];
      const combo = key.kind === "combo";
      const button = document.createElement("button");
      button.type = "button";
      button.className =
        "key" +
        (combo ? " combo-key" : "") +
        (combo && code === 0 && hold === 0 ? " empty-combo" : "") +
        (key.width === 2 ? " wide-key" : "") +
        (state.selected === pos ? " selected" : "") +
        (!combo && pair && [pair.a, pair.b].includes(pos) ? " source" : "") +
        (keyChanged(
          state.keymap,
          state.baseline?.keymap || presets[state.profile],
          state.layer,
          pos,
        )
          ? " dirty"
          : "") +
        (state.client &&
        keyChanged(state.keymap, data.defaults[state.profile], state.layer, pos)
          ? " customized"
          : "");
      button.dataset.logical = pos;
      button.dataset.motionKey = pos;
      button.dataset.kind = key.kind;
      button.style.left = `${(key.x / BOARD_WIDTH) * 100}%`;
      button.style.top = `${(key.y / BOARD_HEIGHT) * 100}%`;
      button.style.width = `${((key.width - (combo ? 0 : 0.06)) / BOARD_WIDTH) * 100}%`;
      button.style.height = `${((key.height - (combo ? 0 : 0.06)) / BOARD_HEIGHT) * 100}%`;

      const tapDescription = `${t("短く押す")}: ${keyDescription(code, codeName(code), keyPlatform)}`;
      const holdDescription = `${t("長押し")}: ${keyDescription(hold, codeName(hold), keyPlatform)}`;
      button.dataset.tip = `${tapDescription}\n${holdDescription}`;
      button.setAttribute("aria-label", `${combo ? t("同時押し") : t("キー")} · ${tapDescription} · ${holdDescription}`);
      button.setAttribute("aria-pressed", String(state.selected === pos));

      const text = document.createElement("span");
      text.className = "key-label";
      const holdLabel = !mac && [0xe1, 0xe5].includes(outputKey(hold)) ? "Shift" : outputLegend(hold);
      const hasHold = hold !== 0 && hold !== 1;
      // Modifier-only keys show the modifier as their main legend.
      // Every key, including the 2u thumbs, uses the same Tap/Hold hierarchy.
      text.textContent =
        !combo && [0, 1].includes(code) && hasHold
          ? holdLabel
          : outputLegend(code);
      const iconCode = outputKey(!combo && [0, 1].includes(code) && hasHold ? hold : code);
      const symbol = createKeyIcon(iconCode, keyPlatform);
      if (symbol) {
        text.replaceChildren(symbol);
        text.dataset.iconCode = iconCode;
        if (keyPlatform) text.dataset.iconPlatform = keyPlatform;
      }
      button.style.setProperty(
        "--label-size",
        `${labelFontSize(text.textContent, key)}cqw`,
      );
      if (code === nameToCode.get("MJI_MODE")) button.classList.add("mode-key");
      const hint = document.createElement("small");
      hint.textContent =
        !combo && ![0, 1].includes(code) && hasHold ? holdLabel : "";
      if (hint.textContent) {
        button.classList.add("has-hold");
        const holdCode = outputKey(hold);
        if (keyPlatform === "windows" && (holdCode === 0xe3 || holdCode === 0xe7)) {
          hint.replaceChildren(createKeyIcon(holdCode, keyPlatform));
          hint.dataset.iconCode = holdCode;
          hint.dataset.iconPlatform = keyPlatform;
        }
      }
      const legends = document.createElement("span");
      legends.className = "key-legends";
      legends.append(text, hint);
      button.append(legends);
      button.onclick = () => {
        state.selected = pos;
        render();
      };
      return button;
    }),
  );
  const hasSelection = state.selected !== null;
  const bindingPanel = document.querySelector(".binding-panel");
  bindingPanel.hidden = !hasSelection;
  bindingPanel.inert = !hasSelection;
  const selected = state.selected ?? 1;
  const code = state.keymap[state.layer][selected];
  $("binding-title").textContent = shortName(code);
  $("tap-code").dataset.code = codeName(code);
  $("tap-code").value = displayKeyName(code).label;
  const holdCode = state.keymap[state.layer + 6][selected];
  $("hold-code").dataset.code = choiceName(holdCode);
  $("hold-code").value = displayKeyName(holdCode).label;
  $("edit-profile").value = state.profile;
  $("edit-profile").disabled = !!state.client || state.busy;
  for (const [id, value] of [["english-layout", state.settings.en], ["japanese-layout", state.settings.jp]]) {
    for (const option of $(id).options) option.disabled = !!state.client?.rmk && Number(option.value) >= RMK_LAYOUT_COUNT;
    $(id).value = value;
  }
  $("host-layout").value = state.settings.flags & 1 ? "jis" : "us";
  const conversionUnavailable = !!state.client && !state.client.conversionKeysSupported;
  $("conversion-keys").checked = !!state.settings.conversionKeys;
  $("conversion-keys").disabled = state.busy || conversionUnavailable;
  $("conversion-keys-support").hidden = !conversionUnavailable;
  $("alt-enabled").checked = !!(state.settings.flags & 2);
  $("mejiro-enabled").checked = !!(state.settings.flags & 4);
  showDependentSettings("alternate-layout-options", $("alt-enabled").checked, "alt-enabled");
  showDependentSettings("mejiro-ime-options", $("mejiro-enabled").checked, "mejiro-enabled");
  showDependentSettings("mejiro-options", $("mejiro-enabled").checked, "mejiro-enabled");
  const delayUnavailable = !!state.client && !state.client.strokeDelayMax;
  const delayEnabled = (state.settings.strokeDelay ?? 0) > 0;
  const delayLimit = state.client?.strokeDelayMax || 7;
  const delayDepth = $("stroke-delay");
  for (const option of delayDepth.options) option.hidden = Number(option.value) > delayLimit;
  delayDepth.value = Math.min(state.settings.strokeDelay || Number(delayDepth.value) || 1, delayLimit);
  const delayToggle = $("stroke-delay-enabled");
  showDependentSettings("stroke-delay-options", delayEnabled, "stroke-delay-enabled");
  delayToggle.checked = delayEnabled;
  delayToggle.disabled = state.busy || delayUnavailable;
  delayDepth.disabled = state.busy || delayUnavailable || !delayEnabled;
  $("stroke-delay-support").hidden = !delayUnavailable;
  const releaseSymbols = $("stroke-release-symbols");
  const supportedSymbols = state.client ? state.client.strokeReleaseSymbols ?? 0 : 15;
  releaseSymbols.hidden = !supportedSymbols;
  releaseSymbols.disabled = state.busy || !delayEnabled;
  for (const input of releaseSymbols.querySelectorAll("input")) {
    const bit = Number(input.value);
    input.checked = !!((state.settings.strokeReleaseSymbols ?? 0) & bit);
    input.disabled = !(supportedSymbols & bit);
  }
  $("first-up").checked = state.settings.firstUp;
  const oldOutputFirmware = !!state.client && !state.client.outputSupported;
  $("output-mode").value = state.settings.outputMode ?? "romaji";
  $("output-gap").value = state.settings.outputGap ?? 0;
  for (const id of ["output-mode", "output-gap"])
    $(id).disabled = state.busy || oldOutputFirmware;
  $("output-support").hidden = !oldOutputFirmware;
  const kanaOutput = state.settings.outputMode === "jis-kana";
  showDependentSettings("output-kana-options", kanaOutput, "output-mode");
  showDependentSettings("sokuon-options", !kanaOutput, "output-mode");
  $("output-mode").setAttribute("aria-describedby", kanaOutput ? "output-mode-help output-kana-help output-support" : "output-mode-help output-support");
  const oldImeSwitchFirmware = !!state.client && !state.client.autoImeSwitchSupported;
  $("auto-ime-switch").checked = state.settings.autoImeSwitch ?? true;
  $("auto-ime-switch").disabled = state.busy || oldImeSwitchFirmware;
  $("auto-ime-switch-support").hidden = !oldImeSwitchFirmware;
  const oldSokuonFirmware = !!state.client && !state.client.immediateSokuonSupported;
  $("immediate-sokuon").checked = state.settings.immediateSokuon ?? false;
  $("immediate-sokuon").disabled =
    state.busy || oldSokuonFirmware || kanaOutput;
  $("immediate-sokuon-support").hidden = !oldSokuonFirmware;
  for (const name of ["combo", "continuation", "hold"]) {
    $("timing-" + name).value = (state.settings.timing || DEFAULT_TIMING)[name];
    updateTimingAppearance(name);
    $("timing-" + name).disabled =
      state.busy || (!!state.client && !state.client.timingSupported);
  }
  $("timing-support").hidden = !state.client || !!state.client.timingSupported;
  renderRules();
  for (const id of [
    "tap-code",
    "hold-code",
    "import",
    "reset-settings",
    "english-layout",
    "japanese-layout",
    "host-layout",
    "alt-enabled",
    "mejiro-enabled",
    "first-up",
    "rule-kind",
    "rule-key",
    "rule-value",
    "rule-row",
    "rule-context",
    "rule-submit",
    "rule-cancel",
  ])
    $(id).disabled = state.busy;
  $("apply-key").disabled = true;
  $("connect").disabled = state.busy || !navigator.hid;
  setIcon(
    $("connect"),
    state.client ? "close" : "plug",
    state.client ? t("接続を終了") : t("キーボードを接続"),
  );
  $("connection-label").textContent = state.client ? t("接続済み") : t("未接続");
  $("connection-dot").classList.toggle("connected", !!state.client);
  $("mode-badge").textContent = state.client
    ? t("Mejiro31 接続済み")
    : t("オフライン編集");
  const dirty = isDirty();
  const stateLabel = state.saving ? t("保存中…") : state.busy
    ? t("キーボードと通信中…")
    : dirty
      ? t("未保存")
      : state.client
        ? t("保存済み")
        : t("オフライン");
  if ($("dirty-label").textContent !== stateLabel) $("dirty-label").textContent = stateLabel;
  const save = $("save");
  const manualSaving = state.saving && !state.autoSave;
  if (save.getAttribute("aria-busy") !== String(manualSaving)) {
    save.setAttribute("aria-busy", String(manualSaving));
    setIcon(save, manualSaving ? "spinner" : "save", manualSaving ? "保存中…" : "キーボードに保存");
  }
  save.disabled = !state.client || !state.unlocked || state.busy || !dirty || state.autoSave;
  const feedback = $("save-feedback");
  const showConfirmation = !!saveConfirmationTimer && !state.busy && !!state.client && save.disabled;
  const feedbackIcon = showConfirmation ? "check" : "spinner";
  if (feedback.dataset.icon !== feedbackIcon) {
    feedback.dataset.icon = feedbackIcon;
    setIcon(feedback, feedbackIcon);
  }
  feedback.hidden = !showConfirmation && !(state.saving && state.autoSave);
  $("unlock").disabled = !state.client || state.busy;
  $("unlock").setAttribute(
    "aria-pressed",
    String(!!state.client && !state.unlocked),
  );
  $("auto-save").checked = state.autoSave;
  $("auto-save").disabled = state.saving;
  setIcon(
    $("unlock"),
    state.unlocked ? "unlock" : "lock",
    !state.client ? t("未接続") : state.unlocked ? t("本体をロック") : t("ロックを解除"),
  );
}
function busy(value) {
  state.busy = value;
  $("progress").hidden = !value;
  if (value) $("progress").value = 0;
  render();
}
function downloadBlob(name, value) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2) + "\n"], {
      type: "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("apply-key").onclick = () => {
  if (state.selected === null) return;
  try {
    const tap = parseCode($("tap-code").dataset.code),
      hold = parseCode($("hold-code").dataset.code, true);
    state.keymap[state.layer][state.selected] = tap;
    state.keymap[state.layer + 6][state.selected] = hold;
    touch();
    status(
      t(state.autoSave
        ? "編集中の設定に反映しました。接続中のキーボードのロックを解除すると自動で保存されます。"
        : "編集中の設定に反映しました。本体へ反映するには「キーボードに保存」を押してください。"),
    );
  } catch (e) {
    status(e.message, "error");
  }
};
function choiceName(code) {
  if (code >= 0xe0 && code <= 0xe7) return codeName(code).replace(/^KC_/, "");
  const mods = {
    1: "LCTL",
    2: "LSFT",
    4: "LALT",
    8: "LGUI",
    17: "RCTL",
    18: "RSFT",
    20: "RALT",
    24: "RGUI",
  };
  if (code > 0xff && code <= 0x1fff && mods[code >> 8])
    return `${mods[code >> 8]}(${codeName(code & 0xff)})`;
  return codeName(code);
}
let pickerTarget = null;
let pickerChoices = [];
let captureActive = false;
let capturedCode = null;
let pendingModifier = null;
const capturedModifiers = new Set();
function stopCapture() {
  captureActive = false;
  capturedModifiers.clear();
  pendingModifier = null;
  $("key-capture").setAttribute("aria-pressed", "false");
}
function showCaptured(code) {
  if (state.client?.rmk && !rmkAssignableCode(code)) {
    capturedCode = null;
    $("key-capture-status").textContent = t("RMKで出力できないメディアキーまたはシステムキーが含まれています。");
    $("key-capture-use").disabled = true;
    return;
  }
  capturedCode = code;
  $("key-capture-status").textContent = displayKeyName(code).label;
  $("key-capture-use").disabled = false;
}
$("key-capture").onclick = () => {
  if (captureActive) {
    stopCapture();
    return;
  }
  captureActive = true;
  capturedCode = null;
  capturedModifiers.clear();
  pendingModifier = null;
  $("key-capture").setAttribute("aria-pressed", "true");
  $("key-capture-status").textContent =
    t("割り当てたいキーやショートカットを押してください。");
  $("key-capture-use").disabled = true;
  $("key-capture").focus();
};
$("key-capture").onblur = stopCapture;
$("key-capture").onkeydown = (event) => {
  if (!captureActive) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.repeat) return;
  if (isModifierEvent(event)) capturedModifiers.add(event.code);
  try {
    const code = captureKey(event, {
      hold: pickerTarget === "hold-code",
      modifierCodes: [...capturedModifiers],
      mac: state.client?.rmk ? activePlatform() === "mac" : detectedOS?.legends === "mac",
    });
    if (isModifierEvent(event)) pendingModifier = code;
    else {
      pendingModifier = null;
      showCaptured(code);
    }
  } catch (error) {
    capturedCode = null;
    pendingModifier = null;
    $("key-capture-status").textContent = error.message;
    $("key-capture-use").disabled = true;
  }
};
$("key-capture").onkeyup = (event) => {
  if (!captureActive) return;
  event.preventDefault();
  event.stopPropagation();
  capturedModifiers.delete(event.code);
  if (
    isModifierEvent(event) &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey &&
    !event.metaKey &&
    pendingModifier !== null
  ) {
    showCaptured(pendingModifier);
    pendingModifier = null;
  }
};
$("key-capture-use").onclick = () => {
  if (capturedCode === null || !pickerTarget) return;
  $(pickerTarget).dataset.code = `0x${capturedCode.toString(16).toUpperCase()}`;
  $(pickerTarget).value = displayKeyName(capturedCode).label;
  stopCapture();
  $("key-picker").close();
  $(pickerTarget).focus();
};
$("key-picker").addEventListener("close", () => {
  stopCapture();
  if (state.selected === null || state.busy) return;
  try {
    $("apply-key").disabled =
      parseCode($("tap-code").dataset.code) === state.keymap[state.layer][state.selected] &&
      parseCode($("hold-code").dataset.code, true) === state.keymap[state.layer + 6][state.selected];
  } catch (error) {
    $("apply-key").disabled = true;
    status(error.message, "error");
  }
});

function renderChoices() {
  const choices = searchChoices(pickerChoices, $("key-search").value);
  $("key-count").textContent = choices.length
    ? (english ? `${choices.length} matches` : `${choices.length} 件の候補`)
    : t("一致するキーがありません。検索語を変えてください。");
  replaceButtons($("key-options"), choices.map((choice) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "key-option";
      button.dataset.motionKey = choice.code;
      button.textContent = choice.label;
      button.setAttribute(
        "aria-pressed",
        String(choice.code === $(pickerTarget).dataset.code),
      );
      button.onclick = () => {
        $(pickerTarget).value = choice.label;
        $(pickerTarget).dataset.code = choice.code;
        $("key-picker").close();
        $(pickerTarget).focus();
      };
      return button;
    }),
  );
}
function openPicker(id) {
  if ($(id).disabled) return;
  stopCapture();
  capturedCode = null;
  $("key-capture-status").textContent = "";
  $("key-capture-use").disabled = true;
  pickerTarget = id;
  const hold = id === "hold-code";
  pickerChoices = keyChoices(data, choiceName, {
    hold,
    englishOnly: english,
    rmk: !!state.client?.rmk,
    platform: activePlatform(),
    steno:
      state.layer === 5 &&
      !data.pairs.some((p) => p.logical === state.selected),
  });
  $("key-picker-title").textContent = hold
    ? t("長押し — キー・レイヤーを選択")
    : t("短く押す — キーを選択");
  $("key-search").value = "";
  renderChoices();
  $("key-picker").showModal();
  $("key-search").focus();
}
for (const id of ["tap-code", "hold-code"]) {
  $(id).onclick = () => openPicker(id);
  $(id).onkeydown = (e) => {
    if (["Enter", " ", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      openPicker(id);
    }
  };
}
$("key-search").oninput = renderChoices;
$("key-picker-close").onclick = () => $("key-picker").close();
$("edit-profile").onchange = async () => {
  if (
    isDirty() &&
    !(await confirmAction(
      "編集中の設定を初期状態に置き換えます。先に必要な設定を書き出してください。",
    ))
  ) {
    render();
    return;
  }
  state.profile = $("edit-profile").value;
  state.keymap = clone(presets[state.profile]);
  state.settings = {
    flags: state.profile === "en" ? 2 : 6,
    en: 0,
    jp: 0,
    firstUp: true,
    strokeDelay: 0,
    immediateSokuon: false,
    autoImeSwitch: true,
    conversionKeys: false,
    outputMode: "romaji",
    outputGap: 0,
    timing: { ...DEFAULT_TIMING },
  };
  state.baseline = null;
  state.rules = [];
  state.modified = false;
  render();
};
for (const id of [
  "english-layout",
  "japanese-layout",
  "host-layout",
  "alt-enabled",
  "mejiro-enabled",
  "first-up",
])
  $(id).onchange = () => {
    state.settings = {
      ...state.settings,
      firstUp: $("first-up").checked,
      en: Number($("english-layout").value),
      jp: Number($("japanese-layout").value),
      flags:
        ($("host-layout").value === "jis" ? 1 : 0) |
        ($("alt-enabled").checked ? 2 : 0) |
        ($("mejiro-enabled").checked ? 4 : 0),
    };
    touch();
  };
$("output-mode").onchange = () => {
  state.settings.outputMode = $("output-mode").value;
  touch();
};
$("output-gap").onchange = () => {
  state.settings.outputGap = Number($("output-gap").value);
  touch();
};
$("conversion-keys").onchange = () => {
  state.settings.conversionKeys = $("conversion-keys").checked;
  touch();
};
$("auto-ime-switch").onchange = () => {
  state.settings.autoImeSwitch = $("auto-ime-switch").checked;
  touch();
};
$("immediate-sokuon").onchange = () => {
  state.settings.immediateSokuon = $("immediate-sokuon").checked;
  touch();
};
for (const name of ["combo", "continuation", "hold"])
  $("timing-" + name).oninput = () => updateTimingAppearance(name);
for (const name of ["combo", "continuation", "hold"])
  $("timing-" + name).onchange = () => {
    try {
      const timing = Object.fromEntries(
        ["combo", "continuation", "hold"].map((key) => [
          key,
          Number($("timing-" + key).value),
        ]),
      );
      validateTiming(timing);
      state.settings.timing = timing;
      touch();
    } catch (error) {
      status(error.message, "error");
      render();
    }
  };
$("export").onclick = () =>
  downloadBlob(
    `mejiro31-${state.profile}-keymap.json`,
    makeBackup(state.profile, state.settings, state.keymap, state.rules),
  );
$("import").onclick = () => $("import-file").click();
$("stroke-release-symbols").onchange = ({ target }) => {
  const bits = state.settings.strokeReleaseSymbols ?? 0;
  const bit = Number(target.value);
  state.settings.strokeReleaseSymbols = target.checked ? bits | bit : bits & ~bit;
  touch();
};
$("stroke-delay-enabled").onchange = $("stroke-delay").onchange = () => {
  state.settings.strokeDelay = $("stroke-delay-enabled").checked ? Number($("stroke-delay").value) : 0;
  touch();
};

$("import-file").onchange = async () => {
  const file = $("import-file").files[0];
  if (!file) return;
  try {
    if (file.size > 100000) throw Error(t("設定ファイルが大きすぎます。"));
    const parsed = validateBackup(JSON.parse(await file.text()), data);
    if (english && (parsed.profile !== "en" || !englishLayouts.has(data.layouts[parsed.settings.en]?.id)))
      throw Error("This backup uses a profile or layout that this site cannot load.");
    if (state.client && !state.client.shortcutsSupported &&
        ((parsed.settings.shortcutHome ?? "auto") !== "auto" || parsed.settings.modifierOrder))
      throw Error(t("本体に保存するには対応ファームウェアが必要です。"));
    if (state.client && parsed.profile !== state.profile)
      throw Error(
        "接続中のファームウェアと基本プロファイルが違います。対応する言語のファームウェアを使用してください。",
      );
    if (state.client?.rmk && parsed.profile !== state.client.profile)
      throw Error(t("接続中のRMK本体と設定ファイルのプロファイルが異なります。"));
    state.client?.validateConfigurationSettings(parsed.settings);
    if (state.client && !state.client.outputSupported &&
        (parsed.settings.outputMode === "jis-kana" || parsed.settings.outputGap))
      throw Error("出力方式や送信間隔を変更するには対応ファームウェアが必要です。");
    if (state.client && parsed.settings.autoImeSwitch === false && !state.client.autoImeSwitchSupported)
      throw Error("IMEの自動切り替えをオフにするには対応ファームウェアが必要です。");
    if (state.client && parsed.settings.immediateSokuon && !state.client.immediateSokuonSupported)
      throw Error("促音の設定がオンのため、対応ファームウェアが必要です。");
    if (
      isDirty() &&
      !(await confirmAction(t("現在の編集内容を読み込んだ設定で置き換えますか？")))
    )
      return;
    if (state.client && parsed.settings.strokeDelay > (state.client.strokeDelayMax ?? 0))
      throw Error(t("この打鍵数を保留するには対応ファームウェアが必要です。"));
    state.profile = parsed.profile;
    state.settings = parsed.settings;
    if (state.settings.strokeDelay === undefined && state.client?.strokeDelayMax)
      state.settings.strokeDelay = state.baseline?.settings.strokeDelay ?? 0;
    if (state.client?.conversionKeysSupported)
      state.settings.conversionKeys ??= state.baseline?.settings.conversionKeys ?? false;
    if (state.client?.strokeReleaseSymbols)
      state.settings.strokeReleaseSymbols ??= state.baseline?.settings.strokeReleaseSymbols;
    if (state.client?.outputSupported) {
      state.settings.outputMode ??= state.baseline?.settings.outputMode;
      state.settings.outputGap ??= state.baseline?.settings.outputGap;
    }
    if (state.settings.immediateSokuon === undefined && state.client?.immediateSokuonSupported)
      state.settings.immediateSokuon = state.baseline?.settings.immediateSokuon;
    if (state.settings.autoImeSwitch === undefined && state.client?.autoImeSwitchSupported)
      state.settings.autoImeSwitch = state.baseline?.settings.autoImeSwitch;
    state.keymap = parsed.keymap;
    state.rules = parsed.rules;
    touch();
    status(
      t("設定を読み込みました。キーボードへの書き込みはまだ行っていません。"),
      "success",
    );
  } catch (e) {
    status(`${english ? "Import failed" : "読み込めませんでした"}: ${e.message}`, "error");
  } finally {
    $("import-file").value = "";
  }
};
$("connect").onclick = async () => {
  if (state.client) {
    const pendingChanges = !!isDirty();
    busy(true);
    try {
      await state.client.close();
    } catch (e) {
      status(e.message, "error");
    } finally {
      state.client = null;
      state.baseline = null;
      state.modified = pendingChanges;
      busy(false);
    }
    return;
  }
  if (
    isDirty() &&
    !(await confirmAction(
      t("接続するとキーボードの現在の設定を読み込み、編集中の内容を置き換えます。必要なら先に「書き出す」で保存してください。"),
    ))
  )
    return;
  busy(true);
  let client;
  try {
    const result = await connectKeyboard(data);
    if (!result) return;
    client = result.client;
    if (english && client.profile !== "en")
      throw Error("This keyboard is running an incompatible firmware profile.");
    const { keymap, rules, settings } = await client.readConfiguration(result.settings, (p) => ($("progress").value = p));
    state.unlocked = !!(await client.unlockStatus())[0];
    state.client = client;
    state.profile = client.profile;
    state.settings = settings;
    state.keymap = keymap;
    state.rules = rules;
    state.baseline = {
      rules: clone(rules),
      keymap: clone(keymap),
      settings: clone(settings),
    };
    state.modified = false;
    status(
      t("Mejiro31の設定を読み込みました。変更後はロックを解除して保存してください。"),
      "success",
    );
  } catch (e) {
    if (client) await client.close().catch(() => {});
    status(
      e.name === "NotFoundError" ? t("接続をキャンセルしました。") : e.message,
      "error",
    );
  } finally {
    busy(false);
  }
};
async function saveChanges() {
  clearTimeout(autoSaveTimer);
  if (!state.client || !state.unlocked || state.busy || !isDirty()) return;
  const client = state.client;
  const restoreFocus = document.activeElement === $("save");
  const startPage = location.hash;
  clearTimeout(saveConfirmationTimer);
  saveConfirmationTimer = undefined;
  state.saving = true;
  busy(true);
  try {
    const result = await client.saveConfiguration(
      state.baseline,
      { keymap: state.keymap, settings: state.settings, rules: state.rules },
      (p) => ($("progress").value = p),
    );
    if (state.client !== client || client.disconnected) throw Error(t("デバイスが切断されました"));
    state.baseline = clone(result);
    state.modified = false;
    saveConfirmationTimer = setTimeout(() => {
      saveConfirmationTimer = undefined;
      $("save-feedback").hidden = true;
    }, 500);
    status(t("キーボードに保存し、読み戻して内容を確認しました。"), "success");
  } catch (e) {
    const disconnected = client.disconnected || state.client !== client;
    status(
      disconnected
        ? t("デバイスが切断されました")
        : `${english ? "Save failed" : "保存できませんでした"}: ${e.message}`,
      "error",
    );
    // Keep a usable connection open after validation/readback errors.
    if (client.closed || disconnected) {
      await client.close().catch(() => {});
      if (state.client === client) state.client = null;
      state.baseline = null;
    }
    state.modified = true;
  } finally {
    state.saving = false;
    busy(false);
    if (restoreFocus && location.hash === startPage && document.activeElement === document.body) {
      const next = [$("save"), $("unlock"), $("page-query")].find(element => !element.disabled);
      next.focus({ preventScroll: true });
    }
  }
}
$("save").onclick = saveChanges;
$("unlock").onclick = async () => {
  if (!state.client || state.busy) return;
  const client = state.client;
  if (state.unlocked) {
    clearTimeout(autoSaveTimer);
    busy(true);
    try {
      await client.lock();
      state.unlocked = false;
      status(t("本体をロックしました。"));
    } catch (e) {
      status(e.message, "error");
    } finally {
      busy(false);
    }
    return;
  }
  const controller = new AbortController();
  state.unlockController = controller;
  busy(true);
  $("unlock-status").textContent = t("キーが押されるのを待っています…");
  $("unlock-dialog").showModal();
  try {
    await client.unlockStart();
    for (let i = 0; i < 600 && !controller.signal.aborted; i++) {
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (controller.signal.aborted) break;
      const result = await client.unlockPoll();
      if (result[0]) {
        state.unlocked = true;
        status(
          t(state.autoSave
            ? "ロックを解除しました。変更は自動で保存されます。"
            : "ロックを解除しました。変更内容を確認して「キーボードに保存」を押してください。"),
          "success",
        );
        return;
      }
      $("unlock-status").textContent =
        `${english ? "Keep both keys held…" : "両端のキーを押し続けてください…"} ${Math.max(0, 50 - result[2])} / 50`;
    }
    if (!controller.signal.aborted)
      throw Error(
        t("時間内にロックを解除できませんでした。もう一度お試しください。"),
      );
  } catch (e) {
    status(e.message, "error");
  } finally {
    if (!controller.signal.aborted) controller.abort();
    if ($("unlock-dialog").open) $("unlock-dialog").close();
    state.unlockController = null;
    busy(false);
    queueAutoSave();
  }
};
$("unlock-dialog").addEventListener("close", () => {
  if (state.unlockController && !state.unlockController.signal.aborted) {
    state.unlockController.abort();
    state.client?.lock().catch(() => {});
    status(t("ロック解除をキャンセルしました。"));
  }
});
navigator.hid?.addEventListener("disconnect", (event) => {
  if (state.client?.device === event.device) {
    state.unlockController?.abort();
    const old = state.client;
    old.disconnected = true;
    state.client = null;
    old.close().catch(() => {});
    state.baseline = null;
    state.modified = true;
    render();
    status(t("デバイスが切断されました"), "error");
  }
});
window.addEventListener("beforeunload", (e) => {
  if (isDirty()) {
    e.preventDefault();
    e.returnValue = "";
  }
});
function selectedFirmware() {
  const profile = english ? "en" : $("download-profile").value;
  const bundle = state.firmwareManifest;
  return bundle?.format === "mejiro31-firmware-v2" ? selectBundledFirmware(bundle, profile) : null;
}
function updateDownload() {
  try {
    const asset = selectedFirmware();
    $("download").disabled = !asset;
    $("release-status").textContent = asset
      ? `${asset.version ?? t(asset.tag === "試作ファームウェア" ? asset.tag : "サイト同梱版（バージョン未確認）")} · ${asset.filename} · ${Math.round(asset.size / 1024)} KB`
      : t("このプロファイルのUF2はまだ用意されていません。配布UF2はQWERTYです。代替配列は書き込み後、このサイトの設定から変更できます。");
  } catch (e) {
    $("download").disabled = true;
    $("release-status").textContent = e.message;
  }
}
$("download-profile").onchange = updateDownload;
$("download").onclick = async () => {
  $("download").disabled = true;
  try {
    const asset = selectedFirmware();
    if (!asset) throw Error(t("この組み合わせのUF2はまだ用意されていません。"));
    let url = asset.url;
    if (asset.bundled) {
      const response = await fetch(asset.url, { cache: "no-store" });
      if (!response.ok)
        throw Error(
          t("UF2を取得できませんでした。再読み込みしてお試しください。"),
        );
      const bytes = await response.arrayBuffer();
      const digest = [
        ...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      ]
        .map((x) => x.toString(16).padStart(2, "0"))
        .join("");
      if (bytes.byteLength !== asset.size || digest !== asset.sha256)
        throw Error(
          t("UF2の検証に失敗しました。書き込まず、ファイルを再配置してください。"),
        );
      url = URL.createObjectURL(
        new Blob([bytes], { type: "application/octet-stream" }),
      );
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = asset.filename;
    a.click();
    if (asset.bundled) setTimeout(() => URL.revokeObjectURL(url), 1000);
    status(
      english ? `Downloaded ${asset.filename}. Connect while holding BOOTSEL and copy the file to the RPI-RP2 drive.` : `ダウンロードしました: ${asset.filename}。BOOTSELを押しながら接続し、RPI-RP2へコピーしてください。`,
    );
  } catch (e) {
    status(e.message, "error");
  } finally {
    updateDownload();
  }
};
render();
status(
  navigator.hid
    ? ""
    : t("本体への接続にはWebHID対応のChrome／Edgeを使用してください。"),
  navigator.hid ? "" : "notice",
);
$("download").disabled = true;
const keyboardSurface = document.querySelector(".board-scroll");
let keyboardColor = "black";
try {
  keyboardColor =
    localStorage.getItem("mejiro31-keyboard-color") === "white"
      ? "white"
      : "black";
} catch {}
function setKeyboardColor(color) {
  keyboardSurface.dataset.keyboardColor = color;
  document.querySelector(
    `input[name="keyboard-color"][value="${color}"]`,
  ).checked = true;
}
setKeyboardColor(keyboardColor);
for (const input of document.querySelectorAll('input[name="keyboard-color"]')) {
  input.addEventListener("change", () => {
    setKeyboardColor(input.value);
    try {
      localStorage.setItem("mejiro31-keyboard-color", input.value);
    } catch {}
  });
}

const archive = [];
function showArchiveFile() {
  const release = archive[$("archive-version").value];
  const asset = release?.files[$("archive-file").value];
  if (asset) $("archive-download").href = asset.url;
}
function showArchiveRelease() {
  const release = archive[$("archive-version").value];
  $("archive-file").replaceChildren(...release.files.map((asset, index) => new Option(asset.name, index)));
  showArchiveFile();
}
$("archive-version").onchange = showArchiveRelease;
$("archive-file").onchange = showArchiveFile;

async function loadArchive() {
  $("archive-status").textContent = t("過去のバージョンを確認中…");
  const sources = [["QMK", "Mejiro31"], ["RMK", "Mejiro31-Firmware"]];
  const results = await Promise.allSettled(sources.map(async ([family, repository]) => {
    const response = await fetch(`https://api.github.com/repos/JEEBIS27/${repository}/releases?per_page=100`);
    if (!response.ok) throw Error(response.status);
    const releases = await response.json();
    return releases.flatMap(release => {
      if (release.draft || !Array.isArray(release.assets) ||
          !/^[a-zA-Z0-9._-]+$/.test(release.tag_name) ||
          (family === "RMK" && release.tag_name === state.firmwareManifest?.version)) return [];
      const base = `https://github.com/JEEBIS27/${repository}/releases/download/${release.tag_name}/`;
      const files = release.assets.flatMap(asset => {
        if (!/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.uf2$/i.test(asset.name) ||
            asset.browser_download_url !== base + asset.name) return [];
        return [{ name: asset.name, url: asset.browser_download_url }];
      });
      return files.length ? [{ label: `${family} ${release.tag_name}`, files }] : [];
    });
  }));
  archive.push(...results.flatMap(result => result.status === "fulfilled" ? result.value : []));
  if (archive.length) {
    $("archive-version").replaceChildren(...archive.map((release, index) => new Option(release.label, index)));
    showArchiveRelease();
    $("firmware-archive-controls").hidden = false;
  }
  $("archive-status").textContent = archive.length && results.every(result => result.status === "fulfilled")
    ? "" : t("バージョン一覧は、下のリリース一覧からも確認できます。");
}

try {
  const result = await fetch("./firmware/manifest.json", { cache: "no-store" });
  if (result.ok) state.firmwareManifest = await result.json();
} catch {
  // The release links remain available when the bundled manifest cannot be fetched.
} finally {
  updateDownload();
  void loadArchive();
}

$("save-png").onclick = async () => {
  $("save-png").disabled = true;
  try {
    await downloadKeymapPNG(
      $("board"),
      layerLabels[state.layer],
      state.profile,
    );
  } catch (e) {
    status(`${english ? "PNG export failed" : "PNGを保存できませんでした"}: ${e.message}`, "error");
  } finally {
    $("save-png").disabled = false;
  }
};
