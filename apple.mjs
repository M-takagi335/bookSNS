import { get, now, save } from "./fetch.mjs";
import fs from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
const file = "store.json",
  db = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file))
    : { books: {}, done: {} };
const terms =
  "東野圭吾 森博嗣 湊かなえ 辻村深月 三浦しをん 恩田陸 村田沙耶香 宮沢賢治 伊坂幸太郎 星新一 小川洋子 青山美智子 小野不由美 米澤穂信 宮部みゆき 村上春樹 小川糸 西加奈子 京極夏彦 角田光代 夏目漱石 有川浩 海外文学 純文学 現代思想 科学史 心理学 宇宙論 数学史 日本史 世界史 行動経済学 社会学 芸術史 物理学 生物学 エッセイ 言語学 民俗学 ビジネス 教育学 医学 哲学 宗教 政治学 人工知能".split(
    " ",
  );
const args = process.argv.slice(2);
for (const term of args.length ? args : ["rank", ...terms]) {
  if (term !== "rank" && db.done[term] && !process.env.REFRESH) continue;
  try {
    let rank = term === "rank";
    let data = JSON.parse(
      await get(
        rank
          ? "https://rss.marketingtools.apple.com/api/v2/jp/books/top-paid/100/books.json"
          : "https://itunes.apple.com/search?country=jp&media=ebook&limit=60&term=" +
              encodeURIComponent(term),
      ),
    );
    if (rank) for (let b of Object.values(db.books)) delete b.rank;
    let count = 0;
    for (const [i, x] of (rank ? data.feed.results : data.results).entries()) {
      let id = "a" + (x.id || x.trackId),
        title = x.trackName || x.name,
        author = x.artistName,
        genres = x.genres.map((g) => g.name || g),
        link = x.trackViewUrl || x.url;
      if (
        !x.artworkUrl100 ||
        !link?.startsWith("https://books.apple.com/") ||
        !author ||
        !/[一-龠ぁ-んァ-ヶ]/.test(title) ||
        /試し読み|無料|ライト版|合本|お試し|分冊|目録|ダイジェスト|サンプル/.test(
          title,
        ) ||
        (!rank &&
          (/マンガ|コミック/.test(genres) ||
            (!author.includes(term) &&
              !title.includes(term) &&
              !genres.includes(term))))
      )
        continue;
      if (db.books[id] && !rank && db.books[id].status === "ok") continue;
      const small = x.artworkUrl100,
        cover = small.replace(/\d+x\d+bb/, "400x400bb");
      if (!/^https:\/\/is\d+-ssl\.mzstatic\.com\//.test(cover)) continue;
      let status = "missing",
        url = "";
      try {
        for (let u of new Set([cover, small])) {
          await wait(300);
          if (await get(u, true)) {
            url = u;
            status = "ok";
            break;
          }
        }
      } catch {
        status = "retry";
      }
      let date = now();
      db.books[id] = {
        id,
        title,
        author,
        link,
        raw: genres,
        date: x.releaseDate.slice(0, 10),
        type: "電子書籍",
        cover: url,
        status,
        source: "Apple Books",
        created: db.books[id]?.created || date,
        updated: date,
        ...(rank
          ? { rank: i + 1 }
          : db.books[id]?.rank
            ? { rank: db.books[id].rank }
            : {}),
      };
      if (++count >= (rank ? 100 : 14)) break;
    }
    console.log(term, count);
    db.done[term] = now();
    save(file, db);
  } catch (e) {
    console.error(term, e.message);
  }
  await wait(3600);
}
