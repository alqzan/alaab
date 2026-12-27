/* «جولات» — جوال اللاعب: دخول بالاسم والصورة، ولكل لعبة أزرارها (شبكة، خيارات، رقم، نص، رسم، خريطة). */
(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  if (!params.has("room") && !params.has("join")) return; // this page is the TV
  document.body.classList.add("phone");
  var U = window.JW_UI, esc = U.esc, AV = U.AV;
  var code = (params.get("room") || "").replace(/\D/g, "").slice(0, 6);
  var $ = function (s) { return document.querySelector(s); };
  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var AVATARS = ["@dabb", "@jerboa", "@fennec", "@camel", "@falcon", "@oryx", "@gazelle", "@hubara", "@hoopoe", "@dove", "@dukhal", "@ibex", "@horse", "@wolf", "@leopard", "@cat", "@hedgehog", "@rabbit", "@goat", "@sheep", "@owl", "@bee", "@turtle", "@dolphin", "@hamour"];
  var meKey = "jw_me_v1" + (params.get("p") ? "_" + params.get("p") : "");
  var me = Store.get(meKey, null) || {}; if (!me.pids || typeof me.pids !== "object") me.pids = {};
  if (params.get("p") && !Store.get(meKey, null)) me = { pids: {}, name: "" };
  // (1.20) مذكر/مؤنث للفايز (كان «فاز نورة») — الفرق جمع، و«لحاله» حسب الاسم
  function gw(name, m, f, mp, fp) { try { return window.MAJLIS_G ? MAJLIS_G.t(name, !(V && V.solo), m, f, mp || m, fp || f) : m; } catch (e) { return m; } }
  /* (1.45) جوال افتراضي داخل التلفزيون للاعب بدون جوال: ?tvp=<id>&tvn=<الاسم> — الرسائل بـpostMessage مع الصفحة الأم، وما نحفظ شي بالتخزين */
  var tvp = params.get("tvp") ? String(params.get("tvp")).slice(0, 40) : "";
  if (tvp) { me = { pids: {}, name: String(params.get("tvn") || "").slice(0, 16), av: String(params.get("tva") || "").slice(0, 12), joined: true, joinedCode: code }; me.pids[code] = tvp; document.body.classList.add("tvp"); }
  function saveMe() { if (!tvp) Store.set(meKey, me); }
  var pid = me.pids[code] || (me.pids[code] = window.WshNet.newPid("p"));
  saveMe();

  var V = null, status = "connecting", joined = !!me.joined && me.joinedCode === code, net = null, kicked = false, full = false, closedRoom = false;
  var roomKey = window.WshNet.keyFromHash(); // مفتاح الغرفة من fragment QR
  try { var rk0 = sessionStorage.getItem("jw_roomkey_" + code); if (window.WshNet.validKey(rk0)) roomKey = rk0; } catch (e) {} // مفتاح مدوَّر بعد طرد: ينجو من تحديث الصفحة
  var endsAt = 0, t0 = 0, lastKey = "", lastSig = "";
  var penDown = false, paintLater = false;
  var draft = { v: "", d: "", stars: {} }, strokesL = [], drawDirty = false, mv = null, myPin = null;

  /* (1.17) نفس الرقم بـjw-host.js — لو التلفزيون أحدث نحدّث الجوال مرة وحدة، ولو أقدم ننبّه يحدّثون التلفزيون */
  var PROTO = 24, verBad = 0;
  var canFs = !tvp && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) && !(window.navigator.standalone); // آيفون سفاري ما يدعمها — الزر ما يطلع
  function hello() { if (me.name && joined) net.send({ t: "hello", name: me.name, av: me.av || AVATARS[0], ver: PROTO }); }
  function verCheck(v) {
    v = +v || 0; if (v === PROTO) { verBad = 0; return; }
    if (v > PROTO) {
      var k = "jw_reload_" + v, n = 0; try { n = +sessionStorage.getItem(k) || 0; sessionStorage.setItem(k, n + 1); } catch (e) { n = 9; }
      if (n < 1) { var u = new URL(location.href); u.searchParams.set("r", String(v) + "-" + Date.now().toString(36)); location.replace(u.toString()); return; }
    }
    verBad = v > PROTO ? 1 : -1;
  }
  function onMsg(m) {
    if (m.t === "rekey" && window.WshNet.validKey(m.key)) { roomKey = m.key; try { sessionStorage.setItem("jw_roomkey_" + code, m.key); } catch (e) {} if (net && net.close) net.close(); joinNet(); return; }
    if (m.t === "kicked") { kicked = true; joined = false; me.joined = false; saveMe(); paint(true); return; }
    if (m.t === "closed") { closedRoom = true; joined = false; me.joined = false; saveMe(); paint(true); return; }
    if (m.t === "full") { full = true; joined = false; me.joined = false; saveMe(); paint(true); return; }
    if (m.t === "who") { hello(); return; }
    if (m.t !== "state") return;
    verCheck(m.ver);
    var newKey = m.key || m.phase;
    if (newKey !== lastKey) {
      var gameRound = String(m.gi) + "." + m.ri;
      if (!lastKey || lastKey.split(".").slice(0, 2).join(".") !== gameRound) { draft = { v: "", d: "", stars: {} }; strokesL = []; myPin = null; mv = null; }
      if (m.phase !== "play") { mv = null; }
      lastKey = newKey; t0 = performance.now(); buzz();
      if (m.g === "hl" && m.phase === "play" && m.p && m.p.f) beep(m.p.f.me && m.p.f.me.pts > 0 ? "win" : m.p.f.me && m.p.f.me.pts < 0 ? "lose" : "tick"); else if (m.phase === "play") beep("start"); else if (m.phase === "reveal") beep(m.p && m.p.pts > 0 ? "win" : m.p && m.p.pts < 0 ? "lose" : "tick"); else if (m.phase === "board") beep("board"); else if (m.phase === "final") beep("win");
    }
    V = m; endsAt = m.paused ? 0 : Date.now() + (m.left || 0); status = "online";
    lockEndsAt = m.p && m.p.lock ? Date.now() + m.p.lock : 0;
    paint();
  }
  var tstat = "connecting", startedAt = Date.now();
  function joinNet() {
    net = window.WshNet.ns("jw").join(code, pid, { key: roomKey, onMsg: onMsg, onOpen: hello, onStatus: function (s) { tstat = s; refreshStatus(); } });
    hello();
  }
  var needKey = !roomKey && !tvp && params.get("local") !== "1"; // 21b: بلا مفتاح لا قناة مكشوفة
  function connect() {
    if (!code || needKey) return;
    if (tvp) {
      var lastH = 0; tstat = "online";
      net = { send: function (o) { try { parent.postMessage({ jwtv: 1, pid: pid, m: o }, "*"); } catch (e) {} }, lastHostMsg: function () { return lastH; } };
      window.addEventListener("message", function (e) { var d = e.data; if (e.source === parent && d && d.jwtv === 2 && d.to === pid && d.m) { lastH = Date.now(); onMsg(d.m); } });
    } else joinNet();
    hello();
    setInterval(function () { if (joined) net.send(V ? { t: "ping" } : { t: "hello", name: me.name, av: me.av || AVATARS[0] }); refreshStatus(); }, 3000);
  }
  function computeStatus() {
    if (tstat === "offline") return "offline";
    if (tstat === "reconnecting") return "reconnecting"; // انقطاع صريح من طبقة الشبكة يظهر فوراً
    var last = net ? net.lastHostMsg() : 0;
    if (!last) return joined && Date.now() - startedAt > 9000 && tstat === "online" ? "noroom" : "connecting";
    if (Date.now() - last > 12000) return "reconnecting";
    return "online";
  }
  function refreshStatus() { var s = computeStatus(); if (s !== status) { status = s; paint(true); } }
  /* (1.27) صوت الاختيار بالجوال — يشتغل/ينطفي بزر 🔊 فوق (محفوظ بالجوال) */
  var sndOn = Store.get("jw_psnd_v1", true) !== false, actx = null;
  function beep(kind) {
    if (!sndOn) return;
    var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; actx = actx || new AC(); if (actx.state === "suspended") actx.resume();
      var t = actx.currentTime, SQ = { ok: [[660, 0, .09], [880, .09, .16]], win: [[523, 0, .1], [659, .1, .1], [784, .2, .1], [1047, .3, .26]], lose: [[392, 0, .16], [294, .16, .28]], start: [[440, 0, .08], [660, .1, .14]], tick: [[900, 0, .05]], go: [[1100, 0, .22]], board: [[587, 0, .09], [740, .1, .09], [880, .2, .2]] }, seq = SQ[kind] || [[kind === "undo" ? 330 : 520, 0, .07]];
      seq.forEach(function (n) { var o = actx.createOscillator(), g = actx.createGain(); o.type = "sine"; o.frequency.value = n[0]; g.gain.setValueAtTime(0.0001, t + n[1]); g.gain.exponentialRampToValueAtTime(0.18 * _g, t + n[1] + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + n[2]); o.connect(g); g.connect(actx.destination); o.start(t + n[1]); o.stop(t + n[1] + n[2] + 0.02); });
    } catch (e) {}
  }
  var SEND_A = { yrok: 1, ordsend: 1, whsend: 1, send: 1, sug: 1, guess: 1, desc: 1, rate: 1, done: 1, fdc: 1, hlgo: 1, hlsend: 1 };
  function buzz() { try { navigator.vibrate && navigator.vibrate(50); } catch (e) {} }
  function send(o) { if (net) net.send(o); }

  /* ---------------- الرسم ---------------- */
  function header() {
    var m = V.me;
    return '<header class="me" style="--c:' + m.tcolor + '"><span class="pav">' + AV(m.av) + "</span><b>" + esc(m.name) + "</b>" +
      '<span class="team" style="--c:' + m.tcolor + '">' + (V.solo ? "🙋 لحالك" : m.ticon + " " + esc(m.tname) + (m.lead ? " · 👑" : "")) + "</span>" +
      '<button class="pfs psnd" data-p="snd" aria-pressed="' + sndOn + '" aria-label="' + (sndOn ? "كتم الصوت" : "تشغيل الصوت") + '">' + (sndOn ? "🔊" : "🔇") + "</button>" +
      (canFs ? '<button class="pfs" data-p="fs" aria-label="شاشة كاملة">' + (document.fullscreenElement || document.webkitFullscreenElement ? "✕" : "⛶") + "</button>" : "") +
      '<span class="pts"><small>' + (V.solo ? "نقاطك" : "فريقك") + "</small>" + m.tscore + "</span></header>";
  }
  function timer() {
    if (!V || !V.total || ["play", "rate", "intro", "ready"].indexOf(V.phase) < 0) return "";
    var left = V.paused ? V.left : Math.max(0, endsAt - Date.now());
    return '<div class="ptimer' + (left < 6000 ? " hot" : "") + '" id="pt"><span style="width:' + Math.min(100, left / V.total * 100).toFixed(1) + '%"></span><b>' + Math.ceil(left / 1000) + "</b></div>";
  }
  function verLine() {
    if (!verBad) return "";
    return verBad > 0 ? '<p class="pnet">🔄 فيه تحديث جديد — حدّث هالصفحة (اسحبها لتحت) عشان كل شي يطلع صح <button class="btn sm" data-p="reload">🔄 حدّث</button></p>'
      : '<p class="pnet">📺 صفحة التلفزيون على نسخة قديمة — حدّثوها (🔄) عشان تطلع الأسئلة صح بالجوالات</p>';
  }
  function netLine() {
    var t = { connecting: "🟡 جاري الاتصال بالتلفزيون…", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال تلقائياً…", noroom: "🔴 ما وصل رد من التلفزيون — تأكد إن «لمّة» مفتوحة عليه والرمز " + code + " نفسه" + (roomKey ? "" : "، وامسح QR لأن الغرفة مشفّرة والرمز وحده ما يكفي"), offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، بنعيد المحاولة أول ما يرجع" }[status];
    if (!t && status === "online" && !roomKey) t = window.WshNet.encLabel(null);
    return t ? '<p class="pnet">' + t + "</p>" : "";
  }
  function vJoin() {
    var av = me.av || AVATARS[Math.floor(Math.random() * AVATARS.length)]; me.av = av;
    return '<section class="pjoin"><h1 class="title sm"><em>لمّة</em></h1><p class="room">غرفة <b dir="ltr">' + esc(code) + "</b></p>" +
      '<form id="jf" autocomplete="off"><label>اسمك<input id="jn" maxlength="16" value="' + esc(me.name || "") + '" placeholder="مثلاً: أبو فهد" required></label>' +
      '<span class="label">اختر صورتك</span><div class="avs">' + AVATARS.map(function (a) { return '<button type="button" class="avb" data-av="' + a + '" aria-pressed="' + (a === av) + '" aria-label="' + (U.AVS[a] || a) + '">' + AV(a) + "</button>"; }).join("") + "</div>" +
      '<button class="btn go big" type="submit">ادخل ▶</button></form>' + (roomKey ? "" : '<p class="pnet">' + window.WshNet.encLabel(null) + "</p>") + netLine() + "</section>";
  }
  function mates() {
    return '<div class="pwho">' + (V.mates || []).map(function (m) { return '<span class="pchip' + (m.on ? " done" : "") + '" style="--c:' + V.me.tcolor + '">' + AV(m.av) + " " + esc(m.n) + (m.l ? " 👑" : "") + "</span>"; }).join("") + "</div>";
  }
  function leadName() { var l = (V.mates || []).filter(function (m) { return m.l; })[0]; return l ? l.n : "القائد"; }
  function pickDrawer() {
    if (V.g !== "draw") return "";
    if (V.rest) return '<p class="pnote">😌 فريقكم يرتاح من الرسم هالجولة — خمّنوا رسمات الفرق الثانية (+15 لو سبقتوهم)</p>';
    if (!V.canPick) return '<p class="pnote">✏️ ' + (V.solo ? "الرسّام هالجولة" : "يرسم لفريقكم") + ': <b>' + esc(V.drawerName || "—") + "</b>" + (V.drawer === pidSelf() ? " — هذا أنت! 🎨" : "") + "</p>";
    return '<p class="label">✏️ مين يرسم لفريقكم؟</p><div class="popts two">' + (V.mates || []).map(function (m) { return '<button class="popt" data-p="drawer" data-id="' + esc(m.id) + '" aria-pressed="' + (V.drawer === m.id) + '">' + AV(m.av) + " " + esc(m.n) + "</button>"; }).join("") + "</div>";
  }
  function pidSelf() { return pid; }
  function body() {
    var ph = V.phase, p = V.p || {}, lead = V.me.lead;
    if (V.paused) return '<div class="msg big">⏸<br>اللعبة واقفة شوي</div>';
    if (ph === "lobby") return '<div class="msg big">أنت داخل! 🎉<br><small>' + (V.solo ? "🙋 كل واحد يلعب لحاله" : "فريقك: " + V.me.ticon + " " + esc(V.me.tname) + (lead ? " — وأنت القائد 👑" : "")) + "</small></div>" + (V.solo ? "" : mates()) + '<p class="hint2">انتظروا المقدّم يبدأ الجولات</p>';
    if (ph === "intro") return '<div class="msg"><span class="pbig">' + V.gicon + "</span><br>" + esc(V.gname) + '<br><small>اللعبة ' + (V.gi + 1) + " من " + V.gN + "</small></div>" +
      '<ol class="phow">' + (V.how || []).map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ol>" +
      (V.gmode === "lead" ? '<p class="pnote">' + (lead ? "👑 أنت القائد هالجولة: اسمع اقتراحات فريقك ثم اعتمد جوابهم" : "👑 " + esc(leadName()) + " يعتمد جواب فريقكم — وأنت ترسل له اقتراحاتك") + "</p>" : V.gmode === "all" ? '<p class="pnote">👥 كل واحد يجاوب من جواله</p>' : "") + pickDrawer();
    if (ph === "ready") return '<div class="msg big">استعدوا… 🥁<br><small>' + V.gicon + " " + esc(V.gname) + " · الجولة " + (V.ri + 1) + "</small></div>" + pickDrawer();
    if (ph === "play") return play(p, lead);
    if (ph === "rate") {
      if (p.mine) return '<div class="msg ok">✅ وصل تقييمك<br><small>شوفوا التلفزيون</small></div>';
      return '<p class="pq sm">المطلوب كان: <b>' + esc(p.w) + "</b> " + esc(p.e) + '</p><p class="hint2">قيّموا رسمات الفرق الثانية ⭐</p><div class="prate">' + (p.items || []).map(function (it) {
        var cur = draft.stars[it.i] || 0;
        return '<div class="pri" style="--c:' + it.color + '"><b>' + it.icon + " " + esc(it.name) + "</b>" + U.strokesSvg(it.s, "jw-draw sm") + '<div class="pstars">' + [1, 2, 3, 4, 5].map(function (n) { return '<button class="pst" data-p="star" data-t="' + it.i + '" data-v="' + n + '" aria-pressed="' + (n <= cur) + '" aria-label="' + n + ' نجوم">★</button>'; }).join("") + "</div></div>";
      }).join("") + '</div><button class="btn go big" data-p="rate"' + (Object.keys(draft.stars).length ? "" : " disabled") + ">أرسل التقييم ⭐</button>";
    }
    if (ph === "reveal") return '<div class="msg big' + (p.pts > 0 ? " ok" : "") + '">' + (p.pts > 0 ? "+" + p.pts + (V.solo ? " لك 🎉" : " لفريقك 🎉") : p.pts < 0 ? p.pts + " 😬" : "ما فيه نقاط هالمرة 😅") + "<br><small>" + esc(p.line || "") + "</small>" + (p.mine != null ? '<br><small>نقاطك أنت: ' + p.mine + "</small>" : "") + "</div>";
    if (ph === "board" || ph === "final") {
      var b = V.board || [], top = Math.max(1, b[0] ? (V.duel ? b[0].gw : b[0].score) : 1);
      var head = ph === "final" ? (V.end === "none" ? '<div class="msg big">🏁 لا فائز<br><small>' + (V.counted ? "صفر للكل" : "ما انحسبت جولة") + "</small></div>"
        : V.end === "shared" ? '<div class="msg big ok">🤝 فوز مشترك: ' + esc(b.filter(function (r) { return (V.duel ? r.gw : r.score) === (V.duel ? b[0].gw : b[0].score); }).map(function (r) { return r.name; }).join(" و ")) + "</div>"
        : V.tied ? '<div class="msg big">⚔️ تعادل!<br><small>المقدّم يحسمها</small></div>' : '<div class="msg big ok">' + (V.win === V.me.team ? (V.solo ? "🏆 " + gw(V.me.name, "فزت", "فزتي") + "!" : "🏆 فاز فريقكم!") : (function (wn) { return "🏆 " + esc(wn) + " " + gw(wn, "فاز", "فازت", "فازوا", "فازن") + "!"; })((b.filter(function (x) { return x.i === V.win; })[0] || {}).name || "")) + "</div>") : '<p class="label">📊 الترتيب</p>';
      return head + '<div class="pboard">' + b.map(function (r, i) { return '<div class="prow' + (r.i === V.me.team ? " me2" : "") + '" style="--c:' + r.color + ";--w:" + (Math.max(0, V.duel ? r.gw : r.score) / top * 100).toFixed(1) + '%"><span class="rk">' + (i + 1) + '</span><span class="nm">' + (r.av && r.av.charAt(0) === "@" ? AV(r.av) : r.icon) + " " + esc(r.name) + '</span><span class="track"><span class="fill"></span></span><span class="sc">' + (V.duel ? (r.gw || 0) + " 🏆" : r.score) + "</span><span></span></div>"; }).join("") + "</div>" + (V.duel ? '<p class="pnote">⚔️ مواجهة: كل لعبة نقطة للأحسن فيها</p>' : "") + finTable(b);
    }
    return '<div class="msg">…</div>';
  }
  /* (1.29) نهاية اللعبة بالجوال: جدول نقاط كل لعبة (مو بس الترتيب) */
  function finTable(b) {
    if (V.phase !== "final" || !V.gt || !V.gt.length) return "";
    return '<div class="pgt-w"><table class="pgt"><thead><tr><th>اللعبة</th>' + b.map(function (r) { return '<th style="--c:' + r.color + '">' + (r.av && r.av.charAt(0) === "@" ? AV(r.av) : r.icon) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      V.gt.map(function (g) { var best = Math.max.apply(null, b.map(function (r) { return g.o[r.i] || 0; })); return "<tr><td>" + esc(g.n) + "</td>" + b.map(function (r) { var x = g.o[r.i] || 0; return '<td class="' + (r.i === V.me.team ? "me " : "") + (x === best && x > 0 ? "b" : "") + '">' + x + "</td>"; }).join("") + "</tr>"; }).join("") +
      '<tr class="tot"><td>المجموع</td>' + b.map(function (r) { return '<td class="' + (r.i === V.me.team ? "me" : "") + '">' + r.score + "</td>"; }).join("") + "</tr></tbody></table></div>";
  }
  function sugList(p, lead) {
    if (!p.sug || !p.sug.length) return '<p class="hint2">💡 اقتراحات فريقك تطلع هنا</p>';
    return '<p class="label">💡 اقتراحات فريقك' + (lead ? " (اضغط وحدة تعبّيها ثم اعتمد)" : "") + '</p><div class="psug">' + p.sug.map(function (s, i) {
      var inner = esc(s.n) + (s.mine ? " (أنت)" : "") + ": <b>" + esc(fmtVal(s.v)) + "</b>";
      return lead ? '<button class="pchip done" data-p="usesug" data-i="' + i + '">' + inner + "</button>"
                  : '<span class="pchip' + (s.mine ? " done" : "") + '">' + inner + "</span>";
    }).join("") + "</div>";
  }
  function stageBar(p, lead) { // ① اقتراحات ② اعتماد القائد
    if (V.solo) return "";
    var locked = p.lock > 0, n = (p.sug || []).length, of = p.sugOf || 0;
    return '<div class="pstage" role="status"><span class="' + (locked ? "on" : "") + '">① اقتراحات ' + n + "/" + of + '</span>' +
      '<span class="' + (locked ? "" : "on") + '">② ' + (lead ? "اعتمادك 👑" : "اعتماد " + esc(leadName()) + " 👑") + "</span></div>";
  }
  function fmtVal(v) { if (v && typeof v === "object") return "📍 " + v.lat.toFixed(1) + "، " + v.lon.toFixed(1); return typeof v === "number" ? U.fmtNum(v) : String(v == null ? "" : v); }
  /* (1.48) صورة «وش سنة الصورة؟» بجوال اللاعب (نفس صورة التلفزيون) — لو ما انفتحت تختفي والتلفزيون يعرضها */
  function yrPhoto(p) { return p.img ? '<figure class="pyph"><img src="' + esc(p.img) + '" alt="الصورة المطلوب تخمين سنتها" decoding="async" onerror="this.parentNode.style.display=\'none\'"></figure>' : ""; }
  function play(p, lead) {
    var g = V.g;
    if (g === "year" && p.yr) { var yv = draft.yr != null ? draft.yr : p.val;
      return yrPhoto(p) + '<p class="pq sm">🗓️ في أي سنة التُقطت الصورة؟' + (p.grp ? "<br><small>اتفقوا على سنة وحدة</small>" : "") + '</p>' +
        '<div class="pyv" dir="ltr"><button class="btn" data-p="yrstep" data-v="-10">−10</button><button class="btn" data-p="yrstep" data-v="-1">−1</button><b id="pyn">' + yv + '</b><button class="btn" data-p="yrstep" data-v="1">+1</button><button class="btn" data-p="yrstep" data-v="10">+10</button></div>' +
        '<input id="pyr" class="pyr" type="range" dir="ltr" min="' + p.lo + '" max="' + p.hi + '" step="1" value="' + yv + '" aria-label="السنة"><p class="jw-ylim" dir="ltr"><span>' + p.lo + "</span><span>" + p.hi + "</span></p>" +
        ((p.opts && p.opts.length) ? '<div class="pyopts" dir="ltr" role="group" aria-label="خيارات سنوات قريبة"><span class="pyopts-t">خيارات قريبة:</span>' + p.opts.map(function (o) { return '<button class="btn pyopt' + (o === yv ? " on" : "") + '" data-p="yropt" data-v="' + o + '" aria-pressed="' + (o === yv) + '">' + o + "</button>"; }).join("") + "</div>" : "") +
        '<button class="btn go big" data-p="yrok">✅ أكّد ' + yv + "</button>"; }
    if (g === "year" && p.yw) return yrPhoto(p) + (p.done ? '<div class="msg big">✅ وصلت إجابتكم<br><small>انتظروا الباقين — السنة تنكشف على التلفزيون</small></div>' : p.leadName ? '<div class="msg big">👀 شوفوا الصورة وتشاوروا<br><small>👑 الاعتماد عند القائد ' + esc(p.leadName) + (p.lo && p.hi ? ' — السنة بين ' + p.lo + ' و' + p.hi : '') + '</small></div>' : '<div class="msg big">👀 شوفوا الصورة<br><small>' + (p.lo && p.hi ? 'السنة بين ' + p.lo + ' و' + p.hi : '') + '</small></div>');
    if (p.tv || V.gmode === "tv") return '<div class="msg big">📺 شوفوا التلفزيون<br><small>' + esc(V.gname || "") + " تنلعب بالدور على الشاشة بالريموت</small></div>";
    if (window.FD_UI && FD_UI.sync) FD_UI.sync(V.key);
    if (window.WH_UI && WH_UI.K[g]) return WH_UI.phone(V, p, { esc: esc, pin: !!myPin, pinAt: myPin, q: draft.fdq || "", m: draft.fdm || "list" });
    if (window.HL_UI && HL_UI.K[g]) return HL_UI.phone(V, p, { esc: esc });
    if (window.FD_UI && FD_UI.K[g]) return FD_UI.phone(V, p, { esc: esc, fmt: U.fmtNum, q: draft.fdq || "", m: draft.fdm || "list" });
    if (g === "quick") {
      var fl = p.flash != null, mine = p.mine;
      return '<p class="pq sm">' + esc(p.cond) + ' <small>(' + (p.stage + 1) + '/3)</small></p><div class="pgrid2" style="--cols:' + p.cols + '">' + p.cells.map(function (c, i) {
        var cls = fl ? (i === p.flash ? " ok" : " dim") : mine ? (i === mine.i ? (mine.ok ? " ok" : " no") : " dim") : "";
        return '<button class="pcell' + cls + '" data-p="cell" data-i="' + i + '"' + (mine || fl ? " disabled" : "") + ' aria-label="خانة ' + (i + 1) + '">' + U.cellSvg(c) + "</button>";
      }).join("") + "</div>" + (mine ? '<p class="hint2">' + (mine.ok ? "✅ صح! انتظروا المرحلة الجاية" : "❌ غلط — المرحلة الجاية تعوّض") + "</p>" : "");
    }
    if (g === "order") { /* (1.18) «رتّبها»: اضغط البطاقات بالترتيب — آخر بطاقة تنحط لحالها */
      var cs = p.cards || [], n = cs.length;
      if (p.mine) return '<p class="pq sm">🔢 ' + esc(p.t) + '</p><div class="msg ok sm2">✅ وصل ترتيبك — انتظروا الباقين</div><ol class="pord done">' + p.mine.map(function (i) { return "<li>" + esc(cs[i]) + "</li>"; }).join("") + "</ol>";
      if (p.hide) return '<p class="pq sm">❓ ' + esc(p.t) + '</p><div class="msg sm2">🤔 جولة المجهول: طريقة الترتيب تنكشف بعد ثواني…</div><div class="pcards">' + cs.map(function (c) { return '<span class="pcard dim">' + esc(c) + "</span>"; }).join("") + "</div>";
      var ord = (draft.ord || []).filter(function (i) { return i < n; }), left = [];
      for (var oi = 0; oi < n; oi++) if (ord.indexOf(oi) < 0) left.push(oi);
      var slots = ""; for (var si = 0; si < n; si++) { var ci = ord[si]; slots += ci != null ? '<button class="pslot on" data-p="unord" data-i="' + si + '" aria-label="شيل ' + esc(cs[ci]) + '"><span class="pn">' + (si + 1) + "</span>" + esc(cs[ci]) + "</button>" : '<span class="pslot"><span class="pn">' + (si + 1) + "</span>" + (si === 0 ? "⬆️ " + esc(p.top) : si === n - 1 ? "⬇️ " + esc(p.bot) : "") + "</span>"; }
      return '<p class="pq sm">🔢 ' + esc(p.t) + '<br><small>' + esc(p.r) + "</small></p>" + '<div class="pslots">' + slots + "</div>" +
        (left.length ? '<p class="hint2">اضغط البطاقة اللي بعدها 👇</p><div class="pcards">' + left.map(function (i) { return '<button class="pcard" data-p="ord" data-i="' + i + '">' + esc(cs[i]) + "</button>"; }).join("") + "</div>" : "") +
        '<div class="row">' + (ord.length ? '<button class="btn sm" data-p="ordundo">↩️ تراجع</button>' : "") + '<button class="btn go big" data-p="ordsend"' + (ord.length === n ? "" : " disabled") + ">أرسل الترتيب ✔</button></div>";
    }
    if (g === "quiz") {
      if (p.mine != null) return '<p class="pq sm">' + esc(p.q) + '</p><div class="msg ok">✅ وصل جوابك: ' + esc(p.opts[p.mine]) + "</div>";
      return '<p class="pq sm">' + esc(p.q) + '</p><div class="popts">' + p.opts.map(function (o, i) { return '<button class="popt jw-o' + i + '" data-p="opt" data-i="' + i + '"><span class="pn">' + (i + 1) + "</span>" + esc(o) + "</button>"; }).join("") + "</div>";
    }
    if (g === "desc") { /* (1.14) «عين الصقر»: الصورة على التلفزيون بس، والأسئلة الثلاثة هنا */
      if (p.look) return '<div class="msg big">👀 احفظوا كل تفصيلة!<br><small>الصورة على التلفزيون — بتختفي وبعدها ٣ أسئلة</small></div>';
      var em = p.mine, fl2 = p.flash != null;
      return '<p class="pq sm">👁️ ' + esc(p.q) + ' <small>(' + (p.stage + 1) + "/" + (p.n || 3) + ')</small></p><div class="popts">' + (p.o || []).map(function (o, i) {
        var cls = fl2 ? (i === p.flash ? " ok" : " dim") : em ? (i === em.i ? " sent" : " dim") : "";
        return '<button class="popt jw-o' + i + cls + '" data-p="opt" data-i="' + i + '"' + (em || fl2 ? " disabled" : "") + ' aria-pressed="' + !!(em && em.i === i) + '"><span class="pn">' + (p.e && p.e[i] ? p.e[i] : p.ty === "count" ? "أبجد".charAt(i) : i + 1) + "</span>" + esc(o) + "</button>";
      }).join("") + "</div>" + (fl2 ? '<p class="hint2">' + (em ? (em.i === p.flash ? "✅ صح!" : "❌ غلط") : "⏱ ما جاوبت") + "</p>" : em ? '<p class="hint2">✅ وصل جوابك — انتظروا الباقين</p>' : "");
    }
    if (g === "draw") { /* (1.14) الرسّام يرسم والباقي يخمّنون من جوالاتهم */
      var gl = (p.gl || []).slice(-4).map(function (x) { return "<u>" + esc(x.n) + ": " + esc(x.v) + (x.hot && !V.solo ? " 🔥" : "") + "</u>"; }).join("");
      if (p.drawer) {
        var st = p.solved ? '<div class="msg ok sm2">✅ ' + esc(p.solved.by) + " عرفها بـ " + (Math.round(p.solved.ms / 100) / 10) + " ث!</div>" : V.solo ? '<p class="hint2">عرفها ' + (p.got || 0) + " من " + (p.of || 0) + "</p>" : p.open ? '<p class="hint2">🔓 رسمتك مفتوحة للفرق الثانية (فريقك ما فيه غيرك)</p>' : "";
        return '<p class="pq sm jw-dw">🤫 ارسم: <b>' + esc(p.w) + "</b> " + esc(p.e || "") + (p.tw ? '<br><small>🎯 ' + esc(p.tw.t) + "</small>" : "") + '</p><p class="hint2">🚫 لا حروف ولا أرقام</p>' + st +
          '<div class="pcanvas" data-mj-nozoom><canvas id="pcv" width="1000" height="1000" aria-label="لوحة الرسم"></canvas></div><div class="row"><button class="btn sm" data-p="undo">↩️ تراجع</button><button class="btn sm" data-p="clear">🗑 مسح</button></div>' + (gl ? '<p class="pgl">' + gl + "</p>" : "");
      }
      if (p.bi < 0) return '<div class="msg">🎨 الرسمات على التلفزيون<br><small>' + (V.solo ? "انتظر دورك" : "رسمة فريقكم خلصت — شجّعوا!") + "</small></div>";
      var who = V.solo ? "✏️ " + esc(p.dn) + " يرسم" : p.own ? "✏️ " + esc(p.dn) + " يرسم لفريقكم" : "🔓 رسمة " + esc(p.dteam) + " (" + esc(p.dn) + ") مفتوحة لكم";
      if (p.done) return '<p class="pq sm">' + who + '</p><div class="msg ok">✅ ' + (p.mine != null ? "عرفتها بـ " + (Math.round(p.mine / 100) / 10) + " ث!" : esc(p.by || "فريقكم") + " عرفها!") + "</div>" + U.strokesSvg(p.s, "jw-draw sm");
      var last = p.last ? '<p class="hint2">' + (p.last.ok ? "✅" : p.last.hot && !V.solo ? "🔥 قريب! «" + esc(p.last.v) + "»" : "❌ «" + esc(p.last.v) + "» مو هي") + "</p>" : "";
      return '<p class="pq sm">' + who + " — وش يرسم؟</p>" + U.strokesSvg(p.s, "jw-draw sm") + last +
        '<div class="row"><input id="pg" maxlength="30" autocomplete="off" placeholder="اكتب تخمينك" value="' + esc(draft.g || "") + '"><button class="btn go" data-p="guess">خمّن ✔</button></div>' + (gl ? '<p class="pgl">' + gl + "</p>" : "");
    }
    /* ألعاب القائد: price · num · snap · pin */
    var sent = p.sent != null && p.sent !== "", top = "";
    if (g === "price") top = '<div class="pprod"><span>' + esc(p.ic) + "</span><b>" + esc(p.n) + "</b><small>" + esc(p.spec) + '</small></div><p class="hint2">كم سعره بالريال؟ 💰</p>';
    else if (g === "num") top = '<p class="pq sm">' + esc(p.q) + "</p>" + (p.u ? '<p class="hint2">الجواب بـ: ' + esc(p.u) + "</p>" : "");
    else if (g === "snap") top = '<div class="msg sm2">👀 شوفوا التلفزيون — وش هذا؟<br><small>اللقطة ' + (p.stage + 1) + " من ٣ · " + [100, 70, 40][p.stage] + " نقطة لو جاوبتوا الحين</small>" + (p.hint ? '<br><small>' + esc(p.hint) + "</small>" : "") + "</div>";
    else if (g === "pin") top = '<p class="pq sm">📍 ' + esc(p.q) + "</p>";
    if (sent) return top + '<div class="msg ok">✅ ' + (lead ? "أرسلت" : esc(p.sentBy || "القائد") + " أرسل") + ": <b>" + esc(fmtVal(p.sent)) + "</b>" + (g === "pin" ? "" : "") + "</div>";
    var input = "";
    if (g === "pin") input = '<div class="pmap" id="pmap" data-mj-nozoom></div><div class="row pmapb"><button class="btn sm" data-p="zin" aria-label="تقريب">＋</button><button class="btn sm" data-p="zout" aria-label="تبعيد">－</button><button class="btn sm" data-p="zreset" aria-label="رجوع للخريطة كاملة">⟲</button></div>' +
      '<p class="hint2">' + (myPin ? "📍 الدبوس جاهز — " : "اضغط على الخريطة تحط الدبوس · ") + "اسحب بإصبع وقرّب بإصبعين</p>";
    else input = '<input id="pv" ' + (g === "snap" ? 'maxlength="40" placeholder="اكتب الجواب"' : 'inputmode="decimal" maxlength="14" dir="ltr" placeholder="' + (g === "price" ? "مثلاً 2500" : "اكتب رقم") + '"') + ' value="' + esc(draft.v) + '" aria-label="الجواب">' + (g !== "snap" ? '<p class="hint2" id="pvf">' + (draft.v && isFinite(U.parseNum(draft.v)) ? "= " + U.fmtNum(U.parseNum(draft.v)) + (g === "price" ? " ريال" : "") : "") + "</p>" : "");
    var dis = g === "pin" ? !myPin : !draft.v, locked = !V.solo && p.lock > 0;
    if (lead) return stageBar(p, true) + top + input +
      '<button class="btn go big" data-p="send"' + (dis || locked ? " disabled" : "") + ">" +
      (V.solo ? "✅ أرسل جوابك" : locked ? "⏳ اسمعوا الاقتراحات أولاً… (" + Math.ceil(p.lock / 1000) + ")" : "👑 اعتمد وأرسل جواب الفريق") + "</button>" +
      (V.solo ? "" : sugList(p, true));
    return stageBar(p, false) + top + input + '<button class="btn big" data-p="sug"' + (dis ? " disabled" : "") + ">💡 اقترح على " + esc(leadName()) + "</button>" +
      (p.my != null ? '<p class="hint2">اقتراحك وصل: <b>' + esc(fmtVal(p.my)) + "</b> — تقدر تعدّله قبل الاعتماد</p>" : '<p class="hint2">👑 ' + esc(leadName()) + " يعتمد جواب الفريق بعد الاقتراحات</p>") + sugList(p, false);
  }
  function sigOf() { return JSON.stringify([V && V.phase, V && V.paused, V && V.key, V && V.p, V && V.me, V && V.mates, V && V.board, V && V.drawer, V && V.canPick, V && V.rest, V && V.win, V && V.tied, V && V.end, V && V.counted, status, kicked, closedRoom, joined, verBad]); }
  function paint(force) {
    var app = $("#app"); if (!app) return;
    if (!code || needKey) { app.innerHTML = '<section class="pjoin"><h1 class="title sm"><em>لمّة</em></h1><form id="cf"><label>الصق رابط الدعوة كاملاً<input id="cc" dir="ltr" placeholder="https://…?room=12345#k=…" autocomplete="off"></label><button class="btn go big">دخول</button></form><p class="pnet">الدخول بمسح QR من التلفزيون أو لصق رابط الدعوة — الرقم وحده ما يدخّلك غرفة مشفّرة.</p></section>'; return; }
    if (closedRoom) { app.innerHTML = '<div class="msg big">🚪 انقفلت الغرفة<br><small>المضيف أنهى الجلسة للكل — امسح QR الغرفة الجديدة من الشاشة</small></div>'; return; }
    if (kicked) { app.innerHTML = '<div class="msg big">انشلت من الغرفة 👋<br><small>اسأل المقدّم يرجعك</small></div>'; return; }
    if (full) { app.innerHTML = '<div class="msg big">الغرفة ممتلئة 🙏<br><small>اكتمل عدد اللاعبين — جرّب بعد ما يطلع أحد</small></div>'; return; }
    if (!joined) { if (!force && app.querySelector("#jf")) return; app.innerHTML = vJoin(); return; }
    if (!V) { app.innerHTML = '<div class="msg big">جاري الاتصال… 📡</div>' + netLine(); return; }
    var sig = sigOf();
    if (!force && sig === lastSig) { tickTimer(); return; }
    if (penDown && $("#pcv") && V.phase === "play" && V.g === "draw") { paintLater = true; return; } // ما نعيد الرسم والإصبع على اللوحة
    lastSig = sig;
    var focusId = document.activeElement && document.activeElement.id, selS = null;
    try { if (focusId && document.activeElement.selectionStart != null) selS = [document.activeElement.selectionStart, document.activeElement.selectionEnd]; } catch (e) {}
    app.innerHTML = verLine() + header() + timer() + '<div class="pbody">' + body() + "</div>" + netLine();
    if (focusId) { var f = document.getElementById(focusId); if (f) { f.focus(); try { if (selS) f.setSelectionRange(selS[0], selS[1]); } catch (e) {} } }
    if ($("#pcv")) setupCanvas();
    if ($("#pmap")) setupMap();
    if ($("#fdmap") && window.FD_UI) FD_UI.mapSetup(V.p, esc, U);
    if (window.HL_UI) HL_UI.count();
  }
  var tickSec = 0;
  var lockEndsAt = 0;
  function tickTimer() {
    if (lockEndsAt && Date.now() >= lockEndsAt) { lockEndsAt = 0; lastSig = ""; paint(true); } // انفتح الاعتماد
    if (window.HL_UI) HL_UI.tick(V);
    var el = $("#pt"); if (!el || !V || !V.total) return;
    var left = V.paused ? V.left : Math.max(0, endsAt - Date.now());
    var sp = el.querySelector("span"), b = el.querySelector("b"); if (sp) sp.style.width = Math.min(100, left / V.total * 100).toFixed(1) + "%"; if (b) b.textContent = Math.ceil(left / 1000); el.classList.toggle("hot", left < 6000);
    var sec = Math.ceil(left / 1000); if (!V.paused && V.phase === "play" && sec <= 3 && sec > 0 && sec !== tickSec) { tickSec = sec; beep("tick"); } else if (sec > 3) tickSec = 0;
  }
  setInterval(tickTimer, 250);
  function hlc() { return { V: V, send: send, buzz: buzz, paint: function () { lastSig = ""; paint(true); } }; }
  setInterval(function () { if (window.HL_UI && V && status === "online") HL_UI.retry(hlc()); }, 1500);

  /* ---------------- الرسم بالإصبع ---------------- */
  function setupCanvas() {
    var cv = $("#pcv"), cx = cv.getContext("2d"), cur = null, lim = V.p && V.p.tw && V.p.tw.strokes;
    function redraw() { cx.fillStyle = "#fff"; cx.fillRect(0, 0, 1000, 1000); cx.strokeStyle = "#111827"; cx.lineWidth = 14; cx.lineCap = "round"; cx.lineJoin = "round"; strokesL.forEach(function (s) { cx.beginPath(); cx.moveTo(s[0], s[1]); if (s.length === 2) cx.lineTo(s[0] + 0.1, s[1]); for (var i = 2; i < s.length; i += 2) cx.lineTo(s[i], s[i + 1]); cx.stroke(); }); }
    function pt(e) { var r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(1000, Math.round((e.clientX - r.left) / r.width * 1000))), Math.max(0, Math.min(1000, Math.round((e.clientY - r.top) / r.height * 1000)))]; }
    cv.onpointerdown = function (e) { e.preventDefault(); if (lim && strokesL.length >= lim) { flash("التحدي: " + lim + (lim === 1 ? " خط بس" : " خطوط بس") + " — امسح لو تبي تعيد"); return; } try { cv.setPointerCapture(e.pointerId); } catch (er) {} penDown = true; cur = pt(e); strokesL.push(cur); drawDirty = true; redraw(); };
    cv.onpointermove = function (e) { if (!cur) return; e.preventDefault(); var q = pt(e), n = cur.length; if (Math.abs(q[0] - cur[n - 2]) + Math.abs(q[1] - cur[n - 1]) < 8 || cur.length > 1200) return; cur.push(q[0], q[1]); drawDirty = true; cx.beginPath(); cx.moveTo(cur[n - 2], cur[n - 1]); cx.lineTo(q[0], q[1]); cx.stroke(); };
    cv.onpointerup = cv.onpointercancel = function () { cur = null; penDown = false; if (drawDirty) { drawDirty = false; send({ t: "strokes", s: strokesL }); } if (paintLater) { paintLater = false; lastSig = ""; setTimeout(paint, 0); } };
    cv.style.touchAction = "none";
    redraw();
  }
  setInterval(function () { if (drawDirty && V && V.phase === "play" && V.g === "draw") { drawDirty = false; send({ t: "strokes", s: strokesL }); } }, 450);

  /* ---------------- خريطة الدبوس ---------------- */
  function setupMap() {
    var box = $("#pmap"), p = V.p || {}, vb0 = p.vb; if (!vb0) return;
    // (1.34) العالم كله: نملا الصندوق بدل شريطين بحر فوق وتحت — نمدّ الارتفاع (قطب/بحر قليل) ونقص أطراف الباسفيك الزايدة بس
    var fillBox = function (v) {
      if (!v || v[2] < 600) return v; var r = box.getBoundingClientRect(), a = r.width && r.height ? r.width / r.height : 0; if (!a) return v;
      var w = v[2], h = w / a, cx = v[0] + w / 2, cy = v[1] + v[3] / 2; if (h > 500) { h = 500; w = h * a; } if (h < v[3]) { h = v[3]; w = h * a; }
      return [Math.max(0, Math.min(1000 - w, cx - w / 2)), Math.max(0, Math.min(500 - h, cy - h / 2)), w, h];
    };
    if (!mv) mv = fillBox(vb0.slice());
    var vbHome = fillBox(vb0.slice());
    box.innerHTML = U.mapSvg(mv, pinsNow(), { grid: true });
    var svg = box.querySelector("svg"), ptrs = {}, start = null, moved = 0;
    function setVB() { svg.setAttribute("viewBox", mv.map(function (n) { return n.toFixed(3); }).join(" ")); }
    function redrawPins() { var g = svg.querySelector(".jw-pins"); if (g) g.innerHTML = U.pinsMarkup(mv, pinsNow()); }
    // (1.21) من مقاس الصندوق والـviewBox (xMidYMid meet) مباشرة — getScreenCTM بسفاري يغلط مع zoom/التكبير
    function toSvg(cx0, cy0) { var r = svg.getBoundingClientRect(); if (!r.width || !r.height) return null; var k = Math.min(r.width / mv[2], r.height / mv[3]), ox = r.left + (r.width - mv[2] * k) / 2, oy = r.top + (r.height - mv[3] * k) / 2; return { x: mv[0] + (cx0 - ox) / k, y: mv[1] + (cy0 - oy) / k }; }
    function zoomAt(k, cx0, cy0) {
      var w = Math.max(vb0[2] / 12, Math.min(vb0[2] * 1.6, mv[2] * k)), h = w * mv[3] / mv[2], c = cx0 != null ? toSvg(cx0, cy0) : { x: mv[0] + mv[2] / 2, y: mv[1] + mv[3] / 2 };
      if (!c) return; var fx = (c.x - mv[0]) / mv[2], fy = (c.y - mv[1]) / mv[3];
      mv = [c.x - fx * w, c.y - fy * h, w, h]; setVB(); redrawPins();
    }
    box._zoom = zoomAt; box._reset = function () { mv = vbHome.slice(); setVB(); redrawPins(); };
    // (1.30) مناطق سريعة: كل منطقة تملا الخريطة (بدل محيط فاضي فوق وتحت)
    var REG = [["🌍 العالم", -180, -60, 180, 84], ["أوروبا", -12, 35, 45, 72], ["آسيا", 25, -10, 150, 60], ["أفريقيا", -20, -36, 52, 38], ["أمريكا الشمالية", -170, 5, -50, 75], ["أمريكا الجنوبية", -92, -56, -34, 14], ["أوقيانوسيا", 110, -48, 180, 0]];
    box._region = function (i) {
      var r = REG[i]; if (!r) return; var rc = svg.getBoundingClientRect(), a = rc.width && rc.height ? rc.width / rc.height : 1;
      var x0 = (r[1] + 180) / 360 * 1000, x1 = (r[3] + 180) / 360 * 1000, y0 = (90 - r[4]) / 180 * 500, y1 = (90 - r[2]) / 180 * 500;
      var w = Math.max(x1 - x0, (y1 - y0) * a), h = w / a; mv = [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h]; setVB(); redrawPins();
    };
    if (!box.nextElementSibling || !box.nextElementSibling.classList.contains("pregs")) { var rg = document.createElement("div"); rg.className = "pregs"; rg.innerHTML = REG.map(function (r, i) { return '<button class="chip" data-p="zreg" data-v="' + i + '">' + r[0] + "</button>"; }).join(""); box.parentNode.insertBefore(rg, box.nextSibling); }
    svg.style.touchAction = "none";
    svg.addEventListener("pointerdown", function (e) { try { svg.setPointerCapture(e.pointerId); } catch (er) {} ptrs[e.pointerId] = { x: e.clientX, y: e.clientY }; if (Object.keys(ptrs).length === 1) { start = { x: e.clientX, y: e.clientY, t: Date.now() }; moved = 0; } });
    svg.addEventListener("pointermove", function (e) {
      if (!ptrs[e.pointerId]) return; var ids = Object.keys(ptrs), old = ptrs[e.pointerId], r = svg.getBoundingClientRect();
      if (ids.length === 1) { var dx = e.clientX - old.x, dy = e.clientY - old.y; moved += Math.abs(dx) + Math.abs(dy); var sc = Math.max(mv[2] / r.width, mv[3] / r.height); mv[0] -= dx * sc; mv[1] -= dy * sc; setVB(); }
      else if (ids.length === 2) { var o = ptrs[ids[0] === String(e.pointerId) ? ids[1] : ids[0]], d0 = Math.hypot(old.x - o.x, old.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y); moved += 99; if (d0 > 0 && d1 > 0) zoomAt(d0 / d1, (e.clientX + o.x) / 2, (e.clientY + o.y) / 2); }
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    });
    var up = function (e) {
      var was = Object.keys(ptrs).length; delete ptrs[e.pointerId];
      if (was === 1 && start && moved < 10 && Date.now() - start.t < 600) { var q = toSvg(e.clientX, e.clientY); if (q) { myPin = U.unproj(q.x, q.y); buzz(); beep("tap"); lastSig = ""; paint(); return; } }
      if (!Object.keys(ptrs).length) redrawPins();
    };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", function (e) { delete ptrs[e.pointerId]; });
    svg.addEventListener("wheel", function (e) { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); }, { passive: false });
  }
  function pinsNow() {
    var p = V.p || {}, out = [];
    (p.sug || []).forEach(function (s) { if (s.v && typeof s.v === "object") out.push({ lat: s.v.lat, lon: s.v.lon, c: "#fbbf24", k: "sug", t: s.n }); });
    if (myPin) out.push({ lat: myPin.lat, lon: myPin.lon, c: V.me.tcolor, k: "team" });
    return out;
  }

  /* ---------------- الأزرار ---------------- */
  var flashT;
  function flash(msg) { var t = $("#toast"); if (!t) return; t.textContent = msg; t.hidden = false; clearTimeout(flashT); flashT = setTimeout(function () { t.hidden = true; }, 2600); }
  document.addEventListener("click", function (e) {
    var av = e.target.closest("[data-av]");
    if (av) { me.av = av.getAttribute("data-av"); saveMe(); [].forEach.call(document.querySelectorAll("[data-av]"), function (b) { b.setAttribute("aria-pressed", b === av); }); return; }
    var b = e.target.closest("[data-p]"); if (!b || b.disabled || !V) return;
    var a = b.getAttribute("data-p"), ms = Math.round(performance.now() - t0);
    if (a === "reload") { location.reload(); return; }
    if (a === "snd") { sndOn = !sndOn; Store.set("jw_psnd_v1", sndOn); b.textContent = sndOn ? "🔊" : "🔇"; b.setAttribute("aria-pressed", sndOn); b.setAttribute("aria-label", sndOn ? "كتم الصوت" : "تشغيل الصوت"); lastSig = ""; beep("tap"); return; }
    if (a !== "fs") beep(SEND_A[a] ? "ok" : a === "unord" || a === "ordundo" || a === "undo" ? "undo" : "tap");
    if (a === "fs") { try { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { var de = document.documentElement; (de.requestFullscreen || de.webkitRequestFullscreen).call(de); } } catch (er) {} setTimeout(function () { paint(true); }, 300); return; }
    if (a === "ord" || a === "unord" || a === "ordundo") {
      var cn = ((V.p || {}).cards || []).length, o = (draft.ord || []).slice(), ix = +b.getAttribute("data-i");
      if (a === "ord" && o.indexOf(ix) < 0) { o.push(ix); if (o.length === cn - 1) for (var z = 0; z < cn; z++) if (o.indexOf(z) < 0) o.push(z); }
      else if (a === "unord") o.splice(ix, 1);
      else o.pop();
      draft.ord = o; buzz(); paint(true); return;
    }
    if (a === "yrstep") { var yp = V.p || {}, y0 = draft.yr != null ? draft.yr : yp.val; draft.yr = Math.max(yp.lo, Math.min(yp.hi, (+y0 || 0) + (+b.getAttribute("data-v")))); lastSig = ""; paint(true); return; }
    if (a === "yropt") { var yo = V.p || {}, ov = +b.getAttribute("data-v"); if (ov >= yo.lo && ov <= yo.hi) { draft.yr = ov; lastSig = ""; paint(true); } return; }
    if (a === "yrok") { var yq = V.p || {}, y1 = draft.yr != null ? draft.yr : yq.val; send({ t: "yr", v: y1 }); b.disabled = true; buzz(); return; }
    if (a === "ordsend") { if ((draft.ord || []).length !== ((V.p || {}).cards || []).length) return; send({ t: "ans", v: draft.ord, ms: ms }); b.disabled = true; buzz(); return; }
    if (a === "whsend") { if (!myPin) return; send({ t: "ans", v: myPin, ms: ms }); b.disabled = true; buzz(); return; }
    if (a === "fdc") { send({ t: "ans", v: b.getAttribute("data-c"), ms: ms }); [].forEach.call(document.querySelectorAll(".fd-c"), function (x) { x.disabled = true; }); buzz(); return; }
    if (a.slice(0, 2) === "hl") { HL_UI.tap(a, b, hlc()); return; }
    if (a === "cell") { send({ t: "ans", v: +b.getAttribute("data-i"), ms: ms }); b.classList.add("sent"); [].forEach.call(document.querySelectorAll(".pcell"), function (x) { x.disabled = true; }); buzz(); }
    else if (a === "opt") { send({ t: "ans", v: +b.getAttribute("data-i"), ms: ms }); [].forEach.call(document.querySelectorAll(".popt"), function (x) { x.disabled = true; x.setAttribute("aria-pressed", x === b); }); buzz(); }
    else if (a === "send" || a === "sug") {
      var val = V.g === "pin" ? myPin : draft.v; if (!val) return;
      if (V.g !== "pin" && V.g !== "snap" && !isFinite(U.parseNum(val))) { flash("اكتب رقم صحيح"); return; }
      send({ t: a === "send" ? "ans" : "sug", v: V.g === "pin" ? val : V.g === "snap" ? val : U.parseNum(val), ms: ms }); b.disabled = true; buzz();
      if (a === "sug") flash("💡 وصل اقتراحك للقائد");
    }
    else if (a === "usesug") { var s = (V.p.sug || [])[+b.getAttribute("data-i")]; if (s) { if (V.g === "pin") { myPin = s.v; } else draft.v = String(s.v); lastSig = ""; paint(); } }
    else if (a === "guess") { var gi = $("#pg"), gv = (gi ? gi.value : draft.g || "").trim(); if (!gv) { flash("اكتب تخمينك أول 🙂"); return; } send({ t: "guess", v: gv }); draft.g = ""; if (gi) { gi.value = ""; gi.focus(); } buzz(); }
    else if (a === "desc") { var tx = ($("#pd") || {}).value || draft.d; if (!String(tx).trim()) { flash("اكتب شي أول 🙂"); return; } send({ t: "ans", v: tx }); b.disabled = true; buzz(); }
    else if (a === "star") { draft.stars[b.getAttribute("data-t")] = +b.getAttribute("data-v"); lastSig = ""; paint(); }
    else if (a === "rate") { send({ t: "rate", v: draft.stars }); b.disabled = true; buzz(); }
    else if (a === "undo") { strokesL.pop(); drawDirty = true; setupCanvas(); }
    else if (a === "clear") { strokesL = []; drawDirty = true; setupCanvas(); }
    else if (a === "done") { send({ t: "strokes", s: strokesL, done: true }); drawDirty = false; buzz(); }
    else if (a === "drawer") send({ t: "drawer", id: b.getAttribute("data-id") });
    else if (a === "zin" || a === "zout") { var m = $("#pmap"); if (m && m._zoom) m._zoom(a === "zin" ? 1 / 1.6 : 1.6); }
    else if (a === "fdtab") { draft.fdm = b.getAttribute("data-v"); lastSig = ""; paint(); }
    else if (a === "zreg") { var m3 = $("#pmap"); if (m3 && m3._region) m3._region(+b.getAttribute("data-v")); }
    else if (a === "zreset") { var m2 = $("#pmap"); if (m2 && m2._reset) m2._reset(); }
  });
  var draftT = 0;
  document.addEventListener("input", function (e) {
    if (e.target.id === "pv") { draft.v = e.target.value; var f = $("#pvf"); if (f) f.textContent = draft.v && isFinite(U.parseNum(draft.v)) ? "= " + U.fmtNum(U.parseNum(draft.v)) + (V && V.g === "price" ? " ريال" : "") : ""; var bt = document.querySelector('[data-p="send"],[data-p="sug"]'); if (bt) bt.disabled = !draft.v.trim(); }
    if (e.target.id === "pyr") { draft.yr = +e.target.value; var pn = $("#pyn"), pb = document.querySelector('[data-p="yrok"]'); if (pn) pn.textContent = draft.yr; if (pb) pb.textContent = "✅ أكّد " + draft.yr; }
    if (e.target.id === "pg") draft.g = e.target.value;
    if (e.target.id === "hlv") HL_UI.type(e.target.value, V);
    if (e.target.id === "fdq") { draft.fdq = e.target.value; var fl0 = $("#fdl"), tr0 = ((V && V.p && V.p.tries) || []).map(function (t) { return t.c; }); if (fl0 && window.FD_UI && window.FD_GEO) fl0.innerHTML = FD_UI.listFor(draft.fdq, tr0, esc); }
    if (e.target.id === "pd") { draft.d = e.target.value; if (Date.now() - draftT > 2500) { draftT = Date.now(); send({ t: "draft", v: draft.d }); } }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.id === "hlv") { e.preventDefault(); var hb = document.querySelector('[data-p="hlsend"]'); if (hb && !hb.disabled) hb.click(); return; } if (e.key === "Enter" && e.target.id === "pg") { e.preventDefault(); var gb = document.querySelector('[data-p="guess"]'); if (gb) gb.click(); return; } if (e.key === "Enter" && e.target.id === "pv") { e.preventDefault(); var bt = document.querySelector('[data-p="send"],[data-p="sug"]'); if (bt && !bt.disabled) bt.click(); } });
  document.addEventListener("submit", function (e) {
    if (e.target.id === "cf") { e.preventDefault(); var inv = window.WshNet.parseInvite($("#cc").value); if (inv) location.href = location.pathname + "?room=" + inv.code + (params.get("local") ? "&local=1" : "") + "#k=" + inv.key + (inv.fp ? "&f=" + inv.fp : ""); else alert("الصق رابط الدعوة كاملاً مثل ما وصلك (فيه #k=…) — الرمز وحده ما يكفي لغرفة مشفّرة"); return; }
    if (e.target.id !== "jf") return; e.preventDefault();
    var n = ($("#jn").value || "").replace(/\s+/g, " ").trim(); if (!n) return;
    me.name = n.slice(0, 16); me.joined = true; me.joinedCode = code; saveMe(); joined = true; kicked = false; hello(); paint(true);
  });
  setInterval(function () { if (V && V.phase === "play" && V.g === "desc" && draft.d && Date.now() - draftT > 4000) { draftT = Date.now(); send({ t: "draft", v: draft.d }); } }, 2000);

  window.addEventListener("load", function () { connect(); paint(true); });
  window.JW_PHONE = { _msg: function (m) { onMsg(m); }, _send: function (m) { send(m); }, state: function () { return V; }, pin: function (lat, lon) { myPin = { lat: lat, lon: lon }; lastSig = ""; paint(); } };
})();
