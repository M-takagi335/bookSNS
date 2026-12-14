import { readNdc } from "./number-groups.mjs";
import fs from "node:fs";
import { unzipSync } from "fflate";
import { isbn } from "./isbn.mjs";
import { setTimeout as wait } from "node:timers/promises";
const page = await (
  await fetch("https://www.ndl.go.jp/data/data_service/jnb_product")
).text();
let links = [
  ...new Set(
    [
      ...page.matchAll(
        /href="(\/file\/data\/data_service\/jnb_product\/jmo\d+\.zip)"/g,
      ),
    ].map((m) => m[1]),
  ),
];
const db = fs.existsSync("national-ndc.tmp")
  ? JSON.parse(fs.readFileSync("national-ndc.tmp"))
  : {};
for (const path of links) {
  if (db[path]) continue;
  try {
    const r = await fetch("https://www.ndl.go.jp" + path, {
      signal: AbortSignal.timeout(18000),
    });
    if (!r.ok) throw Error(String(r.status));
    const zip = unzipSync(new Uint8Array(await r.arrayBuffer()));
    const file = Object.keys(zip).find((k) => k.endsWith("confirmation.txt"));
    const data = Buffer.from(zip[file]).toString("utf8");
    const rows = {};
    for (const row of data.split(/(?=^\d{9} 000 )/m)) {
      if (!row.includes(" 020 ") || !row.match(/^.{10}008 .*jpn/m)) continue;
      const key = isbn(row.match(/^.{10}020 .*\|a ([\dX-]+)/m)?.[1] || "");
      if (!key) continue;
      const series = row.match(/^.{10}490.*?\|a ([^|\n]+)/m)?.[1] || "";
      const ndc = readNdc(row);
      const year = row.match(/^.{10}008 +.{7}(\d{4})/m)?.[1] || "";
      const comic =
        /^.{10}0(?:84|90).*?\|a Y84/m.test(row) ||
        /^726\.1/.test(ndc) ||
        /コミック|マンガ|漫画|comics/i.test(series);
      rows[key.isbn13] = comic
        ? "x"
        : [
            year,
            ndc,
            /新書|ブルーバックス/.test(series)
              ? "s"
              : /文庫/.test(series)
                ? "b"
                : "",
          ].join(",");
    }
    db[path] = rows;
    console.log(path.slice(-13), Object.keys(rows).length);
    fs.writeFileSync("national-ndc.tmp", JSON.stringify(db));
  } catch (e) {
    console.warn(path, e.message);
  }
  await wait(1200);
}
