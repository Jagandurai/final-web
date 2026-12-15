import { spawn } from "node:child_process";
import fs from "node:fs";
import { MongoMemoryServer } from "mongodb-memory-server";
import { chromium } from "@playwright/test";
import { seed, fakeEnv } from "./tests/e2e/seed.mjs";
const urls = JSON.parse(fs.readFileSync("C:/Users/tamil/AppData/Local/Temp/claude/s/668123459214/scratchpad/seed.json","utf8")).data.map((i) => i.image_url);
const mongo = await MongoMemoryServer.create(); const uri = mongo.getUri("test"); await seed(uri, urls);
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3300"], { env: { ...process.env, ...fakeEnv, MONGO_URI: uri }, stdio: "ignore" });
for (let i = 0; i < 60; i++) { try { await fetch("http://localhost:3300/healthz"); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
const browser = await chromium.launch({ channel: "msedge" });
const links = new Set();
for (const width of [360, 1440]) for (const path of ["/", "/service", "/gallery", "/contact", "/terms"]) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  const problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push("console: " + m.text().slice(0, 140)));
  page.on("response", (r) => r.status() >= 400 && problems.push(r.status() + " " + r.url().slice(0, 120)));
  await page.goto("http://localhost:3300" + path);
  for (let y = 0; y < 15000; y += 500) { await page.mouse.wheel(0, 500); await page.waitForTimeout(50); }
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => ({
    broken: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src.slice(0, 120)),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
    noAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
  }));
  info.links.forEach((l) => links.add(l));
  console.log(width, path, JSON.stringify({ broken: info.broken, overflow: info.overflow, noAlt: info.noAlt, problems: [...new Set(problems)].slice(0, 5) }));
  await page.close();
}
for (const l of links) console.log("link", l, l.startsWith("/") ? (await fetch("http://localhost:3300" + l)).status : "external");
await browser.close(); app.kill(); await mongo.stop();
