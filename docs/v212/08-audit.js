/* 2.12/08 — تدقيق محتوى دفعات ألعاب القسم ٨ (برمجي، لا مراجعة بشرية).
   التشغيل: node docs/v212/08-audit.js — خروج ١ عند فشل صلب. */
"use strict";
global.window = global;
const fs = require("fs"), path = require("path"), vm = require("vm");
const R = path.resolve(__dirname, "..", "..");
["js/makrak-match-data.js", "js/makrak-data.js", "js/mzad-data.js", "js/souq-data.js",
 "js/secrets-data.js", "js/conflict-data.js", "js/memory-data.js", "js/director-data.js",
 "js/codenames-data.js", "js/jw-data.js", "js/bara-data.js"].forEach(f => require(path.join(R, f)));
const shafraCtx = { console }; shafraCtx.window = shafraCtx; vm.createContext(shafraCtx);
vm.runInContext(fs.readFileSync(path.join(R, "js/shafra-words.js"), "utf8"), shafraCtx);
const SHAFRA = shafraCtx.SHAFRA_WORDS;

const norm = s => String(s == null ? "" : s).trim().toLowerCase()
  .replace(/[ً-ٰٟـ]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه")
  .replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
  .replace(/^ال(?=\S)/, "").replace(/\s+/g, " ");
let hard = 0, warn = 0;
const fail = m => { hard++; console.log("FAIL", m); };
const note = m => { warn++; console.log("warn", m); };
const info = m => console.log("info", m);
function dupCheck(label, items, keyFn) {
  const seen = new Map(); let d = 0;
  items.forEach((x, i) => { const k = norm(keyFn(x));
    if (!k) { fail(label + " عنصر فارغ #" + i); return; }
    if (seen.has(k)) { d++; if (d <= 5) fail(label + " مكرر: «" + keyFn(x) + "»"); }
    seen.set(k, i); });
  info(label + ": " + items.length + "، مكرر مطبَّع " + d);
  return d;
}
function nearDup(label, texts, thr) {
  const sets = texts.map(t => new Set(norm(t).split(" ").filter(w => w.length > 2)));
  let pairs = 0; const ex = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
    const a = sets[i], b = sets[j]; if (!a.size || !b.size) continue;
    let inter = 0; a.forEach(w => { if (b.has(w)) inter++; });
    const jac = inter / (a.size + b.size - inter);
    if (jac >= thr) { pairs++; if (ex.length < 4) ex.push(texts[i] + " ~ " + texts[j]); }
  }
  info(label + " تشابه قريب ≥" + thr + ": " + pairs + (ex.length ? " — " + ex.join(" | ") : ""));
  return pairs;
}

/* ===== الشفرة + خانات الشفرة ===== */
dupCheck("cn كلمات", CN_DATA.ALL, x => x.w || x);
const cnWords = new Set(CN_DATA.ALL.map(x => norm(x.w || x)));
let clusterMissing = 0;
(CN_DATA.CLUSTERS || []).forEach(g => (g.m || g.w || g).forEach(w => { if (!cnWords.has(norm(w))) clusterMissing++; }));
info("cn عناقيد: " + (CN_DATA.CLUSTERS || []).length + "، إحالات مفقودة " + clusterMissing);
if (clusterMissing) fail("cn عناقيد تحيل لكلمات غير موجودة: " + clusterMissing);
Object.entries(SHAFRA.packs).forEach(([k, v]) => dupCheck("shafra/" + k, v.w, x => x));
const packOf = new Map(); let crossPack = 0;
Object.entries(SHAFRA.packs).forEach(([k, v]) => v.w.forEach(w => {
  const n = norm(w); if (packOf.has(n) && packOf.get(n) !== k) crossPack++; else packOf.set(n, k); }));
info("shafra كلمات في أكثر من حزمة: " + crossPack + " (لوحة واحدة من حزمة واحدة فلا ازدواج داخلها)");

