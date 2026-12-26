/* «شفرة ألعاب» — أدوات مشتركة بين الجوال والشاشة: اللوحة، النصوص، السجل، الإعدادات، الأصوات. */
(function () {
  "use strict";
  var C = window.SHAFRA_CFG; if (!C || !C.on) return;
  var E = window.SHAFRA, W = window.SHAFRA_WORDS, params = new URLSearchParams(location.search);
  document.documentElement.classList.add("shf"); document.title = C.name;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var AV = E.AV;
  var TEAM = { r: { n: "الأحمر", s: "◆" }, b: { n: "الأزرق", s: "●" } };
  /* لكل نوع شكل مع اللون، فما نعتمد على اللون وحده */
  var KIND = { r: { s: "◆", t: "الأحمر" }, b: { s: "●", t: "الأزرق" }, n: { s: "▬", t: "محايدة" }, x: { s: "✖", t: "السوداء" }, g: { s: "✔", t: "خضراء" } };
  function num(n) { return n === E.INF ? "∞" : String(n); }
  function player(v, id) { return v.players.filter(function (p) { return p.id === id; })[0] || null; }
  function pname(v, id) { var p = player(v, id); return p ? p.name : "لاعب"; }
  function tag(t) { return '<span class="s-tag ' + t + '"><i>' + TEAM[t].s + "</i>" + TEAM[t].n + "</span>"; }
  function team(v, t, f) { return v.players.filter(function (p) { return p.team === t && (!f || f(p)); }); }

  /* ---- اللوحة: o = {key, marks, live, size, me} — key يوصل من جهاز الكابتن نفسه بس ---- */
  function board(v, o) {
    var h = "", key = o.key || "", duo = v.set && v.set.mode === "duo", F = v.phase === "OVER" && v.full || {}, full = F.k || "", mk = o.marks || [];
    for (var i = 0; i < 25; i++) {
      var w = v.words[i] || "", op = v.open[i], two = duo && F.r && F.b ? [F.r.charAt(i), F.b.charAt(i)] : null, dn = duo && !op && v.dn ? ["r", "b"].filter(function (t) { return v.dn[t].indexOf(i) >= 0; }) : [], k = !op && two ? (two.indexOf("g") >= 0 ? "g" : two.indexOf("x") >= 0 ? "x" : "n") : op || full.charAt(i) || key.charAt(i), nom = v.noms[i] || [], cls = "s-w" + (op ? " open o-" + op : k ? " k-" + k : "") + (v.last === i && op ? " just" : "") + (v.pend && v.pend.i === i ? " wait" : "") + (!op && mk.indexOf(i) >= 0 ? " mark" : "") + (nom.length ? " nom" : "") + (o.me && nom.indexOf(o.me) >= 0 ? " mine" : "") + (dn.length ? " tried" : "");
      h += '<button type="button" class="' + cls + '" data-w="' + i + '"' + (o.live && !op ? "" : ' aria-disabled="true"') + (o.live && !op ? "" : ' tabindex="-1"') + ' aria-label="' + esc(w) + (k ? "، " + KIND[k].t : "") + (nom.length ? "، مرشحة" : "") + (dn.length ? "، طلعت محايدة عند " + dn.map(function (t) { return TEAM[t].n; }).join(" و") : "") + '">' + (two ? '<i class="s-k two"><u class="r">' + KIND[two[0]].s + '</u><u class="b">' + KIND[two[1]].s + "</u></i>" : k ? '<i class="s-k">' + KIND[k].s + "</i>" : "") + (dn.length ? '<span class="s-dn">' + dn.map(function (t) { return '<i class="' + t + '">' + TEAM[t].s + "▬</i>"; }).join("") + "</span>" : "") + "<b>" + esc(w) + "</b>" +
        (nom.length ? '<span class="s-noms">' + nom.slice(0, 3).map(function (id) { return "<i>" + ((player(v, id) || {}).av || "") + "</i>"; }).join("") + (nom.length > 3 ? "<em>+" + (nom.length - 3) + "</em>" : "") + "</span>" : "") + (!op && mk.indexOf(i) >= 0 ? '<span class="s-mk">★</span>' : "") + "</button>";
    }
    return '<div class="s-board" data-size="' + (o.size || 2) + '" dir="rtl">' + h + "</div>";
  }
  /* حجم الخط: المستوى اللي اختاره اللاعب، وينزل للكلمة الطويلة بس لين تكفي سطر واحد بدون قص */
  var cv = null, SCALE = { 1: .8, 2: 1, 3: 1.25 };
  function fit() {
    var bs = document.querySelectorAll(".s-board"); if (!bs.length) return; if (!cv) cv = document.createElement("canvas").getContext("2d");
    Array.prototype.forEach.call(bs, function (b) {
      var c = b.querySelector(".s-w"); if (!c || !c.clientWidth) return; var cw = c.clientWidth - 3, ch = c.clientHeight, base = Math.min(cw * .285, ch * .42), want = base * (SCALE[b.getAttribute("data-size")] || 1);
      cv.font = "800 100px Thmanyah Sans, 'Segoe UI', Tahoma, sans-serif";
      Array.prototype.forEach.call(b.querySelectorAll(".s-w > b"), function (el) { var m = cv.measureText(el.textContent).width / 100, f = Math.max(8, Math.min(want, cw * .97 / m, ch * .5)).toFixed(1) + "px"; if (el.style.fontSize !== f) el.style.fontSize = f; });
    });
  }
  window.addEventListener("resize", function () { setTimeout(fit, 30); }); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

  /* ---- وش يصير الحين؟ سطر واحد نفسه عند الكل، ومع النداء لو الدور علي ---- */
  function turnText(v, me) {
    var t = v.turn, n = TEAM[t] ? TEAM[t].n : "", mine = me && me.team === t;
    if (v.stall) return "توقفنا: ما بقى مخمّن بالفريق " + TEAM[v.stall].n; if (v.paused) return "المضيف وقّف اللعبة شوي";
    if (v.disp) return "اعتراض على «" + v.clue.w + "»"; if (v.pend) return v.pend.slow ? "ننتظر جوال الكابتن يرد…" : "نكشف «" + v.words[v.pend.i] + "»…";
    if (v.set.mode === "duo") switch (v.phase) {
      case "CLUE": return mine ? "دورك: اكتب التلميح" : "التلميح من الطرف " + n; case "GUESS": return (me ? mine ? "الطرف الثاني يخمّن: " : "خمّن: " : "الطرف " + TEAM[E.other(t)].n + " يخمّن: ") + v.clue.w + "، " + num(v.clue.n); case "LAST": return "الفرصة الأخيرة: خمّنوا بدون تلميح";
    }
    switch (v.phase) {
      case "DEAL": return "نجهز اللوحة…";
      case "CLUE": return mine && me.cap ? "دورك: اكتب التلميح" : "دور " + n + ": الكابتن يفكر";
      case "GUESS": return (mine && !me.cap ? "خمّنوا: " : "دور " + n + " يخمّن: ") + v.clue.w + "، " + num(v.clue.n);
      case "PEN": return mine && me.cap ? "التلميح مخالف: اكشف كلمة لفريقك" : "تلميح مخالف: كابتن " + n + " يكشف كلمة";
    }
    return "";
  }
  function clueBox(v) {
    if (!v.clue) return ""; return '<div class="s-clue ' + v.turn + '"><b>' + esc(v.clue.w) + "</b><i>" + num(v.clue.n) + "</i><small>" + (v.left === E.INF ? "بلا حد" : v.left === 1 ? "باقي تخمين" : v.left === 2 ? "باقي تخمينين" : "باقي " + v.left + " تخمينات") + "</small></div>";
  }
  function rem(v, t) { return '<span class="s-rem ' + t + (v.turn === t && v.phase !== "OVER" ? " on" : "") + '"><i>' + TEAM[t].s + "</i><b>" + v.rem[t] + "</b></span>"; }
  /* الثنائي: كم كلمة لقينا وكم دور باقي */
  function duoBar(v) { return '<span class="s-duo"><b class="g">✔ ' + v.found + '<small>/15</small></b><b class="t">⏳ ' + v.turns + "<small>" + (v.turns === 1 ? " دور" : " أدوار") + "</small></b></span>"; }
  function clock(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return s >= 60 ? Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2) : String(s); }
  function log(v) {
    if (!v.log.length) return '<p class="s-dim">ما فيه تلميحات للحين</p>';
    var END = { noclue: "خلص الوقت بدون تلميح", time: "خلص الوقت", viol: "تلميح مخالف", stop: "وقفوا", fin: "كملت كلمات الطرف" };
    return '<ol class="s-log">' + v.log.map(function (e) { return '<li class="' + e.t + '">' + (e.last ? "<b>الفرصة الأخيرة</b>" : e.pen ? "<b>كشف بعد المخالفة</b>" : e.w ? "<b>" + esc(e.w) + " · " + num(e.n) + "</b>" : "<b>بدون تلميح</b>") + "<span>" + e.g.map(function (g) { return '<em class="o-' + g.c + '">' + KIND[g.c].s + " " + esc(v.words[g.i]) + "</em>"; }).join("") + (END[e.end] ? "<small>" + END[e.end] + "</small>" : "") + "</span></li>"; }).join("") + "</ol>";
  }
  function winText(v) {
    var w = v.win, t = w.team, o = E.other(t), bt = w.best ? "أفضل تلميح: <b>" + esc(w.best.w) + "، " + num(w.best.n) + "</b> من " + esc(pname(v, w.best.by)) + " (" + w.best.h + " صح)" : "";
    if (v.set.mode === "duo") return t === "all" ? { h: "كسبتوا سوا!", p: "لقيتوا الـ15 كلمة" + (v.turns > 0 ? " وباقي لكم " + v.turns + (v.turns === 1 ? " دور" : " أدوار") : " بالفرصة الأخيرة"), best: bt } : { h: "خسرتوا هالمرة", p: (w.why === "black" ? "انكشفت كلمة سوداء" : "غلطة وحدة بالفرصة الأخيرة تكفي") + " · لقيتوا " + v.found + " من 15", best: bt };
    return { h: "فاز " + TEAM[t].n, p: w.why === "black" ? TEAM[o].n + " كشفوا الكلمة السوداء" : w.why === "gift" ? TEAM[o].n + " كشفوا لهم آخر كلمة" : "كشفوا كل كلماتهم", best: bt };
  }
  function score(v) { if (v.set.mode === "duo") return '<span class="s-score"><b>✔ ' + v.score.w + "</b> فوز<u>·</u><b>✖ " + v.score.l + "</b> خسارة</span>"; return '<span class="s-score">' + tag("r") + "<b>" + v.score.r + "</b><u>:</u><b>" + v.score.b + "</b>" + tag("b") + "</span>"; }

  /* ---- الشرح: ٤ بطاقات ---- */
  var CARDS = [["🧭", "الكابتن يعرف", "كل فريق له كابتن يشوف ألوان الكلمات بجواله. البقية يشوفون الكلمات بس."], ["💬", "كلمة ورقم", "يعطيكم كلمة وحدة وعدد الكلمات اللي تقصدها. مثل: بحر، 2."], ["👆", "رشّحوا ثم اكشفوا", "ضغطة ترشّح الكلمة، وضغطة مطوّلة تكشفها. لكم الرقم وزيادة تخمين."], ["✖", "انتبهوا من السوداء", "كلمة الخصم تنحسب له، والسوداء تخسّركم على طول."]];
  var DUO = [["🤝", "أنتم فريق واحد", "كل طرف يشوف مفتاحه هو بس، وفيه 9 كلمات خضراء للطرف الثاني."], ["💬", "كلمة ورقم", "مرة تعطي تلميح ومرة تخمّن. الهدف 15 كلمة قبل ما تخلص الأدوار."], ["▬", "المحايدة", "تنهي الدور. ممكن تكون خضراء عند الطرف الثاني."], ["✖", "ثلاث سود لكل طرف", "كشف وحدة منها يخسّركم سوا."]];
  function cards(v) { return '<div class="s-cards">' + (v && v.set.mode === "duo" ? DUO : CARDS).map(function (c) { return "<div><i>" + c[0] + "</i><b>" + c[1] + "</b><p>" + c[2] + "</p></div>"; }).join("") + "</div>"; }
  MAJLIS_HOWTO.add("cn", { name: C.name, icon: C.icon, color: "#1f5f6b", btn: "كيف نلعب؟", peek: ["🧭", "💬", "✖"], start: '[data-a="play"]', slides: function () {
    var h = MAJLIS_HOWTO.h; return [
      { t: "ادخلوا بجوالاتكم 📱", p: "كل واحد يمسح الباركود ويكتب اسمه. فريقين، ولكل فريق كابتن.", art: h.r(h.tv(h.e("🔳", "", 0) + "<b>K7WD</b>") + h.ph(h.e("🧭", "sm") + "<b>الكابتن</b>", "", .6) + h.ph(h.e("🦊", "sm") + "<b>مخمّن</b>", "", 1)) },
      { t: "الكابتن بس يعرف الألوان", p: CARDS[0][2], art: h.r(h.c("◆ برج", "rd", 0) + h.c("● عين", "bl", .3) + h.c("▬ خيمة", "w", .6) + h.c("✖ مفتاح", "k", .9), "nw") },
      { t: "كلمة ورقم", p: CARDS[1][2], tip: "ممنوع كلمة موجودة على اللوحة.", art: h.v(h.c("بحر · 2", "a big pop", 0) + h.r(h.c("سمك", "", .8) + h.c("قارب", "", 1.1) + h.c("جبل", "", 1.4))) },
      { t: "رشّحوا ثم اكشفوا", p: CARDS[2][2], tip: CARDS[3][2], art: h.r(h.c("◆ سمك", "rd fl", .3) + h.c("▬ جبل", "w fl", 1.1) + h.c("✖ مفتاح", "k sh", 1.8), "nw") }]; } });

  /* ---- الإعدادات: نفسها على الشاشة وجوال المضيف. data-set + data-v ---- */
  function settings(v) {
    var s = v.set, chip = function (k, val, t, on) { return '<button type="button" class="chip" data-set="' + k + '" data-v="' + val + '" aria-pressed="' + !!on + '">' + t + "</button>"; }, row = function (t, sm, b) { return '<div class="s-f"><span>' + t + (sm ? "<small>" + sm + "</small>" : "") + '</span><div class="chips">' + b + "</div></div>"; };
    var tm = function (k) { return E.TIMES.map(function (x) { return chip(k, x, x ? x + " ث" : "بدون", s[k] === x); }).join(""); };
    var pk = Object.keys(W.packs).map(function (k) { return chip("pack", k, W.packs[k].icon + " " + W.packs[k].name, s.packs.indexOf(k) >= 0); }).join("");
    var duo = s.mode === "duo", cn = v.ncustom != null ? v.ncustom : (v.custom || []).length; if (cn >= 25) pk += chip("pack", "custom", "✍️ كلماتنا (" + cn + ")", s.packs.indexOf("custom") >= 0);
    return row("طريقة اللعب", duo ? "طرفين يلعبون سوا، من لاعبين اثنين" : "فريقين، من 4 لاعبين", chip("mode", "team", "◆● فريقين", !duo) + chip("mode", "duo", "🤝 ثنائي", duo)) + (duo ? row("عدد الأدوار", "9 الأصعب", E.TURNS.map(function (x) { return chip("turns", x, x, s.turns === x); }).join("")) : "") + row("حزم الكلمات", "", pk) + row(duo ? "وقت التلميح" : "وقت الكابتن", "", tm("tc")) + row("وقت التخمين", "", tm("tg")) + row("موافقة الأغلبية", "الكلمة ما تنكشف إلا لو رشّحها أكثر من نص الفريق", chip("major", 1, "إيه", s.major) + chip("major", 0, "لا", !s.major));
  }
  /* كلمات المضيف: لغرفته بس. تنكتب من جواله (الريموت ما يكتب) */
  function custom(v) { var n = (v.custom || []).length; return '<div class="s-f"><span>كلماتكم الخاصة<small>من 25 إلى 200 كلمة، كل كلمة بسطر أو بينها فاصلة. تبقى بغرفتك بس.</small></span><textarea id="s-own" rows="4" placeholder="أبو فهد، المزرعة، …" aria-label="كلماتكم الخاصة">' + esc((v.custom || []).join("، ")) + '</textarea><p class="s-dim" id="s-ownn">' + (n ? "محفوظ " + n + " كلمة" : "") + '</p><button type="button" class="btn sm" data-a="own">احفظ الكلمات</button></div>'; }
  function parseOwn(t) { return String(t).split(/[\n,،؛;]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 400); }
  function setMsg(b) { var k = b.getAttribute("data-set"), v = b.getAttribute("data-v"); return { a: "set", k: k, v: k === "pack" || k === "mode" ? v : k === "major" ? v === "1" : +v }; }

  function qr(text) { try { var q = window.qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 24, scalable: true }); } catch (e) { return ""; } }
  function keep() { var s = ""; ["ps", "mq", "local"].forEach(function (k) { if (params.get(k)) s += "&" + k + "=" + encodeURIComponent(params.get(k)); }); return s; }
  function joinUrl(code, k, i) { var srv = i && window.WshNet ? WshNet.ns("shf").chanServerPart(code, i) : "";
    return location.origin.replace(/^null$/, "file://") + location.pathname.replace(/[^/]*$/, C.page) + "?room=" + code + keep() + (k || i ? "#" + [k ? "k=" + k : "", i ? "i=" + i : ""].filter(Boolean).join("&") + srv : ""); } // r/j اعتماد خادم الغرفة في الـfragment متى جهز
  function toast(t) { var el = document.getElementById("s-toast"); if (!el) { el = document.createElement("div"); el.id = "s-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); } el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, 2600); }
  function wake() { var lock = null, ask = function () { if (document.hidden || !navigator.wakeLock || lock && !lock.released) return; try { navigator.wakeLock.request("screen").then(function (l) { lock = l; }).catch(function () {}); } catch (e) {} }; ask(); document.addEventListener("visibilitychange", ask); document.addEventListener("pointerdown", ask); }

  /* ---- أصوات قصيرة: الشاشة أو جوال المضيف. الكشف نفسه للكل، فما يفضح شي قبل اللون ---- */
  var AC = null, mute = false; try { mute = localStorage.getItem("shf_mute") === "1"; } catch (e) {}
  function ac() { if (mute) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC; } catch (e) { return null; } }
  document.addEventListener("pointerdown", function () { ac(); });
  function tone(f, at, d, g, type) { var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return; g = (g || .15) * _g; var c = ac(); if (!c || c.state !== "running") return; var o = c.createOscillator(), a = c.createGain(), t = c.currentTime + at; o.type = type || "triangle"; o.frequency.value = f; a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g || .15, t + .02); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a); a.connect(c.destination); o.start(t); o.stop(t + d + .05); }
  var SFX = { clue: function () { tone(523, 0, .16); tone(784, .12, .28); }, good: function () { tone(659, 0, .14); tone(988, .1, .26); }, miss: function () { tone(294, 0, .3); }, black: function () { tone(196, 0, .6, .22, "sawtooth"); tone(110, .35, 1, .2, "sawtooth"); }, win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * .14, .4); }); } };
  var SW = { nom: function () { tone(880, 0, .06, .06); }, turn: function () { tone(392, 0, .12, .08); tone(523, .09, .16, .08); } };
  function sounds(a, b) { // من نسخة لنسخة
    if (!a || !b) return; var nn = function (v) { var s = 0; for (var i in v.noms) s += v.noms[i].length; return s; }; if (b.phase === "GUESS" && a.phase !== "GUESS") SFX.clue(); else if (b.phase === "CLUE" && a.turn !== b.turn && a.phase !== "LOBBY") setTimeout(SW.turn, 450); else if (b.pn === a.pn && nn(b) > nn(a)) SW.nom(); if (b.dn && a.dn && b.round === a.round && b.dn.r.length + b.dn.b.length > a.dn.r.length + a.dn.b.length) SFX.miss(); var n = 0, c = ""; b.open.forEach(function (o, i) { if (o && !a.open[i]) { n++; c = o; } });
    if (n && a.round === b.round) { if (c === "x") SFX.black(); else if (c === "g" || c === a.turn) SFX.good(); else SFX.miss(); } if (b.phase === "OVER" && a.phase !== "OVER" && !(b.win && b.win.team === "none")) setTimeout(SFX.win, c === "x" ? 1700 : 700);
  }
  /* جهاز المضيف بس: الفايز بين الفريقين ينحسب بشيخ الجلسة ولوحة الشرف. الثنائي تعاوني: ما فيه فايز على أحد */
  function honor(v) { if (v.phase !== "OVER" || v.set.mode === "duo" || !v.win || !TEAM[v.win.team] || !window.MAJLIS_HONOR) return; try { MAJLIS_HONOR.record({ game: "cn", uid: "shf" + v.code + "-" + v.round + "-" + v.win.at, winner: "الفريق " + TEAM[v.win.team].n, allowZero: true, standings: ["r", "b"].map(function (t) { return { name: "الفريق " + TEAM[t].n, score: t === v.win.team ? 1 : 0 }; }) }); } catch (e) {} }
  window.SHAFRA_UI = { honor: honor, cfg: C, winIcon: function (v) { return v.set.mode === "duo" ? v.win.team === "all" ? "🤝" : "✖" : TEAM[v.win.team].s; }, esc: esc, AV: AV, TEAM: TEAM, KIND: KIND, num: num, pname: pname, player: player, tag: tag, team: team, board: board, fit: fit, turnText: turnText, clueBox: clueBox, rem: rem, clock: clock, log: log, winText: winText, score: score, cards: cards, duoBar: duoBar, custom: custom, parseOwn: parseOwn, settings: settings, setMsg: setMsg, qr: qr, keep: keep, joinUrl: joinUrl, toast: toast, wake: wake, sounds: sounds, tone: tone,
    muted: function () { return mute; }, setMute: function (v) { mute = v; try { localStorage.setItem("shf_mute", v ? "1" : "0"); } catch (e) {} }, params: params };
})();
