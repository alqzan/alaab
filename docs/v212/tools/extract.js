#!/usr/bin/env node
/* ألعاب 2.12 — منظومة استخراج المحتوى الفعلي بعد التحويلات + فحص برمجي 100%.
   لا يعدّل المنتج. يحمّل ملفات البيانات في vm معزول بتخزين نظيف، يطبّق
   تحويلات وقت التشغيل نفسها (CMS filterBank/apply، تجميع لمّة، دمج المباراة،
   defaultBank لخمّن، WORD_BANK لفك الحروف...) ثم يكتب سجلات JSONL لكل بنك
   وCOVERAGE.csv وISSUES.csv وout/manifest.json. لا يطبع نصوص الأسئلة.
   الاستعمال: node docs/v212/tools/extract.js [--bank id] [--mode standard|family|safe]
              [--as-of YYYY-MM-DD] [--check-only] [--batch n --size s] [--list] */
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path"), crypto = require("crypto");
const ROOT = path.join(__dirname, "..", "..", "..");
const OUT = path.join(__dirname, "..", "out");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const MODE = opt("mode", "standard");
const ASOF = opt("as-of", new Date().toISOString().slice(0, 10));
const CHECK_ONLY = args.includes("--check-only");
const ONLY = opt("bank", null);

/* ---------- تحميل معزول بتخزين نظيف وتاريخ ثابت ---------- */
const _ctxCache=new Map();
function loadCtx(scripts, mode) {
  const _k=scripts.join("|")+"#"+(mode||"standard");
  if(_ctxCache.has(_k))return _ctxCache.get(_k);
  const store = new Map();
  if (mode && mode !== "standard") store.set("alaab_host_v1", JSON.stringify({ mode }));
  const FixedDate = class extends Date {
    constructor(...a) { super(...(a.length ? a : [ASOF + "T12:00:00+03:00"])); }
    static now() { return new Date(ASOF + "T12:00:00+03:00").getTime(); }
  };
  const el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild() {}, setAttribute() {}, getAttribute: () => null, addEventListener() {},
    querySelector: () => null, querySelectorAll: () => [], children: [], textContent: "", innerHTML: "" });
  const c = { console: { log() {}, warn() {}, error() {} }, URLSearchParams, URL, TextEncoder, TextDecoder,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
    Date: FixedDate, Math, JSON, Intl };
  c.window = c; c.self = c; c.globalThis = c; c.addEventListener = () => {}; c.innerWidth = 1200; c.innerHeight = 800;
  c.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
    getElementById: () => null, createElement: el, body: el(), documentElement: el(), head: el(), readyState: "complete" };
  c.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() };
  c.sessionStorage = c.localStorage;
  c.navigator = { userAgent: "v212-extract", language: "ar", vibrate() {} };
  c.location = { search: "", hash: "", pathname: "/", href: "http://x/", origin: "http://x" };
  c.fetch = () => Promise.reject(new Error("no-net"));
  c.matchMedia = () => ({ matches: false, addEventListener() {} });
  c.performance = { now: () => 0 };
  for (const s of scripts) vm.runInNewContext(fs.readFileSync(path.join(ROOT, s), "utf8"), c, { filename: s, timeout: 15000 });
  _ctxCache.set(_k,c); return c;
}
const CMS = ["js/alaab-content.js", "js/alaab-banks.js"];
/* بنك CMS: تحميل البيانات ثم ALAAB_BANKS.apply كما تفعل الصفحة حرفيًا */
function cmsCtx(dataScripts, game, mode) {
  const c = loadCtx([...dataScripts, ...CMS], mode);
  c.__applied=c.__applied||{}; if(!c.__applied[game]){c.ALAAB_BANKS.apply(game);c.__applied[game]=1;}
  return c;
}
/* mz/bm/nh: filterBank داخل ملف اللعبة؛ بتخزين نظيف لا عناصر يدوية،
   فالنتيجة = ترشيح الحساسية/الحالة فقط (mapCustom لا يمس الأصلي). */
function filterCtx(dataScripts, game, mode, pick) {
  const c = loadCtx([...dataScripts, "js/alaab-content.js"], mode);
  return { c, out: c.ALAAB_CONTENT.filterBank(game, pick(c).slice(), x => x.id, null) };
}
/* استخراج ثابت مضمّن من HTML (huruf.html) بموازنة أقواس، بلا تشغيل الصفحة */
function inlineConst(file, name) {
  const src = fs.readFileSync(path.join(ROOT, file), "utf8");
  const m = new RegExp("(?:const|let|var)\\s+" + name + "\\s*=\\s*").exec(src);
  if (!m) throw new Error(name + " not found in " + file);
  let i = m.index + m[0].length, depth = 0, q = null, esc = false;
  for (let j = i; j < src.length; j++) {
    const ch = src[j];
    if (q) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { q = ch; continue; }
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) { depth--; if (depth === 0) { i = j + 1; break; } }
    else if (ch === ";" && depth === 0) { i = j; break; }
  }
  return vm.runInNewContext("(" + src.slice(m.index + m[0].length, i) + ")", {});
}
const R = (id, primary, data) => ({ id: String(id), primary: primary == null ? "" : String(primary), data });
const arr = (a, idf, pf) => (a || []).map((x, i) => R(idf ? idf(x, i) : (x.id ?? i), pf ? pf(x) : "", x));

