/* «المزاد» — وضع داخل «ورّط خويك» لا بطاقة مستقلة (نفس قلب المزايدة على عدد
   عناصر فئة بوقت محدد؛ الفرق: المزايد يسمّي بنفسه ويزايد على الوقت أيضًا).
   مزايدة علنية بالتناوب: ارفع العدد أو قصّر الوقت، أو انسحب. آخر مزايد ينفّذ. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر"];
  var SKEY = "mz_settings_v1";
  /* إعدادات لوحة التحكم (admin.html) تتغلب على المحلية إن ضُبطت: جولات/مؤقت/لاعبون */
  var adminSet = (window.ALAAB_CONTENT && ALAAB_CONTENT.gameSettings("mz")) || {};
  var settings = Object.assign({ rounds: 6, level: "all", sound: 1 }, NG.Store.get(SKEY, {}),
    adminSet.rounds ? { rounds: adminSet.rounds } : {});
  NG.setSound(settings.sound);
  var names = NG.savedNames(adminSet.players || 4, DEFAULTS);
  var game = null, stopTimer = null, err = "";
  /* حماية النقر المزدوج/السريع (2.04): درع ٣٠٠ms بعد كل تقدّم يصدّ النقرة
     الثانية الواقعة على الزر الجديد تحت الإصبع (كشف سر/تخطي كشف/صفقة ثانية)،
     وقفل للنقرات الاصطناعية المتكررة — نفس نمط عقلية/تلميح/النصف. */
  var guard = NG.transitionGuard(app);
  var ADV = ["bid", "pass", "skip-round", "add", "strike", "giveup", "next", "start", "again", "resume", "home", "how"];
  /* مؤقت اللوحة = سقف وقت المزايدة الافتتاحي */
  var TIMES = [90, 60, 45, 30].filter(function (t) { return !adminSet.timer || t <= adminSet.timer; });
  if (!TIMES.length) TIMES = [30];

  function bank() {
    var src = (window.MZAD_BANK || []).filter(function (x) {
      return settings.level === "all" || x.level === settings.level ||
        (settings.level === "easy" && x.level === "متوسط"); });
    return ALAAB_CONTENT.filterBank("mz", src.length >= 8 ? src : window.MZAD_BANK, function (x) { return x.id; },
      function (x, orig) { return { id: x.id, cat: x.title, prompt: x.body || x.title,
        examples: orig ? orig.examples : [], cap: Math.max(5, Math.min(40, +x.answer || 15)),
        level: orig ? orig.level : "مخصص" }; });
  }
  function timeBonus(sec) { return sec <= 30 ? 6 : sec <= 45 ? 4 : sec <= 60 ? 2 : 0; }
  /* مزايدة صالحة: عدد أكبر، أو نفس العدد بوقت أقصر؛ ولا تتجاوز سقف الفئة */
  function validBid(cur, count, sec, cap) {
    if (count < 1 || count > cap || TIMES.indexOf(sec) < 0) return false;
    if (!cur) return true;
    return count > cur.count || (count === cur.count && sec < cur.sec);
  }
  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">جولة <b>' + NG.arNum(game.round) +
      "/" + NG.arNum(settings.rounds) + "</span>" + game.players.map(function (p, i) {
        return '<span class="ng-score-pill' + (i === game.turn && game.phase === "bid" ? " turn" : "") + '">' +
          NG.esc(p.name) + " <b>" + NG.arNum(p.points) + "</b></span>";
      }).join("") + "</div>";
  }
  function cardHTML() {
    return '<div class="ng-card"><p class="ng-kicker">الفئة · ' + NG.esc(game.card.level) + '</p>' +
      '<p class="ng-big-word">' + NG.esc(game.card.cat) + "</p>" +
      '<p class="ng-hint">' + NG.esc(game.card.prompt) +
      (game.card.examples.length ? " — مثالان لا يُحسبان: " + NG.esc(game.card.examples.join("، ")) : "") +
      " · السقف " + NG.arNum(game.card.cap) + "</p></div>";
  }
  function snap() {
    if (!game || game.phase === "over") return null;
    return { players: game.players, round: game.round, card: game.card, bid: game.bid, skips: game.skips || 0,
      bidder: game.bidder, alive: game.alive, turn: game.turn, answers: game.answers,
      phase: game.phase === "name" ? "bid" : game.phase, lastOk: game.lastOk };
  }
  function resumeGame() {
    var s = ALAAB_SOCIAL.loadSnapshot("mz");
    if (!s || !s.players || !s.card) { ALAAB_STATS.event("mz", "resumeFail"); err = "ما قدرنا نستأنف — ابدأوا من جديد"; renderHome(); return; }
    names = s.players.map(function (p) { return p.name; });
    game = { uid: NG.uid("mz"), deck: NG.deck("mz_used_v1", bank(), function (x) { return x.id; }),
      players: s.players, round: s.round || 1, card: s.card, bid: s.bid || null,
      bidder: s.bidder == null ? -1 : s.bidder, alive: s.alive || s.players.map(function (_, i) { return i; }),
      turn: s.turn || 0, answers: s.answers || [], skips: s.skips || 0, phase: s.phase === "reveal" ? "reveal" : "bid", lastOk: s.lastOk };
    ALAAB_STATS.event("mz", "resumeOk"); render();
  }
  function renderHome() {
    game = null; err = ""; ALAAB_SOCIAL.homeShown("mz");
    var resume = ALAAB_SOCIAL.loadSnapshot("mz");
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">🔨</div>' +
      '<h1 class="ng-title">المزاد</h1>' +
      '<p class="ng-sub">وضع من «ورّط خويك»: زايدوا على <b>كم إجابة</b> تقدرون تسمّون من فئة و<b>بكم ثانية</b> — آخر مزايد ينفّذ بنفسه!</p>' +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اللاعبون (٢–٨)</span>' +
      NG.namesHTML(names, 2, 8) + "</div>" +
      NG.chipsHTML("عدد الجولات", "rounds", [[4, "٤ جولات"], [6, "٦ جولات"], [8, "٨ جولات"]], settings.rounds) +
      NG.chipsHTML("صعوبة الفئات", "level", [["all", "مخلوط"], ["easy", "سهل ومتوسط"], ["صعب", "صعب"], ["خبير", "خبير"]], settings.level) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row">' + (resume ? '<button type="button" class="ng-btn big" data-a="resume" data-remote-first>▶ كمّلوا المزاد المنقطع</button>' : "") +
      '<button type="button" class="ng-btn big" data-a="start"' + (resume ? "" : " data-remote-first") + '>▶ ابدأوا المزاد</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد · بنك ' + NG.arNum(bank().length) + " فئة</p></section></div>";
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>تظهر فئة (مثل: فواكه). بالتناوب: <b>ارفع المزايدة</b> بعدد أكبر، أو نفس العدد بوقت أقصر (٩٠ ← ٦٠ ← ٤٥ ← ٣٠ ثانية)، أو <b>انسحب</b>. لكل دور مزايدة ٢٠ ثانية — انتهاؤها انسحاب تلقائي. تخطي الفئة مرتين بس بالمباراة كلها.</li>" +
      "<li>آخر مزايد باقي هو المنفّذ: يسمّي العدد اللي زايد عليه قبل انتهاء وقته، بكتابة كل إجابة. المكرر لا يُحسب، والباقون حكّام: زر «اشطب آخر إجابة» للخاطئ.</li>" +
      "<li>نجح؟ نقاطه = العدد + مكافأة الوقت (٦٠ث:+٢، ٤٥ث:+٤، ٣٠ث:+٦). فشل؟ كل منافس يأخذ +٢.</li>" +
      "<li>في «ورّط خويك» الأصلية زميلك هو من يسمّي؛ هنا أنت تراهن على نفسك وعلى الوقت.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first>فهمت — يلا</button></div></section></div>';
  }
  function newRound() {
    game.card = game.deck.next();
    game.bid = null; game.bidder = -1;
    game.alive = game.players.map(function (_, i) { return i; });
    game.turn = (game.round - 1) % game.players.length;
    game.answers = []; game.phase = "bid"; err = ""; ALAAB_STATS.event("mz", "roundStart"); render();
  }
  function nextTurn() {
    var idx = game.alive.indexOf(game.turn);
    game.turn = game.alive[(idx + 1) % game.alive.length];
  }
  function placeBid(count, sec) {
    if (!validBid(game.bid, count, sec, game.card.cap)) { err = "مزايدة غير صالحة — ارفع العدد أو قصّر الوقت"; render(); return; }
    err = ""; game.bid = { count: count, sec: sec }; game.bidder = game.turn; NG.SFX.tap();
    if (game.alive.length === 1) return startNaming();
    nextTurn(); render();
  }
  function passBid() {
    game.alive = game.alive.filter(function (i) { return i !== game.turn; });
    NG.SFX.tap();
    if (game.alive.length === 1) {
      game.turn = game.alive[0];
      if (!game.bid) { /* الكل انسحب إلا واحدًا بلا مزايدة: مزايدة افتتاحية إجبارية خفيفة */
        game.bid = { count: 3, sec: 90 }; game.bidder = game.turn;
      }
      return startNaming();
    }
    if (game.alive.indexOf(game.turn) < 0) game.turn = game.alive[0];
    else nextTurn();
    render();
  }
  function startNaming() { game.phase = "name"; game.left = game.bid.sec; render(); }
  function validAnswers() { return game.answers.filter(function (a) { return !a.struck; }).length; }
  function settle() {
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var ok = validAnswers() >= game.bid.count;
    game.lastOk = ok;
    if (ok) { game.players[game.bidder].points += game.bid.count + timeBonus(game.bid.sec); NG.SFX.good(); }
    else { game.players.forEach(function (p, i) { if (i !== game.bidder) p.points += 2; }); NG.SFX.bad(); }
    game.phase = "reveal"; ALAAB_STATS.event("mz", "roundComplete"); render();
  }
  function endGame() {
    game.phase = "over";
    var sorted = game.players.slice().sort(function (a, b) { return b.points - a.points; });
    game.honorHTML = NG.record("mz", game.uid,
      game.players.map(function (p) { return { name: p.name, score: p.points }; }),
      { allowZero: true, winner: sorted[0].points > (sorted[1] ? sorted[1].points : -1) ? sorted[0].name : null,
        awards: [{ icon: "🔨", title: "أجرأ مزايد", who: sorted[0].name, note: NG.arNum(sorted[0].points) + " نقطة" }] });
    ALAAB_STATS.event("mz", "complete"); ALAAB_SOCIAL.winner("mz", sorted[0].name); ALAAB_SOCIAL.clearSnapshot("mz"); NG.SFX.fanfare(); render();
  }
  function render() {
    if (!game) return renderHome();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.phase === "bid") {
      var cur = game.bid;
      h += '<section class="ng-screen">' + scorebar() + cardHTML() +
        (cur ? '<p class="ng-bid">المزايدة: ' + NG.arNum(cur.count) + " إجابة في " + NG.arNum(cur.sec) +
          " ثانية — " + NG.esc(game.players[game.bidder].name) + "</p>"
             : '<p class="ng-bid">افتحوا المزاد!</p>') +
        '<p class="ng-sub">دور <b>' + NG.esc(game.players[game.turn].name) + "</b> · ⏱ <span id=\"bidtimer\">٢٠</span> ثانية (انتهاؤها = انسحاب) — باقي في المزاد: " +
        game.alive.map(function (i) { return NG.esc(game.players[i].name); }).join("، ") + "</p>" +
        '<p class="ng-err" role="alert">' + NG.esc(err) + "</p><div class=\"ng-row\">";
      if (!cur) {
        [3, 5, 8].forEach(function (n) {
          if (n <= game.card.cap) h += '<button type="button" class="ng-btn" data-a="bid" data-v="' + n + ":" + TIMES[0] + '">' + NG.arNum(n) + " في " + NG.arNum(TIMES[0]) + "ث</button>";
        });
      } else {
        [1, 2, 5].forEach(function (d) {
          var n = cur.count + d;
          if (n <= game.card.cap) h += '<button type="button" class="ng-btn" data-a="bid" data-v="' + n + ":" + cur.sec + '">🔨 ' + NG.arNum(n) + " إجابة</button>";
        });
        var ti = TIMES.indexOf(cur.sec);
        if (ti >= 0 && ti < TIMES.length - 1)
          h += '<button type="button" class="ng-btn warn" data-a="bid" data-v="' + cur.count + ":" + TIMES[ti + 1] + '">⏱ نفس العدد في ' + NG.arNum(TIMES[ti + 1]) + "ث</button>";
      }
      h += '<button type="button" class="ng-btn ghost" data-a="pass">🏳️ انسحب</button></div>' +
        '<button type="button" class="ng-btn ghost small" data-a="skip-round"' + ((game.skips || 0) >= 2 ? " disabled" : "") + '>⏭ تخطّوا الفئة (باقي ' + NG.arNum(Math.max(0, 2 - (game.skips || 0))) + ' بالمباراة)</button></section>';
    } else if (game.phase === "name") {
      h += '<section class="ng-screen">' + scorebar() + cardHTML() +
        '<p class="ng-bid">' + NG.esc(game.players[game.bidder].name) + ": سمّ " + NG.arNum(game.bid.count) + " إجابة!</p>" +
        '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(game.left) + "</span>" +
        '<p class="ng-sub">صحيحة حتى الآن: <b>' + NG.arNum(validAnswers()) + "/" + NG.arNum(game.bid.count) + "</b></p>" +
        '<div class="ng-answers">' + game.answers.map(function (a) {
          return '<span class="ans' + (a.struck ? " struck" : "") + '">' + NG.esc(a.text) + "</span>";
        }).join("") + "</div>" +
        '<div class="ng-card"><input class="ng-input" id="ans" maxlength="40" autocomplete="off" placeholder="إجابة واحدة ثم Enter…" aria-label="إجابتك">' +
        '<p class="ng-err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="add" data-remote-first>➕ أضف</button>' +
        '<button type="button" class="ng-btn ghost" data-a="strike">✂️ اشطب آخر إجابة (الحكّام)</button>' +
        '<button type="button" class="ng-btn ghost" data-a="giveup">🏁 أنهِ الآن</button></div></div></section>';
    } else if (game.phase === "reveal") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-verdict">' + (game.lastOk ? "🔨 وفّى بالمزايدة!" : "💨 ما وفّى!") + "</p>" +
        '<p class="ng-sub">' + NG.esc(game.players[game.bidder].name) + " سمّى " + NG.arNum(validAnswers()) +
        " صحيحة من " + NG.arNum(game.bid.count) + " في " + NG.arNum(game.bid.sec) + " ثانية" +
        (game.lastOk ? " — أخذ " + NG.arNum(game.bid.count + timeBonus(game.bid.sec)) + " نقطة" : " — المنافسون +٢ لكل واحد") + "</p>" +
        '<div class="ng-answers">' + game.answers.map(function (a) {
          return '<span class="ans' + (a.struck ? " struck" : "") + '">' + NG.esc(a.text) + "</span>";
        }).join("") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="next" data-remote-first>' +
        (game.round >= settings.rounds ? "🏁 النتيجة النهائية" : "الجولة الجاية ←") + "</button>" +
        '<button type="button" class="ng-btn ghost small" data-a="report">🚩 بلّغ عن الفئة</button></div></section>';
    } else if (game.phase === "over") {
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">🔨</div>' +
        '<p class="ng-verdict">انتهى المزاد!</p>' +
        NG.standingsHTML(game.players.map(function (p) { return { name: p.name, score: p.points }; }), "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first>🔁 مزاد ثاني</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    var sn = snap(); if (sn) ALAAB_SOCIAL.saveSnapshot("mz", sn);
    if (game.phase === "bid") {
      stopTimer = NG.timer(20, function (left) {
        var el = document.getElementById("bidtimer"); if (el) el.textContent = NG.arNum(left);
      }, function () { if (game && game.phase === "bid") { err = "خلص وقت " + game.players[game.turn].name + " — انسحب تلقائياً"; passBid(); } });
    }
    if (game.phase === "name") {
      var inp = document.getElementById("ans"); if (inp) inp.focus();
      stopTimer = NG.timer(game.left, function (left) {
        game.left = left;
        var el = document.getElementById("timer");
        if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 10); }
      }, function () { if (game && game.phase === "name") settle(); });
    }
    NG.focusFirst(app);
  }
  function addAnswer() {
    var inp = document.getElementById("ans"), text = inp ? inp.value.trim() : "";
    if (!text) { err = "اكتب إجابة أولًا"; render(); return; }
    var dup = game.answers.some(function (a) { return !a.struck && NG.norm(a.text) === NG.norm(text); });
    if (dup) { err = "مكررة — ما تنحسب مرتين"; render(); return; }
    if (game.card.examples.some(function (e) { return NG.norm(e) === NG.norm(text); })) {
      err = "هذا من المثالين — ما ينحسب"; render(); return;
    }
    err = ""; game.answers.push({ text: text, struck: false }); NG.SFX.tap();
    if (validAnswers() >= game.bid.count) settle(); else render();
  }
  function startGame(replay) {
    if (!bank().length) { /* بنك فارغ بعد تعطيل/حساسية: رسالة صريحة لا عودة للمعطّل */
      err = (ALAAB_CONTENT.bankWarning("mz") || {}).reason || "بنك المزاد فارغ — راجعوا لوحة التحكم";
      var el0 = document.getElementById("err"); if (el0) el0.textContent = err; else renderHome();
      return;
    }
    if (!replay) {
      names = NG.readNames(app);
      err = NG.validateNames(names, 2);
      if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; return; }
      names = names.map(function (n) { return n.trim(); }); NG.saveNames(names);
    }
    game = { uid: NG.uid("mz"), deck: NG.deck("mz_used_v1", bank(), function (x) { return x.id; }),
      players: names.map(function (n) { return { name: n, points: 0 }; }),
      round: 1, phase: "bid", skips: 0 };
    if (replay) { ALAAB_STATS.event("mz", "replay"); ALAAB_STATS.event("mz", "continue"); } else ALAAB_SOCIAL.started("mz");
    newRound();
  }
  function onClick(e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a"), v = b.getAttribute("data-v");
    if (a === "chip") {
      if (NG.readNames(app).length) names = NG.readNames(app);
      var k = b.getAttribute("data-k"); settings[k] = k === "level" ? v : +v;
      if (k === "sound") NG.setSound(settings.sound);
      NG.Store.set(SKEY, settings); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "how") return renderHow();
    if (a === "home") return renderHome();
    if (a === "resume") return resumeGame();
    if (a === "start") { if (ALAAB_SOCIAL.loadSnapshot("mz")) ALAAB_STATS.event("mz", "abandon"); ALAAB_SOCIAL.clearSnapshot("mz"); return startGame(false); }
    if (a === "again") return startGame(true);
    if (!game) return;
    if (a === "bid") { var p = v.split(":"); placeBid(+p[0], +p[1]); }
    else if (a === "pass") passBid();
    else if (a === "skip-round") {
      if ((game.skips || 0) >= 2) { err = "خلص حد تخطي الفئة (مرتين بالمباراة)"; render(); return; }
      game.skips = (game.skips || 0) + 1; ALAAB_STATS.event("mz", "skip"); newRound();
    }
    else if (a === "add") addAnswer();
    else if (a === "strike") {
      for (var i = game.answers.length - 1; i >= 0; i--)
        if (!game.answers[i].struck) { game.answers[i].struck = true; break; }
      err = ""; render();
    }
    else if (a === "giveup") settle();
    else if (a === "report") {
      ALAAB_CONTENT.report("mz", game.card.id, "بلاغ من لعبة المزاد", game.card.cat);
      b.textContent = "✅ وصل البلاغ"; b.disabled = true;
    }
    else if (a === "next") {
      ALAAB_STATS.event("mz", "continue");
      if (game.round >= settings.rounds) endGame();
      else { game.round++; newRound(); }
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
    if (e.key === "Enter" && e.target.id === "ans") {
      e.preventDefault(); var b = app.querySelector('[data-a="add"]'); if (b) b.click();
    }
  });
  ALAAB_SOCIAL.watchInterrupt("mz", snap);
  renderHome();
  window.__mzad = { validBid: validBid, timeBonus: timeBonus, game: function () { return game; }, bank: bank };
})();
