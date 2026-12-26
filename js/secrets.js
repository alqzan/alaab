/* «غرفة الأسرار» — تعاونية ألغاز بمعلومات موزعة: قفل من ترتيب رموز،
   وكل لاعب يعرف سرًا واحدًا أو أكثر عنه (يمر الجهاز سرًا)، ولا ينفتح
   إلا إذا تكلمتم وجمعتم الأسرار. الأسرار مولّدة ومفحوصة آليًا: مجموعها
   يحدد الترتيب وحده تحديدًا وحيدًا (لا تخمين أعمى ولا حل ثانٍ).
   ثلاث محاولات لكل قفل، وثلاثة أقفال للخروج من الغرفة. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var ROOMS = window.SECRETS_ROOMS || [];
  var SKEY = "gs_settings_v1";
  var settings = Object.assign({ level: 4, timer: 600, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(4, DV.DEFAULTS);
  var game = null, stopTimer = null;
  /* استئناف بعد تحديث/انقطاع (مراجعة 2.10 D6): لقطة كاملة بلا دوال
     (الأسرار تُجرَّد من test)، والرجوع دائمًا لشاشة تمرير لا لكشف سر. */
  var STATE_KEY = "gs_state_v1";
  function validSaved(x) {
    return Array.isArray(x.players) && x.players.length >= 2 && x.players.length <= 8 &&
      x.players.every(function (n) { return typeof n === "string" && n; }) &&
      x.room && Array.isArray(x.room.syms) && x.room.syms.length >= 4 &&
      Array.isArray(x.code) && x.code.length >= 4 &&
      Array.isArray(x.cluesOf) && x.cluesOf.length === x.players.length &&
      ["intro", "pass", "enter", "lock-open"].indexOf(x.phase) >= 0 &&
      x.lock >= 1 && x.lock <= 3 && x.attempts >= 0 && x.attempts <= 3;
  }
  var saved = NG.loadState(STATE_KEY, validSaved);
  function persist() {
    if (!game || game.phase === "won" || game.phase === "lost") return;
    NG.saveState(STATE_KEY, {
      players: game.players, room: game.room, lock: game.lock, locks: game.locks,
      score: game.score, wrong: game.wrong, hints: game.hints, opened: game.opened,
      deadlineAt: game.deadlineAt, code: game.code, attempts: game.attempts,
      guess: game.guess, feedback: game.feedback, hinted: game.hinted,
      cluesOf: game.cluesOf.map(function (list) {
        return list.map(function (c) { return { t: c.t, a: c.a, b: c.b, c: c.c, p: c.p }; });
      }),
      at: game.at, recheck: !!game.recheck,
      phase: game.phase === "clue" ? "pass" : game.phase
    });
    saved = NG.loadState(STATE_KEY, validSaved);
  }

  /* — منطق اللغز النقي (مصدّر للاختبار) —
     الرموز مرقمة 0..n-1، والقفل ترتيب k منها. السر دالة على الترتيب. */
  function allCodes(n, k) {
    var out = [], used = {}, cur = [];
    (function rec() {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (var i = 0; i < n; i++) if (!used[i]) {
        used[i] = 1; cur.push(i); rec(); cur.pop(); used[i] = 0;
      }
    })();
    return out;
  }
  function cluePool(code, n) {
    var pos = {}; code.forEach(function (s, i) { pos[s] = i; });
    var pool = [];
    code.forEach(function (a) {
      pool.push({ t: "in", a: a, test: function (c) { return c.indexOf(a) >= 0; } });
      code.forEach(function (b) {
        if (a === b) return;
        if (pos[a] < pos[b]) pool.push({ t: "before", a: a, b: b,
          test: function (c) { return c.indexOf(a) >= 0 && c.indexOf(b) >= 0 && c.indexOf(a) < c.indexOf(b); } });
        if (pos[b] === pos[a] + 1) pool.push({ t: "adj", a: a, b: b,
          test: function (c) { return c.indexOf(a) >= 0 && c[c.indexOf(a) + 1] === b; } });
      });
      for (var p = 0; p < code.length; p++) if (p !== pos[a])
        (function (p) { pool.push({ t: "notpos", a: a, p: p,
          test: function (c) { return c[p] !== a; } }); })(p);
    });
    for (var s = 0; s < n; s++) if (!(s in pos))
      (function (s) { pool.push({ t: "out", a: s,
        test: function (c) { return c.indexOf(s) < 0; } }); })(s);
    /* «بين»: أ بين ب وج (أي ترتيب للطرفين) */
    code.forEach(function (a) {
      var others = code.filter(function (x) { return x !== a; });
      for (var i = 0; i < others.length; i++) for (var j = i + 1; j < others.length; j++) {
        var b = others[i], c2 = others[j];
        if ((pos[b] < pos[a] && pos[a] < pos[c2]) || (pos[c2] < pos[a] && pos[a] < pos[b]))
          (function (b, c2) { pool.push({ t: "between", a: a, b: b, c: c2,
            test: function (c) {
              var pa = c.indexOf(a), pb = c.indexOf(b), pc = c.indexOf(c2);
              return pa >= 0 && pb >= 0 && pc >= 0 &&
                ((pb < pa && pa < pc) || (pc < pa && pa < pb));
            } }); })(b, c2);
      }
    });
    return pool;
  }
  /* اختيار جشع: كل مرة السر الذي يقلّص المرشحين أكثر، حتى يبقى حل وحيد.
     ثم أسرار إضافية صحيحة حتى يكفي العدد للاعبين (كل واحد سر على الأقل). */
  function makePuzzle(n, k, minClues, rnd) {
    rnd = rnd || Math.random;
    var syms = []; for (var i = 0; i < n; i++) syms.push(i);
    var code = NG.shuf(syms.slice()).slice(0, k);
    var cands = allCodes(n, k);
    var pool = NG.shuf(cluePool(code, n));
    var chosen = [], usedKey = {};
    function key(c) { return [c.t, c.a, c.b, c.c, c.p].join(":"); }
    while (cands.length > 1 && pool.length) {
      var best = null, bestLeft = Infinity;
      pool.forEach(function (c) {
        if (usedKey[key(c)]) return;
        var left = cands.filter(c.test).length;
        if (left < bestLeft) { bestLeft = left; best = c; }
      });
      if (!best || bestLeft >= cands.length) break;
      chosen.push(best); usedKey[key(best)] = 1;
      cands = cands.filter(best.test);
    }
    var guard = 0;
    while (chosen.length < Math.max(minClues || 0, 3) && guard++ < 200) {
      var c = pool[Math.floor(rnd() * pool.length)];
      if (c && !usedKey[key(c)]) { chosen.push(c); usedKey[key(c)] = 1; }
    }
    return { code: code, clues: chosen, solutions: cands.length };
  }
  function clueText(c, syms) {
    var nm = function (i) { return syms[i][0] + " " + syms[i][1]; };
    if (c.t === "in") return nm(c.a) + " موجود في القفل.";
    if (c.t === "out") return nm(c.a) + " مو موجود في القفل أبدًا.";
    if (c.t === "before") return nm(c.a) + " يجي قبل " + nm(c.b) + ".";
    if (c.t === "adj") return nm(c.b) + " يجي مباشرة بعد " + nm(c.a) + "، بدون فاصل.";
    if (c.t === "between") return nm(c.a) + " محصور بين " + nm(c.b) + " و" + nm(c.c) + ".";
    if (c.t === "notpos") return nm(c.a) + " مو في الخانة " + NG.arNum(c.p + 1) + ".";
    return "";
  }
  window.SECRETS_LOGIC = { makePuzzle: makePuzzle, clueText: clueText, allCodes: allCodes };

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function renderHome() {
    game = null;
    app.innerHTML = DV.homeHTML({
      icon: "🗝️", titleHTML: 'غرفة <span class="acc">الأسرار</span>',
      sub: "🤝 تعاونية: قفل من رموز مرتبة، وكل واحد منكم يعرف سرًا عنه وحده. ما ينفتح إلا إذا تكلمتم وجمعتم الأسرار — ثلاثة أقفال وتطلعون!",
      min: 2, max: 8, names: names,
      resumeHTML: saved ? NG.resumeHTML("قفل " + NG.arNum(saved.lock) + "/" + NG.arNum(saved.locks || 3) +
        " · " + saved.players.join("، ")) : "",
      fieldsHTML:
        NG.chipsHTML("طول القفل", "level", [[4, "٤ رموز"], [5, "٥ رموز (أصعب)"]], settings.level) +
        NG.chipsHTML("وقت الغرفة", "timer", [[0, "بدون وقت"], [600, "١٠ دقائق"], [360, "٦ دقائق"]], settings.timer) +
        NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound),
      foot: "تعاونية · جهاز واحد يتنقّل سرًا · " + NG.arNum(ROOMS.length) + " غرفة وأقفال تتولد كل مرة"
    });
  }
  function renderHow() {
    app.innerHTML = DV.howHTML([
      "غرفة فيها <b>ثلاثة أقفال</b>، وكل قفل ترتيب سري من الرموز (٤ أو ٥).",
      "يمر الجهاز على كل لاعب سرًا: كل واحد يقرأ <b>سرًا واحدًا على الأقل</b> عن القفل (قبل/بعد/موجود/مو موجود…).",
      "بعد ما الكل يقرأ سره: <b>تكلموا بصوت عالٍ</b> واجمعوا الأسرار ورتّبوا الرموز معًا على الشاشة.",
      "لكم <b>ثلاث محاولات</b> لكل قفل، وكل محاولة غلط تقول لكم كم رمز في مكانه الصح.",
      "تقدرون تطلبون <b>تلميحًا</b> يكشف خانة واحدة — بس ينقص نقاطكم. وتقدرون ترجعون تشوفون سر أي لاعب بتمرير الجهاز له.",
      "افتحوا الأقفال الثلاثة قبل ما تخلص المحاولات (والوقت إن فعّلتوه) وتطلعون من الغرفة!"
    ]);
  }
  function startGame(keepRoom) {
    var room = keepRoom || NG.shuf(ROOMS.slice())[0];
    game = { players: names.slice(), room: room, lock: 1, locks: 3,
      score: 1000, wrong: 0, hints: 0, opened: 0,
      deadlineAt: settings.timer ? Date.now() + settings.timer * 1000 : 0,
      phase: "intro" };
    newLock();
    game.phase = "intro"; /* newLock يجهّز القفل الأول ويضع pass؛ البداية من قصة الغرفة */
    render();
  }
  function newLock() {
    var p = makePuzzle(game.room.syms.length, +settings.level, game.players.length);
    game.code = p.code; game.attempts = 3; game.guess = []; game.feedback = "";
    game.hinted = {};
    game.cluesOf = game.players.map(function () { return []; });
    NG.shuf(p.clues.slice()).forEach(function (c, i) {
      game.cluesOf[i % game.players.length].push(c);
    });
    game.at = 0; game.phase = "pass";
  }
  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">' + game.room.icon + " " +
      NG.esc(game.room.name) + '</span><span class="ng-score-pill">قفل <b>' +
      NG.arNum(game.lock) + "/" + NG.arNum(game.locks) + '</b></span>' +
      '<span class="ng-score-pill">محاولات <b>' + NG.arNum(game.attempts) + '</b></span>' +
      '<span class="ng-score-pill">نقاط <b>' + NG.arNum(Math.max(0, game.score)) + "</b></span>" +
      (game.deadlineAt ? DV.timerHTML() : "") + "</div>" +
      '<div class="dv-lockrow" aria-label="الأقفال">' +
      [1, 2, 3].map(function (i) {
        return "<span>" + (i < game.lock || game.phase === "won" ? "🔓" : i === game.lock ? "🔐" : "🔒") + "</span>";
      }).join("") + "</div>";
  }
  function render() {
    if (stopTimer) { stopTimer(); stopTimer = null; }
    if (!game) return renderHome();
    persist();
    var h = '<div class="ng-wrap"><section class="ng-screen">' + scorebar();
    if (game.phase === "intro") {
      h += '<div class="ng-hero-ic" aria-hidden="true">' + game.room.icon + "</div>" +
        '<h1 class="ng-title">' + NG.esc(game.room.name) + "</h1>" +
        '<p class="ng-sub">' + NG.esc(game.room.story) + "</p>" +
        '<button type="button" class="ng-btn big" data-a="begin" data-remote-first data-nav-first>🗝️ وزّعوا الأسرار</button>';
    } else if (game.phase === "pass") {
      h = '<div class="ng-wrap">' +
        NG.passHTML("🤫", game.players[game.at],
          "سرك عن القفل " + NG.arNum(game.lock) + " — اقرأه لحالك واحفظه", "أنا " + game.players[game.at] + " — شوف سرك") +
        "</div>";
      app.innerHTML = h; NG.focusFirst(app); return;
    } else if (game.phase === "clue") {
      h += '<div class="dv-clue"><p class="who">🤫 سر ' + NG.esc(game.players[game.at]) + " — لا تورّيه أحد</p>" +
        game.cluesOf[game.at].map(function (c) {
          return '<p class="big">' + NG.esc(clueText(c, game.room.syms)) + "</p>";
        }).join("") +
        '<p class="ng-hint">احفظه، وبعدين قوله للمجلس بصوتك — الشاشة ما بتجمع الأسرار عنكم!</p></div>' +
        '<button type="button" class="ng-btn big" data-a="clue-ok" data-remote-first data-nav-first>حفظته — مرّروا الجهاز</button>';
    } else if (game.phase === "enter") {
      h += '<p class="ng-sub">🗣️ تكلموا واجمعوا أسراركم، ثم رتّبوا رموز القفل بالترتيب:</p>' +
        (game.feedback ? '<p class="ng-verdict" role="status" style="font-size:clamp(20px,3vh,28px)">' + NG.esc(game.feedback) + "</p>" : "") +
        '<div class="dv-slots" role="group" aria-label="ترتيب القفل">' +
        game.code.map(function (_, i) {
          var g = game.guess[i];
          return '<div class="dv-slot' + (g != null ? " filled" : "") + '"><span class="pos">خانة ' +
            NG.arNum(i + 1) + "</span>" + (g != null
              ? '<span class="ic">' + game.room.syms[g][0] + "</span><span>" + NG.esc(game.room.syms[g][1]) + "</span>"
              : '<span class="ic">؟</span>') + "</div>";
        }).join("") + "</div>" +
        '<div class="dv-symbols" role="group" aria-label="رموز الغرفة">' +
        game.room.syms.map(function (s, i) {
          var used = game.guess.indexOf(i) >= 0;
          return '<button type="button" class="dv-sym' + (used ? " used" : "") + '" data-a="sym" data-v="' + i +
            '" aria-pressed="' + used + '" aria-label="' + NG.esc(s[1]) + '"><span class="ic">' + s[0] +
            "</span><span>" + NG.esc(s[1]) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="try" ' +
        (game.guess.length === game.code.length ? "" : "disabled") + ">🔓 جرّبوا القفل</button>" +
        '<button type="button" class="ng-btn ghost" data-a="undo">↩️ امسح آخر رمز</button>' +
        '<button type="button" class="ng-btn ghost" data-a="hint">💡 تلميح (−١٠٠)</button></div>' +
        '<div class="ng-row"><span class="ng-hint">نسيت سرك؟</span>' +
        game.players.map(function (p, i) {
          return '<button type="button" class="ng-btn ghost small" data-a="recheck" data-v="' + i + '">🤫 ' + NG.esc(p) + "</button>";
        }).join("") + "</div>";
    } else if (game.phase === "lock-open") {
      h += '<div class="ng-hero-ic" aria-hidden="true">🔓</div>' +
        '<p class="ng-verdict">انفتح القفل ' + NG.arNum(game.lock) + "!</p>" +
        '<p class="ng-sub">الترتيب كان: ' + game.code.map(function (i) {
          return game.room.syms[i][0] + " " + NG.esc(game.room.syms[i][1]);
        }).join(" ← ") + "</p>" +
        '<button type="button" class="ng-btn big" data-a="next-lock" data-remote-first data-nav-first>' +
        (game.lock >= game.locks ? "🚪 اطلعوا من الغرفة" : "🔐 القفل اللي بعده") + "</button>";
    }
    h += "</section></div>";
    app.innerHTML = h;
    NG.focusFirst(app);
    if (game.deadlineAt && game.phase !== "won" && game.phase !== "lost")
      stopTimer = DV.countdown(game.deadlineAt, function () { endGame(false, "خلص الوقت وأنتم داخل الغرفة!"); });
  }
  function endGame(won, why) {
    if (!game || game.phase === "won" || game.phase === "lost") return;
    game.phase = won ? "won" : "lost";
    NG.clearState(STATE_KEY); saved = null;
    NG.finish("gs"); /* انتهاء فعلي للمنظّم ولو تعاونية بلا شرف */
    if (stopTimer) { stopTimer(); stopTimer = null; }
    if (won) NG.SFX.fanfare(); else NG.SFX.bad();
    var stars = won ? (game.score >= 850 ? "⭐⭐⭐" : game.score >= 650 ? "⭐⭐" : "⭐") : "";
    app.innerHTML = DV.endHTML(
      won ? "🎉 طلعتم من " + NG.esc(game.room.name) + "! " + stars
          : "🔒 ما طلعتم من " + NG.esc(game.room.name),
      '<div class="ng-card"><p class="ng-sub" style="color:#17323a">' +
      (won ? "فتحتم الأقفال الثلاثة بأسراركم مجتمعة — هذا شغل مجلس يعرف يتكلم!"
           : NG.esc(why || "خلصت المحاولات.") + " القفل الأخير كان: " +
             game.code.map(function (i) { return game.room.syms[i][0] + " " + NG.esc(game.room.syms[i][1]); }).join(" ← ")) +
      '</p><ul class="dv-result-list">' +
      '<li><span>أقفال انفتحت</span><b>' + NG.arNum(game.opened) + "/" + NG.arNum(game.locks) + "</b></li>" +
      '<li><span>محاولات غلط</span><b>' + NG.arNum(game.wrong) + "</b></li>" +
      '<li><span>تلميحات</span><b>' + NG.arNum(game.hints) + "</b></li>" +
      '<li><span>النقاط</span><b>' + NG.arNum(Math.max(0, game.score)) + "</b></li></ul></div>",
      "🔁 غرفة جديدة");
    NG.focusFirst(app);
  }
  function tryLock() {
    var exact = game.guess.filter(function (g, i) { return g === game.code[i]; }).length;
    if (exact === game.code.length) {
      game.opened++; NG.SFX.good(); game.phase = "lock-open"; render(); return;
    }
    game.attempts--; game.wrong++; game.score -= 50; NG.SFX.bad();
    if (game.attempts <= 0) { endGame(false, "خلصت محاولات القفل " + NG.arNum(game.lock) + "."); return; }
    game.feedback = "❌ ما انفتح — " + NG.arNum(exact) + " من " + NG.arNum(game.code.length) +
      " رموز في مكانها الصح. باقي " + NG.arNum(game.attempts) + " محاولات.";
    game.guess = []; render();
  }
  DV.bind(app, ["start", "how", "home", "begin", "pass-ok", "clue-ok", "try", "next-lock", "again", "recheck", "resume", "discard"],
    function (a, v, el) {
      if (a === "chip") {
        var k = el.getAttribute("data-k");
        settings[k] = isNaN(+v) ? v : +v; saveSettings();
        NG.setSound(settings.sound); renderHome();
      } else if (a === "name-add" || a === "name-del") {
        names = NG.namesAction(a, v, names, app, DV.DEFAULTS); renderHome();
      } else if (a === "how") renderHow();
      else if (a === "home") renderHome();
      else if (a === "start") {
        var ns = DV.readValidNames(app, 2); if (!ns) return;
        names = ns; NG.SFX.tap(); startGame();
      } else if (a === "again") startGame();
      else if (a === "resume" && saved) {
        game = Object.assign({ locks: 3, score: 1000, wrong: 0, hints: 0, opened: 0,
          deadlineAt: 0, guess: [], feedback: "", hinted: {}, at: 0 }, saved);
        names = game.players.slice(); render();
      } else if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); }
      else if (a === "begin") { game.phase = "pass"; render(); }
      else if (a === "pass-ok") { game.phase = "clue"; render(); }
      else if (a === "clue-ok") {
        if (game.recheck) { game.recheck = false; game.phase = "enter"; }
        else if (game.at < game.players.length - 1) { game.at++; game.phase = "pass"; }
        else game.phase = "enter";
        render();
      } else if (a === "recheck") { game.at = +v; game.recheck = true; game.phase = "pass"; render(); }
      else if (a === "sym") {
        var i = +v, at = game.guess.indexOf(i);
        if (at >= 0) game.guess.splice(at, 1);
        else if (game.guess.length < game.code.length) { game.guess.push(i); NG.SFX.tap(); }
        render();
      } else if (a === "undo") { game.guess.pop(); render(); }
      else if (a === "hint") {
        var free = game.code.map(function (_, i) { return i; })
          .filter(function (i) { return !game.hinted[i]; });
        if (!free.length) return;
        var p = free[Math.floor(Math.random() * free.length)];
        game.hinted[p] = 1; game.hints++; game.score -= 100;
        game.feedback = "💡 الخانة " + NG.arNum(p + 1) + " هي " +
          game.room.syms[game.code[p]][0] + " " + game.room.syms[game.code[p]][1] + ".";
        NG.SFX.tap(); render();
      } else if (a === "try") tryLock();
      else if (a === "next-lock") {
        if (game.lock >= game.locks) { endGame(true); return; }
        game.lock++; newLock(); render();
      }
    });
  renderHome();
})();
