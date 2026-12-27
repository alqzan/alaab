/* ألعاب 2.12 قسم 18: أداء ومقاسات — Chromium نظامي فقط (Firefox/WebKit
   محجوبان 403 سياسة بيئة، انظر التقرير). file:// بلا خادم محلي.
   node docs/v212/raw/16-perf.js → 16-perf.json */
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.join(__dirname, "..", "..", "..");
const { chromium } = require(path.join(ROOT, ".pw", "node_modules", "playwright"));

/* أحجام الأصول */
function sizes() {
  const walk = (d, acc) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if ([".pw", "dist", "docs", "node_modules", "undefined"].includes(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc); else acc.push(p); } return acc; };
  const files = walk(ROOT, []).map(p => ({ rel: path.relative(ROOT, p), bytes: fs.statSync(p).size }));
  const byExt = {}; let total = 0;
  for (const f of files) { const ext = path.extname(f.rel) || "(none)";
    byExt[ext] = (byExt[ext] || 0) + f.bytes; total += f.bytes; }
  const gz = rel => zlib.gzipSync(fs.readFileSync(path.join(ROOT, rel))).length;
  const top = files.sort((a, b) => b.bytes - a.bytes).slice(0, 12)
    .map(f => ({ ...f, gzip: /\.(js|html|css|json|svg)$/.test(f.rel) ? gz(f.rel) : null }));
  return { totalBytesExclDocsDistPw: total, fileCount: files.length,
    byExt: Object.fromEntries(Object.entries(byExt).sort((a, b) => b[1] - a[1])),
    top, indexGzip: gz("index.html") };
}

const VIEWPORTS = [
  { name: "phone320", width: 320, height: 568 },
  { name: "phone390", width: 390, height: 844 },
  { name: "tablet768", width: 768, height: 1024 },
  { name: "laptop1366", width: 1366, height: 768 },
  { name: "tv1920", width: 1920, height: 1080 },
  { name: "tv4k", width: 3840, height: 2160 },
];
const PAGES = ["index.html", "mafia.html", "seenjeem.html", "makrak.html", "couples.html", "hurouf.html"];

(async () => {
  const out = { meta: { date: "2026-12-27", browser: "system Chromium via /opt/hatch/bin/hatch-chromium-sandbox",
    firefoxWebkit: "install attempted 2026-12-27: 403 policy_denied (both)", transport: "file://" },
    sizes: sizes(), pages: {} };
  const browser = await chromium.launch({ executablePath: "/opt/hatch/bin/hatch-chromium-sandbox",
    args: ["--allow-file-access-from-files"] });
  out.meta.chromiumVersion = browser.version();
  for (const page of PAGES) {
    out.pages[page] = {};
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const pg = await ctx.newPage();
      const errors = []; pg.on("pageerror", e => errors.push(String(e).slice(0, 120)));
      const t0 = Date.now();
      await pg.goto("file://" + path.join(ROOT, page), { waitUntil: "load", timeout: 30000 });
      const loadMs = Date.now() - t0;
      await pg.waitForTimeout(400);
      const m = await pg.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0] || {};
        const res = performance.getEntriesByType("resource");
        return {
          domNodes: document.querySelectorAll("*").length,
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          hOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          resources: res.length,
          resourceBytes: res.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0),
          domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd || 0),
          loadEventMs: Math.round(nav.loadEventEnd || 0),
          heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
          title: document.title.slice(0, 40),
        };
      });
      // زمن إعادة رسم/تفاعل بسيط: قياس rAF مرتين
      const rafMs = await pg.evaluate(() => new Promise(done => {
        const a = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => done(+(performance.now() - a).toFixed(1))));
      }));
      out.pages[page][vp.name] = { loadMs, raf2Ms: rafMs, ...m, pageErrors: errors.slice(0, 3) };
      await ctx.close();
    }
    console.log(page, JSON.stringify(Object.fromEntries(Object.entries(out.pages[page])
      .map(([k, v]) => [k, { loadMs: v.loadMs, overflow: v.hOverflow, heapMB: v.heapMB, dom: v.domNodes, err: v.pageErrors.length }]))));
  }
  // بارد مقابل دافئ للرئيسية (نفس السياق، 5 تحميلات)
  { const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const pg = await ctx.newPage(); const times = [];
    for (let i = 0; i < 5; i++) { const t0 = Date.now();
      await pg.goto("file://" + path.join(ROOT, "index.html"), { waitUntil: "load" });
      times.push(Date.now() - t0); }
    out.indexWarmLoadMs = times; await ctx.close(); }
  await browser.close();
  fs.writeFileSync(path.join(__dirname, "16-perf.json"), JSON.stringify(out, null, 1));
  console.log("sizes", JSON.stringify({ totalMB: +(out.sizes.totalBytesExclDocsDistPw / 1048576).toFixed(2),
    indexGzipKB: Math.round(out.sizes.indexGzip / 1024), top3: out.sizes.top.slice(0, 3) }));
  console.log("indexWarmLoadMs", out.indexWarmLoadMs, "chromium", out.meta.chromiumVersion);
})().catch(e => { console.error("PERF FAIL", e); process.exit(1); });
