# streamdeck-herdr

Stream Deck から [herdr](https://herdr.dev)（ターミナル内エージェント・マルチプレクサ）のペイン操作を叩くプラグイン。

## ボタン構成（4ボタン）

| ボタン | 単押し | 長押し (500ms) |
|---|---|---|
| **Split** | 横並びに分割 `Ctrl+Alt+V` | 上下に分割 `Ctrl+Alt+H` |
| **Close** | フォーカスペインを閉じる `Ctrl+Alt+X` | — |
| **Swap** | 右のペインと入替 `Ctrl+Alt+L` | 下のペインと入替 `Ctrl+Alt+S` |
| **Herdr** | `herdr`↵ をタイプ（起動） | セッションをデタッチ `Ctrl+Alt+Q` |

## 必須: herdr 側のキーバインド設定

このプラグインはプレフィックス（`Ctrl+B`）方式ではなく **単発の `Ctrl+Alt+<key>` チョード**を送る。
`~/.config/herdr/config.toml` に以下の直接バインドが必要:

```toml
[keys]
split_vertical = "ctrl+alt+v"
split_horizontal = "ctrl+alt+h"
close_pane = "ctrl+alt+x"
swap_pane_right = "ctrl+alt+l"
swap_pane_down = "ctrl+alt+s"
detach = "ctrl+alt+q"
```

編集後は `herdr server reload-config` でホットリロード（ペイン・Ghosttyの再起動不要）。

> **キー選定の注意（Rectangle併用時）**: `Ctrl+Alt+<key>` は [Rectangle](https://rectangleapp.com) のデフォルトショートカットと同じ名前空間。Rectangle は `⌃⌥` + U/I/J/K/D/F/G/E/T/C・矢印・Return・`=`・`-` などをグローバルホットキーとして占有しており、これらに割り当てるとターミナルに届く前に横取りされる（当初の `ctrl+alt+minus` は Smaller に、`ctrl+alt+j` は Bottom Left に横取りされていた）。本プラグインの V/X/L/Q/H/S は衝突しない組み合わせを選んでいる。

## 安全ガード

フロントモストアプリが既知のターミナル（Ghostty / iTerm2 / WezTerm 等、大文字小文字を区別せず判定）でない場合はキーを送らない。

## ビルド

```sh
npm run install:all   # dev + runtime 依存のインストール
npm run build         # manifest + icons + rollup バンドル
npm run pack          # .streamDeckPlugin にパッケージ
open com.asuka.herdr.streamDeckPlugin  # インストール
```

アイコンは `scripts/make-icons.ts` が herdr ブランド（ペリウィンクル、エージェントステータスドット）で生成する。ボタン定義は `src/commands.ts` が単一のソース・オブ・トゥルース。

## クレジット

- `assets/herdr-logo.png` は [herdr](https://herdr.dev) プロジェクトの公式ロゴです（著作権は herdr プロジェクトに帰属）。本リポジトリは herdr の非公式コンパニオンプラグインであり、herdr プロジェクトとは無関係です。
