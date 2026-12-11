# GALLERY DOT「AFTER IMAGE」LP

GALLERY DOT 10周年記念展「AFTER IMAGE」（2026年12月10日〜26日）の告知ページと来場予約ページです。
HTML / CSS / Vanilla JavaScript。ビルドは不要です。

**現在の設定は本番モードです。予約ページから送信した内容は、実際の予約として扱われます。**

## ファイル構成

```
.
├── index.html            展覧会ページ（LP本体）
├── reserve.html          予約ページ（入力 → 確認 → 完了）
├── ticket.html           予約番号・QRコードの再表示
├── privacy.html          個人情報の取扱い・利用規約
├── css/
│   └── style.css         全ページの見た目
├── js/
│   ├── config.js         接続設定、開催情報、イベント、作家
│   ├── common.js         共通処理（日付、画面部品、QRコード描画、予約内容の表示）
│   ├── api.js            予約データの送受信（テスト／本番／受付停止の切り替え）
│   ├── main.js           index.html の表示（イベント、作家、追従ボタンなど）
│   ├── reserve.js        reserve.html の入力チェックと送信
│   ├── ticket.js         ticket.html の表示
│   ├── form.js           旧・LP内フォーム用。どのページからも読み込んでいません
│   └── vendor/
│       ├── qrcode.js             QRコード生成ライブラリ
│       └── LICENSE-qrcode.txt    上記のライセンス
├── assets/img/           写真、ロゴ、OGP画像、favicon
├── robots.txt
├── sitemap.xml
└── .nojekyll             GitHub Pages で Jekyll の処理を止めるための空ファイル
```

## 接続設定（`js/config.js`）

| 項目 | 現在の値 | 意味 |
|---|---|---|
| `mode` | `"production"` | `"production"` は本番、`"test"` はブラウザ内保存のみ |
| `gasUrl` | 設定済み | 予約の送信先URL |
| `legalReady` | `true` | 個人情報の取扱いの確定を示すスイッチ。**現在の `true` は受付を続けるための設定で、本文は主催者の確認前です** |

`js/api.js` は次のように切り替わります。

| 条件 | 動作 |
|---|---|
| `mode` が `"test"` | ブラウザ内（localStorage）に保存。送信もメールもしません。画面にテストモードの帯が出ます |
| `mode` が `"production"` で、`gasUrl` が `https://script.google.com/` で始まり、`legalReady` が `true` | 送信先へ予約を送ります（現在の状態） |
| `mode` が `"production"` で、上の条件が欠けている | 予約ページは「受付は準備中」になります |

本番では、予約の受付可否・空き状況は送信先のサーバーが判定します。
`config.js` のイベント情報を直しても受付判定は変わらないため、サーバー側の設定もあわせて更新してください。

## 手元で確認する

本番モードのまま手元で予約を送信すると、**実際の予約になります**。
動作を試すときは、先に `js/config.js` の `mode` を `"test"` に変えてください。**公開する前に `"production"` へ戻します。**

このフォルダで `python3 -m http.server 8000` を実行し、http://localhost:8000 を開きます。
テストモードの予約は、開発者ツール > Application > Local Storage > `gd_test_reservations_v1` に保存されます。

## GitHub Pages で公開する

1. リポジトリの一番上の階層に、このフォルダの中身をアップロードします。`.nojekyll` は隠しファイルなので、漏れていないか確認してください。
2. Settings > Pages > Build and deployment で「Deploy from a branch」を選び、`main` / `(root)` を指定して保存します。
3. 反映後、公開URLで表示と予約ページへの移動を確認します。

公開URL：https://belltree58219-hub.github.io/gallery-dot-lp/

## 公開URLを変える場合

次の箇所を書き換えてください。

- `index.html` の `canonical`、`og:url`、`og:image`、`twitter:image`
- `robots.txt` の `Sitemap`
- `sitemap.xml` の `loc`
- 予約の確認メールに載せるチケットページのURL（サーバー側の設定）

`reserve.html`、`ticket.html`、`privacy.html` は `noindex`（検索結果に出さない）です。
プロジェクトサイト（`/gallery-dot-lp/` のような下層URL）に置いた `robots.txt` は、検索エンジンには読まれません。

## 公開前に確認すること

- `privacy.html` の本文を主催者が確認したか
- 住所・電話番号・メールアドレスが正式なものか（`js/config.js` と `index.html`）
- 「詳細は準備中」「（準備中）」と表示される項目をそのまま公開してよいか
- SNSアイコン（Instagram・LINE・X・公式HP）は、`js/config.js` にURLが入るまで押せない状態（薄い表示）です
- フォント（Noto Serif JP・Noto Sans JP）を Google Fonts から読み込んでいます。外部サービスへの通信が発生するため、`privacy.html` への記載の要否を主催者が確認してください
