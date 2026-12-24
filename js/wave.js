/* «على نفس الموجة» — فريقان وقرص نصف دائري بين قطبين متضادين.
   الملمّح وحده يشوف الهدف السري (شاشة تمرير جهاز)، يعطي تلميحًا من كلمتين
   أو ثلاث بلا كلمات القطبين ولا أرقام ولا اتجاهات، وفريقه يحرّك الإبرة بمؤقت،
   والفريق الثاني يخمّن جهة الهدف. الكشف بمناطق ٢-٣-٤-٣-٢، والأول لعشر نقاط. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var BANK = window.WAVE_BANK || [], CATS = window.WAVE_CATS || [];
  var SKEY = "wv_settings_v1";
  var settings = Object.assign({ cat: "all", timer: 60, goal: 10, sound: 1,
    teams: ["الفريق الأزرق", "الفريق البرتقالي"] }, NG.Store.get(SKEY, {}));
  if (!Array.isArray(settings.teams) || settings.teams.length !== 2) settings.teams = ["الفريق الأزرق", "الفريق البرتقالي"];
  /* بطولة ألعاب/«مين بيلعب؟» بفريقين: الأسماء نفسها حتى تنتقل النتيجة للترتيب */
  (function () {
    var ft = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS();
    var who = !ft && window.MAJLIS_WHO && MAJLIS_WHO();
    var names = ft || (who && who.kind === "teams" ? who.names : null);
    if (names && names.length === 2) settings.teams = names.slice();
  })();
  NG.setSound(settings.sound);
  var game = null, stopTimer = null, err = "";
  /* حماية النقر المزدوج/السريع (2.04): درع ٣٠٠ms بعد كل تقدّم يصدّ النقرة
     الثانية الواقعة على الزر الجديد تحت الإصبع (كشف سر/تخطي كشف/صفقة ثانية)،
     وقفل للنقرات الاصطناعية المتكررة — نفس نمط عقلية/تلميح/النصف. */
  var guard = NG.transitionGuard(app);
  var ADV = ["pass-ok", "clue-ok", "swap-pair", "lock", "side", "next", "start", "again", "resume", "discard", "home", "how"];
  var STATE_KEY = "wv_state_v1", saved = NG.loadState(STATE_KEY);

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function pool() { return settings.cat === "all" ? BANK : BANK.filter(function (x) { return x.cat === settings.cat; }); }

  /* ---------- هندسة القرص: ٠ عند القطب الأول (يمين) و١٠٠ عند الثاني (يسار) ---------- */
  var CX = 300, CY = 300, R = 270;
  function pt(v, r) {
    var phi = Math.PI * v / 100;
    return [CX + r * Math.cos(phi), CY - r * Math.sin(phi)];
  }
  function wedge(v1, v2, r, fill, cls) {
    v1 = Math.max(0, v1); v2 = Math.min(100, v2);
    if (v2 <= v1) return "";
    var p1 = pt(v1, r), p2 = pt(v2, r);
    return '<path class="' + (cls || "zone") + '" fill="' + fill + '" d="M' + CX + " " + CY +
      " L" + p1[0].toFixed(1) + " " + p1[1].toFixed(1) +
      " A" + r + " " + r + " 0 0 1 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1) + ' Z"/>';
  }
  var ZONES = [ { half: 12, pts: 2, fill: "#f2b33d" }, { half: 7.5, pts: 3, fill: "#ff8a5c" },
                { half: 3, pts: 4, fill: "#177e89" } ];
  function pointsFor(needle, target) {
    var d = Math.abs(needle - target);
    if (d <= 3) return 4; if (d <= 7.5) return 3; if (d <= 12) return 2; return 0;
  }
  function dialSVG(opts) {
    /* opts: {target: null|v, needle: v, reveal: bool, interactive: bool} */
    var h = '<svg class="ng-dial" id="dial" viewBox="0 0 600 330" role="' + (opts.interactive ? "slider" : "img") + '"' +
      (opts.interactive ? ' tabindex="0" aria-label="إبرة القرص: حرّكوها بالأسهم أو اللمس" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(opts.needle) + '"' : ' aria-label="قرص الموجة"') + ">";
    h += wedge(0, 100, R, "#fff6e9", "zone");
    if (opts.target != null) {
      ZONES.forEach(function (z) { h += wedge(opts.target - z.half, opts.target + z.half, R, z.fill); });
      if (opts.reveal) {
        ZONES.forEach(function (z, i) {
          var mid = i === 2 ? opts.target : opts.target + (z.half + (ZONES[i + 1] ? ZONES[i + 1].half : 0)) / 2 * (opts.target > 50 ? -1 : 1);
          var p = pt(mid, R * 0.78);
          h += '<text x="' + p[0].toFixed(0) + '" y="' + p[1].toFixed(0) + '" text-anchor="middle" font-size="34" font-weight="900" fill="#0b2a32">' + NG.arNum(z.pts) + "</text>";
        });
      }
    }
    for (var v = 0; v <= 100; v += 10) {
      var a = pt(v, R), b = pt(v, R - (v % 50 === 0 ? 26 : 15));
      h += '<line x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '" stroke="#0b2a32" stroke-width="3"/>';
    }
    var tip = pt(opts.needle, R - 18);
    h += '<line id="needle" x1="' + CX + '" y1="' + CY + '" x2="' + tip[0].toFixed(1) + '" y2="' + tip[1].toFixed(1) +
      '" stroke="#b92e14" stroke-width="9" stroke-linecap="round"/>';
    h += '<circle cx="' + CX + '" cy="' + CY + '" r="24" fill="#0b2a32" stroke="#f2b33d" stroke-width="6"/></svg>';
    return h;
  }
  function dialHTML(opts) {
    return '<div class="ng-dial-box">' + dialSVG(opts) +
      '<div class="ng-poles"><span class="pole-r">' + NG.esc(game.pair.a) + '</span>' +
      '<span class="pole-l">' + NG.esc(game.pair.b) + "</span></div></div>";
  }
  function scorebar() {
    return '<div class="ng-scorebar">' + game.teams.map(function (t, i) {
      return '<span class="ng-score-pill' + (game.turn === i ? " turn" : "") + '">' + NG.esc(t.name) +
        " <b>" + NG.arNum(t.score) + "</b></span>";
    }).join("") + '<span class="ng-score-pill">الأول لـ' + NG.arNum(settings.goal) + "</span></div>";
  }

  /* ---------- التحقق من التلميح ---------- */
  var BANNED = ["يمين", "يسار", "شمال", "جنوب", "شرق", "غرب", "فوق", "تحت", "وسط", "منتصف", "نص", "درجة", "بالمئة", "بالمية", "قريب من القطب"];
  function clueError(clue, pair) {
    var words = clue.trim().split(/\s+/).filter(Boolean);
    if (words.length < 2 || words.length > 3) return "التلميح كلمتين أو ثلاث بس — لا أكثر ولا أقل";
    if (/[0-9٠-٩]/.test(clue)) return "ممنوع الأرقام بالتلميح";
    var poleWords = (pair.a + " " + pair.b).split(/\s+/);
    for (var i = 0; i < words.length; i++) {
      var w = NG.norm(words[i]);
      if (BANNED.some(function (b) { return w === NG.norm(b); }))
        return "ممنوع كلمات الاتجاه («" + words[i] + "») — لمّحوا بالمثال نفسه";
      if (poleWords.some(function (p) { return NG.nearWord(words[i], p); }))
        return "«" + words[i] + "» من كلمات القطبين — ممنوعة بالتلميح";
    }
    return "";
  }

  /* ---------- الشاشات ---------- */
  function renderHome() {
    game = null; err = "";
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">📻</div>' +
      '<h1 class="ng-title">على نفس <span class="acc">الموجة</span></h1>' +
      '<p class="ng-sub">قطبان متضادان وهدف سري ما يشوفه إلا الملمّح. تلميح قصير، وإبرة فريقكم لازم توصل لنفس الموجة!</p>' +
      (saved && saved.phase !== "over" ? NG.resumeHTML(saved.teams.map(function (t) { return t.name + " " + NG.arNum(t.score); }).join(" · ")) : "") +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اسم الفريقين</span>' +
      '<div class="ng-names">' + settings.teams.map(function (t, i) {
        return '<div class="ng-name-row"><span class="ng-avatar" aria-hidden="true">' + (i === 0 ? "🔵" : "🟠") + "</span>" +
          '<input class="ng-input" data-team="' + i + '" value="' + NG.esc(t) + '" maxlength="24" aria-label="اسم الفريق ' + NG.arNum(i + 1) + '"></div>';
      }).join("") + "</div></div>" +
      NG.chipsHTML("فئة الأضداد", "cat", CATS.map(function (c) { return [c.id, c.name]; }), settings.cat) +
      NG.chipsHTML("وقت تحريك الإبرة", "timer", [[30, "٣٠ ثانية"], [60, "٦٠ ثانية"], [90, "٩٠ ثانية"], [0, "بدون وقت"]], settings.timer) +
      NG.chipsHTML("الفوز عند", "goal", [[7, "٧ نقاط"], [10, "١٠ نقاط"], [15, "١٥ نقطة"]], settings.goal) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row"><button type="button" class="ng-btn big" data-a="start" data-remote-first>▶ ابدأوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">فريقان · جهاز واحد يتنقّل للملمّح · بنك ' + NG.arNum(BANK.length) + " زوج أضداد</p>" +
      "</section></div>";
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<h1 class="ng-title">كيف نلعب؟</h1><div class="ng-card wide"><ol class="ng-rules">' +
      "<li>يطلع <b>قطبان متضادان</b> على قرص نصف دائري، وموضع <b>هدف سري</b> يشوفه ملمّح الفريق وحده بعد تمرير الجهاز له.</li>" +
      "<li>الملمّح يكتب <b>تلميحًا من كلمتين أو ثلاث</b> يعبّر عن موضع الهدف — ممنوع كلمات القطبين والأرقام وكلمات الاتجاه (يمين/يسار…).</li>" +
      "<li>فريقه يناقش ويحرّك <b>الإبرة</b> قبل ما يخلص الوقت ويثبّتها.</li>" +
      "<li>الفريق الثاني يخمّن: الهدف <b>باتجاه أي قطب</b> من الإبرة؟ صح = نقطة — إلا إذا جاب فريق الإبرة قلب الهدف (٤) فما فيه نقطة جهة.</li>" +
      "<li>الكشف بمناطق <b>٢-٣-٤-٣-٢</b>: كل ما قربت الإبرة من قلب الهدف زادت النقاط.</li>" +
      "<li>يتبادل الفريقان التلميح، والأول لـ<b>" + NG.arNum(settings.goal) + " نقاط</b> يفوز (مع جولة أخيرة للفريق الثاني لو بدأ الأول).</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first>فهمت — يلا</button></div></section></div>';
  }
  function newRound() {
    game.pair = game.deck.next();
    game.target = 10 + Math.floor(Math.random() * 81); /* ١٠–٩٠ حتى تبقى المناطق داخل القرص غالبًا */
    game.needle = 50; game.clue = ""; game.side = null; game.phase = "pass"; game.swapped = false;
    render();
  }
  function save() {
    if (!game || game.phase === "over") return;
    NG.saveState(STATE_KEY, { uid: game.uid, teams: game.teams, turn: game.turn, rounds: game.rounds,
      pair: game.pair, target: game.target, needle: game.needle, clue: game.clue,
      side: game.side, phase: game.phase, over: game.over });
  }
  function render() {
    if (!game) return renderHome();
    save();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var turnTeam = game.teams[game.turn], other = game.teams[1 - game.turn];
    var h = '<div class="ng-wrap">';
    if (game.phase === "pass") {
      h += NG.passHTML("📻", "ملمّح " + turnTeam.name, "أنت بس بتشوف الهدف السري — خذ الجهاز ولا توري أحد", "أنا الملمّح — ورّني الهدف");
    } else if (game.phase === "clue") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">الهدف السري ظاهر لك بس يا ملمّح ' + NG.esc(turnTeam.name) + "</p>" +
        dialHTML({ target: game.target, needle: game.target, reveal: true }) +
        '<div class="ng-card"><label class="ng-label" for="clue">تلميحك: كلمتين أو ثلاث تعبّر عن موضع الهدف</label>' +
        '<input class="ng-input" id="clue" maxlength="40" autocomplete="off" placeholder="مثال: جلسة بلوت طويلة" value="' + NG.esc(game.clue) + '">' +
        '<p class="ng-hint">ممنوع: كلمات القطبين · الأرقام · يمين/يسار والاتجاهات</p>' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<button type="button" class="ng-btn big" data-a="clue-ok" data-remote-first>ثبّت التلميح ومرّر الجهاز</button>' +
        (game.swapped ? "" : '<button type="button" class="ng-btn ghost small" data-a="swap-pair">🔀 زوج ثاني (مرة بالجولة، بلا عقوبة)</button>') +
        "</div></section>";
    } else if (game.phase === "guess") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">تلميح ' + NG.esc(turnTeam.name) + ":</p>" +
        '<p class="ng-clue">«' + NG.esc(game.clue) + "»</p>" +
        (settings.timer ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(settings.timer) + "</span>" : "") +
        dialHTML({ target: null, needle: game.needle, interactive: true }) +
        '<div class="ng-row" role="group" aria-label="تحريك الإبرة">' +
        '<button type="button" class="ng-btn ghost small" data-a="nudge" data-v="5">⏪ نحو «' + NG.esc(game.pair.b) + "»</button>" +
        '<button type="button" class="ng-btn ghost small" data-a="nudge" data-v="1">◀ شوي</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="nudge" data-v="-1">شوي ▶</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="nudge" data-v="-5">نحو «' + NG.esc(game.pair.a) + "» ⏩</button></div>" +
        '<button type="button" class="ng-btn big" data-a="lock" data-remote-first>🔒 ثبّتوا الإبرة</button></section>';
    } else if (game.phase === "side") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">دور ' + NG.esc(other.name) + " — نقطة إضافية</p>" +
        '<p class="ng-clue">«' + NG.esc(game.clue) + "»</p>" +
        dialHTML({ target: null, needle: game.needle }) +
        '<p class="ng-sub">الهدف السري باتجاه أي قطب من الإبرة؟</p>' +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="side" data-v="-1" data-remote-first>باتجاه «' + NG.esc(game.pair.a) + "»</button>" +
        '<button type="button" class="ng-btn big" data-a="side" data-v="1">باتجاه «' + NG.esc(game.pair.b) + "»</button></div></section>";
    } else if (game.phase === "reveal") {
      var pts = pointsFor(game.needle, game.target);
      var sideOk = pts < 4 && game.side != null && Math.sign(game.target - game.needle) === game.side;
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-verdict">' + (pts === 4 ? "🎯 على نفس الموجة تمامًا!" : pts === 3 ? "🔥 قريب مرة!" : pts === 2 ? "👍 داخل المنطقة" : "📻 برا الموجة هالمرة") + "</p>" +
        '<p class="ng-clue">«' + NG.esc(game.clue) + "»</p>" +
        dialHTML({ target: game.target, needle: game.needle, reveal: true }) +
        '<p class="ng-sub">' + NG.esc(turnTeam.name) + " +" + NG.arNum(pts) +
        (pts === 4 ? " · ما فيه نقطة جهة مع قلب الهدف" : sideOk ? " · " + NG.esc(other.name) + " خمّن الجهة صح +١" : " · " + NG.esc(other.name) + " ما جاب الجهة") + "</p>" +
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first>' + (game.over ? "🏁 النتيجة النهائية" : "الجولة الجاية ←") + "</button></section>";
    } else if (game.phase === "over") {
      var sorted = game.teams.slice().sort(function (a, b) { return b.score - a.score; });
      var tie = sorted[0].score === sorted[1].score;
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">🏆</div>' +
        '<p class="ng-verdict">' + (tie ? "تعادل على نفس الموجة!" : NG.esc(sorted[0].name) + " على نفس الموجة وفاز!") + "</p>" +
        NG.standingsHTML(game.teams.map(function (t) { return { name: t.name, score: t.score }; }), "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first>🔁 مباراة ثانية</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    if (game.phase === "guess") { bindDial(); startGuessTimer(); }
    NG.focusFirst(app);
  }
  function startGuessTimer() {
    if (!settings.timer) return;
    stopTimer = NG.timer(settings.timer, function (left) {
      var el = document.getElementById("timer");
      if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 10); }
    }, function () { if (game && game.phase === "guess") lockNeedle(); });
  }
  function setNeedle(v) {
    game.needle = Math.max(0, Math.min(100, v));
    var tip = pt(game.needle, R - 18), n = document.getElementById("needle"), d = document.getElementById("dial");
    if (n) { n.setAttribute("x2", tip[0].toFixed(1)); n.setAttribute("y2", tip[1].toFixed(1)); }
    if (d) d.setAttribute("aria-valuenow", Math.round(game.needle));
  }
  function bindDial() {
    var d = document.getElementById("dial");
    if (!d) return;
    var dragging = false;
    function fromEvent(e) {
      var r = d.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width * 600, y = (e.clientY - r.top) / r.height * 330;
      var phi = Math.atan2(CY - y, x - CX);
      if (phi < 0) phi = x < CX ? Math.PI : 0;
      setNeedle(phi / Math.PI * 100);
    }
    d.addEventListener("pointerdown", function (e) { dragging = true; d.setPointerCapture(e.pointerId); fromEvent(e); });
    d.addEventListener("pointermove", function (e) { if (dragging) fromEvent(e); });
    d.addEventListener("pointerup", function () { dragging = false; });
    d.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { setNeedle(game.needle + (e.shiftKey ? 5 : 1)); e.preventDefault(); }
      if (e.key === "ArrowRight") { setNeedle(game.needle - (e.shiftKey ? 5 : 1)); e.preventDefault(); }
    });
  }
  function lockNeedle() { NG.SFX.tap(); game.phase = "side"; render(); }
  function finishRound() {
    var pts = pointsFor(game.needle, game.target);
    var sideOk = pts < 4 && Math.sign(game.target - game.needle) === game.side && game.target !== game.needle;
    game.teams[game.turn].score += pts; if (pts === 4) game.teams[game.turn].bullseyes = (game.teams[game.turn].bullseyes || 0) + 1;
    if (sideOk) game.teams[1 - game.turn].score += 1;
    game.rounds++;
    if (pts >= 3) NG.SFX.good(); else if (pts === 0) NG.SFX.bad();
    var a = game.teams[0].score, b = game.teams[1].score;
    /* الأول للهدف يفوز بعد تساوي الأدوار؛ التعادل يمدّد جولة بجولة */
    game.over = (a >= settings.goal || b >= settings.goal) && game.rounds % 2 === 0 && a !== b;
    if (game.rounds >= 30) game.over = true;
    game.phase = "reveal"; render();
  }
  function endGame() {
    game.phase = "over"; NG.clearState(STATE_KEY); saved = null;
    var sorted = game.teams.slice().sort(function (x, y) { return y.score - x.score; });
    game.honorHTML = NG.record("wv", game.uid,
      game.teams.map(function (t) { return { name: t.name, score: t.score }; }),
      { team: true, winner: sorted[0].score === sorted[1].score ? null : sorted[0].name,
        awards: [{ icon: "📻", title: "على نفس الموجة", who: sorted[0].name, note: NG.arNum(sorted[0].score) + " نقطة" }]
          .concat(game.teams.some(function (t) { return t.bullseyes > 0; })
            ? [{ icon: "🎯", title: "قلب الهدف", who: game.teams.slice().sort(function (x, y) { return (y.bullseyes || 0) - (x.bullseyes || 0); })[0].name,
                 note: NG.arNum(Math.max.apply(null, game.teams.map(function (t) { return t.bullseyes || 0; }))) + " إصابة كاملة" }] : []) });
    NG.SFX.fanfare(); render();
  }
  function startGame() {
    var names = [].slice.call(app.querySelectorAll("[data-team]")).map(function (i) { return i.value.trim().slice(0, 24); });
    var e = "";
    if (names.some(function (n) { return !n; })) e = "عبّوا اسم الفريقين";
    else if (NG.norm(names[0]) === NG.norm(names[1])) e = "اسما الفريقين متطابقان — غيّروا واحدًا";
    if (e) { var el = document.getElementById("err"); if (el) el.textContent = e; var sb = app.querySelector('[data-a="start"]'); if (sb) sb.disabled = false; return; }
    settings.teams = names; saveSettings();
    game = { uid: NG.uid("wv"), deck: NG.deck("wv_used_v1", pool(), function (x) { return x.id; }),
      teams: names.map(function (n) { return { name: n, score: 0, bullseyes: 0 }; }),
      turn: Math.random() < .5 ? 0 : 1, rounds: 0, over: false, phase: "pass" };
    newRound();
  }

  function onClick(e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a"), v = b.getAttribute("data-v");
    /* idempotent: تعطيل زر الإرسال فورًا — الضغطة المكررة على نفس الزر لا تكرر الأثر،
       وزر اللاعب التالي عنصر جديد مفعّل */
    if (["clue-ok","ans-ok","guess-ok","draw-ok","seed-ok","approve","lock","side","start","again"].indexOf(a) >= 0) {
      if (b.disabled) return;
      b.disabled = true;
    }
    if (a === "chip") {
      var k = b.getAttribute("data-k");
      settings[k] = k === "cat" ? v : +v;
      if (k === "sound") NG.setSound(settings.sound);
      saveSettings(); renderHome(); return;
    }
    if (a === "resume" && saved) {
      game = Object.assign({}, saved, { deck: NG.deck("wv_used_v1", pool(), function (x) { return x.id; }) });
      err = ""; render(); return;
    }
    if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); return; }
    if (a === "how") return renderHow();
    if (a === "home") return renderHome();
    if (a === "start" || a === "again") return startGame();
    if (!game) return;
    if (a === "pass-ok") { game.phase = "clue"; err = ""; render(); var c = document.getElementById("clue"); if (c) c.focus(); }
    else if (a === "clue-ok") {
      var clue = (document.getElementById("clue") || {}).value || "";
      err = clueError(clue, game.pair);
      if (err) { game.clue = clue; render(); var c2 = document.getElementById("clue"); if (c2) c2.focus(); return; }
      game.clue = clue.trim(); err = ""; game.phase = "guess"; game.needle = 50; NG.SFX.tap(); render();
    }
    else if (a === "swap-pair" && !game.swapped) {
      game.swapped = true; game.pair = game.deck.next();
      game.target = 10 + Math.floor(Math.random() * 81); err = ""; render();
    }
    else if (a === "nudge") setNeedle(game.needle + (+v));
    else if (a === "lock") lockNeedle();
    else if (a === "side") { game.side = +v; finishRound(); }
    else if (a === "next") {
      if (game.over) endGame();
      else { game.turn = 1 - game.turn; newRound(); }
    }
  }
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]");
    var adv = b && ADV.indexOf(b.getAttribute("data-a")) >= 0;
    if (adv && !guard.tryAdvance(e)) return;
    onClick(e);
    if (adv) guard.shield();
  });
  app.addEventListener("input", function () { guard.reset(); });
  app.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.id === "clue") {
      e.preventDefault();
      var b = app.querySelector('[data-a="clue-ok"]'); if (b) b.click();
    }
  });
  renderHome();
  window.__wave = { pointsFor: pointsFor, clueError: clueError, game: function () { return game; } };
})();
