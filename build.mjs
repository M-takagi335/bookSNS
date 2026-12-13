import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { genres } from "./public/core.js";
const db = new DatabaseSync("catalog.sqlite");
db.exec(fs.readFileSync("schema.sql", "utf8"));
let keys = db
  .prepare("pragma table_info(books)")
  .all()
  .map((x) => x.name);
let insert = db.prepare(
  "INSERT INTO books VALUES(" + keys.map(() => "?") + ")",
);
let apple = JSON.parse(fs.readFileSync("store.json"));
const charts = JSON.parse(fs.readFileSync("charts.json"));
for (const b of Object.values(charts).flat()) {
  const old = apple.books[b.id];
  if (!old || !old.rank)
    apple.books[b.id] = {
      ...b,
      raw: [...b.raw, ...(old?.raw || [])],
      cover: b.cover || old?.cover,
      status: old?.cover ? "ok" : b.status,
    };
}
const paper = JSON.parse(fs.readFileSync("paper.json"));
db.exec("BEGIN");
for (let b of Object.values({ ...apple.books, ...paper })) {
  // Non-Japanese editions encountered in the JP storefront.
  if (
    /^(希望之線|空洞的十字架|魔力的胎動|名偵探的守則|祈念之樹|拉普拉斯的魔女|数学史鉴|社会学的想象力|迷人的生物学|山茶花文具店)$/.test(
      b.title,
    )
  )
    continue;
  let t = [b.title, ...(b.raw || [])].join(" "),
    n = b.ndc || "";
  let tags = genres.filter(
    (g) => g !== "その他" && g.split("・").some((p) => t.includes(p)),
  );
  for (let [g, re] of Object.entries({
    小説全般: /小説|文学|(?<!ノン)フィクション|^913/,
    科学: /科学|物理|数学|宇宙|生物|^4/,
    歴史: /歴史|日本史|世界史|^2/,
    ビジネス: /経営|ビジネス/,
    ミステリー: /推理|ミステリ/,
    エッセイ: /随筆|エッセイ|^914/,
    教養: /哲学|社会|政治|科学|経済|歴史|^[1-4]/,
    数学: /^41/,
    宇宙: /^44/,
    物理学: /^42/,
    生物学: /^46/,
    "医学・健康": /^49/,
    経済: /^33/,
    政治: /^31/,
    社会: /^36/,
    日本史: /^21/,
    "哲学・思想": /^1[0-3]/,
    心理学: /^14/,
    宗教: /^1[6-9]/,
    世界史: /^20|^2[2-7]/,
    教育: /^37/,
    "言語・語学": /^8/,
    "芸術・文化": /^7/,
    "IT・テクノロジー": /^007|人工知能|コンピュータ/,
    ノンフィクション: /^916/,
    その他: /マンガ/,
  }))
    if (re.test(n + " " + t)) tags.push(g);
  b.genres = JSON.stringify(tags.length ? [...new Set(tags)] : ["分類不明"]);
  if (b.rank && !b.rankDate) b.rankDate = apple.done.rank;
  insert.run(...keys.map((k) => b[k] ?? null));
}
db.exec("COMMIT");
const rows = db
  .prepare("select * from books")
  .all()
  .map((b) => ({
    ...b,
    genres: JSON.parse(b.genres),
    google: b.cover?.includes("books.google.com") ? paper[b.id].google : null,
  }));
fs.writeFileSync(
  "public/books.json",
  JSON.stringify(rows, (k, v) => v ?? undefined),
);
console.table(
  db
    .prepare(
      "select type,count(*) total,count(cover) covers,round(100.0*count(cover)/count(*),1) pct from books group by type union all select '総計',count(*),count(cover),round(100.0*count(cover)/count(*),1) from books",
    )
    .all(),
);
let icons =
  "book-open library shuffle search settings-2 heart house flame sprout x arrow-up-right check moon bookmark history sliders-horizontal chevron-down".split(
    " ",
  );
fs.writeFileSync(
  "public/icons.svg",
  '<svg xmlns="http://www.w3.org/2000/svg">' +
    icons
      .map(
        (i) =>
          '<symbol id="' +
          i +
          '" viewBox="0 0 24 24">' +
          fs
            .readFileSync(
              "node_modules/lucide-static/icons/" + i + ".svg",
              "utf8",
            )
            .split(/<svg[^>]+>/)[1]
            .split("</svg>")[0] +
          "</symbol>",
      )
      .join("") +
    "</svg>",
);
fs.copyFileSync("node_modules/lucide-static/LICENSE", "public/lucide.txt");
