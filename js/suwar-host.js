/* «تحدي الصور» — شاشة التلفزيون + لوحة المقدّم + إدارة الألغاز.
   فريقان يربطون بين صور اللغز ليوصلوا للإجابة، ويحجزون الإجابة من جوالاتهم، والمقدّم يحكم (من جواله أو من التلفزيون).
   للمشتركين (القفل في majlis-pass.js). نفس نظام الغرف والجوالات اللي في «وش الصح؟». */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var params = new URLSearchParams(location.search);
  if (params.has("room") || params.has("join")) return; // this page is a phone (player or host)
  var $ = function (s) { return document.querySelector(s); };
  var esc = AU.esc;
  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };

  var CATS = window.SW_CATS, LEVELS = window.SW_LEVELS, BUILTIN = window.SW_PUZZLES;
  var TEAM_DEF = [{ name: "الصقور", color: "#ef4444", icon: "🦅" }, { name: "النخيل", color: "#10b981", icon: "🌴" }];
  var PCOLORS = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16", "#06b6d4", "#e11d48"];
  var MODES = {
    classic: { icon: "🎯", name: "كلاسيكي", hint: "صور اللغز كلها من البداية، وتلميحات يكشفها المقدّم" },
    speed: { icon: "⚡", name: "تحدي سريع", hint: "وقت قصير وبدون تلميحات، وأول فريق يحجز ياخذ الفرصة" },
    progressive: { icon: "🖼️", name: "صور تدريجية", hint: "صورة وحدة بالبداية وتنكشف الباقي، وكل ما أجبتوا مبكر نقاطكم أكثر" },
    nohints: { icon: "🧠", name: "بلا تلميحات", hint: "اعتمدوا على ذكائكم وربطكم للصور" },
    double: { icon: "✌️", name: "التحدي المزدوج", hint: "لغزان في شاشة وحدة (أربع صور): الإجابة كلمتان، وتنحسب لهم مرة وحدة" }
  };
  var ANS_MS = 7000, MAXH = 5;
  var CD_MS = window.__SW_CD === 0 ? 0 : 1500;                                   // عدّ ١٫٥ث، والكامل ٣ث أول لغز بس (الصفر للاختبارات)
  var NEXT_MS = window.__SW_NEXT_MS != null ? window.__SW_NEXT_MS : 8000;        // عرض الإجابة ٨ث لمنح النقاط براحة ثم التالي (ضغطة تتجاوز، ≤0 يعطّله، والتثبيت يوقفه)
  var DEF = { n: 10, rounds: 1, play: "device", level: 0, sec: 30, hints: 3, sound: true, cats: [], mode: "classic", finalRound: true, pts: { first: 100, steal: 50, hint: 15, bonus: 25 }, joinBase: "" };

  /* ---------------- bank (built-in + custom) ---------------- */
  var BK = "sw_bank_v1";
  function loadBank() { var b = Store.get(BK, null); if (!b || typeof b !== "object") b = {}; if (!Array.isArray(b.add)) b.add = []; if (!Array.isArray(b.hide)) b.hide = []; return b; }
  function saveBank(b) { var ok = Store.set(BK, b); if (!ok) toast("ما قدرنا نحفظ (المساحة ممتلئة؟) — جرّبوا صور أصغر"); return ok; }
  function fixPz(p) {
    p.alt = Array.isArray(p.alt) ? p.alt : []; p.pics = Array.isArray(p.pics) ? p.pics : [];
    if (window.SW_FINISH) window.SW_FINISH(p);
    if (!Array.isArray(p.h) || p.h.length < 5) { var auto = window.SW_MAKE_HINTS(p); p.h = (p.h || []).concat(auto.slice((p.h || []).length)).slice(0, 5); }
    return p;
  }
  function allPuzzles() { var b = loadBank(), over = {}; b.add.forEach(function (p) { over[p.id] = 1; }); return BUILTIN.filter(function (p) { return !over[p.id]; }).concat(b.add.map(fixPz)); }
  function bank() { var h = {}; loadBank().hide.forEach(function (id) { h[id] = 1; }); return allPuzzles().filter(function (p) { return !h[p.id]; }); }
  function pairOf(id) {
    var m = /^d:(.+)~(.+)$/.exec(id); if (!m) return null; var a = byId(m[1]), b = byId(m[2]); if (!a || !b) return null;
    return { id: id, c: a.c, l: Math.max(a.l, b.l), a: a.a + " + " + b.a, alt: [], t: "كلمتان", pics: a.pics.concat(b.pics), r: "لغزان منفصلان — كل لغز كلمة", x: a.x + "\n" + b.x, m: "",
      dbl: [{ pics: a.pics, a: a.a, alt: a.alt }, { pics: b.pics, a: b.a, alt: b.alt }],
      h: ["لغزان منفصلان، كل واحد كلمة", "الأول: " + a.h[2], "الثاني: " + b.h[2], "الأول: " + a.h[3], "الثاني: " + b.h[3]] };
  }
  function byId(id) { if (id.indexOf("d:") === 0) return pairOf(id); var a = allPuzzles(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function catOf(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return { id: id, name: id, icon: "❔" }; }
  function lvlName(l) { return l === 1 ? "سهل" : l === 2 ? "متوسط" : l === 3 ? "صعب" : "خبير"; }
  function shuffle(a) { return AU.shuffle(a); }

  /* ---------------- state ---------------- */
  var KEY = "sw_host_v1";
  function newCode() { return String(10000 + Math.floor(Math.random() * 90000)); }
  function newKey() { return window.WshNet.rid(); } // سر مقدم 128-bit من crypto
  var S = Store.get(KEY, null);
  if (!S || typeof S !== "object" || !Array.isArray(S.players)) S = null;
  else S.players = S.players.filter(function (p) { return p && typeof p === "object"; });
  if (!S) {
    var teams = JSON.parse(JSON.stringify(TEAM_DEF)), W = window.MAJLIS_WHO && MAJLIS_WHO();
    if (W && W.kind === "teams" && W.names.length >= 2) { teams[0].name = W.names[0]; teams[1].name = W.names[1]; }
    S = { code: newCode(), hostKey: newKey(), settings: JSON.parse(JSON.stringify(DEF)), teams: teams, players: [], phase: "lobby", used: [], queue: [], idx: 0, scores: [0, 0] };
  }
  S.settings = Object.assign({}, DEF, S.settings || {}); S.settings.pts = Object.assign({}, DEF.pts, S.settings.pts || {});
  // النقاط أرقام بس — قيمة خربانة بالتخزين كانت تطلع NaN/null بالشرح وتنحقن فيه كـHTML (نسخة 0.94)
  Object.keys(DEF.pts).forEach(function (k) { var v = S.settings.pts[k]; S.settings.pts[k] = typeof v !== "boolean" && v !== null && v !== "" && isFinite(+v) && +v >= 0 ? Math.round(+v) : DEF.pts[k]; });
  if (!Array.isArray(S.settings.cats)) S.settings.cats = [];
  S.settings.rounds = +S.settings.rounds >= 4 ? 5 : +S.settings.rounds >= 2 ? 3 : 1; // ١ أو ٣ أو ٥ (الأول لـ٢ أو ٣)
  if (typeof S.code !== "string" || !/^\d{5}$/.test(S.code)) S.code = newCode();
  if (!/^[0-9a-f]{32}$/.test(S.hostKey || "") || (S.hostKeyAt && Date.now() - S.hostKeyAt > 6 * 3600e3)) { S.hostKey = newKey(); S.hostKeyAt = Date.now(); }
  if (!Array.isArray(S.teams) || S.teams.length !== 2) S.teams = JSON.parse(JSON.stringify(TEAM_DEF));
  if (!Array.isArray(S.scores)) S.scores = [0, 0];
  if (!S.stats) S.stats = freshStats();
  if (!Array.isArray(S.used)) S.used = [];
  if (!Array.isArray(S.queue)) S.queue = [];
  if (!Array.isArray(S.locked)) S.locked = [];
  if (params.get("newroom") === "1") S.code = newCode();
  function freshStats() { return { correct: [0, 0], wrong: [0, 0], clean: [0, 0], steals: [0, 0], hints: [0, 0], skipped: 0, fast: {}, right: {} }; }
  function save() { Store.set(KEY, S); }

  var net = null, netStatus = "closed", hosts = {}, lastSeen = {}, rejectNote = "", hostFails = [], netOpen = false; // 21b: لا غرفة عند مجرد الفتح
  /* E2EE: مفتاح الغرفة على التلفزيون وفي fragment QR/رابط المقدّم فقط؛ غرفة قديمة فيها لاعبون تبقى غير مشفرة حتى غرفة جديدة */
  function ensureRoomKey(force) {
    if (window.WshNet.localOnly) { S.roomKey = null; return; }
    var expired = S.roomKeyAt && Date.now() - S.roomKeyAt > window.WshNet.keyTtlMs;
    if (!force && !expired && window.WshNet.validKey(S.roomKey)) { if (!S.roomKeyAt) S.roomKeyAt = Date.now(); return; }
    S.roomKey = window.WshNet.newKey(); S.roomKeyAt = Date.now(); // 21b: لا غرفة مكشوفة
  }
  /* تدوير بعد طرد: مفتاح غرفة وسر مقدم جديدان يُسلَّمان للباقين والمقدم الحالي
     عبر القناة القديمة ثم تُعاد الغرفة بهما — المطرود لا يعود بمفتاحه. */
  function rotateRoomKey() {
    if (!window.WshNet.validKey(S.roomKey) || !net) return;
    var nk = window.WshNet.newKey(), nh = newKey(); if (!nk) return;
    S.players.forEach(function (p) { try { net.send(p.id, { t: "rekey", key: nk }); } catch (e) {} });
    Object.keys(hosts).forEach(function (pid) { try { net.send(pid, { t: "rekey", key: nk, host: nh }); } catch (e) {} });
    setTimeout(function () { S.roomKey = nk; S.roomKeyAt = Date.now(); S.hostKey = nh; S.hostKeyAt = Date.now(); hosts = {}; save(); startNet(); render(); broadcast(); }, 900);
  }
  ensureRoomKey(params.get("newroom") === "1");
  if (window.WshNet.identityReady) window.WshNet.identityReady.then(function () { try { render(); } catch (e) {} }); // QR يحمل بصمة المضيف متى جهزت الهوية
  function openRoom() {
    if (netOpen) { render(); return; }
    netOpen = true; ensureRoomKey(false); save(); startNet(); render();
  }
  function startNet() {
    if (!netOpen) return;
    if (!window.WshNet.localOnly && !window.WshNet.validKey(S.roomKey)) {
      if (net) net.close(); net = null; netStatus = "error";
      rejectNote = "⛔ بلا مفتاح تشفير ما نفتح قناة مكشوفة — جرّبوا متصفحًا حديثًا.";
      renderStatus(); return;
    }
    if (net) net.close();
    net = window.WshNet.host("sw" + S.code, { key: S.roomKey, onMsg: onMsg, onLeave: onLeave, onStatus: function (st) { netStatus = st; renderStatus(); },
      onReject: function (r) { rejectNote = r.reason === "plain" ? "⚠️ رسالة غير مشفرة انرفضت — صاحبها دخل بالرمز فقط؛ يمسح QR." : "⚠️ رسالة بمفتاح خاطئ انرفضت — صاحبها على رابط غرفة ثانية؛ يمسح QR الحالي."; renderStatus(); },
      onConflict: function () { if (S.players.length) return; S.code = newCode(); ensureRoomKey(true); save(); startNet(); render(); } });
  }

  function mode() { return S.settings.mode; }
  function player(id) { for (var i = 0; i < S.players.length; i++) if (S.players[i].id === id) return S.players[i]; return null; }
  function curPz() { return S.pz ? byId(S.pz) : null; }
  function isFinalRound() { return S.settings.finalRound && S.queue.length > 1 && (!S.rtotal || S.round >= S.rtotal) && S.idx === S.queue.length - 1 && !S.tbr && mode() !== "double"; }
  function hintsMax() { return (mode() === "speed" || mode() === "nohints") ? 0 : Math.min(MAXH, S.settings.hints); }
  function secFor() { return mode() === "speed" ? Math.min(S.settings.sec, 15) : S.settings.sec; }
  function teamMembers(t) { return S.players.filter(function (p) { return p.team === t; }); }
  function smallestTeam() { return teamMembers(0).length <= teamMembers(1).length ? 0 : 1; }

  /* ---------------- messages ---------------- */
  function onMsg(pid, m) {
    if (!m || typeof m !== "object") return;
    lastSeen[pid] = Date.now();
    if (m.t === "hello" && m.host) {
      if (!window.WshNet.secretEq(String(m.host), S.hostKey)) {
        var nowH = Date.now(); hostFails = hostFails.filter(function (t) { return nowH - t < 60000; });
        if (hostFails.length < 10) { hostFails.push(nowH); net.send(pid, { t: "kicked" }); } // حدّ محاولات تخمين سر المقدم
        return;
      }
      hosts[pid] = true; sendHost(pid); return;
    }
    if (hosts[pid]) {
      if (m.t === "cmd") exec(String(m.a || ""), m.v, "host");
      else sendHost(pid);
      return;
    }
    var p = player(pid);
    if (m.t === "hello") {
      var name = String(m.name || "").replace(/\s+/g, " ").trim().slice(0, 16), av = String(m.av || "🙂").slice(0, 4), tm = +m.team === 1 ? 1 : +m.team === 0 ? 0 : -1;
      if (!name) return;
      if (!p) {
        if (S.kicked && S.kicked.indexOf(pid) >= 0) { net.send(pid, { t: "kicked" }); return; }
        if (S.players.length >= 16) { net.send(pid, { t: "full", n: 16 }); return; } // سقف غرفة (v208)
        var k = 2, base = name; while (S.players.some(function (x) { return x.name === name; })) name = base + " " + k++;
        p = { id: pid, name: name, av: av, color: PCOLORS[S.players.length % PCOLORS.length], team: tm < 0 ? smallestTeam() : tm, online: true, right: 0 };
        S.players.push(p); sfx.join(); save(); render(); broadcast();
      } else { var was = p.online; p.online = true; p.av = av || p.av; if (tm >= 0 && S.phase === "lobby") p.team = tm; if (!was) { render(); broadcast(); } }
      sendTo(p); return;
    }
    if (!p) { net.send(pid, { t: "who" }); return; }
    if (!p.online) { p.online = true; render(); }
    if (m.t === "ping") { sendTo(p); return; }
    if (m.t === "team" && (+m.team === 0 || +m.team === 1)) { if (S.phase === "lobby") { p.team = +m.team; save(); render(); } broadcast(); return; } // لا تبديل فريق أثناء اللعب (v208)
    if (m.t === "buzz") { buzz(p.team, p); return; }
  }
  function onLeave(pid) { var p = player(pid); if (p) { p.online = false; render(); } delete hosts[pid]; }
  setInterval(function () {
    var now = Date.now(), ch = false;
    S.players.forEach(function (p) { if (p.online && now - (lastSeen[p.id] || 0) > 15000) { p.online = false; ch = true; } });
    if (ch) render();
  }, 5000);

  /* ---------------- views sent to phones ---------------- */
  function cdLeft() { if (!S.cdEnd) return 0; return S.paused ? (S.cdLeft || 0) : Math.max(0, S.cdEnd - Date.now()); }
  function inCd() { return !!S.cdEnd && (S.paused ? (S.cdLeft || 0) > 0 : Date.now() < S.cdEnd); }
  function timeLeft() { if (!S.timer) return 0; return Math.max(0, (S.paused ? S.timer.left : Math.max(0, S.timer.endsAt - Date.now())) - cdLeft()); }
  function setTimer(sec) { S.timer = { endsAt: Date.now() + sec * 1000, total: sec * 1000, left: sec * 1000 }; }
  function canBuzzTeam(t) { return S.phase === "play" && !S.paused && !inCd() && ((S.st === "think" && S.locked.indexOf(t) < 0) || (S.st === "steal" && S.stealTeam === t)); }
  function baseView() {
    return { phase: S.phase, st: S.st || "", code: S.code, paused: !!S.paused, idx: S.idx, total: S.queue.length, scores: S.scores.slice(),
      teams: S.teams.map(function (t) { return { name: t.name, color: t.color, icon: t.icon }; }), left: timeLeft(), tot: S.timer ? S.timer.total : 0,
      buzz: S.buzz ? { name: S.buzz.name, team: S.buzz.team } : null, steal: S.st === "steal" ? S.stealTeam : -1, locked: S.locked.slice(), result: S.result || null, mode: mode(), final: isFinalRound(), round: S.round || 1, rtotal: S.rtotal || 1, rscores: S.rscores || [], rwins: S.rwins || [0, 0], cd: Math.ceil(cdLeft() / 1000), fin: S.phase === "final" ? finView() : null };
  }
  function finView() { // ملخص النهاية للجوالات: نفس اللي على التلفزيون (مجموع الجولات وعدد الفوز، والتعادل)
    var L = leaders(), multi = (S.rtotal || 1) > 1 && (S.rscores || []).length, win = S.tie && S.tie.win != null ? S.tie.win : L.length === 1 ? L[0] : -1;
    return { tot: multi ? totals() : S.scores.slice(), wins: multi ? (S.rwins || [0, 0]).slice() : null, win: win, tied: L.length > 1 && !S.tie, canRound: (S.tbr || 0) < 3, note: S.tie ? S.tie.note : "" };
  }
  function viewFor(p) {
    var v = baseView(); v.t = "state"; v.me = { name: p.name, av: p.av, team: p.team }; v.can = canBuzzTeam(p.team);
    if (S.phase === "lobby") v.players = S.players.length;
    return v;
  }
  function hostView() {
    var v = baseView(), pz = curPz(); v.t = "hstate"; v.hints = S.hints || 0; v.maxHints = hintsMax(); v.picsShown = S.picsShown || 0; v.tbr = S.tbr || 0;
    v.pts = { first: ptsNow("first"), steal: ptsNow("steal") };
    if (pz) v.pz = { pics: pz.pics, dbl: pz.dbl || null, a: pz.a, alt: pz.alt, r: pz.r, x: pz.x, h: pz.h, cat: catOf(pz.c).icon + " " + catOf(pz.c).name, l: pz.l, pat: pz.pat || "", combo: pz.combo || [] };
    v.members = [teamMembers(0).length, teamMembers(1).length];
    return v;
  }
  function sendTo(p) { if (net && p) net.send(p.id, viewFor(p)); }
  function sendHost(pid) { if (net) net.send(pid, hostView()); }
  function broadcast() { S.players.forEach(sendTo); Object.keys(hosts).forEach(sendHost); }
  setInterval(function () { if (S.phase === "play") broadcast(); }, 4000);

  /* ---------------- game flow ---------------- */
  function pool() {
    var cats = S.settings.cats, lv = S.settings.level, dbl = mode() === "double";
    return bank().filter(function (p) { return (!!p.dbl) === dbl && (!cats.length || cats.indexOf(p.c) >= 0) && (!lv || dbl || p.l === lv); });
  }
  function buildQueue() {
    if (mode() === "double") {
      var cs = S.settings.cats, singles = shuffle(bank().filter(function (p) { return !p.dbl && (!cs.length || cs.indexOf(p.c) >= 0); })), prs = [];
      for (var k = 0; k + 1 < singles.length && prs.length < S.settings.n; k += 2) prs.push("d:" + singles[k].id + "~" + singles[k + 1].id);
      return prs;
    }
    var n = S.settings.n, all = pool(), fresh = all.filter(function (p) { return S.used.indexOf(p.id) < 0; });
    if (fresh.length < n) { S.used = S.used.filter(function (id) { return !all.some(function (p) { return p.id === id; }); }); fresh = all.slice(); }
    var pick = [];
    if (!S.settings.level && mode() !== "double") {
      // مختلط: يبدأ سهل فعلًا ويصعب تدريجياً (٢٠٪ سهل، ٤٠٪ متوسط، ٣٠٪ صعب، ١٠٪ خبير — تجربة 24)
      var want = { 1: Math.round(n * .2), 2: Math.round(n * .4), 3: Math.round(n * .3), 4: 0 }; want[4] = Math.max(0, n - want[1] - want[2] - want[3]);
      [4, 3, 2, 1].forEach(function (l) { var f = shuffle(fresh.filter(function (p) { return p.l === l; })); pick = pick.concat(f.slice(0, want[l])); });
      if (pick.length < n) { var left = shuffle(fresh.filter(function (p) { return pick.indexOf(p) < 0; })); pick = pick.concat(left.slice(0, n - pick.length)); }
      /* ترتيب ثابت بالمستوى فقط: داخل المستوى ترتيب shuffle السابق (Fisher–Yates)
         منتظم؛ مقارن sort عشوائي كان يوزّع بغير انتظام (عدالة 4.8) */
      pick.sort(function (a, b) { return a.l - b.l; });
    } else pick = shuffle(fresh).slice(0, n);
    if (S.settings.finalRound && mode() !== "double" && pick.length > 2) { // آخر لغز: الأصعب
      var hard = pick.slice().sort(function (a, b) { return b.l - a.l; })[0];
      if (hard && hard !== pick[pick.length - 1]) { pick.splice(pick.indexOf(hard), 1); pick.push(hard); }
    }
    return pick.map(function (p) { return p.id; });
  }
  function startGame(manual) {
    if (!manual && S.players.length < 2) { toast("يلزم لاعبان على الأقل — أو اختاروا «بدون جوالات»"); return; }
    var q = buildQueue(); if (!q.length) { toast(bank().length ? "ما فيه ألغاز بهالإعدادات — غيّروا الفئات أو المستوى" : "بنك الألغاز فاضي — أضيفوا ألغاز من «إدارة الألغاز»"); return; }
    ui = null; moreOpen = false;
    S.queue = q; S.idx = 0; S.donePz = 0; S.ftb = null; S.scores = [0, 0]; S.round = 1; S.rtotal = S.settings.rounds || 1; S.rbase = [0, 0]; S.rscores = []; S.rwins = [0, 0]; S.stats = freshStats(); S.log = []; S.tie = null; S.tbr = 0; S.gameUid = Date.now(); S.phase = "play"; S.paused = false;
    S.players.forEach(function (p) { p.right = 0; });
    sfx.start(); loadPuzzle();
  }
  function loadPuzzle() {
    var id = S.queue[S.idx], pz = byId(id);
    if (!pz) { next(); return; }
    S.pz = id; S.st = "think"; S.hints = 0; S.buzz = null; S.conf = -1; S.confPen = null; S.locked = []; S.stealTeam = -1; S.result = null; S.paused = false; S.openAt = Date.now();
    S.picsShown = mode() === "progressive" ? 1 : pz.pics.length;
    if (S.used.indexOf(id) < 0) S.used.push(id);
    setTimer(secFor()); S.nextAt = 0; S.hold = false; S.cdLeft = 0; var cdMs = CD_MS > 0 && S.idx === 0 && (S.round || 1) <= 1 ? 3000 : CD_MS; S.cdEnd = cdMs > 0 ? Date.now() + cdMs : 0;
    if (S.cdEnd) { S.timer.endsAt += cdMs; S.timer.left += cdMs; S.openAt = S.cdEnd; tick.cdn = 0; } else sfx.whoosh();
    save(); render(); broadcast();
  }
  function bonusPts() { var w = S.settings.pts.bonus; return w == null ? 25 : +w; }
  function ptsNow(how) {
    var P = S.settings.pts, pz = curPz(), base;
    {
      base = Math.max(Math.round(P.first * .25), P.first - (S.hints || 0) * P.hint);
      if (mode() === "progressive" && pz) { var n = pz.pics.length; base = Math.round(base * (n > 1 ? 1 - .5 * ((S.picsShown || 1) - 1) / (n - 1) : 1)); }
    }
    if (how === "steal") base += P.bonus == null ? 25 : +P.bonus; // بونص: الفريق الأول أخطأ أو ما جاوب
    if (isFinalRound()) base *= 1.5; // أخيرة ×١٫٥ لا ×٢ (تجربة 24)
    return Math.max(5, Math.round(base / 5) * 5);
  }
  function buzz(team, p) {
    if (!canBuzzTeam(team)) return false;
    S.buzzFrom = S.st; S.thinkLeft = timeLeft();
    S.buzz = { pid: p ? p.id : "", team: team, name: p ? p.name : "فريق " + S.teams[team].name };
    S.st = "buzzed"; setTimer(ANS_MS / 1000);
    if (p) { var ms = Date.now() - (S.openAt || Date.now()); if (!S.stats.fast[p.name] || ms < S.stats.fast[p.name]) S.stats.fast[p.name] = ms; }
    sfx.buzz(); save(); render(); broadcast(); return true;
  }
  function accept(team) {
    if (S.phase !== "play" || (S.st === "reveal" && S.result && S.result.ok)) return; // بعد الكشف: يُسمح بالمنح اليدوي إذا ما أحد أخذ النقاط
    if (team == null) team = S.buzz ? S.buzz.team : -1; if (team < 0) { toast("اختاروا الفريق اللي يستحق النقطة"); return; }
    var how = (S.buzz ? S.buzzFrom : S.st) === "steal" || (S.stealTeam >= 0 && S.stealTeam === team && S.st === "steal") ? "steal" : "first";
    /* (2.10 متعة) «حجز واثق»: الفريق الحاجز يعلن ثقته قبل الجواب — صح ×١٫٥
       وغلط −٢٥. قرار مخاطرة حقيقي بدل حجز آمن دائمًا، وفرصة عودة للمتأخر. */
    var conf = S.conf === team && how === "first";
    var pts = ptsNow(how); if (conf) pts = Math.max(5, Math.round(pts * 1.5 / 5) * 5);
    S.scores[team] += pts; S.stats.correct[team]++;
    if (how === "steal") S.stats.steals[team]++; else if (!S.hints) S.stats.clean[team]++;
    S.stats.hints[team] += S.hints || 0;
    if (S.buzz && S.buzz.pid) { var p = player(S.buzz.pid); if (p) { p.right = (p.right || 0) + 1; S.stats.right[p.name] = (S.stats.right[p.name] || 0) + 1; } }
    S.result = { ok: true, team: team, pts: pts, how: how, conf: conf }; S.conf = -1; S.log.push({ id: S.pz, team: team, pts: pts, how: how, hints: S.hints || 0 });
    S.st = "reveal"; S.timer = null; S.buzz = null; armNext(); sfx.truth(); confetti(false); save(); render(); broadcast();
  }
  function reject() {
    if (S.st === "steal" && S.phase === "play") { var stl = S.stealTeam; if (stl >= 0) { S.stats.wrong[stl]++; if (S.locked.indexOf(stl) < 0) S.locked.push(stl); } sfx.wrong(); revealNow(); return; }
    if (S.st !== "buzzed" || !S.buzz) return;
    var t = S.buzz.team, from = S.buzzFrom; S.stats.wrong[t]++; S.locked.push(t); S.buzz = null; sfx.wrong();
    if (S.conf === t && from !== "steal") { S.scores[t] = Math.max(0, S.scores[t] - 25); S.confPen = { team: t, pts: 25 }; toast("حجز واثق وغلط — −25 من فريق " + S.teams[t].name + " 🔥"); }
    S.conf = -1;
    if (from === "steal" || S.locked.length >= 2) { revealNow(); return; }
    giveSteal(1 - t, true);
  }
  function giveSteal(team, silent) {
    S.stealTeam = team; S.st = "steal"; S.buzz = null; if (S.locked.indexOf(1 - team) < 0) S.locked.push(1 - team);
    setTimer(Math.min(secFor(), 20)); if (!silent) sfx.pop(); save(); render(); broadcast();
  }
  function reopen() {
    if (S.st !== "buzzed") return;
    S.st = S.buzzFrom || "think"; S.buzz = null; S.conf = -1; S.timer = { endsAt: Date.now() + (S.thinkLeft || 10000), total: S.timer ? Math.max(S.timer.total, S.thinkLeft || 10000) : (S.thinkLeft || 10000), left: S.thinkLeft || 10000 };
    sfx.pop(); save(); render(); broadcast();
  }
  function armNext() { S.cdEnd = 0; S.hold = false; S.nextAt = NEXT_MS > 0 && S.idx + 1 < S.queue.length ? Date.now() + NEXT_MS : 0; }
  function revealNow() { if (S.st === "reveal") return; S.result = S.result && S.result.ok ? S.result : { ok: false }; S.st = "reveal"; S.timer = null; S.buzz = null; armNext(); save(); render(); broadcast(); }
  function skip() { S.stats.skipped++; next(); }
  function redo() {
    if (S.confPen) { S.scores[S.confPen.team] += S.confPen.pts; S.confPen = null; }
    var r = S.result; if (r && r.ok) { S.scores[r.team] = Math.max(0, S.scores[r.team] - r.pts); S.stats.correct[r.team] = Math.max(0, S.stats.correct[r.team] - 1); if (r.how === "steal") S.stats.steals[r.team] = Math.max(0, S.stats.steals[r.team] - 1); S.log.pop(); }
    loadPuzzle(); toast("أُعيد اللغز من البداية");
  }
  function next() {
    S.idx++;
    if (S.idx >= S.queue.length) { if (S.ftb) finalTb(); else if ((S.rtotal || 1) > 1) roundEnd(); else finish(); return; }
    loadPuzzle();
  }
  /* نهاية جولة (مو آخر جولة): شاشة نتيجة الجولة ثم «الجولة التالية» */
  function needWins() { return Math.floor((S.rtotal || 1) / 2) + 1; }
  function roundEnd() {
    var a = S.scores[0], b = S.scores[1];
    if (a === b && (S.tbr || 0) < 3) { var n0 = S.tbr || 0; tieRound(); if ((S.tbr || 0) > n0) return; } // تعادل بالجولة: لغز حسم
    S.rscores = (S.rscores || []).concat([[a, b]]); S.rwins = S.rwins || [0, 0];
    var w = a === b ? -1 : a > b ? 0 : 1; if (w >= 0) S.rwins[w]++;
    if (S.rwins[0] >= needWins() || S.rwins[1] >= needWins() || S.round >= S.rtotal) { finish(); return; }
    S.phase = "roundend"; S.st = "roundend"; S.timer = null; S.paused = false; S.pz = null; S.buzz = null; S.result = null;
    if (w >= 0) sfx.win(); save(); render(); broadcast(); // جولة صفرية/متعادلة بلا فائز: لا صوت فوز
  }
  function nextRound() {
    if (S.phase !== "roundend") return;
    S.round = (S.round || 1) + 1; S.scores = [0, 0]; S.rbase = [0, 0]; S.tbr = 0; S.donePz = (S.donePz || 0) + S.queue.length; S.queue = buildQueue(); // عدد ألغاز الجولات السابقة لملخص النهاية
    if (!S.queue.length) { toast("ما بقي ألغاز كافية"); finish(); return; }
    S.idx = 0; S.phase = "play"; S.paused = false; sfx.start(); loadPuzzle();
  }
  function hint() {
    if (inCd()) return;
    if (S.st === "buzzed" || S.st === "steal") { toast("التلميحات تتوقف بعد ما أحد يحجز الإجابة"); return; }
    if (S.phase !== "play" || S.st === "reveal" || (S.hints || 0) >= hintsMax()) { if (hintsMax() === 0) toast("التلميحات مقفلة في هذا الوضع"); return; }
    S.hints = (S.hints || 0) + 1; sfx.pop(); save(); render(); broadcast();
  }
  function nextPic() { var pz = curPz(); if (pz && S.st !== "reveal" && S.picsShown < pz.pics.length) { S.picsShown++; sfx.whoosh(); save(); render(); broadcast(); } }
  function adjust(t, d) { S.scores[t] = Math.max(0, S.scores[t] + d); save(); render(); broadcast(); }
  function togglePause() {
    if (!S.timer) { if (!S.paused) S.nxLeft = S.nextAt ? Math.max(0, S.nextAt - Date.now()) : 0; else if (S.nextAt) S.nextAt = Date.now() + (S.nxLeft || 0); S.paused = !S.paused; save(); render(); broadcast(); return; }
    if (!S.paused) S.cdLeft = S.cdEnd ? Math.max(0, S.cdEnd - Date.now()) : 0; else if (S.cdLeft) { S.cdEnd = Date.now() + S.cdLeft; S.cdLeft = 0; }
    if (S.paused) { S.paused = false; S.timer.endsAt = Date.now() + S.timer.left; } else { S.timer.left = Math.max(0, S.timer.endsAt - Date.now()); S.paused = true; }
    save(); render(); broadcast();
  }

  /* ---------------- end of game ---------------- */
  function totals() { var t = [0, 0]; (S.rscores || []).forEach(function (r) { t[0] += r[0]; t[1] += r[1]; }); return t; }
  function leaders() {
    if ((S.rtotal || 1) > 1 && (S.rscores || []).length) {
      var w = S.rwins || [0, 0], t = totals();
      if (w[0] !== w[1]) return [w[0] > w[1] ? 0 : 1];
      if (t[0] !== t[1]) return [t[0] > t[1] ? 0 : 1];
      return t[0] > 0 ? [0, 1] : [];
    }
    var top = Math.max(S.scores[0], S.scores[1]); return top > 0 ? [0, 1].filter(function (i) { return S.scores[i] === top; }) : []; }
  function finalTb() {
    var g0 = S.scores[0] - S.ftb[0], g1 = S.scores[1] - S.ftb[1]; S.scores = S.ftb; S.ftb = null;
    if (g0 !== g1) { var w = g0 > g1 ? 0 : 1; S.tie = { win: w, note: "⚔️ " + S.teams[w].name + " حسمها بلغز الحسم" }; }
    finish();
  }
  function finish() {
    if (S.ftb) { S.scores = S.ftb; S.ftb = null; } // «إنهاء» وسط لغز الحسم: ترجع النتيجة كما كانت
    S.phase = "final"; S.st = "end"; S.timer = null; S.paused = false; S.pz = null; S.buzz = null;
    recordHonor(); save(); render(); broadcast(); if (leaders().length === 1) { sfx.win(); confetti(true); } // (2.10 عدالة) صفر قادة (صفر الكل) ما يحتفل: كان الشرط يشمله
  }
  function recordHonor() {
    var H = window.MAJLIS_HONOR; if (!H) return;
    var st = S.stats, rows = S.teams.map(function (t, i) { return { name: t.name, clean: st.clean[i], steals: st.steals[i] }; });
    var a1 = H.top(rows, function (x) { return x.name; }, function (x) { return x.clean; }, 0), a2 = H.top(rows, function (x) { return x.name; }, function (x) { return x.steals; }, 0);
    var fast = H.top(Object.keys(st.fast).map(function (n) { return { name: n, ms: st.fast[n] }; }), function (x) { return x.name; }, function (x) { return x.ms; }, null, true);
    var star = H.top(Object.keys(st.right).map(function (n) { return { name: n, c: st.right[n] }; }), function (x) { return x.name; }, function (x) { return x.c; }, 0);
    var aw = [a1 && { icon: "🧠", title: "ألمع فريق", who: a1.who, note: a1.v + " من أول محاولة" }, a2 && { icon: "🥷", title: "سرّاق الإجابات", who: a2.who, note: a2.v + " سرقة" }, fast && { icon: "⚡", title: "أسرع حجز", who: fast.who, note: (fast.v / 1000).toFixed(1) + " ث" }, star && { icon: "🌟", title: "نجم اللعبة", who: star.who, note: star.v + " إجابة" }].filter(Boolean);
    S.awardsCache = aw;
    H.record({ game: "sw", uid: "sw" + S.gameUid, winner: S.tie && S.tie.win != null ? S.teams[S.tie.win].name : null, standings: S.teams.map(function (t, i) { return { name: t.name, score: (S.rtotal || 1) > 1 ? totals()[i] : S.scores[i] }; }), awards: aw });
  }
  function tieRound() {
    if ((S.tbr || 0) >= 3) return;
    var fresh = bank().filter(function (p) { return !p.dbl && S.used.indexOf(p.id) < 0; }), hard = shuffle(fresh.filter(function (p) { return p.l === 4; }));
    var pz = (hard.length ? hard : shuffle(fresh))[0] || shuffle(bank().filter(function (p) { return !p.dbl; }))[0];
    if (!pz) { toast("ما فيه ألغاز للحسم"); return; }
    if (S.phase === "final" && (S.rtotal || 1) > 1) S.ftb = S.scores.slice(); // حسم بعد نهاية مباراة الجولات: نقاط اللغز نفسه هي اللي تحسم
    S.tbr = (S.tbr || 0) + 1; S.queue.push(pz.id); S.idx = S.queue.length - 1; S.phase = "play"; S.tie = null; loadPuzzle(); toast("⚔️ لغز الحسم!");
  }
  function tieStat() {
    var st = S.stats, L = leaders(), items = L.map(function (i) { return { i: i, name: S.teams[i].name, clean: st.clean[i], correct: st.correct[i] }; });
    var d = MAJLIS_TIE.decide(items, function (x) { return x.name; }, [{ label: "أكثر إجابات من أول محاولة بدون تلميحات", get: function (x) { return x.clean; } }, { label: "أكثر إجابات صحيحة", get: function (x) { return x.correct; } }]);
    S.tie = { note: d.note, win: d.winner ? d.winner.i : null }; recordHonor(); save(); render(); broadcast(); if (d.winner) { sfx.win(); confetti(true); }
  }

  /* ---------------- commands (TV buttons and host phone) ---------------- */
  function exec(a, v, from) {
    switch (a) {
      case "start": startGame(false); break;
      case "start-manual": startGame(true); break;
      case "pause": if (S.phase === "play") togglePause(); break;
      case "nextround": nextRound(); break;
      case "hold": if (S.phase === "play" && S.st === "reveal") { S.hold = !S.hold; S.nextAt = S.hold || NEXT_MS <= 0 || S.idx + 1 >= S.queue.length ? 0 : Date.now() + NEXT_MS; save(); render(); broadcast(); } break;
      case "hint": hint(); break;
      case "pic": nextPic(); break;
      case "conf": if (S.phase === "play" && S.st === "buzzed" && S.buzz) { S.conf = S.conf === S.buzz.team ? -1 : S.buzz.team; sfx.pop(); save(); render(); broadcast(); } break;
      case "accept": accept(v == null || v === "" ? null : +v); break;
      case "reject": reject(); break;
      case "steal": if (S.st === "buzzed") { var t = S.buzz.team; if (S.conf === t) { S.scores[t] = Math.max(0, S.scores[t] - 25); S.confPen = { team: t, pts: 25 }; } S.conf = -1; S.locked.push(t); S.buzz = null; giveSteal(1 - t); } else if (S.st === "think") giveSteal(+v >= 0 ? +v : 0); break;
      case "reopen": reopen(); break;
      case "reveal": if (S.phase === "play") revealNow(); break;
      case "skip": if (S.phase === "play") skip(); break;
      case "redo": if (S.phase === "play") redo(); break;
      case "next": if (S.phase === "play" && S.st === "reveal") next(); break;
      case "adj": adjust(+String(v).split(":")[0], +String(v).split(":")[1] || 0); break;
      case "award": if (S.phase === "play" && !(S.result && S.result.ok)) accept(+v); break;
      case "buzzm": buzz(+v, null); break;
      case "again": S.phase = "lobby"; S.timer = null; save(); startGame(S.players.length < 2); break;
      case "end": finish(); break;
      case "tie-round": tieRound(); break;
      case "tie-stat": tieStat(); break;
      case "tie-share": S.tie = { note: "🤝 تعادل — الفوز مشترك", win: null }; recordHonor(); save(); render(); broadcast(); break;
    }
  }
  function tick() {
    if (S.phase === "play" && S.st === "reveal" && S.nextAt && !S.paused && !S.hold) {
      var nl = S.nextAt - Date.now(); if (nl <= 0) { S.nextAt = 0; next(); return; }
      var nb = $("#nx b"); if (nb) nb.textContent = Math.ceil(nl / 1000); return;
    }
    if (S.phase !== "play" || S.paused || !S.timer) return;
    if (S.cdEnd) {
      var cl = S.cdEnd - Date.now();
      if (cl <= 0) { S.cdEnd = 0; S.openAt = Date.now(); sfx.whoosh(); save(); render(); broadcast(); return; }
      var cn = Math.ceil(cl / 1000); if (cn !== tick.cdn) { tick.cdn = cn; sfx.tick(); render(); }
      return;
    }
    var left = timeLeft();
    if (mode() === "progressive" && S.st === "think") {
      var pz = curPz(), n = pz ? pz.pics.length : 1, el = S.timer.total - left, sh = Math.min(n, 1 + Math.floor(el / (S.timer.total / n)));
      if (sh > S.picsShown) { S.picsShown = sh; sfx.whoosh(); save(); render(); broadcast(); return; }
    }
    if (left <= 0) {
      if (S.st === "buzzed") { reject(); return; }
      if (S.st === "think" || S.st === "steal") { toast("⏰ انتهى الوقت"); sfx.wrong(); revealNow(); return; }
    }
    var ring = $("#ring"); if (ring) { ring.style.setProperty("--p", (left / (S.timer.total || 1)).toFixed(4)); ring.classList.toggle("hot", left < 6000); var b = ring.querySelector("b"); if (b) b.textContent = Math.ceil(left / 1000); }
    if (left < 6000 && left > 0 && Math.ceil(left / 1000) !== tick.last) { tick.last = Math.ceil(left / 1000); sfx.tick(); }
  }

  /* ---------------- TV rendering ---------------- */
  function joinBase() { return window.WshNet.validJoinBase(S.settings.joinBase) || (location.origin + location.pathname); }
  function extra() { var l = params.get("local"); return l ? "&local=1" : ""; }
  function joinUrl() { return window.WshNet.invite(joinBase() + "?room=" + S.code + extra(), S.roomKey); }
  function hostUrl() { var u = window.WshNet.invite(joinBase() + "?room=" + S.code + extra(), S.roomKey); return u + (u.indexOf("#") >= 0 ? "&" : "#") + "host=" + S.hostKey; } // سر المقدّم في الـfragment أيضاً لا query
  function qrSvg(text) { return AU.qrSvg(text, 6, 24); }
  function statusText() {
    var t = { online: "🟢 الغرفة جاهزة", connecting: "🟡 جاري تجهيز الغرفة… (تأكد أن التلفزيون متصل بالإنترنت)", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال…", offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، جاري المحاولة", taken: "🟡 الرمز مستخدم، جاري المحاولة…", local: "🟢 وضع النوافذ المحلية", unsupported: "🔴 المتصفح لا يدعم الاتصال", error: "🔴 تعذّر تجهيز الغرفة", closed: "⚪ الغرفة مغلقة — افتحوها متى ما بغيتوا الجوالات تدخل" }[netStatus] || "";
    return t ? (netOpen ? t + " · " + window.WshNet.encLabel(S.roomKey, undefined, true) : t) + (rejectNote ? " " + rejectNote : "") : "";
  }
  function renderStatus() { var el = $("#net"); if (el) el.textContent = statusText(); }
  /* 2.12: رسم أصلي (SW_ART) بدل الإيموجي متى وُجد، وشارة موضع الجزء
     (بداية/وسط/نهاية) فوق كل صورة — قاعدة التركيب معلنة لا تخمين. */
  function picHtml(p, i, cap, hidden, pos) {
    if (hidden) return '<div class="sw-pic hid" style="--i:' + i + '"><span class="e">❔</span></div>';
    var art = p.art && window.SW_ART && window.SW_ART[p.art];
    var inner = p.img ? '<img src="' + esc(p.img) + '" alt="' + esc(p.d || "") + '">'
      : art ? '<span class="e" style="display:block;width:84%;height:84%">' + art.replace("<svg ", '<svg width="100%" height="100%" ') + "</span>"
      : '<span class="e">' + esc(p.e) + "</span>";
    var badge = pos && !cap ? '<span style="position:absolute;top:.35em;inset-inline-start:.35em;font-size:clamp(10px,calc(var(--s,12vw)*.1),18px);font-weight:900;background:rgba(17,24,39,.78);color:#fff;border-radius:999px;padding:.12em .6em;line-height:1.3">' + esc(pos) + "</span>" : "";
    return '<div class="sw-pic" style="--i:' + i + '">' + inner + badge + (cap && p.d ? "<small>" + esc(p.d) + "</small>" : "") + "</div>";
  }
  function rowHtml(pics, shown, cap, mark) {
    var h = pics.map(function (p, i) {
      var pos = i === 0 ? "بداية" : i === pics.length - 1 ? "نهاية" : "وسط";
      return (i ? '<span class="sw-op">+</span>' : "") + picHtml(p, i, cap, i >= shown, pos);
    }).join("");
    return '<div class="sw-row n' + (pics.length + 1) + '">' + h + '<span class="sw-op eq">=</span><div class="sw-pic q' + (mark ? " ok" : "") + '"><span class="e">' + (mark ? "✔" : "؟") + "</span></div></div>";
  }
  function medals(i) {
    var m = S.rtotal || 1; if (m < 2) return "";
    var need = needWins(), w = (S.rwins || [0, 0])[i], h = "";
    for (var k = 0; k < need; k++) h += '<i class="' + (k < w ? "on" : "") + '">' + (k < w ? "🏆" : "○") + "</i>";
    return '<div class="rw" title="الجولات اللي فازوا فيها">' + h + "</div>";
  }
  function teamCard(i) {
    var t = S.teams[i], buzzed = S.buzz && S.buzz.team === i, steal = S.st === "steal" && S.stealTeam === i, locked = S.locked.indexOf(i) >= 0 && S.st !== "reveal";
    var won = S.result && S.result.ok && S.result.team === i;
    return '<div class="sw-team' + (buzzed ? " buzz" : "") + (steal ? " steal" : "") + (locked && !buzzed ? " locked" : "") + (won ? " won" : "") + '" style="--c:' + t.color + '"><span class="ti">' + t.icon + '</span><b class="tn">' + esc(t.name) + '</b>' + medals(i) + '<div class="ts">' + S.scores[i] + '</div><small>' + teamMembers(i).length + " لاعبين</small>" +
      (buzzed ? '<span class="tag">🔔 حجز</span>' : steal ? '<span class="tag">🎯 دوره</span>' : locked ? '<span class="tag off">❌ أخطأ</span>' : "") + "</div>";
  }
  function topbar() {
    var pz = curPz(), c = pz ? catOf(pz.c) : null;
    return '<header class="bar"><div class="bar-r"><span class="logo-s">تحدي الصور</span>' +
      (S.phase === "play" && !ui ? (S.tbr ? '<span class="pill hot">⚔️ لغز الحسم</span>' : isFinalRound() ? '<span class="pill hot">🔥 الجولة النهائية · نقاط ×١٫٥</span>' : "") : "") +
      '</div><div class="bar-l">' + '<span class="pill code" title="رمز الغرفة">🔑 ' + S.code + "</span>" +
      '<button class="btn sm" data-a="sound" aria-label="الصوت" aria-pressed="' + (S.settings.sound ? "true" : "false") + '">' + (S.settings.sound ? "🔊" : "🔇") + '</button><button class="btn sm" data-a="fs" aria-label="ملء الشاشة">⛶</button></div></header>';
  }
  function vLobby() {
    var url = joinUrl(), n = S.players.length;
    var pl = [0, 1].map(function (t) {
      var T = S.teams[t], ms = teamMembers(t);
      return '<div class="sw-lt" style="--c:' + T.color + '"><div class="lh"><span>' + T.icon + '</span><input class="tname" data-tname="' + t + '" maxlength="16" value="' + esc(T.name) + '" aria-label="اسم الفريق ' + (t + 1) + '"><b class="cnt">' + ms.length + "</b></div>" +
        '<div class="pgrid">' + (ms.length ? ms.map(function (p) { return '<div class="pcard" style="--c:' + p.color + '"><span class="pav">' + esc(p.av) + "</span><b>" + esc(p.name) + '</b><button class="tchip" data-a="swap" data-id="' + esc(p.id) + '" style="--t:' + S.teams[1 - t].color + '" title="نقله للفريق الثاني">↔</button>' + (p.online ? "" : '<small class="offl">غير متصل</small>') + '<button class="kick" data-a="kick" data-id="' + esc(p.id) + '" aria-label="إزالة">✕</button></div>'; }).join("") : '<p class="empty">بانتظار اللاعبين 📱</p>') + "</div></div>";
    }).join("");
    var st = S.settings, cats = st.cats.length ? st.cats.length + " مجالات" : "كل المجالات";
    return '<section class="lobby sw-lobby"><div class="join"><h1 class="title">تحدي <em>الصور</em></h1><p class="sub">اربطوا بين الصور… واحجزوا الإجابة قبل الفريق الثاني!</p>' +
      (netOpen ? '<div class="qr">' + qrSvg(url) + '</div><p class="howjoin">امسح الرمز بكاميرا الجوال (فيه مفتاح التشفير) — الرقم تحت للتعريف فقط، ما يدخّل وحده</p><div class="codebig">' + S.code.split("").map(function (c) { return "<i>" + c + "</i>"; }).join("") + '</div><p class="url" dir="ltr">' + esc(url) + "</p>"
        : '<p class="howjoin">الغرفة ما انفتحت بعد — ما نتصل بأي خادم قبل ما تطلبون.</p><button class="btn go big" data-a="openroom">📱 افتحوا غرفة الجوالات</button>') +
      '<p class="net" id="net">' + statusText() + "</p></div>" +
      '<div class="side"><div class="lhead"><button class="btn" data-a="ui-setup">→ رجوع للإعدادات</button></div>' +
      '<div class="sw-teams2">' + pl + "</div>" +
      '<div class="lfoot"><span class="summary">' + MODES[st.mode].name + " · " + st.n + " ألغاز · " + (st.level ? lvlName(st.level) : "صعوبة تدريجية") + " · " + cats + " · " + st.sec + " ث · تلميحات " + (st.mode === "speed" || st.mode === "nohints" ? "٠" : st.hints) + "</span>" +
      '<div class="row"><button class="btn" data-a="settings">⚙️ إعدادات سريعة</button><button class="btn" data-a="hostlink">📱 لوحة المقدّم</button>' + MAJLIS_HOWTO.button("sw", "sm") + '<button class="btn go big" data-a="start"' + (n < 2 ? " disabled" : "") + '>ابدأ اللعب ▶</button><button class="btn sm ghost" data-a="start-manual">▶ بدون جوالات (حجز يدوي)</button></div></div></div></section>';
  }
  function vPlay() {
    var pz = curPz(); if (!pz) return '<section class="stage"><p class="kicker">…</p></section>';
    var rev = S.st === "reveal", prog = mode() === "progressive", shown = prog && !rev ? S.picsShown : 999, left = timeLeft(), tot = S.timer ? S.timer.total : 1;
    var puz;
    if (pz.dbl) puz = '<div class="sw-dbl">' + pz.dbl.map(function (g, gi) { return '<div class="sw-g">' + rowHtml(g.pics, shown, rev, rev) + (rev ? '<div class="sw-gans">' + esc(g.a) + "</div>" : "") + "</div>"; }).join("") + "</div>";
    else puz = rowHtml(pz.pics, shown, rev, rev);
    var info = "";
    /* 2.12: المجال والنمط وعدد الحروف معلومات معلنة من البداية (لا تُشترى بتلميح) */
    var patLabel = (window.SW_PATTERNS && pz.pat && window.SW_PATTERNS[pz.pat]) || "بداية الأولى + نهاية الأخيرة";
    var ansLen = pz.len || String(pz.a || "").replace(/\s+/g, "").length;
    var blanks = String(pz.a || "").trim().split(/\s+/).map(function (w) { return new Array(w.length + 1).join("▢"); }).join(" ");
    var chip = "display:inline-flex;align-items:center;gap:.35em;font-weight:900;font-size:clamp(12px,1.5vw,20px);background:rgba(17,24,39,.82);color:#fff;border-radius:999px;padding:.28em .85em;line-height:1.35";
    var chips = rev ? "" : '<div style="display:flex;flex-wrap:wrap;gap:.45em;justify-content:center;padding:.2em 0" aria-label="معلومات اللغز">' +
      '<span style="' + chip + '">' + esc(catOf(pz.c).icon + " " + catOf(pz.c).name) + "</span>" +
      '<span style="' + chip + '">🧩 ' + esc(patLabel) + "</span>" +
      '<span style="' + chip + '" dir="rtl">' + blanks + " · " + ansLen + " حروف</span>" +
      '<span style="' + chip + '">' + esc(lvlName(pz.l)) + "</span></div>";
    if (S.cdEnd && !rev) { var cn = Math.max(1, Math.ceil(cdLeft() / 1000)); puz = '<div class="sw-cd" role="timer" aria-live="assertive"><span class="cd-n" key="' + cn + '">' + cn + "</span></div>"; }
    if (rev) {
      var r = S.result, who = r && r.ok ? "🎉 " + esc(S.teams[r.team].name) + " +" + r.pts + (r.conf ? " (حجز واثق ×١٫٥ 🔥)" : r.how === "steal" ? " (بونص)" : "") : "ما أحد جاوب 🤷";
      info = '<div class="sw-reveal"><div class="sw-answer">' + esc(pz.a) + '</div><p class="sw-x">' + esc(pz.x || "") + '</p><div class="sw-res ' + (r && r.ok ? "ok" : "no") + '">' + who + '</div>' + (S.nextAt && !S.hold ? '<p class="sw-nx" id="nx">اللغز التالي بعد <b>' + Math.max(1, Math.ceil((S.paused ? S.nxLeft || 0 : S.nextAt - Date.now()) / 1000)) + '</b> ث</p>' : S.hold ? '<p class="sw-nx">⏸ مثبّت — اضغطوا «اللغز التالي» وقت ما تبون</p>' : '') + '</div>';
    } else {
      var hs = (pz.h || []).slice(0, S.hints || 0);
      var ring = '<div class="ring" id="ring" style="--p:' + (left / tot).toFixed(4) + '"><b>' + Math.ceil(left / 1000) + "</b></div>";
      var mid;
      if (S.st === "buzzed" && S.buzz) mid = '<div class="sw-banner" style="--c:' + S.teams[S.buzz.team].color + '"><span class="bell">🔔</span><div><b>' + esc(S.buzz.name) + '</b><small>من فريق ' + esc(S.teams[S.buzz.team].name) + ' حجز الإجابة — قولوها بصوت عالٍ!</small></div></div>';
      else if (S.st === "steal") mid = '<div class="sw-banner steal" style="--c:' + S.teams[S.stealTeam].color + '"><span class="bell">🎯</span><div><b>دور فريق ' + esc(S.teams[S.stealTeam].name) + '</b><small>جاوبوا صح وتاخذون بونص +' + bonusPts() + '</small></div></div>';
      else mid = '<p class="kicker sw-k">' + (S.cdEnd ? "استعدّوا… اللغز ينكشف بعد العدّ ⏳" : S.players.length ? "ناقشوا مع فريقكم ثم احجزوا الإجابة من جوالكم 📱" : "ناقشوا مع فريقكم… أول فريق يجاوب، والمقدّم يضغط «🔔 اسم الفريق»") + (prog ? " · الصور تنكشف مع الوقت" : "") + "</p>";
      var note = '<aside class="sw-note" aria-label="دفتر التلميحات"><div class="sn-spiral" aria-hidden="true">' + new Array(15).join("<i></i>") + '</div><div class="sn-paper"><div class="sn-t">✎ التلميحات <small>' + hs.length + "/" + hintsMax() + "</small></div>" +
        (hs.length ? '<ol class="sn-l">' + hs.map(function (h, i) { return '<li class="hchip" style="--i:' + i + '"><b>' + (i + 1) + ".</b> <span>" + esc(h) + "</span></li>"; }).join("") + "</ol>" : '<p class="sn-e">لما يطلب المقدّم تلميح ينكتب هنا…</p>') + "</div></aside>";
      info = '<div class="sw-info"><div class="sw-mid">' + ring + mid + "</div>" + (hintsMax() > 0 ? note : "") + "</div>";
    }
    var seg = ""; for (var i = 0; i < S.queue.length; i++) seg += '<i class="' + (i < S.idx || (i === S.idx && rev) ? "done" : i === S.idx ? "cur" : "") + '"></i>';
    return '<section class="sw-play"><div class="sw-grid">' + teamCard(0) + '<div class="sw-center">' + chips + puz + info + "</div>" + teamCard(1) + '</div><div class="sw-prog" aria-label="تقدم الجولة">' + seg + "</div></section>";
  }
  /* ---------- الرئيسية وصفحة الإعداد (نفس تدفّق «حروف وألوف») ---------- */
  function vHome() {
    var inGame = S.phase === "play" || S.phase === "roundend";
    // «بيت اللعبة» الموحّد (نسخة 0.96 — MAJLIS_HOME في majlis.js)
    return '<section class="screen home sw-home mj-home" data-mjhome="sw"><div class="emoji-row mj-emb" aria-hidden="true"><span>🖼️</span><span>🧩</span></div>' +
      '<h1 class="logo mj-title">تحدي الصور<small>اربطوا الصور وركّبوا الكلمة</small></h1>' +
      '<p class="sub mj-sub">فريقان وصور! كل صورة تدل على كلمة، خذوا بداية الأولى ونهاية الأخيرة وركّبوا الإجابة، واحجزوا الإجابة قبل المنافس.</p>' +
      MAJLIS_HOME.acts({ key: "sw", wrap: "stack", resume: inGame ? { a: 'data-a="resume"', t: "كمّل المباراة (" + (S.phase === "roundend" ? "بين الجولتين" : "اللغز " + (S.idx + 1) + " من " + S.queue.length) + ")" } : null,
        start: { a: 'data-a="go"' }, more: [{ a: 'data-a="ui-setup"', t: "⚙️ الإعدادات" }] }) /* (1.00) «إدارة الألغاز» صارت داخل الإعدادات (تبويب الألغاز) */ + "</section>";
  }
  /* «طريقة اللعب» المصوّرة (نسخة 0.92 — MAJLIS_HOWTO في majlis.js) */
  MAJLIS_HOWTO.add("sw", {
    name: "تحدي الصور", icon: "🖼️", color: "#2f6f73", btn: "كيف نركّب الكلمة؟", peek: ["🖼️", "🧩", "🔔"], start: '.home [data-a="go"], [data-a="start"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h, st = S.settings, P = st.pts || {};
      return [
        { t: "كل صورة = كلمة 🖼️", p: "تطلع صور، وكل صورة تدل على كلمة. فكّروا مع فريقكم: وش الكلمة ورا كل صورة؟",
          art: h.r(h.v(h.e("🪡", "xl pop", 0) + h.p("ابرة", "", 0.7)) + h.e("➕", "sm", 1.2) + h.v(h.e("👥", "xl pop", 1.6) + h.p("فريق", "", 2.3)), "nw wide") },
        { t: "بداية الأولى + نهاية الأخيرة 🧩", p: "خذوا <b>بداية</b> كلمة الصورة الأولى و<b>نهاية</b> كلمة الأخيرة (وجزء من اللي بينهم لو فيه)، وركّبوا الجواب. فوق الصور شارات تقول المجال والنمط وعدد الحروف، وفوق كل صورة موضع الجزء: بداية/وسط/نهاية.",
          tip: "ما وضحت الصورة؟ افتحوا التلميحات — بس كل تلميح ينقص من النقاط.",
          art: h.v(h.r(h.c('ابر<span data-m="strike">ة</span>', "", 0) + h.e("➕", "xs", 0.4) + h.c('<span data-m="strike">فر</span>يق', "", 0.8), "nw") + h.x("⬇", "arrow", 1.4) + h.r(h.t("ا", "g pop", 1.9) + h.t("ب", "g pop", 2.05) + h.t("ر", "g pop", 2.2) + h.t("ي", "g pop", 2.35) + h.t("ق", "g pop", 2.5) + h.e("🫖", "pop", 3.1), "nw tight")) },
        { t: "احجزوا الإجابة 🔔", p: "أول لاعب يضغط <b>«احجز الإجابة»</b> من جواله يحجز لفريقه وتتوقف أزرار الكل، ويقولها بصوت والمقدّم يحكم.",
          tip: "بدون جوالات؟ «▶ بدون جوالات (حجز يدوي)» والمقدّم يحدد مين سبق.",
          art: h.r(h.ph(h.e("🔔", "sm ring") + "<b>احجز!</b>", "pop", 0) + h.x("⚡", "big", 0.8) + h.ph(h.e("🔒", "sm") + "<small>محجوز للفريق الثاني</small>", "", 1.2), "nw wide") },
        { t: "غلط؟ فرصة سرقة! 🥷", p: "الغلط، أو مرور " + (ANS_MS / 1000) + " ثواني بدون جواب، يعطي <b>الفريق الثاني</b> فرصة سرقة مع بونص.",
          art: h.v(h.r(h.c("الفريق الأول", "bl", 0) + h.b("ابرة؟", "", 0.5) + h.e("❌", "sm pop", 1), "nw") + h.r(h.c("الفريق الثاني", "o", 1.6) + h.b("ابريق!", "", 2) + h.e("✅", "sm pop", 2.5) + h.c("+" + bonusPts(), "g pop", 3), "nw")) },
        { t: "النقاط 🏆", p: "الأسرع والأقل تلميحات ياخذ أكثر، والجولة الأخيرة النقاط فيها <b>×١٫٥</b> 🔥.",
          tip: "الإجابة مخفية عن التلفزيون: المقدّم يشوفها من «لوحة المقدّم» بجواله (رمز QR)، أو بضغطة طويلة على «👁 الإجابة».",
          art: h.pts([[P.first, "من أول محاولة"], ["−" + P.hint, "لكل تلميح"], ["+" + bonusPts(), "بونص السرقة"], ["×١٫٥", "الجولة الأخيرة"]], 0) },
        { t: "الأنماط 🎮", p: "اختاروا اللي يناسب جمعتكم من الإعدادات.",
          art: h.r(Object.keys(MODES).map(function (k, i) { return h.c(MODES[k].icon + " " + MODES[k].name + "<small>" + MODES[k].hint + "</small>", i === 0 ? "a" : "", i * 0.3); }).join("")) }
      ];
    }
  });

  function vSetup() {
    var st = S.settings, cats = st.cats.length ? st.cats.length + " مجالات" : "كل المجالات";
    var teams = [0, 1].map(function (t) { var T = S.teams[t]; return '<label class="tcard" style="--c:' + T.color + '"><span class="ti">' + T.icon + '</span><input class="tname" data-tname="' + t + '" maxlength="16" value="' + esc(T.name) + '" aria-label="اسم الفريق ' + (t + 1) + '"></label>'; }).join("");
    return '<section class="screen sw-setup"><div class="head"><h2>إعداد المباراة</h2></div>' +
      '<div class="sw-sbody">' + settingsFields(true, teams) + "</div>" +
      '<div class="setup-foot"><button class="btn go huge" data-a="go">' + (st.play === "phones" ? "التالي: ربط الجوالات ▶" : "ابدأ المباراة ▶") + '</button><span class="summary">' + esc(S.teams[0].name) + " ضد " + esc(S.teams[1].name) + " · " + MODES[st.mode].name + " · " + (st.rounds === 1 ? "جولة واحدة" : "أفضل من " + st.rounds) + " × " + st.n + " ألغاز · " + (st.level ? lvlName(st.level) : "صعوبة تدريجية") + " · " + cats + " · " + st.sec + " ث</span></div></section>";
  }
  function vRoundEnd() {
    var k = S.round || 1, last = (S.rscores || [])[k - 1] || [0, 0], W = S.rwins || [0, 0];
    var rwin = last[0] === last[1] ? -1 : last[0] > last[1] ? 0 : 1;
    var row = function (i) { var T = S.teams[i]; return '<div class="sw-rk' + (rwin === i ? " first" : "") + '" style="--c:' + T.color + '"><span class="ti">' + T.icon + "</span><b>" + esc(T.name) + '</b><em>' + last[i] + '</em><small>' + (rwin === i ? "🏆 " : "") + "الجولات: <b>" + W[i] + "</b> من " + needWins() + "</small></div>"; };
    var hist = (S.rscores || []).length > 1 ? '<p class="sw-sum">' + S.rscores.map(function (r, i) { return "الجولة " + (i + 1) + ": " + r[0] + " – " + r[1]; }).join(" · ") + "</p>" : "";
    return '<section class="stage final sw-final sw-rend"><h2 class="stitle">🏁 انتهت الجولة ' + k + "</h2>" +
      '<p class="sw-sum">' + (rwin < 0 ? "تعادل في هذي الجولة" : "فاز بالجولة: <b>" + esc(S.teams[rwin].name) + "</b>") + " · الفائز بالمباراة أول من يفوز بـ" + needWins() + " جولات</p>" +
      '<div class="sw-rks">' + [0, 1].map(row).join("") + "</div>" + hist +
      '<p class="sw-sum">النقاط تبدأ من الصفر في الجولة التالية</p>' +
      '<div class="row"><button class="btn go huge" data-a="nextround">الجولة التالية ▶</button><button class="btn bad" data-a="end">✕ إنهاء</button></div></section>' + "";
  }
  function vFinal() {
    var L = leaders(), tied = L.length > 1, tie = S.tie, win = tie && tie.win != null ? tie.win : (L.length === 1 ? L[0] : -1);
    var st = S.stats, solved = st.correct[0] + st.correct[1], multi = (S.rtotal || 1) > 1, tot = multi ? totals() : S.scores, W = S.rwins || [0, 0];
    var row = function (i) { var T = S.teams[i]; return '<div class="sw-rk' + (win === i ? " first" : "") + '" style="--c:' + T.color + '"><span class="ti">' + T.icon + "</span><b>" + esc(T.name) + '</b><em>' + (multi ? "🏆 " + W[i] : S.scores[i]) + '</em><small>' + (multi ? "نقاط " + tot[i] + " · " : "") + '✔ ' + st.correct[i] + " · ✘ " + st.wrong[i] + "</small></div>"; };
    var order = multi ? (W[0] * 1e6 + tot[0] >= W[1] * 1e6 + tot[1] ? [0, 1] : [1, 0]) : (S.scores[0] >= S.scores[1] ? [0, 1] : [1, 0]);
    var title = win >= 0 ? "🏆 الفريق الفائز: " + esc(S.teams[win].name) : tied && !tie ? "⚔️ تعادل!" : tie ? "🤝 فوز مشترك" : "لا أحد سجل نقاطاً";
    var tieHtml = tied && !tie ? MAJLIS_TIE.panel({ names: L.map(function (i) { return S.teams[i].name; }), attr: "data-a", round: (S.tbr || 0) < 3, roundLabel: "لغز حسم", stat: "أكثر إجابات من أول محاولة", cls: { go: "btn go big", ghost: "btn" } }) : tie ? MAJLIS_TIE.note(tie.note) : "";
    var aw = window.MAJLIS_HONOR && !(tied && !tie) ? MAJLIS_HONOR.awardsHTML(S.awardsCache || []) : "";
    return '<section class="stage final sw-final"><h2 class="stitle">' + title + "</h2>" + tieHtml + '<div class="sw-rks">' + order.map(row).join("") + '</div><p class="sw-sum">حُلّ <b>' + solved + "</b> من " + ((S.donePz || 0) + S.queue.length) + " لغز · " + (S.stats.skipped ? "تجاوزتم " + S.stats.skipped + " · " : "") + "عدد ما حلّه كل فريق بالأعلى</p>" + aw +
      '<div class="row"><button class="btn go big" data-a="again">🔁 لعبة جديدة بنفس اللاعبين</button><button class="btn" data-a="lobby">⚙️ الإعدادات واللاعبين</button></div></section>';
  }
  function goHome() { if (S.phase === "play" && !S.paused) { S.homePause = true; togglePause(); } ui = "home"; modal = null; render(); }
  function resumeGame() { ui = null; modal = null; if (S.homePause) { S.homePause = false; if (S.paused) { togglePause(); return; } } render(); broadcast(); }
  var moreOpen = false;
  function hostbar() {
    if (S.phase !== "play" || ui) return "";
    var st = S.st, main = [], more = [], mk = function (a, label, cls, ex) { return '<button class="btn sm ' + (cls || "") + '" data-a="' + a + '"' + (ex || "") + ">" + label + "</button>"; };
    var M = function (a, label, cls, ex) { main.push(mk(a, label, cls, ex)); }, O = function (a, label, cls, ex) { more.push(mk(a, label, cls, ex)); };
    var peek = '<button class="btn sm" data-peek="1">👁 الإجابة (اضغط مطولاً)</button>';
    var hintBtn = function (full) { if (hintsMax() > 0) M("hint", "💡 تلميح" + (full ? " (" + (S.hints || 0) + "/" + hintsMax() + ")" : ""), "", (S.hints || 0) >= hintsMax() || inCd() || S.st === "buzzed" || S.st === "steal" ? " disabled" : ""); };
    if (st === "think") {
      [0, 1].forEach(function (t) { if (canBuzzTeam(t)) M("buzzm", "🔔 " + esc(S.teams[t].name), "tm", ' data-v="' + t + '" style="--c:' + S.teams[t].color + '"'); });
      hintBtn(true); if (mode() === "progressive") M("pic", "🖼 الصورة التالية"); main.push(peek); M("reveal", "🏳️ اكشف الإجابة");
      O("skip", "⏭ تجاوز اللغز");
    } else if (st === "buzzed") {
      M("accept", "✔ صحيحة", "go"); M("reject", "✘ خاطئة", "bad");
      M("conf", S.conf >= 0 ? "🔥 واثق! ×١٫٥ · −٢٥" : "🔥 حجز واثق؟", S.conf >= 0 ? "go" : ""); // (2.10) أقصر: الطويل كان يلفّ شريط المضيف 3 صفوف عند 390 ويزاحم أيقونات الزاوية
      hintBtn(false); main.push(peek);
      O("steal", "🎯 دور الفريق الثاني"); O("reopen", "🔓 إعادة فتح الحجز");
    } else if (st === "steal") {
      M("accept", "✔ صحيحة (" + esc(S.teams[S.stealTeam].name) + ")", "go", ' data-v="' + S.stealTeam + '"'); M("reject", "✘ خاطئة", "bad"); hintBtn(false); main.push(peek); M("reveal", "🏳️ اكشف الإجابة");
      O("skip", "⏭ تجاوز اللغز");
    } else if (st === "reveal") {
      M("next", S.idx + 1 >= S.queue.length ? "🏁 النتيجة النهائية" : "➡ اللغز التالي", "go");
      if (S.nextAt || S.hold) M("hold", S.hold ? "▶ كمّل تلقائي" : "⏸ تثبيت");
      if (!(S.result && S.result.ok)) [0, 1].forEach(function (t) { M("award", "منح لـ " + esc(S.teams[t].name), "tm", ' data-v="' + t + '" style="--c:' + S.teams[t].color + '"'); });
      O("redo", "🔁 إعادة اللغز");
    }
    O("pause", S.paused ? "▶ استئناف" : "⏸ إيقاف مؤقت"); O("pts", "± تعديل النقاط"); O("hostlink", "📱 لوحة المقدّم"); O("end", "✕ إنهاء اللعبة", "bad");
    M("more", moreOpen ? "✕ إغلاق" : "⋯ المزيد", "ghost", ' aria-expanded="' + moreOpen + '"');
    return '<footer class="hostbar">' + (moreOpen ? '<div class="hmore" role="menu">' + more.join("") + "</div>" : "") + main.join("") + "</footer>";
  }

  /* ---------------- modals ---------------- */
  var ui = S.phase === "final" ? null : "home", modal = null, showPres = false, ed = null, bankF = { cat: "", lvl: 0, q: "" }, bankFrom = null;
  function chip(a, v, on, label) { return '<button class="chip" data-a="' + a + '" data-v="' + v + '" aria-pressed="' + on + '">' + label + "</button>"; }
  function catN(id) { return bank().filter(function (p) { return !p.dbl && p.c === id; }).length; }
  // الإعدادات بتبويبات فوق (نسخة 0.89 — MAJLIS_TABS): نفس التقسيم بشاشة الإعداد ونافذة «إعدادات سريعة»
  // teamsHtml = الفريقان (شاشة الإعداد بس). بدونها: «الجوالات» تبويب لحاله (طريقة اللعب + رابط الدخول)
  function settingsFields(compact, teamsHtml) {
    var st = S.settings, need = (st.rounds || 1) * st.n, have = st.mode === "double" ? Math.floor(bank().filter(function (p) { return !p.dbl && (!st.cats.length || st.cats.indexOf(p.c) >= 0); }).length / 2) : pool().length;
    var TB = MAJLIS_TABS, f = function (label, body, cls) { return '<div class="field' + (cls ? " " + cls : "") + '"><span class="label">' + label + "</span>" + body + "</div>"; };
    var play = f("طريقة اللعب", '<div class="chips">' + chip("playmode", "device", st.play !== "phones", "🖥️ جهاز واحد (أزرار الشاشة)") + chip("playmode", "phones", st.play === "phones", "📱 بجوالات اللاعبين") + "</div>", "wide");
    var join = compact ? "" : f('رابط الدخول للجوالات <small>(اتركه فارغاً للتلقائي)</small>', '<input id="join-base" value="' + esc(st.joinBase) + '" placeholder="' + esc(location.origin + location.pathname) + '">', "wide");
    var tabs = (teamsHtml ? [["teams", "<i>👥</i> الفريقان"]] : []).concat([["puzzles", "<i>🧩</i> الألغاز"], ["rounds", "<i>🔁</i> الجولات<span class=\"mj-long\"> والوقت</span>"], ["points", "<i>🏅</i> النقاط"]]).concat(teamsHtml ? [] : [["phones", "<i>📱</i> الجوالات"]]);
    var pane = function (id, html) { return '<div ' + TB.pane("sw", id, "sgrid") + ">" + html + "</div>"; };
    return TB.bar("sw", tabs) + '<div class="sw-panes">' +
      (teamsHtml ? pane("teams", '<div class="field wide sw-steams">' + teamsHtml + "</div>" + play) : "") +
      pane("puzzles",
        f('المجالات <small>(بدون اختيار = عشوائي من الكل)</small>', '<div class="chips sw-cats">' + CATS.filter(function (c) { return catN(c.id) > 0 || st.cats.indexOf(c.id) >= 0; }).map(function (c) { return chip("cat", c.id, st.cats.indexOf(c.id) >= 0, c.icon + " " + c.name + " (" + catN(c.id) + ")"); }).join("") + '<button class="chip ghost" data-a="cats-none">كل المجالات 🎲</button><button type="button" class="chip sw-bankbtn" data-a="bank">🗂 إدارة الألغاز (' + bank().length + ")</button></div>", "wide") +
        f("مستوى الصعوبة", '<div class="chips">' + chip("level", 0, !st.level, "مختلط (يصعب تدريجياً)") + LEVELS.map(function (l) { return chip("level", l.id, st.level === l.id, l.name); }).join("") + "</div>") +
        f("نمط اللعب", '<div class="chips">' + Object.keys(MODES).map(function (k) { return chip("mode", k, st.mode === k, MODES[k].icon + " " + MODES[k].name); }).join("") + "</div>", "fmode")) +
      pane("rounds",
        f("عدد الجولات", '<div class="chips">' + [1, 3, 5].map(function (n) { return chip("rounds", n, st.rounds === n, n === 1 ? "جولة واحدة" : n === 3 ? "أفضل من 3" : "أفضل من 5"); }).join("") + "</div>") +
        f("ألغاز كل جولة", '<div class="chips">' + [5, 10, 15, 20].map(function (n) { return chip("n", n, st.n === n, n); }).join("") + "</div>") +
        f('وقت التفكير قبل الحجز <small>(الإجابة بعد الحجز ' + (ANS_MS / 1000) + ' ثواني)</small>', '<div class="chips">' + [15, 30, 45, 60].map(function (n) { return chip("sec", n, st.sec === n, n + " ث"); }).join("") + "</div>") +
        f("عدد التلميحات لكل لغز", st.mode === "speed" || st.mode === "nohints" ? '<p class="fnote">لا تلميحات في نمط «' + MODES[st.mode].name + '»</p>' : '<div class="chips">' + [0, 1, 2, 3, 4, 5].map(function (n) { return chip("hints", n, st.hints === n, n); }).join("") + "</div>") +
        f("خيارات", '<div class="chips">' + chip("sound", st.sound ? 0 : 1, st.sound, "🔊 الأصوات والمؤثرات") + chip("final", st.finalRound ? 0 : 1, st.finalRound, "🔥 الجولة النهائية ×١٫٥") + "</div>")) +
      pane("points",
        f("إجابة صحيحة من أول محاولة", '<div class="chips">' + [50, 100, 150, 200].map(function (n) { return chip("p-first", n, st.pts.first === n, n); }).join("") + "</div>") +
        f("بونص لو الفريق الأول أخطأ أو ما جاوب", '<div class="chips">' + [0, 25, 50, 100].map(function (n) { return chip("p-bonus", n, bonusPts() === n, "+" + n); }).join("") + "</div>") +
        f("خصم كل تلميح", '<div class="chips">' + [5, 10, 15, 25].map(function (n) { return chip("p-hint", n, st.pts.hint === n, n); }).join("") + "</div>")) +
      (teamsHtml ? "" : pane("phones", play + join)) + "</div>" +
      (need > have ? '<p class="fnote warn">⚠️ تحتاجون ' + need + " لغز والمتاح " + have + " — بعض الألغاز بتتكرر. قلّلوا الألغاز أو الجولات، أو أضيفوا ألغاز من «إدارة الألغاز».</p>" : "");
  }
  function vModal() {
    if (!modal) return "";
    var st = S.settings, inner = "";
    if (modal === "settings") {
      inner = '<h2>⚙️ إعدادات اللعبة</h2>' + settingsFields() +
        '<div class="row"><button class="btn go" data-a="close">تم ✓</button></div>';
    } else if (modal === "end") inner = '<h2>إنهاء اللعبة؟</h2><p>تنعرض النتيجة النهائية الآن.</p><div class="row"><button class="btn go" data-a="end-yes">إنهاء وعرض النتائج</button><button class="btn" data-a="close">إلغاء</button></div>';
    else if (modal === "pts") {
      inner = '<h2>± تعديل النقاط</h2><div class="sw-adj">' + [0, 1].map(function (t) { return '<div class="ar" style="--c:' + S.teams[t].color + '"><b>' + S.teams[t].icon + " " + esc(S.teams[t].name) + '</b><em>' + S.scores[t] + "</em><span>" + [-100, -50, -10, 10, 50, 100].map(function (d) { return '<button class="btn sm" data-a="adj" data-v="' + t + ":" + d + '">' + (d > 0 ? "+" : "") + d + "</button>"; }).join("") + "</span></div>"; }).join("") + '</div><div class="row"><button class="btn go" data-a="close">تم</button></div>';
    } else if (modal === "hostlink") {
      var hu = hostUrl();
      inner = '<h2>📱 لوحة المقدّم</h2><p>جوال المقدّم يشوف الإجابة وشرحها والتلميحات الخمسة ويتحكم باللعبة.</p>' +
        (showPres ? '<p><b>⚠️ هذا الرمز فيه سرّ المقدم: أي من يصوّره أو يمسحه يصير مقدماً ويشوف الإجابات. أظهره لحظة المسح بس، واخفه فوراً.</b></p><div class="qr" style="margin:auto">' + qrSvg(hu) + '</div><div class="row"><button class="btn" data-a="hidepres">🙈 اخفِ الرمز</button><button class="btn go" data-a="close">تم</button></div>'
          : '<p>رمز المقدّم مخفي: فيه سرّ دوره، وأي من يصوّره من التلفزيون يصير مقدماً. أظهروه لحظة مسح جوال المقدّم بس.</p><div class="row"><button class="btn go" data-a="showpres">👁 أظهر رمز المقدّم للمسح</button><button class="btn" data-a="close">إلغاء</button></div>');
    } else if (modal === "bank") inner = vBank();
    else if (modal === "bankedit") inner = vBankEdit();
    return '<div class="modal-back" data-a="close-back"><div class="modal' + (modal === "bank" || modal === "bankedit" ? " wide" : modal === "settings" ? " tabbed" : "") + '" role="dialog" aria-modal="true">' + inner + "</div></div>";
  }
  function vBank() {
    var b = loadBank(), hid = {}; b.hide.forEach(function (id) { hid[id] = 1; });
    var list = allPuzzles().filter(function (p) { return (!bankF.cat || p.c === bankF.cat) && (!bankF.lvl || p.l === bankF.lvl) && (!bankF.q || (p.a + " " + p.alt.join(" ")).indexOf(bankF.q) >= 0); });
    var shown = list.slice(0, 80), custom = {}; b.add.forEach(function (p) { custom[p.id] = 1; });
    return '<h2>🗂 إدارة الألغاز <small>(' + bank().length + " لغز فعّال من " + allPuzzles().length + ')</small></h2><div class="sw-bf"><select id="bf-cat" aria-label="المجال"><option value="">كل المجالات</option>' + CATS.map(function (c) { return '<option value="' + c.id + '"' + (bankF.cat === c.id ? " selected" : "") + ">" + c.icon + " " + c.name + "</option>"; }).join("") + "</select>" +
      '<div class="chips">' + chip("bf-lvl", 0, !bankF.lvl, "كل المستويات") + LEVELS.map(function (l) { return chip("bf-lvl", l.id, bankF.lvl === l.id, l.name); }).join("") + '</div><input id="bf-q" placeholder="🔎 بحث بالإجابة" value="' + esc(bankF.q) + '"></div>' +
      '<div class="sw-bl">' + (shown.length ? shown.map(function (p) {
        return '<div class="bi' + (hid[p.id] ? " off" : "") + '"><span class="bp">' + p.pics.map(function (q) { return q.img ? '<img src="' + esc(q.img) + '" alt="" loading="lazy" decoding="async">' : esc(q.e); }).join(" ") + '</span><b>' + esc(p.a) + (p.dbl ? " ✌️" : "") + '</b><i>' + catOf(p.c).icon + " " + lvlName(p.l) + (custom[p.id] ? " · مُعدّل/جديد" : "") + "</i><span class=\"ba\">" +
          '<button class="btn sm" data-a="bank-edit" data-id="' + esc(p.id) + '"' + (p.dbl ? " disabled" : "") + '>✏️</button><button class="btn sm" data-a="bank-del" data-id="' + esc(p.id) + '">' + (hid[p.id] ? "👁 إظهار" : custom[p.id] && !BUILTIN.some(function (x) { return x.id === p.id; }) ? "🗑 حذف" : "🙈 إخفاء") + "</button></span></div>";
      }).join("") : '<p class="empty">ما فيه نتائج</p>') + (list.length > 80 ? '<p class="hint2">يعرض أول 80 — استخدموا الفلتر</p>' : "") + '</div><div class="row"><button class="btn go" data-a="bank-new">＋ لغز جديد</button><button class="btn" data-a="close">تم</button></div>';
  }
  function vBankEdit() {
    var e = ed; if (!e) return "";
    var pics = e.pics.map(function (p, i) {
      return '<div class="bp-row"><div class="bp-prev">' + (p.img ? '<img src="' + esc(p.img) + '" alt="" loading="lazy" decoding="async">' : esc(p.e || "❔")) + '</div><input data-ep-e="' + i + '" placeholder="إيموجي" value="' + esc(p.e || "") + '" maxlength="12"><input data-ep-d="' + i + '" placeholder="كلمة الصورة (مثل: ابرة)" value="' + esc(p.w || "") + '"><input data-ep-p="' + i + '" placeholder="' + (i === 0 ? "الجزء من البداية" : i === e.pics.length - 1 ? "الجزء من النهاية" : "جزء من الوسط") + '" value="' + esc(p.f || "") + '"><label class="btn sm up">📷<input type="file" accept="image/*" data-ep-f="' + i + '" hidden></label>' + (e.pics.length > 2 ? '<button class="btn sm bad" data-a="ed-delpic" data-v="' + i + '">✕</button>' : "") + "</div>";
    }).join("");
    var hs = [0, 1, 2, 3, 4].map(function (i) { return '<input data-eh="' + i + '" placeholder="التلميح ' + (i + 1) + (i === 0 ? " (المجال)" : i === 1 ? " (عدد الكلمات)" : i === 2 ? " (العلاقة)" : i === 3 ? " (أول حرف)" : " (معلومة)") + '" value="' + esc(e.h[i] || "") + '">'; }).join("");
    return '<h2>' + (e.isNew ? "＋ لغز جديد" : "✏️ تعديل اللغز") + '</h2><div class="sw-ef"><div class="f2"><label>المجال<select id="ed-c">' + CATS.map(function (c) { return '<option value="' + c.id + '"' + (e.c === c.id ? " selected" : "") + ">" + c.icon + " " + c.name + "</option>"; }).join("") + '</select></label><label>الصعوبة<select id="ed-l">' + LEVELS.map(function (l) { return '<option value="' + l.id + '"' + (e.l === l.id ? " selected" : "") + ">" + l.name + "</option>"; }).join("") + "</select></label></div>" +
      '<label>الإجابة الصحيحة<input id="ed-a" value="' + esc(e.a) + '" maxlength="60"></label><label>إجابات بديلة وتهجئات مقبولة <small>(افصلوا بفاصلة)</small><input id="ed-alt" value="' + esc(e.alt.join("، ")) + '"></label>' +
      '<div class="lb">الصور (٢ إلى ٤): كل صورة لها كلمة، والإجابة = بداية الأولى + نهاية الأخيرة (والوسطى جزء من وسطها)</div>' + pics + (e.pics.length < 4 ? '<button class="btn sm" data-a="ed-addpic">＋ صورة</button>' : "") +
      '<label>وصف العلاقة <small>(تلميح)</small><input id="ed-r" value="' + esc(e.r) + '"></label><label>نوع الإجابة <small>(مثل، مدينة، أكلة…)</small><input id="ed-t" value="' + esc(e.t) + '"></label>' +
      '<div class="lb">التلميحات الخمسة <small>(الفارغ يتولّد تلقائياً من الكلمات)</small></div><div class="hs">' + hs + '</div></div><p class="error" id="ed-err"></p><div class="row"><button class="btn go" data-a="ed-save">حفظ ✓</button><button class="btn" data-a="ed-cancel">رجوع</button></div>';
  }
  function edSync() {
    if (!ed || !$("#ed-a")) return;
    ed.c = $("#ed-c").value; ed.l = +$("#ed-l").value; ed.a = $("#ed-a").value.trim(); ed.alt = $("#ed-alt").value.split(/[,،]/).map(function (x) { return x.trim(); }).filter(Boolean);
    ed.r = $("#ed-r").value.trim(); ed.t = $("#ed-t").value.trim();
    [].forEach.call(document.querySelectorAll("[data-ep-e]"), function (el) { ed.pics[+el.getAttribute("data-ep-e")].e = el.value.trim(); });
    [].forEach.call(document.querySelectorAll("[data-ep-d]"), function (el) { ed.pics[+el.getAttribute("data-ep-d")].w = el.value.trim(); });
    [].forEach.call(document.querySelectorAll("[data-ep-p]"), function (el) { ed.pics[+el.getAttribute("data-ep-p")].f = el.value.trim(); });
    [].forEach.call(document.querySelectorAll("[data-eh]"), function (el) { ed.h[+el.getAttribute("data-eh")] = el.value.trim(); });
  }
  function edSave() {
    edSync(); var err = $("#ed-err"), e = ed;
    if (!e.a) { err.textContent = "اكتبوا الإجابة الصحيحة."; return; }
    var pics = e.pics.filter(function (p) { return p.e || p.img; });
    if (pics.length < 2) { err.textContent = "لازم صورتين على الأقل."; return; }
    var ck = window.SW_CHECK(e.a, pics); if (ck) { err.textContent = ck; return; }
    var p = { id: e.id || "u-" + Date.now().toString(36), c: e.c, l: e.l, a: e.a, alt: e.alt, pics: pics.map(function (q) { var o = { e: q.e || "🖼️", w: q.w, f: q.f, d: "" }; if (q.img) o.img = q.img; return o; }), t: e.t, r: e.r, x: "", m: "" };
    window.SW_FINISH(p);
    var auto = window.SW_MAKE_HINTS(p); p.h = [0, 1, 2, 3, 4].map(function (i) { return e.h[i] || auto[i]; });
    var b = loadBank(); b.add = b.add.filter(function (x) { return x.id !== p.id; }); b.add.push(p); b.hide = b.hide.filter(function (id) { return id !== p.id; });
    if (!saveBank(b)) return; modal = "bank"; ed = null; render(); toast("انحفظ اللغز ✅");
  }
  function pickFile(i, file) {
    if (!file) return; var rd = new FileReader();
    rd.onload = function () {
      var im = new Image(); im.onload = function () {
        var mx = 560, k = Math.min(1, mx / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); edSync(); ed.pics[i].img = c.toDataURL("image/jpeg", .78); render();
      }; im.src = rd.result;
    }; rd.readAsDataURL(file);
  }

  var errMsg = "";
  function render() {
    var v = ui === "home" ? vHome : ui === "setup" ? vSetup : S.phase === "play" ? vPlay : S.phase === "final" ? vFinal : S.phase === "roundend" ? vRoundEnd : vLobby, html;
    try { html = topbar() + '<main class="screen">' + v() + "</main>" + hostbar() + vModal() + (S.paused && !ui ? '<div class="paused">⏸ متوقف مؤقتاً<button class="btn go big" data-a="pause">▶ استئناف</button></div>' : ""); }
    catch (e) { console.error(e); S.phase = "lobby"; html = topbar() + '<main class="screen">' + vLobby() + "</main>"; }
    var f = document.activeElement, fid = f && (f.id || f.getAttribute && f.getAttribute("data-tname") != null && "t" + f.getAttribute("data-tname")), ss = f && f.selectionStart;
    (window.MAJLIS_PAINT || function (r, h) { r.innerHTML = h; })($("#app"), html, ui === "setup" ? "setup" : ""); // الإعدادات: تحديث جزئي (أخف على التلفزيون والتحديد يبقى)
    if (fid) { var el = fid.charAt(0) === "t" && !document.getElementById(fid) ? document.querySelector('[data-tname="' + fid.slice(1) + '"]') : document.getElementById(fid); if (el) { el.focus(); try { if (ss != null) el.setSelectionRange(ss, ss); } catch (e2) {} } }
  }

  /* ---------------- events ---------------- */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]");
    if (!b) { // ضغطة على الشاشة تتجاوز الكشف/العدّ
      if (e.target.closest("button,a,input,select,textarea")) return;
      if (S.phase === "play" && S.st === "reveal" && S.nextAt && !S.hold && !S.paused) { S.nextAt = 0; next(); }
      else if (S.phase === "play" && inCd() && !S.paused) { var d = S.cdEnd - Date.now(); S.cdEnd = 0; S.openAt = Date.now(); if (S.timer) { S.timer.endsAt -= d; S.timer.left -= d; } sfx.whoosh(); save(); render(); broadcast(); }
      return;
    }
    var a = b.dataset.a, v = b.dataset.v, st = S.settings;
    if (a === "close-back" && e.target !== b) return;
    if (a === "more") { moreOpen = !moreOpen; render(); return; }
    if (moreOpen) moreOpen = false;
    switch (a) {
      case "close": case "close-back": showPres = false; if (modal === "bankedit") { modal = "bank"; ed = null; } else if (modal === "bank") { modal = bankFrom; bankFrom = null; } else modal = null; render(); return;
      case "howto": MAJLIS_HOWTO.open("sw"); return;
      case "showpres": showPres = true; render(); return;
      case "hidepres": showPres = false; render(); return;
      case "openroom": openRoom(); return;
      case "settings": case "pts": case "hostlink": if (a === "hostlink") openRoom(); modal = a; showPres = false; render(); return;
      case "end": modal = "end"; render(); return;
      case "end-yes": modal = null; finish(); return;
      case "mode": st.mode = v; save(); render(); return;
      case "cat": var i = st.cats.indexOf(v); if (i >= 0) st.cats.splice(i, 1); else st.cats.push(v); save(); render(); return;
      case "cats-none": st.cats = []; save(); render(); return;
      case "playmode": st.play = v === "phones" ? "phones" : "device"; save(); render(); return;
      case "go": modal = null; ui = null; if (st.play === "phones") { S.phase = "lobby"; S.timer = null; S.pz = null; S.homePause = false; S.paused = false; save(); openRoom(); broadcast(); } else { S.homePause = false; startGame(true); } return;
      case "n": case "sec": case "hints": case "rounds": st[a] = +v; save(); render(); return;
      case "level": st.level = +v; save(); render(); return;
      case "p-first": st.pts.first = +v; save(); render(); return;
      case "p-steal": st.pts.steal = +v; save(); render(); return;
      case "p-hint": st.pts.hint = +v; save(); render(); return;
      case "p-bonus": st.pts.bonus = +v; save(); render(); return;
      case "sound": st.sound = v === undefined ? !st.sound : v === "1"; save(); render(); return;
      case "final": st.finalRound = v === "1"; save(); render(); return;
      case "fs": try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () {}); } catch (err) {} return;
      case "swap": var p = player(b.dataset.id); if (p) { p.team = 1 - p.team; save(); render(); broadcast(); } return;
      case "kick": kickPlayer(b.dataset.id); return;
      case "lobby": S.phase = "lobby"; S.timer = null; S.pz = null; ui = null; save(); render(); broadcast(); return;
      case "ui-home": goHome(); return;
      case "resume": openRoom(); resumeGame(); return;
      case "ui-setup": ui = "setup"; render(); return;
      case "ui-lobby": ui = null; render(); return;
      case "bank": bankFrom = modal === "settings" ? "settings" : null; modal = "bank"; render(); return;
      case "bf-lvl": bankF.lvl = +v; render(); return;
      case "bank-new": ed = { isNew: true, c: "prov", l: 2, a: "", alt: [], pics: [{ e: "", w: "", f: "" }, { e: "", w: "", f: "" }], x: "", r: "", t: "", h: ["", "", "", "", ""] }; modal = "bankedit"; render(); return;
      case "bank-edit": var pz = byId(b.dataset.id); if (pz) { ed = JSON.parse(JSON.stringify(pz)); ed.isNew = false; ed.h = ["", "", "", "", ""]; modal = "bankedit"; render(); } return;
      case "bank-del": var bk = loadBank(), pid = b.dataset.id, inCustom = bk.add.some(function (x) { return x.id === pid; }), inBuiltin = BUILTIN.some(function (x) { return x.id === pid; });
        if (bk.hide.indexOf(pid) >= 0) bk.hide = bk.hide.filter(function (x) { return x !== pid; }); else if (inCustom && !inBuiltin) bk.add = bk.add.filter(function (x) { return x.id !== pid; }); else bk.hide.push(pid);
        saveBank(bk); render(); return;
      case "ed-addpic": edSync(); if (ed.pics.length < 4) ed.pics.push({ e: "", w: "", f: "" }); render(); return;
      case "ed-delpic": edSync(); ed.pics.splice(+v, 1); render(); return;
      case "ed-save": edSave(); return;
      case "ed-cancel": modal = "bank"; ed = null; render(); return;
      default: exec(a, v, "tv");
    }
  });
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.id === "join-base") { S.settings.joinBase = t.value.trim(); save(); }
    else if (t.id === "bf-cat") { bankF.cat = t.value; render(); }
    else if (t.hasAttribute && t.hasAttribute("data-ep-f")) pickFile(+t.getAttribute("data-ep-f"), t.files && t.files[0]);
    else if (t.hasAttribute && t.hasAttribute("data-tname")) { var i = +t.getAttribute("data-tname"); S.teams[i].name = t.value.trim().slice(0, 16) || TEAM_DEF[i].name; save(); render(); }
  });
  document.addEventListener("input", function (e) { if (e.target.id === "bf-q") { bankF.q = e.target.value.trim(); var pos = e.target.selectionStart; render(); var el = $("#bf-q"); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (er) {} } } });
  // «الإجابة» مطولاً: للمقدّم على جهاز واحد
  var peekEl = null;
  function peekOn() { var pz = curPz(); if (!pz || peekEl) return; peekEl = document.createElement("div"); peekEl.className = "sw-peek"; peekEl.innerHTML = '<b>' + esc(pz.a) + "</b><small>" + esc(pz.x || "") + "</small>"; document.body.appendChild(peekEl); }
  function peekOff() { if (peekEl) { peekEl.remove(); peekEl = null; } }
  document.addEventListener("pointerdown", function (e) { if (e.target.closest && e.target.closest("[data-peek]")) { e.preventDefault(); peekOn(); } });
  ["pointerup", "pointercancel", "contextmenu", "blur"].forEach(function (ev) { document.addEventListener(ev, peekOff, true); });
  // الريموت/الكيبورد: Enter أو مسافة مطوّلة على الزر = اطّلاع، وتركها يخفي
  document.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest("[data-peek]")) { e.preventDefault(); peekOn(); } }, true);
  document.addEventListener("keyup", function (e) { if (e.key === "Enter" || e.key === " ") peekOff(); }, true);
  document.addEventListener("focusout", function (e) { if (e.target.closest && e.target.closest("[data-peek]")) peekOff(); }, true);
  document.addEventListener("keydown", function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === "Escape" && modal) { if (modal === "bankedit") modal = "bank"; else if (modal === "bank") { modal = bankFrom; bankFrom = null; } else modal = null; ed = null; render(); }
  });

  var toastT;
  function toast(msg) { AU.toast(msg, { selector: "#toast", ms: 3000 }); }

  /* ---------------- sound & confetti ---------------- */
  var AC = null;
  function ac() { if (!S.settings.sound) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC.state === "running" ? AC : null; } catch (e) { return null; } }
  document.addEventListener("pointerdown", function () { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch (e) {} });
  function tone(f, d, at, type, vol) { if (S.settings.sound) AU.tone(f, d, type, vol || 0.15, at); }
  function slide(f1, f2, d, type, vol) { var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return; vol = (vol || 0.15) * _g; var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(), t = a.currentTime; o.type = type || "sine"; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol || .12, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .02); }
  var sfx = {
    join: function () { tone(660, .12, 0, "triangle"); tone(990, .15, .08, "triangle"); },
    start: function () { [523, 659, 784].forEach(function (f, i) { tone(f, .18, i * .1, "triangle", .18); }); },
    whoosh: function () { slide(300, 1200, .3, "sawtooth", .05); },
    buzz: function () { tone(880, .1, 0, "square", .16); tone(1320, .12, .08, "square", .14); tone(1760, .25, .17, "triangle", .16); },
    truth: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, .3, i * .09, "triangle", .2); }); },
    wrong: function () { slide(500, 180, .5, "sawtooth", .09); tone(140, .3, .45, "square", .08); },
    pop: function () { tone(880, .08, 0, "square", .06); },
    tick: function () { tone(1200, .05, 0, "square", .05); },
    win: function () { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { tone(f, .35, i * .14, "triangle", .2); }); }
  };
  function confetti(big) {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var cv = $("#confetti"); if (!cv) return; var cx = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
    var cols = ["#fbbf24", "#10b981", "#ef4444", "#3b82f6", "#ffffff", "#ec4899"], P = [];
    for (var i = 0; i < (big ? 240 : 120); i++) P.push({ x: innerWidth / 2 + (Math.random() - .5) * innerWidth * .4, y: innerHeight * .4, vx: (Math.random() - .5) * 18, vy: -Math.random() * 16 - 4, s: 6 + Math.random() * 8, r: Math.random() * 6, c: cols[i % cols.length] });
    var t0 = performance.now(), dur = big ? 4500 : 2600;
    (function f(now) { var k = (now - t0) / dur; cx.clearRect(0, 0, cv.width, cv.height); if (k >= 1) return; P.forEach(function (p) { p.vy += .4; p.x += p.vx; p.y += p.vy; p.r += .1; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.globalAlpha = 1 - k; cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); cx.restore(); }); requestAnimationFrame(f); })(t0);
  }

  /* إخراج: مقعد الخادم يُلغى أولاً (host:kick) ما لم ترسله لوحة
     إدارة الغرفة، ثم طرد اللعبة وتدوير مفتاحها وسر مقدمها. */
  function kickPlayer(id, skipHostOp) {
    if (!player(id)) return false;
    if (!skipHostOp && net && net.hostOp) net.hostOp("host:kick", id);
    S.players = S.players.filter(function (x) { return x.id !== id; });
    S.kicked = (S.kicked || []).concat(id);
    if (net) net.send(id, { t: "kicked" });
    save(); render(); rotateRoomKey();
    return true;
  }
  function mountHostOps() {
    if (!window.ALAAB_HOST_OPS) return;
    ALAAB_HOST_OPS.mount({ id: "suwar", getNet: function () { return net; },
      players: function () { return S.players.map(function (p) {
        return { pid: p.id, name: p.name, note: p.online ? "متصل" : "غير متصل" }; }); },
      kick: function (pid) { return kickPlayer(pid, true); },
      rotate: function () { rotateRoomKey(); render(); },
      beforeClose: function () {
        S.players.forEach(function (p) { try { net.send(p.id, { t: "closed" }); } catch (e) {} });
        Object.keys(hosts).forEach(function (pid) { try { net.send(pid, { t: "closed" }); } catch (e) {} });
        return new Promise(function (r) { setTimeout(r, 400); });
      },
      close: function () {
        S.code = newCode(); S.players = []; S.phase = "lobby"; S.timer = null; S.pz = null;
        S.hostKey = newKey(); S.hostKeyAt = Date.now(); hosts = {};
        ensureRoomKey(true); netOpen = true; save(); startNet(); modal = null; ui = null; render();
        toast("غرفة جديدة — امسحوا الرمز من جديد");
      } });
  }
  /* ---------------- start ---------------- */
  if (S.timer && !S.paused && S.timer.endsAt < Date.now() && S.phase === "play" && (S.st === "think" || S.st === "steal" || S.st === "buzzed")) S.timer.endsAt = Date.now() + 10000;
  S.players.forEach(function (p) { p.online = false; });
  render(); mountHostOps();
  if (S.phase === "play" && !S.paused) { S.homePause = true; togglePause(); }   // فتح اللعبة: الرئيسية أولاً مع «كمّل المباراة» واللغز موقوف
  setInterval(tick, 250);
  window.SW_HOST = { state: function () { return S; }, exec: exec, render: render, bank: bank };
})();
