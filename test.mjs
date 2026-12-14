import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { draw, match, work } from "./public/core.js";
import { isbn } from "./isbn.mjs";
let all = JSON.parse(fs.readFileSync("test-books.json"));
test("ISBN", () => {
  assert.equal(isbn("４-１２-１０１０６２-０").isbn13, "9784121010629");
  assert(!isbn("9784167110124"));
});
test("検索", () => {
  for (let t of ["東野 圭吾", "森博嗣", "中公新書", "ﾌﾞﾙｰﾊﾞｯｸｽ"])
    assert(
      all.some((b) => match(b, t, "", "")),
      t,
    );
  assert(all.some((b) => match(b, "", "科学", "新書")));
});
test("抽選分布と重複", () => {
  let a = all.slice(0, 5),
    counts = a.map(() => 0);
  for (let i = 0; i < 10000; i++)
    counts[a.indexOf(draw([...a], new Set(), 1)[0])]++;
  assert(counts.every((n) => n > 1700 && n < 2300));
  let seen = new Set(),
    pool = all.concat(all),
    n = 0;
  while (pool.length) n += draw(pool, seen).length;
  assert.equal(n, new Set(all.map(work)).size);
});

import { query, parseBooks } from "./api/discover.js";
test("国会図書館の検索条件", () => {
  const p = query(
    new URLSearchParams({ genre: "科学", decade: "2010", old: "1" }),
  );
  assert.equal(p.get("ndc"), "4");
  assert(+p.get("from") >= 2010 && +p.get("until") <= 2019);
  assert(+p.get("idx") >= 1);
  assert.deepEqual(parseBooks("<rss><channel/></rss>"), []);
});

import { plain, matchEdition } from "./api/summary.js";
test("内容紹介を安全に整形し、別の巻や著者を除く", () => {
  assert.equal(plain("<b>本</b><br>紹介<script>alert(1)</script>"), "本\n紹介");
  const book = all.find((b) => b.isbn13);
  const items = [
    {
      trackName: book.title.replace(" : ", " "),
      artistName: book.author,
      description: true,
    },
  ];
  assert(matchEdition(items, book.title, book.author));
  assert(!matchEdition(items, book.title + " 2", book.author));
  assert(!matchEdition(items, book.title, book.author + "編"));
});

import { isComic, excludeApple } from "./api/discover.js";
test("一般漫画を含めて検索・ランキング・国会図書館の漫画を除外", () => {
  for (const x of [
    { genreIds: ["9026"] },
    { genres: ["マンガ／グラフィックノベル"] },
    { trackName: "まんがで読む" },
    { category: { attributes: { term: "Comics & Graphic Novels" } } },
  ])
    assert(excludeApple(x));
  for (const x of [
    "726.1",
    "Y84-R20144",
    "ヤングチャンピオン・コミックス",
    "４コマ",
  ])
    assert(isComic(x));
  assert(!excludeApple({ trackName: "白夜行", genres: ["小説／文学"] }));
  const xml =
    '<rss><channel><item><title>白夜行</title><link>https://ndlsearch.ndl.go.jp/books/test</link><dc:identifier xsi:type="dcndl:ISBN">9784065432723</dc:identifier><dc:subject xsi:type="dcndl:NDC10">726.1</dc:subject></item></channel></rss>';
  assert.equal(parseBooks(xml).length, 0);
  assert.equal(parseBooks(xml.replace("726.1", "913.6")).length, 1);
});
test("改版の紹介を許可し、漫画版・他の巻・同名異著者は除外", () => {
  const t = "アーロン収容所 : 西欧ヒューマニズムの限界";
  const x = {
    artistName: "会田雄次",
    trackName: "アーロン収容所 改版 西欧ヒューマニズムの限界",
    description: true,
  };
  assert(matchEdition([x], t, "会田, 雄次"));
  assert(!matchEdition([{ ...x, genres: ["マンガ"] }], t, "会田雄次"));
  assert(!matchEdition([x], t + " 2", "会田雄次"));
  assert(!matchEdition([x], t, "東野圭吾"));
});

import { classify, genres } from "./classify.mjs";
test("小説／文学の大分類とエッセイを小説扱いしない", () => {
  const tags = (b) =>
    classify({ title: "", raw: ["小説／文学"], ...b }, genres);
  for (const b of [
    { raw: ["小説／文学", "エッセイ", "ロマンス"] },
    { ndc: "914.6" },
    { title: "随筆集" },
    { description: "小説家がつづるエッセー集" },
    { raw: ["歴史小説", "エッセイ"] },
  ]) {
    assert(tags(b).includes("エッセイ"));
    assert(!tags(b).includes("小説全般"));
    assert(!tags(b).includes("歴史・時代小説"));
  }
  for (const b of [
    {},
    { raw: ["ノンフィクション"] },
    { title: "日記" },
    { title: "小説の書き方" },
  ])
    assert(!tags(b).includes("小説全般"));
  for (const b of [
    { ndc: "913.6" },
    { raw: ["短編小説"] },
    { description: "待望の長篇小説。" },
    { ndc: "933.7" },
  ])
    assert(tags(b).includes("小説全般"));
});

