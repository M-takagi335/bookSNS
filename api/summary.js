import { convert } from "html-to-text";
import { isbn } from "../isbn.mjs";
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
export function matchEdition(items, title, author) {
  if (!norm(author) || !norm(title)) return;
  return items.find(
    (x) =>
      x.trackName &&
      x.artistName &&
      norm(x.trackName) === norm(title) &&
      x.artistName.split(/, | & /).some((a) => norm(a) === norm(author)) &&
      x.description,
  );
}
async function read(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(6500) });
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
    const term = title.split(" : ")[0] + " " + author;
    const data = await read(
      "https://itunes.apple.com/search?country=jp&media=ebook&limit=15&term=" +
        encodeURIComponent(term),
    );
    return apple(matchEdition(data.results, title, author));
  };
  const results = await Promise.allSettled([open(), digital()]);
  for (const r of results)
    if (r.status === "fulfilled" && r.value) return r.value;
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
