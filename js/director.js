/* «المخرج» — توجيه مكاني بالكلام فقط: فريقان، وكل جولة «مخرج» من فريق
   يرى وحده مشهدًا من ٥ قطع على شبكة ٣×٣، ثم يوجّه بنّائي فريقه بالكلام
   فقط وهم يرتّبون القطع على شبكة فارغة دون رؤية الأصل. المخرج ممنوع
   يلمس الجهاز أو يورّيهم الشاشة؛ يقدر يرجع يشوف المشهد بتمرير الجهاز
   له — بس الوقت يمشي. النقاط على دقة الأماكن، والقريب ياخذ نصفها. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var SCENES = window.DIRECTOR_SCENES || [];
  var SKEY = "dr_settings_v1";
  var settings = Object.assign({ rounds: 3, timer: 120, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(6, DV.DEFAULTS);
  var game = null, stopTimer = null;
  /* استئناف (D6): المشهد الهدف في اللقطة على نفس الجهاز، والرجوع
     لشاشة تمرير المخرج لا لعرض المشهد على البنّائين. */
  var STATE_KEY = "dr_state_v1";
  function validSaved(x) {
    return Array.isArray(x.teams) && x.teams.length === 2 &&
      x.teams.every(function (t) { return t && typeof t.name === "string" &&
        Array.isArray(t.members) && t.members.length >= 2 && typeof t.score === "number"; }) &&
      x.scene && Array.isArray(x.scene.pieces) && x.target && typeof x.target === "object" &&
      Array.isArray(x.pieces) && x.pieces.length === 5 &&
      ["pass", "build", "reveal"].indexOf(x.phase) >= 0 &&
      x.round >= 1 && x.total >= x.round && typeof x.uid === "string" &&
      typeof x.director === "string" && (x.phase !== "reveal" || (x.lastScore && x.lastScore.per));
  }
  var saved = NG.loadState(STATE_KEY, validSaved);
  function persist() {
    if (!game) return;
    NG.saveState(STATE_KEY, {
      teams: game.teams, round: game.round, total: game.total, uid: game.uid,
      teamIdx: game.teamIdx, director: game.director, scene: game.scene,
      target: game.target, pieces: game.pieces, placed: game.placed,
      deadlineAt: game.deadlineAt || 0, rechecks: game.rechecks || 0,
      lastScore: game.lastScore || null,
      phase: game.phase === "view" ? "pass" : game.phase
    });
    saved = NG.loadState(STATE_KEY, validSaved);
  }

  /* نقاط المشهد (نقية، مصدّرة للاختبار): مكان مضبوط=٢، مجاور للمضبوط=١ */
  function scoreScene(target, placed) {
    var per = {}, total = 0;
    Object.keys(target).forEach(function (piece) {
      var t = target[piece], p = placed[piece];
      var pts = 0;
      if (p != null) {
        if (p === t) pts = 2;
        else if (Math.abs((p % 3) - (t % 3)) + Math.abs(Math.floor(p / 3) - Math.floor(t / 3)) === 1) pts = 1;
      }
      per[piece] = pts; total += pts;
    });
    return { total: total, per: per };
  }
  window.DIRECTOR_LOGIC = { scoreScene: scoreScene };

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function renderHome() {
    game = null;
    app.innerHTML = DV.homeHTML({
      icon: "🎬", titleHTML: '<span class="acc">المخرج</span>',
      sub: "🎬 المخرج يرى المشهد وحده ويوجّه فريقه بالكلام فقط، والبنّاؤون يرتّبون القطع دون ما يشوفون الأصل. فريقان يتناوبون الإخراج!",
      min: 4, max: 8, names: names,
      resumeHTML: saved ? NG.resumeHTML("جولة " + NG.arNum(saved.round) + "/" + NG.arNum(saved.total) +
        " · " + saved.teams.map(function (t) { return t.name + " " + NG.arNum(t.score); }).join(" · ")) : "",
      fieldsHTML:
        '<p class="ng-hint">ينقسم اللاعبون فريقين بالتناوب حسب ترتيب الأسماء: الأول والثالث والخامس فريق، والثاني والرابع والسادس فريق.</p>' +
        NG.chipsHTML("جولات لكل فريق", "rounds", [[2, "جولتان"], [3, "٣ جولات"], [4, "٤ جولات"]], settings.rounds) +
        NG.chipsHTML("وقت البناء", "timer", [[0, "بدون وقت"], [120, "دقيقتان"], [75, "٧٥ ثانية"]], settings.timer) +
        NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound),
      foot: "توجيه مكاني بالكلام · جهاز واحد · " + NG.arNum(SCENES.length) + " مشهدًا تتوزع قطعه كل مرة"
    });
  }
  function renderHow() {
    app.innerHTML = DV.howHTML([
      "فريقان يتناوبون: كل جولة فريق يخرج وفريق يتفرج (ويضحك).",
      "<b>المخرج</b> يشوف وحده مشهدًا: ٥ قطع موزعة على شبكة ٣×٣. يحفظها ويبدأ يوجّه.",
      "الجهاز يروح <b>للبنّائين</b>: شبكة فارغة والقطع تحتها. المخرج يوجّه <b>بالكلام فقط</b> — ممنوع يلمس الجهاز أو يشير للشاشة.",
      "المخرج يقدر يطلب الجهاز ويرجع يشوف المشهد، بس <b>الوقت يمشي</b> أثناء ما يشوف.",
      "قطعة في مكانها المضبوط = <b>نقطتان</b>، ومجاورة لمكانها = <b>نقطة</b>. الأعلى بعد جولات الفريقين يفوز."
    ]);
  }
  function startGame() {
    var teams = [
      { name: "فريق الشمس ☀️", members: [], score: 0, directed: 0 },
      { name: "فريق القمر 🌙", members: [], score: 0, directed: 0 }
    ];
    names.forEach(function (n, i) { teams[i % 2].members.push(n); });
    game = { teams: teams, round: 0, total: +settings.rounds * 2,
      deck: NG.deck("dr_used_v1", SCENES, function (x) { return x.id; }),
      uid: NG.uid("dr") };
    nextRound();
  }
  function nextRound() {
    game.round++;
    game.teamIdx = (game.round - 1) % 2;
    var team = game.teams[game.teamIdx];
    game.director = team.members[team.directed % team.members.length];
    team.directed++;
    game.scene = game.deck.next();
    var pieces = NG.shuf(game.scene.pieces.map(function (_, i) { return i; })).slice(0, 5);
    var cells = NG.shuf([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 5);
    game.target = {}; pieces.forEach(function (p, i) { game.target[p] = cells[i]; });
    game.pieces = pieces; game.placed = {}; game.sel = null;
    game.phase = "pass"; game.deadlineAt = 0; game.rechecks = 0;
    render();
  }
  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">جولة <b>' +
      NG.arNum(game.round) + "/" + NG.arNum(game.total) + "</b></span>" +
      game.teams.map(function (t, i) {
        return '<span class="ng-score-pill' + (i === game.teamIdx ? " turn" : "") + '">' +
          NG.esc(t.name) + " <b>" + NG.arNum(t.score) + "</b></span>";
      }).join("") +
      (game.deadlineAt && (game.phase === "build" || game.phase === "view") ? DV.timerHTML() : "") +
      "</div>";
  }
  function gridHTML(mode) {
    var cells = [];
    for (var c = 0; c < 9; c++) {
      var piece = null;
      var src = mode === "target" ? game.target : game.placed;
      Object.keys(src).forEach(function (p) { if (src[p] === c) piece = +p; });
      if (mode === "target") {
        cells.push('<div class="dv-cell' + (piece == null ? " empty" : "") + '">' +
          (piece == null ? '<span class="ic">·</span>'
            : '<span class="ic">' + game.scene.pieces[piece][0] + "</span><span>" +
              NG.esc(game.scene.pieces[piece][1]) + "</span>") + "</div>");
      } else {
        cells.push('<button type="button" class="dv-cell' + (piece == null ? " empty" : "") +
          '" data-a="cell" data-v="' + c + '" aria-label="خانة ' + NG.arNum(c + 1) +
          (piece == null ? " فارغة" : ": " + NG.esc(game.scene.pieces[piece][1])) + '">' +
          (piece == null ? '<span class="ic">＋</span>'
            : '<span class="ic">' + game.scene.pieces[piece][0] + "</span><span>" +
              NG.esc(game.scene.pieces[piece][1]) + "</span>") + "</button>");
      }
    }
    return '<div class="dv-grid" role="group" aria-label="شبكة المشهد">' + cells.join("") + "</div>";
  }
  function render() {
    if (stopTimer) { stopTimer(); stopTimer = null; }
    if (!game) return renderHome();
    persist();
    var team = game.teams[game.teamIdx];
    if (game.phase === "pass") {
      app.innerHTML = '<div class="ng-wrap">' +
        NG.passHTML("🎬", game.director,
          "أنت مخرج " + team.name + " — مشهد «" + game.scene.name + "» لك وحدك",
          "أنا " + game.director + " — ورّني المشهد") + "</div>";
      NG.focusFirst(app); return;
    }
    var h = '<div class="ng-wrap"><section class="ng-screen">' + scorebar();
    if (game.phase === "view") {
      h += '<p class="ng-sub">🎬 يا ' + NG.esc(game.director) + "، هذا مشهد «" +
        NG.esc(game.scene.name) + "» — احفظ أماكن القطع، وبعدين مرّر الجهاز للبنّائين ووجّههم بالكلام فقط!</p>" +
        gridHTML("target") +
        '<button type="button" class="ng-btn big" data-a="build" data-remote-first data-nav-first>🏗️ حفظته — مرّروا للبنّائين</button>';
    } else if (game.phase === "build") {
      var placedCount = Object.keys(game.placed).length;
      h += '<p class="ng-sub">🏗️ بنّاؤو ' + NG.esc(team.name) + ": اسمعوا المخرج " +
        NG.esc(game.director) + " ورتّبوا القطع. اختر قطعة ثم خانة (ولمس قطعة محطوطة يرجعها).</p>" +
        gridHTML("build") +
        '<div class="dv-tray" role="group" aria-label="القطع">' +
        game.pieces.map(function (p) {
          var placed = game.placed[p] != null;
          return '<button type="button" class="dv-piece' + (placed ? " placed" : "") +
            '" data-a="piece" data-v="' + p + '" aria-pressed="' + (game.sel === p) + '"' +
            (placed ? " disabled" : "") + '><span class="ic">' + game.scene.pieces[p][0] +
            "</span><span>" + NG.esc(game.scene.pieces[p][1]) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="submit" ' +
        (placedCount === game.pieces.length ? "" : "disabled") + ">🎬 هذا المشهد النهائي</button>" +
        '<button type="button" class="ng-btn ghost" data-a="recheck">👀 المخرج يشوف المشهد</button></div>';
    } else if (game.phase === "reveal") {
      var r = game.lastScore;
      h += '<p class="ng-verdict" style="font-size:clamp(26px,4.5vh,42px)">' +
        NG.esc(team.name) + " جاب " + NG.arNum(r.total) + " من " + NG.arNum(game.pieces.length * 2) + "!</p>" +
        '<p class="ng-sub">المشهد الأصلي:</p>' + gridHTML("target") +
        '<ul class="dv-result-list">' + game.pieces.map(function (p) {
          var pts = r.per[p];
          return "<li><span>" + game.scene.pieces[p][0] + " " + NG.esc(game.scene.pieces[p][1]) +
            '</span><b class="' + (pts ? "ok" : "no") + '">' +
            (pts === 2 ? "🎯 مضبوطة +٢" : pts === 1 ? "قريبة +١" : "❌ بعيدة ٠") + "</b></li>";
        }).join("") + "</ul>" +
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first data-nav-first>' +
        (game.round >= game.total ? "🏁 النتيجة النهائية" : "🎬 دور الفريق الثاني") + "</button>";
    }
    h += "</section></div>";
    app.innerHTML = h;
    NG.focusFirst(app);
    if (game.deadlineAt && (game.phase === "build" || game.phase === "view"))
      stopTimer = DV.countdown(game.deadlineAt, function () { submit(); });
  }
  function submit() {
    if (!game || game.phase === "reveal") return;
    game.lastScore = scoreScene(game.target, game.placed);
    game.teams[game.teamIdx].score += game.lastScore.total;
    game.phase = "reveal";
    if (game.lastScore.total >= 8) NG.SFX.fanfare();
    else if (game.lastScore.total >= 4) NG.SFX.good(); else NG.SFX.bad();
    render();
  }
  function endGame() {
    NG.clearState(STATE_KEY); saved = null;
    var rows = game.teams.map(function (t) { return { name: t.name, score: t.score }; });
    var info = NG.tieInfo(rows);
    var honor = NG.record("dr", game.uid, rows, { team: true });
    var verdict = info.allZero ? "🤝 ما انبنى مشهد واحد صح — المخرجين يحتاجون تدريب!"
      : info.tied ? "🤝 تعادل بين الفريقين!"
      : "🏆 " + NG.esc(info.leaders[0].name) + " فاز بالإخراج والبناء!";
    app.innerHTML = DV.endHTML(verdict,
      '<div class="ng-card"><p class="ng-sub" style="color:#17323a">' +
      game.teams.map(function (t) {
        return NG.esc(t.name) + ": " + t.members.map(NG.esc).join("، ");
      }).join("<br>") + "</p></div>" +
      NG.standingsHTML(rows, "نقطة") + honor, "🔁 لعبة جديدة");
    NG.focusFirst(app);
  }
  DV.bind(app, ["start", "how", "home", "pass-ok", "build", "submit", "next", "again", "recheck", "resume", "discard"],
    function (a, v, el) {
      if (a === "chip") {
        settings[el.getAttribute("data-k")] = isNaN(+v) ? v : +v;
        saveSettings(); NG.setSound(settings.sound); renderHome();
      } else if (a === "name-add" || a === "name-del") {
        names = NG.namesAction(a, v, names, app, DV.DEFAULTS); renderHome();
      } else if (a === "how") renderHow();
      else if (a === "home") renderHome();
      else if (a === "start") {
        var ns = DV.readValidNames(app, 4); if (!ns) return;
        names = ns; NG.SFX.tap(); startGame();
      } else if (a === "again") startGame();
      else if (a === "resume" && saved) {
        game = Object.assign({ placed: {}, sel: null, deadlineAt: 0 }, saved);
        game.deck = NG.deck("dr_used_v1", SCENES, function (x) { return x.id; });
        names = [];
        game.teams.forEach(function (t, ti) {
          t.members.forEach(function (m, mi) { names[mi * 2 + ti] = m; });
        });
        render();
      } else if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); }
      else if (a === "pass-ok") { game.phase = "view"; render(); }
      else if (a === "build") {
        game.phase = "build";
        if (settings.timer && !game.deadlineAt)
          game.deadlineAt = Date.now() + settings.timer * 1000;
        render();
      } else if (a === "recheck") { game.rechecks++; game.phase = "pass"; render(); }
      else if (a === "piece") { game.sel = +v; NG.SFX.tap(); render(); }
      else if (a === "cell") {
        var c = +v, occupant = null;
        Object.keys(game.placed).forEach(function (p) { if (game.placed[p] === c) occupant = +p; });
        if (occupant != null && game.sel == null) { delete game.placed[occupant]; }
        else if (game.sel != null) {
          if (occupant != null) delete game.placed[occupant];
          game.placed[game.sel] = c; game.sel = null; NG.SFX.tap();
        }
        render();
      } else if (a === "submit") submit();
      else if (a === "next") {
        if (game.round >= game.total) endGame(); else nextRound();
      }
    });
  renderHome();
})();
