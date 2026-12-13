import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs";
const server = process.env.URL ? null : (await import("./local.mjs")).server;
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 830 } });
  const seed = new Set(
    JSON.parse(fs.readFileSync("public/books.json")).map((b) => b.id),
  );
  const wait = () =>
    p.waitForResponse((r) => r.url().includes("/api/discover"), {
      timeout: 30000,
    });
  let response = wait();
  await p.goto(process.env.URL || "http://127.0.0.1:3000", {
    waitUntil: "domcontentloaded",
  });
  await p.waitForSelector("article .loaded");
  for (let i = 0; i < 3; i++) {
    let r = await response;
    console.log("API", r.status());
    if (r.ok) {
      let data = await r.json();
      let fresh = data.filter((b) => b.cover && !seed.has(b.id));
      console.log("new", fresh.length, fresh[0]?.source, fresh[0]?.title);
      if (fresh.length) break;
    }
    if (i === 2) throw Error("No fresh results");
    response = wait();
    await p.locator("#live button").click();
  }
  await expect(p.locator("#live")).toContainText("新しく");
  await p.locator("#live button").click();
  let first = p.locator("article").first();
  await first.locator(".loaded").waitFor({ timeout: 15000 });
  let id = await first.getAttribute("data-id");
  assert(!seed.has(id));
  await first.locator(".fav").click();
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForSelector("article");
  await p.locator("#tools [data-action=shelf]").click();
  await expect(p.locator("article")).toHaveAttribute("data-id", id);
  console.log("saved", id);
} finally {
  await browser.close();
  server?.close();
}
