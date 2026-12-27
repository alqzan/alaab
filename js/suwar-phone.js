/* «تحدي الصور» — الجوال: لاعب (زر «احجز الإجابة») أو مقدّم (لوحة التحكم + الإجابة وشرحها).
   المقدّم يدخل برابط فيه host=مفتاح (من التلفزيون: «لوحة المقدّم»). */
(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  if (!params.has("room") && !params.has("join")) return; // this page is the TV
  document.body.classList.add("phone");
  if (/[#&]host=/.test(location.hash)) document.body.classList.add("sw-host");
  var code = (params.get("room") || "").replace(/\D/g, "").slice(0, 6), hostKey = ((location.hash.match(/[#&]host=([0-9a-f]{32})/) || [])[1] || ""); // سر المقدم من الـfragment فقط، لا query
  var roomKey = window.WshNet.keyFromHash(); // مفتاح الغرفة من fragment QR
  try { var rk0 = sessionStorage.getItem("sw_roomkey_" + code); if (window.WshNet.validKey(rk0)) roomKey = rk0; var hk0 = sessionStorage.getItem("sw_hostkey_" + code); if (hk0 && /^[0-9a-f]{32}$/.test(hk0)) hostKey = hk0; } catch (e) {} // تدوير بعد طرد ينجو من تحديث الصفحة
  var $ = function (s) { return document.querySelector(s); };
  var esc = window.ALAAB_UTIL.esc;
  var Store = { get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  var AVS = ["🦊", "🐪", "🦅", "🐱", "🐼", "🦁", "🐸", "🐙", "🦄", "🐧", "🐢", "🐝", "🦉", "🐬", "🐯", "🐨", "🐵", "🦒", "🐳", "🦜"];
  var meKey = "sw_me_v1" + (params.get("p") ? "_" + params.get("p") : "");
  var me = Store.get(meKey, null) || {}; if (!me.pids) me.pids = {};
  var pid = me.pids[code + (hostKey ? "h" : "")] || (me.pids[code + (hostKey ? "h" : "")] = window.WshNet.newPid(hostKey ? "h" : "p"));
  function saveMe() { Store.set(meKey, me); }
  saveMe();
  var V = null, net = null, joined = !!me.joined && me.joinedCode === code, kicked = false, full = false, closedRoom = false, tstat = "connecting", startedAt = Date.now(), endsAt = 0, sentBuzz = false;

  function hello() {
    if (!net) return; // ?join بلا رمز: نموذج الرمز أولاً، لا انهيار على net=null
    if (hostKey) net.send({ t: "hello", host: hostKey });
    else if (me.name && joined) net.send({ t: "hello", name: me.name, av: me.av || AVS[0], team: me.team });
  }
  function onMsg(m) {
    if (m.t === "rekey" && window.WshNet.validKey(m.key)) { roomKey = m.key; if (m.host) hostKey = m.host; try { sessionStorage.setItem("sw_roomkey_" + code, m.key); if (m.host) sessionStorage.setItem("sw_hostkey_" + code, m.host); } catch (e) {} if (net) net.close(); joinNet(); return; }
    if (m.t === "kicked") { kicked = true; joined = false; me.joined = false; saveMe(); render(); return; }
    if (m.t === "closed") { closedRoom = true; joined = false; me.joined = false; saveMe(); render(); return; }
    if (m.t === "full") { full = true; joined = false; me.joined = false; saveMe(); render(); return; }
    if (m.t === "who") { hello(); return; }
    if (m.t !== "state" && m.t !== "hstate") return;
    var changed = !V || V.st !== m.st || V.idx !== m.idx || V.phase !== m.phase; V = m; if (changed) sentBuzz = false;
    endsAt = m.paused ? 0 : Date.now() + (m.left || 0);
    if (m.t === "state" && m.me && m.me.team != null) { me.team = m.me.team; saveMe(); }
    render();
  }
  function joinNet() {
    net = window.WshNet.join("sw" + code, pid, { key: roomKey, onMsg: onMsg, onOpen: hello, onStatus: function (s) { tstat = s; refreshStatus(); } });
    hello();
  }
  var needKey = !roomKey && params.get("local") !== "1"; // 21b: بلا مفتاح لا قناة مكشوفة
  function connect() { if (needKey) return;
    if (!code) return;
    joinNet();
    setInterval(function () { if (hostKey || joined) net.send(V ? { t: "ping" } : (hostKey ? { t: "hello", host: hostKey } : { t: "hello", name: me.name, av: me.av || AVS[0], team: me.team })); refreshStatus(); }, 3000);
  }
  function statusKind() {
    if (tstat === "offline") return "offline"; if (tstat === "reconnecting") return "reconnecting"; var last = net ? net.lastHostMsg() : 0;
    if (!last) return (joined || hostKey) && Date.now() - startedAt > 9000 && tstat === "online" ? "noroom" : "connecting";
    return Date.now() - last > 12000 ? "reconnecting" : "online";
  }
  function refreshStatus() { var k = statusKind(), el = $("#pnet"); if (el) { el.textContent = { offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، بنعيد المحاولة أول ما يرجع", noroom: "🟡 ما لقينا الغرفة — تأكد من الرمز" + (roomKey ? "" : " وامسح QR لأن الغرفة مشفّرة والرمز وحده ما يكفي"), reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال تلقائياً…", connecting: "🟡 جاري الاتصال…", online: roomKey ? "" : window.WshNet.encLabel(null) }[k]; el.hidden = !el.textContent; } }
  function status() { return '<p class="pnet" id="pnet" hidden></p>'; }
  function send(m) { if (net) net.send(m); }

  /* ---------- player ---------- */
  function vJoin() {
    var av = me.av || AVS[0];
    return '<section class="pjoin"><h1 class="title sm">تحدي <em>الصور</em></h1><p class="room">الغرفة <b>' + esc(code) + '</b></p><form id="jf" autocomplete="off"><label>اسمك<input id="jn" maxlength="16" value="' + esc(me.name || "") + '" placeholder="اكتب اسمك" required></label>' +
      '<div class="avs" role="radiogroup" aria-label="اختر رمزك">' + AVS.map(function (a) { return '<button type="button" class="avb" data-av="' + a + '" aria-pressed="' + (a === av) + '">' + a + "</button>"; }).join("") + '</div><button class="btn go big" type="submit">ادخل ▶</button></form>' + (kicked ? '<p class="perr">تم إخراجك من الغرفة.</p>' : full ? '<p class="perr">الغرفة ممتلئة — اكتمل عدد اللاعبين.</p>' : "") + status() + "</section>";
  }
  function teamBtns() {
    var T = V && V.teams || [], mt = V && V.me ? V.me.team : -1;
    return '<div class="sw-pt">' + T.map(function (t, i) { return '<button class="sw-tb' + (mt === i ? " on" : "") + '" data-team="' + i + '" style="--c:' + t.color + '"><span>' + t.icon + "</span><b>" + esc(t.name) + "</b>" + (mt === i ? "<small>فريقك ✓</small>" : "<small>انضم</small>") + "</button>"; }).join("") + "</div>";
  }
  function head() {
    if (!V || !V.me) return "";
    var t = V.teams[V.me.team] || V.teams[0];
    return '<div class="me" style="--c:' + t.color + '"><span class="pav">' + esc(V.me.av) + "</span><b>" + esc(V.me.name) + '</b><span class="team">' + t.icon + " " + esc(t.name) + '</span><span class="pts">' + (V.fin ? V.fin.tot : V.scores)[V.me.team] + "<small>نقاط الفريق</small></span></div>";
  }
  function vPlayer() {
    if (!V || V.t !== "state") return '<section class="pjoin"><div class="msg big">⏳ بانتظار التلفزيون…</div>' + status() + "</section>";
    if (V.phase === "lobby") return head() + '<div class="pbody"><div class="msg">أنت داخل! 🎉<br><small>اختر فريقك، وانتظر المقدّم يبدأ اللعبة</small></div>' + teamBtns() + "</div>" + status();
    if (V.phase === "roundend") return head() + '<div class="pbody"><div class="msg big">🏁 انتهت الجولة ' + V.round + '</div><div class="msg">' + V.teams.map(function (t, i) { return t.icon + " " + esc(t.name) + ": <b>" + V.scores[i] + "</b> · 🏆 " + ((V.rwins || [])[i] || 0); }).join("<br>") + "</div><div class=\"msg\"><small>بانتظار المقدّم يبدأ الجولة التالية…</small></div></div>" + status();
    if (V.phase === "final") return head() + '<div class="pbody"><div class="msg big">🏁 انتهت اللعبة</div>' + finHtml() + "</div>" + status();
    var mt = V.me.team, T = V.teams, can = V.can && !sentBuzz, label, cls = "";
    if (V.st === "reveal") {
      var r = V.result; label = r && r.ok ? (r.team === mt ? "🎉 فريقك جاوب صح! +" + r.pts : "✔ " + esc(T[r.team].name) + " جاوب صح") : "ما أحد جاوب 🤷";
      return head() + '<div class="pbody"><div class="msg big ok">' + label + '</div><div class="msg"><small>اللغز ' + (V.idx + 1) + " من " + V.total + "</small><br>انتظروا اللغز التالي…</div></div>" + status();
    }
    if (V.st === "buzzed" && V.buzz) { label = V.buzz.team === mt ? "🔔 فريقك حجز! (" + esc(V.buzz.name) + ")" : "🔒 " + esc(T[V.buzz.team].name) + " حجز الإجابة"; cls = V.buzz.team === mt ? "mine" : "other"; }
    else if (V.paused) label = "⏸ متوقف مؤقتاً";
    else if (V.st === "steal") label = V.steal === mt ? "🎯 دورك — جاوب صح وخذ بونص!" : "⏳ دور الفريق الثاني";
    else if (can) label = "احجز الإجابة"; else if (V.locked.indexOf(mt) >= 0) label = "❌ فريقكم أخطأ — انتظروا";
    else label = "…";
    var tot = V.tot || 1, left = Math.max(0, endsAt ? endsAt - Date.now() : V.left || 0);
    return head() + '<div class="pbody"><div class="ptimer' + (left < 6000 ? " hot" : "") + '" id="ptimer"><span style="width:' + Math.min(100, left / tot * 100) + '%"></span><b id="ptb">' + Math.ceil(left / 1000) + '</b></div><button class="sw-buzz ' + (can ? "on " : "") + cls + '" id="buzz"' + (can ? "" : " disabled") + '><span class="bz">🔔</span><b>' + label + '</b></button><p class="hint2">اللغز ' + (V.idx + 1) + " من " + V.total + (V.final ? " · 🔥 نقاط ×٢" : "") + "</p></div>" + status();
  }

  /* ---------- host ---------- */
  var hostTick = null;
  function finHtml(head) { // نفس نتيجة التلفزيون: مجموع الجولات + عدد الجولات المكسوبة، والفائز أو التعادل
    var F = V.fin || { tot: V.scores, win: -1 }, T = V.teams;
    return (F.win >= 0 ? '<div class="msg big">🏆 ' + esc(T[F.win].name) + "</div>" : F.tied ? '<div class="msg big">⚔️ تعادل!</div>' : "") + (F.note ? '<div class="msg"><small>' + esc(F.note) + "</small></div>" : "") +
      (head ? "" : '<div class="msg">' + T.map(function (t, i) { return t.icon + " " + esc(t.name) + ": <b>" + F.tot[i] + "</b>" + (F.wins ? " · 🏆 " + F.wins[i] : ""); }).join("<br>") + "</div>");
  }
  function btn(a, label, cls, v, dis) { return '<button class="btn ' + (cls || "") + '" data-c="' + a + '"' + (v != null ? ' data-v="' + v + '"' : "") + (dis ? " disabled" : "") + ">" + label + "</button>"; }
  function vHost() {
    if (!V || V.t !== "hstate") return '<section class="pjoin"><div class="msg big">⏳ جاري الاتصال بالتلفزيون…</div>' + status() + "</section>";
    var T = V.teams, sc = '<div class="sw-hs">' + [0, 1].map(function (i) { return '<div class="hc" style="--c:' + T[i].color + '"><b>' + T[i].icon + " " + esc(T[i].name) + "</b><em>" + V.scores[i] + "</em><span>" + [-50, -10, 10, 50].map(function (d) { return '<button class="btn sm" data-c="adj" data-v="' + i + ":" + d + '">' + (d > 0 ? "+" : "") + d + "</button>"; }).join("") + "</span></div>"; }).join("") + "</div>";
    if (V.phase === "lobby") return '<div class="msg big">لوحة المقدّم 🎤</div><div class="msg">اللاعبون: ' + V.members.map(function (n, i) { return esc(T[i].name) + " " + n; }).join(" · ") + "</div>" + btn("start", "ابدأ اللعب ▶", "go big") + status();
    if (V.phase === "roundend") return '<div class="msg big">🏁 انتهت الجولة ' + V.round + "</div>" + sc + btn("nextround", "الجولة التالية ▶", "go big") + status();
    if (V.phase === "final") { var F = V.fin || {}; return '<div class="msg big">🏁 انتهت اللعبة</div>' + (F.wins ? finHtml() : finHtml(true) + sc) + (F.tied ? (F.canRound ? btn("tie-round", "⚡ لغز حسم", "go big") : "") + btn("tie-stat", "🏅 بالإحصاء") + btn("tie-share", "🤝 نخليها تعادل") : "") + btn("again", "🔁 لعبة جديدة", "big") + status(); }
    var pz = V.pz, st = V.st, left = Math.max(0, endsAt ? endsAt - Date.now() : V.left || 0);
    /* 2.12: رسم أصلي إن وُجد + قراءات بديلة لكل صورة (✔ تركّب / ✘ لا تركّب)
       عشان المقدّم يحكم على شرح الفريق لا على الكلمة المقصودة وحدها. */
    var picFace = function (p) {
      var art = p.art && window.SW_ART && window.SW_ART[p.art];
      return p.img ? '<img src="' + esc(p.img) + '" alt="">'
        : art ? '<span style="display:inline-block;width:44px;height:44px;vertical-align:middle">' + art.replace("<svg ", '<svg width="100%" height="100%" ') + "</span>"
        : "<span>" + esc(p.e) + "</span>";
    };
    var synLine = pz && !pz.dbl ? pz.pics.map(function (p, i) {
      var syn = (p.syn || []).map(function (x) { return (x.ok ? "✔ " : "✘ ") + esc(x.w); }).join(" · ");
      return syn ? "<p class=\"hx\">صورة " + (i + 1) + " تُقرأ أيضاً: " + syn + "</p>" : "";
    }).join("") : "";
    var comboLine = pz && pz.combo && pz.combo.length ? '<p class="hx">تركيبة بديلة تُقبل: ' + pz.combo.map(function (c) { return esc(c.a) + " (" + esc(c.note) + ")"; }).join("، ") + "</p>" : "";
    var pics = pz ? (pz.dbl ? pz.dbl.map(function (g) { return '<div class="hp">' + g.pics.map(picFace).join("") + "<small>→ " + esc(g.a) + "</small></div>"; }).join("") : '<div class="hp">' + pz.pics.map(function (p) { return picFace(p) + "<small>" + esc(p.d) + "</small>"; }).join("") + "</div>") : "";
    var stLabel = { think: "⏳ يفكرون", buzzed: V.buzz ? "🔔 " + esc(V.buzz.name) + " — " + esc(T[V.buzz.team].name) + " حجز" : "", steal: "🎯 دور " + (V.steal >= 0 ? esc(T[V.steal].name) : ""), reveal: "✔ انكشفت" }[st] || "";
    var hints = pz ? pz.h.map(function (h, i) { return '<li class="' + (i < V.hints ? "on" : "") + '">' + (i < V.hints ? "💡" : "🔒") + " " + esc(h) + "</li>"; }).join("") : "";
    var ctl = [], mo = [], hb = function (full) { if (V.maxHints > 0) ctl.push(btn("hint", "💡 تلميح" + (full ? " (" + V.hints + "/" + V.maxHints + ")" : ""), "", null, V.hints >= V.maxHints || V.cd > 0 || !!V.buzz || V.steal >= 0)); };
    if (st === "think") {
      [0, 1].forEach(function (t) { if (V.locked.indexOf(t) < 0 && !(V.cd > 0)) ctl.push(btn("buzzm", "🔔 " + esc(T[t].name), "tm", t)); });
      hb(true); if (V.mode === "progressive") ctl.push(btn("pic", "🖼 الصورة التالية")); ctl.push(btn("reveal", "🏳️ اكشف الإجابة"));
      mo.push(btn("skip", "⏭ تجاوز اللغز"));
    } else if (st === "steal") {
      ctl.push(btn("accept", "✔ صحيحة (+" + V.pts.steal + ")", "go big", V.steal), btn("reject", "✘ خاطئة", "bad big")); hb(false); ctl.push(btn("reveal", "🏳️ اكشف الإجابة"));
      mo.push(btn("skip", "⏭ تجاوز اللغز"));
    } else if (st === "buzzed") {
      ctl.push(btn("accept", "✔ صحيحة (+" + V.pts[V.steal >= 0 ? "steal" : "first"] + ")", "go big"), btn("reject", "✘ خاطئة", "bad big")); hb(false);
      mo.push(btn("steal", "🎯 دور الفريق الآخر"), btn("reopen", "🔓 إعادة فتح الحجز"));
    } else if (st === "reveal") {
      ctl.push(btn("next", V.idx + 1 >= V.total ? "🏁 النتيجة النهائية" : "➡ اللغز التالي", "go big"));
      if (!(V.result && V.result.ok)) [0, 1].forEach(function (t) { ctl.push(btn("award", "منح لـ " + esc(T[t].name), "tm", t)); });
      mo.push(btn("redo", "🔁 إعادة اللغز"));
    }
    mo.push(btn("pause", V.paused ? "▶ استئناف" : "⏸ إيقاف مؤقت"), btn("end", "✕ إنهاء اللعبة", "bad sm"));
    ctl.push('<button class="btn ghost" data-more="1">' + (moreOpen ? "✕ إغلاق" : "⋯ المزيد") + "</button>");
    var card = pz ? '<div class="sw-hp">' + pics + '<div class="ha"><small>الإجابة</small><b>' + esc(pz.a) + "</b>" + (pz.alt.length ? "<small>تُقبل أيضاً: " + esc(pz.alt.join("، ")) + "</small>" : "") + "</div><p class=\"hr\">🔗 " + esc(pz.r || "") + "</p><p class=\"hx\">" + esc(pz.x || "") + "</p>" + synLine + comboLine + "</div>" : "";
    return '<div class="sw-hh"><span>اللغز <b>' + (V.idx + 1) + "/" + V.total + "</b></span><span>" + stLabel + '</span><span class="ptimer-s" id="hts">' + Math.ceil(left / 1000) + "s</span></div>" + card + '<div class="sw-hctl">' + ctl.join("") + "</div>" + (moreOpen ? '<div class="sw-hctl more">' + mo.join("") + "</div>" + sc : "") + (pz ? '<ol class="sw-hl">' + hints + "</ol>" : "") + status();
  }

  var moreOpen = false;
  function render() {
    var app = $("#app"), f = document.activeElement, id = f && f.id, h;
    if (!code || needKey) h = '<section class="pjoin"><h1 class="title sm">تحدي <em>الصور</em></h1><form id="cf"><label>الصق رابط الدعوة كاملاً<input id="cc" dir="ltr" placeholder="https://…?room=12345#k=…" autocomplete="off"></label><button class="btn go big">دخول</button></form><p class="pnet">الدخول بمسح QR من التلفزيون أو لصق رابط الدعوة — الرقم وحده ما يدخّلك غرفة مشفّرة.</p></section>';
    else if (closedRoom) h = '<section class="pjoin"><div class="msg big">🚪 انقفلت الغرفة<br><small>المضيف أنهى الجلسة للكل — امسح QR الغرفة الجديدة من الشاشة</small></div></section>';
    else if (hostKey) h = vHost(); else h = (joined && !kicked) ? vPlayer() : vJoin();
    app.innerHTML = h;
    if (id) { var el = document.getElementById(id); if (el) el.focus(); }
    refreshStatus();
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest(".avb");
    if (a) { me.av = a.getAttribute("data-av"); saveMe(); [].forEach.call(document.querySelectorAll(".avb"), function (x) { x.setAttribute("aria-pressed", x === a); }); return; }
    var tb = e.target.closest("[data-team]"); if (tb) { send({ t: "team", team: +tb.getAttribute("data-team") }); me.team = +tb.getAttribute("data-team"); saveMe(); return; }
    if (e.target.closest("[data-more]")) { moreOpen = !moreOpen; render(); return; }
    var c = e.target.closest("[data-c]"); if (c) { if (moreOpen && c.getAttribute("data-c") !== "adj") { moreOpen = false; setTimeout(render, 0); } send({ t: "cmd", a: c.getAttribute("data-c"), v: c.getAttribute("data-v") }); if (navigator.vibrate) try { navigator.vibrate(20); } catch (er) {} return; }
    var bz = e.target.closest("#buzz"); if (bz && !bz.disabled) { sentBuzz = true; send({ t: "buzz" }); if (navigator.vibrate) try { navigator.vibrate([60, 40, 60]); } catch (er) {} bz.disabled = true; bz.classList.remove("on"); }
  });
  document.addEventListener("submit", function (e) {
    if (e.target.id === "cf") { e.preventDefault(); var inv = window.WshNet.parseInvite($("#cc").value); if (inv) { location.href = location.pathname + "?room=" + inv.code + (params.get("local") ? "&local=1" : "") + "#k=" + inv.key + (inv.fp ? "&f=" + inv.fp : ""); } else alert("الصق رابط الدعوة كاملاً مثل ما وصلك (فيه #k=…) — الرمز وحده ما يكفي لغرفة مشفّرة"); return; }
    if (e.target.id !== "jf") return; e.preventDefault();
    var n = $("#jn").value.replace(/\s+/g, " ").trim().slice(0, 16); if (!n) return;
    me.name = n; me.av = me.av || AVS[0]; me.joined = true; me.joinedCode = code; joined = true; kicked = false; saveMe(); hello(); render();
  });
  setInterval(function () {
    if (!V) return; var left = Math.max(0, endsAt ? endsAt - Date.now() : V.left || 0);
    var tb = $("#ptb"); if (tb) { tb.textContent = Math.ceil(left / 1000); var sp = $("#ptimer span"); if (sp) sp.style.width = Math.min(100, left / (V.tot || 1) * 100) + "%"; $("#ptimer").classList.toggle("hot", left < 6000); }
    var hs = $("#hts"); if (hs) hs.textContent = Math.ceil(left / 1000) + "s";
  }, 500);
  connect(); render();
  window.SW_PHONE = { state: function () { return V; } };
})();
