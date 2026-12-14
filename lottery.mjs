import { readFileSync } from "node:fs";
import { randomInt } from "node:crypto";
import { isbn } from "./isbn.mjs";
import { classify, genres } from "./classify.mjs";
import { recordSize, subjects, subjectKey } from "./number-groups.mjs";
const tables = new Map();
function ndcTable() {
  if (!tables.has("ndc")) tables.set("ndc", readFileSync("index/ndc.bin"));
  return tables.get("ndc");
}
function infoAt(buf, i) {
  const offset = i * recordSize;
  return {
    ndc: buf.toString("ascii", offset + 7, offset + recordSize).split("\0")[0],
    year: buf.readUInt16LE(offset + 5),
    type: { 115: "新書", 98: "文庫" }[buf[offset + 4]] || "",
  };
}
export function detailsFor(id) {
  const buf = ndcTable(),
    value = Number(id.slice(4));
  let left = 0,
    right = buf.length / recordSize;
  while (left < right) {
    const mid = Math.floor((left + right) / 2),
      key = buf.readUInt32LE(mid * recordSize);
    if (key === value) return infoAt(buf, mid);
    if (key < value) left = mid + 1;
    else right = mid;
  }
  return {};
}
function subjectTable(key) {
  const [, genre, type] = key.split(":");
  if (subjectKey(genre, type) !== key) throw Error("Invalid subject");
  const buf = ndcTable(),
    ids = [];
  for (let i = 0; i < buf.length / recordSize; i++) {
    const row = infoAt(buf, i);
    if (subjects[genre].test(row.ndc) && (!type || row.type === type))
      ids.push(buf.readUInt32LE(i * recordSize));
  }
  const out = Buffer.alloc(ids.length * 4);
  ids.forEach((id, i) => out.writeUInt32LE(id, i * 4));
  return out;
}
export function comicISBN(id) {
  if (!/^9784\d{9}$/.test(id)) return false;
  if (!tables.has("comics"))
    tables.set("comics", readFileSync("index/comics.bin"));
  const buf = tables.get("comics"),
    target = Number(id.slice(4));
  let low = 0,
    high = buf.length / 4;
  while (low < high) {
    const mid = Math.floor((low + high) / 2),
      value = buf.readUInt32LE(mid * 4);
    if (value === target) return true;
    if (value < target) low = mid + 1;
    else high = mid;
  }
  return false;
}
export function sampleIds(name = "all", count = 100) {
  if (name.startsWith("ndc:")) {
    if (!tables.has(name)) tables.set(name, subjectTable(name));
  } else if (!["all", "shinsho", "bunko"].includes(name))
    throw Error("Invalid index");
  if (!tables.has(name))
    tables.set(name, readFileSync("index/" + name + ".bin"));
  const bytes = tables.get(name),
    size = bytes.length / 4;
  const chosen = new Set();
  if (count >= size)
    return Array.from(
      { length: size },
      (_, i) => "9784" + String(bytes.readUInt32LE(i * 4)).padStart(9, "0"),
    );
  while (chosen.size < Math.min(count, size)) chosen.add(randomInt(size));
  return Array.from(
    chosen,
    (i) => "9784" + String(bytes.readUInt32LE(i * 4)).padStart(9, "0"),
  );
}
export function fromOpenBD(record, isComic) {
  const s = record?.summary;
  if (!s?.title || !isbn(s.isbn) || !/[一-龠ぁ-ヿ]/.test(s.title)) return;
  const {
    title,
    volume = "",
    series = "",
    publisher = "",
    pubdate = "",
    author = "",
  } = s;
  const detail = record.onix?.DescriptiveDetail;
  const code =
    [detail?.Subject].flat().find((x) => x?.SubjectSchemeIdentifier === "78")
      ?.SubjectCode || "";
  if (
    comicISBN(s.isbn) ||
    isComic(title, series, publisher, author, volume) ||
    /^(?:.9|..79)/.test(code) ||
    /成人向け|アダルト|官能小説|エロス|18禁|R-?18|劇画|美少女ゲーム|写真集|ヤングジャンプ|りぼんマスコット|花とゆめ|ガンガン|ジャンプ[・ ]?C|少年サンデー|モーニングKC|別冊フレンド|コミカライズ|まんが|マンガ/i.test(
      title + " " + series,
    )
  )
    return;
  const type =
    /新書|ブルーバックス/.test(series) || code[1] === "2"
      ? "新書"
      : /文庫/.test(series) || code[1] === "1"
        ? "文庫"
        : code[1] === "0"
          ? "単行本"
          : "";
  const date = pubdate.replace(
    /^(\d{4})(\d{2})(\d{2})?$/,
    (_, y, m, d) => y + "-" + m + (d ? "-" + d : ""),
  );
  const b = {
    id: s.isbn,
    ...isbn(s.isbn),
    title:
      volume &&
      !series &&
      !title.endsWith(volume) &&
      /^(?:第?\d+[巻部]?|[上下中前後]巻?)$/.test(volume)
        ? title + " " + volume
        : title,
    author: author
      .replace(/,\s*\d{4}-(?:\d{4})?/g, "")
      .replace(/[,，]\s*/g, "")
      .replace(/／(?:著|編|訳|監修)/g, " ")
      .trim(),
    series,
    publisher,
    type,
    date,
    source: "国立国会図書館サーチ",
    link: "https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=" + s.isbn,
  };
  const info = detailsFor(s.isbn);
  if (info.type) b.type = info.type;
  if (info.ndc) b.ndc = info.ndc;
  if (!b.date && info.year) b.date = String(info.year);
  b.genres = classify(b, genres);
  return b;
}
