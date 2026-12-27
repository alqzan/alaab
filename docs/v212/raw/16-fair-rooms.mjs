/* ألعاب 2.12 — أقسام 16-18: عدالة/متعة/استغلال + غرف/خصوصية (هجمات على
   room-core الفعلي) . بذور حتمية 21216+. ليست لعبًا بشريًا؛ الافتراضات معلنة.
   node docs/v212/raw/16-fair-rooms.mjs  → 16-fair-rooms.json بجانبه */
import fs from "fs"; import vm from "vm"; import path from "path";
import { fileURLToPath } from "url";
import * as RC from "../../../backend/cloudflare/src/room-core.js";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..", "..", "..");
const rng = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const out = { meta: { date: "2026-12-27", seeds: "212160+", note: "abstract models + actual pure logic (conflict/memory/director/room-core); not human play; monopoly frozen, excluded" }, fair: {}, rooms: {} };
const rec = (sec, name, obj) => { out[sec][name] = obj; console.log(sec + "." + name, JSON.stringify(obj)); };
const shuffle = (r, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pc = (k, n) => +(100 * k / n).toFixed(2);
function shares(games) {
  const n = games[0].length, win = Array(n).fill(0); let tie = 0, zero = 0;
  for (const s of games) { const m = Math.max(...s); if (m <= 0) zero++;
    const w = s.map((x, i) => x === m ? i : -1).filter(i => i >= 0);
    if (w.length > 1) tie++; w.forEach(i => win[i] += 1 / w.length); }
  return { seatWinPct: win.map(w => pc(w, games.length)), tieTopPct: pc(tie, games.length), allZeroPct: pc(zero, games.length) };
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

/* ============ 16) عدالة ومتعة: استراتيجيات استغلال ============ */

/* 1) تعليمات متضاربة: متفاوض أناني واحد يفرض اختيارًا يحقق تعليمته هو
      (بين كل المجموعات المحققة لها يختار الأقل تحقيقًا للبقية = فيتو عدائي)
      مقابل اختيار عشوائي ومقابل تعظيم المجموع. منطق فعلي. */
{
  const combos = []; (function f(s, cur) { if (cur.length === 4) return combos.push(cur.slice());
    for (let i = s; i < 8; i++) { cur.push(i); f(i + 1, cur); cur.pop(); } })(0, []);
  for (const mode of ["random", "selfishVeto", "groupMax"]) {
    const r = rng(212160 + mode.length * 7), N = 8000, np = 5, games = [];
    let selfishOk = 0, othersOk = 0, rounds = 0;
    for (let g = 0; g < N; g++) { const score = Array(np).fill(0), offered = Array(np).fill(0);
      for (let rd = 0; rd < 5; rd++) { rounds++;
        const cons = CT.makeConstraints(8, np, r, offered.slice());
        cons.forEach((c, i) => offered[i] += CT.constraintPoints(c)); let chosen;
        if (mode === "random") chosen = shuffle(r, [0,1,2,3,4,5,6,7]).slice(0, 4);
        else if (mode === "groupMax") { let best = -1, opts = [];
          for (const ch of combos) { const s = cons.filter(c => CT.constraintOk(c, ch)).length;
            if (s > best) { best = s; opts = [ch]; } else if (s === best) opts.push(ch); }
          chosen = opts[Math.floor(r() * opts.length)]; }
        else { // seat0 selfish: own satisfied first, then minimize others satisfied
          let best = null, opts = [];
          for (const ch of combos) { const own = CT.constraintOk(cons[0], ch) ? 1 : 0;
            const oth = cons.slice(1).filter(c => CT.constraintOk(c, ch)).length;
            const key = own * 100 - oth;
            if (best === null || key > best) { best = key; opts = [ch]; } else if (key === best) opts.push(ch); }
          chosen = opts[Math.floor(r() * opts.length)]; }
        const ok = cons.map(c => CT.constraintOk(c, chosen));
        if (ok[0]) selfishOk++; othersOk += ok.slice(1).filter(Boolean).length;
        cons.forEach((c, i) => score[i] += (ok[i] ? CT.constraintPoints(c) : 0) + (ok.every(Boolean) ? 1 : 0));
      } games.push(score); }
    rec("fair", "conflict." + mode, { n: N, ...shares(games),
      seat0OkPct: pc(selfishOk, rounds), othersOkPct: pc(othersOk, rounds * 4) });
  }
}

/* 2) ذاكرة المجلس: تعلّم بالمشاهدة + إصلاح تدوير نقطة البداية كل محاولة
      (المقاعد تدور: من يبدأ المحاولة يتقدم واحدًا) مقابل الثابت الحالي. */
for (const np of [4, 8]) for (const mode of ["fixed", "rotateStart", "randomOrder"]) {
  const r = rng(212200 + np * 10 + mode.length), N = 10000, games = [];
  for (let g = 0; g < N; g++) { const score = Array(np).fill(0);
    for (let attempt = 1; attempt <= 3; attempt++) { const len = MM.seqLength(attempt, 0);
      let order = [...Array(np).keys()];
      if (mode === "rotateStart") order = order.map((_, i) => (i + attempt - 1) % np);
      if (mode === "randomOrder") order = shuffle(r, order);
      order.forEach((p, pos) => {
        const q = Math.min(0.95, 0.88 - 0.035 * (len - 3) - (attempt === 3 ? 0.07 : 0) + 0.02 * pos);
        let correct = 0; while (correct < len && r() < q) correct++;
        score[p] += MM.scoreAttempt(correct, len); }); }
    games.push(score); }
  rec("fair", `memory.p${np}.${mode}`, { n: N, learnPerView: 0.02, ...shares(games) });
}

/* 3) المخرج فردي العدد: خيارات إصلاح مقاسة (نموذج بنّائين كما 2.11)
      أ) الحالي 3v2  ب) لاعب حر يبدّل فريقه كل جولة (بنّاء إضافي متنقل)
      ج) جولة إضافية للفريق الأصغر  د) تعويض نقاط ثابت للأصغر (معايرة) */
{
  const play = (r, builders) => { let s = 0; const pE = 0.42 + 0.05 * Math.max(0, builders - 1);
    for (let i = 0; i < 5; i++) { const x = r(); s += x < pE ? 2 : x < pE + 0.25 ? 1 : 0; } return s; };
  for (const mode of ["current3v2", "freeBuilder", "extraRoundSmall", "pointsComp+1", "pointsComp+2"]) {
    const r = rng(212300 + mode.length * 13), N = 20000, games = [];
    for (let g = 0; g < N; g++) { let a = 0, b = 0; // a=كبير(3) b=صغير(2)
      const parity = r() < 0.5 ? 0 : 1; // من يبدأ بالبنّاء الحر عشوائي
      for (let rd = 0; rd < 3; rd++) {
        if (mode === "freeBuilder") { const bigBuilders = (rd + parity) % 2 === 0 ? 2 : 1, smallBuilders = (rd + parity) % 2 === 0 ? 1 : 2;
          a += play(r, bigBuilders); b += play(r, smallBuilders); }
        else { a += play(r, 2); b += play(r, 1); } }
      if (mode === "extraRoundSmall") b += play(r, 1);
      if (mode === "pointsComp+2") b += 2;
      if (mode === "pointsComp+1") b += 1;
      games.push([a, b]); }
    rec("fair", "director." + mode, { n: N, ...shares(games) });
  }
}

/* 4) تصويت متسلسل علني مقابل متزامن سري: آخر مصوّت يعرف الكفة (ملك صانع)
      6 مصوتين، مرشحان A/B بتفضيل عشوائي متساوٍ؛ الأخير يصوّت لتفضيله دائمًا
      لكنه في المتسلسل يعرف إن كان صوته حاسمًا فيبتز/يختار الفائز عند التعادل.
      نقيس: نسبة فوز تفضيل آخر مقعد، ونسبة كونه حاسمًا (pivotal). */
for (const np of [5, 6, 7, 8]) {
  const r = rng(212400 + np), N = 40000; let lastPrefWins = 0, pivotal = 0, tie = 0;
  for (let g = 0; g < N; g++) { const pref = Array.from({ length: np }, () => r() < 0.5 ? 0 : 1);
    const others = pref.slice(0, -1), a = others.filter(x => x === 0).length, b = others.length - a;
    if (Math.abs(a - b) <= 1) pivotal++;
    const tot = [a + (pref[np - 1] === 0 ? 1 : 0), b + (pref[np - 1] === 1 ? 1 : 0)];
    if (tot[0] === tot[1]) tie++;
    else if ((tot[0] > tot[1] ? 0 : 1) === pref[np - 1]) lastPrefWins++; }
  rec("fair", `vote.lastSeat.p${np}`, { n: N, lastPrefWinPct: pc(lastPrefWins, N),
    lastPivotalPct: pc(pivotal, N), tiePct: pc(tie, N),
    note: "simultaneous secret vote gives same tally; sequential public adds information/kingmaker leverage = pivotal%" });
}

/* 5) سين جيم وسائل: قيمة دبل على 600 مقابل 200، وتبديل سؤال صعب، وإرجاع.
      نموذج: p(صح) 200:.65 400:.5 600:.38؛ لوحة 36، 4 فرق = 9 أدوار/فريق. */
{
  const P = { 200: 0.65, 400: 0.5, 600: 0.38 };
  const ev = {};
  for (const pts of [200, 400, 600]) ev["dblEV@" + pts] = +(P[pts] * pts).toFixed(1);
  ev.swapHard600toFresh600 = 0; // نفس القيمة: مكسبه فقط إن كان السؤال مجهولًا تمامًا
  ev.swapKnown0toFresh600 = +(P[600] * 600).toFixed(1);
  ev.cancelHard600keepTurn = +(P[600] * 600).toFixed(1); // إرجاع بلا خسارة دور: إعادة اختيار
  // محاكاة فريق يدّخر الدبل لـ600 دائمًا ضد فريق يستعمله أول سؤال
  for (const mode of ["dblFirst", "dblOn600", "dblNever"]) {
    const r = rng(212500 + mode.length), N = 20000, games = [];
    for (let g = 0; g < N; g++) { const score = [0, 0];
      for (let team = 0; team < 2; team++) { let dblUsed = false;
        const cells = shuffle(r, [...Array(12).fill(200), ...Array(12).fill(400), ...Array(12).fill(600)]).slice(0, 18);
        for (let turn = 0; turn < 18; turn++) { const pts = cells[turn];
          const useDbl = !dblUsed && ((mode === "dblFirst") || (mode === "dblOn600" && pts === 600));
          if (useDbl) dblUsed = true;
          if (r() < P[pts]) score[team] += pts * (useDbl ? 2 : 1); } }
      games.push(score); }
    // team0 = الاستراتيجية، team1 = بلا دبل أبدًا (إعادة حساب نظيفة)
    rec("fair", "seenjeem." + mode, { n: N, note: "both seats same strategy in this run; compare mean via ev table", ...shares(games),
      meanScore: +(games.reduce((s, g) => s + g[0], 0) / N).toFixed(1) });
  }
  rec("fair", "seenjeem.lifelineEV", ev);
}

/* 6) سرعة: ادعاء ms مزوّر ضمن نافذة القصّ ±2.5ث (jw-host msFor) —
      عامل spd الفعلي من الكود: 1.0 أول 15% ثم نزول خطي إلى 0.7. */
{
  const spd = (ref, ms) => { const f = ms <= ref * 0.15 ? 1 : 1 - (ms - ref * 0.15) / (ref * 0.85);
    return 0.7 + 0.3 * Math.max(0, Math.min(1, f)); };
  const rows = {};
  for (const refSec of [15, 20, 30, 60]) for (const trueMs of [5000, 10000, 15000]) {
    if (trueMs > refSec * 1000) continue;
    const honest = spd(refSec * 1000, trueMs), forged = spd(refSec * 1000, Math.max(0, trueMs - 2500));
    rows[`ref${refSec}s_true${trueMs / 1000}s`] = { honest: +honest.toFixed(3), forgedMinus2500ms: +forged.toFixed(3),
      gainPctOfRound: +((forged - honest) * 100).toFixed(2) };
  }
  rec("fair", "speed.msForgeryWindow", rows);
}

/* 7) متعة بنيوية: طول المباراة وأثر ×2 أخيرة على: نهاية ميتة (الفائز محسوم
      قبل آخر جولة)، فوز متقارب (هامش ≤10% من الأقصى)، عودة من الأخير منتصفًا.
      نموذج 4 لاعبين، جولة = نقاط 0..100 بمهارة متساوية (binomial-ish). */
for (const rounds of [3, 6, 11]) for (const dblLast of [1, 2]) {
  const r = rng(212600 + rounds * 10 + dblLast), N = 20000;
  let dead = 0, close = 0, comeback = 0, tie = 0;
  for (let g = 0; g < N; g++) { const score = [0, 0, 0, 0]; let halfLast = -1, preLast = null;
    for (let rd = 1; rd <= rounds; rd++) {
      if (rd === rounds) preLast = score.slice();
      const mult = rd === rounds ? dblLast : 1;
      for (let p = 0; p < 4; p++) { let s = 0; for (let k = 0; k < 10; k++) if (r() < 0.5) s += 10; score[p] += s * mult; }
      if (rd === Math.floor(rounds / 2)) halfLast = score.indexOf(Math.min(...score)); }
    const sorted = score.slice().sort((a, b) => b - a);
    if (sorted[0] === sorted[1]) tie++;
    if (sorted[0] - sorted[1] <= 0.10 * rounds * 100) close++;
    // ميتة: متصدر قبل الأخيرة لا يمكن تجاوزه حتى بأقصى جولة للثاني وصفر له
    const pre = preLast.slice().sort((a, b) => b - a);
    if (pre[0] - pre[1] > 100 * dblLast) dead++;
    if (score.indexOf(Math.max(...score)) === halfLast && sorted[0] > sorted[1]) comeback++; }
  rec("fair", `fun.rounds${rounds}.lastx${dblLast}`, { n: N, deadFinalePct: pc(dead, N),
    closeFinishPct: pc(close, N), tiePct: pc(tie, N), lastAtHalfWinsPct: pc(comeback, N) });
}

/* 8) تواطؤ زوج في تصويت إقصاء (برا السالفة/مافيا نهار): كتلة 2 من 6
      تصوّت دائمًا لضحية واحدة؛ البقية عشوائيون. احتمال خروج الضحية. */
for (const bloc of [0, 2, 3]) {
  const r = rng(212700 + bloc), N = 40000; let victimOut = 0, blocOut = 0;
  for (let g = 0; g < N; g++) { const votes = Array(6).fill(0);
    for (let i = 0; i < bloc; i++) votes[5]++; // الكتلة على الضحية 5
    for (let i = bloc; i < 6; i++) { let t; do { t = Math.floor(r() * 6); } while (t === i); votes[t]++; }
    const m = Math.max(...votes), w = votes.map((v, i) => v === m ? i : -1).filter(i => i >= 0);
    if (w.includes(5)) victimOut += 1 / w.length;
    if (w.some(i => i < bloc)) blocOut += w.filter(i => i < bloc).length / w.length; }
  rec("fair", `vote.bloc${bloc}of6`, { n: N, victimOutPct: pc(victimOut, N), blocMemberOutPct: pc(blocOut, N) });
}

/* ============ 17) غرف وخصوصية: هجمات على room-core الفعلي ============ */
{
  const T = 1_700_000_000_000;
  const mk = () => { const room = RC.newRoom(T, "مضيف");
    RC.joinRoom(room, "host", "مضيف", "host", T);
    RC.joinRoom(room, "p-a", "أحمد", "player", T);
    RC.joinRoom(room, "p-b", "بدر", "player", T); return room; };
  const rate = () => ({ count: 0, windowStart: T });

  // أ) عزل خاص: رسالة خاصة لا تصل ثالثًا في eventsSince
  { const room = mk();
    RC.acceptMessage(room, "host", { type: "env", actionId: "a1", payload: { secret: 1 }, to: "p-a" }, T, rate());
    rec("rooms", "privateIsolation", {
      recipientSees: RC.eventsSince(room, 0, "p-a").length,
      thirdPartySees: RC.eventsSince(room, 0, "p-b").length,
      senderSees: RC.eventsSince(room, 0, "host").length }); }

  // ب) snapshot المضيف: الحدث يُبث (to=null) ويظهر لأي ضيف في eventsSince
  { const room = mk();
    const res = RC.acceptMessage(room, "host", { type: "snapshot", actionId: "s1", payload: { roles: ["mafia"] } }, T, rate());
    rec("rooms", "snapshotBroadcast", { eventTo: res.event.to,
      guestEventsSinceSeesSnapshot: RC.eventsSince(room, 0, "p-b").some(e => e.type === "snapshot"),
      note: "client currently sends only type=env (wsh-net.js); latent API trap for any future snapshot user" }); }

  // ج) طرد ثم عودة: kick وحده لا يمنع مقعدًا جديدًا بنفس سر الانضمام
  { const room = mk(); const k = RC.kickPlayer(room, "host", "p-a");
    const rejoin = RC.joinRoom(room, "p-new", "أحمد", "player", T + 1000);
    rec("rooms", "kickThenRejoinCore", { kickOk: k.ok, rejoinWithSameSecretOk: rejoin.ok,
      note: "game layer must rotate invite (mafia/shafra rotateInv; host-ops-ui pairs kick+rotate) — core alone is not revocation" }); }

  // د) إبطال/إغلاق/نقل: صلاحيات
  { const room = mk();
    rec("rooms", "hostOpsAuthz", {
      guestKick: RC.kickPlayer(room, "p-a", "p-b").error,
      guestClose: RC.closeRoom(room, "p-a").error,
      guestTransfer: RC.transferHost(room, "p-a", "p-b").error,
      kickHost: RC.kickPlayer(room, "host", "host").error,
      transferOk: RC.transferHost(room, "host", "p-a").ok,
      oldHostNowPlayer: room.players.host.role, newHostRole: room.players["p-a"].role }); }

  // هـ) تزوير: ضيف يرسل host:/state:/score: أو باسم مقعد آخر
  { const room = mk(); const tries = {};
    for (const t of ["host:close", "state:x", "score:x", "result:x", "snapshot"])
      tries[t] = RC.acceptMessage(room, "p-a", { type: t, actionId: "f" + t, payload: {} }, T, rate()).error;
    const forged = RC.acceptMessage(room, "p-a", { type: "env", actionId: "f9", payload: {}, seatId: "host" }, T, rate());
    rec("rooms", "forgery", { guestHostTypes: tries, forgedSeatFieldStampedAs: forged.event && forged.event.seatId }); }

  // و) إعادة تشغيل actionId بعد إغراق seenActions (>2000): تُقبل من جديد
  { const room = mk(); const r1 = rate(); let now = T;
    RC.acceptMessage(room, "p-a", { type: "env", actionId: "target", payload: { v: 1 } }, now, r1);
    const dupBefore = RC.acceptMessage(room, "p-a", { type: "env", actionId: "target", payload: { v: 1 } }, now, r1);
    for (let i = 0; i < 2100; i++) { now += 1000; // تجاوز نافذة المعدل
      RC.acceptMessage(room, "p-a", { type: "env", actionId: "flood" + i, payload: {} }, now, r1); }
    const replay = RC.acceptMessage(room, "p-a", { type: "env", actionId: "target", payload: { v: 1 } }, now + 1000, r1);
    rec("rooms", "idempotencyWindow", { duplicateBeforeFlood: !!dupBefore.duplicate,
      replayAfter2100AcceptedAsNew: replay.ok && !replay.duplicate,
      seenKeysKept: Object.keys(room.seenActions).length,
      note: "client deduper (600 mids) + game seq are second line; server idempotency is a 2000-key window" }); }

  // ز) فجوة استعادة: >500 حدث ثم عودة بـsince قديم = أحداث مقصوصة بلا إشارة فجوة
  { const room = mk(); const r1 = rate(); let now = T;
    for (let i = 0; i < 600; i++) { now += 1000;
      RC.acceptMessage(room, "host", { type: "env", actionId: "e" + i, payload: { i } }, now, r1); }
    const got = RC.eventsSince(room, 0, "p-a");
    rec("rooms", "recoveryGap", { sent: 600, keptEvents: room.events.length,
      guestSince0Gets: got.length, firstSeqGot: got[0] && got[0].seq, roomSeq: room.seq,
      gapSignalledByCore: false,
      note: "welcome carries seq+events; client can detect firstSeq>since+1 but wsh-net does not check" }); }

  // ح) حدود: حمولة/معدل/امتلاء/انتهاء/أسماء خادعة
  { const room = mk();
    const big = RC.acceptMessage(room, "p-a", { type: "env", actionId: "big", payload: "x".repeat(70000) }, T, rate());
    const r2 = rate(); let limitedAt = -1;
    for (let i = 0; i < 200; i++) { const res = RC.acceptMessage(room, "p-a",
      { type: "env", actionId: "rl" + i, payload: {} }, T, r2);
      if (!res.ok && res.error === "rate_limited") { limitedAt = i; break; } }
    const dupFlood = (() => { const room2 = mk(); const rr = rate();
      RC.acceptMessage(room2, "p-a", { type: "env", actionId: "d", payload: {} }, T, rr);
      let ok = 0; for (let i = 0; i < 500; i++)
        if (RC.acceptMessage(room2, "p-a", { type: "env", actionId: "d", payload: {} }, T, rr).ok) ok++;
      return ok; })();
    const full = (() => { const room3 = RC.newRoom(T, "h");
      for (let i = 0; i < 40; i++) RC.joinRoom(room3, "p" + i, "n" + i, i ? "player" : "host", T);
      return Object.keys(room3.players).length; })();
    rec("rooms", "limits", { payloadTooLarge: big.error, rateLimitedAtMsg: limitedAt,
      duplicateAcksUnlimited500: dupFlood, maxPlayersEnforced: full,
      expiredIdle1h: RC.isExpired(mk(), T + 61 * 60 * 1000),
      expiredAge6h: RC.isExpired(Object.assign(mk(), { lastActivityAt: T + 6 * 3600e3 }), T + 6 * 3600e3 + 1),
      bidiNameKept: RC.cleanName("أحمد\u202Eevil"), zeroWidthKept: RC.cleanName("أح\u200Bمد").length }); }

  // ط) إحصائيات: نمو مفاتيح games بلا سقف (game عشوائي من POST /rooms)
  { const st = RC.emptyStats();
    for (let i = 0; i < 5000; i++) RC.recordStat(st, "room", "game-" + i, T);
    rec("rooms", "statsGrowth", { gameKeysAfter5000Rooms: Object.keys(st.games).length,
      note: "days pruned to 90, games dict never pruned; room creation unauthenticated" }); }

  // ي) اسم مكرر طويل: قصّ 40 قد يعيد التصادم
  { const room = RC.newRoom(T, "h"); const long = "أ".repeat(40);
    RC.joinRoom(room, "host", long, "host", T);
    RC.joinRoom(room, "p-a", long, "player", T);
    const names = Object.values(room.players).map(p => p.name);
    rec("rooms", "longNameCollision", { namesIdentical: names[0] === names[1], len: names.map(n => n.length) }); }
}

fs.writeFileSync(path.join(HERE, "16-fair-rooms.json"), JSON.stringify(out, null, 1));
console.log("WROTE 16-fair-rooms.json");
