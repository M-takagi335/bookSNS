import { XMLParser } from "fast-xml-parser";
import { isbn } from "../isbn.mjs";
import { classify, genres } from "../classify.mjs";
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const codes = {
  小説全般: "913",
  エッセイ: "914",
  科学: "4",
  歴史: "2",
  数学: "41",
  物理学: "42",
  宇宙: "44",
  生物学: "46",
  心理学: "14",
  日本史: "21",
  政治: "31",
  経済: "33",
  社会: "36",
  教育: "37",
  宗教: "16",
  "IT・テクノロジー": "007",
  "芸術・文化": "7",
  "言語・語学": "8",
  "医学・健康": "49",
  "哲学・思想": "10",
};
const years = new Date().getFullYear();
export function query(params) {
  let genre = params.get("genre"),
    type = params.get("type"),
    d = Number(params.get("decade"));
  let max = years - (params.has("old") ? 5 : 0);
  let lo = d >= 1980 && d <= max ? d : 1995;
  let year = String(
    lo +
      Math.floor(
        Math.random() * (Math.min(max, d === lo ? lo + 9 : max) - lo + 1),
      ),
  );
  let ndc =
    codes[genre] ||
    pick(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "913", "914"]);
  let q = {
    dpid: "iss-ndl-opac",
    cnt: "48",
    idx: String(
      1 +
        Math.floor(
          Math.random() * (ndc.length === 1 || ndc === "913" ? 650 : 90),
        ),
    ),
    from: year,
    until: year,
    ndc,
  };
  if (type === "新書" || type === "文庫") {
    delete q.ndc;
    q.title =
      type === "新書"
        ? pick([
            "中公新書",
            "岩波新書",
            "講談社現代新書",
            "ブルーバックス",
            "ちくま新書",
            "新潮新書",
          ])
        : pick(["文春文庫", "新潮文庫", "角川文庫", "講談社文庫"]);
    q.idx = String(1 + Math.floor(Math.random() * 85));
    q.from = String(Math.max(lo, +year - 2));
    q.until = String(Math.min(max, +year + 2));
  }
  return new URLSearchParams(q);
}
async function read(url, ms = 5500) {
  let r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw Error("HTTP " + r.status);
  return r.text();
}
export function parseBooks(xml) {
  const channel = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
  }).parse(xml).rss?.channel;
  const found = new Map();
  for (let x of [channel?.item].flat().filter(Boolean)) {
    const field = (k) => [x[k]].flat().filter(Boolean),
      first = (k) => String(field(k)[0] || "");
    let key = isbn(
      String(
        field("dc:identifier").find((y) => y["@_xsi:type"] === "dcndl:ISBN")?.[
          "#text"
        ] || "",
      ),
    );
    if (
      !key ||
      !/^https:\/\/ndlsearch\.ndl\.go\.jp\/books\//.test(x.link) ||
      typeof x.title !== "string" ||
      !/[一-龠ぁ-ヿ]/.test(x.title)
    )
      continue;
    let series = first("dcndl:seriesTitle"),
      ndc =
        field("dc:subject").find((y) => y["@_xsi:type"]?.includes("NDC"))?.[
          "#text"
        ] || "";
    let book = {
      ...key,
      id: key.isbn13,
      title: x.title,
      author: first("dc:creator")
        .replace(/, \d{4}-.*/, "")
        .replaceAll(", ", ""),
      publisher: first("dc:publisher"),
      series,
      ndc,
      date: first("dcterms:issued")
        .split(".")
        .map((x) => x.padStart(2, "0"))
        .join("-"),
      link: x.link,
      type: /新書|ブルーバックス/.test(series)
        ? "新書"
        : /文庫/.test(series)
          ? "文庫"
          : "",
      source: "国立国会図書館",
    };
    book.genres = classify(book, genres);
    found.set(book.id, book);
  }
  return [...found.values()];
}
async function lookup(rows) {
  const ids = rows.map((b) => b.id);
  if (!ids.length) return [];
  const [open, google] = await Promise.all([
    read("https://api.openbd.jp/v1/get?isbn=" + ids.join(","))
      .then(JSON.parse)
      .catch(() => []),
    read(
      "https://books.google.com/books?bibkeys=" +
        ids.map((i) => "ISBN:" + i).join(",") +
        "&jscmd=viewapi&callback=foo",
    )
      .then((g) => JSON.parse(g.slice(g.indexOf("{"), g.lastIndexOf("}") + 1)))
      .catch(() => ({})),
  ]);
  for (const b of rows) {
    const o = open?.find((x) => x?.summary?.isbn === b.id)?.summary.cover,
      a = google?.["ISBN:" + b.id];
    if (/^https:\/\/(cover\.openbd\.jp|www\.hanmoto\.com)\//.test(o))
      b.cover = o;
    else if (
      /^https:\/\/books\.google\.com\//.test(a?.thumbnail_url) &&
      /^https:\/\/books\.google\.com\//.test(a.info_url)
    ) {
      b.cover = a.thumbnail_url.replace("zoom=5", "zoom=1");
      b.google = a.info_url;
    }
  }
  return rows;
}
async function alternate(params) {
  let g = params.get("genre");
  let term =
    genres.includes(g) && g !== "小説全般"
      ? g
      : pick([
          "文学",
          "小説",
          "伝記",
          "民俗学",
          "文明",
          "美術",
          "自然科学",
          "経済",
          "文化史",
          "社会",
          "哲学",
          "エッセイ",
          "日本史",
          "物理学",
          "ミステリー",
          "宇宙",
          "生物学",
          "古典",
          "科学史",
          "言語学",
          "教育",
          "心理学",
        ]);
  let data = JSON.parse(
    await read(
      "https://itunes.apple.com/search?country=jp&media=ebook&limit=50&term=" +
        encodeURIComponent(term),
    ),
  );
  return data.results
    .filter(
      (x) =>
        /^https:\/\/books\.apple\.com\//.test(x.trackViewUrl) &&
        /^https:\/\/is\d+-ssl\.mzstatic\.com\//.test(x.artworkUrl100) &&
        x.artistName &&
        Number.isInteger(x.trackId) &&
        /[ぁ-ヿ]/.test(x.trackName) &&
        !/無料|試し読み|分冊|お試し/.test(x.trackName),
    )
    .map((x) => ({
      id: "a" + x.trackId,
      title: x.trackName,
      author: x.artistName,
      date: x.releaseDate.slice(0, 10),
      type: "電子書籍",
      source: "Apple Books",
      genres: classify({ title: x.trackName, raw: x.genres }, genres),
      link: x.trackViewUrl,
      cover: x.artworkUrl100.replace("100x100", "400x400"),
    }));
}
let busy,
  last = 0;
async function sample(params) {
  let books = [];
  if (params.get("type") !== "電子書籍") {
    try {
      books = await lookup(
        parseBooks(
          await read(
            "https://ndlsearch.ndl.go.jp/api/opensearch?" + query(params),
            10500,
          ),
        ).slice(0, 32),
      );
    } catch (e) {
      console.warn("NDL", e.message);
    }
  }
  if (
    !books.some((b) => b.cover) &&
    !["新書", "文庫"].includes(params.get("type"))
  )
    books.push(...(await alternate(params).catch(() => [])));
  return books;
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.writeHead(405).end();
  if (busy || Date.now() - last < 4000)
    return res.writeHead(429, { "Retry-After": "5" }).end();
  last = Date.now();
  try {
    busy = sample(new URL(req.url, "https://localhost").searchParams);
    let books = await busy;
    res
      .writeHead(books.length ? 200 : 503, {
        "Content-Type": "application/json; charset=utf-8",
      })
      .end(JSON.stringify(books));
  } finally {
    busy = null;
  }
}
