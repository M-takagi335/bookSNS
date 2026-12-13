# 本ゆらり（仮称）

日本語の書籍を表紙から見つける個人向けアプリ。Node.js 22.18 以上と npm を使用。外部APIキー不要。

## 起動
```sh
npm ci
npm test
npm start
```
表示されたローカルURLを開く。npm run build は型チェック、schema.sql によるローカル catalog.sqlite の再生成、public への静的出力を行う。保存先はブラウザごとの localStorage。設定からJSONの保存・追加復元が可能。Edge がある環境では node ui.mjs で390pxと1280pxの動作を検証する。

## 追加と更新
- node ndl.mjs 中公新書 ブルーバックス で国立国会図書館サーチの国内書誌を取得。検索対象はタイトル・シリーズ。1語につき最大50件。FROM（開始年）、START（開始位置）を変更して続きへ。ISBNの検算と13桁への正規化後に20件ずつopenBDとGoogle Books Dynamic Linksを照会し、画像を逐次確認する。paper.json に1冊ずつ記録し再実行時は取得済みをスキップする。
- node apple.mjs 森博嗣 などで日本のApple Booksの電子版を著者・分野ごとに追加。1語最大14件。ストアIDで版を管理しISBNは推定しない。store.json に検索語単位で保存。node apple.mjs rank で日本の有料総合トップ100を、node charts.mjs で分野別の有料上位25件を取得。更新は手動で週1回程度を想定。順位順には表示しない。総合にはコミックも含む。隠れた本は取り込み済みランキング外かつ刊行年が5年以上前の本。
- 例として .env.example を .env にコピーし node --env-file=.env ndl.mjs 岩波新書 を実行できる。REFRESH=1 で再照会。通信失敗は最大3回試行し errors.log に記録。多発した場合は時間を空ける。同じファイルを更新する複数プロセスは同時実行しない。
- 更新後は npm test の件数と取得率を確認し、paper.json、charts.json、store.json を main に反映。Vercel は public のみを配信。削除依頼時は該当レコードを削除して再ビルド。画像本体はリポジトリに保存しない。
- データベースの正本は取り込み済みJSON。SQLiteは再作成可能。現行版は一覧を一括読み込みして条件変更時に抽選候補を作り、1作品につき抽選枠を1つに絞り、末尾交換で24件ずつ取り出す。抽選後に同一著者・出版社が連続しにくいよう表示順を調整する。10万冊規模への移行時はSQLiteをサーバーに置き、検索・候補IDとページ単位のデータ配信をサーバーに移すこと。ジャンルはNDCとストア分類やタイトルからの推定。書籍を開くと /api/summary がApple BooksのIDまたはopenBDのISBNで内容紹介を取得する。紙の本では書名・著者の一致する電子版の紹介文も利用する。紹介文はページを開いている間だけ保持し、確認済みフィルターはその範囲で機能する。取得できない場合は外部リンクを使用。node summary-ui.mjs で電子書籍と新書の表示を確認できる。書影の取得率は取り込み時の応答によるもので、後日のリンク切れやプレースホルダーは保証できない。

## データ提供元
[国立国会図書館作成書誌](https://ndlsearch.ndl.go.jp/help/sitepolicy)を加工。書影は[openBD](https://openbd.jp/terms/)と[Google Books](https://developers.google.com/books/docs/dynamic-links)をISBNで参照。[Apple Books](https://performance-partners.apple.com/search-api)の書籍紹介にはストアへのリンクを併設。[ランキング](https://rss.marketingtools.apple.com/)を利用。データは書籍紹介のみに使用。各提供元の利用条件に従い修正・削除を反映すること。Google Booksのリンク先は各カードの下に表示。Lucide アイコンのライセンスは /lucide.txt を参照。

noindex を送信するがアクセス制限はない。秘密情報を登録しないこと。


## リアルタイムの書籍発見
npm start で静的ファイルと /api/discover を同時に配信。Vercelでは同じ処理がFunctionとして動作する。初期データは通信待ちや障害時のために残してある。通常のフィードは初回、シャッフル、追加表示に合わせて先読みする。取得結果は「今見る」または次のページで最大16冊を優先表示する。十分な未表示分がある時や通信中は重ねて取得しない。端末には直近400件と本棚・履歴の書誌を保持し、バックアップにも保存済みの追加書誌を含める。画像は表示時に確認する。

国立国会図書館サーチOpenSearchの出版年、NDCまたはレーベル、開始位置を変えて取得し、ISBNから書影を照会する。取得できない場合や電子書籍指定時はApple Booksの分野検索も利用する。各サービスの収録状況と検索範囲による偏りがあり、全出版物に対する等確率の抽選ではない。話題の本はランキングから抽選し、文字検索と並べ替えは取り込み済み・端末内のデータを対象とする。node live.mjs で外部取得・書影表示・再訪時の保存を実際の通信で確認する。