/* ---------- سجل البنوك: كل بنك فعلي يقرأه محرك لعبة، بعد تحويلاته ---------- */
const BANKS = [];
const B = (bank, game, name, source, transform, load, req) =>
  BANKS.push({ bank, game, name, source, transform, load, req: req || [],
    dupSev: ["cn-clusters","shafra-words","jw-hl","cp-data","cp-romantic","cp-bold"].includes(bank) ? "info" : "warn" });

B("catalog", "-", "كتالوج الألعاب", "js/games-data.js", "ALAAB_GAMES.all()", () => {
  const c = loadCtx(["js/games-data.js"]); const g = c.ALAAB_GAMES.all();
  return { raw: g.length, records: arr(g, x => x.id, x => x.name), sub: { version: c.ALAAB_GAMES.version } };
}, ["id", "name", "href"]);
B("mono-tiles", "mono", "عقارات: الخانات", "js/monopoly-data.js", "MONOPOLY_DATA.TILES", () => {
  const c = loadCtx(["js/monopoly-data.js"]); const d = c.MONOPOLY_DATA;
  return { raw: d.TILES.length, records: arr(d.TILES, (x, i) => "tile-" + i, x => x.name),
    sub: { zones: Object.keys(d.ZONES).length, levels: d.LEVELS.length, tokens: d.TOKENS.length, aiNames: d.AI_NAMES.length, aiProfiles: d.AI_PROFILES.length, modes: Object.keys(d.MODES).length } };
}, ["type", "name"]);
B("mono-events", "mono", "عقارات: الأحداث", "js/monopoly-data.js", "MONOPOLY_DATA.EVENTS+MARKET", () => {
  const c = loadCtx(["js/monopoly-data.js"]); const d = c.MONOPOLY_DATA;
  return { raw: d.EVENTS.length + d.MARKET.length,
    records: [...arr(d.EVENTS, x => x.id, x => x.text), ...arr(d.MARKET, x => "market-" + x.id, x => x.name)] };
}, ["id"]);
B("mak-questions", "mak", "من أنا: الأسئلة", "js/questions.js", "DEFAULT_QUESTIONS", () => {
  const c = loadCtx(["js/questions.js"]);
  return { raw: c.DEFAULT_QUESTIONS.length, records: arr(c.DEFAULT_QUESTIONS, x => x.id, x => x.answer),
    sub: { cats: c.CATEGORIES.length, levels: c.LEVELS.length } };
}, ["id", "cat", "lvl", "clues", "answer"]);
B("mak-quality", "mak", "من أنا: قائمة الجودة", "js/questions.js", "MAK_QUALITY_V5 (يستهلكها app.js)", () => {
  const c = loadCtx(["js/questions.js"]);
  return { raw: c.MAK_QUALITY_V5.length, records: c.MAK_QUALITY_V5.map((x, i) => R("q5-" + i, x, { text: x })) };
});
B("kh", "kh", "خمّن وش هو", "js/khammen-data.js", "CMS apply(kh) على KH_RAW ثم defaultBank: id=فئة-ترتيب، cat=KH_RECAT||الأصل، syn مقسومة |", mode => {
  const c = cmsCtx(["js/khammen-data.js"], "kh", mode);
  const rawN = Object.values(loadCtx(["js/khammen-data.js"]).KH_RAW).reduce((a, x) => a + x.length, 0);
  const out = [];
  Object.keys(c.KH_RAW).forEach(cat => c.KH_RAW[cat].forEach((r, i) =>
    out.push(R(cat + "-" + (i + 1), r[0], { id: cat + "-" + (i + 1), cmsId: "kh:" + cat + ":" + r[0],
      cat: (c.KH_RECAT || {})[r[0]] || cat, srcCat: cat, name: r[0], emoji: r[1],
      syn: r[2] ? r[2].split("|") : [], lvl: r[3] }))));
  return { raw: rawN, records: out, cms: "kh",
    sub: { cats: c.KH_CATS.length, simGroups: (c.KH_SIM || []).length, recat: Object.keys(c.KH_RECAT || {}).length } };
}, ["id", "cat", "name", "lvl"]);
B("kh-photos", "kh/jw", "صور خمّن المدمجة", "js/khammen-photos.js", "KH_PHOTOS مفاتيح فقط (src لا يُنسخ)", () => {
  const c = loadCtx(["js/khammen-photos.js"]); const k = Object.keys(c.KH_PHOTOS);
  return { raw: k.length, records: k.map(id => R(id, id, { id, hasSrc: !!(c.KH_PHOTOS[id] && c.KH_PHOTOS[id].src),
    srcKind: String((c.KH_PHOTOS[id] || {}).src || "").slice(0, 5) })) };
});
B("hf", "hf", "فك الحروف", "huruf.html (مضمّن)", "WORD_BANK→DEFAULT_WORDS: easy+medium+hard كلمات، phrases/short مقسومة |؛ RENAMED/REMOVED للترحيل فقط", () => {
  const wb = inlineConst("huruf.html", "WORD_BANK");
  const renamed = inlineConst("huruf.html", "RENAMED");
  const parts = { easy: String(wb.easy || "").split(" "), medium: String(wb.medium || "").split(" "),
    hard: String(wb.hard || "").split(" "), phrases: String(wb.phrases || "").split("|"), short: String(wb.short || "").split("|") };
  const out = []; const sub = {};
  for (const [k, v] of Object.entries(parts)) { const clean = v.map(s => s.trim()).filter(Boolean); sub[k] = clean.length;
    clean.forEach((w, i) => out.push(R(k + "-" + (i + 1), w, { text: w, band: k }))); }
  return { raw: out.length, records: out, sub: { ...sub, renamedKeys: Object.keys(renamed).length } };
});
B("hu", "hu", "حروف وألوف", "js/hurouf-data.js", "CMS apply(hu) على HU_DATA.questions لكل حرف", mode => {
  const c = cmsCtx(["js/hurouf-data.js"], "hu", mode);
  const raw = Object.values(loadCtx(["js/hurouf-data.js"]).HU_DATA.questions).reduce((a, x) => a + x.length, 0);
  const out = [], sub = {};
  for (const [letter, qs] of Object.entries(c.HU_DATA.questions)) { sub[letter] = qs.length;
    qs.forEach(x => out.push(R(x.id, x.q, x))); }
  return { raw, records: out, cms: "hu", sub: { letters: Object.keys(sub).length, perLetter: sub, cats: Object.keys(c.HU_DATA.cats).length } };
}, ["id", "l", "c", "q", "a"]);
B("sw", "sw", "تحدي الصور", "js/suwar-data.js", "CMS apply(sw) على SW_PUZZLES", mode => {
  const raw = loadCtx(["js/suwar-data.js"]).SW_PUZZLES.length;
  const c = cmsCtx(["js/suwar-data.js"], "sw", mode);
  return { raw, records: arr(c.SW_PUZZLES, x => x.id, x => x.a), cms: "sw",
    sub: { cats: c.SW_CATS.length, levels: c.SW_LEVELS.length } };
}, ["id", "c", "l", "a"]);
B("sj", "sj", "سين جيم", "js/seenjeem-data.js", "CMS apply(sj) على SJ_DATA.questions", mode => {
  const raw = loadCtx(["js/seenjeem-data.js"]).SJ_DATA.questions.length;
  const c = cmsCtx(["js/seenjeem-data.js"], "sj", mode);
  return { raw, records: arr(c.SJ_DATA.questions, x => x.id, x => x.q), cms: "sj", sub: { cats: c.SJ_DATA.cats.length } };
}, ["id", "c", "p", "q", "a"]);
B("cn-words", "cn", "الشفرة/كود نيمز: الكلمات", "js/codenames-data.js", "CN_DATA.ALL (مبني داخل الملف من CATS)", () => {
  const c = loadCtx(["js/codenames-data.js"]); const d = c.CN_DATA;
  return { raw: d.ALL.length, records: arr(d.ALL, (x, i) => "cn-" + i, x => x.w),
    sub: { cats: d.CATS.length, clusters: d.CLUSTERS.length, avoidPairs: d.AVOID.length, ver: d.VER } };
}, ["w", "c", "l"]);
B("cn-clusters", "cn", "كود نيمز: عناقيد التلميح", "js/codenames-data.js", "CN_DATA.CLUSTERS+AVOID", () => {
  const c = loadCtx(["js/codenames-data.js"]); const d = c.CN_DATA;
  return { raw: d.CLUSTERS.length + d.AVOID.length,
    records: [...arr(d.CLUSTERS, (x, i) => "cl-" + i, x => x.clue),
              ...d.AVOID.map((x, i) => R("av-" + i, x[0], { a: x[0], b: x[1] }))] };
});
B("shafra-words", "cn/mk-shafra", "الشفرة: حزم الكلمات", "js/shafra-words.js", "SHAFRA_WORDS.packs[].w + syn", () => {
  const c = loadCtx(["js/shafra-words.js"]); const out = [], sub = {};
  for (const [pack, v] of Object.entries(c.SHAFRA_WORDS.packs)) { sub[pack] = v.w.length;
    v.w.forEach((w, i) => out.push(R(pack + "-" + i, typeof w === "string" ? w : w.w, { pack, w }))); }
  return { raw: out.length, records: out, sub: { packs: sub, synGroups: c.SHAFRA_WORDS.syn.length } };
});
B("wsh", "wsh", "وش الصح", "js/wsh-data.js", "CMS apply(wsh) على WSH_QUESTIONS", mode => {
  const raw = loadCtx(["js/wsh-data.js"]).WSH_QUESTIONS.length;
  const c = cmsCtx(["js/wsh-data.js"], "wsh", mode);
  return { raw, records: arr(c.WSH_QUESTIONS, x => x.id, x => x.text), cms: "wsh",
    sub: { cats: c.WSH_CATS.length, familyCats: c.WSH_FAMILY_CATS.length } };
}, ["id", "cat", "lvl", "text", "answer", "decoys"]);
B("br", "br", "برا السالفة", "js/bara-data.js", "CMS apply(br) على BR_BANK", mode => {
  const raw = loadCtx(["js/bara-data.js"]).BR_BANK.length;
  const c = cmsCtx(["js/bara-data.js"], "br", mode);
  return { raw, records: arr(c.BR_BANK, x => x.id, x => x.w), cms: "br", sub: { cats: c.BR_CATS.length } };
}, ["id", "cat", "w"]);

