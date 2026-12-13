import { Book, match, genres, draw, work } from "./core.js";
const $ = (q: string) => document.querySelector<HTMLElement>(q)!;
const dialog = document.querySelector("dialog")!,
  grid = $("#grid"),
  end = $("#end");
const esc = (s = "") =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const icon = (i: string) =>
  '<svg class="icon" aria-hidden="true"><use href="/icons.svg#' +
  i +
  '"/></svg>';
function btn(
  action: string,
  label: string,
  i = "",
  on = false,
  v = "",
  cls = "",
) {
  return (
    '<button class="' +
    cls +
    (on ? " active" : "") +
    '" data-action="' +
    action +
    '" data-v="' +
    esc(v) +
    '" aria-label="' +
    esc(label) +
    '">' +
    (i ? icon(i) : "") +
    "<span>" +
    esc(label) +
    "</span></button>"
  );
}
let books: Book[] = [],
  pool: Book[] = [],
  seen = new Set<string>(),
  mode = 1,
  g = "",
  q = "",
  sort = 0,
  shelf = -1,
  current = "",
  search = false;
const names = ["お気に入り", "読みたい", "読んだ本", "興味なし", "閲覧履歴"];
let lists: string[][] = JSON.parse(localStorage.lists || "[[],[],[],[],[]]");
let cfg = {
  type: "",
  year: "",
  theme: "システム",
  flags: [true, false, false, false, true],
  ...JSON.parse(localStorage.pref || "{}"),
} as { type: string; year: string; theme: string; flags: boolean[] };
function theme() {
  document.documentElement.dataset.theme = cfg.theme;
}
theme();
const has = (i: number, b: Book) => lists[i].includes(b.id);
let recent: Book[] = [],
  pending: Book[] = [],
  active = false,
  nextRequest = 0,
  retryTimer = 0;
