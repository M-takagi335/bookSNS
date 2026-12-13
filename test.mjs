import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { draw, match, work } from "./public/core.js";
import { isbn } from "./isbn.mjs";
let all = JSON.parse(fs.readFileSync("public/books.json"));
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
  const book = all.find((b) => b.isbn13 && b.title.includes(" : "));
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