/* لمّة (jw): 14 لعبة داخلية؛ quick مولّدة إجرائيًا بلا بنك */
const JW_SRC = ["js/khammen-photos.js", "js/rattebha-data.js", "js/jw-data.js", "js/jw-years.js",
  "js/jw-map.js", "js/fd-countries.js", "js/fd-dishes.js", "js/jw-hl.js", "js/jw-hl-data.js",
  "js/wh-borders.js", "js/wh-clips.js"];
function jwCtx() {
  const c = loadCtx(JW_SRC);
  /* تحويلا المضيف حرفيًا (jw-host.js:24,40) */
  if (c.JW_BANK && c.JW_HL && c.HL_DATA) c.JW_BANK.hl = c.JW_HL.bankOf(c.HL_DATA, +ASOF.slice(0, 4));
  if (c.JW_BANK && c.RT_QUESTIONS && !c.JW_BANK.order)
    c.JW_BANK.order = c.RT_QUESTIONS.filter(q => q.items && q.items.length >= 4 && q.items.length <= 6)
      .map(q => ({ id: "o" + q.id, l: q.lvl, c: q.cat, t: q.title, r: q.rule, top: q.top, bot: q.bottom, it: q.items, ex: q.ex }));
  return c;
}
for (const [sub, name, pf, req] of [
  ["quiz", "لمّة: أسئلة", x => x.q, ["id", "c", "l", "q", "o"]],
  ["num", "لمّة: أرقام", x => x.q, ["id", "l", "q", "a"]],
  ["snap", "لمّة: لقطة", x => x.a, ["id", "k", "e", "a", "l"]],
  ["pin", "لمّة: حدّد المكان", x => x.q, ["id", "v", "l", "q", "lat", "lon"]],
  ["draw", "لمّة: رسم", x => x.w, ["id", "w", "e", "l"]],
  ["desc", "لمّة: عين الصقر (مشاهد)", x => x.n, ["id", "n", "bg", "it", "l"]],
  ["order", "لمّة: رتّبها (مشتقة)", x => x.t, ["id", "l", "c", "t", "it"]],
  ["hl", "لمّة: فوق ولا تحت", x => x.n, ["id", "mt", "n", "v"]],
]) B("jw-" + sub, "jw", name, sub === "order" ? "js/rattebha-data.js" : sub === "hl" ? "js/jw-hl-data.js" : "js/jw-data.js",
  sub === "order" ? "JW_BANK.order = RT_QUESTIONS بعناصر 4–6 (jw-host)" :
  sub === "hl" ? "JW_BANK.hl = JW_HL.bankOf(HL_DATA, سنة) مع حذف المنتهي" :
  "JW_BANK." + sub + " بعد توسعات/تنظيفات jw-data المضمّنة", () => {
    const c = jwCtx(); const a = c.JW_BANK[sub] || [];
    const extra = sub === "hl" ? { measures: Object.keys(c.HL_DATA.m).length, sources: c.HL_DATA.src.length,
      rawItems: Object.values(c.HL_DATA.items).reduce((s, x) => s + x.length, 0) } : {};
    return { raw: sub === "hl" ? extra.rawItems : a.length, records: arr(a, x => x.id, pf), sub: extra };
  }, req);