function validate(b: Book) {
  return (
    b &&
    typeof b.id === "string" &&
    /^a?\d+$/.test(b.id) &&
    [
      b.title,
      b.author,
      b.type,
      b.date,
      b.link,
      b.source,
      ...(b.genres || []),
    ].every((v) => typeof v === "string") &&
    Array.isArray(b.genres) &&
    [b.series, b.isbn13, b.isbn10, b.publisher, b.summary].every(
      (x) => x === undefined || typeof x === "string",
    ) &&
    /^https:\/\/(books\.apple\.com|ndlsearch\.ndl\.go\.jp)\//.test(b.link) &&
    (!b.google ||
      (typeof b.google === "string" &&
        /^https:\/\/books\.google\.com\//.test(b.google))) &&
    (!b.cover ||
      (typeof b.cover === "string" &&
        /^https:\/\/(books\.google\.com|cover\.openbd\.jp|www\.hanmoto\.com|is\d+-ssl\.mzstatic\.com)\//.test(
          b.cover,
        )))
  );
}
const live = $("#live");
function persist() {
  const saved = new Set(lists.flat());
  recent = recent.filter((b, i) => i < 400 || saved.has(b.id));
  try {
    localStorage.discovery = JSON.stringify(recent);
  } catch {
    live.textContent = "端末の保存容量が不足しています";
  }
}
function eligible(b: Book, excluded: Set<string>) {
  const [withCover, summary] = cfg.flags;
  return (
    !excluded.has(work(b)) &&
    (!withCover || b.cover) &&
    (!summary || b.summary || descriptions.get(b.id)?.text) &&
    (!cfg.year || b.date.startsWith(cfg.year.slice(0, 3))) &&
    match(b, q, g, cfg.type) &&
    (mode === 1 ||
      (mode === 0 && b.rank) ||
      (mode === 2 &&
        !!b.date &&
        +b.date.slice(0, 4) <= new Date().getFullYear() - 5))
  );
}
function blocked() {
  return new Set(
    books
      .filter(
        (b) =>
          has(3, b) ||
          (cfg.flags[2] && has(4, b)) ||
          (cfg.flags[3] && has(2, b)) ||
          (mode === 2 && b.rank),
      )
      .map(work),
  );
}
function canDiscover() {
  return shelf < 0 && mode !== 0 && !q && !sort && !cfg.flags[1];
}
function status(message = "") {
  if (!canDiscover()) {
    live.textContent = "";
    return;
  }
  live.innerHTML =
    message ||
    (pending.length
      ? "新しく見つけた本 " +
        pending.length +
        "冊 " +
        btn("shuffle", "今見る", "shuffle")
      : active
        ? "新しい本を探しています…"
        : "");
}
async function discover() {
  status();
  if (!canDiscover() || active || pending.length > 30) return;
  clearTimeout(retryTimer);
  if (Date.now() < nextRequest) {
    retryTimer = window.setTimeout(discover, nextRequest - Date.now() + 50);
    if (!pending.length) status("次の本を探す準備中…");
    return;
  }
  active = true;
  nextRequest = Date.now() + 5000;
  status();
  const params = new URLSearchParams({
    genre: g,
    type: cfg.type,
    decade: cfg.year.slice(0, 4),
  });
  if (mode === 2) params.set("old", "1");
  try {
    const r = await fetch("/api/discover?" + params, {
      signal: AbortSignal.timeout(24500),
    });
    if (!r.ok) throw Error();
    const data: Book[] = await r.json();
    const known = new Set(books.map((b) => b.id));
    const added = data.filter((b) => {
      if (!validate(b) || known.has(b.id)) return false;
      known.add(b.id);
      return true;
    });
    books.push(...added);
    recent.unshift(...added);
    persist();
    const exclude = blocked();
    if (canDiscover())
      pending.push(
        ...added.filter((b) => eligible(b, exclude) && !seen.has(work(b))),
      );
    active = false;
    if (
      pending.length &&
      !pool.length &&
      end.getBoundingClientRect().top < innerHeight + 450
    )
      more(false);
    status(
      !pending.length
        ? "取得済みの本を表示中 " + btn("retry", "さらに探す")
        : "",
    );
  } catch {
    active = false;
    nextRequest = Date.now() + 8000;
    status("取得済みの本を表示中 " + btn("retry", "再取得"));
  }
}
function toggle(i: number, id: string) {
  const l = lists[i],
    p = l.indexOf(id);
  if (p >= 0) l.splice(p, 1);
  if (p < 0 || i === 4) l.unshift(id);
  localStorage.lists = JSON.stringify(lists);
  persist();
}
function cover(b: Book) {
  return (
    '<div class="cover"><div class="fallback">' +
    esc(b.title) +
    "<small>" +
    esc(b.author) +
    "</small></div>" +
    (b.cover
      ? '<img loading="lazy" src="' +
        esc(b.cover) +
        '" alt="' +
        esc(b.title) +
        '">'
      : "") +
    "</div>"
  );
}
function store(b: Book) {
  return (
    '<a target="_blank" rel="noopener" class="store" href="' +
    esc(b.google || b.link) +
    '">' +
    (b.id.startsWith("a")
      ? '<img width="86" src="/apple.svg" alt="Apple Booksで見る">'
      : (b.google ? "Google Books" : "国立国会図書館") +
        icon("arrow-up-right")) +
    "</a>"
  );
}
function card(b: Book) {
  return (
    '<article data-id="' +
    b.id +
    '"><button class="book" data-action="detail" data-v="' +
    b.id +
    '">' +
    cover(b) +
    "<strong>" +
    esc(b.title) +
    "</strong><small>" +
    esc(b.author) +
    "</small></button>" +
    btn("fav", "お気に入り", "heart", has(0, b), b.id, "fav") +
    store(b) +
    "</article>"
  );
}
document.addEventListener(
  "load",
  (e) => {
    if (e.target instanceof HTMLImageElement) e.target.classList.add("loaded");
  },
  true,
);
document.addEventListener(
  "error",
  (e) => {
    let img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.closest(".cover")) return;
    if (!img.dataset.retry) {
      img.dataset.retry = "1";
      setTimeout(() => (img.src = img.src), 1400);
      return;
    }
    if (cfg.flags[0] && shelf < 0) img.closest("article")?.remove();
    img.remove();
    if (end.getBoundingClientRect().top < innerHeight + 400) more();
  },
  true,
);
function more(load = true) {
  const fresh = draw(pending, seen, 16);
  let page = [
    ...fresh,
    ...draw(pool, seen, 24 - fresh.length, !!sort || shelf >= 0),
  ];
  if (load) void discover();
  grid.insertAdjacentHTML("beforeend", page.map(card).join(""));
  end.innerHTML =
    pool.length || pending.length
      ? "読み込み中…"
      : (grid.childElementCount
          ? "ここまでです。"
          : "該当する本がありません。") +
        btn("reset", shelf >= 0 ? "ホームへ" : "最初から探す", "shuffle");
  if (pool.length)
    requestAnimationFrame(() => {
      if (end.getBoundingClientRect().top < innerHeight + 400) more();
    });
}
new IntersectionObserver(
  (es) => {
    if ((pool.length || pending.length) && es[0].isIntersecting) more();
  },
  { rootMargin: "500px" },
).observe(end);
const options = (a: string[], v: string) =>
  a
    .map(
      (t) => "<option " + (v === t ? "selected" : "") + ">" + t + "</option>",
    )
    .join("");
