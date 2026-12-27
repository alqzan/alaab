/* «سين جيم» — جوال المتحكم (اختياري): يعرض اللوحة ويرسل أوامر الاختيار والكشف والنقاط ووسائل المساعدة إلى التلفزيون.
   الإجابة الصحيحة تظهر على الجوال فقط، والتلفزيون يكشفها عند الضغط على «كشف الإجابة». */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var qs = new URLSearchParams(location.search);
  if (!qs.has("room")) return; // هذه الصفحة التلفزيون
  if (qs.get("v") === "2") return; // جوال النسخة الجديدة → sj-phone.js
  document.body.classList.add("phone");
  var Net = window.WshNet, code = (qs.get("room") || "").replace(/\D/g, "").slice(0, 7), roomKey = Net.keyFromHash();
  function netText() { return { online: "🟢 متصل · " + Net.encLabel(roomKey), connecting: "🟡 جاري الاتصال بالتلفزيون…", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال تلقائياً…", offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، بنعيد المحاولة أول ما يرجع" }[tstat] || "🟡 جاري الاتصال…"; }
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return AU.esc(s); } /* ALAAB_UTIL */
  var Store = { get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  var tab = qs.get("p") ? "_" + qs.get("p") : "";
  var me = Store.get("sj_me_v1" + tab, {}) || {};
  var pid = me.pid || (me.pid = Net.newPid("s"));
  Store.set("sj_me_v1" + tab, me);
  var V = null, net = null, tstat = "connecting", app = $("#app"), at = 0;
  var TCOL = ["#3B82F6", "#F97316", "#16A34A", "#A855F7"], LB = { two: "② جاوب جوابين", call: "📞 اتصال بصديق", dbl: "×2 دبل النقاط" };

  var taken = "";
  var hs = Net.hsFromHash();
  function hello() { if (net) net.send({ t: "hello", hs: hs }); }
  function onMsg(m) {
    if (m.t === "who") { hello(); return; }
    if (m.t === "taken") { V = null; taken = m.secret ? "التحكم يحتاج رمز المقدم الخاص من الشاشة — امسحه من التلفزيون" : m.kicked ? "التلفزيون فصل هذا الجوال" : "فيه جوال ثاني يتحكم بالمباراة — جوال واحد فقط للمقدم"; render(); return; }
    if (m.t !== "state") return;
    taken = ""; V = m; at = Date.now(); render();
  }
  var needKey = !roomKey && qs.get("local") !== "1"; // 21b: بلا مفتاح لا قناة مكشوفة
  net = needKey ? null : Net.join(code, pid, { key: roomKey, onMsg: onMsg, onOpen: hello, onStatus: function (s) { tstat = s; var el = $(".pnet"); if (el) el.textContent = netText(); } });
  hello(); setInterval(function () { if (net) net.send({ t: V ? "ping" : "hello", hs: hs }); }, 3000);
  function cmd(c, extra) { if (!net) return; var m = { t: "cmd", c: c }; if (extra) for (var k in extra) m[k] = extra[k]; net.send(m); if (navigator.vibrate) navigator.vibrate(25); }

  function secs() { if (!V || !V.cur) return 0; var l = V.cur.left; if (V.cur.running || V.cur.call) l -= Date.now() - at; return Math.max(0, Math.ceil(l / 1000)); }
  function render() {
    var h;
    if (needKey) h = '<div class="panel pc"><h2 class="sj-logo" style="font-size:3em">سين جيم</h2><p>⛔ الرمز وحده ما يدخّلك غرفة مشفّرة، وبلا مفتاح ما نفتح قناة مكشوفة.</p><form id="cf"><label>الصق رابط دعوة المقدم كاملاً<input id="cc" dir="ltr" placeholder="https://…?room=912345#k=…&hs=…" autocomplete="off" style="display:block;margin:8px auto;padding:10px;width:92%"></label><button class="btn go big" type="submit">دخول</button></form><p>أو امسح QR من الشاشة.</p></div>';
    else if (taken && !V) h = '<div class="panel pc"><h2 class="sj-logo" style="font-size:3em">سين جيم</h2><p>🔒 ' + esc(taken) + "</p></div>";
    else if (!V || V.phase === "idle") h = '<div class="panel pc"><h2 class="sj-logo" style="font-size:3em">سين جيم</h2><p>غرفة <b dir="ltr">' + esc(code) + "</b></p><p>بانتظار بدء المباراة على التلفزيون…</p></div>";
    else {
      var N = V.names, teams = '<div class="pteams" style="grid-template-columns:repeat(' + N.length + ',1fr)">' + N.map(function (x, t) { return '<div class="pt' + (V.turn === t && V.phase !== "end" ? " on" : "") + '" style="border-color:' + TCOL[t] + '">' + esc(N[t]) + "<b>" + (V.scores ? V.scores[t] : 0) + "</b></div>"; }).join("") + "</div>";
      if (V.phase === "end") h = '<div class="pc">' + teams + '<div class="panel"><h2 class="sj-logo" style="font-size:2.4em">' + (V.noRound ? "لم تُلعب جولة" : V.tie ? "⚔️ تعادل — الحسم من الشاشة" : V.noWinner ? "لا فائز — صفر للكل" : V.win < 0 ? "تعادل 🤝" : "فاز " + esc(N[V.win]) + " 🏆") + "</h2>" + (V.note ? "<p>" + esc(V.note) + "</p>" : "") + (V.correct ? "<p>" + N.map(function (n, t) { return esc(n) + " " + V.scores[t] + " (" + V.correct[t] + " صح)"; }).join(" · ") + "</p>" : "") + "</div></div>";
      else if (V.phase === "board") {
        var hd = V.cats.map(function (c) { return '<div class="ch" title="' + esc(c.n) + '">' + c.i + "<small>" + esc(c.n) + "</small></div>"; }).join(""), cells = "";
        for (var r = 0; r < 6; r++) for (var ci = 0; ci < 6; ci++) { var i = ci * 6 + r, c = V.cells[i]; cells += '<button class="cell p' + c.p + (c.st ? " t" + (c.by < 0 ? "x" : c.by) : "") + '" data-i="' + i + '"' + (c.st ? " disabled" : "") + ">" + (c.st ? "·" : c.p) + "</button>"; }
        h = '<div class="pc">' + teams + '<p style="font-weight:900">اختر سؤالاً لفريق ' + esc(N[V.turn]) + '</p><div class="pboard">' + hd + cells + "</div></div>";
      } else if (V.cur) {
        var cu = V.cur, ctl;
        if (!cu.revealed) {
          ctl = '<div class="btns two">' + ["two", "dbl"].map(function (k) { return '<button class="btn sm' + (k === "dbl" ? " gold" : "") + '" data-life="' + k + '"' + (cu.can[k] ? "" : " disabled") + ">" + LB[k] + "</button>"; }).join("") + "</div>" +
            '<div class="btns">' + (cu.two && cu.attempt === 1 ? '<button class="btn bad" data-c="wrong">✘ المحاولة الأولى خاطئة</button>' : "") +
            '<button class="btn gold" data-c="reveal">👁 كشف الإجابة على التلفزيون</button><div class="btns two"><button class="btn" data-c="pause"' + (cu.left <= 0 && !cu.call ? " disabled" : "") + '>' + (cu.left <= 0 && !cu.call ? "⏰ انتهى الوقت" : cu.running ? "⏸ إيقاف" : "▶ استئناف") + '</button>' + '<button class="btn" data-c="swap"' + (cu.swap ? "" : " disabled") + '>🔄 بدّل (' + (cu.swaps ? "مرة لفريقكم" : "استخدمتوها") + ")</button>" + (cu.call ? '<button class="btn" data-c="callend">إنهاء الاتصال</button>' : '<button class="btn" data-c="cancel"' + (cu.cancel ? "" : " disabled") + '>↩ رجوع (مرة وحدة)</button>') + "</div></div>";
        } else ctl = '<p style="font-weight:900">من فاز بالسؤال؟</p><div class="btns">' + N.map(function (n, t) { return '<button class="btn" style="background:' + TCOL[t] + ';color:#fff" data-award="' + t + '">' + esc(n) + "</button>"; }).join("") + '<button class="btn" data-award="-1">لا أحد</button></div>';
        h = '<div class="pc">' + teams + '<div class="pq"><div style="font-weight:900">' + cu.p + " نقطة" + (cu.dbl ? " · ×2" : "") + (cu.two ? " · المحاولة " + cu.attempt + "/2" : "") + (!cu.revealed ? " · ⏱ " + secs() + (cu.call ? " (اتصال)" : "") : "") + '</div><div class="qt">' + esc(cu.q) + '</div>' + (cu.a ? '<div class="ans">✔ ' + esc(cu.a) + '</div>' : '<div class="ans">🔒 الإجابة محجوبة حتى الكشف</div>') + '<small>الإجابة ما توصل جوالك إلا بعد كشفها على التلفزيون</small></div>' + ctl + "</div>";
      } else h = '<div class="pc">' + teams + "</div>";
    }
    app.innerHTML = h + '<div class="pnet">' + netText() + "</div>";
  }
  setInterval(function () { if (V && V.cur && !V.cur.revealed && (V.cur.running || V.cur.call)) render(); }, 1000);
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || b.disabled) return;
    if (b.dataset.i != null) cmd("pick", { i: +b.dataset.i });
    else if (b.dataset.c) cmd(b.dataset.c);
    else if (b.dataset.life) cmd("life", { v: b.dataset.life });
    else if (b.dataset.award != null) cmd("award", { v: +b.dataset.award });
  });
  document.addEventListener("submit", function (e) {
    if (e.target.id !== "cf") return; e.preventDefault();
    var inv = Net.parseInvite(document.getElementById("cc").value);
    if (inv) location.href = location.pathname + "?room=" + inv.code +
      (qs.get("local") ? "&local=1" : "") + "#k=" + inv.key +
      (inv.fp ? "&f=" + inv.fp : "") + (inv.hs ? "&hs=" + inv.hs : "");
    else alert("الصق رابط الدعوة كاملاً مثل ما وصلك (فيه #k=…) — الرمز وحده ما يكفي لغرفة مشفّرة");
  });
  render();
})();
