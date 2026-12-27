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
  var ADV = ["pass-ok", "secret-ok", "trade", "bank-buy", "bank-sell", "close-market", "next", "start", "again", "resume", "discard", "home", "how"];
  var START_CASH = 120;
  /* سقف المخزون: بلا سقف كان صاحب الطلب الخاص يشتري مخزون البنك كله من
     بضاعته (قيمتها عنده +٥٠٪) بلا أي تفاوض، وسباق سرعة نقر لا عدالة فيه. */
  var MAX_INV = 4;
  var lastForm = null, shownPhase = "";
  function scrollTop() { if (window.scrollTo) window.scrollTo(0, 0); }
  /* تركيز الريموت على «افتحوا السوق» بعد DOMContentLoaded كان يمرّر الرئيسية
     (sy=494 عند 390 و227 عند 1920) فيختفي الشعار والعنوان؛ نعيد الأعلى بعد
     استقرار التركيز، ويُلغى فور تفاعل المستخدم حتى لا نخطف الشاشة منه */
  function scrollTopSoon() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", scrollTopSoon, { once: true }); return;
    }
    var timers = [0, 200, 600, 1300].map(function (ms) {
      return setTimeout(function () { scrollTop();
        var ae = document.activeElement;
        /* v208 ريموت: لا blur يترك BODY؛ ركّز أول شريحة إعداد بلا تمرير */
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
  /* غلاف SVG أصلي: هلال ذهبي فوق ميزان سوق وعملات — بدل إيموجي مهيمن (DESIGN) */
  var HERO_SVG = '<svg class="bm-hero" viewBox="0 0 160 120" role="img" aria-label="هلال فوق ميزان سوق ليلي">' +
    '<path d="M118 14a34 34 0 1 0 20 46 40 40 0 0 1-20-46z" fill="#f2b33d"/>' +
    '<circle cx="34" cy="26" r="3" fill="#fff6e9"/><circle cx="58" cy="14" r="2.4" fill="#a7e8d8"/>' +
    '<rect x="77" y="52" width="6" height="44" rx="3" fill="#fff6e9"/>' +
    '<rect x="30" y="48" width="100" height="6" rx="3" fill="#fff6e9"/>' +
    '<path d="M38 54l-14 22h28zM122 54l-14 22h28z" fill="none" stroke="#a7e8d8" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M20 76h36a18 10 0 0 1-36 0zM104 76h36a18 10 0 0 1-36 0z" fill="#177e89"/>' +
    '<circle cx="38" cy="70" r="7" fill="#f2b33d"/><circle cx="122" cy="70" r="7" fill="#ff6b4a"/>' +
    '<rect x="58" y="96" width="44" height="8" rx="4" fill="#f2b33d"/></svg>';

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
  /* بضاعتا البداية بأزواج متوازنة القيمة: الأرخص+الأغلى والأوسطان، وتوزيع
     الأزواج مخلوط على التجار — كان السحب العشوائي يعطي فارق مجموع بداية
     ~٤١ عملة بالمتوسط بين أعلى تاجر وأدناه قبل أي قرار (محاكاة ٢٠ ألف). */
  function dealStart(players, goods) {
    var sorted = goods.slice().sort(function (a, b) { return a.base - b.base; });
    var pairs = sorted.length >= 4
      ? [[sorted[0], sorted[3]], [sorted[1], sorted[2]]]
      : [sorted.slice(0, 2)];
    var order = NG.shuf(players.map(function (_, i) { return i; }));
    order.forEach(function (pi, k) {
      var pair = pairs[k % pairs.length];
      players[pi].inv = {};
      pair.forEach(function (g) { if (g) players[pi].inv[g.id] = 1; });
    });
  }
  function invCount(p) {
    return Object.keys(p.inv).reduce(function (n, id) { return n + (p.inv[id] || 0); }, 0);
  }
  function bankBuy(g) { return Math.ceil(g.base * 1.15); }
  function bankSell(g) { return Math.floor(g.base * 0.85); }
  /* القيمة الحقيقية عند الكشف: الأساس × مضاعف الحدث إن طابقت الفئة */
  function truePrice(g, ev) { return Math.round(g.base * (ev && ev.cat === g.cat ? ev.mult : 1)); }
  /* مكافأة الطلب الخاص على أول وحدتين بس، ووحدة البنك موسومة بلا مكافأة
     أبدًا (bankInv يتنقل مع الوحدة بين التجار): كان شراء بضاعة الطلب من
     البنك بـ١٫١٥× وتصفيتها بمتوقع ~١٫٥٥× ربحًا مهيمنًا +٢٢٫٥ عملة/سوق
     يربح في ٨٩٪ من الأسواق بلا أي تفاوض (محاكاة 19-souq). بعد الوسم
     صار شراء البنك كأي شراء بنكي (−٧٫٢ متوقعًا) والمكافأة تُنال بالتفاوض
     مع التجار أو من بضاعة البداية. وحدتان = حافز صفقة، لا احتكار. */
  var DEMAND_CAP = 2;
  function portfolio(p, ev) {
    var total = p.cash;
    Object.keys(p.inv).forEach(function (id) {
      var g = goodById(id); if (!g || !p.inv[id]) return;
      var v = truePrice(g, ev), qty = p.inv[id];
      if (p.demand && p.demand.goodId === id) {
        var bankUnits = (p.bankInv && p.bankInv[id]) || 0;
        var boosted = Math.min(Math.max(0, qty - bankUnits), DEMAND_CAP);
        total += Math.round(v * 1.5) * boosted + v * (qty - boosted);
      } else total += v * qty;
    });
    return total;
  }
  /* نقل وحدة: وحدة البنك تخرج أولًا ووسمها ينتقل للمستلم، فلا غسيل للمكافأة
     ببيع وحدة البنك لتاجر وإعادة شرائها منه */
  function moveUnit(from, to, id) {
    from.inv[id]--;
    if (to) to.inv[id] = (to.inv[id] || 0) + 1;
    if (from.bankInv && from.bankInv[id] > 0) {
      from.bankInv[id]--;
      if (to) { to.bankInv = to.bankInv || {}; to.bankInv[id] = (to.bankInv[id] || 0) + 1; }
    }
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
      var g = goodById(id), bu = (p.bankInv && p.bankInv[id]) || 0;
      return (g ? g.name : id) + " ×" + NG.arNum(p.inv[id]) +
        (bu ? " (منها " + NG.arNum(bu) + " من البنك)" : "");
    });
    return parts.length ? parts.join("، ") : "لا بضاعة";
  }
  /* إعدادات المباراة مجمّدة عند البدء وفي اللقطة (P1-4) */
  function totalRounds() { return game && game.totalRounds ? game.totalRounds : settings.rounds; }
  function marketSecs() { return game && game.marketSecs != null ? game.marketSecs : settings.market; }
  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">سوق <b>' + NG.arNum(game.round) +
      "/" + NG.arNum(totalRounds()) + "</b></span>" + game.players.map(function (p) {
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
          bankInv: Object.assign({}, p.bankInv || {}), bankBuys: p.bankBuys || 0,
          lastGain: reveal ? (p.lastGain || 0) : 0,
          demand: reveal ? p.demand : null };
      }),
      round: game.round, totalRounds: totalRounds(), marketSecs: marketSecs(),
      goods: game.goods, event: reveal ? game.event : null,
      stock: game.stock, log: game.log, liquidated: !!game.liquidated,
      left: game.left, usedGoodIds: game.usedGoodIds || [],
      phase: reveal ? "reveal" : "market" };
  }
  /* ترتيب كشف الأسرار يبدأ من مقعد عشوائي كل سوق: آخر من يرى سرّه يمسك
     الجهاز لحظة فتح السوق، وبترتيب ثابت كان آخر مقعد دائمًا أول من يقدر
     يشتري من مخزون البنك المحدود أو يغلق السوق على الباقين */
  function secretOrder(n) {
    var start = Math.floor(Math.random() * n), o = [], i;
    for (i = 0; i < n; i++) o.push((start + i) % n);
    return o;
  }
  function secretWho() {
    return game.secretOrder ? game.secretOrder[game.secretAt] : game.secretAt;
  }
  function resumeGame() {
    var s = ALAAB_SOCIAL.loadSnapshot("bm");
    if (!s || !s.players || !s.goods) { ALAAB_STATS.event("bm", "resumeFail"); err = "ما قدرنا نستأنف — افتحوا سوقًا جديدًا"; renderHome(); return; }
    names = s.players.map(function (p) { return p.name; });
    s.players.forEach(function (p) { p.bankInv = p.bankInv || {}; });
    game = { uid: NG.uid("bm"), players: s.players, round: s.round || 1,
      totalRounds: s.totalRounds || settings.rounds,
      marketSecs: s.marketSecs != null ? s.marketSecs : settings.market, goods: s.goods,
      event: s.event || null, stock: s.stock || {}, log: s.log || [], secretAt: 0,
      liquidated: !!s.liquidated, resumeNote: "", usedGoodIds: s.usedGoodIds || [],
      /* الوقت المتبقي يُستأنف كما هو، لا يتصفّر بالتحديث */
      left: ((s.marketSecs != null ? s.marketSecs : settings.market) && s.left != null) ? Math.max(1, Math.min(s.marketSecs != null ? s.marketSecs : settings.market, s.left)) : (s.marketSecs != null ? s.marketSecs : settings.market),
      resumeLeft: true, deadline: 0,
      phase: s.phase === "reveal" ? "reveal" : "market" };
    if (game.phase === "reveal") {
      if (!game.event) game.event = pickEvent(game.goods, (window.SOUQ_BANK || {}).events || []);
      if (!game.liquidated) { liquidate(game.players, game.event); game.liquidated = true; }
    } else {
      /* أسرار اللقطات القديمة إن وُجدت تُتجاهل ولا تُستعاد */
      game.event = pickEvent(game.goods, (window.SOUQ_BANK || {}).events || []);
      assignDemands(game.players, game.goods);
      game.phase = "secret-pass"; game.secretAt = 0;
      game.secretOrder = secretOrder(game.players.length);
      game.resumeNote = "انقطع السوق فتجدّدت الأسرار والحدث — عملاتكم وبضاعتكم كما هي، وكل واحد يشوف طلبه الجديد سرًا.";
    }
    ALAAB_STATS.event("bm", "resumeOk"); render();
  }
  function renderHome(top) {
    game = null; err = ""; shownPhase = "home"; ALAAB_SOCIAL.homeShown("bm");
    var resume = ALAAB_SOCIAL.loadSnapshot("bm");
    var keepY = top ? 0 : window.scrollY;
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen ng-home">' +
      HERO_SVG +
      '<h1 class="ng-title">السوق <span class="acc">الأسود</span></h1>' +
      '<p class="ng-sub">معلومة سرية عند كل واحد، وبضائع قيمتها الحقيقية ما تنكشف إلا آخر السوق. تفاوضوا، تبادلوا، وخمّنوا وين السوق رايح.</p>' +
      '<p class="ng-hint bm-warn">🪙 عملات افتراضية للعب فقط — لا مال حقيقي ولا شراء حقيقي أبدًا</p>' +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">التجار (٣–٨)</span>' +
      NG.namesHTML(names, 3, 8) + "</div>" +
      (resume ? '<p class="ng-hint">⏸️ إعدادات المباراة المنقطعة ثابتة كما بدأت — كمّلوها، أو «لعبة جديدة» لتغيير الإعدادات</p>' :
      NG.chipsHTML("عدد الأسواق", "rounds", [[3, "٣ أسواق"], [4, "٤ أسواق"]], settings.rounds) +
      NG.chipsHTML("وقت التفاوض", "market", [[90, "٩٠ ث"], [120, "دقيقتان"], [0, "بدون وقت"]], settings.market) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound)) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row bm-cta">' + (resume ? '<button type="button" class="ng-btn big" data-a="resume" data-remote-first data-nav-first>▶ كمّلوا السوق المنقطع</button>' +
        '<button type="button" class="ng-btn ghost" data-a="discard">لعبة جديدة</button>' : "") +
      '<button type="button" class="ng-btn big" data-a="start"' + (resume ? "" : " data-remote-first data-nav-first") + '>▶ افتحوا السوق</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد يتنقّل للأسرار (الأمتع ٤–٦ تجار، والحد الأقصى ٨) · تصفية تلقائية نهاية كل سوق · بنك ' + NG.arNum(goodsBank().length) + " بضاعة</p></section></div>";
    /* تغيير إعداد لا يقفز للأعلى؛ الفتح الأول والرجوع من الشرح فقط */
    if (top) scrollTopSoon(); else if (keepY) window.scrollTo(0, keepY);
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>كل تاجر يبدأ بـ<b>١٢٠ عملة افتراضية</b> وبضاعتين متوازنتي القيمة كل سوق (سقف مخزونك <b>٤ بضائع</b> — ما تقدر تكدّس السوق كله). وسرًا: <b>طلب خاص</b> مخلوط عشوائيًا يجعل بضاعة معينة تسوى عنده +٥٠٪ عند الكشف — لا تقول لأحد إلا لو ينفعك!</li>" +
      "<li>السوق مفتوح للتفاوض بصوت عالٍ: اتفقوا على صفقة وسجّلوها بالجهاز (بائع، مشترٍ، بضاعة، سعر بين نصف سعر السوق وضعفه — لا هدايا ولا أسعار تتويج). أو اشتروا/بيعوا من <b>البنك</b> بسعره المعلن ومخزونه المحدود، وشراء بنكي واحد بس لكل تاجر بالسوق. مكافأة الطلب الخاص على أول وحدتين من بضاعته <b>تجيك من التجار أو بداية السوق — وحدة البنك موسومة بالمحفظة وما عليها مكافأة أبدًا</b>، فطريق المكافأة هو التفاوض.</li>" +
      "<li>آخر السوق ينكشف <b>حدث</b> من فئات البضائع المعروضة نفسها يرفع أو ينزّل قيمة فئة كاملة، ثم <b>تصفية تلقائية</b>: كل بضاعتك تُباع بقيمتها الحقيقية بعد الحدث (مع طلبك الخاص) وتتحول عملات — ما يترحّل شيء للسوق الجاي، فلا تخزّن بضاعة على أمل بكرة.</li>" +
      "<li>بلّف، فاوض، واشترِ ما يريده غيرك… بس تذكّر: كلها عملات لعب، والخسارة هنا ضحك بس.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first data-remote-safe data-nav-first>فهمت — يلا</button></div></section></div>';
    shownPhase = "how"; scrollTop();
  }
  /* بضائع السوق الأربع بدائل متقاربة القيمة: نسبة أغلى/أرخص ≤١٫٩ غالبًا حتى لا
   * تكون بضاعة «واضحة» بثمنها وحده، مع فئتين على الأقل ولا أكثر من بضاعتين من فئة
   * حتى يبقى حدث الفئة رهانًا قابلًا للتحوط (لا كلها فئة وحدة فيضربها الحدث كلها).
   * بنك مخصص ضيق: تُرخى النسبة تدريجيًا ثم أي أربع، فلا يتعطل السوق أبدًا. */
  function pickGoods(bank) {
    bank = (bank || []).slice();
    if (bank.length <= 4) return bank;
    function okGoods(gs, ratio) {
      var bases = gs.map(function (g) { return +g.base || 0; }), cats = {};
      gs.forEach(function (g) { cats[g.cat] = (cats[g.cat] || 0) + 1; });
      return Math.max.apply(null, bases) <= Math.min.apply(null, bases) * ratio &&
        Object.keys(cats).length >= 2 && Math.max.apply(null, Object.keys(cats).map(function (c) { return cats[c]; })) <= 2;
    }
    var ratios = [1.9, 2.5, 4];
    for (var r = 0; r < ratios.length; r++)
      for (var t = 0; t < 300; t++) {
        var gs = NG.shuf(bank).slice(0, 4);
        if (okGoods(gs, ratios[r])) return gs;
      }
    return NG.shuf(bank).slice(0, 4);
  }
  function newRound() {
    /* بلا تكرار بضاعة داخل المباراة: كان ٨٤٪ من المباريات فيها بضاعة
       مكررة (١٠٫٤ مميزة من ١٢ خانة) لأن الاختيار بلا ذاكرة. نستبعد
       بضائع الأسواق السابقة ما دام الباقي يكفي سوقًا متنوعًا. */
    var bank = goodsBank(), used = game.usedGoodIds || [];
    var fresh = bank.filter(function (g) { return used.indexOf(g.id) < 0; });
    var goods = pickGoods(fresh.length >= 12 ? fresh : bank);
    game.usedGoodIds = used.concat(goods.map(function (g) { return g.id; }));
    var events = (window.SOUQ_BANK || {}).events || [];
    game.goods = goods;
    game.event = pickEvent(goods, events);
    game.stock = {}; goods.forEach(function (g) { game.stock[g.id] = 3; });
    game.log = []; game.secretAt = 0; game.liquidated = false; game.resumeNote = ""; game.deadline = 0; game.left = marketSecs();
    game.secretOrder = secretOrder(game.players.length);
    assignDemands(game.players, goods);
    game.players.forEach(function (p) { p.lastGain = 0; p.bankBuys = 0; p.bankInv = {}; }); /* السوق السابق صُفّي — بداية نظيفة */
    dealStart(game.players, goods); /* بضاعتان مختلفتان بمجموع متوازن بين التجار */
    lastForm = null;
    game.phase = "secret-pass"; err = ""; msg = ""; ALAAB_STATS.event("bm", "roundStart"); render();
  }
  var CAT_CLASS = { "أكل": "bm-cat-food", "حرف": "bm-cat-craft", "عطور": "bm-cat-perfume",
    "كنوز": "bm-cat-treasure", "حيوانات": "bm-cat-animals" };
  function goodsHTML(showTrue) {
    return '<div class="ng-goods">' + game.goods.map(function (g) {
      var head = '<article class="ng-good"><span class="cat ' + (CAT_CLASS[g.cat] || "bm-cat-custom") + '">' +
        NG.esc(g.cat) + "</span><h3>" + NG.esc(g.name) + "</h3>" +
        '<span class="desc">' + NG.esc(g.desc) + "</span>";
      if (showTrue) {
        var tp = truePrice(g, game.event), d = tp - g.base;
        return head + '<div class="bm-price"><span>القيمة الحقيقية</span>' +
          '<span class="bm-num">🪙' + NG.arNum(tp) + "</span>" +
          (d ? '<span class="bm-delta ' + (d > 0 ? "up" : "down") + '">' +
            (d > 0 ? "ارتفعت +" : "نزلت −") + NG.arNum(Math.abs(d)) + " عن سعر السوق</span>"
            : '<span class="bm-delta">ثابتة على سعر السوق</span>') +
          "</div></article>";
      }
      return head + '<div class="bm-price"><span>سعر السوق</span>' +
        '<span class="bm-num">🪙' + NG.arNum(g.base) + "</span></div>" +
        '<span class="bm-bank">البنك يشتري منك بـ<b>🪙' + NG.arNum(bankSell(g)) +
        "</b> ويبيع لك بـ<b>🪙" + NG.arNum(bankBuy(g)) + "</b></span>" +
        '<span class="bm-stock">مخزون البنك: ' + NG.arNum(game.stock[g.id]) + "</span></article>";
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
      h += NG.passHTML("🤫", game.players[secretWho()].name,
        (game.resumeNote && game.secretAt === 0 ? game.resumeNote + " " : "") +
        "بتشوف طلبك السري وبضاعتك — الباقون لا يطالعون", "أنا " + game.players[secretWho()].name + " — ورّني سري");
    } else if (game.phase === "secret") {
      var p = game.players[secretWho()];
      h += '<section class="ng-screen">' + scorebar() +
        '<div class="ng-secret"><span class="bm-secret-row">🤫 سرّك يا ' + NG.esc(p.name) + ":</span>" +
        '<span class="bm-secret-row bm-secret-demand">عندك مشترٍ خاص يدفع <b>+٥٠٪</b> عن قيمة أول وحدتين من <b>' + NG.esc(p.demand.name) + "</b> عند الكشف — بشرط تجيك من التجار أو بداية السوق، وحدة البنك ما عليها مكافأة.</span>" +
        '<span class="bm-secret-row">بضاعتك الآن: ' + NG.esc(invText(p)) + " · عملاتك: 🪙" + NG.arNum(p.cash) + "</span></div>" +
        '<button type="button" class="ng-btn big" data-a="secret-ok" data-remote-first data-nav-first>حفظت سري — مرّر الجهاز</button></section>';
    } else if (game.phase === "market") {
      h += '<section class="ng-screen">' + scorebar() +
        '<p class="ng-kicker">السوق مفتوح — تفاوضوا بصوت عالٍ وسجّلوا الصفقات</p>' +
        (marketSecs() ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(game.left) + "</span>" : "") +
        goodsHTML(false) +
        '<p class="ng-hint">🏦 وحدة البنك موسومة بالمحفظة وما عليها مكافأة طلب خاص — المكافأة لبضاعة التجار والبداية.</p>' +
        '<p class="ng-hint">🔔 عند إغلاق السوق تصفية تلقائية بسعر معلن: كل بضاعة تُباع بقيمتها الحقيقية بعد حدث من فئات المعروض (وطلبك الخاص +٥٠٪ إن طابق) وتتحول عملات — ما يترحّل شيء للسوق الجاي.</p>' +
        '<div class="ng-card wide"><div class="ng-form">' +
        '<label>البائع <select class="ng-select" id="seller">' + playerOptions(lastForm ? lastForm.seller : 0) + "</select></label>" +
        '<label>المشتري <select class="ng-select" id="buyer">' + playerOptions(lastForm ? lastForm.buyer : 1) + "</select></label>" +
        /* متعة 2.08 (مراجعة عدائية): تسجيل صفقة كان يتطلب النزول للمحافظ
           أسفل الشاشة لمعرفة مالك البضاعة، وإلا خطأ «ما عنده». المالكون هنا. */
        '<label>البضاعة <select class="ng-select" id="good">' + game.goods.map(function (g) {
          var owners = game.players.filter(function (x) { return x.inv[g.id] > 0; })
            .map(function (x) { return x.name + (x.inv[g.id] > 1 ? " ×" + NG.arNum(x.inv[g.id]) : ""); });
          return '<option value="' + g.id + '"' + (lastForm && lastForm.goodId === g.id ? " selected" : "") + ">" +
            NG.esc(g.name) + " (سوق 🪙" + NG.arNum(g.base) + " · عند: " +
            NG.esc(owners.length ? owners.join("، ") : "البنك بس") + ")</option>";
        }).join("") + "</select></label>" +
        '<label>السعر المتفق عليه 🪙 <input class="ng-input" id="price" type="number" inputmode="numeric" min="1" max="999" value="' +
        (lastForm && lastForm.price >= 1 ? lastForm.price : game.goods[0].base) + '"></label>' +
        '<p class="ng-hint" id="price-range" aria-live="polite"></p>' +
        '<div class="ng-row"><span class="ng-mini">سعر سريع:</span>' +
        '<button type="button" class="ng-btn small ghost" data-a="price-preset" data-v="0.8">أقل ٢٠٪</button>' +
        '<button type="button" class="ng-btn small ghost" data-a="price-preset" data-v="1">سعر السوق</button>' +
        '<button type="button" class="ng-btn small ghost" data-a="price-preset" data-v="1.2">أعلى ٢٠٪</button></div>' +
        "</div>" +
        '<p class="ng-err" role="alert">' + NG.esc(err) + "</p>" +
        (msg ? '<p class="ng-sub" role="status">' + NG.esc(msg) + "</p>" : "") +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="trade" data-remote-first data-nav-first>🤝 سجّلوا الصفقة</button>' +
        '<button type="button" class="ng-btn" data-a="bank-buy">🏦 المشتري يشتري من البنك</button>' +
        '<button type="button" class="ng-btn" data-a="bank-sell">🏦 البائع يبيع للبنك</button></div>' +
        '<div class="bm-wallets" role="list" aria-label="محافظ التجار">' + game.players.map(function (x) {
          return '<div class="bm-wallet" role="listitem"><b>' + NG.esc(x.name) + " 🪙" + NG.arNum(x.cash) + "</b><span>" +
            NG.esc(invText(x)) + " (" + NG.arNum(invCount(x)) + "/" + NG.arNum(MAX_INV) + ")</span></div>";
        }).join("") + "</div>" +
        (game.log.length ? '<p class="ng-hint bm-log">آخر الصفقات: ' + NG.esc(game.log.slice(-4).join(" · ")) + "</p>" : "") +
        '<div class="ng-row"><button type="button" class="ng-btn warn" data-a="close-market">🔔 أغلقوا السوق واكشفوا القيم</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="report">🚩 بلّغ عن البضاعة المختارة</button></div></div></section>';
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
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first data-nav-first>' +
        (game.round >= totalRounds() ? "🏁 النتيجة النهائية" : "السوق الجاي ←") + "</button></section>";
    } else if (game.phase === "over") {
      var finalRows = game.players.map(function (x) { return { name: x.name, score: x.cash }; });
      h += '<section class="ng-screen">' + HERO_SVG +
        '<p class="ng-verdict">' + (game.tie ? "أُغلق السوق — تعادل التجار!"
          : "🏆 " + NG.esc(finalRows.slice().sort(function (a, b) { return b.score - a.score; })[0].name) +
            " أدهى تاجر — أُغلق السوق الأسود!") + "</p>" +
        NG.standingsHTML(finalRows, "🪙") +
        '<p class="ng-hint">عملات افتراضية — الربح الحقيقي هو الضحك والتفاوض</p>' +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first data-remote-safe data-nav-first>🔁 سوق ثاني</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    var sn = snap(); if (sn) ALAAB_SOCIAL.saveSnapshot("bm", sn); /* اللقطة بلا أسرار أصلًا */
    if (game.phase === "market" && marketSecs()) {
      /* موعد نهائي ثابت: كان كل رسم (صفقة/خطأ) يعيد تشغيل المؤقت من
         الثانية الحالية فيمتد السوق مع كثرة الصفقات */
      if (!game.deadline) game.deadline = Date.now() + game.left * 1000;
      game.left = Math.max(0, Math.ceil((game.deadline - Date.now()) / 1000));
      var tel = document.getElementById("timer");
      if (tel) tel.textContent = NG.arNum(game.left);
      if (game.left <= 0) { closeMarket(); return; }
      stopTimer = NG.timer(game.left, function (left) {
        game.left = left;
        var el = document.getElementById("timer");
        if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 15); }
      }, function () { if (game && game.phase === "market") closeMarket(); });
    }
    NG.focusFirst(app);
    if (game.phase === "market") updatePriceRange();
    if (shownPhase !== game.phase) { shownPhase = game.phase; scrollTop(); }
  }
  /* نطاق السعر المسموح ظاهر قبل التسجيل لا بعده كخطأ: نصف سعر السوق لضعفه */
  function updatePriceRange() {
    var el = document.getElementById("price-range"); if (!el) return;
    var g = goodById((document.getElementById("good") || {}).value); if (!g) { el.textContent = ""; return; }
    el.textContent = "سعر " + g.name + " المسموح: 🪙" + NG.arNum(Math.max(1, Math.floor(g.base * 0.5))) +
      " – 🪙" + NG.arNum(Math.ceil(g.base * 2)) + " (نصف سعر السوق إلى ضعفه)";
  }
  function formVals() {
    return { seller: +(document.getElementById("seller") || {}).value,
      buyer: +(document.getElementById("buyer") || {}).value,
      goodId: (document.getElementById("good") || {}).value,
      price: Math.floor(+(document.getElementById("price") || {}).value) };
  }
  function doTrade() {
    if (!game || game.phase !== "market") return; /* لا صفقة بعد إغلاق/كشف بنقرة قديمة أو سباق مؤقت */
    var v = formVals(), g = goodById(v.goodId); lastForm = v;
    var seller = game.players[v.seller], buyer = game.players[v.buyer];
    if (!g || !seller || !buyer) return;
    if (v.seller === v.buyer) { err = "البائع والمشتري نفس الشخص!"; render(); return; }
    if (!(v.price >= 1)) { err = "السعر لازم يكون عملة واحدة على الأقل"; render(); return; }
    /* حدّا سعر الصفقة: بلا حد كان بيع بضاعة بعملة أو بكل ثروة المشتري
       تتويجًا/هدية يلغي السوق كله */
    var loP = Math.max(1, Math.floor(g.base * 0.5)), hiP = Math.ceil(g.base * 2);
    if (v.price < loP || v.price > hiP) {
      err = "سعر " + g.name + " بين 🪙" + NG.arNum(loP) + " و🪙" + NG.arNum(hiP) +
        " (نصف سعر السوق إلى ضعفه)"; render(); return;
    }
    if (!seller.inv[g.id]) { err = seller.name + " ما عنده " + g.name; render(); return; }
    if (buyer.cash < v.price) { err = buyer.name + " عملاته ما تكفي (عنده 🪙" + NG.arNum(buyer.cash) + ")"; render(); return; }
    if (invCount(buyer) >= MAX_INV) { err = "مخزون " + buyer.name + " مليان (" + NG.arNum(MAX_INV) + " بضائع) — يبيع أول"; render(); return; }
    moveUnit(seller, buyer, g.id);
    buyer.cash -= v.price; seller.cash += v.price;
    err = ""; msg = "🤝 " + buyer.name + " اشترى " + g.name + " من " + seller.name + " بـ🪙" + NG.arNum(v.price);
    game.log.push(msg); NG.SFX.good(); render();
  }
  function bankTrade(buy) {
    if (!game || game.phase !== "market") return;
    var v = formVals(), g = goodById(v.goodId); lastForm = v;
    if (!g) return;
    if (buy) {
      var buyer = game.players[v.buyer], price = bankBuy(g);
      if (game.stock[g.id] <= 0) { err = "مخزون البنك من " + g.name + " خلص"; render(); return; }
      if (buyer.cash < price) { err = buyer.name + " عملاته ما تكفي لشراء البنك (🪙" + NG.arNum(price) + ")"; render(); return; }
      if (invCount(buyer) >= MAX_INV) { err = "مخزون " + buyer.name + " مليان (" + NG.arNum(MAX_INV) + " بضائع) — يبيع أول"; render(); return; }
      if ((buyer.bankBuys || 0) >= 1) { err = buyer.name + " اشترى من البنك هالسوق — الباقي تفاوض مع التجار"; render(); return; }
      game.stock[g.id]--; buyer.cash -= price; buyer.inv[g.id] = (buyer.inv[g.id] || 0) + 1;
      buyer.bankInv = buyer.bankInv || {}; buyer.bankInv[g.id] = (buyer.bankInv[g.id] || 0) + 1;
      buyer.bankBuys = (buyer.bankBuys || 0) + 1;
      msg = "🏦 " + buyer.name + " اشترى " + g.name + " من البنك بـ🪙" + NG.arNum(price);
    } else {
      var seller = game.players[v.seller], sp = bankSell(g);
      if (!seller.inv[g.id]) { err = seller.name + " ما عنده " + g.name + " ليبيعها للبنك"; render(); return; }
      moveUnit(seller, null, g.id); seller.cash += sp; game.stock[g.id]++;
      msg = "🏦 " + seller.name + " باع " + g.name + " للبنك بـ🪙" + NG.arNum(sp);
    }
    err = ""; game.log.push(msg); NG.SFX.tap(); render();
  }
  function closeMarket() {
    if (!game || game.phase !== "market") return;
    if (!game.liquidated) { liquidate(game.players, game.event); game.liquidated = true; }
    game.phase = "reveal"; ALAAB_STATS.event("bm", "roundComplete"); err = ""; msg = ""; NG.SFX.fanfare(); render();
  }
  function endGame() {
    game.phase = "over";
    var rows = game.players.map(function (x) { return { name: x.name, score: x.cash }; });
    var sorted = rows.slice().sort(function (a, b) { return b.score - a.score; });
    var tied = sorted.filter(function (r) { return r.score === sorted[0].score; });
    game.tie = tied.length > 1;
    game.honorHTML = NG.record("bm", game.uid, rows,
      { allowZero: true, winner: game.tie ? null : sorted[0].name,
        awards: [{ icon: "🌑", title: game.tie ? "تجار متعادلون" : "أدهى تاجر",
          who: tied.map(function (r) { return r.name; }).join(" و"),
          note: "ثروة 🪙" + NG.arNum(sorted[0].score) + " افتراضية" }] });
    ALAAB_STATS.event("bm", "complete");
    if (!game.tie) ALAAB_SOCIAL.winner("bm", sorted[0].name);
    ALAAB_SOCIAL.clearSnapshot("bm"); render();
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
      totalRounds: settings.rounds, marketSecs: settings.market,
      usedGoodIds: [], deadline: 0,
      players: names.map(function (n) { return { name: n, cash: START_CASH, inv: {}, bankInv: {}, demand: null }; }) };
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
    if (a === "home") return renderHome(true);
    if (a === "resume") return resumeGame();
    if (a === "discard") { ALAAB_STATS.event("bm", "abandon"); ALAAB_SOCIAL.clearSnapshot("bm"); return renderHome(true); }
    if (a === "start") { if (ALAAB_SOCIAL.loadSnapshot("bm")) ALAAB_STATS.event("bm", "abandon"); ALAAB_SOCIAL.clearSnapshot("bm"); return startGame(false); }
    if (a === "again") return startGame(true);
    if (!game) return;
    if (a === "pass-ok" && game.phase === "secret-pass") { game.phase = "secret"; render(); }
    else if (a === "secret-ok" && game.phase === "secret") {
      game.secretAt++;
      if (game.secretAt >= game.players.length) { game.phase = "market";
        if (game.resumeLeft) game.resumeLeft = false; else game.left = marketSecs(); }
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
    else if (a === "next" && game.phase === "reveal") {
      ALAAB_STATS.event("bm", "continue");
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
  app.addEventListener("change", function (e) {
    if (!game || game.phase !== "market") return;
    if (e.target.id === "good") { updatePriceRange();
      var g = goodById(e.target.value), inp = document.getElementById("price");
      if (g && inp) inp.value = g.base;
      /* البائع المختار لا يملكها؟ اقفز لأول مالك بدل خطأ «ما عنده» */
      var sel = document.getElementById("seller");
      if (g && sel && !(game.players[+sel.value] || {}).inv[g.id]) {
        var owner = game.players.findIndex(function (x) { return x.inv[g.id] > 0; });
        if (owner >= 0) sel.value = String(owner);
      }
    }
    lastForm = formVals();
  });
  ALAAB_SOCIAL.watchInterrupt("bm", function () { return game ? snap() : null; });
  renderHome(true);
  window.__souq = { truePrice: truePrice, bankBuy: bankBuy, bankSell: bankSell,
    portfolio: portfolio, pickEvent: pickEvent, pickGoods: pickGoods, assignDemands: assignDemands,
    liquidate: liquidate, snap: snap, dealStart: dealStart, moveUnit: moveUnit, invCount: invCount, MAX_INV: MAX_INV, DEMAND_CAP: DEMAND_CAP,
    game: function () { return game; }, goodsBank: goodsBank };
})();
