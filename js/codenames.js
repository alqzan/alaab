/* «كود نيمز» — لعبة تلميحات بين فريقين على شاشة واحدة (التلفزيون).
 * القائد يشوف المفتاح السري ويعطي تلميح (كلمة + رقم)، والفريق يخمّن. القائد ممكن يكون لاعب أو «قائد تجسس آلي».
 * المفتاح ما ينكتب في الـDOM إلا بعد كشف البطاقة، أو داخل نافذة «خريطة القادة» المؤقتة. */
(function () {
  "use strict";
  if (window.SHAFRA_CFG && window.SHAFRA_CFG.on) return; // النسخة الجديدة شغالة (js/shafra-*.js)
  var LABEL = (window.SHAFRA_CFG || {}).label || "كود نيمز"; document.title = LABEL;
  var D = window.CN_DATA, ALL = D.ALL, CL = D.CLUSTERS;
  var app = document.getElementById("app");
  var KEYS = { set: "cn_set_v1", game: "cn_game_v1", used: "cn_used_v1" };
  try { localStorage.removeItem("cn_hist_v1"); } catch (e) {} /* (1.00) سجل الجولات انشال */
  var TEAM = {
    r: { id: "r", name: "الفريق الأحمر", ic: "🔴", c: "#ef4444" },
    b: { id: "b", name: "الفريق الأزرق", ic: "🔵", c: "#3b82f6" }
  };
  var LEVELS = { easy: "سهل", medium: "متوسط", hard: "صعب" };
  var MODES = { normal: "عادي", quick: "سريع", untimed: "بدون مؤقت", challenge: "تحدي" };
  var MODE_NOTE = { normal: "القواعد الأصلية بدون ضغط وقت", quick: "وقت محدد لكل دور", untimed: "نقاش مفتوح بدون عدّاد", challenge: "كلمات أصعب وروابط معقدة" };
  var INF = 99;

  /* ---------- أدوات ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ld(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function sv(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function other(t) { return t === "r" ? "b" : "r"; }
  /* حدود المعنى (6.5): «ال» لا تُنزع من الله/الآن، همزة أخيرة تُحذف من الطويل
     فقط (مساء=مسا، ماء≠ما)، وبدائل لهجية حتى «شاهي» ما يمر تلميحًا لـ«شاي» */
  var CN_ALIAS = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
    "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ" };
  function norm(s) {
    var origWords = String(s || "").replace(/[ً-ٰٟـ]/g, "").trim().split(/\s+/);
    s = String(s || "").replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/\s+/g, " ").trim().toLowerCase();
    if (!s) return s;
    return s.split(" ").map(function (w, ix) {
      if (w.length >= 4) w = w.replace(/ء/g, "");
      if (CN_ALIAS[w]) return CN_ALIAS[w];
      if (["الله", "الان", "التي", "الذي", "اللذين", "اللاتي", "اللواتي"].indexOf(w) >= 0) return w;
      /* ألبوم/ألماس: اللام من أصل الكلمة (همزة قطع قبل التطبيع)، مو «ال» تعريف */
      if (/^[وفبك]?[أإآ]ل/.test(origWords[ix] || "")) return w.replace(/^[وفبك](?=ال)/, "");
      return w.replace(/^ال(?=.{2})/, "");
    }).join(" ");
  }
  var timers = [];
  function later(fn, ms) { var id = setTimeout(function () { var i = timers.indexOf(id); if (i >= 0) timers.splice(i, 1); fn(); }, ms); timers.push(id); return id; }
  function clearLater() { timers.forEach(clearTimeout); timers = []; }

  /* ---------- الإعدادات ---------- */
  function defSettings() {
    var s = { names: { r: TEAM.r.name, b: TEAM.b.name }, n: 6, pl: [], asg: [], spy: { r: -1, b: -1 }, sm: { r: "player", b: "player" }, mode: "normal", level: "medium", cats: [], confirm: false, sure: false, sound: true, write: true, tClue: 45, tGuess: 90 };
    try {
      var W = window.MAJLIS_WHO && window.MAJLIS_WHO();
      if (W && W.kind === "players") { s.pl = W.names.slice(0, 12); s.n = Math.max(2, Math.min(12, W.names.length)); }
      else if (W && W.names && W.names.length >= 2) { s.names.r = W.names[0]; s.names.b = W.names[1]; }
    } catch (e) {}
    return s;
  }
  var st = Object.assign(defSettings(), ld(KEYS.set, {}));
  st.names = Object.assign({ r: TEAM.r.name, b: TEAM.b.name }, st.names || {});
  st.sm = Object.assign({ r: "player", b: "player" }, st.sm || {});
  st.spy = Object.assign({ r: -1, b: -1 }, st.spy || {});
  if (!Array.isArray(st.cats)) st.cats = [];
  if (!Array.isArray(st.pl)) st.pl = [];
  if (!Array.isArray(st.asg)) st.asg = [];
  (function sanitize() {
    var n = parseInt(st.n, 10); st.n = n >= 2 && n <= 12 ? n : 6;
    if (!MODES[st.mode]) st.mode = "normal";
    if (!LEVELS[st.level]) st.level = "medium";
    ["r", "b"].forEach(function (t) { if (st.sm[t] !== "player" && st.sm[t] !== "auto") st.sm[t] = "player"; if (typeof st.names[t] !== "string") st.names[t] = TEAM[t].name; st.names[t] = st.names[t].slice(0, 18); var q = parseInt(st.spy[t], 10); st.spy[t] = q >= 0 && q < 12 ? q : -1; });
    st.pl = st.pl.slice(0, 12).map(function (x) { return typeof x === "string" ? x.slice(0, 14) : ""; });
    st.asg = st.asg.slice(0, 12).map(function (x) { return x === "r" || x === "b" ? x : ""; });
    st.cats = []; // كل المجالات دايماً (اختيار المجالات انشال من الإعدادات)
    var tc = +st.tClue, tg = +st.tGuess; st.tClue = tc >= 10 && tc <= 300 ? tc : 45; st.tGuess = tg >= 10 && tg <= 600 ? tg : 90;
    st.sure = st.sure === true; st.confirm = false; st.sound = st.sound !== false; st.write = st.write !== false;
  })();
  function saveSet() { sv(KEYS.set, st); }
  function mini() { return st.n <= 3; }
  function plName(i) { return String(st.pl[i] || "").trim() || "لاعب " + (i + 1); }
  function asgOf(i) { if (mini()) return "r"; var a = st.asg[i]; return a === "r" || a === "b" ? a : (i % 2 ? "b" : "r"); }
  function members(t) { var o = []; for (var i = 0; i < st.n; i++) if (asgOf(i) === t) o.push(i); return o; }
  function spyIdx(t) { var m = members(t); if (!m.length) return -1; return m.indexOf(st.spy[t]) >= 0 ? st.spy[t] : m[0]; }
  function tname(t, cfg) { return ((cfg || {}).names || st.names)[t] || TEAM[t].name; }

  /* ---------- اللعبة (الحالة) ---------- */
  var S = ld(KEYS.game, null);
  function validGame(g) {
    try {
      if (!g || typeof g !== "object" || !Array.isArray(g.words) || g.words.length !== 25 || typeof g.key !== "string" || g.key.length !== 25 || /[^rbna]/.test(g.key)) return false;
      if (!g.words.every(function (x) { return Number.isInteger(x) && x >= 0 && x < ALL.length; }) || new Set(g.words).size !== 25) return false;
      if (!Array.isArray(g.rev) || g.rev.length !== 25 || !g.cfg || !g.cfg.names || !g.cfg.sm || !g.stats || !g.stats.r || !g.stats.b || !Array.isArray(g.log) || !Array.isArray(g.usedClues)) return false;
      if (g.turn !== "r" && g.turn !== "b") return false;
      if (["brief", "clue", "guess", "over"].indexOf(g.phase) < 0) return false;
      if (g.phase === "guess" && (!g.clue || typeof g.clue.w !== "string" || !g.log.length)) return false;
      if (g.phase === "over" && g.winner !== "r" && g.winner !== "b") return false;
      return true;
    } catch (e) { return false; }
  }
  if (!validGame(S)) S = null;
  var ui = "home";   // home | setup | settings | how | game
  var ov = null;     // warn | map | link
  var sel = {};      // بطاقات معلَّمة بانتظار التأكيد (أكثر من وحدة)
  var pendingToast = "", tick = null, mapTimer = null, mapLeft = 0, toast = "", aiBusy = false;

  /* ---------- الصوت (مولّد بالكود بدون ملفات) ---------- */
  var AC = null;
  function ctx() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === "suspended") { try { AC.resume(); } catch (e) {} } return AC; }
  function tone(f, d, type, vol, when) {
    if (!st.sound) return; var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return; vol = (vol || .15) * _g; var a = ctx(); if (!a) return;
    try {
      var o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + (when || 0);
      o.type = type || "sine"; o.frequency.setValueAtTime(f, t0); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || .15, t0 + .015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + d + .05);
    } catch (e) {}
  }
  var SFX = {
    sel: function () { tone(520, .06, "sine", .08); },
    heart: function () { tone(62, .16, "sine", .5); tone(58, .18, "sine", .32, .2); },
    ok: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, .16, "triangle", .17, i * .08); }); },
    neutral: function () { tone(240, .2, "sine", .22); tone(200, .22, "sine", .16, .12); },
    enemy: function () { tone(196, .22, "sawtooth", .12); tone(185, .34, "sawtooth", .12, .1); },
    kill: function () { [220, 165, 123, 92, 69].forEach(function (f, i) { tone(f, .34, "sawtooth", .18, i * .16); }); tone(50, 1, "sine", .5, .1); },
    turn: function () { tone(392, .12, "triangle", .12); tone(587, .16, "triangle", .12, .1); },
    win: function () { [523, 659, 784, 1046, 784, 1046, 1318].forEach(function (f, i) { tone(f, .22, "triangle", .2, i * .13); }); },
    tick: function () { tone(900, .05, "square", .05); },
    clue: function () { tone(660, .1, "sine", .14); tone(880, .14, "sine", .14, .09); }
  };

  /* ---------- اختيار الكلمات ---------- */
  var WEIGHTS = { easy: [1, 0, 0], medium: [.5, .35, .15], hard: [.12, .38, .5], challenge: [0, .3, .7] };
  function pickWords(level, cats) {
    var used = ld(KEYS.used, []); if (!Array.isArray(used)) used = [];
    var pool = ALL.filter(function (o) { return !cats.length || cats.indexOf(o.c) >= 0; });
    var fresh = pool.filter(function (o) { return used.indexOf(o.w) < 0; });
    if (fresh.length < 60) { used = []; fresh = pool; }
    var by = [[], [], []]; fresh.forEach(function (o) { by[o.l].push(o); });
    by = by.map(shuffle);
    var w = WEIGHTS[level] || WEIGHTS.medium, chosen = [], norms = [];
    function ok(o) {
      var n = norm(o.w); if (!n) return false;
      for (var i = 0; i < norms.length; i++) { var m = norms[i]; if (m === n || (n.length >= 4 && m.length >= 4 && (m.indexOf(n) >= 0 || n.indexOf(m) >= 0))) return false; }
      return true;
    }
    /* بذور قرب دلالي: نحو ٤ روابط من CLUSTERS (كلمتان/ثلاث من كل رابط) حتى توجد
     * تلميحات تربط أكثر من كلمة فعلًا، وباقي اللوحة بالأوزان المعتادة: لا كلها بعيدة
     * فلا يرتبط شيء، ولا كلها فئة وحدة فيصير التلميح اسم الفئة. الروابط الضخمة
     * (قوائم فئات) تُستبعد، ومستوى الأعضاء يطابق الصعوبة (سهل=٠، متوسط≤١، صعب/تحدي≥١) حتى لا تنكسر. */
    var byWord = {}; fresh.forEach(function (o) { byWord[o.w] = o; });
    var links = shuffle(CL.filter(function (c) { return c.m.length >= 3 && c.m.length <= 20; }));
    for (var ci = 0; ci < links.length && chosen.length < 10; ci++) {
      var members = shuffle(links[ci].m.map(function (w) { return byWord[w]; }).filter(function (o) {
        return o && (level === "easy" ? o.l === 0 : level === "medium" ? o.l <= 1 : o.l >= 1) && ok(o);
      }));
      if (members.length < 2) continue;
      members.slice(0, 2 + (Math.random() < .5 ? 1 : 0)).forEach(function (o) {
        if (chosen.length < 12 && ok(o)) { chosen.push(o); norms.push(norm(o.w)); }
      });
    }
    var guard = 0;
    while (chosen.length < 25 && guard++ < 600) {
      var r = Math.random(), lv = r < w[0] ? 0 : r < w[0] + w[1] ? 1 : 2, o = null;
      for (var k = 0; k < 3 && !o; k++) { var L = (lv + k) % 3; while (by[L].length && !o) { var c = by[L].pop(); if (ok(c)) o = c; } }
      if (!o) { for (var q = 0; q < 3 && !o; q++) while (by[q].length && !o) { var c2 = by[q].pop(); if (ok(c2)) o = c2; } }
      if (!o) break;
      chosen.push(o); norms.push(norm(o.w));
    }
    if (chosen.length < 25) { // آخر احتياط: من كل البنك
      shuffle(ALL).forEach(function (o) { if (chosen.length < 25 && chosen.indexOf(o) < 0 && ok(o)) { chosen.push(o); norms.push(norm(o.w)); } });
    }
    sv(KEYS.used, used.concat(chosen.map(function (o) { return o.w; })).slice(-400));
    return chosen.map(function (o) { return ALL.indexOf(o); }); // لا نثق بـD.IDX: ترتيبه قد يختلف عن ALL فيكسر اللوحة
  }
  function bw(i) { return ALL[S.words[i]].w; }

  /* ---------- قواعد التلميح ---------- */
  function clueError(raw) {
    var w = String(raw || "").trim();
    if (!w) return "اكتب التلميح (كلمة وحدة).";
    if (/\s/.test(w)) return "التلميح كلمة وحدة فقط — بدون شرح.";
    if (/[0-9٠-٩]/.test(w)) return "الأرقام تنحط في خانة العدد مو داخل التلميح.";
    if (w.length < 2) return "التلميح قصير مرة.";
    var nc = norm(w);
    for (var i = 0; i < 25; i++) {
      var toks = String(ALL[S.words[i]].w).split(/\s+/).map(norm).concat([norm(ALL[S.words[i]].w)]);
      for (var k = 0; k < toks.length; k++) {
        var nb = toks[k]; if (!nb) continue;
        if (nb === nc || (nb.length >= 3 && nc.length >= 3 && (nb.indexOf(nc) >= 0 || nc.indexOf(nb) >= 0))) return "التلميح مطابق (أو من نفس جذر) كلمة على اللوحة: «" + ALL[S.words[i]].w + "».";
      }
    }
    return "";
  }

  /* ---------- قائد التجسس الآلي ---------- */
  var CAP = { easy: 2, medium: 3, hard: 4, challenge: 5 };
  function autoClue(t, relax) {
    var lv = S.cfg.level, board = {}, i;
    for (i = 0; i < 25; i++) board[bw(i)] = i;
    var mine = [], tier = [[], [], [], []];
    for (i = 0; i < 25; i++) if (!S.rev[i] && S.key.charAt(i) === t) mine.push(i);
    var usedC = S.usedClues || [];
    CL.forEach(function (c) {
      var A = [], badN = 0, badE = 0, badA = 0;
      c.m.forEach(function (w) {
        var ix = board[w]; if (ix == null || S.rev[ix]) return;
        var kind = S.key.charAt(ix);
        if (kind === t) A.push(ix); else if (kind === "n") badN++; else if (kind === "a") badA++; else badE++;
      });
      if (!A.length || (!relax && usedC.indexOf(c.clue) >= 0) || clueError(c.clue)) return;
      var tr = badA ? 3 : badE ? 2 : badN ? 1 : 0;
      tier[tr].push({ clue: c.clue, A: A, cat: !!c.cat, members: c.m.filter(function (w) { return board[w] != null && !S.rev[board[w]]; }).map(function (w) { return board[w]; }) });
    });
    var pool = null; for (var ti = 0; ti < 4 && !pool; ti++) if (tier[ti].length) pool = tier[ti];
    if (!pool && !relax) return autoClue(t, true);
    if (!pool) {
      var f = mine[0], alts = ["لمحة", "رمز", "فكرة", "اسم", "شيء"].filter(function (c) { return !clueError(c); });
      return { clue: alts[0] || "كلمة", n: 1, int: f != null ? [f] : [], auto: true };
    }
    var cap = CAP[lv] || 3;
    pool.forEach(function (x) { x.s = Math.min(x.A.length, cap) - (x.cat ? .6 : 0) + Math.random() * .45; });
    pool.sort(function (a, b) { return b.s - a.s; });
    var top = pool.slice(0, Math.min(3, pool.length)), pick = Math.random() < .7 ? top[0] : top[Math.floor(Math.random() * top.length)];
    return { clue: pick.clue, n: Math.min(pick.A.length, cap), int: pick.A.slice(0, cap).concat(pick.members.filter(function (m) { return pick.A.indexOf(m) < 0; })), auto: true };
  }

  /* ---------- مجريات الجولة ---------- */
  function newStats() { return { found: 0, neutral: 0, gave: 0, turns: 0 }; }
  function newGame() {
    var level = st.mode === "challenge" ? "challenge" : st.level;
    var words = pickWords(level, st.cats), start = S && (S.start === "r" || S.start === "b") ? other(S.start) : Math.random() < .5 ? "r" : "b", key = [], i; // البادئ (٩ كلمات) يتبدل كل جولة، ما يثبت بالحظ
    for (i = 0; i < 9; i++) key.push(start);
    for (i = 0; i < 8; i++) key.push(other(start));
    for (i = 0; i < 7; i++) key.push("n");
    key.push("a");
    key = shuffle(key);
    var ai = mini(), sm = { r: st.sm.r, b: ai ? "auto" : st.sm.b };
    ["r", "b"].forEach(function (t) { if (sm[t] === "player" && !(ai && t === "b") && spyIdx(t) < 0) sm[t] = "auto"; });
    S = {
      v: 1, id: Date.now().toString(36), words: words, key: key.join(""), start: start, rev: [], turn: start, phase: "brief", clue: null, left: 0, made: 0,
      cfg: {
        names: { r: st.names.r, b: st.names.b }, sm: sm, ai: ai, mode: st.mode, level: level, confirm: false, sure: st.sure, write: st.write, tClue: +st.tClue || 45, tGuess: +st.tGuess || 90,
        spy: { r: sm.r === "player" ? plName(spyIdx("r")) : "", b: sm.b === "player" ? plName(spyIdx("b")) : "" }
      },
      stats: { r: newStats(), b: newStats() }, log: [], usedClues: [], winner: "", reason: "", t0: Date.now(), deadline: 0, last: -1
    };
    for (i = 0; i < 25; i++) S.rev.push(0);
    sel = {}; ov = null; toast = "";
    save();
    ui = "game";
    if (!humanSpy()) { beginTurn(start); return; }
    render();
  }
  function save() { if (S) sv(KEYS.game, S); }
  function left(t) { var n = 0; for (var i = 0; i < 25; i++) if (!S.rev[i] && S.key.charAt(i) === t) n++; return n; }
  function autoTeam(t) { return S.cfg.sm[t] === "auto" || (S.cfg.ai && t === "b"); }
  function humanSpy() { return !!S && (S.cfg.sm.r === "player" || (S.cfg.sm.b === "player" && !S.cfg.ai)); }

  function beginTurn(t) {
    clearLater(); aiBusy = false; sel = {}; toast = pendingToast; pendingToast = "";
    S.turn = t; S.phase = "clue"; S.clue = null; S.left = 0; S.made = 0; S.lock = false; clueW = ""; S.stats[t].turns++;
    S.deadline = timed() ? Date.now() + S.cfg.tClue * 1000 : 0;
    save(); banner(t); SFX.turn(); render();
    if (autoTeam(t)) later(function () { var c = autoClue(t); giveClue(c.clue, c.n, true, c.int); }, 1500);
  }
  function timed() { return S.cfg.mode === "quick"; }
  function giveClue(w, n, auto, intended) {
    var t = S.turn;
    S.clue = { w: w, n: n, auto: !!auto, int: intended || [] };
    S.left = n >= INF ? INF : n + 1; S.made = 0; S.phase = "guess";
    S.usedClues.push(w);
    S.log.push({ t: t, w: w, n: n, hits: 0, bad: "", auto: !!auto });
    S.deadline = timed() ? Date.now() + S.cfg.tGuess * 1000 : 0;
    save(); SFX.clue(); render();
    if (S.cfg.ai && t === "b") later(aiStep, 1600);
  }
  function endTurn() { if (S.phase === "over") return; beginTurn(other(S.turn)); }

  function reveal(i) {
    if (S.phase !== "guess" || S.rev[i]) return;
    var t = S.turn, kind = S.key.charAt(i), e = S.log[S.log.length - 1];
    if (S.lock) return;
    S.rev[i] = 1; S.last = i; S.made++; delete sel[i]; toast = "";
    if (S.left !== INF) S.left--;
    var win = "", end = false;
    if (kind === "a") { SFX.kill(); S.stats[t].killed = 1; e.bad = "assassin"; win = other(t); S.reason = "assassin"; }
    else if (kind === t) {
      S.stats[t].found++; e.hits++; SFX.ok();
      if (left(t) === 0) { win = t; S.reason = "all"; } else if (S.left <= 0) end = true;
    } else if (kind === "n") { S.stats[t].neutral++; e.bad = "neutral"; SFX.neutral(); end = true; }
    else {
      S.stats[t].gave++; e.bad = "enemy"; SFX.enemy(); end = true;
      if (left(kind) === 0) { win = kind; S.reason = "all"; }
    }
    if (end) { S.lock = true; sel = {}; }
    save();
    if (win) { finish(win); return; }
    render();
    if (end) later(endTurn, 1500);
  }
  function finish(win) {
    clearLater(); S.winner = win; S.phase = "over"; S.deadline = 0; S.tEnd = Date.now(); save();
    try {
      var f = { r: S.stats.r.found, b: S.stats.b.found }, lo = win === "r" ? "b" : "r"; if (f[win] <= f[lo]) { f[win] = 1; f[lo] = 0; } // فاز لأن الثاني كشف السوداء وهو متقدّم: الترتيب للفايز، مو لعدد الكلمات
      if (window.MAJLIS_HONOR) window.MAJLIS_HONOR.record({ game: "cn", uid: "cn" + S.id, winner: tname2(win), allowZero: true, standings: [{ name: tname2("r"), score: f.r }, { name: tname2("b"), score: f.b }] });
    } catch (e) {}
    SFX.win(); render(); confetti(win);
  }
  function tname2(t) { return tname(t, S && S.cfg); }

  /* ---------- الحاسب (يلعب الفريق الأزرق في الوضع المصغر) ---------- */
  var ACC = { easy: .62, medium: .78, hard: .9, challenge: .9 };
  function aiStep() {
    if (!S || S.phase !== "guess" || !(S.cfg.ai && S.turn === "b")) return;
    if (S.lock || S.left <= 0) { aiBusy = false; later(endTurn, 300); return; }
    aiBusy = true;
    var intended = (S.clue.int || []).filter(function (i) { return !S.rev[i] && S.key.charAt(i) === "b"; });
    var any = []; for (var i = 0; i < 25; i++) if (!S.rev[i]) any.push(i);
    if (S.made >= 1 && !intended.length) { aiBusy = false; later(endTurn, 700); return; }
    var pick;
    if (intended.length && Math.random() < (ACC[S.cfg.level] || .78)) pick = intended[0]; else pick = any[Math.floor(Math.random() * any.length)];
    reveal(pick);
    if (S.phase === "guess" && S.turn === "b") later(aiStep, 1500); else aiBusy = false;
  }

  /* ---------- المؤقت ---------- */
  function startTick() {
    if (tick) clearInterval(tick);
    tick = setInterval(function () {
      if (ui !== "game" || !S || !S.deadline || S.phase === "over") return;
      if (ov) { S.deadline += 250; return; } // المؤقت يتجمّد أثناء أي نافذة (خريطة، QR، خروج)
      var rem = Math.max(0, Math.ceil((S.deadline - Date.now()) / 1000)), tot = S.phase === "clue" ? S.cfg.tClue : S.cfg.tGuess;
      var el = document.getElementById("cn-t"), bar = document.getElementById("cn-tb");
      if (el) el.textContent = rem + " ث";
      if (bar) bar.style.width = Math.max(0, 100 * (S.deadline - Date.now()) / (tot * 1000)) + "%";
      if (el) el.classList.toggle("hot", rem <= 10);
      if (rem <= 10 && rem > 0 && !(ov === "map")) SFX.tick();
      if (rem <= 0 && !aiBusy && !(S.cfg.ai && S.turn === "b") && !autoTeam(S.turn)) { S.deadline = 0; if (S.phase === "clue" || S.phase === "guess") { pendingToast = S.phase === "clue" ? "⏰ انتهى وقت التلميح! الدور للفريق الثاني" : "⏰ انتهى وقت التخمين! الدور للفريق الثاني"; endTurn(); } }
    }, 250);
  }

  /* ---------- شاشة القادة الثانية (رابط + QR) ---------- */
  function spyCode() {
    var s = D.VER + S.start + S.key;
    for (var i = 0; i < 25; i++) { var x = S.words[i].toString(36); s += (x.length < 2 ? "0" : "") + x; }
    return s;
  }
  function decodeSpy(code) {
    if (!code || code.charAt(0) !== D.VER || code.length !== 77) return null;
    var start = code.charAt(1), key = code.slice(2, 27), words = [];
    if ((start !== "r" && start !== "b") || /[^rbna]/.test(key)) return null;
    var cnt = { r: 0, b: 0, n: 0, a: 0 }; key.split("").forEach(function (c) { cnt[c]++; });
    if (!(cnt[start] === 9 && cnt[other(start)] === 8 && cnt.n === 7 && cnt.a === 1)) return null;
    for (var i = 0; i < 25; i++) { var part = code.slice(27 + i * 2, 29 + i * 2); if (!/^[0-9a-z]{2}$/.test(part)) return null; var ix = parseInt(part, 36); if (!(ix >= 0 && ix < ALL.length) || words.indexOf(ix) >= 0) return null; words.push(ix); }
    return { start: start, key: key, words: words };
  }
  function qrSvg(text) { try { var q = window.qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }); } catch (e) { return ""; } }

  /* ---------- العرض ---------- */
  function banner(t) {
    var b = document.createElement("div"); b.className = "cn-banner " + t; b.setAttribute("role", "status");
    b.innerHTML = "<span>" + TEAM[t].ic + " دور " + esc(tname2(t)) + "</span>"; document.body.appendChild(b);
    setTimeout(function () { b.remove(); }, 1500);
  }
  function confetti(win) {
    var em = ["🎉", "🎊", "✨", "🏆", "⭐", TEAM[win].ic];
    for (var i = 0; i < 36; i++) {
      var s = document.createElement("span"); s.className = "cn-conf"; s.textContent = em[i % em.length];
      s.style.cssText = "left:" + Math.random() * 100 + "vw;animation-delay:" + Math.random() * .9 + "s;font-size:" + (18 + Math.random() * 26) + "px";
      document.body.appendChild(s); (function (x) { setTimeout(function () { x.remove(); }, 4200); })(s);
    }
  }
  function chips(list, cur, a, extra) {
    return '<div class="chips">' + list.map(function (v) { return '<button class="chip" data-a="' + a + '" data-v="' + v[0] + '" aria-pressed="' + (String(cur) === String(v[0])) + '">' + v[1] + "</button>"; }).join("") + "</div>";
  }

  function vHome() {
    var resume = S && S.phase !== "over";
    // «بيت اللعبة» الموحّد (نسخة 0.96 — MAJLIS_HOME في majlis.js)
    return '<section class="screen home mj-home" data-mjhome="cn"><div class="emoji-row mj-emb" aria-hidden="true"><span>🕵️</span><span>🔑</span><span>🎯</span></div>' +
      '<h1 class="logo mj-title">' + LABEL + '<small>رمّزوا التلميح… خمّنوا الكلمات… وانتبهوا من القاتل 💀</small></h1>' +
      MAJLIS_HOME.acts({ key: "cn", wrap: "stack", resume: resume ? { a: 'data-a="resume"', t: "كمّل الجولة" } : null,
        start: { a: 'data-a="start"' }, more: (/[?&]cn=solo/.test(location.search) ? [{ a: 'data-a="phones"', t: "📱 بالجوالات" }] : []).concat([{ a: 'data-a="settings"', t: "⚙️ الإعدادات" }]) }) + "</section>";
  }

  function vSetup() {
    var n = st.n, ai = mini(), pl = "", i;
    for (i = 0; i < n; i++) {
      var tm = asgOf(i);
      pl += '<div class="cn-pl"><button class="cn-dot ' + tm + '" ' + (ai ? "disabled " : "") + 'data-a="pl-team" data-v="' + i + '" aria-label="تبديل فريق ' + esc(plName(i)) + '" title="تبديل الفريق">' + TEAM[tm].ic + '</button><input data-pn="' + i + '" maxlength="14" value="' + esc(st.pl[i] || "") + '" placeholder="لاعب ' + (i + 1) + '" aria-label="اسم اللاعب ' + (i + 1) + '"></div>';
    }
    var teams = "";
    ["r", "b"].forEach(function (t) {
      var m = members(t), isAi = ai && t === "b", sp = spyIdx(t), mode = isAi ? "auto" : st.sm[t];
      teams += '<div class="cn-tm ' + t + '"><div class="tbar"></div><span class="lbl">' + TEAM[t].ic + " " + (isAi ? "الحاسب 🤖 يلعب هذا الفريق" : "اسم الفريق") + '</span>' +
        '<input data-tn="' + t + '" maxlength="18" value="' + esc(st.names[t]) + '" aria-label="اسم ' + TEAM[t].name + '">' +
        (isAi ? '<p class="note">قائد آلي ولاعبون آليون: يعطي تلميحات ويخمّن بنفسه.</p>' :
          '<span class="lbl">قائد التجسس</span><div class="chips"><button class="chip" data-a="sm" data-t="' + t + '" data-v="player" aria-pressed="' + (mode === "player") + '"' + (m.length ? "" : " disabled") + '>🧑 لاعب</button><button class="chip" data-a="sm" data-t="' + t + '" data-v="auto" aria-pressed="' + (mode === "auto") + '">🤖 آلي</button></div>' +
          (mode === "player" ? '<div class="chips">' + m.map(function (x) { return '<button class="chip" data-a="spy" data-t="' + t + '" data-v="' + x + '" aria-pressed="' + (x === sp) + '">' + esc(plName(x)) + "</button>"; }).join("") + "</div>" : '<p class="note">النظام يعطي التلميحات من الكلمات السرية — ما تحتاجون قائد.</p>') +
          '<p class="note mem">' + (m.length ? "اللاعبين: " + m.map(plName).map(esc).join("، ") : "ما فيه لاعبين بعد") + "</p>") + "</div>";
    });
    // تبويبات فوق (نسخة 0.89 — MAJLIS_TABS): كل تبويب يركب بالشاشة بدون نزول
    var TB = MAJLIS_TABS, bar = TB.bar("cn", [["players", "<i>🙋</i> اللاعبون (" + n + ")"], ["teams", "<i>🟥🟦</i> الفريقان"], ["style", "<i>🎮</i> الأسلوب"]]);
    return '<section class="screen ts"><div class="head"><h2>إعداد الجولة</h2></div>' + bar +
      '<div class="setup tabbed"><div ' + TB.pane("cn", "players", "col") + '><div class="panel field"><span class="sec-t">اللاعبون (' + n + ')</span><span class="lbl">عدد اللاعبين</span>' +
      '<div class="chips">' + [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (k) { return '<button class="chip" data-a="n" data-v="' + k + '" aria-pressed="' + (n === k) + '">' + k + "</button>"; }).join("") + "</div>" +
      (ai ? '<p class="note">لاعبين إلى ٣: وضع مصغّر — أنتم فريق واحد والحاسب يلعب الفريق المنافس.</p>' : '<div class="chips"><button class="chip" data-a="shuf">🎲 وزّعوا الفرق عشوائياً</button></div><p class="note">اضغط الدائرة جنب الاسم لتبديل فريق اللاعب.</p>') +
      '<div class="cn-pls">' + pl + "</div></div></div>" +
      '<div ' + TB.pane("cn", "teams", "col") + '><div class="panel field"><span class="sec-t">الفريقان</span><div class="tcards">' + teams + "</div></div></div>" +
      '<div ' + TB.pane("cn", "style", "col") + '><div class="panel field"><span class="sec-t">أسلوب اللعب</span><span class="lbl">وضع اللعب</span>' + chips(Object.keys(MODES).map(function (k) { return [k, MODES[k]]; }), st.mode, "mode") + '<p class="note">' + (MODE_NOTE[st.mode] || "") + '</p>' +
      '<span class="lbl">مستوى الكلمات' + (st.mode === "challenge" ? " (التحدي يفرض الصعب)" : "") + '</span>' + chips([["easy", "سهل"], ["medium", "متوسط"], ["hard", "صعب"]], st.mode === "challenge" ? "hard" : st.level, "level") +
      '</div></div></div>' +
      '<div class="setup-foot"><button class="btn go huge" data-a="go">ابدأ الجولة ▶</button><span class="summary">' + esc(st.names.r) + " ضد " + esc(st.names.b) + " · " + MODES[st.mode] + " · " + (st.mode === "challenge" ? "صعب" : LEVELS[st.level]) + "</span></div>" +
      '<p class="f-err" id="cn-err" role="alert"></p></section>';
  }

  function vSettings() {
    var tg = function (a, title, note, on) { return '<button class="toggle" data-a="' + a + '" aria-pressed="' + on + '"><i>' + (on ? "✓" : "") + "</i><span><b>" + title + "</b><small>" + note + "</small></span></button>"; };
    var TB = MAJLIS_TABS, bar = TB.bar("cnset", [["ctl", "<i>🎛</i> التحكم"], ["time", "<i>⏱</i> الوقت"]]); // تبويبات فوق (نسخة 0.89)
    return '<section class="screen ts"><div class="head"><h2>إعدادات اللعبة</h2></div>' + bar + '<div class="setup tabbed">' +
      '<div ' + TB.pane("cnset", "ctl", "col") + '><div class="panel field"><span class="sec-t">التحكم</span><div class="toggles">' +
      tg("t-sure", "ضغطة قبل التأكيد", "الضغطة الأولى تعلّم الكلمة (وتقدرون تعلّمون عدة كلمات) والثانية تكشفها (اختياري — الافتراضي ضغطة وحدة تكشف اللون)", st.sure) +
      tg("t-write", "كتابة التلميح", "القائد يكتب التلميح والنظام يرفض المطابق لكلمات اللوحة. لو مطفية: القائد يقول التلميح بصوته ويختار العدد بس", st.write) +
      tg("t-sound", "المؤثرات الصوتية", "أصوات الإجابة الصح والخطأ والقاتل والفوز", st.sound) + "</div></div></div>" +
      '<div ' + TB.pane("cnset", "time", "col") + '><div class="panel field"><span class="sec-t">الوقت (في الوضع السريع)</span><span class="lbl">وقت التلميح (في الوضع السريع)</span>' + chips([[20, "20 ث"], [30, "30 ث"], [45, "45 ث"], [60, "60 ث"]], st.tClue, "tclue") +
      '<span class="lbl">وقت التخمين</span>' + chips([[45, "45 ث"], [60, "60 ث"], [90, "90 ث"], [120, "120 ث"]], st.tGuess, "tguess") +
      '<p class="note">الأوضاع الثانية (عادي، بدون مؤقت، تحدي) ما فيها عدّاد.</p></div></div></div></section>';
  }

  /* «طريقة اللعب» المصوّرة (نسخة 0.92 — MAJLIS_HOWTO في majlis.js) */
  MAJLIS_HOWTO.add("cn", {
    name: LABEL, icon: "🕵️", color: "#1f3b57", btn: "كيف نفك الشفرة؟", peek: ["🕵️", "🔑", "💀"], start: '.home [data-a="start"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h;
      return [
        { t: "فريقين وقائدين 🕵️", p: "🟥 الأحمر ضد 🟦 الأزرق. لكل فريق <b>قائد تجسس</b> هو الوحيد اللي يشوف <b>خريطة القادة</b> — يعني مين كلمات فريقه.",
          tip: "ما عندكم قائد؟ القائد الآلي 🤖 يعطي التلميحات بنفسه.",
          art: h.r(h.ph(h.g(4, [["", "rd"], ["", "w"], ["", "bl"], ["", "rd"], ["", "bl"], ["", "k"], ["", "w"], ["", "rd"], ["", "w"], ["", "bl"], ["", "rd"], ["", "bl"]], "mini") + "<small>خريطة القادة 🤫</small>", "pop", 0) + h.e("🕵️", "xl in", 1), "nw wide") },
        { t: "التلميح: كلمة + رقم", p: "القائد يعطي <b>كلمة وحدة</b> و<b>رقم</b> = كم كلمة على اللوحة مرتبطة فيها. مثال: <b>«بحر 2»</b>.",
          tip: "ممنوع التلميح بكلمة من اللوحة أو من جذرها، وممنوع الشرح بعده 🤐.",
          art: h.v(h.c("بحر · 2", "a big pop", 0) + h.r(h.c("🐟 سمك", "", 1) + h.c("🌊 موج", "", 1.3) + h.c("🏜️ رمل", "", 1.6) + h.c("🚗 سيارة", "", 1.9))) },
        { t: "خمّنوا وافتحوا البطاقات 👆", p: "الفريق يتناقش ويضغط البطاقات: يحق له تخمينات <b>بعدد الرقم + تخمين إضافي</b>.",
          art: h.r(h.c("🐟 سمك", "rd fl", 0.5) + h.c("🌊 موج", "rd fl", 1.3) + h.c("🏜️ رمل", "w fl", 2.1), "nw") },
        { t: "انتبهوا للألوان! 💀", p: "كلمتكم ✅ كمّلوا · محايدة ⬜ ينتهي الدور · كلمة المنافس ❌ تنحسب له · <b>القاتل 💀 تخسرون فوراً!</b>",
          art: h.r(h.c("✅<small>كلمتكم</small>", "rd", 0) + h.c("⬜<small>محايدة</small>", "w", 0.5) + h.c("❌<small>للمنافس</small>", "bl", 1) + h.c("💀<small>القاتل</small>", "k sh", 1.5), "nw") },
        { t: "الفوز 🏆", p: "أول فريق يكشف <b>كل كلماته السرية</b> يفوز: 9 كلمات للي يبدأ و8 للثاني.",
          tip: "القائد يقدر يشوف الخريطة على جواله (رابط/QR) بدل ما تطلع على التلفزيون.",
          art: h.r(h.v(h.x("9", "big", 0) + h.p("اللي يبدأ", "", 0)) + h.x("ضد", "big", 0.6) + h.v(h.x("8", "big", 1) + h.p("الفريق الثاني", "", 1)) + h.e("🏆", "xl pop", 2), "nw wide") }
      ];
    }
  });


  function cardHTML(i, over) {
    var w = bw(i), rev = S.rev[i], k = S.key.charAt(i), cls = "cn-card";
    if (rev) cls += " rev " + k + (S.last === i ? " just" : "");
    else if (over) cls += " ghost " + k;
    if (sel[i]) cls += " sel";
    var face = rev || over ? (k === "a" ? '<i class="sk">💀</i>' : "") : "";
    return '<button class="' + cls + '" data-a="pick" data-v="' + i + '" ' + (rev || S.phase !== "guess" || over ? 'aria-disabled="true"' : "") + ' aria-label="' + esc(w) + (rev ? " — " + ({ r: "الأحمر", b: "الأزرق", n: "محايدة", a: "القاتل" }[k]) : "") + '">' + face + "<span>" + esc(w) + "</span></button>";
  }
  function teamPanel(t) {
    var c = S.cfg, active = S.turn === t && S.phase !== "over", sp = c.sm[t] === "player" ? c.spy[t] : "", auto = autoTeam(t);
    return '<div class="cn-team ' + t + (active ? " on" : "") + '"><span class="cn-tn">' + TEAM[t].ic + " " + esc(tname2(t)) + '</span><b class="cn-left" aria-label="المتبقي">' + left(t) + '</b><small>' + (c.ai && t === "b" ? "الحاسب 🤖" : auto ? "قائد آلي 🤖" : sp ? "🕵️ " + esc(sp) : "") + "</small>" + histChips(t, 6) + "</div>";
  }
  /* سجل التلميحات: كل تلميح مع نتيجته (✓ كلمات صح · ⬜ محايدة · ❌ للخصم · 💀 القاتل) */
  var BADI = { neutral: "⬜", enemy: "❌", assassin: "💀" };
  function clueChip(e) { return '<span class="cn-hc ' + e.t + (e.bad ? " bad" : "") + '"><b>' + esc(e.w) + "</b> " + (e.n >= INF ? "∞" : e.n) + (e.hits ? ' <em>✓' + e.hits + "</em>" : "") + (e.bad ? " " + (BADI[e.bad] || "") : "") + "</span>"; }
  function histChips(t, max) {
    var rows = S.log.filter(function (e) { return e.t === t; });
    if (!rows.length) return "";
    var shown = rows.slice(-max);
    return '<div class="cn-hist" aria-label="تلميحات سابقة">' + (rows.length > shown.length ? '<span class="cn-hm">…</span>' : "") + shown.map(clueChip).join("") + "</div>";
  }
  function logView() {
    var col = function (t) { var rows = S.log.filter(function (e) { return e.t === t; }); return '<div class="cn-lcol ' + t + '"><h3>' + TEAM[t].ic + " " + esc(tname2(t)) + "</h3>" + (rows.length ? rows.map(function (e, i) { return '<div class="cn-lrow">' + (i + 1) + ". " + clueChip(e) + "</div>"; }).join("") : '<p class="note">ما فيه تلميحات بعد</p>') + "</div>"; };
    return '<div class="cn-lcols">' + col("r") + col("b") + "</div>";
  }
  function midPanel() {
    var t = S.turn, over = S.phase === "over", clue = S.clue, h;
    if (S.phase === "brief") h = '<div class="cn-turn">⏳ تجهيز الجولة</div><div class="cn-clue dim">قادة التجسس يطّلعون على الخريطة</div>';
    else if (over) h = '<div class="cn-turn">🏁 انتهت الجولة</div>';
    else if (S.phase === "clue") h = '<div class="cn-turn ' + t + '">دور ' + esc(tname2(t)) + '</div><div class="cn-clue dim">' + (autoTeam(t) ? "🤖 القائد الآلي يفكر في تلميح…" : "القائد يعطي التلميح…") + "</div>";
    else h = '<div class="cn-turn ' + t + '">دور ' + esc(tname2(t)) + '</div><div class="cn-clue ' + t + '"><b>' + esc(clue.w) + '</b><i>' + (clue.n >= INF ? "∞" : clue.n) + '</i></div><div class="cn-sub">تخمينات متبقية: <b>' + (S.left >= INF ? "∞" : S.left) + "</b> · ممنوع الشرح 🤐</div>";
    if (S.deadline && !over) h += '<div class="cn-tm-row"><span id="cn-t" class="cn-tt">' + Math.max(0, Math.ceil((S.deadline - Date.now()) / 1000)) + ' ث</span><div class="cn-tbar"><i id="cn-tb" style="width:100%"></i></div></div>';
    return '<div class="cn-mid">' + h + "</div>";
  }
  function vGame() {
    var over = S.phase === "over", cards = "", i;
    for (i = 0; i < 25; i++) cards += cardHTML(i, over);
    var foot;
    if (S.phase === "brief") {
      foot = '<div class="cn-brief"><p>🕵️ <b>قادة التجسس</b>: اطّلعوا على الخريطة قبل ما نبدأ، وتأكدوا إن البقية ما يشوفون الشاشة.</p><div class="row"><button class="btn gold big" data-a="map">🕵️ عرض خريطة القادة</button><button class="btn go big" data-a="brief-go">ابدأوا الجولة ▶ (يبدأ ' + esc(tname2(S.start)) + ")</button></div></div>";
    } else if (over) {
      foot = vOver();
    } else if (S.phase === "clue" && !autoTeam(S.turn)) {
      var nums = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button class="chip" data-a="cn" data-v="' + n + '" aria-pressed="' + (clueN === n) + '">' + n + "</button>"; }).join("") + '<button class="chip" data-a="cn" data-v="99" aria-pressed="' + (clueN === 99) + '" title="بلا حد">∞</button>';
      foot = '<form class="cn-clueform" data-form="clue"><b>🕵️ ' + esc(S.cfg.spy[S.turn] || "القائد") + ":</b>" + (S.cfg.write ? '<input id="cn-in" maxlength="20" autocomplete="off" placeholder="كلمة وحدة…" aria-label="التلميح" value="' + esc(clueW) + '">' : '<span class="note">قل التلميح بصوتك واختر العدد</span>') + '<div class="chips">' + nums + '</div><button class="btn go" type="submit">أعطِ التلميح ✔</button></form><p class="f-err" id="cn-err" role="alert"></p>';
    } else {
      var canEnd = S.phase === "guess" && !S.lock && S.made >= 1 && !(S.cfg.ai && S.turn === "b");
      foot = '<div class="cn-ctl">' + (S.phase === "guess" && !(S.cfg.ai && S.turn === "b") ? '<button class="btn gold" data-a="end" ' + (canEnd ? "" : "disabled") + ">⏭ إنهاء الدور</button>" : "") + '<span class="cn-toast" role="status">' + esc(toast) + "</span></div>";
    }
    if (S.phase === "guess" && S.lock) foot = '<span class="cn-toast lock" role="status">🔒 انتهى دورهم — الاختيار مقفل والدور ينتقل للفريق الثاني</span>' + foot;
    if (S.phase === "clue" && toast) foot = '<span class="cn-toast" role="status">' + esc(toast) + "</span>" + foot;
    // الخريطة وشاشة القادة بس لو فيه قائد بشري: مع القائد الآلي (أو ضد الحاسب) زرّها يكشف الحل للاعبين أنفسهم
    var spyTools = humanSpy() ? '<button class="btn sm" data-a="map" aria-label="خريطة القادة">🕵️<span class="tx"> خريطة القادة</span></button>' : "";
    var tools = '<div class="cn-tools">' + spyTools + '<button class="btn sm" data-a="log" aria-label="سجل التلميحات">📜<span class="tx"> سجل التلميحات</span></button>' + (humanSpy() ? '<button class="btn sm" data-a="link" aria-label="شاشة القادة">📱<span class="tx"> شاشة القادة</span></button>' : "") + '<button class="btn sm" data-a="mute" aria-label="الصوت" aria-pressed="' + st.sound + '">' + (st.sound ? "🔊" : "🔇") + '</button></div>';
    return '<section class="screen cn-game" data-free-scroll data-phase="' + S.phase + '">' + '<div class="cn-top">' + teamPanel("r") + midPanel() + teamPanel("b") + '</div>' +
      '<div class="cn-board' + (S.phase === "guess" && !S.lock ? " live" : "") + (S.lock ? " locked" : "") + '" role="grid" aria-label="لوحة الكلمات">' + cards + "</div>" + (over ? "" : tools) + '<div class="cn-foot">' + foot + "</div>" + vOverlay() + "</section>";
  }
  var clueN = 1, clueW = "";

  function vOver() {
    var w = S.winner, L = other(w), st1 = S.stats, why = S.reason === "assassin" ? tname2(L) + " لمسوا بطاقة القاتل 💀" : tname2(w) + " كشفوا كل كلماتهم";
    var best = null; S.log.forEach(function (e) { if (!best || e.hits > best.hits) best = e; });
    var row = function (t) { var s = st1[t]; return '<div class="cn-srow ' + t + '"><b>' + TEAM[t].ic + " " + esc(tname2(t)) + "</b><span>✅ " + s.found + " كلمة</span><span>⬜ " + s.neutral + " محايدة</span><span>❌ " + s.gave + " للمنافس</span><span>🎙 " + s.turns + " دور</span></div>"; };
    var dur = Math.round(((S.tEnd || Date.now()) - S.t0) / 1000);
    return '<div class="cn-over ' + w + '"><div class="cn-trophy">🏆</div><h2>' + esc(tname2(w)) + ' فاز!</h2><p>' + esc(why) + '</p><div class="cn-stats">' + row("r") + row("b") + "</div>" +
      '<p class="note">' + (best && best.hits ? "أقوى تلميح: «" + esc(best.w) + "» (" + esc(tname2(best.t)) + ") — " + best.hits + " كلمات · " : "") + S.log.length + " تلميح · " + Math.floor(dur / 60) + " د " + (dur % 60) + " ث</p>" +
      '<div class="row"><button class="btn go big" data-a="again">جولة جديدة بكلمات مختلفة 🔁</button><button class="btn big" data-a="setup2">الإعداد</button><button class="btn big" data-a="home">القائمة</button></div></div>';
  }

  function keyMap() {
    var cells = "";
    for (var i = 0; i < 25; i++) { var k = S.key.charAt(i); cells += '<div class="cn-km ' + k + (S.rev[i] ? " done" : "") + '"><span>' + esc(bw(i)) + "</span>" + (k === "a" ? "<i>💀</i>" : "") + "</div>"; }
    return '<div class="cn-kmap">' + cells + "</div>";
  }
  function vOverlay() {
    if (!ov) return "";
    if (ov === "warn") return '<div class="cn-ov" data-free-scroll role="dialog" aria-label="تنبيه سري"><div class="cn-box warn"><div class="cn-big">🔒</div><h2>معلومات سرية!</h2><p>ستظهر خريطة البطاقات. <b>تأكدوا إن اللاعبين العاديين ما يشوفون الشاشة</b> — يطّلع عليها قادة الفريقين فقط، وتختفي تلقائياً.</p><div class="row"><button class="btn go big" data-a="map-show">أنا قائد، اعرض الخريطة 👁</button><button class="btn big" data-a="ov-close">إلغاء</button></div></div></div>';
    if (ov === "map") return '<div class="cn-ov secret" data-free-scroll role="dialog" aria-label="خريطة القادة"><div class="cn-box wide"><div class="cn-mhead"><h2>🤫 خريطة القادة — سرّي</h2><span class="cn-cd">تختفي بعد <b id="cn-cd">' + mapLeft + "</b> ث</span></div>" + keyMap() + '<p class="cn-leg"><span class="r">🔴 ' + esc(tname2("r")) + '</span><span class="b">🔵 ' + esc(tname2("b")) + '</span><span class="n">⬜ محايد</span><span class="a">💀 القاتل</span></p><div class="row"><button class="btn bad big" data-a="map-hide">إخفاء الآن</button></div></div></div>';
    if (ov === "log") return '<div class="cn-ov" data-free-scroll role="dialog" aria-label="سجل التلميحات"><div class="cn-box wide"><h2>📜 سجل التلميحات</h2>' + logView() + '<p class="cn-leg"><span>✓ كلمات صح</span><span>⬜ محايدة</span><span>❌ للخصم</span><span>💀 القاتل</span></p><div class="row"><button class="btn go big" data-a="ov-close">تم</button></div></div></div>';
    if (ov === "link") {
      var L = window.CN_LINK && CN_LINK.open(S.id, spyCode(), function () { if (ov === "link") render(); }); // الباركود بدون مفتاح: الجوال يطلب والشاشة توافق
      var body = !L ? '<p class="f-err">المتصفح هذا ما يدعم الربط. استخدموا «خريطة القادة» على الشاشة.</p>' : L.n >= 2 ? '<p><b>✔ جوالين القادة مربوطين.</b></p>' :
        (L.k ? '<div class="cn-qr" aria-label="رمز QR">' + qrSvg(CN_LINK.url(L)) + "</div>" : '<p class="note">نجهز الباركود…</p>') + L.ask.map(function (a) { return '<div class="row cn-ask"><b>جوال رقمه ' + a.no + ' يطلب الخريطة. هو القائد؟</b><button class="btn go" data-a="cap-ok" data-v="' + a.pid + '">إيه، أرسلها</button><button class="btn" data-a="cap-no" data-v="' + a.pid + '">لا</button></div>'; }).join("") + (L.n ? '<p class="note">✔ جوال واحد مربوط، وباقي الثاني</p>' : "");
      return '<div class="cn-ov" data-free-scroll role="dialog" aria-label="شاشة القادة"><div class="cn-box"><h2>📱 خريطة القائد على جواله</h2><p>القائد يصوّر الباركود، ويطلع له رقم بجواله. وافقوا على رقمه هنا وتوصله الخريطة. لكل جولة ربط جديد.</p>' + body + '<div class="row"><button class="btn" data-a="ov-close">تم</button></div></div></div>';
    }
    return "";
  }

  /* ---------- جهاز القائد (رابط) ---------- */
  function vSpyDevice(dec) {
    var cells = "";
    for (var i = 0; i < 25; i++) { var k = dec.key.charAt(i); cells += '<div class="cn-km ' + k + '"><span>' + esc(ALL[dec.words[i]].w) + "</span>" + (k === "a" ? "<i>💀</i>" : "") + "</div>"; }
    return '<section class="screen cn-spydev"><div class="head"><h2>🕵️ خريطة القائد</h2></div><div class="panel"><p class="note">سرّي: لا تعرضها لأحد. يبدأ الفريق <b>' + (dec.start === "r" ? "🔴 الأحمر" : "🔵 الأزرق") + '</b> (٩ كلمات).</p><button class="btn go big" data-a="spy-toggle" id="cn-spybtn">👁 اضغط لإظهار الخريطة</button><div id="cn-spymap" hidden><div class="cn-kmap">' + cells + '</div><p class="cn-leg"><span class="r">🔴 الأحمر</span><span class="b">🔵 الأزرق</span><span class="n">⬜ محايد</span><span class="a">💀 القاتل</span></p></div></div></section>';
  }

  /* ---------- الرسم والأحداث ---------- */
  function render() {
    var html = ui === "home" ? vHome() : ui === "setup" ? vSetup() : ui === "settings" ? vSettings() : ui === "game" && S ? vGame() : vHome();
    var focusSel = null, a = document.activeElement;
    if (a && a.getAttribute) { var da = a.getAttribute("data-a"), dv = a.getAttribute("data-v"); if (da) focusSel = '[data-a="' + da + '"]' + (dv != null ? '[data-v="' + dv + '"]' : ""); else if (a.id) focusSel = "#" + a.id; }
    app.innerHTML = html;
    [].forEach.call(app.querySelectorAll("button:not([type])"), function (x) { x.type = "button"; });
    if (focusSel) { try { var el = app.querySelector(focusSel); if (el && ov == null) el.focus({ preventScroll: true }); } catch (e) {} }
    if (ui === "game" && S && S.phase === "clue" && !autoTeam(S.turn) && S.cfg.write) { var inp = document.getElementById("cn-in"); if (inp && document.activeElement !== inp && !ov) inp.focus({ preventScroll: true }); }
    if (ov === "map") { var b = app.querySelector('[data-a="map-hide"]'); if (b) b.focus(); }
    else if (ov) { var f = app.querySelector(".cn-ov button"); if (f) f.focus(); }
  }
  function openMap() {
    ov = "map"; mapLeft = 25; render(); clearInterval(mapTimer);
    mapTimer = setInterval(function () { mapLeft--; var c = document.getElementById("cn-cd"); if (c) c.textContent = mapLeft; if (mapLeft <= 0) closeOv(); }, 1000);
  }
  function closeOv() { clearInterval(mapTimer); mapTimer = null; ov = null; render(); }

  app.addEventListener("input", function (e) {
    var t = e.target;
    if (t.hasAttribute("data-pn")) { st.pl[+t.getAttribute("data-pn")] = t.value; saveSet(); }
    else if (t.hasAttribute("data-tn")) { st.names[t.getAttribute("data-tn")] = t.value.slice(0, 18); saveSet(); }
    else if (t.id === "cn-in") clueW = t.value;
  });
  app.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target; if (!f.getAttribute || f.getAttribute("data-form") !== "clue") return;
    var w = S.cfg.write ? String(document.getElementById("cn-in").value || "").trim() : "";
    var err = S.cfg.write ? clueError(w) : "", box = document.getElementById("cn-err");
    if (err) { if (box) box.textContent = err; return; }
    clueW = ""; giveClue(S.cfg.write ? w : "(تلميح شفهي)", clueN, false, []);
  });
  app.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-a]"); if (!b || b.disabled) return;
    ctx(); act(b.getAttribute("data-a"), b.getAttribute("data-v"), b.getAttribute("data-t"));
  });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".mj-back")) { ctx(); act("home"); } }); // (1.72) زر «رجوع» فوق برا #app
  function act(a, v, t) {
    switch (a) {
      case "home": if (S && ui === "game") { clearLater(); holdTime(); save(); } clearInterval(mapTimer); mapTimer = null; ui = "home"; ov = null; render(); break;
      case "start": ui = "setup"; render(); break;
      case "phones": location.href = location.pathname; break;
      case "settings": ui = "settings"; render(); break;
      case "how": MAJLIS_HOWTO.open("cn"); break;
      case "resume": if (S && S.phase !== "over") { ui = "game"; ov = null; if (S.deadline) { var full = (S.phase === "clue" ? S.cfg.tClue : S.cfg.tGuess) * 1000, keep = S.pauseLeft != null ? +S.pauseLeft : S.deadline - Date.now(); S.deadline = Date.now() + Math.min(full, Math.max(10000, keep || 0)); } delete S.pauseLeft; save(); render(); resumeFlow(); } break; // الوقت يكمل من حيث وقف (ما يرجع كامل بالخروج والرجوع)
      case "n": st.n = +v; if (st.n <= 3) st.sm.r = "auto"; saveSet(); render(); break;
      case "pl-team": st.asg = fillAsg(); st.asg[+v] = st.asg[+v] === "r" ? "b" : "r"; saveSet(); render(); break;
      case "shuf": var ord = shuffle(range(st.n)); st.asg = fillAsg(); ord.forEach(function (ix, k) { st.asg[ix] = k % 2 ? "b" : "r"; }); st.spy = { r: -1, b: -1 }; saveSet(); render(); break;
      case "sm": st.sm[t] = v; saveSet(); render(); break;
      case "spy": st.spy[t] = +v; saveSet(); render(); break;
      case "mode": st.mode = v; saveSet(); render(); break;
      case "level": st.level = v; if (st.mode === "challenge") st.mode = "normal"; saveSet(); render(); break;
      case "t-sure": st.sure = !st.sure; saveSet(); render(); break;
      case "t-write": st.write = !st.write; saveSet(); render(); break;
      case "t-sound": st.sound = !st.sound; saveSet(); render(); break;
      case "tclue": st.tClue = +v; saveSet(); render(); break;
      case "tguess": st.tGuess = +v; saveSet(); render(); break;
      case "go": setupGo(); break;
      case "again": newGame(); startTick(); break;
      case "setup2": ui = "setup"; render(); break;
      case "brief-go": ov = null; beginTurn(S.start); break;
      case "map": if (ov === "map" || !humanSpy()) break; ov = "warn"; render(); break;
      case "map-show": if (humanSpy()) openMap(); break;
      case "map-hide": case "ov-close": closeOv(); break;
      case "link": if (humanSpy()) { ov = "link"; render(); } break;
      case "log": ov = "log"; render(); break;
      case "cap-ok": case "cap-no": var lk = CN_LINK.open(S.id, spyCode(), function () { if (ov === "link") render(); }); if (lk && lk.allow) (a === "cap-ok" ? lk.allow : lk.deny)(v); break;
      case "mute": st.sound = !st.sound; saveSet(); render(); break;
      case "cn": clueN = +v; render(); break;
      case "end": if (S.phase === "guess" && S.made >= 1) { SFX.turn(); endTurn(); } break;
      case "pick": pick(+v); break;
      case "spy-toggle": var m = document.getElementById("cn-spymap"), bt = document.getElementById("cn-spybtn"); if (m) { m.hidden = !m.hidden; if (bt) bt.textContent = m.hidden ? "👁 اضغط لإظهار الخريطة" : "🙈 إخفاء الخريطة (تختفي وحدها بعد ٢٥ ث)"; clearTimeout(spyTimer); if (!m.hidden) spyTimer = setTimeout(hideSpyMap, 25000); } break;
    }
  }
  function holdTime() { if (S && S.deadline && S.phase !== "over") { S.pauseLeft = Math.max(0, S.deadline - Date.now()); save(); } }
  function range(n) { var o = []; for (var i = 0; i < n; i++) o.push(i); return o; }
  function fillAsg() { var a = []; for (var i = 0; i < 12; i++) a[i] = st.asg[i] === "r" || st.asg[i] === "b" ? st.asg[i] : (i % 2 ? "b" : "r"); return a; }
  function setupGo() {
    var err = "";
    if (!mini()) { if (!members("r").length || !members("b").length) err = "كل فريق لازم فيه لاعب واحد على الأقل."; }
    var nr = norm(st.names.r), nb = norm(st.names.b);
    if (!nr || !nb) err = "اكتبوا اسم لكل فريق."; else if (nr === nb) err = "اسما الفريقين لازم يختلفان.";
    if (err) { var box = document.getElementById("cn-err"); if (box) box.textContent = err; return; }
    clueN = 1; clueW = ""; newGame(); startTick();
  }
  function resumeFlow() {
    if (!S) return; startTick();
    if (S.lock && S.phase === "guess") { later(endTurn, 600); return; }
    if (S.phase === "clue" && autoTeam(S.turn)) later(function () { var c = autoClue(S.turn); giveClue(c.clue, c.n, true, c.int); }, 1200);
    else if (S.phase === "guess" && S.cfg.ai && S.turn === "b") later(aiStep, 1200);
  }
  function pick(i) {
    if (!S || S.phase !== "guess" || S.lock || S.rev[i] || ov || (S.cfg.ai && S.turn === "b")) return;
    if (!S.cfg.sure || (S.cfg.ai && S.turn === "b")) { reveal(i); return; } // الافتراضي: ضغطة وحدة تكشف اللون
    if (sel[i]) { reveal(i); return; }
    sel[i] = 1; toast = "علّمتوا «" + bw(i) + "» — اضغطوها مرة ثانية للتأكيد (تقدرون تعلّمون أكثر من كلمة)"; (S.left === 1 || remaining() <= 8 ? SFX.heart : SFX.sel)(); render();
  }
  function remaining() { var n = 0; for (var i = 0; i < 25; i++) if (!S.rev[i]) n++; return n; }

  /* لوحة المفاتيح / الريموت: الأسهم بين البطاقات، Esc يقفل النوافذ */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && ov) { e.preventDefault(); closeOv(); return; }
    var c = document.activeElement; if (!c || !c.classList || !c.classList.contains("cn-card")) return;
    var cards = [].slice.call(app.querySelectorAll(".cn-card")), i = cards.indexOf(c), d = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 5, ArrowUp: -5 }[e.key];
    if (d != null && cards[i + d]) { e.preventDefault(); cards[i + d].focus(); }
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden && ov === "map") closeOv(); if (document.hidden) hideSpyMap(); });
  function blurHide() { if (ov === "map") closeOv(); hideSpyMap(); } // فقدان تركيز النافذة (مكالمة/تبديل) ما يترك الخريطة على الشاشة
  window.addEventListener("blur", blurHide); window.addEventListener("pagehide", blurHide);

  var spyTimer = null;
  function hideSpyMap() { clearTimeout(spyTimer); var m = document.getElementById("cn-spymap"), bt = document.getElementById("cn-spybtn"); if (m && !m.hidden) { m.hidden = true; if (bt) bt.textContent = "👁 اضغط لإظهار الخريطة"; } }
  /* ---------- البداية ---------- */
  if (/^#(spy|cap)=/.test(location.hash || "")) { // جوال القائد
    document.body.classList.add("cn-spyview");
    var msg = function (h, p) { app.innerHTML = '<section class="screen"><div class="panel"><h2>' + h + '</h2><p class="note">' + p + "</p></div></section>"; };
    CN_LINK.want(location.hash, function (e, x) {
      if (e === "wait") msg("رقمك: " + x, "قولوا للي عند الشاشة يوافق على هالرقم، وتطلع لك الخريطة.");
      else if (e === "map") { var dec = decodeSpy(x); if (dec) app.innerHTML = vSpyDevice(dec); else msg("ما وصلت الخريطة صح", "صوّر الباركود من جديد."); }
      else if (e === "no") msg("انرفض الطلب", "لو أنت القائد صوّر الباركود من جديد."); else msg("الرابط قديم", "صوّر الباركود من شاشة اللعبة.");
    });
    return;
  }
  if (S && S.phase === "over") { /* نعرض القائمة والنتيجة تبقى في السجل */ }
  window.CN_TEST = { pickWords: pickWords, state: function () { return S; }, settings: function () { return st; }, act: act, autoClue: autoClue, clueError: clueError, reveal: reveal, giveClue: giveClue, endTurn: endTurn, beginTurn: beginTurn, spyCode: spyCode, decodeSpy: decodeSpy, newGame: newGame };
  render();
})();
