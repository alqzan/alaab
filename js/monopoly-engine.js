/* «مونوبولي الرياض» — محرك نقي من الصفر: بلا واجهة ولا DOM ولا مؤقتات حقيقية (الوقت يُمرَّر من الخارج).
 * الحالة كائن عادي قابل للتسلسل JSON بالكامل (للحفظ والغرف وإعادة التشغيل)، والعشوائية ببذرة
 * مسجلة داخل الحالة فتُعاد أي مباراة حرفياً. كل إجراء يحمل معرّفاً فريداً: المكرر يُرفض دون أثر،
 * وغير القانوني يُرفض دون أي تعديل على الحالة.
 * القواعد والاقتصاد موافقة مع docs/agent-reports/monopoly-research.md:
 * ٢٢ حيًا أرخصها الرين ٦٠٠ وأغلاها القيروان ٤٢٠٠ ثم الملقا ٣٨٠٠، نقد بداية حسب عدد اللاعبين،
 * قرض عدالة 02: حد ٥٠٪ غير مرهون+٢٥٪ مبانٍ بسقف ٥٠٠٠ وأرضية إنقاذ ١٠٠٠، فائدة بسيطة
 * ٨٪/لفة بسقف ٢٥٪، مهلة لفتين+سماح لفة ورسم تأخر ٥٪، فاصل لفة، واستثمار قرضين كحد أقصى. النصوص والأصول أصلية؛ لا شيء من أي لعبة تجارية.
 * يعمل في Node (module.exports) والمتصفح (window.MONOPOLY بعد monopoly-data.js). */
