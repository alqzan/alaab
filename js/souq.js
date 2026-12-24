/* «السوق الأسود» — تفاوض وتبادل بعملات افتراضية لا قيمة حقيقية لها إطلاقًا:
   أرصدة لعب، معلومات سرية لكل لاعب (طلب خاص مخلوط عشوائيًا يرفع قيمة بضاعة
   عنده)، صفقات بين اللاعبين أو مع «البنك» بسعر معلن، ثم كشف حدث سوق فئته من
   فئات البضائع المعروضة حتمًا وتصفية تلقائية لكل البضاعة بقيمتها الحقيقية —
   لا بضاعة محبوسة تترحّل للسوق الجاي. الأسرار (الطلب والحدث) لا تُحفظ في
   لقطة الاستئناف؛ عند الاستئناف تتجدّد وتُعرض سرًا من جديد.
   مختلف عن «وزّع/عون»: لا توزيع سري ولا معضلة ثقة — سوق مفتوح بالتفاوض. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر"];
  var SKEY = "bm_settings_v1";
  var adminSet = (window.ALAAB_CONTENT && ALAAB_CONTENT.gameSettings("bm")) || {};
  var settings = Object.assign({ rounds: 3, market: 120, sound: 1 }, NG.Store.get(SKEY, {}),
    adminSet.rounds ? { rounds: adminSet.rounds } : {},
    adminSet.timer != null ? { market: adminSet.timer } : {});
  NG.setSound(settings.sound);
  var names = NG.savedNames(adminSet.players || 4, DEFAULTS);
  var game = null, stopTimer = null, err = "", msg = "";
  /* حماية النقر المزدوج/السريع (2.04): درع ٣٠٠ms بعد كل تقدّم يصدّ النقرة
     الثانية الواقعة على الزر الجديد تحت الإصبع (كشف سر/تخطي كشف/صفقة ثانية)،
     وقفل للنقرات الاصطناعية المتكررة — نفس نمط عقلية/تلميح/النصف. */
  var guard = NG.transitionGuard(app);
  var ADV = ["pass-ok", "secret-ok", "trade", "bank-buy", "bank-sell", "close-market", "next", "start", "again", "resume", "home", "how"];
  var START_CASH = 120;

  function goodsBank() {
    return ALAAB_CONTENT.filterBank("bm", (window.SOUQ_BANK || {}).goods || [], function (x) { return x.id; },
      function (x, orig) { var base = Math.max(5, Math.min(200, +x.answer || 40));
        return x.title ? { id: x.id, name: x.title, cat: orig ? orig.cat : "مخصص",
          base: base, desc: x.body || "" } : null; });
  }
  function goodById(id) {
    /* بضائع السوق الحالي أولًا: لو بُلّغ عن بضاعة وسط السوق تبقى قيمتها محسوبة */
    if (game && game.goods) for (var j = 0; j < game.goods.length; j++)
      if (game.goods[j].id === id) return game.goods[j];
    var all = goodsBank();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  /* الحدث من فئات البضائع المعروضة فقط (كان يُختار من كل الأحداث فلا يمس
     السوق في ~٤٠٪ من الجولات): فئة معروضة بالتساوي ثم حدث منها. لا حدث
     مطابق أصلًا (بضائع مخصصة فقط) = حدث محايد معلن بصدق، لا كشف فارغ. */
  function pickEvent(goods, events) {
    var cats = [];
    (goods || []).forEach(function (g) {
      if (cats.indexOf(g.cat) < 0 && (events || []).some(function (e) { return e.cat === g.cat; }))
        cats.push(g.cat);
    });
    if (!cats.length) return { id: "bme0", name: "هدوء تام في السوق", cat: "—", mult: 1,
      desc: "لا حدث يمس بضائع اليوم — القيم على حالها" };
    var cat = cats[Math.floor(Math.random() * cats.length)];
    var pool = events.filter(function (e) { return e.cat === cat; });
    return pool[Math.floor(Math.random() * pool.length)];
  }
  /* الطلب الخاص: خلط عشوائي (كان goods[i%4] بترتيب اللاعبين فيُستنتج).
     كيس مخلوط يُسحب منه بلا إرجاع ويُعاد خلطه عند النفاد، فتتوزع الطلبات
     على البضائع الأربع بالتساوي تقريبًا ولا يعرف أحد طلب غيره من موقعه. */
  function assignDemands(players, goods) {
    var bag = [];
    players.forEach(function (p) {
      if (!bag.length) bag = NG.shuf(goods);
      var dg = bag.pop();
      p.demand = { goodId: dg.id, name: dg.name };
    });
  }
  function bankBuy(g) { return Math.ceil(g.base * 1.15); }
  function bankSell(g) { return Math.floor(g.base * 0.85); }
  /* القيمة الحقيقية عند الكشف: الأساس × مضاعف الحدث إن طابقت الفئة */
  function truePrice(g, ev) { return Math.round(g.base * (ev && ev.cat === g.cat ? ev.mult : 1)); }
  function portfolio(p, ev) {
    var total = p.cash;
    Object.keys(p.inv).forEach(function (id) {
      var g = goodById(id); if (!g || !p.inv[id]) return;
      var v = truePrice(g, ev);
      if (p.demand && p.demand.goodId === id) v = Math.round(v * 1.5);
      total += v * p.inv[id];
    });
    return total;
  }
  /* تصفية تلقائية نهاية كل سوق بسعر معلن من البداية: كل البضاعة تُباع
     بقيمتها الحقيقية بعد الحدث (والطلب الخاص +٥٠٪ إن طابق) وتتحول عملات،
     والمخزون يتصفّر — فلا بضاعة سابقة محبوسة خارج التداول ولا تُقيَّم
     بحدث وطلب جديدين لم يُبنَ عليها قرار. أمتع اجتماعيًا من إدراج مخزون
     متراكم بقائمة التداول: كل سوق حسمه لحظته، والكشف لحظة قبض فعلية. */
  function liquidate(players, ev) {
    players.forEach(function (p) {
      p.lastGain = portfolio(p, ev) - p.cash;
      p.cash += p.lastGain;
      p.inv = {};
    });
  }
  function invText(p) {
    var parts = Object.keys(p.inv).filter(function (id) { return p.inv[id] > 0; }).map(function (id) {
      var g = goodById(id); return (g ? g.name : id) + " ×" + NG.arNum(p.inv[id]);
    });
    return parts.length ? parts.join("، ") : "لا بضاعة";
  }
  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">سوق <b>' + NG.arNum(game.round) +
      "/" + NG.arNum(settings.rounds) + "</span>" + game.players.map(function (p) {
        return '<span class="ng-score-pill">' + NG.esc(p.name) + " 🪙<b>" + NG.arNum(p.cash) + "</b></span>";
      }).join("") + "</div>";
  }
  /* لقطة الاستئناف بلا أسرار: الطلب الخاص والحدث لا يُحفظان ما دام السوق
     مفتوحًا (يُحفظان فقط بعد الكشف حيث صارا علنيين). عند استئناف سوق
     مفتوح تتجدّد الأسرار والحدث ويشوف كل تاجر طلبه الجديد سرًا — العملات
     والبضاعة والصفقات كما هي. */
  function snap() {
    if (!game || game.phase === "over") return null;
    var reveal = game.phase === "reveal";
    return { players: game.players.map(function (p) {
        return { name: p.name, cash: p.cash, inv: Object.assign({}, p.inv),
          lastGain: reveal ? (p.lastGain || 0) : 0,
          demand: reveal ? p.demand : null };
      }),
      round: game.round, goods: game.goods, event: reveal ? game.event : null,
      stock: game.stock, log: game.log, liquidated: !!game.liquidated,
      phase: reveal ? "reveal" : "market" };
  }
  function resumeGame() {
    var s = ALAAB_SOCIAL.loadSnapshot("bm");
    if (!s || !s.players || !s.goods) { ALAAB_STATS.event("bm", "resumeFail"); err = "ما قدرنا نستأنف — افتحوا سوقًا جديدًا"; renderHome(); return; }
    names = s.players.map(function (p) { return p.name; });
    game = { uid: NG.uid("bm"), players: s.players, round: s.round || 1, goods: s.goods,
      event: s.event || null, stock: s.stock || {}, log: s.log || [], secretAt: 0,
      liquidated: !!s.liquidated, resumeNote: "",
      left: settings.market, phase: s.phase === "reveal" ? "reveal" : "market" };
    if (game.phase === "reveal") {
      if (!game.event) game.event = pickEvent(game.goods, (window.SOUQ_BANK || {}).events || []);
      if (!game.liquidated) { liquidate(game.players, game.event); game.liquidated = true; }
    } else {
      /* أسرار اللقطات القديمة إن وُجدت تُتجاهل ولا تُستعاد */
      game.event = pickEvent(game.goods, (window.SOUQ_BANK || {}).events || []);
      assignDemands(game.players, game.goods);
      game.phase = "secret-pass"; game.secretAt = 0;
      game.resumeNote = "انقطع السوق فتجدّدت الأسرار والحدث — عملاتكم وبضاعتكم كما هي، وكل واحد يشوف طلبه الجديد سرًا.";
    }
    ALAAB_STATS.event("bm", "resumeOk"); render();
  }
  function renderHome() {
    game = null; err = ""; ALAAB_SOCIAL.homeShown("bm");
    var resume = ALAAB_SOCIAL.loadSnapshot("bm");
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">🌑</div>' +
      '<h1 class="ng-title">السوق <span class="acc">الأسود</span></h1>' +
      '<p class="ng-sub">معلومة سرية عند كل واحد، وبضائع قيمتها الحقيقية ما تنكشف إلا آخر السوق. تفاوضوا، تبادلوا، وخمّنوا وين السوق رايح.</p>' +
      '<p class="ng-hint">🪙 عملات افتراضية للعب فقط — لا مال حقيقي ولا شراء حقيقي أبدًا</p>' +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">التجار (٣–٨)</span>' +
      NG.namesHTML(names, 3, 8) + "</div>" +
      NG.chipsHTML("عدد الأسواق", "rounds", [[3, "٣ أسواق"], [4, "٤ أسواق"]], settings.rounds) +
      NG.chipsHTML("وقت التفاوض", "market", [[90, "٩٠ ث"], [120, "دقيقتان"], [0, "بدون وقت"]], settings.market) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row">' + (resume ? '<button type="button" class="ng-btn big" data-a="resume" data-remote-first>▶ كمّلوا السوق المنقطع</button>' : "") +
      '<button type="button" class="ng-btn big" data-a="start"' + (resume ? "" : " data-remote-first") + '>▶ افتحوا السوق</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد يتنقّل للأسرار (الأمتع ٤–٦ تجار، والحد الأقصى ٨) · تصفية تلقائية نهاية كل سوق · بنك ' + NG.arNum(goodsBank().length) + " بضاعة</p></section></div>";
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>كل تاجر يبدأ بـ<b>١٢٠ عملة افتراضية</b> وبضاعتين كل سوق. وسرًا: <b>طلب خاص</b> مخلوط عشوائيًا يجعل بضاعة معينة تسوى عنده +٥٠٪ عند الكشف — لا تقول لأحد إلا لو ينفعك!</li>" +
      "<li>السوق مفتوح للتفاوض بصوت عالٍ: اتفقوا على صفقة وسجّلوها بالجهاز (بائع، مشترٍ، بضاعة، سعر). أو اشتروا/بيعوا من <b>البنك</b> بسعره المعلن ومخزونه المحدود.</li>" +
      "<li>آخر السوق ينكشف <b>حدث</b> من فئات البضائع المعروضة نفسها يرفع أو ينزّل قيمة فئة كاملة، ثم <b>تصفية تلقائية</b>: كل بضاعتك تُباع بقيمتها الحقيقية بعد الحدث (مع طلبك الخاص) وتتحول عملات — ما يترحّل شيء للسوق الجاي، فلا تخزّن بضاعة على أمل بكرة.</li>" +
      "<li>بلّف، فاوض، واشترِ ما يريده غيرك… بس تذكّر: كلها عملات لعب، والخسارة هنا ضحك بس.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first>فهمت — يلا</button></div></section></div>';
  }
  function newRound() {
    var goods = NG.shuf(goodsBank()).slice(0, 4);
    var events = (window.SOUQ_BANK || {}).events || [];
    game.goods = goods;
    game.event = pickEvent(goods, events);
    game.stock = {}; goods.forEach(function (g) { game.stock[g.id] = 3; });
    game.log = []; game.secretAt = 0; game.liquidated = false; game.resumeNote = "";
    assignDemands(game.players, goods);
    game.players.forEach(function (p) {
      p.inv = {}; p.lastGain = 0; /* السوق السابق صُفّي — بداية نظيفة */
      for (var k = 0; k < 2; k++) {
        var g = goods[Math.floor(Math.random() * goods.length)];
        p.inv[g.id] = (p.inv[g.id] || 0) + 1;
      }
    });
    game.phase = "secret-pass"; err = ""; msg = ""; ALAAB_STATS.event("bm", "roundStart"); render();
  }
  function goodsHTML(showTrue) {
    return '<div class="ng-goods">' + game.goods.map(function (g) {
      return '<article class="ng-good"><span class="cat">' + NG.esc(g.cat) + "</span><h3>" + NG.esc(g.name) + "</h3>" +
        '<span class="desc">' + NG.esc(g.desc) + "</span>" +
        (showTrue
          ? '<span class="price">القيمة الحقيقية: 🪙' + NG.arNum(truePrice(g, game.event)) + "</span>"
          : '<span class="price">سعر السوق: 🪙' + NG.arNum(g.base) + " · البنك يشتري 🪙" + NG.arNum(bankSell(g)) +
            " ويبيع 🪙" + NG.arNum(bankBuy(g)) + " · مخزون البنك " + NG.arNum(game.stock[g.id]) + "</span>") +
        "</article>";
    }).join("") + "</div>";
  }
  function playerOptions(sel) {
    return game.players.map(function (p, i) {
      return '<option value="' + i + '"' + (i === sel ? " selected" : "") + ">" + NG.esc(p.name) +
        " (🪙" + NG.arNum(p.cash) + ")</option>";
    }).join("");
  }
  function render() {
    if (!game) return renderHome();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.phase === "secret-pass") {
      h += NG.passHTML("🤫", game.players[game.secretAt].name,
        (game.resumeNote && game.secretAt === 0 ? game.resumeNote + " " : "") +
        "بتشوف طلبك السري وبضاعتك — الباقون لا يطالعون", "أنا " + game.players[game.secretAt].name + " — ورّني سري");
    } else if (game.phase === "secret") {
      var p = game.players[game.secretAt];
      h += '<section class="ng-screen">' + scorebar() +
        '<div class="ng-secret"><span>🤫 سرّك يا ' + NG.esc(p.name) + ":</span>" +
        "<span>عندك مشترٍ خاص يدفع <b>+٥٠٪</b> عن قيمة <b>" + NG.esc(p.demand.name) + "</b> عند الكشف.</span>" +
        "<span>بضاعتك الآن: " + NG.esc(invText(p)) + " · عملاتك: 🪙" + NG.arNum(p.cash) + "</span></div>" +
        '<button type="button" class="ng-btn big" data-a="secret-ok" data-remote-first>حفظت سري — مرّر الجهاز</button></section>';
    } else if (game.phase === "market") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">السوق مفتوح — تفاوضوا بصوت عالٍ وسجّلوا الصفقات</p>' +
        (settings.market ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(game.left) + "</span>" : "") +
        goodsHTML(false) +
        '<p class="ng-hint">🔔 عند إغلاق السوق تصفية تلقائية بسعر معلن: كل بضاعة تُباع بقيمتها الحقيقية بعد حدث من فئات المعروض (وطلبك الخاص +٥٠٪ إن طابق) وتتحول عملات — ما يترحّل شيء للسوق الجاي.</p>' +
        '<div class="ng-card wide"><div class="ng-form">' +
        '<label>البائع <select class="ng-select" id="seller">' + playerOptions(0) + "</select></label>" +
        '<label>المشتري <select class="ng-select" id="buyer">' + playerOptions(1) + "</select></label>" +
        '<label>البضاعة <select class="ng-select" id="good">' + game.goods.map(function (g) {
          return '<option value="' + g.id + '">' + NG.esc(g.name) + " (سوق 🪙" + NG.arNum(g.base) + ")</option>";
        }).join("") + "</select></label>" +
        '<label>السعر المتفق عليه 🪙 <input class="ng-input" id="price" type="number" min="1" max="999" value="40"></label>' +
        '<div class="ng-row"><span class="ng-mini">سعر سريع:</span>' +
        '<button type="button" class="ng-btn small ghost" data-a="price-preset" data-v="0.8">أقل ٢٠٪</button>' +
        '<button type="button" class="ng-btn small ghost" data-a="price-preset" data-v="1">سعر السوق</button>' +
        '<button type="button" class="ng-btn small ghost" data-a="price-preset" data-v="1.2">أعلى ٢٠٪</button></div>' +
        "</div>" +
        '<p class="ng-err" role="alert">' + NG.esc(err) + "</p>" +
        (msg ? '<p class="ng-sub">' + NG.esc(msg) + "</p>" : "") +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="trade" data-remote-first>🤝 سجّلوا الصفقة</button>' +
        '<button type="button" class="ng-btn" data-a="bank-buy">🏦 المشتري يشتري من البنك</button>' +
        '<button type="button" class="ng-btn" data-a="bank-sell">🏦 البائع يبيع للبنك</button></div>' +
        '<p class="ng-hint">محافظ التجار: ' + game.players.map(function (x) {
          return NG.esc(x.name) + ": " + NG.esc(invText(x)); }).join(" · ") + "</p>" +
        (game.log.length ? '<p class="ng-hint">آخر الصفقات: ' + NG.esc(game.log.slice(-4).join(" · ")) + "</p>" : "") +
        '<div class="ng-row"><button type="button" class="ng-btn warn" data-a="close-market">🔔 أغلقوا السوق واكشفوا القيم</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="report">🚩 بلّغ عن بضاعة</button></div></div></section>';
    } else if (game.phase === "reveal") {
      var rows = game.players.map(function (x) {
        return { name: x.name, score: x.cash,
          badge: (x.demand ? "طلب خاص: " + x.demand.name + " · " : "") +
            "صفّى بضاعته بـ🪙" + NG.arNum(x.lastGain || 0) };
      });
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-verdict">📰 ' + NG.esc(game.event.name) + "</p>" +
        '<p class="ng-sub">' + NG.esc(game.event.desc) +
        (game.event.cat === "—" ? "" : " — فئة «" + NG.esc(game.event.cat) + "» ×" + NG.arNum(game.event.mult)) +
        "</p>" + goodsHTML(true) +
        '<p class="ng-kicker">انتهت التصفية: كل البضاعة صارت عملات بقيمتها الحقيقية (مع الطلب الخاص) — الثروة الآن</p>' +
        NG.standingsHTML(rows, "🪙") +
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first>' +
        (game.round >= settings.rounds ? "🏁 النتيجة النهائية" : "السوق الجاي ←") + "</button></section>";
    } else if (game.phase === "over") {
      var finalRows = game.players.map(function (x) { return { name: x.name, score: x.cash }; });
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">🌑</div>' +
        '<p class="ng-verdict">أُغلق السوق الأسود!</p>' +
        NG.standingsHTML(finalRows, "🪙") +
        '<p class="ng-hint">عملات افتراضية — الربح الحقيقي هو الضحك والتفاوض</p>' +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first>🔁 سوق ثاني</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    var sn = snap(); if (sn) ALAAB_SOCIAL.saveSnapshot("bm", sn); /* اللقطة بلا أسرار أصلًا */
    if (game.phase === "market" && settings.market) {
      stopTimer = NG.timer(game.left, function (left) {
        game.left = left;
        var el = document.getElementById("timer");
        if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 15); }
      }, function () { if (game && game.phase === "market") closeMarket(); });
    }
    NG.focusFirst(app);
  }
  function formVals() {
    return { seller: +(document.getElementById("seller") || {}).value,
      buyer: +(document.getElementById("buyer") || {}).value,
      goodId: (document.getElementById("good") || {}).value,
      price: Math.floor(+(document.getElementById("price") || {}).value) };
  }
  function doTrade() {
    var v = formVals(), g = goodById(v.goodId);
    var seller = game.players[v.seller], buyer = game.players[v.buyer];
    if (!g || !seller || !buyer) return;
    if (v.seller === v.buyer) { err = "البائع والمشتري نفس الشخص!"; render(); return; }
    if (!(v.price >= 1)) { err = "السعر لازم يكون عملة واحدة على الأقل"; render(); return; }
    if (!seller.inv[g.id]) { err = seller.name + " ما عنده " + g.name; render(); return; }
    if (buyer.cash < v.price) { err = buyer.name + " عملاته ما تكفي (عنده 🪙" + NG.arNum(buyer.cash) + ")"; render(); return; }
    seller.inv[g.id]--; buyer.inv[g.id] = (buyer.inv[g.id] || 0) + 1;
    buyer.cash -= v.price; seller.cash += v.price;
    err = ""; msg = "🤝 " + buyer.name + " اشترى " + g.name + " من " + seller.name + " بـ🪙" + NG.arNum(v.price);
    game.log.push(msg); NG.SFX.good(); render();
  }
  function bankTrade(buy) {
    var v = formVals(), g = goodById(v.goodId);
    if (!g) return;
    if (buy) {
      var buyer = game.players[v.buyer], price = bankBuy(g);
      if (game.stock[g.id] <= 0) { err = "مخزون البنك من " + g.name + " خلص"; render(); return; }
      if (buyer.cash < price) { err = buyer.name + " عملاته ما تكفي لشراء البنك (🪙" + NG.arNum(price) + ")"; render(); return; }
      game.stock[g.id]--; buyer.cash -= price; buyer.inv[g.id] = (buyer.inv[g.id] || 0) + 1;
      msg = "🏦 " + buyer.name + " اشترى " + g.name + " من البنك بـ🪙" + NG.arNum(price);
    } else {
      var seller = game.players[v.seller], sp = bankSell(g);
      if (!seller.inv[g.id]) { err = seller.name + " ما عنده " + g.name + " ليبيعها للبنك"; render(); return; }
      seller.inv[g.id]--; seller.cash += sp; game.stock[g.id]++;
      msg = "🏦 " + seller.name + " باع " + g.name + " للبنك بـ🪙" + NG.arNum(sp);
    }
    err = ""; game.log.push(msg); NG.SFX.tap(); render();
  }
  function closeMarket() {
    if (!game.liquidated) { liquidate(game.players, game.event); game.liquidated = true; }
    game.phase = "reveal"; ALAAB_STATS.event("bm", "roundComplete"); err = ""; msg = ""; NG.SFX.fanfare(); render();
  }
  function endGame() {
    game.phase = "over";
    var rows = game.players.map(function (x) { return { name: x.name, score: x.cash }; });
    var sorted = rows.slice().sort(function (a, b) { return b.score - a.score; });
    game.honorHTML = NG.record("bm", game.uid, rows,
      { allowZero: true, winner: sorted[0].score > (sorted[1] ? sorted[1].score : -1) ? sorted[0].name : null,
        awards: [{ icon: "🌑", title: "أدهى تاجر", who: sorted[0].name, note: "ثروة 🪙" + NG.arNum(sorted[0].score) + " افتراضية" }] });
    ALAAB_STATS.event("bm", "complete"); ALAAB_SOCIAL.winner("bm", sorted[0].name); ALAAB_SOCIAL.clearSnapshot("bm"); render();
  }
  function startGame(replay) {
    if (!replay) {
      names = NG.readNames(app);
      err = NG.validateNames(names, 3);
      if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; return; }
      names = names.map(function (n) { return n.trim(); }); NG.saveNames(names);
    }
    if (goodsBank().length < 4) {
      err = (ALAAB_CONTENT.bankWarning("bm") || {}).reason ||
        "بضائع السوق أقل من ٤ بعد ترشيح لوحة التحكم — استرجعوا عناصر من اللوحة";
      var el0 = document.getElementById("err"); if (el0) el0.textContent = err; else renderHome();
      return;
    }
    game = { uid: NG.uid("bm"), round: 1, phase: "secret-pass", left: settings.market,
      players: names.map(function (n) { return { name: n, cash: START_CASH, inv: {}, demand: null }; }) };
    if (replay) { ALAAB_STATS.event("bm", "replay"); ALAAB_STATS.event("bm", "continue"); } else ALAAB_SOCIAL.started("bm");
    newRound();
  }
  function onClick(e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a"), v = b.getAttribute("data-v");
    if (a === "chip") {
      if (NG.readNames(app).length) names = NG.readNames(app);
      var k = b.getAttribute("data-k"); settings[k] = +v;
      if (k === "sound") NG.setSound(settings.sound);
      NG.Store.set(SKEY, settings); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "how") return renderHow();
    if (a === "home") return renderHome();
    if (a === "resume") return resumeGame();
    if (a === "start") { if (ALAAB_SOCIAL.loadSnapshot("bm")) ALAAB_STATS.event("bm", "abandon"); ALAAB_SOCIAL.clearSnapshot("bm"); return startGame(false); }
    if (a === "again") return startGame(true);
    if (!game) return;
    if (a === "pass-ok" && game.phase === "secret-pass") { game.phase = "secret"; render(); }
    else if (a === "secret-ok") {
      game.secretAt++;
      if (game.secretAt >= game.players.length) { game.phase = "market"; game.left = settings.market; }
      else game.phase = "secret-pass";
      render();
    }
    else if (a === "price-preset") {
      var g2 = goodById((document.getElementById("good") || {}).value);
      var inp = document.getElementById("price");
      if (g2 && inp) inp.value = Math.max(1, Math.round(g2.base * (+v || 1)));
    }
    else if (a === "trade") doTrade();
    else if (a === "bank-buy") bankTrade(true);
    else if (a === "bank-sell") bankTrade(false);
    else if (a === "close-market") closeMarket();
    else if (a === "report") {
      var gid = (document.getElementById("good") || {}).value, g = goodById(gid);
      if (g) ALAAB_CONTENT.report("bm", g.id, "بلاغ من لعبة السوق الأسود", g.name);
      b.textContent = "✅ وصل البلاغ"; b.disabled = true;
    }
    else if (a === "next") {
      ALAAB_STATS.event("bm", "continue");
      if (game.round >= settings.rounds) endGame();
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
  ALAAB_SOCIAL.watchInterrupt("bm", function () { return game ? snap() : null; });
  renderHome();
  window.__souq = { truePrice: truePrice, bankBuy: bankBuy, bankSell: bankSell,
    portfolio: portfolio, pickEvent: pickEvent, assignDemands: assignDemands,
    liquidate: liquidate, snap: snap,
    game: function () { return game; }, goodsBank: goodsBank };
})();
