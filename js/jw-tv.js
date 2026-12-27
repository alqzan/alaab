/* «جولات» — رسم شاشة التلفزيون وأزرار المقدّم ولوحة المحتوى (المحرّك في jw-host.js). */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var qs0 = new URLSearchParams(location.search);
  if (qs0.has("room") || qs0.has("join")) return;
  var C = window.JW_CORE, U = window.JW_UI, esc = U.esc, AV = U.AV, GM = C.GM;
  if (window.WshNet && window.WshNet.identityReady) window.WshNet.identityReady.then(function () { try { render(); } catch (e) {} }); // QR يحمل بصمة المضيف متى جهزت الهوية
  var $ = function (s) { return document.querySelector(s); };
  var S = function () { return C.S(); };
  var MODE = { all: "👥 الكل يجاوب من جواله", lead: "👑 الكل يقترح والقائد (يتبدل كل جولة) يعتمد", rep: "🎨 رسّام من كل فريق وفريقه يخمّن", tv: "📺 على التلفزيون بالدور — بدون جوالات" };
  var MODE1 = { all: "🙋 كل واحد يجاوب من جواله", lead: "🙋 كل واحد يرسل جوابه بنفسه", rep: "🎨 واحد يرسم بالدور والباقي يخمّنون", tv: "📺 كل واحد بدوره على التلفزيون — بدون جوالات" };
  function modeOf(g) { return (C.solo() ? MODE1 : MODE)[g.mode]; }
  function howOf(g) { return C.solo() && g.howSolo || g.how; }
  var TL = { quiz: "<i>❓</i> أسئلة", num: "<i>🎯</i> أرقام", price: "<i>🏷️</i> أسعار", snap: "<i>🔍</i> لقطات", pin: "<i>📍</i> أماكن", draw: "<i>🎨</i> رسم", hl: "<i>↕️</i> فوق وتحت" };
  var hlBad = null, modal = null, errMsg = "", cmEdit = null, cmQ = "", cmDup = null, cmErr = "";
  var G = function (name, m, f, mp, fp) { try { return window.MAJLIS_G ? MAJLIS_G.t(name, !C.solo(), m, f, mp, fp) : mp; } catch (e) { return mp; } };
  /*RESULTS-2.05-BEGIN قواعد نتائج موحّدة (مكرك/لمّة/وش الصح/سين جيم):
     صفر الكل أو لا جولة محسوبة = لا فائز ولا ميدالية؛ تعادل إيجابي = فوز مشترك أو حسم؛
     مراكز تنافسية: المتساوون نفس المركز والميدالية والتالي يتخطى (١،١،٣ / ١،٢،٢،٤)؛
     ميدالية لمركز ≤٣ وبنقاط موجبة فقط؛ فائز كسر التعادل أول والمتعادلون معه ثانٍ. */
  function resPlaces(rows, val, winKey, key) {
    return rows.map(function (x) {
      var better = 0, xw = winKey != null && key(x) === winKey;
      rows.forEach(function (y) {
        if (y === x) return;
        var yw = winKey != null && key(y) === winKey;
        if (yw && !xw) better++;
        else if (yw === xw && val(y) > val(x)) better++;
      });
      return better + 1;
    });
  }
  function resMedal(rank, val) { return val > 0 && rank <= 3 ? ["🥇", "🥈", "🥉"][rank - 1] : ""; }
  function resKind(topVal, leaders, counted) { if (!counted || !(topVal > 0)) return "none"; return leaders > 1 ? "tie" : "win"; }
  /*RESULTS-2.05-END*/


  /* ================= أجزاء مشتركة ================= */
  function ring(cls) { var s = S(), left = C.timeLeft(), t = s.timer ? s.timer.total : 1; return '<div class="ring' + (cls ? " " + cls : "") + '" id="ring" style="--p:' + (left / t).toFixed(4) + '"><b>' + Math.ceil(left / 1000) + "</b></div>"; }
  function topbar() {
    var s = S(), k = C.cur(), g = GM[k], hm = homeNow(), play = s.phase !== "lobby" && s.phase !== "final" && g && !hm;
    return '<header class="bar"><div class="bar-r"><span class="logo-s">لمّة</span>' +
      (play ? '<span class="pill jw-gp" style="--g:' + g.color + '">' + g.icon + " " + g.name + " <small>" + (s.tbRound ? "⚔️ حسم" : (s.gi + 1) + "/" + s.plan.length) + "</small></span>" : "") +
      (play && s.phase !== "intro" && !s.tbRound ? '<span class="pill">الجولة <b>' + (s.ri + 1) + "</b> من " + C.roundsOf(k) + "</span>" : "") +
      '</div><div class="bar-l">' + (hm ? "" : '<span class="pill code" title="رمز الغرفة">🔑 ' + s.code + "</span>") +
      (s.phase !== "lobby" && s.phase !== "final" && !hm ? '<button class="btn sm jw-gear" data-a="gmenu" aria-label="إعدادات اللعبة">⚙️ إعدادات</button>' : "") + (s.phase === "lobby" && C.solo() && !hm ? '<button class="btn sm jw-gear" data-a="settings" aria-label="الإعدادات">⚙️</button>' : "") +
      '<button class="btn sm" data-a="sound" aria-label="الصوت" aria-pressed="' + (s.settings.sound ? "true" : "false") + '">' + (s.settings.sound ? "🔊" : "🔇") + '</button>' + fsBtn("btn sm jw-fs") + '</div></header>';
  }
  function hostbar() {
    var s = S(); if (s.phase === "lobby" || s.phase === "final" || homeNow()) return "";
    /* (1.53) تحت: الإيقاف والتالي بس — باقي أدوات المقدّم (النقاط، إعادة الجولة، إنهاء، الباركود، الفرق) بزر ⚙️ فوق يسار */
    return '<footer class="hostbar">' + vpDock() + (C.netOpen() ? "" : '<button class="btn sm go" data-a="openroom">📱 افتحوا غرفة الجوالات</button>') + '<button class="btn sm" data-a="pause">' + (s.paused ? "▶ استئناف" : "⏸ إيقاف") + '</button><button class="btn sm" data-a="skip">⏭ التالي</button></footer>';
  }
  function statusText() {
    var t = { online: "🟢 الغرفة جاهزة", connecting: "🟡 جاري تجهيز الغرفة… (تأكد أن التلفزيون متصل بالإنترنت)", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال…", offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، جاري المحاولة", taken: "🟡 الرمز مستخدم، جاري المحاولة…", local: "🟢 وضع النوافذ المحلية", unsupported: "🔴 المتصفح لا يدعم الاتصال", error: "🔴 تعذّر تجهيز الغرفة", closed: "⚪ الغرفة مغلقة — افتحوها متى ما بغيتوا الجوالات تدخل" }[C.netStatus()] || "";
    return t ? (C.netOpen() ? t + " · " + window.WshNet.encLabel(S().roomKey, undefined, true) : t) + (C.rejectNote() ? " " + C.rejectNote() : "") : "";
  }
  function joinUrl() {
    var s = S(), base = window.WshNet.validJoinBase(s.settings.joinBase) || (location.origin + location.pathname), local = qs0.get("local");
    return window.WshNet.invite(base + "?room=" + s.code + (local ? "&local=1" : ""), s.roomKey);
  }
  function qrSvg(text) { return AU.qrSvg(text, 6, 24); }
  function avatar(p, extra) { return '<span class="av' + (p.online ? "" : " off") + (extra || "") + '" style="--c:' + C.tInfo(p.team).color + '"><i>' + AV(p.av) + "</i><b>" + esc(p.name) + "</b></span>"; }
  /* شريط حالة الفرق وقت اللعب (بدون كشف الأجوبة) */
  function strip() {
    var s = S(), k = C.cur(), g = GM[k];
    return '<div class="jw-ts">' + C.liveTeams().map(function (i) {
      var t = C.tInfo(i), st = "", lead = C.player(s.teams[i].lead);
      if (g.mode === "lead") { var a = s.ans && s.ans["t" + i], sg = (s.sug && s.sug["t" + i] || []).length; st = a ? "✅ اعتمدوا" + (k === "snap" ? " (" + [100, 70, 40][a.stage || 0] + ")" : "")
        : (C.teamLockLeft(i) > 0 ? "① اقتراحات" : "② الاعتماد عند القائد") + (sg ? " · 💡" + sg : ""); }
      else if (k === "draw") { var dp = C.player(s.drawers && s.drawers[i]); st = C.solo() ? (dp && dp.team === i ? "✏️ يرسم" : s.got && s.got[(C.members(i)[0] || {}).id] != null ? "✅ عرفها" : "🤔 يخمّن") : "✏️ " + esc(dp ? dp.name : "—") + (s.solved && s.solved[i] ? " ✅" : ""); }
      else if (k === "year") { st = s.ans && s.ans["y" + i] ? "✅ اعتمدوا" : "🤔 يتشاورون"; }
      else { var ms = C.members(i), done = ms.filter(function (p) { return k === "quick" || k === "desc" ? s.qa[s.stage] && s.qa[s.stage][p.id] : s.ans && s.ans[p.id] && !(k === "fd1" && !s.ans[p.id].done); }).length; st = C.solo() ? (done ? "✅ جاوب" : "🤔") : "✍️ " + done + "/" + ms.length; }
      return '<span class="jw-tchip' + (/✅/.test(st) ? " ok" : "") + '" style="--c:' + t.color + '"><b>' + TI(t) + " " + esc(t.name) + "</b><small>" + ((g.mode === "lead" || k === "year") && lead && !C.solo() ? "👑 " + esc(lead.name) + " · " : "") + st + "</small></span>";
    }).join("") + "</div>";
  }
  function sceneHtml(sc, cls) {
    if (!sc || !sc.it) return "";
    return '<div class="jw-scene bg-' + esc(sc.bg) + (cls ? " " + cls : "") + '" role="img" aria-label="صورة المشهد">' + sc.it.map(function (x) { return '<span style="--x:' + x[1] + ";--y:" + x[2] + ";--s:" + x[3] + '">' + x[0] + "</span>"; }).join("") + "</div>";
  }
  /* (1.13) الرسمة على التلفزيون: تحتها آخر تخمينات غلط (🔥 قريب — بالفرق بس، عشان ما تفيد الباقين بوضع «كل واحد لحاله») */
  function board(i, opt) {
    var s = S(), t = C.tInfo(i), d = s.draw[i] || {}, p = C.player(s.drawers && s.drawers[i]), sv = s.solved && s.solved[i], so = C.solo(), w = s.item && s.item.boards && s.item.boards[i];
    var cap = so ? "✏️ " + esc(p ? p.name : "—") + " يرسم" : TI(t) + " " + esc(t.name) + " · ✏️ " + esc(p ? p.name : "—");
    if (opt.rev && w) cap = (so ? "✏️ " + esc(p ? p.name : "—") + " · " : TI(t) + " " + esc(t.name) + " · ") + "<b>" + esc(w.w) + "</b> " + esc(w.e || "");
    var st = sv ? '<i class="jw-sv">✅ ' + esc((C.player(sv.by) || {}).name || "") + " · " + (Math.round(sv.ms / 100) / 10) + " ث</i>" : !so && s.open && s.open[i] && !opt.rev ? '<i class="jw-sv op">🔓 مفتوحة للفرق الثانية</i>' : "";
    var gl = !opt.rev && !sv ? (s.gl && s.gl[i] || []).slice(-3).map(function (g) { return "<u" + (g.hot && !so ? ' class="hot"' : "") + ">" + esc(g.v) + (g.hot && !so ? " 🔥" : "") + "</u>"; }).join("") : "";
    return '<figure class="jw-bd' + (sv ? " solved" : "") + (opt.big ? " big" : "") + '" style="--c:' + t.color + '"><figcaption>' + cap + "</figcaption>" + U.strokesSvg(d.s) + st + (gl ? '<p class="jw-gl">' + gl + "</p>" : "") + "</figure>";
  }
  function photoSrc(it) { if (it.k === "img") return it.e; var ph = window.KH_PHOTOS && KH_PHOTOS[it.e]; return ph ? ph.src : ""; }
  function snapHtml(it, stage, rev) {
    var cls = "jw-snap k-" + esc(it.k) + (rev ? " rev" : " s" + stage), sty = "--fx:" + (it.fx || 50) + "%;--fy:" + (it.fy || 50) + "%";
    if (it.k === "sound") return '<div class="' + cls + '"><span class="jw-spk" aria-hidden="true">🔊</span>' + (rev ? '<b class="jw-sa">' + esc(it.a) + "</b>" : "") + '<button class="btn sm" data-a="replay">🔁 اسمعوه مرة ثانية</button><small>صوت مركّب بالجهاز (مو تسجيل)</small></div>';
    if (it.k === "photo" || it.k === "img") { var src = photoSrc(it); return '<div class="' + cls + '" style="' + sty + ";background-image:url('" + esc(src) + "')\" role=\"img\" aria-label=\"لقطة\"></div>"; }
    return '<div class="' + cls + '" style="' + sty + '" role="img" aria-label="لقطة"><span class="jw-se">' + esc(it.e) + "</span></div>";
  }
  function credit(it) { if (it.k !== "photo") return ""; var ph = window.KH_PHOTOS && KH_PHOTOS[it.e]; return ph ? '<p class="jw-credit">📷 ' + esc(ph.author || "") + " · " + esc(ph.license || "") + ' · <a href="credits.html">كل مصادر الصور</a></p>' : ""; }
  /* خط الأرقام: الصح ★ وتقديرات الفرق — لوغاريتمي لو الفرق كبير */
  function numLine(actual, guesses, fmt) {
    var vals = guesses.map(function (g) { return g.v; }).concat([actual]).filter(function (v) { return isFinite(v); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), lg = lo > 0 && hi / lo > 6;
    var f = function (v) { return lg ? Math.log(v) : v; }, a = f(lo), b = f(hi); if (a === b) { a -= 1; b += 1; }
    var pad = (b - a) * 0.08; a -= pad; b += pad;
    var x = function (v) { return ((f(v) - a) / (b - a) * 100).toFixed(2); };
    return '<div class="jw-line" dir="ltr"><span class="jw-track"></span>' +
      '<span class="jw-mk truth" style="--x:' + x(actual) + '%"><i>★</i><b>' + esc(fmt(actual)) + "</b></span>" +
      guesses.map(function (g, i) { return '<span class="jw-mk ' + (i % 2 ? "dn" : "up") + '" style="--x:' + x(g.v) + "%;--c:" + g.c + '"><i>' + g.ic + "</i><b>" + esc(fmt(g.v)) + "</b></span>"; }).join("") + "</div>";
  }
  function roundPts() {
    var s = S(); if (!s.res) return "";
    return '<div class="jw-rp">' + (s.res.k === "year" ? s.yr.turns : C.liveTeams()).map(function (i) { var t = ent(i), r = s.res.t[i] || { pts: 0 }; return '<span class="jw-rpt' + (r.best || r.top ? " best" : "") + '" style="--c:' + t.color + '"><b>' + TI(t) + " " + esc(t.name) + "</b><em>" + (r.pts > 0 ? "+" : "") + r.pts + "</em></span>"; }).join("") + "</div>";
  }

  /* ---------- «وش سنة الصورة؟» (1.14) ---------- */
  function TI(t) { return t && t.av && t.av.charAt(0) === "@" ? U.AV(t.av) : t ? t.icon : ""; } // (1.44) ملصق اللاعب بدل الإيموجي
  function ent(e) { return e === "g" ? { i: "g", name: "كلنا", icon: "👪", color: "#b45309", score: S().grp ? S().grp.score : 0 } : C.tInfo(+e); }
  function yrImg(r, cls) { return '<img class="jw-yimg' + (cls ? " " + cls : "") + '" data-id="' + esc(r.id) + '" src="' + esc(r.img) + '" alt="' + (cls === "rev" ? esc(r.alt || r.t) : "الصورة المطلوب تخمين سنتها") + '" decoding="async">'; }
  function yrTimerTxt() { var st = S().settings; return st.yrTimer === "none" ? "بدون وقت" : st.yrTimer === "match" ? st.yrMin + " دقايق للمباراة كلها" : st.yrSec + " ثانية لكل صورة"; }
  function vYrPlay() {
    var s = S(), y = s.yr, r = C.yrItem(); if (!r || !y) return '<section class="stage"><p class="kicker">…</p></section>';
    var e = C.yrTurnKey(), t = e != null ? ent(e) : null, v = y.val, grp = !!s.grp;
    var chips = y.turns.map(function (k) { var x = ent(k), done = !!s.ans["y" + k], tvE = C.yrTvEnt(k); return '<span class="jw-tchip' + (done ? " ok" : "") + (k === e ? " now" : "") + '" style="--c:' + x.color + '"><b>' + TI(x) + " " + esc(x.name) + "</b><small>" + (done ? "✅ أكّد" : k === e ? "🎯 دوره على التلفزيون" : (y.skip && y.skip[k] && !done) ? "⌛ خلص وقته" : tvE ? "📺 بعدين على التلفزيون" : "📱 يختار بجواله") + "</small></span>"; }).join("");
    return '<section class="stage jw-play jw-yr"><figure class="jw-yph">' + yrImg(r) + "</figure>" +
      '<div class="jw-ypn"><p class="kicker">🗓️ في أي سنة التُقطت هذه الصورة؟</p>' +
        (s.timer ? '<div class="jw-yrt">' + ring("sm") + "<small>" + (s.settings.yrTimer === "match" && !s.tbRound ? "⏱ وقت المباراة" : t && !grp ? "⏱ وقت دور " + esc(t.name) : "⏱ وقت الصورة") + "</small></div>" : "") +
        (t ? '<p class="jw-yturn" style="--c:' + t.color + '">' + (grp ? "👪 اتفقوا على سنة وحدة" : "📺 على التلفزيون: <b>" + TI(t) + " " + esc(t.name) + "</b>") + "</p>" : "") +
        (!t ? '<p class="jw-yturn jw-yall">📱 كل واحد يختار السنة من جواله الحين — بدون ما يشوف الثاني</p>' : "") +
        (t ? (
        '<div class="jw-yv" dir="ltr"><button class="btn sm" data-a="yr-step" data-v="-10" aria-label="ناقص عشر سنين">−10</button><button class="btn sm" data-a="yr-step" data-v="-1" aria-label="ناقص سنة">−1</button>' +
          '<input id="jw-ynum" type="number" inputmode="numeric" min="' + y.lo + '" max="' + y.hi + '" step="1" value="' + v + '" aria-label="السنة">' +
          '<button class="btn sm" data-a="yr-step" data-v="1" aria-label="زائد سنة">+1</button><button class="btn sm" data-a="yr-step" data-v="10" aria-label="زائد عشر سنين">+10</button></div>' +
        '<input id="jw-yrng" class="jw-yrng" type="range" dir="ltr" min="' + y.lo + '" max="' + y.hi + '" step="1" value="' + v + '" aria-label="اختيار السنة" data-nav-first>' +
        '<p class="jw-ylim" dir="ltr"><span>' + y.lo + "</span><span>" + y.hi + "</span></p>" +
        ((s.item && s.item.opts && s.item.opts.length) ? '<div class="jw-yopts" dir="ltr" role="group" aria-label="خيارات سنوات قريبة"><span class="jw-yopts-t">خيارات قريبة:</span>' + s.item.opts.map(function (o) { return '<button class="btn sm jw-yopt' + (o === v ? " on" : "") + '" data-a="yr-opt" data-v="' + o + '" aria-pressed="' + (o === v) + '">' + o + "</button>"; }).join("") + "</div>" : "") +
        '<p class="jw-yerr" id="jw-yerr" role="alert"></p>' +
        '<button class="btn go big" id="jw-yok" data-a="yr-ok">✔ تأكيد الإجابة</button>'
        ) : "") +
        (grp ? "" : '<div class="jw-ts">' + chips + "</div>") + "</div></section>";
  }
  /* (1.27) الجواب الصح + إجابات الفرق بوضوح: لوحة خضرا كبيرة للصح، وتحتها كل فريق (إجابته كبيرة، وكم بعد عن الصح، والنقاط) مرتّبين بالأقرب */
  function ansBlock(label, actualTxt, unit, rows, kind) {
    var ok = rows.filter(function (r) { return r.v != null; }).sort(function (a, b) { return Math.abs(a.diff) - Math.abs(b.diff); }), no = rows.filter(function (r) { return r.v == null; });
    var li = ok.concat(no).map(function (r) {
      var gap = r.v == null ? '<span class="gd none">ما أرسلوا</span>' : r.diff === 0 ? '<span class="gd exact">🎯 بالضبط!</span>' : '<span class="gd ' + (r.diff < 0 ? "lo" : "hi") + '">' + (r.diff < 0 ? (kind === "year" ? "⬅️ أقدم بـ " : "▼ أقل بـ ") : (kind === "year" ? "أحدث بـ " : "▲ أعلى بـ ")) + esc(r.gap) + (kind === "year" ? "" : "") + (r.diff > 0 && kind === "year" ? " ➡️" : "") + "</span>";
      return '<li class="' + (r.best ? "best" : "") + (r.v == null ? " none" : "") + '" style="--c:' + r.c + '"><span class="who">' + r.ic + " " + esc(r.n) + '</span><span class="gv" dir="ltr">' + (r.v != null ? esc(r.vt) : "—") + (r.v != null && unit ? "<small>" + esc(unit) + "</small>" : "") + "</span>" + gap + '<b class="gp">+' + (r.pts || 0) + "</b></li>";
    }).join("");
    return '<div class="jw-key"><small>✅ ' + esc(label) + '</small><b dir="ltr">' + esc(actualTxt) + "</b>" + (unit ? "<em>" + esc(unit) + "</em>" : "") + '</div><p class="jw-trh">إجابات ' + (C.solo() ? "اللاعبين" : "الفرق") + '</p><ol class="jw-tr">' + li + "</ol>";
  }
  /* (1.31) كشف السعر/الرقم: بطاقة الجواب الصحيح + بطاقة لكل فريق (التخمين الكبير، الفرق، قرب ٠–١٠٠، النقاط) */
  function numCards(label, actualTxt, unit, rows, kind, panel, max) {
    max = max || 100;
    var ok = rows.filter(function (r) { return r.v != null; }).sort(function (a, b) { return Math.abs(a.diff) - Math.abs(b.diff); }), no = rows.filter(function (r) { return r.v == null; }), all = ok.concat(no);
    var cards = all.map(function (r) {
      var pts = r.pts || 0, w = Math.max(0, Math.min(100, Math.round(pts / max * 100)));
      var gap = r.v == null ? '<div class="nc-gap none">ما أرسلوا</div>' : r.diff === 0 ? '<div class="nc-gap exact">🎯 بالضبط!</div>' : '<div class="nc-gap ' + (r.diff < 0 ? "lo" : "hi") + '">' + (kind === "year" ? (r.diff < 0 ? "⬅️ أقدم بـ " + esc(r.gap) : "أحدث بـ " + esc(r.gap) + " ➡️") : (r.diff < 0 ? "🔻 أقل بـ " : "🔺 أعلى بـ ") + esc(r.gap)) + "</div>";
      return '<li class="nc' + (r.best && (r.pts == null || r.pts > 0) ? " win" : "") + (r.v == null ? " none" : "") + '" style="--c:' + r.c + ";--w:" + w + '%"><span class="nc-band"></span>' + (r.best && (r.pts == null || r.pts > 0) ? '<i class="nc-crown" aria-hidden="true">👑</i>' : "") +
        '<div class="nc-who">' + r.ic + " " + esc(r.n) + "" + "</div>" +
        '<div class="nc-val" dir="ltr">' + (r.v != null ? esc(r.vt) : "—") + (r.v != null && unit ? "<small>" + esc(unit) + "</small>" : "") + "</div>" + gap +
        '<div class="nc-meter" role="img" aria-label="القرب ' + pts + ' من ' + max + '"><b></b></div><div class="nc-foot"><span>القرب ' + pts + ' من ' + max + '</span><span class="nc-pts' + (pts ? "" : " z") + '" dir="ltr">+' + pts + "</span></div></li>";
    }).join("");
    return '<div class="jw-tag"><small>✅ ' + esc(label) + '</small><b dir="ltr">' + esc(actualTxt) + "</b>" + (unit ? "<em>" + esc(unit) + "</em>" : "") + '</div><ol class="jw-nc' + (all.length > (panel ? 2 : 3) ? " dense" : "") + (panel ? " pnl" : "") + '" style="--n:' + Math.min(all.length, 6) + '">' + cards + "</ol>";
  }
  function vYrReveal() {
    var s = S(), R = s.res || { t: {} }, r = C.yrRec(s.item && s.item.id) || {}, E = s.yr ? s.yr.turns : [];
    var guesses = E.filter(function (e) { return R.t[e] && R.t[e].v != null; }).map(function (e) { var t = ent(e); return { v: R.t[e].v, c: t.color, ic: TI(t) }; });
    var rows = numCards("السنة الصحيحة", String(r.y), "", E.map(function (e) { var t = ent(e), x = R.t[e] || {}; return { v: x.v, vt: String(x.v), diff: x.v != null ? x.v - r.y : 0, gap: Math.abs(x.d || 0) + " " + (Math.abs(x.d) === 1 ? "سنة" : Math.abs(x.d) === 2 ? "سنتين" : Math.abs(x.d) <= 10 ? "سنين" : "سنة"), best: x.best, pts: x.pts, c: t.color, ic: TI(t), n: t.name }; }), "year", true, Math.max(1, Math.round(1000 * C.yrF())));
    return '<section class="stage jw-rev jw-yrv"><figure class="jw-yph">' + yrImg(r, "rev") + "</figure>" +
      '<div class="jw-ypn">' + rows +
        '<div class="jw-yinfo"><b>' + esc(r.t || "") + "</b><span>📍 " + esc(r.place || "") + "</span>" + (r.fact ? "<span>💡 " + esc(r.fact) + "</span>" : "") + (r.clue ? "<span>🔎 " + esc(r.clue) + "</span>" : "") +
        '<small class="jw-credit">📷 ' + esc(r.src || "") + " · " + esc(r.lic || "") + ' · <a href="credits.html">كل مصادر الصور</a></small></div></div></section>';
  }
  function vYrGroupEnd() {
    var s = S(), log = (s.yr && s.yr.log) || [], max = log.length * 1000 * C.yrF(), sc = s.grp ? s.grp.score : 0;
    var rows = log.map(function (l) { var r = C.yrRec(l.id) || {}, a = l.a[0] || {}; return "<tr><td>" + esc(r.t || "") + "</td><td>" + l.y + "</td><td>" + (a.v != null ? a.v : "—") + "</td><td>" + (a.d != null ? a.d : "—") + "</td><td>" + (a.pts || 0) + "</td></tr>"; }).join("");
    var exact = log.filter(function (l) { return l.a[0] && l.a[0].d === 0; }).length, avg = log.length ? Math.round(log.reduce(function (n, l) { return n + (l.a[0] && l.a[0].d != null ? l.a[0].d : 30); }, 0) / log.length) : 0;
    if (!log.length) return '<section class="stage final jw-final"><h2 class="stitle">🏁 لا نتيجة — ما انحسبت صورة</h2>' +
      '<div class="row"><button class="btn go big" data-a="again">🔁 مباراة جديدة بصور ثانية</button><button class="btn" data-a="lobby">⚙️ الإعدادات واللاعبين</button></div></section>';
    return '<section class="stage final jw-final"><h2 class="stitle">👪 خلصت! نتيجتكم: ' + sc + " من " + Math.round(max) + "</h2>" +
      '<div class="awards"><div class="award"><span>🎯</span><div><small>إصابة بالضبط</small><b>' + exact + "</b><em>من " + log.length + '</em></div></div><div class="award"><span>📏</span><div><small>متوسط الفرق</small><b>' + avg + "</b><em>سنة</em></div></div></div>" +
      '<table class="jw-bt"><thead><tr><th>الصورة</th><th>السنة</th><th>اخترتوا</th><th>الفرق</th><th>النقاط</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<div class="row"><button class="btn go big" data-a="again">🔁 مباراة جديدة بصور ثانية</button><button class="btn" data-a="lobby">⚙️ الإعدادات واللاعبين</button></div></section>';
  }
  function yrStats() {
    var s = S(), log = ((s.yr && s.yr.log) || []).filter(function (l) { return !l.tb; }); if (!log.length || s.grp || C.yrF() < 1) return ""; // بالجلسة المختلطة جدول الألعاب يكفي (وإلا الأزرار تطلع برا الشاشة)
    return '<table class="jw-bt jw-ybt"><thead><tr><th>🗓️ الصورة</th><th>السنة</th><th>الأقرب</th></tr></thead><tbody>' + log.map(function (l) { var r = C.yrRec(l.id) || {}, b = l.a.filter(function (a) { return a.best && a.v != null; }); return "<tr><td>" + esc(r.t || "") + "</td><td>" + l.y + "</td><td>" + (b.length ? b.map(function (a) { var t = ent(a.e); return TI(t) + " " + esc(t.name) + " (" + a.v + ")"; }).join("، ") : "—") + "</td></tr>"; }).join("") + "</tbody></table>";
  }
  function yrSync(v, from) {
    var s = S(); if (!s.yr) return; var n = Math.round(+v), ok = n >= s.yr.lo && n <= s.yr.hi, er = $("#jw-yerr");
    if (er) er.textContent = ok || from === "num" && !String(v).length ? "" : "⚠️ السنة لازم تكون بين " + s.yr.lo + " و" + s.yr.hi;
    if (!ok) return; s.yr.val = n;
    var a = $("#jw-yrng"), b = $("#jw-ynum"); if (a && from !== "rng") a.value = n; if (b && from !== "num") b.value = n;
  }

  /* ================= الشاشات ================= */
  /* (1.18) زر الشاشة الكاملة بنص واضح — داخل المجلس يطلب من الصفحة الأم (majlis.js) */
  function isFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  /* (1.45) بالشاشة الكاملة النص «✕ خروج» قصير — النص الطويل كان يفيض ويتقص بأزرار الردهة */
  function fsBtn(cls) { var on = isFs(); return '<button class="' + cls + '" data-a="fs" aria-pressed="' + on + '" aria-label="' + (on ? "خروج من الشاشة الكاملة" : "شاشة كاملة") + '">' + (on ? "✕ خروج" : "⛶ شاشة كاملة") + "</button>"; }
  ["fullscreenchange", "webkitfullscreenchange"].forEach(function (ev) { document.addEventListener(ev, function () { [].forEach.call(document.querySelectorAll("[data-a=fs]"), function (b) { var on = isFs(); b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "خروج من الشاشة الكاملة" : "شاشة كاملة"); b.textContent = on ? "✕ خروج" : "⛶ شاشة كاملة"; }); }); });
  /* (1.17) «👥 فرق» أو «🙋 كل واحد لحاله» + أسماء الفرق — مقفلة لو الأسماء من بطولة ألعاب */
  function modeRow() {
    if (C.locked() || C.solo()) return ""; // (1.64) لا فرق: كل واحد لحاله بس (الفرق تبقى لو جات من بطولة ألعاب)
    var so = C.solo();
    return '<div class="chips jw-mode" role="group" aria-label="طريقة اللعب">' + chip("solo", 0, !so, "👥 فرق") + chip("solo", 1, so, "🙋 كل واحد لحاله") + (so ? "" : '<button class="chip ghost" data-a="tnames">✏️ أسماء الفرق</button>') + "</div>";
  }
  function vTNames() {
    var s = S(), N = s.settings.teamsN, h = "";
    for (var i = 0; i < N; i++) { var b = U.TEAMS[i] || U.TEAMS[0], t = C.tInfo(i); h += '<label class="jw-tnl" style="--c:' + t.color + '"><span>' + t.icon + '</span><input id="jw-tn' + i + '" data-tn="' + i + '" maxlength="16" autocomplete="off" placeholder="' + esc(b.name) + '" value="' + esc(s.settings.tnames[i] || "") + '"></label>'; }
    return '<h2>✏️ أسماء الفرق</h2><p class="tip">اكتبوا الاسم اللي تبونه — الفاضي يرجع للاسم الأصلي</p><div class="jw-tns">' + h + '</div><div class="row"><button class="btn go" data-a="close">تم ✓</button></div>';
  }
  function FH() { return { esc: esc, ring: ring, avatar: avatar, chip: chip, field: field, C: C, U: U, AV: AV, GM: GM }; }
  function vLobby() {
    var s = S(), st = s.settings, n = s.players.length, url = joinUrl(), N = C.nT(), so = C.solo(), canName = !so && !C.locked();
    var teams = ""; for (var i = 0; i < N; i++) {
      var t = C.tInfo(i), ms = C.members(i);
      if (so) { var sp = ms[0]; if (sp) teams += '<div class="jw-team jw-pc" style="--c:' + t.color + '"><div class="jw-m' + (sp.online ? "" : " off") + '"><span class="pav">' + AV(sp.av) + "</span><b>" + esc(sp.name) + '</b><button class="jw-ib kick" data-a="kick" data-id="' + esc(sp.id) + '" aria-label="إزالة ' + esc(sp.name) + '">✕</button></div></div>'; continue; }
      teams += '<div class="jw-team" style="--c:' + t.color + '"><h3><span>' + TI(t) + " " + esc(t.name) + "</span>" + (canName ? '<button class="jw-ib" data-a="tnames" aria-label="غيّر اسم ' + esc(t.name) + '">✏️</button>' : "") + "<small>" + ms.length + "</small></h3>" +
        '<div class="jw-ml">' + (ms.length ? ms.map(function (p) {
          var L = C.isLead(p);
          return '<div class="jw-m' + (p.online ? "" : " off") + '"><span class="pav">' + AV(p.av) + "</span><b>" + esc(p.name) + "</b>" +
            (so ? "" : '<button class="jw-ib jw-crown' + (L ? " on" : "") + '" data-a="lead" data-id="' + esc(p.id) + '" aria-pressed="' + L + '" aria-label="' + (L ? esc(p.name) + " هو القائد" : "خلّ " + esc(p.name) + " القائد") + '">👑</button>' +
            '<button class="jw-ib" data-a="team" data-id="' + esc(p.id) + '" aria-label="انقل ' + esc(p.name) + ' لفريق ثاني">⇄</button>') + '<button class="jw-ib kick" data-a="kick" data-id="' + esc(p.id) + '" aria-label="إزالة ' + esc(p.name) + '">✕</button></div>';
        }).join("") : "") + (so && ms.length ? "" : '<p class="jw-empty jw-slot">📱 ' + (ms.length ? "مكان للاعب جديد…" : "ينتظر لاعبين…") + "</p>") + "</div></div>";
    }
    var on = C.plan();
    return '<section class="lobby jw-lobby jw-3c jw-2r' + (so ? " jw-solo" : "") + '" data-mjhome="jw" data-mjback>' +
      '<div class="join jw-join"><h2 class="jw-jh">📱 ادخلوا بجوالاتكم</h2>' +
        (C.netOpen() ? '<div class="qr">' + qrSvg(url) + '</div>' +
        '<div class="codebig">' + s.code.split("").map(function (c) { return "<i>" + c + "</i>"; }).join("") + '</div><p class="howjoin">الدخول بمسح QR (فيه مفتاح التشفير) — الرقم للتعريف فقط</p><button class="btn sm jw-newroom" data-a="newcode">🔑 غرفة جديدة</button>'
        : '<p class="howjoin">الغرفة ما انفتحت بعد — ما نتصل بأي خادم قبل ما تطلبون.</p><button class="btn go big" data-a="openroom">📱 افتحوا غرفة الجوالات</button>') +
        '<p class="net" id="net">' + statusText() + '</p></div>' +
      '<div class="plist jw-tl"><h2>' + (so ? "اللاعبين" : "الفرق") + ' <span>' + n + "</span>" + (n > 1 && !so ? '<button class="btn sm" data-a="shuffle">🔀 خلط</button>' : "") + "</h2>" + modeRow() +
        (C.names() && (!so || C.locked() || (C.outside() && C.outside().solo)) ? '<p class="jw-fam">' + (so ? "🏆 أسماء اللاعبين من «ألعاب»" : "🏆 أسماء الفرق من «ألعاب»") + "</p>" : "") + '<div class="jw-teams c' + Math.min(N, 3) + '">' + teams + "</div>" +
        '<div class="jw-tvadd"><div class="row"><input id="jw-tvname" maxlength="16" autocomplete="off" aria-label="لاعب بدون جوال: اكتب اسمه" placeholder="📺 لاعب بدون جوال — اكتب اسمه"><button class="btn sm" data-a="tvadd">➕ أضف</button></div></div>' +
        (n ? "" : '<p class="empty">امسحوا الرمز بالجوال وادخلوا بأسمائكم 📱</p>') +
        (n < 7 ? '<ul class="jw-lobby-games" aria-label="ألعاب هالجلسة">' + on.map(function (k, i) { var g = GM[k]; return '<li style="--g:' + g.color + '"><i>' + (i + 1) + "</i>" + g.icon + " " + esc(g.name) + "</li>"; }).join("") + "</ul>" : "") + "</div>" +
      '<div class="jw-plan"><div class="lfoot"><div class="chips" role="group" aria-label="طول الجلسة">' +
          chip("len", "quick", st.len !== "full", "⚡ سريعة · " + Math.min(5, C.planAll().length) + " مصغرات تتناوب كل جلسة", C.canStart() ? "" : " data-nav-first") +
          chip("len", "full", st.len === "full", "🎪 كاملة · " + C.planAll().length + " مصغرة") + "</div>" +
          (so ? "" : '<div class="row mj-lrow"><button class="btn mj-sec" data-a="settings">⚙️ الإعدادات</button>' + MAJLIS_HOWTO.button("jw", "sm") + "</div>") +
          '<button class="btn go big mj-cta" data-a="start"' + (!C.canStart() ? " disabled" : " data-nav-first") + ">ابدأ اللمّة 🎮</button></div></div>" +
      "</section>";
  }
  /* (1.62) «بيت اللعبة» مثل من أنا؟: ابدأ اللعب + ⚙️ الإعدادات، وبعد «ابدأ اللعب» يطلع الباركود والأسماء */
  var atHome = null;
  function homeNow() {
    if (atHome === null) { try { atHome = sessionStorage.getItem("majlis_jwhome") !== "1" && !S().players.length && !C.names(); } catch (e) { atHome = false; } }
    return S().phase === "lobby" ? atHome : held && !!S().paused;
  }
  /* (1.72) «رجوع»: من أي شاشة للصفحة الأولى. من نص اللعبة: توقف وتنتظر «كمّل اللمّة» */
  var held = false, sureNew = 0;
  function toHome() {
    var s = S(); modal = null; cmEdit = null; if (vpId) vpClose();
    if (s.phase === "final") { s.phase = "lobby"; s.timer = null; C.save(); C.broadcast(); }
    if (s.phase === "lobby") { atHome = true; render(); return; }
    held = true; C.hold(true); if (s.paused) render();
  }
  function vHome() {
    return '<section class="home mj-home jw-home" data-mjhome="jw"><div class="emoji-row mj-emb" aria-hidden="true"><span>🎉</span><span>🧠</span><span>🌍</span></div>' +
      '<h1 class="title mj-title">لمّة</h1><p class="subtitle mj-sub">جلسة وحدة فيها ' + C.planAll().length + ' لعبة مصغّرة مختلفة — كل واحد يجاوب من جواله، والأعلى نقاط يفوز.</p>' +
      MAJLIS_HOME.acts({ key: "jw", wrap: "home-stack", resume: held ? { a: 'data-a="resume"', t: "كمّل اللمّة" } : null, start: { a: 'data-a="open"', cls: "start" }, more: [{ a: held ? 'data-a="gmenu"' : 'data-a="settings"', t: "⚙️ الإعدادات" }] }) + "</section>";
  }
  function whScoringLine() { var m = S().settings.whMode; return m === "country" ? "الدولة الصح ١٠٠٠ + ١٠٠ لكل صح ورا بعض (لين ١٥٠٠) · الغلط صفر" : m === "radius" ? "داخل الدائرة ١٠٠٠ + ١٠٠ لكل صح ورا بعض · برا الدائرة صفر" : m === "tour" ? "بطولة بمراحل: عالم (من ٥٠٠٠) ثم دول ثم دقة ثم مقطع ختامي +١٠٠٠" : "كل ما قرب دبوسك زادت النقاط لين ٥٠٠٠ (أقل من ١ كم ٥٠٠٠ تقريباً · ١٠٠ كم ٣٢٠٠ · ١٠٠٠ كم ١٤٠٠ · ٥٠٠٠+ كم ١٠٠) · نقاط الفريق = متوسط لاعبيه · بالجلسة المختلطة تتوازن مع باقي الألعاب"; }
  function scoringLine(k) {
    var st = S().settings, P = st.penalty, B = st.bonus;
    return {
      hl: "الصح ١٠ · السلسلة: +٥ من الثالثة و+١٠ من السادسة · 💪 واثق: الصح يتدبّل والغلط −١٠ · 🎯 قرّبها: الأقرب ٣٠ ثم ٢٠ ثم ١٠ · السرعة ما تزيد شي" + (C.solo() ? "" : " · نقاط الفريق = متوسط لاعبيه"),
      quick: "٣ مراحل تصعب · الصح الأسرع لين ٣٣ نقطة بالمرحلة" + (P ? " · الضغطة الغلط −١٠" : "") + " · نقاط الفريق = متوسط لاعبيه",
      price: "قرب التقدير لين ٧٠ · الأقرب +٣٠" + (B ? " · بفرق ٢٪ أو أقل +٢٠" : ""),
      wh: whScoringLine(),
      fd1: "الدولة الصح ١٠٠٠ · الغلط حسب القرب: ٥٠٠ كم ٨٥٠ · ١٢٠٠ كم ٧٠٠ · ٢٥٠٠ كم ٥٥٠ · ٥٠٠٠ كم ٣٥٠ · أبعد ١٠٠ — وكل محاولة زيادة تنقص (٨٠٪ ثم ٦٠٪) · بالجلسة المختلطة تنضبط على باقي الألعاب",
      fd2: "الصح ٩٠٠ والسلسلة ترفعه لين ١٠٠٠ (٣ صح ورا بعض) · الغلط صفر · نقاط الفريق = متوسط لاعبيه · بالجلسة المختلطة تنضبط على باقي الألعاب",
      quiz: "الصح من ٤٠ لين ١٠٠ حسب السرعة" + (P ? " · الغلط −١٥" : "") + " · نقاط الفريق = متوسط لاعبيه",
      snap: "جواب واحد لكل فريق: بأول لقطة ١٠٠ ← ٧٠ ← ٤٠ · الغلط ما ياخذ شي",
      num: "قرب الرقم لين ٧٠ (بالنسبة، عشان الأرقام الكبيرة والصغيرة سوا) · الأقرب +٣٠" + (B ? " · الإصابة +٢٠" : ""),
      draw: C.solo() ? "اللي يعرفها من ٤٠ لين ١٠٠ حسب السرعة · الرسّام ياخذ متوسط اللي خمّنوا" + (B ? " (+١٠ لو عرفوها كلهم)" : "") + " · ممنوع الحروف والأرقام والكلام" : "الفريق اللي يعرف كلمته من ٤٠ لين ١٠٠ حسب السرعة" + (B ? " · الأسرع +١٠" : "") + " · ممنوع الحروف والأرقام والكلام — والمقدّم يعدّل لو صار غش",
      pin: "كل ما قرب الدبوس زادت النقاط (لين ٧٠) · الأقرب +٣٠" + (B ? " · بالصميم +٢٠" : ""),
      year: "نفس السنة ١٠٠٠ · فرق سنة ٩٦٣ · ٥ سنين ٨١٨ · ١٠ سنين ٦٤٠ · ٢٠ سنة ٢٠٠ · ٣٠ أو أكثر صفر" + (C.yrF() < 1 ? " (مع باقي الألعاب تنقسم على ١٠ عشان تتوازن)" : "") + " · ⏱ " + yrTimerTxt(),
      order: "ترتيب كامل من ٥٠ لين ١٠٠ حسب السرعة · غلطة وحدة (بطاقتين متبادلة) ٣٥ · غلطتين ٢٠ · أحسن من العشوائي ١٠" + (P ? " · أسوأ من العشوائي −١٠" : "") + (C.solo() ? "" : " · نقاط الفريق = متوسط لاعبيه"),
      desc: "الصورة ثواني وتختفي · ٣ أسئلة: الصح الأسرع لين ٣٣ نقطة بالسؤال" + (P ? " · الغلط −١٠" : "") + (C.solo() ? "" : " · نقاط الفريق = متوسط لاعبيه")
    }[k] || "";
  }
  function drawersLine() {
    var s = S();
    if (C.solo()) { var sp = C.player(s.drawers && s.drawers[Object.keys(s.drawers || {})[0]]); return '<div class="jw-drs"><span class="jw-tchip" style="--c:' + (sp ? sp.color : "#64748b") + '"><b>✏️ يرسم: ' + esc(sp ? sp.name : "—") + "</b><small>والباقي يخمّنون من جوالاتهم</small></span></div>"; }
    return '<div class="jw-drs">' + C.liveTeams().map(function (i) { var t = C.tInfo(i), p = C.player(s.drawers && s.drawers[i]); return '<span class="jw-tchip" style="--c:' + t.color + '"><b>' + TI(t) + " " + esc(t.name) + "</b><small>✏️ يرسم: " + esc(p ? p.name : "—") + "</small></span>"; }).join("") + '<p class="hint3">القائد يقدر يغيّر الرسّام من جواله</p></div>';
  }
  function vIntro() {
    var s = S(), k = C.cur(), g = GM[k];
    return '<section class="stage jw-intro" style="--g:' + g.color + '"><p class="rno">اللعبة ' + (s.gi + 1) + " من " + s.plan.length + "</p>" +
      '<h2 class="catbig">' + g.icon + " " + esc(g.name) + '</h2><p class="jw-mode">' + modeOf(g) + "</p>" +
      (window.JW_DEMO && JW_DEMO.html(k) ? JW_DEMO.html(k) + '<ol class="sr-only">' + howOf(g).map(function (h) { return "<li>" + esc(h) + "</li>"; }).join("") + "</ol>" :
        '<ol class="jw-how">' + howOf(g).map(function (h, i) { return '<li style="--i:' + i + '">' + esc(h) + "</li>"; }).join("") + '</ol><p class="jw-scoring">🏅 ' + esc(scoringLine(k)) + "</p>") +
      (k === "draw" ? drawersLine() : "") +
      '<div class="row">' + ring("sm") + '<button class="btn go big" data-a="skip" data-nav-first data-remote-safe>يلا نبدأ ▶</button></div></section>';
  }
  function vReady() {
    var s = S(), k = C.cur(), g = GM[k];
    if (k === "year") { var yr = C.yrItem(); return '<section class="stage jw-ready" style="--g:' + g.color + '"><p class="rno">' + (s.tbRound ? "⚔️ صورة الحسم — الأقرب ياخذها" : "الصورة " + (s.ri + 1) + " من " + C.roundsOf(k)) + '</p><h2 class="catbig">📸 استعدوا للصورة القادمة</h2>' + ring() + (yr ? '<div class="jw-ypre" aria-hidden="true">' + yrImg(yr) + "</div>" : "") + "</section>"; }
    return '<section class="stage jw-ready" style="--g:' + g.color + '"><p class="rno">' + (s.tbRound ? "⚔️ جولة الحسم" : "الجولة " + (s.ri + 1) + " من " + C.roundsOf(k)) + '</p><h2 class="catbig">' + g.icon + " " + esc(g.name) + "</h2>" + (k === "draw" ? drawersLine() : "") + ring() + "</section>";
  }
  function vPlay() {
    var s = S(), k = C.cur(), it = s.item || {};
    if (k === "year") return vYrPlay();
    if (window.WH_UI && WH_UI.K[k]) return WH_UI.tvPlay(k, s, FH());
    if (window.FD_UI && FD_UI.K[k]) return FD_UI.tvPlay(k, s, FH());
    if (window.HL_UI && HL_UI.K[k]) return HL_UI.tvPlay(k, s, FH());
    if (k === "quick") {
      var stg = it.st[s.stage], fl = s.flash;
      return '<section class="stage jw-play jw-quick"><div class="jw-qh"><span class="jw-stg">المرحلة ' + (s.stage + 1) + ' من ٣</span><h2 class="question sm jw-cond">' + esc(stg.cond) + "</h2>" + (fl ? "" : ring()) + "</div>" +
        '<div class="jw-grid" style="--cols:' + stg.cols + ";--rows:" + Math.ceil(stg.cells.length / stg.cols) + '">' + stg.cells.map(function (c, i) { return '<div class="jw-c' + (fl && i === fl.ok ? " ok" : fl ? " dim" : "") + '">' + U.cellSvg(c) + "</div>"; }).join("") + "</div>" +
        (fl ? '<div class="jw-fast">' + (fl.list.length ? fl.list.map(function (x, i) { return '<span style="--c:' + x.color + '">' + (i === 0 ? "⚡ " : "") + esc(x.name) + " <small>" + (x.ms / 1000).toFixed(1) + "ث</small></span>"; }).join("") : "<span>محد لقاها 😅</span>") + "</div>" : strip()) + "</section>";
    }
    if (k === "order") {
      var hid = s.hide, rcat = ((window.RT_CATS || []).filter(function (c) { return c.id === it.c; })[0] || {});
      return '<section class="stage jw-play jw-ord' + (hid ? " hid" : "") + '"><p class="kicker">' + (it.unk ? "❓ جولة المجهول · " : "") + esc((rcat.icon || "") + " " + (rcat.name || "")) + " · " + C.LV[it.l || 1] + '</p><div class="qhead"><h2 class="question sm">' + esc(it.t) + "</h2>" + ring() + "</div>" +
        (hid ? '<p class="jw-ordr unk">🤔 وش طريقة الترتيب؟ تنكشف بعد ثواني… شوفوا البطاقات زين</p>' : '<p class="jw-ordr"><b>' + esc(it.r) + '</b><span class="jw-ordtb"><i>⬆️ أول: ' + esc(it.top) + "</i><i>⬇️ آخر: " + esc(it.bot) + "</i></span></p>") +
        '<div class="jw-cards">' + it.sh.map(function (ci, i) { return '<div class="jw-card" style="--i:' + i + '">' + esc(it.it[ci][0]) + "</div>"; }).join("") + "</div>" +
        '<div class="who">' + s.players.map(function (p) { return avatar(p, s.ans[p.id] ? " done" : ""); }).join("") + "</div></section>";
    }
    if (k === "quiz") {
      return '<section class="stage jw-play vote"><p class="kicker">' + esc((window.JW_QCATS || {})[it.c] || "") + " · " + C.LV[it.l || 1] + '</p><div class="qhead"><h2 class="question sm">' + esc(it.q) + "</h2>" + ring() + "</div>" +
        '<div class="opts c2" style="--rows:2">' + it.opts.map(function (o, i) { return '<div class="opt in jw-o' + i + '" style="--i:' + i + '"><span class="num">' + (i + 1) + '</span><span class="tx">' + esc(o) + "</span></div>"; }).join("") + "</div>" +
        '<div class="who">' + s.players.map(function (p) { return avatar(p, s.ans[p.id] ? " done" : ""); }).join("") + "</div></section>";
    }
    if (k === "price") return '<section class="stage jw-play"><div class="jw-prod"><span class="jw-pic" aria-hidden="true">' + esc(it.ic) + "</span><div><h2>" + esc(it.n) + "</h2><p>" + esc(it.spec) + '</p></div></div><p class="kicker">كم سعره بالريال السعودي؟ 💰 (السعر وقت التحقق: ' + esc(it.ck) + ")</p>" + ring() + strip() + "</section>";
    if (k === "num") return '<section class="stage jw-play"><p class="kicker">🎯 قرّبوا قد ما تقدرون</p><h2 class="question">' + esc(it.q) + "</h2>" + (it.u ? '<p class="jw-unit">الجواب بـ: <b>' + esc(it.u) + "</b></p>" : "") + ring() + strip() + "</section>";
    if (k === "snap") {
      return '<section class="stage jw-play jw-snapw"><div class="jw-sl">' + snapHtml(it, s.stage) + '<div class="jw-sr"><p class="kicker">وش هذا؟ 🔍</p>' +
        '<div class="jw-steps">' + [100, 70, 40].map(function (n, i) { return '<span class="' + (i === s.stage ? "on" : i < s.stage ? "past" : "") + '">' + n + "</span>"; }).join("") + "</div>" +
        (C.snapHint() ? '<p class="jw-hint">' + esc(C.snapHint()) + "</p>" : "") + ring() + "</div></div>" + strip() + "</section>";
    }
    if (k === "pin") { var vb = U.box((window.JW_VIEWS || {})[it.v] || [-170, -58, 180, 80]); return '<section class="stage jw-play jw-pinw"><div class="jw-ph"><h2 class="question sm">📍 ' + esc(it.q) + "</h2>" + ring() + '</div><div class="jw-mapbox">' + U.mapSvg(vb, [], { grid: true }) + "</div>" + strip() + "</section>"; }
    if (k === "draw") {
      var bk = Object.keys(it.boards || {}).map(Number), so = C.solo();
      return '<section class="stage jw-play jw-draww' + (so ? " solo" : "") + '"><div class="jw-ph"><p class="kicker">' + (so ? "🤫 الكلمة بجوال الرسّام بس — خمّنوا من جوالاتكم" : "🤫 كل فريق له كلمة سرية — الرسّام يرسم وفريقه يخمّن من جوالاته") + " · 🚫 لا حروف ولا أرقام ولا كلام" + (it.tw ? " · التحدي: «" + esc(it.tw.t) + "»" : "") + "</p>" + ring() + "</div>" +
        '<div class="jw-boards">' + bk.map(function (i) { return board(i, { big: so }); }).join("") + "</div>" + (so ? strip() : "") + "</section>";
    }
    if (k === "desc") {
      if (s.look) return '<section class="stage jw-play jw-descw"><div class="jw-ph"><p class="kicker">👀 احفظوا كل تفصيلة — الصورة بتختفي وبعدها ٣ أسئلة!</p>' + ring("sm") + "</div>" + sceneHtml(it) + "</section>";
      var eq = it.st[s.stage], fl2 = s.flash;
      return '<section class="stage jw-play vote jw-eyeq"><p class="kicker">👁️ السؤال ' + (s.stage + 1) + " من " + it.st.length + ' · 🙈 الصورة اختفت</p><div class="qhead"><h2 class="question sm">' + esc(eq.q) + "</h2>" + (fl2 ? "" : ring()) + "</div>" +
        '<div class="opts c2" style="--rows:2">' + eq.o.map(function (o, i) { return '<div class="opt in jw-o' + i + (fl2 ? (i === eq.ok ? " truth" : " jw-no") : "") + '" style="--i:' + i + '"><span class="num">' + (eq.e[i] ? '<i class="jw-oe">' + eq.e[i] + "</i>" : eq.ty === "count" ? "أبجد".charAt(i) : i + 1) + '</span><span class="tx">' + esc(o) + "</span></div>"; }).join("") + "</div>" +
        (fl2 ? '<div class="jw-fast">' + (fl2.list.length ? fl2.list.map(function (x, i) { return '<span style="--c:' + x.color + '">' + (i === 0 ? "⚡ " : "") + esc(x.name) + " <small>" + (x.ms / 1000).toFixed(1) + "ث</small></span>"; }).join("") : "<span>محد جابها 😅</span>") + "</div>" :
          '<div class="who">' + s.players.map(function (p) { return avatar(p, s.qa[s.stage] && s.qa[s.stage][p.id] ? " done" : ""); }).join("") + "</div>") + "</section>";
    }
    return '<section class="stage"><p class="kicker">…</p></section>';
  }
  function vReveal() {
    var s = S(), k = C.cur(), it = s.item || {}, R = s.res || { t: {}, p: {} }, T = C.liveTeams(), body = "";
    if (k === "year") return vYrReveal();
    var pl = function (i, extra) { return C.members(i).filter(function (p) { return R.p[p.id] != null; }).sort(function (a, b) { return R.p[b.id] - R.p[a.id]; }).slice(0, 6).map(function (p) { return '<li><span>' + AV(p.av) + " " + esc(p.name) + "</span>" + (extra ? extra(p) : "") + "<b>" + R.p[p.id] + "</b></li>"; }).join(""); };
    var inCols = false, cols = function (extra) { inCols = true; return '<div class="jw-cols">' + T.map(function (i) { var t = C.tInfo(i), r0 = R.t[i] || { pts: 0 }; return '<div class="jw-col' + (r0.best || r0.top ? " best" : "") + '" style="--c:' + t.color + '"><h3><span>' + TI(t) + " " + esc(t.name) + '</span><em class="jw-colp">' + (r0.pts > 0 ? "+" : "") + r0.pts + "</em></h3><ol>" + (pl(i, extra) || "<li><span>ما جاوبوا</span></li>") + "</ol></div>"; }).join("") + "</div>"; };
    if (k === "quick") body = '<h2 class="stitle">⚡ نتيجة سرعة البديهة</h2>' + cols() + (s.aw && s.aw.fast ? '<p class="note">أسرع يد بالجلسة لين الحين: ' + esc(s.aw.fast.n) + " (" + (s.aw.fast.ms / 1000).toFixed(1) + "ث)</p>" : "");
    else if (k === "order") {
      var hit = R.hit || [], nn = R.n || 0;
      body = '<h2 class="question sm">' + esc(it.t) + ' <small>(' + esc(it.r) + ")</small></h2>" +
        '<ol class="jw-ordrv">' + (it.it || []).map(function (c, ci) {
          var who = s.players.filter(function (p) { return s.ans[p.id] && s.ans[p.id].o[ci] === ci; });
          return '<li style="--i:' + ci + '"' + (R.hard === ci ? ' class="hard"' : "") + "><span class=\"n\">" + (ci + 1) + '</span><span class="tx">' + esc(c[0]) + "</span><small>" + esc(c[1] || "") + "</small>" + (R.hard === ci ? '<em>🧠 أصعب بطاقة</em>' : "") +
            '<span class="voters">' + who.map(function (p) { return '<i style="--c:' + C.tInfo(p.team).color + '" title="' + esc(p.name) + '">' + AV(p.av) + "</i>"; }).join("") + "</span></li>";
        }).join("") + "</ol>" + (it.ex ? '<p class="note">💡 ' + esc(it.ex) + "</p>" : "") +
        cols(function (p) { var e = R.inv ? R.inv[p.id] : null; return e === 0 ? " <small>🎯</small>" : e != null ? " <small>" + e + " ✗</small>" : ""; });
    }
    else if (window.WH_UI && WH_UI.K[k]) body = WH_UI.tvReveal(k, s, FH());
    else if (window.FD_UI && FD_UI.K[k]) body = FD_UI.tvReveal(k, s, FH());
    else if (window.HL_UI && HL_UI.K[k]) body = HL_UI.tvReveal(k, s, FH());
    else if (k === "quiz") {
      body = '<h2 class="question sm">' + esc(it.q) + '</h2><div class="opts c2" style="--rows:2">' + it.opts.map(function (o, i) {
        var who = s.players.filter(function (p) { return s.ans[p.id] && s.ans[p.id].i === i; });
        return '<div class="opt' + (i === it.ok ? " truth" : " jw-no") + '"><span class="num">' + (i + 1) + '</span><span class="tx">' + esc(o) + "</span>" + (who.length ? '<span class="voters">' + who.map(function (p) { return '<i style="--c:' + C.tInfo(p.team).color + '" title="' + esc(p.name) + '">' + AV(p.av) + "</i>"; }).join("") + "</span>" : "") + "</div>";
      }).join("") + "</div>";
    } else if (k === "price" || k === "num") {
      var guesses = T.filter(function (i) { return R.t[i] && R.t[i].v != null; }).map(function (i) { var t = C.tInfo(i); return { v: R.t[i].v, c: t.color, ic: TI(t) }; });
      var actual = k === "price" ? it.p : it.a, unit = k === "price" ? " ريال" : it.u ? " " + it.u : "";
      body = (k === "price" ? '<div class="jw-prod sm"><span class="jw-pic" aria-hidden="true">' + esc(it.ic) + "</span><div><h2>" + esc(it.n) + "</h2><p>" + esc(it.spec) + "</p></div></div>" : '<h2 class="question sm">' + esc(it.q) + "</h2>") +
        numCards(k === "price" ? "السعر الصحيح" : "الجواب الصحيح", U.fmtNum(actual), unit.trim(), T.map(function (i) { var t = C.tInfo(i), r = R.t[i] || {}; return { v: r.v, vt: r.v != null ? U.fmtNum(r.v) : "", diff: r.v != null ? r.v - actual : 0, gap: r.v != null ? U.fmtNum(Math.abs(r.v - actual)) + (unit ? unit : "") : "", best: r.best, pts: r.pts, c: t.color, ic: TI(t), n: t.name }; })) +
        (k === "price" ? '<p class="jw-credit">المصدر: ' + esc(it.src) + " · تاريخ التحقق " + esc(it.ck) + "</p>" : "");
    } else if (k === "snap") {
      body = '<div class="jw-sl">' + snapHtml(it, 3, true) + '<div class="jw-sr"><p class="jw-ans">الجواب: <b>' + esc(it.a) + "</b></p>" +
        T.map(function (i) { var t = C.tInfo(i), r = R.t[i] || {}; return '<div class="jw-sa2" style="--c:' + t.color + '"><b>' + TI(t) + " " + esc(t.name) + "</b><span>" + (r.v ? "«" + esc(r.v) + "» " + (r.ok ? "✅" : "❌") + " <small>(اللقطة " + (r.stage + 1) + ")</small>" : "ما جاوبوا") + "</span>" + (r.v ? '<button class="btn sm" data-a="ovr" data-v="' + i + '">' + (r.ok ? "↩️ اعتبرها غلط" : "✔️ اعتبرها صح") + "</button>" : "") + "</div>"; }).join("") +
        credit(it) + "</div></div>";
    } else if (k === "pin") {
      var view = (window.JW_VIEWS || {})[it.v] || [-170, -58, 180, 80], pr = T.filter(function (i) { return R.t[i] && R.t[i].v; }).sort(function (a, b) { return R.t[a].d - R.t[b].d; });
      // (1.49) الدبوس مرقّم (١ = الأقرب) بلون الفريق، وجنب الخريطة قائمة بنفس الأرقام: الاسم والمسافة والنقاط؛ والإطار يضيق على التخمينات
      var pins = [{ lat: it.lat, lon: it.lon, k: "true", t: "📍" }].concat(pr.map(function (i, j) { var t = C.tInfo(i); return { lat: R.t[i].v.lat, lon: R.t[i].v.lon, c: t.color, k: "team", n: j + 1, t: t.name }; }));
      // لو أي تخمين برا إطار السؤال (مثلاً برج إيفل وتخمين بأمريكا) نوسّع للعالم، وإلا كان الدبوس يختفي برا الخريطة
      var vv = view, ob = U.box(view); if (pins.some(function (q) { var x = U.px(q.lon), y = U.py(q.lat); return x < ob[0] || x > ob[0] + ob[2] || y < ob[1] || y > ob[1] + ob[3]; })) vv = (window.JW_VIEWS || {}).w || view;
      var vb = window.WH_UI && WH_UI.fit ? WH_UI.fit(pins, U, vv) : U.box(vv);
      var miss = T.filter(function (i) { return !(R.t[i] && R.t[i].v); });
      body = '<div class="jw-ph"><h2 class="question sm">📍 ' + esc(it.q) + '</h2></div><div class="jw-pinrev"><div class="jw-mapbox">' + U.mapSvg(vb, pins, { grid: true }) + '</div><ol class="jw-pl">' +
        pr.map(function (i, j) { var t = C.tInfo(i), r = R.t[i]; return '<li style="--c:' + t.color + '"' + (j === 0 ? ' class="win"' : "") + '><i class="jw-rn">' + (j + 1) + '</i><span class="jw-pn2">' + TI(t) + " " + esc(t.name) + '</span><span class="jw-pd">' + U.fmtNum(Math.round(r.d)) + ' كم</span><b>+' + (r.pts || 0) + "</b></li>"; }).join("") +
        miss.map(function (i) { var t = C.tInfo(i); return '<li class="miss" style="--c:' + t.color + '"><i class="jw-rn">–</i><span class="jw-pn2">' + TI(t) + " " + esc(t.name) + '</span><span class="jw-pd">ما ثبّتوا</span></li>'; }).join("") + "</ol></div>";
    } else if (k === "draw") {
      var bks = Object.keys(it.boards || {}).map(Number);
      if (C.solo()) {
        var dr0 = R.dr || {}, gl0 = s.players.filter(function (p) { return s.got && s.got[p.id] != null; }).sort(function (a, b) { return s.got[a.id] - s.got[b.id]; });
        body = '<div class="jw-dr">' + bks.map(function (i) { return board(i, { rev: 1, big: 1 }); }).join("") +
          '<div class="jw-col" style="--c:#0f766e"><h3>' + (dr0.of ? "عرفها " + dr0.got + " من " + dr0.of : "محد خمّن") + "</h3><ol>" + gl0.slice(0, 8).map(function (p) { return "<li><span>" + AV(p.av) + " " + esc(p.name) + " <small>" + (Math.round(s.got[p.id] / 100) / 10) + "ث</small></span><b>" + (R.p[p.id] || 0) + "</b></li>"; }).join("") +
          (bks.length ? '<li class="jw-drp"><span>✏️ ' + esc((C.player(s.drawers[bks[0]]) || {}).name || "") + " (الرسّام)</span><b>" + (dr0.pts || 0) + "</b></li>" : "") + "</ol></div></div>";
      } else body = '<div class="jw-boards">' + bks.map(function (i) { return board(i, { rev: 1 }); }).join("") + "</div>" + (T.some(function (i) { return R.t[i] && R.t[i].help; }) ? '<p class="note">🤝 +١٥ للفريق اللي عرف رسمة فريق فيه لاعب واحد</p>' : "");
    } else if (k === "desc") {
      body = '<div class="jw-dr">' + sceneHtml(it, "sm") + '<ol class="jw-eyea">' + (it.st || []).map(function (q) { return "<li><span>" + esc(q.q) + "</span><b>" + (q.e[q.ok] ? q.e[q.ok] + " " : "") + esc(q.o[q.ok]) + "</b></li>"; }).join("") + "</ol></div>" + cols(function (p) { var n = R.ok && R.ok[p.id]; return n != null ? '<i class="jw-okn">' + n + "/" + (it.st || []).length + "</i>" : ""; });
    }
    return '<section class="stage jw-rev">' + body + (inCols || (k === "hl" && C.solo()) ? "" : roundPts()) + "</section>"; /* (1.53) لو فيه أعمدة فرق، نقاط الجولة جوّا رأس كل عمود (ما نكررها تحت ونزحم الشاشة) */
  }
  /* (1.28) شاشة الترتيب: كم كسب كل واحد بهالجولة (أو باللعبة كلها لو خلصت) — قبل كانت أرقام بس بدون ما تعرف مين كسب */
  function gainHtml(i, whole) {
    var s = S(), g = 0, any = false;
    (s.hist || []).forEach(function (h) { if (h.gi === s.gi && (whole || h.ri === s.ri) && h.pts && h.pts[i] != null) { g += h.pts[i]; any = true; } });
    if (!any && s.res && s.res.t && s.res.t[i]) { g = s.res.t[i].pts || 0; any = true; }
    return '<span class="gain' + (g > 0 ? " up" : g < 0 ? " dn" : "") + '" title="' + (whole ? "كسب اللعبة" : "كسب الجولة") + '">' + (g > 0 ? "+" : "") + g + "</span>";
  }
  function vBoard() {
    var s = S(), r = s.grp ? [ent("g")] : C.ranked(), top = Math.max(1, r[0] ? r[0].score : 1), lastOfGame = s.ri + 1 >= C.roundsOf(C.cur()) || (C.cur() === "year" && s.yr && s.yr.over), g = GM[C.cur()];
    if (s.grp) top = Math.max(1, (s.ri + 1) * 1000 * C.yrF());
    var nextTxt = s.tbRound || s.revRound ? "⚔️ النتيجة النهائية" : !lastOfGame ? "التالي: الجولة " + (s.ri + 2) + " من " + g.name : s.gi + 1 < s.plan.length ? "التالي: " + GM[s.plan[s.gi + 1]].icon + " " + GM[s.plan[s.gi + 1]].name : "التالي: 🏆 النتيجة النهائية";
    var prevTop = Math.max(1, Math.max.apply(null, r.map(function (t) { return s.snap && s.snap[t.i] != null ? s.snap[t.i] : t.score; })));
    var bVal = function (t) { return C.duel() && !s.grp ? t.gw : t.score; }, bPlaces = resPlaces(r, bVal, null, function (t) { return t.i; });
    var cl = C.clinched && C.clinched();
    return '<section class="stage scores"><h2 class="stitle">' + (s.revRound ? "⚔️ خلصت جولة الثأر" : lastOfGame && !s.tbRound ? "🏁 خلصت «" + g.name + "»" : "📊 الترتيب") + '</h2>' +
      (cl ? '<p class="note" role="status">🏁 محسومة حسابيًا لـ' + esc(cl.name) + ' — الباقي ما يغيّر الفائز. <button class="btn sm go" data-a="end">إعلان النتيجة الحين</button></p>' : "") + (C.duel() && !s.grp ? '<p class="jw-duel">⚔️ المواجهة: ' + r.map(function (t) { return TI(t) + " " + esc(t.name) + " <b>" + t.gw + "</b>"; }).join(" · ") + "</p>" : "") + '<div class="board' + (r.length > 6 ? " two" : "") + '" style="--n:' + r.length + ";--rows:" + (r.length > 6 ? Math.ceil(r.length / 2) : r.length) + '">' + r.map(function (t, i) {
      var sn = s.grp ? (s.snapG != null ? { g: s.snapG } : null) : s.snap, w0 = sn && sn[t.i] != null ? Math.max(0, sn[t.i]) / (s.grp ? top : prevTop) * 100 : 0;
      return '<div class="srow jw-srow" style="--c:' + t.color + ";--w:" + (Math.max(0, t.score) / top * 100).toFixed(1) + "%;--w0:" + w0.toFixed(1) + "%;--d:" + i * 0.12 + 's"><span class="rk">' + (s.grp ? bPlaces[i] : resMedal(bPlaces[i], bVal(t)) || bPlaces[i]) + '</span><span class="nm">' + TI(t) + " " + esc(t.name) + '</span><span class="track"><span class="fill"></span></span>' + gainHtml(t.i, lastOfGame) + '<span class="sc jw-cnt" data-from="' + (sn && sn[t.i] != null ? sn[t.i] : t.score) + '" data-to="' + t.score + '">' + t.score + "</span></div>";
    }).join("") + '</div>' + (s.yr && s.yr.over && C.cur() === "year" ? '<p class="note">⏱ خلص وقت المباراة</p>' : "") + '<div class="jw-next">' + ring("sm") + '<p class="note">' + esc(nextTxt) + "<small>تبدأ تلقائياً بعد لحظات</small></p></div></section>";
  }
  var finDet = false;
  function vFinal() {
    if (S().grp) return vYrGroupEnd();
    var s = S(), r = C.ranked(), L = C.leaders(), du = C.duel(), tie = s.tie;
    var metric = function (t) { return du ? t.gw : t.score; };
    var counted = (s.hist || []).length > 0; // جولة محسوبة فعلاً، لا تعديل مقدّم وحده
    var kind = resKind(L[0] ? metric(L[0]) : 0, L.length, counted); // none: صفر الكل/لا جولة — لا فائز
    var tied = kind === "tie", win = tied && tie && tie.winKey != null ? tie.winKey : null, pending = tied && !tie;
    if (win != null) r.sort(function (a, b) { return (b.i === win) - (a.i === win) || metric(b) - metric(a) || b.score - a.score; });
    var places = resPlaces(r, metric, win, function (t) { return t.i; });
    var place = function (t, i) { return places[i]; };
    var pods = kind === "none" ? [] : r.slice(0, 3).map(function (t, i) { var k = place(t, i); return '<div class="pod p' + Math.min(3, k) + '" style="--c:' + t.color + '"><span class="pav">' + TI(t) + "</span><b>" + esc(t.name) + "</b><em>" + (du ? t.gw + " 🏆<small>" + t.score + " نقطة</small>" : t.score) + '</em><span class="step">' + k + "</span></div>"; });
    var order = pods.length === 3 ? [pods[1], pods[0], pods[2]] : pods.length === 2 ? [pods[1], pods[0]] : pods;
    var champ = win != null ? C.tInfo(win) : kind === "win" && r[0] ? r[0] : null;
    var title = kind === "none" ? (counted ? "🏁 لا فائز — صفر للكل" : "🏁 لا فائز — ما انحسبت جولة")
      : pending ? "⚔️ تعادل!" : tied && win == null ? "🤝 فوز مشترك: " + L.map(function (t) { return t.name; }).join(" و ")
      : champ ? "🏆 " + champ.name + " " + G(champ.name, "فاز", "فازت", "فازوا", "فازن") + "!" : "🏁 النتيجة";
    var tieHtml = !tied ? "" : !tie ? MAJLIS_TIE.panel({ names: L.map(function (t) { return t.icon + " " + t.name; }), attr: "data-a", round: (s.tbN || 0) < 2, roundLabel: tieYear() ? "صورة حسم (الأقرب للسنة)" : "سؤال حسم (قرّب من الرقم)", stat: "أكثر جولات فوز", cls: { go: "btn go big", ghost: "btn" } }) : MAJLIS_TIE.note(tie.note);
    var plan = s.plan || [], per = plan.map(function (k, gi) { var o = {}; s.hist.forEach(function (h) { if (h.gi === gi) Object.keys(h.pts).forEach(function (i) { o[i] = (o[i] || 0) + h.pts[i]; }); }); return { k: k, o: o, gi: gi }; }).filter(function (x) { return Object.keys(x.o).length; });
    var adj = {}; (s.log || []).forEach(function (l) { if (l.t >= 0) adj[l.t] = (adj[l.t] || 0) + l.d; });
    var table = per.length || Object.keys(adj).length ? '<table class="jw-bt" style="--n:' + Math.max(10, per.length) + '"><thead><tr><th>اللعبة</th>' + r.map(function (t) { return '<th style="--c:' + t.color + '"><span class="jw-th">' + TI(t) + "<b>" + esc(t.name) + "</b></span></th>"; }).join("") + "</tr></thead><tbody>" +
      per.map(function (x) { var best = Math.max.apply(null, r.map(function (t) { return x.o[t.i] || 0; })); return "<tr><td>" + GM[x.k].icon + " " + esc(s.rev && x.gi === s.rev.gi ? "⚔️ ثأر: " + GM[x.k].name : s.planN && x.gi >= s.planN ? "⚔️ حسم" : GM[x.k].name) + "</td>" + r.map(function (t) { var v = x.o[t.i] || 0; return "<td" + (v === best && v > 0 ? ' class="b"' : "") + ">" + v + "</td>"; }).join("") + "</tr>"; }).join("") +
      (du ? '<tr class="jw-gw"><td>🏆 ألعاب فازها</td>'+ r.map(function (t) { return "<td>" + t.gw + "</td>"; }).join("") + "</tr>" : "") + (Object.keys(adj).length ? "<tr><td>✏️ تعديل المقدّم</td>" + r.map(function (t) { return "<td>" + (adj[t.i] || 0) + "</td>"; }).join("") + "</tr>" : "") + '<tr class="jw-tot"><td>المجموع</td>' + r.map(function (t) { return "<td>" + t.score + "</td>"; }).join("") + "</tr>" + "</tbody></table>" : "";
    /* جوائز موحّدة: قيمة موجبة فقط، المتعادلون يُذكرون معاً، وكلّهم متعادلون = لا جائزة،
       ولا جوائز أصلاً بلا جولة محسوبة */
    var topTied = function (o) {
      if (!o || !counted) return null;
      var ks = Object.keys(o), best = Math.max.apply(null, ks.map(function (k) { return o[k]; }).concat([0]));
      if (!(best > 0)) return null;
      var winKs = ks.filter(function (k) { return o[k] === best; });
      if (r.length > 1 && winKs.length >= r.length) return null;
      return { i: +winKs[0], v: best, who: winKs.map(function (k) { return C.tInfo(+k).name; }).join(" و ") };
    };
    var aw = [];
    if (counted && s.aw && s.aw.fast && s.aw.fast.ms > 0) aw.push(["⚡", "أسرع يد", s.aw.fast.n, (s.aw.fast.ms / 1000).toFixed(1) + " ث"]);
    var ob = counted ? C.ordBest() : null; if (ob && ob.v > 0) aw.push(["🧠", "العقل المرتّب", ob.n, ob.v + (ob.v === 1 ? " ترتيب كامل" : " ترتيبات كاملة")]);
    if (counted && s.aw && s.aw.eye && s.aw.eye.v > 0) aw.push(["👁️", "عين الصقر", s.aw.eye.n, U.pts(s.aw.eye.v)]);
    var cl = topTied(s.aw && s.aw.close); if (cl) aw.push(["🎯", "أدق تقدير", cl.who, "الأقرب " + U.times(cl.v)]);
    var ar = topTied(s.aw && s.aw.art); if (ar) { var aa = C.artAward(ar); aw.push([aa.icon, aa.title, ar.who, aa.note]); }
    var fdA = counted && window.FD_UI ? FD_UI.finalAw(FH()) : { aw: [], tbl: "" }; fdA.aw.forEach(function (x) { aw.push(x); });
    if (counted) C.hlTitles().forEach(function (x) { aw.push(x); });
    var whA = counted && window.WH_UI ? WH_UI.finalAw(FH()) : { aw: [], tbl: "" }; whA.aw.forEach(function (x) { aw.push(x); });
    var yx = topTied(s.aw && s.aw.yx); if (yx) aw.push(["🗓️", "عين الزمن", yx.who, "السنة بالضبط " + U.times(yx.v)]);
    var awH = function (list) { return list.length ? '<div class="awards">' + list.map(function (a) { return '<div class="award"><span>' + a[0] + "</span><div><small>" + a[1] + "</small><b>" + esc(a[2]) + "</b><em>" + esc(a[3]) + "</em></div></div>"; }).join("") + "</div>" : ""; };
    /* (1.48) الملخص: ترتيب الكل بقائمة كبيرة واضحة (بدل جدول صغير) + أهم ٤ جوايز؛ الجدول بكل الألعاب والباقي خلف «تفاصيل أكثر» */
    var topSc = Math.max(1, r[0] ? Math.max.apply(null, r.map(function (t) { return t.score; })) : 1);
    var rank = '<ol class="jw-rk' + (r.length > 6 ? " two" : "") + '" style="--n:' + r.length + ";--rows:" + (r.length > 6 ? Math.ceil(r.length / 2) : r.length) + '" aria-label="الترتيب النهائي">' + r.map(function (t, i) {
      var k = place(t, i);
      return '<li class="jw-rkr' + (k === 1 && kind !== "none" ? " first" : "") + '" style="--c:' + t.color + ";--w:" + (Math.max(0, t.score) / topSc * 100).toFixed(1) + '%"><span class="rk">' + (kind === "none" ? k : resMedal(k, metric(t)) || k) + '</span><span class="nm">' + TI(t) + " " + esc(t.name) + '</span><span class="track"><span class="fill"></span></span><b class="sc">' + (du ? t.gw + " 🏆" : t.score) + "</b>" + (du ? "<small>" + t.score + "</small>" : "") + "</li>";
    }).join("") + "</ol>";
    var xtra = table + yrStats() + fdA.tbl + whA.tbl + awH(aw.slice(4)), hasX = !!xtra, det = finDet && hasX;
    return '<section class="stage final jw-final"><h2 class="stitle">' + esc(title) + "</h2>" + (pending ? "" : tieHtml) + '<div class="podium">' + order.join("") + "</div>" + (pending ? tieHtml : "") +
      '<div class="jw-fin2' + (det ? " det" : "") + '"' + (pending ? " hidden" : "") + ">" + (det ? '<div class="jw-xd">' + xtra + "</div>" : rank + awH(aw.slice(0, 4))) + "</div>" +
      '<div class="row">' + (function (rp) { return rp ? '<button class="btn big jw-rev" data-a="revenge">⚔️ جولة ثأر لـ' + esc(rp.name) + ": " + GM[rp.k].icon + " " + esc(GM[rp.k].name) + "</button>" : ""; })(pending || kind === "none" ? null : C.revPick()) + '<button class="btn go big" data-a="again">🔁 جلسة جديدة بنفس ' + (C.solo() ? "اللاعبين" : "الفرق") + '</button><button class="btn" data-a="lobby">⚙️ الإعدادات واللاعبين</button>' + (hasX && !pending ? '<button class="btn" data-a="findet">' + (det ? "⬅️ رجوع للملخص" : "📊 تفاصيل أكثر") + "</button>" : "") + '</div></section>';
  }

  /* الحسم بصورة لو الجلسة فيها «وش سنة الصورة؟» أو ما فيه جوالات */
  function tieYear() { var s = S(); return (s.plan || []).indexOf("year") >= 0 || !s.players.some(function (p) { return !p.tv; }); }

  /* ================= النوافذ ================= */
  function chip(a, v, on, label, extra) { return '<button class="chip" data-a="' + a + '" data-v="' + esc(v) + '" aria-pressed="' + !!on + '"' + (extra || "") + ">" + label + "</button>"; }
  function field(label, body, cls) { return '<div class="field' + (cls ? " " + cls : "") + '"><span class="label">' + label + "</span>" + body + "</div>"; }
  function vSettings() {
    var s = S(), st = s.settings, TB = MAJLIS_TABS, pk = C.packs();
    var games = '<div class="jw-gset">' + st.games.map(function (k, i) { var g = GM[k], nos = k === "draw" && C.solo(), on = !st.off[k] && !nos; return '<div class="jw-gs' + (on ? "" : " off") + '">' + chip("gon", k, on, g.icon + " " + esc(g.name), nos ? " disabled" : "") + '<small>' + (nos ? "للفرق بس" : MODE[g.mode].replace(/^\S+ /, "")) + "</small>" +
      '<button class="jw-ib" data-a="gup" data-v="' + k + '" aria-label="قدّم ' + esc(g.name) + '"' + (i ? "" : " disabled") + '>▲</button><button class="jw-ib" data-a="gdn" data-v="' + k + '" aria-label="أخّر ' + esc(g.name) + '"' + (i < st.games.length - 1 ? "" : " disabled") + ">▼</button></div>"; }).join("") + "</div>";
    return '<h2>⚙️ إعدادات لمّة</h2>' + TB.bar("jw", [["games", "<i>🎮</i> الألعاب<span class=\"mj-long\"> والترتيب</span>"], ["play", "<i>⏱</i> اللعب<span class=\"mj-long\"> والنقاط</span>"], ["room", "<i>🔗</i> الفرق<span class=\"mj-long\"> والغرفة</span>"], ["wh", "<i>🎥</i> وين حنا؟"]]) + '<div class="wsh-panes">' +
      '<div ' + TB.pane("jw", "games", "sgrid") + ">" + field("اختاروا الألعاب ورتّبوها <small>(▲▼ للترتيب)</small>", games + '<div class="chips"><button class="chip ghost" data-a="gall">الكل</button></div>', "wide") + field("🗂 المحتوى <small>(أسئلة وأسعار وصور — برمز الإعدادات)</small>", '<div class="chips"><button class="chip ghost" data-a="content">🗂 افتح لوحة المحتوى</button></div>', "wide") + "</div>" +
      '<div ' + TB.pane("jw", "play", "sgrid") + ">" +
        field("الصعوبة", '<div class="chips">' + C.LV.map(function (l, i) { return chip("lvl", i, st.lvl === i, l); }).join("") + "</div>") +
        field("طول الجلسة", '<div class="chips">' + chip("len", "quick", st.len !== "full", "⚡ سريعة (~٥ مصغرات)") + chip("len", "full", st.len === "full", "🎪 كاملة (الكل)") + "</div>") +
        field("الجولات لكل لعبة", '<div class="chips">' + [1, 2, 3, 4].map(function (n) { return chip("rounds", n, st.rounds === n, n); }).join("") + "</div>") +
        field("مدة الجولة", '<div class="chips">' + [[0.75, "سريعة"], [1, "عادية"], [1.5, "مريحة"]].map(function (x) { return chip("pace", x[0], st.pace === x[0], x[1]); }).join("") + "</div>") +
        field("النقاط", '<div class="chips">' + chip("penalty", 1, st.penalty, "➖ خصم للغلط") + chip("bonus", 1, st.bonus, "⭐ مكافآت (إصابة/أفضل)") + "</div>") + field("الفوز", '<div class="chips">' + chip("duel", 0, !st.duel, "➕ مجموع النقاط") + chip("duel", 1, !!st.duel, "⚔️ مواجهة: كل لعبة نقطة") + "</div>") +
        field("🗓️ وش سنة الصورة؟", '<div class="chips">' + [3, 5].map(function (n) { return chip("yrN", n, st.yrN === n, n + " صور"); }).join("") + "</div>" +
          '<div class="chips">' + [["none", "بدون وقت"], ["img", "وقت لكل صورة"], ["match", "وقت للمباراة"]].map(function (x) { return chip("yrTimer", x[0], st.yrTimer === x[0], x[1]); }).join("") +
          (st.yrTimer === "img" ? [30, 60, 90].map(function (n) { return chip("yrSec", n, st.yrSec === n, n + "ث"); }).join("") : st.yrTimer === "match" ? [5, 8, 12].map(function (n) { return chip("yrMin", n, st.yrMin === n, n + " د"); }).join("") : "") + "</div>" +
          '<div class="chips">' + chip("yrGroup", 1, st.yrGroup, "👪 الكل فريق واحد") + "</div>", "wide") +
        (window.HL_UI ? HL_UI.settings(st, FH()) : "") + (window.FD_UI ? FD_UI.settings(st, FH()) : "") +
        (pk.length ? field("حزمة الأسئلة", '<div class="chips">' + chip("pack", "", !st.pack, "الكل") + pk.map(function (p) { return chip("pack", p, st.pack === p, esc(p)); }).join("") + "</div>", "wide") : "") + "</div>" +
      '<div ' + TB.pane("jw", "wh", "sgrid") + ">" + (window.WH_UI ? WH_UI.settings(st, FH()) : "") + "</div>" +
      '<div ' + TB.pane("jw", "room", "sgrid") + ">" +
        (C.locked() ? "" : field("طريقة اللعب", modeRow())) +
        (C.solo() ? "" : field("عدد الفرق" + (C.names() ? " <small>(من «ألعاب»)</small>" : ""), '<div class="chips">' + [2, 3, 4, 5, 6].map(function (n) { return chip("teamsN", n, st.teamsN === n, n + " فرق"); }).join("") + "</div>")) +
        field("غرفة جديدة", '<div class="chips"><button class="chip ghost" data-a="newcode">🔑 رمز جديد</button></div>') +
        field('رابط الدخول للجوالات <small>(اتركه فارغاً للتلقائي)</small>', '<input id="join-base" dir="ltr" placeholder="' + esc(location.origin + location.pathname) + '" value="' + esc(st.joinBase) + '">', "wide") + "</div>" +
      "</div>" + (errMsg ? '<p class="error">' + esc(errMsg) + "</p>" : "") + '<div class="row"><button class="btn go" data-a="close">تم ✓</button></div>';
  }
  /* ---------- لوحة المحتوى (مقفلة برمز الإعدادات) ---------- */
  var FIELDS = {
    quiz: [["q", "السؤال"], ["o0", "الجواب الصح"], ["o1", "خيار غلط ١"], ["o2", "خيار غلط ٢"], ["o3", "خيار غلط ٣"], ["c", "الفئة", "sel", function () { return window.JW_QCATS; }], ["l", "المستوى", "lvl"], ["tags", "الحزمة (اختياري)"]],
    num: [["q", "السؤال"], ["a", "الجواب (رقم)", "num"], ["u", "الوحدة"], ["t", "الحساب", "sel", function () { return { ratio: "بالنسبة (أعداد كبيرة)", abs: "بالفرق (سنوات/نسب)" }; }], ["r", "الفرق المقبول (للحساب بالفرق)", "num"], ["l", "المستوى", "lvl"], ["tags", "الحزمة (اختياري)"]],
    price: [["n", "المنتج"], ["spec", "المواصفات"], ["ic", "رمز (إيموجي)"], ["p", "السعر بالريال", "num"], ["src", "المصدر"], ["url", "رابط المصدر", "url"], ["ck", "تاريخ التحقق", "date"], ["l", "المستوى", "lvl"], ["tags", "الحزمة (اختياري)"]],
    snap: [["k", "النوع", "sel", function () { return { zoom: "تقريب", blur: "تغبيش", shadow: "ظل", img: "صورة مرفوعة" }; }], ["e", "الإيموجي"], ["file", "أو ارفع صورة", "file"], ["a", "الجواب"], ["alts", "إجابات مقبولة ثانية (افصل بـ |)"], ["l", "المستوى", "lvl"], ["tags", "الحزمة (اختياري)"]],
    pin: [["q", "السؤال"], ["lat", "خط العرض", "num"], ["lon", "خط الطول", "num"], ["v", "نافذة الخريطة", "sel", function () { return { sa: "السعودية", me: "الشرق الأوسط", eu: "أوروبا", af: "أفريقيا", as: "آسيا", am: "الأمريكتين", w: "العالم" }; }], ["sc", "المسافة المقبولة (كم)", "num"], ["l", "المستوى", "lvl"], ["tags", "الحزمة (اختياري)"]],
    draw: [["w", "الكلمة"], ["e", "رمز مرجعي"], ["l", "المستوى", "lvl"]],
    hl: [["mt", "القياس", "sel", function () { return HL_UI.metrics(); }], ["n", "الاسم"], ["v", "الرقم (أو ٣٫٥ مليون)", "num"], ["e", "رمز (إيموجي)"], ["s", "رابط المصدر", "url"], ["d", "تاريخ الرقم (مثل 2024)"]]
  };
  function itemText(t, x) {
    if (t === "quiz" || t === "num" || t === "pin") return x.q;
    if (t === "hl") return HL_UI.text(x);
    if (t === "price") return (x.ic || "") + " " + x.n + " — " + U.fmtNum(x.p) + " ريال";
    if (t === "snap") return (x.k === "img" ? "🖼️" : x.k === "photo" ? "📷" : x.k === "sound" ? "🔊" : x.e) + " " + x.a;
    return (x.e || "") + " " + x.w;
  }
  function dupKey(t, x) { return U.normSp(t === "hl" ? x.mt + " " + x.n : t === "price" ? x.n + " " + (x.spec || "") : t === "snap" ? x.a : t === "draw" ? x.w : x.q).replace(/ /g, ""); }
  function unlocked() { try { return sessionStorage.getItem("majlis_set_ok") === "1"; } catch (e) { return false; } }
  function vContent() {
    if (!unlocked()) return '<h2>🗂 لوحة المحتوى</h2><p>اكتبوا رمز الإعدادات (نفس رمز ⚙️ بالرئيسية)</p><div class="row"><input id="jw-pin" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="الرمز" dir="ltr"><button class="btn go" data-a="pin">فتح 🔓</button><button class="btn" data-a="close">إلغاء</button></div>' + (cmErr ? '<p class="error">' + esc(cmErr) + "</p>" : "");
    if (cmEdit) return vEdit();
    var TB = MAJLIS_TABS;
    return '<h2>🗂 المحتوى <small>كل شي هنا ينحفظ بهالجهاز، والجديد يبدأ مسودة لين تنشرونه</small></h2>' + TB.bar("jwc", C.TYPES.map(function (t) { return [t, TL[t]]; })) +
      (cmDup ? '<div class="jw-dup"><b>🧹 ' + (cmDup.length ? cmDup.length + " تكرار محتمل:" : "ما فيه تكرار ✅") + "</b>" + cmDup.slice(0, 6).map(function (d) { return '<span>' + esc(itemText(d.t, d.b)) + ' <button class="chip" data-a="chide" data-v="' + d.t + '" data-id="' + esc(d.b.id) + '">🙈 أخفِ المكرر</button></span>'; }).join("") + '<button class="chip ghost" data-a="cdupx">إغلاق</button></div>' : "") +
      '<div class="wsh-panes">' + C.TYPES.map(function (t) {
        var all = C.bank(t), q = U.normSp(cmQ), list = q ? all.filter(function (x) { return U.normSp(itemText(t, x)).indexOf(q) >= 0; }) : all;
        if (list.length > 160) list = list.filter(function (x) { return x._st !== "pub"; }).concat(list.filter(function (x) { return x._st === "pub"; })); /* (1.73) المسودات أول: القائمة تعرض ١٦٠ بس والجديد كان يضيع تحت */
        var pub = all.filter(function (x) { return x._st === "pub" && !x._hid && !(t === "price" && C.stale(x)); }).length;
        return '<div ' + TB.pane("jwc", t, "jw-cpane") + '><div class="jw-ctool"><input id="jwc-q-' + t + '" class="jwc-q" placeholder="🔎 بحث" value="' + esc(cmQ) + '" aria-label="بحث"><button class="chip" data-a="cnew" data-v="' + t + '">➕ جديد</button><span>' + all.length + " عنصر · " + pub + " باللعب</span>" + (t === "hl" && all.some(function (x) { return x._st !== "pub"; }) ? '<button class="chip" data-a="cpuball" data-v="hl">✅ انشر كل المسودات</button>' : "") + "</div>" +
          (t === "hl" ? HL_UI.reps(FH()) + (hlBad ? '<div class="jw-dup"><b>⬆ الاستيراد: انقبل ' + hlBad.ok + " وانرفض " + hlBad.bad.length + "</b>" + hlBad.bad.slice(0, 8).map(function (b) { return "<span>سطر " + b.i + (b.n ? " «" + esc(b.n) + "»" : "") + ": " + esc(b.why) + "</span>"; }).join("") + '<button class="chip ghost" data-a="hlbadx">إغلاق</button></div>' : "") + '<p class="hint3">كل رقم لازم له رابط مصدر وتاريخ. استيراد CSV بهالأعمدة: القياس، الاسم، الرقم، التاريخ، المصدر، إيموجي</p>' : "") +
          '<div class="jw-clist">' + list.slice(0, 160).map(function (x) {
            var badge = x._hid ? ["hid", "مخفي"] : x._st !== "pub" ? ["draft", "مسودة"] : t === "price" && C.stale(x) ? ["old", "⚠️ سعر قديم — حدّثوه"] : x._ed ? ["ed", "معدّل"] : x._b ? ["pub", "أصلي"] : ["pub", "منشور"];
            return '<div class="jw-crow' + (x._hid ? " hid" : "") + '"><span class="jw-badge b-' + badge[0] + '">' + badge[1] + '</span><span class="jw-ctx">' + esc(itemText(t, x)) + '</span><span class="jw-clv">' + (C.LV[x.l] || "") + "</span>" +
              '<button class="chip" data-a="cedit" data-v="' + t + '" data-id="' + esc(x.id) + '" aria-label="تعديل">✏️</button>' +
              (x._st !== "pub" ? '<button class="chip" data-a="cpub" data-v="' + t + '" data-id="' + esc(x.id) + '">✅ انشر</button>' : "") +
              '<button class="chip" data-a="chide" data-v="' + t + '" data-id="' + esc(x.id) + '">' + (x._hid ? "👁 أظهر" : "🙈 أخفِ") + "</button>" +
              (x._b ? (x._ed ? '<button class="chip" data-a="crev" data-v="' + t + '" data-id="' + esc(x.id) + '" aria-label="رجّع الأصل">↩️</button>' : "") : '<button class="chip" data-a="cdel" data-v="' + t + '" data-id="' + esc(x.id) + '" aria-label="حذف">🗑</button>') + "</div>";
          }).join("") + (list.length > 160 ? '<p class="hint3">اكتبوا بالبحث عشان تشوفون الباقي</p>' : "") + "</div></div>";
      }).join("") + "</div>" +
      '<div class="row"><button class="btn sm" data-a="cdup">🧹 فحص التكرار</button><button class="btn sm" data-a="cexp">⬇ تصدير</button><button class="btn sm" data-a="cimp">⬆ استيراد</button><input type="file" id="jwc-file" accept="application/json,.json,text/csv,.csv" hidden><button class="btn go" data-a="close">تم ✓</button></div>';
  }
  function vEdit() {
    var t = cmEdit.t, x = cmEdit.x || {}, F = FIELDS[t];
    var val = function (k) { if (cmEdit.raw && cmEdit.raw[k] != null) return cmEdit.raw[k]; if (t === "quiz" && /^o\d$/.test(k)) return (x.o || [])[+k.slice(1)] || ""; if (k === "alts") return (x.alts || []).join("|"); return x[k] == null ? "" : x[k]; };
    return '<h2>' + (cmEdit.id ? "✏️ تعديل" : "➕ جديد") + " · " + TL[t].replace(/<[^>]+>/g, "") + "</h2>" + '<div class="jw-form">' + F.map(function (f) {
      var k = f[0], id = "jwf-" + k, v = val(k), inp;
      if (f[2] === "sel") { var o = f[3](); inp = '<select id="' + id + '">' + Object.keys(o).map(function (ok) { return '<option value="' + esc(ok) + '"' + (String(v) === ok ? " selected" : "") + ">" + esc(o[ok]) + "</option>"; }).join("") + "</select>"; }
      else if (f[2] === "lvl") inp = '<select id="' + id + '">' + [1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (+v === n || (!v && n === 2) ? " selected" : "") + ">" + C.LV[n] + "</option>"; }).join("") + "</select>";
      else if (f[2] === "file") inp = '<input id="' + id + '" type="file" accept="image/*">' + (x.k === "img" && x.e ? '<img class="jw-thumb" src="' + esc(x.e) + '" alt="الصورة الحالية" loading="lazy" decoding="async">' : "");
      else inp = '<input id="' + id + '" ' + (f[2] === "num" ? 'inputmode="decimal" dir="ltr"' : f[2] === "url" ? 'type="url" dir="ltr"' : f[2] === "date" ? 'type="date"' : "") + ' value="' + esc(f[2] === "date" && !v ? new Date().toISOString().slice(0, 10) : k === "e" && x.k === "img" ? "" : v) + '">';
      return '<label class="field"><span class="label">' + f[1] + "</span>" + inp + "</label>";
    }).join("") + "</div>" + (cmErr ? '<p class="error">' + esc(cmErr) + "</p>" : "") +
      '<div class="row">' + (cmEdit.id ? '<button class="btn go" data-a="csave">💾 حفظ</button>' : '<button class="btn go" data-a="csave" data-v="pub">✅ حفظ ونشر</button><button class="btn" data-a="csave" data-v="draft">💾 مسودة</button>') + '<button class="btn" data-a="cback">رجوع</button></div>';
  }
  function readForm() {
    var t = cmEdit.t, x = {}, g = function (k) { var e = document.getElementById("jwf-" + k); return e ? String(e.value || "").trim() : ""; };
    FIELDS[t].forEach(function (f) { var k = f[0]; if (f[2] === "file") return; x[k] = g(k); });
    if (t === "quiz") { x.o = [x.o0, x.o1, x.o2, x.o3]; delete x.o0; delete x.o1; delete x.o2; delete x.o3; if (!x.q || x.o.some(function (o) { return !o; })) return "اكتبوا السؤال والأربع خيارات"; if (x.o.map(U.normSp).some(function (o, i, a) { return a.indexOf(o) !== i; })) return "الخيارات لازم تختلف"; }
    if (t === "num") { x.a = U.parseNum(x.a); x.r = U.parseNum(x.r) || 0; if (!x.q || !isFinite(x.a)) return "اكتبوا السؤال وجواب رقمي"; if (x.t === "abs" && !(x.r > 0)) x.r = Math.max(1, Math.abs(x.a) * 0.1); }
    if (t === "price") { x.p = U.parseNum(x.p); if (!x.n || !(x.p > 0)) return "اكتبوا المنتج وسعره"; if (!x.src) return "المصدر مطلوب — ما نحط سعر بدون مصدر"; if (x.url && !/^https?:\/\//.test(x.url)) return "الرابط لازم يبدأ بـ https://"; var d = Date.parse(x.ck); if (!d || d > Date.now() + 864e5) return "تاريخ التحقق غلط"; if (!x.ic) x.ic = "🛒"; }
    if (t === "snap") { x.alts = x.alts ? x.alts.split("|").map(function (s) { return s.trim(); }).filter(Boolean) : []; if (x.k === "img") { x.e = cmEdit.img || (cmEdit.x && cmEdit.x.k === "img" ? cmEdit.x.e : ""); if (!x.e) return "ارفعوا صورة"; } else if (!x.e) return "اكتبوا إيموجي أو ارفعوا صورة"; if (!x.a) return "الجواب مطلوب"; }
    if (t === "pin") { x.lat = U.parseNum(x.lat); x.lon = U.parseNum(x.lon); x.sc = U.parseNum(x.sc) || 300; if (!x.q || !(x.lat >= -90 && x.lat <= 90) || !(x.lon >= -180 && x.lon <= 180)) return "اكتبوا السؤال وإحداثيات صحيحة"; }
    if (t === "draw" && !x.w) return "الكلمة مطلوبة";
    if (t === "hl") { x.v = JW_HL.parse(x.v); var hw = JW_HL.check(x, (window.HL_DATA || {}).m || {}); if (hw) return hw; } else x.l = +x.l || 2;
    var key = dupKey(t, x), dup = C.bank(t).filter(function (y) { return y.id !== cmEdit.id && dupKey(t, y) === key; })[0];
    if (dup) return "موجود من قبل: «" + itemText(t, dup) + "»";
    return x;
  }
  function vScores() {
    var s = S();
    return '<h2>✏️ تعديل النقاط</h2><div class="jw-adj">' + C.liveTeams().map(function (i) { var t = C.tInfo(i); return '<div class="jw-adr" style="--c:' + t.color + '"><b>' + TI(t) + " " + esc(t.name) + "</b><em>" + t.score + "</em>" + [-10, -5, 5, 10].map(function (d) { return '<button class="chip" data-a="adj" data-v="' + i + ":" + d + '">' + (d > 0 ? "+" : "−") + Math.abs(d) + "</button>"; }).join("") + "</div>"; }).join("") + "</div>" +
      '<div class="jw-log"><b>📝 السجل</b>' + ((s.log || []).slice(-8).reverse().map(function (l) { var d = new Date(l.at); return "<span>" + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + " · " + (l.t >= 0 ? esc(C.tLabel(l.t)) + " " + (l.d > 0 ? "+" : "") + l.d + " (" + esc(l.why) + ")" : esc(l.why)) + "</span>"; }).join("") || "<span>ما فيه تعديلات</span>") + "</div>" +
      '<div class="row"><button class="btn go" data-a="close">تم ✓</button></div>';
  }
  /* (1.53) ⚙️ إعدادات اللعبة: الباركود + تعديل النقاط/إعادة الجولة/إنهاء + تعديل الفرق (إخراج لاعب وإدخال لاعب) */
  function vGame() {
    var s = S(), N = C.nT(), so = C.solo(), url = joinUrl(), teams = "";
    var rowOf = function (p) {
      return '<div class="jw-m' + (p.online ? "" : " off") + '"><span class="pav">' + AV(p.av) + "</span><b>" + esc(p.name) + (p.tv ? " 📺" : "") + "</b>" +
        (so ? "" : '<button class="jw-ib" data-a="team" data-id="' + esc(p.id) + '" aria-label="انقل ' + esc(p.name) + ' لفريق ثاني">⇄</button>') +
        '<button class="jw-ib kick" data-a="kick" data-id="' + esc(p.id) + '" aria-label="إخراج ' + esc(p.name) + '">✕</button></div>';
    };
    if (so) teams = '<div class="jw-team" style="--c:#0f766e"><h3><span>اللاعبين</span><small>' + s.players.length + '</small></h3><div class="jw-ml">' + s.players.map(rowOf).join("") + "</div></div>";
    else for (var i = 0; i < N; i++) {
      var t = C.tInfo(i), ms = C.members(i);
      teams += '<div class="jw-team" style="--c:' + t.color + '"><h3><span>' + TI(t) + " " + esc(t.name) + "</span><small>" + ms.length + '</small></h3><div class="jw-ml">' + (ms.length ? ms.map(rowOf).join("") : '<p class="jw-empty jw-slot">فاضي</p>') + "</div></div>";
    }
    var opts = ""; if (!so) for (var j = 0; j < N; j++) opts += '<option value="' + j + '">' + esc(C.tInfo(j).name) + "</option>";
    return '<h2>⚙️ إعدادات اللعبة</h2><div class="jw-gm">' +
      '<div class="jw-gm-q"><div class="qr">' + qrSvg(url) + '</div><div class="codebig">' + s.code.split("").map(function (c) { return "<i>" + c + "</i>"; }).join("") + '</div><p class="howjoin">📱 لاعب جديد يمسح الباركود ويدخل</p></div>' +
      '<div class="jw-gm-m"><div class="jw-gm-a"><button class="btn" data-a="scores">✏️ تعديل النقاط</button>' + (s.phase !== "intro" ? '<button class="btn" data-a="redo">🔁 إعادة الجولة</button>' : "") + '<button class="btn" data-a="end">✕ إنهاء اللعبة</button></div>' +
      '<h3 class="jw-gm-h">👥 ' + (so ? "اللاعبين" : "الفرق") + '</h3><div class="jw-teams c' + (so ? 1 : Math.min(N, 3)) + '">' + teams + "</div>" +
      '<div class="jw-tvadd"><label for="jw-tvname">➕ لاعب جديد بدون جوال (يلعب من التلفزيون)</label><div class="row"><input id="jw-tvname" maxlength="16" autocomplete="off" placeholder="الاسم">' + (so ? "" : '<select id="jw-tvteam" aria-label="الفريق">' + opts + "</select>") + '<button class="btn sm" data-a="tvadd">➕ أضف</button></div></div></div></div>' +
      '<div class="row"><button class="btn go" data-a="close">تم ✓</button></div>';
  }
  function vModal() {
    if (!modal) return "";
    var inner = modal === "settings" ? vSettings() : modal === "tnames" ? vTNames() : modal === "content" ? vContent() : modal === "scores" ? vScores() : modal === "game" ? vGame() :
      modal === "end" ? '<h2>إنهاء الجلسة؟</h2><p>تنعرض النتيجة النهائية الحين.</p><div class="row"><button class="btn go" data-a="end-yes">إنهاء وعرض النتائج</button><button class="btn" data-a="close">إلغاء</button></div>' :
      modal === "redo" ? '<h2>إعادة الجولة؟</h2><p>تنشال نقاط هذي الجولة ويطلع محتوى جديد.</p><div class="row"><button class="btn go" data-a="redo-yes">إعادة</button><button class="btn" data-a="close">إلغاء</button></div>' : "";
    var tabbed = modal === "settings" || (modal === "content" && unlocked() && !cmEdit);
    return '<div class="modal-back" data-a="close-back"><div class="modal' + (tabbed ? " tabbed" : "") + (modal === "content" ? " jw-cm" : "") + '" role="dialog" aria-modal="true">' + inner + "</div></div>";
  }

  /* ================= الرسم ================= */
  /* (1.45) لاعبين التلفزيون (بدون جوال) يلعبون كل الألعاب بجوال افتراضي: زر «🎮 الاسم» تحت يفتح شاشة جواله فوق التلفزيون */
  var vpId = "";
  function vpList() { var s = S(); return s.phase === "play" && C.cur() !== "year" ? s.players.filter(function (p) { return p.tv && p.online; }) : []; }
  function vpDone(p) {
    var s = S(), a = s.ans || {}, g = GM[C.cur()];
    if (g && g.mode === "lead") return !!a["t" + p.team];
    if (s.qa && s.qa[s.stage] && s.qa[s.stage][p.id]) return true;
    return !!a[p.id] && !(C.cur() === "fd1" && !a[p.id].done);
  }
  function vpDock() {
    var l = vpList(); if (!l.length) return "";
    return '<span class="jw-vpd"><small>📺 بدون جوال:</small>' + l.map(function (p) {
      var d = vpDone(p);
      return '<button class="btn sm' + (d ? "" : " go") + '" data-a="vp" data-v="' + U.esc(p.id) + '">' + (d ? "✅ " : "🎮 ") + U.esc(p.name) + "</button>";
    }).join("") + "</span>";
  }
  function vpOpen(id) {
    var s = S(), p = C.player(id); if (!p || !p.tv) return;
    vpClose(); vpId = id;
    var src = "jawlat.html?room=" + encodeURIComponent(s.code) + "&tvp=" + encodeURIComponent(id) + "&tvn=" + encodeURIComponent(p.name) + "&tva=" + encodeURIComponent(p.av || "");
    var w = document.createElement("aside"); w.id = "jw-vp"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-label", "جوال " + p.name);
    w.innerHTML = '<span class="vp-in"><span class="vp-h"><b>🎮 دور ' + U.esc(p.name) + ' — جاوب هنا وكأنه جوالك</b><button class="btn sm go" data-vpx="1">✓ رجوع للتلفزيون</button></span>' +
      '<iframe id="jw-vpf" title="جوال ' + U.esc(p.name) + '" src="' + src + '"></iframe></span>';
    document.body.appendChild(w);
    w.addEventListener("click", function (e) { if (e.target === w || (e.target.closest && e.target.closest("[data-vpx]"))) vpClose(); });
    var f = w.querySelector("iframe"); f.addEventListener("load", function () { try { f.focus(); } catch (e) {} });
  }
  function vpClose() { var w = document.getElementById("jw-vp"); if (w) w.parentNode.removeChild(w); vpId = ""; render(); }
  C.setTvSink(function (id, m) { var f = document.getElementById("jw-vpf"); if (f && id === vpId && f.contentWindow) f.contentWindow.postMessage({ jwtv: 2, to: id, m: m }, "*"); });
  function render() {
    if (!S().paused) held = false;
    var s = S(), hm = homeNow(), v = hm ? vHome : { lobby: vLobby, intro: vIntro, ready: vReady, play: vPlay, reveal: vReveal, board: vBoard, final: vFinal }[s.phase] || vLobby, html;
    try { html = (C.newer() ? '<div class="jw-upd" role="alert">🔄 الجوالات على نسخة أحدث من التلفزيون — حدّثوا هالصفحة (اللعب محفوظ) <button class="btn sm go" data-a="reload">🔄 حدّث</button></div>' : "") + topbar() + '<main class="screen">' + v() + "</main>" + hostbar() + vModal() + (s.paused && !hm ? '<div class="paused">⏸ متوقف مؤقتاً<button class="btn go big" data-a="pause">▶ استئناف</button></div>' : ""); }
    catch (e) { console.error(e); s.phase = "lobby"; html = topbar() + '<main class="screen">' + vLobby() + "</main>"; }
    var focusId = document.activeElement && document.activeElement.id, tvn0 = $("#jw-tvname"), tvv = tvn0 ? tvn0.value : "";
    document.body.setAttribute("data-jw", hm ? "lobby" : s.phase + (C.cur() && s.phase !== "lobby" ? " " + C.cur() : ""));
    (window.MAJLIS_PAINT || function (r, h) { r.innerHTML = h; })($("#app"), html, s.phase === "lobby" && modal ? modal : "");
    if (window.WH_UI) WH_UI.mount();
    if (tvv) { var tvn1 = $("#jw-tvname"); if (tvn1) tvn1.value = tvv; }
    if (focusId) { var f = document.getElementById(focusId); if (f) f.focus(); }
    if (s.phase === "play" && C.cur() === "year" && !modal && (!document.activeElement || document.activeElement === document.body)) { var yr0 = $("#jw-yrng"); if (yr0) yr0.focus(); }
    countUp(); if (window.HL_UI) HL_UI.count();
  }
  function countUp() {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    [].forEach.call(document.querySelectorAll(".jw-cnt:not([data-done])"), function (el) {
      el.setAttribute("data-done", "1"); var a = +el.getAttribute("data-from"), b = +el.getAttribute("data-to"); if (a === b) return;
      var t0 = performance.now() + 400; (function f(now) { var k = Math.max(0, Math.min(1, (now - t0) / 1100)); el.textContent = Math.round(a + (b - a) * (1 - Math.pow(1 - k, 3))); if (k < 1 && el.isConnected) requestAnimationFrame(f); })(t0);
    });
  }
  function status() { var el = $("#net"); if (el) el.textContent = statusText(); }
  var toastT;
  function toast(msg) { AU.toast(msg, { selector: "#toast", ms: 3200 }); }

  /* ================= الأوامر ================= */
  function act(a, v, id, el) {
    var s = S(), st = s.settings;
    switch (a) {
      case "start": C.startSession(); break;
      case "vp": vpOpen(v); break;
      case "open":
        if (homeNow() && s.phase !== "lobby") { // «لعبة جديدة» وفيه لعبة موقّفة: ضغطة ثانية تأكد
          if (Date.now() - sureNew > 4000) { sureNew = Date.now(); toast("اضغطوا مرة ثانية: اللعبة الموقّفة تنتهي وتبدأ جديدة"); break; }
          sureNew = 0; held = false; s.paused = false; s.phase = "lobby"; s.timer = null; C.save(); C.broadcast();
        }
        atHome = false; C.openRoom(); render(); break;
      case "openroom": C.openRoom(); render(); break;
      case "tohome": toHome(); break;
      case "resume": held = false; C.openRoom(); C.hold(false); render(); break;
      case "settings": modal = "settings"; errMsg = ""; render(); break;
      case "gamesset": if (window.MAJLIS_TABS) MAJLIS_TABS.set("jw", "games"); modal = "settings"; errMsg = ""; render(); break;
      case "solo": if (!C.setSolo(v === "1")) toast(C.locked() ? "🏆 الطريقة من بطولة ألعاب" : "تتغير قبل البداية بس"); render(); C.broadcast(); break;
      case "tnames": if (C.locked()) { toast("🏆 أسماء الفرق من بطولة ألعاب"); break; } modal = "tnames"; render(); var f0 = document.getElementById("jw-tn0"); if (f0) f0.focus(); break;
      case "reload": location.reload(); break;
      case "content": modal = "content"; cmEdit = null; cmErr = ""; cmDup = null; render(); setTimeout(function () { var p = $("#jw-pin"); if (p) p.focus(); }, 30); break;
      case "close": case "close-back":
        if (modal === "settings" && !C.plan().length) { errMsg = "اختاروا لعبة وحدة على الأقل"; render(); return; }
        if (modal === "content" && cmEdit && a === "close-back") return;
        modal = null; cmEdit = null; render(); break;
      case "gon": if (st.off[v]) delete st.off[v]; else st.off[v] = true; errMsg = ""; C.save(); render(); break;
      case "gall": st.off = {}; C.save(); render(); break;
      case "gup": case "gdn": var gi = st.games.indexOf(v), gj = gi + (a === "gup" ? -1 : 1); if (gi >= 0 && gj >= 0 && gj < st.games.length) { st.games[gi] = st.games[gj]; st.games[gj] = v; C.save(); render(); setTimeout(function () { var b = document.querySelector('[data-a="' + a + '"][data-v="' + v + '"]:not([disabled])'); if (b) b.focus(); }, 20); } break;
      case "lvl": st.lvl = +v; C.save(); render(); break;
      case "rounds": st.rounds = +v; C.save(); render(); break;
      case "len": st.len = v === "full" ? "full" : "quick"; C.save(); render(); break;
      case "pace": st.pace = +v; C.save(); render(); break;
      case "yrN": case "yrSec": case "yrMin": case "yrFrom": st[a] = +v; C.save(); render(); break;
      case "yrTimer": st.yrTimer = v; C.save(); render(); break;
      case "fdLvl": case "fdSec": case "fdLen": case "whLvl": case "whSec": case "whLen": case "whClip": case "whRad": st[a] = +v; C.save(); render(); break;
      case "hlCat": var hc = st.hlCats.indexOf(v); if (hc >= 0) st.hlCats.splice(hc, 1); else st.hlCats.push(v); if (st.hlCats.length === ((window.HL_DATA || {}).cats || []).length) st.hlCats = []; C.save(); render(); break;
      case "hlClose": case "hlSure": st[a] = !st[a]; C.save(); render(); break;
      case "hlrep": C.hlReport(id); break;
      case "hlrepx": C.hlRepDone(id); render(); break;
      case "hlbadx": hlBad = null; render(); break;
      case "whMode": case "whCont": case "whTheme": st[a] = String(v); C.save(); render(); break;
      case "yrGroup": st.yrGroup = !st.yrGroup; C.save(); render(); break;
      case "tvadd": var tn = $("#jw-tvname"), tt = $("#jw-tvteam"), np = tn && C.addTv(tn.value, tt ? +tt.value : undefined); if (np) { tn.value = ""; C.save(); render(); C.broadcast(); toast("📺 " + np.name + " " + (window.MAJLIS_G ? MAJLIS_G.t(np.name, false, "انضاف ويلعب", "انضافت وتلعب", "انضافوا ويلعبون", "انضافن ويلعبن") : "انضاف ويلعب") + " على التلفزيون"); var t2 = $("#jw-tvname"); if (t2) t2.focus(); } else if (tn && tn.value.trim()) toast("الاسم موجود أو الخانات مليانة"); break;
      case "yr-step": if (s.yr) { var nv = Math.max(s.yr.lo, Math.min(s.yr.hi, (s.yr.val || 0) + (+v || 0))); yrSync(nv); } break;
      case "yr-opt": if (s.yr && +v >= s.yr.lo && +v <= s.yr.hi) { yrSync(+v); render(); } break;
      case "yr-ok": var yn = $("#jw-ynum"), yv = yn ? yn.value : s.yr && s.yr.val; if (!String(yv).trim() || !(+yv >= s.yr.lo && +yv <= s.yr.hi)) { yrSync(yv, "num"); var er0 = $("#jw-yerr"); if (er0) er0.textContent = "⚠️ اكتبوا سنة بين " + s.yr.lo + " و" + s.yr.hi; return; } C.yrOk(yv); setTimeout(function () { var rg = $("#jw-yrng"); if (rg && C.cur() === "year" && S().phase === "play") rg.focus(); }, 0); break;
      case "yr-fail": C.yrFail(v); break;
      case "penalty": case "bonus": st[a] = !st[a]; C.save(); render(); break;
      case "duel": st.duel = v === "1"; C.save(); render(); break;
      case "revenge": C.revenge(); break;
      case "pack": st.pack = v || ""; C.save(); render(); break;
      case "teamsN": st.teamsN = +v; C.ensureTeams(); s.players.forEach(function (p, i) { p.team = i % st.teamsN; }); s.teams.forEach(function (t) { t.lead = ""; }); C.ensureTeams(); C.save(); render(); C.broadcast(); break;
      case "newcode": s.code = C.newRoomCode(); s.players = []; C.ensureRoomKey(true); s.teams.forEach(function (t) { t.lead = ""; }); C.save(); C.openRoom(); C.startNet(); modal = null; render(); toast("غرفة جديدة — امسحوا الرمز من جديد"); break;
      case "shuffle": var ps = s.players.slice(); for (var i = ps.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), tmp = ps[i]; ps[i] = ps[j]; ps[j] = tmp; } ps.forEach(function (p, i2) { p.team = i2 % st.teamsN; }); s.teams.forEach(function (t) { t.lead = ""; }); C.ensureTeams(); C.save(); render(); C.broadcast(); break;
      case "kick": kickPlayer(id); break;
      case "team": var tp = C.player(id); if (tp) { tp.team = (tp.team + 1) % st.teamsN; C.ensureTeams(); if (!s.teams[tp.team].lead) s.teams[tp.team].lead = tp.id; C.save(); render(); C.broadcast(); } break;
      case "lead": var lp = C.player(id); if (lp) { s.teams[lp.team].lead = lp.id; C.save(); render(); C.broadcast(); toast("👑 " + lp.name + " قائد " + C.tInfo(lp.team).name); } break;
      case "pause": if (!s.timer && !s.paused) return; C.hold(!s.paused); break;
      case "skip": if (s.paused) C.hold(false); C.advance(); break;
      case "gmenu": modal = "game"; render(); break;
      case "redo": modal = "redo"; render(); break;
      case "redo-yes": modal = null; C.redoRound(); break;
      case "scores": modal = "scores"; render(); break;
      case "adj": var pr = String(v).split(":"); C.adjust(+pr[0], +pr[1]); break;
      case "end": modal = "end"; render(); break;
      case "end-yes": modal = null; C.go("final"); break;
      case "findet": finDet = !finDet; render(); break;
      case "again": finDet = false; C.startSession(); break;
      case "lobby": atHome = C.solo(); s.phase = "lobby"; s.timer = null; C.save(); render(); C.broadcast(); break;
      case "sound": st.sound = !st.sound; C.save(); render(); break;
      case "fs": try { if (isFs()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { var fe = document.documentElement, rq = fe.requestFullscreen || fe.webkitRequestFullscreen, pr = rq && rq.call(fe); if (pr && pr.catch) pr.catch(function () { toast("المتصفح ما سمح بالشاشة الكاملة — جرّبوا F11"); }); } } catch (err) {} break;
      case "replay": snapSound(); break;
      case "ovr": if (s.phase === "reveal" && s.res && s.res.k === "snap") { var r0 = s.res.t[v]; if (r0 && r0.v) { var nr = JSON.parse(JSON.stringify(s.res)); nr.t[v].ok = !r0.ok; nr.t[v].pts = nr.t[v].ok ? [100, 70, 40][r0.stage || 0] : 0; s.log.push({ at: Date.now(), t: +v, d: nr.t[v].pts - r0.pts, why: "تصحيح اللقطة" }); C.applyRes(nr); C.save(); render(); C.broadcast(); } } break;
      case "tie-round": if (s.phase === "final" && (s.tbN || 0) < 2 && resKind((function () { var L0 = C.leaders(); return L0[0] ? (C.duel() ? L0[0].gw : L0[0].score) : 0; })(), C.leaders().length, (s.hist || []).length > 0) === "tie") { var ty = tieYear(); s.tbN = (s.tbN || 0) + 1; s.tie = null; s.planN = s.planN || s.plan.length; s.plan = s.plan.concat([ty ? "year" : "num"]); s.gi = s.plan.length - 1; s.ri = 0; s.tbRound = true; if (ty && s.yr) s.yr.tbId = null; C.go("ready"); toast(ty ? "⚔️ صورة الحسم! الأقرب للسنة ياخذها" : "⚔️ سؤال الحسم! القادة يرسلون الرقم"); } break;
      case "tie-stat": case "tie-share": (function () {
        var L = C.leaders();
        if (resKind(L[0] ? (C.duel() ? L[0].gw : L[0].score) : 0, L.length, (s.hist || []).length > 0) !== "tie") { render(); return; } // صفر/لا جولة: لا حسم ولا فوز مشترك
        if (a === "tie-share") s.tie = { note: "🤝 تعادل — الفوز مشترك بين " + L.map(function (x) { return x.name; }).join(" و ") };
        else { var d = MAJLIS_TIE.decide(L, function (x) { return x.name; }, [{ label: "أكثر جولات فوز", get: function (x) { return (s.rwin || {})[x.i] || 0; } }]); s.tie = { note: d.note, winKey: d.winner ? d.winner.i : null, winnerName: d.winner ? d.winner.name : null }; }
        s.recorded = 0; C.record(); if (s.tie.winKey != null) { sfx.win(); confetti(true); }
        C.save(); render(); C.broadcast(); })(); break;
      /* لوحة المحتوى */
      case "pin": var pin = $("#jw-pin"); if (pin && pin.value === "1234") { try { sessionStorage.setItem("majlis_set_ok", "1"); } catch (e) {} cmErr = ""; } else cmErr = "الرمز غلط"; render(); break;
      case "cnew": cmEdit = { t: v, id: null, x: v === "price" ? { ck: new Date().toISOString().slice(0, 10) } : v === "num" ? { t: "ratio" } : v === "pin" ? { v: "sa", sc: 150 } : v === "snap" ? { k: "zoom" } : v === "quiz" ? { c: "gen" } : {} }; cmErr = ""; render(); break;
      case "cedit": var ex = C.bank(v).filter(function (x) { return x.id === id; })[0]; if (ex) { cmEdit = { t: v, id: id, x: ex, b: !!ex._b }; cmErr = ""; render(); } break;
      case "cback": cmEdit = null; cmErr = ""; render(); break;
      case "csave": (function () {
        cmEdit.raw = {}; FIELDS[cmEdit.t].forEach(function (f) { var e = f[2] === "file" ? null : document.getElementById("jwf-" + f[0]); if (e) cmEdit.raw[f[0]] = e.value; }); // لو طلع خطأ ما تنمسح الكتابة
        var x = readForm(); if (typeof x === "string") { cmErr = x; render(); return; }
        var c = C.custom(), t = cmEdit.t;
        if (cmEdit.id && t === "hl") C.hlRepDone(cmEdit.id); // انعدّل الرقم: البلاغ خلص
        if (cmEdit.id && cmEdit.b) { c.edit[cmEdit.id] = x; }
        else if (cmEdit.id) { c.add[t] = c.add[t].map(function (y) { return y.id === cmEdit.id ? Object.assign({ id: y.id, st: y.st }, x) : y; }); }
        else { x.id = "c" + t.charAt(0) + Date.now().toString(36); x.st = v === "pub" ? "pub" : "draft"; c.add[t].push(x); }
        C.saveCustom(c); toast(cmEdit.id ? "💾 انحفظ" : x.st === "pub" ? "✅ انضاف وصار باللعب" : "💾 انحفظ مسودة — انشروه لما تراجعونه"); cmEdit = null; cmErr = ""; render();
      })(); break;
      case "cpub": var c1 = C.custom(); c1.add[v] = c1.add[v].map(function (y) { if (y.id === id) y.st = "pub"; return y; }); C.saveCustom(c1); render(); break;
      case "cpuball": var c5 = C.custom(); c5.add[v].forEach(function (y) { y.st = "pub"; }); C.saveCustom(c5); render(); toast("✅ انتشرت كل المسودات"); break;
      case "chide": var c2 = C.custom(); if (c2.hide[id]) delete c2.hide[id]; else c2.hide[id] = 1; C.saveCustom(c2); if (cmDup) cmDup = cmDup.filter(function (d) { return d.b.id !== id; }); render(); break;
      case "cdel": var c3 = C.custom(); c3.add[v] = c3.add[v].filter(function (y) { return y.id !== id; }); delete c3.hide[id]; C.saveCustom(c3); render(); break;
      case "crev": var c4 = C.custom(); delete c4.edit[id]; C.saveCustom(c4); render(); break;
      case "cdup": cmDup = []; C.TYPES.forEach(function (t) { var seen = {}; C.bank(t).forEach(function (x) { if (x._hid) return; var k = dupKey(t, x); if (seen[k]) cmDup.push({ t: t, a: seen[k], b: x }); else seen[k] = x; }); }); render(); break;
      case "cdupx": cmDup = null; render(); break;
      case "cexp": try { var blob = new Blob([JSON.stringify(Object.assign({ app: "jawlat", v: 1 }, C.custom()), null, 1)], { type: "application/json" }), u = URL.createObjectURL(blob), la = document.createElement("a"); la.href = u; la.download = "jawlat-content.json"; document.body.appendChild(la); la.click(); la.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000); toast("⬇ انحفظ ملف المحتوى"); } catch (e) { toast("ما قدرنا نصدّر"); } break;
      case "cimp": var fi = $("#jwc-file"); if (fi) fi.click(); break;
    }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]"); if (!b || b.disabled) return;
    var a = b.getAttribute("data-a"); if (a === "close-back" && e.target !== b) return;
    if (e.detail > 1 && /^(skip|pause|start|again|revenge|tie-round|tie-share|tie-stat|end-yes|redo-yes)$/.test(a)) return; // نقرة مزدوجة لا تقدّم الحالة مرتين
    act(a, b.getAttribute("data-v"), b.getAttribute("data-id"), b);
  });
  document.addEventListener("input", function (e) { if (e.target.getAttribute && e.target.hasAttribute("data-tn")) { C.setTName(+e.target.getAttribute("data-tn"), e.target.value); C.broadcast(); return; } });
  document.addEventListener("input", function (e) { if (e.target.id === "jw-yrng") yrSync(e.target.value, "rng"); else if (e.target.id === "jw-ynum") yrSync(e.target.value, "num"); });
  document.addEventListener("error", function (e) { var t = e.target; if (t && t.classList && t.classList.contains("jw-yimg") && !t.classList.contains("rev")) act("yr-fail", t.getAttribute("data-id")); }, true);
  document.addEventListener("input", function (e) { if (e.target.classList && e.target.classList.contains("jwc-q")) { cmQ = e.target.value; render(); } });
  document.addEventListener("change", function (e) {
    var s = S();
    if (e.target.id === "join-base") { s.settings.joinBase = e.target.value.trim(); C.save(); }
    if (e.target.id === "jwf-file" && e.target.files && e.target.files[0]) shrink(e.target.files[0], function (url) { if (!cmEdit) return; cmEdit.img = url; var k = $("#jwf-k"); if (k) k.value = "img"; toast(url ? "🖼️ الصورة جاهزة — احفظوا" : "ما قدرنا نقرا الصورة"); });
    if (e.target.id === "jwc-file" && e.target.files && e.target.files[0]) {
      var fr = new FileReader(); fr.onload = function () {
        if (!/^\s*[{[]/.test(fr.result)) { // (1.73) CSV لأرقام «فوق ولا تحت؟»: اللي ناقصه مصدر أو تاريخ ينرفض، والمقبول يدخل مسودة
          var hr = JW_HL.fromCsv(fr.result, (window.HL_DATA || {}).m || {}), hc1 = C.custom(), hk = {}, hn = 0; C.bank("hl").forEach(function (x) { hk[dupKey("hl", x)] = 1; });
          hr.ok.forEach(function (x, i) { var dk = dupKey("hl", x); if (hk[dk]) { hr.bad.push({ i: "—", n: x.n, why: "موجود من قبل" }); return; } hk[dk] = 1; x.id = "ch" + Date.now().toString(36) + i; x.st = "draft"; hc1.add.hl.push(x); hn++; });
          C.saveCustom(hc1); hlBad = { ok: hn, bad: hr.bad }; if (window.MAJLIS_TABS) MAJLIS_TABS.set("jwc", "hl"); render(); toast("⬆ انضاف " + hn + " مسودة" + (hr.bad.length ? " وانرفض " + hr.bad.length : "")); return;
        }
        try {
          var d = JSON.parse(fr.result), c = C.custom(), n = 0; if (!d || typeof d !== "object") throw 0;
          C.TYPES.forEach(function (t) { (d.add && Array.isArray(d.add[t]) ? d.add[t] : []).forEach(function (x) { if (!x || typeof x !== "object" || typeof x.id !== "string") return; c.add[t] = c.add[t].filter(function (y) { return y.id !== x.id; }); x.st = x.st === "pub" ? "pub" : "draft"; c.add[t].push(x); n++; }); });
          ["edit", "hide"].forEach(function (k) { if (d[k] && typeof d[k] === "object") Object.keys(d[k]).forEach(function (id) { c[k][id] = d[k][id]; n++; }); });
          C.saveCustom(c); toast("⬆ انضاف " + n + " — راجعوا المسودات وانشروها"); render();
        } catch (er) { toast("الملف مو ملف محتوى «لمّة»"); }
      }; fr.readAsText(e.target.files[0]);
    }
  });
  function shrink(file, cb) {
    var fr = new FileReader(); fr.onload = function () {
      var img = new Image(); img.onload = function () { try { var k = Math.min(1, 640 / Math.max(img.width, img.height)), cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); cb(cv.toDataURL("image/jpeg", 0.78)); } catch (e) { cb(""); } };
      img.onerror = function () { cb(""); }; img.src = fr.result;
    }; fr.readAsDataURL(file);
  }
  document.addEventListener("keydown", function (e) {
    var s = S();
    if (e.target.id === "jw-pin" && e.key === "Enter") { e.preventDefault(); act("pin"); return; }
    if (e.target.id === "jw-tvname" && e.key === "Enter") { e.preventDefault(); act("tvadd"); return; }
    if (C.cur() === "year" && s.phase === "play" && !modal && s.yr && !s.paused) { // الريموت: ⬅️➡️ سنة · PgUp/PgDn عشر · ⬇️ التأكيد · Enter يأكد
      var yid = e.target.id, inY = yid === "jw-yrng" || yid === "jw-ynum" || yid === "jw-yok" || e.target === document.body;
      if (inY) {
        var dx = { ArrowRight: 1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
        if (dx && yid !== "jw-yok") { if (yid === "jw-ynum" && /Arrow/.test(e.key)) return; e.preventDefault(); act("yr-step", dx); return; }
        if (e.key === "Enter" && yid !== "jw-yok") { e.preventDefault(); act("yr-ok"); return; }
        if (e.key === "ArrowDown" && yid !== "jw-yok") { e.preventDefault(); var ok = $("#jw-yok"); if (ok) ok.focus(); return; }
        if (e.key === "ArrowUp" && yid === "jw-yok") { e.preventDefault(); var rg = $("#jw-yrng"); if (rg) rg.focus(); return; }
      }
    }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === "Escape" && vpId) { vpClose(); return; }
    if (homeNow() && e.key !== "Escape") return;
    if (e.key === "Escape" && modal) { modal = null; cmEdit = null; render(); }
    else if (e.key === " " && !e.repeat && s.phase !== "lobby" && s.phase !== "final" && !modal) { e.preventDefault(); act("pause"); }
    else if ((e.key === "n" || e.key === "N") && !e.repeat && s.phase !== "lobby" && s.phase !== "final" && !modal) { e.preventDefault(); act("skip"); }
  });

  /* ================= الأصوات (مركّبة، بدون ملفات) ================= */
  var AC = null;
  function ac() { if (!S().settings.sound) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC.state === "running" ? AC : null; } catch (e) { return null; } }
  document.addEventListener("pointerdown", function () { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch (e) {} });
  function tone(f, d, at, type, vol) { if (S().settings.sound) AU.tone(f, d, type, vol || 0.15, at); }
  function slide(f1, f2, d, type, vol, at) { var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return; vol = (vol || 0.15) * _g; var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (at || 0); o.type = type || "sine"; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.15, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.05); }
  var sfx = {
    join: function () { tone(660, 0.12, 0, "triangle"); tone(990, 0.15, 0.08, "triangle"); },
    ready: function () { [0, 0.5, 1].forEach(function (t) { tone(520, 0.12, t, "triangle", 0.14); }); tone(1040, 0.3, 1.5, "triangle", 0.18); },
    start: function () { [523, 659, 784].forEach(function (f, i) { tone(f, 0.18, i * 0.1, "triangle", 0.18); }); },
    stage: function () { slide(400, 900, 0.25, "triangle", 0.12); },
    pop: function () { tone(880, 0.08, 0, "square", 0.06); },
    miss: function () { tone(180, 0.12, 0, "square", 0.06); },
    sug: function () { tone(1320, 0.06, 0, "sine", 0.06); },
    tick: function () { tone(1200, 0.05, 0, "square", 0.05); },
    whoosh: function () { slide(300, 1200, 0.35, "sawtooth", 0.05); },
    good: function () { tone(784, 0.12, 0, "triangle", 0.16); tone(1175, 0.2, 0.1, "triangle", 0.16); },
    bad: function () { slide(400, 160, 0.4, "sawtooth", 0.07); },
    reveal: function () { for (var i = 0; i < 8; i++) tone(110 + (i % 2) * 20, 0.08, i * 0.07, "triangle", 0.2); [523, 784, 1047].forEach(function (f, i) { tone(f, 0.3, 0.6 + i * 0.09, "triangle", 0.18); }); },
    board: function () { tone(392, 0.15, 0, "triangle"); tone(523, 0.2, 0.12, "triangle"); },
    win: function () { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.35, i * 0.14, "triangle", 0.2); }); }
  };
  /* أصوات «وش في اللقطة؟» (مركّبة ومكتوب عنها كذا على الشاشة) */
  function snapSound() {
    var s = S(), it = s.item; if (!it || it.k !== "sound" || C.cur() !== "snap") return;
    var a = ac(); if (!a) return;
    var x = it.e, i;
    if (x === "bell") { tone(784, 0.9, 0, "sine", 0.25); tone(622, 1.2, 0.55, "sine", 0.25); }
    else if (x === "siren") { for (i = 0; i < 4; i++) { slide(650, 1250, 0.45, "sawtooth", 0.06, i * 0.9); slide(1250, 650, 0.45, "sawtooth", 0.06, i * 0.9 + 0.45); } }
    else if (x === "heart") { for (i = 0; i < 5; i++) { tone(62, 0.14, i * 0.85, "sine", 0.6); tone(55, 0.16, i * 0.85 + 0.22, "sine", 0.5); } }
    else if (x === "clock") { for (i = 0; i < 8; i++) tone(i % 2 ? 1500 : 2000, 0.03, i * 0.5, "square", 0.08); }
    else if (x === "whistle") { var o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain(), t = a.currentTime; o.frequency.value = 2900; lfo.frequency.value = 28; lg.gain.value = 140; lfo.connect(lg).connect(o.frequency); g.gain.setValueAtTime(0, t); [[0, 0.18], [0.3, 0.18], [0.65, 0.9]].forEach(function (p) { g.gain.setValueAtTime(0.12, t + p[0]); g.gain.setValueAtTime(0, t + p[0] + p[1]); }); o.connect(g).connect(a.destination); o.start(t); lfo.start(t); o.stop(t + 1.7); lfo.stop(t + 1.7); }
    else if (x === "horn") { [0, 0.7].forEach(function (t0) { tone(415, 0.5, t0, "square", 0.07); tone(523, 0.5, t0, "square", 0.06); }); }
    else if (x === "drip") { [0, 0.55, 0.9, 1.6, 2.0, 2.7].forEach(function (t0) { slide(1400, 420, 0.09, "sine", 0.22, t0); }); }
    else if (x === "alarm") { for (i = 0; i < 10; i++) tone(1568, 0.09, i * 0.16, "square", 0.07); }
    else if (x === "camera") { tone(2400, 0.03, 0, "square", 0.1); tone(900, 0.05, 0.07, "square", 0.12); tone(2400, 0.03, 0.7, "square", 0.1); tone(900, 0.05, 0.77, "square", 0.12); }
    else if (x === "train") { [0, 0.9].forEach(function (t0) { tone(392, 0.7, t0, "triangle", 0.16); tone(494, 0.7, t0, "triangle", 0.12); }); for (i = 0; i < 6; i++) tone(120, 0.06, 1.9 + i * 0.22, "square", 0.08); }
    else if (x === "rooster") { slide(700, 1100, 0.18, "sawtooth", 0.05, 0); slide(1100, 1500, 0.22, "sawtooth", 0.05, 0.2); slide(1500, 900, 0.35, "sawtooth", 0.05, 0.45); slide(700, 1100, 0.18, "sawtooth", 0.05, 1.1); slide(1100, 1500, 0.22, "sawtooth", 0.05, 1.3); slide(1500, 900, 0.35, "sawtooth", 0.05, 1.55); }
    else if (x === "cat") { slide(650, 950, 0.25, "sine", 0.16, 0); slide(950, 600, 0.35, "sine", 0.16, 0.25); slide(650, 950, 0.25, "sine", 0.16, 1.0); slide(950, 600, 0.35, "sine", 0.16, 1.25); }
    else if (x === "dog") { [0, 0.35, 1.0, 1.35].forEach(function (t0) { slide(500, 220, 0.16, "square", 0.09, t0); }); }
    else if (x === "thunder") { slide(140, 45, 1.6, "sawtooth", 0.16, 0); slide(90, 38, 2.0, "triangle", 0.2, 0.15); }
    else if (x === "phone") { for (i = 0; i < 2; i++) { tone(1047, 0.14, i * 0.9, "sine", 0.14); tone(1319, 0.14, i * 0.9 + 0.16, "sine", 0.14); tone(1568, 0.22, i * 0.9 + 0.32, "sine", 0.14); } }
  }
  function confetti(big) {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var cv = $("#confetti"); if (!cv) return; var cx = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
    var cols = ["#fbbf24", "#10b981", "#ef4444", "#3b82f6", "#ffffff", "#ec4899"], P = [];
    for (var i = 0; i < (big ? 240 : 110); i++) P.push({ x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.4, y: innerHeight * 0.4, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 16 - 4, s: 6 + Math.random() * 8, r: Math.random() * 6, c: cols[i % cols.length] });
    var t0 = performance.now(), dur = big ? 4500 : 2600;
    (function f(now) { var k = (now - t0) / dur; cx.clearRect(0, 0, cv.width, cv.height); if (k >= 1) return; P.forEach(function (p) { p.vy += 0.4; p.x += p.vx; p.y += p.vy; p.r += 0.1; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.globalAlpha = 1 - k; cx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); cx.restore(); }); requestAnimationFrame(f); })(t0);
  }

  /* ================= «طريقة اللعب» المصوّرة ================= */
  MAJLIS_HOWTO.add("jw", {
    name: "لمّة", icon: "🎪", color: "#0f766e", btn: "كيف نلعب لمّة؟", peek: ["📱", "👑", "🏆"], start: '[data-a="start"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h;
      return [
        { t: "ادخلوا بجوالاتكم 📱", p: "التلفزيون يعرض بس، وكل لاعب يمسح الرمز بجواله ويكتب اسمه ويختار صورته — بدون حساب ولا تطبيق.",
          art: h.r(h.tv(h.e("🔳", "", 0) + "<b>48213</b>") + h.ph(h.e("🙋‍♀️", "sm") + "<b>نورة</b>", "", 0.8) + h.ph(h.e("🧔", "sm") + "<b>فهد</b>", "", 1.2), "nw") },
        { t: "فريقين وقائد 👑", p: "اللعبة توزّعكم على فريقين (أو أكثر) وتختار <b>قائد</b> لكل فريق، والمقدّم يقدر يغيّره أو ينقل أي لاعب.",
          art: h.r(h.c("🦅 الصقور<small>👑 فهد · سارة · عبدالله</small>", "rd pop", 0) + h.c("🌴 النخيل<small>👑 نورة · ريم</small>", "g pop", 0.5), "nw") },
        { t: "١٤ لعبة 🎪", p: "تختارون كلها أو بعضها وترتّبونها من الإعدادات، وقبل كل لعبة شرح قصير على الشاشة.",
          art: h.g(4, window.JW_GAMES.map(function (g, i) { return [g.icon + "<small>" + g.name + "</small>", "", i * 0.15]; })) },
        { t: "مين يجاوب؟ 🤔", p: "بعض الألعاب <b>الكل يجاوب</b> من جواله (ونقاط الفريق = متوسط لاعبيه عشان الفريق الصغير ما يظلم)، وبعضها <b>الفريق يتشاور والقائد يرسل</b> — والباقين يرسلون له اقتراحات.",
          art: h.r(h.c("👥 الكل يجاوب<small>⚡ ❓ 👁️</small>", "bl", 0) + h.c("👑 القائد يعتمد<small>🏷️ 🔍 🎯 📍</small>", "y", 0.4) + h.c("🎨 رسّام<small>من كل فريق</small>", "a", 0.8)) },
        { t: "النقاط 🏆", p: "الأسرع والأقرب والأدق ياخذ أكثر، وبعد كل جولة ترتيب متحرك، وبالأخير منصة التتويج.",
          tip: "المقدّم يقدر يوقف ويعيد الجولة ويعدّل النقاط (وكل تعديل ينكتب بالسجل).",
          art: h.pts([["⚡", "الأسرع بالصح"], ["🎯", "الأقرب للرقم والسعر والمكان"], ["⭐", "تقييم الرسمات"]], 0) }
      ];
    }
  });

  /* إخراج: مقعد الخادم يُلغى أولاً (host:kick) ما لم ترسله لوحة
     إدارة الغرفة، ثم طرد اللعبة وتدوير مفتاحها. حارس آخر لاعب باقٍ. */
  function kickPlayer(id, skipHostOp) {
    var s = S(), kp = C.player(id); if (!kp) return false;
    if (s.phase !== "lobby" && ((!C.solo() && C.members(kp.team).length < 2) ||
        (C.solo() && s.players.length < 3))) {
      toast(C.solo() ? "لازم يبقى لاعبين اثنين على الأقل"
        : "آخر لاعب بالفريق — ضيفوا البديل أول ثم أخرجوا الثاني");
      return false;
    }
    var n = C.net();
    if (!skipHostOp && n && n.hostOp) n.hostOp("host:kick", id);
    s.players = s.players.filter(function (x) { return x.id !== id; });
    s.kicked.push(id); C.ensureTeams();
    if (n) n.send(id, { t: "kicked" });
    C.save(); render(); C.broadcast(); C.rotateRoomKey();
    return true;
  }
  function mountHostOps() {
    if (!window.ALAAB_HOST_OPS) return;
    ALAAB_HOST_OPS.mount({ id: "jw", getNet: function () { return C.net(); },
      players: function () { var s = S(); return s.players.filter(function (p) { return !p.tv; })
        .map(function (p) {
          /* حارس آخر لاعب: الزر معطّل قبل أي host:kick لا بعده */
          var blocked = s.phase !== "lobby" && ((!C.solo() && C.members(p.team).length < 2) ||
            (C.solo() && s.players.length < 3));
          return { pid: p.id, name: p.name, kick: !blocked,
            note: blocked ? "آخر لاعب لازم يبقى — ضيفوا بديل أول"
              : p.online ? "متصل" : "غير متصل" }; }); },
      kick: function (pid) { return kickPlayer(pid, true); },
      rotate: function () { C.rotateRoomKey(); render(); },
      beforeClose: function () {
        var n = C.net();
        S().players.forEach(function (p) { if (!p.tv && n) { try { n.send(p.id, { t: "closed" }); } catch (e) {} } });
        return new Promise(function (r) { setTimeout(r, 400); });
      },
      close: function () {
        var s = S(); s.code = C.newRoomCode(); s.players = []; s.phase = "lobby";
        C.ensureRoomKey(true); s.teams.forEach(function (t) { t.lead = ""; });
        C.save(); C.openRoom(); C.startNet(); modal = null; render();
        toast("غرفة جديدة — امسحوا الرمز من جديد");
      } });
  }
  mountHostOps();
  window.JW_VIEW = { render: render, status: status, toast: toast, confetti: confetti, sfx: sfx, snapSound: snapSound };
  window.JW_HOST = { state: function () { return S(); }, act: act, render: render, advance: C.advance, core: C, modal: function () { return modal; } };
})();
