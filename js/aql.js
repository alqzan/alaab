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
    }).join("") + '<span class="ng-score-pill">جولة ' + NG.arNum(game.round) + "/" + NG.arNum(settings.rounds) + "</span></div>";
  }

  function renderHome() {
    game = null; err = "";
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">🧠</div>' +
      '<h1 class="ng-title">عقلية <span class="acc">المجلس</span></h1>' +
      '<p class="ng-sub">لا تجاوب الصح… جاوب اللي بيجاوبه الأغلب! من يقرأ ذوق الجماعة يكسب.</p>' +
      (saved && saved.phase !== "over" ? NG.resumeHTML("جولة " + NG.arNum(saved.round) + " من " + NG.arNum(settings.rounds)) : "") +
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
      answers: game.answers, at: game.at, groups: game.groups, phase: game.phase, roundNote: game.roundNote });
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
        (game.round >= settings.rounds ? "🏁 النتيجة النهائية" : "الجولة الجاية ←") + "</button></section>";
    } else if (game.phase === "over") {
      var rows = game.players.map(function (p) { return { name: p.name, score: p.score, badge: p.odd ? "🌀 غريب" : "" }; });
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">🏆</div>' +
        '<p class="ng-verdict">' + NG.esc(game.winnerNote) + "</p>" + NG.standingsHTML(rows, "نقطة") +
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
      }, function () { if (game && game.phase === "answer") submitAnswer(true); });
    }
    NG.focusFirst(app);
  }
  function submitAnswer(timedOut) {
    var inp = document.getElementById("ans");
    var text = inp ? inp.value.trim() : "";
    if (!text && !timedOut) { err = "اكتب إجابة — أو خمّن وش بيقول الأغلب"; render(); return; }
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
    var groups = game.groups;
    var max = groups.length ? groups[0].members.length : 0;
    var notes = [];
    if (max >= 2) {
      groups.forEach(function (g) {
        if (g.members.length === max) g.members.forEach(function (m) {
          game.players[m].score++; game.players[m].majority = (game.players[m].majority || 0) + 1;
          if (game.players[m].odd) { game.players[m].odd = false; notes.push(game.players[m].name + " تخلّص من علامة الغريب 🌀"); }
        });
      });
      NG.SFX.good();
    } else { notes.push("ما فيه أغلبية هالجولة — كل واحد برأيه!"); NG.SFX.bad(); }
    /* المنفرد الوحيد: مجموعة وحيدة من لاعب واحد وباقي المجموعات ≥٢ */
    var singles = groups.filter(function (g) { return g.members.length === 1; });
    if (singles.length === 1 && max >= 2) {
      var lone = singles[0].members[0];
      if (!game.players[lone].odd) { game.players[lone].odd = true; game.players[lone].oddTimes = (game.players[lone].oddTimes || 0) + 1; notes.push(game.players[lone].name + " صار الغريب 🌀 — لازم يطابق الأغلبية عشان يتخلص منها"); }
    }
    game.roundNote = notes.join(" · ");
    game.phase = "reveal"; render();
  }
  function endGame() {
    NG.clearState(STATE_KEY); saved = null;
    var eligible = game.players.filter(function (p) { return !p.odd; });
    var poolW = eligible.length ? eligible : game.players;
    var best = Math.max.apply(null, poolW.map(function (p) { return p.score; }));
    var winners = poolW.filter(function (p) { return p.score === best; });
    var topAll = Math.max.apply(null, game.players.map(function (p) { return p.score; }));
    game.winnerNote = winners.length > 1
      ? "تعادل: " + winners.map(function (p) { return p.name; }).join(" و ") + " — عقلية وحدة!"
      : winners[0].name + " يقرأ عقلية المجلس وفاز!" +
        (topAll > best ? " (الأعلى نقاطًا حامل علامة الغريب 🌀 فما يُتوَّج)" : "");
    game.phase = "over";
    game.honorHTML = NG.record("aq", game.uid,
      game.players.map(function (p) { return { name: p.name, score: p.score }; }),
      { winner: winners.length === 1 ? winners[0].name : null,
        awards: [{ icon: "🧠", title: "قارئ عقلية المجلس", who: winners.map(function (p) { return p.name; }).join(" و "), note: NG.arNum(best) + " نقطة" }]
          .concat(game.players.some(function (p) { return p.oddTimes > 0; })
            ? [{ icon: "🌀", title: "روح المغامرة", who: game.players.slice().sort(function (x, y) { return (y.oddTimes || 0) - (x.oddTimes || 0); })[0].name,
                 note: "حمل علامة الغريب ورجع" }] : []) });
    NG.SFX.fanfare(); render();
  }
  function startGame() {
    names = NG.readNames(app);
    err = NG.validateNames(names, 3);
    if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; var sb = app.querySelector('[data-a="start"]'); if (sb) sb.disabled = false; return; }
    names = names.map(function (n) { return n.trim(); });
    NG.saveNames(names);
    game = { uid: NG.uid("aq"), deck: NG.deck("aq_used_v1", pool(), function (x) { return x.id; }),
      players: names.map(function (n) { return { name: n, score: 0, odd: false, majority: 0, oddTimes: 0 }; }),
      round: 1, phase: "pass" };
    newRound();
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
      names = NG.readNames(app).length ? NG.readNames(app) : names;
      var k = b.getAttribute("data-k");
      settings[k] = k === "cat" ? v : +v;
      if (k === "sound") NG.setSound(settings.sound);
      saveSettings(); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "resume" && saved) {
      game = Object.assign({}, saved, { deck: NG.deck("aq_used_v1", pool(), function (x) { return x.id; }), mergeSel: -1 });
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
    if (a === "pass-ok") { game.phase = "answer"; err = ""; render(); }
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
    else if (a === "approve") approve();
    else if (a === "next") {
      if (game.round >= settings.rounds) endGame();
      else { game.round++; newRound(); }
    }
  });
  app.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.id === "ans") {
      e.preventDefault();
      var b = app.querySelector('[data-a="ans-ok"]'); if (b) b.click();
    }
  });
  renderHome();
  window.__aql = { groupAnswers: groupAnswers, game: function () { return game; } };
})();
