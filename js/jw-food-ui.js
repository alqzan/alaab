/* «سفرة حول العالم» (1.22) — شاشات التلفزيون والجوال للأنماط الثلاثة (fd1 من وين هالطبق؟ · fd2 أكلة هذا البلد).
   المنطق كله بـjw-host.js؛ هنا رسم بس. h = مساعدات jw-tv.js (esc, ring, avatar, chip, field, C, U, AV). */
(function () {
  "use strict";
  var K = { fd1: 1, fd2: 1 };
  function M() { return window.FD_COUNTRIES || {}; }
  function flag(c) { return window.FD_GEO && M()[c] ? FD_GEO.flag(c) : ""; }
  function cn(c) { return (M()[c] || {}).n || c; }
  function credit(it, h) {
    var e = h.esc; if (!it || !it.lic) return "";
    return '<p class="fd-cred">📷 ' + (it.by ? e(it.by) + " · " : "") + (it.page ? '<span dir="ltr">' + e(it.lic) + "</span>" : e(it.lic)) + ' — ويكيميديا كومنز · المعلومات: ويكيبيديا · <a href="credits.html">كل مصادر الصور</a></p>';
  }
  function pips(a) { var n = a ? a.tries.length : 0, o = ""; for (var i = 0; i < 3; i++) o += i < n ? "●" : "○"; return '<small class="fd-pip">' + o + "</small>"; }
  function who(s, h, done) { return '<div class="who">' + s.players.map(function (p) { return '<span class="fd-w">' + h.avatar(p, done(p) ? " done" : "") + (s.item && s.item.c && s.phase === "play" && K[s.plan[s.gi]] && s.plan[s.gi] === "fd1" ? pips(s.ans[p.id]) : "") + "</span>"; }).join("") + "</div>"; }
  function cards(it, h, o) {
    o = o || {};
    return '<div class="fd-cards c' + it.opts.length + '">' + it.opts.map(function (c, i) {
      var cls = o.rev ? (i === it.ok ? " truth" : " jw-no") : "", vs = o.rev ? h.s.players.filter(function (p) { return h.s.ans[p.id] && h.s.ans[p.id].i === i; }) : [];
      return '<div class="fd-card' + cls + '" style="--i:' + i + '"><span class="num">' + (i + 1) + '</span><figure><img src="' + h.esc(c.img) + '" alt="' + (o.rev ? h.esc(c.ar) : "طبق " + (i + 1)) + '" loading="eager"></figure><b>' + h.esc(c.ar) + "</b>" +
        (vs.length ? '<span class="voters">' + vs.map(function (p) { return '<i style="--c:' + h.C.tInfo(p.team).color + '" title="' + h.esc(p.name) + '">' + h.AV(p.av) + "</i>"; }).join("") + "</span>" : "") + "</div>";
    }).join("") + "</div>";
  }
  function tvPlay(k, s, h) {
    var it = s.item || {}, g = h.GM[k], head = '<div class="fd-top"><p class="kicker">' + g.icon + " " + h.esc(g.name) + " · الجولة " + (s.ri + 1) + " من " + h.C.roundsOf(k) + (it.d ? " · " + h.C.fdLvlName[it.d] : "") + "</p>" + (s.timer ? h.ring("sm") : "") + "</div>";
    if (k === "fd1") {
      return '<section class="stage jw-play fd fd1" style="--g:' + g.color + '">' + head + '<div class="fd-body"><figure class="fd-photo"><img src="' + h.esc(it.img) + '" alt="صورة الطبق"></figure><div class="fd-info">' +
        '<h2 class="fd-q">من أي دولة ينحدر هذا الطبق؟ 🌍</h2><p class="fd-lbl">🧂 المكونات</p><ul class="fd-ing">' + (it.ing || []).map(function (x) { return "<li>" + h.esc(x) + "</li>"; }).join("") + "</ul>" +
        (it.warn ? '<p class="fd-warn" role="note">' + h.esc(it.warn) + '</p>' : "") + '<p class="fd-desc">' + h.esc(it.desc) + '</p><p class="fd-tip">📱 اختاروا الدولة من جوالاتكم — ٣ محاولات، وكل غلطة تجيكم بوصلة ومسافة</p></div></div>' +
        who(s, h, function (p) { return s.ans[p.id] && s.ans[p.id].done; }) + "</section>";
    }
    if (k === "fd2") {
      return '<section class="stage jw-play fd fd2" style="--g:' + g.color + '">' + head + '<div class="fd-country"><span class="fd-flag">' + flag(it.c) + "</span><h2>" + h.esc(it.cn) + '</h2></div><p class="fd-q">أي طبق يرتبط بمطبخ هالدولة؟</p>' + cards(it, { esc: h.esc, s: s, C: h.C, AV: h.AV }) +
        who(s, h, function (p) { return s.ans[p.id]; }) + "</section>";
    }
    return "";
  }
  function tvReveal(k, s, h) {
    var it = s.item || {}, R = s.res || { t: {}, p: {} }, e = h.esc, U = h.U;
    if (k === "fd1") {
      var pins = [{ lat: M()[it.c].lat, lon: M()[it.c].lon, k: "true", t: "🍽️ " + cn(it.c) }], rows = s.players.filter(function (p) { return s.ans[p.id] && s.ans[p.id].tries.length; });
      // (1.49) الأعلى نقاطاً أول ويتسلسلون؛ اللي أصاب ✅ بدون دبوس (الجواب نفسه)، واللي غلط دبوسه مرقّم بأقرب دولة جرّبها
      var okOf = function (p) { var a = s.ans[p.id]; return a.tries[a.tries.length - 1].ok; };
      rows.sort(function (a, b) { return (R.p[b.id] || 0) - (R.p[a.id] || 0); });
      rows.forEach(function (p, i) { p._n = i + 1; var a = s.ans[p.id], c = okOf(p) ? it.c : a.tries.slice().sort(function (x, y) { return x.km - y.km; })[0].c; if (!okOf(p) && M()[c]) pins.push({ lat: M()[c].lat, lon: M()[c].lon, c: h.C.tInfo(p.team).color, k: "team", n: p._n, t: p.name }); });
      var vb = fitBox(pins, U);
      return '<div class="fd-rev fd1r"><figure class="fd-photo sm"><img src="' + e(it.img) + '" alt="' + e(it.ar) + '"><figcaption>' + e(it.ar) + (it.orig ? " <small dir=\"auto\">" + e(it.orig) + "</small>" : "") + "</figcaption></figure>" +
        '<div class="fd-rinfo"><h2 class="fd-ans">' + flag(it.c) + " " + e(cn(it.c)) + (it.also && it.also.length ? " <small>· تُنسب أيضاً: " + it.also.map(function (c) { return flag(c) + " " + e(cn(c)); }).join("، ") + "</small>" : "") + '</h2>' + (it.warn ? '<p class="fd-warn" role="note">' + e(it.warn) + '</p>' : "") + '<p class="fd-lbl">🧂 ' + (it.ing || []).map(e).join("، ") + '</p><p class="fd-hist">📜 ' + e(it.hist) + '</p><p class="fd-fact">💡 ' + e(it.fact) + "</p>" + credit(it, h) +
        '<div class="fd-map">' + U.mapSvg(vb, pins, { grid: true }) + '</div></div><ol class="fd-res">' + (rows.length ? rows.map(function (p) { var a = s.ans[p.id], pt = R.p[p.id] != null ? R.p[p.id] : 0;
          return '<li style="--c:' + h.C.tInfo(p.team).color + '"><i class="jw-rn' + (okOf(p) ? " ok" : "") + '">' + (okOf(p) ? "✓" : p._n) + '</i><span>' + h.AV(p.av) + " " + e(p.name) + '</span><span class="fd-tries">' + a.tries.map(function (t) { return '<i class="' + (t.ok ? "ok" : "") + '" title="' + e(t.n) + '">' + flag(t.c) + (t.ok ? "✅" : "") + "</i>"; }).join("") + "</span><b>" + pt + "</b></li>"; }).join("") : "<li><span>ما أحد خمّن 😅</span></li>") + "</ol></div>";
    }
    var t = it.t || {};
    if (k === "fd2") {
      return '<div class="fd-rev fd2r"><div class="fd-rl"><div class="fd-country sm"><span class="fd-flag">' + flag(it.c) + "</span><h2>" + e(it.cn) + "</h2></div>" + cards(it, { esc: e, s: s, C: h.C, AV: h.AV }, { rev: 1 }) + "</div>" +
        '<div class="fd-rinfo"><h2 class="fd-ans">' + e(t.ar) + (t.orig ? " <small dir=\"auto\">" + e(t.orig) + "</small>" : "") + '</h2>' + (t.warn ? '<p class="fd-warn" role="note">' + e(t.warn) + '</p>' : "") + '<p class="fd-lbl">🧂 ' + (t.ing || []).map(e).join("، ") + '</p><p class="fd-hist">📜 ' + e(t.hist) + '</p><p class="fd-fact">💡 ' + e(t.fact) + "</p>" + credit(t, h) + "</div></div>";
    }
    return "";
  }
  function settings(st, h) {
    var c = h.chip, C = h.C;
    return h.field("🌍 سفرة حول العالم", '<div class="chips">' + [1, 2, 3, 4].map(function (n) { return c("fdLvl", n, st.fdLvl === n, C.fdLvlName[n]); }).join("") + "</div>" +
      '<div class="chips">' + [[20, "٢٠ ث"], [30, "٣٠ ث"], [45, "٤٥ ث"], [60, "٦٠ ث"], [0, "بدون وقت"]].map(function (x) { return c("fdSec", x[0], st.fdSec === x[0], x[1]); }).join("") + "</div>" +
      '<div class="chips">' + [[0, "قصيرة ٣·٥·٣"], [1, "عادية ٥·٨·٥"], [2, "طويلة ٨·١٢·٨"]].map(function (x) { return c("fdLen", x[0], st.fdLen === x[0], x[1]); }).join("") + "</div>", "wide");
  }
  function finalAw(h) {
    var f = h.C.fdStats(), e = h.esc, aw = []; if (!f.n) return { aw: aw, tbl: "" };
    if (f.geo) aw.push(["🧭", "أفضل جغرافي", f.geo.n, "متوسط " + Math.round(f.geo.v) + " نقطة بالجولة"]);
    if (f.cu) aw.push(["🍜", "خبير المطابخ", f.cu.n, f.cu.v + " صح"]);
    if (f.run) aw.push(["🔥", "أطول سلسلة", f.run.n, f.run.v + " صح ورا بعض"]);
    var names = Object.keys(f.all), tbl = names.length ? '<table class="jw-bt fd-st"><thead><tr><th>سفرة حول العالم</th><th>✅</th><th>❌</th></tr></thead><tbody>' + names.map(function (n) { return "<tr><td>" + e(n) + "</td><td>" + f.all[n].ok + "</td><td>" + f.all[n].bad + "</td></tr>"; }).join("") + "</tbody></table>" : "";
    return { aw: aw, tbl: tbl };
  }
  /* ---------- خريطة التخمين (1.22): نقاط الدول + زوم للمناطق + دوائر المسافة للتخمينات الغلط ---------- */
  var VIEWS = [["w", "🌍 العالم"], ["me", "🕌 العرب"], ["eu", "🏰 أوروبا"], ["as", "🏯 آسيا"], ["af", "🌴 أفريقيا"], ["am", "🌎 الأمريكتين"]], mst = { view: "w", sel: "", alt: [], reg: "all", key: "", rebuild: null };
  function circlePath(lat, lon, km) {
    var R = 6371, d = km / R, la = lat * Math.PI / 180, lo = lon * Math.PI / 180, out = "", px0 = null;
    for (var i = 0; i <= 90; i++) {
      var th = i / 90 * 2 * Math.PI, la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(th)),
        lo2 = lo + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2)), LO = ((lo2 * 180 / Math.PI + 540) % 360) - 180, x = (LO + 180) / 360 * 1000, y = (90 - la2 * 180 / Math.PI) / 180 * 500;
      out += (px0 === null || Math.abs(x - px0) > 500 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1); px0 = x;
    }
    return out;
  }
  function fitBox(pins, U) {
    var W = (window.JW_VIEWS || {}).w || [-170, -58, 180, 80]; if (!pins.length) return U.box(W);
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; pins.forEach(function (q) { var x = U.px(q.lon), y = U.py(q.lat); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    var w = Math.max(x1 - x0, 90) * 1.5 + 40, h = Math.max(y1 - y0, 45) * 1.5 + 30, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, full = U.box(W), r = full[2] / full[3];
    if (w / h < r) w = h * r; else h = w / r; if (w > full[2]) { w = full[2]; h = full[3]; cx = full[0] + w / 2; cy = full[1] + h / 2; }
    return [Math.max(full[0], Math.min(full[0] + full[2] - w, cx - w / 2)), Math.max(full[1], Math.min(full[1] + full[3] - h, cy - h / 2)), w, h];
  }
  function selHtml(e, wrong) {
    if (!mst.sel) return '<p class="hint2">👆 اختاروا الدولة (من القائمة أو الخريطة) ثم ثبّتوها</p>';
    var alts = mst.alt.filter(function (c) { return c !== mst.sel; }).slice(0, 3);
    return '<button class="btn go big" data-p="fdc" data-c="' + mst.sel + '">✅ ثبّت: ' + flag(mst.sel) + " " + e(cn(mst.sel)) + "</button>" +
      (alts.length ? '<div class="fd-alts"><small>أو الأقرب لضغطتك:</small>' + alts.map(function (c) { return '<button class="fd-c" data-fdsel="' + c + '">' + flag(c) + " " + e(cn(c)) + "</button>"; }).join("") + "</div>" : "");
  }
  /* يُستدعى من jw-phone.js بعد كل رسم لو فيه #fdmap — p = حالة الجوال (tries) */
  function mapSetup(p, esc, U) {
    var box = document.getElementById("fdmap"); if (!box || !window.FD_COUNTRIES) return;
    var tries = (p && p.tries) || [], wrong = {}; tries.forEach(function (t) { wrong[t.c] = t; });
    if (wrong[mst.sel]) mst.sel = "";
    var W = (window.JW_VIEWS || {})[mst.view] || (window.JW_VIEWS || {}).w, vb = U.box(W), codes = window.FD_CORDER || Object.keys(M());
    function build() {
      var w = vb[2], r = Math.max(w / 150, 1.2), dots = "", mk = "";
      tries.forEach(function (t) { var c = M()[t.c]; if (c && !t.ok) mk += '<path d="' + circlePath(c.lat, c.lon, t.km) + '" class="fd-ring"/>'; });
      codes.forEach(function (c) { var q = M()[c]; if (!q) return; var x = U.px(q.lon), y = U.py(q.lat), bad = wrong[c], on = mst.sel === c;
        if (x < vb[0] - 5 || x > vb[0] + vb[2] + 5 || y < vb[1] - 5 || y > vb[1] + vb[3] + 5) return;
        dots += bad ? '<g class="fd-dot bad"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (r * 1.1).toFixed(2) + '"/><text x="' + x.toFixed(1) + '" y="' + (y + r * 0.45).toFixed(1) + '" font-size="' + (r * 1.5).toFixed(2) + '" text-anchor="middle">✕</text></g>'
          : '<circle class="fd-dot' + (on ? " on" : "") + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (on ? r * 1.9 : r).toFixed(2) + '"/>' +
            (on ? '<text class="jw-mt fd-sl" x="' + x.toFixed(1) + '" y="' + (y - r * 2.6).toFixed(1) + '" font-size="' + (w / 24).toFixed(2) + '" text-anchor="middle" stroke-width="' + (w / 150).toFixed(2) + '">' + esc(cn(c)) + "</text>" : ""); });
      box.innerHTML = U.mapSvg(vb, [], { grid: true }).replace("</svg>", mk + dots + "</svg>");
      var sb = document.getElementById("fdsel"); if (sb) sb.innerHTML = selHtml(esc);
    }
    build(); mst.rebuild = build;
    /* (1.28) المستمع على الحاوية مو على الـsvg — build() يستبدل الـsvg بعد كل ضغطة، وكان المستمع يروح معه (الضغطة الثانية ما تشتغل) */
    box.style.touchAction = "manipulation"; box._fd = { get vb() { return vb; }, wrong: wrong, codes: codes, build: function () { build(); } };
    if (!box._fdOn) { box._fdOn = 1; box.addEventListener("pointerup", function (e) {
      var st = box._fd, svg = box.querySelector("svg"); if (!st || !svg) return; if (e.button > 0) return;
      var r = svg.getBoundingClientRect(); if (!r.width) return; var v = st.vb, k = Math.min(r.width / v[2], r.height / v[3]), ox = r.left + (r.width - v[2] * k) / 2, oy = r.top + (r.height - v[3] * k) / 2, X = v[0] + (e.clientX - ox) / k, Y = v[1] + (e.clientY - oy) / k, L = [];
      st.codes.forEach(function (c) { var q = M()[c]; if (!q || st.wrong[c]) return; L.push([Math.hypot(U.px(q.lon) - X, U.py(q.lat) - Y), c]); });
      L.sort(function (a, b) { return a[0] - b[0]; }); if (!L.length) return; mst.sel = L[0][1]; mst.alt = L.slice(0, 4).map(function (x) { return x[1]; }); st.build();
      if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) {}
    }); }
    var vs = document.getElementById("fdviews"); if (vs) vs.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-fdview]"); if (!b) return; mst.view = b.getAttribute("data-fdview"); [].forEach.call(vs.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); W = (window.JW_VIEWS || {})[mst.view] || (window.JW_VIEWS || {}).w; vb = U.box(W); build(); });
  }
  /* اختيار دولة (خريطة نقاط / قائمة بحث) — يشترك فيه «من وين هالطبق؟» و«وين حنا؟» (تحدي الدول) */
  function picker(p, ctx, e, head, tr) {
    mst.tried = (p.tries || []).map(function (t) { return t.c; });
    var mode = ctx.m === "list" ? "list" : "map", tabs = '<div class="fd-tabs" role="group" aria-label="طريقة الاختيار"><button class="chip" data-p="fdtab" data-v="map" aria-pressed="' + (mode === "map") + '">🗺️ خريطة</button><button class="chip" data-p="fdtab" data-v="list" aria-pressed="' + (mode === "list") + '">🔍 قائمة</button></div>';
    if (mode === "map") return head + tr + tabs + '<div class="fd-views" id="fdviews" role="group" aria-label="المنطقة">' + VIEWS.map(function (v) { return '<button class="chip" data-fdview="' + v[0] + '" aria-pressed="' + (mst.view === v[0]) + '">' + v[1] + "</button>"; }).join("") + '</div><div class="pmap fd-pmap" id="fdmap" data-mj-nozoom></div><div class="fd-selbar" id="fdsel">' + selHtml(e) + "</div>";
    var q = ctx.q || "", tried = (p.tries || []).map(function (t) { return t.c; });
    return head + tr + tabs + '<input id="fdq" class="fd-q-in" type="search" autocomplete="off" placeholder="🔍 اكتب اسم الدولة (عربي أو English)" value="' + e(q) + '"><div class="fd-regs" id="fdregs" role="group" aria-label="القارة">' + regChips() + '</div><div class="fd-list" id="fdl" data-mj-nozoom>' + listFor(q, tried, e) + '</div><div class="fd-selbar" id="fdsel">' + selHtml(e) + "</div>";
  }
  /* (1.27) قائمة الدول: بطاقات علم كبيرة (٣ بالصف) + فلتر قارة + ضغطة تختار وزر «ثبّت» يأكّد — بدل إرسال مباشر بضغطة غلط */
  var REGS = [["all", "الكل"], ["ar", "🕌 العرب"], ["eu", "أوروبا"], ["as", "آسيا"], ["af", "أفريقيا"], ["am", "الأمريكتين"], ["oc", "أوقيانوسيا"]], ARAB = "SA AE KW BH QA OM YE IQ SY LB JO PS EG MA DZ TN LY SD SO DJ MR KM".split(" ");
  function inReg(c, r) { var q = M()[c]; if (!q || r === "all") return !!q; if (r === "ar") return ARAB.indexOf(c) >= 0; var ct = q.cont; return r === "eu" ? ct === "أوروبا" : r === "as" ? ct === "آسيا" : r === "af" ? ct === "أفريقيا" : r === "am" ? /أمريكا/.test(ct) : r === "oc" ? ct === "أوقيانوسيا" : true; }
  function regChips() { return REGS.map(function (r) { return '<button class="chip" data-fdreg="' + r[0] + '" aria-pressed="' + (mst.reg === r[0]) + '">' + r[1] + "</button>"; }).join(""); }
  function listFor(q, tried, e) {
    var l = (window.FD_GEO ? FD_GEO.search(q) : []).filter(function (c) { return tried.indexOf(c) < 0 && inReg(c, mst.reg); });
    return l.length ? l.map(function (c) { return '<button class="fd-c" data-fdsel="' + c + '" aria-pressed="' + (mst.sel === c) + '"><span class="fl">' + flag(c) + "</span><b>" + e(cn(c)) + "</b></button>"; }).join("") : '<p class="hint2">ما لقينا دولة بهالاسم' + (mst.reg !== "all" ? " بهالقارة" : "") + "</p>";
  }
  function refresh(e) {
    var sb = document.getElementById("fdsel"); if (sb) sb.innerHTML = selHtml(e);
    [].forEach.call(document.querySelectorAll("#fdl [data-fdsel]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-fdsel") === mst.sel ? "true" : "false"); });
    if (mst.rebuild && document.getElementById("fdmap")) mst.rebuild();
  }
  function escH(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function sync(key) { if (mst.key !== key) { mst.key = key; mst.sel = ""; mst.alt = []; } }
  document.addEventListener("click", function (ev) {
    var t = ev.target && ev.target.closest ? ev.target : null; if (!t) return;
    var b = t.closest("[data-fdsel]"); if (b && !b.closest("#fdsel")) { var was = mst.sel; mst.sel = b.getAttribute("data-fdsel"); if (was !== mst.sel) mst.alt = []; refresh(escH); if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) {} return; }
    if (b) { mst.sel = b.getAttribute("data-fdsel"); refresh(escH); return; }
    var r = t.closest("[data-fdreg]"); if (r) { mst.reg = r.getAttribute("data-fdreg"); var rg = document.getElementById("fdregs"); if (rg) rg.innerHTML = regChips(); var fl = document.getElementById("fdl"), qi = document.getElementById("fdq"); if (fl) fl.innerHTML = listFor(qi ? qi.value : "", mst.tried || [], escH); }
  });
  /* ---------- الجوال ---------- */
  function phone(V, p, ctx) {
    var e = ctx.esc, g = V.g;
    if (g === "fd1") {
      var tr = (p.tries || []).map(function (t) {
        return '<div class="fd-try' + (t.ok ? " ok" : "") + '"><b>' + flag(t.c) + " " + e(t.n) + (t.ok ? " ✅" : " ❌") + "</b>" + (t.ok ? "" : "<span>" + t.ar + " " + e(t.dir) + " · " + ctx.fmt(t.km) + " كم · " + e(t.near) + " · " + e(t.reg) + "</span>") + "</div>";
      }).join("");
      var head = '<p class="pq sm">🍽️ من أي دولة هالطبق؟ <small>(' + Math.min(3, (p.tries || []).length + (p.done ? 0 : 1)) + "/3)</small></p>" + (p.name ? '<p class="fd-pname">💡 اسم الطبق: <b>«' + e(p.name) + "»</b></p>" : "");
      if (p.done) { var okc = p.okc; return head + tr + '<div class="msg ' + (okc ? "ok" : "") + '">' + (okc ? "🎯 عرفتها! " + flag(okc) + " " + e(cn(okc)) : "خلصت محاولاتك — شوفوا التلفزيون") + "</div>"; }
      return picker(p, ctx, e, head, tr);
    }
    var mine = p.mine;
    var btn = function (o, i) { return '<button class="popt fd-opt jw-o' + i + (mine === i ? " sent" : mine != null ? " dim" : "") + '" data-p="opt" data-i="' + i + '"' + (mine != null ? " disabled" : "") + ' aria-pressed="' + (mine === i) + '"><img src="' + e(o.img) + '" alt="" loading="lazy" decoding="async"><span><i class="pn">' + (i + 1) + "</i>" + e(o.t) + "</span></button>"; };
    return '<p class="pq sm">' + flag(p.c) + " " + e(p.cn) + "<br><small>أي طبق من مطبخها؟</small></p>" + '<div class="popts fd-opts c' + p.opts.length + '">' + p.opts.map(btn).join("") + "</div>" + (mine != null ? '<p class="hint2">✅ وصل جوابك — انتظروا الباقين</p>' : "");
  }
  function listHtml(list, e) { return list.length ? list.map(function (c) { return '<button class="fd-c" data-p="fdc" data-c="' + c + '">' + flag(c) + " " + e(cn(c)) + "</button>"; }).join("") : '<p class="hint2">ما لقينا دولة بهالاسم</p>'; }
  window.FD_UI = { K: K, tvPlay: tvPlay, tvReveal: tvReveal, settings: settings, finalAw: finalAw, phone: phone, picker: picker, mapSetup: mapSetup, listHtml: listHtml, listFor: listFor, sync: sync, esc: escH, flag: flag, cn: cn };
})();