import { edition } from "./api/discover.js";
test("新書はレーベル表記から識別し、他の本の引用は除く", () => {
  assert.equal(edition("星野源論(新潮新書)").type, "新書");
  assert.equal(edition("演劇入門", "（講談社現代新書）").type, "新書");
  assert.equal(
    edition("演劇入門", "他の著作（講談社現代新書）で紹介").type,
    "電子書籍",
  );
  assert.equal(edition("新書の歴史").type, "電子書籍");
});
test("ミステリーと科学新書を狙って取得", () => {
  const p = query(new URLSearchParams({ genre: "ミステリー" }));
  assert(p.has("any") && !p.has("ndc"));
  assert.equal(
    query(new URLSearchParams({ genre: "科学", type: "新書" })).get("title"),
    "ブルーバックス",
  );
  assert(
    classify({ title: "", description: "本格推理小説" }, genres).includes(
      "ミステリー",
    ),
  );
});

import { indexFor } from "./api/discover.js";
import { sampleIds, fromOpenBD } from "./lottery.mjs";
test("通常と新書・文庫はISBNから抽選。検索とランキングは別経路", () => {
  for (const [type, index] of [
    ["", "all"],
    ["新書", "shinsho"],
    ["文庫", "bunko"],
  ]) {
    assert.equal(indexFor(new URLSearchParams({ type })), index);
    const ids = sampleIds(index);
    assert.equal(new Set(ids).size, 100);
    assert(ids.every((id) => isbn(id)?.isbn13 === id));
  }
  for (const q of ["rank=1", "q=本", "genre=ミステリー"])
    assert.equal(indexFor(new URLSearchParams(q)), null);
});
test("索引の順序、重複、総数を検査", () => {
  const stats = JSON.parse(fs.readFileSync("index/stats.json"));
  assert(stats.all > 1000000);
  for (const name of ["all", "shinsho", "bunko"]) {
    const data = fs.readFileSync("index/" + name + ".bin");
    assert.equal(data.length, stats[name] * 4);
    let last = -1;
    for (let i = 0; i < data.length; i += 4) {
      const n = data.readUInt32LE(i);
      if (n <= last || n >= 1e9) throw Error("invalid ISBN index");
      last = n;
    }
  }
});
test("新書のシリーズ番号をタイトルに追加しない", () => {
  const summary = {
    isbn: "9784121800039",
    title: "アーロン収容所",
    series: "中公新書",
    volume: "123",
  };
  assert.equal(fromOpenBD({ summary }, isComic).title, summary.title);
  assert(
    !fromOpenBD({ summary: { ...summary, series: "コミックス" } }, isComic),
  );
});

import { comicISBN } from "./lottery.mjs";
test("略称・英字レーベルとシリーズ表記のない漫画を除外", () => {
  for (const label of [
    "アフタヌーンＫＣ",
    "マガジンZ KC",
    "KCDX",
    "Beam comix",
    "Flex comix",
    "MFC",
    "ヤンマガKC",
  ])
    assert(isComic(label), label);
  assert(comicISBN("9784063492682"));
  assert(comicISBN("9784757707313"));
  assert(!comicISBN("9784065432723"));
  assert(!isComic("講談社現代新書", "小学館文庫"));
});
test("抽選用の全索引に漫画単行本ISBNを含めない", () => {
  const comics = fs.readFileSync("index/comics.bin");
  assert(comics.length / 4 > 300000);
  for (const name of ["all", "shinsho", "bunko"]) {
    const data = fs.readFileSync("index/" + name + ".bin");
    let j = 0;
    for (let i = 0; i < data.length; i += 4) {
      const id = data.readUInt32LE(i);
      while (j < comics.length && comics.readUInt32LE(j) < id) j += 4;
      if (j < comics.length && comics.readUInt32LE(j) === id)
        throw Error("comic in " + name);
    }
  }
});

import { detailsFor } from "./lottery.mjs";
import { readNdc, subjects } from "./number-groups.mjs";
test("JAPAN/MARCの084からNDCだけを抽出", () => {
  assert.equal(
    readNdc(
      "000000520 084   |a KH971 |2 kktb\n000000520 084   |a 913.6 |2 njb/10",
    ),
    "913.6",
  );
  assert(!subjects["小説全般"].test("914.6"));
  assert(subjects["小説全般"].test("933.7"));
});
test("小説と随筆は重複せず新書の形式とNDCは独立", () => {
  const stats = JSON.parse(fs.readFileSync("index/stats.json"));
  for (const genre of ["小説全般", "エッセイ", "科学", "歴史"]) {
    const key = indexFor(new URLSearchParams({ genre }));
    assert.equal(key, "ndc:" + genre + ":");
    const ids = sampleIds(key, Infinity);
    assert.equal(ids.length, stats.counts[genre]);
    assert(ids.length > 0);
    assert(ids.every((id) => subjects[genre].test(detailsFor(id).ndc)));
  }
  const science = sampleIds(
    indexFor(new URLSearchParams({ type: "新書", genre: "科学" })),
    Infinity,
  );
  assert(
    science.length > 0 &&
      science.every(
        (id) =>
          detailsFor(id).type === "新書" && detailsFor(id).ndc.startsWith("4"),
      ),
  );
});
