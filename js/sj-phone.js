/* «سين جيم» الجديدة — جوال المقدم (?room=…&v=2): يختار السؤال ويكشف ويحسب النقاط.
   الإجابة ما توصل للجوال أصلاً إلا بعد الكشف (js/sj-ui.js → state). */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var qs = new URLSearchParams(location.search); if ((!qs.has("room") && !qs.has("join")) || qs.get("v") !== "2") return;
  var H = document.documentElement, Net = window.WshNet, C = window.SJ_CORE, code = (qs.get("room") || "").replace(/\D/g, "").slice(0, 7), tab = qs.get("p") ? "_" + qs.get("p") : "";
  H.classList.add("sj2", "s2-ph"); document.body.classList.add("phone");
  function esc(s) { return AU.esc(s); } /* ALAAB_UTIL */
  var me = {}; try { me = JSON.parse(localStorage.getItem("sj_me_v1" + tab) || "{}") || {}; } catch (e) {}
  var pid = me.pid || (me.pid = Net.newPid("s")); try { localStorage.setItem("sj_me_v1" + tab, JSON.stringify(me)); } catch (e) {}
  var root = document.createElement("div"), app = document.getElementById("app"); root.id = "sj2"; app.parentNode.insertBefore(root, app); app.hidden = true;
  var V = null, net = null, up = "connecting", taken = "", at = 0, sent = "";
  function onMsg(m) {
    if (m.t === "who") { hello(); return; }
    if (m.t === "taken") { V = null; taken = m.secret ? "التحكم يحتاج رمز المقدم الخاص من الشاشة — امسحه من التلفزيون" : m.kicked ? "الشاشة فصلت هذا الجوال" : "فيه جوال ثاني يتحكم باللعبة"; paint(); return; }
    if (m.t !== "state") return; if (m.v !== 2) { V = null; taken = "امسحوا الرمز من الشاشة مرة ثانية"; paint(); return; }
    var same = V && V.k === m.k && JSON.stringify(V.sig) === JSON.stringify(m.sig); taken = ""; V = m; at = Date.now(); if (!same) { sent = ""; paint(); }
  }
  var hs = Net.hsFromHash();
  function hello() { if (net) net.send({ t: "hello", hs: hs }); }
  var roomKey = Net.keyFromHash();
  var needKey = !roomKey && qs.get("local") !== "1"; // 21b: بلا مفتاح لا قناة مكشوفة
  net = code && !needKey ? Net.join(code, pid, { key: roomKey, onMsg: onMsg, onOpen: hello, onStatus: function (s) { up = s; var el = document.getElementById("s2-net"); if (el) el.textContent = nt(); } }) : null;
  hello(); setInterval(function () { if (net) net.send({ t: V ? "ping" : "hello", hs: hs }); }, 3000);
  function nt() { return { online: "🟢 متصل · " + Net.encLabel(roomKey), connecting: "🟡 جاري الاتصال بالشاشة…", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال تلقائياً…", offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، بنعيد المحاولة أول ما يرجع" }[up] || "🟡 نحاول نتصل…"; }
  function cmd(c, v) { if (!net || !V) return; var s = V.k + c + v; if (sent === s) return; sent = s; setTimeout(function () { if (sent === s) sent = ""; }, 1500); net.send({ t: "cmd", c: c, v: v, k: V.k }); if (navigator.vibrate) navigator.vibrate(20); }
  function col(t) { return "--c:" + V.teams[t].c; }
  function face(t) { return '<i class="s2-face"><img src="img/av/' + esc(V.teams[t].f) + '.svg" alt=""></i>'; }
  function secs() { return Math.max(0, Math.ceil((V.cur.left - (V.cur.run ? Date.now() - at : 0)) / 1000)); }
  function b(cls, c, v, t, off, st) { return '<button type="button" class="' + cls + '" data-c="' + c + '" data-v="' + v + '"' + (off ? " disabled" : "") + (st ? ' style="' + st + '"' : "") + ">" + t + "</button>"; }
  function paint() {
    var h, y = root.querySelector(".s2-pb"), top = y ? y.scrollTop : 0;
    if (!code || needKey) h = '<div class="s2-wait"><h2>سين جيم — جوال المقدم</h2><form id="cf"><label>الصق رابط دعوة المقدم كاملاً<input id="cc" dir="ltr" placeholder="https://…?room=912345&v=2#k=…&hs=…" autocomplete="off" style="display:block;margin:8px auto;padding:10px;width:92%"></label><button class="s2-cta" type="submit">دخول</button></form><p>التحكم يحتاج سر المقدم في رابط الدعوة — امسح QR من الشاشة أو الصق الرابط؛ الرقم وحده ما يكفي.</p></div>';
    else if (!V || V.phase === "idle") h = '<div class="s2-wait"><h2>سين جيم</h2><p>' + (taken ? "🔒 " + esc(taken) : "غرفة <b dir=\"ltr\">" + esc(code) + "</b><br>" + (V ? "ابدؤوا اللعبة من الشاشة، والتحكم يطلع هنا" : "نتصل بالشاشة…")) + "</p></div>";
    else {
      h = '<div class="s2-teams" data-n="' + V.teams.length + '">' + V.teams.map(function (t, i) { return '<div class="s2-tm' + (V.turn === i && /^(board|q|a)$/.test(V.phase) ? " on" : "") + '" style="' + col(i) + '">' + face(i) + '<div class="s2-nm"><b>' + esc(t.n) + '</b></div><div class="s2-sc">' + t.s + "</div></div>"; }).join("") + "</div>";
      if (V.phase === "end") h += '<div class="s2-wait"><h2>' + (V.noRound ? "لم تُلعب جولة" : V.win < 0 ? "تعادل" : "فاز " + esc(V.teams[V.win].n)) + "</h2>" + (V.note ? "<p>" + esc(V.note) + "</p>" : "") + "<p>" + V.teams.map(function (t) { return esc(t.n) + " " + t.s + " (" + t.cr + " صح)"; }).join(" · ") + "</p>" + (V.undo ? '<div class="s2-more">' + b("s2-s", "undo", "", "↩ تراجع عن آخر سؤال") + "</div>" : "") + "<p>الجولة الثانية من الشاشة</p></div>";
      else if (V.phase === "board") h += '<div class="s2-line"><p style="' + col(V.turn) + '">الدور على <b>' + esc(V.teams[V.turn].n) + "</b></p>" + (V.undo ? b("s2-undo", "undo", "", "<span>↩ تراجع</span>") : "") + '</div><div class="s2-pb" data-free-scroll>' + V.cats.map(function (c) {
        return '<section class="s2-cat"><h3><span>' + esc(c.n) + '</span></h3><div class="s2-bs">' + V.cells.map(function (x, i) { return x.c !== c.id ? "" : b("s2-b g" + x.p, "open", i, "<b>" + x.p + "</b><small>" + C.NAME[x.p] + "</small>", x.st); }).join("") + "</div></section>"; }).join("") + "</div>";
      else {
        var q = V.cur, tie = V.phase === "tie", f;
        /* الحسم من الجوال مثل الشاشة: إحصاء/تعادل قبل الكشف وبعده. الوقت يرسل الحالة المطلوبة لا toggle */
        var tieBtns = '<div class="s2-more">' + b("s2-s", "tiestat", "", "🏅 بالإحصاء") + b("s2-s", "tieshare", "", "🤝 نخليها تعادل") + "</div>";
        if (q.a != null) f = '<p class="s2-ask">مين جاوب صح؟</p><div class="s2-aw" data-n="' + q.who.length + '">' + q.who.map(function (i) { return b("s2-tb", "award", i, face(i) + "<span>" + esc(V.teams[i].n) + "</span>", false, col(i)); }).join("") + b("s2-tb no", "award", -1, "<span>محد جاوب</span>") + "</div>" + (tie ? tieBtns : "");
        else f = '<div class="s2-go">' + b("s2-cta", "reveal", "", "اكشف الإجابة") + "</div>" + (tie ? tieBtns : '<div class="s2-more">' + q.helps.map(function (x) { return b("s2-s help", "help", x.k, "<b>" + x.i + "</b> " + x.t, !x.on); }).join("") + (q.wrong ? b("s2-s bad", "wrong", "", "✘ الأولى غلط") : "") + b("s2-s", "swap", "", "🔄 بدّل <small>" + (q.swaps ? "مرة لفريقكم · يستهلك الاستبدال" : "استخدمتوها") + "</small>", !q.swap) + (q.time ? b("s2-s", "pause", q.run ? 0 : 1, q.run ? "⏸ وقّف الوقت" : "▶ كمّل الوقت", q.left <= 0) : "") + (q.close ? b("s2-s", "closeq", "", "↩ رجوع للّوحة <small>مرة وحدة</small>") : "") + b("s2-s", "skip", "", "⏭ تخطّوا <small>بلا كشف</small>") + "</div>");
        h += '<div class="s2-q' + (q.a != null ? " rv" : "") + (q.dbl ? " dbl" : "") + '"><header><span class="s2-from">' + esc(q.c) + '</span><span class="s2-gr g' + q.p + '">' + (tie ? "سؤال الحسم" : "<b>" + q.p + "</b> " + C.NAME[q.p]) + "</span>" + (q.dbl ? '<span class="s2-x2">×2 دبل</span>' : "") + (q.time && q.a == null && !tie ? '<span class="s2-pt" id="s2-pt">' + secs() + "</span>" : "") + '</header><div class="s2-body"><div class="s2-qt"><span>' + esc(q.q) + "</span></div>" + (q.a != null ? '<div class="s2-ans"><small>الإجابة</small><span>' + esc(q.a) + "</span></div>" : '<p class="s2-hide">🙈 الإجابة تطلع هنا بعد الكشف</p>') + "</div><footer>" + f + "</footer></div>";
      }
    }
    root.innerHTML = h + '<p class="s2-net" id="s2-net">' + nt() + "</p>"; y = root.querySelector(".s2-pb"); if (y) y.scrollTop = top;
  }
  setInterval(function () { var el = document.getElementById("s2-pt"); if (el && V && V.cur) el.textContent = secs(); }, 250);
  document.addEventListener("submit", function (e) { if (e.target.id !== "cf") return; e.preventDefault(); var inv = Net.parseInvite(document.getElementById("cc").value); if (inv) location.href = location.pathname + "?room=" + inv.code + "&v=2" + (qs.get("local") ? "&local=1" : "") + "#k=" + inv.key + (inv.fp ? "&f=" + inv.fp : "") + (inv.hs ? "&hs=" + inv.hs : ""); else alert("الصق رابط الدعوة كاملاً مثل ما وصلك (فيه #k=…) — الرمز وحده ما يكفي لغرفة مشفّرة"); });
  document.addEventListener("click", function (e) { var x = e.target.closest && e.target.closest("[data-c]"); if (x && !x.disabled && V) cmd(x.getAttribute("data-c"), x.getAttribute("data-v")); });
  paint();
})();
