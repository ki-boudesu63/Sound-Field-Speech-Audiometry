# Sound Field Hearing Test

語音聴力検査ソフト (Electron + React + TypeScript + SQLite)。

## セットアップ (開発用)

1. Node.js 20 以上をインストール
2. 依存関係をインストール

```
npm install
```

3. 開発起動

```
npm run dev
```

## ビルド

```
npm run build
```

## 配布用 ZIP 生成 (Windows)

```
npm run dist
```

- `release/` に ZIP が生成されます。
- 他のPCでは ZIP を展開して中の `Sound Field Hearing Test.exe` を実行してください。

## データ保存場所

検査データは SQLite に保存されます。

- 例: `C:\Users\<ユーザー名>\AppData\Roaming\sound-field-hearing-test\hearing-test.db`

容量不足時は DB ファイルを別HDDへ移動し、
元の場所にシンボリックリンクを貼る運用が可能です。

## フォント

- `fonts/NotoSansJP-Regular.otf` を同梱しています。
- PDF 出力で日本語が必要なため、削除しないでください。
