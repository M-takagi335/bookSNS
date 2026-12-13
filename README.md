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

初回・再読み込み・シャッフルごとに /api/discover が index/all.bin の全ISBNから暗号学的乱数で重複なく100件を抽出する。書誌と書影候補はopenBD、Google Booksに一括照会する。表示条件や漫画除外を適用し、作品の重複を除いて24冊ずつ表示する。スクロール時は残りの候補を使い切ったら再抽選。通常の「すべての本」でキーワード検索やランキングに切り替える処理はない。ISBN単位の抽選なので、複数版のある作品、メタデータや書影の有無で最終表示確率に差がある。

新書・文庫単独は国会図書館週次書誌でシリーズを確認できたISBNの部分集合を使う。ジャンル指定や文字検索、電子書籍指定では国会図書館・Apple Booksの絞り込み検索を利用する。話題の本は分野別ランキング。隠れた本は5年以上前の本から取得したランキングの同名作品を除く。

## ISBN索引の更新

node national.mjs で[国立国会図書館の週次JAPAN/MARC](https://www.ndl.go.jp/data/data_service/jnb_product)を順次解析。national.tmp に週単位で記録する。node make-index.mjs --refresh で[openBDの収録ISBN一覧](https://openbd.jp/)を更新し、9784から始まる検算済みISBNを重複排除し、週次書誌で判明した漫画等を除く。全件提供の全国書誌そのものではない。index/ の各binはISBN末尾9桁を符号なし32ビットのリトルエンディアンで昇順に格納する。書名・著者・表紙は含まない。件数は index/stats.json を参照。npm test 後に index/ をまとめて反映する。ビルドには索引の再取得不要。

文字検索も外部取得。絞り込みや並べ替えは取得した範囲に適用する。書誌のないときや通信エラー時には再取得ボタンを表示する。紹介文は詳細を開いたときだけ取得し、ページを閉じるまで保持する。

本棚・履歴と設定は端末内に保持する。旧版でIDのみ保存された本は本棚を開くと外部にIDを照会して書誌を復元する。提供元で見つからない場合も保存IDは残る。設定でJSON保存・復元が可能。noindexを設定しているがアクセス制限はない。

## テスト

Edge環境で node ui.mjs は通信失敗時の再試行と本棚を確認し、node live.mjs は初回・シャッフル・再読み込みの実通信を検証する。node summary-ui.mjs は検索と紹介文を確認する。test-books.json はテスト専用の実書誌で、配信・抽選には使わない。旧データ収集用のスクリプトは独立した手元の調査用で、結果はサイトに反映されない。

## データ提供元
[国立国会図書館作成書誌](https://ndlsearch.ndl.go.jp/help/sitepolicy)を加工。書影は[openBD](https://openbd.jp/terms/)と[Google Books](https://developers.google.com/books/docs/dynamic-links)をISBNで参照。[Apple Books](https://performance-partners.apple.com/search-api)の書籍紹介にはストアへのリンクを併設。[ランキング](https://rss.marketingtools.apple.com/)を利用。データは書籍紹介のみに使用。各提供元の利用条件に従い修正・削除を反映すること。Google Booksのリンク先は各カードの下に表示。Lucide アイコンのライセンスは /lucide.txt を参照。

## 分類と内容紹介
漫画は検索元のジャンル、NDC・NDLC、書名やシリーズで判別して候補から除外。以前に端末で保存した書誌を消す処理はない。小説とエッセイは大分類だけで判定せず、詳細ジャンル、書誌分類、提供された紹介文を参照する。メタデータの不足により誤分類や表示漏れがあり得る。
紙の本の内容紹介にはopenBD、著者と書名を照合したApple Books電子版を使用する。紹介文がないときは同名・著者一致の日本語版Wikipediaの作品概要を探す。Wikipediaの抜粋はリンク先の各記事の寄稿者によるもので、[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)で提供される。

新書は国会図書館のシリーズと、Apple Booksの書名・紹介文の末尾にあるレーベル表記から判定する。新書と科学・歴史等は同時に選べる。小説系のジャンルと新書のボタンを続けて押すと、最後に押した条件に切り替える。通常モードでは絞り込み結果が空のときに一度再試行する。node genre-ui.mjs で新書と複数のジャンル切り替えを実際の通信で確認できる。

## 漫画の除外
[メディア芸術データベース・データセット v1.2.22](https://github.com/mediaarts-db/dataset/releases/tag/1.2.22)（独立行政法人国立美術館 国立アートリサーチセンター）のマンガ単行本 cm101 を加工して作成。node comic-index.mjs で ISBN-10 を13桁に正規化し、9784 始まりのISBNを index/comics.bin に格納する。版を更新するときはスクリプトのリリース番号と cm101.tmp キャッシュ名を一緒に変更し、続いて node make-index.mjs を実行する。npm test で全抽選索引との共通ISBNが0件であることを確認。国会図書館の検索とopenBD照会時にもISBNとレーベルを確認し、Apple Booksではジャンルや書名などから判定する。未収録の作品や分類漏れには対応しきれない場合がある。