(function (root) {
  "use strict";
  var DATA = (typeof module === "object" && module.exports)
    ? require("./monopoly-data.js") : root.MONOPOLY_DATA;
  var TILES = DATA.TILES, GROUPS = DATA.GROUPS;
  var OWNABLE = { street: 1, rail: 1, util: 1 };
  var GROUP_TILES = {};
  TILES.forEach(function (t) { if (t.group) (GROUP_TILES[t.group] = GROUP_TILES[t.group] || []).push(t.i); });
  var CARD_BY_ID = {};
  DATA.CHANCE.concat(DATA.COMMUNITY).forEach(function (c) { CARD_BY_ID[c.id] = c; });
  /* وزن هبوط تقريبي لكل خانة (المجموعات بعد الموقف أعلى هبوطاً) — لتقييم الذكاء الاصطناعي فقط */
  var LAND_W = [1, .9, .8, .9, .8, 1, 1, .9, 1, 1, 1.4, 1.1, 1, 1.1, 1.1, 1.1, 1.35, 1, 1.35, 1.3,
                1, 1.25, 1, 1.25, 1.2, 1.1, 1.1, 1.1, 1, 1.05, 1, 1, 1, .9, 1, 1.05, .9, .95, .8, .9];

  var DEFAULTS = {
    endMode: "last",          /* "last" آخر باقٍ | "majlis" ثاني إفلاس+ثروة | "timer" مؤقّت */
    timeLimitMs: 45 * 60 * 1000,
    maxRounds: 0,             /* 0 = بلا حد؛ نهاية بصافي الثروة بعد إكمال الجولة */
    startingCash: 0,          /* 0 = تلقائي حسب عدد اللاعبين */
    goSalary: 2000, jailFee: 500,
    auctionOnDecline: true,
    loansEnabled: true,
    houseSupply: 32, hotelSupply: 12
  };

  /* ---------- أدوات ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isInt(x) { return typeof x === "number" && isFinite(x) && Math.floor(x) === x; }
  function ceil10(x) { return Math.ceil(x / 10) * 10; }
  function byId(S, id) { for (var i = 0; i < S.players.length; i++) if (S.players[i].id === id) return S.players[i]; return null; }
  function alive(S) { return S.players.filter(function (p) { return p.alive; }); }
  function cur(S) { return S.players[S.current]; }
  function err(code, msg) { return { ok: false, error: code, msg: msg }; }

  /* RNG ببذرة (mulberry32) — حالته داخل S.rngState فتتسلسل وتُستأنف */
  function rnd(S) {
    S.rngState = (S.rngState + 0x6D2B79F5) >>> 0;
    var t = S.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(S, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(S) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function log(S, type, actor, msg, data) {
    var e = { seq: ++S.seq, type: type, actor: actor || null, msg: msg };
    if (data) for (var k in data) e[k] = data[k];
    S.log.push(e); if (S.log.length > 3000) S.log.splice(0, S.log.length - 3000);
    return e;
  }

  /* ---------- إنشاء ---------- */
  /* opts: {seed, now, settings, players:[{name, kind:"human"|"ai", token}]} — ٢ إلى ٨ لاعبين.
   * الذكاء الاصطناعي بأعلى صعوبة فقط؛ لا مستويات أخرى. */
  function createGame(opts) {
    opts = opts || {};
    var specs = opts.players || [];
    if (specs.length < 2 || specs.length > 8) throw new Error("عدد اللاعبين بين ٢ و٨");
    var set = Object.assign({}, DEFAULTS, opts.settings || {});
    var cash = set.startingCash > 0 ? set.startingCash : DATA.startingCash(specs.length);
    var seed = (opts.seed == null ? Math.floor(Math.random() * 4294967296) : opts.seed) >>> 0;
    var S = {
      v: 1, seed: seed, rngState: seed, settings: set,
      phase: "playing",            /* playing | gameover (المزاد/الدين/التداول في pending) */
      stage: "awaitRoll",          /* awaitRoll | awaitBuy | awaitEnd | pending */
      players: specs.map(function (sp, i) {
        return {
          id: "p" + (i + 1), name: String(sp.name || ("لاعب " + (i + 1))).slice(0, 30),
          kind: sp.kind === "ai" ? "ai" : "human",
          token: sp.token || DATA.TOKENS[i % DATA.TOKENS.length].id,
          cash: set.startingCash > 0 ? cash : DATA.startingCash(specs.length, i), pos: 0, alive: true, inJail: false, jailTurns: 0,
          jailCards: 0, jailCardDecks: [], laps: 0, turnsTaken: 0,
          loan: null, loanCooldownSteps: 0, investmentLoans: 0, bankruptTo: null,
          stats: { rentPaid: 0, rentEarned: 0, bought: 0, auctionsWon: 0, loansTaken: 0, doubles: 0 }
        };
      }),
      props: TILES.map(function (t) { return OWNABLE[t.type] ? { owner: null, houses: 0, mortgaged: false } : null; }),
      current: 0, round: 1, bankruptcies: 0, majlisEndPending: false, doublesCount: 0, turnDoubles: false, dice: null, lastRollBy: null,
      decks: { chance: [], community: [] },
      pending: null, auctionQueue: [], advanceAfterPending: false,
      housesLeft: set.houseSupply, hotelsLeft: set.hotelSupply,
      startedAt: opts.now || 0, deadline: set.endMode === "timer" ? (opts.now || 0) + set.timeLimitMs : 0,
      timeUp: false, winner: null, winners: null, endReason: null, standings: null,
      seq: 0, actionSeq: 0, seenActions: {}, log: []
    };
    S.decks.chance = shuffle(S, DATA.CHANCE.map(function (c) { return c.id; }));
    S.decks.community = shuffle(S, DATA.COMMUNITY.map(function (c) { return c.id; }));
    log(S, "start", null, "بدأت المباراة بـ" + specs.length + " لاعبين، نقد البداية " + cash + " ريال + تعويض ترتيب للمقاعد المتأخرة",
        { players: specs.length, startingCash: cash });
    return S;
  }

  /* ---------- حسابات الملكية والإيجار والثروة ---------- */
  function groupTiles(g) { return GROUP_TILES[g]; }
  function ownsGroup(S, pid, g) { return groupTiles(g).every(function (i) { return S.props[i].owner === pid; }); }
  function ownedTiles(S, pid) { var r = []; S.props.forEach(function (pr, i) { if (pr && pr.owner === pid) r.push(i); }); return r; }
  function countType(S, pid, type) { return ownedTiles(S, pid).filter(function (i) { return TILES[i].type === type; }).length; }
  function mortgageValue(i) { return Math.floor(TILES[i].price / 2); }
  function unmortgageCost(i) { return ceil10(mortgageValue(i) * 1.1); }
  function houseCost(i) { return GROUPS[TILES[i].group].houseCost; }

  function rentFor(S, i, diceTotal, mult) {
    var t = TILES[i], pr = S.props[i];
    if (!pr || !pr.owner || pr.mortgaged) return 0;
    var r;
    if (t.type === "street") {
      r = pr.houses > 0 ? t.rent[pr.houses]
        : t.baseRent * (ownsGroup(S, pr.owner, t.group) ? 2 : 1);
    } else if (t.type === "rail") {
      r = DATA.RAIL_RENT[countType(S, pr.owner, "rail")];
    } else {
      r = (diceTotal || 0) * DATA.UTIL_MULT[countType(S, pr.owner, "util")];
    }
    return r * (mult || 1);
  }

  /* صافي الثروة: نقد + أسعار الأراضي غير المرهونة + نصف المرهونة + كلفة المباني − رصيد القرض */
  function netWorth(S, pid) {
    var p = byId(S, pid); if (!p) return 0;
    var w = p.cash - (p.loan ? p.loan.balance : 0);
    ownedTiles(S, pid).forEach(function (i) {
      w += S.props[i].mortgaged ? mortgageValue(i) : TILES[i].price;
      if (S.props[i].houses) w += S.props[i].houses * houseCost(i);
    });
    return w;
  }
  /* أقصى نقد يمكن جمعه بالتصفية (بيع مبانٍ بنصف الكلفة + رهن) فوق النقد الحالي */
  function liquidationValue(S, pid) {
    var p = byId(S, pid), v = p.cash;
    ownedTiles(S, pid).forEach(function (i) {
      if (S.props[i].houses) v += Math.floor(S.props[i].houses * houseCost(i) / 2);
      if (!S.props[i].mortgaged) v += mortgageValue(i);
    });
    return v;
  }
  function loanAssets(S, pid) {
    var unmortgaged = 0, buildings = 0;
    ownedTiles(S, pid).forEach(function (i) {
      if (!S.props[i].mortgaged) unmortgaged += TILES[i].price;
      if (S.props[i].houses) buildings += S.props[i].houses * houseCost(i);
    });
    return { unmortgaged: unmortgaged, buildings: buildings, total: unmortgaged + buildings };
  }
  function loanLimit(S, pid, rescue) {
    var p = byId(S, pid);
    if (!S.settings.loansEnabled || !p || !p.alive || p.loan || p.laps < 1 || p.loanCooldownSteps > 0) return 0;
    if (!rescue && (p.investmentLoans || 0) >= 2) return 0;
    var a = loanAssets(S, pid);
    var lim = Math.floor(Math.min(5000, a.unmortgaged * 0.5 + a.buildings * 0.25) / 500) * 500;
    if (a.total >= 2000) lim = Math.max(1000, lim); /* أرضية إنقاذ */
    return Math.max(0, lim);
  }

  /* ---------- الدفع والدين ---------- */
  /* قائمة دفعات {from,to,amount,reason} تُنفذ بالترتيب؛ من يعجز يوقفها في pending debt
   * حتى يجمع المال (بيع/رهن/قرض/تداول) ويدفع، أو يفلس. resume يُستأنف بعد اكتمالها. */
  function enqueuePayments(S, queue, resume) {
    queue = queue.filter(function (q) { return q.amount > 0 && q.from !== q.to; });
    if (!queue.length) { resumeFlow(S, resume); return; }
    S.pending = { type: "debt", queue: queue, resume: resume || null };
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
        log(S, "debt", q.from, from.name + " مدين بـ" + q.amount + " ريال (" + q.reason + ") ونقده " + from.cash,
            { amount: q.amount, to: q.to, reason: q.reason });
        return; /* بانتظار جمع المال أو الإفلاس */
      }
      from.cash -= q.amount;
      if (q.to) { var to = byId(S, q.to); if (to) to.cash += q.amount; }
      if (q.reason === "rent") { from.stats.rentPaid += q.amount; if (q.to) byId(S, q.to).stats.rentEarned += q.amount; }
      if (q.reason === "loanDue" && from.loan) { from.loan = null; from.loanCooldownSteps = 40; }
      log(S, "pay", q.from, from.name + " دفع " + q.amount + " ريال" + (q.to ? " إلى " + byId(S, q.to).name : " للبنك") + " (" + q.reason + ")",
          { amount: q.amount, to: q.to, reason: q.reason });
      pend.queue.shift();
    }
    var resume = pend.resume; S.pending = null;
    resumeFlow(S, resume);
  }
  function resumeFlow(S, resume) {
    if (S.phase === "gameover") return;
    if (S.auctionQueue.length && !S.pending) { startNextAssetAuction(S, resume); return; }
    if (resume && resume.landing) { resolveLanding(S, byId(S, resume.landing.pid), resume.landing); return; }
    if (checkWin(S)) return;
    if (S.advanceAfterPending) { S.advanceAfterPending = false; advanceTurn(S); return; }
    S.stage = resume && resume.stage ? resume.stage : "awaitEnd";
  }
  function afterMove(S, p) {
    if (S.phase === "gameover" || S.pending) return;
    if (checkWin(S)) return;
    if (!p.alive) { advanceTurn(S); return; }
    S.stage = (S.turnDoubles && !p.inJail) ? "awaitRoll" : "awaitEnd";
    if (S.stage === "awaitRoll") log(S, "extraRoll", p.id, p.name + " رمى دبل وله رمية إضافية");
  }

  /* ---------- الحركة والهبوط ---------- */
  /* مرور باب الرياض: راتب + قرض (٨٪ بسيطة/لفة بسقف ٢٥٪، استحقاق بعد لفتين+سماح لفة).
   * يعيد دفعة قرض مستحقة إن وجدت لتُدرج قبل حلّ خانة الهبوط. */
  function passGo(S, p) {
    p.laps++;
    p.cash += S.settings.goSalary;
    log(S, "salary", p.id, p.name + " مرّ بباب الرياض وقبض " + S.settings.goSalary + " ريال", { amount: S.settings.goSalary, laps: p.laps });
    if (!p.loan) return null;
    p.loan.passes++;
    var cap = Math.floor(p.loan.principal * 0.25);
    var interest = Math.min(ceil10(p.loan.principal * 0.08), Math.max(0, cap - (p.loan.interestPaid || 0)));
    if (interest > 0) {
      p.loan.balance += interest; p.loan.interestPaid = (p.loan.interestPaid || 0) + interest;
      log(S, "loanInterest", p.id, "فائدة قرض " + p.name + " ٨٪ بسيطة: +" + interest + " ريال (الرصيد " + p.loan.balance + ")",
          { amount: interest, balance: p.loan.balance, passes: p.loan.passes });
    }
    if (p.loan.passes === 2 && !p.loan.lateFee) {
      var fee = ceil10(p.loan.principal * 0.05);
      p.loan.lateFee = fee; p.loan.balance += fee;
      log(S, "loanLate", p.id, "استحق قرض " + p.name + " ودخل سماح لفة واحدة مع رسم تأخر ٥٪: +" + fee + " ريال",
          { amount: fee, balance: p.loan.balance });
    }
    if (p.loan.passes >= 3) {
      log(S, "loanDue", p.id, "انتهى سماح قرض " + p.name + " واستحق إجباريًا: " + p.loan.balance + " ريال", { amount: p.loan.balance });
      return { from: p.id, to: null, amount: p.loan.balance, reason: "loanDue" };
    }
    return null;
  }
  /* تحريك للأمام steps خانة (أو إلى خانة محددة) مع راتب المرور؛ ثم حلّ الهبوط */
  function moveForward(S, p, steps, ctx) {
    if (p.loanCooldownSteps > 0) p.loanCooldownSteps = Math.max(0, p.loanCooldownSteps - steps);
    var from = p.pos, to = (from + steps) % 40, due = null;
    p.pos = to;
    log(S, "move", p.id, p.name + " تحرك من " + TILES[from].name + " إلى " + TILES[to].name, { from: from, to: to });
    if (from + steps >= 40) due = passGo(S, p);
    ctx = ctx || {}; ctx.pid = p.id; ctx.tile = to;
    if (due) enqueuePayments(S, [due], { landing: ctx });
    else resolveLanding(S, p, ctx);
  }
  function moveToTile(S, p, tile, ctx) {
    var steps = (tile - p.pos + 40) % 40;
    moveForward(S, p, steps, ctx);
  }
  function sendToJail(S, p, why) {
    p.pos = 10; p.inJail = true; p.jailTurns = 0; S.turnDoubles = false; S.doublesCount = 0;
    log(S, "jail", p.id, p.name + " ذهب إلى الموقف (" + why + ")", { why: why });
    afterMove(S, p);
  }

  function resolveLanding(S, p, ctx) {
    if (S.phase === "gameover" || !p.alive) { afterMove(S, p); return; }
    var i = p.pos, t = TILES[i], pr = S.props[i];
    ctx = ctx || {};
    if (OWNABLE[t.type]) {
      if (!pr.owner) {
        S.pending = { type: "buy", tile: i, pid: p.id };
        S.stage = "awaitBuy";
        log(S, "buyOffer", p.id, p.name + " وقف على " + t.name + " غير المملوكة — سعرها " + t.price + " ريال", { tile: i, price: t.price });
        return;
      }
      if (pr.owner === p.id || pr.mortgaged) {
        log(S, "landOwn", p.id, p.name + " وقف على " + t.name + (pr.owner === p.id ? " (ملكه)" : " (مرهونة، لا إيجار)"), { tile: i });
        afterMove(S, p); return;
      }
      var diceTotal = ctx.diceTotal || (S.dice ? S.dice[0] + S.dice[1] : 0);
      var rent = ctx.utilDice ? ctx.utilDice * 100 : rentFor(S, i, diceTotal, ctx.rentMult || 1);
      log(S, "rentDue", p.id, p.name + " وقف على " + t.name + " لمالكها " + byId(S, pr.owner).name + " — الإيجار " + rent + " ريال",
          { tile: i, amount: rent, to: pr.owner });
      enqueuePayments(S, [{ from: p.id, to: pr.owner, amount: rent, reason: "rent" }], { afterMovePid: p.id });
      return;
    }
    if (t.type === "tax") {
      log(S, "tax", p.id, p.name + " وقف على " + t.name + ": " + t.amount + " ريال", { tile: i, amount: t.amount });
      enqueuePayments(S, [{ from: p.id, to: null, amount: t.amount, reason: "tax" }], { afterMovePid: p.id });
      return;
    }
    if (t.type === "chance" || t.type === "community") { drawCard(S, p, t.type); return; }
    if (t.type === "gotojail") { sendToJail(S, p, "خانة إلى الموقف"); return; }
    log(S, "land", p.id, p.name + " وقف على " + t.name, { tile: i });
    afterMove(S, p);
  }
  /* resume خاص: بعد دفع إيجار/ضريبة/بطاقة نعود لمنطق ما بعد الحركة */
  var _resumeFlow = resumeFlow;
  resumeFlow = function (S, resume) {
    if (resume && resume.afterMovePid && S.phase !== "gameover") {
      if (S.auctionQueue.length && !S.pending) { startNextAssetAuction(S, resume); return; }
      if (checkWin(S)) return;
      if (S.advanceAfterPending) { S.advanceAfterPending = false; advanceTurn(S); return; }
      afterMove(S, byId(S, resume.afterMovePid)); return;
    }
    _resumeFlow(S, resume);
  };

  /* ---------- البطاقات ---------- */
  function drawCard(S, p, deckName) {
    var deck = S.decks[deckName];
    var id = deck.shift();
    var card = CARD_BY_ID[id], e = card.effect;
    log(S, "card", p.id, p.name + " سحب بطاقة " + (deckName === "chance" ? "فرصة الطريق" : "المجلس") + ": " + card.text,
        { deck: deckName, card: id });
    if (e.kind === "jailCard") {
      p.jailCards++; p.jailCardDecks.push(deckName);
      afterMove(S, p); return;
    }
    deck.push(id); /* تعود لأسفل المجموعة */
    applyCard(S, p, e);
  }
  function applyCard(S, p, e) {
    var others = alive(S).filter(function (x) { return x.id !== p.id; });
    switch (e.kind) {
      case "money":
        if (e.amount >= 0) { p.cash += e.amount; afterMove(S, p); }
        else enqueuePayments(S, [{ from: p.id, to: null, amount: -e.amount, reason: "card" }], { afterMovePid: p.id });
        break;
      case "payEach":
        enqueuePayments(S, others.map(function (x) { return { from: p.id, to: x.id, amount: e.amount, reason: "card" }; }), { afterMovePid: p.id });
        break;
      case "collectEach":
        enqueuePayments(S, others.map(function (x) { return { from: x.id, to: p.id, amount: e.amount, reason: "card" }; }), { afterMovePid: p.id });
        break;
      case "repairs": {
        var houses = 0, hotels = 0;
        ownedTiles(S, p.id).forEach(function (i) {
          if (S.props[i].houses === 5) hotels++; else houses += S.props[i].houses;
        });
        var total = houses * e.house + hotels * e.hotel;
        log(S, "repairs", p.id, "صيانة " + p.name + ": " + houses + " بيت و" + hotels + " فندق = " + total + " ريال",
            { houses: houses, hotels: hotels, amount: total });
        enqueuePayments(S, [{ from: p.id, to: null, amount: total, reason: "card" }], { afterMovePid: p.id });
        break;
      }
      case "moveTo": moveToTile(S, p, e.tile, {}); break;
      case "moveBack":
        p.pos = (p.pos - e.steps + 40) % 40;
        log(S, "move", p.id, p.name + " رجع إلى " + TILES[p.pos].name, { to: p.pos });
        resolveLanding(S, p, {});
        break;
      case "jail": sendToJail(S, p, "بطاقة"); break;
      case "nearest": {
        var target = -1;
        for (var k = 1; k <= 40; k++) { var idx = (p.pos + k) % 40; if (TILES[idx].type === e.what) { target = idx; break; } }
        var ctx = {};
        if (e.what === "rail") ctx.rentMult = e.rentMult || 1;
        else { var d = [1 + Math.floor(rnd(S) * 6), 1 + Math.floor(rnd(S) * 6)]; S.dice = d; ctx.utilDice = d[0] + d[1];
               log(S, "roll", p.id, p.name + " رمى النرد لمرفق البطاقة: " + d[0] + "+" + d[1], { dice: d.slice() }); }
        moveToTile(S, p, target, ctx);
        break;
      }
      case "payAndDraw":
        enqueuePayments(S, [{ from: p.id, to: null, amount: e.amount, reason: "card" }],
          { drawAfter: { pid: p.id, deck: e.deck } });
        break;
      default: afterMove(S, p);
    }
  }
  var _resumeFlow2 = resumeFlow;
  resumeFlow = function (S, resume) {
    if (resume && resume.drawAfter && S.phase !== "gameover") {
      if (checkWin(S)) return;
      drawCard(S, byId(S, resume.drawAfter.pid), resume.drawAfter.deck); return;
    }
    _resumeFlow2(S, resume);
  };

  /* ---------- المزاد ---------- */
  /* مزاد مفتوح: أي مشارك يزايد أو ينسحب في أي وقت؛ يبدأ من ١٠٠ وبزيادات ٥٠ على الأقل،
   * الرافض الأصلي يشارك، ومن انسحب لا يعود، ولا ينسحب صاحب أعلى مزايدة. */
  function startAuction(S, tile, resume, excludeId) {
    var parts = alive(S).filter(function (x) { return x.id !== excludeId; }).map(function (x) { return x.id; });
    if (!parts.length) { resumeFlow(S, resume); return; }
    S.pending = { type: "auction", tile: tile, participants: parts, passed: {}, bid: 0, high: null, resume: resume || null };
    S.stage = "pending";
    log(S, "auctionStart", null, "بدأ مزاد " + TILES[tile].name + " (سعرها " + TILES[tile].price + " ريال)", { tile: tile });
  }
  function startNextAssetAuction(S, resumeOverride) {
    var item = S.auctionQueue.shift();
    startAuction(S, item.tile, item.resume || resumeOverride || null, item.excludeId);
  }
  function finishAuction(S) {
    var pend = S.pending, tile = pend.tile, resume = pend.resume;
    S.pending = null;
    if (pend.high && pend.bid > 0) {
      var w = byId(S, pend.high);
      w.cash -= pend.bid;
      S.props[tile].owner = w.id; S.props[tile].mortgaged = false; S.props[tile].houses = 0;
      w.stats.auctionsWon++; w.stats.bought++;
      log(S, "auctionWin", w.id, w.name + " فاز بمزاد " + TILES[tile].name + " بـ" + pend.bid + " ريال", { tile: tile, amount: pend.bid });
    } else {
      log(S, "auctionNone", null, "انتهى مزاد " + TILES[tile].name + " بلا مشترٍ وبقيت للبنك", { tile: tile });
    }
    resumeFlow(S, resume);
  }
  function auctionMaybeEnd(S) {
    var pend = S.pending;
    if (!pend || pend.type !== "auction") return;
    var active = pend.participants.filter(function (id) { return !pend.passed[id] && byId(S, id).alive; });
    if (active.length === 0 || (active.length === 1 && pend.high === active[0])) finishAuction(S);
  }

  /* ---------- الإفلاس ---------- */
  /* لدائن لاعب: تُباع المباني بنصف كلفتها نقداً للدائن وتنتقل الأراضي (المرهونة تبقى مرهونة
   * ويدفع الدائن ١٠٪ من قيمة رهنها للبنك من النقد المستلم) وبطاقات الخروج.
   * للبنك: تُرفع الرهون وتُزال المباني وتُطرح الأراضي في مزادات متتابعة. القرض يُشطب. */
  function bankrupt(S, p, creditorId) {
    var tiles = ownedTiles(S, p.id);
    p.alive = false; p.inJail = false; p.bankruptTo = creditorId || null;
    S.bankruptcies = (S.bankruptcies || 0) + 1;
    if (S.settings.endMode === "majlis" && S.bankruptcies >= 2) S.majlisEndPending = true;
    var loanWritten = p.loan ? p.loan.balance : 0; p.loan = null;
    log(S, "bankrupt", p.id, p.name + " أفلس" + (creditorId ? " لصالح " + byId(S, creditorId).name : " للبنك"),
        { to: creditorId, tiles: tiles.slice(), loanWrittenOff: loanWritten });
    if (creditorId && byId(S, creditorId).alive) {
      var cred = byId(S, creditorId), cash = p.cash;
      tiles.forEach(function (i) {
        if (S.props[i].houses) {
          cash += Math.floor(S.props[i].houses * houseCost(i) / 2);
          returnBuildings(S, i);
        }
        S.props[i].owner = cred.id;
        if (S.props[i].mortgaged) cash -= ceil10(mortgageValue(i) * 0.1);
      });
      cred.cash += Math.max(0, cash);
      if (cash < 0) enqueueLaterDebt(S, cred.id, -cash);
      cred.jailCards += p.jailCards;
      cred.jailCardDecks = cred.jailCardDecks.concat(p.jailCardDecks);
    } else {
      tiles.forEach(function (i) {
        if (S.props[i].houses) returnBuildings(S, i);
        S.props[i].owner = null; S.props[i].mortgaged = false; S.props[i].houses = 0;
        S.auctionQueue.push({ tile: i, resume: null, excludeId: p.id });
      });
      p.jailCardDecks.forEach(function (d) { S.decks[d].push(d === "chance" ? "ch-jailcard" : "co-jailcard"); });
    }
    p.cash = 0; p.jailCards = 0; p.jailCardDecks = [];
    if (cur(S).id === p.id) S.advanceAfterPending = true;
  }
  function enqueueLaterDebt(S, pid, amount) {
    /* رسم نقل رهن تجاوز النقد المستلم: دين للبنك يُعالج بعد انتهاء الإجراء الحالي */
    S.deferredDebt = (S.deferredDebt || []).concat([{ from: pid, to: null, amount: amount, reason: "transferFee" }]);
  }
  function returnBuildings(S, i) {
    var h = S.props[i].houses;
    if (h === 5) S.hotelsLeft++; else S.housesLeft += h;
    S.props[i].houses = 0;
  }

  /* ---------- نهاية الدور والفوز ---------- */
  function standings(S) {
    return S.players.map(function (p) {
      return { id: p.id, name: p.name, alive: p.alive, cash: p.cash, netWorth: netWorth(S, p.id),
               tiles: ownedTiles(S, p.id).length,
               groups: Object.keys(GROUPS).filter(function (g) { return ownsGroup(S, p.id, g); }).length };
    }).sort(function (a, b) {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return b.netWorth - a.netWorth || b.cash - a.cash || b.tiles - a.tiles || b.groups - a.groups;
    });
  }
  function endGame(S, reason) {
    if (S.phase === "gameover") return;
    S.phase = "gameover"; S.endReason = reason; S.pending = null; S.auctionQueue = [];
    S.standings = standings(S);
    var top = S.standings[0];
    S.winners = S.standings.filter(function (x) {
      return x.alive === top.alive && x.netWorth === top.netWorth && x.cash === top.cash &&
             x.tiles === top.tiles && x.groups === top.groups;
    }).map(function (x) { return x.id; });
    S.winner = S.winners[0];
    log(S, "gameover", S.winner, "انتهت المباراة (" + reason + ") والفائز " +
        S.winners.map(function (id) { return byId(S, id).name; }).join(" و") +
        " بصافي ثروة " + top.netWorth + " ريال", { reason: reason, winners: S.winners.slice() });
  }
  function checkWin(S) {
    if (S.phase === "gameover") return true;
    var a = alive(S);
    if (a.length <= 1) { endGame(S, "lastStanding"); return true; }
    return false;
  }
  function roundComplete(S) {
    var a = alive(S); if (!a.length) return false;
    var t = a[0].turnsTaken;
    return t > 0 && a.every(function (p) { return p.turnsTaken === t; });
  }
  function advanceTurn(S) {
    if (S.phase === "gameover") return;
    if (checkWin(S)) return;
    var prev = cur(S); prev.turnsTaken++;
    S.doublesCount = 0; S.turnDoubles = false;
    /* نهاية مؤقت/جولات: بعد إكمال الجولة بالتساوي بين الأحياء */
    if ((S.timeUp || S.majlisEndPending || (S.settings.maxRounds > 0 && S.round >= S.settings.maxRounds)) && roundComplete(S)) {
      endGame(S, S.majlisEndPending ? "secondBankruptcy" : S.timeUp ? "timer" : "maxRounds"); return;
    }
    var n = S.players.length, idx = S.current;
    do { idx = (idx + 1) % n; } while (!S.players[idx].alive);
    if (idx <= S.current) S.round++;
    S.current = idx; S.stage = "awaitRoll";
    log(S, "turn", cur(S).id, "دور " + cur(S).name + " (الجولة " + S.round + ")", { round: S.round });
    if (S.deferredDebt && S.deferredDebt.length) {
      var q = S.deferredDebt; S.deferredDebt = [];
      enqueuePayments(S, q, { stage: "awaitRoll" });
    }
  }

  /* استئناف حركة مؤجلة بعد دفع غرامة الخروج القسري من الموقف */
  var _resumeFlow3 = resumeFlow;
  resumeFlow = function (S, resume) {
    if (resume && resume.moveAfter && S.phase !== "gameover") {
      var p = byId(S, resume.moveAfter.pid);
      if (!p.alive) { if (!checkWin(S)) advanceTurn(S); return; }
      p.inJail = false; p.jailTurns = 0;
      moveForward(S, p, resume.moveAfter.steps, {}); return;
    }
    _resumeFlow3(S, resume);
  };

  /* ---------- صلاحيات الإدارة ---------- */
  /* البناء/الرهن/القرض/التداول: صاحب الدور قبل الرمي أو بعده أو أثناء قرار الشراء،
   * والمدين أثناء جمع مال الدين. المزاد والتداول المعلّق يجمّدان بقية الإدارة. */
  function canManage(S, p) {
    if (!p || !p.alive || S.phase === "gameover") return false;
    if (S.pending && S.pending.type === "debt") return S.pending.queue.length && S.pending.queue[0].from === p.id;
    if (S.pending && S.pending.type === "buy") return S.pending.pid === p.id;
    if (S.pending) return false;
    return cur(S).id === p.id && (S.stage === "awaitRoll" || S.stage === "awaitEnd");
  }
  function tradeFee(S, tiles) {
    return tiles.reduce(function (s, i) { return s + (S.props[i].mortgaged ? ceil10(mortgageValue(i) * 0.1) : 0); }, 0);
  }
  function validBundle(S, pid, b) {
    if (!b || typeof b !== "object") return "حزمة تداول غير صالحة";
    if (!isInt(b.cash) || b.cash < 0) return "نقد التداول يجب أن يكون عدداً صحيحاً غير سالب";
    if (!isInt(b.jailCards) || b.jailCards < 0 || b.jailCards > byId(S, pid).jailCards) return "بطاقات خروج غير متاحة";
    if (!Array.isArray(b.tiles)) return "قائمة أراضٍ غير صالحة";
    var seen = {};
    for (var k = 0; k < b.tiles.length; k++) {
      var i = b.tiles[k];
      if (!isInt(i) || !S.props[i] || S.props[i].owner !== pid) return "أرض لا يملكها العارض: " + i;
      if (seen[i]) return "أرض مكررة في العرض";
      seen[i] = 1;
      if (TILES[i].type === "street" && groupTiles(TILES[i].group).some(function (j) { return S.props[j].houses > 0; }))
        return "لا تُتداول أرض في مجموعة عليها مبانٍ — بِع المباني أولاً";
    }
    return null;
  }

  /* ---------- تطبيق الإجراءات ---------- */
  /* applyAction(S, playerId, action, now) — action.id إلزامي وفريد؛ الناجح يُسجَّل فلا يتكرر أثره،
   * وغير القانوني يرجع {ok:false,error,msg} دون أي تعديل. يرجع {ok:true,events:[...]}. */
  function applyAction(S, playerId, action, now) {
    if (!action || typeof action.type !== "string") return err("badAction", "إجراء غير صالح");
    if (typeof action.id !== "string" || !action.id) return err("missingId", "كل إجراء يحتاج معرّفاً فريداً");
    if (S.seenActions[action.id]) return err("duplicate", "إجراء مكرر: " + action.id);
    if (S.phase === "gameover") return err("gameover", "المباراة منتهية");
    var p = byId(S, playerId);
    if (action.type === "tick") {
      if (!p && playerId !== "@system") return err("unknownPlayer", "لاعب غير معروف");
    } else if (!p) return err("unknownPlayer", "لاعب غير معروف");
    else if (!p.alive) return err("bankrupt", "اللاعب مفلس وخارج المباراة");

    var before = S.seq;
    var res = dispatch(S, p, action, now || 0);
    if (!res.ok) return res;
    S.seenActions[action.id] = 1;
    var keys = Object.keys(S.seenActions);
    if (keys.length > 2000) keys.slice(0, keys.length - 2000).forEach(function (k) { delete S.seenActions[k]; });
    if (S.settings.endMode === "timer" && now && S.deadline && now >= S.deadline && !S.timeUp) {
      S.timeUp = true;
      log(S, "timeUp", null, "انتهى وقت المباراة — تُكمل الجولة الحالية ثم يُحسم بصافي الثروة");
    }
    return { ok: true, events: S.log.filter(function (e) { return e.seq > before; }) };
  }

  function dispatch(S, p, a, now) {
    var pend = S.pending, isCur = p && cur(S).id === p.id;
    switch (a.type) {
      case "tick": {
        if (S.settings.endMode === "timer" && S.deadline && now >= S.deadline) {
          if (!S.timeUp) { S.timeUp = true; log(S, "timeUp", null, "انتهى وقت المباراة — تُكمل الجولة الحالية ثم يُحسم بصافي الثروة"); }
          if (!S.pending && S.stage === "awaitRoll" && roundComplete(S)) endGame(S, "timer");
        }
        return { ok: true };
      }
      case "roll": {
        if (!isCur || S.stage !== "awaitRoll" || pend) return err("notYourRoll", "ليس وقت رميك");
        var d = [1 + Math.floor(rnd(S) * 6), 1 + Math.floor(rnd(S) * 6)];
        S.dice = d; S.lastRollBy = p.id;
        var dbl = d[0] === d[1], steps = d[0] + d[1];
        log(S, "roll", p.id, p.name + " رمى " + d[0] + "+" + d[1] + (dbl ? " (دبل)" : ""), { dice: d.slice() });
        if (p.inJail) {
          p.jailTurns++;
          if (dbl) {
            p.inJail = false; p.jailTurns = 0; S.turnDoubles = false; S.doublesCount = 0;
            log(S, "jailExit", p.id, p.name + " خرج من الموقف بالدبل");
            moveForward(S, p, steps, { diceTotal: steps });
          } else if (p.jailTurns >= 3) {
            log(S, "jailForced", p.id, p.name + " فشل ثلاث مرات في الموقف وسيدفع الغرامة ويتحرك");
            enqueuePayments(S, [{ from: p.id, to: null, amount: S.settings.jailFee, reason: "jailFee" }],
              { moveAfter: { pid: p.id, steps: steps } });
          } else {
            log(S, "jailStay", p.id, p.name + " بقي في الموقف (محاولة " + p.jailTurns + " من ٣)");
            S.stage = "awaitEnd";
          }
          return { ok: true };
        }
        if (dbl) { S.doublesCount++; p.stats.doubles++; } else S.doublesCount = 0;
        if (S.doublesCount >= 3) { sendToJail(S, p, "ثلاثة دبلات متتالية"); return { ok: true }; }
        S.turnDoubles = dbl;
        moveForward(S, p, steps, { diceTotal: steps });
        return { ok: true };
      }
      case "payJail": {
        if (!isCur || !p.inJail || S.stage !== "awaitRoll" || pend) return err("notInJail", "لست في الموقف أو ليس دورك");
        if (p.cash < S.settings.jailFee) return err("insufficient", "نقدك لا يكفي للغرامة — ارهن أو بِع أولاً");
        p.cash -= S.settings.jailFee; p.inJail = false; p.jailTurns = 0;
        log(S, "jailExit", p.id, p.name + " دفع غرامة " + S.settings.jailFee + " ريال وخرج من الموقف", { amount: S.settings.jailFee });
        return { ok: true };
      }
      case "useJailCard": {
        if (!isCur || !p.inJail || S.stage !== "awaitRoll" || pend) return err("notInJail", "لست في الموقف أو ليس دورك");
        if (p.jailCards < 1) return err("noCard", "لا بطاقة خروج معك");
        var deckName = p.jailCardDecks.shift();
        p.jailCards--;
        S.decks[deckName].push(deckName === "chance" ? "ch-jailcard" : "co-jailcard");
        p.inJail = false; p.jailTurns = 0;
        log(S, "jailExit", p.id, p.name + " استخدم بطاقة الخروج من الموقف");
        return { ok: true };
      }
      case "buy": {
        if (!pend || pend.type !== "buy" || pend.pid !== p.id) return err("noBuyOffer", "لا عرض شراء معلّقاً لك");
        var t = TILES[pend.tile];
        if (p.cash < t.price) return err("insufficient", "نقدك لا يكفي — ارهن أو اقترض أو ارفض للمزاد");
        p.cash -= t.price; S.props[pend.tile].owner = p.id; p.stats.bought++;
        log(S, "buy", p.id, p.name + " اشترى " + t.name + " بـ" + t.price + " ريال", { tile: pend.tile, amount: t.price });
        S.pending = null; afterMove(S, p);
        return { ok: true };
      }
      case "decline": {
        if (!pend || pend.type !== "buy" || pend.pid !== p.id) return err("noBuyOffer", "لا عرض شراء معلّقاً لك");
        var tile = pend.tile; S.pending = null;
        log(S, "decline", p.id, p.name + " رفض شراء " + TILES[tile].name, { tile: tile });
        if (S.settings.auctionOnDecline) startAuction(S, tile, { afterMovePid: p.id }, null);
        else afterMove(S, p);
        return { ok: true };
      }
      case "bid": {
        if (!pend || pend.type !== "auction") return err("noAuction", "لا مزاد جارياً");
        if (pend.participants.indexOf(p.id) < 0 || pend.passed[p.id]) return err("notInAuction", "لست مشاركاً في هذا المزاد");
        if (!isInt(a.amount)) return err("badBid", "المزايدة يجب أن تكون عدداً صحيحاً");
        var min = pend.bid === 0 ? 100 : pend.bid + 50;
        if (a.amount < min) return err("bidTooLow", "أقل مزايدة الآن " + min + " ريال");
        if (a.amount > p.cash) return err("insufficient", "مزايدتك تتجاوز نقدك");
        pend.bid = a.amount; pend.high = p.id;
        log(S, "bid", p.id, p.name + " زايد بـ" + a.amount + " ريال على " + TILES[pend.tile].name, { tile: pend.tile, amount: a.amount });
        auctionMaybeEnd(S);
        return { ok: true };
      }
      case "passAuction": {
        if (!pend || pend.type !== "auction") return err("noAuction", "لا مزاد جارياً");
        if (pend.participants.indexOf(p.id) < 0 || pend.passed[p.id]) return err("notInAuction", "لست مشاركاً في هذا المزاد");
        if (pend.high === p.id) return err("highBidder", "صاحب أعلى مزايدة لا ينسحب");
        pend.passed[p.id] = 1;
        log(S, "passAuction", p.id, p.name + " انسحب من مزاد " + TILES[pend.tile].name, { tile: pend.tile });
        auctionMaybeEnd(S);
        return { ok: true };
      }
      case "build": case "sellBuilding": case "mortgage": case "unmortgage": {
        if (!canManage(S, p)) return err("cannotManage", "لا يمكنك إدارة العقارات الآن");
        return manageProperty(S, p, a);
      }
      case "takeLoan": {
        if (!canManage(S, p)) return err("cannotManage", "لا يمكنك الاقتراض الآن");
        if (!S.settings.loansEnabled) return err("loansOff", "القروض معطلة في هذه المباراة");
        if (p.loan) return err("hasLoan", "عليك قرض قائم — سدّده أولاً");
        if (p.laps < 1) return err("firstLap", "لا قرض في أول لفة");
        if (p.loanCooldownSteps > 0) return err("loanCooldown", "فاصل لفة كاملة بعد سداد القرض السابق");
        var rescue = !!(pend && pend.type === "debt" && pend.queue[0] && pend.queue[0].from === p.id);
        if (!rescue && (p.investmentLoans || 0) >= 2) return err("investmentLoanLimit", "حد قروض الاستثمار قرضان في المباراة");
        if (!rescue && S.settings.endMode === "timer" && S.timeUp) return err("loanTooLate", "لا قرض استثمار بعد انتهاء وقت المباراة");
        if (!isInt(a.amount) || a.amount < 500 || a.amount % 500 !== 0) return err("badLoan", "القرض بمضاعفات ٥٠٠ وبحد أدنى ٥٠٠");
        var lim = loanLimit(S, p.id, rescue);
        if (a.amount > lim) return err("loanLimit", "حدّ قرضك الآن " + lim + " ريال");
        p.loan = { principal: a.amount, balance: a.amount, passes: 0, interestPaid: 0, lateFee: 0,
                   purpose: rescue ? "rescue" : "investment", takenRound: S.round };
        if (!rescue) p.investmentLoans = (p.investmentLoans || 0) + 1;
        p.cash += a.amount; p.stats.loansTaken++;
        log(S, "loan", p.id, p.name + " اقترض " + a.amount + " ريال من البنك (٨٪ بسيطة لكل لفة بسقف ٢٥٪، مهلة لفتين + سماح لفة)",
            { amount: a.amount, limit: lim, purpose: p.loan.purpose });
        return { ok: true };
      }
      case "repayLoan": {
        if (!canManage(S, p)) return err("cannotManage", "لا يمكنك السداد الآن");
        if (!p.loan) return err("noLoan", "لا قرض عليك");
        if (!isInt(a.amount) || a.amount <= 0 || a.amount > p.loan.balance) return err("badRepay", "مبلغ سداد غير صالح");
        if (a.amount > p.cash) return err("insufficient", "نقدك لا يكفي لهذا السداد");
        p.cash -= a.amount; p.loan.balance -= a.amount;
        log(S, "loanRepay", p.id, p.name + " سدّد " + a.amount + " ريال من قرضه (المتبقي " + p.loan.balance + ")",
            { amount: a.amount, balance: p.loan.balance });
        if (p.loan.balance === 0) { p.loan = null; p.loanCooldownSteps = 40; }
        return { ok: true };
      }
      case "tradeOffer": {
        if (!canManage(S, p)) return err("cannotManage", "لا يمكنك عرض تداول الآن");
        var to = byId(S, a.to);
        if (!to || !to.alive || to.id === p.id) return err("badTradePartner", "شريك تداول غير صالح");
        var give = a.give || {}, get = a.get || {};
        var e1 = validBundle(S, p.id, give), e2 = validBundle(S, to.id, get);
        if (e1 || e2) return err("badBundle", e1 || e2);
        var giveVal = give.cash + give.tiles.length + give.jailCards, getVal = get.cash + get.tiles.length + get.jailCards;
        if (!giveVal || !getVal) return err("emptyTrade", "العرض يجب أن يعطي ويأخذ شيئاً");
        if (give.cash > p.cash || get.cash > to.cash) return err("insufficient", "نقد أحد الطرفين لا يكفي");
        if (p.cash - give.cash + get.cash - tradeFee(S, get.tiles) < 0) return err("insufficient", "نقدك لا يغطي رسم نقل الرهن");
        if (to.cash - get.cash + give.cash - tradeFee(S, give.tiles) < 0) return err("insufficient", "نقد الطرف الآخر لا يغطي رسم نقل الرهن");
        /* أي التزام معلّق (شراء/دين) ينتظر خلف العرض ويعود بعده كما كان */
        S.pending = { type: "trade", from: p.id, to: to.id, give: clone(give), get: clone(get),
                      resumeStage: S.stage, pendBefore: pend || null };
        S.stage = "pending";
        log(S, "tradeOffer", p.id, p.name + " عرض تداولاً على " + to.name, { to: to.id, give: clone(give), get: clone(get) });
        return { ok: true };
      }
      case "tradeAccept": case "tradeReject": case "tradeCancel": {
        if (!pend || pend.type !== "trade") return err("noTrade", "لا عرض تداول معلّقاً");
        if (a.type === "tradeAccept" && pend.to !== p.id) return err("notTradeTarget", "العرض ليس لك");
        if (a.type === "tradeReject" && pend.to !== p.id) return err("notTradeTarget", "العرض ليس لك");
        if (a.type === "tradeCancel" && pend.from !== p.id) return err("notTradeOwner", "العرض ليس عرضك");
        var from = byId(S, pend.from), target = byId(S, pend.to), debtPend = pend.pendBefore;
        S.pending = null;
        if (a.type !== "tradeAccept") {
          log(S, a.type, p.id, p.name + (a.type === "tradeReject" ? " رفض" : " ألغى") + " عرض التداول");
          restoreAfterTrade(S, pend, debtPend);
          return { ok: true };
        }
        /* إعادة تحقق كاملة قبل التنفيذ */
        if (validBundle(S, from.id, pend.give) || validBundle(S, target.id, pend.get) ||
            pend.give.cash > from.cash || pend.get.cash > target.cash) {
          log(S, "tradeVoid", p.id, "سقط عرض التداول لأن الأصول تغيرت");
          restoreAfterTrade(S, pend, debtPend);
          return { ok: true };
        }
        var feeFrom = tradeFee(S, pend.get.tiles), feeTo = tradeFee(S, pend.give.tiles);
        from.cash += pend.get.cash - pend.give.cash - feeFrom;
        target.cash += pend.give.cash - pend.get.cash - feeTo;
        pend.give.tiles.forEach(function (i) { S.props[i].owner = target.id; });
        pend.get.tiles.forEach(function (i) { S.props[i].owner = from.id; });
        moveJailCards(from, target, pend.give.jailCards);
        moveJailCards(target, from, pend.get.jailCards);
        log(S, "trade", from.id, "تم تداول بين " + from.name + " و" + target.name +
            (feeFrom + feeTo ? " (رسوم نقل رهن " + (feeFrom + feeTo) + " ريال)" : ""),
            { to: target.id, give: pend.give, get: pend.get });
        restoreAfterTrade(S, pend, debtPend);
        return { ok: true };
      }
      case "payDebt": {
        if (!pend || pend.type !== "debt" || !pend.queue.length) return err("noDebt", "لا دين معلّقاً");
        var q = pend.queue[0];
        if (q.from !== p.id) return err("notDebtor", "الدين ليس عليك");
        if (p.cash < q.amount) return err("insufficient", "نقدك " + p.cash + " والدين " + q.amount + " — اجمع المال أولاً");
        processPayments(S);
        return { ok: true };
      }
      case "bankrupt": {
        if (!pend || pend.type !== "debt" || !pend.queue.length) return err("noDebt", "الإفلاس يكون عند عجز عن دين معلّق");
        var dq = pend.queue[0];
        if (dq.from !== p.id) return err("notDebtor", "الدين ليس عليك");
        var creditor = dq.to, resume = pend.resume;
        pend.queue = pend.queue.filter(function (x) { return x.from !== p.id; });
        bankrupt(S, p, creditor);
        if (pend.queue.length) { S.pending = pend; processPayments(S); }
        else { S.pending = null; resumeFlow(S, resume); }
        return { ok: true };
      }
      case "resign": {
        if (!isCur || pend || (S.stage !== "awaitRoll" && S.stage !== "awaitEnd"))
          return err("cannotResign", "الانسحاب في دورك فقط وبلا التزامات معلّقة");
        bankrupt(S, p, null);
        resumeFlow(S, null);
        return { ok: true };
      }
      case "endTurn": {
        if (!isCur || S.stage !== "awaitEnd" || pend) return err("cannotEnd", "لا يمكنك إنهاء الدور الآن");
        advanceTurn(S);
        return { ok: true };
      }
      default: return err("unknownAction", "إجراء غير معروف: " + a.type);
    }
  }
  function restoreAfterTrade(S, pend, pendBefore) {
    if (pendBefore) {
      S.pending = pendBefore;
      S.stage = pendBefore.type === "buy" ? "awaitBuy" : "pending";
      return;
    }
    S.stage = pend.resumeStage || "awaitRoll";
  }
  function moveJailCards(from, to, n) {
    for (var k = 0; k < n; k++) { from.jailCards--; to.jailCards++; to.jailCardDecks.push(from.jailCardDecks.shift()); }
  }

  function manageProperty(S, p, a) {
    var i = a.tile, t = TILES[i], pr = S.props[i];
    if (!isInt(i) || !pr) return err("badTile", "خانة غير قابلة للإدارة");
    if (pr.owner !== p.id) return err("notOwner", "لا تملك " + t.name);
    if (a.type === "build") {
      if (t.type !== "street") return err("notStreet", "البناء على المدن فقط");
      if (!ownsGroup(S, p.id, t.group)) return err("noGroup", "البناء يحتاج المجموعة كاملة");
      if (groupTiles(t.group).some(function (j) { return S.props[j].mortgaged; }))
        return err("groupMortgaged", "فكّ رهن كل المجموعة قبل البناء");
      if (pr.houses >= 5) return err("maxHouses", "عليها فندق أصلاً");
      var min = Math.min.apply(null, groupTiles(t.group).map(function (j) { return S.props[j].houses; }));
      if (pr.houses !== min) return err("unevenBuild", "البناء متوازن: ابنِ على الأقل مباني أولاً");
      var cost = houseCost(i);
      if (pr.houses === 4 && S.hotelsLeft < 1) return err("noHotels", "نفدت فنادق البنك");
      if (pr.houses < 4 && S.housesLeft < 1) return err("noHouses", "نفدت بيوت البنك");
      if (p.cash < cost) return err("insufficient", "نقدك لا يكفي للبناء (" + cost + " ريال)");
      p.cash -= cost;
      if (pr.houses === 4) { S.hotelsLeft--; S.housesLeft += 4; } else S.housesLeft--;
      pr.houses++;
      log(S, "build", p.id, p.name + " بنى " + (pr.houses === 5 ? "فندقاً" : "بيتاً رقم " + pr.houses) + " في " + t.name + " بـ" + cost + " ريال",
          { tile: i, houses: pr.houses, amount: cost });
      return { ok: true };
    }
    if (a.type === "sellBuilding") {
      if (!pr.houses) return err("noBuilding", "لا مباني في " + t.name);
      var max = Math.max.apply(null, groupTiles(t.group).map(function (j) { return S.props[j].houses; }));
      if (pr.houses !== max) return err("unevenSell", "البيع متوازن: بِع من الأكثر مباني أولاً");
      var c = houseCost(i), refund;
      if (pr.houses === 5 && S.housesLeft < 4) {
        refund = Math.floor(5 * c / 2); S.hotelsLeft++; pr.houses = 0;
        log(S, "sellBuilding", p.id, p.name + " باع فندق " + t.name + " كاملاً بـ" + refund + " ريال (لا بيوت في البنك للاستبدال)", { tile: i, amount: refund });
      } else {
        refund = Math.floor(c / 2);
        if (pr.houses === 5) { S.hotelsLeft++; S.housesLeft -= 4; } else S.housesLeft++;
        pr.houses--;
        log(S, "sellBuilding", p.id, p.name + " باع مبنى في " + t.name + " بـ" + refund + " ريال (بقي " + pr.houses + ")", { tile: i, houses: pr.houses, amount: refund });
      }
      p.cash += refund;
      return { ok: true };
    }
    if (a.type === "mortgage") {
      if (pr.mortgaged) return err("alreadyMortgaged", t.name + " مرهونة أصلاً");
      if (t.type === "street" && groupTiles(t.group).some(function (j) { return S.props[j].houses > 0; }))
        return err("groupBuilt", "بِع مباني المجموعة كلها قبل رهن أي مدينة فيها");
      pr.mortgaged = true;
      p.cash += mortgageValue(i);
      log(S, "mortgage", p.id, p.name + " رهن " + t.name + " وقبض " + mortgageValue(i) + " ريال", { tile: i, amount: mortgageValue(i) });
      return { ok: true };
    }
    /* unmortgage */
    if (!pr.mortgaged) return err("notMortgaged", t.name + " ليست مرهونة");
    var uc = unmortgageCost(i);
    if (p.cash < uc) return err("insufficient", "فكّ الرهن يكلف " + uc + " ريالاً (القيمة +١٠٪)");
    p.cash -= uc; pr.mortgaged = false;
    log(S, "unmortgage", p.id, p.name + " فكّ رهن " + t.name + " بـ" + uc + " ريال", { tile: i, amount: uc });
    return { ok: true };
  }

  /* ---------- الذكاء الاصطناعي (أعلى صعوبة فقط) ---------- */
  /* تقييم بلا غش: لا يرى النرد القادم ولا ترتيب البطاقات؛ يعرف الحالة العامة فقط.
   * يجمع: قيمة استراتيجية للأرض (اكتمال مجموعة/حرمان خصم/وزن هبوط)، سيولة واحتياطي
   * ديناميكي بحسب أخطر إيجار قادم، عائد البناء (البيت الثالث أولاً)، وقرارات
   * شراء/مزاد/بناء/رهن/تداول/موقف/قرض كلها من نفس دالة التقييم. */
  var DICE_P = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map(function (x) { return x / 36; });
  function groupCounts(S, i) {
    var counts = {};
    groupTiles(TILES[i].group).forEach(function (j) {
      var o = S.props[j].owner; if (o) counts[o] = (counts[o] || 0) + 1;
    });
    return counts;
  }
  function propValue(S, pid, i) {
    var t = TILES[i], pr = S.props[i], v;
    if (t.type === "rail") {
      var c = countType(S, pid, "rail") + (pr.owner === pid ? 0 : 1);
      v = [0, 2200, 2700, 3400, 4300][Math.min(4, c)];
    } else if (t.type === "util") {
      v = countType(S, pid, "util") + (pr.owner === pid ? 0 : 1) >= 2 ? 2000 : 1450;
    } else {
      var counts = groupCounts(S, i), n = groupTiles(t.group).length;
      var mine = counts[pid] || 0, oppBest = 0;
      Object.keys(counts).forEach(function (k) { if (k !== pid) oppBest = Math.max(oppBest, counts[k]); });
      var factor = 0.92 + 0.22 * LAND_W[i];
      if (mine >= n) factor += 0.75;
      else if (mine === n - 1) factor += 0.62;        /* هذه الأرض تكمل المجموعة */
      else factor += 0.16 * mine;
      if (oppBest === n - 1 && pr.owner !== pid) factor += alive(S).length <= 2 ? 0.65 : 0.4;
      v = t.price * factor;
      if (pr.owner === pid && pr.houses) v += pr.houses * houseCost(i) * 0.95;
    }
    if (pr.mortgaged) v *= 0.58;
    return v;
  }
  function exposure(S, p) {
    var ex = 0, worst = 0;
    for (var steps = 2; steps <= 12; steps++) {
      var i = (p.pos + steps) % 40, pr = S.props[i];
      if (pr && pr.owner && pr.owner !== p.id && !pr.mortgaged) {
        var r = rentFor(S, i, 7, 1);
        ex += r * DICE_P[steps]; worst = Math.max(worst, r);
      }
    }
    return { expected: ex, worst: worst };
  }
  function reserve(S, p) {
    var unowned = S.props.filter(function (pr) { return pr && !pr.owner; }).length;
    var base = alive(S).length <= 2 ? 200 : unowned > 14 ? 350 : unowned > 6 ? 600 : 900;
    return Math.min(3800, base + exposure(S, p).worst * 0.4);
  }
  function evaluate(S, pid) {
    var p = byId(S, pid); if (!p || !p.alive) return -1e9;
    var v = p.cash + p.jailCards * 300 - (p.loan ? p.loan.balance * 1.06 : 0);
    ownedTiles(S, pid).forEach(function (i) { v += propValue(S, pid, i); });
    var ex = exposure(S, p);
    v -= ex.expected * 0.55;
    if (p.cash < reserve(S, p)) v -= (reserve(S, p) - p.cash) * 0.35;  /* عقوبة سيولة */
    return v;
  }
  function buildOptions(S, p) {
    var opts = [];
    ownedTiles(S, p.id).forEach(function (i) {
      var t = TILES[i], pr = S.props[i];
      if (t.type !== "street" || pr.houses >= 5 || !ownsGroup(S, p.id, t.group)) return;
      if (groupTiles(t.group).some(function (j) { return S.props[j].mortgaged; })) return;
      var min = Math.min.apply(null, groupTiles(t.group).map(function (j) { return S.props[j].houses; }));
      if (pr.houses !== min) return;
      if (pr.houses === 4 && S.hotelsLeft < 1) return;
      if (pr.houses < 4 && S.housesLeft < 1) return;
      var cost = houseCost(i);
      var before = pr.houses === 0 ? t.baseRent * 2 : t.rent[pr.houses];
      var delta = t.rent[pr.houses + 1] - before;
      opts.push({ tile: i, cost: cost, delta: delta, to: pr.houses + 1, roi: delta / cost });
    });
    return opts.sort(function (a, b) { return b.roi - a.roi; });
  }
  /* إجراء جمع مال: رهن الأقل قيمة استراتيجية أولاً، ثم بيع مبانٍ، مع حماية المجموعات المكتملة */
  function raiseAction(S, p, needCash) {
    var mortgageable = ownedTiles(S, p.id).filter(function (i) {
      if (S.props[i].mortgaged) return false;
      return TILES[i].type !== "street" ||
        !groupTiles(TILES[i].group).some(function (j) { return S.props[j].houses > 0; });
    }).sort(function (a, b) {
      var lossA = propValue(S, p.id, a) - mortgageValue(a), lossB = propValue(S, p.id, b) - mortgageValue(b);
      return lossA - lossB;
    });
    var sellable = ownedTiles(S, p.id).filter(function (i) {
      if (!S.props[i].houses) return false;
      var max = Math.max.apply(null, groupTiles(TILES[i].group).map(function (j) { return S.props[j].houses; }));
      return S.props[i].houses === max;
    }).sort(function (a, b) { return TILES[a].rent[S.props[a].houses] - TILES[b].rent[S.props[b].houses]; });
    var hasBuiltSet = sellable.length > 0;
    if (mortgageable.length && (!hasBuiltSet || !(TILES[mortgageable[0]].group && ownsGroup(S, p.id, TILES[mortgageable[0]].group))))
      return { type: "mortgage", tile: mortgageable[0] };
    if (sellable.length) return { type: "sellBuilding", tile: sellable[0] };
    if (mortgageable.length) return { type: "mortgage", tile: mortgageable[0] };
    return null;
  }
  function loanAction(S, p, need) {
    if (alive(S).length <= 2 && !(S.pending && S.pending.type === "debt")) return null;
    var rescue = !!(S.pending && S.pending.type === "debt" && S.pending.queue[0] && S.pending.queue[0].from === p.id);
    var lim = loanLimit(S, p.id, rescue);
    if (lim < 500) return null;
    var amt = Math.min(lim, Math.max(500, Math.ceil(need / 500) * 500));
    return { type: "takeLoan", amount: amt };
  }
  function aiTradeProposal(S, p) {
    if (alive(S).length <= 2) return null; /* ثنائيًا: لا تمويل للخصم الوحيد نقدًا */
    if (!canManage(S, p)) return null;
    S.aiTradeTried = S.aiTradeTried || {};
    var res = reserve(S, p);
    /* أرض تكمل مجموعتي أو تحرم خصماً على وشك الإكمال */
    var targets = [];
    S.props.forEach(function (pr, i) {
      if (!pr || !pr.owner || pr.owner === p.id || !byId(S, pr.owner).alive) return;
      if (TILES[i].type === "street") {
        var counts = groupCounts(S, i), n = groupTiles(TILES[i].group).length;
        if ((counts[p.id] || 0) === n - 1) targets.push({ tile: i, urgency: 2 });
        else if ((counts[pr.owner] || 0) === n - 1 && (counts[p.id] || 0) >= 1) targets.push({ tile: i, urgency: 1 });
      } else if (TILES[i].type === "rail" && countType(S, p.id, "rail") === 3) targets.push({ tile: i, urgency: 1 });
    });
    targets.sort(function (a, b) { return b.urgency - a.urgency; });
    for (var k = 0; k < targets.length; k++) {
      var i = targets[k].tile, owner = byId(S, S.props[i].owner);
      var key = p.id + ">" + owner.id + ":" + i;
      if ((S.aiTradeTried[key] || 0) >= 3) continue;
      var worth = propValue(S, p.id, i);
      /* مبادلة: أرض عندي تكمل مجموعة الخصم + نقد يوازن */
      var swap = ownedTiles(S, p.id).filter(function (j) {
        if (TILES[j].type !== "street") return false;
        if (groupTiles(TILES[j].group).some(function (x) { return S.props[x].houses > 0; })) return false;
        var counts = groupCounts(S, j), n = groupTiles(TILES[j].group).length;
        return (counts[owner.id] || 0) === n - 1 && (counts[p.id] || 0) < n - 1;
      })[0];
      if (S.props[i].houses || (TILES[i].type === "street" &&
          groupTiles(TILES[i].group).some(function (j) { return S.props[j].houses > 0; }))) continue;
      var give, get = { cash: 0, tiles: [i], jailCards: 0 };
      if (alive(S).length <= 2 && swap != null) continue; /* لا مقايضة تُكمل للخصم الوحيد */
      if (swap != null) {
        var diff = Math.round((worth - propValue(S, owner.id, swap)) / 50) * 50;
        give = { cash: Math.max(0, Math.min(diff, p.cash - res)), tiles: [swap], jailCards: 0 };
        if (diff < 0) get.cash = Math.min(-diff, owner.cash);
      } else {
        if (alive(S).length <= 2 && S.props.filter(function (x) { return x && !x.owner; }).length > 6) continue;
        var offer = Math.min(Math.floor(worth * (alive(S).length <= 2 ? 0.9 : 0.98) / 50) * 50, p.cash - res);
        if (offer < TILES[i].price * 1.05) continue;
        give = { cash: offer, tiles: [], jailCards: 0 };
      }
      if (give.cash < 0) continue;
      /* تغطية رسوم نقل الرهن حتى لا يُرفض العرض شكلياً */
      var feeMe = tradeFee(S, get.tiles), feeOpp = tradeFee(S, give.tiles);
      if (owner.cash - get.cash + give.cash - feeOpp < 0)
        give.cash += Math.ceil((feeOpp + get.cash - give.cash - owner.cash) / 50) * 50;
      if (p.cash - give.cash + get.cash - feeMe < 0) {
        var short = give.cash + feeMe - get.cash - p.cash;
        if (give.cash >= short) give.cash -= Math.ceil(short / 50) * 50; else continue;
      }
      if (give.cash < 0 || give.cash > p.cash || get.cash > owner.cash) continue;
      /* تحقق أخير بعد أي تعديل: رسما نقل الرهن مغطيان عند الطرفين معاً */
      if (p.cash - give.cash + get.cash - feeMe < 0) continue;
      if (owner.cash - get.cash + give.cash - feeOpp < 0) continue;
      S.aiTradeTried[key] = (S.aiTradeTried[key] || 0) + 1;
      return { type: "tradeOffer", to: owner.id, give: give, get: get };
    }
    return null;
  }
  function aiTradeAccept(S, p, pend) {
    var before = evaluate(S, p.id), oppBefore = evaluate(S, pend.from);
    var C = clone(S);
    var from = byId(C, pend.from), me = byId(C, p.id);
    from.cash += pend.get.cash - pend.give.cash - tradeFee(C, pend.get.tiles);
    me.cash += pend.give.cash - pend.get.cash - tradeFee(C, pend.give.tiles);
    pend.give.tiles.forEach(function (i) { C.props[i].owner = p.id; });
    pend.get.tiles.forEach(function (i) { C.props[i].owner = pend.from; });
    me.jailCards += pend.give.jailCards - pend.get.jailCards;
    from.jailCards += pend.get.jailCards - pend.give.jailCards;
    if (me.cash < 0 || from.cash < 0) return false;
    var deltaMe = evaluate(C, p.id) - before;
    var deltaOpp = evaluate(C, pend.from) - oppBefore;
    var completesOpp = pend.get.tiles.some(function (i) {
      return TILES[i].type === "street" && ownsGroup(C, pend.from, TILES[i].group) && !ownsGroup(S, pend.from, TILES[i].group);
    });
    var threshold = completesOpp ? 0.95 : 0.62;
    return deltaMe - threshold * Math.max(0, deltaOpp) > 40;
  }

  function aiDecide(S, pid) {
    var p = byId(S, pid);
    if (!p || !p.alive || S.phase === "gameover") return null;
    var pend = S.pending;
    /* ثنائيًا: قاعدة «اشترِ كل شيء وابنِ رخيصًا» هي الأقوى مقاسة (عدالة 02) —
     * يتبناها الأعلى مع مزاد أذكى، بدل احتياطي/تداول يموّل الخصم الوحيد. */
    if (alive(S).length <= 2 && !(pend && (pend.type === "trade" || pend.type === "debt"))) {
      if (pend && pend.type === "auction") {
        if (pend.participants.indexOf(pid) < 0 || pend.passed[pid] || pend.high === pid) return null;
        var mb = pend.bid === 0 ? 100 : pend.bid + 50;
        var cap2 = Math.min(p.cash, TILES[pend.tile].price *
          (propValue(S, pid, pend.tile) > TILES[pend.tile].price * 1.35 ? 1.4 : 1.15));
        return mb > cap2 ? { type: "passAuction" } : { type: "bid", amount: mb };
      }
      if (pend && pend.type === "buy") {
        if (pend.pid !== pid) return null;
        return { type: p.cash >= TILES[pend.tile].price ? "buy" : "decline" };
      }
      if (pend || cur(S).id !== pid) return null;
      if (S.stage === "awaitRoll" && p.inJail) {
        if (p.jailCards > 0) return { type: "useJailCard" };
        if (p.cash >= S.settings.jailFee) return { type: "payJail" };
        return { type: "roll" };
      }
      /* متاجرة متأخرة فقط: قطعة تكمل مجموعتي بعد نفاد الأرض، بسعر يغري البائع */
      var mark2 = pid + ":2p:" + S.round + ":" + p.turnsTaken;
      if (S.aiTradeMark !== mark2) {
        S.aiTradeMark = mark2;
        if (!S.props.some(function (x) { return x && !x.owner; })) {
          var tgt = null;
          S.props.forEach(function (pr, i) {
            if (tgt != null || !pr || !pr.owner || pr.owner === pid || TILES[i].type !== "street") return;
            var c = groupCounts(S, i), n = groupTiles(TILES[i].group).length;
            if ((c[pid] || 0) === n - 1 && !groupTiles(TILES[i].group).some(function (j) { return S.props[j].houses > 0; })) tgt = i;
          });
          if (tgt != null) {
            var offer2 = Math.min(p.cash - 1000, Math.floor(TILES[tgt].price * 1.25 / 50) * 50);
            if (offer2 >= TILES[tgt].price * 1.1)
              return { type: "tradeOffer", to: S.props[tgt].owner,
                       give: { cash: offer2, tiles: [], jailCards: 0 }, get: { cash: 0, tiles: [tgt], jailCards: 0 } };
          }
        }
      }
      var b2 = buildOptions(S, p).filter(function (x) { return x.to <= 3; })
        .sort(function (a, b) { return b.roi - a.roi; });
      if (b2.length && p.cash - b2[0].cost >= (b2[0].to === 3 ? 500 : 0)) return { type: "build", tile: b2[0].tile };
      if (p.loan && p.cash >= p.loan.balance + 500) return { type: "repayLoan", amount: p.loan.balance };
      var um = ownedTiles(S, pid).filter(function (i) { return S.props[i].mortgaged; })
        .sort(function (a, b) { return propValue(S, pid, b) - propValue(S, pid, a); })[0];
      if (um != null && p.cash - unmortgageCost(um) >= 1500) return { type: "unmortgage", tile: um };
      if (S.stage === "awaitRoll") return { type: "roll" };
      if (S.stage === "awaitEnd") return { type: "endTurn" };
      return null;
    }
    if (pend && pend.type === "trade") {
      if (pend.to !== pid) return null;
      return { type: aiTradeAccept(S, p, pend) ? "tradeAccept" : "tradeReject" };
    }
    if (pend && pend.type === "auction") {
      if (pend.participants.indexOf(pid) < 0 || pend.passed[pid] || pend.high === pid) return null;
      var cap = Math.min(p.cash - reserve(S, p) * 0.35,
        alive(S).length <= 2 ? TILES[pend.tile].price * (propValue(S, pid, pend.tile) > TILES[pend.tile].price * 1.35 ? 1.9 : 1.6)
          : propValue(S, pid, pend.tile) * 1.02);
      var minBid = pend.bid === 0 ? 100 : pend.bid + 50;
      if (minBid > cap || minBid > p.cash) return { type: "passAuction" };
      var jump = alive(S).length <= 2 ? minBid : Math.max(minBid, Math.floor(cap * 0.72 / 50) * 50);
      return { type: "bid", amount: Math.min(jump, p.cash) };
    }
    if (pend && pend.type === "debt") {
      var q = pend.queue[0];
      if (!q || q.from !== pid) return null;
      if (p.cash >= q.amount) return { type: "payDebt" };
      var need = q.amount - p.cash;
      if (liquidationValue(S, pid) + loanLimit(S, pid, true) < q.amount) return { type: "bankrupt" };
      var hasBuilt = ownedTiles(S, pid).some(function (i) { return S.props[i].houses > 0; });
      var loan = loanAction(S, p, need);
      if (loan && (alive(S).length <= 2 || hasBuilt || need > liquidationValue(S, pid) - p.cash)) return loan;
      var raise = raiseAction(S, p, need);
      if (raise) return raise;
      if (loan) return loan;
      return { type: "bankrupt" };
    }
    if (pend && pend.type === "buy") {
      if (pend.pid !== pid) return null;
      var t = TILES[pend.tile], value = propValue(S, pid, pend.tile);
      var completes = t.type === "street" && (groupCounts(S, pend.tile)[pid] || 0) === groupTiles(t.group).length - 1;
      var want = alive(S).length <= 2 || completes || value >= t.price * 0.94 || p.cash - t.price >= reserve(S, p);
      if (!want) return { type: "decline" };
      if (p.cash >= t.price) {
        if (alive(S).length > 2 && !completes && p.cash - t.price < reserve(S, p) * 0.4) return { type: "decline" };
        return { type: "buy" };
      }
      var ln = loanAction(S, p, t.price - p.cash);
      if (ln && completes) return ln;
      var rs = raiseAction(S, p, t.price - p.cash);
      if (rs && completes) return rs;
      return { type: "decline" };
    }
    if (pend) return null;
    if (cur(S).id !== pid) return null;
    if (S.stage === "awaitRoll" && p.inJail) {
      var unowned = S.props.filter(function (pr) { return pr && !pr.owner; }).length;
      var danger = exposure(S, p).worst;
      var wantOut = unowned >= 8 || danger < 900 || alive(S).length <= 2;
      if (wantOut) {
        if (p.jailCards > 0 && p.cash < 1800) return { type: "useJailCard" };
        if (p.cash >= S.settings.jailFee + reserve(S, p) * 0.5) return { type: "payJail" };
        if (p.jailCards > 0) return { type: "useJailCard" };
      }
      return { type: "roll" };
    }
    /* إدارة قبل الرمي/الإنهاء: بناء، تداول، فك رهن، سداد قرض قبل الفائدة */
    var res = reserve(S, p);
    var builds = buildOptions(S, p);
    if (alive(S).length <= 2) builds = builds.filter(function (x) { return x.to <= 2 || p.cash > 7000; })
      .sort(function (a, b2) { return a.cost - b2.cost || b2.roi - a.roi; });
    if (builds.length) {
      var b = builds[0];
      var keepAfter = p.cash - b.cost;
      if (keepAfter >= res * 0.55 || (b.to === 3 && keepAfter >= 150) || (b.roi > 2.2 && keepAfter >= 0) ||
          (alive(S).length <= 2 && b.to <= 2 && keepAfter >= 800))
        if (p.cash >= b.cost) return { type: "build", tile: b.tile };
      /* قرض لتمويل البيت الثالث عالي العائد */
      if (b.to === 3 && b.roi > 1.6 && p.cash < b.cost) {
        var bl = loanAction(S, p, b.cost - p.cash + 300);
        if (bl) return bl;
      }
    }
    var mark = pid + ":" + S.round + ":" + p.turnsTaken;
    if (S.aiTradeMark !== mark) {
      var proposal = aiTradeProposal(S, p);
      if (proposal) { S.aiTradeMark = mark; return proposal; }
      S.aiTradeMark = mark;
    }
    var unmort = ownedTiles(S, pid).filter(function (i) { return S.props[i].mortgaged; })
      .sort(function (a, b2) { return propValue(S, pid, b2) - propValue(S, pid, a); })[0];
    if (unmort != null && p.cash - unmortgageCost(unmort) >= res + 400)
      return { type: "unmortgage", tile: unmort };
    if (p.loan && p.loan.passes >= 1 && p.cash - p.loan.balance >= res * 0.6)
      return { type: "repayLoan", amount: p.loan.balance };
    if (S.stage === "awaitRoll") return { type: "roll" };
    if (S.stage === "awaitEnd") return { type: "endTurn" };
    return null;
  }
  /* خط أساس «متوسط» عدالة 02 للمحاكاة فقط — ليس مستوى صعوبة في الواجهة:
   * يشتري كل ما يقدر عليه، مزاد ≤١٫٠٥×، يبني الأرخص حتى بيتين، لا يقترح تداولًا. */
  function mediumDecide(S, pid) {
    var p = byId(S, pid), pend = S.pending;
    if (!p || !p.alive || S.phase === "gameover") return null;
    if (pend && pend.type === "trade") {
      if (pend.to !== pid) return null;
      var gv = pend.give.cash + pend.give.tiles.reduce(function (x, i) { return x + TILES[i].price; }, 0);
      var tv = pend.get.cash + pend.get.tiles.reduce(function (x, i) { return x + TILES[i].price; }, 0);
      return { type: gv >= tv ? "tradeAccept" : "tradeReject" };
    }
    if (pend && pend.type === "auction") {
      if (pend.participants.indexOf(pid) < 0 || pend.passed[pid] || pend.high === pid) return null;
      var minBid = pend.bid === 0 ? 100 : pend.bid + 50;
      if (minBid > Math.min(p.cash, TILES[pend.tile].price * 1.05)) return { type: "passAuction" };
      return { type: "bid", amount: minBid };
    }
    if (pend && pend.type === "buy") {
      if (pend.pid !== pid) return null;
      return { type: p.cash >= TILES[pend.tile].price ? "buy" : "decline" };
    }
    if (pend && pend.type === "debt") {
      var q = pend.queue[0]; if (!q || q.from !== pid) return null;
      if (p.cash >= q.amount) return { type: "payDebt" };
      var mort = ownedTiles(S, pid).filter(function (i) {
        return !S.props[i].mortgaged && (TILES[i].type !== "street" ||
          !groupTiles(TILES[i].group).some(function (j) { return S.props[j].houses > 0; }));
      }).sort(function (a, b) { return TILES[a].price - TILES[b].price; })[0];
      if (mort != null) return { type: "mortgage", tile: mort };
      var sell = ownedTiles(S, pid).filter(function (i) {
        return S.props[i].houses > 0 && S.props[i].houses ===
          Math.max.apply(null, groupTiles(TILES[i].group).map(function (j) { return S.props[j].houses; }));
      })[0];
      if (sell != null) return { type: "sellBuilding", tile: sell };
      var ln = loanAction(S, p, q.amount - p.cash);
      if (ln) return ln;
      return { type: "bankrupt" };
    }
    if (pend || cur(S).id !== pid) return null;
    if (S.stage === "awaitRoll" && p.inJail) {
      if (p.jailCards > 0) return { type: "useJailCard" };
      if (p.cash >= S.settings.jailFee) return { type: "payJail" };
      return { type: "roll" };
    }
    var builds = buildOptions(S, p).filter(function (x) { return x.to <= 2; })
      .sort(function (a, b) { return a.cost - b.cost; });
    if (builds.length && p.cash >= builds[0].cost) return { type: "build", tile: builds[0].tile };
    if (p.loan && p.cash >= p.loan.balance + 500) return { type: "repayLoan", amount: p.loan.balance };
    if (S.stage === "awaitRoll") return { type: "roll" };
    if (S.stage === "awaitEnd") return { type: "endTurn" };
    return null;
  }
  /* خطوة ذكاء واحدة: يختار صاحب القرار الحالي إن كان كمبيوتر */
  function aiStep(S, now, policies) {
    if (S.phase === "gameover") return null;
    var actor = null, pend = S.pending;
    if (pend && pend.type === "trade") actor = pend.to;
    else if (pend && pend.type === "auction") {
      actor = pend.participants.filter(function (id) {
        return !pend.passed[id] && pend.high !== id && byId(S, id).kind === "ai";
      })[0] || null;
      if (!actor) return null;
    }
    else if (pend && pend.type === "debt") actor = pend.queue[0] && pend.queue[0].from;
    else if (pend && pend.type === "buy") actor = pend.pid;
    else actor = cur(S).id;
    var p = actor && byId(S, actor);
    if (!p || p.kind !== "ai") return null;
    var style = policies && policies[S.players.indexOf(p)];
    var action = style === "medium" ? mediumDecide(S, actor) : aiDecide(S, actor);
    if (!action) return null;
    action.id = "ai-" + (++S.actionSeq) + "-" + S.seq;
    var res = applyAction(S, actor, action, now || 0);
    if (!res.ok) return { ok: false, actor: actor, action: action, error: res.error, msg: res.msg };
    return { ok: true, actor: actor, action: action, events: res.events };
  }
  /* محاكاة مباراة كمبيوتر كاملة (للاختبار والتوازن) */
  function simulate(opts) {
    opts = opts || {};
    var n = opts.players || 4;
    var specs = [];
    for (var i = 0; i < n; i++) specs.push({ name: DATA.AI_NAMES[i], kind: "ai" });
    var settings = Object.assign({ endMode: "timer", timeLimitMs: 45 * 60 * 1000 }, opts.settings || {});
    var S = createGame({ seed: opts.seed, now: 0, settings: settings, players: specs });
    var maxSteps = opts.maxSteps || 100000, msPerStep = opts.msPerStep || 15000, steps = 0, stuck = null;
    while (S.phase !== "gameover" && steps < maxSteps) {
      var r = aiStep(S, steps * msPerStep, opts.policies);
      if (!r) { stuck = "لا إجراء متاح في stage=" + S.stage + " pending=" + (S.pending && S.pending.type); break; }
      if (!r.ok) { stuck = "إجراء ذكاء مرفوض: " + r.action.type + " (" + r.error + ": " + r.msg + ")"; break; }
      steps++;
    }
    return { state: S, steps: steps, finished: S.phase === "gameover", stuck: stuck,
             winner: S.winner, winners: S.winners, endReason: S.endReason,
             rounds: S.round, standings: S.standings || standings(S) };
  }

  /* ---------- واجهات مساعدة للغرف ---------- */
  function legalActions(S, pid) {
    var p = byId(S, pid), out = [];
    if (!p || !p.alive || S.phase === "gameover") return out;
    var pend = S.pending, isCur = cur(S).id === pid;
    if (pend && pend.type === "trade") {
      if (pend.to === pid) out.push({ type: "tradeAccept" }, { type: "tradeReject" });
      if (pend.from === pid) out.push({ type: "tradeCancel" });
      return out;
    }
    if (pend && pend.type === "auction") {
      if (pend.participants.indexOf(pid) >= 0 && !pend.passed[pid]) {
        out.push({ type: "bid", min: pend.bid === 0 ? 100 : pend.bid + 50, max: p.cash });
        if (pend.high !== pid) out.push({ type: "passAuction" });
      }
      return out;
    }
    if (pend && pend.type === "debt" && pend.queue[0].from === pid) {
      out.push({ type: "payDebt", amount: pend.queue[0].amount, canPay: p.cash >= pend.queue[0].amount },
               { type: "bankrupt" });
    }
    if (pend && pend.type === "buy" && pend.pid === pid)
      out.push({ type: "buy", tile: pend.tile, price: TILES[pend.tile].price, canPay: p.cash >= TILES[pend.tile].price },
               { type: "decline", tile: pend.tile });
    if (!pend && isCur) {
      if (S.stage === "awaitRoll") {
        out.push({ type: "roll" });
        if (p.inJail) {
          out.push({ type: "payJail", amount: S.settings.jailFee, canPay: p.cash >= S.settings.jailFee });
          if (p.jailCards) out.push({ type: "useJailCard" });
        }
      }
      if (S.stage === "awaitEnd") out.push({ type: "endTurn" });
      if (S.stage === "awaitRoll" || S.stage === "awaitEnd") out.push({ type: "resign" });
    }
    if (canManage(S, p)) {
      buildOptions(S, p).forEach(function (b) { if (p.cash >= b.cost) out.push({ type: "build", tile: b.tile, cost: b.cost }); });
      ownedTiles(S, pid).forEach(function (i) {
        var pr = S.props[i];
        if (pr.houses) out.push({ type: "sellBuilding", tile: i });
        if (!pr.mortgaged && (TILES[i].type !== "street" ||
            !groupTiles(TILES[i].group).some(function (j) { return S.props[j].houses > 0; })))
          out.push({ type: "mortgage", tile: i, amount: mortgageValue(i) });
        if (pr.mortgaged) out.push({ type: "unmortgage", tile: i, cost: unmortgageCost(i), canPay: p.cash >= unmortgageCost(i) });
      });
      var lim = loanLimit(S, pid);
      if (lim >= 500) out.push({ type: "takeLoan", max: lim });
      if (p.loan) out.push({ type: "repayLoan", balance: p.loan.balance });
      out.push({ type: "tradeOffer" });
    }
    return out;
  }
  /* عرض عام آمن للبث: بلا بذرة/حالة عشوائية/ترتيب بطاقات/معرفات إجراءات */
  function pub(S) {
    var v = clone(S);
    delete v.rngState; delete v.seed; delete v.seenActions; delete v.aiTradeTried; delete v.aiTradeMark;
    v.decks = { chance: S.decks.chance.length, community: S.decks.community.length };
    v.currentId = cur(S).id;
    v.players.forEach(function (p) { p.netWorth = netWorth(S, p.id); });
    return v;
  }
  function serialize(S) { return JSON.stringify(S); }
  function deserialize(json) {
    var S = typeof json === "string" ? JSON.parse(json) : clone(json);
    var errs = validateState(S);
    if (errs.length) throw new Error("حالة غير صالحة: " + errs.join("؛ "));
    return S;
  }
  function validateState(S) {
    var errs = [];
    if (!S || S.v !== 1) return ["إصدار حالة غير معروف"];
    if (!Array.isArray(S.players) || S.players.length < 2 || S.players.length > 8) errs.push("عدد لاعبين غير صالح");
    if (!Array.isArray(S.props) || S.props.length !== 40) errs.push("اللوحة يجب أن تكون ٤٠ خانة");
    var housesOnBoard = 0, hotelsOnBoard = 0;
    (S.props || []).forEach(function (pr, i) {
      if (!OWNABLE[TILES[i].type]) { if (pr) errs.push("خانة غير عقارية لها ملكية: " + i); return; }
      if (!pr) { errs.push("خانة عقارية بلا حالة: " + i); return; }
      if (pr.owner && !byId(S, pr.owner)) errs.push("مالك غير معروف في " + i);
      if (pr.houses < 0 || pr.houses > 5) errs.push("مبانٍ خارج النطاق في " + i);
      if (pr.houses && TILES[i].type !== "street") errs.push("مبانٍ على غير مدينة: " + i);
      if (pr.houses === 5) hotelsOnBoard++; else housesOnBoard += pr.houses || 0;
    });
    if (housesOnBoard + S.housesLeft !== S.settings.houseSupply) errs.push("مخزون البيوت لا يوازن");
    if (hotelsOnBoard + S.hotelsLeft !== S.settings.hotelSupply) errs.push("مخزون الفنادق لا يوازن");
    (S.players || []).forEach(function (p) {
      if (!isInt(p.cash) || p.cash < 0) errs.push("نقد غير صالح: " + p.id);
      if (p.pos < 0 || p.pos > 39) errs.push("موضع خارج اللوحة: " + p.id);
      if (p.loan && (!isInt(p.loan.balance) || p.loan.balance <= 0)) errs.push("رصيد قرض غير صالح: " + p.id);
    });
    ["chance", "community"].forEach(function (d) {
      var held = S.players.reduce(function (s, p) {
        return s + p.jailCardDecks.filter(function (x) { return x === d; }).length;
      }, 0);
      if (S.decks[d].length + held !== 16) errs.push("مجموعة " + d + " لا تكتمل ١٦ بطاقة");
      if (new Set(S.decks[d]).size !== S.decks[d].length) errs.push("بطاقة مكررة في " + d);
    });
    if (S.phase === "playing" && !cur(S).alive && !S.pending) errs.push("صاحب الدور مفلس وبلا التزام معلّق يبرر الانتظار");
    return errs;
  }

  var api = {
    DATA: DATA, DEFAULTS: DEFAULTS,
    createGame: createGame, applyAction: applyAction, legalActions: legalActions,
    aiDecide: aiDecide, mediumDecide: mediumDecide, aiStep: aiStep, simulate: simulate,
    rentFor: rentFor, netWorth: netWorth, liquidationValue: liquidationValue,
    loanLimit: loanLimit, mortgageValue: mortgageValue, unmortgageCost: unmortgageCost,
    ownsGroup: ownsGroup, ownedTiles: ownedTiles, standings: standings,
    evaluate: evaluate, propValue: propValue,
    pub: pub, serialize: serialize, deserialize: deserialize, validateState: validateState
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MONOPOLY = api;
})(typeof window === "object" ? window : globalThis);
