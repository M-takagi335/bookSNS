export type Book = {
  id: string;
  title: string;
  author: string;
  type: string;
  date: string;
  series?: string;
  ndc?: string;
  publisher?: string;
  isbn10?: string;
  isbn13?: string;
  genres: string[];
  rank?: number;
  rankDate?: string;
  cover?: string;
  link: string;
  google?: string;
  source: string;
  summary?: string;
};
export const genres =
  "小説全般 ミステリー エッセイ 科学 歴史 ビジネス 教養 哲学・思想 心理学 サスペンス ホラー 恋愛 SF ファンタジー 青春 ヒューマンドラマ 純文学 歴史・時代小説 ライトノベル 海外文学 日本史 世界史 政治 経済 社会 数学 物理学 生物学 宇宙 医学・健康 IT・テクノロジー 教育 言語・語学 宗教 芸術・文化 ノンフィクション その他".split(
    " ",
  );
export const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s,、-]/g, "")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
export const work = (b: Book) =>
  norm(
    b.author +
      "|" +
      b.title.replace(/【[^】]*(?:版|特典)[^】]*】|新装版|改訂版|文庫版/g, ""),
  );
export function match(b: Book, q: string, g: string, type: string) {
  return (
    (!g || b.genres.includes(g)) &&
    (!type || type === b.type) &&
    (!q ||
      norm(
        [b.author, b.title, b.series, b.publisher, b.isbn10, b.isbn13].join(
          "|",
        ),
      ).includes(norm(q)))
  );
}
export function draw(
  pool: Book[],
  seen: Set<string>,
  count = 24,
  sorted = false,
) {
  let result: Book[] = [];
  while (pool.length && result.length < count) {
    let i = sorted ? pool.length - 1 : Math.floor(Math.random() * pool.length);
    let b = pool[i];
    pool[i] = pool[pool.length - 1];
    pool.pop();
    let key = work(b);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(b);
  }
  // Keep the sample uniform. Only change the order within the chosen page.
  if (!sorted) {
    for (let i = 1; i < result.length; i++) {
      const prev = result[i - 1];
      const different = (b: Book) =>
        b.author !== prev.author &&
        (!prev.publisher || b.publisher !== prev.publisher);
      if (different(result[i])) continue;
      const j = result.findIndex((b, index) => index > i && different(b));
      if (j > i) [result[i], result[j]] = [result[j], result[i]];
    }
  }
  return result;
}
