/* ألعاب 2.12 — تحقق إصلاحات 16b (عدالة/غرف) على المنطق الفعلي.
   node docs/v212/raw/16b-fixes.mjs → يطبع JSON ويؤكد حدودًا؛ خروج غير
   صفري عند كسر أي حد. بذور حتمية 212160+ كما في 16-fair-rooms.mjs
   للمقارنة المباشرة. ليست لعبًا بشريًا. */
import fs from "fs"; import vm from "vm"; import path from "path";
import { fileURLToPath } from "url";
import * as RC from "../../../backend/cloudflare/src/room-core.js";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..", "..", "..");
const rng = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const shuffle = (r, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pc = (k, n) => +(100 * k / n).toFixed(2);
function shares(games) {
  const n = games[0].length, win = Array(n).fill(0); let tie = 0;
  for (const s of games) { const m = Math.max(...s);
    const w = s.map((x, i) => x === m ? i : -1).filter(i => i >= 0);
    if (w.length > 1) tie++; w.forEach(i => win[i] += 1 / w.length); }
  return { seatWinPct: win.map(w => pc(w, games.length)), tieTopPct: pc(tie, games.length) };
}
function loadLogic(file) {
  const c = { console, document: { getElementById: () => ({}) } };
  c.window = c; c.self = c;
  const stub = b => new Proxy(b, { get: (t, k) => k in t ? t[k] : () => "" });
  c.NG = stub({ Store: { get: (k, d) => d, set() {} }, setSound() {}, savedNames: () => [],
    loadState: () => null, shuf: a => shuffle(rng(4242), a), deck: () => ({ next: () => null }),
    uid: () => "x", arNum: x => x, esc: x => x, focusFirst() {} });
  c.DV = stub({ bind() {}, DEFAULTS: [], homeHTML: () => "", howHTML: () => "" });
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "js", file), "utf8"), c, { filename: file });
  return c;
}
const CT = loadLogic("conflict.js").CONFLICT_LOGIC;
const MM = loadLogic("memory.js").MEMORY_LOGIC;
const out = {}; const fails = [];
const check = (name, cond, detail) => { out[name] = detail; if (!cond) fails.push(name); };

/* 1) تعليمات متضاربة: كسر تعادل عشوائي — متوسط offered لكل مقعد وحصص
      الفوز عند تعظيم مجموع المجموعة (كان offered ‏13.15→11.58 وحصص
      33.7→12.6% بالمقعد). */
{
  const combos = []; (function f(s, cur) { if (cur.length === 4) return combos.push(cur.slice());
    for (let i = s; i < 8; i++) { cur.push(i); f(i + 1, cur); cur.pop(); } })(0, []);
  for (const mode of ["random", "groupMax"]) {
    const r = rng(212160 + mode.length * 7), N = 8000, np = 5, games = [];
    const offeredTot = Array(np).fill(0);
    for (let g = 0; g < N; g++) { const score = Array(np).fill(0), offered = Array(np).fill(0);
      for (let rd = 0; rd < 5; rd++) {
        const cons = CT.makeConstraints(8, np, r, offered.slice());
        cons.forEach((c, i) => { offered[i] += CT.constraintPoints(c); offeredTot[i] += CT.constraintPoints(c); });
        let chosen;
        if (mode === "random") chosen = shuffle(r, [0,1,2,3,4,5,6,7]).slice(0, 4);
        else { let best = -1, opts = [];
          for (const ch of combos) { const s = cons.filter(c => CT.constraintOk(c, ch)).length;
            if (s > best) { best = s; opts = [ch]; } else if (s === best) opts.push(ch); }
          chosen = opts[Math.floor(r() * opts.length)]; }
        const ok = cons.map(c => CT.constraintOk(c, chosen));
        cons.forEach((c, i) => score[i] += (ok[i] ? CT.constraintPoints(c) : 0) + (ok.every(Boolean) ? 1 : 0));
      } games.push(score); }
    const sh = shares(games);
    const offeredAvg = offeredTot.map(x => +(x / N).toFixed(2));
    const spread = Math.max(...sh.seatWinPct) - Math.min(...sh.seatWinPct);
    const offSpread = Math.max(...offeredAvg) - Math.min(...offeredAvg);
    check("conflict." + mode, spread < 4 && offSpread < 0.35,
      { n: N, ...sh, offeredAvgPerGame: offeredAvg, spreadPct: +spread.toFixed(2) });
  }
}

