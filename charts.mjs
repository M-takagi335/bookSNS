import { get, now, save } from "./fetch.mjs";
import fs from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
const file = "charts.json";
const charts = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
for (const genre of [9031, 9009, 9015, 9019, 9008]) {
  try {
    const feed = JSON.parse(
      await get(
        "https://itunes.apple.com/jp/rss/toppaidebooks/limit=25/genre=" +
          genre +
          "/json",
      ),
    ).feed;
    let list = [];
    for (let [i, x] of feed.entry.entries()) {
      let id = "a" + x.id.attributes["im:id"],
        link = x.id.label,
        small = x["im:image"].at(-1).label;
      if (
        !link.startsWith("https://books.apple.com/") ||
        !/^https:\/\/is\d+-ssl\.mzstatic\.com\//.test(small)
      )
        continue;
      let cover = small.replace("0x170bb", "400x400bb");
      await wait(400);
      let status = "missing";
      try {
        if (await get(cover, true)) status = "ok";
        else if (await get(small, true)) {
          status = "ok";
          cover = small;
        }
      } catch {
        status = "retry";
      }
      list.push({
        id,
        link,
        status,
        cover: status === "ok" ? cover : "",
        title: x["im:name"].label,
        author: x["im:artist"].label,
        publisher: x["im:publisher"]?.label,
        raw: [x.category.attributes.label],
        date: x["im:releaseDate"].label.slice(0, 10),
        source: "Apple Books",
        type: "電子書籍",
        chart: genre,
        rank: i + 1,
        created: now(),
        updated: now(),
        rankDate: now(),
      });
    }
    if (list.length) {
      charts[genre] = list;
      save(file, charts);
      console.log(genre, list.length, list[0].raw);
    }
  } catch (e) {
    console.error(e.message);
  }
  await wait(4000);
}
