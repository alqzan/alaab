/* «فوق ولا تحت؟» (1.73) — رسم التلفزيون والجوال والإعدادات. المنطق كله بـjw-host.js والمحرّك jw-hl.js؛ هنا رسم وضغطات بس.
   h = مساعدات jw-tv.js (esc, ring, avatar, chip, field, C, U, AV). */
(function () {
  "use strict";
  var K = { hl: 1 }, HL = window.JW_HL, UP = "⬆️", DN = "⬇️";
  var calm = function () { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  /* ---------- عدّاد الرقم وقت الكشف: من وقت الكشف مو من وقت الرسم، فإعادة الرسم ما ترجّعه من الصفر ---------- */
  var DUR = 1000;
  function part(at) { return calm() ? 1 : Math.max(0, Math.min(1, (Date.now() - at) / DUR)); }
  function num(v, mt, k) { if (k >= 1) return HL.fmt(v, mt); k = 1 - Math.pow(1 - k, 3); return HL.fmt(mt.y ? v - 60 * (1 - k) : v >= 10 ? Math.max(1, v * k) : v, mt); }
  function cnt(v, mt, at) { var k = part(at); return '<em class="hl-v"' + (k < 1 ? ' data-hlc="' + v + '" data-u="' + (mt.u || "") + '" data-y="' + (mt.y ? 1 : 0) + '" data-at="' + at + '"' : "") + ">" + num(v, mt, k) + "</em>"; }
  var raf = 0;
  function count() {
    if (raf) return;
    (function f() {
      var L = document.querySelectorAll("[data-hlc]"); raf = 0; if (!L.length) return;
      [].forEach.call(L, function (el) { var k = part(+el.getAttribute("data-at")); el.textContent = num(+el.getAttribute("data-hlc"), { u: el.getAttribute("data-u"), y: +el.getAttribute("data-y") }, k); if (k >= 1) el.removeAttribute("data-hlc"); });
      raf = requestAnimationFrame(f);
    })();
  }
  function late(at) { return part(at) < 1 ? " hl-late" : ""; } // النتيجة تطلع بعد ما يوقف العدّاد

  /* ================= التلفزيون ================= */
  function voters(ids, s, h) { return ids.length ? ids.map(function (id) { var p = h.C.player(id); return p ? '<span class="hl-w" style="--c:' + h.C.tInfo(p.team).color + '"><i>' + h.AV(p.av) + "</i>" + h.esc(p.name) + "</span>" : ""; }).join("") : '<span class="hl-w none">محد</span>'; }
  function streakTxt(n) { return n >= 5 ? "سلسلة " + n + "، لا أحد يكلمه" : "سلسلة " + n; }
  function card(x, val, cls, e) { return '<div class="hl-card ' + cls + '"><span class="hl-e" aria-hidden="true">' + e(x.e) + "</span><b>" + e(x.n) + "</b>" + val + "</div>"; }
  function tvPlay(k, s, h) {
    var it = s.item, e = h.esc, g = h.GM[k]; if (!it) return '<section class="stage jw-play hl"><p class="kicker">⏳ ما فيه أرقام كافية — نكمل اللعبة الجاية</p></section>';
    var q = it.st[s.stage], mt = it.mt, fl = s.flash, c = h.C.hlCount(), cmp = q.t === "cmp", body;
    var head = '<div class="hl-top"><p class="kicker">' + e(it.cn) + " · " + e(mt.n) + ' <span class="hl-n">السؤال ' + (s.stage + 1) + " من " + it.st.length + "</span></p>" + (fl ? "" : h.ring("sm")) + '</div><h2 class="question sm hl-q">' + (cmp ? "" : "🎯 قرّبها: ") + e(q.q) + "</h2>";
    var bcard = card(q.b, fl ? cnt(q.b.v, mt, fl.at) + "<small>" + when(q.b.d, mt.fx) + (q.b.sn ? " · " + e(q.b.sn) : "") + "</small>" : '<em class="hl-x">؟</em>', fl ? "show" : "hid", e);
    if (cmp) body = '<div class="hl-duo">' + card(q.a, '<em class="hl-v">' + HL.fmt(q.a.v, mt) + "</em>", "known", e) + '<div class="hl-mid' + (fl ? " done" + late(fl.at) : "") + '">' + (fl ? (q.dir > 0 ? UP + "<b>" + e(mt.h) + "</b>" : DN + "<b>" + e(mt.l) + "</b>") : UP + DN) + "</div>" + bcard + "</div>";
    else body = '<div class="hl-duo one">' + bcard + "</div>";
    var foot;
    if (!fl) foot = '<div class="who">' + s.players.map(function (p) { return h.avatar(p, s.qa[s.stage][p.id] ? " done" : ""); }).join("") + '</div><p class="hl-cnt">📱 جاوب <b>' + c[0] + "</b> من <b>" + c[1] + "</b></p>";
    else if (cmp) {
      var a = s.qa[s.stage], ids = Object.keys(a), col = function (dir) { var ok = dir === q.dir; return '<div class="hl-col ' + (ok ? "ok" : "no") + '"><h3>' + (ok ? "✓ " : "✗ ") + (dir > 0 ? UP + " " + e(mt.h) : DN + " " + e(mt.l)) + "</h3><p>" + voters(ids.filter(function (id) { return a[id].v === dir; }), s, h) + "</p></div>"; };
      var hot = ids.filter(function (id) { return fl.p[id] && fl.p[id].run >= 3; }).sort(function (x, y) { return fl.p[y].run - fl.p[x].run; }).slice(0, 3), su = ids.filter(function (id) { return a[id].sure; }).slice(0, 4), nm = function (id) { return e((h.C.player(id) || {}).name || ""); };
      foot = '<div class="hl-vote' + late(fl.at) + '">' + col(1) + col(-1) + "</div>" + (hot.length || su.length ? '<p class="hl-hot' + late(fl.at) + '">' + hot.map(function (id) { return "<span>🔥 " + nm(id) + ": " + streakTxt(fl.p[id].run) + "</span>"; }).join("") + su.map(function (id) { return "<span>💪 " + nm(id) + ": «واثق» " + (fl.p[id].ok ? "✓ يتدبّل" : "✗ −10") + "</span>"; }).join("") + "</p>" : "");
    } else {
      var rk = Object.keys(fl.p).filter(function (id) { return fl.p[id].rk; }).sort(function (x, y) { return fl.p[x].d - fl.p[y].d; });
      foot = '<ol class="hl-close' + (rk.length > 4 ? " two" : "") + late(fl.at) + '">' + (rk.length ? rk.slice(0, 8).map(function (id) { var p = h.C.player(id), r = fl.p[id]; return p ? '<li class="' + (r.pts ? "ok" : "") + '" style="--c:' + h.C.tInfo(p.team).color + '"><i>' + r.rk + "</i><span>" + h.AV(p.av) + " " + e(p.name) + "</span><em>" + HL.fmt(r.x, mt) + "</em><b>" + (r.pts ? "+" + r.pts : "0") + "</b></li>" : ""; }).join("") : "<li><span>محد خمّن 😅</span></li>") + "</ol>";
    }
    return '<section class="stage jw-play hl' + (fl ? " rev" : "") + '" style="--g:' + g.color + '">' + head + body + foot + "</section>";
  }
  function tvReveal(k, s, h) {
    var it = s.item, e = h.esc, R = (s.hlRes || {})[s.gi + "." + s.ri] || { p: {}, st: [] }; if (!it) return '<h2 class="stitle">⏭ نكمل اللعبة الجاية</h2>';
    var mt = it.mt, P = s.players.filter(function (p) { return R.p[p.id]; }).sort(function (a, b) { return R.p[b.id].add - R.p[a.id].add; });
    var rows = it.st.map(function (q, i) { var r = R.st[i] || {};
      return '<li><span class="hl-e" aria-hidden="true">' + e(q.b.e) + "</span><div><b>" + e(q.b.n) + '</b> <em class="hl-v">' + HL.fmt(q.b.v, mt) + "</em><small>" + when(q.b.d, mt.fx) + (q.b.sn ? " · " + e(q.b.sn) : "") + "</small></div><u>" + (q.t === "cmp" ? (q.dir > 0 ? UP + " " + e(mt.h) : DN + " " + e(mt.l)) + "<small>" + (r.n ? "جابها " + r.ok + " من " + r.n : "محد جاوب") + "</small>" : "🎯 قرّبها") + '</u><button class="btn sm" data-a="hlrep" data-id="' + e(q.b.id) + '" aria-label="الرقم غلط؟ ' + e(q.b.n) + '">🚩 غلط؟</button></li>'; }).join("");
    return '<h2 class="stitle">↕️ ' + e(it.cn) + " · " + e(mt.n) + '</h2><div class="hl-rev"><ol class="hl-sum">' + rows + '</ol><ol class="hl-rk' + (P.length > 8 ? " two" : "") + '">' + (P.map(function (p) { var t = R.p[p.id];
      return '<li style="--c:' + h.C.tInfo(p.team).color + '"><span>' + h.AV(p.av) + " " + e(p.name) + '</span><i dir="ltr">' + t.st.map(function (x) { return x.rk != null ? (x.pts ? "🎯" : "·") : x.ok ? "✓" : "✗"; }).reverse().join("") + "</i>" + (t.run >= 3 ? "<small>🔥" + t.run + "</small>" : "") + "<b>" + (t.add > 0 ? "+" : t.add < 0 ? "−" : "") + Math.abs(t.add) + "</b></li>"; }).join("") || "<li><span>محد لعب</span></li>") + "</ol></div>";
  }
  function settings(st, h) {
    var cs = (window.HL_DATA || {}).cats || [];
    return cs.length ? h.field("↕️ فوق ولا تحت؟ <small>(بدون اختيار = كل الفئات)</small>", '<div class="chips">' + cs.map(function (c) { return h.chip("hlCat", c[0], st.hlCats.indexOf(c[0]) >= 0, c[2] + " " + h.esc(c[1])); }).join("") + '</div><div class="chips">' + h.chip("hlClose", 1, st.hlClose, "🎯 سؤال «قرّبها»") + h.chip("hlSure", 1, st.hlSure, "💪 «واثق» ٣ مرات") + "</div>", "wide") : "";
  }
  /* لوحة المحتوى: البلاغات فوق القائمة */
  function reps(h) {
    var L = h.C.hlReps(), by = {}, B = {}; if (!L.length) return ""; h.C.bank("hl").forEach(function (x) { B[x.id] = x; }); L.forEach(function (r) { if (B[r.id]) (by[r.id] = by[r.id] || []).push(r.by); });
    return '<div class="jw-dup hl-reps"><b>🚩 بلاغات «الرقم غلط؟»</b>' + Object.keys(by).slice(-8).map(function (id) { var x = B[id]; return "<span>" + h.esc(text(x) + " — من " + by[id].join("، ")) + (/^https?:/.test(x.s || "") ? ' <a class="chip" target="_blank" rel="noopener noreferrer" href="' + h.esc(x.s) + '">🔗 المصدر</a>' : "") + ' <button class="chip" data-a="cedit" data-v="hl" data-id="' + h.esc(id) + '">✏️ عدّل</button><button class="chip" data-a="hlrepx" data-id="' + h.esc(id) + '">✅ الرقم صحيح</button></span>'; }).join("") + "</div>";
  }
  /* تاريخ الرقم. لو الجواب نفسه سنة أو رقم ما يتغيّر (آيات، ترتيب) نكتب «مراجعة» عشان ما تنقرا السنتين كأنهم جوابين */
  function when(d, y) { return (y ? "مراجعة " : "رقم ") + String(d || "").replace(/[&<>"]/g, ""); }
  function metric(k) { return ((window.HL_DATA || {}).m || {})[k] || {}; }
  function metrics() { var D = window.HL_DATA || { m: {}, cats: [] }, o = {}; Object.keys(D.m).forEach(function (k) { var c = D.cats.filter(function (x) { return x[0] === D.m[k].c; })[0] || []; o[k] = (c[2] || "") + " " + D.m[k].n + (D.m[k].u ? " (" + (D.m[k].u === "#" ? "رقم" : D.m[k].u) + ")" : ""); }); return o; }
  function text(x) { var m = metric(x.mt); return (x.e || "") + " " + x.n + " — " + (m.n || x.mt) + ": " + HL.fmt(x.v, m) + " (" + x.d + ")"; }

  /* ================= الجوال ================= */
  var st = {}, D = { "1000": "ألف", "1000000": "مليون", "1000000000": "مليار" };
  /* حالة السؤال بالجوال: تبدأ نظيفة مع كل سؤال، وجوابي المعلّق يروح لما التلفزيون يأكده */
  function sync(V) {
    var p = (V && V.p) || {}, k = V && V.g === "hl" && V.phase === "play" ? p.k || "" : "";
    if (st.k !== k) st = { k: k, sure: 0, txt: "", mult: 1, edit: 0, pend: null, n: 0, at: 0, rep: 0 };
    if (st.pend && (p.f || p.mine === (st.pend.x != null ? st.pend.x : st.pend.v))) st.pend = null;
    if (p.f && !st.at) st.at = Date.now();
  }
  function val(p) { return HL.parse(st.txt, st.mult); }
  function okVal(p) { var v = val(p); return isFinite(v) && (!p.y || (v >= 1000 && v <= 2100 && v % 1 === 0)); }
  function row(x, v, cls, e) { return '<div class="hlp-c ' + cls + '"><span class="hl-e" aria-hidden="true">' + e(x.e) + "</span><b>" + e(x.n) + "</b>" + v + "</div>"; }
  function phone(V, p, h) {
    sync(V); var e = h.esc, f = p.f, mt = { u: p.u, y: p.y }, cmp = p.t === "cmp", mine = st.pend ? (cmp ? st.pend.v : st.pend.x) : p.mine;
    var out = '<div class="hlp' + (f ? " rev" : "") + '"><p class="pq sm">' + (cmp ? "" : "🎯 قرّبها: ") + e(p.q) + '</p><p class="hint2 hlp-n">' + e(p.c) + " · السؤال " + (p.i + 1) + " من " + p.n + (f ? "" : ' · <span id="hlgot">' + got(V) + "</span>") + "</p>";
    out += '<div class="hlp-duo">' + (cmp ? row(p.a, '<em class="hl-v">' + e(p.a.x) + "</em>", "known", e) : "") + row(p.b, f ? cnt(f.v, mt, st.at) + "<small>" + when(f.d, p.fx) + "</small>" : '<em class="hl-x">؟</em>', f ? "show" : "hid", e) + "</div>";
    if (p.wait) return out + '<div class="msg sm2">👋 حياك! تدخل من السؤال الجاي</div></div>';
    if (f) {
      var m = f.me || {}, no = cmp ? !mine : mine == null, t = no ? "⏱ ما جاوبت" : cmp ? (m.ok ? "✓ جبتها!" : "✗ قريبة… بس لا") : m.pts ? "🎯 " + (m.rk === 1 ? "الأقرب!" : "قريب!") : "بعيدة شوي 😅";
      return out + '<div class="msg sm2 hlp-r' + (m.pts > 0 ? " ok" : "") + late(st.at) + '">' + (cmp ? "<small>" + (f.dir > 0 ? UP + " " + e(p.h) : DN + " " + e(p.l)) + "</small><br>" : mine != null ? "<small>تخمينك: " + e(HL.fmt(mine, mt)) + "</small><br>" : "") + t + (m.pts ? " <b>" + (m.pts > 0 ? "+" : "−") + Math.abs(m.pts) + "</b>" : "") +
        "<br><small>" + (cmp && m.run >= 3 ? "🔥 " + streakTxt(m.run) + " · " : "") + "رصيدك باللعبة: " + (m.tot || 0) + "</small></div>" + '<button class="chip hlp-rep" data-p="hlrep"' + (st.rep ? " disabled" : "") + ">" + (st.rep ? "🚩 وصل البلاغ، شكراً" : "🚩 الرقم غلط؟") + "</button></div>";
    }
    if (cmp) {
      var on = p.mine || st.pend ? (st.pend ? st.pend.sure : p.sure) : st.sure, lock = !!(p.mine || st.pend), left = p.sl;
      var b = function (d, w) { return '<button class="hlp-b" data-p="hlgo" data-v="' + d + '" aria-pressed="' + (mine === d) + '"><i aria-hidden="true">' + (d > 0 ? UP : DN) + "</i>" + e(w) + "</button>"; };
      return out + '<div class="hlp-f">' + (left >= 0 ? '<button class="chip hlp-s" data-p="hlsure" aria-pressed="' + !!on + '"' + (lock || (!left && !on) ? " disabled" : "") + ">💪 واثق" + (lock ? (on ? " ✓" : "") : left ? " <small>باقي " + left + " · صح يتدبّل، غلط −10</small>" : " <small>خلصت</small>") + "</button>" : "") +
        '<div class="hlp-bs">' + b(1, p.h) + b(-1, p.l) + '</div><p class="hint2">' + (mine ? "✅ وصل — تقدر تغيّره لين ينتهي الوقت" : "الثانية " + e(p.h) + " ولا " + e(p.l) + "؟") + "</p></div></div>";
    }
    if (mine != null && !st.edit) return out + '<div class="msg ok sm2">✅ وصل تخمينك<br><b>' + e(HL.read(mine, mt)) + '</b></div><button class="btn" data-p="hledit">✏️ عدّل</button></div>';
    return out + '<div class="hlp-f"><input id="hlv" inputmode="' + (p.y ? "numeric" : "decimal") + '" maxlength="18" autocomplete="off" dir="ltr" placeholder="' + (p.y ? "مثلاً 1990" : "اكتب رقم") + '" value="' + e(st.txt) + '" aria-label="تخمينك">' +
      (HL.big(p.u) ? '<div class="chips hlp-m" role="group" aria-label="ضرب الرقم">' + Object.keys(D).map(function (k) { return '<button class="chip" data-p="hlmul" data-v="' + k + '" aria-pressed="' + (st.mult === +k) + '">' + D[k] + "</button>"; }).join("") + "</div>" : "") +
      '<p class="hint2" id="hlread">' + readTxt(p) + '</p><button class="btn go big" data-p="hlsend"' + (okVal(p) ? "" : " disabled") + ">أرسل تخمينك ✔</button></div></div>";
  }
  function got(V) { return V.of ? "جاوب " + (V.got || 0) + " من " + V.of : ""; }
  function readTxt(p) { if (!String(st.txt).trim()) return p.y ? "اكتب السنة بأربع أرقام" : p.u === "#" ? "الأقرب ياخذ أكثر — رقم من 1 إلى 114" : "الأقرب ياخذ أكثر — والوحدة: " + p.u; return okVal(p) ? "= " + HL.read(val(p), { u: p.u, y: p.y }) : p.y ? "اكتب السنة بأربع أرقام" : "اكتب رقم صحيح"; }
  function push(c) { if (!st.pend) return; c.send(st.pend.x != null ? { t: "ans", q: st.k, x: st.pend.x } : { t: "ans", q: st.k, v: st.pend.v, sure: st.pend.sure }); }
  /* c = {V, send, paint, buzz} من jw-phone.js */
  function tap(a, b, c) {
    var p = (c.V && c.V.p) || {}; sync(c.V); if (!st.k) return;
    if (a === "hlrep") { if (!st.rep && p.f) { st.rep = 1; c.send({ t: "rep", q: st.k }); c.paint(); } return; }
    if (p.f || p.wait) return;
    if (a === "hlsure") { if (!p.mine && !st.pend && p.sl > 0) st.sure = st.sure ? 0 : 1; }
    else if (a === "hlgo") { var v = +b.getAttribute("data-v"), was = st.pend ? st.pend.sure : p.mine ? p.sure : st.sure; if ((st.pend ? st.pend.v : p.mine) === v) return; st.pend = { v: v, sure: was }; st.n = 0; push(c); c.buzz(); }
    else if (a === "hlmul") { var m = +b.getAttribute("data-v"); st.mult = st.mult === m ? 1 : m; }
    else if (a === "hledit") { st.edit = 1; if (!st.txt && p.mine != null) st.txt = String(p.mine); }
    else if (a === "hlsend") { if (!okVal(p)) return; st.pend = { x: val(p) }; st.edit = 0; st.n = 0; push(c); c.buzz(); }
    c.paint();
  }
  function type(v, V) { st.txt = v; var p = (V && V.p) || {}, r = document.getElementById("hlread"), b = document.querySelector('[data-p="hlsend"]'); if (r) r.textContent = readTxt(p); if (b) b.disabled = !okVal(p); }
  /* ما وصل تأكيد؟ نعيد الإرسال (المضيف يتجاهل المكرر) */
  function retry(c) { sync(c.V); if (st.pend && !((c.V || {}).p || {}).f && st.n < 6) { st.n++; push(c); } }
  function tick(V) { var g = document.getElementById("hlgot"); if (g && V) { var t = got(V); if (g.textContent !== t) g.textContent = t; } }

  window.HL_UI = { K: K, tvPlay: tvPlay, tvReveal: tvReveal, settings: settings, reps: reps, metrics: metrics, text: text, count: count, phone: phone, tap: tap, type: type, retry: retry, tick: tick, state: function () { return st; } };
})();
