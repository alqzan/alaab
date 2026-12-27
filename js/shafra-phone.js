/* «شفرة ألعاب» — جوال اللاعب (مخمّن أو كابتن أو مشاهد). جوال المضيف نفس الصفحة والغرفة شغالة بداخله.
 * ألوان المفتاح تجي من ring (حلقة المفاتيح) وما تنكتب بالصفحة إلا على جوال كابتن وهو كاشفها. */
(function () {
  "use strict";
  var U = window.SHAFRA_UI; if (!U || !U.params.has("room") || U.params.get("tv") === "1") return;
  var E = window.SHAFRA, N = window.MAFIA_NET, RM = window.SHAFRA_ROOM, params = U.params, esc = U.esc, $ = function (s) { return document.querySelector(s); };
  document.body.classList.add("phone", "s-phone");
  var code = String(params.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4), ME = "shf_me_v1" + (params.get("p") ? "_" + params.get("p") : ""), me = {}; try { me = JSON.parse(localStorage.getItem(ME) || "{}") || {}; } catch (e) {}
  if (typeof me !== "object" || Array.isArray(me)) me = {}; if (!me.rooms || typeof me.rooms !== "object" || Array.isArray(me.rooms)) me.rooms = {}; if (typeof me.name !== "string") me.name = ""; if (U.AV.indexOf(me.av) < 0) me.av = U.AV[E.rand(U.AV.length)]; if (!me.size) me.size = 2;
  function saveMe() { /* (P2-4) مقعد/سرّ دعوة كل غرفة ينتهي بعد ٦ ساعات من آخر نشاط فيها؛ المنتهي يُمسح عند أي حفظ/فتح */ var now = Date.now(); Object.keys(me.rooms).forEach(function (c) { var r = me.rooms[c]; if (c === code && r) r.exp = now + 6 * 36e5; else if (!r || !(r.exp > now)) delete me.rooms[c]; }); var k = Object.keys(me.rooms); if (k.length > 6) k.slice(0, k.length - 6).forEach(function (c) { if (c !== code) delete me.rooms[c]; }); try { localStorage.setItem(ME, JSON.stringify(me)); } catch (e) {} }
  Object.keys(me.rooms).forEach(function (c) { var r = me.rooms[c]; if (r && r.exp && !(r.exp > Date.now())) delete me.rooms[c]; }); // منتهٍ عند الفتح لا يُبعث
  var V = null, endsAt = 0, room = null, cl = null, ring = null, tstat = "connecting", mode = "wait", err = "", sheet = "", armed = "", bak = null, part = null, to = null, seat = null, busy = false, home = false, wide = false;
  var cover = false, clueW = "", clueN = 1, warned = "", holdT = null, holdI = -1, dirty = false, late = 0, marks = { r: -1, m: [] };
  try { cover = sessionStorage.getItem("shf_cover") === "1"; var mk = JSON.parse(sessionStorage.getItem("shf_marks") || "null"); if (mk && Array.isArray(mk.m)) marks = mk; } catch (e) {}
  var hosting = params.get("host") === "1" && RM.load() && RM.load().code === code && RM.load().mode === "phone";
  var fpIn = "", invIn = "", lastHs = 0; // بصمة مضيف (هوية) + سرّ دعوة (إذن وقناة) + ختم مضيف ضد إعادة الرسائل
  function send(o) { if (room) room.local(o); else if (cl) cl.send(o); }
  function act(m) { m.pn = V.pn; send({ t: "act", m: m }); if (m.a === "clue" && cl && !room) sent = { m: m, r: V.round }; }
  /* التلميح لو انرسل والمضيف مقطوع: ينعاد أول ما يرجع، والرقم pn يمنع يتكرر أو يوصل متأخر لدور ثاني */
  var sent = null, sentAt = 0;
  function resend(m) { if (!sent) return; if (m.round !== sent.r || m.pn !== sent.m.pn || m.phase !== "CLUE") { sent = null; return; } if (Date.now() - sentAt > 1500) { sentAt = Date.now(); send({ t: "act", m: sent.m }); } }

  function onMsg(m) {
    if (m.hs != null) { if (!Number.isSafeInteger(m.hs) || m.hs <= lastHs) return; lastHs = m.hs; if (seat) { seat.hs = m.hs; saveMe(); } }
    if (m.t === "state") {
      if (seat && m.k && seat.fp !== m.k) { seat.fp = m.k; fpIn = m.k; }
      if (!room && m.i && invIn && m.i !== invIn) { invIn = m.i; if (seat) { seat.inv = invIn; saveMe(); } if (cl) { cl.close(); cl = null; setTimeout(startClient, 1600); } }
      if (V && m.seq < V.seq && !room) return; var old = V; V = m; mode = "in"; busy = false; err = ""; endsAt = Date.now() + (m.rest || 0);
      if (!old || old.phase !== m.phase || old.turn !== m.turn) { armed = ""; if (m.phase !== "LOBBY") { if (sheet !== "log") sheet = ""; } if (m.phase === "CLUE") { clueN = 1; clueW = ""; warned = ""; } }
      if (old && old.pn !== m.pn) endHold(); if (marks.r !== m.round) { marks = { r: m.round, m: [] }; keepMarks(); }
      if (room) { if (old && old.phase !== "OVER") U.honor(m); U.sounds(old, m); if (old && !m.paused && old.paused) home = false; }
      if (m.phase === "OVER" && old && old.phase !== "OVER" && old.phase !== "LOBBY") { late = Date.now() + (m.win.why === "black" ? 2400 : 1300); setTimeout(render, late - Date.now() + 20); if (navigator.vibrate && m.win.why === "black") try { navigator.vibrate([200, 100, 400]); } catch (e) {} }
      ring.state(m); render(); resend(m);
    } else if (m.t === "badinv") { busy = false; err = "رابط الدعوة منتهي أو تغيّر — امسح الباركود الحالي أو اكتب سرّ الدخول الجديد"; mode = "needfp"; V = null; render(); }
    else if (m.t === "nojoin") { if (mode !== "kicked") { mode = "join"; V = null; if (busy || !err && me.name && hosting) { busy = false; doJoin(); } render(); } }
    else if (m.t === "err") { busy = false; sent = null; if (mode === "in") U.toast(m.m); else { err = m.m; mode = "join"; render(); } }
    else if (m.t === "kicked") { mode = "kicked"; V = null; if (ring) ring.drop(); render(); } else if (m.t === "closed") { mode = "closed"; V = null; if (ring) ring.drop(); render(); }
    else if (m.t === "bak") bak = m; else if (m.t === "part") part = m; else if (ring) ring.msg(m);
  }
  function doJoin() { busy = true; send({ t: "join", name: me.name, av: me.av, pub: seat.pub, inv: invIn }); }
  function keepMarks() { try { sessionStorage.setItem("shf_marks", JSON.stringify(marks)); } catch (e) {} }

  /* ---------------- التشغيل ---------------- */
  function boot() {
    if (!N.ok) { mode = "nocrypto"; render(); return; }
    fpIn = hostPrint() || (me.rooms[code] && me.rooms[code].fp) || "";
    invIn = inviteIn() || (me.rooms[code] && me.rooms[code].inv) || "";
    var go = function () { if (seat && (fpIn && seat.fp !== fpIn || invIn && seat.inv !== invIn)) { if (fpIn) seat.fp = fpIn; if (invIn) seat.inv = invIn; me.rooms[code] = seat; saveMe(); } ring = RM.ring(code + (params.get("p") ? "_" + params.get("p") : ""), seat, send); ring.onChange(function () { render(); }); if (hosting) startHost(); else if (invIn) startClient(); else { mode = "needfp"; render(); } };
    if (me.rooms[code] && me.rooms[code].priv) { seat = me.rooms[code]; lastHs = seat.hs || 0; go(); return; }
    N.newKeys().then(function (k) { seat = { pid: N.rid(16), priv: k.priv, pub: k.pub }; me.rooms[code] = seat; saveMe(); go(); });
  }
  function startClient() { cl = RM.client(code, seat, fpIn, { inv: invIn, hello: { t: "hello", inv: invIn }, seq0: seat.sq || 0, onSeq: function (q) { seat.sq = q; saveMe(); }, onMsg: onMsg, onStatus: function (s) { tstat = s; net(); }, onNeed: function (pub, raw) {
    // الوارث يطلب مفتاح فك النسخة: ما نعطيه إلا لو المضيف ساكت عندنا إحنا بعد
    if (!part || part.pub !== pub || !cl || Date.now() - cl.last() < RM.T.quiet) return;
    N.shared(seat, pub).then(function (k) { return N.seal(k, { share: part.share, kid: part.kid }, "part"); }).then(function (e) { raw({ t: "part", pub: seat.pub, e: e }); }).catch(function () {});
  } }); }
  /* بصمة المضيف من الـfragment فقط — query يمر عبر خوادم/سجلات فلا يُقبل منها */
  function hostPrint() { return (location.hash.match(/[#&]k=([A-Za-z0-9]{12})/) || [])[1] || ""; }
  function inviteIn() { return (location.hash.match(/[#&]i=([A-Z0-9]{10})/) || [])[1] || ""; }
  function startHost() {
    var R = RM.load(), fresh = Date.now() - R.at < 15000; R.local = R.local || seat.pid;
    var run = function () {
      room = RM.make(RM.resume(R), { onLocal: onMsg, onStatus: function (s) { tstat = s; net(); }, onChange: function () { if (!V) send({ t: "hello" }); else if (mode === "in" && V.k !== room.print()) send({ t: "hello" }); }, onWake: function (gap) {
        if (gap < 20000) return; room.setHold(true); RM.superseded(code, seat, R.gen, R.keys.pub).then(function (gone) { if (gone) lost(); else room.setHold(false); }); } });
      window.SHAFRA_PHONE.room = room;
      if (window.ALAAB_HOST_OPS) ALAAB_HOST_OPS.mountRoom("shafra",
        function () { return room; },
        function () { if (room) room.close(true); room = null; mode = "closed"; V = null; render(); });
      send({ t: "hello" });
    };
    if (fresh || !R.seats[R.local]) { run(); return; }
    mode = "check"; render(); RM.superseded(code, seat, R.gen, R.keys.pub).then(function (gone) { if (gone) lost(); else run(); });
  }
  function lost() { if (room) { room.close(); room = null; } RM.drop(); hosting = false; V = null; mode = "wait"; render(); startClient(); }
  setInterval(function () { // المضيف ساكت ٣٠ ث: لو النسخة عندي أستلم الغرفة
    if (room || !cl || mode !== "in" || !V || !cl.last()) return; var q = Date.now() - cl.last();
    if (bak && q > RM.T.take && !to && !document.hidden) to = RM.takeover(code, { pid: seat.pid, priv: seat.priv, pub: seat.pub }, bak, function () { cl.close(); location.replace(location.pathname + "?room=" + code + "&host=1" + (params.get("p") ? "&p=" + params.get("p") : "") + U.keep()); }, invIn);
    if (to && q < 5000) { to.close(); to = null; }
  }, 1000);

  /* ---------------- الواجهة ---------------- */
  function status() { if (!room && !invIn && mode !== "kicked" && mode !== "closed") return "⚠️ بلا سرّ دخول ما ندخل: اكتب سرّ الدخول الظاهر على الشاشة أو امسح الباركود"; if (tstat === "offline") return "🔴 ما فيه إنترنت — انقطع الاتصال، بنعيد المحاولة أول ما يرجع…"; if (tstat === "reconnecting") return "🟡 انقطع الاتصال — جاري إعادة الاتصال تلقائياً…"; if (tstat === "badkey") return "🔴 الرمز قديم. امسح الباركود من جديد"; if (mode === "in" && !room && cl && cl.last() && Date.now() - cl.last() > 12000) return "🟡 انقطع المضيف، ننتظره شوي…"; return ""; }
  function net() { var e = $("#s-net"); if (e) { e.textContent = status(); e.hidden = !e.textContent; } }
  setInterval(net, 1500);
  setInterval(function () { var t = $("#s-time"); if (!t || !V || V.hold) return; t.textContent = U.clock(endsAt - Date.now()); t.classList.toggle("hot", endsAt - Date.now() < 11000); }, 250);
  function duo() { return V.set.mode === "duo"; }
  /* مين يعطي ومين يخمّن: بالثنائي كل طرف يبدّل بين الاثنين */
  function giver() { return duo() ? V.me.team === V.turn && V.phase !== "LAST" : V.me.cap; }
  function guesser() { var m = V.me; return !!m.team && (duo() ? V.phase === "LAST" ? !V.fin[E.other(m.team)] : V.phase === "GUESS" && m.team !== V.turn : V.phase === "GUESS" && m.team === V.turn && !m.cap); }
  function live() { return V && ["DEAL", "CLUE", "GUESS", "PEN", "LAST"].indexOf(V.phase) >= 0; }
  function btn(a, t, cls, dis) { return '<button type="button" class="btn ' + (cls || "") + '" data-a="' + a + '"' + (dis ? " disabled" : "") + ">" + t + "</button>"; }
  function vJoin() {
    return '<section class="s-join"><h1>' + U.cfg.name + '</h1><p>غرفة <b dir="ltr">' + esc(code) + '</b></p><form id="s-jf" autocomplete="off"><button type="button" class="s-av" data-a="face" aria-label="غيّر وجهك">' + me.av + '</button><label for="s-jn">اسمك</label><input id="s-jn" maxlength="14" enterkeyhint="go" value="' + esc(me.name || "") + '" placeholder="مثلاً: أبو فهد">' + (err ? '<p class="s-err" role="alert">' + esc(err) + "</p>" : "") + '<button class="btn go big" type="submit"' + (busy ? " disabled" : "") + ">ادخل</button></form></section>";
  }
  function man(p) { return '<span class="s-man' + (p.on ? "" : " off") + (p.id === V.me.id ? " me" : "") + '"><i>' + p.av + "</i>" + esc(p.name) + (p.id === V.host ? " 👑" : "") + (V.me.host && p.id !== V.me.id && V.phase === "LOBBY" ? '<button type="button" data-kick="' + p.id + '" aria-label="أخرج ' + esc(p.name) + '">×</button>' : "") + "</span>"; }
  function side(t) {
    if (duo()) { var all = U.team(V, t); return '<div class="s-side ' + t + '"><h3><i>' + U.TEAM[t].s + "</i>الطرف " + U.TEAM[t].n + '</h3><div class="s-slot">' + all.map(man).join("") + (V.phase === "LOBBY" && V.me.team !== t ? '<button type="button" class="s-seat" data-seat="' + t + '0">+ أنا هنا</button>' : "") + "</div></div>"; }
    var c = U.team(V, t, function (p) { return p.cap; })[0], g = U.team(V, t, function (p) { return !p.cap; }), m = V.me, L = V.phase === "LOBBY";
    return '<div class="s-side ' + t + '"><h3><i>' + U.TEAM[t].s + "</i>" + U.TEAM[t].n + '</h3><div class="s-slot"><small>الكابتن</small>' + (c ? man(c) : L ? '<button type="button" class="s-seat" data-seat="' + t + '1">+ أنا الكابتن</button>' : "") + '</div><div class="s-slot"><small>المخمّنون</small>' + g.map(man).join("") + (L && !(m.team === t && !m.cap) ? '<button type="button" class="s-seat" data-seat="' + t + '0">+ أخمّن هنا</button>' : "") + "</div></div>";
  }
  function qrBox() { var url = U.joinUrl(V.code, V.k, V.i); return '<div class="s-qr">' + (V.k ? U.qr(url) : "") + '<div><b class="s-code" dir="ltr">' + esc(V.code) + '</b><small>امسحوا الباركود، أو اكتبوا الرمز + سرّ الدخول <b dir="ltr">' + esc(V.i || "") + '</b></small>' + btn("copy", "📋 انسخ الرابط", "sm") + "</div></div>"; }
  function vLobby() {
    var h = V.me.host, free = V.players.filter(function (p) { return !p.team; }), n = V.players.length;
    if (sheet === "set" && h) return '<section class="s-sheet"><h2>الإعدادات</h2>' + U.settings(V) + U.custom(V) + btn("close", "تمام", "go big") + "</section>";
    return '<section class="s-lobby">' + (h ? '<div class="mf-nav"></div>' : "") + (h ? qrBox() : '<p class="s-hi"><b>' + V.me.av + " هلا " + esc(V.me.name) + "</b> · غرفة <span dir=\"ltr\">" + esc(V.code) + "</span></p>") + (V.sug ? '<p class="s-note">اقترحنا كابتن جديد لكل فريق. غيّروه لو تبون.</p>' : "") +
      (h && !duo() && n >= 2 && n < E.MIN ? '<div class="s-disp"><h3>أنتم ' + (n === 2 ? "اثنين" : "ثلاثة") + '، والفريقين تحتاج 4. تلعبون الثنائي سوا؟</h3><button type="button" class="btn go" data-set="mode" data-v="duo">🤝 العبوا الثنائي</button></div>' : "") + '<div class="s-sides">' + side("r") + side("b") + "</div>" + (free.length ? '<div class="s-free"><small>يختارون مكانهم</small>' + free.map(man).join("") + "</div>" : "") + (V.score.r + V.score.b ? '<p class="s-mid">' + U.score(V) + "</p>" : "") + U.cards(V) + "</section>" +
      '<footer class="s-foot">' + (h ? '<div class="s-row">' + btn("shuffle", "🎲 وزّعنا عشوائي", "", n < 2) + btn("set", "⚙️ الإعدادات") + "</div>" + btn("start", V.why ? V.why : "ابدأوا", "go big", !!V.why) : '<p class="s-wait">' + (V.why ? esc(V.why) : "جاهزين! المضيف يبدأ اللعبة") + "</p>") + "</footer>";
  }
  function head() {
    var m = V.me, t = V.turn, mine = m.team === t;
    if (duo()) return '<header class="s-head ' + (V.phase === "LAST" ? "last" : t) + (guesser() || mine ? " mine" : "") + '"><div class="s-line"><h2 id="s-now" role="status">' + esc(U.turnText(V, m)) + "</h2></div><div class=\"s-line two\">" + U.duoBar(V) + (V.total ? '<b class="s-time" id="s-time">' + U.clock(endsAt - Date.now()) + "</b>" : "") + '<span class="s-tools">' + (m.team ? '<button type="button" data-a="cover" aria-pressed="' + cover + '">' + (cover ? "👁 أظهرها" : "🙈 غطّها") + "</button>" : "") + '<button type="button" data-a="menu" aria-label="المزيد">⋯</button></span></div></header>';
    return '<header class="s-head ' + t + (mine ? " mine" : "") + '"><div class="s-line">' + U.rem(V, "r") + '<h2 id="s-now" role="status">' + esc(U.turnText(V, m)) + "</h2>" + U.rem(V, "b") + '</div><div class="s-line two">' + (V.phase === "GUESS" ? '<span class="s-left">' + (V.left === E.INF ? "تخمينات بلا حد" : "التخمينات الباقية: <b>" + V.left + "</b>") + "</span>" : '<span class="s-left">' + (m.cap ? "أنت الكابتن " : m.team ? "أنت مخمّن " : "أنت مشاهد ") + (m.team ? U.tag(m.team) : "") + "</span>") + (V.total ? '<b class="s-time" id="s-time">' + U.clock(endsAt - Date.now()) + "</b>" : "") +
      '<span class="s-tools">' + (m.cap ? '<button type="button" data-a="cover" aria-pressed="' + cover + '">' + (cover ? "👁 أظهرها" : "🙈 غطّها") + "</button>" : "") + '<button type="button" data-a="menu" aria-label="المزيد">⋯</button></span></div></header>';
  }
  function disp() {
    var d = V.disp, m = V.me, c = '<p>«' + esc(V.clue.w) + "، " + U.num(V.clue.n) + "»</p>", two = function (y, n) { return '<div class="s-row">' + '<button type="button" class="btn bad" data-bad="1">' + y + '</button><button type="button" class="btn go" data-bad="0">' + n + "</button></div>"; };
    if (d.st === "ask") return m.cap && m.team === V.turn ? "<h3>كابتن الخصم يقول التلميح مخالف</h3>" + two("صح، مخالف", "لا، سليم") : '<h3>ننتظر رد الكابتن على الاعتراض</h3>';
    if (d.st === "host") return m.host ? "<h3>احكم: التلميح مخالف؟</h3>" + c + two("مخالف", "سليم") : "<h3>المضيف يحكم بالاعتراض</h3>";
    return !m.cap ? "<h3>صوّتوا: التلميح مخالف؟</h3>" + c + (d.votes[m.id] == null ? two("مخالف", "سليم") : '<p class="s-dim">وصل صوتك</p>') : "<h3>البقية يصوّتون على الاعتراض</h3>";
  }
  function foot() {
    var m = V.me, mine = m.team && m.team === V.turn, o = E.other(m.team || "r"), h = "";
    if (V.paused) return m.host ? btn("resume", "كمّل اللعبة", "go big") : '<p class="s-wait">المضيف وقّف اللعبة شوي</p>';
    if (V.disp) return '<div class="s-disp">' + disp() + "</div>";
    if (m.team && V.out[m.team] && !m.cap) h += '<div class="s-disp"><h3>انقطع كابتن فريقكم. مين مكانه؟</h3><div class="s-row wrap">' + U.team(V, m.team, function (p) { return p.on && !p.cap; }).map(function (p) { return '<button type="button" class="btn" data-sub="' + p.id + '">' + p.av + " " + esc(p.name) + "</button>"; }).join("") + '</div><p class="s-dim">أو انتظروه يرجع. البديل يشوف المفتاح وما يرجع يخمّن هالجولة.</p></div>';
    if (m.host) Object.keys(V.asks || {}).forEach(function (id) { h += '<div class="s-disp"><h3>' + esc(U.pname(V, id)) + " يبي يلعب مع " + U.TEAM[V.asks[id]].n + '</h3><div class="s-row"><button type="button" class="btn go" data-let="' + id + '" data-ok="1">أدخله</button><button type="button" class="btn" data-let="' + id + '" data-ok="0">لا</button></div></div>'; });
    if (V.stall && m.host) h += '<div class="s-row">' + btn("abort", armed === "abort" ? "متأكد؟ ننهيها" : "إنهاء الجولة", "bad") + "</div>";
    if (!m.team) return h + (m.seen && !duo() ? '<p class="s-wait">شفت المفتاح، فتتفرج لين تخلص الجولة</p>' : m.ask ? '<p class="s-wait">ننتظر موافقة المضيف…</p>' : '<div class="s-row"><button type="button" class="btn" data-ask="r">أخمّن مع ' + U.TEAM.r.n + '</button><button type="button" class="btn" data-ask="b">أخمّن مع ' + U.TEAM.b.n + "</button></div>");
    if (duo() && !ring.key()) return h + '<p class="s-wait">المفتاح في الطريق لجوالك…</p>';
    if (duo() && !giver()) {
      if (V.phase === "LAST") return h + '<p class="s-wait">' + (guesser() ? "خلصت الأدوار. أي غلطة تخسّركم، حتى المحايدة" : "كلمات الطرف الثاني كملت، هم يخمّنون") + '</p><p class="s-dim">رشّحوا واتفقوا، ثم ضغطة مطوّلة تكشف</p>';
      if (V.phase !== "GUESS") return h + '<p class="s-wait">ألوانك تخص الطرف الثاني: الخضراء هي اللي بتلمّح لها بدورك</p>';
      return h + btn("stop", armed === "stop" ? "متأكدين؟ ينتهي الدور" : V.made ? "خلاص، انتهينا" : "خمّن كلمة وحدة على الأقل", armed === "stop" ? "bad" : "", !V.made || !!V.pend) + '<p class="s-dim">العلامات الصغيرة تخص الطرف الثاني، لا تخمّن منها · ضغطة ترشّح ومطوّلة تكشف</p>';
    }
    if (m.cap || duo()) {
      if (!ring.key()) return h + '<p class="s-wait">المفتاح في الطريق لجوالك…</p>';
      if (V.phase === "CLUE" && mine) return h + '<form id="s-cf" autocomplete="off"><div class="s-cl"><input id="s-cw" maxlength="22" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="كلمة وحدة" aria-label="التلميح" value="' + esc(clueW) + '"><button type="submit" class="btn go">' + (warned && warned === clueW ? "أرسله كذا" : "أرسل") + '</button></div><p class="s-warn" id="s-warn" role="alert"' + (err ? "" : " hidden") + ">" + esc(err) + '</p><div class="s-nums" role="group" aria-label="كم كلمة؟">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, E.INF].map(function (n) { return '<button type="button" data-n="' + n + '" aria-pressed="' + (clueN === n) + '">' + U.num(n) + "</button>"; }).join("") + "</div></form>";
      if (V.phase === "PEN" && mine) return h + '<div class="s-disp"><h3>اضغط كلمة من كلمات فريقك تنكشف</h3>' + btn("nopen", "ما أبي، نكمل") + "</div>";
      if (!duo() && V.phase === "GUESS" && !mine && !V.made && !V.pend && !V.clue.dis) return h + btn("object", armed === "object" ? "متأكد؟ اضغط مرة ثانية" : "✋ التلميح مخالف", "");
      return h + '<p class="s-wait">' + (V.phase === "GUESS" && mine ? (duo() ? "الطرف الثاني يخمّن" : "فريقك يخمّن") + ". لا كلام ولا إشارات 🤐" : "علّم الكلمات اللي تفكر فيها، ما يشوفها غيرك") + "</p>";
    }
    if (V.phase === "GUESS" && mine) return h + btn("stop", armed === "stop" ? "متأكدين؟ ينتقل الدور" : V.made ? "خلاص، انتهينا" : "خمّنوا كلمة وحدة على الأقل", armed === "stop" ? "bad" : "", !V.made || !!V.pend) + '<p class="s-dim">ضغطة ترشّح · ضغطة مطوّلة على المرشّحة تكشفها' + (V.set.major ? " (بموافقة الأغلبية)" : "") + "</p>";
    return h + '<p class="s-wait">' + (V.phase === "CLUE" && mine ? "انتظروا تلميح كابتنكم" : "دور " + U.TEAM[V.turn].n + "، فكّروا بدوركم الجاي") + "</p>";
  }
  function vGame() {
    var m = V.me, mine = m.team === V.turn, kh = m.cap || duo() && !!m.team, k = kh && !cover ? ring.key() : "";
    var liveB = !V.paused && !V.disp && !V.stall && (kh && giver() ? true : guesser());
    /* 2.10: مضيف الجوال له خروج ظاهر منتصف اللعب (كان داخل قائمة ⋯ فقط)؛
       mf-nav يستضيف شريط «🎮 ألعاب/رجوع» المشترك مثل الردهة والنهاية */
    return '<section class="s-game' + (m.cap ? " cap" : "") + (duo() && guesser() ? " theirs" : "") + (k ? " keyed" : "") + '">' + (m.host ? '<div class="mf-nav"></div>' : "") + head() + '<div class="s-bw">' + U.board(V, { key: k, marks: kh && !cover ? marks.m : [], live: liveB, size: me.size, me: m.id }) + '</div><div class="s-act">' + foot() + "</div></section>";
  }
  function vOver() {
    var w = U.winText(V), h = V.me.host;
    return '<section class="s-over">' + (h ? '<div class="mf-nav"></div>' : "") + '<div class="s-win ' + V.win.team + '"><h2>' + U.winIcon(V) + " " + w.h + "</h2><p>" + w.p + "</p>" + (w.best ? "<p>" + w.best + "</p>" : "") + U.score(V) + '</div><div class="s-bw">' + U.board(V, { size: me.size }) + "</div><h3>السجل</h3>" + U.log(V) + "</section>" + '<footer class="s-foot">' + (h ? btn("again", "جولة ثانية", "go big") : '<p class="s-wait">المضيف يبدأ الجولة الثانية</p>') + "</footer>";
  }
  function vSheet() {
    if (sheet === "log") return '<div class="s-pop" role="dialog" aria-label="السجل"><div><h2>السجل</h2>' + U.log(V) + btn("close", "تم", "go") + "</div></div>";
    if (sheet === "qr") return '<div class="s-pop" role="dialog" aria-label="الدعوة"><div>' + qrBox() + btn("close", "تم", "go") + "</div></div>";
    if (sheet !== "menu") return "";
    return '<div class="s-pop" role="dialog" aria-label="المزيد"><div><div class="s-f"><span>حجم الكلمات</span><div class="chips">' + [[1, "صغير"], [2, "وسط"], [3, "كبير"]].map(function (x) { return '<button type="button" class="chip" data-size="' + x[0] + '" aria-pressed="' + (me.size === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div></div>" + btn("wide", "🔄 الشاشة بالعرض") + btn("log", "📜 سجل التلميحات") + btn("qr", "🔳 باركود الغرفة") + (room ? btn("mute", U.muted() ? "🔇 شغّل الصوت" : "🔊 كتم الصوت") : "") + (room ? btn("tohome", "→ رجوع لصفحة اللعبة") : "") + (V.me.host && live() ? btn(V.paused ? "resume" : "pause", V.paused ? "▶ كمّل" : "⏸ وقّف شوي") + btn("abort", armed === "abort" ? "متأكد؟ تنتهي الجولة" : "إنهاء الجولة", "bad") : "") + btn("close", "تم", "go") + "</div></div>";
  }
  function vHome() { return '<section class="home mj-home" data-mjhome="cn"><h1 class="logo mj-title">' + U.cfg.name + "<small>غرفة " + esc(code) + "</small></h1>" + MAJLIS_HOME.acts({ key: "cn", resume: { a: 'data-a="goon"', t: "كمّل الغرفة" }, start: { a: 'data-a="newroom"' } }) + "</section>"; }
  function screen() {
    if (home) return vHome(); if (mode === "join") return vJoin();
    if (mode === "needfp") return '<section class="s-join"><h1>' + U.cfg.name + '</h1><p>غرفة <b dir="ltr">' + esc(code) + '</b></p><form id="s-fpf" autocomplete="off"><label for="s-fpin">سرّ الدخول (١٠ خانات، ظاهر على الشاشة جنب الرمز)</label><input id="s-fpin" maxlength="14" dir="ltr" autocapitalize="characters" autocomplete="off" placeholder="K7WD3F9H2M">' + (err ? '<p class="s-err" role="alert">' + esc(err) + "</p>" : "") + '<button class="btn go big" type="submit">تحقق وادخل</button></form><p class="s-dim">بدون سرّ الدخول ما أحد يقدر يدخل الغرفة ولو عرف رمزها — عشان كذا ما ندخل بالرمز وحده. أو امسح الباركود من الشاشة.</p></section>';
    if (mode !== "in" || !V) return '<section class="s-msg"><div>' + { wait: "🔑", check: "🔑", kicked: "👋", closed: "🚪", nocrypto: "🔒" }[mode] + "</div><h2>" + { wait: "ندخل الغرفة " + esc(code) + "…", check: "نتأكد من الغرفة…", kicked: "المضيف أخرجك من الغرفة", closed: "انقفلت الغرفة", nocrypto: "افتح الموقع برابط https" }[mode] + "</h2>" + (mode === "kicked" || mode === "closed" ? btn("tohome", "الصفحة الأولى", "go") : "") + "</section>";
    if (V.phase === "LOBBY") return vLobby(); if (V.phase === "OVER" && Date.now() >= late) return vOver(); return vGame();
  }
  function render() {
    if (holdT) { dirty = true; return; } dirty = false;
    if (document.activeElement && document.activeElement.id === "s-own") { dirty = true; return; } var a = document.activeElement, foc = a && (a.id === "s-cw" || a.id === "s-jn") ? a.id : "", key = home ? "h" : mode + (V ? V.phase === "LOBBY" ? "L" + sheet : V.phase === "OVER" && Date.now() >= late ? "O" : "G" + V.round : "");
    document.body.setAttribute("data-ph", V && mode === "in" ? V.phase : mode); document.body.classList.toggle("s-ingame", mode === "in" && !!V && !home && (live() || Date.now() < late));
    window.MAJLIS_PAINT($("#app"), '<div id="s-net" role="status" hidden></div>' + screen() + (V && mode === "in" && !home ? vSheet() : ""), key);
    if (foc) { var e = $("#" + foc); if (e && document.activeElement !== e) e.focus(); } net(); U.fit(); if (window.MAJLIS) MAJLIS.refit();
  }

  /* ---------------- اللمس: ضغطة ترشّح، و0.7 ث على مرشّحة تكشف ---------------- */
  function endHold() { if (holdT) { clearTimeout(holdT); holdT = null; var e = $(".s-w.hold"); if (e) { e.classList.remove("hold"); var g = e.querySelector(".s-ring"); if (g) g.remove(); } if (dirty) render(); } }
  function press(b) {
    var i = +b.getAttribute("data-w"); holdI = -1; if (!V || !guesser() || V.pend || b.getAttribute("aria-disabled") === "true" || !(V.noms[i] || []).length) return;
    b.classList.add("hold"); b.insertAdjacentHTML("beforeend", '<svg class="s-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/></svg>'); var pn = V.pn; holdT = setTimeout(function () { holdI = i; endHold(); if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) {} if (V.pn === pn) act({ a: "guess", i: i }); }, 700);
  }
  function word(i) {
    var m = V.me; if (V.open[i]) return;
    if (duo() && !m.team) return; if (duo() && guesser() && V.dn[V.phase === "LAST" ? E.other(m.team) : V.turn].indexOf(i) >= 0) { U.toast("جربتوها وطلعت محايدة"); return; }
    if (duo() ? giver() : m.cap) { if (V.phase === "PEN" && m.team === V.turn) { if (ring.key().charAt(i) !== m.team) { U.toast("هذي مو من كلمات فريقك"); return; } if (armed !== "p" + i) { armed = "p" + i; U.toast("اضغط «" + V.words[i] + "» مرة ثانية تنكشف"); return; } act({ a: "pen", i: i }); return; } if (cover) return; var k = marks.m.indexOf(i); if (k >= 0) marks.m.splice(k, 1); else marks.m.push(i); keepMarks(); render(); return; }
    if (guesser()) act({ a: "nom", i: i }); else if (m.team) U.toast("مو دوركم الحين");
  }
  document.addEventListener("pointerdown", function (e) { var b = e.target.closest && e.target.closest(".s-w"); if (b) { endHold(); press(b); } });
  ["pointerup", "pointercancel", "pointerleave", "blur"].forEach(function (n) { window.addEventListener(n, endHold); });
  document.addEventListener("pointermove", function (e) { if (holdT && e.pointerType !== "mouse") { var b = $(".s-w.hold"), r = b && b.getBoundingClientRect(); if (r && (e.clientX < r.left - 12 || e.clientX > r.right + 12 || e.clientY < r.top - 12 || e.clientY > r.bottom + 12)) endHold(); } });
  document.addEventListener("contextmenu", function (e) { if (e.target.closest && e.target.closest(".s-w")) e.preventDefault(); });
  document.addEventListener("keydown", function (e) { var b = e.target.closest && e.target.closest(".s-w"); if (b && (e.key === "Enter" || e.key === " ") && !e.repeat) { endHold(); press(b); } });
  document.addEventListener("keyup", function () { endHold(); });

  function arm(k, fn) { if (armed === k) { armed = ""; fn(); } else { armed = k; setTimeout(function () { if (armed === k) { armed = ""; render(); } }, 8000); /* 2.11: بوابة النقر المتعمد تبتلع ١٫١ث من النافذة، و٤ث كانت تضيق على قراءة التنبيه */ } render(); }
  function toHome() { if (!room || !V) { location.href = location.pathname + (U.keep() ? "?" + U.keep().slice(1) : ""); return; } home = true; sheet = ""; if (live() && !V.paused) act({ a: "pause" }); render(); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b) { if (e.target.classList && e.target.classList.contains("s-pop")) { sheet = ""; render(); } return; } var d = b.dataset;
    if (d.w != null) { var i = +d.w; if (holdI === i) { holdI = -1; return; } holdI = -1; word(i); return; }
    if (d.seat) { act({ a: "seat", team: d.seat.charAt(0), cap: d.seat.charAt(1) === "1" }); return; } if (d.kick) { act({ a: "kick", id: d.kick }); return; }
    if (d.set) { act(U.setMsg(b)); return; } if (d.sub) { act({ a: "sub", id: d.sub }); return; } if (d.let) { act({ a: "let", id: d.let, ok: d.ok === "1" }); return; } if (d.ask) { act({ a: "askin", team: d.ask }); return; }
    if (d.bad) { act({ a: "verdict", bad: d.bad === "1" }); return; } if (d.size) { me.size = +d.size; saveMe(); render(); return; } if (d.n) { clueN = +d.n; render(); return; }
    switch (d.a) {
      case "face": me.name = $("#s-jn").value; me.av = U.AV[(U.AV.indexOf(me.av) + 1) % U.AV.length]; saveMe(); render(); break;
      case "shuffle": case "start": case "again": case "resume": sheet = ""; act({ a: d.a }); break; case "pause": sheet = ""; act({ a: "pause" }); break;
      case "stop": arm("stop", function () { act({ a: "stop" }); }); break; case "object": arm("object", function () { act({ a: "object" }); }); break; case "abort": arm("abort", function () { sheet = ""; act({ a: "abort" }); }); break;
      case "nopen": act({ a: "pen", i: -1 }); break; case "cover": cover = !cover; try { sessionStorage.setItem("shf_cover", cover ? "1" : "0"); } catch (x) {} render(); break;
      case "menu": case "log": case "qr": case "set": sheet = d.a; render(); break; case "close": sheet = ""; render(); break; case "mute": U.setMute(!U.muted()); render(); break;
      case "own": var ow = U.parseOwn($("#s-own").value), okw = E.cleanCustom(ow); $("#s-own").blur(); act({ a: "set", k: "custom", v: okw }); if (okw.length >= 25) U.toast("انحفظت " + okw.length + " كلمة" + (ow.length > okw.length ? "، وشلنا " + (ow.length - okw.length) + " (مكررة أو طويلة أو أكثر من كلمة)" : "")); break;
      case "copy": try { navigator.clipboard.writeText(U.joinUrl(V.code, V.k, V.i)).then(function () { U.toast("انسخ الرابط"); }, function () { U.toast("ما قدرت أنسخ"); }); } catch (x) { U.toast("ما قدرت أنسخ"); } break;
      case "wide": sheet = ""; render(); goWide(); break; case "tohome": case "home": toHome(); break; case "goon": home = false; if (V && V.paused) act({ a: "resume" }); render(); break;
      case "newroom": arm("newroom", function () { if (room) room.close(true); setTimeout(function () { location.href = location.pathname + (U.keep() ? "?" + U.keep().slice(1) : ""); }, 750); }); U.toast("تنقفل الغرفة الحالية. اضغط مرة ثانية"); break;
    }
  });
  document.addEventListener("focusout", function (e) { if (e.target.id === "s-own") setTimeout(function () { if (dirty) render(); }, 0); });
  function goWide() { var el = document.documentElement, f = el.requestFullscreen || el.webkitRequestFullscreen, no = function () { U.toast("لف جوالك بالعرض (افتح قفل الدوران)"); }; try { var p = f ? f.call(el) : null; Promise.resolve(p).then(function () { return screen_lock(); }).catch(no); } catch (e) { no(); } }
  function screen_lock() { var o = window.screen && window.screen.orientation; if (!o || !o.lock) throw Error("no"); return o.lock("landscape"); }
  document.addEventListener("input", function (e) { if (e.target.id === "s-cw") { clueW = e.target.value; warned = ""; err = ""; var w = $("#s-warn"); if (w) w.hidden = true; } });
  document.addEventListener("submit", function (e) {
    e.preventDefault();
    if (e.target.id === "s-fpf") { var fpv = $("#s-fpin").value.toUpperCase().replace(/[^A-Z0-9]/g, ""); if (fpv.length !== 10) { err = "سرّ الدخول ١٠ خانات — انسخه من الشاشة مثل ما هو"; render(); return; } invIn = fpv; err = ""; if (seat) { seat.inv = invIn; me.rooms[code] = seat; saveMe(); } if (cl) { cl.close(); cl = null; } mode = "wait"; render(); startClient(); return; }
    if (e.target.id === "s-jf") { me.name = $("#s-jn").value.trim(); if (!me.name) { err = "اكتب اسمك"; render(); return; } err = ""; saveMe(); doJoin(); render(); return; }
    if (e.target.id !== "s-cf") return; clueW = $("#s-cw").value;
    var r = E.TX.check(clueW, V.words.filter(function (w, i) { return !V.open[i]; })); // التنبيه يطلع هنا بس: ما ينرسل لأحد
    if (r.err) { err = r.err; warned = ""; render(); return; } if (r.warn && warned !== clueW) { err = r.warn; warned = clueW; render(); return; } err = ""; var ae = document.activeElement; if (ae) ae.blur(); act({ a: "clue", w: r.w, n: clueN });
  });
  /* لوحة المفاتيح ما تغطي التلميح: ارتفاع الصفحة = الجزء الظاهر فعلاً */
  var vv = window.visualViewport; function vh() { document.documentElement.style.setProperty("--s-vh", (vv ? vv.height : window.innerHeight) + "px"); if (vv && document.activeElement && document.activeElement.id === "s-cw") window.scrollTo(0, 0); U.fit(); } if (vv) { vv.addEventListener("resize", vh); vv.addEventListener("scroll", vh); } window.addEventListener("resize", vh); vh();
  /* المفتاح ما يبقى مكشوفًا عند تبديل التطبيق/قفل الشاشة/مكالمة: تغطية فورية
     ولا تنفك إلا بضغطة الكابتن «أظهرها» (لقطة مبدّل التطبيقات ما تفضح الألوان) */
  function autoCover() { if (cover || !V || !live() || !ring || !ring.key()) return; cover = true; try { sessionStorage.setItem("shf_cover", "1"); } catch (x) {} render(); }
  document.addEventListener("visibilitychange", function () { if (document.hidden) autoCover(); });
  window.addEventListener("pagehide", autoCover); window.addEventListener("blur", autoCover);
  window.SHAFRA_PHONE = { room: null, view: function () { return V; }, key: function () { return ring ? ring.key() : ""; } };
  U.wake(); render(); boot();
})();
