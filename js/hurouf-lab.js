/* «حروف وألوف — مختبر الأوضاع»: ثلاثة نماذج تجريبية لأكثر من فريقين على جهاز واحد (المقدّم يحكّم).
   1) سباق 🏁  2) ثلاث جهات ⬡  3) مستعمرات 🧫
   يستخدم نفس الأسئلة والحروف من HU_DATA / HU_ENGINE، وكل منطقه هنا بدون ما يلمس اللعبة الأصلية. */
(function () {
  "use strict";
  var E = window.HU_ENGINE, D = window.HU_DATA;
  // مدمج داخل hurouf.html (بدون class="lab" على body): نايم لين يختارون «ثلاث جهات/مستعمرات» من إعدادات حروف وألوف،
  // والتبديل يصير بنفس الصفحة (كان ينتقل لصفحة ثانية = الشاشة توقف وتعيد التحميل). بصفحته المستقلة hurouf-lab.html شغّال دايماً
  var EMB = !document.body.classList.contains("lab"), on = !EMB;
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var COL = ["#3b82f6", "#f97316", "#16a34a", "#a855f7", "#ec4899", "#0d9488"];
  var DEFN = ["فريق الصقور", "فريق النخيل", "فريق الدلّة", "فريق الكبسة", "فريق الهيل", "فريق السنافر"];
  var R3 = 0.8660254, COLN = ["الأزرق", "البرتقالي", "الأخضر"];
  var SP_BLOCKS = 3, SP_CAP = 24, HEXR = 3, OPEN_MS = 20000, ANS_MS = 10000, READY_MS = 1200, RES_MS = 2600;

  var MODES = [
    { id: "tri", icon: "⬡", name: "ثلاث جهات", T: [3, 3], only: [3], tag: "٣ فرق", desc: "٣ فرق على لوحة سداسية، كل فريق يربط ضلعين متقابلين",
      rules: ["اللوحة سداسية، وكل فريق يربط ضلعين متقابلين (أزرق/برتقالي/أخضر).", "المسارات تتقاطع، فأول فريق يربط يسد على الباقين.", "الفريق اللي ينسد طريقه بالكامل يطلع (خلاياه تبقى جدران).", "آخر فريق يبقى يفوز، وإذا انسدت اللوحة فالأقرب للفوز. البداية بقرعة."]  },
    { id: "colony", icon: "🧫", name: "مستعمرات", T: [3, 6], tag: "٣–٦ فرق", desc: "لوحة مشتركة: كل فريق يكبّر كتلته المتصلة، والأول يوصل ٥ خلايا يفوز",
      rules: ["لوحة سداسية مشتركة (٣٧ خلية)، واللي يجاوب أول ياخذ الخلية لنفسه.", "الهدف: كتلة متصلة من ٥ خلايا (٤ فرق أو أقل) أو ٦ خلايا (٥–٦ فرق).", "الخلايا تسد على بعض طبيعياً: اختاروا خلية تكبّركم أو تقفل على المتصدر.", "لو امتلأت اللوحة: الأكبر كتلة يفوز، وإذا تعادلوا فالأكثر خلايا."] },
  ];

  /* ---------- الإعداد المحفوظ ---------- */
  var cfg = { mode: "tri", T: 3, names: DEFN.slice(), knock: true, level: "mixed" };
  try { var sv = JSON.parse(localStorage.getItem("hulab_cfg") || "null"); if (sv && typeof sv === "object") Object.assign(cfg, sv); } catch (e) {}
  if (!Array.isArray(cfg.names)) cfg.names = DEFN.slice();
  cfg.names = cfg.names.map(function (x, i) { return typeof x === "string" && x ? x.slice(0, 18) : DEFN[i % DEFN.length]; });
  while (cfg.names.length < 4) cfg.names.push(DEFN[cfg.names.length % DEFN.length]);
  cfg.T = Math.max(2, Math.min(6, parseInt(cfg.T, 10) || 3));
  if (!MODES.some(function (m) { return m.id === cfg.mode; })) cfg.mode = "tri";
  (function () { var q = new URLSearchParams(location.search).get("mode"); if (q && MODES.some(function (m) { return m.id === q; })) cfg.mode = q; })(); // جاي من زر الوضع في حروف وألوف
  (function () { var W = window.MAJLIS_WHO && MAJLIS_WHO(); if (W && W.kind === "teams" && W.names.length >= 2 && !localStorage.getItem("hulab_cfg")) { cfg.names = W.names.concat(DEFN).slice(0, 4); cfg.T = Math.max(2, Math.min(4, W.names.length)); } })();
  function save() { try { localStorage.setItem("hulab_cfg", JSON.stringify(cfg)); } catch (e) {} }
  /* الإعدادات المشتركة مع «حروف وألوف» الأساسية (الأسماء/المستوى/الوقت/التصنيفات) فما تتغير لما تبدّلون الوضع */
  var HSK = "hu_settings_v1";
  function hs() { try { var v = JSON.parse(localStorage.getItem(HSK) || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function hsSave(p) { var v = hs(); Object.keys(p).forEach(function (k) { v[k] = p[k]; }); try { localStorage.setItem(HSK, JSON.stringify(v)); } catch (e) {} }
  function shared() {
    var h = hs(); if (h.level) cfg.level = h.level;
    if (h.teams && h.teams.length >= 2) { cfg.names[0] = String(h.teams[0].name || cfg.names[0]).slice(0, 18); cfg.names[1] = String(h.teams[1].name || cfg.names[1]).slice(0, 18); }
  }
  function cats() { var c = hs().cats; return Array.isArray(c) ? c : []; }
  function secs() { var t = +hs().time; return t >= 5 && t <= 20 ? t : 10; }
  shared();
  function modeOf(id) { return MODES.filter(function (m) { return m.id === id; })[0]; }
  function teamCount() {
    var m = modeOf(cfg.mode), n = Math.max(m.T[0], Math.min(m.T[1], cfg.T));
    if (m.only && m.only.indexOf(n) < 0) n = m.only.filter(function (x) { return x >= n; })[0] || m.only[m.only.length - 1];
    return n;
  }
  function fixedT(id) { return id === "alliance" ? 4 : id === "spoiler" || id === "tri" ? 3 : null; }

  /* ---------- اللوحات ---------- */
  function buildBoard(kind) {
    var nb = [], pos = [], side = {}, out = {}, N, i;
    if (kind === "tri") {
      // لوحة سداسية (نصف قطر Rd): كل فريق يربط ضلعين متقابلين، فما فيه ركن يختصر الطريق
      var Rd = HEXR, idx = {}, cells = [];
      for (var q = -Rd; q <= Rd; q++) for (var rr0 = -Rd; rr0 <= Rd; rr0++) { if (Math.abs(q + rr0) > Rd) continue; idx[q + "," + rr0] = cells.length; cells.push([q, rr0]); pos.push([q + rr0 / 2, rr0 * R3]); }
      cells.forEach(function (o) { nb.push([[o[0] + 1, o[1]], [o[0] - 1, o[1]], [o[0], o[1] + 1], [o[0], o[1] - 1], [o[0] + 1, o[1] - 1], [o[0] - 1, o[1] + 1]].map(function (pp) { return idx[pp[0] + "," + pp[1]]; }).filter(function (x) { return x !== undefined; })); });
      side = { xp: [], xn: [], yp: [], yn: [], zp: [], zn: [] };
      cells.forEach(function (o, k) { var x = o[0], z = o[1], y = -x - z; if (x === Rd) side.xp.push(k); if (x === -Rd) side.xn.push(k); if (y === Rd) side.yp.push(k); if (y === -Rd) side.yn.push(k); if (z === Rd) side.zp.push(k); if (z === -Rd) side.zn.push(k); });
      out = { xp: [.75, -.43], xn: [-.75, .43], yp: [-.75, -.43], yn: [.75, .43], zp: [0, .95], zn: [0, -.95] }; N = cells.length;
    } else {
      var n = 5; N = n * n;
      for (i = 0; i < N; i++) { var rr = Math.floor(i / n), cc = i % n; pos.push([cc + rr / 2, rr * R3]); nb.push(E.neighbors(i, n)); }
      side = { L: [], R: [], T: [], B: [] };
      for (i = 0; i < N; i++) { if (i % n === 0) side.L.push(i); if (i % n === n - 1) side.R.push(i); if (i < n) side.T.push(i); if (i >= N - n) side.B.push(i); }
      out = { L: [-1, 0], R: [1, 0], T: [0, -.95], B: [0, .95] };
    }
    return { N: N, nb: nb, pos: pos, side: side, out: out, kind: kind };
  }

  /* ---------- اللعبة ---------- */
  var G = null, view = "setup", tmr = null, last = 0, peek = false;
  var PAIRS = { lr: ["L", "R"], tb: ["T", "B"], x: ["xp", "xn"], y: ["yp", "yn"], z: ["zp", "zn"] };

  function newGame() {
    ANS_MS = secs() * 1000; var m = cfg.mode, T = fixedT(m) || teamCount();
    var kind = m === "tri" || m === "colony" ? "tri" : "sq", B = buildBoard(kind);
    var g = { mode: m, T: T, names: cfg.names.slice(0, T), B: B, letters: E.makeLetters(B.N), used: {}, dead: [], out: [], log: [], knocked: [], phase: "pick", turn: 0, cur: null, msg: "", win: null, matchNo: 1, shared: m !== "race", spoil: m === "spoiler" ? 2 : -1, blocks: 0, asked: 0 };
    for (var k = 0; k < B.N; k++) g.dead.push(false);
    for (var t = 0; t < T; t++) g.out.push(false);
    if (m === "race") { g.groups = []; g.teamGroup = []; for (t = 0; t < T; t++) { g.groups.push(grp(PAIRS.lr, COL[t], B.N)); g.teamGroup.push(t); } }
    else if (m === "alliance") { g.groups = [grp(PAIRS.lr, COL[0], B.N), grp(PAIRS.tb, COL[1], B.N)]; g.teamGroup = [0, 0, 1, 1]; g.turn = 0; }
    else if (m === "tri") { g.groups = [grp(PAIRS.x, COL[0], B.N), grp(PAIRS.y, COL[1], B.N), grp(PAIRS.z, COL[2], B.N)]; g.teamGroup = []; for (t = 0; t < T; t++) g.teamGroup.push(t % 3); g.turn = Math.floor(Math.random() * T); }
    else if (m === "colony") { g.groups = []; g.teamGroup = []; for (t = 0; t < T; t++) { g.groups.push(grp(PAIRS.x, COL[t], B.N)); g.teamGroup.push(t); } g.target = T <= 4 ? 5 : 6; g.turn = Math.floor(Math.random() * T); }
    else if (m === "spoiler") { g.groups = [grp(PAIRS.lr, COL[0], B.N), grp(PAIRS.tb, COL[1], B.N)]; g.teamGroup = [0, 1, -1]; g.turn = 0; }
    else if (m === "king") { g.king = { queue: [], champ: -1, streak: 0, wins: [], crowned: -1, matches: 0 }; for (t = 0; t < T; t++) g.king.wins.push(0); startKingMatch(g, [0, 1], T); }
    g.msg = "";
    return g;
  }
  function grp(pair, col, N) { var own = []; for (var i = 0; i < N; i++) own.push(false); return { pair: pair, col: col, own: own }; }
  function startKingMatch(g, playing, T) {
    var K = g.king; g.playing = playing.slice();
    if (!K.queue.length && K.champ < 0) { for (var t = 2; t < T; t++) K.queue.push(t); }
    g.groups = [grp(PAIRS.lr, COL[playing[0]], g.B.N), grp(PAIRS.tb, COL[playing[1]], g.B.N)];
    g.teamGroup = []; for (var q = 0; q < T; q++) g.teamGroup.push(-1);
    g.teamGroup[playing[0]] = 0; g.teamGroup[playing[1]] = 1;
    g.turn = playing[1]; // المتحدي يبدأ
    g.letters = E.makeLetters(g.B.N); g.dead = g.dead.map(function () { return false; }); g.cur = null; g.phase = "pick"; g.win = null;
  }
  function gColor(gi) { return G.groups[gi].col; }
  function teamColor(t) {
    if (G.mode === "colony") return COL[t];
    if (G.mode === "king" || G.mode === "spoiler" || G.mode === "alliance" || (G.mode === "tri" && G.T > 3)) { var gi = G.teamGroup[t]; if (gi >= 0 && G.mode !== "king") return G.groups[gi].col; }
    return COL[t];
  }
  function ownerGroup(i) { for (var g = 0; g < G.groups.length; g++) if (G.groups[g].own[i]) return g; return -1; }
  function inPlay(t) { return G.mode === "king" ? G.playing.indexOf(t) >= 0 : true; }
  function canPlay(t) { return !G.out[t] && inPlay(t) && !(G.mode === "spoiler" && t === G.spoil && G.blocks >= SP_BLOCKS); }

  /* ---------- مسارات وأبعاد ---------- */
  function cost(gi, j) {
    var o = G.groups[gi].own;
    if (o[j]) return 0;
    if (!G.shared) return 1;
    if (G.dead[j]) return Infinity;
    return ownerGroup(j) >= 0 ? Infinity : 1;
  }
  function remaining(gi, own) {
    var B = G.B, N = B.N, pair = G.groups[gi].pair, d = [], done = [], i, k;
    function cst(j) { if (own && own[j]) return 0; if (!own && G.groups[gi].own[j]) return 0; if (!G.shared) return 1; if (G.dead[j]) return Infinity; for (var g = 0; g < G.groups.length; g++) if (g !== gi && G.groups[g].own[j]) return Infinity; return 1; }
    for (i = 0; i < N; i++) { d.push(Infinity); done.push(false); }
    B.side[pair[0]].forEach(function (s) { d[s] = cst(s); });
    for (;;) {
      var best = -1; for (i = 0; i < N; i++) if (!done[i] && d[i] < Infinity && (best < 0 || d[i] < d[best])) best = i;
      if (best < 0) break; done[best] = true;
      for (k = 0; k < B.nb[best].length; k++) { var y = B.nb[best][k], c = cst(y); if (c < Infinity && d[best] + c < d[y]) d[y] = d[best] + c; }
    }
    var m = Infinity; B.side[pair[1]].forEach(function (s) { if (d[s] < m) m = d[s]; }); return m;
  }
  function biggest(gi) {
    var own = G.groups[gi].own, seen = {}, best = 0, cnt = 0;
    for (var i = 0; i < G.B.N; i++) {
      if (!own[i]) continue; cnt++;
      if (seen[i]) continue; var sz = 0, st = [i]; seen[i] = 1;
      while (st.length) { var x = st.pop(); sz++; G.B.nb[x].forEach(function (y) { if (own[y] && !seen[y]) { seen[y] = 1; st.push(y); } }); }
      if (sz > best) best = sz;
    }
    return { best: best, count: cnt };
  }
  function pathOf(gi) {
    var B = G.B, own = G.groups[gi].own, pair = G.groups[gi].pair, prev = {}, q = [];
    B.side[pair[0]].forEach(function (s) { if (own[s]) { prev[s] = -1; q.push(s); } });
    var goal = B.side[pair[1]];
    while (q.length) {
      var cur = q.shift();
      if (goal.indexOf(cur) >= 0) { var p = [], x = cur; while (x !== -1) { p.push(x); x = prev[x]; } return p.reverse(); }
      B.nb[cur].forEach(function (y) { if (own[y] && prev[y] === undefined) { prev[y] = cur; q.push(y); } });
    }
    return null;
  }
  function bestCell(gi, wantFree) {
    var B = G.B, own = G.groups[gi].own, best = -1, bm = Infinity;
    for (var i = 0; i < B.N; i++) {
      if (own[i]) continue; if (G.shared && (G.dead[i] || ownerGroup(i) >= 0)) continue;
      own[i] = true; var m = remaining(gi); own[i] = false;
      if (m < bm) { bm = m; best = i; }
    }
    return best;
  }
  function choosable(t, i) {
    var gi = G.teamGroup[t];
    if (G.mode === "spoiler" && t === G.spoil) return G.blocks < SP_BLOCKS && !G.dead[i] && ownerGroup(i) < 0 && E.hasQuestion(D, G.letters[i], G.used);
    if (gi < 0) return false;
    if (G.shared) { if (G.dead[i] || ownerGroup(i) >= 0) return false; }
    else if (G.groups[gi].own[i]) return false;
    return E.hasQuestion(D, G.letters[i], G.used);
  }
  function anyChoosable() {
    for (var t = 0; t < G.T; t++) if (canPlay(t)) for (var i = 0; i < G.B.N; i++) if (choosable(t, i)) return true; return false;
  }
  function nextTurn() {
    for (var k = 1; k <= G.T; k++) { var t = (G.turn + k) % G.T; if (canPlay(t)) { G.turn = t; return; } }
  }

  /* ---------- سير السؤال ---------- */
  function pick(i) {
    if (view !== "game" || G.phase !== "pick" || G.win) return;
    if (!choosable(G.turn, i)) return;
    var q = E.pickQuestion(D, G.letters[i], { level: cfg.level, cats: cats() }, G.used, false);
    if (!q) { G.msg = "ما فيه سؤال لهذا الحرف"; render(); return; }
    G.asked++; G.used[q.id] = 1; G.cur = { i: i, q: q, locked: [], buzz: -1, result: null, placed: -1, openLeft: OPEN_MS, ansLeft: ANS_MS, readyLeft: READY_MS };
    G.phase = "ready"; G.msg = ""; render();
  }
  function canBuzz(t) { return G.cur && canPlay(t) && G.cur.locked.indexOf(t) < 0 && !(G.mode === "spoiler" && t === G.spoil && G.blocks >= SP_BLOCKS); }
  function buzz(t) {
    if (G.phase !== "open" || !canBuzz(t)) return;
    G.cur.buzz = t; G.cur.ansLeft = ANS_MS; G.phase = "answering"; peek = false; render();
  }
  function judge(ok) {
    if (G.phase !== "answering") return;
    var t = G.cur.buzz;
    if (ok) return claim(t);
    G.cur.locked.push(t); G.cur.buzz = -1;
    var anyLeft = false; for (var k = 0; k < G.T; k++) if (canBuzz(k)) anyLeft = true;
    if (anyLeft) { G.phase = "open"; G.msg = "✘ " + G.names[t] + " غلط — الفرصة للباقين"; render(); }
    else giveUp();
  }
  function giveUp() { G.cur.result = { ok: false }; G.phase = "result"; G.cur.resLeft = RES_MS; render(); }
  function skipQ() {
    if (!G.cur || ["ready", "open"].indexOf(G.phase) < 0) return;
    var q = E.pickQuestion(D, G.letters[G.cur.i], { level: cfg.level, cats: cats() }, G.used, false);
    if (!q) return giveUp();
    G.used[q.id] = 1; G.cur.q = q; G.cur.locked = []; G.cur.openLeft = OPEN_MS; G.cur.readyLeft = READY_MS; G.phase = "ready"; render();
  }
  function claim(t) {
    var gi = G.teamGroup[t], i = G.cur.i, res = { ok: true, team: t };
    if (G.mode === "spoiler" && t === G.spoil) { G.dead[i] = true; G.blocks++; res.block = true; G.log.push({ t: t, i: i, block: true }); }
    else if (!G.shared) { if (G.groups[gi].own[i]) i = bestCell(gi); if (i >= 0) G.groups[gi].own[i] = true; res.cell = i; G.cur.placed = i; G.log.push({ t: t, i: i }); }
    else { G.groups[gi].own[i] = true; res.cell = i; G.cur.placed = i; G.log.push({ t: t, i: i }); }
    G.cur.result = res; G.phase = "result"; G.cur.resLeft = RES_MS;
    render();
  }
  function afterResult() {
    if (G.phase !== "result") return;
    var r = G.cur.result, t = r.team;
    if (r.ok && !r.block && G.mode === "colony") { if (biggest(G.teamGroup[t]).best >= G.target) return finish([t], null, "كتلة من " + G.target + " خلايا متصلة!"); }
    else if (r.ok && !r.block) {
      var gi = G.teamGroup[t], p = pathOf(gi);
      if (p) return finish([t], p, "ربط مساره!");
    }
    if (G.mode === "tri") {
      for (var k = 0; k < G.T; k++) if (!G.out[k] && remaining(G.teamGroup[k]) === Infinity) { G.out[k] = true; G.msg = "💥 " + (G.T > 3 ? "تحالف " + G.names[k] : G.names[k]) + " انسد طريقه وطلع"; }
      var alive = [], galive = {}; for (k = 0; k < G.T; k++) if (!G.out[k]) { alive.push(k); galive[G.teamGroup[k]] = 1; }
      if (Object.keys(galive).length === 1) return finish([alive[0]], null, "آخر " + (G.T > 3 ? "تحالف" : "فريق") + " يبقى");
    }
    G.cur = null; G.phase = "pick"; nextTurn();
    if (G.mode === "spoiler" && G.asked >= SP_CAP) return finish([G.spoil], null, "ما ربط أحد قبل نهاية الأسئلة — المشاغب فاز 😈");
    if (!anyChoosable()) return stuck();
    render();
  }
  function stuck() {
    if (G.mode === "colony") {
      var bb = null, tie = [];
      for (var t0 = 0; t0 < G.T; t0++) { var b0 = biggest(G.teamGroup[t0]), key = b0.best * 100 + b0.count; if (bb === null || key > bb) { bb = key; tie = [t0]; } else if (key === bb) tie.push(t0); }
      return finish(tie, null, "امتلأت اللوحة — الأكبر كتلة (" + Math.floor(bb / 100) + ")" + (tie.length > 1 ? " تعادل" : ""));
    }
    if (G.mode === "spoiler") { var a = remaining(0), b = remaining(1); if (a === Infinity && b === Infinity) return finish([G.spoil], null, "انسدت اللوحة على الكل — المشاغب فاز 😈"); }
    var best = Infinity, w = [];
    for (var gi = 0; gi < G.groups.length; gi++) {
      var m = remaining(gi); if (m < best) { best = m; w = [gi]; } else if (m === best) w.push(gi);
    }
    var teams = []; for (var t = 0; t < G.T; t++) if (w.indexOf(G.teamGroup[t]) >= 0 && canPlay(t)) teams.push(t);
    if (G.mode === "alliance" || G.mode === "king" || G.mode === "tri") teams = teams.slice(0, 1);
    finish(teams.length ? teams : [0], null, "انسدت اللوحة — الأقرب للفوز (ناقص " + best + ")");
  }
  function finish(teams, path, why) {
    G.phase = "win"; G.win = { teams: teams, path: path, why: why }; G.cur = null;
    if (G.mode === "king") {
      var K = G.king, w = teams[0], l = G.playing[0] === w ? G.playing[1] : G.playing[0];
      K.matches++; K.wins[w]++; K.streak = K.champ === w ? K.streak + 1 : 1; K.champ = w;
      var maxM = 2 * G.T;
      if (K.streak >= 2) K.crowned = w;
      else if (K.matches >= maxM) { var top = Math.max.apply(null, K.wins); K.crowned = K.wins.indexOf(top); }
      if (K.crowned < 0) { K.queue.push(l); G.king.next = K.queue.shift(); }
    }
    render();
  }
  function nextKing() {
    var K = G.king; if (K.crowned >= 0) return;
    startKingMatch(G, [K.champ, K.next], G.T); K.next = null; render();
  }
  function knock(t) {
    if (G.mode !== "race" || !cfg.knock || G.knocked.indexOf(t) >= 0 || !G.cur || G.phase !== "result" || !G.cur.result.ok || G.cur.result.team !== t) return;
    var lead = -1, bm = Infinity;
    for (var o = 0; o < G.T; o++) if (o !== t) { var m = remaining(o); if (m < bm) { bm = m; lead = o; } }
    if (lead < 0) return;
    var own = G.groups[lead].own, bestI = -1, bestM = -1;
    for (var i = 0; i < G.B.N; i++) if (own[i]) { own[i] = false; var mm = remaining(lead); own[i] = true; if (mm > bestM) { bestM = mm; bestI = i; } }
    if (bestI >= 0) { own[bestI] = false; G.knocked.push(t); G.msg = "🥊 " + G.names[t] + " شال خلية من " + G.names[lead]; }
    render();
  }

  /* ---------- الوقت ---------- */
  function tick() {
    var now = Date.now(), dt = last ? now - last : 100; last = now;
    if (view !== "game" || !G || !G.cur) return;
    var c = G.cur;
    if (G.phase === "ready") { c.readyLeft -= dt; if (c.readyLeft <= 0) { G.phase = "open"; render(); } }
    else if (G.phase === "open") { c.openLeft -= dt; if (c.openLeft <= 0) giveUp(); else bar(c.openLeft / OPEN_MS); }
    else if (G.phase === "answering") { c.ansLeft -= dt; if (c.ansLeft <= 0) judge(false); else bar(c.ansLeft / ANS_MS); }
    else if (G.phase === "result") { c.resLeft -= dt; if (c.resLeft <= 0 && !(G.mode === "race" && cfg.knock && c.result.ok && G.knocked.indexOf(c.result.team) < 0 && c.hold)) afterResult(); }
  }
  function bar(p) { var b = $("#tbar"); if (b) { b.firstChild.style.width = Math.max(0, p * 100) + "%"; b.classList.toggle("hot", p < .25); } }

  /* ---------- الرسم ---------- */
  function boardSVG() {
    var B = G.B, minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    B.pos.forEach(function (p) { if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0]; if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; });
    var pad = 1.15, vb = [minX - pad, minY - pad, maxX - minX + pad * 2, maxY - minY + pad * 2];
    var R = 0.5 / Math.cos(Math.PI / 6) * 0.95, pts = []; for (var a = 0; a < 6; a++) { var ang = Math.PI / 180 * (30 + 60 * a); pts.push((R * Math.cos(ang)).toFixed(3) + "," + (R * Math.sin(ang)).toFixed(3)); }
    var poly = pts.join(" "), h = "";
    // أشرطة الأضلاع بألوان المجموعات (لو أكثر من اثنين على نفس الضلع نخليه محايد: وضع السباق)
    var marks = {}; if (G.mode !== "colony") G.groups.forEach(function (g, gi) { g.pair.forEach(function (s) { (marks[s] = marks[s] || []).push(gi); }); });
    var frameKeys = {};
    if (G.mode === "tri") { // خلايا إطار بلون الفريق على جهتيه (مثل لوحة الفريقين)
      var NV = [[1, 0], [-1, 0], [.5, R3], [-.5, -R3], [.5, -R3], [-.5, R3]];
      Object.keys(marks).forEach(function (s) {
        var o = B.out[s], perp = [-o[1], o[0]], cand = {}, lst = [];
        B.side[s].forEach(function (ci) {
          var p0 = B.pos[ci], v = NV.slice().sort(function (a, b) { return (b[0] * o[0] + b[1] * o[1]) - (a[0] * o[0] + a[1] * o[1]); }).slice(0, 2);
          v.forEach(function (d) { var x = p0[0] + d[0], y = p0[1] + d[1], k = x.toFixed(2) + "," + y.toFixed(2); if (!cand[k]) { cand[k] = 1; lst.push([x, y]); } });
        });
        lst.sort(function (a, b) { return (a[0] * perp[0] + a[1] * perp[1]) - (b[0] * perp[0] + b[1] * perp[1]); });
        if (lst.length > B.side[s].length) lst.pop();
        lst.forEach(function (q) {
          var k = q[0].toFixed(2) + "," + q[1].toFixed(2); if (frameKeys[k]) return; frameKeys[k] = 1;
          minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]);
          h += '<g class="hxc frame" transform="translate(' + q[0].toFixed(3) + "," + q[1].toFixed(3) + ')"><polygon class="fc" points="' + poly + '" style="fill:' + gColor(marks[s][0]) + '"/></g>';
        });
      });
      vb = [minX - 1.0, minY - 1.0, maxX - minX + 2.0, maxY - minY + 2.0];
    }
    Object.keys(G.mode === "tri" ? {} : marks).forEach(function (s) {
      var o = B.out[s], perp = [-o[1], o[0]], cells = B.side[s].slice().sort(function (a, b) { return (B.pos[a][0] * perp[0] + B.pos[a][1] * perp[1]) - (B.pos[b][0] * perp[0] + B.pos[b][1] * perp[1]); });
      var list = marks[s].length > 2 ? [-1] : marks[s];
      list.forEach(function (gi, k) {
        var d = .82 + k * .24, pts = cells.map(function (ci) { var p = B.pos[ci]; return (p[0] + o[0] * d).toFixed(2) + "," + (p[1] + o[1] * d).toFixed(2); }).join(" "), col = gi < 0 ? "#6b7280" : gColor(gi);
        h += '<polyline points="' + pts + '" fill="none" stroke="#111827" stroke-width=".24" stroke-linecap="round" stroke-linejoin="round"/><polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width=".15" stroke-linecap="round" stroke-linejoin="round"/>';
      });
    });
    var curI = G.cur ? G.cur.i : -1, wonSet = G.win && G.win.path ? G.win.path : [];
    for (var i = 0; i < B.N; i++) {
      var p = B.pos[i], og = G.shared ? ownerGroup(i) : -1, cls = "hxc", fill = "", dots = "";
      var free = G.phase === "pick" && !G.win && choosable(G.turn, i);
      if (G.shared) { if (G.dead[i]) cls += " dead"; else if (og >= 0) { cls += " owned"; fill = ' style="fill:' + gColor(og) + '"'; } }
      else {
        var owners = []; G.groups.forEach(function (g, gi) { if (g.own[i]) owners.push(gi); });
        if (owners.length) { dots = owners.map(function (gi) { var big = G.groups.length > 4, x = big ? ((gi % 3) - 1) * .27 : (gi - 1.5) * .26, y = big ? .2 + Math.floor(gi / 3) * .21 : .3; return '<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + (big ? ".095" : ".11") + '" fill="' + gColor(gi) + '" stroke="#111827" stroke-width=".03"/>'; }).join(""); }
      }
      if (free) cls += " free"; if (i === curI) cls += " cur"; if (wonSet.indexOf(i) >= 0) cls += " won";
      h += '<g class="' + cls + '" data-i="' + i + '" transform="translate(' + p[0].toFixed(3) + "," + p[1].toFixed(3) + ')"><g class="lift"><polygon class="shd" points="' + poly + '"/><polygon class="fc" points="' + poly + '"' + fill + '/><text class="lt" y="' + (dots ? (G.groups.length > 4 ? "-.16" : "-.08") : "0") + '">' + G.letters[i] + "</text>" + dots + "</g></g>";
    }
    if (G.win && G.win.path && G.win.path.length > 1) h += '<polyline class="winpath" points="' + G.win.path.map(function (ci) { return B.pos[ci][0].toFixed(2) + "," + B.pos[ci][1].toFixed(2); }).join(" ") + '"/>';
    return '<svg viewBox="' + vb.map(function (x) { return x.toFixed(2); }).join(" ") + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="اللوحة">' + h + "</svg>";
  }

  function chipsHTML() {
    var h = "";
    for (var t = 0; t < G.T; t++) {
      var gi = G.teamGroup[t], rem = gi >= 0 && G.mode !== "colony" ? remaining(gi) : null, sm = "", cl = "tchip", col = teamColor(t);
      if (G.mode === "race") sm = rem === 0 ? "كمّل!" : "ناقص " + rem + (G.knocked.indexOf(t) >= 0 ? " · 🥊 استخدم" : cfg.knock ? " · 🥊 باقي" : "");
      else if (G.mode === "alliance") sm = "تحالف " + (gi + 1) + " · ناقص " + (isFinite(rem) ? rem : "—");
      else if (G.mode === "king") {
        var K = G.king; if (G.playing.indexOf(t) >= 0) sm = (K.champ === t ? "👑 الملك" : "⚔️ يلعب") + " · فوز " + K.wins[t]; else sm = "⏳ ينتظر" + (K.queue[0] === t ? " (التالي)" : "") + " · فوز " + K.wins[t];
        if (K.champ === t) cl += " king";
      } else if (G.mode === "tri") sm = G.out[t] ? "❌ طلع" : (G.T > 3 ? "تحالف " + COLN[gi] + " · " : "") + "ناقص " + (isFinite(rem) ? rem : "—");
      else if (G.mode === "colony") { var bg = biggest(gi); sm = "أكبر كتلة " + bg.best + "/" + G.target + " · " + bg.count + " خلية"; }
      else if (G.mode === "spoiler") sm = t === G.spoil ? "😈 مشاغب · سدّ " + G.blocks + "/" + SP_BLOCKS + " · سؤال " + G.asked + "/" + SP_CAP : "ناقص " + (isFinite(rem) ? rem : "—");
      if (G.out[t]) cl += " out"; if (G.phase === "pick" && !G.win && G.turn === t) cl += " turn";
      h += '<div class="' + cl + '" style="--c:' + col + '"><b>' + esc(G.names[t]) + "</b><small>" + sm + "</small></div>";
    }
    return h;
  }

  function dockHTML() {
    var c = G.cur, h = "";
    if (G.phase === "win") return winHTML();
    if (G.phase === "pick") {
      var who = G.names[G.turn];
      return '<p class="msg">🎯 دور <b style="color:' + teamColor(G.turn) + '">' + esc(who) + "</b>: اختاروا حرف من اللوحة</p>" + (G.msg ? '<p class="hint">' + esc(G.msg) + "</p>" : '<p class="hint">' + modeHint() + "</p>");
    }
    var q = '<p class="qt"><span class="bigl">' + G.letters[c.i] + "</span> " + esc(c.q.q) + "</p>";
    if (G.phase === "ready") return '<p class="msg">🔔 جاهزين… حرف <span class="bigl">' + G.letters[c.i] + "</span></p>";
    if (G.phase === "open") {
      h = q + '<div class="tbar" id="tbar"><i style="width:' + (c.openLeft / OPEN_MS * 100) + '%"></i></div><div class="row bells">';
      for (var t = 0; t < G.T; t++) if (inPlay(t) && !G.out[t]) h += '<button class="bell" style="--c:' + teamColor(t) + '" data-a="bell" data-t="' + t + '"' + (canBuzz(t) ? "" : " disabled") + ">🔔 " + esc(G.names[t]) + "<kbd>" + (t + 1) + "</kbd></button>";
      return h + '</div><div class="row"><button class="btn sm" data-a="skip">⏭ سؤال ثاني</button>' + (G.msg ? '<span class="hint">' + esc(G.msg) + "</span>" : "") + "</div>";
    }
    if (G.phase === "answering") {
      return q + '<div class="tbar" id="tbar"><i style="width:' + (c.ansLeft / ANS_MS * 100) + '%"></i></div><p class="msg">🎤 <b style="color:' + teamColor(c.buzz) + '">' + esc(G.names[c.buzz]) + '</b> يجاوب</p><div class="row"><button class="btn good big" data-a="ok">✔ صحيحة</button><button class="btn bad big" data-a="no">✘ خاطئة</button><button class="btn sm ghost" data-a="peek" id="peekbtn">👁 اطّلع (اضغط مطوّلاً)</button><span class="peekans' + (peek ? " on" : "") + '" id="peekans">' + esc(c.q.a) + "</span></div>";
    }
    if (G.phase === "result") {
      var r = c.result;
      if (r.ok && r.block) h = '<p class="msg">😈 ' + esc(G.names[r.team]) + " سدّ الحرف <span class=\"bigl\">" + G.letters[c.i] + "</span></p>";
      else if (r.ok) h = '<p class="msg">✔ ' + esc(G.names[r.team]) + " — الحرف <span class=\"bigl\">" + G.letters[G.cur.placed >= 0 ? G.cur.placed : c.i] + "</span> صار له</p>";
      else h = '<p class="msg">ما أحد جاوب 😅</p>';
      h += '<p class="hint">الجواب: <b>' + esc(c.q.a) + "</b>" + (G.msg ? " · " + esc(G.msg) : "") + "</p>";
      if (r.ok && G.mode === "race" && cfg.knock && G.knocked.indexOf(r.team) < 0) { c.hold = true; h += '<div class="row"><button class="btn gold" data-a="knock" data-t="' + r.team + '">🥊 شيل خلية من المتصدر (مرة وحدة)</button><button class="btn go" data-a="cont">كمّلوا ▶</button></div>'; }
      else h += '<div class="row"><button class="btn go" data-a="cont">التالي ▶</button></div>';
      return h;
    }
    return h;
  }
  function modeHint() {
    return { race: "اللي يجاوب أول ياخذ الخلية في لوحته هو 🏁", alliance: "الخلية للتحالف كله 🤝", king: "مباراة بين الملك والمتحدي 👑", tri: "كل جهة تربط ضلعين متقابلين، ومن ينسد يطلع ⬡", colony: "اللي يجاوب أول ياخذ الخلية — كبّروا كتلتكم وسدّوا على المتصدر 🧫", spoiler: "المشاغب يسد، والباقين يربطون 😈" }[G.mode];
  }
  function winHTML() {
    var w = G.win, names = w.teams.map(function (t) { return esc(G.names[t]); }), h = '<div class="winbox">';
    var title;
    if (G.mode === "alliance" || (G.mode === "tri" && G.T > 3)) { var gi = G.teamGroup[w.teams[0]]; title = "🏆 فاز تحالف " + (gi + 1) + ": " + G.names.filter(function (n, t) { return G.teamGroup[t] === gi; }).map(esc).join(" و "); }
    else if (G.mode === "king" && G.king.crowned >= 0) title = "👑 الملك: " + esc(G.names[G.king.crowned]);
    else title = "🏆 " + names.join(" و ");
    h += '<p class="big">' + title + '</p><p class="hint">' + esc(w.why) + "</p>";
    if (G.mode === "king") { var K = G.king; h += '<p class="kingq">' + (K.crowned >= 0 ? "توّج بـ " + K.wins[K.crowned] + " انتصار" : "المباراة " + K.matches + " · الفايز يبقى ضد " + esc(G.names[K.next])) + "</p>"; }
    h += '<div class="row">';
    if (G.mode === "king" && G.king.crowned < 0) h += '<button class="btn go big" data-a="nextking">⚔️ المباراة التالية</button>';
    else h += '<button class="btn go big" data-a="again">🔁 مرة ثانية</button>';
    return h + '<button class="btn big" data-a="setup">الأوضاع</button></div></div>';
  }

  function vGame() {
    var m = modeOf(G.mode);
    return '<section class="screen lab-game"><div class="lab-top"><div class="grp"><button class="btn sm" data-a="setup">الأوضاع</button><span class="modechip">' + m.icon + " " + m.name + "</span></div>" +
      '<div class="grp"><button class="btn sm ghost" data-a="again">🔄 من جديد</button></div></div>' +
      '<div class="tchips">' + chipsHTML() + '</div><div class="boardwrap" id="bw">' + boardSVG() + '</div><div class="dock" id="dock">' + dockHTML() + "</div></section>";
  }

  function vSetup() {
    var m = modeOf(cfg.mode), T = fixedT(m.id) || teamCount(), H = hs(), cs = cats(), lvl = H.level || cfg.level || "mixed", tm = secs();
    var chips = function (list, cur, a) { return '<div class="chips">' + list.map(function (v) { return '<button class="chip" data-a="' + a + '" data-v="' + v[0] + '" aria-pressed="' + (String(cur) === String(v[0])) + '">' + v[1] + "</button>"; }).join("") + "</div>"; };
    var dis = function (list, cur) { return '<div class="chips">' + list.map(function (v) { return '<button class="chip" disabled aria-pressed="' + (String(cur) === String(v[0])) + '">' + v[1] + "</button>"; }).join("") + "</div>"; };
    var role = function (i) { return m.id === "colony" ? "يكبّر كتلته المتصلة" : ["يربط الضلعين الأزرقين", "يربط الضلعين البرتقاليين", "يربط الضلعين الخضر"][i] || ""; };
    var teams = ""; for (var i = 0; i < T; i++) teams += '<div class="tcard" style="--c:' + COL[i] + '"><div class="tbar"></div><span class="lbl">الفريق ' + ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"][i] + " — " + role(i) + '</span><input data-n="' + i + '" maxlength="18" value="' + esc(cfg.names[i] || DEFN[i]) + '" aria-label="اسم الفريق ' + (i + 1) + '"></div>';
    var modeChips = '<div class="chips">' + (EMB ? '<button class="chip" data-a="hu-two" aria-pressed="false">👥 فريقان</button>' : '<a class="chip" style="text-decoration:none;color:inherit" href="hurouf.html">👥 فريقان</a>') + MODES.map(function (x) { return '<button class="chip" data-a="mode" data-v="' + x.id + '" aria-pressed="' + (x.id === cfg.mode) + '">' + x.icon + " " + x.name + " (" + x.tag + ")</button>"; }).join("") + "</div>";
    var teamN = '<span class="lbl">عدد الفرق</span>' + (fixedT(m.id) ? dis([[3, "٣ فرق (ثابت في هذا الوضع)"]], 3) : chips([3, 4, 5, 6].filter(function (n) { return n >= m.T[0] && n <= m.T[1]; }).map(function (n) { return [n, n]; }), T, "T"));
    var catBtns = '<button class="chip" data-a="cat-all" aria-pressed="' + (cs.length === 0) + '">كل التصنيفات</button>' + Object.keys(D.cats || {}).map(function (c) { return '<button class="chip" data-a="cat" data-v="' + c + '" aria-pressed="' + (cs.indexOf(c) >= 0) + '">' + esc(D.cats[c]) + "</button>"; }).join("");
    var tog = function (title, note, on) { return '<button class="toggle" disabled aria-pressed="' + on + '"><i>' + (on ? "✓" : "") + "</i><span><b>" + title + "</b><small>" + note + "</small></span></button>"; };
    var knock = m.id === "race" ? '<button class="toggle" data-a="knock-opt" aria-pressed="' + cfg.knock + '"><i>' + (cfg.knock ? "✓" : "") + "</i><span><b>🥊 شيل خلية</b><small>كل فريق مرة وحدة يشيل خلية من المتصدر</small></span></button>" : "";
    var lvName = { medium: "متوسط", hard: "صعب", mixed: "مختلط" }[lvl];
    var TB = MAJLIS_TABS, bar = TB.bar("hulab", [["teams", "<i>👥</i> الفرق"], ["board", "<i>🎮</i> اللوحة"], ["questions", "<i>❓</i> الأسئلة"], ["play", "<i>📱</i> الطريقة"]]); // نفس تبويبات «فريقان» (نسخة 0.89)
    return '<section class="screen ts"><div class="head"><h2>إعداد المباراة</h2></div>' + bar +
      '<div class="setup tabbed"><div ' + TB.pane("hulab", "teams", "col") + '><div class="panel field"><span class="sec-t">' + (m.id === "colony" ? "الفرق" : "الفرق الثلاثة") + '</span><div class="tcards many">' + teams + "</div></div></div>" +
      '<div ' + TB.pane("hulab", "board", "col") + '><div class="panel field"><span class="sec-t">اللوحة</span><span class="lbl">وضع اللعب</span>' + modeChips + teamN +
      '<span class="lbl">حجم اللوحة</span>' + dis([[37, "٣٧ خلية"]], 37) + '<span class="lbl">الفوز بالمباراة بـ</span>' + dis([[1, "جولة واحدة"]], 1) + "</div></div>" +
      '<div ' + TB.pane("hulab", "questions", "col") + '><div class="panel field"><span class="sec-t">الأسئلة</span><span class="lbl">مستوى الأسئلة</span>' + chips([["medium", "متوسط"], ["hard", "صعب"], ["mixed", "مختلط"]], lvl, "level") +
      '<span class="lbl">وقت الإجابة</span>' + chips([[5, "5 ث"], [10, "10 ث"], [15, "15 ث"], [20, "20 ث"]], tm, "time") +
      '<span class="lbl">التصنيفات</span><div class="chips">' + catBtns + "</div></div></div>" +
      '<div ' + TB.pane("hulab", "play", "col") + '><div class="panel field"><span class="sec-t">الطريقة والإضافات</span><span class="lbl">طريقة اللعب</span>' + dis([["device", "🖥️ جهاز واحد (أزرار الشاشة)"], ["phones", "📱 بجوالات اللاعبين"]], "device") +
      '<span class="lbl">التحكيم</span>' + dis([["auto", "تلقائي — الإجابة مخفية، الحكم يطّلع مطولاً"]], "auto") +
      '<div class="toggles">' + knock + tog("المؤثرات الصوتية", "غير متاحة في هذا الوضع", false) + "</div></div></div></div>" +
      '<div class="setup-foot"><button class="btn go huge" data-a="start">ابدأ المباراة ▶</button><span class="summary">' + esc(cfg.names.slice(0, T).join(" ضد ")) + " · " + m.name + " · أسئلة " + lvName + " · " + tm + " ثانية · " + (cs.length ? cs.length + " تصنيفات" : "كل التصنيفات") + "</span></div></section>";
  }

  var shown = "";
  function render() {
    if (!on) return;
    var app = $("#app"), f = document.activeElement, id = f && f.getAttribute && f.getAttribute("data-n");
    if (view === "setup" && shown === "setup" && window.MAJLIS_MORPH) MAJLIS_MORPH(app, vSetup()); else app.innerHTML = view === "setup" ? vSetup() : vGame(); // الإعدادات: نحدّث اللي تغيّر بس
    shown = view;
    if (id != null) { var el = app.querySelector('[data-n="' + id + '"]'); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } }
  }

  /* ---------- الأحداث ---------- */
  function collectNames() {
    [].forEach.call(document.querySelectorAll("[data-n]"), function (inp) { cfg.names[+inp.getAttribute("data-n")] = inp.value.trim().slice(0, 18) || DEFN[+inp.getAttribute("data-n")]; });
    var h = hs(), tm = (h.teams && h.teams.length >= 2) ? h.teams.slice() : [{ name: DEFN[0], color: "#1D4ED8", players: 2 }, { name: DEFN[1], color: "#C2410C", players: 2 }];
    tm[0] = Object.assign({}, tm[0], { name: cfg.names[0] }); tm[1] = Object.assign({}, tm[1], { name: cfg.names[1] }); hsSave({ teams: tm });
  }
  function act(a, el) {
    var v = el && el.getAttribute("data-v");
    switch (a) {
      case "mode": collectNames(); cfg.mode = v; save(); render(); break;
      case "T": collectNames(); cfg.T = +v; save(); render(); break;
      case "level": collectNames(); cfg.level = v; hsSave({ level: v }); save(); render(); break;
      case "time": collectNames(); hsSave({ time: +v }); render(); break;
      case "cat-all": collectNames(); hsSave({ cats: [] }); render(); break;
      case "cat": collectNames(); { var cc = cats().slice(), ix = cc.indexOf(v); if (ix >= 0) cc.splice(ix, 1); else cc.push(v); hsSave({ cats: cc }); } render(); break;
      case "knock-opt": collectNames(); cfg.knock = !cfg.knock; save(); render(); break;
      case "start": case "again": if (view === "setup") collectNames(); save(); G = newGame(); view = "game"; render(); break;
      case "setup": view = "setup"; render(); break;
      case "hu-two": leave("setup"); break;
      case "hu-back": case "back": leave("home"); break;
      case "bell": buzz(+el.getAttribute("data-t")); break;
      case "ok": judge(true); break;
      case "no": judge(false); break;
      case "skip": skipQ(); break;
      case "cont": if (G && G.cur) { G.cur.hold = false; afterResult(); } break;
      case "knock": knock(+el.getAttribute("data-t")); break;
      case "nextking": nextKing(); break;
    }
  }
  document.addEventListener("click", function (e) {
    if (!on) return;
    var cell = e.target.closest && e.target.closest(".hxc.free"); if (cell && G && view === "game") { pick(+cell.getAttribute("data-i")); return; }
    var el = e.target.closest && e.target.closest("[data-a]"); if (!el || el.disabled) return; act(el.getAttribute("data-a"), el);
  });
  document.addEventListener("input", function (e) { if (on && e.target.hasAttribute && e.target.hasAttribute("data-n")) collectNames(); });
  function peekOn() { peek = true; var p = $("#peekans"); if (p) p.classList.add("on"); }
  function peekOff() { peek = false; var p = $("#peekans"); if (p) p.classList.remove("on"); }
  document.addEventListener("pointerdown", function (e) { if (on && e.target.closest && e.target.closest("#peekbtn")) { e.preventDefault(); peekOn(); } });
  ["pointerup", "pointercancel", "contextmenu"].forEach(function (ev) { document.addEventListener(ev, peekOff, true); });
  window.addEventListener("blur", peekOff);
  document.addEventListener("keydown", function (e) {
    if (!on || !G || view !== "game" || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (G.phase === "open" && /^[1-4]$/.test(e.key)) { buzz(+e.key - 1); }
    else if (G.phase === "answering" && (e.key === "y" || e.key === "Y")) judge(true);
    else if (G.phase === "answering" && (e.key === "n" || e.key === "N")) judge(false);
  });
  tmr = setInterval(function () { if (on) tick(); }, 100);
  /* الدخول والخروج بنفس الصفحة (مدمج): ملف التنسيق hurouf-lab.css يشتغل بس والمختبر شغّال (فيه أسماء مشتركة مع الفريقين مثل .tbar و.bell)،
     والرسم من إعدادات الفريقين لإعدادات المختبر تحديث جزئي (نفس الهيكل) = بدون وميض ولا تحميل */
  function css(x) { var l = document.getElementById("hulab-css"); if (l) l.media = x ? "all" : "not all"; }
  function enter(mode) {
    if (on) return;
    if (MODES.some(function (m) { return m.id === mode; })) cfg.mode = mode;
    shared(); save(); css(true); document.body.classList.add("lab");
    on = true; G = null; view = "setup"; shown = "setup"; MAJLIS_TABS.set("hulab", "board"); render(); // «وضع اللعب» بتبويب اللوحة
    var b = document.querySelector('#app [data-a="mode"][aria-pressed="true"]'); if (b) try { b.focus({ preventScroll: true }); } catch (x) {}
  }
  var held = null;
  function back() {
    if (on || !held) return;
    G = held; held = null; cfg.mode = G.mode; css(true); document.body.classList.add("lab"); on = true; last = 0; view = "game"; render();
  }
  function leave(to) {
    if (!EMB) { location.href = "hurouf.html"; return; }
    if (view === "setup") collectNames(); else save();
    held = to === "home" && view === "game" && G && G.phase !== "win" ? G : null; // (1.72) «رجوع» من نص اللعبة ما يضيّعها
    save(); peekOff(); on = false; G = null; view = "setup";
    document.body.classList.remove("lab"); css(false);
    if (window.HU_TV) HU_TV.show(to); else location.href = "hurouf.html";
  }
  window.HULAB = { get on() { return on; }, get held() { return held ? modeOf(held.mode).name : ""; }, back: back, drop: function () { held = null; }, enter: enter, leave: leave, get G() { return G; }, cfg: cfg, newGame: function () { G = newGame(); view = "game"; render(); return G; }, pick: pick, buzz: buzz, judge: judge, afterResult: afterResult, remaining: remaining, choosable: choosable, nextKing: nextKing, knock: knock, tick: tick };
  if (!EMB) render();
})();
