/* «تلميح ما يتكرر» — تعاونية: كلمة سرية يشوفها الكل إلا المخمّن، وكل لاعب
   يكتب تلميحًا من كلمة واحدة سرًا بالتناوب على جهاز واحد. التلميحات المكررة
   أو المتقاربة صرفيًا تُلغى تلقائيًا قبل ما يشوفها المخمّن، وله تخمين واحد.
   الهدف: ١٠ كلمات صح من ١٣ (قابل للضبط). */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var BANK = window.HINT1_BANK || [];
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر"];
  var SKEY = "hn_settings_v1";
  var settings = Object.assign({ level: "easy", words: 13, timer: 45, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(4, DEFAULTS);
  var game = null, stopTimer = null, err = "";
  var STATE_KEY = "hn_state_v1", saved = NG.loadState(STATE_KEY);

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function pool() {
    if (settings.level === "all") return BANK;
    return BANK.filter(function (x) { return x.level === settings.level; });
  }
  function targetScore() { return Math.ceil(settings.words * 10 / 13); }

  /* إلغاء المكرر: أي تلميحين متقاربين صرفيًا يُلغيان معًا */
  function cancelDupes(clues) {
    var dead = clues.map(function () { return false; });
    for (var i = 0; i < clues.length; i++)
      for (var j = i + 1; j < clues.length; j++)
        if (NG.nearWord(clues[i].text, clues[j].text)) { dead[i] = dead[j] = true; }
    return clues.map(function (c, i) { return { player: c.player, text: c.text, dead: dead[i] }; });
  }
  function clueError(text, word) {
    var t = text.trim();
    if (!t) return "اكتب تلميحًا من كلمة واحدة";
    if (/\s/.test(t)) return "كلمة واحدة بس — بدون مسافات";
    if (NG.nearWord(t, word) || NG.norm(t).indexOf(NG.norm(word)) >= 0 || NG.norm(word).indexOf(NG.norm(t)) >= 0)
      return "ممنوع مشتقات الكلمة نفسها";
    return "";
  }
  function guessCorrect(guess, word) { return NG.norm(guess) === NG.norm(word); }

  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">✅ صح <b>' + NG.arNum(game.correct) +
      "</b>/" + NG.arNum(targetScore()) + '</span><span class="ng-score-pill">كلمة ' +
      NG.arNum(game.round) + "/" + NG.arNum(settings.words) + "</span>" +
      game.players.map(function (p, i) {
        return '<span class="ng-score-pill' + (i === game.guesser ? " turn" : "") + '">' + NG.esc(p.name) +
          (i === game.guesser ? " 🎯" : "") + "</span>";
      }).join("") + "</div>";
  }
  function renderHome() {
    game = null; err = "";
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">💡</div>' +
      '<h1 class="ng-title">تلميح <span class="acc">ما يتكرر</span></h1>' +
      '<p class="ng-sub">🤝 تعاونية صافية: الكل يفوز معًا أو يخسر معًا. الكل يلمّح بكلمة واحدة… بس أي تلميح مكرر يتلغي!</p>' +
      (saved && saved.phase !== "over" ? NG.resumeHTML("كلمة " + NG.arNum(saved.round) + " · صح " + NG.arNum(saved.correct)) : "") +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اللاعبون (٣–٨)</span>' +
      NG.namesHTML(names, 3, 8) + "</div>" +
      NG.chipsHTML("مستوى الكلمات", "level", [["easy", "سهل: أشياء ملموسة"], ["hard", "أصعب: مشاعر وأفكار"], ["all", "مخلوط"]], settings.level) +
      NG.chipsHTML("عدد الكلمات", "words", [[8, "٨ (هدف ٧)"], [13, "١٣ (هدف ١٠)"], [20, "٢٠ (هدف ١٦)"]], settings.words) +
      NG.chipsHTML("وقت التلميح لكل لاعب", "timer", [[30, "٣٠ ث"], [45, "٤٥ ث"], [0, "بدون وقت"]], settings.timer) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row"><button type="button" class="ng-btn big" data-a="start" data-remote-first>▶ ابدأوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">تعاونية · جهاز واحد يتنقّل · بنك ' + NG.arNum(BANK.length) + " كلمة</p></section></div>";
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>كلمة سرية تظهر لكل اللاعبين <b>إلا المخمّن</b>، ويتناوب المخمّن كل كلمة.</li>" +
      "<li>كل لاعب يكتب <b>تلميحًا من كلمة واحدة</b> سرًا بالتناوب — ممنوع مشتقات الكلمة نفسها.</li>" +
      "<li>أي تلميحين <b>متطابقين أو متقاربين</b> (بحر/بحري) يُلغيان معًا قبل ما يشوفهم المخمّن.</li>" +
      "<li>المخمّن له <b>تخمين واحد</b>: صح = نقطة للجميع، وغلط = راحت الكلمة.</li>" +
      "<li>الهدف: <b>" + NG.arNum(targetScore()) + " صح من " + NG.arNum(settings.words) + "</b> كلمة. تعاونوا… وكونوا مميزين!</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first>فهمت — يلا</button></div></section></div>';
  }
  function newWord() {
    game.word = game.deck.next();
    game.guesser = (game.round - 1) % game.players.length;
    game.clueOrder = game.players.map(function (_, i) { return i; }).filter(function (i) { return i !== game.guesser; });
    game.at = 0; game.clues = []; game.phase = "pass"; render();
  }
  function currentCluer() { return game.clueOrder[game.at]; }
  function save() {
    if (!game || game.phase === "over") return;
    NG.saveState(STATE_KEY, { uid: game.uid, players: game.players, round: game.round, correct: game.correct,
      word: game.word, guesser: game.guesser, clueOrder: game.clueOrder, at: game.at,
      clues: game.clues, phase: game.phase, lastOk: game.lastOk, lastGuess: game.lastGuess });
  }
  function render() {
    if (!game) return renderHome();
    save();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.phase === "pass") {
      var who = game.players[currentCluer()].name;
      h += NG.passHTML("🤫", who, "بتشوف الكلمة السرية وتكتب تلميحك — المخمّن " + game.players[game.guesser].name + " لا يطالع", "أنا " + who + " — ورّني الكلمة");
    } else if (game.phase === "clue") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">الكلمة السرية يا ' + NG.esc(game.players[currentCluer()].name) + ":</p>" +
        '<div class="ng-card"><p class="ng-big-word">' + NG.esc(game.word.w) + "</p>" +
        '<p class="ng-hint">الفئة: ' + NG.esc(game.word.cat) + " · تلميحك كلمة واحدة ما تتكرر مع غيرك</p></div>" +
        (settings.timer ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(settings.timer) + "</span>" : "") +
        '<div class="ng-card"><input class="ng-input" id="clue" maxlength="24" autocomplete="off" placeholder="تلميحك بكلمة واحدة…" aria-label="تلميحك">' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="clue-ok" data-remote-first>ثبّت التلميح ومرّر الجهاز</button>' +
        '<button type="button" class="ng-btn ghost" data-a="clue-skip">تخطي بلا عقوبة</button></div></div></section>';
    } else if (game.phase === "gpass") {
      var alive = game.clues.filter(function (c) { return !c.dead; }).length;
      h += NG.passHTML("🎯", game.players[game.guesser].name,
        alive ? "وصلك " + NG.arNum(alive) + " تلميح بعد إلغاء المكرر — خذ الجهاز وخمّن" : "كل التلميحات تكررت وتلغت! خذ الجهاز وخمّن من الفئة بس",
        "أنا المخمّن — ورّني التلميحات");
    } else if (game.phase === "guess") {
      var aliveClues = game.clues.filter(function (c) { return !c.dead; });
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">تلميحاتك يا ' + NG.esc(game.players[game.guesser].name) + " (الفئة: " + NG.esc(game.word.cat) + ")</p>" +
        (aliveClues.length
          ? '<div class="ng-clues">' + aliveClues.map(function (c) { return '<span class="ng-clue-chip">' + NG.esc(c.text) + "</span>"; }).join("") + "</div>"
          : '<p class="ng-sub">🙈 ما بقى ولا تلميح — كلها تكررت! خمّن من الفئة أو مرّر الكلمة.</p>') +
        '<div class="ng-card"><input class="ng-input" id="guess" maxlength="30" autocomplete="off" placeholder="تخمينك الوحيد…" aria-label="تخمينك">' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="guess-ok" data-remote-first>🎯 هذا تخميني</button>' +
        '<button type="button" class="ng-btn ghost" data-a="guess-skip">مرّروا الكلمة</button></div></div></section>';
    } else if (game.phase === "reveal") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-verdict">' + (game.lastOk ? "🎉 صح! نقطة للجميع" : "💨 راحت الكلمة") + "</p>" +
        '<div class="ng-card"><p class="ng-kicker">الكلمة كانت</p><p class="ng-big-word">' + NG.esc(game.word.w) + "</p>" +
        (game.lastGuess ? '<p class="ng-hint">تخمين ' + NG.esc(game.players[game.guesser].name) + ": «" + NG.esc(game.lastGuess) + "»</p>" : "") + "</div>" +
        '<div class="ng-clues">' + game.clues.map(function (c) {
          return '<span class="ng-clue-chip' + (c.dead ? " dead" : "") + '">' + NG.esc(c.text) +
            " <small>(" + NG.esc(game.players[c.player].name) + (c.dead ? " · ملغي" : "") + ")</small></span>";
        }).join("") + "</div>" +
        (!game.lastOk && game.lastGuess
          ? '<button type="button" class="ng-btn ghost" data-a="override">✔ احسبوها صح (مرادف/إملاء)</button>' : "") +
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first>' +
        (game.round >= settings.words ? "🏁 النتيجة النهائية" : "الكلمة الجاية ←") + "</button></section>";
    } else if (game.phase === "over") {
      var win = game.correct >= targetScore();
      var rows = game.players.map(function (p) { return { name: p.name, score: p.points }; });
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">' + (win ? "🏆" : "💪") + "</div>" +
        '<p class="ng-verdict">' + (win ? "فزتم معًا! تلميحاتكم ما تتكرر" : "قريب! المرة الجاية تلميحات أميز") + "</p>" +
        '<p class="ng-sub">جبتم ' + NG.arNum(game.correct) + " من " + NG.arNum(settings.words) +
        " (الهدف " + NG.arNum(targetScore()) + ")</p>" +
        '<p class="ng-kicker">نقاط الأفراد: تلميح نجا = ١ · تخمين صح = ٢</p>' +
        NG.standingsHTML(rows, "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first>🔁 لعبة ثانية</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    if (game.phase === "clue" || game.phase === "guess") {
      var inp = app.querySelector("input"); if (inp) inp.focus();
    }
    if (game.phase === "clue" && settings.timer) {
      stopTimer = NG.timer(settings.timer, function (left) {
        var el = document.getElementById("timer");
        if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 10); }
      }, function () { if (game && game.phase === "clue") submitClue(true); });
    }
    NG.focusFirst(app);
  }
  function submitClue(timedOut) {
    var inp = document.getElementById("clue");
    var text = inp ? inp.value.trim() : "";
    if (!timedOut) {
      err = clueError(text, game.word.w);
      if (err) { render(); return; }
    } else if (clueError(text, game.word.w)) text = "—"; /* وقت خلص: تلميح فارغ لا يصل المخمّن */
    err = "";
    if (text !== "—") game.clues.push({ player: currentCluer(), text: text });
    game.at++; NG.SFX.tap();
    if (game.at >= game.clueOrder.length) {
      game.clues = cancelDupes(game.clues);
      game.phase = "gpass";
    } else game.phase = "pass";
    render();
  }
  function settle(ok, guess) {
    game.lastOk = ok; game.lastGuess = guess || "";
    if (ok) {
      game.correct++;
      game.players[game.guesser].points += 2; game.players[game.guesser].guessed = (game.players[game.guesser].guessed || 0) + 1;
      game.clues.forEach(function (c) { if (!c.dead) { game.players[c.player].points += 1; game.players[c.player].survived = (game.players[c.player].survived || 0) + 1; } });
      NG.SFX.good();
    } else NG.SFX.bad();
    game.phase = "reveal"; render();
  }
  function endGame() {
    game.phase = "over"; NG.clearState(STATE_KEY); saved = null;
    var sorted = game.players.slice().sort(function (a, b) { return b.points - a.points; });
    game.honorHTML = NG.record("hn", game.uid,
      game.players.map(function (p) { return { name: p.name, score: p.points }; }),
      { allowZero: true, winner: sorted[0].points > (sorted[1] ? sorted[1].points : -1) ? sorted[0].name : null,
        awards: [
          { icon: "💡", title: "أميز ملمّح", who: game.players.slice().sort(function (x, y) { return (y.survived || 0) - (x.survived || 0); })[0].name,
            note: NG.arNum(Math.max.apply(null, game.players.map(function (x) { return x.survived || 0; }))) + " تلميح نجا من الإلغاء" },
          { icon: "🎯", title: "أدق مخمّن", who: game.players.slice().sort(function (x, y) { return (y.guessed || 0) - (x.guessed || 0); })[0].name,
            note: NG.arNum(game.correct) + "/" + NG.arNum(settings.words) + " كلمة للفريق" }] });
    if (game.correct >= targetScore()) NG.SFX.fanfare();
    render();
  }
  function startGame() {
    names = NG.readNames(app);
    err = NG.validateNames(names, 3);
    if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; var sb = app.querySelector('[data-a="start"]'); if (sb) sb.disabled = false; return; }
    names = names.map(function (n) { return n.trim(); });
    NG.saveNames(names);
    game = { uid: NG.uid("hn"), deck: NG.deck("hn_used_v1", pool(), function (x) { return x.id; }),
      players: names.map(function (n) { return { name: n, points: 0, survived: 0, guessed: 0 }; }),
      round: 1, correct: 0, phase: "pass" };
    newWord();
  }

  app.addEventListener("click", function (e) {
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
      settings[k] = k === "level" ? v : +v;
      if (k === "sound") NG.setSound(settings.sound);
      saveSettings(); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "resume" && saved) {
      game = Object.assign({}, saved, { deck: NG.deck("hn_used_v1", pool(), function (x) { return x.id; }) });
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
    if (a === "pass-ok" && game.phase === "pass") { game.phase = "clue"; err = ""; render(); }
    else if (a === "clue-ok") submitClue(false);
    else if (a === "clue-skip") { var ci = document.getElementById("clue"); if (ci) ci.value = ""; submitClue(true); }
    else if (a === "gpass") { game.phase = "guess"; render(); }
    else if (a === "guess-ok") {
      var g = (document.getElementById("guess") || {}).value || "";
      if (!g.trim()) { err = "اكتب تخمينك أو مرّروا الكلمة"; render(); return; }
      err = ""; settle(guessCorrect(g, game.word.w), g.trim());
    }
    else if (a === "guess-skip") settle(false, "");
    else if (a === "override") {
      game.correct++; game.lastOk = true;
      game.players[game.guesser].points += 2; game.players[game.guesser].guessed = (game.players[game.guesser].guessed || 0) + 1;
      game.clues.forEach(function (c) { if (!c.dead) { game.players[c.player].points += 1; game.players[c.player].survived = (game.players[c.player].survived || 0) + 1; } });
      NG.SFX.good(); render();
    }
    else if (a === "next") {
      if (game.round >= settings.words) endGame();
      else { game.round++; newWord(); }
    }
  });
  /* زر تمرير المخمّن يستخدم نفس data-a="pass-ok" — نفرّق بالمرحلة */
  app.addEventListener("click", function (e) {
    var b = e.target.closest('[data-a="pass-ok"]');
    if (b && game && game.phase === "gpass") { game.phase = "guess"; err = ""; render(); }
  }, true);
  app.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    if (e.target.id === "clue") { e.preventDefault(); var b = app.querySelector('[data-a="clue-ok"]'); if (b) b.click(); }
    if (e.target.id === "guess") { e.preventDefault(); var b2 = app.querySelector('[data-a="guess-ok"]'); if (b2) b2.click(); }
  });
  renderHome();
  window.__hint1 = { cancelDupes: cancelDupes, clueError: clueError, guessCorrect: guessCorrect, game: function () { return game; } };
})();
