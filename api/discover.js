import { subjectKey } from "../number-groups.mjs";
import { XMLParser } from "fast-xml-parser";
import { sampleIds, fromOpenBD, comicISBN } from "../lottery.mjs";
import { isbn } from "../isbn.mjs";
import { classify, genres } from "../classify.mjs";
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// Check the original categories before classify() reduces them to UI genres.
export function isComic(...fields) {
  return fields.flat().some((value) => {
    const text = String(value ?? "")
      .normalize("NFKC")
      .replace(/\s+/g, "");
    return (
      /(?:^|\s)KC(?:DX|X)?(?:\s|$)/i.test(
        String(value ?? "").normalize("NFKC"),
      ) ||
      /マガジンZKC|BELOVEKC|KISSKC/i.test(text) ||
      /comix|(?:^|[^a-z])KC(?:DX|X|デラックス|デザート|キス|スペシャル|$)|^MFC|^SJR$|少年マガジン|少年ジャンプ|ヤングマガジン|ヤンマガ|りぼんマスコット|フラワーコミ|ピクシブシリーズ|カドコミ|集英社リミックス|手塚治虫(?:文庫全集|名作集|傑作選集)|POEBACKS|ぐる漫|BUNCOMI|まんがタイム|少年チャンピオン|少年サンデー|ジャンプSQ|Webtoon|原作.*作画|作画[/:]|／漫画/i.test(
        text,
      ) ||
      /^(?:9026|726\.1\d*|Y84(?:-.*)?)$/i.test(text) ||
      /漫画|まんが|マンガ|コミック|グラフィックノベル|コミカライズ|コミカライズ版|ウェブトゥーン|縦読み|劇画|4コマ|comics?|manga|graphicnovels?|webtoons?|manhwa|manhua/i.test(
        text,
      )
    );
  });
}
export function excludeApple(x) {
  return (
    /成人向け|アダルト|18禁|R[-－]?18|エロ漫画|ま[●〇○×＊*]こ|ち[●〇○×＊*]ぽ|ポルノ/.test(
      [x.trackName, x["im:name"]?.label, ...(x.genres || [])].join(" "),
    ) ||
    isComic(
      x.trackName,
      x.genres,
      x.genreIds,
      x["im:name"]?.label,
      x.category?.attributes?.label,
      x.category?.attributes?.term,
      x.category?.attributes?.["im:id"],
    ) ||
    /(?:漫画|マンガ|コミック|まんが)版|作画[：:]|コミックエッセイ|フルカラー漫画/.test(
      x.description || x.summary?.label || "",
    )
  );
}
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
const labels =
  "新潮新書|講談社現代新書|中公新書|岩波新書|ちくま新書|光文社新書|集英社新書|ブルーバックス|角川新書|PHP新書|文春新書|平凡社新書|幻冬舎新書|新潮文庫|文春文庫|角川文庫|講談社文庫";
