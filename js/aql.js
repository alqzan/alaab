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
  var settings = Object.assign({ cat: "all", rounds: 6, timer: 30, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(5, DEFAULTS);
  var game = null, stopTimer = null, err = "";
  var guard = NG.transitionGuard(app), once = NG.once();
  var ADV = ["pass-ok", "ans-ok", "ans-skip", "approve", "next", "start", "again",
    "resume", "cover-ok", "discard", "home", "how", "tie-round", "tie-stat", "tie-share"];
  var STATE_KEY = "aq_state_v1", saved = NG.loadState(STATE_KEY);

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function pool(cat) { var c = cat || settings.cat; return c === "all" ? BANK : BANK.filter(function (x) { return x.cat === c; }); }
  /* وقت/فئة المباراة مجمّدان، وموعد نهائي محفوظ للمؤقت (P1-5) */
  function matchTimer() { return game && game.timerSecs != null ? game.timerSecs : settings.timer; }
  function armDeadline() {
    var key = game.round + ":" + game.at + ":" + curPlayer();
    if (game.deadlineFor !== key) {
      game.deadlineFor = key;
      game.deadlineAt = matchTimer() ? Date.now() + matchTimer() * 1000 : 0;
    }
  }
  function deadlineTimer(onExpire) {
    var iv = setInterval(tick, 200);
    function tick() {
      var left = Math.max(0, Math.ceil((((game && game.deadlineAt) || 0) - Date.now()) / 1000));
      var el = document.getElementById("timer");
      if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 10); }
      if (left <= 5 && left > 0 && tick._s !== left) { tick._s = left; NG.SFX.tick(); }
      if (left <= 0) { clearInterval(iv); onExpire(); }
    }
    tick();
    return function () { clearInterval(iv); };
  }

  /* تطبيع خاص باللعبة فوق NG.norm: أرقام عربية مشرقية (١٢=12، وكانت «١٢» و«١٠»
     تتجمّعان غلط لأن norm يحذفها)، ومرادفات لهجية محسومة تُجمّع تلقائيًا */
  var SYN = { "شاهي": "شاي", "ارز": "رز", "بطاطا": "بطاطس", "مويه": "ماء", "ماي": "ماء" };
  function normAq(s) {
    s = String(s == null ? "" : s).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); });
    return NG.norm(s).split(" ").map(function (w) { return SYN[w] || w; }).join(" ");
  }
  /* تقارب يستحق سؤال الدمج اليدوي: nearWord، أو إجابة جزء من أخرى
     («قهوة» داخل «قهوة عربية»، «بطاطس» داخل «بطاطس مقلية») — المثال
     الموعود في شاشة الدمج ما كان يظهر أصلًا قبل هذا */
  function nearAnswer(a, b) {
    a = normAq(a); b = normAq(b);
    if (!a || !b) return false;
    if (a === b || NG.nearWord(a, b)) return true;
    var ta = a.split(" "), tb = b.split(" ");
    var small = ta.length <= tb.length ? ta : tb, big = ta.length <= tb.length ? tb : ta;
    return small.every(function (w) {
      return big.some(function (x) { return x === w || NG.nearWord(x, w); });
    });
  }
  function groupAnswers(answers) {
    /* answers: [{player, text}] → مجموعات بالإجابة المطبّعة؛ الفارغ خارج اللعب */
    var groups = [];
    answers.forEach(function (a) {
      var t = a.text.trim();
      if (!t) return;
      /* إجابة رموز/إيموجي فقط: مفتاح فريد، لا تتجمّع مع غيرها بالفراغ.
         المفتاح بلا مسافات: عبد الله=عبدالله وكرة القدم=كرةقدم تتجمّع */
      var key = normAq(t).replace(/ /g, "") || ("#" + a.player + ":" + t);
      var g = groups.filter(function (x) { return x.key === key; })[0];
      if (!g) { g = { key: key, label: t, members: [] }; groups.push(g); }
      g.members.push(a.player);
    });
    return groups.sort(function (a, b) { return b.members.length - a.members.length; });
  }

  /* ترتيب الإدخال يدور كل جولة (بادئ عشوائي أول مرة): لا ينتظر نفس اللاعب
     آخرًا دائمًا ولا يبدأ دائمًا — عدالة مقعد بلا تغيير نقاط */
  function orderFor(round, n, startAt) {
    var o = [], s = ((startAt || 0) + round - 1) % n;
    for (var i = 0; i < n; i++) o.push((s + i) % n);
    return o;
  }
  function curPlayer() {
    if (!game) return -1;
    return game.order && game.order[game.at] != null ? game.order[game.at] : game.at;
  }
  function scorebar() {
    return '<div class="ng-scorebar">' + game.players.map(function (p, i) {
      return '<span class="ng-score-pill' + (game.phase === "answer" && curPlayer() === i ? " turn" : "") + '">' +
        NG.esc(p.name) + (p.odd ? " 🌀" : "") + " <b>" + NG.arNum(p.score) + "</b></span>";
    }).join("") + '<span class="ng-score-pill">جولة ' + NG.arNum(game.round) + "/" + NG.arNum(game.totalRounds || settings.rounds) + "</span></div>";
  }

  function renderHome() {
    game = null; err = "";
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      /* علامة أصلية: ثلاث دوائر رؤوس متداخلة = عقول تتطابق، بدل إيموجي مهيمن */
      '<svg class="aq-mark" viewBox="0 0 120 64" aria-hidden="true" focusable="false">' +
      '<circle cx="34" cy="34" r="24" fill="#177e89"/><circle cx="86" cy="34" r="24" fill="#ff6b4a"/>' +
      '<circle cx="60" cy="26" r="24" fill="#f2b33d" fill-opacity=".92"/>' +
      '<circle cx="60" cy="26" r="7" fill="#0b2a32"/></svg>' +
      '<h1 class="ng-title">عقلية <span class="acc">المجلس</span></h1>' +
      '<p class="ng-sub">لا تجاوب الصح… جاوب اللي بيجاوبه الأغلب! من يقرأ ذوق الجماعة يكسب.</p>' +
      (saved && saved.phase !== "over" ? NG.resumeHTML("جولة " + NG.arNum(saved.round) + " من " + NG.arNum(saved.totalRounds || settings.rounds)) : "") +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اللاعبون (٣–١٠)</span>' +
      NG.namesHTML(names, 3, 10) + "</div>" +
      NG.chipsHTML("فئة الأسئلة", "cat", CATS.map(function (c) { return [c.id, c.name]; }), settings.cat) +
      NG.chipsHTML("عدد الجولات", "rounds", [[6, "٦"], [10, "١٠"], [14, "١٤"]], settings.rounds) +
      NG.chipsHTML("وقت الإجابة", "timer", [[30, "٣٠ ث"], [45, "٤٥ ث"], [0, "بدون وقت"]], settings.timer) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row aq-cta"><button type="button" class="ng-btn big" data-a="start" data-remote-first data-nav-first>▶ ابدأوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد يتنقّل · بنك ' + NG.arNum(BANK.length) + " سؤال ذوق</p></section></div>";
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>يطلع سؤال ذوق («أفضل حلى مع القهوة؟») — ما فيه إجابة صحيحة.</li>" +
      "<li>كل لاعب يكتب إجابته <b>سرًا</b> بالتناوب على الجهاز (بادئ الإدخال يدور كل جولة). فكّروا: وش بيجاوب <b>الأغلب</b>؟ التخطي مرة واحدة لكل لاعب بالمباراة — مو درع دائم من علامة الغريب.</li>" +
      "<li>تُجمّع الإجابات المتقاربة، ومن طابق <b>أكبر مجموعة</b> يكسب: نقطتين إن كانت أغلبية صريحة (أكثر من النصف)، ونقطة إن كانت مجرد أكبر مجموعة.</li>" +
      "<li>المنفرد الوحيد بإجابته يحمل <b>🌀 علامة الغريب</b>: ما يُتوَّج وهو حاملها، ويتخلص منها إذا طابق الأغلبية بجولة جاية.</li>" +
      "<li>بعد " + NG.arNum(settings.rounds) + " جولات: الأعلى نقاطًا بدون علامة يفوز.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first data-remote-safe data-nav-first>فهمت — يلا</button></div></section></div>';
  }
  function newRound() {
    game.q = game.deck.next(); game.answers = []; game.at = 0; game.groups = null;
    game.order = orderFor(game.round, game.players.length, game.startAt || 0);
    game.mergeSel = -1; game.phase = "pass"; render();
  }
  function save() {
    if (!game || game.phase === "over") return;
    NG.saveState(STATE_KEY, { uid: game.uid, players: game.players, round: game.round, q: game.q,
      answers: game.answers, at: game.at, order: game.order, startAt: game.startAt || 0,
      groups: game.groups, phase: game.phase, roundNote: game.roundNote,
      totalRounds: game.totalRounds, tbr: game.tbr || 0,
      cat: game.cat || settings.cat, timerSecs: matchTimer(),
      deadlineAt: game.deadlineAt || 0, deadlineFor: game.deadlineFor || "" });
  }
  function render() {
    if (!game) return renderHome();
    save();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.cover) {
      /* (P2-11) استئناف بعد تحديث منتصف إجابة/دمج: غطاء تمرير قبل كشف
         السؤال أو إجابات السابقين — تسليم الجهاز ما يفضح شيئاً. المؤقت
         بموعد نهائي محفوظ فالغطاء لا يمدّد الوقت. */
      var who = game.phase === "answer" ? game.players[curPlayer()].name : "المجلس";
      h += '<section class="ng-screen ng-pass"><div class="ng-pass-ic" aria-hidden="true">🤫</div>' +
        '<p class="ng-kicker">كمّلوا من وين وقفتم — مرّروا الجهاز إلى</p>' +
        '<h2 class="ng-pass-name">' + NG.esc(who) + '</h2>' +
        '<p class="ng-sub">السؤال والإجابات مستورة لين يضغط صاحب الدور</p>' +
        '<button type="button" class="ng-btn big" data-a="cover-ok" data-remote-first data-nav-first>أنا ' + NG.esc(who) + ' — ورّني</button>' +
        '<p class="ng-hint">الباقون: لا تطالعون الشاشة 🙈</p></section>';
    } else if (game.phase === "pass") {
      h += NG.passHTML("🤫", game.players[curPlayer()].name, "سؤال الجولة سرّي لين تجاوب — خذ الجهاز", "أنا " + game.players[curPlayer()].name + " — ورّني السؤال");
    } else if (game.phase === "answer") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">دور ' + NG.esc(game.players[curPlayer()].name) + " — وش بيجاوب الأغلب؟ · إجابة " +
        NG.arNum(game.at + 1) + " من " + NG.arNum(game.players.length) + "</p>" +
        '<p class="ng-question">' + NG.esc(game.q.q) + "</p>" +
        (matchTimer() ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(Math.max(0, Math.ceil(((game.deadlineAt || Date.now()) - Date.now()) / 1000))) + "</span>" : "") +
        '<div class="ng-card"><input class="ng-input" id="ans" maxlength="40" autocomplete="off" placeholder="إجابتك السرية…" aria-label="إجابتك السرية">' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="ans-ok" data-remote-first data-nav-first>ثبّت الإجابة ومرّر الجهاز</button>' +
        ((game.players[curPlayer()].skips || 0) >= 1
          ? '<button type="button" class="ng-btn ghost" disabled>تخطيك الوحيد راح</button>'
          : '<button type="button" class="ng-btn ghost" data-a="ans-skip">تخطي (مرة وحدة بالمباراة)</button>') +
        '</div></div></section>';
    } else if (game.phase === "merge") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-question">' + NG.esc(game.q.q) + "</p>" +
        '<p class="ng-sub" role="status">' + (game.mergeSel >= 0 && game.groups[game.mergeSel]
          ? "اخترتم «" + NG.esc(game.groups[game.mergeSel].label) + "» — اضغطوا الإجابة الثانية للدمج، أو اضغطوها مرة ثانية للإلغاء."
          : "هذي المجموعات قبل الحساب. إذا إجابتين معناهما واحد (مثل «قهوة عربية» و«قهوة») اضغطوهما للدمج، وإلا اعتمدوا.") + "</p>" +
        '<div class="ng-groups">' + game.groups.map(function (g, i) {
          return '<button type="button" class="ng-group' + (game.mergeSel === i ? " sel" : "") + '" data-a="merge" data-v="' + i + '" aria-pressed="' + (game.mergeSel === i) + '">' +
            '<span class="g-ans">' + NG.esc(g.label) + ' <span class="g-count">×' + NG.arNum(g.members.length) + "</span></span>" +
            '<span class="g-who">' + g.members.map(function (m) { return NG.esc(game.players[m].name); }).join("، ") + "</span></button>";
        }).join("") + "</div>" +
        '<button type="button" class="ng-btn big" data-a="approve" data-remote-first data-nav-first>✔ اعتمدوا واحسبوا النقاط</button></section>';
    } else if (game.phase === "reveal") {
      var max = game.groups.length ? game.groups[0].members.length : 0;
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-question">' + NG.esc(game.q.q) + "</p>" +
        '<div class="ng-groups">' + game.groups.map(function (g) {
          var win = g.members.length === max && max >= 2;
          var lone = g.members.length === 1 && max >= 2 &&
            game.groups.filter(function (x) { return x.members.length === 1; }).length === 1;
          return '<div class="ng-group aq-static' + (win ? " aq-win" : "") + '">' +
            '<span class="g-ans">' + (win ? "🏆 " : "") + NG.esc(g.label) + ' <span class="g-count">×' + NG.arNum(g.members.length) + "</span>" +
            (win ? ' <span class="aq-plus">+' + NG.arNum(g.members.length * 2 > game.players.length ? 2 : 1) + ' لكل واحد</span>' : "") +
            (lone ? ' <span class="aq-lone">🌀 الغريب</span>' : "") + "</span>" +
            '<span class="g-who">' + g.members.map(function (m) { return NG.esc(game.players[m].name); }).join("، ") +
            '</span><span class="aq-dist" aria-hidden="true"><i style="width:' +
            Math.round(g.members.length / game.players.length * 100) + '%"></i></span></div>';
        }).join("") + "</div>" +
        (game.roundNote ? '<p class="ng-sub" role="status">' + NG.esc(game.roundNote) + "</p>" : "") +
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first data-nav-first>' +
        (game.round >= (game.totalRounds || settings.rounds) ? "🏁 النتيجة النهائية" : "الجولة الجاية ←") + "</button></section>";
    } else if (game.phase === "over") {
      var ei = endInfo();
      var rows = game.players.map(function (p) { return { name: p.name, score: p.score,
        badge: p.odd ? "🌀 غريب" : "", noMedal: !!(p.odd && p.score > 0 && p.score >= ei.best) }; });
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
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first data-remote-safe data-nav-first>🔁 لعبة ثانية</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    if (game.phase === "answer") {
      var inp = document.getElementById("ans");
      if (matchTimer()) { armDeadline(); save();
        stopTimer = deadlineTimer(function () { if (game && game.phase === "answer") { submitAnswer(true); guard.shield(); } });
      }
    }
    NG.focusFirst(app);
    /* حقل الإجابة يفوز بالتركيز أخيرًا: focusFirst كان يسرقه لزر التثبيت
       فلا تُكتب الإجابة إلا بعد لمس الحقل */
    if (game.phase === "answer") { var inp2 = document.getElementById("ans"); if (inp2) inp2.focus(); }
    /* شاشة النهاية تبدأ من الحكم لا من زر «لعبة ثانية» أسفلها */
    if (game.phase === "over") requestAnimationFrame(function () { window.scrollTo(0, 0); });
  }
  function submitAnswer(timedOut) {
    if (!game || game.phase !== "answer") return; /* سباق مؤقت/نقر مكرر */
    var inp = document.getElementById("ans");
    var text = inp ? inp.value.trim() : "";
    if (!text && !timedOut) { err = "اكتب إجابة — أو خمّن وش بيقول الأغلب"; render(); return; }
    var who = curPlayer();
    if (!once.claim("ans:" + game.uid + ":" + game.round + ":" + who)) return;
    err = "";
    if (!text) game.players[who].skips = (game.players[who].skips || 0) + 1;
    game.answers.push({ player: who, text: text });
    game.at++;
    NG.SFX.tap();
    if (game.at >= game.players.length) {
      game.groups = groupAnswers(game.answers);
      game.mergeSel = -1;
      /* المضيف مو موظف: شاشة الدمج تطلع بس إذا فيه إجابتين متقاربتين فعلًا */
      var ambiguous = game.groups.some(function (g, i) {
        return game.groups.some(function (o, j) { return j > i && nearAnswer(g.label, o.label); });
      });
      game.phase = "merge";
      if (ambiguous) render();
      else approve();
      return;
    }
    game.phase = "pass";
    render();
  }
  function approve() {
    /* من شاشة الدمج فقط: نقرة قديمة/مكررة بعد الكشف لا تعيد الحساب ولا
       تدمج مجموعات انحسبت نقاطها خلاص */
    if (!game || game.phase !== "merge") return;
    if (!once.claim("approve:" + game.uid + ":" + game.round)) return;
    var groups = game.groups;
    var max = groups.length ? groups[0].members.length : 0;
    var notes = [];
    if (max >= 2) {
      groups.forEach(function (g) {
        if (g.members.length === max) g.members.forEach(function (m) {
          game.players[m].score += (g.members.length * 2 > game.players.length ? 2 : 1); game.players[m].majority = (game.players[m].majority || 0) + 1;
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
    var excluded = game.players.filter(function (p) { return p.odd && p.score > 0 && p.score >= ei.best; });
    var exNames = excluded.map(function (p) { return p.name; }).join(" و ");
    var exNote = excluded.length ? " (" + exNames +
      (ei.topAll > ei.best ? " الأعلى نقاطًا لكن حامل علامة الغريب 🌀 فخارج التتويج لين يتخلص منها"
                           : " بنفس الصدارة نقاطًا لكن حامل علامة الغريب 🌀 فخارج التتويج لين يتخلص منها") + ")" : "";
    if (ei.best <= 0) {
      game.winnerNote = (ei.topAll > 0
        ? "ما فيه فائز هالمرة — المؤهلون للتتويج صفر نقاط" + exNote
        : "صفر الكل… ما فيه فائز هالمرة — عقلية المجلس ما انقرأت!");
      finalize(null, "");
    } else if (ei.leaders.length === 1) {
      game.winnerNote = ei.leaders[0].name + " يقرأ عقلية المجلس وفاز!" + exNote;
      finalize(ei.leaders[0], "", true);
    } else if (ei.allTied) {
      game.winnerNote = "تعادل الكل بـ" + NG.arNum(ei.best) + " نقطة — عقلية وحدة، ما فيه فائز فردي!";
      finalize(null, "");
    } else {
      game.winnerNote = "تعادل على الصدارة: " +
        ei.leaders.map(function (x) { return x.name; }).join(" و ") + " — عقلية وحدة!" + exNote;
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
    game = { uid: NG.uid("aq"), cat: settings.cat, timerSecs: settings.timer,
      deck: NG.deck("aq_used_v1", pool(settings.cat), function (x) { return x.id; }),
      players: names.map(function (n) { return { name: n, score: 0, odd: false, majority: 0,
        oddTimes: 0, majoritySize: 0, lone: 0, skips: 0 }; }),
      round: 1, totalRounds: settings.rounds, tbr: 0, tiePending: false, phase: "pass",
      startAt: Math.floor(Math.random() * names.length) };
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
      game = Object.assign({}, saved, { deck: NG.deck("aq_used_v1", pool(saved.cat), function (x) { return x.id; }),
        mergeSel: -1, totalRounds: saved.totalRounds || settings.rounds, tbr: saved.tbr || 0,
        tiePending: false });
      if (!game.cat) game.cat = settings.cat;
      if (game.timerSecs == null) game.timerSecs = settings.timer;
      if (!Array.isArray(game.order) || game.order.length !== game.players.length)
        game.order = game.players.map(function (_, i) { return i; });
      game.cover = game.phase === "answer" || game.phase === "merge";
      err = ""; render(); return;
    }
    if (a === "cover-ok" && game && game.cover) { game.cover = false; err = ""; render(); return; }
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
    else if (a === "ans-skip") {
      if ((game.players[curPlayer()].skips || 0) >= 1) return;
      var inp = document.getElementById("ans"); if (inp) inp.value = ""; submitAnswer(true);
    }
    else if (a === "merge" && game.phase === "merge") {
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
  window.__aql = { groupAnswers: groupAnswers, nearAnswer: nearAnswer, endInfo: endInfo, orderFor: orderFor,
    game: function () { return game; } };
})();
