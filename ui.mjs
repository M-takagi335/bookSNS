import { chromium, expect } from "@playwright/test";
import { createServer } from "node:http";
import fs from "node:fs";
const server = createServer((req, res) => {
  let file = req.url === "/" ? "/index.html" : req.url;
  if (!/^\/[\w.-]+$/.test(file) || !fs.existsSync("public" + file))
    return res.writeHead(404).end();
  res.setHeader(
    "content-type",
    {
      js: "text/javascript",
      css: "text/css",
      svg: "image/svg+xml",
      html: "text/html; charset=utf-8",
      json: "application/json",
    }[file.split(".").pop()],
  );
  res.end(fs.readFileSync("public" + file));
}).listen(4123, "127.0.0.1");
const browser = await chromium.launch({ channel: "msedge" });
try {
  for (let width of [390, 1280]) {
    let p = await browser.newPage({ viewport: { width, height: 830 } });
    p.on("pageerror", console.error);
    p.setDefaultTimeout(6000);
    await p.goto(process.env.URL || "http://127.0.0.1:4123", {
      waitUntil: "domcontentloaded",
    });
    let click = (s) => p.locator(s).first().click();
    await p.waitForSelector(".cover img.loaded");
    await p.waitForTimeout(1500);
    console.log(width, await p.locator(".cover img.loaded").count());
    await p.screenshot({ path: width + ".png" });
    const ids = async () =>
      p
        .locator("article")
        .evaluateAll((items) => items.map((x) => x.dataset.id));
    const first = await ids();
    await p.locator("[data-action=shuffle]:visible").first().click();
    expect((await ids()).some((id) => first.includes(id))).toBe(false);
    for (const mode of [0, 2, 1]) {
      await click('[data-action=mode][data-v="' + mode + '"]');
      await p.waitForSelector("article");
    }
    await click("#tools [data-action=settings]");
    await p.selectOption("[name=theme]", "ダーク");
    await click("#prefs .primary");
    await expect(p.locator("html")).toHaveAttribute("data-theme", "ダーク");
    await click(".fav");
    await click(".book");
    await click('[data-action=save][data-v="1"]');
    await click(".close");
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await p.waitForSelector("article:nth-child(25)");
    await click("[data-action=genre][data-v=新書]");
    await click("[data-action=genre][data-v=科学]");
    await click(".book");
    await expect(p.locator(".detail")).toContainText("新書");
    await click(".close");
    await click('[data-action=genre][data-v=""]');
    await click("#tools [data-action=search]");
    await p.fill("#query input", "東野圭吾");
    await p.press("#query input", "Enter");
    await expect(
      p
        .locator("article .book > small")
        .filter({ hasText: /^東野圭吾$/ })
        .first(),
    ).toBeVisible();
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("article");
    await click("#tools [data-action=shelf]");
    await expect(p.locator("article")).toHaveCount(1);
    await p.close();
  }
} finally {
  await browser.close();
  server.close();
}
