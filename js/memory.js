/* «ذاكرة المجلس» — استرجاع تسلسلي: سلسلة أشياء تظهر واحدًا واحدًا ثم
   تختفي، وصاحب الدور يعيدها بنفس الترتيب من ذاكرته بلمس البلاطات.
   كل محاولة تطول السلسلة، والمحاولة الأخيرة «مقلوبة»: أعدها بالعكس.
   غلطة واحدة تنهي المحاولة وتحتفظ بنقاط ما أصبت قبلها. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var TILES = window.MEMORY_TILES || [];
  var SKEY = "mm_settings_v1";
  var settings = Object.assign({ tries: 3, level: 0, timer: 45, sound: 1, mode: "mix", shapes: 1 }, NG.Store.get(SKEY, {}));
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
      mode: game.mode, sceneName: game.sceneName || "", viewTiles: game.viewTiles || null,
      options: game.options || null, answerCell: game.answerCell,
      askIdx: game.askIdx, changedCell: game.changedCell,
      replacement: game.replacement || null, missingPos: game.missingPos,
      choices: game.choices, pIdx: game.pIdx, attempt: game.attempt,
      order: game.order || null, orderAttempt: game.orderAttempt || 0,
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
  /* أنماط اللعب: نفس النمط والطول لكل اللاعبين في المحاولة نفسها (عدالة)،
     و«التنوع» يدوّر الأنماط عبر المحاولات. */
  var MODES = { seq: "السلسلة", rev: "السلسلة المقلوبة", missing: "وش ناقص؟",
    scene: "وين كانت؟", change: "وش تغيّر؟" };
  function modeFor(attempt, tries, setting) {
    if (setting && setting !== "mix")
      return setting === "seq" && attempt === tries && tries > 1 ? "rev" : setting;
    var plan = tries <= 2 ? ["seq", "rev"]
      : tries === 3 ? ["seq", "missing", "scene"]
      : ["seq", "missing", "scene", "change"];
    return plan[Math.min(attempt, plan.length) - 1];
  }
  /* عمى الألوان: لكل بلاطة شكل ونمط حدود ثابتان من اسمها، والاسم مكتوب
     دائمًا؛ فلا معلومة باللون وحده أبدًا. */
  var SHAPES = ["●", "▲", "■", "◆", "★", "✚", "⬟", "♥"];
  function tileMark(label) {
    var h = 0;
    for (var i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) >>> 0;
    return { shape: SHAPES[h % SHAPES.length], pat: h % 4 };
  }
  function scoreScenePick(cell, answer, maxPts) {
    if (cell === answer) return maxPts;
    var d = Math.abs((cell % 3) - (answer % 3)) +
      Math.abs(Math.floor(cell / 3) - Math.floor(answer / 3));
    return d === 1 ? 2 : 0;
  }
  /* ترتيب لعب عشوائي جديد كل محاولة (إصلاح 2.12/16): الترتيب الثابت
     كان يعطي المتأخرين تعلّمًا بالمشاهدة (3.7% للأول مقابل 27.9%
     للأخير عند 8 بمحاكاة +2%/مشاهدة)؛ العشوائي كل محاولة ~12.5% للكل. */
  function orderForAttempt(n, rnd) {
    rnd = rnd || Math.random;
    var a = []; for (var i = 0; i < n; i++) a.push(i);
    for (var j = a.length - 1; j > 0; j--) {
      var k = Math.floor(rnd() * (j + 1)), t = a[j]; a[j] = a[k]; a[k] = t;
    }
    return a;
  }
  window.MEMORY_LOGIC = { seqLength: seqLength, scoreAttempt: scoreAttempt,
    modeFor: modeFor, tileMark: tileMark, scoreScenePick: scoreScenePick,
    orderForAttempt: orderForAttempt, MODES: MODES };
  function tileInner(tile) {
    var mark = tileMark(tile[1]);
    return '<span class="ic">' + tile[0] + "</span><span>" + NG.esc(tile[1]) + "</span>" +
      (settings.shapes ? '<span class="dv-shape" aria-hidden="true">' + mark.shape + "</span>" : "");
  }

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function renderHome() {
    game = null;
    app.innerHTML = DV.homeHTML({
      icon: "🧠", titleHTML: 'ذاكرة <span class="acc">المجلس</span>',
      sub: "👀 ذاكرة بأنماط: سلسلة، وش ناقص؟، مشهد محلي وين كانت؟، وش تغيّر؟ — كل محاولة نمط وطول أطول!",
      min: 2, max: 8, names: names,
      resumeHTML: saved ? NG.resumeHTML(saved.players.map(function (pl) {
        return pl.name + " " + NG.arNum(pl.score); }).join(" · ")) : "",
      fieldsHTML:
        NG.chipsHTML("محاولات لكل لاعب", "tries", [[2, "محاولتان"], [3, "٣ محاولات"], [4, "٤ محاولات"]], settings.tries) +
        NG.chipsHTML("الصعوبة", "level", [[-1, "أسهل"], [0, "عادي"], [2, "ذاكرة حديدية"]], settings.level) +
        NG.chipsHTML("وقت الاسترجاع", "timer", [[0, "بدون وقت"], [45, "٤٥ ثانية"], [25, "٢٥ ثانية"]], settings.timer) +
        NG.chipsHTML("النمط", "mode", [["mix", "تنوع"], ["seq", "سلسلة"], ["missing", "وش ناقص؟"], ["scene", "مشهد"], ["change", "وش تغيّر؟"]], settings.mode) +
        NG.chipsHTML("علامات الأشكال", "shapes", [[1, "شغالة (لعمى الألوان)"], [0, "مطفية"]], settings.shapes) +
        NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound),
      foot: "ذاكرة وتركيز · جهاز واحد بالتناوب · " + NG.arNum(TILES.length) + " بلاطة و" +
        NG.arNum((window.MEMORY_SCENES || []).length) + " مشاهد محلية"
    });
  }
  function renderHow() {
    app.innerHTML = DV.howHTML([
      "صاحب الدور يشوف <b>سلسلة أشياء</b> تظهر واحدًا واحدًا على الشاشة ثم تختفي.",
      "بعدها يلمس البلاطات <b>بنفس الترتيب</b> من ذاكرته. كل شي صح = نقطة، والسلسلة الكاملة عليها <b>نقطتان إضافيتان</b>.",
      "<b>غلطة واحدة</b> تنهي المحاولة — بس تحتفظ بنقاط ما أصبت قبل الغلطة.",
      "في <b>التنوع</b> تدور الأنماط: سلسلة، <b>وش ناقص؟</b> (شيء يختفي من مجموعة)، <b>وين كانت؟</b> (مكان بلاطة في مشهد محلي)، <b>وش تغيّر؟</b> (بلاطة تبدّلت). وبمحاولتين: الثانية <b>مقلوبة</b>.",
      "كل بلاطة لها <b>اسم وشكل ونمط حدود</b>، فلا تعتمد اللعبة على اللون وحده.",
      "الكل ياخذ نفس عدد المحاولات، و<b>ترتيب اللعب عشوائي جديد كل محاولة</b> فلا يستفيد المتأخر من مشاهدة اللي قبله، والأعلى نقاطًا يفوز."
    ]);
  }
  function startGame() {
    game = { players: names.map(function (n) {
        return { name: n, score: 0, perfect: 0, best: 0 };
      }),
      tries: +settings.tries, turn: 0, uid: NG.uid("mm"),
      order: null, orderAttempt: 0 };
    nextTurn();
  }
  function totalTurns() { return game.players.length * game.tries; }
  function nextTurn() {
    if (game.turn >= totalTurns()) return endGame();
    var attempt = Math.floor(game.turn / game.players.length) + 1;
    var orderOk = Array.isArray(game.order) &&
      game.order.length === game.players.length &&
      game.order.slice().sort(function (x, y) { return x - y; })
        .every(function (v, i) { return v === i; });
    if (!orderOk || game.orderAttempt !== attempt) {
      /* استئناف قديم بلا order منتصف محاولة: ترتيب عشوائي لبقية
         المحاولة (قد يتكرر من لعب قبل الحفظ — لقطات ما قبل الإصلاح فقط) */
      game.order = orderForAttempt(game.players.length);
      game.orderAttempt = attempt;
    }
    var pIdx = game.order[game.turn % game.players.length];
    var len = seqLength(attempt, settings.level);
    game.mode = modeFor(attempt, game.tries, settings.mode);
    game.reversed = game.mode === "rev";
    game.maxPts = len + 2;
    var pool = NG.shuf(TILES.map(function (_, i) { return i; }));
    game.sceneName = ""; game.viewTiles = null; game.options = null;
    game.answerCell = null; game.askIdx = null; game.changedCell = null;
    game.replacement = null; game.missingPos = null;
    if (game.mode === "missing") {
      var setSize = Math.min(12, len + 3);
      game.seq = pool.slice(0, setSize);
      game.missingPos = Math.floor(Math.random() * setSize);
      var missingTile = TILES[game.seq[game.missingPos]];
      var distract = pool.slice(setSize, setSize + 5).map(function (i) { return TILES[i]; });
      game.options = NG.shuf([missingTile].concat(distract));
      game.target = game.seq.slice(); game.choices = [];
    } else if (game.mode === "scene" || game.mode === "change") {
      var scenes = window.MEMORY_SCENES || [];
      if (!game.sceneDeck) game.sceneDeck = NG.deck("mm_scene_used_v1", scenes,
        function (x) { return x.id; });
      var scene = game.sceneDeck.next();
      game.sceneName = scene.name;
      game.viewTiles = NG.shuf(scene.tiles.slice());
      game.seq = game.viewTiles.map(function (_, i) { return i; });
      game.target = game.seq.slice(); game.choices = [];
      if (game.mode === "scene") {
        game.askIdx = Math.floor(Math.random() * 9);
        game.answerCell = game.askIdx;
      } else {
        game.changedCell = Math.floor(Math.random() * 9);
        var labels = scene.tiles.map(function (t) { return t[1]; });
        var outside = TILES.filter(function (t) { return labels.indexOf(t[1]) < 0; });
        game.replacement = outside[Math.floor(Math.random() * outside.length)];
      }
    } else {
      game.seq = pool.slice(0, len);
      game.target = game.reversed ? game.seq.slice().reverse() : game.seq.slice();
      var distract2 = pool.slice(len, len + Math.max(0, 12 - len));
      game.choices = NG.shuf(game.seq.concat(distract2));
    }
    game.pIdx = pIdx; game.attempt = attempt; game.picked = [];
    game.phase = "ready"; game.deadlineAt = 0;
    render();
  }
  function scorebar() {
    return '<div class="ng-scorebar">' + game.players.map(function (p, i) {
        return '<span class="ng-score-pill' + (i === game.pIdx ? " turn" : "") + '">' +
          NG.esc(p.name) + " <b>" + NG.arNum(p.score) + "</b></span>";
      }).join("") + "</div>";
  }
  function hud() {
    var o = { turn: game.players[game.pIdx].name,
      roundLabel: "المحاولة", round: NG.arNum(game.attempt) + "/" + NG.arNum(game.tries) };
    if (game.phase === "ready") o.task = "استعدّوا لحفظ السلسلة";
    else if (game.phase === "show") { o.task = "احفظوا الترتيب";
      o.scoreLabel = "السلسلة"; o.score = NG.arNum(game.seq.length) + " أشياء"; }
    else if (game.phase === "recall") { o.task = game.reversed ? "أعيدوا السلسلة بالعكس" : "أعيدوا السلسلة بالترتيب";
      o.scoreLabel = "اخترتم"; o.score = NG.arNum(game.picked.length) + "/" + NG.arNum(game.target.length);
      if (game.deadlineAt) { var l = Math.max(0, Math.ceil((game.deadlineAt - Date.now()) / 1000));
        o.timeId = "timer"; o.timeVal = "⏱️ " + NG.arNum(l); o.timeUrgent = l <= 10; } }
    else if (game.phase === "result") { o.task = "نتيجة المحاولة";
      o.score = "+" + NG.arNum(game.lastResult.gained);
      o.nextA = "next"; o.nextLabel = game.turn + 1 >= totalTurns() ? "النتيجة النهائية ←" : "الدور اللي بعده ←"; }
    return NG.hud(o);
  }
  function clearFlash() { flashTimers.forEach(clearTimeout); flashTimers = []; }
  function render() {
    if (stopTimer) { stopTimer(); stopTimer = null; }
    clearFlash();
    if (!game) return renderHome();
    persist();
    var p = game.players[game.pIdx];
    var h = '<div class="ng-wrap"><section class="ng-screen">' + hud() + scorebar();
    if (game.phase === "ready") {
      h += '<div class="ng-hero-ic" aria-hidden="true">🧠</div>' +
        '<p class="ng-verdict" style="font-size:clamp(28px,5vh,44px)">دور ' + NG.esc(p.name) + "</p>" +
        '<p class="ng-sub"><b>' + NG.esc(MODES[game.mode] || "") + "</b> — " +
        (game.mode === "missing" ? "مجموعة من " + NG.arNum(game.seq.length) +
            " أشياء بتظهر معًا، ثم يختفي واحد: وش ناقص؟"
          : game.mode === "scene" ? "مشهد «" + NG.esc(game.sceneName) +
            "» بيظهر كاملًا، ثم نسألك وين كانت بلاطة منه."
          : game.mode === "change" ? "مشهد «" + NG.esc(game.sceneName) +
            "» بيظهر، ثم تتبدّل بلاطة واحدة: وش تغيّر؟"
          : "سلسلة من " + NG.arNum(game.seq.length) + " أشياء بتظهر واحدًا واحدًا." +
            (game.reversed ? " <b>مقلوبة:</b> أعدها من الأخير للأول!" : "")) +
        " ركّز… والباقون سكوت!</p>" +
        '<button type="button" class="ng-btn big" data-a="show" data-remote-first data-nav-first>👀 ورّني</button>';
    } else if (game.phase === "show") {
      if (game.mode === "missing" || game.mode === "scene" || game.mode === "change") {
        var shownTiles = game.mode === "missing"
          ? game.seq.map(function (ti) { return TILES[ti]; }) : game.viewTiles;
        h += '<p class="ng-kicker">احفظ ' +
          (game.mode === "missing" ? "المجموعة كلها" : "المشهد كله") + "…</p>" +
          '<div class="dv-scene" aria-label="ما يجب حفظه">' +
          shownTiles.map(function (t) {
            return '<div class="dv-cell">' + tileInner(t) + "</div>";
          }).join("") + "</div>";
      } else {
        h += '<p class="ng-kicker">احفظ الترتيب…</p><div id="flash" aria-live="polite"></div>' +
          '<div class="dv-progress" id="flashdots">' +
          game.seq.map(function (_, i) { return "<i>" + NG.arNum(i + 1) + "</i>"; }).join("") + "</div>";
      }
    } else if (game.phase === "recall" && game.mode === "missing") {
      var shownSet = game.seq.filter(function (_, i) { return i !== game.missingPos; });
      h += '<p class="ng-sub">' + NG.esc(p.name) + "، وش الشيء الناقص من المجموعة؟</p>" +
        '<div class="dv-scene" aria-label="المجموعة بعد الاختفاء">' +
        shownSet.map(function (ti) {
          return '<div class="dv-cell">' + tileInner(TILES[ti]) + "</div>";
        }).join("") + '<div class="dv-cell empty"><span class="ic">؟</span><span>ناقص</span></div></div>' +
        '<div class="dv-symbols" role="group" aria-label="الخيارات">' +
        game.options.map(function (t, i) {
          return '<button type="button" class="dv-sym pat' + tileMark(t[1]).pat +
            '" data-a="pick-opt" data-v="' + i + '" aria-label="' + NG.esc(t[1]) + '">' +
            tileInner(t) + "</button>";
        }).join("") + "</div>";
    } else if (game.phase === "recall" && game.mode === "scene") {
      var ask = game.viewTiles[game.askIdx];
      h += '<p class="ng-sub">' + NG.esc(p.name) + "، وين كانت " + ask[0] + " " +
        NG.esc(ask[1]) + " في مشهد «" + NG.esc(game.sceneName) + "»؟</p>" +
        '<div class="dv-scene" role="group" aria-label="خانات المشهد">' +
        game.viewTiles.map(function (_, i) {
          return '<button type="button" class="dv-cell empty" data-a="pick-cell" data-v="' + i +
            '" aria-label="خانة ' + NG.arNum(i + 1) + '"><span class="ic">؟</span><span>خانة ' +
            NG.arNum(i + 1) + "</span></button>";
        }).join("") + "</div>";
    } else if (game.phase === "recall" && game.mode === "change") {
      h += '<p class="ng-sub">' + NG.esc(p.name) + "، وش البلاطة اللي تغيّرت في مشهد «" +
        NG.esc(game.sceneName) + "»؟ المسها.</p>" +
        '<div class="dv-scene" role="group" aria-label="المشهد بعد التغيير">' +
        game.viewTiles.map(function (t, i) {
          var tile = i === game.changedCell ? game.replacement : t;
          return '<button type="button" class="dv-cell" data-a="pick-cell" data-v="' + i +
            '" aria-label="' + NG.esc(tile[1]) + '">' + tileInner(tile) + "</button>";
        }).join("") + "</div>";
    } else if (game.phase === "recall") {
      h += '<p class="ng-sub">' + NG.esc(p.name) + "، أعد السلسلة " +
        (game.reversed ? "<b>بالعكس</b> (من الأخير للأول)" : "بنفس الترتيب") + ":</p>" +
        '<div class="dv-slots" aria-label="ما اخترته حتى الآن">' +
        game.target.map(function (_, i) {
          var g = game.picked[i];
          return '<div class="dv-slot' + (g != null ? " filled" : "") + '">' +
            (g != null ? tileInner(TILES[g]) : '<span class="ic">؟</span>') + "</div>";
        }).join("") + "</div>" +
        '<div class="dv-symbols" role="group" aria-label="البلاطات">' +
        game.choices.map(function (ti) {
          var used = game.picked.indexOf(ti) >= 0;
          return '<button type="button" class="dv-sym pat' + tileMark(TILES[ti][1]).pat +
            (used ? " used" : "") + '" data-a="pick" data-v="' + ti +
            '" ' + (used ? "disabled" : "") + ' aria-label="' + NG.esc(TILES[ti][1]) +
            (used ? " (اخترتها ✓)" : "") + '">' + tileInner(TILES[ti]) +
            (used ? '<span aria-hidden="true">✓</span>' : "") + "</button>";
        }).join("") + "</div>";
    } else if (game.phase === "result") {
      var r = game.lastResult;
      h += '<div class="ng-hero-ic" aria-hidden="true">' + (r.perfect ? "🌟" : r.correct ? "👍" : "💨") + "</div>" +
        '<p class="ng-verdict" style="font-size:clamp(26px,4.5vh,42px)">' +
        (r.perfect ? (game.mode === "seq" || game.mode === "rev"
            ? "سلسلة كاملة يا " : "أصبتها يا ") + NG.esc(p.name) + "!" :
         r.gained && game.mode === "scene" ? "قريبة! خانة مجاورة يا " + NG.esc(p.name)
         : r.correct ? "أصبت " + NG.arNum(r.correct) + " من " + NG.arNum(game.seq.length) + " يا " + NG.esc(p.name)
                   : "راحت عليك يا " + NG.esc(p.name) + "!") + "</p>" +
        '<p class="ng-sub">' + (game.mode === "missing"
          ? "الناقص كان: " + TILES[game.seq[game.missingPos]][0] + " " +
            NG.esc(TILES[game.seq[game.missingPos]][1]) + "."
          : game.mode === "scene"
          ? NG.esc(game.viewTiles[game.askIdx][1]) + " كانت في خانة " +
            NG.arNum(game.answerCell + 1) + "."
          : game.mode === "change"
          ? "اللي تغيّرت: " + NG.esc(game.viewTiles[game.changedCell][1]) +
            " صارت " + NG.esc(game.replacement[1]) + "."
          : "السلسلة كانت: " + game.seq.map(function (ti) {
              return TILES[ti][0] + " " + NG.esc(TILES[ti][1]);
            }).join(" ← ") + (game.reversed ? " (والمطلوب عكسها)" : "")) +
        "<br>نقاط المحاولة: <b>+" + NG.arNum(r.gained) + "</b></p>";
    }
    h += "</section></div>";
    app.innerHTML = h;
    NG.focusFirst(app);
    if (game.phase === "show" && game.mode !== "seq" && game.mode !== "rev") {
      flashTimers.push(setTimeout(function () {
        if (!game || game.phase !== "show") return;
        game.phase = "recall";
        if (settings.timer) game.deadlineAt = Date.now() + settings.timer * 1000;
        render();
      }, 4500 + game.seq.length * 350));
    }
    if (game.phase === "show" && (game.mode === "seq" || game.mode === "rev")) {
      var box = document.getElementById("flash");
      var dots = document.querySelectorAll("#flashdots i");
      game.seq.forEach(function (ti, i) {
        flashTimers.push(setTimeout(function () {
          if (!game || game.phase !== "show") return;
          box.innerHTML = '<div class="dv-flash">' + TILES[ti][0] + '</div>' +
            '<p class="dv-flash-name">' + NG.esc(TILES[ti][1]) +
            (settings.shapes ? ' <span class="dv-shape">' + tileMark(TILES[ti][1]).shape + "</span>" : "") + "</p>";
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
  function finishMode(gained, perfect) {
    var p = game.players[game.pIdx];
    p.score += gained;
    if (perfect) p.perfect++;
    p.best = Math.max(p.best, perfect ? game.seq.length : 0);
    game.lastResult = { correct: perfect ? game.seq.length : 0,
      perfect: perfect, gained: gained };
    game.phase = "result";
    if (perfect) NG.SFX.fanfare(); else if (gained) NG.SFX.good(); else NG.SFX.bad();
    render();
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
  DV.bind(app, ["start", "how", "home", "show", "next", "again", "pick", "pick-opt", "pick-cell", "resume", "discard"],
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
        game = Object.assign({ picked: [], deadlineAt: 0, mode: 'seq' }, saved);
        names = game.players.map(function (pl) { return pl.name; });
        render();
      } else if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); }
      else if (a === "show") { game.phase = "show"; render(); }
      else if (a === "pick-opt") {
        var chosenTile = game.options[+v];
        var missingTile2 = TILES[game.seq[game.missingPos]];
        var hit = chosenTile[1] === missingTile2[1];
        finishMode(hit ? game.maxPts : 0, hit);
      } else if (a === "pick-cell") {
        var cell = +v;
        if (game.mode === "scene") {
          var pts = scoreScenePick(cell, game.answerCell, game.maxPts);
          finishMode(pts, cell === game.answerCell);
        } else {
          var hit2 = cell === game.changedCell;
          finishMode(hit2 ? game.maxPts : 0, hit2);
        }
      }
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
