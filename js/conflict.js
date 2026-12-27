/* «تعليمات متضاربة» — اختيار جماعي بتعليمات سرية متعارضة: سيناريو فيه
   ٨ خيارات والمجلس يختار ٤ معًا، ولكل لاعب تعليمة سرية عن الاختيار
   (لازم يدخل كذا / ممنوع كذا / هذول مع بعض…) وبعضها يتعارض قصدًا.
   تتفاوضون بصوت عالٍ دون ما تورّون تعليماتكم، ونقاطك على تعليمتك أنت —
   فتقنع غيرك أو تتنازل بحساب. لا إجابة صحيحة واحدة: التفاوض هو اللعبة. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var BANK = window.CONFLICT_BANK || [];
  var SKEY = "ct_settings_v1";
  var settings = Object.assign({ rounds: 5, timer: 120, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(5, DV.DEFAULTS);
  var game = null, stopTimer = null;
  /* استئناف (D6): التعليمات السرية في اللقطة على نفس الجهاز، والرجوع
     لشاشة تمرير صاحب الدور لا لكشف تعليمته. */
  var STATE_KEY = "ct_state_v1";
  function validSaved(x) {
    return Array.isArray(x.players) && x.players.length >= 3 && x.players.length <= 8 &&
      x.players.every(function (pl) { return pl && typeof pl.name === "string" && pl.name &&
        typeof pl.score === "number"; }) &&
      x.sc && Array.isArray(x.sc.items) && x.sc.items.length >= 4 &&
      Array.isArray(x.cons) && x.cons.length === x.players.length &&
      ["pass", "choose", "reveal"].indexOf(x.phase) >= 0 &&
      x.round >= 1 && x.total >= x.round && typeof x.uid === "string" &&
      (x.phase !== "reveal" || Array.isArray(x.gained));
  }
  var saved = NG.loadState(STATE_KEY, validSaved);
  function persist() {
    if (!game) return;
    NG.saveState(STATE_KEY, {
      players: game.players, round: game.round, total: game.total, uid: game.uid,
      tieRound: !!game.tieRound, sc: game.sc, cons: game.cons,
      chosen: game.chosen, at: game.at, recheck: !!game.recheck,
      deadlineAt: game.deadlineAt || 0, gained: game.gained || null,
      pitched: game.pitched || [], pitchAt: game.pitchAt || 0,
      skipPitch: !!game.skipPitch,
      allOk: !!game.allOk, phase: game.phase === "clue" ? "pass" : game.phase
    });
    saved = NG.loadState(STATE_KEY, validSaved);
  }

  /* — منطق التعليمات النقي (مصدّر للاختبار) —
     عدالة الاحتمال (اختيار ٤ من ٨ = ٧٠ اختيارًا): لازم/ممنوع ٣٥/٧٠،
     مع بعض ٣٠/٧٠، واحد فقط ٤٠/٧٠، الاثنان/لا واحد ١٥/٧٠. فالنقاط
     على قدر الصعوبة: العادية نقطتان والصعبة ٤، فيتقارب المتوقع
     (٠٫٨٦–١٫١٤) بدل تعليمات سهلة ٧٩٪ بنفس نقاط الصعبة ٥٠٪ سابقًا. */
  function constraintText(c, items) {
    var nm = function (i) { return items[i][0] + " " + items[i][1]; };
    if (c.t === "in") return "لازم يدخل الاختيار: " + nm(c.a) + ".";
    if (c.t === "out") return "ممنوع يدخل الاختيار: " + nm(c.a) + ".";
    if (c.t === "together") return nm(c.a) + " و" + nm(c.b) + " يا يدخلون مع بعض يا يطلعون مع بعض.";
    if (c.t === "apart") return nm(c.a) + " و" + nm(c.b) + " ما يجتمعون في الاختيار أبدًا.";
    if (c.t === "oneof") return "على الأقل واحد من " + nm(c.a) + " و" + nm(c.b) + " لازم يدخل.";
    if (c.t === "xor") return "واحد فقط من " + nm(c.a) + " و" + nm(c.b) + " يدخل، مو الاثنين ولا ولا واحد.";
    if (c.t === "both") return nm(c.a) + " و" + nm(c.b) + " الاثنان لازم يدخلون معًا.";
    if (c.t === "neither") return "لا " + nm(c.a) + " ولا " + nm(c.b) + " يدخل الاختيار.";
    return "";
  }
  function constraintOk(c, chosen) {
    var has = function (i) { return chosen.indexOf(i) >= 0; };
    if (c.t === "in") return has(c.a);
    if (c.t === "out") return !has(c.a);
    if (c.t === "together") return has(c.a) === has(c.b);
    if (c.t === "apart") return !(has(c.a) && has(c.b));
    if (c.t === "oneof") return has(c.a) || has(c.b);
    if (c.t === "xor") return has(c.a) !== has(c.b);
    if (c.t === "both") return has(c.a) && has(c.b);
    if (c.t === "neither") return !has(c.a) && !has(c.b);
    return false;
  }
  function constraintPoints(c) {
    return (c.t === "both" || c.t === "neither") ? 4 : 2;
  }
  /* احتمال التحقق باختيار عشوائي ٤ من ٨ (للعرض والاختبار) */
  function constraintChance(c) {
    return { "in": 35, out: 35, together: 30, xor: 40, both: 15, neither: 15,
      apart: 55, oneof: 55 }[c.t] / 70;
  }
  /* كشف مفسَّر: لماذا تحققت/خابت، وأقرب تبديل واحد كان سيحقّقها */
  function constraintExplain(c, chosen, items) {
    var nm = function (i) { return items[i][1]; };
    var has = function (i) { return chosen.indexOf(i) >= 0; };
    var ok = constraintOk(c, chosen), why = "";
    if (c.t === "in") why = ok ? "دخل " + nm(c.a) + " كما طلبت" : "ما دخل " + nm(c.a);
    else if (c.t === "out") why = ok ? "بقي " + nm(c.a) + " برّا كما طلبت" : "دخل " + nm(c.a) + " وهو ممنوع عندك";
    else if (c.t === "both") why = ok ? "دخل الاثنان معًا" :
      "دخل " + (has(c.a) ? nm(c.a) : has(c.b) ? nm(c.b) : "لا واحد منهما") + " فقط";
    else if (c.t === "neither") why = ok ? "بقي الاثنان برّا" :
      "دخل " + (has(c.a) && has(c.b) ? "الاثنان" : has(c.a) ? nm(c.a) : nm(c.b));
    else if (c.t === "xor") why = ok ? "دخل واحد منهما فقط" :
      (has(c.a) ? "دخل الاثنان معًا" : "ما دخل ولا واحد منهما");
    else if (c.t === "together") why = ok ? (has(c.a) ? "دخلا معًا" : "طلعا معًا") :
      "دخل " + (has(c.a) ? nm(c.a) : nm(c.b)) + " وحده";
    else why = ok ? "تحققت كما طلبت" : "ما تحققت";
    var swap = "";
    if (!ok) {
      outer:
      for (var i = 0; i < items.length; i++) for (var j = 0; j < items.length; j++) {
        if (has(i) || !has(j)) continue;
        var alt = chosen.filter(function (x) { return x !== j; }).concat([i]);
        if (constraintOk(c, alt)) {
          swap = "لو دخل " + nm(i) + " بدل " + nm(j) + " لتحققت.";
          break outer;
        }
      }
    }
    return { ok: ok, why: why, swap: swap };
  }
  /* توليد تعليمة لكل لاعب مع تعارض مقصود (فرض/منع نفس العنصر) في أغلب
     الجولات، وبلا تكرار، وتوزيع القيم على الأقل حصولًا عليها تراكميًا
     (offered) فلا يحصل لاعب على الصعبة ذات الأربع دائمًا. */
  function makeConstraints(nItems, nPlayers, rnd, offered) {
    rnd = rnd || Math.random;
    var types = ["in", "out", "together", "xor", "both", "neither"];
    var out = [], seen = {};
    function key(c) { return [c.t, Math.min(c.a, c.b == null ? c.a : c.b),
      Math.max(c.a, c.b == null ? c.a : c.b)].join(":"); }
    function randItem(except) {
      var i; do { i = Math.floor(rnd() * nItems); } while (i === except);
      return i;
    }
    if (nPlayers >= 2 && rnd() < 0.8) {
      var x = randItem(-1);
      out.push({ t: "in", a: x }); seen[key(out[0])] = 1;
      out.push({ t: "out", a: x }); seen[key(out[1])] = 1;
    }
    var guard = 0;
    while (out.length < nPlayers && guard++ < 300) {
      var t = types[Math.floor(rnd() * types.length)];
      var c = { t: t, a: randItem(-1) };
      if (t !== "in" && t !== "out") c.b = randItem(c.a);
      if (seen[key(c)]) continue;
      seen[key(c)] = 1; out.push(c);
    }
    if (offered && offered.length === nPlayers) {
      /* كسر التعادل عشوائي في الفرزين: الفرز الثابت كان يعطي المقاعد
         الأولى التعليمات الأصعب/الأعلى نقاطًا أكثر (انحياز مقعد مثبت
         بمحاكاة 2.12/16). مفاتيح عشوائية تُسحب مرة لكل عنصر. */
      var tieP = out.map(function () { return rnd(); });
      var order = out.map(function (_, i) { return i; })
        .sort(function (a, b) {
          return (offered[a] - offered[b]) || (tieP[a] - tieP[b]);
        });
      var tieC = out.map(function () { return rnd(); });
      var sorted = out.map(function (c, i) { return i; })
        .sort(function (a, b) {
          return (constraintPoints(out[b]) - constraintPoints(out[a])) ||
            (tieC[a] - tieC[b]);
        }).map(function (i) { return out[i]; });
      var assigned = new Array(nPlayers);
      order.forEach(function (playerIdx, rank) { assigned[playerIdx] = sorted[rank]; });
      return assigned;
    }
    return NG.shuf(out);
  }
  window.CONFLICT_LOGIC = { makeConstraints: makeConstraints,
    constraintOk: constraintOk, constraintText: constraintText,
    constraintPoints: constraintPoints, constraintChance: constraintChance,
    constraintExplain: constraintExplain };

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function renderHome() {
    game = null;
    app.innerHTML = DV.homeHTML({
      icon: "🧭", titleHTML: 'تعليمات <span class="acc">متضاربة</span>',
      sub: "🤫 لكل واحد تعليمة سرية، وبعضها يتعارض مع تعليمات غيره! تفاوضوا واختاروا معًا — ونقاطك إذا تحققت تعليمتك أنت.",
      min: 3, max: 8, names: names,
      resumeHTML: saved ? NG.resumeHTML("جولة " + NG.arNum(saved.round) + "/" + NG.arNum(saved.total)) : "",
      fieldsHTML:
        NG.chipsHTML("عدد الجولات", "rounds", [[3, "٣ جولات"], [5, "٥ جولات"], [7, "٧ جولات"]], settings.rounds) +
        NG.chipsHTML("وقت التفاوض", "timer", [[0, "بدون وقت"], [120, "دقيقتان"], [60, "دقيقة"]], settings.timer) +
        NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound),
      foot: "تفاوض وإقناع · جهاز واحد يتنقّل سرًا · " + NG.arNum(BANK.length) + " سيناريو"
    });
  }
  function renderHow() {
    app.innerHTML = DV.howHTML([
      "كل جولة سيناريو فيه <b>٨ خيارات</b>، والمجلس يختار منها <b>٤ فقط</b> معًا.",
      "قبل الاختيار يمر الجهاز سرًا: كل لاعب عنده <b>تعليمة سرية</b> (لازم يدخل كذا، ممنوع كذا، هذول مع بعض…).",
      "بعض التعليمات <b>تتعارض قصدًا</b> — ما يقدر الكل يكسب. تفاوضوا واقنعوا بعض، بس <b>ممنوع تورّون الشاشة</b> لأحد: تعليمتك مخفية حتى تضغط مطوّلًا، وتختفي عند الإفلات.",
      "التعليمة العادية بـ<b>نقطتين</b> والصعبة (الاثنان معًا/لا واحد) بـ<b>٤ نقاط</b> لأن احتمالها أقل — وتدور الصعبة بينكم بعدالة. وإذا تحققت تعليمات الكل (نادر!) كل واحد ياخذ نقطة إضافية.",
      "قبل الاعتماد <b>لكل واحد كلمة</b>: دور كلام يدور على الجميع ليقنع أو يتنازل، ولا يُعتمد الاختيار حتى يتكلم الكل (أو تتخطون الكلمات باتفاقكم).",
      "الأعلى نقاطًا بعد الجولات يفوز. التعادل ينحسم بجولة فاصلة أو يبقى فوزًا مشتركًا."
    ]);
  }
  function startGame() {
    game = { players: names.map(function (n) { return { name: n, score: 0, wins: 0, offered: 0 }; }),
      round: 0, total: +settings.rounds, deck: NG.deck("ct_used_v1", BANK, function (x) { return x.id; }),
      uid: NG.uid("ct"), tieRound: false };
    nextRound();
  }
  function nextRound() {
    game.round++;
    game.sc = game.deck.next();
    game.cons = makeConstraints(game.sc.items.length, game.players.length, null,
      game.players.map(function (p) { return p.offered || 0; }));
    game.cons.forEach(function (c, i) {
      game.players[i].offered = (game.players[i].offered || 0) + constraintPoints(c);
    });
    game.chosen = []; game.at = 0; game.phase = "pass"; game.deadlineAt = 0;
    game.pitched = []; game.skipPitch = false;
    game.pitchAt = (game.round - 1) % game.players.length;
    render();
  }
  /* نقاط اللاعبين فقط — الباقي في شريط .al-hud */
  function scorebar() {
    return '<div class="ng-scorebar">' + game.players.map(function (p) {
        return '<span class="ng-score-pill">' + NG.esc(p.name) + " <b>" + NG.arNum(p.score) + "</b></span>";
      }).join("") + "</div>";
  }
  function hud() {
    var o = { round: NG.arNum(game.round) + "/" + NG.arNum(game.total) + (game.tieRound ? " ⚡" : "") };
    if (game.phase === "clue") { o.task = "اقرأ تعليمتك السرية"; o.turn = game.players[game.at].name; }
    else if (game.phase === "choose") { o.task = "تفاوضوا واختاروا " + NG.arNum(game.sc.pick);
      o.scoreLabel = "اخترتم"; o.score = NG.arNum(game.chosen.length) + "/" + NG.arNum(game.sc.pick);
      if (game.deadlineAt) { var l = Math.max(0, Math.ceil((game.deadlineAt - Date.now()) / 1000));
        o.timeId = "timer"; o.timeVal = "⏱️ " + NG.arNum(l); o.timeUrgent = l <= 10; } }
    else if (game.phase === "reveal") { o.task = game.allOk ? "تحققت تعليمات الكل" : "انكشفت التعليمات";
      o.nextA = "next"; o.nextLabel = game.round >= game.total ? "النتيجة النهائية ←" : "الجولة اللي بعدها ←"; }
    return NG.hud(o);
  }
  function render() {
    if (stopTimer) { stopTimer(); stopTimer = null; }
    if (!game) return renderHome();
    persist();
    if (game.phase === "pass") {
      app.innerHTML = '<div class="ng-wrap">' +
        NG.passHTML("🤫", game.players[game.at].name,
          "تعليمتك السرية لجولة «" + game.sc.title + "»", "أنا " + game.players[game.at].name + " — شوف تعليمتي") +
        "</div>";
      NG.focusFirst(app); return;
    }
    var h = '<div class="ng-wrap"><section class="ng-screen">' + hud() + scorebar();
    if (game.phase === "clue") {
      h += '<p class="ng-sub">' + game.sc.icon + " " + NG.esc(game.sc.q) + "</p>" +
        '<div class="dv-clue"><p class="who">🤫 تعليمة ' + NG.esc(game.players[game.at].name) + " السرية</p>" +
        DV.holdHTML('<p class="big">' + NG.esc(constraintText(game.cons[game.at], game.sc.items)) + "</p>" +
          '<p class="ng-hint">قيمتها ' + NG.arNum(constraintPoints(game.cons[game.at])) +
          " نقاط" + (constraintPoints(game.cons[game.at]) > 2 ? " لأنها صعبة" : "") + "</p>") +
        '<p class="ng-hint">اقنع المجلس بدون ما تورّيهم الشاشة — تقدر تلمّح وتتفاوض وتساوم!</p></div>' +
        '<button type="button" class="ng-btn big" data-a="clue-ok" data-remote-first data-nav-first>فهمتها — مرّروا الجهاز</button>';
    } else if (game.phase === "choose") {
      h += '<p class="ng-sub">' + game.sc.icon + " " + NG.esc(game.sc.q) + "</p>" +
        '<p class="ng-kicker">اختاروا ' + NG.arNum(game.sc.pick) + " — اخترتم " +
        NG.arNum(game.chosen.length) + "/" + NG.arNum(game.sc.pick) + "</p>" +
        '<div class="dv-items" role="group" aria-label="الخيارات">' +
        game.sc.items.map(function (it, i) {
          var on = game.chosen.indexOf(i) >= 0;
          return '<button type="button" class="dv-item" data-a="item" data-v="' + i +
            '" aria-pressed="' + on + '"><span class="ic">' + it[0] + "</span>" + NG.esc(it[1]) + "</button>";
        }).join("") + "</div>" +
        '<p class="ng-kicker">🗣️ كلمات التفاوض — دور الكلام: ' +
        NG.esc(game.players[game.pitchAt].name) + "</p>" +
        '<div class="dv-pitch">' + game.players.map(function (p, i) {
          var done = game.pitched.indexOf(i) >= 0;
          return '<span class="' + (done ? "done" : i === game.pitchAt ? "now" : "") + '">' +
            (done ? "✓ " : i === game.pitchAt ? "🎤 " : "") + NG.esc(p.name) + "</span>";
        }).join("") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn ghost" data-a="pitch-done" ' +
        (game.pitched.length >= game.players.length ? "disabled" : "") + ">خلّصت كلمتي — اللي بعده</button>" +
        '<button type="button" class="ng-btn ghost" data-a="pitch-skip">تخطي الكلمات باتفاق الكل</button></div>' +
        '<button type="button" class="ng-btn big" data-a="submit" ' +
        (game.chosen.length === game.sc.pick &&
         (game.skipPitch || game.pitched.length >= game.players.length) ? "" : "disabled") +
        ">✅ هذا اختيارنا النهائي</button>" +
        (game.chosen.length === game.sc.pick && !game.skipPitch &&
         game.pitched.length < game.players.length
          ? '<p class="ng-hint">الاعتماد مقفل حتى يتكلم الجميع أو تتخطون باتفاقكم.</p>' : "") +
        '<div class="ng-row"><span class="ng-hint">نسيت تعليمتك؟</span>' +
        game.players.map(function (p, i) {
          return '<button type="button" class="ng-btn ghost small" data-a="recheck" data-v="' + i + '">🤫 ' + NG.esc(p.name) + "</button>";
        }).join("") + "</div>";
    } else if (game.phase === "reveal") {
      h += '<p class="ng-verdict" style="font-size:clamp(24px,4vh,38px)">اخترتم: ' +
        game.chosen.map(function (i) { return game.sc.items[i][0] + " " + NG.esc(game.sc.items[i][1]); }).join("، ") + "</p>" +
        '<ul class="dv-result-list">' + game.players.map(function (p, i) {
          var ex = constraintExplain(game.cons[i], game.chosen, game.sc.items);
          return "<li><span><b>" + NG.esc(p.name) + ":</b> " +
            NG.esc(constraintText(game.cons[i], game.sc.items)) +
            "<br>" + (ex.ok ? "✓ " : "✕ ") + NG.esc(ex.why) + "." +
            (ex.swap ? " " + NG.esc(ex.swap) : "") + '</span><b class="' +
            (ex.ok ? "ok" : "no") + '">' + (ex.ok ? "✅ +" + NG.arNum(game.gained[i]) : "❌ ٠") + "</b></li>";
        }).join("") + "</ul>" +
        (game.allOk ? '<p class="ng-sub">🎉 تحققت تعليمات الكل! نقطة إضافية لكل واحد.</p>' : "");
    }
    h += "</section></div>";
    app.innerHTML = h;
    DV.bindHold(app);
    NG.focusFirst(app);
    if (game.phase === "choose" && game.deadlineAt)
      stopTimer = DV.countdown(game.deadlineAt, function () {
        /* خلص وقت التفاوض: يُعتمد ما اخترتم، ويُكمل النقص عشوائيًا */
        while (game.chosen.length < game.sc.pick) {
          var i = Math.floor(Math.random() * game.sc.items.length);
          if (game.chosen.indexOf(i) < 0) game.chosen.push(i);
        }
        submit();
      });
  }
  function submit() {
    game.gained = game.cons.map(function (c) {
      return constraintOk(c, game.chosen) ? constraintPoints(c) : 0; });
    game.allOk = game.gained.every(function (g) { return g > 0; });
    game.players.forEach(function (p, i) {
      var g = game.gained[i] + (game.allOk ? 1 : 0);
      game.gained[i] = g; p.score += g;
      if (constraintOk(game.cons[i], game.chosen)) p.wins++;
    });
    game.phase = "reveal"; NG.SFX.good(); render();
  }
  function endGame() {
    NG.clearState(STATE_KEY); saved = null;
    var rows = game.players.map(function (p) { return { name: p.name, score: p.score }; });
    var info = NG.tieInfo(rows);
    var awards = [];
    var best = NG.topAward(game.players, function (p) { return p.name; },
      function (p) { return p.wins; }, 0);
    if (best) awards.push({ icon: "🧭", label: "أقنع واحد بالمجلس", who: best.who, value: NG.arNum(best.v) + " تعليمات تحققت" });
    var honor = NG.record("ct", game.uid, rows, { awards: awards });
    var verdict = info.allZero ? "🤝 ما تحققت تعليمة أحد — المجلس عنيد!"
      : info.tied ? "🤝 تعادل بين " + info.leaders.map(function (r) { return NG.esc(r.name); }).join(" و ") + "!"
      : "🏆 " + NG.esc(info.leaders[0].name) + " أقنع المجلس وفاز!";
    var tie = info.tied && !info.allZero && !game.tieRound
      ? NG.tiePanelHTML(info.leaders.map(function (r) { return r.name; }),
          { round: true, roundLabel: "⚡ جولة فاصلة" }) : "";
    app.innerHTML = DV.endHTML(verdict,
      NG.standingsHTML(rows, "نقطة") + tie + honor, "🔁 لعبة جديدة");
    NG.focusFirst(app);
  }
  DV.bind(app, ["start", "how", "home", "pass-ok", "clue-ok", "submit", "next", "again", "recheck", "tie-round", "resume", "discard"],
    function (a, v, el) {
      if (a === "chip") {
        settings[el.getAttribute("data-k")] = isNaN(+v) ? v : +v;
        saveSettings(); NG.setSound(settings.sound); renderHome();
      } else if (a === "name-add" || a === "name-del") {
        names = NG.namesAction(a, v, names, app, DV.DEFAULTS); renderHome();
      } else if (a === "how") renderHow();
      else if (a === "home") renderHome();
      else if (a === "start") {
        var ns = DV.readValidNames(app, 3); if (!ns) return;
        names = ns; NG.SFX.tap(); startGame();
      } else if (a === "again") startGame();
      else if (a === "resume" && saved) {
        game = Object.assign({ chosen: [], at: 0, deadlineAt: 0, pitched: [], pitchAt: 0, skipPitch: false }, saved);
        game.deck = NG.deck("ct_used_v1", BANK, function (x) { return x.id; });
        names = game.players.map(function (pl) { return pl.name; });
        render();
      } else if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); }
      else if (a === "pass-ok") { game.phase = "clue"; render(); }
      else if (a === "clue-ok") {
        if (game.recheck) { game.recheck = false; game.phase = "choose"; }
        else if (game.at < game.players.length - 1) { game.at++; game.phase = "pass"; }
        else {
          game.phase = "choose";
          if (settings.timer && !game.deadlineAt) game.deadlineAt = Date.now() + settings.timer * 1000;
        }
        render();
      } else if (a === "recheck") { game.at = +v; game.recheck = true; game.phase = "pass"; render(); }
      else if (a === "pitch-done") {
        if (game.pitched.indexOf(game.pitchAt) < 0) game.pitched.push(game.pitchAt);
        var guard2 = 0;
        do { game.pitchAt = (game.pitchAt + 1) % game.players.length; }
        while (game.pitched.indexOf(game.pitchAt) >= 0 &&
               game.pitched.length < game.players.length && guard2++ < 20);
        NG.SFX.tap(); render();
      } else if (a === "pitch-skip") { game.skipPitch = true; render(); }
      else if (a === "item") {
        var i = +v, at = game.chosen.indexOf(i);
        if (at >= 0) game.chosen.splice(at, 1);
        else if (game.chosen.length < game.sc.pick) { game.chosen.push(i); NG.SFX.tap(); }
        else NG.SFX.bad();
        render();
      } else if (a === "submit") submit();
      else if (a === "next") {
        if (game.round >= game.total) endGame(); else nextRound();
      } else if (a === "tie-round") {
        game.tieRound = true; game.total = game.round + 1; nextRound();
      } else if (a === "tie-share" || a === "tie-stat") {
        var el2 = el.closest(".ng-card"); if (el2) el2.remove();
      }
    });
  renderHome();
})();
