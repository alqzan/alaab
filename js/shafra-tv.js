/* «شفرة ألعاب» — الصفحة الأولى وشاشة العرض. الشاشة ما يوصلها المفتاح أبداً، حتى وهي المضيف: يولد ويبقى بجوالات الكباتن. */
(function () {
  "use strict";
  var U = window.SHAFRA_UI; if (!U || U.params.has("room") && U.params.get("tv") !== "1") return;
  var E = window.SHAFRA, N = window.MAFIA_NET, RM = window.SHAFRA_ROOM, esc = U.esc, $ = function (s) { return document.querySelector(s); };
  var watch = U.params.get("tv") === "1" && U.params.has("room") ? String(U.params.get("room")).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) : "";
  var room = null, R = null, cl = null, WV = null, sheet = "", armed = "", busy = false, cerr = "", atHome = !watch, last = null, late = 0, endsAt = 0, draft = RM.fresh(), gone = "";
  var small = window.matchMedia && matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820, dev = small ? "phone" : "tv";
  document.body.classList.add("s-tv");
  function view() { return room ? room.pub() : WV; }
  function live(v) { return v && ["DEAL", "CLUE", "GUESS", "PEN", "LAST"].indexOf(v.phase) >= 0; }
  function btn(a, t, cls, dis) { return '<button type="button" class="btn ' + (cls || "") + '" data-a="' + a + '"' + (dis ? " disabled" : "") + ">" + t + "</button>"; }
  function open(rec) {
    R = rec; room = RM.make(R, { onChange: render, onErr: function (m) { U.toast(m); }, onStatus: function () {}, onWake: function (gap) { if (gap > 20000) check(); } }); window.SHAFRA_TV.room = room; atHome = false;
    if (window.ALAAB_HOST_OPS) ALAAB_HOST_OPS.mountRoom("shafra",
      function () { return room; },
      function () { if (room) room.close(true); room = null; R = null; atHome = true; render(); });
    render();
  }
  function check() { // الشاشة كانت طافية: يمكن جوال استلم الغرفة، فترجع شاشة عرض بس
    var me = { pid: N.rid(16) }, r = R; room.setHold(true); N.newKeys().then(function (k) { me.pub = k.pub; me.priv = k.priv; return RM.superseded(r.code, me, r.gen, r.keys.pub); }).then(function (g) { if (!room) return; if (!g) { room.setHold(false); return; } room.close(); RM.drop(); location.replace(location.pathname + "?room=" + r.code + "&tv=1" + U.keep()); });
  }
  function create() {
    if (busy) return; busy = true; if (room) { room.close(true); room = null; }
    RM.create(dev).then(function (rec) { busy = false; if (dev === "tv") { open(rec); return; } RM.save(rec); location.href = location.pathname + "?room=" + rec.code + "&host=1" + U.keep(); });
  }
  function toHome() { if (watch) { location.href = location.pathname + (U.keep() ? "?" + U.keep().slice(1) : ""); return; } atHome = true; sheet = ""; if (room && live(room.pub())) room.act({ a: "pause" }); render(); }

  function vHome() {
    var old = room ? R : RM.load();
    if (sheet === "set") return '<section class="s-sheet tv"><h2>الإعدادات</h2>' + U.settings({ set: room ? room.state().set : draft.set, custom: (room ? room.state() : draft).custom }) + btn("close", "تمام", "go big") + "</section>";
    return '<section class="home mj-home" data-mjhome="cn"><div class="emoji-row mj-emb" aria-hidden="true"><span class="s-emb r">◆</span><span class="s-emb x">✖</span><span class="s-emb b">●</span></div><h1 class="logo mj-title">' + U.cfg.name + "<small>كلمة وحدة من الكابتن، والباقي عليكم</small></h1>" +
      (N.ok ? MAJLIS_HOME.acts({ key: "cn", resume: old ? { a: 'data-a="resume"', t: "كمّل غرفة " + old.code } : null, start: { a: 'data-a="play"' }, more: [{ a: 'data-a="solo"', t: "📺 بدون جوالات" }, { a: 'data-a="set"', t: "⚙️ الإعدادات" }] }) : '<p class="s-err">افتحوا الموقع برابط https</p>') +
      '<div class="s-dev" role="group" aria-label="هذا الجهاز"><button type="button" class="chip" data-dev="tv" aria-pressed="' + (dev === "tv") + '">📺 هذي شاشة عرض</button><button type="button" class="chip" data-dev="phone" aria-pressed="' + (dev === "phone") + '">📱 هذا جوالي وألعب منه</button></div>' +
      '<form id="s-code"><label for="s-cc">عندك رمز غرفة؟ اكتب الرمز وسرّ الدخول الظاهر على الشاشة</label><input id="s-cc" maxlength="4" dir="ltr" autocapitalize="characters" autocomplete="off" placeholder="K7WD" aria-label="رمز الغرفة"><input id="s-cfp" maxlength="14" dir="ltr" autocapitalize="characters" autocomplete="off" placeholder="سرّ الدخول" aria-label="سرّ الدخول"><button class="btn sm" type="submit">ادخل</button><button class="btn sm" type="button" data-a="screen">اعرضها هنا</button></form>' + (cerr ? '<p class="s-err" role="alert">' + cerr + "</p>" : "") + "</section>";
  }
  function side(v, t) {
    var c = U.team(v, t, function (p) { return p.cap; })[0], g = U.team(v, t, function (p) { return !p.cap; }), man = function (p) { return '<span class="s-man' + (p.on ? "" : " off") + '"><i>' + p.av + "</i>" + esc(p.name) + "</span>"; };
    if (v.set.mode === "duo") return '<div class="s-side ' + t + '"><h3><i>' + U.TEAM[t].s + "</i>الطرف " + U.TEAM[t].n + '</h3><div class="s-slot">' + (U.team(v, t).map(man).join("") || '<span class="s-none">ينتظر لاعب</span>') + "</div></div>";
    return '<div class="s-side ' + t + '"><h3><i>' + U.TEAM[t].s + "</i>" + U.TEAM[t].n + '</h3><div class="s-slot"><small>الكابتن</small>' + (c ? man(c) : '<span class="s-none">ينتظر كابتن</span>') + '</div><div class="s-slot"><small>المخمّنون</small>' + (g.length ? g.map(man).join("") : '<span class="s-none">ينتظر مخمّنين</span>') + "</div></div>";
  }
  function vLobby(v) {
    var free = v.players.filter(function (p) { return !p.team; });
    if (sheet === "set" && room) return '<section class="s-sheet tv"><h2>الإعدادات</h2>' + U.settings(v) + btn("close", "تمام", "go big") + "</section>";
    return '<section class="s-tl"><div class="s-inv"><div class="bar-r"></div><h1>' + U.cfg.name + '</h1><div class="s-qq">' + (v.k ? U.qr(U.joinUrl(v.code, v.k, v.i)) : "") + '</div><b class="s-code" dir="ltr">' + esc(v.code) + "</b>" + (v.k ? '<p>دخول يدوي: الرمز + سرّ الدخول <b dir="ltr">' + esc(v.i || "") + "</b></p>" : "") + '<p>امسحوا الباركود واكتبوا أسماءكم</p><p>🔒 مفتاح الفريق يتنقّل بين جوالات اللاعبين مشفّراً ولا يصل خادم الغرف/الوسيط الاحتياطي، ولا يشوفان رمز الغرفة — يشوفان توقيت/حجم الرسائل ومعرّفات عشوائية وIP</p></div><div class="s-tr"><div class="s-sides">' + side(v, "r") + side(v, "b") + "</div>" + (free.length ? '<div class="s-free"><small>يختارون مكانهم من الجوال</small>' + free.map(function (p) { return '<span class="s-man"><i>' + p.av + "</i>" + esc(p.name) + "</span>"; }).join("") + "</div>" : "") + (v.players.length < 3 ? U.cards(v) : "") + (room && v.set.mode !== "duo" && v.players.length >= 2 && v.players.length < E.MIN ? '<button type="button" class="btn" data-set="mode" data-v="duo">🤝 أنتم ' + (v.players.length === 2 ? "اثنين" : "ثلاثة") + "؟ العبوا الثنائي سوا</button>" : "") +
      (room ? '<div class="s-row">' + btn("shuffle", "🎲 وزّعونا عشوائي", "", v.players.length < 2) + btn("set", "⚙️ الإعدادات") + (v.score.r + v.score.b ? U.score(v) : "") + '</div><button type="button" class="btn go huge" data-a="start"' + (v.why ? " disabled" : " data-nav-first") + ">" + (v.why ? esc(v.why) : "ابدأوا") + "</button>" : "") + "</div></section>";
  }
  function lst(v, t) { if (v.set.mode === "duo") return '<div class="s-crew ' + t + (v.phase !== "LAST" && v.turn === t ? " on" : "") + '"><small class="s-role">' + U.TEAM[t].s + " " + (v.phase === "LAST" ? "يخمّن" : v.turn === t ? "يلمّح" : "يخمّن") + (v.fin[t] ? " · كملت كلماته" : "") + '</small><div class="s-ppl">' + U.team(v, t).map(function (p) { return "<span" + (p.on ? "" : ' class="off"') + ">" + p.av + " " + esc(p.name) + "</span>"; }).join("") + "</div></div>"; return '<div class="s-crew ' + t + (v.turn === t ? " on" : "") + '"><b class="s-big"><i>' + U.TEAM[t].s + "</i>" + v.rem[t] + "</b><small>" + (v.rem[t] === 1 ? "كلمة باقية" : "كلمات باقية") + '</small><div class="s-ppl">' + U.team(v, t).map(function (p) { return "<span" + (p.on ? "" : ' class="off"') + ">" + p.av + " " + esc(p.name) + (p.cap ? " 🧭" : "") + "</span>"; }).join("") + "</div></div>"; }
  function vGame(v) {
    var d = v.disp, e = v.log.slice(-4).reverse();
    return '<section class="s-tg"><header class="s-th ' + v.turn + '"><div class="bar-r"></div><h2 role="status">' + esc(v.set.mode !== "duo" && v.phase === "GUESS" && !v.pend && !d && !v.stall && !v.paused ? "دور " + U.TEAM[v.turn].n + " يخمّن" : U.turnText(v)) + "</h2>" + (v.clue ? U.clueBox(v) : "") + (v.total ? '<b class="s-time" id="s-time">' + U.clock(endsAt - Date.now()) + "</b>" : "") + '</header><div class="s-tm"><div class="s-bw">' + U.board(v, { size: 3 }) + '</div><aside>' + (v.set.mode === "duo" ? U.duoBar(v) : "") + lst(v, "r") + lst(v, "b") + '<div class="s-last"><small>آخر التلميحات</small>' + (e.length ? U.log({ log: e, words: v.words }) : '<p class="s-dim">للحين ما بدأت</p>') + "</div></aside></div>" +
      (room ? '<footer class="s-tf">' + (d && d.st === "host" ? "<span>التلميح «" + esc(v.clue.w) + '» مخالف؟</span><button type="button" class="btn bad" data-bad="1">مخالف</button><button type="button" class="btn go" data-bad="0" data-nav-first>سليم</button>' : btn(v.paused ? "resume" : "pause", v.paused ? "▶ كمّل" : "⏸ وقّف") + btn("mute", U.muted() ? "🔇 الصوت" : "🔊 الصوت") + btn("abort", armed === "abort" ? "متأكدين؟ تنتهي الجولة" : "إنهاء الجولة")) + '<span class="s-rc">الغرفة <b dir="ltr">' + esc(v.code) + "</b></span></footer>" : "") + "</section>";
  }
  function vOver(v) {
    var w = U.winText(v);
    return '<section class="s-tg over"><header class="s-win ' + v.win.team + '"><div class="bar-r"></div><h2>' + U.winIcon(v) + " " + w.h + "</h2><p>" + w.p + (w.best ? " · " + w.best : "") + "</p>" + U.score(v) + '</header><div class="s-tm"><div class="s-bw">' + U.board(v, { size: 3 }) + '</div><aside><div class="s-last"><small>كل التلميحات</small>' + U.log(v) + "</div></aside></div>" + (room ? '<footer class="s-tf"><button type="button" class="btn go big" data-a="again" data-nav-first data-remote-safe>جولة ثانية</button></footer>' : "") + "</section>";
  }
  function render() {
    var v = atHome ? null : view(), h, key;
    if (v) { if (last && last !== v) { U.sounds(last, v); if (room && last.phase !== "OVER") U.honor(v); if (v.phase === "OVER" && last.phase !== "OVER" && last.phase !== "LOBBY") { late = Date.now() + (v.win.why === "black" ? 2600 : 1400); setTimeout(render, late - Date.now() + 20); } } last = v; endsAt = Date.now() + (v.rest || 0); }
    if (gone) h = '<section class="s-msg"><div>🚪</div><h2>' + gone + "</h2>" + btn("tohome", "الصفحة الأولى", "go") + "</section>";
    else if (atHome) h = vHome(); else if (!v) h = '<section class="s-msg"><div>🔑</div><h2>ندخل الغرفة ' + esc(watch) + "…</h2></section>"; else h = v.phase === "LOBBY" ? vLobby(v) : v.phase === "OVER" && Date.now() >= late ? vOver(v) : vGame(v);
    key = atHome ? "home" + sheet : v ? (v.phase === "LOBBY" ? "L" + sheet : v.phase === "OVER" && Date.now() >= late ? "O" : "G" + v.round) : "w"; document.body.setAttribute("data-ph", v ? v.phase : "home");
    window.MAJLIS_PAINT($("#app"), h, key); U.fit(); if (window.MAJLIS) MAJLIS.refit();
  }
  setInterval(function () { var t = $("#s-time"), v = last; if (!t || !v || v.hold) return; t.textContent = U.clock(endsAt - Date.now()); t.classList.toggle("hot", endsAt - Date.now() < 11000); }, 250);
  function arm(k, fn) { if (armed === k) { armed = ""; fn(); } else { armed = k; setTimeout(function () { if (armed === k) { armed = ""; render(); } }, 4000); } render(); }
  function enter(tv) { var c = $("#s-cc").value.toUpperCase().replace(/[^A-Z0-9]/g, ""), fp = ($("#s-cfp") ? $("#s-cfp").value : "").toUpperCase().replace(/[^A-Z0-9]/g, ""); if (c.length !== 4) { cerr = "الرمز 4 خانات"; render(); return; } if (fp.length !== 10) { cerr = "اكتب سرّ الدخول (١٠ خانات) الظاهر على الشاشة — بدونه ما أحد يدخل الغرفة"; render(); return; } location.href = location.pathname + "?room=" + c + (tv ? "&tv=1" : "") + U.keep() + "#i=" + fp; }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b) return; var d = b.dataset;
    if (d.set) { if (room) room.act(U.setMsg(b)); else { E.act(draft, "@tv", U.setMsg(b), Date.now()); RM.keepSet(draft); render(); } return; }
    if (d.dev) { dev = d.dev; render(); return; } if (d.bad && room) { room.act({ a: "verdict", bad: d.bad === "1" }); return; }
    switch (d.a) {
      case "play": if (room || RM.load()) { U.toast(armed === "play" ? "نفتح غرفة جديدة" : "غرفتكم الحالية تنقفل. اضغط مرة ثانية"); arm("play", create); } else create(); break;
      case "resume": if (room) { atHome = false; if (room.state().paused) room.act({ a: "resume" }); render(); } else { var o = RM.load(); if (o.mode === "phone") location.href = location.pathname + "?room=" + o.code + "&host=1" + U.keep(); else { open(RM.resume(o)); if (o.S.paused) room.act({ a: "resume" }); } } break;
      case "pause": case "shuffle": case "start": case "again": room.act({ a: d.a }); break; case "abort": arm("abort", function () { room.act({ a: "abort" }); }); break;
      case "solo": location.href = location.pathname + "?cn=solo"; break;
      case "set": sheet = "set"; render(); break; case "close": sheet = ""; render(); break; case "mute": U.setMute(!U.muted()); render(); break; case "tohome": case "home": toHome(); break; case "screen": enter(true); break;
    }
  });
  document.addEventListener("submit", function (e) { if (e.target.id === "s-code") { e.preventDefault(); enter(false); } });
  window.SHAFRA_TV = { room: null, view: view };
  render(); U.wake();
  if (watch) { if (N.ok) N.newKeys().then(function (k) { var winv = (location.hash.match(/[#&]i=([A-Z0-9]{10})/) || [])[1] || "", whs = 0; cl = RM.client(watch, { pid: N.rid(16), priv: k.priv, pub: k.pub }, ((location.hash.match(/[#&]k=([A-Za-z0-9]{12})/) || [])[1] || ""), { inv: winv, hello: { t: "watch", inv: winv }, onStatus: function () {}, onMsg: function (m) { if (m.hs != null) { if (!Number.isSafeInteger(m.hs) || m.hs <= whs) return; whs = m.hs; } if (m.t === "state") { if (WV && m.seq < WV.seq) return; if (m.i && winv && m.i !== winv) { location.hash = "#i=" + m.i; location.reload(); return; } WV = m; render(); } else if (m.t === "closed") { gone = "انقفلت الغرفة"; render(); } else if (m.t === "badinv") { gone = "رابط الدعوة منتهي أو تغيّر — امسحوا QR الحالي من الشاشة"; render(); } } }); }); }
  else { var old = N.ok && RM.load(); if (old && old.mode === "tv" && Date.now() - old.at < 6 * 36e5 && !old.S.paused) { var away = Date.now() - old.at; open(RM.resume(old)); if (away > 20000) check(); } }
})();