export function edition(title, description = "") {
  const suffix = new RegExp("[(【](" + labels + ")(?:版)?[)】]$", "u");
  const match =
    suffix.exec(title.normalize("NFKC").trim()) ||
    suffix.exec(
      description
        .replace(/<[^>]+>/g, " ")
        .normalize("NFKC")
        .trim(),
    );
  return match
    ? { series: match[1], type: match[1].endsWith("文庫") ? "文庫" : "新書" }
    : { type: "電子書籍" };
}
const terms = {
  ミステリー: ["推理小説", "本格ミステリ", "ミステリー小説", "探偵小説"],
  サスペンス: ["心理サスペンス", "サスペンス小説"],
  ホラー: ["ホラー小説", "怪奇小説"],
  恋愛: ["恋愛小説", "ロマンス小説"],
  青春: ["青春小説", "青春ミステリ"],
  SF: ["SF小説", "サイエンスフィクション"],
  ヒューマンドラマ: ["ヒューマンドラマ", "家族小説"],
  "歴史・時代小説": ["時代小説", "歴史小説"],
  海外文学: ["海外文学", "翻訳小説"],
  "医学・健康": ["医学", "健康"],
  "哲学・思想": ["哲学", "思想"],
  "芸術・文化": ["美術", "文化"],
  "言語・語学": ["語学", "言語学"],
  "IT・テクノロジー": ["プログラミング", "人工知能"],
  教養: ["科学", "哲学", "歴史"],
  その他: ["料理", "旅行", "スポーツ"],
};
function termFor(g) {
  return Object.hasOwn(terms, g) ? pick(terms[g]) : g;
}
export function query(params) {
  const term = params.get("q")?.normalize("NFKC").trim().slice(0, 120);
  if (term) {
    const key = isbn(term);
    return new URLSearchParams({
      dpid: "iss-ndl-opac",
      cnt: "48",
      ...(key ? { isbn: key.isbn13 } : { any: term }),
    });
  }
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
    (Object.hasOwn(codes, genre) && codes[genre]) ||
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
    if (
      type === "新書" &&
      ["科学", "数学", "宇宙", "生物学", "物理学", "医学・健康"].includes(genre)
    )
      q.title = "ブルーバックス";
    if (type === "新書" && ["歴史", "日本史", "世界史"].includes(genre))
      q.title = pick(["中公新書", "岩波新書", "講談社現代新書"]);
    q.idx = String(1 + Math.floor(Math.random() * 35));
    q.from = String(Math.max(lo, +year - 2));
    q.until = String(Math.min(max, +year + 2));
  } else if (genre && genres.includes(genre) && !Object.hasOwn(codes, genre)) {
    delete q.ndc;
    q.any = termFor(genre);
    q.idx = "1";
    q.from = String(Math.max(lo, +year - 4));
    q.until = String(Math.min(max, +year + 4));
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
      comicISBN(key.isbn13) ||
      isComic(
        x.title,
        field("dcndl:seriesTitle"),
        field("category"),
        field("dc:subject").map((v) => v["#text"] ?? v),
      ) ||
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
async function lookup(rows, random = false) {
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
  if (random) {
    if (!open?.length) throw Error("openBD unavailable");
    const wanted = new Set(ids);
    rows = open
      .filter((r) => wanted.has(r?.summary?.isbn))
      .map((r) => fromOpenBD(r, isComic))
      .filter(Boolean);
    if (!rows.length) throw Error("No matching records");
    if (!Object.keys(google).length && !open.some((r) => r?.summary?.cover))
      throw Error("No cover provider");
  }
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
async function alternate(params, override) {
  let g = params.get("genre");
  let term =
    g === "小説全般"
      ? pick([
          "長編小説",
          "青春小説",
          "推理小説",
          "短編小説",
          "歴史小説",
          "恋愛小説",
          "現代小説",
          "小説",
        ])
      : genres.includes(g)
        ? termFor(g)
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
      params.has("ids")
        ? "https://itunes.apple.com/lookup?country=jp&id=" + params.get("ids")
        : "https://itunes.apple.com/search?country=jp&media=ebook&explicit=No&limit=80&term=" +
            encodeURIComponent(
              override || params.get("q")?.slice(0, 120) || term,
            ),
    ),
  );
  return data.results
    .filter(
      (x) =>
        !excludeApple(x) &&
        /^https:\/\/books\.apple\.com\//.test(x.trackViewUrl) &&
        /^https:\/\/is\d+-ssl\.mzstatic\.com\//.test(x.artworkUrl100) &&
        x.artistName &&
        Number.isInteger(x.trackId) &&
        /[一-龠ぁ-ヿ]/.test(x.trackName) &&
        !/無料|試し読み|分冊|お試し|解説目録|小冊子/.test(x.trackName),
    )
    .map((x) => ({
      id: "a" + x.trackId,
      title: x.trackName,
      author: x.artistName,
      date: x.releaseDate.slice(0, 10),
      ...edition(x.trackName, x.description),
      source: "Apple Books",
      genres: classify(
        { title: x.trackName, raw: x.genres, description: x.description },
        genres,
      ),
      link: x.trackViewUrl,
      cover: x.artworkUrl100.replace("100x100", "400x400"),
    }));
}
async function ranking(params) {
  const g = params.get("genre");
  const genre =
    {
      小説全般: 9031,
      ミステリー: 9032,
      サスペンス: 9032,
      ビジネス: 9009,
      科学: 9019,
      歴史: 9015,
      日本史: 9015,
      世界史: 9015,
    }[g] || pick([9031, 9009, 9015, 9019, 9008]);
  const feed = JSON.parse(
    await read(
      "https://itunes.apple.com/jp/rss/toppaidebooks/limit=100/genre=" +
        Number(genre) +
        "/json",
    ),
  ).feed;
  return feed.entry
    .map((x, i) =>
      excludeApple(x)
        ? null
        : {
            id: "a" + x.id.attributes["im:id"],
            title: x["im:name"].label,
            author: x["im:artist"].label,
            date: x["im:releaseDate"].label.slice(0, 10),
            link: x.id.label,
            publisher: x["im:publisher"]?.label,
            ...edition(x["im:name"].label, x.summary?.label),
            source: "Apple Books",
            genres: classify(
              {
                title: x["im:name"].label,
                raw: [x.category.attributes.label],
                description: x.summary?.label,
              },
              genres,
            ),
            cover: x["im:image"].at(-1).label.replace("0x170bb", "400x400bb"),
            rank: i + 1,
            rankDate: new Date().toISOString(),
          },
    )
    .filter(Boolean);
}
export function indexFor(params) {
  if (params.get("q") || params.has("ids") || params.has("rank")) return null;
  const type = params.get("type");
  if (params.get("genre")) return subjectKey(params.get("genre"), type || "");
  if (!type || type === "単行本") return "all";
  if (type === "新書") return "shinsho";
  if (type === "文庫") return "bunko";
  return null;
}
async function sample(params) {
  if (params.has("rank")) return ranking(params);
  if (params.has("ids")) return alternate(params);
  const index = indexFor(params);
  if (index) {
    const ids = sampleIds(index);
    const batch = await lookup(
      ids.map((id) => ({ id })),
      true,
    );
    if (params.has("old")) {
      const top = await ranking(params).catch(() => []);
      const popular = new Set(
        top.map((x) => x.title.normalize("NFKC").replace(/\s/g, "")),
      );
      return batch.filter(
        (x) => !popular.has(x.title.normalize("NFKC").replace(/\s/g, "")),
      );
    }
    return batch;
  }
  const jobs = [];
  const type = params.get("type"),
    g = params.get("genre");
  if (type === "新書" && !params.has("q")) {
    jobs.push(
      alternate(params, params.has("retry") ? "講談社現代新書" : "新潮新書"),
    );
  } else if (type === "文庫" && !params.has("q")) {
    jobs.push(alternate(params, pick(["新潮文庫", "角川文庫版"])));
  } else if (
    (type === "新書" || type === "文庫") &&
    !isbn(params.get("q") || "")
  ) {
    jobs.push(alternate(params));
  }
  if (params.get("type") !== "電子書籍")
    jobs.push(
      read(
        "https://ndlsearch.ndl.go.jp/api/opensearch?" + query(params),
        type || g ? 5500 : 8000,
      )
        .then(parseBooks)
        .then((rows) => lookup(rows.slice(0, 32))),
    );
  if (
    !["新書", "文庫", "単行本"].includes(params.get("type")) &&
    !isbn(params.get("q") || "")
  )
    jobs.push(alternate(params));
  const results = await Promise.allSettled(jobs);
  if (results.every((x) => x.status === "rejected")) throw Error("unavailable");
  const rows = results.flatMap((x) =>
    x.status === "fulfilled" ? x.value : [],
  );
  if (params.has("old")) {
    const top = await ranking(params).catch(() => []);
    const popular = new Set(top.map((x) => x.id));
    return rows.filter((x) => !popular.has(x.id));
  }
  return rows;
}
const last = new Map();
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.writeHead(405).end();
  const params = new URL(req.url, "https://localhost").searchParams;
  const index = indexFor(params);
  if (index)
    res.setHeader(
      "X-Book-Sampling",
      index.startsWith("ndc:") ? "isbn-ndc" : "isbn-" + index,
    );
  if (
    params.has("ids") &&
    !/^\d{1,15}(,\d{1,15}){0,19}$/.test(params.get("ids"))
  )
    return res.writeHead(400).end();
  const key = req.headers["x-real-ip"] || req.socket.remoteAddress;
  if (Date.now() - (last.get(key) || 0) < 2500)
    return res.writeHead(429, { "Retry-After": "3" }).end();
  if (last.size > 1000) last.clear();
  last.set(key, Date.now());
  try {
    let books = await sample(params);
    res
      .writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
      })
      .end(JSON.stringify(books));
  } catch {
    res.writeHead(503).end("[]");
  }
}
