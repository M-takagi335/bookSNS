import { get, now, save } from "./fetch.mjs";
import { isbn } from "./isbn.mjs";
import fs from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { XMLParser } from "fast-xml-parser";
const file = "paper.json",
  db = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
const parse = new XMLParser({ ignoreAttributes: false, parseTagValue: false });
let terms = process.argv.slice(2);
for (const term of terms.length
  ? terms
  : [
      "ブルーバックス",
      "中公新書",
      "岩波新書",
      "ちくま新書",
      "講談社現代新書",
      "光文社新書",
      "河出文庫",
      "平凡社新書",
      "新潮文庫",
    ]) {
  try {
    let xml = await get(
      "https://ndlsearch.ndl.go.jp/api/opensearch?" +
        new URLSearchParams({
          dpid: "iss-ndl-opac",
          title: term,
          from: process.env.FROM || "2015",
          cnt: "50",
          idx: process.env.START || "1",
        }),
    );
    let items = [parse.parse(xml).rss.channel.item].flat().filter(Boolean);
    let rows = [];
    for (let x of items) {
      const field = (k) => [x[k]].flat().filter(Boolean),
        first = (k) => field(k)[0] || "";
      let key = isbn(
        field("dc:identifier").find((y) => y["@_xsi:type"] === "dcndl:ISBN")?.[
          "#text"
        ] || "",
      );
      if (!key || !x.link.startsWith("https://ndlsearch.ndl.go.jp/books/"))
        continue;
      let id = key.isbn13;
      if (db[id] && !process.env.REFRESH && db[id].status !== "retry") continue;
      let series = first("dcndl:seriesTitle"),
        ndc =
          field("dc:subject").find((y) => y["@_xsi:type"]?.includes("NDC"))?.[
            "#text"
          ] || "";
      let date = first("dcterms:issued")
        .split(".")
        .map((s) => s.padStart(2, "0"))
        .join("-");
      rows.push({
        ...key,
        id,
        title: x.title,
        author: first("dc:creator")
          .replace(/, \d{4}-.*/, "")
          .replaceAll(", ", ""),
        publisher: first("dc:publisher"),
        series,
        ndc,
        date,
        link: x.link,
        type: /新書|ブルーバックス/.test(series)
          ? "新書"
          : /文庫/.test(series)
            ? "文庫"
            : "",
        source: "国立国会図書館",
        created: db[id]?.created || now(),
      });
    }
    while (rows.length) {
      let batch = rows.splice(0, 20),
        ids = batch.map((x) => x.id);
      let open = JSON.parse(
        await get("https://api.openbd.jp/v1/get?isbn=" + ids.join(",")),
      );
      let g = await get(
        "https://books.google.com/books?bibkeys=" +
          ids.map((i) => "ISBN:" + i).join(",") +
          "&jscmd=viewapi&callback=foo",
      );
      let google = JSON.parse(g.slice(g.indexOf("{"), g.lastIndexOf("}") + 1));
      for (let b of batch) {
        let o = open.find((x) => x?.summary.isbn === b.id)?.summary.cover,
          a = google["ISBN:" + b.id];
        b.status = "missing";
        for (let u of [o, a?.thumbnail_url?.replace("zoom=5", "zoom=1")]) {
          if (
            !/^https:\/\/(cover\.openbd\.jp|books\.google\.com|www\.hanmoto\.com)\//.test(
              u,
            )
          )
            continue;
          await wait(450);
          try {
            if (await get(u, true)) {
              b.cover = u;
              b.status = "ok";
              if (u !== o) b.google = a.info_url;
              break;
            }
          } catch {
            b.status = "retry";
          }
        }
        db[b.id] = { ...b, updated: now() };
        save(file, db);
      }
      console.log(
        term,
        Object.keys(db).length,
        Object.values(db).filter((b) => b.cover).length,
      );
    }
  } catch (e) {
    console.error(term, e.message);
    fs.appendFileSync("errors.log", term + " " + e.message + "\n");
  }
  await wait(3000);
}
