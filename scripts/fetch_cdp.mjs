#!/usr/bin/env node
/**
 * Node/CDP fetcher for lolonolo pages (same cache contract as fetch_many.py).
 *
 * Drives the Obscura CDP session, fetches one URL at a time, and writes
 * settled HTML to output/.cache/html/<sha1(url)>.html. Cached files larger
 * than 2 KB are skipped unless --force is passed.
 *
 * Why this exists: the original fetch_many.py needs the Python Playwright
 * package; when that environment breaks, Node Playwright (already a dev
 * dependency for e2e tests) speaks the same CDP protocol and can use the
 * exact same cache files. fetch_batch.py falls back to this script
 * automatically when Python Playwright cannot be imported.
 *
 * Usage:
 *   node scripts/fetch_cdp.mjs config/fetch_courses_2026.txt [--force]
 *
 * Environment:
 *   OBSCURA_CDP   CDP endpoint (default http://127.0.0.1:9222)
 *   FETCH_TIMEOUT per-attempt navigation/challenge budget in seconds (default 60)
 *   FETCH_WAIT    settle time after the page is ready, in ms (default 4000)
 *   FETCH_BLOCK   comma-separated resource types to abort (default media,image,font)
 */
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = path.join(ROOT, "output/.cache/html");
const CDP = process.env.OBSCURA_CDP || "http://127.0.0.1:9222";
const CHALLENGE = ["__challenge/probes.js", "HASHCASH_CONFIG", "Checking your browser"];

const args = process.argv.slice(2);
const force = args.includes("--force");
const listFile = args.find((a) => !a.startsWith("--"));
if (!listFile) {
  console.error("usage: node scripts/fetch_cdp.mjs <url-list.txt> [--force]");
  process.exit(2);
}

const timeoutMs = Number(process.env.FETCH_TIMEOUT || 60) * 1000;
const waitMs = Number(process.env.FETCH_WAIT || 4000);
const blocked = new Set((process.env.FETCH_BLOCK || "media,image,font").split(",").map((s) => s.trim()).filter(Boolean));

const sha1 = (text) => createHash("sha1").update(text, "utf8").digest("hex");
const isChallenge = (html) => CHALLENGE.some((marker) => html.includes(marker));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const urls = readFileSync(path.resolve(ROOT, listFile), "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"));

mkdirSync(CACHE, { recursive: true });

const browser = await chromium.connectOverCDP(CDP);
const ctx = browser.contexts()[0] || (await browser.newContext());
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
await page.setExtraHTTPHeaders({
  "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.5",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
});
if (blocked.size) {
  await page.route("**/*", (route) =>
    blocked.has(route.request().resourceType()) ? route.abort() : route.continue(),
  );
}

let ok = 0;
let failed = 0;
let skipped = 0;

for (let i = 0; i < urls.length; i++) {
  const url = urls[i];
  const dest = path.join(CACHE, sha1(url) + ".html");

  if (!force && existsSync(dest) && statSync(dest).size > 2000) {
    skipped++;
    console.log(`[${i + 1}/${urls.length}] cached ${url}`);
    continue;
  }

  let saved = false;
  let lastError = "";
  for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
    const started = Date.now();
    try {
      let status = null;
      try {
        const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
        status = response ? response.status() : null;
      } catch (error) {
        // A challenge page can reload itself past the original navigation;
        // check the settled document below before giving up on this attempt.
        lastError = String(error.message || error);
      }

      let html = "";
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          html = await page.content();
        } catch {
          await sleep(500);
          continue;
        }
        if (html.length > 3000 && !isChallenge(html)) break;
        await sleep(500);
      }
      await sleep(waitMs);
      html = await page.content();

      if (isChallenge(html) || html.length < 3000) {
        throw new Error(`challenge=${isChallenge(html)} len=${html.length} status=${status}`);
      }

      writeFileSync(dest, html, "utf8");
      const title = await page.title().catch(() => "");
      console.log(JSON.stringify({
        url,
        status: "ok",
        http: status,
        bytes: html.length,
        title,
        seconds: Number(((Date.now() - started) / 1000).toFixed(1)),
      }));
      ok++;
      saved = true;
      lastError = "";
    } catch (error) {
      lastError = String(error.message || error).slice(0, 300);
      if (attempt < 3) await sleep([5000, 20000][attempt - 1]);
    }
  }

  if (!saved) {
    console.log(JSON.stringify({ url, status: "failed", error: lastError }));
    failed++;
  }
  await sleep(2000 + (Math.random() - 0.5));
}

console.log(`done: ok=${ok} failed=${failed} cached=${skipped}`);
process.exit(0);
