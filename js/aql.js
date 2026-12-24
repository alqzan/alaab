/* «عقلية المجلس» — لا تجاوب الصح، جاوب اللي بيجاوبه الأغلب.
   الكل يكتب إجابته سرًا بالتناوب على جهاز واحد، تُجمّع المتقاربة (تطبيع عربي
   + دمج يدوي عند اللبس)، ومن طابق أكبر مجموعة يكسب نقطة. المنفرد الوحيد
   يحمل «علامة الغريب» ولا يُتوَّج حتى يتخلص منها بمطابقة الأغلبية. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var BANK = window.AQL_BANK || [], CATS = window.AQL_CATS || [];
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر", "هند", "يوسف", "دانة", "سلطان"];
  var SKEY = "aq_settings_v1";
  var settings = Object.assign({ cat: "all", rounds: 10, timer: 30, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(5, DEFAULTS);
  var game = null, stopTimer = null, err = "";
  var guard = NG.transitionGuard(app), once = NG.once();
  var ADV = ["pass-ok", "ans-ok", "ans-skip", "approve", "next", "start", "again",
    "resume", "discard", "home", "how", "tie-round", "tie-stat", "tie-share"];
  var STATE_KEY = "aq_state_v1", saved = NG.loadState(STATE_KEY);

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function pool() { return settings.cat === "all" ? BANK : BANK.filter(function (x) { return x.cat === settings.cat; }); }

  function groupAnswers(answers) {
    /* answers: [{player, text}] → مجموعات بالإجابة المطبّعة؛ الفارغ خارج اللعب */
    var groups = [];
    answers.forEach(function (a) {
      var t = a.text.trim();
      if (!t) return;
      var key = NG.norm(t);
      var g = groups.filter(function (x) { return x.key === key; })[0];
      if (!g) { g = { key: key, label: t, members: [] }; groups.push(g); }
      g.members.push(a.player);
    });
    return groups.sort(function (a, b) { return b.members.length - a.members.length; });
  }

  function scorebar() {
    return '<div class="ng-scorebar">' + game.players.map(function (p, i) {
      return '<span class="ng-score-pill' + (game.phase === "answer" && game.at === i ? " turn" : "") + '">' +
        NG.esc(p.name) + (p.odd ? " 🌀" : "") + " <b>" + NG.arNum(p.score) + "</b></span>";
    }).join("") + '<span class="ng-score-pill">جولة ' + NG.arNum(game.round) + "/" + NG.arNum(game.totalRounds || settings.rounds) + "</span></div>";
  }

  function renderHome() {
    game = null; err = "";
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">🧠</div>' +
      '<h1 class="ng-title">عقلية <span class="acc">المجلس</span></h1>' +
      '<p class="ng-sub">لا تجاوب الصح… جاوب اللي بيجاوبه الأغلب! من يقرأ ذوق الجماعة يكسب.</p>' +
      (saved && saved.phase !== "over" ? NG.resumeHTML("جولة " + NG.arNum(saved.round) + " من " + NG.arNum(saved.totalRounds || settings.rounds)) : "") +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اللاعبون (٣–١٠)</span>' +
      NG.namesHTML(names, 3, 10) + "</div>" +
      NG.chipsHTML("فئة الأسئلة", "cat", CATS.map(function (c) { return [c.id, c.name]; }), settings.cat) +
      NG.chipsHTML("عدد الجولات", "rounds", [[6, "٦"], [10, "١٠"], [14, "١٤"]], settings.rounds) +
      NG.chipsHTML("وقت الإجابة لكل لاعب", "timer", [[30, "٣٠ ث"], [45, "٤٥ ث"], [0, "بدون وقت"]], settings.timer) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row"><button type="button" class="ng-btn big" data-a="start" data-remote-first>▶ ابدأوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد يتنقّل · بنك ' + NG.arNum(BANK.length) + " سؤال ذوق</p></section></div>";
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>يطلع سؤال ذوق («أفضل حلى مع القهوة؟») — ما فيه إجابة صحيحة.</li>" +
      "<li>كل لاعب يكتب إجابته <b>سرًا</b> بالتناوب على الجهاز. فكّروا: وش بيجاوب <b>الأغلب</b>؟</li>" +
      "<li>تُجمّع الإجابات المتقاربة، ومن طابق <b>أكبر مجموعة</b> يكسب نقطة.</li>" +
      "<li>المنفرد الوحيد بإجابته يحمل <b>🌀 علامة الغريب</b>: ما يُتوَّج وهو حاملها، ويتخلص منها إذا طابق الأغلبية بجولة جاية.</li>" +
      "<li>بعد " + NG.arNum(settings.rounds) + " جولات: الأعلى نقاطًا بدون علامة يفوز.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first>فهمت — يلا</button></div></section></div>';
  }
  function newRound() {
    game.q = game.deck.next(); game.answers = []; game.at = 0; game.groups = null;
    game.mergeSel = -1; game.phase = "pass"; render();
  }
  function save() {
    if (!game || game.phase === "over") return;
    NG.saveState(STATE_KEY, { uid: game.uid, players: game.players, round: game.round, q: game.q,
      answers: game.answers, at: game.at, groups: game.groups, phase: game.phase, roundNote: game.roundNote,
      totalRounds: game.totalRounds, tbr: game.tbr || 0 });
  }
  function render() {
    if (!game) return renderHome();
    save();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.phase === "pass") {
      h += NG.passHTML("🤫", game.players[game.at].name, "سؤال الجولة سرّي لين تجاوب — خذ الجهاز", "أنا " + game.players[game.at].name + " — ورّني السؤال");
    } else if (game.phase === "answer") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">دور ' + NG.esc(game.players[game.at].name) + " — وش بيجاوب الأغلب؟</p>" +
        '<p class="ng-question">' + NG.esc(game.q.q) + "</p>" +
        (settings.timer ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(settings.timer) + "</span>" : "") +
        '<div class="ng-card"><input class="ng-input" id="ans" maxlength="40" autocomplete="off" placeholder="إجابتك السرية…" aria-label="إجابتك السرية">' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="ans-ok" data-remote-first>ثبّت الإجابة ومرّر الجهاز</button>' +
        '<button type="button" class="ng-btn ghost" data-a="ans-skip">تخطي بلا عقوبة</button></div></div></section>';
    } else if (game.phase === "merge") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-question">' + NG.esc(game.q.q) + "</p>" +
        '<p class="ng-sub">هذي المجموعات قبل الحساب. إذا إجابتين معناهما واحد (مثل «قهوة عربية» و«قهوة») اضغطوهما للدمج، وإلا اعتمدوا.</p>' +
        '<div class="ng-groups">' + game.groups.map(function (g, i) {
          return '<button type="button" class="ng-group' + (game.mergeSel === i ? " sel" : "") + '" data-a="merge" data-v="' + i + '">' +
            '<span class="g-ans">' + NG.esc(g.label) + ' <span class="g-count">×' + NG.arNum(g.members.length) + "</span></span>" +
            '<span class="g-who">' + g.members.map(function (m) { return NG.esc(game.players[m].name); }).join("، ") + "</span></button>";
        }).join("") + "</div>" +
        '<button type="button" class="ng-btn big" data-a="approve" data-remote-first>✔ اعتمدوا واحسبوا النقاط</button></section>';
    } else if (game.phase === "reveal") {
      var max = game.groups.length ? game.groups[0].members.length : 0;
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-question">' + NG.esc(game.q.q) + "</p>" +
        '<div class="ng-groups">' + game.groups.map(function (g) {
          var win = g.members.length === max && max >= 2;
          return '<div class="ng-group"' + (win ? ' style="outline:3px solid #f2b33d"' : "") + ">" +
            '<span class="g-ans">' + (win ? "🏆 " : "") + NG.esc(g.label) + ' <span class="g-count">×' + NG.arNum(g.members.length) + "</span></span>" +
            '<span class="g-who">' + g.members.map(function (m) { return NG.esc(game.players[m].name); }).join("، ") +
            (win ? " — +١ لكل واحد" : "") + "</span></div>";
        }).join("") + "</div>" +
        (game.roundNote ? '<p class="ng-sub">' + NG.esc(game.roundNote) + "</p>" : "") +
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first>' +
        (game.round >= (game.totalRounds || settings.rounds) ? "🏁 النتيجة النهائية" : "الجولة الجاية ←") + "</button></section>";
    } else if (game.phase === "over") {
      var rows = game.players.map(function (p) { return { name: p.name, score: p.score, badge: p.odd ? "🌀 غريب" : "" }; });
      var ei = endInfo();
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">' +
        (ei.best > 0 ? "🏆" : "🤷") + '</div>' +
        '<p class="ng-verdict">' + NG.esc(game.winnerNote) + "</p>" +
        (game.tiePending
          ? NG.tiePanelHTML(ei.leaders.map(function (x) { return x.name; }),
              { round: (game.tbr || 0) < 3, roundLabel: "جولة فاصلة",
                stat: "أكبر مجموعات أغلبية طابقها" })
          : NG.tieNoteHTML(game.tieNote)) +
        NG.standingsHTML(rows, "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first>🔁 لعبة ثانية</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    if (game.phase === "answer") {
      var inp = document.getElementById("ans"); if (inp) inp.focus();
      if (settings.timer) stopTimer = NG.timer(settings.timer, function (left) {
        var el = document.getElementById("timer");
        if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 10); }
      }, function () { if (game && game.phase === "answer") { submitAnswer(true); guard.shield(); } });
    }
    NG.focusFirst(app);
  }
  function submitAnswer(timedOut) {
    if (!game || game.phase !== "answer") return; /* سباق مؤقت/نقر مكرر */
    var inp = document.getElementById("ans");
    var text = inp ? inp.value.trim() : "";
    if (!text && !timedOut) { err = "اكتب إجابة — أو خمّن وش بيقول الأغلب"; render(); return; }
    if (!once.claim("ans:" + game.uid + ":" + game.round + ":" + game.at)) return;
    err = "";
    game.answers.push({ player: game.at, text: text });
    game.at++;
    NG.SFX.tap();
    if (game.at >= game.players.length) {
      game.groups = groupAnswers(game.answers);
      game.mergeSel = -1;
      /* المضيف مو موظف: شاشة الدمج تطلع بس إذا فيه إجابتين متقاربتين فعلًا */
      var ambiguous = game.groups.some(function (g, i) {
        return game.groups.some(function (o, j) { return j > i && NG.nearWord(g.label, o.label); });
      });
      if (ambiguous) { game.phase = "merge"; render(); }
      else approve();
      return;
    }
    game.phase = "pass";
    render();
  }
  function approve() {
    if (!once.claim("approve:" + game.uid + ":" + game.round)) return;
    var groups = game.groups;
    var max = groups.length ? groups[0].members.length : 0;
    var notes = [];
    if (max >= 2) {
      groups.forEach(function (g) {
        if (g.members.length === max) g.members.forEach(function (m) {
          game.players[m].score++; game.players[m].majority = (game.players[m].majority || 0) + 1;
          game.players[m].majoritySize = (game.players[m].majoritySize || 0) + g.members.length;
          if (game.players[m].odd) { game.players[m].odd = false; notes.push(game.players[m].name + " تخلّص من علامة الغريب 🌀"); }
        });
      });
      NG.SFX.good();
    } else { notes.push("ما فيه أغلبية هالجولة — كل واحد برأيه!"); NG.SFX.bad(); }
    /* المنفرد الوحيد: مجموعة وحيدة من لاعب واحد وباقي المجموعات ≥٢ */
    var singles = groups.filter(function (g) { return g.members.length === 1; });
    singles.forEach(function (g) { var m = g.members[0];
      game.players[m].lone = (game.players[m].lone || 0) + 1; });
    if (singles.length === 1 && max >= 2) {
      var lone = singles[0].members[0];
      if (!game.players[lone].odd) { game.players[lone].odd = true; game.players[lone].oddTimes = (game.players[lone].oddTimes || 0) + 1; notes.push(game.players[lone].name + " صار الغريب 🌀 — لازم يطابق الأغلبية عشان يتخلص منها"); }
    }
    game.roundNote = notes.join(" · ");
    game.phase = "reveal"; render();
  }
  /* الصدارة بين المؤهلين (بدون علامة الغريب) — التعادل/الصفر بلا فائز فردي */
  function endInfo() {
    var eligible = game.players.filter(function (x) { return !x.odd; });
    var poolW = eligible.length ? eligible : game.players;
    var best = Math.max.apply(null, poolW.map(function (x) { return x.score; }));
    var leaders = poolW.filter(function (x) { return x.score === best; });
    return { eligible: eligible, best: best, leaders: leaders,
      topAll: Math.max.apply(null, game.players.map(function (x) { return x.score; })),
      allTied: leaders.length === game.players.length };
  }
  function doRecord(winner) {
    var ei = endInfo(), awards = [];
    if (ei.best > 0 && !ei.allTied) {
      awards.push({ icon: "🧠", title: "قارئ عقلية المجلس",
        who: winner ? winner.name : ei.leaders.map(function (x) { return x.name; }).join(" و "),
        note: NG.arNum(ei.best) + " نقطة" });
      var adv = NG.topAward(game.players, function (x) { return x.name; },
        function (x) { return x.oddTimes || 0; }, 0);
      if (adv) awards.push({ icon: "🌀", title: "روح المغامرة", who: adv.who,
        note: "حمل علامة الغريب " + NG.arNum(adv.v) + (adv.v === 1 ? " مرة" : " مرات") + " ورجع" });
    }
    return NG.record("aq", game.uid,
      game.players.map(function (x) { return { name: x.name, score: x.score }; }),
      { winner: winner ? winner.name : null, awards: awards });
  }
  function finalize(winner, note, keepNote) {
    game.tiePending = false; game.tieNote = note || "";
    if (winner && !keepNote) game.winnerNote = winner.name + " حسمها — يقرأ عقلية المجلس وفاز!";
    NG.clearState(STATE_KEY); saved = null;
    game.honorHTML = doRecord(winner); /* نفس uid: يحدّث التسجيل المؤقت عند الحسم */
    if (endInfo().best > 0) NG.SFX.fanfare();
  }
  function settleTieShare() {
    if (game && game.phase === "over" && game.tiePending)
      finalize(null, "🤝 تعادل — الفوز مشترك بين " +
        endInfo().leaders.map(function (x) { return x.name; }).join(" و "));
  }
  function endGame() {
    if (!once.claim("end:" + game.uid + ":" + game.round)) return;
    game.phase = "over"; game.tieNote = "";
    var ei = endInfo();
    if (ei.best <= 0) {
      game.winnerNote = "صفر الكل… ما فيه فائز هالمرة — عقلية المجلس ما انقرأت!" +
        (ei.topAll > ei.best ? " (الأعلى نقاطًا حامل علامة الغريب 🌀 فما يُتوَّج)" : "");
      finalize(null, "");
    } else if (ei.leaders.length === 1) {
      game.winnerNote = ei.leaders[0].name + " يقرأ عقلية المجلس وفاز!" +
        (ei.topAll > ei.best ? " (الأعلى نقاطًا حامل علامة الغريب 🌀 فما يُتوَّج)" : "");
      finalize(ei.leaders[0], "", true);
    } else if (ei.allTied) {
      game.winnerNote = "تعادل الكل بـ" + NG.arNum(ei.best) + " نقطة — عقلية وحدة، ما فيه فائز فردي!";
      finalize(null, "");
    } else {
      game.winnerNote = "تعادل على الصدارة: " +
        ei.leaders.map(function (x) { return x.name; }).join(" و ") + " — عقلية وحدة!";
      game.tiePending = true;
      game.honorHTML = doRecord(null); /* مؤقت مشترك، يُحدَّث عند الحسم */
      NG.SFX.good();
    }
    render();
  }
  function startGame() {
    names = NG.readNames(app);
    err = NG.validateNames(names, 3);
    if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; var sb = app.querySelector('[data-a="start"]'); if (sb) sb.disabled = false; return; }
    names = names.map(function (n) { return n.trim(); });
    NG.saveNames(names);
    game = { uid: NG.uid("aq"), deck: NG.deck("aq_used_v1", pool(), function (x) { return x.id; }),
      players: names.map(function (n) { return { name: n, score: 0, odd: false, majority: 0,
        oddTimes: 0, majoritySize: 0, lone: 0 }; }),
      round: 1, totalRounds: settings.rounds, tbr: 0, tiePending: false, phase: "pass" };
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
      names = NG.readNames(app).length ? NG.readNames(app) : names;
      var k = b.getAttribute("data-k");
      settings[k] = k === "cat" ? v : +v;
      if (k === "sound") NG.setSound(settings.sound);
      saveSettings(); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "resume" && saved) {
      game = Object.assign({}, saved, { deck: NG.deck("aq_used_v1", pool(), function (x) { return x.id; }),
        mergeSel: -1, totalRounds: saved.totalRounds || settings.rounds, tbr: saved.tbr || 0,
        tiePending: false });
      err = ""; render(); return;
    }
    if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); return; }
    if (a === "how") return renderHow();
    if (a === "home") { settleTieShare(); return renderHome(); }
    if (a === "start" || a === "again") {
      if (a === "again") settleTieShare();
      if (a === "again") { names = game.players.map(function (p) { return p.name; }); renderHome(); }
      return startGame();
    }
    if (!game) return;
    if (a === "tie-round" && game.phase === "over" && game.tiePending && (game.tbr || 0) < 3) {
      game.tbr = (game.tbr || 0) + 1; game.totalRounds = (game.totalRounds || settings.rounds) + 1;
      game.tiePending = false; game.round++; newRound();
    }
    else if (a === "tie-stat" && game.phase === "over" && game.tiePending) {
      var d = NG.decideTie(endInfo().leaders, function (x) { return x.name; }, [
        { label: "مجموع أحجام مجموعات الأغلبية اللي طابقها",
          get: function (x) { return x.majoritySize || 0; } },
        { label: "أقل انفرادًا بإجابته", get: function (x) { return 1000 - (x.lone || 0); },
          fmt: function (v) { return NG.arNum(1000 - v); } }]);
      finalize(d.winner, d.note); render();
    }
    else if (a === "tie-share" && game.phase === "over" && game.tiePending) {
      settleTieShare(); render();
    }
    else if (a === "pass-ok" && game.phase === "pass") { game.phase = "answer"; err = ""; render(); }
    else if (a === "ans-ok") submitAnswer(false);
    else if (a === "ans-skip") { var inp = document.getElementById("ans"); if (inp) inp.value = ""; submitAnswer(true); }
    else if (a === "merge") {
      var i = +v;
      if (game.mergeSel === -1) game.mergeSel = i;
      else if (game.mergeSel === i) game.mergeSel = -1;
      else {
        var keep = game.groups[game.mergeSel], drop = game.groups[i];
        keep.members = keep.members.concat(drop.members);
        keep.label = keep.label + " / " + drop.label;
        game.groups.splice(i, 1);
        game.groups.sort(function (x, y) { return y.members.length - x.members.length; });
        game.mergeSel = -1; NG.SFX.tap();
      }
      render();
    }
    else if (a === "approve" && game.phase === "merge") approve();
    else if (a === "next" && game.phase === "reveal") {
      if (!once.claim("next:" + game.uid + ":" + game.round)) return;
      if (game.round >= (game.totalRounds || settings.rounds)) endGame();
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
      e.preventDefault();
      var b = app.querySelector('[data-a="ans-ok"]'); if (b) b.click();
    }
  });
  renderHome();
  window.__aql = { groupAnswers: groupAnswers, endInfo: endInfo,
    game: function () { return game; } };
})();