const shelfbar = () =>
  names.map((t, i) => btn("shelf", t, "", shelf === i, String(i))).join("");
function refresh(keep = false) {
  if (!keep) pending = [];
  scrollTo(0, 0);
  if (!keep || !cfg.flags[4]) seen.clear();
  let tabs = ["話題の本", "すべての本", "隠れた本"]
    .map((t, i) =>
      btn(
        "mode",
        t,
        ["flame", "book-open", "sprout"][i],
        i === mode,
        String(i),
      ),
    )
    .join("");
  let menu = ["", "新書", ...genres, "分類不明"]
    .map((t) =>
      btn(
        "genre",
        t || "すべて",
        "",
        t === "新書" ? cfg.type === t : t === g && (!!g || !cfg.type),
        t,
      ),
    )
    .join("");
  const sorts = ["ランダム順", "新しい順", "古い順", "タイトル順"];
  $("#top").innerHTML =
    shelf >= 0
      ? "<h2>本棚</h2><section>" + shelfbar() + "</section>"
      : '<div class="row"><div class="tabs">' +
        tabs +
        "</div>" +
        btn("shuffle", "シャッフル", "shuffle", false, "", "primary") +
        "</div>" +
        (search
          ? '<form id="query"><input name="q" placeholder="著者・タイトル・ISBN・出版社・レーベル" value="' +
            esc(q) +
            '"><button aria-label="検索">' +
            icon("search") +
            "</button>" +
            btn("home", "閉じる", "x", false, "", "only") +
            '<select id="sort">' +
            options(sorts, sorts[sort]) +
            "</select></form>"
          : "") +
        "<section>" +
        menu +
        "</section>" +
        (mode === 0
          ? "<p>Apple Books 国内有料総合・分野別ランキングより抽選　" +
            books.find((b) => b.rank)?.rankDate?.slice(0, 10) +
            "</p>"
          : mode === 2
            ? "<p>取得したランキングの掲載作を除く、刊行年が5年以上前の本</p>"
            : "") +
        (cfg.type || cfg.year || cfg.flags.slice(1, 4).some(Boolean)
          ? btn(
              "settings",
              [cfg.type, cfg.year, "絞り込み中"].filter(Boolean).join(" "),
              "sliders-horizontal",
            )
          : "");
  $("#top section .active")?.scrollIntoView({
    block: "nearest",
    inline: "nearest",
  });
  grid.innerHTML = "";
  const excluded = blocked();
  pool =
    shelf >= 0
      ? lists[shelf]
          .map((id) => books.find((b) => b.id === id))
          .filter((b): b is Book => !!b)
          .reverse()
      : books.filter((b) => eligible(b, excluded));
  if (shelf < 0 && !sort) {
    // Each work has one ticket even if more than one edition matched.
    const unique = new Map<string, Book>();
    for (const b of pool) {
      const key = work(b);
      if (!unique.has(key) || !unique.get(key)?.cover) unique.set(key, b);
    }
    pool = [...unique.values()];
  }
  if (shelf < 0 && sort)
    pool.sort((a, b) =>
      sort === 3
        ? b.title.localeCompare(a.title, "ja")
        : (sort === 1 ? 1 : -1) * a.date.localeCompare(b.date),
    );
  more();
}
function show(html: string) {
  dialog.innerHTML =
    btn("close", "閉じる", "x", false, "", "only close") + html;
  dialog.showModal();
  dialog.scrollTop = 0;
}
type Description = { text?: string; source?: string; link?: string };
const descriptions = new Map<string, Description>();
async function loadDescription(b: Book, target: HTMLElement) {
  target.textContent = "内容紹介を読み込んでいます…";
  try {
    let info = descriptions.get(b.id);
    if (!info) {
      const params = new URLSearchParams({ id: b.id });
      if (!b.id.startsWith("a")) {
        params.set("title", b.title);
        params.set("author", b.author);
      }
      const r = await fetch("/api/summary?" + params, {
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) throw Error();
      info = (await r.json()) as Description;
      descriptions.set(b.id, info);
    }
    if (!target.isConnected) return;
    if (!info.text && !b.summary) {
      target.innerHTML = "紹介文が見つかりませんでした。" + store(b);
      return;
    }
    const body = document.createElement("p");
    body.textContent = info.text || b.summary || "";
    target.replaceChildren(body);
    if (info.link && info.source) {
      const link = document.createElement("a");
      link.href = info.link;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent =
        info.source +
        (info.source === "Apple Books" && !b.id.startsWith("a")
          ? "（電子版の紹介文）"
          : "") +
        " ↗";
      target.append(link);
      if (info.source === "Apple Books" && !b.id.startsWith("a"))
        target.insertAdjacentHTML(
          "beforeend",
          store({ ...b, id: "a", link: info.link, google: undefined }),
        );
    }
  } catch {
    target.innerHTML =
      "紹介文を取得できませんでした。" +
      btn("retrySummary", "再読み込み") +
      store(b);
  }
}
function details(id: string) {
  current = id;
  let b = books.find((x) => x.id === id)!;
  toggle(4, id);
  let links = (same: boolean) =>
    books
      .filter(
        (x) =>
          work(x) !== work(b) &&
          x.cover &&
          !has(3, x) &&
          (same
            ? x.author === b.author
            : x.author !== b.author &&
              x.genres.some((t) => b.genres.includes(t))),
      )
      .slice(0, 5)
      .map((x) => btn("detail", x.title, "", false, x.id))
      .join("") || "登録なし";
  show(
    '<div class="detail">' +
      cover(b) +
      store(b) +
      "<h2>" +
      esc(b.title) +
      "</h2>" +
      btn("find", b.author, "", false, b.author) +
      "<p>" +
      esc(
        [b.publisher, b.date, b.type, b.genres.join("・")]
          .filter(Boolean)
          .join("　"),
      ) +
      "</p>" +
      (b.series
        ? btn("find", b.series, "", false, b.series.split(" ;")[0])
        : "") +
      (b.isbn13 ? "<p>ISBN " + b.isbn13 + "</p>" : "") +
      '<div class="synopsis"><h3>あらすじ・内容紹介</h3><div id="description" aria-live="polite"></div></div>' +
      '<div class="actions">' +
      names
        .slice(0, 4)
        .map((t, i) =>
          btn(
            "save",
            t,
            ["heart", "bookmark", "check", "x"][i],
            has(i, b),
            String(i),
          ),
        )
        .join("") +
      '</div><a target="_blank" rel="noopener" href="' +
      esc(b.link) +
      '">' +
      esc(b.source) +
      " で詳細を見る ↗</a></div><h3>同じ著者の本</h3>" +
      links(true) +
      "<h3>関連作品</h3>" +
      links(false),
  );
  void loadDescription(b, $("#description"));
}
function settings() {
  let select = (
    key: "year" | "type" | "theme",
    label: string,
    values: string[],
  ) =>
    "<label>" +
    label +
    '<select name="' +
    key +
    '">' +
    options(values, cfg[key]) +
    "</select></label>";
  show(
    '<h2>設定</h2><form id="prefs">' +
      [
        "表紙がある本のみ",
        "紹介文を確認済みの本のみ（今回）",
        "閲覧済みを除外",
        "読了済みを除外",
        "シャッフル時の重複防止",
      ]
        .map(
          (t, i) =>
            "<label>" +
            t +
            '<input type="checkbox" ' +
            (cfg.flags[i] ? "checked" : "") +
            "></label>",
        )
        .join("") +
      select("type", "種類", ["すべて", "新書", "文庫", "単行本", "電子書籍"]) +
      select("year", "出版年代", [
        "すべて",
        ...Array.from(new Set(books.map((b) => b.date.slice(0, 3) + "0年代")))
          .sort()
          .reverse(),
      ]) +
      select("theme", "外観", ["システム", "ライト", "ダーク"]) +
      '<button class="primary">適用</button></form><h3>本棚のバックアップ</h3>' +
      btn("export", "JSONを保存") +
      '<label>復元（追加）<input type="file" accept=".json"></label><p>書影取得済み ' +
      books.filter((b) => b.cover).length +
      " / " +
      books.length +
      " 冊</p>",
  );
}
function home() {
  shelf = -1;
  mode = 1;
  search = false;
  q = g = "";
  sort = 0;
}
document.addEventListener("submit", (e) => {
  e.preventDefault();
  let form = e.target as HTMLFormElement,
    data = new FormData(form);
  if (form.id === "prefs") {
    for (const k of ["type", "theme", "year"] as const)
      cfg[k] = String(data.get(k)).replace("すべて", "");
    cfg.flags = Array.from(
      form.querySelectorAll<HTMLInputElement>("input"),
    ).map((x) => x.checked);
    theme();
    dialog.close();
  } else q = String(data.get("q"));
  localStorage.pref = JSON.stringify(cfg);
  refresh();
});
document.addEventListener("change", async (e) => {
  let el = e.target as HTMLInputElement;
  if (el.id === "sort") {
    sort = (e.target as HTMLSelectElement).selectedIndex;
    refresh();
  }
  if (el.files?.[0])
    try {
      const backup = JSON.parse(await el.files[0].text());
      let a = Array.isArray(backup) ? backup : backup.lists;
      const extra: Book[] = backup.books || [];
      if (!Array.isArray(extra) || !extra.every(validate)) throw Error();
      if (
        !Array.isArray(a) ||
        a.length !== 5 ||
        !a.every(
          (l) =>
            Array.isArray(l) &&
            l.every((x) => typeof x === "string" && /^a?\d+$/.test(x)),
        )
      )
        throw Error();
      lists = lists.map((l, i) => Array.from(new Set<string>(l.concat(a[i]))));
      const ids = new Set(books.map((b) => b.id));
      for (const b of extra)
        if (!ids.has(b.id)) {
          recent.push(b);
          books.push(b);
          ids.add(b.id);
        }
      persist();
      localStorage.lists = JSON.stringify(lists);
      dialog.close();
      refresh();
    } catch {
      alert("バックアップ形式を確認してください");
    }
});
document.addEventListener("click", (e) => {
  const el = (e.target as Element).closest<HTMLElement>("[data-action]");
  if (!el) return;
  e.preventDefault();
  const { action, v = "" } = el.dataset;
  switch (action) {
    case "retrySummary":
      void loadDescription(
        books.find((b) => b.id === current)!,
        $("#description"),
      );
      return;
    case "retry":
      void discover();
      return;
    case "close":
      dialog.close();
      return;
    case "settings":
      settings();
      return;
    case "export": {
      let a = document.createElement("a");
      const saved = new Set(lists.flat());
      a.href = URL.createObjectURL(
        new Blob([
          JSON.stringify({
            lists,
            books: recent.filter((b) => saved.has(b.id)),
          }),
        ]),
      );
      a.download = "honyurari.json";
      a.click();
      return;
    }
    case "fav":
      toggle(0, v);
      el.classList.toggle("active");
      if (shelf === 0) refresh();
      return;
    case "save":
      toggle(+v, current);
      el.classList.toggle("active");
      grid
        .querySelector('[data-id="' + current + '"] .fav')
        ?.classList.toggle("active", lists[0].includes(current));
      if (shelf >= 0 || +v === 3) {
        const y = scrollY;
        refresh();
        scrollTo(0, y);
      }
      return;
    case "detail":
      details(v);
      return;
    case "find":
      dialog.close();
      home();
      search = true;
      q = v;
      cfg.type = "";
      break;
    case "search":
      home();
      search = true;
      break;
    case "shelf":
      shelf = +v;
      break;
    case "mode":
      mode = +v;
      break;
    case "genre":
      if (v === "新書") cfg.type = cfg.type === v ? "" : v;
      else {
        g = v;
        if (!v) cfg.type = "";
      }
      break;
    case "shuffle":
      if (shelf >= 0) home();
      sort = 0;
      refresh(true);
      return;
    case "reset":
      if (shelf >= 0 || !grid.childElementCount) {
        home();
        cfg.year = cfg.type = "";
        cfg.flags = [true, false, false, false, true];
      }
      break;
    default:
      home();
  }
  refresh();
  if (action === "search") $("#query input").focus();
});
const actions = [
  ["home", "ホーム", "house"],
  ["shuffle", "シャッフル", "shuffle"],
  ["search", "検索", "search"],
  ["shelf", "本棚", "library"],
  ["settings", "設定", "settings-2"],
];
$("nav").innerHTML = actions.map(([a, l, i]) => btn(a, l, i)).join("");
$("#tools").innerHTML = actions
  .slice(2)
  .map(([a, l, i]) => btn(a, l, i, false, "", a === "shelf" ? "" : "only"))
  .join("");
fetch("/books.json")
  .then((r) => r.json())
  .then((data) => {
    recent = JSON.parse(localStorage.discovery || "[]");
    const known = new Set(data.map((b: Book) => b.id));
    books = data.concat(recent.filter((b) => !known.has(b.id)));
    refresh();
  })
  .catch(
    () =>
      (end.innerHTML = "書籍を取得できませんでした。再読み込みしてください。"),
  );
