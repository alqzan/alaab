/* «المافيا» — شاشة العرض وشاشة البداية. تشوف E.pub بس: ولا معلومة سرية تنعرض هنا. */
(function () {
  "use strict";
  var U = window.MAFIA_UI, E = window.MAFIA, N = window.MAFIA_NET, RM = window.MAFIA_ROOM, esc = U.esc, $ = function (s) { return document.querySelector(s); };
  var room = null, R = null, sheet = "", armed = "", busy = false, cerr = "", atHome = false, draft = RM.fresh();

  MAJLIS_HOWTO.add("maf", {
    name: "المافيا", icon: "🎩", color: "#6b3f2a", btn: "كيف نلعب المافيا؟", peek: ["🎩", "🌙", "🗳️"], start: '[data-a="start"],[data-a="tv"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h;
      return [
        { t: "ادخلوا بجوالاتكم 📱", p: "من 5 إلى 16 لاعب. كل واحد يمسح الباركود ويكتب اسمه، واللعبة هي الراوي فالكل يلعب.", art: h.r(h.tv(h.e("🔳", "", 0) + "<b>K7WD</b>") + h.ph(h.e("🦊", "sm") + "<b>سارة</b>", "", 0.8) + h.ph(h.e("🐪", "sm") + "<b>فهد</b>", "", 1.2), "nw") },
        { t: "كل واحد له دور سري 🎴", p: "اضغط مطوّل على جوالك تشوف دورك، وأول ما ترفع إصبعك يختفي.", art: h.r(h.c("🎩 المافيا<small>يختارون ضحية</small>", "k", 0) + h.c("🩺 الدكتور<small>يحمي واحد</small>", "g", 0.4) + h.c("👴 الشايب<small>يسأل عن واحد</small>", "y", 0.8) + h.c("🏠 المواطن<small>يتكلم ويصوّت</small>", "w", 1.2)) },
        { t: "نامت الديرة 🌙", p: "الكل يختار اسم من جواله بنفس الوقت وبنفس الشاشة، فما أحد يعرف مين المافيا.", tip: "الليلة الأولى هادية: ما يطيح فيها أحد.", art: h.r(h.ph("<b>🌙</b><small>مين تشك فيه؟</small>", "", 0) + h.ph("<b>🌙</b><small>مين تحمي؟</small>", "", 0.5) + h.ph("<b>🌙</b><small>مين الضحية؟</small>", "", 1), "nw") },
        { t: "تكلموا وصوّتوا 🗳️", p: "بطاقة نقاش تفتح الكلام، والأكثر أصوات يطلع — بشرط يصوّت نصف الأحياء على الأقل (و«ما أصوّت على أحد» تنحسب مشاركة) ويكون الأعلى أكثر من «ما أصوّت». تعادلتوا؟ جولة إعادة بين المتعادلين، وأصوات الجولة الأولى تنكشف وقتها.", art: h.v(h.r(h.b("فهد ساكت من أول!", "r", 0) + h.b("وأنت ليش مستعجل؟", "l", 0.8)) + h.c("🚪 طلع فهد<small>كان المافيا!</small>", "g pop", 1.8)) },
        { t: "مين يفوز؟ 🏆", p: "المواطنين يفوزون لو طلع كل المافيا. والمافيا تفوز لو صارت قد الباقين وما عاد فيه صوت مضاعف أو طلقة تقلبها. والمهبول (لو فعّلتوه) يفوز لحاله بس لو طلّعتوه بأغلبية أصوات الأحياء.", tip: "اللي يطلع يصير شبح 👻 يتوقع القاتل كل ليلة وياخذ نقاط.", art: h.r(h.c("🏮 المواطنين<small>طلّعوا كل المافيا</small>", "g", 0) + h.c("🎩 المافيا<small>قد الباقين، بلا قلبة</small>", "k", 0.6)) }
      ];
    }
  });

  if (U.params.has("room")) return; // جوال

  function status() { return { online: "🟢 الغرفة جاهزة", connecting: "🟡 نجهّز الغرفة… (تأكدوا من الإنترنت)", offline: "🔴 ما فيه إنترنت — انقطع الاتصال، جاري المحاولة", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال…", local: "🟢 تجربة على هذا الجهاز" }[room ? room.status() : ""] || ""; }
  /* نهاية المافيا: بث انتهاء للمنظّم + تسجيل شرف (الفريق الفائز نقطة،
     المهبول وحده إن فاز) — كانت تُحتسب خروجًا مبكرًا وبلا نقاط (D1/D8) */
  function honorOver() {
    if (window.ALAAB_FINISH) ALAAB_FINISH("maf");
    try {
      var S = R.S;
      if (!window.MAJLIS_HONOR || !S.win || !S.players.length) return;
      MAJLIS_HONOR.record({ game: "maf", uid: "maf" + R.code + "-" + S.pn, team: false,
        allowZero: true,
        standings: S.players.map(function (pl) {
          var won = S.win.team === "jester" ? pl.id === S.win.id : E.team(pl) === S.win.team;
          return { name: pl.name, score: won ? 1 : 0 };
        }) });
    } catch (e) {}
  }
  function open(rec) {
    R = rec; var last = R.S.phase;
    room = RM.make(R, { onStatus: function () { var el = $("#net"); if (el) el.textContent = status(); }, onChange: function () { if (!R) return; var p = R.S.phase; if (atHome && playing() && !R.S.paused) atHome = false; if (p !== last) { U.sfx(p); last = p; armed = ""; if (p !== "LOBBY") sheet = ""; if (p === "GAME_OVER") honorOver(); } render(); } });
    window.MAFIA_TV.room = room; U.wake();
    if (window.ALAAB_HOST_OPS) ALAAB_HOST_OPS.mountRoom("mafia",
      function () { return room; },
      function () { leave(); render(); });
    render();
  }
  function playing() { return !!R && R.S.phase !== "LOBBY" && R.S.phase !== "GAME_OVER"; }
  /* (1.72) «رجوع»: الصفحة الأولى، والغرفة تبقى شغالة (اللاعبين ما يطلعون). من نص اللعبة: توقف عند الكل لين «كمّل» */
  function toHome() {
    sheet = ""; armed = ""; atHome = true;
    if (R && R.S.phase === "GAME_OVER") room.act({ a: "lobby" }); else if (playing()) room.act({ a: "pause" });
    render();
  }
  function goOn() { atHome = false; if (R.S.paused) room.act({ a: "resume" }); render(); }
  function leave() { room.close(true); room = null; R = null; atHome = false; }
  function create(mode) {
    if (busy) return; busy = true; if (room) leave();
    RM.create(mode).then(function (rec) {
      busy = false;
      if (mode === "tv") { open(rec); return; }
      RM.save(rec); location.href = location.pathname + "?room=" + rec.code + "&host=1" + U.keep(); // جوال المضيف: يكمّل من صفحة الجوال
    });
  }

  /* ---------------- الشاشات ---------------- */
  function vHome() {
    var old = room ? null : RM.load(), ph = room ? R : old && old.mode === "phone" ? old : null, n = room ? R.S.players.length : 0, sure = function (k, t) { return armed === k ? "متأكد؟ غرفتك الحالية تنقفل" : t; };
    if (sheet === "set") return '<div class="mf-sheet tv"><h2>الإعدادات</h2><div class="sgrid">' + U.settings(room ? room.pub() : E.pub(draft, Date.now())) + '</div><button class="btn go big" data-a="close">تمام</button></div>';
    return '<section class="home mj-home mf-home" data-mjhome="maf"><div class="mf-lamps mj-emb" aria-hidden="true">' + U.LANTERN + '</div><h1 class="title mj-title">الما<em>فيا</em></h1><p class="sub mj-sub">واحد بينكم يتخفّى… اكشفوه قبل ما تنام الديرة</p>' +
      (N.ok ? '<div class="mf-doors">' + (ph ? '<button class="mf-door hot" data-a="resume" data-nav-first><i>▶</i><b>' + (playing() ? "كمّل اللعبة" : "كمّل غرفتك") + "</b><small>غرفة " + esc(ph.code) + (n ? " · " + n + (n > 10 ? " لاعب" : n === 1 ? " لاعب واحد" : " لاعبين") : "") + "</small></button>" : "") +
        '<button class="mf-door" data-a="tv"' + (ph ? "" : " data-nav-first") + '><i>📺</i><b>على الشاشة</b><small>' + sure("tv", "الباركود والمؤقت هنا، وكل واحد بجواله") + '</small></button>' +
        '<button class="mf-door" data-a="phone"><i>📱</i><b>جوالات بس</b><small>' + sure("phone", "بدون شاشة. جوالك يصير المضيف وتلعب معهم") + '</small></button></div>' : '<p class="msg">🔒 المتصفح هذا ما يدعم التشفير. افتحوا الموقع برابط https</p>') +
      '<div class="row">' + MAJLIS_HOWTO.button("maf", "sm") + '<button class="btn mj-sec" data-a="set">⚙️ الإعدادات</button></div><form id="cf" class="mf-cf"><label for="cc">عندك رمز غرفة؟ اكتب الرمز وسرّ الدخول الظاهر على الشاشة</label><input id="cc" maxlength="4" dir="ltr" autocapitalize="characters" autocomplete="off" placeholder="K7WD" aria-label="رمز الغرفة"><input id="cfp" maxlength="14" dir="ltr" autocapitalize="characters" autocomplete="off" placeholder="سرّ الدخول" aria-label="سرّ الدخول"><button class="btn sm">دخول</button></form>' + (cerr ? '<p class="perr">' + cerr + "</p>" : "") + "</section>";
  }
  function bar(v) {
    return '<header class="bar"><div class="bar-r"><span class="logo-s">المافيا</span>' + (v.night ? '<span class="pill">' + (v.phase === "NIGHT" ? "🌙 ليلة " : "☀️ يوم ") + v.night + "</span>" : "") + (v.phase !== "LOBBY" && v.phase !== "GAME_OVER" ? '<span class="pill">باقي ' + v.players.filter(function (p) { return p.alive; }).length + " من " + v.players.length + "</span>" : "") +
      '</div><div class="bar-l"><span class="pill code">🔑 <b dir="ltr">' + esc(R.code) + '</b></span><button class="btn sm" data-a="mute" aria-label="الصوت" aria-pressed="' + !U.muted() + '">' + (U.muted() ? "🔇" : "🔊") + "</button></div></header>";
  }
  function vLobby(v) {
    var n = v.players.length, need = E.MIN - n;
    if (sheet === "set") return '<div class="mf-sheet tv"><h2>الإعدادات</h2><div class="sgrid">' + U.settings(v) + '</div><button class="btn go big" data-a="close">تمام</button></div>';
    return '<section class="lobby wsh-2r mf-lobby" data-mjhome="maf" data-mjback><div class="join"><h1 class="title">الما<em>فيا</em></h1><div class="qr">' + (room.print() ? U.qr(U.joinUrl(R.code, room.print(), room.invite())) : "") + '</div><div class="codebig">' + R.code.split("").map(function (c) { return "<i>" + c + "</i>"; }).join("") + '</div>' + (room.print() ? '<p class="net">دخول يدوي: الرمز + سرّ الدخول <b dir="ltr">' + esc(room.invite()) + "</b></p>" : "") + '<p class="net" id="net">' + status() + "</p><p class=\"net\">🔒 دور كل لاعب مشفّر لجواله، وجهاز المضيف عنده الحالة كاملة. خادم الغرف/الوسيط الاحتياطي ما يشوفان رمز الغرفة ولا الأدوار — يشوفان توقيت/حجم الرسائل ومعرّفات عشوائية وIP</p></div>" +
      '<div class="side"><div class="plist"><h2>اللاعبون <span>' + n + '</span></h2><div class="pgrid">' + (n ? v.players.map(function (p) { return '<div class="pcard"><span class="pav">' + p.av + "</span><b>" + esc(p.name) + "</b>" + (p.id === v.host ? '<span class="mf-crown" role="img" aria-label="المضيف">👑</span>' : "") + (p.off ? '<small class="offl">غير متصل</small>' : "") + '<button class="kick" data-kick="' + p.id + '" aria-label="حذف ' + esc(p.name) + '">✕</button></div>'; }).join("") : '<p class="empty">امسحوا الباركود بكاميرا الجوال وادخلوا بأسمائكم 📱</p>') + "</div></div>" + U.cards("tv") + "</div>" +
      '<div class="lfoot"><span class="summary">' + (n >= E.MIN ? U.composition(v).replace(/<[^>]+>/g, "") + " · " : v.set.k + " مافيا · ") + "نقاش " + v.set.talk / 60 + " د · " + (v.set.quiet ? "الليلة الأولى هادية" : "بدون ليلة هادية") + '</span><div class="row mj-lrow"><button class="btn mj-sec" data-a="newroom">' + (armed === "newroom" ? "متأكد؟" : "🔑 غرفة جديدة") + '</button><button class="btn mj-sec" data-a="set">⚙️ الإعدادات</button>' + MAJLIS_HOWTO.button("maf", "sm") +
      '<button class="btn go big mj-cta" data-a="start"' + (need > 0 ? " disabled" : " data-nav-first") + ">" + (need > 0 ? "باقي " + need + (need === 1 ? " لاعب" : " لاعبين") : "ابدأ اللعب 🎮") + "</button></div></div></section>";
  }
  function ring(v) { return '<div class="ring" id="ring" style="--p:' + (R.S.total ? Math.max(0, Math.min(1, (R.S.ends - Date.now()) / R.S.total)) : 0).toFixed(3) + '"><b>' + U.clock(R.S.ends - Date.now()) + "</b></div>"; }
  function seats(v) { return '<div class="mf-seats">' + v.players.map(function (p) { return '<div class="mf-seat' + (p.alive ? "" : " dead") + '"><i>' + p.av + "</i><b>" + esc(p.name) + (p.mayor ? " 📜" : "") + "</b>" + (p.role ? U.roleTag(p.role) : p.alive ? "" : '<span class="mf-role">طلع</span>') + (p.ev ? '<button class="btn sm" data-ev="' + p.id + '">' + (armed === p.id ? "متأكد؟" : "منقطع، أخرجه") + "</button>" : "") + "</div>"; }).join("") + "</div>"; }
  function stage(i, h, p, more) { return '<section class="stage mf-stage"><div class="mf-si">' + i + "</div><h2 class=\"mf-h\">" + h + "</h2>" + (p ? '<p class="mf-p">' + p + "</p>" : "") + (more || "") + "</section>"; }
  function vOver(v) {
    var w = U.winText(v);
    return '<section class="mf-over"><div class="mf-ot"><span>' + w.i + "</span><div><h2>" + w.h + "</h2><p>" + w.p + '</p></div></div><div class="mf-oc"><div class="mf-box"><h3>الأدوار</h3>' + U.roles(v) + '</div><div class="mf-box"><h3>وش صار؟</h3>' + U.story(v) + "</div></div>" + U.titles(v) + '<div class="row"><button class="btn" data-a="lobby">غرفة الانتظار</button><button class="btn go big" data-a="again" data-nav-first data-remote-safe>جولة ثانية 🔁</button></div></section>';
  }
  function screen(v) {
    var t, vote = '<p class="mf-p">صوّت ' + v.voted + " من " + v.voters + (v.need ? " · عتبة الإخراج: مشاركة " + v.need + " على الأقل" : "") + "</p>";
    switch (v.phase) {
      case "LOBBY": return vLobby(v);
      case "ROLE_REVEAL": return stage("🎴", "وصلت الأدوار على جوالاتكم", "غطّوا الشاشة، واضغطوا مطوّل تشوفون دوركم", ring(v));
      case "NIGHT": return stage(U.LANTERN, "نامت الديرة", v.quiet ? "ليلة هادية. اختاروا من جوالاتكم" : "كلكم اختاروا من جوالاتكم", ring(v));
      case "DAWN": t = U.dawnText(v); return stage(t.i, t.h, t.p, ring(v) + seats(v));
      case "DISCUSSION": return '<section class="stage mf-stage"><div class="mf-tk">' + ring(v) + '<h2 class="mf-h">مين تشكّون فيه؟</h2></div>' + U.talkCard(v) + (v.ready && v.ready.n ? '<p class="note">🗳️ جاهز للتصويت: ' + v.ready.n + " من " + v.ready.of + " — إذا الكل جاهز نبدأ التصويت</p>" : "") + seats(v) + "</section>";
      case "VOTING": return '<section class="stage mf-stage"><div class="mf-tk">' + ring(v) + '<div><h2 class="mf-h">صوّتوا من جوالاتكم</h2>' + vote + "</div></div>" + seats(v) + "</section>";
      case "RUNOFF": return '<section class="stage mf-stage"><div class="mf-tk">' + ring(v) + '<div><h2 class="mf-h">تعادل! صوّتوا بين ' + v.cands.map(function (id) { return esc(U.name(v, id)); }).join(" و") + "</h2>" + vote + "</div></div>" + U.ballot(v, v.ballot) + "</section>";
      case "VOTE_RESULT": t = U.voteHead(v); return '<section class="stage mf-stage"><div class="mf-tk">' + ring(v) + '<div><h2 class="mf-h">' + t.i + " " + t.h + '</h2><p class="mf-p">' + t.p + "</p></div></div>" + U.ballot(v, v.ballot) + "</section>";
      case "GAME_OVER": return vOver(v);
    }
    return "";
  }
  function foot(v) {
    if (v.phase === "LOBBY" || v.phase === "GAME_OVER") return "";
    return '<footer class="hostbar">' + (v.phase === "DISCUSSION" ? '<button class="btn sm" data-a="extend">+ دقيقة</button><button class="btn sm go" data-a="endtalk" data-nav-first>خلّصنا، نصوّت</button>' : "") + '<button class="btn sm" data-a="abort">' + (armed === "abort" ? "متأكد؟ ننهي اللعبة" : "✕ إنهاء") + "</button></footer>";
  }
  function render() {
    var v = room && !atHome && !R.S.paused ? room.pub() : null; document.body.classList.toggle("mf-night", !!v && v.phase === "NIGHT"); document.body.setAttribute("data-ph", v ? v.phase : "home");
    window.MAJLIS_PAINT($("#app"), v ? bar(v) + '<div class="screen">' + (v.waiting ? '<p class="mf-waitbanner" role="status">⏸ ننتظر رجوع اللاعبين — الوقت واقف لين يرجع واحد على الأقل من الأحياء</p>' : "") + screen(v) + "</div>" + foot(v) : vHome(), v ? v.phase + ":" + sheet : "home:" + sheet);
    tickRing(); if (window.MAJLIS) MAJLIS.refit();
  }
  function tickRing() { var r = $("#ring"); if (!r || !R) return; var l = Math.max(0, R.S.ends - Date.now()); r.style.setProperty("--p", R.S.total ? Math.min(1, l / R.S.total).toFixed(3) : 0); r.querySelector("b").textContent = U.clock(l); }
  setInterval(tickRing, 250);
  function arm(k, fn) { if (armed === k) { armed = ""; fn(); } else { armed = k; setTimeout(function () { if (armed === k) { armed = ""; render(); } }, 4000); } render(); }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return; var d = b.dataset;
    if (d.preset) { if (room) room.act({ a: "preset", id: d.preset }); else { E.act(draft, "@tv", { a: "preset", id: d.preset }, Date.now()); RM.keepSet(draft); render(); } return; }
    if (d.set) { if (room) room.act(U.setMsg(b)); else { E.act(draft, "@tv", U.setMsg(b), Date.now()); RM.keepSet(draft); render(); } return; }
    if (d.kick) { room.act({ a: "kick", id: d.kick }); return; }
    if (d.ev) { arm(d.ev, function () { room.act({ a: "evict", id: d.ev }); }); return; }
    switch (d.a) {
      case "tv": case "phone": if (room) arm(d.a, function () { create(d.a); }); else create(d.a); break;
      case "tohome": toHome(); break;
      case "resume": if (room) { goOn(); break; } location.href = location.pathname + "?room=" + RM.load().code + "&host=1" + U.keep(); break;
      case "set": if (playing()) { U.toast("الإعدادات تتغير إذا خلصت اللعبة"); break; } sheet = "set"; render(); var c = $(".mf-sheet .chip"); if (c) c.focus(); break;
      case "close": sheet = ""; render(); break;
      case "mute": U.setMute(!U.muted()); render(); break;
      case "newroom": arm("newroom", leave); break;
      case "abort": arm("abort", function () { room.act({ a: "abort" }); }); break;
      case "start": case "again": case "lobby": case "extend": room.act({ a: d.a }); break;
      case "endtalk": room.act({ a: "endtalk", pn: R.S.pn }); break;
    }
  });
  document.addEventListener("submit", function (e) {
    if (e.target.id !== "cf") return; e.preventDefault(); var c = $("#cc").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    var fp = ($("#cfp") ? $("#cfp").value : "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 4) { cerr = "الرمز 4 خانات"; render(); return; }
    if (fp.length !== 10) { cerr = "اكتب سرّ الدخول (١٠ خانات) الظاهر على الشاشة — بدونه ما أحد يدخل الغرفة"; render(); return; }
    location.href = location.pathname + "?room=" + c + U.keep() + "#i=" + fp;
  });
  window.MAFIA_TV = { room: null };
  render();
  var old = N.ok && RM.load(); if (old && old.mode === "tv" && Date.now() - old.at < 6 * 36e5) { atHome = !!old.S.paused; open(RM.resume(old)); } // تحديث الصفحة: نرجع لنفس الغرفة
})();
