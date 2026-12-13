import { convert } from "html-to-text";
import { isbn } from "../isbn.mjs";
import { excludeApple } from "./discover.js";
export function plain(html) {
  return typeof html !== "string"
    ? ""
    : convert(html, {
        wordwrap: false,
        selectors: [
          { selector: "img", format: "skip" },
          { selector: "a", options: { ignoreHref: true } },
        ],
      }).trim();
}
const norm = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s:・「」『』“”]/g, "");
const edition = (s) =>
  norm(
    s
      .normalize("NFKC")
      .replace(
        /(?:【|\()?(?:新装版|改版|文庫版|電子版|新版|改訂版|増補版|完全版|新潮文庫|文春文庫|講談社文庫|角川文庫|中公新書|岩波新書|ブルーバックス)(?:】|\))?/g,
        "",
      ),
  );
const person = (s) =>
  norm(
    s
      .replace(/[,，]?\s*\d{4}[-–]\d{0,4}$/, "")
      .replace(/\s+(著|編著|作|著者)$/, "")
      .replace(/[,，]/g, ""),
  );
const mainTitle = (s) => s.split(/\s+[:：]\s+/)[0].trim();
export function matchEdition(items, title, author) {
  const writer = person(author),
    full = edition(title),
    base = edition(mainTitle(title));
  if (!writer || !full) return;
  const valid = items.filter(
    (x) =>
      x.trackName &&
      x.artistName &&
      x.description &&
      !excludeApple(x) &&
      x.artistName.split(/, | & |、/).some((a) => person(a) === writer),
  );
  const exact =
    valid.find((x) => norm(x.trackName) === norm(title)) ||
    valid.find((x) => edition(x.trackName) === full);
  if (exact) return exact;
  // A digital edition may omit the subtitle, but never drop a volume marker.
  if (
    base === full ||
    /[0-9０-９]|[上下中]巻|第.+巻|続編|前編|後編/.test(
      title.slice(mainTitle(title).length),
    )
  )
    return;
  return valid.find((x) => edition(x.trackName) === base);
}
export async function overview(title, author) {
  const name = mainTitle(title),
    writer = person(author);
  if (
    !name ||
    writer.length < 2 ||
    name.includes("/") ||
    /[0-9０-９]|[上下中]巻/.test(title.slice(name.length))
  )
    return;
  const r = await fetch(
    "https://ja.wikipedia.org/api/rest_v1/page/summary/" +
      encodeURIComponent(name),
    {
      headers: { "User-Agent": "Honyurari/1.0 (https://booksns.vercel.app/)" },
      signal: AbortSignal.timeout(3500),
    },
  );
  if (!r.ok) return;
  const x = await r.json();
  if (
    x.type !== "standard" ||
    norm(x.title) !== norm(name) ||
    !x.extract ||
    !norm(x.extract).includes(writer) ||
    !/(小説|書籍|著書|随筆|作品集|エッセイ|著作|新書|短編集|ノンフィクション)/.test(
      x.extract,
    ) ||
    /漫画作品|漫画シリーズ/.test(x.extract)
  )
    return;
  return {
    text: x.extract,
    source: "Wikipedia",
    link: "https://ja.wikipedia.org/wiki/" + encodeURIComponent(x.title),
  };
}
async function read(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
  if (!r.ok) throw Error("HTTP " + r.status);
  return r.json();
}
function apple(x) {
  if (!x || !/^https:\/\/books\.apple\.com\//.test(x.trackViewUrl)) return;
  const text = plain(x.description);
  if (text) return { text, source: "Apple Books", link: x.trackViewUrl };
}
async function paper(id, title, author) {
  const open = async () => {
    const [record] = await read("https://api.openbd.jp/v1/get?isbn=" + id);
    if (record?.summary?.isbn !== id) return;
    const items = record.onix?.CollateralDetail?.TextContent || [];
    for (const code of ["03", "02"]) {
      const value = [items].flat().find((x) => x.TextType === code)?.Text;
      const text = plain(value?.content ?? value);
      if (text) return { text, source: "openBD", link: "https://openbd.jp/" };
    }
  };
  const digital = async () => {
    if (!title || !author) return;
    const name = mainTitle(title);
    const terms = [name, name + " " + person(author)];
    let failed = 0;
    for (const term of terms) {
      try {
        const data = await read(
          "https://itunes.apple.com/search?country=jp&media=ebook&explicit=No&limit=40&term=" +
            encodeURIComponent(term),
        );
        const result = apple(matchEdition(data.results, title, author));
        if (result) return result;
      } catch {
        failed++;
      }
    }
    if (failed === terms.length) throw Error("Apple Books unavailable");
  };
  const results = await Promise.allSettled([open(), digital()]);
  for (const r of results)
    if (r.status === "fulfilled" && r.value) return r.value;
  const wiki = await overview(title, author).catch(() => null);
  if (wiki) return wiki;
  if (results.some((r) => r.status === "rejected"))
    throw Error("provider unavailable");
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") return res.writeHead(405).end();
  const p = new URL(req.url, "https://localhost").searchParams;
  const id = p.get("id") || "",
    title = p.get("title") || "",
    author = p.get("author") || "";
  if (title.length > 500 || author.length > 500)
    return res.writeHead(400).end();
  try {
    let result;
    if (/^a\d{1,15}$/.test(id)) {
      const data = await read(
        "https://itunes.apple.com/lookup?country=jp&id=" + id.slice(1),
      );
      result = apple(
        data.results.find((x) => "a" + x.trackId === id && x.kind === "ebook"),
      );
    } else if (isbn(id)?.isbn13 === id) result = await paper(id, title, author);
    else return res.writeHead(400).end();
    res.end(JSON.stringify(result || {}));
  } catch {
    res.writeHead(503).end("{}");
  }
}
