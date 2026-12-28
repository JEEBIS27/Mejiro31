# Mejiro31 QMK/Vial v0.6.0

Mejiro31 の QMK/Vial 版です。JP・EN ともに Mejiro Engine v0.3.1 を使用します。設定スタジオでの標準配布は RMK 版です。書き込みの前に現在の設定を JSON に書き出してください。

## 入力方法の変更

- 両手入力の助詞を左右の親指で指定します。直前の語にかかわらず、`nk-t` は「へ」、`nk-nk` は「か」、`ntk-` は「な」です。
- 動詞は `#` の有無によらず同じ配置で活用します。複合動詞や敬語の扱いを改善し、後から過去・丁寧などの活用を重ねられます。
- 録音マクロを廃止しました。出力モードの切り替えは `#-*`、IME ON は `#-t*`、別システムへの切り替えと IME OFF は `#-k*` です。Ctrl＋Enter は `#k-n*`、Shift＋Enter は `#n-n*` です。
- `#-n`、`#n-`、`#n-n` はそれぞれ F6、F7、F8 です。

[入力ガイド](https://github.com/JEEBIS27/Mejiro_Engine/blob/v0.3.1/docs/mejiro-guide.md) · [助詞配列表](https://github.com/JEEBIS27/Mejiro_Engine/blob/v0.3.1/docs/specification.md#両手モードの助詞表)
