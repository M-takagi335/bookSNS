# 本ゆらり（仮称）

日本語の書籍を表紙から見つける個人向けアプリ。Node.js 22.18 以上と npm を使用。外部APIキー不要。

## 起動
```sh
npm ci
npm test
npm start
```
http://127.0.0.1:3000 を開く。Vercel は public と api/ を配信する。ビルド時に書籍の一覧を生成しない。

## 取得の仕組み

初回・再読み込み・シャッフル時に /api/discover をキャッシュなしで呼び出す。スクロール時は今回の候補を24冊ずつ表示し、使い切ったら次を取得する。通常は国立国会図書館サーチの出版年・NDC・取得位置とApple Booksの分野を抽選し、返された候補から作品の重複を除いて抽選する。新書や文庫はシリーズ名を使う。全出版物の等確率抽選ではなく、収録状況・検索順位・書影の有無で偏りが生じる。話題の本は取得時の分野別有料ランキングから抽選する。隠れた本は5年以上前の本から取得できたランキング掲載IDを除く。

文字検索も外部取得。絞り込みや並べ替えは取得した範囲に適用する。書誌のないときや通信エラー時には再取得ボタンを表示する。紹介文は詳細を開いたときだけ取得し、ページを閉じるまで保持する。

本棚・履歴と設定は端末内に保持する。旧版でIDのみ保存された本は本棚を開くと外部にIDを照会して書誌を復元する。提供元で見つからない場合も保存IDは残る。設定でJSON保存・復元が可能。noindexを設定しているがアクセス制限はない。

## テスト

Edge環境で node ui.mjs は通信失敗時の再試行と本棚を確認し、node live.mjs は初回・シャッフル・再読み込みの実通信を検証する。node summary-ui.mjs は検索と紹介文を確認する。test-books.json はテスト専用の実書誌で、配信・抽選には使わない。旧データ収集用のスクリプトは独立した手元の調査用で、結果はサイトに反映されない。

## データ提供元
[国立国会図書館作成書誌](https://ndlsearch.ndl.go.jp/help/sitepolicy)を加工。書影は[openBD](https://openbd.jp/terms/)と[Google Books](https://developers.google.com/books/docs/dynamic-links)をISBNで参照。[Apple Books](https://performance-partners.apple.com/search-api)の書籍紹介にはストアへのリンクを併設。[ランキング](https://rss.marketingtools.apple.com/)を利用。データは書籍紹介のみに使用。各提供元の利用条件に従い修正・削除を反映すること。Google Booksのリンク先は各カードの下に表示。Lucide アイコンのライセンスは /lucide.txt を参照。