B("jw-price", "jw", "لمّة: الأسعار", "js/jw-data.js", "JW_PRICES بعد استبعاد المنتهي JW_PRICE_STALE (playable)", () => {
  const c = jwCtx(); const all = c.JW_BANK.price || [];
  const playable = all.filter(x => !c.JW_PRICE_STALE(x));
  return { raw: all.length, records: arr(playable, x => x.id, x => x.n),
    sub: { staleExcluded: all.length - playable.length, staleIds: all.filter(x => c.JW_PRICE_STALE(x)).map(x => x.id) } };
}, ["id", "n", "p", "src", "url", "ck", "exp"]);
B("jw-year", "jw", "لمّة: سنة الصورة", "js/jw-years.js", "JW_YEARS", () => {
  const c = jwCtx(); return { raw: c.JW_YEARS.length, records: arr(c.JW_YEARS, x => x.id, x => x.t),
    sub: { cats: Object.keys(c.JW_YEAR_CATS).length, regions: Object.keys(c.JW_YEAR_REG).length } };
}, ["id", "img", "y", "t"]);
B("jw-wh", "jw", "لمّة: وين حنا", "js/wh-clips.js", "WH_CLIPS (+FD_COUNTRIES/WH_BORDERS دعم)", () => {
  const c = jwCtx(); return { raw: c.WH_CLIPS.length, records: arr(c.WH_CLIPS, x => x.id, x => x.name),
    sub: { themes: Object.keys(c.WH_THEMES).length, countries: Object.keys(c.FD_COUNTRIES).length,
      borders: Object.keys(c.WH_BORDERS).length } };
}, ["id", "name", "country"]);
B("jw-fd", "jw", "لمّة: سفرة حول العالم fd1/fd2", "js/fd-dishes.js", "FD_DISHES (نمطان على بنك واحد)", () => {
  const c = jwCtx(); return { raw: c.FD_DISHES.length, records: arr(c.FD_DISHES, x => x.id, x => x.ar),
    sub: { countries: Object.keys(c.FD_COUNTRIES).length } };
}, ["id", "ar", "c"]);
B("jw-games", "jw", "لمّة: قائمة الألعاب الداخلية", "js/jw-data.js", "JW_GAMES (14؛ quick إجرائية بلا بنك)", () => {
  const c = jwCtx(); return { raw: c.JW_GAMES.length, records: arr(c.JW_GAMES, x => x.k, x => x.name) };
}, ["k", "name", "mode"]);

