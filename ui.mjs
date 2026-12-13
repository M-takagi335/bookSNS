import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
const server = (await import("./local.mjs")).server;
const rows = JSON.parse(fs.readFileSync("test-books.json"));
const browser = await chromium.launch({ channel: "msedge" });
try {
  for (let width of [390, 1280]) {
    let p = await browser.newPage({ viewport: { width, height: 830 } });
    let calls = 0;
    await p.route("**/api/discover*", (r) => {
      calls++;
      if (calls === 1) return r.fulfill({ status: 503 });
      return r.fulfill({ json: rows.slice(calls - 2, calls) });
    });
    await p.addInitScript((b) => {
      localStorage.discovery = JSON.stringify([b]);
      localStorage.lists = JSON.stringify([[b.id], [], [], [], []]);
    }, rows[5]);
    await p.goto("http://127.0.0.1:3000");
    await p.waitForSelector("#end [data-action=retry]");
    await expect(p.locator("article")).toHaveCount(0);
    await p.click("#end [data-action=retry]");
    await p.waitForSelector("article");
    await expect(
      p.locator('article[data-id="' + rows[5].id + '"]'),
    ).toHaveCount(0);
    await p.click("#tools [data-action=shelf]");
    await expect(p.locator("article")).toHaveAttribute("data-id", rows[5].id);
    console.log(width, "offline retry and shelf OK");
    await p.close();
  }
} finally {
  await browser.close();
  server.close();
}
