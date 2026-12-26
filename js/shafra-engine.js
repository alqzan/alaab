/* «شفرة ألعاب» — منطق الطورين لوحده: بدون واجهة ولا شبكة، والوقت ينعطى من برا، فينختبر بـnode.
 * قاعدة الأمان: مفتاح الألوان ما يدخل هذه الحالة أبداً. الحالة فيها بصمات الكلمات (com) بس، ولون الكلمة يوصل
 * من جهاز كابتن لحظة كشفها (resolve) بعد ما الغرفة تتأكد من بصمتها. فالجهاز المضيف نفسه ما يعرف المفتاح.
 *
 * المراحل: LOBBY → DEAL → CLUE → GUESS → … → OVER · PEN = كشف كلمة بعد تلميح مخالف · LAST = الفرصة الأخيرة بالثنائي
 * الفرق: r / b. بالثنائي هم الطرفين، وكل واحد بالطرف يعطي ويخمّن. */
(function (root) {
  "use strict";
  var TX = typeof module !== "undefined" && module.exports ? require("./shafra-text.js") : root.SHAFRA_TEXT;
  var INF = 99, MIN = 4, MAX = 16, ALLMAX = 24, CAP_MS = 60000, HOST_MS = 30000, VOTE_MS = 30000, ASK_MS = 25000, MAXLEN = 12;
  var DEF = { mode: "team", packs: ["base"], tc: 0, tg: 0, major: false, turns: 9 };
  var TIMES = [0, 60, 90, 120], TURNS = [9, 10, 11], LIVE = { DEAL: 1, CLUE: 1, GUESS: 1, PEN: 1, LAST: 1 };
  var AV = ["🦊", "🐪", "🦅", "🐱", "🐼", "🦁", "🐸", "🐙", "🦄", "🐧", "🐢", "🐝", "🦉", "🐬", "🐯", "🐨", "🐵", "🦒", "🐳", "🦜"];
  var api = { INF: INF, AV: AV, MIN: MIN, MAX: MAX, DEF: DEF, TIMES: TIMES, TURNS: TURNS, MAXLEN: MAXLEN, CAP_MS: CAP_MS, HOST_MS: HOST_MS, TX: TX };

  api.rand = function (n) {
    var c = root.crypto || (typeof require === "function" ? require("crypto").webcrypto : null), a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
    do { c.getRandomValues(a); } while (a[0] >= lim);
    return a[0] % n;
  };
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = api.rand(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rep(c, n) { var s = ""; while (n-- > 0) s += c; return s; }
  function other(t) { return t === "r" ? "b" : "r"; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------------- المفاتيح (تنطلب من جهاز الموزّع بس) ---------------- */
  function teamKey(start) { return shuffle((rep(start, 9) + rep(other(start), 8) + rep("n", 7) + "x").split("")).join(""); }
  /* g خضراء · x سوداء · n محايدة — أ×ب: gg3 gx1 gn5 / xg1 xx1 xn1 / ng5 nx1 nn7 */
  function duoKeys() {
    var p = []; [["gg", 3], ["gx", 1], ["gn", 5], ["xg", 1], ["xx", 1], ["xn", 1], ["ng", 5], ["nx", 1], ["nn", 7]].forEach(function (x) { for (var i = 0; i < x[1]; i++) p.push(x[0]); });
    shuffle(p); return { r: p.map(function (x) { return x[0]; }).join(""), b: p.map(function (x) { return x[1]; }).join("") };
  }
  function count(k) { var o = {}; k.split("").forEach(function (c) { o[c] = (o[c] || 0) + 1; }); return o; }
  function keyOk(k, mode, start) {
    if (typeof k !== "string" || k.length !== 25) return false; var c = count(k);
    return mode === "duo" ? c.g === 9 && c.x === 3 && c.n === 13 : c[start] === 9 && c[other(start)] === 8 && c.n === 7 && c.x === 1;
  }

  /* ---------------- الكلمات ---------------- */
  function clash(a, b, syn) { return !!TX.related(a.n, b.n) || (syn || []).some(function (g) { return g.indexOf(a.w) >= 0 && g.indexOf(b.w) >= 0; }); }
  /* 25 كلمة ما انلعبت بهالغرفة؛ لما تخلص الحزمة نبدأ من جديد. used يتحدّث بمكانه.
   * ترتيب الحزم دلالي (دفعات: حيوانات، طبيعة، مهن…) فاللوحة تُبذر بنحو ٤ مجموعات قرب
   * (كلمات متجاورة بالحزمة) حتى توجد روابط تلميح حقيقية، وباقيها عشوائي من كل الحزمة:
   * لا لوحة كلها بعيدة فلا يرتبط شي، ولا كلها فئة وحدة فيصير التلميح اسم الفئة.
   * منع التصادم (مترادف/جذر/مفرد وجمع) يبقى كما هو فوق البذور والعشوائي معًا. */
  function pick(pool, used, syn) {
    var out = [], seen = {}, all = pool.filter(function (w) { if (seen[w] || w.length > MAXLEN || /\s/.test(w)) return false; seen[w] = 1; return true; }), u = {};
    used.forEach(function (w) { u[w] = 1; });
    function tryAdd(w) {
      if (out.length >= 25) return false;
      var o = { w: w, n: TX.norm(w) };
      if (out.some(function (x) { return x.w === w || clash(o, x, syn); })) return false;
      out.push(o); return true;
    }
    function take(list) {
      var fresh = list.filter(function (w) { return !u[w]; });
      /* بذور القرب: مرساة عشوائية ثم جيرانها بترتيب الحزمة (نافذة ١٢) */
      var pos = {}; fresh.forEach(function (w, i) { pos[w] = i; });
      for (var c = 0; c < 4 && out.length < 12 && fresh.length > 12; c++) {
        var a = api.rand(fresh.length), want = 2 + api.rand(2), got = 0;
        for (var d = 0; d < 12 && got < want; d++) {
          var w = fresh[(a + d) % fresh.length];
          if (tryAdd(w)) got++;
        }
      }
      shuffle(fresh).forEach(tryAdd);
    }
    if (all.filter(function (w) { return !u[w]; }).length < 25) { used.length = 0; u = {}; } /* خلصت الحزمة: نبدأ من جديد */
    take(all);
    if (out.length < 25) { used.length = 0; u = {}; take(all.slice()); }
    if (out.length < 25) all.forEach(function (w) { if (out.length < 25 && !out.some(function (x) { return x.w === w; })) out.push({ w: w }); }); // كلمات المضيف القليلة: لو كلها متشابهة نقبلها
    if (out.length < 25) return null;
    out.forEach(function (x) { used.push(x.w); });
    return shuffle(out.map(function (x) { return x.w; }));
  }
  function cleanCustom(a) {
    var seen = {}; return (Array.isArray(a) ? a : []).map(function (w) { return TX.base(w).replace(/\s+/g, " "); })
      .filter(function (w) { var k = TX.norm(w); if (w.length < 2 || w.length > MAXLEN || /[\s0-9٠-٩<>&"]/.test(w) || seen[k]) return false; seen[k] = 1; return true; }).slice(0, 200);
  }

  /* ---------------- الحالة ---------------- */
  function create(now) {
    return { v: 1, phase: "LOBBY", pn: 0, round: 0, set: clone(DEF), custom: [], used: [], players: [], nid: 1, host: null, score: { r: 0, b: 0, w: 0, l: 0 }, words: [], open: [], com: null,
      start: "", turn: "", clue: null, made: 0, left: 0, noms: {}, pend: null, log: [], rem: { r: 0, b: 0 }, disp: null, asks: {}, turns: 0, found: 0, dn: { r: [], b: [] }, fin: { r: false, b: false }, boost: { r: false, b: false }, win: null, full: null, ends: 0, total: 0, paused: false, at: now || 0, last: -1 };
  }
  function by(S, id) { for (var i = 0; i < S.players.length; i++) if (S.players[i].id === id) return S.players[i]; return null; }
  function side(S, t) { return S.players.filter(function (p) { return p.team === t; }); }
  function cap(S, t) { return side(S, t).filter(function (p) { return p.cap; })[0] || null; }
  function guessers(S, t) { return side(S, t).filter(function (p) { return S.set.mode === "duo" || !p.cap; }); }
  function isHost(S, who) { return who === "@tv" || who === S.host; }
  function live(S) { return !!LIVE[S.phase]; }
  function gone(p, now) { return !p.on && now - (p.off || 0) > api.CAP_MS; }
  function holds(S, p) { return !!p && !!p.team && (S.set.mode === "duo" || p.cap); }

  function whyNot(S) {
    var r = side(S, "r"), b = side(S, "b"), n = r.length + b.length, duo = S.set.mode === "duo";
    if (duo) return !r.length && !b.length ? "اختاروا أماكنكم" : !r.length ? "ينقص الطرف الأحمر لاعب" : !b.length ? "ينقص الطرف الأزرق لاعب" : "";
    if (!cap(S, "r")) return "ينقص الفريق الأحمر كابتن"; if (!cap(S, "b")) return "ينقص الفريق الأزرق كابتن";
    if (!guessers(S, "r").length) return "ينقص الفريق الأحمر مخمّن"; if (!guessers(S, "b").length) return "ينقص الفريق الأزرق مخمّن";
    return n < MIN ? "تحتاجون " + MIN + " لاعبين" : "";
  }
  /* الفريق اللي ما بقى فيه مخمّن: تتوقف الجولة لين ينضم أحد أو ينهيها المضيف */
  function stall(S, now) {
    if (!live(S)) return ""; var ts = ["r", "b"];
    for (var i = 0; i < 2; i++) if (!guessers(S, ts[i]).some(function (p) { return !gone(p, now); })) return ts[i];
    return "";
  }
  function capOut(S, t, now) { if (S.set.mode === "duo" || !live(S)) return false; var c = cap(S, t); return !c || gone(c, now); }
  function frozen(S, now) { return S.paused || !!S.disp || !!S.pend || !!stall(S, now); }

  function join(S, name, av, now) {
    name = String(name || "").replace(/[\u0000-\u001F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 14);
    if (!name) return { err: "اكتب اسمك" }; var k = TX.norm(name);
    if (S.players.some(function (p) { return TX.norm(p.name) === k; })) return { err: "الاسم مستخدم، زد عليه شي" };
    if (S.players.length >= ALLMAX) return { err: "الغرفة مليانة" };
    var used = S.players.map(function (p) { return p.av; }); if (AV.indexOf(av) < 0 || used.indexOf(av) >= 0) av = AV.filter(function (x) { return used.indexOf(x) < 0; })[0] || AV[0]; // قائمة مسموحة دائماً حتى لو نفدت الوجوه // وجه لكل لاعب، عشان الترشيح ينعرف لمين
    var p = { id: "p" + S.nid++, name: name, av: av, team: "", cap: false, on: true, off: 0, seen: 0, seenT: "", key: false };
    S.players.push(p); if (!S.host) S.host = p.id; return { id: p.id };
  }
  function setOnline(S, id, on, now) { var p = by(S, id); if (!p || p.on === on) return false; p.on = on; p.off = on ? 0 : now; return true; }
  function remove(S, id) { S.players = S.players.filter(function (p) { return p.id !== id; }); delete S.asks[id]; dropNoms(S, id); if (S.host === id) S.host = (S.players.filter(function (p) { return p.on; })[0] || S.players[0] || {}).id || null; }
  function dropNoms(S, id) { Object.keys(S.noms).forEach(function (i) { S.noms[i] = S.noms[i].filter(function (x) { return x !== id; }); if (!S.noms[i].length) delete S.noms[i]; }); }

  /* ---------------- مجرى الجولة ---------------- */
  function clock(S, sec, now) { S.total = sec * 1000; S.ends = sec ? now + S.total : 0; S.tk = now; }
  function go(S, ph, now) { S.phase = ph; S.pn++; S.pend = null; S.disp = null; S.noms = {}; clock(S, ph === "CLUE" || ph === "PEN" ? S.set.tc : ph === "GUESS" ? S.set.tg : 0, now); }
  function start(S, pool, syn, now) {
    var why = whyNot(S); if (why) return why;
    var custom = S.set.packs.indexOf("custom") >= 0 ? S.custom : [], w = pick(pool.concat(custom), S.used, syn);
    if (!w) return "الكلمات ما تكفي. تحتاجون 25 على الأقل";
    S.round++; S.words = w; S.open = w.map(function () { return ""; }); S.start = S.start ? other(S.start) : api.rand(2) ? "r" : "b"; S.turn = S.start;
    S.com = null; S.full = null; S.win = null; S.log = []; S.clue = null; S.made = 0; S.last = -1; S.asks = {}; S.paused = false;
    S.rem = { r: S.start === "r" ? 9 : 8, b: S.start === "b" ? 9 : 8 }; S.found = 0; S.turns = S.set.turns; S.dn = { r: [], b: [] }; S.fin = { r: false, b: false }; S.boost = { r: false, b: false };
    S.players.forEach(function (p) { p.key = false; p.seen = 0; p.seenT = ""; }); go(S, "DEAL", now); return "";
  }
  /* الموزّع خلّص: com = بصمة لكل كلمة ({k:[25]} للجماعي، {r:[25],b:[25]} للثنائي) */
  function dealt(S, com, now) { if (S.phase !== "DEAL") return false; S.com = com; clueTurn(S, S.turn, now); return true; }
  function clueTurn(S, t, now) { S.turn = t; S.clue = null; S.made = 0; S.left = 0; go(S, "CLUE", now); }
  function entry(S) { return S.log[S.log.length - 1]; }
  function endTurn(S, why, now) {
    var e = entry(S); if (S.phase === "GUESS" && e) e.end = why;
    if (S.set.mode === "duo") {
      S.turns--; if (S.turns <= 0) { S.clue = null; S.made = 0; go(S, "LAST", now); return; }
      var n = other(S.turn); clueTurn(S, S.fin[n] ? S.turn : n, now); return;
    }
    if (why === "viol") { S.turn = other(S.turn); S.clue = null; S.made = 0; go(S, "PEN", now); return; }
    clueTurn(S, other(S.turn), now);
  }
  function finish(S, team, why, now) {
    var best = null; S.log.forEach(function (e) { var h = e.g.filter(function (x) { return x.ok; }).length; if (h && (!best || h > best.h)) best = { h: h, w: e.w, n: e.n, t: e.t, by: e.by }; });
    S.win = { team: team, why: why, best: best, at: now }; S.clue = null; go(S, "OVER", now); S.paused = false;
    if (S.set.mode === "duo") S.score[team === "all" ? "w" : "l"]++; else S.score[team]++;
  }
  /* لون الكلمة وصل من جهاز كابتن (بعد التحقق من البصمة) */
  function resolve(S, i, c, now) {
    var P = S.pend; if (!P || P.i !== i) return false;
    var duo = S.set.mode === "duo", e, win;
    if (P.pen) {
      S.pend = null; if (c !== S.turn) return false; // ما نعلن لونها: مو من كلمات فريقه
      S.open[i] = c; S.last = i; S.rem[c]--; S.log.push({ t: S.turn, pen: true, w: "", n: 0, by: P.by, g: [{ i: i, c: c, by: P.by, ok: true }], end: "pen" });
      if (!S.rem[c]) finish(S, c, "all", now); else clueTurn(S, S.turn, now); return true;
    }
    if (S.phase === "LAST") { e = entry(S); if (!e || !e.last) { e = { t: "", last: true, w: "", n: 0, g: [] }; S.log.push(e); } } else e = entry(S);
    S.pend = null; S.pn++; S.last = i; S.made++; delete S.noms[i];
    if (duo) {
      e.g.push({ i: i, c: c, by: P.by, ok: c === "g" });
      if (c === "g") { S.open[i] = "g"; S.found++; if (S.found >= 15) finish(S, "all", "all", now); return true; }
      if (c === "x") { S.open[i] = "x"; finish(S, "none", "black", now); return true; }
      S.dn[P.k].push(i); if (S.phase === "LAST") finish(S, "none", "last", now); else endTurn(S, "miss", now); return true;
    }
    var t = S.turn; S.open[i] = c; e.g.push({ i: i, c: c, by: P.by, ok: c === t });
    if (c === "x") { finish(S, other(t), "black", now); return true; }
    if (c === "n") { endTurn(S, "miss", now); return true; }
    S.rem[c]--; win = !S.rem[c]; if (win) { finish(S, c, c === t ? "all" : "gift", now); return true; }
    if (c !== t) { endTurn(S, "miss", now); return true; }
    if (S.left !== INF && --S.left <= 0) endTurn(S, "full", now);
    return true;
  }
  /* وصل المفتاح لجهاز لاعب (يُستدعى قبل الإرسال): من لحظتها ما يصير مخمّن بهالجولة */
  function saw(S, id) { var p = by(S, id); if (p && live(S)) { p.seen = S.round; p.seenT = p.team; } }
  /* ضاع المفتاح قبل أول تلميح (جهاز الموزّع طفى): نوزّع من جديد */
  function redeal(S, now) { if (S.phase !== "CLUE" || S.log.length) return false; S.com = null; S.players.forEach(function (p) { p.key = false; }); go(S, "DEAL", now); return true; }
  /* بالثنائي: طرف كملت كلماته الخضراء (الغرفة تتأكد من بصمات الـ9) */
  function finSide(S, t, now) {
    if (S.set.mode !== "duo" || S.fin[t] || !live(S)) return false; S.fin[t] = true;
    if (S.turn === t && !S.pend) { if (S.phase === "GUESS") endTurn(S, "fin", now); else if (S.phase === "CLUE") clueTurn(S, other(t), now); }
    return true;
  }

  /* ---------------- الاعتراض ---------------- */
  function voters(S) { return S.players.filter(function (p) { return p.on && !p.cap; }); }
  function judge(S, now) {
    var h = by(S, S.host); if (h && h.cap) { S.disp.st = "vote"; S.disp.ends = now + VOTE_MS; if (!voters(S).length) verdict(S, false, now); } else S.disp.st = "host";
  }
  function verdict(S, bad, now) { S.disp = null; S.clue.dis = bad ? "bad" : "ok"; entry(S).dis = S.clue.dis; if (bad) endTurn(S, "viol", now); else S.pn++; }
  function tally(S, now, force) {
    var vs = voters(S), y = 0, n = 0; vs.forEach(function (p) { if (S.disp.votes[p.id] === 1) y++; else if (S.disp.votes[p.id] === 0) n++; });
    if (force || y + n >= vs.length) { verdict(S, y > n, now); return true; } return false;
  }

  /* ---------------- الأفعال: ترجع "" لو تمّت، أو سبب الرفض ---------------- */
  var NO = "مو وقتها";
  function act(S, who, m, now, env) {
    if (!m || typeof m.a !== "string") return NO;
    var p = by(S, who), host = isHost(S, who), duo = S.set.mode === "duo", lob = S.phase === "LOBBY", t, i, x;
    if (!p && !host) return NO;
    switch (m.a) {
      case "seat": // اختيار مكان: قبل الجولة بس
        if (!lob || !p) return "الأماكن تتغير بين الجولات"; t = m.team;
        if (t !== "r" && t !== "b") { p.team = ""; p.cap = false; return ""; }
        x = cap(S, t); if (!duo && m.cap && x && x !== p) return "فيه كابتن"; if (!p.team && side(S, "r").length + side(S, "b").length >= MAX) return "الأماكن كملت، أنت مشاهد";
        p.team = t; p.cap = !duo && !!m.cap; return "";
      case "shuffle":
        if (!host || !lob) return NO; x = shuffle(S.players.filter(function (q) { return q.on; })).slice(0, MAX); S.players.forEach(function (q) { q.team = ""; q.cap = false; });
        x.forEach(function (q, k) { q.team = k % 2 ? "b" : "r"; q.cap = !duo && k < 2; }); return "";
      case "set": return host && (lob || S.phase === "OVER") ? setOpt(S, m.k, m.v) : "الإعدادات تتغير بين الجولات";
      case "kick": if (!host || !by(S, m.id) || m.id === S.host) return NO; remove(S, m.id); return "";
      case "start": if (!host || !lob) return NO; return start(S, env.pool(S), env.syn, now);
      case "again": // نفس الغرفة، وكابتن جديد مقترح لكل فريق
        if (!host || S.phase !== "OVER") return NO;
        ["r", "b"].forEach(function (tt) { var a = side(S, tt), on = a.filter(function (q) { return q.on; }), k = a.indexOf(cap(S, tt)); a.forEach(function (q) { q.cap = false; }); if (duo || !on.length) return; for (var z = 1; z <= a.length; z++) { var c = a[(k + z) % a.length]; if (c.on) { c.cap = true; break; } } });
        S.phase = "LOBBY"; S.pn++; S.sug = !duo; S.asks = {}; return "";
      /* إلغاء الجولة يعيدها بنفس البادئ: start() تقلب S.start، فنقلبه هنا أولًا.
         تصفيره بالجولة الأولى كان يعيد سحب البادئ عشوائيًا، فيقدر المضيف يكرر
         الإلغاء لين ياخذ فريقه جانب الـ٩ كلمات (عدالة 2.10) */
      case "abort": if (!host || !live(S)) return NO; S.phase = "LOBBY"; S.pn++; S.pend = null; S.disp = null; S.paused = false; S.ends = 0; S.start = other(S.start); S.round--; return "";
      case "pause": case "resume": if (!host || !live(S)) return NO; S.paused = m.a === "pause"; return "";
      case "askin": // دخول متأخر كمخمّن بموافقة المضيف
        if (!p || !live(S) || p.team || (m.team !== "r" && m.team !== "b")) return NO;
        if (p.seen === S.round) return "شفت المفتاح، ترجع تخمّن الجولة الجاية"; if (side(S, "r").length + side(S, "b").length >= MAX) return "الأماكن كملت"; S.asks[p.id] = m.team; return "";
      case "let": x = by(S, m.id); t = S.asks[m.id]; if (!host || !x || !t || !live(S)) return NO; delete S.asks[m.id]; if (!m.ok) return ""; if (x.seen === S.round) return NO; x.team = t; x.cap = false; return "";
      case "sub": // كابتن بديل: من فريقه بس، ومن المتصلين
        x = by(S, m.id); if (!x || duo || !live(S)) return NO; if (!(p && p.team === x.team) && !host) return NO; if (!capOut(S, x.team, now)) return "الكابتن موجود"; if (!x.on || x.cap) return NO;
        i = cap(S, x.team); if (i) { i.cap = false; i.team = ""; } x.cap = true; x.key = false; dropNoms(S, x.id); return "";
    }
    if (!p || S.paused || !live(S)) return NO;
    var mine = p.team && p.team === S.turn;
    switch (m.a) {
      case "clue":
        if (S.phase !== "CLUE" || !mine || !holds(S, p) || m.pn !== S.pn) return NO; if (!p.key) return "المفتاح ما وصلك بعد";
        x = TX.check(m.w, S.words.filter(function (w, k) { return !S.open[k]; })); if (x.err) return x.err;
        i = m.n; if (!(i === INF || (i % 1 === 0 && i >= 0 && i <= 9))) return "اختر رقم";
        /* (2.10 متعة) «تخمين العودة»: فريق متأخر بـ٤ كلمات فأكثر ياخذ تخمينًا
           إضافيًا واحدًا مرة بالجولة — كرة الثلج بالشفرة قاسية والمتأخر
           يحتاج نافذة عودة حقيقية لا تشجيعًا لفظيًا. */
        S.boost = S.boost || { r: false, b: false };
        var boost = !duo && i > 0 && i !== INF && !S.boost[S.turn] && S.rem[S.turn] - S.rem[other(S.turn)] >= 4;
        if (boost) S.boost[S.turn] = true;
        S.clue = { w: x.w, n: i, by: p.id, boost: boost || undefined }; S.made = 0; S.left = duo || !i || i === INF ? INF : i + 1 + (boost ? 1 : 0); S.log.push({ t: S.turn, w: x.w, n: i, by: p.id, g: [] }); go(S, "GUESS", now); return "";
      case "nom": i = m.i; x = canGuess(S, p, i); if (x) return x; if (!S.noms[i]) S.noms[i] = []; t = S.noms[i].indexOf(p.id); if (t >= 0) S.noms[i].splice(t, 1); else S.noms[i].push(p.id); if (!S.noms[i].length) delete S.noms[i]; return "";
      case "guess":
        i = m.i; if (S.pend) return "لحظة، نكشف كلمة"; if (m.pn !== S.pn) return "انكشفت كلمة قبلك، اضغط مرة ثانية"; x = canGuess(S, p, i); if (x) return x;
        x = (S.noms[i] || []).filter(function (id) { var q = by(S, id); return q && q.on && !q.cap && q.team === p.team; }); // ترشيح المنقطع ما يصنع أغلبية
        if (!x.length) return "رشّح الكلمة أول"; if (S.set.major && x.length * 2 <= guessers(S, p.team).filter(function (q) { return q.on; }).length) return "تحتاج موافقة أغلبية الفريق";
        S.pend = { i: i, by: p.id, k: !duo ? "k" : S.phase === "LAST" ? other(p.team) : S.turn, at: now }; return "";
      case "stop":
        if (S.phase !== "GUESS" || S.pend || S.disp || m.pn !== S.pn || !p.team || (duo ? mine : !mine || p.cap)) return NO; if (!S.made) return "لازم تخمين واحد على الأقل"; endTurn(S, "stop", now); return "";
      case "object":
        if (duo || S.phase !== "GUESS" || S.made || S.pend || S.disp || S.clue.dis || !p.cap || p.team === S.turn) return NO; S.disp = { by: p.id, st: "ask", votes: {}, ends: now + ASK_MS }; return "";
      case "verdict":
        if (!S.disp) return NO;
        if (S.disp.st === "ask" && p.cap && mine) { if (m.bad) verdict(S, true, now); else judge(S, now); return ""; }
        if (S.disp.st === "host" && host) { verdict(S, !!m.bad, now); return ""; }
        if (S.disp.st === "vote" && !p.cap) { S.disp.votes[p.id] = m.bad ? 1 : 0; tally(S, now); return ""; }
        return NO;
      case "pen":
        if (S.phase !== "PEN" || !mine || !p.cap || S.pend || m.pn !== S.pn) return NO; if (m.i === -1) { clueTurn(S, S.turn, now); return ""; }
        if (!(m.i >= 0 && m.i < 25) || S.open[m.i]) return NO; S.pend = { i: m.i, by: p.id, k: "k", pen: true, at: now }; return "";
    }
    return NO;
  }
  /* حكم المضيف من الشاشة (بدون لاعب) */
  function tvVerdict(S, bad, now) { if (!S.disp || S.disp.st !== "host") return NO; verdict(S, !!bad, now); return ""; }
  function canGuess(S, p, i) {
    if (!(i >= 0 && i < 25 && i % 1 === 0) || !p.team) return NO; if (S.pend) return "لحظة، نكشف كلمة"; if (S.disp) return "فيه اعتراض على التلميح"; if (S.open[i]) return "الكلمة مكشوفة";
    if (S.set.mode === "duo") {
      if (S.phase === "GUESS" ? p.team === S.turn : S.phase !== "LAST") return NO; var k = S.phase === "LAST" ? other(p.team) : S.turn;
      if (S.phase === "LAST" && S.fin[k]) return "كلمات الطرف الثاني كملت، الدور عليهم يخمّنون"; return S.dn[k].indexOf(i) >= 0 ? "جربتوها وطلعت محايدة" : "";
    }
    return S.phase !== "GUESS" || p.team !== S.turn ? NO : p.cap ? "الكابتن ما يخمّن" : "";
  }
  function setOpt(S, k, v) {
    var s = S.set;
    if (k === "mode" && (v === "team" || v === "duo")) { s.mode = v; if (v === "duo") S.players.forEach(function (p) { p.cap = false; }); S.phase = "LOBBY"; S.pn++; return ""; }
    if ((k === "tc" || k === "tg") && TIMES.indexOf(v) >= 0) { s[k] = v; return ""; }
    if (k === "turns" && TURNS.indexOf(v) >= 0) { s.turns = v; return ""; }
    if (k === "major") { s.major = !!v; return ""; }
    if (k === "pack" && typeof v === "string" && /^[a-z]{2,10}$/.test(v)) { var i = s.packs.indexOf(v); if (i < 0) { if (v === "custom" && S.custom.length < 25) return "أضف 25 كلمة على الأقل"; s.packs.push(v); } else if (s.packs.length > 1) s.packs.splice(i, 1); else return "لازم حزمة وحدة على الأقل"; return ""; }
    if (k === "custom") { S.custom = cleanCustom(v); var j = s.packs.indexOf("custom"); if (S.custom.length < 25) { if (j >= 0) s.packs.splice(j, 1); if (!s.packs.length) s.packs.push("base"); return S.custom.length ? "تحتاج 25 كلمة على الأقل، عندك " + S.custom.length : ""; } if (j < 0) s.packs.push("custom"); return ""; }
    return NO;
  }
  /* الوقت: يرجع true لو تغيّر شي */
  function tick(S, now) {
    var ch = false, dt = now - (S.tk || now), h = by(S, S.host); S.tk = now;
    if (h && !h.on && now - h.off > api.HOST_MS && !S.pin) { var n = S.players.filter(function (p) { return p.on; })[0]; if (n) { S.host = n.id; ch = true; } }
    if (!live(S)) return ch;
    if (S.disp) { if (S.disp.ends && now >= S.disp.ends) { if (S.disp.st === "ask") { judge(S, now); return true; } if (S.disp.st === "vote") { tally(S, now, true); return true; } } }
    if (S.ends) { if (frozen(S, now)) { S.ends += dt; return ch; } if (now >= S.ends) { timeout(S, now); return true; } }
    return ch;
  }
  function timeout(S, now) {
    if (S.phase === "PEN") { clueTurn(S, S.turn, now); return; }
    if (S.phase === "CLUE") S.log.push({ t: S.turn, w: "", n: 0, by: "", g: [], end: "noclue" });
    endTurn(S, S.phase === "CLUE" ? "noclue" : "time", now);
  }
  function shift(S, ms) { if (S.ends) S.ends += ms; if (S.tk) S.tk += ms; if (S.disp && S.disp.ends) S.disp.ends += ms; if (S.pend) S.pend.at += ms; S.players.forEach(function (p) { if (p.off) p.off += ms; }); }

  /* نسخة كل جهاز. الحالة أصلاً ما فيها مفتاح؛ والفرق بين الأجهزة بيانات صاحبها بس */
  function pub(S, now) {
    var v = { phase: S.phase, pn: S.pn, round: S.round, set: S.set, ncustom: S.custom.length, host: S.host, score: S.score, words: S.words, open: S.open, start: S.start, turn: S.turn, clue: S.clue, made: S.made, left: S.left, noms: S.noms, pend: S.pend ? { i: S.pend.i, by: S.pend.by, slow: now - S.pend.at > 4000 } : null,
      log: S.log, rem: S.rem, disp: S.disp, turns: S.turns, found: S.found, dn: S.dn, fin: S.fin, win: S.win, full: S.full, last: S.last, paused: S.paused, sug: !!S.sug, why: S.phase === "LOBBY" ? whyNot(S) : "", stall: stall(S, now), out: { r: capOut(S, "r", now), b: capOut(S, "b", now) },
      total: S.ends ? S.total : 0, rest: S.ends ? Math.max(0, S.ends - now) : 0, hold: frozen(S, now), asks: S.asks, players: S.players.map(function (p) { return { id: p.id, name: p.name, av: p.av, team: p.team, cap: p.cap, on: p.on, key: p.key }; }) };
    return clone(v);
  }
  function view(S, id, now) {
    var p = by(S, id); if (!p) return null; var v = pub(S, now);
    v.me = { id: p.id, name: p.name, av: p.av, team: p.team, cap: p.cap, host: S.host === id, key: p.key, holds: holds(S, p), seen: p.seen === S.round && live(S), ask: S.asks[id] || "" };
    if (holds(S, p)) v.com = clone(S.com); if (S.host !== id) delete v.asks; else v.custom = S.custom.slice(); return v;
  }
  api.create = create; api.by = by; api.side = side; api.cap = cap; api.guessers = guessers; api.live = live; api.holds = holds; api.whyNot = whyNot; api.stall = stall; api.capOut = capOut; api.join = join; api.setOnline = setOnline; api.remove = remove;
  api.dealt = dealt; api.saw = saw; api.redeal = redeal; api.resolve = resolve; api.finSide = finSide; api.act = act; api.tvVerdict = tvVerdict; api.tick = tick; api.shift = shift; api.view = view; api.pub = pub; api.teamKey = teamKey; api.duoKeys = duoKeys; api.keyOk = keyOk; api.pick = pick; api.cleanCustom = cleanCustom; api.other = other; api.shuffle = shuffle; api.gone = gone;
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SHAFRA = api;
})(typeof window !== "undefined" ? window : this);
