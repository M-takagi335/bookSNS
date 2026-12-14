import { chromium, expect } from "@playwright/test";
const server = process.env.URL ? null : (await import("./local.mjs")).server;
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 820 } });
  p.setDefaultTimeout(44000);
  p.on("pageerror", console.error);
  p.on("response", (r) => {
    if (r.url().includes("/api/discover"))
      console.log(decodeURI(r.url()), r.status());
  });
  await p.goto(process.env.URL || "http://127.0.0.1:3000", {
    waitUntil: "domcontentloaded",
  });
  for (const genre of [
    "小説全般",
    "新書",
    "ミステリー",
    "新書",
    "科学",
    "すべて",
    "エッセイ",
  ]) {
    await p
      .locator("#top section button")
      .getByText(genre, { exact: true })
      .click();
    await p.waitForSelector("article .cover img.loaded");
    console.log(genre, await p.locator("article").count());
    if (genre === "すべて") continue;
    await p.locator("article .book").first().click();
    await expect(p.locator(".detail")).toContainText(genre);
    if (genre === "小説全般")
      await expect(p.locator(".detail")).toContainText(/NDC 9[1-8]3/);
    if (genre === "科学")
      await expect(p.locator(".detail")).toContainText("新書");
    await p.click(".close");
  }
} finally {
  await browser.close();
  server?.close();
}
