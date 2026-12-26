/* «المافيا» — أدوات مشتركة بين شاشة العرض والجوال: النصوص، الرموز، الباركود، الأصوات، شريط الأحداث. */
(function () {
  "use strict";
  var E = window.MAFIA, params = new URLSearchParams(location.search);
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var AVATARS = ["🦊", "🐪", "🦅", "🐱", "🐼", "🦁", "🐸", "🐙", "🦄", "🐧", "🐢", "🐝", "🦉", "🐬", "🐯", "🐨", "🐵", "🦒", "🐳", "🦜"];
  /* سؤال الليل: سطر واحد قصير، وهو الفرق الوحيد بين الجوالات */
  var ASK = { kill: "مين الضحية الليلة؟", protect: "مين تحمي الليلة؟", ask: "مين تسأل عنه الليلة؟", shoot: "على مين طلقتك الليلة؟", suspect: "مين أكثر واحد تشك فيه؟", ghost: "مين تتوقع القاتل؟" };
  var EX = { sniper: "طلقة وحدة طول اللعبة. لو أصاب مواطن يطلع معه", forger: "من المافيا، ويطلع للشايب «مو مافيا»", mayor: "يكشف نفسه مرة، وبعدها صوته بصوتين", jester: "يفوز لحاله لو طلّعوه بأغلبية أصوات الأحياء" };
  var CARDS = [
    { i: "🎴", t: "كل واحد له دور سري", p: "المافيا يعرفون بعض ويتخفّون بينكم. والباقين مواطنين، معهم دكتور وشايب." },
    { i: "🌙", t: "بالليل اختاروا من الجوال", p: "المافيا تختار ضحية، والدكتور يحمي، والشايب يسأل. وكلكم تضغطون، فما ينكشف أحد." },
    { i: "🗳️", t: "بالنهار تكلموا وصوّتوا", p: "الأكثر أصوات يطلع. طلّعوا كل المافيا تفوزون، ولو صارت المافيا قدّكم وما عاد فيه صوت مضاعف أو طلقة تقلبها، فازوا هم." }
  ];
  var LANTERN = '<svg class="mf-lamp" viewBox="0 0 120 190" aria-hidden="true"><path d="M60 4v16" stroke="#8a5a2b" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="24" r="9" fill="none" stroke="#8a5a2b" stroke-width="5"/><path d="M34 58 60 34l26 24z" fill="#b0392b" stroke="#2a1d14" stroke-width="4" stroke-linejoin="round"/><path d="M30 60h60l-7 88H37z" fill="#ffd873" stroke="#2a1d14" stroke-width="4" stroke-linejoin="round"/><path class="fl" d="M60 82c14 16 16 26 16 35a16 16 0 0 1-32 0c0-9 2-19 16-35z" fill="#f08a24"/><path class="fl" d="M60 100c7 9 8 14 8 19a8 8 0 0 1-16 0c0-5 1-10 8-19z" fill="#fff3c4"/><path d="M46 60l-3 88M74 60l3 88" stroke="#2a1d14" stroke-width="3"/><path d="M28 148h64l6 16H22z" fill="#2f5d46" stroke="#2a1d14" stroke-width="4" stroke-linejoin="round"/></svg>';

  function qr(text) { try { var q = window.qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 24, scalable: true }); } catch (e) { return ""; } }
  function keep() { var s = ""; ["ps", "mq", "local"].forEach(function (k) { if (params.get(k)) s += "&" + k + "=" + encodeURIComponent(params.get(k)); }); return s; } // خوادم مخصصة/تجربة محلية تنتقل مع الرابط
  function joinUrl(code, k, i) { var srv = i && window.WshNet ? WshNet.ns("maf").chanServerPart(code, i) : "";
    return location.origin.replace(/^null$/, "file://") + location.pathname + "?room=" + code + keep() + (k || i ? "#" + [k ? "k=" + k : "", i ? "i=" + i : ""].filter(Boolean).join("&") + srv : ""); } // r/j اعتماد خادم الغرفة في الـfragment متى جهز
  function name(v, id) { var p = v.players.filter(function (x) { return x.id === id; })[0]; return p ? p.name : "؟"; }
  function who(v, id) { var p = v.players.filter(function (x) { return x.id === id; })[0]; return p ? '<b class="mf-n">' + p.av + " " + esc(p.name) + "</b>" : ""; }
  function join(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join("، ") + " و" + a[a.length - 1]; }
  function roleTag(r) { var x = E.ROLES[r]; return x ? '<span class="mf-role">' + x.icon + " " + x.name + "</span>" : ""; }
  function clock(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return s >= 60 ? Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2) : String(s); }

  /* وصف كل مرحلة بكلمتين — نفسه على الشاشة والجوال */
  function dawnText(v) {
    var o = v.out || [], line = v.dawnLine || "";
    if (!o.length) return { i: "☀️", h: "الليلة عدّت على خير", p: esc(line) || "ما طاح أحد." };
    var names = join(o.map(function (id) { return who(v, id); })), roles = o.map(function (id) { return roleOf(v, id); }).join("");
    var p = line ? esc(line).replace("{names}", names).replace("{name}", names) : "طاح " + names;
    if (line && line.indexOf("{name") < 0) p += " " + names; // سطر بلا اسم: الأسماء لازم تبان خصوصاً على الجوال
    return { i: "🌅", h: o.length > 1 ? "صباح الخير، ناقصنا اثنين" : "صباح الخير، ناقصنا واحد", p: p + roles };
  }
  /* بطاقة نقاش عامة: نفسها على الشاشة وكل الجوالات */
  function talkCard(v) {
    if (!v.card) return "";
    return '<div class="mf-talk"><small>🗨️ بطاقة النقاش · ' + esc(v.card.c) + "</small><b>" + esc(v.card.t) + "</b></div>";
  }
  function roleOf(v, id) { var p = v.players.filter(function (x) { return x.id === id; })[0]; return p && p.role ? " " + roleTag(p.role) : ""; }
  function winText(v) {
    var w = v.win || {}; if (w.team === "jester") return { i: "🤪", h: "المهبول ضحك عليكم كلكم!", p: "فاز " + who(v, w.id) + " لأنكم طلّعتوه بأغلبية أصوات الأحياء" };
    return w.team === "mafia" ? { i: "🎩", h: "المافيا سيطرت على الديرة", p: "ما عاد يقدر الباقون يقلبونها عليهم" } : { i: "🏮", h: "الديرة ارتاحت، انكشفت المافيا", p: "فازوا المواطنين" };
  }
  /* من صوّت على من: صف لكل واحد أخذ أصوات */
  function ballot(v, b) {
    if (!b) return ""; var g = {}, ord = [];
    Object.keys(b.votes).forEach(function (f) { var t = b.votes[f]; if (!g[t]) { g[t] = []; ord.push(t); } g[t].push(f); });
    var n = function (t) { return t === "none" ? b.none : b.tally[t] || 0; };
    ord.sort(function (x, y) { return n(y) - n(x); });
    if (!ord.length) return '<p class="mf-dim">ما صوّت أحد</p>';
    return '<div class="mf-ballot">' + ord.map(function (t) { return '<div class="mf-bl' + (t === b.out ? " hit" : "") + '"><b class="mf-bn">' + n(t) + "</b><span class=\"mf-bt\">" + (t === "none" ? "ما أصوّت على أحد" : who(v, t)) + '</span><small>' + g[t].map(function (f) { return esc(name(v, f)); }).join("، ") + "</small></div>"; }).join("") + "</div>";
  }
  function voteHead(v) {
    var b = v.ballot; if (!b) return { i: "🗳️", h: "", p: "" };
    if (b.out) { var orole = (v.players.filter(function (x) { return x.id === b.out; })[0] || {}).role;
      return { i: "🚪", h: "طلع " + esc(name(v, b.out)), p: v.stage === "role" ? "كان " + roleTag(orole) + (orole === "jester" ? " — بس ما وصل أغلبية الأحياء، فما فاز" : "") : "كلمة أخيرة قبل ما تروح…" }; }
    return { i: "🤝", h: "ما طلع أحد", p: b.tie ? "تعادلت الأصوات مرتين" : "الأصوات ما اتفقت على واحد" };
  }
  /* شريط الأحداث بالنهاية */
  function story(v) {
    var L = [], N = function (id) { return "<b>" + esc(name(v, id)) + "</b>"; };
    (v.nights || []).forEach(function (n) {
      var a = [];
      if (n.quiet) a.push("ليلة هادية، المافيا تعارفوا");
      else if (n.kill) a.push("المافيا اختاروا " + N(n.kill) + (n.killSaved ? "، والدكتور أنقذه 🩺" : "")); else a.push("المافيا ما اختاروا أحد");
      if (n.protect && !n.killSaved) a.push("الدكتور حمى " + N(n.protect));
      if (n.shot) a.push("القنّاص رمى على " + N(n.shot.id) + (n.shot.saved ? " والدكتور أنقذه" : n.shot.both ? " وكان مواطن، فطلع معه" : ""));
      if (n.ask) a.push("الشايب سأل عن " + N(n.ask.id) + ": " + (n.ask.maf ? "مافيا" : "مو مافيا"));
      L.push('<li><i>🌙</i><span><b class="mf-w">ليلة ' + n.n + "</b> " + a.join(" · ") + (n.out.length ? " · <u>طاح " + join(n.out.map(N)) + "</u>" : "") + "</span></li>");
      (v.ballots || []).filter(function (b) { return b.n === n.n; }).forEach(function (b) { L.push('<li><i>🗳️</i><span>' + (b.runoff ? "الإعادة: " : "التصويت: ") + (b.out ? "طلع " + N(b.out) : b.tie && !b.runoff ? "تعادل" : "ما طلع أحد") + "</span></li>"); });
    });
    return '<ol class="mf-story">' + L.join("") + "</ol>";
  }
  function roles(v) {
    return '<div class="mf-roles">' + v.players.map(function (p) { return '<div class="mf-rc' + (p.alive ? "" : " dead") + '"><span class="pav">' + p.av + "</span><b>" + esc(p.name) + "</b>" + roleTag(p.role) + "</div>"; }).join("") + "</div>";
  }
  function titles(v) {
    return '<div class="mf-titles">' + (v.titles || []).map(function (t) { return '<div class="paward"><span>' + t.icon + "</span><div><small>" + t.t + "</small><b>" + who(v, t.id) + "</b><em>" + t.d + "</em></div></div>"; }).join("") + "</div>";
  }
  /* الإعدادات: نفس النافذة على الشاشة والجوال. الضغط: data-set + data-v */
  function settings(v) {
    var s = v.set, row = function (t, sm, body) { return '<div class="field"><span class="label">' + t + (sm ? " <small>" + sm + "</small>" : "") + '</span><div class="chips">' + body + "</div></div>"; };
    var chip = function (k, val, t, on, dis) { return '<button type="button" class="chip" data-set="' + k + '" data-v="' + val + '" aria-pressed="' + !!on + '"' + (dis ? " disabled" : "") + ">" + t + "</button>"; };
    var ks = chip("killers", 0, "تلقائي", !s.killers); for (var i = 1; i <= s.maxK; i++) ks += chip("killers", i, i, s.killers === i);
    var sec = function (x) { return x >= 60 ? (x === 60 ? "دقيقة" : x / 60 + " دقايق") : x + " ث"; };
    var t = function (k) { return E.CHOICES[k].map(function (x) { return chip(k, x, k === "talk" ? sec(x) : x + " ث", s[k] === x); }).join(""); };
    var used = s.extras.filter(function (x) { return !s.why[x]; }).length, n = v.players.length;
    var presets = '<div class="field wide"><span class="label">إعدادات جاهزة <small>متوازنة حسب العدد</small></span><div class="mf-presets">' + E.PRESETS.map(function (pr) {
      var off = n >= E.MIN && (n < pr.min || n > pr.max);
      return '<button type="button" class="chip mf-exb" data-preset="' + pr.id + '"' + (off ? " disabled" : "") + "><b>" + esc(pr.name) + '</b><small><bdi dir="ltr">' + pr.min + "–" + pr.max + "</bdi> لاعب</small><small>" + esc(off ? "يناسب " + pr.min + " إلى " + pr.max + " لاعب" : pr.desc) + "</small></button>";
    }).join("") + "</div></div>";
    var bal = s.bal ? '<p class="mf-bal ' + esc(s.bal.level) + '" role="status">⚖️ ' + esc(s.bal.t) + (s.k !== s.auto ? " (التلقائي " + s.auto + ")" : "") + "</p>" : "";
    return presets + bal + row("كم مافيا؟", "الحين " + s.k, ks) + row("وقت الليل", "", t("night")) + row("وقت النقاش", "", t("talk")) + row("وقت التصويت", "", t("vote")) +
      row("الليلة الأولى هادية", "ما يطيح فيها أحد", chip("quiet", 1, "إيه", s.quiet) + chip("quiet", 0, "لا", !s.quiet)) + row("نكشف دور اللي يطلع؟", "", chip("reveal", 1, "إيه", s.reveal) + chip("reveal", 0, "لا", !s.reveal)) +
      '<div class="field wide"><span class="label">أدوار زيادة <small>دورين بالكثير</small></span><div class="mf-ex">' + ["sniper", "forger", "mayor", "jester"].map(function (x) {
        /* مختار بس ما عاد يناسب العدد/القاتلين: يبقى قابلاً للإلغاء، ما ينقفل على المضيف */
        var inSet = s.extras.indexOf(x) >= 0, on = inSet && !s.why[x], no = s.why[x] || (!on && used >= 2 ? "اخترتوا دورين" : "");
        return '<button type="button" class="chip mf-exb" data-set="extra" data-v="' + x + '" aria-pressed="' + inSet + '"' + (no && !inSet ? " disabled" : "") + "><b>" + E.ROLES[x].icon + " " + E.ROLES[x].name + "</b><small>" + (inSet && s.why[x] ? s.why[x] + " — اضغط للإلغاء" : no || EX[x]) + "</small></button>"; }).join("") + "</div></div>";
  }
  function setMsg(b) { var k = b.getAttribute("data-set"), v = b.getAttribute("data-v"); return { a: "set", k: k, v: k === "extra" ? v : k === "quiet" || k === "reveal" ? v === "1" : +v }; }
  /* توزيع الأدوار المعلن قبل البدء: نفس المعلومة للكل، تملأ الانتظار وتشرح السيناريو */
  function composition(v) {
    var n = v.players.length, k = v.set.k, ex = v.set.extras.filter(function (x) { return !v.set.why[x] && x !== "forger"; });
    var cit = Math.max(0, n - k - 2 - ex.length), parts = [k + " مافيا" + (v.set.extras.indexOf("forger") >= 0 && !v.set.why.forger ? " (بينهم المزوّر)" : ""), "دكتور", "شايب"];
    ex.forEach(function (x) { parts.push(E.ROLES[x].name); });
    if (cit) parts.push(cit + (cit === 1 ? " مواطن" : cit === 2 ? " مواطنان" : " مواطنين"));
    return '<p class="mf-comp">🎴 التوزيع: ' + parts.join(" · ") + "</p>";
  }
  function cards(cls) { return '<div class="mf-cards ' + (cls || "") + '">' + CARDS.map(function (c) { return '<div class="mf-hc"><i>' + c.i + "</i><b>" + c.t + "</b><p>" + c.p + "</p></div>"; }).join("") + "</div>"; }

  /* ---------------- الأصوات: من شاشة العرض أو جوال المضيف بس، ونفسها للجميع ---------------- */
  var AC = null, mute = false; try { mute = localStorage.getItem("maf_mute") === "1"; } catch (e) {}
  function ac() { if (mute) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC; } catch (e) { return null; } }
  document.addEventListener("pointerdown", function () { ac(); });
  function tone(f, at, d, g, type) { var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return; g = (g || 0.18) * _g; var c = ac(); if (!c || c.state !== "running") return; var o = c.createOscillator(), a = c.createGain(), t = c.currentTime + at; o.type = type || "sine"; o.frequency.value = f; a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g || 0.18, t + 0.04); a.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(a); a.connect(c.destination); o.start(t); o.stop(t + d + 0.05); }
  var SFX = {
    NIGHT: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, i * 0.32, 0.9, 0.14); }); },
    DAWN: function () { [262, 330, 392, 523].forEach(function (f, i) { tone(f, i * 0.2, 0.7, 0.14, "triangle"); }); },
    VOTING: function () { tone(440, 0, 0.18, 0.16, "triangle"); tone(440, 0.25, 0.18, 0.16, "triangle"); tone(587, 0.5, 0.4, 0.16, "triangle"); },
    VOTE_RESULT: function () { tone(196, 0, 0.5, 0.2, "triangle"); tone(147, 0.35, 0.9, 0.2, "triangle"); },
    GAME_OVER: function () { [392, 494, 587, 784, 587, 784].forEach(function (f, i) { tone(f, i * 0.17, 0.5, 0.16, "triangle"); }); }
  };
  SFX.RUNOFF = SFX.VOTING; SFX.ROLE_REVEAL = function () { tone(330, 0, 0.3, 0.14); tone(494, 0.2, 0.5, 0.14); };
  function toast(t) { var el = document.getElementById("toast"); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, 2600); }
  function wake() { // الشاشة ما تنام وقت اللعب
    var lock = null, ask = function () { if (document.hidden || !navigator.wakeLock) return; try { navigator.wakeLock.request("screen").then(function (l) { lock = l; }).catch(function () {}); } catch (e) {} };
    ask(); document.addEventListener("visibilitychange", ask); document.addEventListener("pointerdown", function f() { if (!lock || lock.released) ask(); });
  }
  window.MAFIA_UI = { esc: esc, AVATARS: AVATARS, ASK: ASK, LANTERN: LANTERN, qr: qr, joinUrl: joinUrl, keep: keep, name: name, who: who, roleTag: roleTag, clock: clock, dawnText: dawnText, talkCard: talkCard, winText: winText, voteHead: voteHead, ballot: ballot, story: story, roles: roles, titles: titles, settings: settings, setMsg: setMsg, cards: cards, composition: composition,
    sfx: function (p) { if (SFX[p]) SFX[p](); }, muted: function () { return mute; }, setMute: function (v) { mute = v; try { localStorage.setItem("maf_mute", v ? "1" : "0"); } catch (e) {} }, toast: toast, wake: wake, params: params };
})();