B("maf", "maf", "المافيا: أدوار وبطاقات", "js/mafia-engine.js", "MAFIA.ROLES/EXTRAS/TALK_CARDS/DAWN_LINES/PRESETS", () => {
  const c = loadCtx(["js/mafia-engine.js"]); const M = c.MAFIA; const out = [];
  for (const [k, v] of Object.entries(M.ROLES)) out.push(R("role-" + k, v.name || k, { kind: "role", key: k, ...v }));
  for (const [k, v] of Object.entries(M.EXTRAS)) out.push(R("extra-" + k, (v && v.name) || k, { kind: "extra", key: k, ...(typeof v === "object" ? v : { v }) }));
  M.TALK_CARDS.forEach((x, i) => out.push(R("talk-" + i, Array.isArray(x) ? x.join("|") : typeof x === "string" ? x : (x.t || x.text || ""), { kind: "talk", card: x })));
  for (const [k, v] of Object.entries(M.DAWN_LINES)) (Array.isArray(v) ? v : [v]).forEach((x, i) =>
    out.push(R("dawn-" + k + "-" + i, Array.isArray(x) ? x.join("|") : typeof x === "string" ? x : JSON.stringify(x), { kind: "dawn", key: k, text: x })));
  M.PRESETS.forEach(x => out.push(R("preset-" + x.id, x.name, { kind: "preset", ...x })));
  return { raw: out.length, records: out,
    sub: { roles: Object.keys(M.ROLES).length, extras: Object.keys(M.EXTRAS).length, talk: M.TALK_CARDS.length, presets: M.PRESETS.length } };
});

/* المباراة (mk): 11 لعبة داخلية؛ prefs مدمجة، codeWords منقّاة، trust أخيرها ثابت */
const MK_SRC = ["js/bara-data.js", "js/shafra-words.js", "js/makrak-data.js", "js/makrak-match-data.js", "js/makrak-match.js"];
function mkCtx() {
  const c = loadCtx(MK_SRC);
  const DATA = JSON.parse(JSON.stringify(c.MK_MATCH));
  DATA.prefs = (c.MK_PERSONAL || []).concat(DATA.prefs || []); /* makrak.js:14 */
  DATA.codeWords = c.MakrakMatch.dedupeWords(DATA.codeWords);  /* makrak-match.js create */
  return { c, DATA };
}
for (const [sub, game, name, pf, req, note] of [
  ["people", "mk-full/who", "مباراة: من هو (فئات أشخاص)", x => x.cat, ["cat", "names"], "MK_MATCH.people"],
  ["reveal", "mk-reveal", "اكشف واخسر", x => x.a, ["a", "c"], "MK_MATCH.reveal"],
  ["lists", "mk-warret", "ورّط خويك: قوائم", x => x.q, ["q", "cap"], "MK_MATCH.lists"],
  ["codeWords", "mk-shafra", "مباراة: كلمات الشفرة", x => x, [], "dedupeWords(MK_MATCH.codeWords)"],
  ["mime", "mk-oskari", "الأوسكاري: تمثيل", x => x, [], "MK_MATCH.mime"],
  ["mimeHard", "mk-silent", "بدون كلام: تمثيل صعب", x => x, [], "MK_MATCH.mimeHard"],
  ["riddles", "mk-impossible", "الجواب المستحيل: ألغاز", x => x.q, ["q", "a"], "MK_MATCH.riddles"],
  ["telepathy", "mk-telepathy", "التخاطر: مواضيع", x => x, [], "MK_MATCH.telepathy"],
  ["distribute", "mk-distribute", "وزّع يا الحبيب: مواضيع", x => x.q, ["q", "boxes"], "MK_MATCH.distribute"],
  ["trust", "mk-trust", "عون ولا فرعون: سيناريوهات", x => x, [], "MK_MATCH.trust (الأخير مثبت جولة أخيرة)"],
  ["prefs", "mk-izhalni", "ازهلني: تفضيلات", x => x.q, ["q", "o"], "MK_PERSONAL ++ MK_MATCH.prefs"],
]) B("mk-" + sub, game, name, "js/makrak-match-data.js", note, () => {
  const { c, DATA } = mkCtx(); const a = DATA[sub] || [];
  const raw = sub === "prefs" ? (c.MK_MATCH.prefs.length + c.MK_PERSONAL.length)
    : sub === "codeWords" ? c.MK_MATCH.codeWords.length : a.length;
  const sub2 = sub === "people" ? { names: a.reduce((s, x) => s + x.names.length, 0) }
    : sub === "trust" ? { pinnedFinal: 1 } : {};
  return { raw, records: a.map((x, i) => R(sub + "-" + i, pf(x), typeof x === "object" ? x : { text: x })), sub: sub2 };
}, req);
B("mk-games", "mk-full", "مباراة: قائمة الألعاب الداخلية", "js/makrak-match.js", "MakrakMatch.GAMES (11)", () => {
  const c = loadCtx(MK_SRC);
  return { raw: c.MakrakMatch.GAMES.length, records: arr(c.MakrakMatch.GAMES, x => x.id, x => x.name) };
}, ["id", "name", "how"]);
for (const [k, name] of [["MK_FACTS", "حقائق"], ["MK_ODD", "الغريب"], ["MK_EMOJI", "إيموجي"]])
  B("mk-legacy-" + k.slice(3).toLowerCase(), "mk-legacy", "مكرك قديم: " + name, "js/makrak-data.js",
    k + " محمّلة في makrak.html بلا مستهلك (ميتة)", () => {
      const c = loadCtx(["js/makrak-data.js"]); const a = c[k];
      return { raw: a.length, records: a.map((x, i) => R(k + "-" + i,
        typeof x === "string" ? x : (x.t || (Array.isArray(x.o) ? x.o.join("|") : "") || ""), typeof x === "object" ? x : { text: x })), dead: true };
    });

