/* «النصف الآخر» — وضعان بوصف صادق:
   ١) أزواج متزامنة (الافتراضي، كما المواصفة): كل لاعب من الزوج يرى كلمة
      واحدة سرًا ويكتبان كلمة الرابط نفسها بنفس الوقت دون رؤية كلمة الشريك؛
      التطابق من أول محاولة = ٤ نقاط لكل واحد، وإن كتبا رابطين مقبولين
      مختلفين = نقطتان، ثم محاولة ثانية بالكلمتين مكشوفتين (تطابق = نقطتان).
   ٢) فردي وسرقة: صاحب الدور محاولة بـ٣، فإن أخطأ سرق التالي بـ٢، ثم
      محاولة أخيرة بالتلميح بـ١.
   قبول إملائي متسامح في الوضعين: تطبيع همزات/تاء مربوطة/«ال» + خطأ حرف
   واحد في الكلمات الطويلة. تخمينات الأزواج السرية لا تُحفظ بلقطة الاستئناف. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر"];
  var SKEY = "nh_settings_v1";
  var adminSet = (window.ALAAB_CONTENT && ALAAB_CONTENT.gameSettings("nh")) || {};
  /* متعة 2.08 (مراجعة عدائية): ٨ جولات أزواج ×٤ لاعبين = ٤٨ إدخالًا سريًا
     و١٠٧ ضغطات مقاسة حتى النهاية — طويلة على مجلس. الافتراضي ٦ وخيار ٥ قصير. */
  var settings = Object.assign({ rounds: 6, timer: 30, sound: 1, mode: "pairs" }, NG.Store.get(SKEY, {}),
    adminSet.rounds ? { rounds: adminSet.rounds } : {},
    adminSet.timer != null ? { timer: adminSet.timer } : {});
  if (settings.mode !== "solo") settings.mode = "pairs";
  NG.setSound(settings.sound);
  var names = NG.savedNames(adminSet.players || 4, DEFAULTS);
  var game = null, stopTimer = null, err = "";
  /* درع أطول من الافتراضي: نقرة ثانية بفاصل فوق ٣٠٠ms كانت تكشف كلمة
     الشريك على شاشة التمرير، وبين الإدخالات تمرير جهاز أصلًا فلا كلفة */
  var guard = NG.transitionGuard(app, 500), once = NG.once();
  var ADV = ["pair-show", "pair-ok", "pair-skip", "guess-ok", "guess-skip",
    "pair-override", "override", "next", "start", "again", "resume", "home", "how",
    "tie-round", "tie-stat", "tie-share"];
  /* إحصاءات كسر التعادل: تطابق أول/جولات مسجلة (أزواج)، روابط/حسم أول (فردي) */
  function ensureStats(pl) {
    pl.forEach(function (x) {
      x.big = x.big || 0; x.scored = x.scored || 0;
      x.solves = x.solves || 0; x.first = x.first || 0;
    });
    return pl;
  }

  /* علامة اللعبة: بطاقتا كلمة وحلقة ربط بينهما (SVG أصلي بألوان الهوية،
     بدل إيموجي مهيمن على الغلاف/شاشة التمرير — DESIGN.md) */
  function markHTML(small) {
    return '<div class="nh-mark' + (small ? " small" : "") + '" aria-hidden="true">' +
      '<svg viewBox="0 0 168 104" role="img"><rect x="14" y="22" width="64" height="64" rx="16" fill="#a7e8d8" transform="rotate(-7 46 54)"/>' +
      '<rect x="90" y="18" width="64" height="64" rx="16" fill="#fff6e9" stroke="#f2b33d" stroke-width="5" transform="rotate(7 122 50)"/>' +
      '<circle cx="84" cy="52" r="17" fill="#ff6b4a" stroke="#0b2a32" stroke-width="4"/>' +
      '<path d="M84 42v20M74 52h20" stroke="#2a1008" stroke-width="6" stroke-linecap="round"/></svg></div>';
  }
  function linksHTML(links) {
    return '<div class="nh-links"><span class="lab">روابط مقبولة:</span>' +
      links.map(function (l) { return '<span class="chip">' + NG.esc(l) + "</span>"; }).join("") + "</div>";
  }
  function bank() {
    return ALAAB_CONTENT.filterBank("nh", window.NISF_BANK || [], function (x) { return x.id; },
      function (x, orig) {
        var links = String(x.answer || "").split(/[،,]/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (!x.title || !x.body || !links.length) return null;
        return { id: x.id, a: x.title, b: x.body, links: links,
          cat: orig ? orig.cat : "مخصص", hint: orig ? orig.hint : "رابط من إضافة اللوحة" };
      });
  }
  function lev(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) d.push([i]);
    for (j = 1; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  /* حدود fuzzy (6.5): أول حرف ثابت/لهجي (ث/ت ذ/د ظ/ض)، رقم مختلف يرفض،
     وفرق تاء مربوطة أخيرة فقط يرفض (طيار≠طيارة؛ ليمون/ليمونة حدّ موثق) */
  function fuzzy1(a, b) {
    if (a + "ه" === b || b + "ه" === a) return false;
    if ((a.match(/\d+/g) || []).join() !== (b.match(/\d+/g) || []).join()) return false;
    var firstOk = a.charAt(0) === b.charAt(0) ||
      ["تث", "ثت", "دذ", "ذد", "ضظ", "ظض"].indexOf(a.charAt(0) + b.charAt(0)) >= 0;
    return firstOk && Math.abs(a.length - b.length) <= 1 && lev(a, b) <= 1;
  }
  /* قبول: تطابق بعد التطبيع (يشمل لهجة شاهي=شاي عبر NG)، أو فرق حرف واحد (٥+) */
  function linkOk(guess, links) {
    var g = NG.norm(guess);
    if (!g) return false;
    return (links || []).some(function (l) {
      var t = NG.norm(l);
      return g === t || (t.length >= 5 && fuzzy1(g, t));
    });
  }
  /* تطابق تخميني الزوج: نفس التطبيع الإملائي، أو فرق حرف واحد (٥+ حروف) */
  function matchGuess(x, y) {
    var a = NG.norm(x), b = NG.norm(y);
    if (!a || !b) return false;
    return a === b || (Math.min(a.length, b.length) >= 5 && fuzzy1(a, b));
  }
  /* نقاط الزوج لكل لاعب منه: تطابق أول محاولة أعلى (٤)، رابطان مقبولان
     مختلفان (٢)؛ المحاولة الثانية بالكلمتين مكشوفتين: تطابق (٢) أو
     رابطان مقبولان مختلفان (١). التطابق يسجّل حتى لو خارج قائمة الروابط —
     التخاطر هو اللعبة، والقائمة للمساعدة لا للحكم الوحيد. */
  function pairScore(g1, g2, links, attempt) {
    if (matchGuess(g1, g2)) return attempt === 1 ? 4 : 2;
    if (linkOk(g1, links) && linkOk(g2, links)) return attempt === 1 ? 2 : 1;
    return 0;
  }
  /* توزيع الأزواج: تدوير ترتيب اللاعبين كل جولة فيتغيّر الشركاء، وعند عدد
     فردي لاعب واحد ينتظر (حكم) ويدخل الجولة الجاية — الانتظار يدور على الكل. */
  function makePairs(n, round, off) {
    /* خوارزمية الدائرة (عدالة 06): كل لاعب يقابل كل الآخرين قبل أي تكرار.
       off إزاحة بداية عشوائية لكل مباراة: بلا إزاحة كان مقعد بعينه يتحمّل
       الانتظار الزائد عند عدد فردي وجولات لا تقبل القسمة (٧ لاعبين/٨ جولات:
       اللاعب ٠ ينتظر مرتين والباقون مرة) في كل مباراة.
       وتبديل جانبي الزوج بالجولات الزوجية: اللاعب ٠ ثابت بموضعه بالدائرة
       فكان دائمًا صاحب الكلمة الأولى وأول من يكتب، وآخر لاعب نادرًا ما
       يراها (٣ لاعبين: لا يراها أبدًا) — التبديل يوازن الجانبين بلا مساس
       بمن يقابل من. */
    var m = n % 2 ? n + 1 : n, arr = [], i;
    for (i = 0; i < m; i++) arr.push(i);
    var rest = arr.slice(1), rot = (round - 1 + (off || 0)) % (m - 1);
    arr = [0].concat(rest.slice(rot).concat(rest.slice(0, rot)));
    var pairs = [], bye = null;
    for (i = 0; i < m / 2; i++) {
      var a = arr[i], b = arr[m - 1 - i];
      if (a === n) bye = b; else if (b === n) bye = a;
      else pairs.push(round % 2 ? [a, b] : [b, a]);
    }
    /* تدوير ترتيب إدخال الأزواج: زوج اللاعب ٠ كان أول من يكتب كل جولة */
    if (pairs.length > 1) {
      var po = (round - 1 + (off || 0)) % pairs.length;
      pairs = pairs.slice(po).concat(pairs.slice(0, po));
    }
    return { pairs: pairs, bye: bye };
  }
  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">' +
      (game.mode === "pairs" ? "جولة" : "زوج") + ' <b>' + NG.arNum(game.round) +
      "/" + NG.arNum(game.totalRounds || settings.rounds) + "</b></span>" + game.players.map(function (p, i) {
        return '<span class="ng-score-pill' + (i === game.turn ? " turn" : "") + '">' + NG.esc(p.name) +
          " <b>" + NG.arNum(p.points) + "</b></span>";
      }).join("") + "</div>";
  }
  /* لقطة الاستئناف: في وضع الأزواج التخمينات السرية لا تُحفظ قبل الكشف —
     الاستئناف يعيد إدخال الجولة من أولها بالنقاط والبطاقة نفسها. */
  function snap() {
    if (!game) return null;
    /* تعادل معلّق: تُحفظ لحظة الحسم نفسها (لا شاشة كشف الجولة الأخيرة،
       فالاستئناف كان يرجع لها ويعيد النهاية بـuid جديد وتسجيل مكرر) */
    if (game.phase === "over") {
      if (!game.tiePending) return null;
      return { mode: game.mode, uid: game.uid, players: game.players,
        round: game.round, card: game.card, bye: game.bye != null ? game.bye : null,
        pairOff: game.pairOff || 0, turnOff: game.turnOff || 0,
        totalRounds: game.totalRounds, tbr: game.tbr || 0,
        pairs: game.pairs || [], phase: "over", tiePending: true,
        winnerNote: game.winnerNote || "" };
    }
    if (game.mode === "pairs") {
      var revealed = game.phase === "pair-reveal";
      return { mode: "pairs", uid: game.uid,
        /* إحصاء كسر التعادل يبقى بعد الاستئناف (كان يتصفّر بالأزواج) */
        players: game.players.map(function (p) {
          return { name: p.name, points: p.points, big: p.big || 0,
            scored: p.scored || 0, solves: p.solves || 0, first: p.first || 0 };
        }),
        round: game.round, card: game.card, bye: game.bye, pairOff: game.pairOff || 0,
        totalRounds: game.totalRounds, tbr: game.tbr || 0,
        pairs: revealed ? game.pairs : game.pairs.map(function (pr) { return { a: pr.a, b: pr.b }; }),
        usedWords: game.usedWords || [],
        phase: revealed ? "pair-reveal" : "pair-entry" };
    }
    return { mode: "solo", uid: game.uid, players: game.players, round: game.round, card: game.card, turn: game.turn,
      turnOff: game.turnOff || 0,
      totalRounds: game.totalRounds, tbr: game.tbr || 0,
      stage: game.stage, tries: game.tries, phase: game.phase,
      lastOk: game.lastOk, lastWho: game.lastWho, lastPts: game.lastPts, lastGuess: game.lastGuess };
  }
  function resumeGame() {
    var s = ALAAB_SOCIAL.loadSnapshot("nh");
    if (!s || !s.players || !s.card) { ALAAB_STATS.event("nh", "resumeFail"); err = "ما قدرنا نستأنف — ابدأوا من جديد"; renderHome(); return; }
    names = s.players.map(function (p) { return p.name; });
    if (!bank().length) {
      err = (ALAAB_CONTENT.bankWarning("nh") || {}).reason || "بنك النصف الآخر فارغ — راجعوا لوحة التحكم";
      var el0 = document.getElementById("err"); if (el0) el0.textContent = err; else renderHome();
      return;
    }
    var mode = s.mode === "pairs" ? "pairs" : "solo"; /* لقطات قديمة = فردي */
    settings.mode = mode;
    game = { uid: s.uid || NG.uid("nh"), mode: mode,
      deck: NG.deck("nh_used_v1", bank(), function (x) { return x.id; }),
      players: ensureStats(s.players), round: s.round || 1, card: s.card, turn: s.turn || 0,
      totalRounds: s.totalRounds || settings.rounds, tbr: s.tbr || 0, tiePending: false,
      pairOff: s.pairOff || 0, turnOff: s.turnOff || 0,
      stage: s.stage || 0, tries: s.tries || [], phase: s.phase === "reveal" ? "reveal" : "play",
      lastOk: s.lastOk, lastWho: s.lastWho, lastPts: s.lastPts, lastGuess: s.lastGuess,
      resumeNote: "", usedWords: s.usedWords || [] };
    if (s.phase === "over" && s.tiePending) {
      game.phase = "over"; game.tiePending = true; game.turn = -1;
      game.pairs = s.pairs || []; game.bye = s.bye != null ? s.bye : null;
      game.winnerNote = s.winnerNote || "";
      game.honorHTML = doRecord(null); /* نفس uid: تحديث لا تسجيل ثانٍ */
    } else if (mode === "pairs") {
      if (s.phase === "pair-reveal" && s.pairs) {
        game.pairs = s.pairs; game.bye = s.bye != null ? s.bye : null;
        game.pairScored = true; game.phase = "pair-reveal"; game.turn = -1;
      } else {
        setupPairs();
        game.resumeNote = "انقطعت الجولة فتُعاد كتابتها سرًا من أولها — النقاط والبطاقة كما هي.";
      }
    }
    ALAAB_STATS.event("nh", "resumeOk"); render();
  }
  function renderHome(toTop) {
    game = null; err = ""; ALAAB_SOCIAL.homeShown("nh");
    var resume = ALAAB_SOCIAL.loadSnapshot("nh");
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen nh-home">' +
      markHTML(false) +
      '<h1 class="ng-title" tabindex="-1">النصف <span class="acc">الآخر</span></h1>' +
      '<p class="ng-sub">' + (settings.mode === "pairs"
        ? "كل لاعب يشوف كلمة واحدة سرًا، والشريكان يكتبان كلمة الرابط نفسها بنفس الوقت. التطابق من أول محاولة = ٤ نقاط لكل واحد!"
        : "كلمتان مكشوفتان: صاحب الدور يخمّن كلمة الرابط بأعلى النقاط، واللي بعده يسرق إن أخطأ!") + "</p>" +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">' +
      (settings.mode === "pairs" ? "اللاعبون (٢–٨، يتوزعون أزواجًا كل جولة)" : "اللاعبون أو الفرق (٢–٨)") + "</span>" +
      NG.namesHTML(names, 2, 8) + "</div>" +
      NG.chipsHTML("طريقة اللعب", "mode", [["pairs", "👥 أزواج متزامنة"], ["solo", "🧍 فردي وسرقة"]], settings.mode) +
      NG.chipsHTML(settings.mode === "pairs" ? "عدد الجولات" : "عدد الأزواج", "rounds", [[5, "٥ قصيرة"], [6, "٦"], [8, "٨"], [12, "١٢"]], settings.rounds) +
      NG.chipsHTML(settings.mode === "pairs" ? "وقت الكتابة" : "وقت المحاولة", "timer", [[20, "٢٠ ث"], [30, "٣٠ ث"], [0, "بدون وقت"]], settings.timer) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row nh-cta">' + (resume ? '<button type="button" class="ng-btn big" data-a="resume" data-remote-first data-nav-first>▶ كمّلوا اللعبة المنقطعة</button>' : "") +
      '<button type="button" class="ng-btn big" data-a="start"' + (resume ? "" : " data-remote-first data-nav-first") + '>▶ ابدأوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد يتنقّل بشاشات سرية · الأزواج أمتع بـ٤–٦ لاعبين · بنك ' + NG.arNum(bank().length) + " زوجًا</p></section></div>";
    /* التركيز التلقائي على «ابدأوا» كان يمرّر الصفحة ويخفي العنوان والشرح
       عند الفتح: نرجع للأعلى ونركّز أول شريحة وضع (مرئية، والأسهم تكمل
       منها؛ تركيز العنوان تسرقه وحدة الريموت نحو الزر الأساسي) */
    if (toTop) {
      var fixTop = function () { setTimeout(function () {
        window.scrollTo(0, 0);
        var t = app.querySelector('[data-k="mode"]');
        if (t) try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
      }, 80); };
      /* وحدة الريموت تركّز الزر الأساسي عند DOMContentLoaded — بعدها نصلح */
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fixTop);
      else fixTop();
    }
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li><b>👥 أزواج متزامنة:</b> كل جولة زوج كلمات واحد لكل الأزواج (مثل: قهوة + تمر)، لكن كل لاعب يشوف <b>كلمة واحدة فقط</b> سرًا ويكتب كلمة الرابط اللي يتوقع شريكه يكتبها بنفس الوقت — دون كلام!</li>" +
      "<li>تطابقت الكلمتان من أول محاولة = <b>٤ نقاط لكل واحد</b> (حتى لو رابطكم خارج القائمة). كتبتما رابطين مقبولين مختلفين = نقطتان. ولا هذا ولا ذاك؟ محاولة ثانية والكلمتان مكشوفتان مع تلميح: تطابق = نقطتان.</li>" +
      "<li>الشركاء يتغيّرون كل جولة، وعند عدد فردي واحد ينتظر حكمًا ويدخل الجولة الجاية. كلمة تطابق كررتها من جولة سابقة ما تُحسب تطابقًا — جدّدوا. وبلاعبين اثنين الأزواج تعاونية: نقاطكما وحدة والهدف أعلى معدل بالجولة.</li>" +
      "<li><b>🧍 فردي وسرقة:</b> الكلمتان مكشوفتان وصاحب الدور يكتب الرابط = ٣ نقاط، أخطأ فاللي بعده يسرق بنقطتين، ثم محاولة أخيرة بالتلميح بنقطة.</li>" +
      "<li>لكل زوج روابط مقبولة متعددة، والإملاء متسامح (همزات، تاء مربوطة، «ال» التعريف، وخطأ حرف واحد). رابط ذكي غير موجود بالقائمة؟ زر «احسبوها صح» بقرار الجميع.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first data-remote-safe data-nav-first>فهمت — يلا</button></div></section></div>';
  }
  function newPair() {
    game.card = game.deck.next();
    err = ""; game.resumeNote = "";
    if (game.mode === "pairs") {
      game.pairScored = false;
      setupPairs();
    } else {
      /* إزاحة بادئ عشوائية: بلا إزاحة كان الدور الزائد (جولات لا تقبل
         القسمة على العدد) يذهب دائمًا للمقاعد الأولى كل مباراة */
      game.turn = ((game.turnOff || 0) + game.round - 1) % game.players.length;
      game.stage = 0; /* 0 أولى ٣ · 1 سرقة ٢ · 2 أخيرة بالتلميح ١ */
      game.tries = []; game.phase = "play";
    }
    ALAAB_STATS.event("nh", "roundStart"); render();
  }
  /* — وضع الأزواج المتزامنة — */
  function setupPairs() {
    var mp = makePairs(game.players.length, game.round, game.pairOff || 0);
    game.bye = mp.bye;
    game.pairs = mp.pairs.map(function (pr) {
      return { a: pr[0], b: pr[1], g1: ["", ""], g2: null, pts: 0, needs2: false };
    });
    game.attempt = 1; game.pairAt = 0; game.side = 0; game.shown = false;
    game.phase = "pair-entry"; game.turn = curWho();
  }
  function curPair() { return game.pairs[game.pairAt]; }
  function curWho() { var pr = curPair(); return game.side === 0 ? pr.a : pr.b; }
  /* خطأ إدخال فارغ بلا إعادة رسم: الرسم كان يصفّر المؤقت فيُستغل بلا حد */
  function showErr(msg) {
    err = msg;
    var el = app.querySelector(".ng-err"); if (el) el.textContent = msg;
  }
  function pairSubmit(timedOut, skipped) {
    if (!game || game.phase !== "pair-entry" || !game.shown) return; /* سباق مؤقت/نقر مكرر */
    var inp = document.getElementById("pair-guess");
    /* «بلا كلمة» تعني بلا كلمة حتى لو فيه نص مكتوب؛ انتهاء الوقت وحده
       يرسل المكتوب كما هو */
    var g = skipped ? "" : (inp ? inp.value.trim() : "");
    if (!timedOut && !g) { showErr("اكتب كلمة الرابط اللي تتوقع شريكك يكتبها، أو مرّروا"); return; }
    if (!once.claim("pair:" + game.uid + ":" + game.round + ":" + game.attempt +
        ":" + game.pairAt + ":" + game.side)) return;
    err = "";
    var pr = curPair();
    if (game.attempt === 1) pr.g1[game.side] = g;
    else { pr.g2 = pr.g2 || ["", ""]; pr.g2[game.side] = g; }
    game.shown = false;
    if (game.side === 0) { game.side = 1; game.turn = curWho(); render(); return; }
    game.side = 0; game.pairAt++;
    while (game.pairAt < game.pairs.length && game.attempt === 2 && !curPair().needs2) game.pairAt++;
    if (game.pairAt >= game.pairs.length) return finishAttempt();
    game.turn = curWho(); render();
  }
  /* كلمة تطابق استعملها أحد الشريكين بجولة سابقة لا تمنح نقاط التطابق:
     اتفاق مسبق على كلمة ثابتة («حلو» كل جولة) كان يضمن ٤ نقاط بلا لعب.
     تبقى نقاط الرابطين المقبولين إن كانت رابطًا فعليًا. */
  function scorePair(pr, g, attempt) {
    var pts = pairScore(g[0], g[1], game.card.links, attempt);
    pr.repeat = false;
    if (pts >= 2 && matchGuess(g[0], g[1])) {
      var w = NG.norm(g[0]), used = game.usedWords || [];
      var seen = [pr.a, pr.b].some(function (pi) {
        return (used[pi] || []).indexOf(w) >= 0;
      });
      if (seen) {
        pr.repeat = true;
        pts = (linkOk(g[0], game.card.links) && linkOk(g[1], game.card.links))
          ? (attempt === 1 ? 2 : 1) : 0;
      }
    }
    return pts;
  }
  function finishAttempt() {
    if (game.attempt === 1) {
      var any = false;
      game.pairs.forEach(function (pr) {
        pr.pts = scorePair(pr, pr.g1, 1);
        pr.needs2 = pr.pts === 0;
        if (pr.needs2) any = true;
      });
      if (any) {
        game.attempt = 2; game.pairAt = 0; game.side = 0; game.shown = false;
        while (game.pairAt < game.pairs.length && !curPair().needs2) game.pairAt++;
        game.turn = curWho(); NG.SFX.tap(); render(); return;
      }
    } else {
      game.pairs.forEach(function (pr) {
        if (pr.g2) pr.pts = scorePair(pr, pr.g2, 2);
      });
    }
    if (!game.pairScored && once.claim("pairscore:" + game.uid + ":" + game.round)) {
      game.pairScored = true;
      var anyPts = false;
      game.pairs.forEach(function (pr) {
        game.players[pr.a].points += pr.pts;
        game.players[pr.b].points += pr.pts;
        if (pr.pts > 0) {
          anyPts = true;
          game.players[pr.a].scored++; game.players[pr.b].scored++;
          if (pr.pts >= 4) { game.players[pr.a].big++; game.players[pr.b].big++; }
        }
      });
      if (anyPts) NG.SFX.good(); else NG.SFX.bad();
    }
    /* تسجيل كلمات الجولة: تكرارها لاحقًا لا يمنح تطابقًا (scorePair) */
    game.usedWords = game.usedWords || [];
    game.pairs.forEach(function (pr) {
      [[pr.a, 0], [pr.b, 1]].forEach(function (x) {
        var words = [pr.g1[x[1]], pr.g2 ? pr.g2[x[1]] : ""];
        game.usedWords[x[0]] = game.usedWords[x[0]] || [];
        words.forEach(function (w) {
          var nw = NG.norm(w || "");
          if (nw && game.usedWords[x[0]].indexOf(nw) < 0) game.usedWords[x[0]].push(nw);
        });
      });
    });
    game.phase = "pair-reveal"; game.turn = -1;
    ALAAB_STATS.event("nh", "roundComplete"); render();
  }
  function stageInfo() {
    if (game.stage === 0) return { who: game.turn, pts: 3, label: "المحاولة الأولى" };
    if (game.stage === 1) return { who: (game.turn + 1) % game.players.length, pts: 2, label: "فرصة السرقة" };
    return { who: game.turn, pts: 1, label: "المحاولة الأخيرة مع التلميح" };
  }
  function settle(ok, who, pts, guess) {
    if (!game || game.phase !== "play") return;
    if (!once.claim("settle:" + game.uid + ":" + game.round)) return;
    game.lastOk = ok; game.lastWho = who; game.lastPts = ok ? pts : 0; game.lastGuess = guess || "";
    if (ok) {
      game.players[who].points += pts; game.players[who].solves++;
      if (pts >= 3) game.players[who].first++;
      NG.SFX.good();
    } else NG.SFX.bad();
    game.phase = "reveal"; ALAAB_STATS.event("nh", "roundComplete"); render();
  }
  function submit(timedOut, skipped) {
    if (!game || game.phase !== "play") return; /* سباق مؤقت/نقر مكرر */
    var inp = document.getElementById("guess");
    var g = skipped ? "" : (inp ? inp.value.trim() : ""); /* «مرّروا» لا تحسب المكتوب */
    var st = stageInfo();
    if (!timedOut && !g) { showErr("اكتب الكلمة الرابطة أو مرّروا"); return; }
    if (!once.claim("solo:" + game.uid + ":" + game.round + ":" + game.stage)) return;
    err = "";
    if (g && linkOk(g, game.card.links)) return settle(true, st.who, st.pts, g);
    game.tries.push({ who: st.who, text: g || (skipped ? "مرّروا" : "⏱ انتهى الوقت") });
    if (game.stage >= 2 || game.players.length < 2) return settle(false, st.who, 0, g);
    game.stage++; NG.SFX.bad(); render();
  }
  /* التعادل/الصفر: لا فائز ولا لقب فردي عند تعادل الكل أو صفر الكل،
     والصدارة المشتركة تُحسم بجولة فاصلة أو بالإحصاء أو تبقى مشتركة */
  function endInfo() {
    return NG.tieInfo(game.players.map(function (x) { return { name: x.name, score: x.points }; }));
  }
  function doRecord(winner) {
    var ei = endInfo(), awards = [];
    if (ei.best > 0 && !ei.allTied) awards.push({
      icon: "🧩", title: game.mode === "pairs" ? "أقرب عقل" : "أسرع رابط",
      who: winner ? winner.name : ei.leaders.map(function (x) { return x.name; }).join(" و "),
      note: NG.arNum(ei.best) + " نقطة" });
    return NG.record("nh", game.uid,
      game.players.map(function (x) { return { name: x.name, score: x.points }; }),
      { winner: winner ? winner.name : null, awards: awards });
  }
  function finalize(winner, note, shared) {
    game.tiePending = false; game.tieNote = note || "";
    if (winner && note) game.winnerNote = winner.name + " حسمها وفاز! 🧩";
    game.honorHTML = doRecord(winner); /* نفس uid: يحدّث التسجيل المؤقت عند الحسم */
    if (winner) ALAAB_SOCIAL.winner("nh", winner.name);
    else if (shared) endInfo().leaders.forEach(function (x) { ALAAB_SOCIAL.winner("nh", x.name); });
    ALAAB_SOCIAL.clearSnapshot("nh");
    if (endInfo().best > 0) NG.SFX.fanfare();
  }
  function settleTieShare() {
    if (game && game.phase === "over" && game.tiePending)
      finalize(null, "🤝 تعادل — الفوز مشترك بين " +
        endInfo().leaders.map(function (x) { return x.name; }).join(" و "), true);
  }
  function endGame() {
    if (!once.claim("end:" + game.uid + ":" + game.round)) return;
    game.phase = "over"; game.tieNote = "";
    ALAAB_STATS.event("nh", "complete");
    var ei = endInfo();
    var leader = ei.leaders.length === 1
      ? game.players.filter(function (x) { return x.name === ei.leaders[0].name; })[0] : null;
    if (ei.best <= 0) {
      game.winnerNote = "صفر الكل… ما انربطت ولا مرة — ما فيه فائز هالمرة 🤷";
      finalize(null, "", false);
    } else if (leader) {
      game.winnerNote = "🏆 فاز " + leader.name + " بـ" + NG.arNum(ei.best) + " نقطة — اكتملت الصورة!";
      finalize(leader, "", false);
    } else if (game.mode === "pairs" && game.players.length === 2) {
      /* لاعبان أزواج: النقاط متطابقة حتمًا — حكم تعاوني بالمعدل لا «تعادل» */
      var avg = ei.best / Math.max(1, game.totalRounds || settings.rounds);
      game.winnerNote = (avg >= 3 ? "🧠 عقول متطابقة! " : avg >= 2 ? "🎉 رابط قوي! " :
        avg >= 1 ? "🧩 انربطت أكثر من مرة — " : "💨 لسه تتعرفون على عقول بعض — ") +
        "جمعتما " + NG.arNum(ei.best) + " نقطة لكل واحد من " +
        NG.arNum(game.totalRounds || settings.rounds) + " جولات";
      finalize(null, "", false);
    } else if (ei.allTied) {
      game.winnerNote = "تعادل الكل بـ" + NG.arNum(ei.best) + " نقطة — عقول متقاربة، ما فيه فائز فردي!";
      finalize(null, "", false);
    } else {
      game.winnerNote = "تعادل على الصدارة: " +
        ei.leaders.map(function (x) { return x.name; }).join(" و ") + " بـ" + NG.arNum(ei.best) + " نقطة";
      game.tiePending = true;
      game.honorHTML = doRecord(null); /* مؤقت مشترك، يُحدَّث عند الحسم */
      NG.SFX.good();
    }
    render();
  }
  function render() {
    if (!game) return renderHome();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.phase === "play") {
      var st = stageInfo();
      h += '<section class="ng-screen nh-entry">' + scorebar() +
        '<span class="nh-cat">' + NG.esc(game.card.cat) + "</span>" +
        '<p class="ng-kicker">' + st.label + " (" + NG.arNum(st.pts) +
        (st.pts === 1 ? " نقطة" : " نقاط") + ") — دور " + NG.esc(game.players[st.who].name) + "</p>" +
        '<div class="ng-pair"><span class="word">' + NG.esc(game.card.a) + '</span><span class="plus">+</span>' +
        '<span class="word">' + NG.esc(game.card.b) + '</span><span class="plus">=</span>' +
        '<span class="word missing" role="img" aria-label="كلمة الرابط">؟</span></div>' +
        (game.stage === 2 ? '<p class="ng-sub">💡 تلميح: ' + NG.esc(game.card.hint) + "</p>" : "") +
        (game.tries.length ? '<p class="ng-hint">محاولات سابقة: ' + game.tries.map(function (t) {
          return NG.esc(game.players[t.who].name) + ": «" + NG.esc(t.text) + "»"; }).join(" · ") + "</p>" : "") +
        (settings.timer ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(settings.timer) + "</span>" : "") +
        '<div class="ng-card"><input class="ng-input" id="guess" maxlength="40" autocomplete="off" placeholder="الكلمة الرابطة…" aria-label="الكلمة الرابطة">' +
        '<p class="ng-err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="guess-ok" data-remote-first data-nav-first>🧩 هذا الرابط</button>' +
        '<button type="button" class="ng-btn ghost" data-a="guess-skip">مرّروا</button></div></div></section>';
    } else if (game.phase === "pair-entry") {
      /* شاشة واحدة لكل إدخال: تمرير وكشف بنفس الشاشة (لا شاشة وسيطة منفصلة) */
      var pr = curPair(), who = curWho(), partner = game.side === 0 ? pr.b : pr.a;
      var myWord = game.side === 0 ? game.card.a : game.card.b;
      h += '<section class="ng-screen nh-entry">' + scorebar() +
        '<span class="nh-cat">' + NG.esc(game.card.cat) + "</span>" +
        '<p class="ng-kicker">' +
        (game.attempt === 1
          ? "المحاولة الأولى — تطابق = ٤ نقاط لكل واحد"
          : "المحاولة الثانية: الكلمتان مكشوفتان — تطابق = نقطتان") +
        " · زوج " + NG.arNum(game.pairAt + 1) + " من " + NG.arNum(game.pairs.length) + "</p>";
      if (!game.shown) {
        h += markHTML(true) +
          '<p class="ng-kicker">مرّروا الجهاز إلى</p>' +
          '<h2 class="ng-pass-name">' + NG.esc(game.players[who].name) + "</h2>" +
          (game.resumeNote && game.pairAt === 0 && game.side === 0 && game.attempt === 1
            ? '<p class="ng-sub">' + NG.esc(game.resumeNote) + "</p>" : "") +
          (game.bye != null && game.pairAt === 0 && game.side === 0 && game.attempt === 1
            ? '<p class="ng-sub">⏳ ' + NG.esc(game.players[game.bye].name) +
              " ينتظر هالجولة حكمًا ويدخل الجولة الجاية</p>" : "") +
          '<p class="ng-sub">' + (game.attempt === 1
            ? "بتشوف كلمتك وحدها وتكتب الرابط اللي تتوقع شريكك " + NG.esc(game.players[partner].name) +
              " يكتبه بنفس الوقت — لا تقولها بصوت عالٍ!"
            : "الكلمتان مكشوفتان لك الآن، واكتب الرابط اللي تتوقع شريكك " +
              NG.esc(game.players[partner].name) + " يكتبه") + "</p>" +
          '<button type="button" class="ng-btn big" data-a="pair-show" data-remote-first data-nav-first>أنا ' +
          NG.esc(game.players[who].name) + (game.attempt === 1 ? " — ورّني كلمتي" : " — يلا أكتب") + "</button>" +
          '<p class="ng-hint">الباقون: لا تطالعون الشاشة 🙈</p></section>';
      } else {
        h += (game.attempt === 1
          ? '<div class="ng-pair"><span class="word">' + NG.esc(myWord) + '</span><span class="plus">+</span>' +
            '<span class="word missing" role="img" aria-label="كلمة شريكك المخفية">؟</span></div>' +
            '<p class="ng-sub">شريكك ' + NG.esc(game.players[partner].name) +
            " عنده الكلمة الثانية. اكتب كلمة تربطهما — اللي تتوقع هو بيكتبها الآن.</p>"
          : '<div class="ng-pair"><span class="word">' + NG.esc(game.card.a) + '</span><span class="plus">+</span>' +
            '<span class="word">' + NG.esc(game.card.b) + '</span><span class="plus">=</span>' +
            '<span class="word missing" role="img" aria-label="كلمة الرابط">؟</span></div>' +
            '<p class="ng-sub">💡 تلميح: ' + NG.esc(game.card.hint) + " — اكتب الرابط اللي تتوقع شريكك " +
            NG.esc(game.players[partner].name) + " يكتبه</p>") +
          (settings.timer ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(settings.timer) + "</span>" : "") +
          '<div class="ng-card"><input class="ng-input" id="pair-guess" maxlength="40" autocomplete="off" placeholder="كلمة الرابط…" aria-label="كلمة الرابط">' +
          '<p class="ng-err" role="alert">' + NG.esc(err) + "</p>" +
          '<div class="ng-row"><button type="button" class="ng-btn big" data-a="pair-ok" data-remote-first data-nav-first>🤫 كتبتها — مرّروا</button>' +
          '<button type="button" class="ng-btn ghost" data-a="pair-skip">بلا كلمة</button></div></div></section>';
      }
    } else if (game.phase === "pair-reveal") {
      var best = Math.max.apply(null, game.pairs.map(function (x) { return x.pts; }).concat([0]));
      var allBig = game.pairs.every(function (x) { return x.pts >= 4; });
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-verdict">' + (allBig ? "🎉 تطابقت العقول من أول محاولة!"
          : best >= 4 ? "🎉 فيه زوج تطابق من أول محاولة!"
          : best > 0 ? "🧩 انربطت!" : "💨 ما تطابقت هالمرة") + "</p>" +
        '<div class="ng-pair"><span class="word">' + NG.esc(game.card.a) + '</span><span class="plus">+</span>' +
        '<span class="word">' + NG.esc(game.card.b) + "</span></div>" +
        linksHTML(game.card.links) +
        '<div class="nh-results">' + game.pairs.map(function (x, i) {
          var fin = x.g2 || x.g1;
          return '<div class="nh-result ' + (x.pts > 0 ? "hit" : "miss") + '">' +
            '<div class="who"><span>' + NG.esc(game.players[x.a].name) + " + " +
            NG.esc(game.players[x.b].name) + '</span><span class="pts">' +
            (x.pts > 0 ? "+" + NG.arNum(x.pts) + " لكل واحد" : "بلا نقاط") + "</span></div>" +
            '<div class="gs"><span class="g">' + NG.esc(fin[0] || "—") + '</span><span aria-hidden="true">·</span>' +
            '<span class="g">' + NG.esc(fin[1] || "—") + "</span>" +
            (x.g2 ? '<span class="g2">أولى: «' + NG.esc(x.g1[0] || "—") + "» / «" +
              NG.esc(x.g1[1] || "—") + "»</span>" : "") +
            (x.repeat ? '<span class="g2">🔁 كلمة مكررة من جولة سابقة — التطابق ما يُحسب</span>' : "") +
            "</div>" +
            (x.pts === 0 && fin[0] && fin[1]
              ? '<button type="button" class="ng-btn ghost small" data-a="pair-override" data-v="' + i +
                '">✔ احسبوها صح (رابط ذكي: +١ لكل واحد)</button>' : "") + "</div>";
        }).join("") + "</div>" +
        (game.bye != null ? '<p class="ng-hint">⏳ ' + NG.esc(game.players[game.bye].name) +
          " كان الحكم هالجولة</p>" : "") +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="next" data-remote-first data-nav-first>' +
        (game.round >= (game.totalRounds || settings.rounds) ? "🏁 النتيجة النهائية" : "الجولة الجاية ←") + "</button>" +
        '<button type="button" class="ng-btn ghost small" data-a="report">🚩 بلّغ عن الزوج</button></div></section>';
    } else if (game.phase === "reveal") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-verdict">' + (game.lastOk
          ? "🎉 ربطها " + NG.esc(game.players[game.lastWho].name) + " بـ«" + NG.esc(game.lastGuess) + "» (+" + NG.arNum(game.lastPts) + ")"
          : "💨 ما انربطت هالمرة") + "</p>" +
        '<div class="ng-pair"><span class="word">' + NG.esc(game.card.a) + '</span><span class="plus">+</span>' +
        '<span class="word">' + NG.esc(game.card.b) + "</span></div>" +
        linksHTML(game.card.links) +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="next" data-remote-first data-nav-first>' +
        (game.round >= (game.totalRounds || settings.rounds) ? "🏁 النتيجة النهائية" : "الزوج الجاي ←") + "</button>" +
        (!game.lastOk && game.tries.length &&
          game.tries[game.tries.length - 1].text.indexOf("⏱") !== 0 &&
          game.tries[game.tries.length - 1].text !== "مرّروا"
          ? '<button type="button" class="ng-btn ghost" data-a="override">✔ احسبوها صح (رابط ذكي)</button>' : "") +
        '<button type="button" class="ng-btn ghost small" data-a="report">🚩 بلّغ عن الزوج</button></div></section>';
    } else if (game.phase === "over") {
      h += '<section class="ng-screen">' + markHTML(true) +
        '<p class="ng-verdict">' + NG.esc(game.winnerNote || "اكتملت الصورة!") + "</p>" +
        (game.tiePending
          ? NG.tiePanelHTML(endInfo().leaders.map(function (x) { return x.name; }),
              { round: (game.tbr || 0) < 3, roundLabel: "جولة فاصلة",
                stat: game.mode === "pairs" ? "أكثر تطابق من أول محاولة" : "أكثر روابط صحيحة" })
          : NG.tieNoteHTML(game.tieNote)) +
        NG.standingsHTML(game.players.map(function (p) { return { name: p.name, score: p.points }; }), "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first data-remote-safe data-nav-first>🔁 لعبة ثانية</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    var sn = snap(); if (sn) ALAAB_SOCIAL.saveSnapshot("nh", sn);
    if (game.phase === "play" || (game.phase === "pair-entry" && game.shown)) {
      var inp = document.getElementById(game.phase === "play" ? "guess" : "pair-guess");
      if (inp) inp.focus();
      if (settings.timer) stopTimer = NG.timer(settings.timer, function (left) {
        var el = document.getElementById("timer");
        if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 5); }
      }, function () {
        if (!game) return;
        if (game.phase === "play") { submit(true); guard.shield(); }
        else if (game.phase === "pair-entry" && game.shown) { pairSubmit(true); guard.shield(); }
      });
    }
    NG.focusFirst(app);
  }
  function startGame(replay) {
    if (!replay) {
      names = NG.readNames(app);
      err = NG.validateNames(names, 2);
      if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; return; }
      names = names.map(function (n) { return n.trim(); }); NG.saveNames(names);
    }
    if (!bank().length) {
      err = (ALAAB_CONTENT.bankWarning("nh") || {}).reason || "بنك النصف الآخر فارغ — راجعوا لوحة التحكم";
      var el1 = document.getElementById("err"); if (el1) el1.textContent = err; else renderHome();
      return;
    }
    game = { uid: NG.uid("nh"), mode: settings.mode,
      deck: NG.deck("nh_used_v1", bank(), function (x) { return x.id; }),
      players: ensureStats(names.map(function (n) { return { name: n, points: 0 }; })),
      round: 1, totalRounds: (settings.mode === "pairs" && names.length % 2 === 1) ? Math.max(names.length, Math.round(settings.rounds / names.length) * names.length) : settings.rounds, /* فردي: مضاعف العدد (تجربة 24) */ tbr: 0, tiePending: false,
      pairOff: Math.floor(Math.random() * (names.length % 2 ? names.length : names.length - 1)),
      turnOff: Math.floor(Math.random() * names.length),
      phase: "play", resumeNote: "", usedWords: [] };
    if (replay) { ALAAB_STATS.event("nh", "replay"); ALAAB_STATS.event("nh", "continue"); } else ALAAB_SOCIAL.started("nh");
    newPair();
  }
  function onClick(e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a"), v = b.getAttribute("data-v");
    if (a === "chip") {
      if (NG.readNames(app).length) names = NG.readNames(app);
      var k = b.getAttribute("data-k"); settings[k] = k === "mode" ? v : +v;
      if (k === "sound") NG.setSound(settings.sound);
      NG.Store.set(SKEY, settings); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "how") return renderHow();
    if (a === "home") { settleTieShare(); return renderHome(true); }
    if (a === "resume") return resumeGame();
    if (a === "start") { if (ALAAB_SOCIAL.loadSnapshot("nh")) ALAAB_STATS.event("nh", "abandon"); ALAAB_SOCIAL.clearSnapshot("nh"); return startGame(false); }
    if (a === "again") { settleTieShare(); return startGame(true); }
    if (!game) return;
    if (a === "tie-round" && game.phase === "over" && game.tiePending && (game.tbr || 0) < 3) {
      game.tbr = (game.tbr || 0) + 1;
      game.totalRounds = (game.totalRounds || settings.rounds) + 1;
      game.tiePending = false; game.round++; newPair(); return;
    }
    if (a === "tie-stat" && game.phase === "over" && game.tiePending) {
      var leaders = game.players.filter(function (x) { return x.points === endInfo().best; });
      var crit = game.mode === "pairs"
        ? [{ label: "تطابقات من أول محاولة", get: function (x) { return x.big || 0; } },
           { label: "جولات سجّل فيها نقاطًا", get: function (x) { return x.scored || 0; } }]
        : [{ label: "روابط صحيحة", get: function (x) { return x.solves || 0; } },
           { label: "حسم من أول محاولة", get: function (x) { return x.first || 0; } }];
      var d = NG.decideTie(leaders, function (x) { return x.name; }, crit);
      finalize(d.winner, d.note, !d.winner); render(); return;
    }
    if (a === "tie-share" && game.phase === "over" && game.tiePending) {
      settleTieShare(); render(); return;
    }
    if (a === "guess-ok") submit(false);
    else if (a === "guess-skip") { ALAAB_STATS.event("nh", "skip"); submit(true, true); }
    else if (a === "pair-show") { game.shown = true; err = ""; render(); }
    else if (a === "pair-ok") pairSubmit(false);
    else if (a === "pair-skip") { ALAAB_STATS.event("nh", "skip"); pairSubmit(true, true); }
    else if (a === "pair-override" && game.phase === "pair-reveal") {
      var pr = game.pairs[+v];
      if (pr && pr.pts === 0 &&
          once.claim("poverride:" + game.uid + ":" + game.round + ":" + v)) {
        pr.pts = 1;
        game.players[pr.a].points += 1; game.players[pr.a].scored++;
        game.players[pr.b].points += 1; game.players[pr.b].scored++;
        NG.SFX.good(); render();
      }
    }
    else if (a === "override" && game.phase === "reveal" && !game.lastOk &&
        game.tries.length) {
      if (!once.claim("override:" + game.uid + ":" + game.round)) return;
      var t = game.tries[game.tries.length - 1];
      var pts = game.tries.length === 1 ? 3 : game.tries.length === 2 ? 2 : 1;
      game.players[t.who].points += pts; game.players[t.who].solves++;
      if (pts >= 3) game.players[t.who].first++;
      game.lastOk = true; game.lastWho = t.who; game.lastPts = pts; game.lastGuess = t.text;
      NG.SFX.good(); render();
    }
    else if (a === "report") {
      ALAAB_CONTENT.report("nh", game.card.id, "بلاغ من لعبة النصف الآخر", game.card.a + " + " + game.card.b);
      b.textContent = "✅ وصل البلاغ"; b.disabled = true;
    }
    else if (a === "next" && (game.phase === "reveal" || game.phase === "pair-reveal")) {
      if (!once.claim("next:" + game.uid + ":" + game.round)) return;
      ALAAB_STATS.event("nh", "continue");
      if (game.round >= (game.totalRounds || settings.rounds)) endGame();
      else { game.round++; newPair(); }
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
    if (e.key === "Enter" && (e.target.id === "guess" || e.target.id === "pair-guess")) {
      e.preventDefault();
      var b = app.querySelector(e.target.id === "guess" ? '[data-a="guess-ok"]' : '[data-a="pair-ok"]');
      if (b) b.click();
    }
  });
  ALAAB_SOCIAL.watchInterrupt("nh", snap);
  renderHome(true);
  window.__nisf = { linkOk: linkOk, matchGuess: matchGuess, pairScore: pairScore,
    makePairs: makePairs, snap: snap, endInfo: endInfo,
    game: function () { return game; }, bank: bank };
})();
