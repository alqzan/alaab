/* «المزاد» — وضع داخل «ورّط خويك» لا بطاقة مستقلة (نفس قلب المزايدة على عدد
   عناصر فئة بوقت محدد؛ الفرق: المزايد يسمّي بنفسه ويزايد على الوقت أيضًا).
   مزايدة علنية بالتناوب: ارفع العدد أو قصّر الوقت، أو انسحب. آخر مزايد ينفّذ. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر"];
  var SKEY = "mz_settings_v1";
  /* إعدادات لوحة التحكم (admin.html) تتغلب على المحلية إن ضُبطت: جولات/مؤقت/لاعبون */
  var adminSet = (window.ALAAB_CONTENT && ALAAB_CONTENT.gameSettings("mz")) || {};
  var settings = Object.assign({ rounds: 6, level: "all", sound: 1 }, NG.Store.get(SKEY, {}),
    adminSet.rounds ? { rounds: adminSet.rounds } : {});
  NG.setSound(settings.sound);
  var names = NG.savedNames(adminSet.players || 4, DEFAULTS);
  var game = null, stopTimer = null, err = "";
  /* حماية النقر المزدوج/السريع (2.04): درع ٣٠٠ms بعد كل تقدّم يصدّ النقرة
     الثانية الواقعة على الزر الجديد تحت الإصبع (كشف سر/تخطي كشف/صفقة ثانية)،
     وقفل للنقرات الاصطناعية المتكررة — نفس نمط عقلية/تلميح/النصف. */
  var guard = NG.transitionGuard(app);
  var ADV = ["bid", "pass", "skip-round", "add", "strike", "giveup", "confirm", "back-name", "next", "start", "again", "resume", "discard", "home", "how"];
  /* مؤقت اللوحة = سقف وقت المزايدة الافتتاحي */
  var TIMES = [90, 60, 45, 30].filter(function (t) { return !adminSet.timer || t <= adminSet.timer; });
  if (!TIMES.length) TIMES = [30];

  function bank(level) {
    var lv = level || settings.level;
    var src = (window.MZAD_BANK || []).filter(function (x) {
      /* «سهل ومتوسط» كانت تعطي متوسط فقط (قيمة easy لا تطابق «سهل»)،
         و«خبير» وحدها ٣ فئات فتسقط لاحتياطي البنك كله؛ الآن صعب+خبير */
      if (lv === "easy") return x.level === "سهل" || x.level === "متوسط";
      if (lv === "خبير") return x.level === "صعب" || x.level === "خبير";
      return lv === "all" || x.level === lv; });
    return ALAAB_CONTENT.filterBank("mz", src.length >= 8 ? src : window.MZAD_BANK, function (x) { return x.id; },
      function (x, orig) { return { id: x.id, cat: x.title, prompt: x.body || x.title,
        examples: orig ? orig.examples : [], cap: Math.max(5, Math.min(40, +x.answer || 15)),
        level: orig ? orig.level : "مخصص" }; });
  }
  /* مكافأة الوقت نسبة من العدد لا رقم ثابت: الثابتة جعلت ٣ إجابات في ٣٠ث
     = ٩ نقاط أغلى من ٨ في ٩٠ث، فتقصير الوقت على عدد تافه يهيمن على
     رفع العدد. الآن ٦٠ث:+٢٥٪، ٤٥ث:+٥٠٪، ٣٠ث:+٧٥٪ من العدد (عند ٨ = القديم) */
  function timeBonus(sec, count) {
    var rate = sec <= 30 ? 0.75 : sec <= 45 ? 0.5 : sec <= 60 ? 0.25 : 0;
    return Math.round((count == null ? 8 : count) * rate);
  }
  /* عقوبة فشل متدرجة: الثابتة +٢ جعلت المبالغة للسقف مهيمنة (مكسب حتى ٢٦
     مقابل خسارة نسبية ٢، يكفي نجاح ٧٪؛ محاكاة docs/v208/19-mzad-sim.js).
     الآن كل منافس +ربع قيمة المزايدة بحد أدنى ٢، فعتبة التعادل ≈٢٠٪ دائمًا */
  function failPenalty(bid) { return Math.max(2, Math.ceil((bid.count + timeBonus(bid.sec, bid.count)) / 4)); }
  /* مزايدة صالحة: عدد أكبر، أو نفس العدد بوقت أقصر؛ ولا تتجاوز سقف الفئة */
  function validBid(cur, count, sec, cap) {
    if (count < 1 || count > cap || TIMES.indexOf(sec) < 0) return false;
    if (!cur) return true;
    return count > cur.count || (count === cur.count && sec < cur.sec);
  }
  /* إعدادات المباراة مجمّدة عند البدء وفي اللقطة (P1-4): الجولات والصعوبة */
  function totalRounds() { return game && game.totalRounds ? game.totalRounds : settings.rounds; }
  /* نقاط اللاعبين فقط — الجولة/الدور/الوقت/المطلوب في شريط .al-hud فوقها */
  function scorebar() {
    return '<div class="ng-scorebar">' + game.players.map(function (p, i) {
        return '<span class="ng-score-pill' + ((i === game.turn && game.phase === "bid") || (i === game.bidder && game.phase === "name") ? " turn" : "") + '">' +
          NG.esc(p.name) + " <b>" + NG.arNum(p.points) + "</b></span>";
      }).join("") + "</div>";
  }
  /* شريط اللعب الموحّد لكل مرحلة (المطلوب/الدور/الوقت/الإجابات/الجولة/التالي) */
  function hud() {
    var ph = game.phase, left = function (at, cap) {
      return Math.max(0, Math.min(cap, Math.ceil(((at || Date.now() + cap * 1000) - Date.now()) / 1000)));
    };
    var o = { round: NG.arNum(game.round) + "/" + NG.arNum(totalRounds()) };
    if (ph === "bid") { o.task = game.bid ? "زايدوا أو انسحبوا" : "افتحوا المزاد";
      o.turn = game.players[game.turn].name; o.timeId = "bidtimer";
      o.timeVal = NG.arNum(left(game.bidEndsAt, 20)); o.timeUrgent = left(game.bidEndsAt, 20) <= 10;
      if (game.bid) { o.scoreLabel = "المزايدة"; o.score = NG.arNum(game.bid.count) + " في " + NG.arNum(game.bid.sec) + "ث"; } }
    else if (ph === "name") { o.task = "سمّوا الإجابات قبل الوقت";
      o.turn = game.players[game.bidder].name; o.timeId = "timer";
      o.timeVal = NG.arNum(left(game.endsAt, game.bid.sec)); o.timeUrgent = left(game.endsAt, game.bid.sec) <= 10;
      o.scoreLabel = "الإجابات"; o.score = NG.arNum(validAnswers()) + "/" + NG.arNum(game.bid.count); }
    else if (ph === "review") { o.task = "الحكّام يعتمدون الحكم";
      o.turn = game.players[game.bidder].name;
      o.scoreLabel = "الإجابات"; o.score = NG.arNum(validAnswers()) + "/" + NG.arNum(game.bid.count); }
    else if (ph === "reveal") { o.task = game.lastOk ? "وفّى بالمزايدة" : "ما وفّى بالمزايدة";
      o.turn = game.players[game.bidder].name;
      o.nextA = "next"; o.nextLabel = game.round >= totalRounds() ? "النتيجة النهائية ←" : "الجولة الجاية ←"; }
    return NG.hud(o);
  }
  function cardHTML() {
    return '<div class="ng-card"><p class="ng-kicker">الفئة · ' + NG.esc(game.card.level) + '</p>' +
      '<p class="ng-big-word">' + NG.esc(game.card.cat) + "</p>" +
      '<p class="ng-hint">' + NG.esc(game.card.prompt) +
      (game.card.examples.length ? " — مثالان لا يُحسبان: " + NG.esc(game.card.examples.join("، ")) : "") +
      " · السقف " + NG.arNum(game.card.cap) + "</p></div>";
  }
  function snap() {
    if (!game || game.phase === "over") return null;
    return { players: game.players, round: game.round, totalRounds: totalRounds(),
      level: game.level || settings.level, card: game.card, bid: game.bid, skips: game.skips || 0,
      bidder: game.bidder, alive: game.alive, turn: game.turn, answers: game.answers, off: game.off || 0,
      endsAt: game.endsAt || 0, bidEndsAt: game.bidEndsAt || 0, leftMs: game.leftMs || 0,
      phase: game.phase, lastOk: game.lastOk };
  }
  function resumeGame() {
    var s = ALAAB_SOCIAL.loadSnapshot("mz");
    var bad = !s || !Array.isArray(s.players) || s.players.length < 2 || s.players.length > 8 ||
      !s.card || !s.card.cat || !(+s.card.cap >= 1) ||
      s.players.some(function (p) { return !p || !String(p.name || "").trim(); });
    if (bad) { ALAAB_STATS.event("mz", "resumeFail"); ALAAB_SOCIAL.clearSnapshot("mz");
      err = "ما قدرنا نستأنف — ابدأوا من جديد"; renderHome(); return; }
    names = s.players.map(function (p) { return String(p.name).slice(0, 24); });
    var alive = (Array.isArray(s.alive) ? s.alive : []).filter(function (i, ix, a) {
      return i >= 0 && i < s.players.length && a.indexOf(i) === ix; });
    if (!alive.length) alive = s.players.map(function (_, i) { return i; });
    var bid = s.bid && +s.bid.count >= 1 && TIMES.indexOf(+s.bid.sec) >= 0 ?
      { count: Math.min(+s.card.cap, +s.bid.count), sec: +s.bid.sec } : null;
    var bidder = bid && s.bidder >= 0 && s.bidder < s.players.length ? s.bidder : -1;
    if (!bid) bidder = -1;
    var phase = s.phase === "reveal" && bid ? "reveal" : s.phase === "review" && bid ? "review" : s.phase === "name" && bid ? "name" : "bid";
    /* لقطات قديمة: التسمية حُفظت «bid» وباقٍ واحد، والانسحاب بعدها كان يفرّغ
       alive ويكسر الرسم؛ وبشكل عام باقٍ واحد مع مزايدة = تسمية لا مزايدة */
    if (phase === "bid" && bid && alive.length === 1) phase = "name";
    if (phase === "name" && alive.indexOf(bidder) < 0) alive = [bidder];
    game = { uid: NG.uid("mz"), totalRounds: s.totalRounds || settings.rounds, level: s.level || settings.level,
      deck: NG.deck("mz_used_v1", bank(s.level), function (x) { return x.id; }),
      players: s.players.map(function (p) { return { name: String(p.name).slice(0, 24), points: +p.points || 0 }; }),
      round: Math.max(1, Math.min(s.totalRounds || settings.rounds, +s.round || 1)),
      card: { id: s.card.id, cat: s.card.cat, prompt: s.card.prompt || s.card.cat,
        examples: Array.isArray(s.card.examples) ? s.card.examples : [], cap: +s.card.cap, level: s.card.level || "" },
      bid: bid, bidder: bidder, alive: alive, off: +s.off || 0,
      turn: alive.indexOf(s.turn) >= 0 ? s.turn : alive[0],
      answers: Array.isArray(s.answers) ? s.answers.filter(function (a) { return a && a.text; }) : [],
      skips: Math.max(0, Math.min(2, +s.skips || 0)), phase: phase, lastOk: s.lastOk,
      endsAt: +s.endsAt || 0, bidEndsAt: +s.bidEndsAt || 0, leftMs: Math.max(0, +s.leftMs || 0) };
    if (phase === "name" && !game.endsAt) game.endsAt = Date.now() + bid.sec * 1000;
    if (phase === "bid" && !game.bidEndsAt) game.bidEndsAt = Date.now() + 20000;
    ALAAB_STATS.event("mz", "resumeOk"); render();
  }
  /* تركيز الريموت على «ابدأوا المزاد» كان يمرّر الرئيسية (sy=528 عند 390
     و277 عند 1920) فيختفي العنوان؛ نعيد الأعلى بعد استقراره ويُلغى بالتفاعل */
  function scrollTopSoon() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", scrollTopSoon, { once: true }); return;
    }
    var timers = [0, 200, 600, 1300].map(function (ms) {
      return setTimeout(function () { window.scrollTo(0, 0);
        var ae = document.activeElement;
        /* v208 ريموت: لا blur يترك BODY (أول سهم يقع بحقل اسم)؛ ركّز أول
           شريحة إعداد مرئية بلا تمرير، والأسهم تكمل منها لابدأوا */
        if (ae && ae.getAttribute && ae.getAttribute("data-a") === "start") {
          var chip = app.querySelector('[data-k="rounds"]');
          if (chip) try { chip.focus({ preventScroll: true }); } catch (e) { chip.focus(); }
          else ae.blur();
        } }, ms);
    });
    function cancel() { timers.forEach(clearTimeout);
      removeEventListener("pointerdown", cancel); removeEventListener("wheel", cancel);
      removeEventListener("keydown", cancel); }
    addEventListener("pointerdown", cancel); addEventListener("wheel", cancel, { passive: true });
    addEventListener("keydown", cancel); setTimeout(cancel, 1600);
  }
  function renderHome(top) {
    game = null; err = ""; ALAAB_SOCIAL.homeShown("mz");
    var resume = ALAAB_SOCIAL.loadSnapshot("mz");
    var keepY = top ? 0 : window.scrollY;
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen ng-home">' +
      /* مطرقة مزاد SVG أصلية بدل إيموجي مهيمن (DESIGN.md) */
      '<svg class="mz-hero" viewBox="0 0 160 120" role="img" aria-label="مطرقة مزاد فوق قاعدة">' +
      '<g transform="rotate(-32 80 52)"><rect x="34" y="18" width="92" height="34" rx="10" fill="#f2b33d"/>' +
      '<rect x="34" y="18" width="18" height="34" rx="9" fill="#92400e"/><rect x="108" y="18" width="18" height="34" rx="9" fill="#92400e"/>' +
      '<rect x="72" y="50" width="16" height="52" rx="8" fill="#fff6e9"/></g>' +
      '<rect x="38" y="104" width="84" height="10" rx="5" fill="#177e89"/></svg>' +
      '<h1 class="ng-title">المزاد</h1>' +
      '<p class="ng-sub">وضع من «ورّط خويك»: زايدوا على <b>كم إجابة</b> تقدرون تسمّون من فئة و<b>بكم ثانية</b> — آخر مزايد ينفّذ بنفسه!</p>' +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اللاعبون (٢–٨)</span>' +
      NG.namesHTML(names, 2, 8) + "</div>" +
      (resume ? '<p class="ng-hint">⏸️ إعدادات المباراة المنقطعة ثابتة كما بدأت — كمّلوها، أو «لعبة جديدة» لتغيير الإعدادات</p>' :
      NG.chipsHTML("عدد الجولات", "rounds", [[4, "٤ جولات"], [6, "٦ جولات"], [8, "٨ جولات"]], settings.rounds) +
      NG.chipsHTML("صعوبة الفئات", "level", [["all", "مخلوط"], ["easy", "سهل ومتوسط"], ["صعب", "صعب"], ["خبير", "صعب وخبير"]], settings.level) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound)) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row">' + (resume ? '<button type="button" class="ng-btn big" data-a="resume" data-remote-first data-nav-first>▶ كمّلوا المزاد المنقطع</button>' +
        '<button type="button" class="ng-btn ghost" data-a="discard">لعبة جديدة</button>' : "") +
      '<button type="button" class="ng-btn big" data-a="start"' + (resume ? "" : " data-remote-first data-nav-first") + '>▶ ابدأوا المزاد</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد · بنك ' + NG.arNum(bank().length) + " فئة</p></section></div>";
    if (top) scrollTopSoon(); else if (keepY) window.scrollTo(0, keepY);
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>تظهر فئة (مثل: فواكه). بالتناوب: <b>ارفع المزايدة</b> بعدد أكبر، أو نفس العدد بوقت أقصر (" + TIMES.map(function (t) { return NG.arNum(t); }).join(" ← ") + " ثانية)، أو <b>انسحب</b>. لكل دور مزايدة ٢٠ ثانية — انتهاؤها انسحاب تلقائي. تخطي الفئة مرتين بس بالمباراة كلها وقبل أول مزايدة.</li>" +
      "<li>آخر مزايد باقي هو المنفّذ: يسمّي العدد اللي زايد عليه قبل انتهاء وقته، بكتابة كل إجابة. الإجابة «مسجّلة» لا «صحيحة» حتى يحكّم الباقون: يشطبون الخاطئ، ولا يُحسم شيء إلا باعتماد الحكم. المكرر والمثالان والهراء لا تُسجَّل.</li>" +
      "<li>نجح؟ نقاطه = العدد + مكافأة وقت نسبة منه (٦٠ث:+٢٥٪، ٤٥ث:+٥٠٪، ٣٠ث:+٧٥٪ من العدد). فشل؟ كل منافس يأخذ ربع قيمة مزايدته (العدد + المكافأة) بحد أدنى +٢ — المبالغة صارت لها ثمن.</li>" +
      "<li>في «ورّط خويك» الأصلية زميلك هو من يسمّي؛ هنا أنت تراهن على نفسك وعلى الوقت.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first data-remote-safe data-nav-first>فهمت — يلا</button></div></section></div>';
  }
  function newRound() {
    game.card = game.deck.next();
    game.bid = null; game.bidder = -1;
    game.alive = game.players.map(function (_, i) { return i; });
    /* بادئ عشوائي لكل مباراة ثم دوران (كان اللاعب الأول يفتح دائمًا،
       وبجولات أقل من اللاعبين آخرهم لا يفتح أبدًا) — نفس إصلاح ورّط خويك */
    game.turn = ((game.off || 0) + game.round - 1) % game.players.length;
    game.bidEndsAt = Date.now() + 20000;
    game.answers = []; game.phase = "bid"; err = ""; ALAAB_STATS.event("mz", "roundStart"); render();
  }
  function nextTurn() {
    var idx = game.alive.indexOf(game.turn);
    game.turn = game.alive[(idx + 1) % game.alive.length];
  }
  function placeBid(count, sec) {
    if (!game || game.phase !== "bid") return;
    if ((game.bid && game.bidder === game.turn) || !validBid(game.bid, count, sec, game.card.cap)) {
      err = "مزايدة غير صالحة — ارفع العدد أو قصّر الوقت"; render(); return; }
    err = ""; game.bid = { count: count, sec: sec }; game.bidder = game.turn; NG.SFX.tap();
    if (game.alive.length === 1) return startNaming();
    nextTurn(); game.bidEndsAt = Date.now() + 20000; render();
  }
  function passBid() {
    if (!game || game.phase !== "bid" || game.alive.length < 1) return;
    /* الدور للتالي بعد المنسحب: كان يرجع لأول باقٍ دائمًا، فيتخطى لاعبًا
       ويرجع الدور للمزايد نفسه فيزايد على نفسه أو ينسحب من مزايدته */
    var idx = game.alive.indexOf(game.turn);
    game.alive = game.alive.filter(function (i) { return i !== game.turn; });
    NG.SFX.tap();
    if (game.alive.length === 1) {
      game.turn = game.alive[0];
      if (!game.bid) { /* الكل انسحب إلا واحدًا بلا مزايدة: مزايدة افتتاحية إجبارية خفيفة */
        game.bid = { count: 3, sec: TIMES[0] }; game.bidder = game.turn;
      }
      return startNaming();
    }
    game.turn = game.alive[(idx < 0 ? 0 : idx) % game.alive.length];
    game.bidEndsAt = Date.now() + 20000;
    render();
  }
  function startNaming() { game.phase = "name"; game.left = game.bid.sec;
    game.endsAt = Date.now() + game.bid.sec * 1000; render(); }
  function validAnswers() { return game.answers.filter(function (a) { return !a.struck; }).length; }
  /* بلوغ العدد/الإنهاء/انتهاء الوقت لا يحسم: مرحلة تحكيم يشطب فيها الحكّام
     أي إجابة (بما فيها الأخيرة) ثم يعتمدون؛ إن نقص العدد وبقي وقت رجع المنفّذ
     للتسمية بالوقت المتبقي نفسه كما كان لحظة بلوغ العدد. */
  function enterReview() {
    if (!game || game.phase !== "name") return;
    if (stopTimer) { stopTimer(); stopTimer = null; }
    game.leftMs = Math.max(0, (game.endsAt || Date.now()) - Date.now());
    game.phase = "review"; err = ""; render();
  }
  function settle() {
    if (!game || (game.phase !== "name" && game.phase !== "review")) return; /* سباق مؤقت/نقر لا يحسب مرتين */
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var ok = validAnswers() >= game.bid.count;
    game.lastOk = ok;
    if (ok) { game.players[game.bidder].points += game.bid.count + timeBonus(game.bid.sec, game.bid.count); NG.SFX.good(); }
    else { var pen = failPenalty(game.bid);
      game.players.forEach(function (p, i) { if (i !== game.bidder) p.points += pen; }); NG.SFX.bad(); }
    game.phase = "reveal"; ALAAB_STATS.event("mz", "roundComplete"); render();
  }
  function endGame() {
    game.phase = "over";
    var sorted = game.players.slice().sort(function (a, b) { return b.points - a.points; });
    var unique = sorted[0].points > 0 && sorted[0].points > (sorted[1] ? sorted[1].points : -1);
    game.tieNote = unique ? "" : "🤝 تعادل في الصدارة — لا فائز وحيد هالمرة";
    game.honorHTML = NG.record("mz", game.uid,
      game.players.map(function (p) { return { name: p.name, score: p.points }; }),
      { allowZero: true, winner: unique ? sorted[0].name : null,
        awards: unique ? [{ icon: "🔨", title: "أجرأ مزايد", who: sorted[0].name, note: NG.arNum(sorted[0].points) + " نقطة" }] : [] });
    ALAAB_STATS.event("mz", "complete");
    if (unique) ALAAB_SOCIAL.winner("mz", sorted[0].name); /* التعادل كان يُسجَّل فوزًا للأول */
    ALAAB_SOCIAL.clearSnapshot("mz"); NG.SFX.fanfare(); render();
  }
  /* مؤقت بموعد نهائي لا بعدّاد يعاد ضبطه: إعادة الرسم عند كل إجابة كانت
     تستأنف العد من الرقم الصحيح، فإجابة كل ٨٠٠ms تجمّد مؤقت التسمية كليًا */
  function deadlineTimer(endsAt, elId, onExpire) {
    var lastSec = -1, iv = setInterval(tick, 200);
    function tick() {
      var dl = (game && (elId === "timer" ? game.endsAt : game.bidEndsAt)) || endsAt;
      var left = Math.max(0, Math.ceil((dl - Date.now()) / 1000));
      if (game) game.left = left;
      var el = document.getElementById(elId);
      if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 10);
        var slot = el.closest ? el.closest(".al-hud__time") : null;
        if (slot) slot.classList.toggle("is-urgent", left <= 10); }
      if (left !== lastSec) { lastSec = left; if (left <= 5 && left > 0) NG.SFX.tick(); }
      if (left <= 0) { clearInterval(iv); onExpire(); }
    }
    tick();
    return function () { clearInterval(iv); };
  }
  function render() {
    if (!game) return renderHome();
    var prevAns = document.getElementById("ans");
    var keepAns = prevAns ? prevAns.value : ""; /* شطب الحكّام/خطأ لا يمسح ما يُكتب */
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.phase === "bid") {
      var cur = game.bid;
      h += '<section class="ng-screen">' + hud() + scorebar() + cardHTML() +
        (cur ? '<p class="ng-bid">المزايدة: ' + NG.arNum(cur.count) + " إجابة في " + NG.arNum(cur.sec) +
          " ثانية — " + NG.esc(game.players[game.bidder].name) + "</p>"
             : '<p class="ng-bid">افتحوا المزاد!</p>') +
        '<p class="ng-sub">انتهاء الوقت = انسحاب — باقي في المزاد: ' +
        game.alive.map(function (i) { return NG.esc(game.players[i].name); }).join("، ") + "</p>" +
        '<p class="ng-err" role="alert">' + NG.esc(err) + "</p><div class=\"ng-row\">";
      if (!cur) {
        [3, 5, 8].forEach(function (n) {
          if (n <= game.card.cap) h += '<button type="button" class="ng-btn" data-a="bid" data-v="' + n + ":" + TIMES[0] + '">' + NG.arNum(n) + " في " + NG.arNum(TIMES[0]) + "ث</button>";
        });
      } else {
        [1, 2, 5].forEach(function (d) {
          var n = cur.count + d;
          if (n <= game.card.cap) h += '<button type="button" class="ng-btn" data-a="bid" data-v="' + n + ":" + cur.sec + '">🔨 ' + NG.arNum(n) + " إجابة</button>";
        });
        var ti = TIMES.indexOf(cur.sec);
        if (ti >= 0 && ti < TIMES.length - 1)
          h += '<button type="button" class="ng-btn warn" data-a="bid" data-v="' + cur.count + ":" + TIMES[ti + 1] + '">⏱ نفس العدد في ' + NG.arNum(TIMES[ti + 1]) + "ث</button>";
      }
      h += '<button type="button" class="ng-btn ghost" data-a="pass">🏳️ انسحب</button></div>' +
        '<button type="button" class="ng-btn ghost small" data-a="skip-round"' + ((game.skips || 0) >= 2 || cur ? " disabled" : "") + '>⏭ تخطّوا الفئة (باقي ' + NG.arNum(Math.max(0, 2 - (game.skips || 0))) + ' بالمباراة' + (cur ? " — قبل أول مزايدة بس" : "") + ')</button></section>';
    } else if (game.phase === "name") {
      h += '<section class="ng-screen">' + hud() + scorebar() + cardHTML() +
        '<p class="ng-bid">' + NG.esc(game.players[game.bidder].name) + ": سمّ " + NG.arNum(game.bid.count) + " إجابة!</p>" +
        '<p class="ng-sub">مسجّلة غير مشطوبة: <b>' + NG.arNum(validAnswers()) + "/" + NG.arNum(game.bid.count) + "</b> — الحكّام يشطبون الخاطئ، والحسم بعد اعتمادهم</p>" +
        '<div class="ng-answers">' + game.answers.map(function (a) {
          return '<span class="ans' + (a.struck ? " struck" : "") + '">' + NG.esc(a.text) + "</span>";
        }).join("") + "</div>" +
        '<div class="ng-card"><input class="ng-input" id="ans" maxlength="40" autocomplete="off" placeholder="إجابة واحدة ثم Enter…" aria-label="إجابتك">' +
        '<p class="ng-err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="add" data-remote-first data-nav-first>➕ أضف</button>' +
        '<button type="button" class="ng-btn ghost" data-a="strike"' + (validAnswers() ? "" : " disabled") + '>✂️ اشطب آخر إجابة (الحكّام)</button>' +
        '<button type="button" class="ng-btn ghost" data-a="giveup">🏁 أنهِ الآن</button></div></div></section>';
    } else if (game.phase === "review") {
      h += '<section class="ng-screen">' + hud() + scorebar() + cardHTML() +
        '<p class="ng-bid">⚖️ تحكيم الحكّام — ما انحسم شيء بعد</p>' +
        '<p class="ng-sub">مسجّلة غير مشطوبة: <b>' + NG.arNum(validAnswers()) + "/" + NG.arNum(game.bid.count) +
        "</b> · اضغطوا أي إجابة لشطبها أو إرجاعها، ثم اعتمدوا الحكم</p>" +
        '<div class="ng-answers">' + game.answers.map(function (a, i) {
          return '<button type="button" class="ans' + (a.struck ? " struck" : "") + '" data-a="strike" data-v="' + i + '">' + NG.esc(a.text) + (a.struck ? " ✗" : " ✓") + "</button>";
        }).join("") + "</div>" +
        '<p class="ng-err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="confirm" data-remote-first data-nav-first>⚖️ اعتمدوا الحكم</button>' +
        (validAnswers() < game.bid.count && (game.leftMs || 0) > 1000 ?
          '<button type="button" class="ng-btn ghost" data-a="back-name">↩️ نقص العدد — رجوع للتسمية (' + NG.arNum(Math.ceil(game.leftMs / 1000)) + 'ث باقية)</button>' : "") +
        "</div></section>";
    } else if (game.phase === "reveal") {
      h += '<section class="ng-screen">' + hud() + scorebar() +
        '<p class="ng-verdict">' + (game.lastOk ? "🔨 وفّى بالمزايدة!" : "💨 ما وفّى!") + "</p>" +
        '<p class="ng-sub">' + NG.esc(game.players[game.bidder].name) + " سمّى " + NG.arNum(validAnswers()) +
        " مقبولة بعد التحكيم من " + NG.arNum(game.bid.count) + " في " + NG.arNum(game.bid.sec) + " ثانية" +
        (game.lastOk ? " — أخذ " + NG.arNum(game.bid.count + timeBonus(game.bid.sec, game.bid.count)) + " نقطة" : " — المنافسون +" + NG.arNum(failPenalty(game.bid)) + " لكل واحد") + "</p>" +
        '<div class="ng-answers">' + game.answers.map(function (a) {
          return '<span class="ans' + (a.struck ? " struck" : "") + '">' + NG.esc(a.text) + "</span>";
        }).join("") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn ghost small" data-a="report">🚩 بلّغ عن الفئة</button></div></section>';
    } else if (game.phase === "over") {
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">🔨</div>' +
        '<p class="ng-verdict">انتهى المزاد!</p>' +
        (game.tieNote ? '<p class="ng-sub" role="status">' + NG.esc(game.tieNote) + "</p>" : "") +
        NG.standingsHTML(game.players.map(function (p) { return { name: p.name, score: p.points }; }), "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first data-remote-safe data-nav-first>🔁 مزاد ثاني</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    var sn = snap(); if (sn) ALAAB_SOCIAL.saveSnapshot("mz", sn);
    if (game.phase === "bid") {
      if (!game.bidEndsAt) game.bidEndsAt = Date.now() + 20000;
      stopTimer = deadlineTimer(game.bidEndsAt, "bidtimer", function () {
        if (game && game.phase === "bid") {
          err = "خلص وقت " + game.players[game.turn].name + " — انسحب تلقائياً"; passBid(); } });
    }
    if (game.phase === "name") {
      var inp = document.getElementById("ans");
      if (inp) { if (keepAns) inp.value = keepAns; inp.focus(); }
      if (!game.endsAt) game.endsAt = Date.now() + game.bid.sec * 1000;
      stopTimer = deadlineTimer(game.endsAt, "timer", function () {
        if (game && game.phase === "name") enterReview(); });
    } else NG.focusFirst(app); /* focusFirst كان يسرق التركيز من حقل الإجابة لزر «أضف» */
  }
  function addAnswer() {
    if (!game || game.phase !== "name") return;
    var inp = document.getElementById("ans"), text = inp ? inp.value.trim() : "";
    if (!text) { err = "اكتب إجابة أولًا"; render(); return; }
    var letters = text.replace(/[^\u0621-\u064Aa-zA-Z]/g, "");
    if (letters.length < 2 || /(..)\1{2,}/.test(letters)) {
      err = "هذي ما تبدو إجابة — اكتب عنصرًا حقيقيًا من الفئة"; render(); return; }
    var flat = function (s) { return NG.norm(s).replace(/ /g, ""); }; // عبد الله=عبدالله تكرار
    var dup = game.answers.some(function (a) { return flat(a.text) === flat(text); });
    if (dup) { err = "مكررة أو مشطوبة قبل — ما تنحسب"; render(); return; }
    if (game.card.examples.some(function (e) { return flat(e) === flat(text); })) {
      err = "هذا من المثالين — ما ينحسب"; render(); return;
    }
    err = ""; if (inp) inp.value = "";
    game.answers.push({ text: text, struck: false }); NG.SFX.tap();
    if (validAnswers() >= game.bid.count) enterReview(); else render();
  }
  function startGame(replay) {
    if (!bank().length) { /* بنك فارغ بعد تعطيل/حساسية: رسالة صريحة لا عودة للمعطّل */
      err = (ALAAB_CONTENT.bankWarning("mz") || {}).reason || "بنك المزاد فارغ — راجعوا لوحة التحكم";
      var el0 = document.getElementById("err"); if (el0) el0.textContent = err; else renderHome();
      return;
    }
    if (!replay) {
      names = NG.readNames(app);
      err = NG.validateNames(names, 2);
      if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; return; }
      names = names.map(function (n) { return n.trim(); }); NG.saveNames(names);
    }
    game = { uid: NG.uid("mz"), totalRounds: settings.rounds, level: settings.level,
      deck: NG.deck("mz_used_v1", bank(settings.level), function (x) { return x.id; }),
      players: names.map(function (n) { return { name: n, points: 0 }; }),
      round: 1, phase: "bid", skips: 0, off: Math.floor(Math.random() * names.length) };
    if (replay) { ALAAB_STATS.event("mz", "replay"); ALAAB_STATS.event("mz", "continue"); } else ALAAB_SOCIAL.started("mz");
    newRound();
  }
  function onClick(e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a"), v = b.getAttribute("data-v");
    if (a === "chip") {
      if (NG.readNames(app).length) names = NG.readNames(app);
      var k = b.getAttribute("data-k"); settings[k] = k === "level" ? v : +v;
      if (k === "sound") NG.setSound(settings.sound);
      NG.Store.set(SKEY, settings); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "how") return renderHow();
    if (a === "home") return renderHome(true);
    if (a === "resume") return resumeGame();
    if (a === "discard") { ALAAB_STATS.event("mz", "abandon"); ALAAB_SOCIAL.clearSnapshot("mz"); return renderHome(true); }
    if (a === "start") { if (ALAAB_SOCIAL.loadSnapshot("mz")) ALAAB_STATS.event("mz", "abandon"); ALAAB_SOCIAL.clearSnapshot("mz"); return startGame(false); }
    if (a === "again") { if (game && game.phase === "over") startGame(true); return; }
    if (!game) return;
    if (a === "bid") { var p = v.split(":"); placeBid(+p[0], +p[1]); }
    else if (a === "pass") passBid();
    else if (a === "skip-round") {
      if (game.phase !== "bid") return;
      if ((game.skips || 0) >= 2) { err = "خلص حد تخطي الفئة (مرتين بالمباراة)"; render(); return; }
      if (game.bid) { err = "التخطي قبل أول مزايدة بس — المزايدة بدأت"; render(); return; }
      game.skips = (game.skips || 0) + 1; ALAAB_STATS.event("mz", "skip"); newRound();
    }
    else if (a === "add") addAnswer();
    else if (a === "strike") {
      if (game.phase === "review" && v != null && game.answers[+v]) {
        game.answers[+v].struck = !game.answers[+v].struck; err = ""; render(); return; }
      if (game.phase !== "name") return;
      for (var i = game.answers.length - 1; i >= 0; i--)
        if (!game.answers[i].struck) { game.answers[i].struck = true; break; }
      err = ""; render();
    }
    else if (a === "giveup") enterReview();
    else if (a === "confirm") { if (game.phase === "review") settle(); }
    else if (a === "back-name") {
      if (game.phase !== "review" || validAnswers() >= game.bid.count || (game.leftMs || 0) <= 1000) return;
      game.phase = "name"; game.endsAt = Date.now() + game.leftMs; err = ""; render();
    }
    else if (a === "report") {
      if (game.phase !== "reveal") return;
      ALAAB_CONTENT.report("mz", game.card.id, "بلاغ من لعبة المزاد", game.card.cat);
      b.textContent = "✅ وصل البلاغ"; b.disabled = true;
    }
    else if (a === "next") {
      if (game.phase !== "reveal") return;
      ALAAB_STATS.event("mz", "continue");
      if (game.round >= totalRounds()) endGame();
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
      e.preventDefault(); var b = app.querySelector('[data-a="add"]'); if (b) b.click();
    }
  });
  ALAAB_SOCIAL.watchInterrupt("mz", snap);
  renderHome(true);
  window.__mzad = { validBid: validBid, timeBonus: timeBonus, failPenalty: failPenalty, game: function () { return game; }, bank: bank };
})();
