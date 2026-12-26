/* «وين حنا؟» (1.23) — شاشات التلفزيون والجوال. المنطق كله بـjw-host.js (whSetup/whScore…)؛ هنا رسم بس.
   h = مساعدات jw-tv.js (esc, ring, avatar, chip, field, C, U, AV). المقاطع من js/wh-clips.js (مولَّد من data/wh-clips.json). */
(function () {
  "use strict";
  var K = { wh: 1 };
  function M() { return window.FD_COUNTRIES || {}; }
  function flag(c) { return window.FD_GEO && M()[c] ? FD_GEO.flag(c) : ""; }
  function cn(c) { return (M()[c] || {}).n || c; }
  var KIND = { world: "🌍 وين المكان؟", nomove: "🚫 بدون تحرك", limit: "⏱ وقت محدود", country: "🏳️ أي دولة؟", radius: "🎯 تحدي الدقة", final: "🏁 المشهد الختامي" };
  function kindLine(it) {
    var k = it.kind; if (k === "radius") return "🎯 لازم تكون داخل " + it.R + " كم من المكان الحقيقي";
    if (k === "country") return "🏳️ اختاروا دولة تصوير المشهد"; if (k === "final") return "🏁 المشهد الأصعب — +١٠٠٠ لو قربتوا ٥٠ كم";
    if (it.lim) return "⏱ المقطع يوقف بعد " + it.lim + " ث — تذكّروا اللي شفتوه"; if (it.nomove) return "🚫 المقطع مرة وحدة وبدون تلميحات";
    return "";
  }
  function who(s, h) { return '<div class="who">' + s.players.map(function (p) { return '<span class="fd-w">' + h.avatar(p, s.ans[p.id] ? " done" : "") + "</span>"; }).join("") + "</div>"; }
  /* عنصر الفيديو يبقى حي بين إعادة الرسم (render يستبدل innerHTML) — ينقل لـ#whv بعد كل رسم */
  var vid = { key: "", el: null };
  function escA(x) { return String(x || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
  function vbox(it, s, mode) {
    return '<div class="wh-vbox" id="whv" data-wh="' + mode + '"' + (it.img2 && (it.h2 || mode === "rev") ? ' data-two="1"' : "") + ' data-key="' + s.gi + "." + s.ri + "." + (it.id || "") + '" data-src="' + (it.vid || "") + '" data-poster="' + (it.img || "") + '" data-lim="' + (it.lim || 0) + '" data-nomove="' + (it.nomove ? 1 : 0) + '">' + (it.photo ? '<img class="wh-img" src="' + (it.img || "") + '" alt="' + escA(it.desc || "صورة من مكان حقيقي") + '" decoding="async">' + (it.img2 && (it.h2 || mode === "rev") ? '<img class="wh-img wh-img2" src="' + it.img2 + '" alt="' + escA(it.desc2 || "صورة ثانية من نفس الدولة") + '"><span class="wh-new2">📸 صورة ثانية من نفس الدولة</span>' : "") : "") + '<div class="wh-over" aria-live="polite"><span>⏱</span><b>خلص المقطع</b><small>خمّنوا الحين!</small></div></div>';
  }
  /* خطأ تحميل الفيديو: البوستر صورة حقيقية من نفس المشهد — نعرضه بدل صندوق فارغ، فتستمر الجولة */
  function showPoster(box, v) {
    if (!box) return;
    if (v && v.parentNode === box) box.removeChild(v);
    if (box.querySelector(".wh-poster-fallback")) return;
    var poster = box.getAttribute("data-poster");
    if (!poster) { box.classList.add("bad"); return; }
    box.classList.remove("bad");
    var img = document.createElement("img");
    img.className = "wh-img wh-poster-fallback"; img.src = poster;
    img.alt = "صورة من مكان حقيقي"; img.decoding = "async";
    var note = document.createElement("span");
    note.textContent = "📷 تعذّر تشغيل المقطع — خمّنوا من الصورة";
    note.setAttribute("style", "position:absolute;inset-inline-start:10px;bottom:10px;background:rgba(11,18,32,.82);color:#fff;padding:6px 12px;border-radius:999px;font-weight:800;font-size:clamp(12px,1.6vw,18px)");
    box.insertBefore(note, box.firstChild); box.insertBefore(img, box.firstChild);
  }
  function mount() {
    var box = document.getElementById("whv");
    if (!box) { if (vid.el && vid.el.parentNode) { try { vid.el.pause(); } catch (e) {} vid.el.parentNode.removeChild(vid.el); } return; }
    if (!box.getAttribute("data-src")) { if (vid.el && vid.el.parentNode) { try { vid.el.pause(); } catch (e) {} vid.el.parentNode.removeChild(vid.el); } vid = { key: "", el: null }; return; } // صورة ثابتة
    var key = box.getAttribute("data-key"), lim = +box.getAttribute("data-lim") || 0, mode = box.getAttribute("data-wh"), nm = box.getAttribute("data-nomove") === "1";
    if (!vid.el || vid.key !== key) {
      if (vid.el && vid.el.parentNode) { try { vid.el.pause(); } catch (e) {} vid.el.parentNode.removeChild(vid.el); }
      var v = document.createElement("video"); v.muted = true; v.defaultMuted = true; v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("preload", "auto"); v.setAttribute("aria-label", "مقطع فيديو من مكان حقيقي");
      v.poster = box.getAttribute("data-poster"); v.src = box.getAttribute("data-src"); v.loop = !(lim || nm);
      v.addEventListener("timeupdate", function () { if (v._play && lim && v.currentTime >= lim) { v.pause(); setOver(v, true); } });
      v.addEventListener("ended", function () { if (v._play && (lim || nm)) setOver(v, !!lim); });
      v.addEventListener("error", function () { v._bad = true; showPoster(v.parentNode, v); });
      v._play = mode === "play"; vid = { key: key, el: v };
    }
    var el = vid.el;
    if (el._bad) { showPoster(box, el); return; }
    if (el.parentNode !== box) box.insertBefore(el, box.firstChild);
    if (mode === "rev") { el._play = false; el.loop = true; setOver(el, false); if (el.ended || el._ov) el.currentTime = 0; }
    else setOver(el, !!el._ov);
    var pr = el.play && el.paused && !(el._ov) ? el.play() : null; if (pr && pr.catch) pr.catch(function () {});
  }
  function setOver(el, on) { el._ov = on; var b = el.parentNode; if (b) b.classList.toggle("over", !!on); }
  function credit(it, h) { var e = h.esc; return '<p class="fd-cred">' + (it.photo ? "📷 " : "🎥 ") + e(it.by || "") + ' · <span dir="ltr">' + e(it.lic || "") + "</span> — " + e(it.src || "") + (it.img2 ? " · 📸 الثانية: " + e(it.by2 || "") + ' · <span dir="ltr">' + e(it.lic2 || "") + "</span>" : "") + ' · <a href="credits.html">كل مصادر الصور</a></p>'; }
  function tvPlay(k, s, h) {
    var it = s.item || {}, g = h.GM[k], e = h.esc;
    var head = '<div class="fd-top"><p class="kicker">' + g.icon + " " + e(g.name) + " · الجولة " + (s.ri + 1) + " من " + h.C.roundsOf(k) + " · " + e(KIND[it.kind] || "") + "</p>" + (s.timer ? h.ring("sm") : "") + "</div>";
    if (it.empty) return '<section class="stage jw-play wh" style="--g:' + g.color + '">' + head + '<p class="fd-q">ما فيه مقاطع تناسب اختياركم — غيّروا الفلتر من الإعدادات</p></section>';
    return '<section class="stage jw-play wh" style="--g:' + g.color + '">' + head + vbox(it, s, "play") +
      (kindLine(it) ? '<p class="wh-q">' + e(kindLine(it)) + "</p>" : "") + (it.nomove ? "" : (window.WH_THEMES || {})[it.type] ? '<p class="wh-hint">تلميح: ' + e(window.WH_THEMES[it.type]) + "</p>" : "") + who(s, h) + "</section>";
  }
  function circlePath(lat, lon, km) {
    var R = 6371, d = km / R, la = lat * Math.PI / 180, lo = lon * Math.PI / 180, out = "", px0 = null;
    for (var i = 0; i <= 72; i++) {
      var th = i / 72 * 2 * Math.PI, la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(th)), lo2 = lo + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2)),
        LO = ((lo2 * 180 / Math.PI + 540) % 360) - 180, x = (LO + 180) / 360 * 1000, y = (90 - la2 * 180 / Math.PI) / 180 * 500;
      out += (px0 === null || Math.abs(x - px0) > 500 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1); px0 = x;
    }
    return out;
  }
  function tvReveal(k, s, h) {
    var it = s.item || {}, R = s.res || { t: {}, p: {} }, e = h.esc, U = h.U, rec = ((s.whRes || {})[s.gi + "." + s.ri] || { p: {} }).p;
    var cp = it.prec === "country", B = cp ? (window.WH_BORDERS || {})[it.country] : null, pins = cp ? [] : [{ lat: it.lat, lon: it.lon, k: "true", t: "📍 " + (it.city || cn(it.country)) }], lines = "", rows = [], bpath = "", fp = [];
    if (cp) { var cc = (window.FD_COUNTRIES || {})[it.country]; if (B) { B.forEach(function (r) { var d = "", xs = [], ys = []; for (var i = 0; i < r.length; i += 2) { d += (i ? "L" : "M") + U.px(r[i] / 10).toFixed(1) + " " + U.py(r[i + 1] / 10).toFixed(1); xs.push(r[i] / 10); ys.push(r[i + 1] / 10); } bpath += d + "Z"; }); var bx = B.reduce(function (best, r) { var a = [1e9, -1e9, 1e9, -1e9]; for (var i = 0; i < r.length; i += 2) { a[0] = Math.min(a[0], r[i]); a[1] = Math.max(a[1], r[i]); a[2] = Math.min(a[2], r[i + 1]); a[3] = Math.max(a[3], r[i + 1]); } a.ar = (a[1] - a[0]) * (a[3] - a[2]); return !best || a.ar > best.ar ? a : best; }, null); fp = [{ lat: bx[2] / 10, lon: bx[0] / 10 }, { lat: bx[3] / 10, lon: bx[1] / 10 }]; } else if (cc) pins.push({ lat: cc[2], lon: cc[3], k: "true", t: "📍 " + cn(it.country) }); }
    s.players.forEach(function (p) { var r = rec[p.id]; if (r) rows.push([p, r]); });
    // (1.49) نرتّب الأقرب أول ونرقّم: الرقم على الدبوس نفسه ونفسه بالقائمة (بدل الأسماء فوق الخريطة)
    rows.sort(function (a, b) { return (a[1].ok === b[1].ok ? 0 : a[1].ok ? -1 : 1) || (a[1].d == null ? 1e9 : a[1].d) - (b[1].d == null ? 1e9 : b[1].d); });
    rows.forEach(function (x, i) { x.n = i + 1; var r = x[1]; if (r.lat != null) pins.push({ lat: r.lat, lon: r.lon, c: h.C.tInfo(x[0].team).color, k: "team", n: x.n, t: x[0].name }); });
    var vb = fit(pins.filter(function (q) { return q.k !== 'true' || !cp; }).concat(fp, cp && !B && pins[0] ? [] : []), U), w = vb[2], extra = "";
    if (bpath) extra += '<path d="' + bpath + '" class="wh-cty"/>';
    rows.forEach(function (x) { var r = x[1]; if (r.lat == null || cp) return; var col = h.C.tInfo(x[0].team).color; extra += '<line class="wh-ln" x1="' + U.px(r.lon).toFixed(1) + '" y1="' + U.py(r.lat).toFixed(1) + '" x2="' + U.px(it.lon).toFixed(1) + '" y2="' + U.py(it.lat).toFixed(1) + '" stroke="' + col + '" stroke-width="' + (w / 260).toFixed(2) + '"/>'; });
    if (it.kind === "radius" && !cp) extra += '<path d="' + circlePath(it.lat, it.lon, it.R) + '" class="fd-ring wh-rad" style="stroke-width:' + (w / 220).toFixed(2) + '"/>';
    var svg = U.mapSvg(vb, pins, { grid: true }).replace("</svg>", extra + "</svg>");
    var list = rows.length ? rows.map(function (x) {
      var p = x[0], r = x[1], right = it.kind === "country" ? flag(r.c) + " " + e(cn(r.c)) + (r.ok ? " ✅" : " ❌") : r.cp ? (r.ok ? "داخل الدولة ✅" : U.fmtNum(Math.round(r.d)) + " كم عن الدولة") : U.fmtNum(Math.round(r.d)) + " كم" + (it.kind === "radius" ? (r.ok ? " ✅" : " ❌") : "");
      return '<li style="--c:' + h.C.tInfo(p.team).color + '"><i class="jw-rn">' + x.n + '</i><span>' + h.AV(p.av) + " " + e(p.name) + '</span><span class="fd-tries">' + right + "</span><b>" + (R.p[p.id] != null ? R.p[p.id] : 0) + "</b></li>";
    }).join("") : "<li><span>ما أحد خمّن 😅</span></li>";
    return '<div class="fd-rev wh-rev"><div class="wh-rl">' + vbox(it, s, "rev") + '<div class="wh-info"><h2 class="fd-ans">' + flag(it.country) + " " + e(it.name) + '</h2><p class="fd-hist">📍 ' + e(cn(it.country)) + (it.city ? " · " + e(it.city) : "") + (it.region ? " · " + e(it.region) : "") + "</p>" +
      (it.desc ? '<p class="fd-fact">👁️ ' + e(it.desc) + (it.landmark ? " · المعلم: " + e(it.landmark) + (it.landmarkCountry ? " (" + e(it.landmarkCountry) + ")" : "") : "") + "</p>" : "") +
      '<p class="fd-fact">🧭 ' + (it.prec === "country" ? (it.shotCountry ? "دولة التصوير موثّقة من مصدر المقطع — النقاط بالقرب من حدودها" : "موضع الكاميرا غير موثّق من المصدر (معلم حدودي) — ما تدخل تحدي الدول، والنقاط هنا بالقرب من حدود دولة الإجابة") : it.prec === "city" ? "الإحداثيات لوسط المدينة" : it.prec === "landmark" ? "الإحداثيات للمعلم الظاهر نفسه، لا لموضع الكاميرا" : "إحداثيات المقطع") + (it.note ? " · " + e(it.note) : "") + "</p>" + credit(it, h) + '</div></div><div class="wh-rr"><div class="fd-map wh-map">' + svg + '</div><ol class="fd-res">' + list + "</ol></div></div>";
  }
  function fit(pins, U, view) {
    var W = view || (window.JW_VIEWS || {}).w || [-170, -58, 180, 80]; if (!pins.length) return U.box(W);
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; pins.forEach(function (q) { var x = U.px(q.lon), y = U.py(q.lat); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    y0 -= 10; y1 += 4; var w = Math.max(x1 - x0, 30) * 1.6 + 40, hh = Math.max(y1 - y0, 15) * 1.6 + 22, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, full = U.box(W), r = full[2] / full[3];
    if (w / hh < r) w = hh * r; else hh = w / r; if (w > full[2]) { w = full[2]; hh = full[3]; cx = full[0] + w / 2; cy = full[1] + hh / 2; }
    var vx = Math.max(full[0], Math.min(full[0] + full[2] - w, cx - w / 2)), vy = Math.max(full[1], Math.min(full[1] + full[3] - hh, cy - hh / 2));
    // (1.35) جسم الدبوس يطلع فوق نقطته (~٤ ر) والاسم فوقه — لو دبوس قريب من الحافة العليا نوسّع الإطار لفوق بدل ما ينقص
    var need = y0 - 4.6 * (w / 70); if (need < vy) { var nh = vy + hh - need, nw = nh * (w / hh); vx = Math.max(full[0] - 200, vx - (nw - w) / 2); vy = need; w = nw; hh = nh; }
    return [vx, vy, w, hh];
  }
  var CONTS = [["", "🌍 العالم كله"], ["me", "🕌 العرب"], ["eu", "🏰 أوروبا"], ["as", "🏯 آسيا"], ["af", "🌴 أفريقيا"], ["na", "🗽 أمريكا الشمالية"], ["sa", "🌎 أمريكا الجنوبية"], ["oc", "🦘 أوقيانوسيا"]];
  function settings(st, h) {
    var c = h.chip, C = h.C, all = window.WH_CLIPS || [], th = window.WH_THEMES || {}, n = C.whPool().length;
    var modes = '<div class="chips">' + Object.keys(C.WH_MODES).map(function (m) { return c("whMode", m, st.whMode === m, C.WH_MODES[m]); }).join("") + "</div>";
    var l1 = '<div class="chips">' + [[0, "كل المستويات"], [1, "سهل"], [2, "متوسط"], [3, "صعب"], [4, "خبير"]].map(function (x) { return c("whLvl", x[0], st.whLvl === x[0], x[1]); }).join("") + "</div>" +
      '<div class="chips">' + [[45, "٤٥ ث"], [60, "٦٠ ث"], [90, "٩٠ ث"], [0, "بدون وقت"]].map(function (x) { return c("whSec", x[0], st.whSec === x[0], x[1]); }).join("") + [[0, "قصيرة"], [1, "عادية"], [2, "طويلة"]].map(function (x) { return c("whLen", x[0], st.whLen === x[0], x[1]); }).join("") + "</div>";
    var l2 = (st.whMode === "limit" ? '<div class="chips"><span class="label">⏱ المقطع يوقف بعد</span>' + [10, 15, 30, 45, 60].map(function (x) { return c("whClip", x, st.whClip === x, x + " ث"); }).join("") + "</div>" : "") +
      (st.whMode === "radius" || st.whMode === "tour" ? '<div class="chips"><span class="label">🎯 نصف الدائرة</span>' + [[100, "سهل ١٠٠ كم"], [20, "متوسط ٢٠ كم"], [5, "صعب ٥ كم"], [1, "خبير ١ كم"]].map(function (x) { return c("whRad", x[0], st.whRad === x[0], x[1]); }).join("") + "</div>" : "");
    var l3 = '<div class="chips">' + CONTS.map(function (x) { return c("whCont", x[0], st.whCont === x[0], x[1]); }).join("") + "</div>" +
      '<div class="chips">' + c("whTheme", "", !st.whTheme, "كل المواضيع") + Object.keys(th).map(function (t) { return c("whTheme", t, st.whTheme === t, th[t]); }).join("") + "</div>";
    return h.field("🎥 وين حنا؟ <small>(" + all.length + " مشهد بالمكتبة (٥٥ صورة و٥ فيديو) · " + n + " يناسب اختياركم" + (n < 3 ? " ⚠️ قليل — الجولات تنقص" : "") + ")</small>", modes + l1 + l2 + l3, "wide");
  }
  function finalAw(h) {
    var f = h.C.whStats(), e = h.esc, aw = []; if (!f.n) return { aw: aw, tbl: "" };
    if (f.avg) aw.push(["🧭", "أدق متوسط بعد", f.avg.n, h.U.fmtNum(Math.round(f.avg.v)) + " كم بالمتوسط"]);
    if (f.close) aw.push(["🎯", "أقرب تخمين", f.close.n, h.U.fmtNum(Math.round(f.close.v * 10) / 10) + " كم"]);
    if (f.ok) aw.push(["📍", "أكثر مواقع صح", f.ok.n, f.ok.v + " موقع"]);
    if (f.run) aw.push(["🔥", "أطول سلسلة", f.run.n, f.run.v + " صح ورا بعض"]);
    var names = Object.keys(f.all), tbl = names.length ? '<table class="jw-bt fd-st"><thead><tr><th>وين حنا؟</th><th>📏 المتوسط</th><th>✅</th></tr></thead><tbody>' + names.map(function (n) { var x = f.all[n]; return "<tr><td>" + e(n) + "</td><td>" + (x.dn ? h.U.fmtNum(Math.round(x.dsum / x.dn)) + " كم" : "—") + "</td><td>" + x.ok + "</td></tr>"; }).join("") + "</tbody></table>" : "";
    return { aw: aw, tbl: tbl };
  }
  /* ---------- الجوال: دبوس على الخريطة (نفس خريطة «ثبّت الدبّوس») أو اختيار دولة (نفس منتقي «من وين هالطبق؟») ---------- */
  /* (1.32) تحت الخريطة: أقرب دولة لدبوسك (من مراكز الدول، تقريبي) عشان تتأكد قبل التثبيت */
  function nearTxt(pt, e) {
    var m = M(), best = null, bd = 1e9; if (!window.FD_GEO) return "📍 الدبوس جاهز";
    Object.keys(m).forEach(function (k) { var d = FD_GEO.dist(pt, m[k]); if (d < bd) { bd = d; best = k; } });
    return best ? "📍 الدبوس قرب " + flag(best) + " <b>" + e(cn(best)) + "</b>" : "📍 الدبوس جاهز";
  }
  function phone(V, p, ctx) {
    var e = ctx.esc, kk = KIND[p.kind] || "", head = '<p class="pq sm">🎥 ' + e(kk) + (p.kind === "radius" ? " <small>(داخل " + p.R + " كم)</small>" : "") + (p.hint ? "<br><small>تلميح: " + e(p.hint) + "</small>" : "") + "</p>";
    if (p.done) return head + '<div class="msg ok">✅ وصل تخمينك — ما يتغيّر. انتظروا الباقين<br><small>' + (p.sentC ? flag(p.sentC) + " " + e(cn(p.sentC)) : p.sent ? "📍 تخمينك مثبّت على الخريطة" : "") + "</small></div>";
    if (p.kind === "country") return window.FD_UI ? FD_UI.picker(p, ctx, e, head, "") : head;
    return head + '<div class="pmap" id="pmap" data-mj-nozoom></div><div class="row pmapb"><button class="btn sm" data-p="zin" aria-label="تقريب">＋</button><button class="btn sm" data-p="zout" aria-label="تبعيد">－</button><button class="btn sm" data-p="zreset" aria-label="رجوع للخريطة كاملة">⟲</button><button class="btn go wh-send" data-p="whsend"' + (ctx.pin ? "" : " disabled") + ">📍 ثبّت تخمينك</button></div>" +
      '<p class="hint2 wh-near">' + (ctx.pinAt ? nearTxt(ctx.pinAt, e) : "اضغط على الخريطة تحط الدبوس") + "</p><p class=\"hint2 sm2\">اسحب بإصبع وقرّب بإصبعين · الأزرار تقرّبك للقارة</p>";
  }
  window.WH_UI = { fit: fit, K: K, tvPlay: tvPlay, tvReveal: tvReveal, settings: settings, finalAw: finalAw, phone: phone, mount: mount, flag: flag, cn: cn };
})();
