import { chromium, expect } from "@playwright/test";
const server = process.env.URL ? null : (await import("./local.mjs")).server;
const browser = await chromium.launch({ channel: "msedge" });
try {
  for (const [width, q] of [
    [390, "白夜行"],
    [1280, "9784065432723"],
  ]) {
    const p = await browser.newPage({ viewport: { width, height: 840 } });
    await p.route("**/api/discover*", (r) => r.abort());
    await p.goto(process.env.URL || "http://127.0.0.1:3000", {
      waitUntil: "domcontentloaded",
    });
    await p.waitForSelector("article");
    await p.click("#tools [data-action=search]");
    await p.fill("#query input", q);
    await p.press("#query input", "Enter");
    await p.locator("article .book").first().click();
    let body = p.locator("#description p");
    await body.waitFor({ timeout: 16000 });
    console.log(width, q, (await body.textContent()).length);
    await expect(p.locator("#description a").first()).toContainText(
      "Apple Books",
    );
    await p.close();
  }
} finally {
  await browser.close();
  server?.close();
}
