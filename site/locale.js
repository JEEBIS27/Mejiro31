const languageKey = "mejiro31-language";
const supported = (language) => language === "ja" || language === "en";

export function preferredLanguage(query, saved, languages) {
  if (supported(query)) return query;
  if (supported(saved)) return saved;
  return languages.map(language => language.toLowerCase().split("-")[0]).find(supported) ?? "en";
}

const requested = typeof location !== "undefined" ? new URLSearchParams(location.search).get("lang") : null;
let saved;
try { saved = localStorage.getItem(languageKey); } catch {}
export const languageSetting = supported(requested) ? requested : supported(saved) ? saved : "auto";
export const english = typeof location !== "undefined" &&
  preferredLanguage(requested, saved, navigator.languages?.length ? navigator.languages : [navigator.language]) === "en";

export function setSiteLanguage(language) {
  const url = new URL(location.href);
  if (supported(language)) url.searchParams.set("lang", language);
  else url.searchParams.delete("lang");
  try {
    if (supported(language)) localStorage.setItem(languageKey, language);
    else localStorage.removeItem(languageKey);
  } catch {}
  if (url.href === location.href) location.reload();
  else location.assign(url);
}

const translations = new Map(`
打鍵を保留する=Hold strokes
保留する打鍵数=Strokes to hold
メジロ式の打鍵を一時的に保留します。Enter（-n）で反映し、Undoで直前の保留を取り消します。=Hold Mejiro strokes temporarily. Enter (-n) sends held strokes, and Undo cancels the most recent one.
指定した打鍵数を超えると、最も古い打鍵を入力に反映します。=The oldest stroke is sent when the queue exceeds this limit.
この設定には対応ファームウェアが必要です。=This setting requires compatible firmware.
打鍵保留設定の応答が一致しません。=Unexpected response from the keyboard while reading output delay.
打鍵保留設定を読み書きできませんでした。=Could not read or save the output delay setting.
この打鍵数を保留するには対応ファームウェアが必要です。=The keyboard firmware does not support holding this many strokes.
メジロ式=Mejiro
機能=Navigation
サイドバーをたたむ=Collapse sidebar
サイドバーを開く=Expand sidebar
メニューを開く=Open menu
サイドバーを閉じる=Close sidebar
ページ内を検索=Search this page
ファームウェアを確認中…=Checking for firmware…
更新内容=Release notes
ダウンロード=Download
最新版=Latest
設定を引き継ぐ場合は、キーボードを接続し、キーマップ画面で設定をJSONに書き出します。=To keep your settings, connect the keyboard and export a JSON backup from Keymap.
USBケーブルを抜き、基板のBOOTSELボタンを押しながら接続します。=Unplug the USB cable. Reconnect it while holding BOOTSEL on the board.
「RPI-RP2」ドライブにダウンロードしたUF2をコピーすると、キーボードが再起動します。=Copy the downloaded UF2 to the RPI-RP2 drive. The keyboard will restart.
過去のバージョン=Previous versions
ファームウェアの種類=Firmware type
QMKのリリース一覧=QMK releases on GitHub
RMKのリリース一覧=RMK releases on GitHub
過去のバージョンを確認中…=Loading previous versions…
一覧を取得できませんでした。下のリンクからGitHubで確認できます。=Could not load previous versions. Use the GitHub link below.
過去のバージョンはありません。=No previous versions available.
さらに古いバージョン=Older versions
配列を選ぶ=Choose layout
試験版=Pre-release
標準=Default
UF2を確認できませんでした。「更新内容」からダウンロードできます。=Could not load the UF2. Download it from Release notes.
UF2を確認中…=Verifying UF2…
サイト同梱版（バージョン未確認）=Bundled firmware (version unverified)
ショートカットの互換設定=Shortcut compatibility
Home／Endの動作=Home and End behavior
OSに合わせる=Follow the host OS
Home／Endを送る=Send Home and End
Command＋矢印を送る=Send Command + arrow
Home／Endで行頭・行末に移動します。=Home and End move to the beginning and end of the line.
修飾キーの入れ替え=Modifier remapping
修飾キーの動作=Modifier behavior
個別に設定=Customize
Alt／Option=Alt / Option
GUI／Command=GUI / Command
各キーが送る修飾キーを指定します。左右のキーに同じ入れ替えを適用します。=Choose which modifier each key sends. The mapping applies to both sides.
本体に保存するには対応ファームウェアが必要です。=Saving to the keyboard requires compatible firmware.
サイト同梱版=Bundled firmware
試作ファームウェア=Preview firmware
キーマップ=Keymap
キーボード設定=Keyboard settings
RMKの入力設定=RMK input settings
ショートカットのOS設定=Operating system for shortcuts
本体の既定値=Keyboard default
Windows・Linuxなど=Windows, Linux, and others
ダブルタップでリピート=Repeat on double-tap
同じストロークを続けて入力し、2回目を押したままにすると繰り返します。=Enter the same stroke twice and hold it the second time to repeat it.
リピート開始まで（ms）=Repeat delay (ms)
リピート間隔（ms）=Repeat interval (ms)
リピートの開始時間は1〜5000ms、間隔は1〜1000msで指定してください。=Set the repeat delay to 1–5000 ms and the interval to 1–1000 ms.
設定スタジオに対応したMejiro31のVial版またはRMK版を書き込んでください。=Install a Mejiro31 Vial or RMK firmware build that supports Studio.
未対応のRMKプロファイルです。=Unsupported RMK profile.
このファームウェアはRMKのOS設定に対応していません。=This firmware does not support the RMK operating system setting.
このVialファームウェアはダブルタップのリピート設定に対応していません。=This Vial firmware does not support the double-tap repeat setting.
このRMKファームウェアは、選択した設定に対応していません。=This RMK firmware does not support the selected settings.
メジロ式の打鍵を、PCのIMEへローマ字またはJISかなのキー入力として送ります。=Send Mejiro strokes to the computer’s IME as romaji or JIS kana keystrokes.
オンにするとキーボード内でメジロ式の打鍵を変換します。オフにするとPloverなどの外部ソフトへ打鍵を送ります。=Translate Mejiro strokes on the keyboard. Turn this off to send strokes to external software such as Plover.
オフにすると、その打鍵で押したキーをすべて離してから確定します。=Turn this off to commit the stroke after releasing all its keys.
RMKで出力できないメディアキーまたはシステムキーが含まれています。=One or more media or system keys are unavailable on RMK.
この配列はRMKファームウェアに対応していません。=This layout is unavailable on RMK firmware.
接続中のRMK本体と設定ファイルのプロファイルが異なります。=The settings file uses a different profile from the connected RMK keyboard.
RMKの応答が一致しません。再接続してください。=The RMK response did not match. Reconnect and try again.
本体の設定が変更されたか、設定値が無効です。再接続して確認してください。=Settings were changed on the keyboard or are invalid. Reconnect and check them.
本体のフラッシュへの保存に失敗しました。=Could not save to the keyboard’s flash storage.
本体の設定形式が一致しません。=Unexpected keyboard settings format.
本体の設定サイズが不正です。=Invalid keyboard settings size.
読み込み中に設定が変わりました。再接続してください。=The keyboard settings changed while reading. Reconnect and try again.
保存後の読み戻しが一致しません。=The settings read back after saving did not match.
キーマップのサイズまたはキーコードが不正です。=Invalid keymap size or key code.
未対応のキーコードです。=Unsupported key code.
対応するRMKファームウェアは、このスタジオに接続して設定できます。=Connect a keyboard running compatible RMK firmware to configure it in this Studio.
サイトの配色=Site appearance
自動配色=Follow system
ライト=Light
ダーク=Dark
この端末に合わせる=Use this device’s OS
保留を解除する記号=Symbols that release held strokes
読点（、）=Japanese comma (、)
句点（。）=Japanese period (。)
感嘆符（！）=Exclamation mark (！)
疑問符（？）=Question mark (？)
このファームウェアでは選んだ記号で保留を解除できません。=This firmware cannot release held strokes with the selected symbols.
OSに合わせてHome／EndとCtrl・Commandの動作を切り替えます。=Set Home, End, Ctrl, and Command behavior for the selected operating system.
選んだ記号を入力すると、保留中の打鍵をまとめて出力します。=Typing any selected symbol sends the held strokes together.
2回目を押したままにしてから、繰り返しが始まるまでの時間です。=How long to hold the second stroke before it starts repeating.
繰り返すストロークの間隔です。=The time between repeated strokes.
サイトの設定=Site settings
表示=Appearance
サイドバーを隠す=Hide sidebar
画面の幅にかかわらず、メニューボタンからサイドバーを開きます。=Open the sidebar from the menu button at any window width.
言語=Language
ブラウザーの設定に合わせる=Use browser language
保存=Saving
オートセーブ=Autosave
接続したキーボードのロックを解除すると、設定の変更を自動で本体に保存します。=Automatically save changes to the connected keyboard when it is unlocked.
ロックを解除しました。変更は自動で保存されます。=Keyboard unlocked. Changes will be saved automatically.
編集中の設定に反映しました。接続中のキーボードのロックを解除すると自動で保存されます。=Assignment updated. Changes are saved automatically while the connected keyboard is unlocked.
ファームウェア=Firmware
入力テスト=Input test
ヘルプ=Help
ダークモード=Dark mode
ライトモード=Light mode
未接続=Disconnected
接続済み=Connected
キーボードを接続=Connect keyboard
接続を終了=Disconnect keyboard
JavaScriptを有効にしてください。=Please enable JavaScript.
オフライン編集=Offline editing
読み込み中…=Loading…
プロファイル=Profile
英語=English
設定をリセット=Reset settings
設定を読み込む=Import settings
設定を書き出す=Export settings
キーを選択してTap／Holdを編集。小さいキーは隣接2キーの同時押しです。表示は配列変換前の割り当てです。=Select a key to edit Tap and Hold. Small keys represent adjacent-key combos. Assignments are shown before layout conversion.
キーマップの操作説明=Keymap help
編集レイヤー=Layers
現在のレイヤーをPNGで保存=Save this layer as a PNG
キーの色=Key color
黒=Black
白=White
物理キーと同時押しキー=Physical keys and combos
短く押す=Tap
短く押すときのキーを検索・選択=Choose a tap key
短く押したときのキーを検索・選択=Choose a tap key
長押し=Hold
長押し時の修飾キー・レイヤーを検索・選択=Choose a hold modifier or layer
選択したキーに割り当てる=Apply key assignment
押しているキー=Keys held
入力ログを保存=Save input log
テスト結果を消去=Clear input log
ここをクリックして入力=Click here and type
ブラウザーに届いた入力を表示します。IMEの確定文字は入力欄で確認できます。OSが使うショートカットや物理スイッチ自体は検査できません。=Shows input received by the browser. OS-reserved shortcuts and physical switches cannot be tested here.
継続時間=Duration
キー入力=Key events
0 件=0 events
キー入力履歴=Key event history
配列と出力=Layout and output
英数入力の配列=Typing layout
PC側の配列=Host layout
IME切り替えに変換/無変換を使う=Use Henkan/Muhenkan for IME switching
オンにすると、英数キーは「無変換」、かなキーは「変換」を送信します。キーボード内の日英配列は引き続き切り替わります。=Eisu sends Non-Convert and Kana sends Convert. Each key still selects its English or Japanese layout on the keyboard.
代替配列を有効にする=Enable alternative layout
入力の判定時間=Input timing
コンボ受付時間（ms）=Combo window (ms)
標準：100ms=Default 100 ms
2つのキーを同時押しとみなす時間。=Window in which two keys count as a combo.
連続入力の猶予時間（ms）=Continuation window (ms)
標準：50ms=Default 50 ms
前のキーが残った連続入力を判定する時間。=Window for successive input while a previous key is still held.
長押し判定時間（ms）=Hold threshold (ms)
標準：500ms=Default 500 ms
TapからHoldに切り替わる時間。連続入力の猶予時間より長くします。=Time before a tap becomes a hold. Set it above the continuation window.
判定時間の変更には最新のUF2を書き込んでください。=Install the latest UF2 to change timing.
UF2 ダウンロード=Firmware download
書き込み方法=Flashing instructions
基本プロファイル=Profile
英語 — 記号キーを優先=English
UF2をダウンロード=Download UF2
選択したプロファイルのUF2をダウンロード=Download the UF2
配布UF2の初期配列はQWERTYです。代替配列は書き込み後、このサイトの設定から選択して保存できます。=The UF2 starts with QWERTY. After flashing, choose and save an alternative layout in Keyboard settings.
Vial対応リリースを確認中…=Checking for firmware…
接続と保存=Connect and save
UF2を書き込む=Flash the UF2
BOOTSELを押しながら接続し、RPI-RP2へUF2をコピーします。=Connect while holding BOOTSEL and copy the UF2 to the RPI-RP2 drive.
USBを再接続し、右上の接続アイコンを押します。WebHID対応のChrome／Edgeを使用してください。=Reconnect USB and select the plug icon in Chrome or Edge with WebHID.
編集して保存=Edit and save
キーを選び、Tap／Holdを設定してチェックを押します。下部でロックを解除して本体へ保存します。=Select a key, choose Tap and Hold assignments, and apply them with the check button. Unlock the keyboard and save from the bottom bar.
コンボ・配列について=Combos and layouts
小さいキーは隣接2キーのコンボです。Stenoではコンボは使いません。表示されるキーは代替配列による変換前です。=Small keys represent adjacent-key combos. Combos are unavailable on the Steno layer. Key labels show assignments before layout conversion.
接続できない場合=Connection troubleshooting
このサイトに対応した最新UF2を使用してください。Linuxでは=Use the latest UF2. On Linux, check
USBアクセス設定=USB access settings
も確認してください。=as well.
保存中…=Saving…
オフライン=Offline
本体のロックを解除=Unlock keyboard
キーボードに保存=Save to keyboard
通信進行状況=Transfer progress
編集中の設定があります=Unsaved changes
キャンセル=Cancel
続ける=Continue
閉じる=Close
ロック解除=Unlock
キーボード上段のいちばん左といちばん右を、=Press the leftmost and rightmost keys in the top row
そのまま約7秒間押し続けてください。=and hold them for about seven seconds.
キーが押されるのを待っています…=Waiting for keys…
キー選択を閉じる=Close key picker
キーを選択=Choose a key
キーを入力=Capture a key
入力したキーを使う=Use captured key
再起動して書き込みモードへ=Restart in flashing mode
テンキー=Keypad
Shift（次の1回）=One-shot Shift
名前で検索=Search by name
例: #、Hash、シャープ、Enter、左Alt=Example: #, Hash, Enter, Left Alt
割り当て候補=Available keys
本体への接続にはWebHID対応のChrome／Edgeを使用してください。=Connect your keyboard using Chrome or Edge with WebHID.
Mejiro31 接続済み=Mejiro31 connected
キーボードと通信中…=Communicating with keyboard…
未保存=Unsaved
保存済み=Saved
変更内容を確認して、本体に保存してください。=Review the changes and save them to the keyboard.
設定の保存にはキーボードを接続してください。=Connect the keyboard to save settings.
本体をロック=Lock keyboard
ロックを解除=Unlock keyboard
長押し — キー・レイヤーを選択=Hold — choose a key or layer
短く押す — キーを選択=Tap — choose a key
割り当てたいキーやショートカットを押してください。=Press the key or shortcut you want to assign.
一致するキーがありません。検索語を変えてください。=No matching keys. Try another search.
未割り当て=Unassigned
下のレイヤーを使用=Use lower layer
設定値がこのファームウェアに対応していません。=The firmware does not support these settings.
Mejiro31用の設定ファイルではありません。=This is not a Mejiro31 settings file.
キーマップ・入力設定・メジロ式の辞書を標準設定に戻します。よろしいですか？=Reset the keymap and input settings to their defaults?
現在の編集内容を読み込んだ設定で置き換えますか？=Replace your current edits with the imported settings?
接続するとキーボードの現在の設定を読み込み、編集中の内容を置き換えます。必要なら先に「書き出す」で保存してください。=Connecting loads the keyboard settings and replaces your edits. Export your current settings first if you want to keep them.
編集中の設定に反映しました。本体へ反映するには「キーボードに保存」を押してください。=Assignment updated. Select Save to keyboard to apply it to the device.
設定を読み込みました。キーボードへの書き込みはまだ行っていません。=Settings imported. Save to keyboard to apply them to the device.
Mejiro31の設定を読み込みました。変更後はロックを解除して保存してください。=Mejiro31 settings loaded. Unlock and save after making changes.
接続をキャンセルしました。=Connection canceled.
キーボードに保存し、読み戻して内容を確認しました。=Settings saved and verified on the keyboard.
デバイスが切断されました=Keyboard disconnected.
本体をロックしました。=Keyboard locked.
ロック解除をキャンセルしました。=Unlock canceled.
ロックを解除しました。変更内容を確認して「キーボードに保存」を押してください。=Keyboard unlocked. Review your changes and select Save to keyboard.
時間内にロックを解除できませんでした。もう一度お試しください。=Unlock timed out. Try again.
このプロファイルのUF2はまだ用意されていません。配布UF2はQWERTYです。代替配列は書き込み後、このサイトの設定から変更できます。=The UF2 is currently unavailable.
この組み合わせのUF2はまだ用意されていません。=The UF2 is currently unavailable.
UF2を取得できませんでした。再読み込みしてお試しください。=Could not fetch the UF2. Reload and try again.
UF2の検証に失敗しました。書き込まず、ファイルを再配置してください。=UF2 verification failed. Reload and download it again before flashing.
設定ファイルが大きすぎます。=The settings file is too large.
設定データを読み込めません。=Could not load configuration data.
オートセーブを開始するには本体のロックを解除してください。=Unlock the keyboard to start autosave.
通常入力／速記入力=Keyboard / Steno
PC側のJIS／US配列を切り替え=Switch host JIS / US layout
代替配列のオン／オフ=Toggle alternate layout
メジロ式／Plover=Mejiro / Plover
下のレイヤーにある同じ位置の割り当てを使います。=Uses the assignment at the same position on a lower layer.
通常のキーボード入力と、複数キーを同時に押す速記入力を切り替えます。=Switches between standard typing and chorded steno input.
PC側のキーボード配列に合わせ、記号の送信をJIS用とUS用で切り替えます。=Sends symbols for the selected host keyboard layout.
代替配列を有効または無効にします。=Enables or disables the selected alternate layout.
速記入力で、メジロ式の文字出力とPloverへのストローク送信を切り替えます。=Switches steno between Mejiro text output and sending strokes to Plover.
次のキー1回だけにShiftを適用します。=Applies Shift to the next key only.
キーボードを再起動し、ファームウェアの書き込みモードに入ります。=Restarts the keyboard in firmware flashing mode.
押している間だけこのレイヤーを使います。=Uses this layer while the key is held.
同時押し=Combo
キー=Key
押す=Press
離す=Release
`.trim().split("\n").map((line) => line.split("=")));

export function t(message) {
  return english ? translations.get(message) ?? message : message;
}

export function localizePage(doc) {
  if (!english) return;
  doc.documentElement.lang = "en";
  doc.querySelector('meta[name="description"]').content =
    "Configure your Mejiro31 keymap and download firmware.";
  doc.querySelector('[data-view="mejiro"]').hidden = true;
  doc.querySelector("#japanese-layout").closest("label").hidden = true;
  const profile = doc.getElementById("edit-profile");
  profile.closest("label").hidden = true;
  profile.querySelector('[value="jp"]')?.remove();
  profile.value = "en";
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const message = node.textContent.trim().replace(/\s+/g, " ");
    const translated = t(message);
    if (translated !== message) node.textContent = node.textContent.replace(node.textContent.trim(), translated);
  }
  for (const element of doc.querySelectorAll("[aria-label], [data-tip], [placeholder], img[alt]")) {
    for (const attr of ["aria-label", "data-tip", "placeholder", "alt"]) {
      if (element.hasAttribute(attr)) element.setAttribute(attr, t(element.getAttribute(attr)));
    }
  }
}
