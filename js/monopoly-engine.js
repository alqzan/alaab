/* «عقارات الرياض» — محرك نقي من الصفر: بلا واجهة ولا DOM ولا مؤقتات حقيقية.
 * الحالة JSON بالكامل (حفظ/غرف/إعادة تشغيل) والعشوائية ببذرة داخل الحالة.
 * كل إجراء بمعرّف فريد: المكرر يُرفض دون أثر، وغير القانوني يُرفض دون تعديل.
 * القواعد الأصلية: دورة سوق كل جولة، تطوير ٥ مستويات، عوائد محفظة وصيانة كل
 * لفة، تآزر جهات، مزاد عند الرفض، تفاوض حر، تمويل، تعثّر وإعادة هيكلة بدل
 * الإقصاء المبكر، دعم متأخر وتدوير بادئ الجولة لعدالة الأول/العودة المتأخرة،
 * ونهاية بالثروة في أنماط الجولات/الوقت. يعمل في Node والمتصفح. */
(function (root) {
  "use strict";
  var DATA = (typeof module === "object" && module.exports)
    ? require("./monopoly-data.js") : root.MONOPOLY_DATA;
  var TILES = DATA.TILES, ZONES = DATA.ZONES, LEVELS = DATA.LEVELS, N = TILES.length;
  var OWNABLE = { street: 1, metro: 1 };
  var ZONE_TILES = {};
  TILES.forEach(function (t) { if (t.zone) (ZONE_TILES[t.zone] = ZONE_TILES[t.zone] || []).push(t.i); });
  var CARD_BY_ID = {};
  DATA.EVENTS.forEach(function (c) { CARD_BY_ID[c.id] = c; });
  /* وزن هبوط تقريبي (بعد الأركان أعلى) لتقييم الذكاء فقط */
  var LAND_W = TILES.map(function (t, i) { return 1 + 0.25 * Math.exp(-Math.min(i % 8, 8 - (i % 8)) / 2); });

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function byId(S, id) { if (!S.players) return null; for (var i = 0; i < S.players.length; i++) if (S.players[i].id === id) return S.players[i]; return null; }
  function alive(S) { return S.players.filter(function (p) { return p.alive; }); }
  function cur(S) { return S.players[S.current]; }
  function err(code, msg) { return { ok: false, error: code, msg: msg }; }
  function r5(x) { return Math.round(x / 5) * 5; }

  function rnd(S) {
    S.rngState = (S.rngState + 0x6D2B79F5) >>> 0;
    var t = S.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(S, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(S) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function log(S, type, actor, msg, data) {
    var e = { seq: ++S.seq, type: type, actor: actor || null, msg: msg, round: S.round };
    if (data) for (var k in data) e[k] = data[k];
    S.log.push(e); if (S.log.length > 1800) S.log.splice(0, S.log.length - 900);
    return e;
  }
  function ledger(S, p, type, amount, note, extra) {
    var e = { round: S.round, type: type, amount: amount, balance: p.cash, note: note || "" };
    if (extra) for (var k in extra) e[k] = extra[k];
    p.ledger.push(e);
    if (p.ledger.length > 320) {
      /* الاقتطاع لا يبتلع التاريخ: القيود المحذوفة تُضغط في قيد «مجموع مرحّل»
         واحد بمجموع مبالغها، فيبقى مجموع الكشف = النقد دائمًا */
      var dropped = p.ledger.splice(0, p.ledger.length - 159); /* دفعات: نفس المجموع المرحّل */
      var carry = dropped.reduce(function (a, e) { return a + e.amount; }, 0);
      p.ledger.unshift({ round: dropped[0].round, type: "carry", amount: carry,
        balance: dropped[dropped.length - 1].balance, note: "مجموع مرحّل من قيود سابقة" });
    }
  }
  /* حركة نقد واحدة موثقة في كشف الحساب. from/to لاعب أو null للبنك. */
  function moveCash(S, from, to, amount, type, note) {
    amount = Math.round(amount);
    if (!amount) return;
    if (from) { from.cash -= amount; ledger(S, from, type, -amount, note); }
    if (to) { to.cash += amount; ledger(S, to, type, amount, note); }
  }

  /* ---------- إنشاء ---------- */
  /* أسماء مميزة تلقائيًا: قصّ/دمج مسافات، فارغ ← «لاعب N»، مكرر ← لاحقة
   * (٢)/(٣)… والمعرف pN ثابت بمقعد الإدخال طوال المباراة والحفظ. */
  function normalizeNames(specs) {
    var used = {};
    return specs.map(function (sp, i) {
      var base = String(sp && sp.name != null ? sp.name : "").replace(/\s+/g, " ").trim().slice(0, 30).trim();
      if (!base) base = "لاعب " + (i + 1);
      var name = base, k = 2;
      while (Object.prototype.hasOwnProperty.call(used, name.toLowerCase())) {
        var suffix = " (" + (k++) + ")";
        name = base.slice(0, 30 - suffix.length).trim() + suffix;
      }
      Object.defineProperty(used, name.toLowerCase(), { value: 1, enumerable: true });
      return name;
    });
  }
  function numOr(v, d, lo, hi) { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; }
  /* إعدادات معلنة كلها في الحالة والعرض العام — لا قاعدة خفية. rules
   * تجاوزات صريحة للمعايرة/خيارات المجلس، افتراضياتها هي الإنتاج. */
  function normSettings(st) {
    st = st || {};
    var mode = DATA.MODES[st.mode] ? st.mode : DATA.DEFAULT_SETTINGS.mode;
    var md = DATA.MODES[mode], r = st.rules || {};
    var settings = {
      mode: mode,
      rounds: mode === "rounds" ? Math.max(4, Math.min(40, st.rounds || 10))
            : mode === "time" ? 0 : md.rounds,
      timeLimitMs: mode === "time" ? Math.max(5, Math.min(180, st.timeLimitMin || 30)) * 60000 : 0,
      salary: md.salary,
      supportMode: DATA.SUPPORT_MODES[st.supportMode] ? st.supportMode : DATA.DEFAULT_SETTINGS.supportMode,
      landDeal: DATA.LAND_DEALS[st.landDeal] ? st.landDeal : DATA.DEFAULT_SETTINGS.landDeal,
      turnOrder: st.turnOrder === "seat" ? "seat" : "lottery",
      rules: {
        compensationStep: r.compensation === "equal" ? 0
          : (r.compensationStep == null ? null : numOr(r.compensationStep, 0, -200, 200)),
        rotateStarter: r.rotateStarter !== false,
        auctions: r.auctions !== false,
        declinerBids: r.declinerBids === true,
        extraRoll: r.extraRoll !== false,
        dealPerPlayer: r.dealPerPlayer == null ? DATA.DEAL_PER_PLAYER
          : Math.floor(numOr(r.dealPerPlayer, DATA.DEAL_PER_PLAYER, 0, 99)),
        dealPaid: r.dealPaid === true,
        supportAmount: numOr(r.supportAmount, DATA.SUPPORT.amount, 0, 500),
        supportThreshold: numOr(r.supportThreshold, DATA.SUPPORT.threshold, 0, 1),
        supportDiscount: numOr(r.supportDiscount, DATA.SUPPORT.discount, 0, 0.9),
        supportFromRound: Math.floor(numOr(r.supportFromRound, DATA.SUPPORT.fromRound, 1, 24)),
        supportDiscountRounds: Math.floor(numOr(r.supportDiscountRounds, DATA.SUPPORT.discountRounds, 1, 99)),
        supportMaxRecipients: Math.floor(numOr(r.supportMaxRecipients, DATA.SUPPORT.maxRecipients, 1, 8)),
        finalRoundStarter: ["first", "last"].indexOf(r.finalRoundStarter) >= 0 ? r.finalRoundStarter : "rotate",
        draftOrder: r.draftOrder === "straight" ? "straight" : "snake",
        roundsOverride: r.roundsOverride == null ? null
          : Math.floor(numOr(r.roundsOverride, md.rounds || 8, 1, 60))
      }
    };
    if (settings.rules.roundsOverride) settings.rounds = settings.rules.roundsOverride;
    return settings;
  }
  function createGame(opts) {
    opts = opts || {};
    var specs = opts.players && opts.players.length ? opts.players
      : Array.from({ length: DATA.DEFAULT_SETTINGS.players }, function (_, i) {
          return { name: "لاعب " + (i + 1), kind: "human" }; });
    if (specs.length < 2 || specs.length > 8) throw new Error("عدد اللاعبين بين ٢ و٨");
    var settings = normSettings(opts.settings);
    var mode = settings.mode, md = DATA.MODES[mode], n = specs.length;
    var seed = (opts.seed == null ? Math.floor(Math.random() * 4294967296) : opts.seed) >>> 0;
    var names = normalizeNames(specs);
    var aiCount = 0;
    var S = {
      v: 2, seed: seed, rngState: seed, settings: settings,
      phase: "playing", stage: "awaitRoll",
      players: specs.map(function (sp, i) {
        var kind = sp.kind === "ai" ? "ai" : "human";
        return {
          id: "p" + (i + 1), seat: i, orderPos: i, name: names[i],
          kind: kind, token: sp.token || DATA.TOKENS[i % 8].id,
          profile: kind === "ai" ? (sp.profile || DATA.AI_PROFILES[aiCount++ % DATA.AI_PROFILES.length].id) : null,
          cash: 0, pos: 0, alive: true, skipNext: false, discount: 0,
          supportDiscount: 0, supportDiscountUntil: 0, freezeBuild: false,
          restructures: 0, loan: null, lastTradeRound: -9, tradeTried: {}, laps: 0, turnsTaken: 0,
          stats: { rentPaid: 0, rentEarned: 0, bought: 0, auctionsWon: 0, builds: 0, trades: 0, events: 0 },
          ledger: []
        };
      }),
      props: TILES.map(function (t) { return OWNABLE[t.type] ? { owner: null, level: 0, mortgaged: false } : null; }),
      order: specs.map(function (_, i) { return i; }),
      current: 0, starter: 0, round: 1, turnCount: 0,
      market: 1, marketNext: 1, doubles: 0, dice: null, lastRollBy: null,
      pending: null, afterPending: "awaitEnd", thenLand: null,
      deck: [], startedAt: opts.now || 0,
      deadline: settings.timeLimitMs ? (opts.now || 0) + settings.timeLimitMs : 0,
      winner: null, winners: [], tied: false, standings: null, endReason: null,
      seq: 0, actionSeq: 0, seenActions: {}, log: []
    };
    /* قرعة ترتيب معلنة ببذرة المباراة: ترتيب اللعب لا يتبع مقاعد الإدخال،
     * والتعويض يرتبط بموضع القرعة لا بالمقعد — لا تلاعب نرد لأي لاعب. */
    if (settings.turnOrder === "lottery") shuffle(S, S.order);
    S.order.forEach(function (idx, pos) { S.players[idx].orderPos = pos; });
    S.current = S.starter = S.order[0];
    var step = settings.rules.compensationStep == null
      ? DATA.compensationStep(n) + (settings.landDeal === "draft" ? DATA.draftCompOffset(n) : 0)
      : settings.rules.compensationStep;
    S.players.forEach(function (p) {
      p.cash = DATA.startingCash(mode, n, 0) + step * p.orderPos;
      ledger(S, p, "start", p.cash, "نقد بداية " + DATA.startingCash(mode, n, 0) +
        (step ? " + تعويض موضع قرعة " + (step * p.orderPos) : " (نقد متساوٍ)"));
    });
    S.deck = shuffle(S, DATA.EVENTS.map(function (c) { return c.id; }));
    S.marketNext = drawMarket(S, S.market);
    log(S, "start", null, "بدأت «عقارات الرياض» — " + md.name + " (" + md.desc + ")، السوق: " +
      DATA.MARKET[S.market].name + "، والمؤشرات تشير إلى " + DATA.MARKET[S.marketNext].name +
      "، الدعم: " + DATA.SUPPORT_MODES[settings.supportMode].name +
      "، توزيع الأراضي: " + DATA.LAND_DEALS[settings.landDeal].name,
      { players: n, mode: mode, supportMode: settings.supportMode, landDeal: settings.landDeal });
    log(S, "lottery", null, (settings.turnOrder === "lottery" ? "قرعة ترتيب اللعب: " : "ترتيب اللعب بالمقاعد: ") +
      S.order.map(function (idx, pos) { return (pos + 1) + ". " + S.players[idx].name; }).join("، "),
      { order: S.order.map(function (idx) { return S.players[idx].id; }) });
    dealLands(S);
    return S;
  }
  /* توزيع الأراضي الابتدائي (أحياء فقط). عشوائي متساوٍ: خلط ثم إسناد كل
   * أرض لصاحب أقل قيمة حزمة ممن لم يكمل حصته — عدد متساوٍ وقيم متقاربة.
   * درافت: اختيار بالتناوب الثعباني (أول→آخر ثم آخر→أول) بترتيب القرعة. */
  function dealLands(S) {
    var mode = S.settings.landDeal, K = S.settings.rules.dealPerPlayer;
    if (mode === "none" || K <= 0) return;
    var streets = TILES.filter(function (t) { return t.type === "street"; }).map(function (t) { return t.i; });
    /* حصة متساوية العدد دائمًا: عند ٨ لاعبين أرضان لا ثلاث (٢٢ حيًا) */
    if (K < 99) K = Math.min(K, Math.floor(streets.length / S.players.length));
    var total = Math.min(streets.length, K >= 99 ? streets.length : K * S.players.length);
    if (mode === "draft") {
      S.phase = "draft"; S.stage = "draftPick";
      /* حوض الدرافت أراضٍ مسحوبة عشوائيًا بعدد الاختيارات، لا كل اللوحة:
         وإلا التقط الأوائل قمم الأسعار وحسموا قبل بدء اللعب */
      var pool = K >= 99 ? streets.slice() : shuffle(S, streets.slice()).slice(0, total);
      S.pending = { type: "draft", player: S.players[S.order[0]].id,
        pickIndex: 0, totalPicks: total, pool: pool };
      log(S, "draft", null, "درافت الأراضي: " + total + " اختيارًا بالتناوب الثعباني بترتيب القرعة", { totalPicks: total });
      return;
    }
    /* اختيار الأراضي عشوائي، والإسناد تنازلي السعر لأقل حزمة قيمة
       (LPT) حتى تتقارب قيم الحزم فعلًا لا بالاسم فقط */
    var pool = shuffle(S, streets.slice()).slice(0, total)
      .sort(function (a, b) { return TILES[b].price - TILES[a].price; });
    var value = {}, count = {};
    S.players.forEach(function (p) { value[p.id] = 0; count[p.id] = 0; });
    pool.forEach(function (tile) {
      var eligible = S.players.filter(function (p) { return K >= 99 || count[p.id] < K; });
      var minV = Math.min.apply(null, eligible.map(function (p) { return value[p.id]; }));
      var cands = eligible.filter(function (p) { return value[p.id] === minV; });
      var pick = cands[Math.floor(rnd(S) * cands.length)];
      S.props[tile].owner = pick.id; value[pick.id] += TILES[tile].price; count[pick.id]++;
    });
    /* تحسين محلي: مبادلات بين أعلى/أدنى حزمة ما دامت تقلّص الفارق */
    for (var iter = 0; iter < 24; iter++) {
      var ids = S.players.map(function (p) { return p.id; });
      var hi = ids.reduce(function (a, id) { return value[id] > value[a] ? id : a; }, ids[0]);
      var lo = ids.reduce(function (a, id) { return value[id] < value[a] ? id : a; }, ids[0]);
      if (hi === lo || value[hi] - value[lo] <= 15) break;
      var best = null;
      ownedTiles(S, hi).forEach(function (a) { ownedTiles(S, lo).forEach(function (b) {
        var nh = value[hi] - TILES[a].price + TILES[b].price;
        var nl = value[lo] - TILES[b].price + TILES[a].price;
        var spread = Math.max(nh, nl) - Math.min(nh, nl);
        if (spread < value[hi] - value[lo] && (!best || spread < best.spread))
          best = { a: a, b: b, nh: nh, nl: nl, spread: spread };
      }); });
      if (!best) break;
      S.props[best.a].owner = lo; S.props[best.b].owner = hi;
      value[hi] = best.nh; value[lo] = best.nl;
    }
    finishDeal(S, value);
  }
  function finishDeal(S, value) {
    S.players.forEach(function (p) {
      var tiles = ownedTiles(S, p.id);
      var v = value && value[p.id] != null ? value[p.id]
        : tiles.reduce(function (a, i) { return a + TILES[i].price; }, 0);
      if (S.settings.rules.dealPaid && v > 0) {
        var pay = Math.min(p.cash, v);
        moveCash(S, p, null, pay, "deal", "ثمن أراضٍ موزعة ابتدائيًا");
      }
      log(S, "deal", p.id, p.name + " استلم أراضٍ: " +
        (tiles.map(function (i) { return TILES[i].name; }).join("، ") || "لا شيء") +
        " (قيمة " + v + " ألف)", { tiles: tiles, value: v });
    });
  }
  function draftPicker(S, pickIndex) {
    var n = S.players.length, round = Math.floor(pickIndex / n), k = pickIndex % n;
    var snake = !S.settings.rules || S.settings.rules.draftOrder !== "straight";
    return S.players[S.order[snake && round % 2 ? n - 1 - k : k]];
  }
  function drawMarket(S, from) {
    var row = DATA.MARKET_NEXT[from], x = rnd(S), acc = 0;
    for (var i = 0; i < row.length; i++) { acc += row[i]; if (x < acc) return i; }
    return 1;
  }

  /* ---------- حسابات الملكية والثروة والسيولة ---------- */
  function ownedTiles(S, pid) { var r = []; S.props.forEach(function (pr, i) { if (pr && pr.owner === pid) r.push(i); }); return r; }
  function zoneCount(S, pid, zone) { return ZONE_TILES[zone].filter(function (i) { return S.props[i].owner === pid; }).length; }
  function zoneShare(S, pid, zone) { return zoneCount(S, pid, zone) / ZONE_TILES[zone].length; }
  function buildingValue(i, level) {
    var v = 0; for (var l = 1; l <= (level || 0); l++) v += TILES[i].price * LEVELS[l].costRate;
    return Math.round(v);
  }
  function assetValue(S, i) { /* قيمة الأصل في الثروة: سعر + مبانٍ بخصم تصفية خفيف */
    var pr = S.props[i]; if (!pr) return 0;
    if (pr.mortgaged) return Math.round(TILES[i].price * 0.5);
    return TILES[i].price + Math.round(buildingValue(i, pr.level) * 0.9);
  }
  function netWorth(S, pid) {
    var p = byId(S, pid); if (!p) return 0;
    var w = p.cash - (p.loan ? p.loan.balance : 0);
    ownedTiles(S, pid).forEach(function (i) { w += assetValue(S, i); });
    return Math.round(w);
  }
  function mortgageValue(i) { return Math.round(TILES[i].price * 0.5); }
  function unmortgageCost(i) { return r5(TILES[i].price * 0.56); }
  function loanLimit(S, pid) {
    var p = byId(S, pid); if (!p || !p.alive || p.loan) return 0;
    var base = 0;
    ownedTiles(S, pid).forEach(function (i) {
      if (!S.props[i].mortgaged) base += TILES[i].price * 0.45 + buildingValue(i, S.props[i].level) * 0.25;
    });
    var lim = Math.floor(Math.min(650, base) / 10) * 10;
    return lim >= 50 ? lim : 0; /* أقل من ٥٠ لا يُقترض فلا يُحسب سيولة */
  }
  /* السيولة القابلة للتحصيل فعلًا في دور اللاعب/عند دينه، بترتيب:
   * تمويل متاح أولًا، ثم بيع مستويات التطوير (٥٥٪ لكل مستوى)، ثم رهن
   * الأراضي (٥٠٪). كل مكوّن بمبلغ الإجراء نفسه بلا تقريب مزدوج، ولا
   * يُحسب تمويل قائم ولا أصل مرهون مرتين. خارج دورك هي إمكان لا نقد. */
  function liquidity(S, pid) {
    var p = byId(S, pid); if (!p) return 0;
    var v = p.cash + loanLimit(S, pid);
    ownedTiles(S, pid).forEach(function (i) {
      var pr = S.props[i];
      for (var l = 1; l <= pr.level; l++)
        v += Math.round(TILES[i].price * LEVELS[l].costRate * 0.55);
      if (!pr.mortgaged) v += mortgageValue(i);
    });
    return Math.round(v);
  }
  function effectiveDiscount(S, p) {
    var sup = p.supportDiscount && S.round <= (p.supportDiscountUntil || 0) ? p.supportDiscount : 0;
    if (!p.discount) return sup;
    return p.discount < 0 ? p.discount + sup : Math.max(p.discount, sup);
  }
  function marketPrice(S, i) { return r5(TILES[i].price * DATA.MARKET[S.market].priceMult); }
  function rentFor(S, i) {
    var t = TILES[i], pr = S.props[i];
    if (!pr || !pr.owner || pr.mortgaged) return 0;
    var r;
    if (t.type === "metro") {
      var c = ownedTiles(S, pr.owner).filter(function (j) { return TILES[j].type === "metro"; }).length;
      r = DATA.METRO_RENT[Math.min(3, c)];
    } else {
      r = t.price * DATA.BASE_RENT_RATE * LEVELS[pr.level].rentMult;
      var share = zoneShare(S, pr.owner, t.zone);
      if (share >= 1) r *= 1.45; else if (share >= 0.5) r *= 1.18;
    }
    return r5(r * DATA.MARKET[S.market].rentMult);
  }
  function buildCost(S, pid, i) {
    var pr = S.props[i], p = byId(S, pid);
    if (!pr || pr.level >= 4) return 0;
    var c = TILES[i].price * LEVELS[pr.level + 1].costRate;
    if (zoneShare(S, pid, TILES[i].zone) >= 1) c *= 0.85;
    if (p) c *= (1 - effectiveDiscount(S, p));
    return r5(c);
  }
  function portfolioYield(S, pid) {
    var v = 0;
    ownedTiles(S, pid).forEach(function (i) {
      if (S.props[i].mortgaged) return;
      if (TILES[i].type === "metro") v += TILES[i].price * DATA.YIELD_RATE * 1.4;
      else v += buildingValue(i, S.props[i].level) * DATA.YIELD_RATE;
    });
    return Math.round(v);
  }
  function upkeep(S, pid) {
    var v = 0;
    ownedTiles(S, pid).forEach(function (i) { v += buildingValue(i, S.props[i].level) * DATA.UPKEEP_RATE; });
    return Math.round(v);
  }
  function standings(S) {
    return S.players.map(function (p) {
      var tiles = ownedTiles(S, p.id);
      return { id: p.id, name: p.name, alive: p.alive, cash: p.cash,
               netWorth: netWorth(S, p.id), liquidity: liquidity(S, p.id),
               debt: p.loan ? p.loan.balance : 0,
               assetValue: tiles.reduce(function (a, i) { return a + assetValue(S, i); }, 0),
               assets: tiles.length, restructures: p.restructures };
    }).sort(function (a, b) { return (b.alive - a.alive) || (b.netWorth - a.netWorth) || (b.cash - a.cash); });
  }

  /* ---------- الدفع والدين والتعثر ---------- */
  function enqueuePayments(S, queue, after) {
    queue = queue.filter(function (q) { return q.amount > 0 && q.from !== q.to; });
    S.afterPending = after || S.afterPending || "awaitEnd";
    if (!queue.length) { resume(S); return; }
    S.pending = { type: "debt", queue: queue };
    S.stage = "pending";
    processPayments(S);
  }
  function processPayments(S) {
    var pend = S.pending;
    if (!pend || pend.type !== "debt") return;
    while (pend.queue.length) {
      var q = pend.queue[0], from = byId(S, q.from);
      if (!from || !from.alive) { pend.queue.shift(); continue; }
      if (from.cash < q.amount) {
        log(S, "debt", q.from, from.name + " يحتاج " + q.amount + " ألف (" + q.reason + ") ونقده " + from.cash +
          " — يبيع/يرهن/يموّل أو يعيد الهيكلة", { amount: q.amount, to: q.to, reason: q.reason });
        return;
      }
      var creditor = q.to ? byId(S, q.to) : null;
      if (creditor && !creditor.alive) creditor = null; /* دائن خرج: الدفع للسوق لا لميت */
      moveCash(S, from, creditor, q.amount, q.kind || "pay", q.reason);
      if (q.kind === "rent") { from.stats.rentPaid += q.amount; if (creditor) creditor.stats.rentEarned += q.amount; }
      log(S, "pay", q.from, from.name + " دفع " + q.amount + " ألف" +
        (creditor ? " إلى " + creditor.name : " للسوق") + " — " + q.reason,
        { amount: q.amount, to: q.to, reason: q.reason, kind: q.kind });
      pend.queue.shift();
    }
    S.pending = null;
    resume(S);
  }
  function resume(S) {
    if (S.phase === "gameover") return;
    /* صاحب الدور خرج نهائيًا بالدين (تعثر ثانٍ بالطويل): لا يبقى الدور
       عند ميت بلا إجراء — يتقدم للحي التالي (محاكاة 25: 3/1800 عالقة) */
    if (!cur(S).alive && alive(S).length > 1) { S.afterPending = "awaitEnd"; advanceTurn(S); return; }
    S.stage = S.afterPending === "awaitRoll" ? "awaitRoll" : "awaitEnd";
    S.afterPending = "awaitEnd";
  }
  /* تعثّر: الأصول تذهب للدائن (أو السوق) واللاعب يعود بحزمة إنقاذ — لا إقصاء
   * مبكرًا إلا في النمط الطويل عند التعثر الثاني. هذا قلب «العودة المتأخرة». */
  /* حزمة إنقاذ متناقصة (P1-6): ٢٠٠ ثم ١٠٠ ثم صفر — سقف طباعة كلي ٣٠٠
     للاعب بالمباراة، فتكرار التعثر المتعمد بالتواطؤ لا يطبع بلا حد */
  function rescueFor(restructures) { return restructures <= 0 ? 200 : restructures === 1 ? 100 : 0; }
  function restructure(S, p, creditorId, reason, fromDebt) {
    var tiles = ownedTiles(S, p.id);
    tiles.forEach(function (i) {
      if (creditorId && byId(S, creditorId) && byId(S, creditorId).alive) {
        S.props[i].owner = creditorId;
      } else { S.props[i].owner = null; S.props[i].level = 0; S.props[i].mortgaged = false; }
    });
    /* النقد المتبقي للدائن الحي أو للسوق — بقيد كشف حساب دائمًا، لا تبخّر صامت */
    if (p.cash > 0) moveCash(S, p,
      creditorId && byId(S, creditorId) && byId(S, creditorId).alive ? byId(S, creditorId) : null,
      p.cash, "restructure", "تصفية تعثر");
    if (p.loan) ledger(S, p, "debtClear", 0, "أُغلق تمويل " + p.loan.balance + " بالهيكلة",
      { debtDelta: -p.loan.balance, loanBalance: 0 });
    p.cash = 0; p.loan = null; p.discount = 0; p.supportDiscount = 0; p.restructures++;
    var eliminate = S.settings.mode === "long" && p.restructures >= 2;
    if (eliminate) {
      p.alive = false;
      log(S, "bankrupt", p.id, p.name + " خرج نهائيًا بعد تعثره الثاني (" + reason + ")", {});
    } else {
      var rescue = rescueFor(p.restructures - 1);
      if (rescue > 0) moveCash(S, null, p, rescue, "rescue", "حزمة إعادة هيكلة");
      log(S, "restructure", p.id, p.name + " أعاد الهيكلة (" + reason + "): سلّم أصوله وبدأ من جديد" +
        (rescue > 0 ? " بـ" + rescue + " ألف سيولة" : " بلا سيولة إنقاذ (استنفد الحزم)"), {});
    }
    if (S.pending && S.pending.type === "debt")
      S.pending.queue = S.pending.queue.filter(function (q) { return q.from !== p.id; });
    /* التزام معلّق يخص المتعثر/المنسحب يُلغى حتى لا يعلّق القرار عند لاعب خرج */
    if (S.pending && ((S.pending.type === "buy" || S.pending.type === "choice") && S.pending.player === p.id)) {
      S.pending = null; S.stage = "awaitEnd";
    } else if (S.pending && S.pending.type === "trade" && (S.pending.from === p.id || S.pending.to === p.id)) {
      S.stage = S.pending.returnStage || "awaitEnd"; S.pending = null;
    }
    if (S.thenLand && S.thenLand.pid === p.id && eliminate) S.thenLand = null;
    if (alive(S).length <= 1 && S.settings.mode === "long") { finish(S, "آخر باقٍ"); return; }
    if (S.pending && S.pending.type === "debt" && fromDebt) processPayments(S);
    else if (!S.pending && S.phase === "playing") {
      if (!cur(S).alive) advanceTurn(S);
      else if (fromDebt) resume(S);
      /* انسحاب غير صاحب الدور لا يسرق رمية صاحب الدور: المرحلة تبقى كما هي */
    }
  }

  /* ---------- نهاية الجولة/المباراة ---------- */
  function finish(S, reason) {
    if (S.phase === "gameover") return;
    S.phase = "gameover"; S.endReason = reason;
    S.pending = null; S.thenLand = null; /* لا التزام معلق بعد الحسم */
    S.standings = standings(S);
    /* تعادل صدارة حقيقي (بقاء+ثروة+نقد متساوية): لا فائز وهمي بترتيب
       المقاعد — tied/winners صريحة وwinner=null (مصفوفة 29×15، mono تعادل) */
    var top = S.standings[0];
    var leaders = top ? S.standings.filter(function (s) {
      return s.alive === top.alive && s.netWorth === top.netWorth && s.cash === top.cash;
    }) : [];
    S.winners = leaders.map(function (s) { return s.id; });
    S.tied = leaders.length > 1;
    S.winner = leaders.length === 1 ? leaders[0].id : null;
    var w = byId(S, S.winner);
    log(S, "gameover", S.winner, "انتهت المباراة (" + reason + ") — " +
      (S.tied ? "تعادل بين " + leaders.map(function (s) { return s.name; }).join(" و")
              : "الفائز " + (w ? w.name : "")) +
      " بثروة " + (top ? top.netWorth : 0) + " ألف",
      { standings: S.standings, tied: S.tied, winners: S.winners });
  }
  function orderPosOf(S, idx) {
    var pos = (S.order || []).indexOf(idx);
    return pos >= 0 ? pos : idx;
  }
  function nextAliveIdx(S, from) {
    var order = S.order && S.order.length === S.players.length
      ? S.order : S.players.map(function (_, i) { return i; });
    var pos = order.indexOf(from);
    for (var k = 1; k <= order.length; k++) {
      var i = order[(pos + k) % order.length];
      if (S.players[i].alive) return i;
    }
    return from;
  }
  function newRound(S, now) {
    S.round++;
    /* النهاية تُحسم قبل فائدة/دعم الجولة الجديدة حتى لا يلوّثا الترتيب الأخير */
    if (S.settings.rounds && S.round > S.settings.rounds) { finish(S, "اكتملت الجولات — الثروة تحسم"); return true; }
    if (S.deadline && now && now >= S.deadline) { finish(S, "انتهى الوقت واكتملت الجولة — الثروة تحسم"); return true; }
    if (S.settings.mode === "long" && S.round > 24) { finish(S, "اكتملت ٢٤ جولة في النمط الطويل — الثروة تحسم"); return true; } /* احتياط: rounds=24 أصلًا */
    if (S.round > 60) { finish(S, "سقف الجولات — الثروة تحسم"); return true; }
    /* تدوير بادئ الجولة بترتيب القرعة: عدالة الأول لا تتجمد عند لاعب واحد */
    S.starter = S.settings.rules.rotateStarter ? nextAliveIdx(S, S.starter)
      : S.order.filter(function (i) { return S.players[i].alive; })[0];
    if (S.settings.rounds && S.round === S.settings.rounds && S.round > 1 &&
        S.settings.rules.finalRoundStarter !== "rotate") {
      var aliveOrder = S.order.filter(function (i) { return S.players[i].alive; });
      S.starter = S.settings.rules.finalRoundStarter === "first"
        ? aliveOrder[0] : aliveOrder[aliveOrder.length - 1];
    }
    S.current = S.starter;
    S.market = S.marketNext;
    S.marketNext = drawMarket(S, S.market);
    /* فائدة التمويل كل جولة */
    S.players.forEach(function (p) {
      if (p.alive && p.loan) {
        var freeAmt = Math.min(p.loan.balance, p.loan.freeAmount || (p.loan.free ? p.loan.balance : 0));
        var interest = Math.round(Math.max(0, p.loan.balance - freeAmt) * 0.06);
        if (interest) {
          p.loan.balance += interest;
          ledger(S, p, "interest", 0, "فائدة تمويل ٦٪ +" + interest + " (الرصيد " + p.loan.balance + ")",
            { debtDelta: interest, loanBalance: p.loan.balance });
        }
        p.loan.free = false; p.loan.freeAmount = 0;
      }
    });
    log(S, "market", null, "جولة " + S.round + " — السوق الآن: " + DATA.MARKET[S.market].name +
      " (إيجار ×" + DATA.MARKET[S.market].rentMult + ")، والمؤشرات تشير إلى " + DATA.MARKET[S.marketNext].name +
      "، ويبدأ " + cur(S).name, { market: S.market, marketNext: S.marketNext });
    /* دعم المتأخر (عائلي فقط، معلن): سيولة + خصم تطوير مؤقت لمن ثروته
     * دون العتبة من المتصدر. التنافسي: لا دعم إطلاقًا. */
    var sr = S.settings.rules;
    if (S.settings.supportMode === "family" && S.round >= sr.supportFromRound) {
      var ws = alive(S).map(function (p) { return netWorth(S, p.id); });
      var lead = Math.max.apply(null, ws);
      var eligible = alive(S).filter(function (p) {
          return lead > 0 && netWorth(S, p.id) < lead * sr.supportThreshold;
        }).sort(function (a, b) { return netWorth(S, a.id) - netWorth(S, b.id); })
        .slice(0, sr.supportMaxRecipients);
      eligible.forEach(function (p) {
        if (true) {
          if (sr.supportAmount) moveCash(S, null, p, sr.supportAmount, "support", "دعم سيولة للمتأخر (عائلي)");
          if (sr.supportDiscount) {
            p.supportDiscount = sr.supportDiscount;
            p.supportDiscountUntil = S.round + sr.supportDiscountRounds - 1;
          }
          log(S, "support", p.id, p.name + " حصل على دعم عائلي: " + sr.supportAmount +
            " ألف وخصم تطوير " + Math.round(sr.supportDiscount * 100) + "٪ حتى نهاية الجولة " +
            p.supportDiscountUntil + " (ثروته دون " + Math.round(sr.supportThreshold * 100) + "٪ من المتصدر)", {});
        }
      });
    }
    return false;
  }
  function advanceTurn(S, now) {
    if (S.phase === "gameover") return;
    S.doubles = 0;
    /* التجميد عدّاد نهايات أدوار صاحبه: يُفرض أثناء دوره (٢) فيبقى فاعلًا
       بقية ذلك الدور ودوره التالي كاملًا، وينتهي بإكمال الدور التالي.
       (كان يُمسح عند بدء دور صاحبه التالي فلا يجمّد دورًا كاملًا أبدًا) */
    var outgoing = cur(S);
    if (outgoing && outgoing.freezeBuild)
      outgoing.freezeBuild = (typeof outgoing.freezeBuild === "number" && outgoing.freezeBuild > 1)
        ? outgoing.freezeBuild - 1 : false;
    var nxt = nextAliveIdx(S, S.current);
    /* اكتملت الجولة عندما يعود الدور إلى بادئها أو يتجاوزه في ترتيب
     * القرعة الدائري (موضع نسبي للبادئ) — كل حي لعب مرة منذ البادئ */
    var nP = S.players.length, rel = function (idx) {
      return (orderPosOf(S, idx) - orderPosOf(S, S.starter) + nP) % nP; };
    if (rel(nxt) <= rel(S.current) && alive(S).length > 1) {
      if (newRound(S, now)) return;
    } else {
      S.current = nxt;
    }
    S.stage = "awaitRoll";
    var p = cur(S);
    if (p.skipNext) {
      p.skipNext = false; S.stage = "awaitEnd";
      log(S, "traffic", p.id, p.name + " عالق في ازدحام الدائري — يدير أصوله وينهي دوره بلا رمي", {});
    }
  }

  /* ---------- الهبوط والأحداث ---------- */
  function lapIncome(S, p) {
    p.laps++;
    var y = portfolioYield(S, p.id), up = upkeep(S, p.id);
    moveCash(S, null, p, S.settings.salary + y, "salary", "راتب لفة + عوائد محفظة");
    log(S, "salary", p.id, p.name + " أكمل لفة: راتب " + S.settings.salary + " + عوائد " + y + " ألف" +
      (up ? "، صيانة " + up : ""), { salary: S.settings.salary, yield: y, upkeep: up });
    if (up) enqueuePayments(S, [{ from: p.id, to: null, amount: up, reason: "صيانة مبانٍ", kind: "upkeep" }], S.afterPending);
  }
  function resolveLanding(S, p, depth) {
    var t = TILES[p.pos], pr = S.props[p.pos];
    log(S, "land", p.id, p.name + " وقف عند " + t.name, { tile: p.pos });
    if (OWNABLE[t.type]) {
      if (!pr.owner) {
        S.pending = { type: "buy", player: p.id, tile: p.pos, price: marketPrice(S, p.pos) };
        S.stage = "pending";
        log(S, "offer", p.id, t.name + " معروض بـ" + S.pending.price + " ألف (سعر السوق " +
          DATA.MARKET[S.market].name + ")", { tile: p.pos, price: S.pending.price });
        return;
      }
      if (pr.owner === p.id) { resume(S); return; }
      if (pr.mortgaged) { log(S, "land", p.id, t.name + " مرهون — لا إيجار", { tile: p.pos }); resume(S); return; }
      var rent = rentFor(S, p.pos);
      enqueuePayments(S, [{ from: p.id, to: pr.owner, amount: rent,
        reason: "إيجار " + t.name + (pr.level ? " (" + LEVELS[pr.level].name + ")" : ""), kind: "rent" }], S.afterPending);
      return;
    }
    if (t.type === "event") { drawEvent(S, p, depth || 0); return; }
    if (t.type === "auction") { startMarketAuction(S, p); return; }
    if (t.type === "rest") {
      moveCash(S, null, p, 50, "rest", "استراحة وادي حنيفة");
      log(S, "rest", p.id, p.name + " ارتاح في وادي حنيفة وقبض ٥٠ ألف ضيافة المجلس", {});
      resume(S); return;
    }
    if (t.type === "traffic") {
      S.pending = { type: "choice", player: p.id, card: "traffic",
        text: "ازدحام الدائري: ادفع ٧٠ ألف رسوم وقت، أو انتظر دورك القادم بلا رمي.",
        options: [{ label: "ادفع ٧٠ ألف", kind: "money", amount: -70 },
                  { label: "انتظر الدور القادم", kind: "skip" }] };
      S.stage = "pending";
      return;
    }
    if (t.type === "start") {
      moveCash(S, null, p, 50, "bonus", "وقوف دقيق عند باب الرياض");
      log(S, "bonus", p.id, p.name + " وقف بدقة عند باب الرياض: مكافأة ٥٠ ألف", {});
    }
    resume(S);
  }
  function drawEvent(S, p, depth) {
    if (!S.deck.length) S.deck = shuffle(S, DATA.EVENTS.map(function (c) { return c.id; }));
    var card = CARD_BY_ID[S.deck.shift()];
    p.stats.events++;
    log(S, "event", p.id, "أحداث السوق: " + card.text, { card: card.id });
    applyEffect(S, p, card.effect, depth, card);
  }
  function applyEffect(S, p, fx, depth, card) {
    if (!fx) { resume(S); return; }
    switch (fx.kind) {
      case "money":
        if (fx.amount >= 0) { moveCash(S, null, p, fx.amount, "event", card ? card.text : "حدث"); resume(S); }
        else enqueuePayments(S, [{ from: p.id, to: null, amount: -fx.amount, reason: "حدث سوق", kind: "event" }], S.afterPending);
        return;
      case "perAsset": {
        var amt = fx.amount * ownedTiles(S, p.id).length;
        if (amt >= 0) moveCash(S, null, p, amt, "event", "قيمة أحياء قرب المترو");
        else enqueuePayments(S, [{ from: p.id, to: null, amount: -amt, reason: "حدث سوق", kind: "event" }], S.afterPending);
        if (amt >= 0) resume(S);
        return;
      }
      case "perLevel": {
        var lv = ownedTiles(S, p.id).reduce(function (s, i) { return s + S.props[i].level; }, 0);
        var a2 = fx.amount * lv;
        if (a2 >= 0) { moveCash(S, null, p, a2, "event", "حدث"); resume(S); }
        else enqueuePayments(S, [{ from: p.id, to: null, amount: -a2, reason: "صيانة/تفتيش مبانٍ", kind: "event" }], S.afterPending);
        return;
      }
      case "discount":
        p.discount = fx.rate;
        log(S, "event", p.id, fx.rate > 0 ? p.name + " عنده خصم تطوير " + Math.round(fx.rate * 100) + "٪"
          : p.name + " تطويره القادم أغلى " + Math.round(-fx.rate * 100) + "٪", {});
        resume(S); return;
      case "bestRent": {
        var best = ownedTiles(S, p.id).filter(function (i) { return !S.props[i].mortgaged; })
          .sort(function (a, b) { return rentFor(S, b) - rentFor(S, a); })[0];
        var amt3 = best == null ? 60 : rentFor(S, best) * 2;
        moveCash(S, null, p, amt3, "event", "مهرجان الحي");
        log(S, "event", p.id, p.name + " قبض " + amt3 + " ألف من مهرجان حيّه", { amount: amt3 });
        resume(S); return;
      }
      case "moveTo": {
        if ((depth || 0) > 1) { resume(S); return; }
        var from = p.pos, steps = (fx.tile - from + N) % N;
        log(S, "move", p.id, p.name + " يتحرك إلى " + TILES[fx.tile].name, { from: from, to: fx.tile, steps: steps });
        p.pos = fx.tile;
        if (fx.tile === 0 || fx.tile < from) lapIncome(S, p);
        if (S.pending) { /* دين صيانة أولًا ثم الهبوط */ S.thenLand = { pid: p.id, depth: (depth || 0) + 1 }; return; }
        resolveLanding(S, p, (depth || 0) + 1);
        return;
      }
      case "auctionRandom": startMarketAuction(S, p); return;
      case "choice":
        S.pending = { type: "choice", player: p.id, card: card ? card.id : "choice",
          text: card ? card.text : "", options: [fx.a, fx.b] };
        S.stage = "pending";
        return;
      case "sellBest": {
        var tiles = ownedTiles(S, p.id).sort(function (a, b) { return assetValue(S, b) - assetValue(S, a); });
        if (!tiles.length) { moveCash(S, null, p, 50, "event", "لا أصل للبيع"); resume(S); return; }
        var i2 = tiles[0];
        /* المرهون قبض مالكه قيمة رهنه سلفًا: البيع بسعر السوق ناقص الرهن، لا قبض مزدوج */
        var price = Math.max(0, marketPrice(S, i2) + Math.round(buildingValue(i2, S.props[i2].level) * 0.7)
          - (S.props[i2].mortgaged ? mortgageValue(i2) : 0));
        S.props[i2].owner = null; S.props[i2].level = 0; S.props[i2].mortgaged = false;
        moveCash(S, null, p, price, "sell", "بيع " + TILES[i2].name + " لمستثمر");
        log(S, "sell", p.id, p.name + " باع " + TILES[i2].name + " بـ" + price + " ألف نقدًا", { tile: i2, amount: price });
        resume(S); return;
      }
      case "freeLoan":
        if (p.loan) { p.loan.balance += fx.amount; p.loan.freeAmount = (p.loan.freeAmount || 0) + fx.amount; }
        else p.loan = { balance: fx.amount, free: true, freeAmount: fx.amount };
        moveCash(S, null, p, fx.amount, "loan", "تمويل بلا فائدة هذه الجولة");
        log(S, "loan", p.id, p.name + " أخذ تمويلًا " + fx.amount + " ألف بلا فائدة هذه الجولة", { amount: fx.amount });
        resume(S); return;
      case "freeze":
        p.freezeBuild = 2; /* نهايتا دور: بقية هذا الدور + الدور التالي كاملًا */
        enqueuePayments(S, [{ from: p.id, to: null, amount: -(fx.amount || 0), reason: "رسوم تفتيش", kind: "event" }], S.afterPending);
        return;
      case "skip":
        p.skipNext = true;
        log(S, "traffic", p.id, p.name + " اختار انتظار الدور القادم في الازدحام", {});
        resume(S); return;
      default: resume(S);
    }
  }
  function startMarketAuction(S, p) {
    if (!S.settings.rules.auctions) {
      moveCash(S, null, p, 60, "auction", "المزادات معطلة بهذه القواعد");
      log(S, "auction", p.id, "حراج المجلس معطل بهذه القواعد — قبض " + p.name + " ٦٠ ألف", {});
      resume(S); return;
    }
    var free = TILES.filter(function (t) { return OWNABLE[t.type] && !S.props[t.i].owner; });
    if (!free.length) {
      moveCash(S, null, p, 60, "auction", "لا أصول معروضة");
      log(S, "auction", p.id, "حراج المجلس: لا أصول غير مملوكة — قبض " + p.name + " ٦٠ ألف", {});
      resume(S); return;
    }
    var tile = free[Math.floor(rnd(S) * free.length)].i;
    startAuction(S, tile, null, null);
  }
  function startAuction(S, tile, excludeId, sellerId) {
    /* ترتيب المزايدة بترتيب القرعة لا مقاعد الإدخال — وإلا امتياز مقعد خفي */
    var participants = S.order.map(function (i) { return S.players[i]; })
      .filter(function (p) { return p.alive && p.id !== excludeId; })
      .map(function (p) { return p.id; });
    if (!participants.length) { resume(S); return; }
    S.pending = { type: "auction", tile: tile, seller: sellerId || null,
      participants: participants, high: null, bid: Math.max(20, r5(marketPrice(S, tile) * 0.45)),
      passed: {}, startedBid: Math.max(20, r5(marketPrice(S, tile) * 0.45)) };
    S.stage = "pending";
    log(S, "auction", null, "مزاد على " + TILES[tile].name + " يبدأ من " + S.pending.bid + " ألف" +
      (excludeId ? " (من رفض الشراء خارج المزاد)" : ""), { tile: tile, bid: S.pending.bid });
  }
  function closeAuction(S) {
    var pend = S.pending, tile = pend.tile;
    if (pend.high) {
      var w = byId(S, pend.high);
      moveCash(S, w, pend.seller ? byId(S, pend.seller) : null, pend.bid, "auction", "مزاد " + TILES[tile].name);
      S.props[tile].owner = w.id; S.props[tile].mortgaged = false;
      w.stats.auctionsWon++; w.stats.bought++;
      log(S, "auctionWon", w.id, w.name + " فاز بمزاد " + TILES[tile].name + " بـ" + pend.bid + " ألف",
        { tile: tile, amount: pend.bid });
    } else {
      log(S, "auction", null, "انتهى مزاد " + TILES[tile].name + " بلا مشترٍ — يبقى للسوق", { tile: tile });
    }
    S.pending = null;
    resume(S);
  }

  /* ---------- الإجراءات ---------- */
  function canManage(S, p) {
    if (!p || !p.alive || S.phase !== "playing") return false;
    if (S.pending && S.pending.type === "debt") return S.pending.queue[0] && S.pending.queue[0].from === p.id;
    if (S.pending && S.pending.type === "buy") return S.pending.player === p.id; /* تمويل/رهن قبل قرار الشراء */
    if (S.pending) return false;
    return cur(S).id === p.id && (S.stage === "awaitRoll" || S.stage === "awaitEnd");
  }
  function applyAction(S, pid, action) {
    var p = byId(S, pid);
    if (!p || !action || typeof action.type !== "string") return err("bad", "إجراء غير صالح");
    /* معرف إجراء إلزامي: مفتاح عدم تكرار، فإعادة الإرسال/النقر المزدوج
     * بنفس المعرف لا ينفذ مرتين أبدًا. hasOwnProperty لا سلسلة البروتوتايب. */
    if (typeof action.id !== "string" || !action.id || action.id.length > 128)
      return err("id", "معرف إجراء مطلوب لمنع التنفيذ مرتين");
    if (S.seenActions && Object.prototype.hasOwnProperty.call(S.seenActions, action.id))
      return err("dup", "إجراء مكرر — نُفذ سابقًا ولن يتكرر أثره");
    if (S.phase === "gameover") return err("over", "المباراة انتهت");
    if (S.phase === "draft" && action.type !== "draftPick")
      return err("draft", "اكملوا درافت الأراضي أولًا");
    var before = S.seq;
    var res = dispatch(S, p, action);
    if (!res.ok) return res;
    if (!S.seenActions || typeof S.seenActions !== "object") S.seenActions = {};
    if (action.id === "__proto__")
      Object.defineProperty(S.seenActions, action.id,
        { value: 1, enumerable: true, writable: true, configurable: true });
    else S.seenActions[action.id] = 1;
    S.actionSeq++;
    /* هبوط مؤجل بعد دين صيانة اللفة (محفوظ في الحالة: ينجو من الحفظ/الاستئناف) */
    while (!S.pending && S.thenLand && S.phase === "playing") {
      var tl = S.thenLand; S.thenLand = null;
      var tp = byId(S, tl.pid);
      if (tp && tp.alive) resolveLanding(S, tp, tl.depth);
    }
    var evs = [];
    for (var ei = S.log.length - 1; ei >= 0 && S.log[ei].seq > before; ei--) evs.unshift(S.log[ei]);
    return { ok: true, events: evs };
  }
  function dispatch(S, p, a) {
    var pend = S.pending;
    switch (a.type) {
      case "draftPick": {
        if (S.phase !== "draft" || !pend || pend.type !== "draft" || pend.player !== p.id)
          return err("draft", "ليس دورك في الدرافت");
        var dt = Math.floor(a.tile);
        if (pend.pool.indexOf(dt) < 0 || S.props[dt].owner) return err("draft", "أرض غير متاحة للاختيار");
        S.props[dt].owner = p.id;
        pend.pool = pend.pool.filter(function (i) { return i !== dt; });
        log(S, "draftPick", p.id, p.name + " اختار " + TILES[dt].name + " (" + TILES[dt].price + " ألف)",
          { tile: dt, pickIndex: pend.pickIndex });
        pend.pickIndex++;
        if (pend.pickIndex >= pend.totalPicks || !pend.pool.length) {
          S.pending = null; S.phase = "playing"; S.stage = "awaitRoll";
          S.current = S.starter = S.order[0];
          finishDeal(S, null);
          log(S, "draft", null, "اكتمل الدرافت — يبدأ " + cur(S).name + " بترتيب القرعة", {});
        } else {
          pend.player = draftPicker(S, pend.pickIndex).id;
        }
        return { ok: true };
      }
      case "roll": {
        if (pend || S.stage !== "awaitRoll" || cur(S).id !== p.id || !p.alive)
          return err("turn", "ليس وقت الرمي");
        var d1 = 1 + Math.floor(rnd(S) * 6), d2 = 1 + Math.floor(rnd(S) * 6);
        S.dice = [d1, d2]; S.lastRollBy = p.id; p.turnsTaken++; S.turnCount++;
        var sum = d1 + d2, isDouble = d1 === d2;
        log(S, "roll", p.id, p.name + " رمى " + d1 + " + " + d2 + " = " + sum + (isDouble ? " (زوجي!)" : ""),
          { dice: [d1, d2], sum: sum });
        var from = p.pos;
        p.pos = (p.pos + sum) % N;
        log(S, "move", p.id, p.name + " يمشي " + sum + " خانات إلى " + TILES[p.pos].name,
          { from: from, to: p.pos, steps: sum });
        S.afterPending = isDouble && S.doubles < 1 && S.settings.rules.extraRoll ? "awaitRoll" : "awaitEnd";
        if (isDouble) S.doubles++; else S.doubles = 0;
        if (p.pos < from || p.pos === 0 && sum > 0 && from !== 0) {
          lapIncome(S, p);
          if (S.pending) { S.thenLand = { pid: p.id, depth: 0 }; S.stage = "pending"; return { ok: true }; }
        }
        resolveLanding(S, p, 0);
        return { ok: true };
      }
      case "buy": {
        if (!pend || pend.type !== "buy" || pend.player !== p.id) return err("pending", "لا عرض شراء لك");
        if (p.cash < pend.price) return err("cash", "نقدك لا يكفي — ارفض وادخل السيولة أو موّل قبلها");
        moveCash(S, p, null, pend.price, "buy", "شراء " + TILES[pend.tile].name);
        S.props[pend.tile].owner = p.id; p.stats.bought++;
        log(S, "buy", p.id, p.name + " اشترى " + TILES[pend.tile].name + " بـ" + pend.price + " ألف",
          { tile: pend.tile, amount: pend.price });
        S.pending = null; resume(S);
        return { ok: true };
      }
      case "decline": {
        if (!pend || pend.type !== "buy" || pend.player !== p.id) return err("pending", "لا عرض شراء لك");
        var tile = pend.tile;
        S.pending = null;
        if (!S.settings.rules.auctions) {
          log(S, "decline", p.id, p.name + " رفض شراء " + TILES[tile].name + " — يبقى للسوق (المزادات معطلة)", { tile: tile });
          resume(S);
        } else {
          log(S, "decline", p.id, p.name + " رفض شراء " + TILES[tile].name +
            (S.settings.rules.declinerBids ? " — يروح للمزاد ويقدر يزايد" : " — يروح للمزاد بدونه"), { tile: tile });
          startAuction(S, tile, S.settings.rules.declinerBids ? null : p.id, null);
        }
        return { ok: true };
      }
      case "bid": {
        if (!pend || pend.type !== "auction" || pend.participants.indexOf(p.id) < 0 || pend.passed[p.id])
          return err("auction", "لست في هذا المزاد");
        var amount = Math.floor(a.amount || 0);
        var minBid = pend.high ? pend.bid + 10 : pend.bid;
        if (amount < minBid) return err("bid", "المزايدة تبدأ من " + minBid);
        if (amount > p.cash) return err("cash", "مزايدتك أكبر من نقدك");
        pend.high = p.id; pend.bid = amount;
        log(S, "bid", p.id, p.name + " زايد بـ" + amount + " ألف على " + TILES[pend.tile].name,
          { tile: pend.tile, amount: amount });
        if (pend.participants.every(function (id) { return id === p.id || pend.passed[id]; })) closeAuction(S);
        return { ok: true };
      }
      case "passAuction": {
        if (!pend || pend.type !== "auction" || pend.participants.indexOf(p.id) < 0 || pend.passed[p.id])
          return err("auction", "لست في هذا المزاد");
        if (pend.high === p.id) return err("auction", "أنت الأعلى — لا تنسحب");
        pend.passed[p.id] = true;
        log(S, "passAuction", p.id, p.name + " انسحب من مزاد " + TILES[pend.tile].name, { tile: pend.tile });
        var remaining = pend.participants.filter(function (id) { return !pend.passed[id]; });
        if (remaining.length <= 1 && (pend.high || remaining.length === 0)) closeAuction(S);
        return { ok: true };
      }
      case "build": {
        if (!canManage(S, p) || pend) return err("turn", "التطوير في دورك فقط");
        var pr = S.props[a.tile];
        if (!pr || pr.owner !== p.id || TILES[a.tile].type !== "street") return err("own", "لا تملك هذا الحي");
        if (pr.mortgaged) return err("mort", "الحي مرهون — فك الرهن أولًا");
        if (pr.level >= 4) return err("max", "وصل معلم الحي — أعلى مستوى");
        if (p.freezeBuild) return err("freeze", "تطويرك مجمّد هذا الدور");
        var cost = buildCost(S, p.id, a.tile);
        if (p.cash < cost) return err("cash", "نقدك لا يكفي للتطوير (" + cost + ")");
        moveCash(S, p, null, cost, "build", "تطوير " + TILES[a.tile].name + " إلى " + LEVELS[pr.level + 1].name);
        pr.level++; p.stats.builds++;
        p.discount = 0; p.supportDiscount = 0; p.supportDiscountUntil = 0;
        log(S, "build", p.id, p.name + " طوّر " + TILES[a.tile].name + " إلى " + LEVELS[pr.level].name +
          " بـ" + cost + " ألف — إيجاره الآن " + rentFor(S, a.tile), { tile: a.tile, amount: cost, level: pr.level });
        return { ok: true };
      }
      case "sellBuilding": {
        if (!canManage(S, p)) return err("turn", "لا يمكنك البيع الآن");
        var pr2 = S.props[a.tile];
        if (!pr2 || pr2.owner !== p.id || !pr2.level) return err("own", "لا مبنى هنا لبيعه");
        var refund = Math.round(TILES[a.tile].price * LEVELS[pr2.level].costRate * 0.55);
        pr2.level--;
        moveCash(S, null, p, refund, "sellBuilding", "بيع مستوى تطوير في " + TILES[a.tile].name);
        log(S, "sellBuilding", p.id, p.name + " باع مستوى تطوير في " + TILES[a.tile].name + " بـ" + refund + " ألف",
          { tile: a.tile, amount: refund });
        if (S.pending && S.pending.type === "debt") processPayments(S);
        return { ok: true };
      }
      case "mortgage": {
        if (!canManage(S, p)) return err("turn", "لا يمكنك الرهن الآن");
        var pr3 = S.props[a.tile];
        if (!pr3 || pr3.owner !== p.id || pr3.mortgaged) return err("own", "لا يمكن رهن هذا الأصل");
        if (pr3.level > 0) return err("level", "بع مستويات التطوير أولًا ثم ارهن الأرض");
        pr3.mortgaged = true;
        moveCash(S, null, p, mortgageValue(a.tile), "mortgage", "رهن " + TILES[a.tile].name);
        log(S, "mortgage", p.id, p.name + " رهن " + TILES[a.tile].name + " وقبض " + mortgageValue(a.tile) + " ألف",
          { tile: a.tile, amount: mortgageValue(a.tile) });
        if (S.pending && S.pending.type === "debt") processPayments(S);
        return { ok: true };
      }
      case "unmortgage": {
        if (!canManage(S, p) || pend) return err("turn", "فك الرهن في دورك");
        var pr4 = S.props[a.tile];
        if (!pr4 || pr4.owner !== p.id || !pr4.mortgaged) return err("own", "الأصل غير مرهون");
        var c4 = unmortgageCost(a.tile);
        if (p.cash < c4) return err("cash", "نقدك لا يكفي لفك الرهن (" + c4 + ")");
        moveCash(S, p, null, c4, "unmortgage", "فك رهن " + TILES[a.tile].name);
        pr4.mortgaged = false;
        log(S, "unmortgage", p.id, p.name + " فك رهن " + TILES[a.tile].name + " بـ" + c4 + " ألف", { tile: a.tile, amount: c4 });
        return { ok: true };
      }
      case "takeLoan": {
        if (!canManage(S, p)) return err("turn", "التمويل في دورك أو عند التعثر");
        var lim = loanLimit(S, p.id);
        var amt = Math.floor(a.amount || lim);
        if (lim < 50) return err("loan", "لا حد تمويل متاح — تحتاج أصولًا غير مرهونة وبلا تمويل قائم");
        if (amt < 50 || amt > lim) return err("loan", "مبلغ التمويل بين ٥٠ و" + lim);
        p.loan = { balance: amt, free: false, freeAmount: 0 };
        moveCash(S, null, p, amt, "loan", "تمويل عقاري (فائدة ٦٪ كل جولة)");
        ledger(S, p, "debtDelta", 0, "رصيد التمويل " + amt, { debtDelta: amt, loanBalance: amt });
        log(S, "loan", p.id, p.name + " أخذ تمويلًا " + amt + " ألف بفائدة ٦٪ كل جولة", { amount: amt });
        if (S.pending && S.pending.type === "debt") processPayments(S);
        return { ok: true };
      }
      case "repayLoan": {
        if (!canManage(S, p) || pend) return err("turn", "السداد في دورك");
        if (!p.loan) return err("loan", "لا تمويل قائم");
        var pay = Math.min(p.loan.balance, Math.floor(a.amount || p.loan.balance));
        if (pay <= 0 || p.cash < pay) return err("cash", "نقدك لا يكفي للسداد");
        moveCash(S, p, null, pay, "repay", "سداد تمويل");
        p.loan.balance -= pay;
        if (p.loan.freeAmount > p.loan.balance) p.loan.freeAmount = Math.max(0, p.loan.balance);
        ledger(S, p, "debtDelta", 0, "رصيد التمويل بعد السداد " + Math.max(0, p.loan.balance),
          { debtDelta: -pay, loanBalance: Math.max(0, p.loan.balance) });
        if (p.loan.balance <= 0) p.loan = null;
        log(S, "repay", p.id, p.name + " سدّد " + pay + " ألف من تمويله" + (p.loan ? " (بقي " + p.loan.balance + ")" : " وأغلقه"),
          { amount: pay });
        return { ok: true };
      }
      case "tradeOffer": {
        if (pend) return err("pending", "انتظر حسم الالتزام الحالي قبل التفاوض");
        if (!p.alive) return err("alive", "أنت خارج اللعب");
        if (cur(S).id !== p.id) return err("turn", "التفاوض في دورك فقط — لا تقاطع دور غيرك");
        var to = byId(S, a.to);
        if (!to || !to.alive || to.id === p.id) return err("trade", "طرف التفاوض غير صالح");
        var give = normBundle(a.give), get = normBundle(a.get);
        if (!give || !get) return err("trade", "عرض غير صالح");
        if (!bundleValid(S, p, give) || !bundleValid(S, to, get)) return err("trade", "العرض فيه ما لا يملكه أحد الطرفين");
        if (!give.cash && !give.tiles.length || !get.cash && !get.tiles.length)
          return err("trade", "لازم كل طرف يعطي شيئًا");
        /* منع الهدية/صناعة الملك (P1-6): تبادل بلا أصل مرفوض، وقيمة طرف
           تتجاوز ضعف الآخر + ١٥٠ هامش تحلية مرفوضة — التفاوض الحقيقي يمر */
        if (!give.tiles.length && !get.tiles.length)
          return err("trade", "التبادل لازم يشمل أصلًا — نقد مقابل نقد هدية مقنّعة");
        var gv = tradeValue(S, give), tv = tradeValue(S, get);
        if (Math.max(gv, tv) > Math.min(gv, tv) * 2 + 150)
          return err("trade", "عرض غير متوازن — الفرق بين قيمتي الطرفين أكبر من المسموح");
        S.pending = { type: "trade", from: p.id, to: to.id, give: give, get: get, returnStage: S.stage };
        S.stage = "pending";
        p.lastTradeRound = S.round;
        log(S, "tradeOffer", p.id, p.name + " يعرض على " + to.name + ": " + bundleText(S, give) +
          " مقابل " + bundleText(S, get), { to: to.id });
        return { ok: true };
      }
      case "tradeAccept": case "tradeReject": case "tradeCancel": {
        if (!pend || pend.type !== "trade") return err("pending", "لا عرض تفاوض قائم");
        if (a.type === "tradeCancel" && pend.from !== p.id) return err("trade", "صاحب العرض فقط يلغيه");
        if (a.type !== "tradeCancel" && pend.to !== p.id) return err("trade", "العرض موجه لغيرك");
        if (a.type === "tradeAccept") {
          var from = byId(S, pend.from), dest = byId(S, pend.to);
          if (!bundleValid(S, from, pend.give) || !bundleValid(S, dest, pend.get))
            return err("trade", "تغيّرت الملكيات — العرض لم يعد صالحًا");
          var agv = tradeValue(S, pend.give), atv = tradeValue(S, pend.get);
          if (Math.max(agv, atv) > Math.min(agv, atv) * 2 + 150) {
            S.stage = pend.returnStage || "awaitEnd"; S.pending = null;
            return err("trade", "عرض غير متوازن — أُلغي");
          }
          moveCash(S, from, dest, pend.give.cash, "trade", "تفاوض مع " + dest.name);
          moveCash(S, dest, from, pend.get.cash, "trade", "تفاوض مع " + from.name);
          pend.give.tiles.forEach(function (i) { S.props[i].owner = dest.id; });
          pend.get.tiles.forEach(function (i) { S.props[i].owner = from.id; });
          from.stats.trades++; dest.stats.trades++;
          log(S, "trade", p.id, "تمت الصفقة بين " + from.name + " و" + dest.name + ": " +
            bundleText(S, pend.give) + " مقابل " + bundleText(S, pend.get), {});
        } else {
          log(S, "tradeReject", p.id, p.name + (a.type === "tradeCancel" ? " ألغى عرضه" : " رفض العرض"), {});
        }
        /* العودة لمرحلة ما قبل العرض: عرض قبل الرمي لا يسرق الرمية */
        S.stage = pend.returnStage || "awaitEnd"; S.pending = null;
        return { ok: true };
      }
      case "choice": {
        if (!pend || pend.type !== "choice" || pend.player !== p.id) return err("pending", "لا خيار مطلوب منك");
        var opt = pend.options[a.index === 1 ? 1 : 0];
        if (!opt) return err("choice", "خيار غير صالح");
        log(S, "choice", p.id, p.name + " اختار: " + opt.label, {});
        S.pending = null;
        applyEffect(S, p, opt, 0, null);
        return { ok: true };
      }
      case "payDebt": {
        if (!pend || pend.type !== "debt" || !pend.queue[0] || pend.queue[0].from !== p.id)
          return err("debt", "لا دين عليك الآن");
        if (p.cash < pend.queue[0].amount) return err("cash", "نقدك لا يكفي — بع أو ارهن أو موّل");
        processPayments(S);
        return { ok: true };
      }
      case "restructure": {
        if (!pend || pend.type !== "debt" || !pend.queue[0] || pend.queue[0].from !== p.id)
          return err("debt", "إعادة الهيكلة عند التعثر فقط");
        /* عجز حقيقي فقط (P1-6): من سيولته الكاملة (نقد+رهن+بيع+تمويل)
           تغطي الدين يجمعها ويدفع — لا إعادة هيكلة تطوعية بدين صغير
           تنقل النقد لحليف وتقبض حزمة إنقاذ */
        if (liquidity(S, p.id) >= pend.queue[0].amount)
          return err("debt", "سيولتك تغطي الدين — اجمعها (رهن/بيع/تمويل) وادفع، إعادة الهيكلة للعجز الحقيقي");
        restructure(S, p, pend.queue[0].to, pend.queue[0].reason, true);
        return { ok: true };
      }
      case "resign": {
        if (!p.alive) return err("alive", "أنت خارج اللعب");
        if (pend && (pend.type === "auction" || pend.type === "draft")) return err("pending", "احسم المزاد/الدرافت أولًا");
        /* انسحاب = خروج نهائي بكل الأنماط وبلا حزمة إنقاذ (P1-6):
           كان يعيد الهيكلة بـ٢٠٠ سيولة ويبقى حيًا خارج الطويل، فهدية
           تبادل ثم انسحاب متكرر تطبع مالًا بلا حد */
        resignPlayer(S, p);
        return { ok: true };
      }
      case "endTurn": {
        if (pend) return err("pending", "فيه التزام معلّق لازم ينحسم أولًا");
        if (cur(S).id !== p.id || S.stage !== "awaitEnd") return err("turn", "ليس وقت إنهاء الدور");
        log(S, "endTurn", p.id, p.name + " أنهى دوره", {});
        advanceTurn(S, a.now);
        return { ok: true };
      }
      default: return err("bad", "إجراء غير معروف: " + a.type);
    }
  }
  function tradeValue(S, b) {
    return b.cash + b.tiles.reduce(function (v, i) { return v + assetValue(S, i); }, 0);
  }
  function resignPlayer(S, p) {
    var pend = S.pending, creditor = null;
    if (pend && pend.type === "debt" && pend.queue[0] && pend.queue[0].from === p.id &&
        pend.queue[0].to && byId(S, pend.queue[0].to) && byId(S, pend.queue[0].to).alive)
      creditor = byId(S, pend.queue[0].to);
    ownedTiles(S, p.id).forEach(function (i) {
      if (creditor) S.props[i].owner = creditor.id;
      else { S.props[i].owner = null; S.props[i].level = 0; S.props[i].mortgaged = false; }
    });
    /* نقد المنسحب لدائنه أو للسوق بقيد كشف حساب — لا يتبخر صامتًا */
    if (p.cash > 0) moveCash(S, p, creditor, p.cash, "resign", "تسوية انسحاب");
    if (p.loan) ledger(S, p, "debtClear", 0, "أُغلق تمويل " + p.loan.balance + " بالانسحاب",
      { debtDelta: -p.loan.balance, loanBalance: 0 });
    p.cash = 0; p.loan = null; p.discount = 0; p.supportDiscount = 0; p.alive = false;
    log(S, "resign", p.id, p.name + " انسحب وخرج نهائيًا — أصوله " +
      (creditor ? "لدائنه " + creditor.name : "رجعت للسوق") + " وبلا سيولة إنقاذ", {});
    if (S.pending && S.pending.type === "debt")
      S.pending.queue = S.pending.queue.filter(function (q) { return q.from !== p.id; });
    if (S.pending && ((S.pending.type === "buy" || S.pending.type === "choice") && S.pending.player === p.id)) {
      S.pending = null; S.stage = "awaitEnd";
    } else if (S.pending && S.pending.type === "trade" && (S.pending.from === p.id || S.pending.to === p.id)) {
      S.stage = S.pending.returnStage || "awaitEnd"; S.pending = null;
    }
    if (S.thenLand && S.thenLand.pid === p.id) S.thenLand = null;
    if (alive(S).length <= 1) { finish(S, "آخر باقٍ"); return; }
    if (S.pending && S.pending.type === "debt") processPayments(S);
    else if (!S.pending && S.phase === "playing" && !cur(S).alive) advanceTurn(S);
  }
  function normBundle(b) {
    if (!b || typeof b !== "object") return null;
    var cash = Math.floor(b.cash || 0);
    if (!(cash >= 0 && cash <= 100000) || !Array.isArray(b.tiles) || b.tiles.length > 25) return null;
    var tiles = b.tiles.map(function (x) { return Math.floor(x); });
    if (tiles.some(function (t) { return !(t >= 0 && t < N && OWNABLE[TILES[t].type]); })) return null;
    if (new Set(tiles).size !== tiles.length) return null;
    return { cash: cash, tiles: tiles };
  }
  function bundleValid(S, p, b) {
    return p.cash >= b.cash && b.tiles.every(function (i) { return S.props[i].owner === p.id; });
  }
  function bundleText(S, b) {
    var parts = b.tiles.map(function (i) {
      return TILES[i].name + (S.props[i].level ? " (" + LEVELS[S.props[i].level].name + ")" : "") +
        /* إفصاح رهن صريح قبل القبول: لا إيجار وفك رهن مدفوع (09) */
        (S.props[i].mortgaged ? " (مرهونة — لا إيجار، فك رهنها " + unmortgageCost(i) + " ألفًا)" : "");
    });
    if (b.cash) parts.push(b.cash + " ألف نقدًا");
    return parts.join(" + ") || "لا شيء";
  }

  /* أثر الصفقة قبل التأكيد: حساب نقي بلا تعديل حالة، للطرفين — نقد،
   * ثروة، سيولة قابلة للتحصيل، أصول، وحصص جهات تتغير. الواجهة تعرضه
   * قبل القبول، والمحرك يعيد التحقق عند التنفيذ فلا يعتمد على العرض. */
  function tradePreview(S, offer) {
    if (!offer) return null;
    var from = byId(S, offer.from), to = byId(S, offer.to);
    var give = normBundle(offer.give), get = normBundle(offer.get);
    if (!from || !to || !give || !get) return null;
    function side(p, outB, inB) {
      var before = { cash: p.cash, netWorth: netWorth(S, p.id),
        liquidity: liquidity(S, p.id), assets: ownedTiles(S, p.id).length };
      var zonesBefore = {};
      outB.tiles.concat(inB.tiles).forEach(function (i) {
        if (TILES[i].zone) zonesBefore[TILES[i].zone] = zoneShare(S, p.id, TILES[i].zone);
      });
      var saved = {};
      outB.tiles.forEach(function (i) { saved[i] = S.props[i].owner; S.props[i].owner = null; });
      inB.tiles.forEach(function (i) { if (!(i in saved)) saved[i] = S.props[i].owner; S.props[i].owner = p.id; });
      var cash0 = p.cash; p.cash = p.cash - outB.cash + inB.cash;
      var after = { cash: p.cash, netWorth: netWorth(S, p.id),
        liquidity: liquidity(S, p.id), assets: ownedTiles(S, p.id).length };
      var zonesAfter = {};
      outB.tiles.concat(inB.tiles).forEach(function (i) {
        if (TILES[i].zone) zonesAfter[TILES[i].zone] = zoneShare(S, p.id, TILES[i].zone);
      });
      p.cash = cash0;
      Object.keys(saved).forEach(function (i) { S.props[i].owner = saved[i]; });
      return { id: p.id, name: p.name, before: before, after: after,
        delta: { cash: after.cash - before.cash, netWorth: after.netWorth - before.netWorth,
                 liquidity: after.liquidity - before.liquidity, assets: after.assets - before.assets },
        zoneShareBefore: zonesBefore, zoneShareAfter: zonesAfter };
    }
    var gv = tradeValue(S, give), tv = tradeValue(S, get);
    return { from: side(from, give, get), to: side(to, get, give),
      giveValue: gv, getValue: tv,
      balanced: Math.max(gv, tv) <= Math.min(gv, tv) * 2 + 150,
      valid: bundleValid(S, from, give) && bundleValid(S, to, get) };
  }
  function legalActions(S, pid) {
    var p = byId(S, pid), out = [];
    if (!p || !p.alive || S.phase === "gameover") return out;
    var pend = S.pending;
    if (pend) {
      if (pend.type === "draft" && pend.player === pid) {
        pend.pool.forEach(function (i) { out.push({ type: "draftPick", tile: i, price: TILES[i].price }); });
      } else if (pend.type === "buy" && pend.player === pid) {
        if (p.cash >= pend.price) out.push({ type: "buy", tile: pend.tile, price: pend.price });
        out.push({ type: "decline", tile: pend.tile });
      } else if (pend.type === "auction" && pend.participants.indexOf(pid) >= 0 && !pend.passed[pid]) {
        if (pend.high !== pid) {
          out.push({ type: "bid", tile: pend.tile, min: pend.high ? pend.bid + 10 : pend.bid });
          out.push({ type: "passAuction", tile: pend.tile });
        }
      } else if (pend.type === "choice" && pend.player === pid) {
        pend.options.forEach(function (o, i) { out.push({ type: "choice", index: i, label: o.label }); });
      } else if (pend.type === "trade") {
        if (pend.to === pid) out.push({ type: "tradeAccept" }, { type: "tradeReject" });
        if (pend.from === pid) out.push({ type: "tradeCancel" });
      } else if (pend.type === "debt" && pend.queue[0] && pend.queue[0].from === pid) {
        if (p.cash >= pend.queue[0].amount) out.push({ type: "payDebt", amount: pend.queue[0].amount });
        if (liquidity(S, pid) < pend.queue[0].amount)
          out.push({ type: "restructure", amount: pend.queue[0].amount, rescue: rescueFor(p.restructures) });
      }
    } else if (cur(S).id === pid) {
      if (S.stage === "awaitRoll") out.push({ type: "roll" });
      if (S.stage === "awaitEnd") out.push({ type: "endTurn" });
    }
    if (canManage(S, p)) {
      var inDebt = pend && (pend.type === "debt" || pend.type === "buy");
      ownedTiles(S, pid).forEach(function (i) {
        var pr = S.props[i];
        if (!inDebt && TILES[i].type === "street" && !pr.mortgaged && pr.level < 4 && !p.freezeBuild)
          out.push({ type: "build", tile: i, cost: buildCost(S, pid, i), canPay: p.cash >= buildCost(S, pid, i) });
        if (pr.level) out.push({ type: "sellBuilding", tile: i });
        if (!pr.mortgaged && !pr.level) out.push({ type: "mortgage", tile: i, amount: mortgageValue(i) });
        if (!inDebt && pr.mortgaged) out.push({ type: "unmortgage", tile: i, cost: unmortgageCost(i), canPay: p.cash >= unmortgageCost(i) });
      });
      var lim = loanLimit(S, pid);
      if (lim >= 50) out.push({ type: "takeLoan", max: lim });
      if (!inDebt && p.loan) out.push({ type: "repayLoan", balance: p.loan.balance });
      if (!pend) out.push({ type: "tradeOffer" });
    }
    return out;
  }

  /* ---------- الذكاء الاصطناعي: تقييم اقتصادي + استراتيجيات ---------- */
  var PROFILE = {
    developer:  { reserve: 170, buyAt: 0.92, buildBias: 1.0, auction: 1.0, tradePremium: 1.1 },
    collector:  { reserve: 140, buyAt: 0.9,  buildBias: 0.9,  auction: 1.0, tradePremium: 1.15 },
    liquidity:  { reserve: 200, buyAt: 0.8, buildBias: 0.95, auction: 0.9, tradePremium: 1.0 },
    speculator: { reserve: 110, buyAt: 0.9,  buildBias: 0.95, auction: 1.02, tradePremium: 1.08 },
    balanced:   { reserve: 150, buyAt: 0.86, buildBias: 1.05,  auction: 1.0, tradePremium: 1.15 }
  };
  function remainingRounds(S) {
    if (S.settings.rounds) return Math.max(1, S.settings.rounds - S.round + 1);
    return 12;
  }
  /* قيمة الأصل لهذا اللاعب: سعر + تآزر جهة + منع خصم + أفق زمني + دورة سوق.
   * الشراء في الركود أرخص من القيمة، وفي الازدهار أغلى — المضارب يستغلها. */
  function propValue(S, pid, i) {
    var t = TILES[i], v = t.price + buildingValue(i, S.props[i].level) * 0.85;
    if (t.type === "street") {
      var mine = zoneCount(S, pid, t.zone), size = ZONE_TILES[t.zone].length;
      if (mine + 1 >= size) v *= 1.38;                       /* يكمل الجهة */
      else if ((mine + 1) / size >= 0.5 && mine / size < 0.5) v *= 1.16;
      else if (mine > 0) v *= 1.06;
      /* منع خصم من إكمال جهته */
      var threat = alive(S).some(function (q) {
        return q.id !== pid && zoneCount(S, q.id, t.zone) >= size - 1 && S.props[i].owner !== q.id;
      });
      if (threat) v *= 1.22;
    } else if (t.type === "metro") {
      var c = ownedTiles(S, pid).filter(function (j) { return TILES[j].type === "metro"; }).length;
      v *= 1 + c * 0.18;
    }
    var horizon = 0.82 + Math.min(0.4, remainingRounds(S) * 0.028);
    var forecast = DATA.MARKET[S.marketNext].rentMult / DATA.MARKET[S.market].rentMult;
    return Math.round(v * horizon * (0.92 + 0.08 * forecast) * (0.9 + 0.1 * LAND_W[i]));
  }
  function evaluate(S, pid) {
    var p = byId(S, pid);
    var rentExposure = 0;
    TILES.forEach(function (t, i) {
      if (S.props[i] && S.props[i].owner && S.props[i].owner !== pid)
        rentExposure += rentFor(S, i) * 0.045 * LAND_W[i];
    });
    return netWorth(S, pid) + Math.min(p.cash, 300) * 0.25 - rentExposure * 2;
  }
  function aiDecide(S, pid) {
    var p = byId(S, pid);
    if (!p || !p.alive || S.phase === "gameover") return null;
    var prof = PROFILE[p.profile] || PROFILE.balanced;
    var pend = S.pending;
    if (pend) {
      if (pend.type === "draft" && pend.player === pid) {
        var bestTile = pend.pool.slice().sort(function (a, b) {
          return propValue(S, pid, b) - propValue(S, pid, a);
        })[0];
        return { type: "draftPick", tile: bestTile };
      }
      if (pend.type === "buy" && pend.player === pid) {
        var v = propValue(S, pid, pend.tile);
        var reserve = prof.reserve * (S.market === 0 ? 0.7 : 1);
        if (p.cash >= pend.price && v >= pend.price * prof.buyAt && p.cash - pend.price >= reserve * 0.35)
          return { type: "buy" };
        if (p.cash >= pend.price && v >= pend.price * 1.25) return { type: "buy" }; /* صفقة لا تفوّت */
        return { type: "decline" };
      }
      if (pend.type === "auction" && pend.participants.indexOf(pid) >= 0 && !pend.passed[pid] && pend.high !== pid) {
        var maxBid = Math.min(p.cash - prof.reserve * 0.4,
          propValue(S, pid, pend.tile) * prof.auction * (S.market === 0 ? 1.12 : 1));
        var minBid = pend.high ? pend.bid + 10 : pend.bid;
        if (minBid <= maxBid) {
          var jump = Math.min(Math.floor(maxBid / 5) * 5, minBid);
          return { type: "bid", amount: Math.max(minBid, Math.min(jump, Math.floor(maxBid / 5) * 5)) };
        }
        return { type: "passAuction" };
      }
      if (pend.type === "choice" && pend.player === pid) {
        return { type: "choice", index: aiChoice(S, p, pend) };
      }
      if (pend.type === "trade" && pend.to === pid) {
        var gain = bundleValue(S, pid, pend.give), loss = bundleValue(S, pid, pend.get);
        return { type: gain >= loss * (p.profile === "liquidity" ? 1.12 : 1.04) ? "tradeAccept" : "tradeReject" };
      }
      if (pend.type === "debt" && pend.queue[0] && pend.queue[0].from === pid) {
        var due = pend.queue[0].amount;
        if (p.cash >= due) return { type: "payDebt" };
        /* ترتيب جمع السيولة: تمويل رخيص، رهن الأقل قيمة، بيع مبنى الأقل عائدًا */
        var lim = loanLimit(S, pid);
        if (lim >= 50 && liquidity(S, pid) >= due) return { type: "takeLoan", amount: Math.min(lim, Math.max(50, due - p.cash + 60)) };
        var mort = ownedTiles(S, pid).filter(function (i) { return !S.props[i].mortgaged && !S.props[i].level; })
          .sort(function (a, b) { return propValue(S, pid, a) - propValue(S, pid, b); })[0];
        if (mort != null && liquidity(S, pid) >= due) return { type: "mortgage", tile: mort };
        var sell = ownedTiles(S, pid).filter(function (i) { return S.props[i].level > 0; })
          .sort(function (a, b) { return rentFor(S, a) / (buildingValue(a, S.props[a].level) || 1) -
                                         rentFor(S, b) / (buildingValue(b, S.props[b].level) || 1); })[0];
        if (sell != null && liquidity(S, pid) >= due) return { type: "sellBuilding", tile: sell };
        if (lim >= 50) return { type: "takeLoan", amount: lim };
        if (mort != null) return { type: "mortgage", tile: mort };
        if (sell != null) return { type: "sellBuilding", tile: sell };
        return { type: "restructure" };
      }
      return null;
    }
    if (cur(S).id !== pid) return null;
    /* إدارة قبل الرمي/بعد الهبوط: تطوير بأعلى عائد، فك رهن، سداد تمويل، تفاوض */
    var build = bestBuild(S, p, prof);
    if (build) return build;
    var unmort = ownedTiles(S, pid).filter(function (i) { return S.props[i].mortgaged; })
      .sort(function (a, b) { return propValue(S, pid, b) - propValue(S, pid, a); })[0];
    if (unmort != null && p.cash - unmortgageCost(unmort) > prof.reserve && remainingRounds(S) > 3)
      return { type: "unmortgage", tile: unmort };
    if (p.loan && p.cash - p.loan.balance > prof.reserve + 120) return { type: "repayLoan", amount: p.loan.balance };
    /* التبادل مركزي: الذكاء يعرض قبل الرمي وبعده (مرة لكل هدف بالجولة) */
    var trade = aiTradeOffer(S, p, prof);
    if (trade) return trade;
    if (S.stage === "awaitEnd") return { type: "endTurn" };
    if (S.stage === "awaitRoll") return { type: "roll" };
    return null;
  }
  /* نظرة عشوائية بلا استهلاك حالة اللعبة (قرارات الذكاء لا تغيّر بذرة النرد) */
  function rndPeek(S) { return ((S.seq * 2654435761) >>> 0) / 4294967296; }
  function bestBuild(S, p, prof) {
    if (p.freezeBuild || remainingRounds(S) <= 1) return null;
    var cands = ownedTiles(S, p.id).filter(function (i) {
      return TILES[i].type === "street" && !S.props[i].mortgaged && S.props[i].level < 4;
    }).map(function (i) {
      var cost = buildCost(S, p.id, i);
      var rentNow = rentFor(S, i);
      var pr = S.props[i]; pr.level++; var rentNext = rentFor(S, i); pr.level--;
      var opponents = Math.max(1, alive(S).length - 1);
      var expected = (rentNext - rentNow) * 0.05 * LAND_W[i] * opponents * remainingRounds(S)
        + cost * DATA.YIELD_RATE * remainingRounds(S);
      return { tile: i, cost: cost, roi: expected / cost };
    }).filter(function (c) { return p.cash - c.cost >= prof.reserve * 1.25; })
      .sort(function (a, b) { return b.roi - a.roi; });
    if (cands.length && cands[0].roi > 0.42 / prof.buildBias) /* الدخل المتوقع مقابل خسارة تصفية المباني ١٠٪ */
      return { type: "build", tile: cands[0].tile };
    return null;
  }
  function bundleValue(S, pid, b) {
    return b.cash + b.tiles.reduce(function (s, i) { return s + propValue(S, pid, i); }, 0);
  }
  function aiTradeOffer(S, p, prof) {
    if (remainingRounds(S) <= 1) return null;
    if (!p.tradeTried || p.tradeTried.round !== S.round) p.tradeTried = { round: S.round, keys: {} };
    /* أهداف: حي يكمل/يقرب جهتك، محطة مترو، أو حي يمنع خصمًا من الإكمال.
       العرض نقد، أو أرض لا يحتاجها العارض + نقد، بقيمة يقبلها الطرفان
       تقريبًا وضمن حارس التوازن. كل هدف يُجرَّب مرة بالجولة فلا حلقة. */
    var targets = TILES.filter(function (t) {
      if (!S.props[t.i] || !S.props[t.i].owner || S.props[t.i].owner === p.id) return false;
      if (t.type === "metro") return true;
      if (t.type !== "street") return false;
      var mine = zoneCount(S, p.id, t.zone), size = ZONE_TILES[t.zone].length;
      var ownerCount = zoneCount(S, S.props[t.i].owner, t.zone);
      return mine >= Math.ceil(size / 2) || mine + 1 >= size || ownerCount >= size - 1;
    }).sort(function (a, b) { return propValue(S, p.id, b.i) - propValue(S, p.id, a.i); });
    for (var ti = 0; ti < targets.length; ti++) {
      var t = targets[ti], owner = byId(S, S.props[t.i].owner);
      if (!owner || !owner.alive) continue;
      var key = t.i + ":" + owner.id;
      if (p.tradeTried.keys[key]) continue;
      var valueToOwner = propValue(S, owner.id, t.i);
      var valueToMe = propValue(S, p.id, t.i);
      if (valueToMe < valueToOwner * 0.92) continue;
      /* أرض مبادلة: أرض عندي لا تقرب جهتي ويقربها مالك الهدف */
      var swap = ownedTiles(S, p.id).filter(function (i) {
        return TILES[i].type === "street" && !S.props[i].level && !S.props[i].mortgaged &&
          zoneCount(S, p.id, TILES[i].zone) <= 1 &&
          zoneCount(S, owner.id, TILES[i].zone) >= 1;
      }).sort(function (a, b) { return propValue(S, owner.id, b) - propValue(S, owner.id, a); })[0];
      var offer, give;
      if (swap != null && propValue(S, owner.id, swap) >= valueToOwner * 0.55) {
        var cashPart = Math.max(0, Math.round((valueToOwner * prof.tradePremium -
          propValue(S, owner.id, swap)) / 5) * 5);
        give = { cash: cashPart, tiles: [swap] };
      } else {
        offer = Math.round(valueToOwner * prof.tradePremium / 5) * 5;
        offer = Math.min(offer, assetValue(S, t.i) * 2 + 150);
        give = { cash: offer, tiles: [] };
      }
      var get = { cash: 0, tiles: [t.i] };
      if (p.cash - give.cash < prof.reserve * 0.5) continue;
      var gv = tradeValue(S, give), tv = tradeValue(S, get);
      if (Math.max(gv, tv) > Math.min(gv, tv) * 2 + 150) continue;
      if (!bundleValid(S, p, give)) continue;
      p.tradeTried.keys[key] = 1;
      p.lastTradeRound = S.round;
      return { type: "tradeOffer", to: owner.id, give: give, get: get };
    }
    return null;
  }
  function aiChoice(S, p, pend) {
    var scores = pend.options.map(function (o) {
      switch (o.kind) {
        case "money": return o.amount || 0;
        case "skip": return -85;                       /* خسارة دور ≈ ٨٥ */
        case "freeLoan": return (o.amount || 0) * 0.35;
        case "sellBest": {
          var tiles = ownedTiles(S, p.id);
          if (!tiles.length) return 50;
          var best = tiles.sort(function (a, b) { return assetValue(S, b) - assetValue(S, a); })[0];
          return p.cash < 180 ? 90 : -40 - S.props[best].level * 30;
        }
        case "perLevel": {
          var lv = ownedTiles(S, p.id).reduce(function (s, i) { return s + S.props[i].level; }, 0);
          return (o.amount || 0) * lv;
        }
        case "freeze": return (o.amount || 0) - 45;
        default: return 0;
      }
    });
    return scores[1] > scores[0] ? 1 : 0;
  }
  function decisionMaker(S) {
    var pend = S.pending;
    if (!pend) return cur(S).id;
    if (pend.type === "buy" || pend.type === "choice" || pend.type === "draft") return pend.player;
    if (pend.type === "trade") return pend.to;
    if (pend.type === "debt") return pend.queue[0] ? pend.queue[0].from : cur(S).id;
    if (pend.type === "auction") {
      var rest = pend.participants.filter(function (id) { return !pend.passed[id] && pend.high !== id; });
      return rest.length ? rest[0] : null;
    }
    return cur(S).id;
  }
  function aiStep(S) {
    var actor = decisionMaker(S);
    if (!actor) return { ok: false, error: "none" };
    var action = aiDecide(S, actor);
    if (!action) return { ok: false, error: "stuck", actor: actor };
    action.id = "ai-" + (++S.actionSeq) + "-" + S.seq;
    action.now = S.startedAt + S.turnCount * 45000; /* وقت افتراضي للمحاكاة: ٤٥ث/دور */
    var res = applyAction(S, actor, action);
    return { ok: res.ok, actor: actor, action: action, error: res.error, msg: res.msg, events: res.events };
  }
  function simulate(opts) {
    opts = opts || {};
    var S = createGame(opts);
    var maxSteps = opts.maxSteps || 20000, steps = 0, stuck = null;
    while (S.phase !== "gameover" && steps < maxSteps) {
      var r = aiStep(S);
      steps++;
      if (!r.ok) { stuck = r; break; }
    }
    return { state: S, steps: steps, finished: S.phase === "gameover", stuck: stuck,
             standings: standings(S), winner: S.winner, winners: S.winners, tied: S.tied,
             rounds: S.round, turns: S.turnCount };
  }

  /* ---------- عرض عام/حفظ/تحقق ---------- */
  function pub(S) {
    var v = clone(S);
    delete v.rngState; delete v.seed; delete v.seenActions; delete v.thenLand;
    v.deckCount = S.deck.length; delete v.deck;
    v.currentId = cur(S).id;
    v.orderIds = (S.order || []).map(function (i) { return S.players[i].id; });
    v.starterId = S.players[S.starter] ? S.players[S.starter].id : null;
    if (v.pending && v.pending.type === "trade") v.pending.preview = tradePreview(S, S.pending);
    v.marketInfo = DATA.MARKET[S.market]; v.marketNextInfo = DATA.MARKET[S.marketNext];
    v.players.forEach(function (p) {
      p.netWorth = netWorth(S, p.id); p.liquidity = liquidity(S, p.id);
      p.yieldPerLap = portfolioYield(S, p.id); p.upkeepPerLap = upkeep(S, p.id);
      p.loanLimit = loanLimit(S, p.id); p.rescueNext = rescueFor(p.restructures);
      p.effectiveDiscount = effectiveDiscount(S, byId(S, p.id));
      p.debt = p.loan ? p.loan.balance : 0;
    });
    v.rents = TILES.map(function (t, i) { return rentFor(S, i); });
    v.prices = TILES.map(function (t, i) { return OWNABLE[t.type] ? marketPrice(S, i) : 0; });
    return v;
  }
  function serialize(S) { return JSON.stringify(clone(S)); }
  function deserialize(json) {
    var S = typeof json === "string" ? JSON.parse(json) : clone(json);
    /* حالات محفوظة قبل v209: أكمل الحقول الجديدة بافتراضيات معلنة */
    if (S && Array.isArray(S.players)) {
      if (!Array.isArray(S.order) || S.order.length !== S.players.length)
        S.order = S.players.map(function (_, i) { return i; });
      S.settings = normSettings(Object.assign({}, S.settings,
        { rules: (S.settings && S.settings.rules) || {} }));
      if (S.settings.mode === "long" && !S.settings.rounds) S.settings.rounds = 24;
      S.players.forEach(function (p, i) {
        if (p.seat == null) p.seat = i;
        if (p.orderPos == null) p.orderPos = S.order.indexOf(i);
        if (p.supportDiscount == null) p.supportDiscount = 0;
        if (p.supportDiscountUntil == null) p.supportDiscountUntil = 0;
        if (!p.tradeTried) p.tradeTried = {};
      });
    }
    var errs = validateState(S);
    if (errs.length) throw new Error("حالة غير صالحة: " + errs.join("؛ "));
    /* إصلاح حالة محفوظة عالقة من قبل إصلاح resume: دور عند لاعب خارج */
    if (S.phase === "playing" && !S.pending && S.players[S.current] && !S.players[S.current].alive && alive(S).length > 1)
      advanceTurn(S);
    return S;
  }
  function validateState(S) {
    var errs = [];
    if (!S || S.v !== 2) return ["إصدار حالة غير معروف"];
    if (!Array.isArray(S.players) || S.players.length < 2 || S.players.length > 8) errs.push("عدد لاعبين غير صالح");
    if (!Array.isArray(S.props) || S.props.length !== N) errs.push("اللوحة يجب أن تكون " + N + " خانة");
    (S.props || []).forEach(function (pr, i) {
      if (!OWNABLE[TILES[i].type]) { if (pr) errs.push("خانة غير عقارية لها ملكية: " + i); return; }
      if (!pr) { errs.push("خانة عقارية بلا حالة: " + i); return; }
      if (pr.owner && !byId(S, pr.owner)) errs.push("مالك غير معروف في " + i);
      if (pr.level < 0 || pr.level > 4) errs.push("مستوى تطوير خارج النطاق في " + i);
      if (pr.level && TILES[i].type !== "street") errs.push("تطوير على غير حي: " + i);
    });
    (S.players || []).forEach(function (p) {
      if (!(p.cash >= 0) || !isFinite(p.cash)) errs.push("نقد غير صالح: " + p.id);
      if (p.pos < 0 || p.pos >= N) errs.push("موضع خارج اللوحة: " + p.id);
      if (p.loan && !(p.loan.balance > 0)) errs.push("رصيد تمويل غير صالح: " + p.id);
    });
    if (S.market < 0 || S.market > 3 || S.marketNext < 0 || S.marketNext > 3) errs.push("حالة سوق غير صالحة");
    if (["playing", "draft", "gameover"].indexOf(S.phase) < 0) errs.push("طور مباراة مجهول: " + S.phase);
    if (["awaitRoll", "awaitEnd", "pending", "draftPick"].indexOf(S.stage) < 0)
      errs.push("مرحلة مجهولة: " + S.stage);
    if (!Array.isArray(S.order) || S.order.length !== (S.players || []).length ||
        new Set(S.order).size !== S.order.length ||
        S.order.some(function (i) { return !(i >= 0 && i < S.players.length && i % 1 === 0); }))
      errs.push("ترتيب قرعة غير صالح");
    var seenNames = {};
    (S.players || []).forEach(function (p) {
      if (!p.name || !String(p.name).trim()) errs.push("اسم فارغ: " + p.id);
      else if (Object.prototype.hasOwnProperty.call(seenNames, String(p.name).toLowerCase()))
        errs.push("اسم مكرر بلا تمييز: " + p.name);
      else Object.defineProperty(seenNames, String(p.name).toLowerCase(), { value: 1 });
    });
    var seenIds = {};
    (S.players || []).forEach(function (p) {
      if (!p.id || Object.prototype.hasOwnProperty.call(seenIds, p.id))
        errs.push("معرف لاعب مكرر أو مفقود: " + p.id);
      else Object.defineProperty(seenIds, p.id, { value: 1, enumerable: true });
    });
    if (Array.isArray(S.players)) {
      if (!(S.current >= 0 && S.current < S.players.length) || S.current % 1 !== 0)
        errs.push("مؤشر دور خارج النطاق: " + S.current);
      if (!(S.starter >= 0 && S.starter < S.players.length) || S.starter % 1 !== 0)
        errs.push("مؤشر بادئ جولة خارج النطاق: " + S.starter);
    }
    if (!Array.isArray(S.deck)) errs.push("رزمة بطاقات غير صالحة");
    else S.deck.forEach(function (id) {
      if (!Object.prototype.hasOwnProperty.call(CARD_BY_ID, id)) errs.push("بطاقة مجهولة في الرزمة: " + id);
    });
    if (S.thenLand && !byId(S, S.thenLand.pid)) errs.push("هبوط مؤجل للاعب غير معروف");
    if (S.pending) {
      var pend = S.pending;
      var ownableTile = function (i) { return i >= 0 && i < N && i % 1 === 0 && OWNABLE[TILES[i].type]; };
      var posAmount = function (x) { return typeof x === "number" && isFinite(x) && x > 0; };
      if (pend.type === "buy") {
        if (!byId(S, pend.player)) errs.push("عرض شراء للاعب غير معروف");
        if (!ownableTile(pend.tile)) errs.push("عرض شراء لخانة غير عقارية: " + pend.tile);
        if (!posAmount(pend.price)) errs.push("سعر شراء معلق غير صالح: " + pend.price);
      } else if (pend.type === "debt") {
        if (!Array.isArray(pend.queue) || !pend.queue.length) errs.push("طابور دين فارغ أو غير صالح");
        else pend.queue.forEach(function (q) {
          if (!q || !byId(S, q.from) || (q.to != null && !byId(S, q.to)))
            errs.push("دين معلق بطرف غير معروف");
          if (!q || !posAmount(q.amount)) errs.push("دين معلق بمبلغ غير صالح: " + (q && q.amount));
        });
      } else if (pend.type === "choice") {
        if (!byId(S, pend.player)) errs.push("خيار معلق للاعب غير معروف");
        if (!Array.isArray(pend.options) || !pend.options.length) errs.push("خيار معلق بلا خيارات");
      } else if (pend.type === "auction") {
        if (!ownableTile(pend.tile)) errs.push("مزاد على خانة غير عقارية: " + pend.tile);
        if (!posAmount(pend.bid)) errs.push("مزايدة معلقة غير صالحة: " + pend.bid);
        if (!Array.isArray(pend.participants) ||
            pend.participants.some(function (id) { return !byId(S, id); }))
          errs.push("مزاد بمشارك غير معروف");
      } else if (pend.type === "draft") {
        if (!byId(S, pend.player)) errs.push("درافت للاعب غير معروف");
        if (!Array.isArray(pend.pool) || pend.pool.some(function (i) { return !ownableTile(i); }))
          errs.push("حوض درافت غير صالح");
      } else if (pend.type === "trade") {
        if (!byId(S, pend.from) || !byId(S, pend.to)) errs.push("عرض تفاوض بطرف غير معروف");
      } else errs.push("التزام معلق مجهول النوع: " + pend.type);
    }
    return errs;
  }

  var api = {
    DATA: DATA, createGame: createGame, applyAction: applyAction, legalActions: legalActions,
    aiDecide: aiDecide, aiStep: aiStep, simulate: simulate, decisionMaker: decisionMaker,
    rentFor: rentFor, netWorth: netWorth, liquidity: liquidity, loanLimit: loanLimit,
    rescueFor: rescueFor, mortgageValue: mortgageValue, unmortgageCost: unmortgageCost, buildCost: buildCost,
    marketPrice: marketPrice, portfolioYield: portfolioYield, upkeep: upkeep,
    ownedTiles: ownedTiles, zoneShare: zoneShare, standings: standings,
    evaluate: evaluate, propValue: propValue, buildingValue: buildingValue, assetValue: assetValue,
    tradePreview: tradePreview, effectiveDiscount: effectiveDiscount, normalizeNames: normalizeNames,
    pub: pub, serialize: serialize, deserialize: deserialize, validateState: validateState
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MONOPOLY = api;
})(typeof window === "object" ? window : globalThis);
