export function classify(b, genres) {
  let t = [b.title, ...(b.raw || [])].join(" "),
    n = b.ndc || "";
  let tags = genres.filter(
    (g) => g !== "その他" && g.split("・").some((p) => t.includes(p)),
  );
  for (let [g, re] of Object.entries({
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
  // Apple Books places both essays and fiction under 小説／文学.
  const specific = t.normalize("NFKC").replace(/小説\s*\/\s*文学/g, "");
  const description = String(b.description || "")
    .replace(/<[^>]*>/g, " ")
    .normalize("NFKC");
  const essay =
    /^9[1-8]4/.test(n) ||
    /エッセ[イー]|随筆|随想|随筆集|エッセィ|散文集|コラム集|Essays?/i.test(
      specific,
    ) ||
    /エッセ[イー]|随筆集|随想集|コラム集|書き下ろし随筆/.test(description);
  const nonfiction =
    /^91[56]/.test(n) ||
    /ノンフィクション|日記|紀行|自叙伝|回想録|文芸評論|書評集|詩集|歌集|句集|小説の書き方|小説作法/.test(
      specific,
    );
  const fiction =
    /^9[1-8]3/.test(n) ||
    /小説|純文学|ライトノベル|ミステリー|スリラー|ファンタジー|サスペンス|フィクション|^SF$/.test(
      specific,
    ) ||
    /長[編篇]|短[編篇]集|連作短[編篇]|小説化|恋愛小説|推理小説|青春小説|時代小説|歴史小説|小説[。!]|ミステリ[ー、。]|物語[。!]/.test(
      description,
    );
  const fictionTags = [
    "小説全般",
    "ミステリー",
    "サスペンス",
    "ホラー",
    "恋愛",
    "SF",
    "ファンタジー",
    "青春",
    "ヒューマンドラマ",
    "純文学",
    "歴史・時代小説",
    "ライトノベル",
    "海外文学",
  ];
  if (essay || nonfiction || !fiction)
    tags = tags.filter((g) => !fictionTags.includes(g));
  else tags.push("小説全般");
  if (essay) tags.push("エッセイ");
  return tags.length ? [...new Set(tags)] : ["分類不明"];
}
export const genres =
  "小説全般 ミステリー エッセイ 科学 歴史 ビジネス 教養 哲学・思想 心理学 サスペンス ホラー 恋愛 SF ファンタジー 青春 ヒューマンドラマ 純文学 歴史・時代小説 ライトノベル 海外文学 日本史 世界史 政治 経済 社会 数学 物理学 生物学 宇宙 医学・健康 IT・テクノロジー 教育 言語・語学 宗教 芸術・文化 ノンフィクション その他".split(
    " ",
  );
