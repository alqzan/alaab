/* «رسمة تتناقل» — كل لاعب يبدأ سلسلة بعبارة، واللي بعده يرسمها، واللي بعده
   يخمّن الرسم كتابة، وتتناقل حتى تكمل الدورة على جهاز واحد. الكشف سلسلة
   سلسلة، والتصويت لأطرف تحوّل وأدق رسم. الرسم بلا حروف ولا أرقام. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var BANK = window.DRAWCHAIN_BANK || [];
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر"];
  var SKEY = "dc_settings_v1";
  var settings = Object.assign({ timer: 45, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(5, DEFAULTS).slice(0, 6);
  while (names.length < 4) names.push(DEFAULTS[names.length]);
  var game = null, stopTimer = null, err = "";
  /* حماية النقر المزدوج/السريع (2.04): درع ٣٠٠ms بعد كل تقدّم يصدّ النقرة
     الثانية الواقعة على الزر الجديد تحت الإصبع (كشف سر/تخطي كشف/صفقة ثانية)،
     وقفل للنقرات الاصطناعية المتكررة — نفس نمط عقلية/تلميح/النصف. */
  var guard = NG.transitionGuard(app);
  var ADV = ["pass-ok", "seed-ok", "reroll", "own", "draw-ok", "draw-skip", "guess-ok", "guess-skip", "chain", "reveal-next", "chain-next", "vote-start", "vote", "reveal-again", "start", "again", "resume", "discard", "home", "how"];
  var STATE_KEY = "dc_state_v1", saved = NG.loadState(STATE_KEY);
  var COLORS = ["#17323a", "#b92e14", "#1d4ed8", "#0b6e63", "#f2b33d", "#b83a5c", "#7c3aed", "#92400e"];

  function saveSettings() { NG.Store.set(SKEY, settings); }

  function renderHome() {
    game = null; err = "";
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">🎨</div>' +
      '<h1 class="ng-title">رسمة <span class="acc">تتناقل</span></h1>' +
      '<p class="ng-sub">اكتب عبارة، اللي بعدك يرسمها، اللي بعده يخمّن الرسم… وش بترجع لك بالنهاية؟</p>' +
      (saved && saved.phase !== "over" ? NG.resumeHTML("سلاسل " + NG.arNum(saved.players.length) + " لاعبين") : "") +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اللاعبون (٤–٦)</span>' +
      NG.namesHTML(names, 4, 6) + "</div>" +
      NG.chipsHTML("وقت الرسم", "timer", [[45, "٤٥ ث"], [60, "٦٠ ث"], [90, "٩٠ ث"], [0, "بدون وقت"]], settings.timer) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row"><button type="button" class="ng-btn big" data-a="start" data-remote-first>▶ ابدأوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد يتنقّل للرسم · بنك ' + NG.arNum(BANK.length) + " عبارة</p></section></div>";
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>كل لاعب يستلم <b>عبارة سرية</b> (أو يكتب عبارته) ويبدأ بها سلسلته.</li>" +
      "<li>تتناقل السلاسل على الجهاز: اللي بعدك <b>يرسم</b> عبارتك (بلا حروف ولا أرقام)، واللي بعده <b>يخمّن</b> الرسم كتابة، ثم رسم للتخمين… حتى تكمل الدورة.</li>" +
      "<li>الكشف <b>سلسلة سلسلة</b>: شوفوا كيف تحوّلت العبارة من يد ليد.</li>" +
      "<li>التصويت: <b>أطرف تحوّل</b> (+٢ لصاحب السلسلة) و<b>أدق رسم</b> (+١ للرسّام). الأعلى نقاطًا يفوز.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first>فهمت — يلا</button></div></section></div>';
  }
  function actorOf(turn) { return (turn.chain + turn.step) % game.players.length; }
  function save() {
    if (!game || game.phase === "over") return;
    NG.saveState(STATE_KEY, { uid: game.uid, players: game.players, chains: game.chains, turns: game.turns,
      at: game.at, phase: game.phase, seedText: game.seedText, rerolled: game.rerolled, ownMode: game.ownMode,
      revealChain: game.revealChain, revealStep: game.revealStep, voteKind: game.voteKind });
  }
  function render() {
    if (!game) return renderHome();
    save();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.phase === "seed-pass") {
      h += NG.passHTML("✍️", game.players[game.at].name, "بتستلم عبارة بداية سلسلتك سرًا", "أنا " + game.players[game.at].name + " — ورّني عبارتي");
    } else if (game.phase === "seed") {
      h += '<section class="ng-screen"><p class="ng-kicker">عبارة بداية سلسلتك يا ' + NG.esc(game.players[game.at].name) + "</p>" +
        '<div class="ng-card"><p class="ng-big-word">' + NG.esc(game.seedText) + "</p>" +
        '<div class="ng-row">' +
        (game.rerolled ? "" : '<button type="button" class="ng-btn ghost small" data-a="reroll">🎲 عبارة ثانية</button>') +
        '<button type="button" class="ng-btn ghost small" data-a="own">✍️ أكتب عبارتي</button></div>' +
        (game.ownMode ? '<input class="ng-input" id="own" maxlength="50" placeholder="عبارتك القصيرة القابلة للرسم…" aria-label="عبارتك">' : "") +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<button type="button" class="ng-btn big" data-a="seed-ok" data-remote-first>ثبّت ومرّر الجهاز</button></div></section>';
    } else if (game.phase === "turn-pass") {
      var t = game.turns[game.at], actor = actorOf(t);
      h += '<section class="ng-screen"><p class="ng-kicker">تقدّم السلاسل: ' + NG.arNum(game.at) + "/" + NG.arNum(game.turns.length) + "</p>" +
        NG.passHTML(t.step % 2 === 1 ? "🎨" : "🔍", game.players[actor].name,
          t.step % 2 === 1 ? "دورك ترسم عبارة سرية — بلا حروف ولا أرقام" : "دورك تخمّن رسمة سرية كتابة",
          "أنا " + game.players[actor].name + " — يلا") + "</section>";
    } else if (game.phase === "draw") {
      var t2 = game.turns[game.at], prev = game.chains[t2.chain][t2.step - 1];
      h += '<section class="ng-screen"><p class="ng-kicker">ارسم يا ' + NG.esc(game.players[actorOf(t2)].name) + " — بلا حروف ولا أرقام:</p>" +
        '<p class="ng-clue">«' + NG.esc(prev.text) + "»</p>" +
        (settings.timer ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(settings.timer) + "</span>" : "") +
        '<div class="ng-canvas-box"><canvas class="ng-canvas" id="cv" width="800" height="600" aria-label="لوحة الرسم"></canvas>' +
        '<div class="ng-tools" role="group" aria-label="أدوات الرسم">' +
        COLORS.map(function (c, i) {
          return '<button type="button" class="ng-swatch" data-a="color" data-v="' + c + '" style="background:' + c +
            '" aria-label="لون ' + NG.arNum(i + 1) + '" aria-pressed="' + String(game.color === c) + '"></button>';
        }).join("") +
        '<button type="button" class="ng-btn ghost small" data-a="brush" data-v="4" aria-pressed="' + String(game.brush === 4) + '">رفيع</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="brush" data-v="9" aria-pressed="' + String(game.brush === 9) + '">وسط</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="brush" data-v="18" aria-pressed="' + String(game.brush === 18) + '">عريض</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="undo">↩ تراجع</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="clear">🧹 مسح</button></div>' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="draw-ok" data-remote-first>خلصت — مرّر الجهاز</button>' +
        '<button type="button" class="ng-btn ghost" data-a="draw-skip">تخطي بلا عقوبة</button></div></div></section>';
    } else if (game.phase === "guess") {
      var t3 = game.turns[game.at], prev3 = game.chains[t3.chain][t3.step - 1];
      h += '<section class="ng-screen"><p class="ng-kicker">وش هالرسمة يا ' + NG.esc(game.players[actorOf(t3)].name) + "؟</p>" +
        '<img class="ng-chain-img" src="' + prev3.img + '" alt="رسمة للتخمين">' +
        '<div class="ng-card"><input class="ng-input" id="guess" maxlength="50" autocomplete="off" placeholder="تخمينك: وش كان يرسم؟" aria-label="تخمينك">' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="guess-ok" data-remote-first>ثبّت التخمين ومرّر الجهاز</button>' +
        '<button type="button" class="ng-btn ghost" data-a="guess-skip">تخطي بلا عقوبة</button></div></div></section>';
    } else if (game.phase === "reveal") {
      var chain = game.chains[game.revealChain], starter = game.players[game.revealChain].name;
      h += '<section class="ng-screen"><p class="ng-verdict">سلسلة ' + NG.esc(starter) + " 🎬</p>" +
        '<div class="ng-row" role="group" aria-label="اختيار السلسلة">' + game.chains.map(function (_, i) {
          return '<button type="button" class="ng-chip" data-a="chain" data-v="' + i + '" aria-pressed="' + String(i === game.revealChain) + '">' +
            NG.esc(game.players[i].name) + "</button>";
        }).join("") + "</div>" +
        chain.slice(0, game.revealStep + 1).map(function (e, i) {
          return '<div class="ng-chain-step"><span class="who">' +
            (i === 0 ? "بدأها " + NG.esc(game.players[e.by].name) : e.type === "draw" ? "رسمها " + NG.esc(game.players[e.by].name) : "خمّنها " + NG.esc(game.players[e.by].name)) +
            "</span>" + (e.type === "draw"
              ? '<img class="ng-chain-img" src="' + e.img + '" alt="رسمة ' + NG.esc(game.players[e.by].name) + '">'
              : '<p class="ng-clue">«' + NG.esc(e.text) + "»</p>") + "</div>";
        }).join("") +
        '<div class="ng-row">' +
        (game.revealStep < chain.length - 1
          ? '<button type="button" class="ng-btn big" data-a="reveal-next" data-remote-first>وش صار بعدها؟ ←</button>'
          : game.revealChain < game.chains.length - 1
            ? '<button type="button" class="ng-btn big" data-a="chain-next" data-remote-first>السلسلة الجاية ←</button>'
            : '<button type="button" class="ng-btn big" data-a="vote-start" data-remote-first>🗳️ يلا نصوّت</button>') +
        "</div></section>";
    } else if (game.phase === "vote-pass") {
      h += NG.passHTML("🗳️", game.players[game.at].name,
        game.voteKind === "funny" ? "صوّت لأطرف تحوّل (مو سلسلتك)" : "صوّت لأدق رسم (مو رسمك)",
        "أنا " + game.players[game.at].name + " — صوّت");
    } else if (game.phase === "vote") {
      var opts = [];
      if (game.voteKind === "funny") {
        opts = game.chains.map(function (ch, i) {
          return { v: i, label: "سلسلة " + game.players[i].name + ": «" + ch[0].text + "» ← «" +
            (ch[ch.length - 1].type === "text" ? ch[ch.length - 1].text : "رسمة أخيرة") + "»", mine: i === game.at };
        });
      } else {
        game.chains.forEach(function (ch, ci) {
          ch.forEach(function (e, ei) {
            if (e.type === "draw") opts.push({ v: ci + ":" + ei, img: e.img,
              label: "رسم " + game.players[e.by].name + " لعبارة «" + ch[ei - 1].text + "»", mine: e.by === game.at });
          });
        });
      }
      h += '<section class="ng-screen"><p class="ng-verdict">' +
        (game.voteKind === "funny" ? "😂 أطرف تحوّل؟" : "🎯 أدق رسم؟") + "</p>" +
        '<p class="ng-kicker">صوت ' + NG.esc(game.players[game.at].name) + " سرّي</p>" +
        '<div class="ng-vote-grid">' + opts.filter(function (o) { return !o.mine; }).map(function (o) {
          return '<button type="button" class="ng-vote" data-a="vote" data-v="' + o.v + '">' +
            (o.img ? '<img src="' + o.img + '" alt="">' : "") + NG.esc(o.label) + "</button>";
        }).join("") + "</div></section>";
    } else if (game.phase === "over") {
      var rows = game.players.map(function (p) { return { name: p.name, score: p.points }; });
      var sorted = rows.slice().sort(function (a, b) { return b.score - a.score; });
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">🏆</div>' +
        '<p class="ng-verdict">' + (sorted[0].score === sorted[1].score ? "تعادل بالضحك والدقة!" : NG.esc(sorted[0].name) + " نجم السلاسل!") + "</p>" +
        NG.standingsHTML(rows, "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first>🔁 لعبة ثانية</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button>' +
        '<button type="button" class="ng-btn ghost" data-a="reveal-again">🎬 إعادة الكشف</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    if (game.phase === "draw") { bindCanvas(); startDrawTimer(); }
    if (game.phase === "guess" || (game.phase === "seed" && game.ownMode)) {
      var inp = app.querySelector("input"); if (inp) inp.focus();
    }
    NG.focusFirst(app);
  }
  function startDrawTimer() {
    if (!settings.timer) return;
    stopTimer = NG.timer(settings.timer, function (left) {
      var el = document.getElementById("timer");
      if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 10); }
    }, function () { if (game && game.phase === "draw") submitDraw(true); });
  }
  /* ---------- لوحة الرسم ---------- */
  var cv = null, ctx = null, drawing = false, lastPt = null;
  function bindCanvas() {
    cv = document.getElementById("cv"); if (!cv) return;
    ctx = cv.getContext("2d");
    ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    game.undoStack = []; game.strokes = 0;
    function pos(e) {
      var r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * cv.width, (e.clientY - r.top) / r.height * cv.height];
    }
    cv.addEventListener("pointerdown", function (e) {
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      game.undoStack.push(cv.toDataURL());
      if (game.undoStack.length > 30) game.undoStack.shift();
      drawing = true; lastPt = pos(e); game.strokes++;
      ctx.strokeStyle = game.color; ctx.lineWidth = game.brush;
      ctx.beginPath(); ctx.moveTo(lastPt[0], lastPt[1]); ctx.lineTo(lastPt[0] + .1, lastPt[1] + .1); ctx.stroke();
    });
    cv.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      var p = pos(e);
      ctx.strokeStyle = game.color; ctx.lineWidth = game.brush;
      ctx.beginPath(); ctx.moveTo(lastPt[0], lastPt[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
      lastPt = p;
    });
    ["pointerup", "pointercancel"].forEach(function (ev) {
      cv.addEventListener(ev, function () { drawing = false; });
    });
  }
  function submitDraw(timedOut) {
    if (!cv) return;
    if (!game.strokes && !timedOut) { err = "ارسم شيئًا أول — حتى لو خطوط بسيطة"; render(); return; }
    err = "";
    var t = game.turns[game.at];
    /* تصغير للذاكرة: ٥٠٠×٣٧٥ JPEG */
    var small = document.createElement("canvas"); small.width = 500; small.height = 375;
    var sctx = small.getContext("2d");
    sctx.fillStyle = "#fffdf6"; sctx.fillRect(0, 0, 500, 375);
    sctx.drawImage(cv, 0, 0, 500, 375);
    game.chains[t.chain].push({ type: "draw", img: small.toDataURL("image/jpeg", .82), by: actorOf(t) });
    advanceTurn();
  }
  function advanceTurn() {
    game.at++; NG.SFX.tap();
    if (game.at >= game.turns.length) {
      game.phase = "reveal"; game.revealChain = 0; game.revealStep = 0; NG.SFX.fanfare();
    } else game.phase = "turn-pass";
    render();
  }
  function endGame() {
    game.phase = "over"; NG.clearState(STATE_KEY); saved = null;
    var sorted = game.players.slice().sort(function (a, b) { return b.points - a.points; });
    game.honorHTML = NG.record("dc", game.uid,
      game.players.map(function (p) { return { name: p.name, score: p.points }; }),
      { allowZero: true, winner: sorted[0].points > sorted[1].points ? sorted[0].name : null,
        awards: [
          { icon: "😂", title: "أطرف تحوّل", who: game.players.slice().sort(function (x, y) { return (y.funny || 0) - (x.funny || 0); })[0].name,
            note: NG.arNum(Math.max.apply(null, game.players.map(function (x) { return x.funny || 0; }))) + " صوت ضحك" },
          { icon: "🎯", title: "أدق رسم", who: game.players.slice().sort(function (x, y) { return (y.accurate || 0) - (x.accurate || 0); })[0].name,
            note: NG.arNum(Math.max.apply(null, game.players.map(function (x) { return x.accurate || 0; }))) + " صوت دقة" }] });
    NG.SFX.fanfare(); render();
  }
  function startGame() {
    names = NG.readNames(app);
    err = NG.validateNames(names, 4);
    if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; var sb = app.querySelector('[data-a="start"]'); if (sb) sb.disabled = false; return; }
    names = names.map(function (n) { return n.trim(); });
    NG.saveNames(names);
    var n = names.length, turns = [];
    for (var s = 1; s < n; s++) for (var c = 0; c < n; c++) turns.push({ chain: c, step: s });
    game = { uid: NG.uid("dc"), deck: NG.deck("dc_used_v1", BANK, function (x) { return x.id; }),
      players: names.map(function (nm) { return { name: nm, points: 0, funny: 0, accurate: 0 }; }),
      chains: names.map(function () { return []; }), turns: turns,
      at: 0, phase: "seed-pass", color: COLORS[0], brush: 9 };
    game.seedText = game.deck.next().text; game.rerolled = false; game.ownMode = false;
    render();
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
      if (NG.readNames(app).length) names = NG.readNames(app);
      var k = b.getAttribute("data-k");
      settings[k] = +v;
      if (k === "sound") NG.setSound(settings.sound);
      saveSettings(); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "resume" && saved) {
      game = Object.assign({}, saved, { deck: NG.deck("dc_used_v1", BANK, function (x) { return x.id; }),
        color: COLORS[0], brush: 9 });
      err = ""; render(); return;
    }
    if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); return; }
    if (a === "how") return renderHow();
    if (a === "home") return renderHome();
    if (a === "start" || a === "again") {
      if (a === "again") { names = game.players.map(function (p) { return p.name; }); renderHome(); }
      return startGame();
    }
    if (!game) return;
    if (a === "pass-ok") {
      if (game.phase === "seed-pass") { game.phase = "seed"; err = ""; }
      else if (game.phase === "turn-pass") { game.phase = game.turns[game.at].step % 2 === 1 ? "draw" : "guess"; err = ""; }
      else if (game.phase === "vote-pass") { game.phase = "vote"; }
      render();
    }
    else if (a === "reroll") { game.seedText = game.deck.next().text; game.rerolled = true; render(); }
    else if (a === "own") { game.ownMode = true; render(); }
    else if (a === "seed-ok") {
      var text = game.seedText;
      if (game.ownMode) {
        text = ((document.getElementById("own") || {}).value || "").trim();
        if (text.length < 3) { err = "اكتب عبارة قصيرة قابلة للرسم"; render(); return; }
      }
      err = "";
      game.chains[game.at].push({ type: "text", text: text, by: game.at });
      game.at++; NG.SFX.tap();
      if (game.at >= game.players.length) { game.at = 0; game.phase = "turn-pass"; }
      else {
        game.phase = "seed-pass"; game.seedText = game.deck.next().text;
        game.rerolled = false; game.ownMode = false;
      }
      render();
    }
    else if (a === "color") { game.color = v; renderKeepCanvas(); }
    else if (a === "brush") { game.brush = +v; renderKeepCanvas(); }
    else if (a === "undo") {
      var prev = game.undoStack && game.undoStack.pop();
      if (prev && ctx) { var img = new Image(); img.onload = function () { ctx.drawImage(img, 0, 0); }; img.src = prev; }
    }
    else if (a === "clear") {
      if (ctx) { game.undoStack.push(cv.toDataURL()); ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, cv.width, cv.height); game.strokes = 0; }
    }
    else if (a === "draw-ok") submitDraw(false);
    else if (a === "draw-skip") submitDraw(true);
    else if (a === "guess-skip") {
      var t4 = game.turns[game.at];
      game.chains[t4.chain].push({ type: "text", text: "شيء غامض", by: actorOf(t4) });
      advanceTurn();
    }
    else if (a === "guess-ok") {
      var g = ((document.getElementById("guess") || {}).value || "").trim();
      if (g.length < 2) { err = "اكتب تخمينك للرسمة"; render(); return; }
      err = "";
      var t = game.turns[game.at];
      game.chains[t.chain].push({ type: "text", text: g, by: actorOf(t) });
      advanceTurn();
    }
    else if (a === "chain") { game.revealChain = +v; game.revealStep = game.chains[+v].length - 1; render(); }
    else if (a === "reveal-next") { game.revealStep++; render(); }
    else if (a === "chain-next") { game.revealChain++; game.revealStep = 0; render(); }
    else if (a === "vote-start") { game.voteKind = "funny"; game.at = 0; game.phase = "vote-pass"; render(); }
    else if (a === "vote") {
      if (game.voteKind === "funny") { game.players[+v].points += 2; game.players[+v].funny = (game.players[+v].funny || 0) + 1; }
      else {
        var parts = v.split(":");
        var drawer = game.chains[+parts[0]][+parts[1]].by; game.players[drawer].points += 1; game.players[drawer].accurate = (game.players[drawer].accurate || 0) + 1;
      }
      NG.SFX.tap(); game.at++;
      if (game.at >= game.players.length) {
        if (game.voteKind === "funny") { game.voteKind = "accurate"; game.at = 0; game.phase = "vote-pass"; render(); }
        else endGame();
      } else { game.phase = "vote-pass"; render(); }
    }
    else if (a === "reveal-again") { game.phase = "reveal"; game.revealChain = 0; game.revealStep = 0; render(); }
  }
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]");
    var adv = b && ADV.indexOf(b.getAttribute("data-a")) >= 0;
    if (adv && !guard.tryAdvance(e)) return;
    onClick(e);
    if (adv) guard.shield();
  });
  app.addEventListener("input", function () { guard.reset(); });
  /* تغيير اللون/الفرشاة لا يمسح الرسمة: نحدّث الأزرار فقط */
  function renderKeepCanvas() {
    [].forEach.call(app.querySelectorAll(".ng-swatch"), function (s) {
      s.setAttribute("aria-pressed", String(s.getAttribute("data-v") === game.color));
    });
    [].forEach.call(app.querySelectorAll('[data-a="brush"]'), function (s) {
      s.setAttribute("aria-pressed", String(+s.getAttribute("data-v") === game.brush));
    });
  }
  app.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    if (e.target.id === "guess") { e.preventDefault(); var b = app.querySelector('[data-a="guess-ok"]'); if (b) b.click(); }
    if (e.target.id === "own") { e.preventDefault(); var b2 = app.querySelector('[data-a="seed-ok"]'); if (b2) b2.click(); }
  });
  renderHome();
  window.__drawchain = { game: function () { return game; } };
})();
