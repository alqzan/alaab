/* «المافيا» — جوال اللاعب. نفس الصفحة لجوال المضيف بوضع «جوالات فقط»: الفرق إن الغرفة شغالة بداخله.
 * أهم قاعدة هنا: اللاعبين جنب بعض. شاشة الليل متطابقة للكل، والدور ما يدخل الصفحة أصلاً إلا والإصبع ضاغط. */
(function () {
  "use strict";
  var U = window.MAFIA_UI, E = window.MAFIA, N = window.MAFIA_NET, RM = window.MAFIA_ROOM, params = U.params, esc = U.esc;
  if (!params.has("room")) return; // شاشة العرض / شاشة البداية
  document.body.classList.add("phone", "mf-phone");
  var code = String(params.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4), $ = function (s) { return document.querySelector(s); };
  var ME = "maf_me_v1" + (params.get("p") ? "_" + params.get("p") : "");
  var me = {}; try { me = JSON.parse(localStorage.getItem(ME) || "{}") || {}; } catch (e) {}
  if (!me.rooms || typeof me.rooms !== "object") me.rooms = {};
  if (U.AVATARS.indexOf(me.av) < 0) me.av = U.AVATARS[E.rand(U.AVATARS.length)];
  function saveMe() { /* (P2-4) مقعد/سرّ دعوة كل غرفة ينتهي بعد ٦ ساعات من آخر نشاط فيها؛ المنتهي يُمسح عند أي حفظ/فتح */ var now = Date.now(); Object.keys(me.rooms).forEach(function (c) { var r = me.rooms[c]; if (c === code && r) r.exp = now + 6 * 36e5; else if (!r || !(r.exp > now)) delete me.rooms[c]; }); var k = Object.keys(me.rooms); if (k.length > 6) k.slice(0, k.length - 6).forEach(function (c) { if (c !== code) delete me.rooms[c]; }); try { localStorage.setItem(ME, JSON.stringify(me)); } catch (e) {} }
  Object.keys(me.rooms).forEach(function (c) { var r = me.rooms[c]; if (r && r.exp && !(r.exp > Date.now())) delete me.rooms[c]; }); // منتهٍ عند الفتح لا يُبعث

  var V = null, endsAt = 0, room = null, cl = null, lastHs = 0, saveAt = 0, tstat = "connecting", mode = "wait", err = "", sheet = "", armed = "", lastPhase = "", part = null, bak = null, to = null, silentAt = 0, seat = null, busy = false, home = false, booted = Date.now(), over = "roles";
  var hosting = params.get("host") === "1" && RM.load() && RM.load().code === code && RM.load().mode === "phone";
  var fpIn = "", invIn = ""; // بصمة مضيف (تحقق هوية) + سرّ دعوة (إذن دخول وقناة): من QR أو محفوظة أو يدوية — بلا سرّ دعوة ما نبدأ الاتصال

  function saveMeSoon() { var n = Date.now(); if (n - saveAt > 4000) { saveAt = n; saveMe(); } }
  function send(o) { if (room) room.local(o); else if (cl) cl.send(o); }
  function act(m) { send({ t: "act", m: m }); }
  function onMsg(m) {
    if (m.hs != null) { // رسالة مضيف معادة (kicked/closed/part/bak/state قديمة) ما تغيّر شي
      if (!Number.isSafeInteger(m.hs) || m.hs <= lastHs) return;
      lastHs = m.hs; if (seat) { seat.hs = m.hs; saveMeSoon(); }
    }
    if (m.t === "state") {
      if (V && m.seq < V.seq && !room) return;
      if (seat && m.k && seat.fp !== m.k) { seat.fp = m.k; fpIn = m.k; saveMeSoon(); }
      if (seat && m.i && seat.inv !== m.i) { seat.inv = m.i; saveMe(); } // السر يُحفظ بعد ما يثبت المضيف صحته، لا عند كتابته
      if (!room && m.i && invIn && m.i !== invIn) { invIn = m.i; if (seat) { seat.inv = invIn; saveMe(); } if (cl) { cl.close(); cl = null; setTimeout(startClient, 1600); } } // سرّ الدعوة دار (طرد): نلحق القناة الجديدة
      var moved = !V || V.pn !== m.pn; V = m; mode = "in"; busy = false; err = ""; endsAt = Date.now() + (m.left || 0); silentAt = 0;
      if (moved) { armed = ""; if (m.phase !== "LOBBY") sheet = ""; if (m.phase === "GAME_OVER") { over = "roles"; if (window.ALAAB_FINISH) ALAAB_FINISH("maf"); } hideSecret(); }
      if (room && m.phase !== lastPhase && lastPhase) U.sfx(m.phase); // جوال المضيف هو السماعة لما ما فيه شاشة
      if (home && playing() && !m.paused) home = false;
      lastPhase = m.phase; render(); paintSecret();
    } else if (m.t === "badinv") { busy = false; if (seat && seat.inv === invIn) { delete seat.inv; saveMe(); } err = "رابط الدعوة منتهي أو تغيّر — امسح QR الحالي من الشاشة أو اكتب سرّ الدخول الجديد"; mode = "needfp"; V = null; render(); }
    else if (m.t === "nojoin") { if (seat && invIn && seat.inv !== invIn) { seat.inv = invIn; saveMe(); } if (mode !== "kicked") { mode = "join"; V = null; render(); if (busy) { busy = false; doJoin(); } } }
    else if (m.t === "err") { busy = false; if (mode === "in") U.toast(m.m); else { err = m.m; mode = "join"; render(); } }
    else if (m.t === "kicked") { mode = "kicked"; V = null; render(); }
    else if (m.t === "closed") { mode = "closed"; V = null; render(); }
    else if (m.t === "part") part = m;
    else if (m.t === "bak") bak = m;
  }
  function doJoin() { busy = true; send({ t: "join", name: me.name, av: me.av, pub: seat.pub, inv: invIn }); }

  /* ---------------- التشغيل ---------------- */
  function boot() {
    if (!N.ok) { mode = "nocrypto"; render(); return; }
    fpIn = hostPrint() || (me.rooms[code] && me.rooms[code].fp) || "";
    invIn = inviteIn() || (me.rooms[code] && me.rooms[code].inv) || "";
    var go = function () { if (seat && (fpIn && seat.fp !== fpIn || invIn && seat.inv !== invIn)) { if (fpIn) seat.fp = fpIn; if (invIn) seat.inv = invIn; me.rooms[code] = seat; saveMe(); } if (hosting) startHost(); else if (invIn) startClient(); else { mode = "needfp"; render(); } };
    if (me.rooms[code] && me.rooms[code].priv) { seat = me.rooms[code]; lastHs = seat.hs || 0; go(); return; }
    N.newKeys().then(function (k) { seat = { pid: N.rid(16), priv: k.priv, pub: k.pub }; me.rooms[code] = seat; saveMe(); go(); });
  }
  function startClient() {
    cl = N.client(code, seat.pid, seat, fpIn, { inv: invIn, seq0: seat.sq || 0, onSeq: function (q) { seat.sq = q; saveMeSoon(); }, onMsg: onMsg, onStatus: function (s) { tstat = s; net(); }, onNeed: function (pub, raw) {
      // الوارث يطلب المفتاح: ما نعطيه إلا لو المضيف ساكت عندنا إحنا بعد
      if (!part || part.pub !== pub || !cl || Date.now() - cl.last() < 25000) return;
      N.shared(seat, pub).then(function (k) { return N.seal(k, { share: part.share, kid: part.kid }, "part"); }).then(function (e) { raw({ t: "part", pub: seat.pub, e: e }); });
    } });
  }
  function startHost() {
    var R = RM.load(), fresh = Date.now() - R.at < 15000;
    R.local = R.local || seat.pid;
    var run = function () {
      room = RM.make(RM.resume(R), { onLocal: onMsg, onStatus: function (s) { tstat = s; net(); }, onChange: function () { if (!V && R.seats[R.local]) send({ t: "hello" }); }, onWake: function (gap) {
        if (gap < 20000) return; room.setHold(true); // كان نايم: يمكن غيره استلم الغرفة
        RM.superseded(code, seat, R.gen, R.keys.pub).then(function (gone) { if (gone) lost(); else room.setHold(false); });
      } });
      window.MAFIA_PHONE.room = room;
      if (window.ALAAB_HOST_OPS) ALAAB_HOST_OPS.mountRoom("mafia",
        function () { return room; },
        function () { if (room) room.close(true); room = null; mode = "closed"; V = null; render(); });
      send({ t: "hello" });
    };
    if (fresh || !R.seats[R.local]) { run(); return; }
    mode = "check"; render(); RM.superseded(code, seat, R.gen, R.keys.pub).then(function (gone) { if (gone) lost(); else run(); });
  }
  function lost() { if (room) { room.close(); room = null; } RM.drop(); hosting = false; V = null; mode = "wait"; render(); startClient(); }
  /* المضيف ساكت: لو أنا الوارث أبدأ أجمع المفتاح */
  setInterval(function () {
    if (room || !cl || mode !== "in" || !V || V.mode !== "phone") return;
    var quiet = Date.now() - cl.last(); if (cl.last() && quiet > 12000 && !silentAt) { silentAt = Date.now(); render(); }
    if (bak && quiet > 30000 && !to && !document.hidden) to = RM.takeover(code, seat, bak, function () { cl.close(); location.replace(location.pathname + "?room=" + code + "&host=1" + (params.get("p") ? "&p=" + params.get("p") : "") + U.keep()); }, invIn);
    if (to && quiet < 5000) { to.close(); to = null; }
  }, 1000);

  /* ---------------- الواجهة ---------------- */
  /* بصمة المضيف من الـfragment فقط — query يمر عبر خوادم/سجلات فلا يُقبل منها.
     بلا بصمة (دخول بالرمز) نقبل أول مضيف يرد: تحذير صريح بدل قبول صامت. */
  function hostPrint() { return (location.hash.match(/[#&]k=([A-Za-z0-9]{12})/) || [])[1] || ""; }
  function inviteIn() { return (location.hash.match(/[#&]i=([A-Z0-9]{10})/) || [])[1] || ""; }
  function statusText() {
    if (!room && !invIn && mode !== "kicked" && mode !== "closed") return "⚠️ بلا سرّ دخول ما ندخل: اكتب سرّ الدخول الظاهر على الشاشة أو امسح QR";
    if (tstat === "offline") return "🔴 ما فيه إنترنت — انقطع الاتصال، بنعيد المحاولة أول ما يرجع…";
    if (tstat === "reconnecting") return "🟡 انقطع الاتصال — جاري إعادة الاتصال تلقائياً…";
    if (tstat === "badkey") return "🔴 الرمز قديم. امسح الباركود من جديد";
    if (mode === "in" && !room && cl && cl.last() && Date.now() - cl.last() > 12000) { var q = Date.now() - cl.last(); if (V.mode === "phone" && q > 45000) return "🔴 جوال المضيف ساكت من زمان — الجولة ما تكمل من جوالك وحده؛ ترجع إذا رجع المضيف أو بقية اللاعبين"; return V.mode === "phone" ? "🟡 جوال المضيف ساكت، ننتظره شوي…" : "🟡 انقطع الاتصال بالشاشة، نحاول من جديد…"; }
    return "";
  }
  function net() { var el = $("#mfnet"); if (el) { el.textContent = statusText(); el.hidden = !el.textContent; } }
  setInterval(net, 1500);
  function timer() { return V.total ? '<div class="ptimer"><span id="mfbar" style="width:' + Math.min(100, Math.max(0, endsAt - Date.now()) / V.total * 100).toFixed(1) + '%"></span><b id="mftime">' + U.clock(endsAt - Date.now()) + "</b></div>" : ""; }
  setInterval(function () { var t = $("#mftime"); if (!t || !V) return; var l = Math.max(0, endsAt - Date.now()); t.textContent = U.clock(l); $("#mfbar").style.width = Math.min(100, l / (V.total || 1) * 100).toFixed(1) + "%"; }, 250);
  function head(i, h, p) { return '<div class="mf-head"><span class="mf-hi">' + i + "</span><h2>" + h + "</h2>" + (p ? "<p>" + p + "</p>" : "") + "</div>"; }
  function isHost() { return V && V.me.host; }
  function playing() { return V && V.phase !== "LOBBY" && V.phase !== "GAME_OVER"; }
  /* (1.72) جوال المضيف: الصفحة الأولى تطلع بنفس الصفحة (لو طلع منها تنقطع الغرفة عن الباقين). من نص اللعبة: توقف عند الكل */
  function toHome() {
    if (!room || !V) { location.href = location.pathname + (U.keep() ? "?" + U.keep().slice(1) : ""); return; }
    sheet = ""; armed = ""; home = true;
    if (V.phase === "GAME_OVER") act({ a: "lobby" }); else if (playing() && !V.paused) act({ a: "pause", pn: V.pn });
    render();
  }
  function vHome() {
    return '<section class="home mj-home mf-home" data-mjhome="maf"><div class="mf-lamps mj-emb" aria-hidden="true">' + U.LANTERN + '</div><h1 class="title mj-title">الما<em>فيا</em></h1><p class="sub mj-sub">واحد بينكم يتخفّى… اكشفوه قبل ما تنام الديرة</p>' +
      MAJLIS_HOME.acts({ key: "maf", resume: { a: 'data-a="goon"', t: playing() ? "كمّل اللعبة" : "كمّل غرفتك" }, start: { a: 'data-a="newroom"' }, more: [{ a: 'data-a="set"', t: "⚙️ الإعدادات" }] }) + "</section>";
  }
  /* قائمة الأسماء: نفس الترتيب ونفس الشكل على كل جوال */
  function grid(ids, sel, a, off) {
    var l = V.players.filter(function (p) { return ids ? ids.indexOf(p.id) >= 0 : p.alive; });
    return '<div class="mf-grid' + (l.length > 10 ? " c3" : "") + '">' + l.map(function (p) { return '<button type="button" class="mf-pick" data-' + a + '="' + p.id + '" aria-pressed="' + (sel === p.id) + '"' + (off === p.id ? " disabled" : "") + "><i>" + p.av + "</i><b>" + esc(p.name) + "</b></button>"; }).join("") + "</div>";
  }
  function top() {
    var m = V.me;
    return '<header class="me mf-me"><span class="pav">' + m.av + "</span><b>" + esc(m.name) + "</b>" + (m.host ? '<span class="mf-crown" role="img" aria-label="المضيف">👑</span>' : "") + (V.phase !== "LOBBY" && !m.alive && !m.wait && V.phase !== "GAME_OVER" ? '<span class="mf-tag">👻 شبح</span>' : "") + (V.phase === "LOBBY" ? '<span class="mf-code" dir="ltr">' + esc(V.code) + "</span>" : "") + "</header>";
  }
  function hostTools() {
    if (!isHost() || V.paused || ["DAWN", "DISCUSSION", "VOTING", "RUNOFF", "VOTE_RESULT"].indexOf(V.phase) < 0) return ""; // بالليل ولا زر زيادة: جوال المضيف مثل غيره
    var ev = V.players.filter(function (p) { return p.ev; }), v = V.phase === "VOTING" || V.phase === "RUNOFF"; if (v && !ev.length) return "";
    return '<div class="mf-tools">' + (V.phase === "DISCUSSION" ? '<button class="btn sm" data-a="extend">+ دقيقة</button><button class="btn sm go" data-a="endtalk">خلّصنا، نصوّت</button>' : "") +
      ev.map(function (p) { return '<button class="btn sm" data-ev="' + p.id + '">' + (armed === p.id ? "متأكد؟ أخرج " : "منقطع، أخرج ") + esc(p.name) + "</button>"; }).join("") +
      (v ? "" : '<button class="btn sm ghost" data-a="abort">' + (armed === "abort" ? "متأكد؟ ننهي" : "✕ إنهاء") + "</button>") + "</div>";
  }
  function vJoin() {
    return '<section class="pjoin"><h1 class="title sm">الما<em>فيا</em></h1><p class="room">غرفة <b dir="ltr">' + esc(code) + '</b></p><form id="jf" autocomplete="off"><label>اسمك<input id="jn" maxlength="14" value="' + esc(me.name || "") + '" placeholder="مثلاً: أبو فهد" required></label>' + (err ? '<p class="perr" role="alert">' + esc(err) + "</p>" : "") +
      '<span class="label">اختر رمزك</span><div class="avs">' + U.AVATARS.map(function (a) { return '<button type="button" class="avb" data-av="' + a + '" aria-pressed="' + (a === me.av) + '">' + a + "</button>"; }).join("") + '</div><button class="btn go big" type="submit"' + (busy ? " disabled" : "") + ">ادخل ▶</button></form></section>";
  }
  function vLobby() {
    var n = V.players.length, h = isHost(), need = E.MIN - n, url = U.joinUrl(V.code, V.k, V.i), show = V.mode === "phone" && h || sheet === "qr";
    if (sheet === "set" && h) return '<div class="mf-sheet" data-mj-nozoom><h2>الإعدادات</h2><div class="sgrid">' + U.settings(V) + '</div><button class="btn go big" data-a="close">تمام</button></div>';
    return (show ? '<div class="mf-qr"><div class="qr">' + U.qr(url) + '</div><div><b>امسحوه بالكاميرا</b><span class="codebig">' + esc(V.code).split("").map(function (c) { return "<i>" + c + "</i>"; }).join("") + "</span>" + (V.k ? '<small>دخول يدوي: الرمز + سرّ الدخول <b dir="ltr">' + esc(V.i || "") + "</b></small>" : "") + '<button class="btn sm" data-a="copy">نسخ الرابط</button></div></div>' : "") +
      '<div class="plist"><h2>اللاعبون <span>' + n + '</span></h2><div class="pgrid">' + V.players.map(function (p) { return '<div class="pcard"><span class="pav">' + p.av + "</span><b>" + esc(p.name) + "</b>" + (p.id === V.host ? '<span class="mf-crown" role="img" aria-label="المضيف">👑</span>' : p.off ? '<small class="offl">غير متصل</small>' : "") + (h && p.id !== V.me.id ? '<button class="kick" data-kick="' + p.id + '" aria-label="حذف ' + esc(p.name) + '">✕</button>' : "") + "</div>"; }).join("") + "</div></div>" +
      (n >= E.MIN ? U.composition(V) : "") + (n < 3 || !h ? U.cards("ph") : "") +
      '<div class="mf-foot">' + (h ? '<div class="row"><button class="btn" data-a="set">⚙️ الإعدادات</button>' + (V.mode === "phone" ? "" : '<button class="btn" data-a="qr">📷 الباركود</button>') + '</div><button class="btn go big" data-a="start"' + (need > 0 ? " disabled" : "") + ">" + (need > 0 ? "باقي " + need + (need === 1 ? " لاعب" : " لاعبين") : "ابدأ ▶") + "</button>" : '<p class="hint2">ننتظر المضيف يبدأ. أول ما يبدأ يجيك دورك</p>' + '<button class="btn" data-a="qr">📷 الباركود لغيرك</button>') + "</div>";
  }
  function vOver() {
    var w = U.winText(V), g = (V.ghosts || []).filter(function (x) { return x.id === V.me.id; })[0], tab = function (k, t) { return '<button class="chip" data-tab="' + k + '" aria-pressed="' + (over === k) + '">' + t + "</button>"; };
    return head(w.i, w.h, w.p) + '<div class="chips mf-tabs">' + tab("roles", "الأدوار") + tab("titles", "الألقاب") + tab("story", "وش صار؟") + '</div><div class="mf-scroll" data-mj-nozoom>' + (over === "roles" ? U.roles(V) : over === "titles" ? U.titles(V) + (g ? '<p class="hint2">توقعاتك وأنت شبح: ليلاً ' + g.n + " من " + g.of + " · نهاراً " + (g.dn || 0) + " من " + (g.dof || 0) + "</p>" : "") : U.story(V)) + "</div>" +
      (isHost() ? '<div class="mf-foot"><button class="btn go big" data-a="again">جولة ثانية 🔁</button><div class="row"><button class="btn sm" data-a="lobby">غرفة الانتظار</button>' + (room ? '<button class="btn sm ghost" data-a="quit">' + (armed === "quit" ? "متأكد؟" : "إغلاق الغرفة") + "</button>" : "") + "</div></div>" : '<p class="hint2">ننتظر المضيف: جولة ثانية؟</p>');
  }
  function body() {
    var p = V.phase, m = V.me, t;
    if (p === "LOBBY") return vLobby();
    if (p === "GAME_OVER") return vOver();
    if (V.paused) return head("⏸", "اللعبة واقفة شوي", m.host ? "إذا جهزتوا كمّلوا من نفس المكان" : "ننتظر المضيف يكمّل") + (m.host ? '<button class="btn go big" data-a="goon">▶ كمّل اللعبة</button>' : "");
    if (m.wait) return head("🪑", "اللعبة بدأت", "محجوز لك مكان بالجولة الجاية · الحين: " + ({ ROLE_REVEAL: "توزيع الأدوار", NIGHT: "ليل", DAWN: "فجر", DISCUSSION: "نقاش", VOTING: "تصويت", RUNOFF: "إعادة تصويت", VOTE_RESULT: "نتيجة التصويت" }[p] || "لعب")) + timer();
    if (p === "ROLE_REVEAL") { var seen = seenRoleFor === V.pn; return head(U.LANTERN, "جاك دورك", "غطّ الشاشة بيدك، واضغط مطوّل على الزر اللي تحت") + timer() + '<button class="btn go big" data-a="knew"' + (m.knew || !seen ? " disabled" : "") + ">" + (m.knew ? "تمام، ننتظر الباقين" : seen ? "عرفت دوري" : "شوف دورك أول بالضغط المطوّل") + "</button>"; }
    if (p === "NIGHT") return /* سبب الرفض الخام (شريكك/حميته البارحة) يفضح الدور لمن يرى الشاشة: نص عام واحد للكل */ '<div class="mf-nh"><h2>🌙 نامت الديرة</h2>' + timer() + '</div><p class="mf-q" id="mfq">' + esc(m.note ? "ما يمشي هذا الاختيار — اختر غيره" : m.pick ? "تم — تقدر تغيّر اختيارك" : U.ASK[m.task]) + "</p>" + grid(null, m.pick, "pick") + '<button type="button" class="mf-pick mf-none" data-pick="none" aria-pressed="' + (m.pick === "none") + '"><b>بدون اختيار</b></button>';
    if (p === "DAWN") { t = U.dawnText(V); return head(t.i, t.h, t.p) + timer() + '<p class="hint2">سرّك تحت، يمكن فيه جديد. اضغط مطوّل</p>'; }
    if (p === "DISCUSSION" && !m.alive) return head("👻", "أنت شبح — توقّع سراً", "مين بيطلع بتصويت اليوم؟ توقعك ما يبان لأحد ولا يؤثر بالتصويت، وينكشف بنهاية اللعبة") + timer() + U.talkCard(V) + grid(null, m.ghostDay, "ghostday");
    if (p === "DISCUSSION") return head("☕", "تكلموا، مين المافيا؟", "التصويت بعد المؤقت — أو إذا الكل ضغط «جاهز»") + timer() + U.talkCard(V) + alive() +
      '<button class="btn' + (m.ready ? " go" : "") + '" data-a="ready" aria-pressed="' + !!m.ready + '">' + (m.ready ? "✓ جاهز — ننتظر الباقين" : "🗳️ جاهز للتصويت") + (V.ready ? " (" + V.ready.n + " من " + V.ready.of + ")" : "") + "</button>" + (V.set.extras.indexOf("mayor") >= 0 && m.alive ? '<button class="btn mf-mayor" data-a="mayor"' + (V.players.some(function (x) { return x.mayor; }) ? " disabled" : "") + ">" + (V.players.some(function (x) { return x.mayor; }) ? "📜 العمدة انكشف، صوته بصوتين" : m.note ? "ما مشت — جرّب ثانية" : armed === "mayor" ? "متأكد؟ الكل بيعرف" : "📜 أنا العمدة") + "</button>" : "");
    if (p === "VOTING" || p === "RUNOFF") {
      var ask = p === "RUNOFF" ? "تعادلوا! صوّتوا بينهم بس" : "مين تشكّون فيه؟";
      if (!m.alive) return head("👻", "توقّع مين بيطلع", "سرّي، وينكشف بنهاية اللعبة") + timer() + '<p class="hint2">صوّت ' + V.voted + " من " + V.voters + "</p>" + grid(p === "RUNOFF" ? V.cands : null, m.ghostDay, "ghostday");
      return '<div class="mf-nh"><h2>🗳️ ' + ask + "</h2>" + timer() + '</div><p class="mf-q">صوّت ' + V.voted + " من " + V.voters + " · تقدر تغيّر صوتك</p><p class=\"hint2\">ما يطلع أحد إلا إذا صوّت " + (V.need || Math.ceil(V.voters / 2)) + " على الأقل (نصف الأحياء) وكان الأعلى أكثر من «ما أصوّت»</p>" + grid(p === "RUNOFF" ? V.cands : null, m.vote, "vote", m.id) + '<button type="button" class="mf-pick mf-none" data-vote="none" aria-pressed="' + (m.vote === "none") + '"><b>ما أصوّت على أحد</b></button>';
    }
    if (p === "VOTE_RESULT") { t = U.voteHead(V); return head(t.i, t.h, t.p) + timer() + U.ballot(V, V.ballot); }
    return "";
  }
  function alive() { return '<div class="pwho">' + V.players.map(function (p) { return '<span class="pchip' + (p.alive ? " on" : "") + '">' + p.av + " " + esc(p.name) + (p.alive ? (p.mayor ? " 📜" : "") : " ✕") + (p.role ? " " + E.ROLES[p.role].icon : "") + "</span>"; }).join("") + "</div>"; }
  function msg(i, t, s, b) { return '<div class="msg big">' + i + "<br>" + t + (s ? "<br><small>" + s + "</small>" : "") + "</div>" + (b || ""); }
  function render() {
    var h, ph = V && mode === "in" ? (home ? "HOME" : V.paused ? "PAUSED" : V.phase) : "", ae = document.activeElement, jn = $("#jn"), typed = jn ? jn.value : null, foc = ae && ae.id === "jn";
    document.body.classList.toggle("mf-night", ph === "NIGHT"); document.body.setAttribute("data-ph", ph || mode);
    if (mode === "nocrypto") h = msg("🔒", "المتصفح هذا ما يدعم التشفير", "افتح الرابط من Safari أو Chrome وهو يبدأ بـ https");
    else if (code.length !== 4) h = msg("🤔", "رمز الغرفة ناقص", "امسح الباركود من جديد");
    else if (mode === "kicked") h = msg("🙏", "المضيف شالك من الغرفة", "", '<button class="btn big" data-a="rejoin">ادخل من جديد</button>');
    else if (mode === "closed") h = msg("👋", "انتهت الغرفة", "شكراً على اللعب", hosting ? '<a class="btn big" href="index.html">🎮 ألعاب</a>' : "");
    else if (mode === "needfp") h = '<section class="pjoin"><h1 class="title sm">الما<em>فيا</em></h1><p class="room">غرفة <b dir="ltr">' + esc(code) + '</b></p><form id="fpf" autocomplete="off"><label>سرّ الدخول (١٠ خانات، ظاهر على الشاشة جنب الرمز)<input id="fpin" maxlength="14" dir="ltr" autocapitalize="characters" autocomplete="off" placeholder="K7WD3F9H2M"></label>' + (err ? '<p class="perr" role="alert">' + esc(err) + "</p>" : "") + '<button class="btn go big" type="submit">تحقق وادخل ▶</button></form><p class="hint2">بدون سرّ الدخول ما أحد يقدر يدخل الغرفة ولو عرف رمزها — عشان كذا ما ندخل بالرمز وحده. أو امسح QR من الشاشة.</p></section>';
    else if (mode === "join") h = vJoin();
    else if (mode === "check") h = msg("🏮", "نرجّع غرفتك…");
    else if (!V) h = msg("📡", "ندخلك الغرفة…", Date.now() - booted > 9000 ? "ما وصل رد. تأكد إن الغرفة " + esc(code) + " مفتوحة وسرّ الدخول صحيح" : "", Date.now() - booted > 9000 ? '<button class="btn big" data-a="needfp">اكتب سرّ الدخول من جديد</button>' : "");
    else if (home) h = vHome();
    else h = top() + '<main class="pbody mf-body" data-mj-nozoom>' + (V.waiting ? '<p class="mf-waitbanner" role="status">⏸ ننتظر رجوع اللاعبين — الوقت واقف لين يرجع واحد على الأقل من الأحياء</p>' : "") + body() + "</main>" + hostTools();
    /* 2.10: خروج منتصف اللعب للمضيف حتى بالليل/الكشف — الشريط لكل الجوالات
       في هاتين المرحلتين فتبقى الشاشات متماثلة ولا ينكشف المضيف */
    if (hosting || ph === "NIGHT" || ph === "ROLE_REVEAL") h = '<nav class="mf-nav"></nav>' + h;
    window.MAJLIS_PAINT($("#app"), h + '<p class="pnet" id="mfnet" hidden></p>', mode + ":" + ph + ":" + sheet);
    if (typed != null && $("#jn")) { $("#jn").value = typed; if (foc) $("#jn").focus(); }
    var sec = $("#mfsec"); sec.hidden = !(V && mode === "in" && !V.me.wait && ph && ph !== "LOBBY" && ph !== "GAME_OVER" && !home);
    document.body.classList.toggle("has-sec", !sec.hidden); net();
  }
  setInterval(function () { if (!V && mode === "wait" && Date.now() - booted > 9000) render(); }, 3000);

  /* ---------------- السر: ينكتب بالصفحة وقت الضغط بس، وينمسح أول ما يرتفع الإصبع ---------------- */
  var held = false, ht = null, seenRoleFor = null; // «عرفت دوري» ما تتفعّل إلا بعد ما ينشاف السر فعلاً
  var secEl = document.createElement("div"); secEl.id = "mfsec"; secEl.hidden = true;
  secEl.innerHTML = '<div id="mfcard" aria-live="off"></div><button type="button" id="mfhold"><b>اضغط مطوّل</b><small>سرّك، وما يبان لغيرك</small></button>';
  document.body.appendChild(secEl);
  function news() { // نفس المكان ونفس الشكل للكل؛ اللي ما عنده خبر يشوف سطر محايد
    var m = V.me, a = [];
    m.partners.forEach(function (x) { a.push("معك " + esc(U.name(V, x.id)) + (V.phase === "NIGHT" && x.pick ? " (اختار " + (x.pick === "none" ? "بدون" : esc(U.name(V, x.pick))) + ")" : "")); });
    m.res.slice(-3).reverse().forEach(function (r) { a.push("ليلة " + r.n + ": " + esc(U.name(V, r.id)) + (r.maf ? " مافيا" : " ليس مافيا")); });
    if (m.role === "sniper") a.push(m.shots ? "🎯 طلقتك باقية: اخترها بالليل وقت ما تقتنع" : "🎯 استعملت طلقتك");
    return a.length ? a.join("<br>") : "ما فيه أخبار جديدة لك";
  }
  function paintSecret() {
    if (!held || !V || !V.me.role) return;
    var r = E.ROLES[V.me.role];
    $("#mfcard").innerHTML = '<span class="mf-ri">' + r.icon + "</span><b>" + r.name + "</b><p>" + r.desc + '</p><p class="mf-news">' + news() + "</p>";
  }
  function showSecret() { held = true; secEl.classList.add("on"); paintSecret(); if (V && V.phase === "ROLE_REVEAL" && seenRoleFor !== V.pn) { seenRoleFor = V.pn; var kb = document.querySelector('[data-a="knew"]'); if (kb && !(V.me && V.me.knew)) { kb.disabled = false; kb.textContent = "عرفت دوري"; } } }
  function hideSecret() { clearTimeout(ht); ht = null; held = false; secEl.classList.remove("on"); $("#mfcard").innerHTML = ""; }
  var hb = $("#mfhold");
  hb.addEventListener("pointerdown", function (e) { if (e.button) return; try { hb.setPointerCapture(e.pointerId); } catch (x) {} clearTimeout(ht); ht = setTimeout(showSecret, 280); });
  ["pointerup", "pointercancel", "lostpointercapture", "blur"].forEach(function (n) { hb.addEventListener(n, hideSecret); });
  hb.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  hb.addEventListener("touchstart", function (e) { e.preventDefault(); }, { passive: false }); // بدون قائمة النسخ بالآيفون
  hb.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); clearTimeout(ht); ht = setTimeout(showSecret, 280); } });
  hb.addEventListener("keyup", hideSecret);
  document.addEventListener("visibilitychange", hideSecret); window.addEventListener("blur", hideSecret); window.addEventListener("pagehide", hideSecret);

  /* ---------------- الضغطات ---------------- */
  function arm(k, fn) { if (armed === k) { armed = ""; fn(); } else { armed = k; setTimeout(function () { if (armed === k) { armed = ""; render(); } }, 4000); } render(); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || b.id === "mfhold") return; var d = b.dataset;
    if (d.av) { me.av = d.av; saveMe(); [].forEach.call(document.querySelectorAll(".avb"), function (x) { x.setAttribute("aria-pressed", String(x === b)); }); return; }
    if (d.pick && V) { V.me.pick = d.pick; V.me.note = ""; render(); act({ a: "pick", to: d.pick, pn: V.pn }); return; } // المضيف يأكد أو يرجّعه
    if (d.vote && V) { V.me.vote = d.vote; render(); act({ a: "vote", to: d.vote, pn: V.pn }); return; }
    if (d.ghostday && V) { V.me.ghostDay = d.ghostday; render(); act({ a: "ghostDay", to: d.ghostday, pn: V.pn }); return; }
    if (d.kick) { act({ a: "kick", id: d.kick }); return; }
    if (d.ev) { arm(d.ev, function () { act({ a: "evict", id: d.ev }); }); return; }
    if (d.preset) { act({ a: "preset", id: d.preset }); return; }
    if (d.set) { act(U.setMsg(b)); return; }
    if (d.tab) { over = d.tab; render(); return; }
    switch (d.a) {
      case "knew": V.me.knew = true; render(); act({ a: "knew", pn: V.pn }); break;
      case "mayor": arm("mayor", function () { act({ a: "mayor", pn: V.pn }); }); break;
      case "ready": V.me.ready = !V.me.ready; render(); act({ a: "ready", pn: V.pn }); break;
      case "extend": act({ a: "extend", pn: V.pn }); break;
      case "endtalk": act({ a: "endtalk", pn: V.pn }); break;
      case "abort": arm("abort", function () { act({ a: "abort" }); }); break;
      case "start": case "again": case "lobby": act({ a: d.a }); break;
      case "tohome": toHome(); break;
      case "goon": home = false; if (V && V.paused) act({ a: "resume" }); render(); break;
      case "newroom": if (armed !== "newroom") U.toast("اضغط مرة ثانية: غرفتك تنقفل"); arm("newroom", function () { room.close(true); room = null; V = null; mode = "closed"; home = false; setTimeout(function () { location.href = location.pathname + (U.keep() ? "?" + U.keep().slice(1) : ""); }, 800); }); break;
      case "set": if (playing()) { U.toast("الإعدادات تتغير إذا خلصت اللعبة"); break; } home = false; sheet = "set"; render(); break;
      case "qr": sheet = sheet === "qr" ? "" : "qr"; render(); break;
      case "close": sheet = ""; render(); break;
      case "copy": try { navigator.clipboard.writeText(U.joinUrl(V.code, V.k, V.i)).then(function () { U.toast("انتسخ الرابط"); }, function () { U.toast("ما قدرنا ننسخ الرابط"); }); } catch (x) { U.toast("ما قدرنا ننسخ الرابط"); } break;
      case "quit": arm("quit", function () { room.close(true); room = null; mode = "closed"; V = null; }); break;
      case "rejoin": mode = "needfp"; err = "سرّ الدخول تغيّر بعد إخراجك — اكتب السرّ الجديد الظاهر على الشاشة أو امسح QR"; render(); break; // الطرد يدوّر السر: الرجوع بالقديم مستحيل، فلا نموذج اسم يعلّق
      case "needfp": mode = "needfp"; err = ""; booted = Date.now(); render(); break;
    }
  });
  document.addEventListener("submit", function (e) {
    if (e.target.id === "fpf") { e.preventDefault(); var fpv = $("#fpin").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (fpv.length !== 10) { err = "سرّ الدخول ١٠ خانات — انسخه من الشاشة مثل ما هو"; render(); return; }
      invIn = fpv; err = ""; booted = Date.now(); if (cl) { cl.close(); cl = null; } mode = "wait"; render(); startClient(); return; } // ما ينحفظ السر إلا إذا رد المضيف (nojoin/state): غلطة كتابة ما تسمّم الرجوع
    if (e.target.id !== "jf") return; e.preventDefault();
    var n = $("#jn").value.replace(/\s+/g, " ").trim(); if (!n) return;
    me.name = n.slice(0, 14); saveMe(); err = ""; $("#jn").blur(); doJoin(); render(); setTimeout(function () { if (busy) { busy = false; render(); } }, 5000);
  });
  window.MAFIA_PHONE = { view: function () { return V; }, room: null, hosting: hosting };
  U.wake(); render(); boot();
})();
