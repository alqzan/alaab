/* 2.12/08 — اختبار أعمى: نقر عام بلا معرفة إجابات/حالة داخلية، لكل صفحة
   في القسم ٨. يرصد أخطاء الصفحة، عدد الشاشات المميزة، وهل تقدّم اللعب.
   التشغيل: node docs/v212/08-blind.js [صفحة...] */
"use strict";
const path = require("path");
const { chromium } = require(path.join(__dirname, "..", "..", ".pw", "node_modules", "playwright"));
const ROOT = path.resolve(__dirname, "..", "..");
const PAGES = process.argv.slice(2).length ? process.argv.slice(2) : [
  "min-akoon.html", "khammen.html", "huruf.html", "codenames.html",
  "jawlat.html", "mafia.html", "makrak.html?game=reveal&rounds=3",
  "makrak.html?game=warret&rounds=3", "makrak.html?game=impossible&rounds=3",
  "makrak.html?game=telepathy&rounds=3", "makrak.html?game=distribute&rounds=3",
  "makrak.html?game=trust&rounds=3", "makrak.html?game=izhalni&rounds=3",
  "makrak.html?game=silent&rounds=3", "makrak.html", "mzad.html",
  "souq.html", "secrets.html", "conflict.html", "memory.html", "director.html"
];
const AVOID = /رجوع|الرئيسية|ألعاب$|طريقة اللعب|كيف|إعدادات|حذف|مسح|خروج|إلغاء|discard|home|back/i;
const PREFER = /ابدأ|بدء|العب|التالي|التالية|دور|جاهز|ورّني|وريني|أنا |حفظته|اعتماد|تأكيد|موافق|كشف|اكشف|النتيجة|جولة|مرّر|مرر|تمام|صح|غلط|تخط|إنهاء|انهاء|اعرض|أرسل|ارسل|قفل|اقفل|صوّت|صوت|اختر|سمِّ|زيد|زايد|مرّ|مرر الدور|pass|start|next/i;
(async () => {
  const browser = await chromium.launch({
    executablePath: "/opt/hatch/bin/hatch-chromium-sandbox",
    args: ["--allow-file-access-from-files", "--no-sandbox"]
  });
  let bad = 0;
  for (const pg of PAGES) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e.message || e).slice(0, 140)));
    page.on("dialog", d => d.accept().catch(() => {}));
    const screens = new Set(); let clicks = 0, stuck = 0;
    try {
      await page.goto("file://" + path.join(ROOT, pg), { waitUntil: "load", timeout: 20000 });
      await page.waitForTimeout(600);
      for (let step = 0; step < 70; step++) {
        const txt = await page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => "");
        const hash = txt.replace(/\d+/g, "#").slice(0, 600);
        if (screens.has(hash)) stuck++; else { screens.add(hash); stuck = 0; }
        if (stuck > 14) break;
        /* تعبئة أسماء/نصوص فارغة */
        await page.evaluate(() => {
          const names = ["أحمد", "سارة", "خالد", "نورة", "فهد", "ريم", "عمر", "هند"];
          let i = 0;
          document.querySelectorAll("input[type=text],input:not([type])").forEach(el => {
            if (el.offsetParent && !el.value) {
              el.focus(); el.value = names[i++ % names.length];
              el.dispatchEvent(new Event("input", { bubbles: true }));
              el.dispatchEvent(new Event("change", { bubbles: true }));
            }
          });
        }).catch(() => {});
        const clicked = await page.evaluate(({ avoid, prefer }) => {
          const av = new RegExp(avoid, "i"), pr = new RegExp(prefer, "i");
          const els = [...document.querySelectorAll("button,[role=button],a.btn,.btn")]
            .filter(el => el.offsetParent && !el.disabled &&
              el.getBoundingClientRect().width > 8 && el.getBoundingClientRect().height > 8);
          const label = el => (el.innerText || el.getAttribute("aria-label") || "").trim();
          const good = els.filter(el => !av.test(label(el)));
          if (!good.length) return null;
          const pref = good.filter(el => pr.test(label(el)));
          const pool = pref.length ? pref : good;
          const el = pool[Math.floor(Math.random() * Math.min(pool.length, 6))];
          const l = label(el).slice(0, 40);
          el.click();
          return l;
        }, { avoid: AVOID.source, prefer: PREFER.source }).catch(() => null);
        if (!clicked) break;
        clicks++;
        await page.waitForTimeout(260);
      }
    } catch (e) { errors.push("goto/step: " + String(e.message || e).slice(0, 140)); }
    const finalTxt = await page.evaluate(() =>
      document.body.innerText.replace(/\s+/g, " ").slice(0, 160)).catch(() => "");
    const flag = errors.length ? "FAIL" : "ok  ";
    if (errors.length) bad++;
    console.log(flag, pg, "| نقرات", clicks, "| شاشات", screens.size,
      "| أخطاء", errors.length, errors.length ? errors[0] : "", "| آخر:", finalTxt.slice(0, 90));
    await ctx.close();
  }
  await browser.close();
  console.log(bad ? "FAIL صفحات بأخطاء: " + bad : "OK بلا أخطاء صفحة");
  process.exit(bad ? 1 : 0);
})();