for (const scope of ["data", "romantic", "bold"])
  B("cp-" + scope, "cp", "Couples: " + scope, scope === "data" ? "js/couples-data.js" : "js/couples-levels.js",
    "CMS apply(cp) على أقسام النطاق", mode => {
      const rawC = loadCtx(["js/couples-data.js", "js/couples-levels.js"]);
      const rawObj = scope === "data" ? rawC.COUPLES_DATA : rawC.COUPLES_LEVELS[scope];
      const raw = Object.values(rawObj).reduce((s, x) => s + x.length, 0);
      const c = cmsCtx(["js/couples-data.js", "js/couples-levels.js"], "cp", mode);
      const obj = scope === "data" ? c.COUPLES_DATA : c.COUPLES_LEVELS[scope];
      const out = [], sub = {};
      for (const [section, a] of Object.entries(obj)) { sub[section] = a.length;
        a.forEach((x, i) => out.push(R("cp:" + scope + ":" + section + ":" + i,
          Array.isArray(x) ? x[0] : x, { scope, section, item: x }))); }
      return { raw, records: out, cms: "cp", sub: { sections: sub } };
    });
B("rt", "rt", "رتّبها", "js/rattebha-data.js", "CMS apply(rt) على RT_QUESTIONS", mode => {
  const raw = loadCtx(["js/rattebha-data.js"]).RT_QUESTIONS.length;
  const c = cmsCtx(["js/rattebha-data.js"], "rt", mode);
  return { raw, records: arr(c.RT_QUESTIONS, x => x.id, x => x.title), cms: "rt", sub: { cats: c.RT_CATS.length } };
}, ["id", "cat", "lvl", "title", "items"]);
B("wv", "wv", "على نفس الموجة", "js/wave-data.js", "WAVE_BANK", () => {
  const c = loadCtx(["js/wave-data.js"]);
  return { raw: c.WAVE_BANK.length, records: arr(c.WAVE_BANK, x => x.id, x => x.a + "|" + x.b), sub: { cats: c.WAVE_CATS.length } };
}, ["id", "a", "b", "cat"]);
B("aq", "aq", "عقلية المجلس", "js/aql-data.js", "AQL_BANK", () => {
  const c = loadCtx(["js/aql-data.js"]);
  return { raw: c.AQL_BANK.length, records: arr(c.AQL_BANK, x => x.id, x => x.q), sub: { cats: c.AQL_CATS.length } };
}, ["id", "q", "cat"]);
B("hn", "hn", "تلميح ما يتكرر", "js/hint1-data.js", "HINT1_BANK", () => {
  const c = loadCtx(["js/hint1-data.js"]);
  return { raw: c.HINT1_BANK.length, records: arr(c.HINT1_BANK, x => x.id, x => x.w) };
}, ["id", "w", "cat", "level"]);
B("dc", "dc", "رسمة تتناقل", "js/drawchain-data.js", "DRAWCHAIN_BANK", () => {
  const c = loadCtx(["js/drawchain-data.js"]);
  return { raw: c.DRAWCHAIN_BANK.length, records: arr(c.DRAWCHAIN_BANK, x => x.id, x => x.text) };
}, ["id", "text"]);
B("bm-goods", "bm", "السوق الأسود: بضائع", "js/souq-data.js", "filterBank(bm) داخل souq.js", mode => {
  const raw = loadCtx(["js/souq-data.js"]).SOUQ_BANK.goods.length;
  const { out } = filterCtx(["js/souq-data.js"], "bm", mode, c => c.SOUQ_BANK.goods);
  return { raw, records: arr(out, x => x.id, x => x.name), cms: "bm" };
}, ["id", "name"]);
B("bm-events", "bm", "السوق الأسود: أحداث", "js/souq-data.js", "SOUQ_BANK.events (بلا CMS)", () => {
  const c = loadCtx(["js/souq-data.js"]);
  return { raw: c.SOUQ_BANK.events.length, records: arr(c.SOUQ_BANK.events, (x, i) => x.id ?? "ev-" + i, x => x.text || x.name || "") };
});
B("nh", "nh", "النصف الآخر", "js/nisf-data.js", "filterBank(nh) داخل nisf.js", mode => {
  const raw = loadCtx(["js/nisf-data.js"]).NISF_BANK.length;
  const { out } = filterCtx(["js/nisf-data.js"], "nh", mode, c => c.NISF_BANK);
  return { raw, records: arr(out, x => x.id, x => x.a + "|" + x.b), cms: "nh" };
}, ["id", "a", "b", "links"]);
B("gs", "gs", "غرفة الأسرار", "js/secrets-data.js", "SECRETS_ROOMS", () => {
  const c = loadCtx(["js/secrets-data.js"]);
  return { raw: c.SECRETS_ROOMS.length, records: arr(c.SECRETS_ROOMS, x => x.id, x => x.name) };
}, ["id", "name", "fam", "syms"]);
B("ct", "ct", "تعليمات متضاربة", "js/conflict-data.js", "CONFLICT_BANK", () => {
  const c = loadCtx(["js/conflict-data.js"]);
  return { raw: c.CONFLICT_BANK.length, records: arr(c.CONFLICT_BANK, x => x.id, x => x.title) };
}, ["id", "title", "q", "items"]);
B("mm", "mm", "ذاكرة المجلس", "js/memory-data.js", "MEMORY_TILES+MEMORY_SCENES", () => {
  const c = loadCtx(["js/memory-data.js"]);
  return { raw: c.MEMORY_TILES.length + c.MEMORY_SCENES.length,
    records: [...c.MEMORY_TILES.map((x, i) => R("tile-" + i, x[0], { tile: x })),
              ...arr(c.MEMORY_SCENES, x => x.id, x => x.name)],
    sub: { tiles: c.MEMORY_TILES.length, scenes: c.MEMORY_SCENES.length } };
});
B("dr", "dr", "المخرج: مشاهد", "js/director-data.js", "DIRECTOR_SCENES (+DIRECTOR_ART ملخص)", () => {
  const c = loadCtx(["js/director-data.js"]);
  return { raw: c.DIRECTOR_SCENES.length, records: arr(c.DIRECTOR_SCENES, x => x.id, x => x.name),
    sub: { pieces: c.DIRECTOR_SCENES.reduce((s, x) => s + (x.pieces || []).length, 0),
      artMapped: c.DIRECTOR_ART.mapped, artGlyphs: c.DIRECTOR_ART.glyphCount } };
}, ["id", "name", "pieces"]);
B("mz", "mz(non-catalog)", "المزاد (صفحة مستقلة خارج الكتالوج)", "js/mzad-data.js", "filterBank(mz) داخل mzad.js", mode => {
  const raw = loadCtx(["js/mzad-data.js"]).MZAD_BANK.length;
  const { out } = filterCtx(["js/mzad-data.js"], "mz", mode, c => c.MZAD_BANK);
  return { raw, records: arr(out, x => x.id, x => x.prompt), cms: "mz" };
}, ["id", "cat", "prompt", "cap"]);
B("organizer", "-", "منظّم الجلسة: أسئلة الإعداد", "js/session-organizer.js", "ALAAB_ORGANIZER.QUESTIONS", () => {
  const c = loadCtx(["js/session-organizer.js"]);
  return { raw: c.ALAAB_ORGANIZER.QUESTIONS.length, records: arr(c.ALAAB_ORGANIZER.QUESTIONS, x => x.key, x => x.label) };
}, ["key", "label", "type"]);

