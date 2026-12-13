import { chromium, expect } from "@playwright/test";
const server = process.env.URL ? null : (await import("./local.mjs")).server;
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 820 } });
  p.setDefaultTimeout(32000);
  p.on("pageerror", console.error);
  let calls = 0,
    seed = false;
  p.on("request", (r) => {
    if (r.url().includes("books.json")) seed = true;
  });
  const wait = () =>
    p.waitForResponse(
      (r) => r.url().includes("/api/discover") && r.status() === 200,
    );
  let response = wait();
  await p.goto(process.env.URL || "http://127.0.0.1:3000", {
    waitUntil: "domcontentloaded",
  });
  const batch = async () => {
    let api = await response;
    expect(api.headers()["x-book-sampling"]).toBe("isbn-all");
    let rows = await api.json();
    expect(rows.every((b) => /^9784[0-9]{9}$/.test(b.id))).toBeTruthy();
    await p.waitForSelector('article img.loaded:not([src="/apple.svg"])');
    let ids = await p
      .locator("article")
      .evaluateAll((items) => items.map((x) => x.dataset.id));
    console.log(++calls, rows.length, ids.length, ids[0]);
    expect(ids.every((id) => rows.some((b) => b.id === id))).toBeTruthy();
    return ids;
  };
  let first = await batch();
  await p.locator(".fav").first().click();
  response = wait();
  await p.locator("nav [data-action=shuffle]").click();
  let next = await batch();
  expect(next.some((id) => first.includes(id))).toBeFalsy();
  response = wait();
  await p.reload({ waitUntil: "domcontentloaded" });
  await batch();
  await p.click("#tools [data-action=shelf]");
  await expect(p.locator("article").first()).toHaveAttribute(
    "data-id",
    first[0],
  );
  expect(seed).toBeFalsy();
} finally {
  await browser.close();
  server?.close();
}
