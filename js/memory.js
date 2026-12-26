/* «ذاكرة المجلس» — استرجاع تسلسلي: سلسلة أشياء تظهر واحدًا واحدًا ثم
   تختفي، وصاحب الدور يعيدها بنفس الترتيب من ذاكرته بلمس البلاطات.
   كل محاولة تطول السلسلة، والمحاولة الأخيرة «مقلوبة»: أعدها بالعكس.
   غلطة واحدة تنهي المحاولة وتحتفظ بنقاط ما أصبت قبلها. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var TILES = window.MEMORY_TILES || [];
  var SKEY = "mm_settings_v1";
  var settings = Object.assign({ tries: 3, level: 0, timer: 45, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(4, DV.DEFAULTS);
  var game = null, stopTimer = null, flashTimers = [];
  /* استئناف (D6): النقاط والدور محفوظة؛ منتصف العرض/الاسترجاع يرجع
     لشاشة «ورّني السلسلة» بنفس السلسلة فلا ضياع ولا كشف جزئي. */
  var STATE_KEY = "mm_state_v1";
  function validSaved(x) {
    return Array.isArray(x.players) && x.players.length >= 2 && x.players.length <= 8 &&
      x.players.every(function (pl) { return pl && typeof pl.name === "string" && pl.name &&
        typeof pl.score === "number"; }) &&
      typeof x.turn === "number" && x.turn >= 0 && x.tries >= 2 && x.tries <= 4 &&
      Array.isArray(x.seq) && x.seq.length >= 3 &&
      x.seq.every(function (i) { return TILES[i]; }) &&
      ["ready", "result"].indexOf(x.phase) >= 0 && typeof x.uid === "string" &&
      (x.phase !== "result" || (x.lastResult && typeof x.lastResult.gained === "number"));
  }
  var saved = NG.loadState(STATE_KEY, validSaved);
  function persist() {
    if (!game) return;
    NG.saveState(STATE_KEY, {
      players: game.players, tries: game.tries, turn: game.turn, uid: game.uid,
      seq: game.seq, reversed: !!game.reversed, target: game.target,
      choices: game.choices, pIdx: game.pIdx, attempt: game.attempt,
      lastResult: game.lastResult || null,
      phase: game.phase === "result" ? "result" : "ready"
    });
    saved = NG.loadState(STATE_KEY, validSaved);
  }

  /* طول السلسلة حسب رقم المحاولة والمستوى (نقي، مصدّر للاختبار) */
  function seqLength(attempt, level) {
    return Math.max(3, 3 + attempt * 2 + (+level || 0));
  }
  function scoreAttempt(correctPrefix, length) {
    return correctPrefix + (correctPrefix === length ? 2 : 0);
  }
  window.MEMORY_LOGIC = { seqLength: seqLength, scoreAttempt: scoreAttempt };

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function renderHome() {
    game = null;
    app.innerHTML = DV.homeHTML({
      icon: "🧠", titleHTML: 'ذاكرة <span class="acc">المجلس</span>',
      sub: "👀 سلسلة أشياء تظهر ثم تختفي: أعدها بنفس الترتيب من ذاكرتك. كل محاولة تطول… والأخيرة مقلوبة!",
      min: 2, max: 8, names: names,
      resumeHTML: saved ? NG.resumeHTML(saved.players.map(function (pl) {
        return pl.name + " " + NG.arNum(pl.score); }).join(" · ")) : "",
      fieldsHTML:
        NG.chipsHTML("محاولات لكل لاعب", "tries", [[2, "محاولتان"], [3, "٣ محاولات"], [4, "٤ محاولات"]], settings.tries) +
        NG.chipsHTML("الصعوبة", "level", [[-1, "أسهل"], [0, "عادي"], [2, "ذاكرة حديدية"]], settings.level) +
        NG.chipsHTML("وقت الاسترجاع", "timer", [[0, "بدون وقت"], [45, "٤٥ ثانية"], [25, "٢٥ ثانية"]], settings.timer) +
        NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound),
      foot: "ذاكرة وتركيز · جهاز واحد بالتناوب · " + NG.arNum(TILES.length) + " بلاطة وسلاسل تتولد كل مرة"
    });
  }
  function renderHow() {
    app.innerHTML = DV.howHTML([
      "صاحب الدور يشوف <b>سلسلة أشياء</b> تظهر واحدًا واحدًا على الشاشة ثم تختفي.",
      "بعدها يلمس البلاطات <b>بنفس الترتيب</b> من ذاكرته. كل شي صح = نقطة، والسلسلة الكاملة عليها <b>نقطتان إضافيتان</b>.",
      "<b>غلطة واحدة</b> تنهي المحاولة — بس تحتفظ بنقاط ما أصبت قبل الغلطة.",
      "كل محاولة جديدة <b>تطول السلسلة</b>، والمحاولة الأخيرة <b>مقلوبة</b>: أعدها من الأخير للأول!",
      "الكل ياخذ نفس عدد المحاولات، والأعلى نقاطًا يفوز."
    ]);
  }
  function startGame() {
    game = { players: names.map(function (n) {
        return { name: n, score: 0, perfect: 0, best: 0 };
      }),
      tries: +settings.tries, turn: 0, uid: NG.uid("mm") };
    nextTurn();
  }
  function totalTurns() { return game.players.length * game.tries; }
  function nextTurn() {
    if (game.turn >= totalTurns()) return endGame();
    var pIdx = game.turn % game.players.length;
    var attempt = Math.floor(game.turn / game.players.length) + 1;
    var len = seqLength(attempt, settings.level);
    var pool = NG.shuf(TILES.map(function (_, i) { return i; }));
    game.seq = pool.slice(0, len);
    game.reversed = attempt === game.tries && game.tries > 1;
    game.target = game.reversed ? game.seq.slice().reverse() : game.seq.slice();
    var distract = pool.slice(len, len + Math.max(0, 12 - len));
    game.choices = NG.shuf(game.seq.concat(distract));
    game.pIdx = pIdx; game.attempt = attempt; game.picked = [];
    game.phase = "ready"; game.deadlineAt = 0;
    render();
  }
  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">محاولة <b>' +
      NG.arNum(game.attempt) + "/" + NG.arNum(game.tries) + "</b></span>" +
      game.players.map(function (p, i) {
        return '<span class="ng-score-pill' + (i === game.pIdx ? " turn" : "") + '">' +
          NG.esc(p.name) + " <b>" + NG.arNum(p.score) + "</b></span>";
      }).join("") +
      (game.phase === "recall" && game.deadlineAt ? DV.timerHTML() : "") + "</div>";
  }
  function clearFlash() { flashTimers.forEach(clearTimeout); flashTimers = []; }
  function render() {
    if (stopTimer) { stopTimer(); stopTimer = null; }
    clearFlash();
    if (!game) return renderHome();
    persist();
    var p = game.players[game.pIdx];
    var h = '<div class="ng-wrap"><section class="ng-screen">' + scorebar();
    if (game.phase === "ready") {
      h += '<div class="ng-hero-ic" aria-hidden="true">🧠</div>' +
        '<p class="ng-verdict" style="font-size:clamp(28px,5vh,44px)">دور ' + NG.esc(p.name) + "</p>" +
        '<p class="ng-sub">سلسلة من ' + NG.arNum(game.seq.length) + " أشياء بتظهر واحدًا واحدًا." +
        (game.reversed ? ' <b>المحاولة المقلوبة:</b> أعدها من الأخير للأول!' : "") +
        " ركّز… والباقون سكوت!</p>" +
        '<button type="button" class="ng-btn big" data-a="show" data-remote-first data-nav-first>👀 ورّني السلسلة</button>';
    } else if (game.phase === "show") {
      h += '<p class="ng-kicker">احفظ الترتيب…</p><div id="flash" aria-live="polite"></div>' +
        '<div class="dv-progress" id="flashdots">' +
        game.seq.map(function () { return "<i></i>"; }).join("") + "</div>";
    } else if (game.phase === "recall") {
      h += '<p class="ng-sub">' + NG.esc(p.name) + "، أعد السلسلة " +
        (game.reversed ? "<b>بالعكس</b> (من الأخير للأول)" : "بنفس الترتيب") + ":</p>" +
        '<div class="dv-slots" aria-label="ما اخترته حتى الآن">' +
        game.target.map(function (_, i) {
          var g = game.picked[i];
          return '<div class="dv-slot' + (g != null ? " filled" : "") + '">' +
            (g != null ? '<span class="ic">' + TILES[g][0] + "</span><span>" + NG.esc(TILES[g][1]) + "</span>"
                       : '<span class="ic">؟</span>') + "</div>";
        }).join("") + "</div>" +
        '<div class="dv-symbols" role="group" aria-label="البلاطات">' +
        game.choices.map(function (ti) {
          var used = game.picked.indexOf(ti) >= 0;
          return '<button type="button" class="dv-sym' + (used ? " used" : "") + '" data-a="pick" data-v="' + ti +
            '" ' + (used ? "disabled" : "") + ' aria-label="' + NG.esc(TILES[ti][1]) +
            '"><span class="ic">' + TILES[ti][0] + "</span><span>" + NG.esc(TILES[ti][1]) + "</span></button>";
        }).join("") + "</div>";
    } else if (game.phase === "result") {
      var r = game.lastResult;
      h += '<div class="ng-hero-ic" aria-hidden="true">' + (r.perfect ? "🌟" : r.correct ? "👍" : "💨") + "</div>" +
        '<p class="ng-verdict" style="font-size:clamp(26px,4.5vh,42px)">' +
        (r.perfect ? "سلسلة كاملة يا " + NG.esc(p.name) + "!" :
         r.correct ? "أصبت " + NG.arNum(r.correct) + " من " + NG.arNum(game.seq.length) + " يا " + NG.esc(p.name)
                   : "راحت من أولها يا " + NG.esc(p.name) + "!") + "</p>" +
        '<p class="ng-sub">السلسلة كانت: ' + game.seq.map(function (ti) {
          return TILES[ti][0] + " " + NG.esc(TILES[ti][1]);
        }).join(" ← ") + (game.reversed ? " (والمطلوب عكسها)" : "") +
        "<br>نقاط المحاولة: <b>+" + NG.arNum(r.gained) + "</b></p>" +
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first data-nav-first>' +
        (game.turn + 1 >= totalTurns() ? "🏁 النتيجة النهائية" : "➡️ الدور اللي بعده") + "</button>";
    }
    h += "</section></div>";
    app.innerHTML = h;
    NG.focusFirst(app);
    if (game.phase === "show") {
      var box = document.getElementById("flash");
      var dots = document.querySelectorAll("#flashdots i");
      game.seq.forEach(function (ti, i) {
        flashTimers.push(setTimeout(function () {
          if (!game || game.phase !== "show") return;
          box.innerHTML = '<div class="dv-flash">' + TILES[ti][0] + '</div>' +
            '<p class="dv-flash-name">' + NG.esc(TILES[ti][1]) + "</p>";
          dots.forEach(function (d, j) { d.className = j < i ? "done" : j === i ? "on" : ""; });
          NG.SFX.tap();
        }, 500 + i * 1100));
      });
      flashTimers.push(setTimeout(function () {
        if (!game || game.phase !== "show") return;
        game.phase = "recall";
        if (settings.timer) game.deadlineAt = Date.now() + settings.timer * 1000;
        render();
      }, 500 + game.seq.length * 1100 + 400));
    }
    if (game.phase === "recall" && game.deadlineAt)
      stopTimer = DV.countdown(game.deadlineAt, function () { finishAttempt(false); });
  }
  function finishAttempt(perfect) {
    var p = game.players[game.pIdx];
    var correct = 0;
    while (correct < game.picked.length && game.picked[correct] === game.target[correct]) correct++;
    if (perfect) correct = game.seq.length;
    var gained = scoreAttempt(correct, game.seq.length);
    p.score += gained;
    if (perfect) p.perfect++;
    p.best = Math.max(p.best, correct);
    game.lastResult = { correct: correct, perfect: perfect, gained: gained };
    game.phase = "result";
    if (perfect) NG.SFX.fanfare(); else if (correct) NG.SFX.good(); else NG.SFX.bad();
    render();
  }
  function endGame() {
    NG.clearState(STATE_KEY); saved = null;
    var rows = game.players.map(function (p) { return { name: p.name, score: p.score }; });
    var info = NG.tieInfo(rows);
    var awards = [];
    var best = NG.topAward(game.players, function (p) { return p.name; },
      function (p) { return p.best; }, 2);
    if (best) awards.push({ icon: "🧠", label: "أطول سلسلة", who: best.who, value: NG.arNum(best.v) + " أشياء" });
    var honor = NG.record("mm", game.uid, rows, { awards: awards });
    var verdict = info.allZero ? "🤝 ذاكرة المجلس كلها راحت اليوم!"
      : info.tied ? "🤝 تعادل بين " + info.leaders.map(function (r) { return NG.esc(r.name); }).join(" و ") + "!"
      : "🏆 " + NG.esc(info.leaders[0].name) + " ذاكرته حديدية!";
    var tie = info.tied && !info.allZero
      ? NG.tiePanelHTML(info.leaders.map(function (r) { return r.name; }),
          { stat: "السلاسل الكاملة ثم الأطول" }) : "";
    app.innerHTML = DV.endHTML(verdict, NG.standingsHTML(rows, "نقطة") + tie +
      '<p class="ng-sub" id="tie-note"></p>' + honor, "🔁 لعبة جديدة");
    NG.focusFirst(app);
  }
  DV.bind(app, ["start", "how", "home", "show", "next", "again", "pick", "resume", "discard"],
    function (a, v, el) {
      if (a === "chip") {
        settings[el.getAttribute("data-k")] = isNaN(+v) ? v : +v;
        saveSettings(); NG.setSound(settings.sound); renderHome();
      } else if (a === "name-add" || a === "name-del") {
        names = NG.namesAction(a, v, names, app, DV.DEFAULTS); renderHome();
      } else if (a === "how") renderHow();
      else if (a === "home") renderHome();
      else if (a === "start") {
        var ns = DV.readValidNames(app, 2); if (!ns) return;
        names = ns; NG.SFX.tap(); startGame();
      } else if (a === "again") startGame();
      else if (a === "resume" && saved) {
        game = Object.assign({ picked: [], deadlineAt: 0 }, saved);
        names = game.players.map(function (pl) { return pl.name; });
        render();
      } else if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); }
      else if (a === "show") { game.phase = "show"; render(); }
      else if (a === "pick") {
        var ti = +v;
        game.picked.push(ti);
        if (ti !== game.target[game.picked.length - 1]) { finishAttempt(false); return; }
        NG.SFX.tap();
        if (game.picked.length === game.target.length) { finishAttempt(true); return; }
        render();
      } else if (a === "next") { game.turn++; nextTurn(); }
      else if (a === "tie-stat") {
        var d = NG.decideTie(game.players, function (p) { return p.name; }, [
          { label: "سلاسل كاملة أكثر", get: function (p) { return p.perfect; } },
          { label: "أطول سلسلة", get: function (p) { return p.best; } }
        ]);
        var note = document.getElementById("tie-note");
        if (note) note.textContent = d.note;
        var card = el.closest(".ng-card"); if (card) card.remove();
      } else if (a === "tie-share") {
        var c2 = el.closest(".ng-card"); if (c2) c2.remove();
      }
    });
  renderHome();
})();
