export function isbn(raw) {
  let s = raw.normalize("NFKC").replace(/[-\s]/g, "").toUpperCase();
  const check = (x, m) =>
    [...x].reduce(
      (a, c, i) =>
        a + (c === "X" ? 10 : +c) * (m === 11 ? 10 - i : i % 2 ? 3 : 1),
      0,
    );
  if (/^\d{9}[\dX]$/.test(s) && check(s, 11) % 11 === 0) {
    s = "978" + s.slice(0, 9);
    s += (10 - (check(s, 10) % 10)) % 10;
  }
  if (!/^97[89]\d{10}$/.test(s) || check(s, 10) % 10) return;
  let t = s.slice(3, 12);
  return {
    isbn13: s,
    isbn10: s.startsWith("978")
      ? t + "0123456789X"[(11 - (check(t, 11) % 11)) % 11]
      : "",
  };
}
