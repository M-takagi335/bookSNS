// National Diet Library MARC 084 ($2 njb/10). Format and subject are independent.
export function readNdc(row) {
  return (
    row.match(
      /^.{10}084 +\|a (\d{3}(?:\.\d+)?) .*?\|2 njb(?:\/\d+)?\s*$/im,
    )?.[1] || ""
  );
}
export const subjects = {
  小説全般: /^9[1-8]3/,
  エッセイ: /^9[1-8]4/,
  海外文学: /^9[2-8]3/,
  科学: /^4/,
  数学: /^41/,
  物理学: /^42/,
  生物学: /^46/,
  宇宙: /^44/,
  "医学・健康": /^49/,
  歴史: /^2[0-7]/,
  日本史: /^21/,
  世界史: /^20|^2[2-7]/,
  "哲学・思想": /^1[0-3]/,
  心理学: /^14/,
  宗教: /^1[6-9]/,
  政治: /^31/,
  経済: /^33/,
  社会: /^36/,
  教育: /^37/,
  "言語・語学": /^8/,
  "芸術・文化": /^7/,
  "IT・テクノロジー": /^007/,
  ノンフィクション: /^916/,
};
export function subjectKey(genre, type) {
  if (!Object.hasOwn(subjects, genre) || !["", "新書", "文庫"].includes(type))
    return null;
  return "ndc:" + genre + ":" + type;
}
export const recordSize = 24;