/* 2) ذاكرة المجلس: orderForAttempt الفعلية كل محاولة (كان الثابت
      17.0→34.3% عند 4 و3.7→27.9% عند 8). */
for (const np of [4, 8]) {
  const r = rng(212200 + np * 10 + "randomOrder".length), N = 10000, games = [];
  for (let g = 0; g < N; g++) { const score = Array(np).fill(0);
    for (let attempt = 1; attempt <= 3; attempt++) { const len = MM.seqLength(attempt, 0);
      const order = MM.orderForAttempt(np, r);
      if (new Set(order).size !== np) throw new Error("order not a permutation");
      order.forEach((p, pos) => {
        const q = Math.min(0.95, 0.88 - 0.035 * (len - 3) - (attempt === 3 ? 0.07 : 0) + 0.02 * pos);
        let correct = 0; while (correct < len && r() < q) correct++;
        score[p] += MM.scoreAttempt(correct, len); }); }
    games.push(score); }
  const sh = shares(games);
  const spread = Math.max(...sh.seatWinPct) - Math.min(...sh.seatWinPct);
  check("memory.p" + np + ".randomOrder", spread < 2.5,
    { n: N, learnPerView: 0.02, ...sh, spreadPct: +spread.toFixed(2) });
}

/* 3) المخرج 3v2: التنفيذ الحالي (بنّاء حر يبني مع صاحب الدور كل جولة،
      فريقان أساسيان 2v2) = بنّاؤون 2 مقابل 2 في كل جولة إخراج؛ نموذج
      البنّائين نفسه من 16 (كان 3v2 ‏62.9/37.1). تحقق ساكن من الكود +
      محاكاة النموذج. */
{
  const src = fs.readFileSync(path.join(ROOT, "js/director.js"), "utf8");
  const wired = /var free = names\.length % 2/.test(src) &&
    /names\.slice\(0, -1\)/.test(src) && /free: game\.free/.test(src);
  const play = (r, builders) => { let s = 0; const pE = 0.42 + 0.05 * Math.max(0, builders - 1);
    for (let i = 0; i < 5; i++) { const x = r(); s += x < pE ? 2 : x < pE + 0.25 ? 1 : 0; } return s; };
  const r = rng(212300 + "freeBuilder".length * 13), N = 20000, games = [];
  for (let g = 0; g < N; g++) { let a = 0, b = 0;
    for (let rd = 0; rd < 3; rd++) { a += play(r, 2); b += play(r, 2); }
    games.push([a, b]); }
  const sh = shares(games);
  check("director.freeBuilderEveryRound", wired &&
    Math.abs(sh.seatWinPct[0] - 50) < 2 && Math.abs(sh.seatWinPct[1] - 50) < 2,
    { n: N, buildersEachDirectingTurn: [2, 2], codeWired: wired, ...sh });
}

/* 4) غرف: snapshot لا يصل ضيفًا (بثًا/موجهًا/legacy) وطرد النواة إبطال. */
{
  const T = 1_700_000_000_000;
  const room = RC.newRoom(T, "المضيف");
  RC.joinRoom(room, "host", "المضيف", "host", T);
  RC.joinRoom(room, "p-1", "ضيف", "player", T);
  const res = RC.acceptMessage(room, "host",
    { type: "snapshot", actionId: "s1", payload: { roles: ["mafia"] } }, T, null);
  const guestSees = RC.eventsSince(room, 0, "p-1").some(e => e.type === "snapshot");
  const hostSees = RC.eventsSince(room, 0, "host").some(e => e.type === "snapshot");
  RC.kickPlayer(room, "host", "p-1");
  const rejoin = RC.joinRoom(room, "p-1", "ضيف", "player", T);
  check("rooms.snapshotAndKickRevocation",
    res.event.to === "host" && !guestSees && hostSees && rejoin.error === "seat_revoked",
    { eventTo: res.event.to, guestEventsSinceSeesSnapshot: guestSees,
      hostSeesSnapshot: hostSees, kickedSeatRejoin: rejoin.error || "allowed" });
}

console.log(JSON.stringify(out, null, 1));
if (fails.length) { console.error("FAIL:", fails.join(", ")); process.exit(1); }
console.log("16b-fixes: all checks passed");