/* ---------- فحص برمجي 100%: كل سجل مستخرج يمر هنا ---------- */
const norm = s => String(s ?? "").normalize("NFC").replace(/-(?=\d)/g, "\u2212").replace(/[ً-ٰٟ]/g, "")
  .replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
  .replace(/[؟?!.,،؛:«»"()\-–—/|]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
function* strings(v, p) {
  if (typeof v === "string") yield [p, v];
  else if (Array.isArray(v)) for (let i = 0; i < v.length; i++) yield* strings(v[i], p + "[" + i + "]");
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) yield* strings(x, p ? p + "." + k : k);
}
function checkBank(def, records) {
  const issues = [];
  const I = (id, check, sev, detail) => issues.push({ bank: def.bank, game: def.game, id, check, severity: sev, detail });
  const ids = new Map(), prim = new Map();
  for (const r of records) {
    if (!r.id || r.id === "undefined" || r.id === "null") I(r.id, "id-missing", "error", "");
    else if (ids.has(r.id)) I(r.id, "id-duplicate", "error", "also at index " + ids.get(r.id));
    else ids.set(r.id, records.indexOf(r));
    const np = norm(r.primary);
    if (!np) I(r.id, "primary-empty", "error", "");
    else if (prim.has(np)) I(r.id, "primary-duplicate-normalized", def.dupSev, "same as " + prim.get(np));
    else prim.set(np, r.id);
    for (const f of def.req) {
      const v = r.data ? r.data[f] : undefined;
      if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length))
        I(r.id, "required-field-empty", "error", f);
    }
    for (const [p, s] of strings(r.data, "")) {
      if (s.includes("�")) I(r.id, "encoding-replacement-char", "error", p);
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s)) I(r.id, "control-char", "error", p);
      if (s !== s.trim() && s.trim()) I(r.id, "edge-whitespace", "info", p);
      if (/(^|\.)url$/.test(p) && s && !/^https?:\/\//.test(s))
        I(r.id, "url-format", "warn", p);
    }
    const d = r.data || {};
    /* خيارات: تكرار داخل السؤال، والإجابة بينها/مسربة في السؤال */
    const opts = Array.isArray(d.o) ? d.o : Array.isArray(d.decoys) ? null : null;
    if (opts) {
      const seen = new Set();
      for (const o of opts) { const n = norm(o); if (seen.has(n)) I(r.id, "option-duplicate", "error", ""); seen.add(n); }
    }
    if (Array.isArray(d.decoys) && d.answer) {
      if (d.decoys.some(x => norm(x) === norm(d.answer))) I(r.id, "decoy-equals-answer", "error", "");
      const seen = new Set();
      for (const x of d.decoys) { const n = norm(x); if (seen.has(n)) I(r.id, "decoy-duplicate", "warn", ""); seen.add(n); }
    }
    const q = d.q || d.text || d.title, a = d.a || d.answer;
    if (q && a && typeof a === "string" && norm(a).length > 2 && norm(q).includes(norm(a)))
      I(r.id, "answer-leaked-in-question", "warn", "");
    if (typeof d.lat === "number" && (d.lat < -90 || d.lat > 90)) I(r.id, "lat-range", "error", String(d.lat));
    if (typeof d.lon === "number" && (d.lon < -180 || d.lon > 180)) I(r.id, "lon-range", "error", String(d.lon));
    if (d.exp && String(d.exp) < ASOF) I(r.id, "expired", "warn", String(d.exp));
    if (r.primary.length > 600) I(r.id, "primary-very-long", "info", String(r.primary.length));
  }
  /* قرب نصي داخل البنك (Jaccard كلمات ≥0.85، بلا المطابق تمامًا) */
  const sets = records.map(r => new Set(norm(r.primary).split(" ").filter(w => w.length > 2)));
  let near = 0;
  for (let i = 0; i < records.length; i++) for (let j = i + 1; j < records.length; j++) {
    const a = sets[i], b = sets[j]; if (a.size < 4 || b.size < 4) continue;
    if (Math.min(a.size, b.size) / Math.max(a.size, b.size) < 0.85) continue;
    let inter = 0; a.forEach(w => { if (b.has(w)) inter++; });
    const jac = inter / (a.size + b.size - inter);
    if (jac >= 0.85 && norm(records[i].primary) !== norm(records[j].primary)) {
      near++; if (near <= 100) I(records[j].id, "near-duplicate", "info", records[i].id + " j=" + jac.toFixed(2));
    }
  }
  return { issues, uniquePrimary: prim.size, nearDupPairs: near };
}
const csv = rows => rows.map(r => r.map(v => {
  const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}).join(",")).join("\n") + "\n";