/* ===== لمّة ===== */
const B = JW_BANK;
dupCheck("jw quiz أسئلة", B.quiz, x => x.q);
let longest = 0, shortest = 0, optDup = 0, ansInQ = 0;
B.quiz.forEach(x => {
  if (!x.o || x.o.length !== 4) fail("jw quiz " + x.id + " خيارات ≠٤");
  if (new Set(x.o.map(norm)).size !== x.o.length) optDup++;
  const lens = x.o.map(o => o.length);
  if (lens[0] === Math.max(...lens) && lens.filter(l => l === lens[0]).length === 1) longest++;
  if (lens[0] === Math.min(...lens) && lens.filter(l => l === lens[0]).length === 1) shortest++;
  if (norm(x.q).includes(norm(x.o[0])) && norm(x.o[0]).length > 3) ansInQ++;
});
info("jw quiz: الصحيحة أطول وحدها " + longest + "/" + B.quiz.length +
  " (" + (100 * longest / B.quiz.length).toFixed(1) + "%، عشوائي 25%)، أقصر وحدها " + shortest +
  "، خيارات مكررة " + optDup + "، جواب داخل سؤاله " + ansInQ);
if (optDup) fail("jw quiz خيارات مكررة داخل السؤال: " + optDup);
dupCheck("jw num أسئلة", B.num, x => x.q);
B.num.forEach(x => { if (!(typeof x.a === "number" && isFinite(x.a))) fail("jw num " + x.id + " جواب غير رقمي"); });
/* snap: نفس الجواب بأنواع عرض مختلفة مقصود (zoom/shadow/sound)؛ المكرر
   داخل النوع الواحد فشل، وعبر الأنواع يُمنع داخل الجلسة في pickItem */
dupCheck("jw snap أجوبة×نوع", B.snap, x => x.k + ":" + x.a);
{ const byAns = {}; B.snap.forEach(x => { (byAns[norm(x.a)] = byAns[norm(x.a)] || []).push(x.k); });
  const multi = Object.values(byAns).filter(v => v.length > 1).length;
  info("jw snap أجوبة مكررة عبر الأنواع: " + multi); }
dupCheck("jw draw كلمات", B.draw, x => x.w);
dupCheck("jw pin أسئلة", B.pin, x => x.q);
B.pin.forEach(x => { if (!(x.lat >= -90 && x.lat <= 90 && x.lon >= -180 && x.lon <= 180))
  fail("jw pin " + x.id + " إحداثيات خارج النطاق"); });
const snapAns = new Set(B.snap.map(x => norm(x.a)));
let altCollide = 0;
B.snap.forEach(x => (x.alts || []).forEach(a => { if (snapAns.has(norm(a)) && norm(a) !== norm(x.a)) altCollide++; }));
info("jw snap مرادف يطابق جواب عنصر آخر: " + altCollide);
nearDup("jw quiz", B.quiz.map(x => x.q), 0.72);

/* ===== مصغرات المباراة + الداخلية ===== */
const M = MK_MATCH;
dupCheck("mk reveal أجوبة", M.reveal, x => x.a);
let leakPos = [0, 0, 0, 0, 0, 0];
M.reveal.forEach(x => { if (!x.c || x.c.length !== 6) fail("mk reveal «" + x.a + "» تلميحات ≠٦");
  const toks = norm(x.a).split(" ").filter(t => t.length > 2);
  x.c.forEach((c, i) => { if (toks.some(t => norm(c).split(" ").includes(t))) leakPos[i]++; }); });
info("mk reveal تسريب رمز الجواب حسب التلميح: " + leakPos.join("/"));
dupCheck("mk lists", M.lists, x => x.q);
M.lists.forEach(x => { const ex = String(x.ex || "").split(/[،,]/).filter(Boolean).length;
  if (!(x.cap > ex)) note("mk lists «" + x.q + "» cap=" + x.cap + " ≤ أمثلة مستبعدة=" + ex); });
dupCheck("mk codeWords", M.codeWords, x => x);
dupCheck("mk mime", M.mime, x => x);
dupCheck("mk mimeHard", M.mimeHard, x => x);
nearDup("mk mime+mimeHard", M.mime.concat(M.mimeHard), 0.8);
dupCheck("mk riddles أسئلة", M.riddles, x => x.q);
M.riddles.forEach(x => { if (!x.a || !x.why) fail("mk riddle بلا جواب/تفسير: " + x.q);
  if (!x.accept || !x.accept.length) note("mk riddle بلا accept: " + x.q); });
