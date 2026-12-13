import fs from "node:fs";
import { isbn } from "./isbn.mjs";
import { comicISBN } from "./lottery.mjs";
const path = "coverage.tmp";
if (!fs.existsSync(path) || process.argv.includes("--refresh")) {
  const r = await fetch("https://api.openbd.jp/v1/coverage", {
    signal: AbortSignal.timeout(90000),
  });
  if (!r.ok) throw Error("coverage " + r.status);
  const list = await r.json();
  if (!Array.isArray(list) || list.length < 100000)
    throw Error("Incomplete ISBN list");
  fs.writeFileSync(path, JSON.stringify(list));
}
const weeks = JSON.parse(fs.readFileSync("national.tmp"));
const national = Object.assign(
  {},
  ...Object.keys(weeks)
    .sort()
    .map((k) => weeks[k]),
);
const list = JSON.parse(fs.readFileSync(path));
const unique = new Set();
const flagged = new Set(
  Object.values(weeks).flatMap((w) =>
    Object.keys(w).filter((k) => w[k] === "x"),
  ),
);
let madbRemoved = 0,
  removed = 0,
  matched = 0;
for (const value of list) {
  if (!/^9784\d{9}$/.test(value) || !isbn(value)) continue;
  if (comicISBN(value)) {
    madbRemoved++;
    continue;
  }
  if (flagged.has(value)) {
    removed++;
    continue;
  }
  if (national[value]) matched++;
  unique.add(Number(value.slice(4)));
}
const keys = [...unique].sort((a, b) => a - b);
if (keys.length < 1000000) throw Error("Incomplete index");
fs.mkdirSync("index", { recursive: true });
function write(name, rows) {
  const bytes = Buffer.alloc(rows.length * 4);
  rows.forEach((x, i) => bytes.writeUInt32LE(x, 4 * i));
  fs.writeFileSync("index/" + name + ".bin", bytes);
  return rows.length;
}
const subset = (code) =>
  keys.filter((k) =>
    national["9784" + String(k).padStart(9, "0")]?.endsWith("," + code),
  );
const stats = {
  updated: new Date().toISOString(),
  coverage: list.length,
  weeks: Object.keys(weeks).length,
  matched,
  removed,
  madbRemoved,
  all: write("all", keys),
  shinsho: write("shinsho", subset("s")),
  bunko: write("bunko", subset("b")),
};
fs.writeFileSync("index/stats.json", JSON.stringify(stats, null, 2));
console.log(stats);