function main() {
  if (args.includes("--list")) { BANKS.forEach(b => console.log(b.bank, b.game)); return; }
  const defs = ONLY ? BANKS.filter(b => b.bank === ONLY) : BANKS;
  if (!defs.length) { console.error("unknown bank: " + ONLY); process.exit(2); }
  fs.mkdirSync(path.join(OUT, "banks"), { recursive: true });
  const manifest = { asOf: ASOF, mode: MODE, base: "628af07 (live 2.11)", banks: {} };
  const covRows = [["game", "bank", "name", "source", "transform", "raw", "extracted", "unique_primary",
    "family_mode", "safe_mode", "checked", "issues_error", "issues_warn", "issues_info", "near_dup_pairs", "sha256"]];
  const allIssues = [["bank", "game", "id", "check", "severity", "detail"]];
  let totRaw = 0, totExt = 0, totChecked = 0;
  for (const def of defs) {
    const t0 = Date.now();
    const res = def.load(MODE);
    const { issues, uniquePrimary, nearDupPairs } = checkBank(def, res.records);
    let fam = "", safe = "";
    if (res.cms) { fam = def.load("family").records.length; safe = def.load("safe").records.length; }
    const lines = res.records.map(r => JSON.stringify({ _bank: def.bank, _game: def.game, _id: r.id, ...r.data }));
    const body = lines.join("\n") + (lines.length ? "\n" : "");
    const sha = crypto.createHash("sha256").update(body).digest("hex");
    if (!CHECK_ONLY) fs.writeFileSync(path.join(OUT, "banks", def.bank + ".jsonl"), body);
    if (args.includes("--batch")) {
      const size = +opt("size", 100), n = +opt("batch", 0);
      const slice = lines.slice(n * size, (n + 1) * size);
      fs.mkdirSync(path.join(OUT, "batches"), { recursive: true });
      const bf = path.join(OUT, "batches", def.bank + "-" + n + ".jsonl");
      if (!CHECK_ONLY) fs.writeFileSync(bf, slice.join("\n") + (slice.length ? "\n" : ""));
      console.log("batch", def.bank, n, "records", slice.length, "of", lines.length,
        "range", n * size, "-", Math.min(lines.length, (n + 1) * size) - 1, bf);
    }
    const sev = s => issues.filter(i => i.severity === s).length;
    manifest.banks[def.bank] = { game: def.game, name: def.name, source: def.source, transform: def.transform,
      raw: res.raw, extracted: res.records.length, uniquePrimary, familyMode: fam, safeMode: safe,
      cms: res.cms || null, dead: !!res.dead, sub: res.sub || {}, sha256: sha, bytes: Buffer.byteLength(body),
      issues: { error: sev("error"), warn: sev("warn"), info: sev("info"), nearDupPairs } };
    covRows.push([def.game, def.bank, def.name, def.source, def.transform, res.raw, res.records.length,
      uniquePrimary, fam, safe, res.records.length, sev("error"), sev("warn"), sev("info"), nearDupPairs, sha.slice(0, 12)]);
    issues.forEach(i => allIssues.push([i.bank, i.game, i.id, i.check, i.severity, i.detail]));
    totRaw += res.raw; totExt += res.records.length; totChecked += res.records.length;
    console.log(def.bank.padEnd(18), "raw", String(res.raw).padStart(5), "ext", String(res.records.length).padStart(5),
      "uniq", String(uniquePrimary).padStart(5), fam !== "" ? `fam ${fam} safe ${safe}` : "",
      "err", sev("error"), "warn", sev("warn"), "info", sev("info"), (Date.now() - t0) + "ms");
  }
  manifest.sourceHashes = {};
  for (const f of [...new Set(defs.flatMap(d => d.source.split(" ")[0].split("+")))].filter(x => x.endsWith(".js") || x.endsWith(".html")))
    try { manifest.sourceHashes[f] = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, f))).digest("hex").slice(0, 16); } catch (e) {}
  manifest.totals = { banks: defs.length, raw: totRaw, extracted: totExt, checked: totChecked,
    issues: allIssues.length - 1 };
  if (!ONLY && !CHECK_ONLY) {
    fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1));
    fs.writeFileSync(path.join(__dirname, "..", "COVERAGE.csv"), csv(covRows));
    fs.writeFileSync(path.join(__dirname, "..", "ISSUES.csv"), csv(allIssues));
  }
  console.log("TOTAL banks", defs.length, "raw", totRaw, "extracted", totExt, "checked", totChecked,
    "issues", allIssues.length - 1, CHECK_ONLY ? "(check-only, nothing written)" : "");
}
main();