dupCheck("mk telepathy", M.telepathy, x => x);
dupCheck("mk distribute أسئلة", M.distribute, x => x.q);
M.distribute.forEach(x => { if (!x.boxes || x.boxes.length !== 3) fail("mk distribute «" + x.q + "» صناديق ≠٣");
  if (new Set(x.boxes.map(norm)).size !== 3) fail("mk distribute صناديق مكررة: " + x.q); });
dupCheck("mk trust", M.trust, x => x);
dupCheck("mk prefs أسئلة", M.prefs.concat(MK_PERSONAL), x => x.q);
let prefOptDup = 0;
M.prefs.concat(MK_PERSONAL).forEach(x => {
  if (!x.o || x.o.length !== 4) fail("mk prefs «" + x.q + "» خيارات ≠٤");
  if (new Set(x.o.map(norm)).size !== x.o.length) prefOptDup++; });
if (prefOptDup) fail("mk prefs خيارات مكررة: " + prefOptDup);
dupCheck("mk people فئات", M.people, x => x.cat);
M.people.forEach(x => { if (new Set(x.names.map(norm)).size !== x.names.length)
  fail("mk people أسماء مكررة في «" + x.cat + "»"); });
dupCheck("mzad prompts", MZAD_BANK, x => x.prompt);
MZAD_BANK.forEach(x => { if (!(x.cap > (x.examples || []).length))
  note("mzad «" + x.prompt + "» cap لا يتجاوز الأمثلة المستبعدة"); });

/* ===== السوق الأسود ===== */
dupCheck("souq بضائع", SOUQ_BANK.goods, x => x.name || x.n || x.id);
SOUQ_BANK.goods.forEach(x => { if (!(x.base > 0)) fail("souq بضاعة بلا سعر أساس: " + x.id); });
{ const bases = SOUQ_BANK.goods.map(x => x.base);
  info("souq أسعار الأساس: " + Math.min(...bases) + "–" + Math.max(...bases)); }
dupCheck("souq أحداث", SOUQ_BANK.events, x => x.text || x.t || x.id);
info("souq: " + SOUQ_BANK.goods.length + " بضاعة، " + SOUQ_BANK.events.length + " حدثًا");

/* ===== الأربع الجديدة ===== */
dupCheck("secrets غرف", SECRETS_ROOMS, x => x.id);
SECRETS_ROOMS.forEach(r => { const labels = r.syms.map(s => s[1]);
  if (new Set(labels.map(norm)).size !== labels.length) fail("secrets «" + r.name + "» رموز مكررة"); });
dupCheck("conflict سيناريوهات", CONFLICT_BANK, x => x.id);
CONFLICT_BANK.forEach(s => { const labels = s.items.map(i => i[1]);
  if (s.items.length !== 8 || s.pick !== 4) fail("conflict «" + s.title + "» عناصر/اختيار ≠٨/٤");
  if (new Set(labels.map(norm)).size !== labels.length) fail("conflict «" + s.title + "» عناصر مكررة"); });
dupCheck("memory بلاطات", MEMORY_TILES, x => x[1]);
MEMORY_SCENES.forEach(s => { const labels = s.tiles.map(t => t[1]);
  if (s.tiles.length !== 9) fail("memory مشهد «" + s.name + "» بلاطات ≠٩");
  if (new Set(labels.map(norm)).size !== labels.length) fail("memory مشهد «" + s.name + "» بلاطات مكررة"); });
dupCheck("director مشاهد", DIRECTOR_SCENES, x => x.id);
let pieceNames = new Set(), sceneDup = 0;
DIRECTOR_SCENES.forEach(s => { const labels = s.pieces.map(p => p[1]);
  labels.forEach(l => pieceNames.add(l));
  if (new Set(labels.map(norm)).size !== labels.length) sceneDup++; });
if (sceneDup) fail("director مشاهد بقطع مكررة: " + sceneDup);
const mapped = new Set(DIRECTOR_ART.mapped || []);
const unmapped = [...pieceNames].filter(n => !mapped.has(n));
info("director قطع فريدة " + pieceNames.size + "، بلا رسمة " + unmapped.length +
  (unmapped.length ? ": " + unmapped.slice(0, 8).join("، ") : ""));
if (unmapped.length) fail("director قطع بلا رسمة SVG: " + unmapped.length);

console.log("\n" + (hard ? "FAIL" : "OK") + " — فشل صلب " + hard + "، تحذيرات " + warn);
process.exit(hard ? 1 : 0);
