/* «عقارات الرياض» — واجهة لعبة عقارات أصلية للمجلس.
 * أوضاع: جهاز واحد يتنقّل · شاشة مشتركة TV + جوالات QR (المضيف مرجع عبر
 * WshNet المشفّر) · دخول بجوال. لوحة ٢D واضحة و٣D بكاميرا تتبّع اللاعب الحالي،
 * نرد متحرك ومشي خانة-خانة، كشف حساب ومحفظة وسيولة وثروة لكل لاعب.
 * كل النصوص والقطع SVG أصلية؛ لا أصول من أي لعبة تجارية. */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var D = window.MONOPOLY_DATA, M = window.MONOPOLY, NET = window.MONO_NET;
  var app = document.getElementById("app");
  var params = new URLSearchParams(location.search);
  var FAST = params.get("fast") === "1";
  var REDUCED = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (params.get("tv") === "1" || (window.innerWidth >= 1600 && params.get("tv") !== "0"))
    document.body.setAttribute("data-tv", "1");

  function esc(t) { return window.ALAAB_UTIL.esc(t); } /* يضيف هروب ' أيضًا */
  function fmt(n) { return Number(Math.round(n || 0)).toLocaleString("en-US"); }
  function money(n) { return fmt(n) + " ألف"; }
  function arNum(n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function toast(msg) { AU.toast(msg, { selector: "#toast", ms: 4200 }); }
  function snd(name) { try { if (window.ALAAB_AUDIO && ALAAB_AUDIO.play) ALAAB_AUDIO.play(name); } catch (e) {} }
  function uid() { return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
  function cleanName(s, fb) { s = String(s || "").replace(/\s+/g, " ").trim().slice(0, 24); return s || fb; }

  var PLAYER_COLORS = ["#c22e1c", "#1d4ed8", "#15803d", "#9333ea", "#c2410c", "#0b6e63", "#b83a5c", "#92400e"];
  var TOKEN_ART = {
    dallah: '<path d="M25 4l3 6c7 2 11 7 12 14 1 8-3 15-9 18H19c-6-3-10-10-9-18 1-6 4-10 9-13-6-1-12 1-16 5C5 11 12 6 20 7l2-3z" fill="currentColor"/><rect x="16" y="42" width="18" height="3.4" rx="1.7" fill="currentColor"/>',
    camel: '<path d="M6 30c0-6 4-9 9-10l4-8c1-3 5-4 7-2l3 4c4-3 10-3 13 1l2 6c3 1 4 4 3 7l-3 2-1 12h-5l1-10H24l-1 10h-5l1-11c-4 1-8 0-10-3l-1 8H3l2-6z" fill="currentColor"/>',
    falcon: '<path d="M24 5c3 6 9 8 15 8-4 4-6 8-6 13 0 8-4 14-9 17-5-3-9-9-9-17 0-5-2-9-6-13 6 0 12-2 15-8z" fill="currentColor"/><path d="M24 16l4 6-4 3-4-3z" fill="#fff6e9"/>',
    tower: '<path d="M18 45V14c0-6 3-9 6-9s6 3 6 9v31h-5V30c0-4-2-6-1-6s-1 2-1 6v15z" fill="currentColor"/><path d="M10 45h28v3H10z" fill="currentColor" opacity=".72"/>',
    dhow: '<path d="M24 4v26M24 6c8 4 13 12 14 22H24z" fill="currentColor"/><path d="M22 12C16 16 12 22 11 28h11z" fill="currentColor" opacity=".72"/><path d="M5 33h38l-6 9H13z" fill="currentColor"/>',
    car: '<path d="M6 32l4-13c1-3 3-4 6-4h14c3 0 5 1 7 4l5 13z" fill="currentColor"/><rect x="4" y="31" width="40" height="7" rx="3" fill="currentColor"/><circle cx="14" cy="39" r="5" fill="currentColor"/><circle cx="34" cy="39" r="5" fill="currentColor"/>',
    palm: '<path d="M22 46c0-12 1-22 3-30l4 1c-2 8-3 18-2 29z" fill="currentColor"/><path d="M27 16C20 8 11 6 4 10c7 1 13 4 18 9M27 16c-3-9-10-14-18-15 6 4 11 9 14 16M27 16c1-10 7-16 15-18-5 5-9 11-11 18M27 16c7-7 16-8 22-3-7 0-13 3-18 8" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/>',
    mabkhara: '<path d="M18 10c0-4 4-4 4-8M27 10c0-4 4-4 4-8" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/><path d="M10 16h28l-4 14H14z" fill="currentColor"/><path d="M16 30h16l3 13H13z" fill="currentColor" opacity=".78"/>'
  };
  function tokenSvg(id, color) {
    return '<svg viewBox="0 0 48 48" style="color:' + (color || "#17323a") + '" aria-hidden="true">' +
      (TOKEN_ART[id] || TOKEN_ART.dallah) + "</svg>";
  }
  function tokenName(id) {
    var t = D.TOKENS.filter(function (x) { return x.id === id; })[0];
    return t ? t.name : id;
  }
  var TILE_ICON = {
    start: '<path d="M8 42V20l16-12 16 12v22h-10V28H18v14z" fill="currentColor"/>',
    auction: '<path d="M14 34l20-20 6 6-20 20zM10 40h28" stroke="currentColor" stroke-width="4.4" fill="none" stroke-linecap="round"/><circle cx="36" cy="10" r="5" fill="currentColor"/>',
    rest: '<path d="M8 34c8-10 24-10 32 0-8 3-24 3-32 0zM24 30V12M24 12c-6-6-14-7-19-3 6 1 11 4 15 8M24 12c2-8 8-12 15-12-4 4-7 9-9 15" stroke="currentColor" stroke-width="3.6" fill="none" stroke-linecap="round"/>',
    traffic: '<rect x="16" y="5" width="16" height="38" rx="5" fill="currentColor"/><circle cx="24" cy="14" r="4" fill="#ff6b4a"/><circle cx="24" cy="24" r="4" fill="#f2b33d"/><circle cx="24" cy="34" r="4" fill="#22c55e"/>',
    event: '<path d="M6 38l10-16 8 8 12-18 6 6" stroke="currentColor" stroke-width="4.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 12h8v8" stroke="currentColor" stroke-width="4.4" fill="none" stroke-linecap="round"/>',
    metro: '<rect x="12" y="6" width="24" height="26" rx="6" fill="currentColor"/><rect x="17" y="12" width="14" height="9" rx="2" fill="#fff6e9"/><circle cx="18" cy="27" r="2.6" fill="#fff6e9"/><circle cx="30" cy="27" r="2.6" fill="#fff6e9"/><path d="M16 36l-5 8M32 36l5 8" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>'
  };
  function tileIcon(type) {
    return TILE_ICON[type] ? '<svg class="tic" viewBox="0 0 48 48" aria-hidden="true">' + TILE_ICON[type] + "</svg>" : "";
  }
  /* مبنى بتدرّج: كل مستوى أطول وأدفأ لونًا حتى «معلم الحي» الذهبي القمة */
  var BLD_GRAD = ["", "#7fb5a8", "#3d9a8c", "#177e89", "#0b4f57"];
  function buildingSvg(level, big) {
    if (!level) return "";
    var h = [0, 14, 22, 32, 40][level], w = [0, 22, 24, 18, 20][level];
    var x = 24 - w / 2, y = 44 - h, gid = "bg" + level + (big ? "b" : "");
    var win = "";
    for (var r = 0; r < level + 1; r++) for (var c = 0; c < 3; c++)
      win += '<rect x="' + (x + 3 + c * (w - 6) / 3) + '" y="' + (y + 4 + r * 7) + '" width="3.4" height="4" rx="1" fill="#f2b33d"/>';
    return '<svg class="bld" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="' + gid +
      '" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#0b2a32"/><stop offset="1" stop-color="' +
      BLD_GRAD[level] + '"/></linearGradient></defs><rect x="' + x + '" y="' + y +
      '" width="' + w + '" height="' + h + '" rx="2" fill="url(#' + gid + ')"/>' + win +
      (level === 4 ? '<path d="M24 1l4 7h-8z" fill="#f2b33d"/><circle cx="24" cy="12" r="2.6" fill="#f2b33d"/>' : "") + "</svg>";
  }
  function levelPips(level) {
    if (!level) return "";
    var out = '<span class="pips" aria-hidden="true">';
    for (var i = 1; i <= 4; i++) out += '<i class="' + (i <= level ? "on" : "") + '"></i>';
    return out + "</span>";
  }
  /* هوية جهة أصلية: نقش هندسي/منظر بسيط لكل جهة (نخلة جنوب، وادٍ غرب،
     أبراج وسط، قوس شمال…) — رسم SVG أصلي لا يشبه أي لعبة معروفة. */
  var ZONE_ART = {
    south: '<path d="M14 34c0-8 1-14 3-19l3 1c-2 5-3 11-2 18z"/><path d="M18 15C13 8 6 6 1 9c5 1 9 3 13 7M18 15c-2-7-7-11-13-12 4 3 8 7 10 12M18 15c1-8 5-13 11-15-4 4-7 9-8 15M18 15c5-5 11-6 16-3-5 0-9 2-13 6" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M30 34c0-6 1-10 2-14l3 1c-1 4-2 8-2 13z"/><path d="M33 20c-4-5-9-6-13-4 4 1 7 2 10 5M33 20c0-6 3-10 8-12-3 3-5 7-6 12M33 20c4-4 9-5 13-3-4 0-7 2-10 5" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    west: '<path d="M2 26c7-7 13 5 20-2s13 5 24-2" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M2 34c7-7 13 5 20-2s13 5 24-2" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/><path d="M8 18l7-11 7 11M26 18l7-11 7 11" stroke-width="3" fill="none" stroke-linejoin="round"/>',
    east: '<circle cx="36" cy="11" r="6"/><path d="M2 36c6-9 12-13 20-13s14 4 24 13z" opacity=".8"/><path d="M10 36c4-5 8-7 13-7" stroke="#fff6e9" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    center: '<path d="M6 38V20h7v18zM16 38V10l6-6 6 6v28zM31 38V16h8v22z"/><path d="M19 16h6M19 22h6M19 28h6" stroke="#f2b33d" stroke-width="2.4"/>',
    northw: '<path d="M4 38V22c0-8 8-14 18-14s18 6 18 14v16h-8V24c0-5-4-8-10-8s-10 3-10 8v14z"/><path d="M2 38h44" stroke-width="3"/>',
    north: '<path d="M10 38V14l5-8 5 8v24zM25 38V20h6v18zM34 38V12l4-6 4 6v26z"/><circle cx="15" cy="20" r="2.4" fill="#f2b33d"/><circle cx="38" cy="18" r="2.4" fill="#f2b33d"/>'
  };
  function zoneArt(zone, cls) {
    if (!zone || !ZONE_ART[zone]) return "";
    return '<svg class="' + (cls || "zone-art") + '" viewBox="0 0 48 42" aria-hidden="true" style="color:' +
      D.ZONES[zone].color + '" fill="currentColor" stroke="currentColor">' + ZONE_ART[zone] + "</svg>";
  }
  function skylineSvg(zone, level) {
    var c = zone ? D.ZONES[zone].color : "#177e89";
    return '<svg class="skyline" viewBox="0 0 320 92" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<defs><linearGradient id="sky' + (zone || "m") + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + c + '" stop-opacity=".28"/><stop offset="1" stop-color="' + c + '" stop-opacity=".05"/></linearGradient></defs>' +
      '<rect width="320" height="92" fill="url(#sky' + (zone || "m") + ')"/>' +
      '<g fill="' + c + '" opacity=".34"><path d="M0 92V58h26v34zM30 92V44h20v48zM238 92V50h24v42zM266 92V36h18v56zM288 92V60h32v32z"/></g>' +
      '<g fill="#0b2a32"><path d="M58 92V66h30v26zM196 92V62h34v30z"/></g>' +
      (level ? '<g transform="translate(136,6) scale(1.8)">' + buildingSvg(level, true).replace(/^<svg[^>]*>|<\/svg>$/g, "") + "</g>"
             : '<g transform="translate(124,-6) scale(1.5)" fill="' + c + '" stroke="' + c + '">' + (ZONE_ART[zone] || ZONE_ART.center) + "</g>") +
      '<rect y="88" width="320" height="4" fill="' + c + '"/></svg>';
  }

  /* ---------- حالة الواجهة ---------- */
  var screen = "home", role = null;
  var S = null, V = null, seats = [], mySeat = -1;
  var settings = { mode: "quick", rounds: 10, timeLimitMin: 30, dist: "random", distPer: 3 };
  var localSeats = [
    { name: "لاعب ١", kind: "human", token: "dallah" },
    { name: "لاعب ٢", kind: "human", token: "falcon" },
    { name: "", kind: "ai", token: "camel" },
    { name: "", kind: "ai", token: "tower" }
  ];
  var net = null, roomCode = "", roomKey = null, roomFp = null, invite = "", connState = "";
  var joinForm = { code: "", name: "", token: "dallah" };
  var isTV = !!document.body.getAttribute("data-tv");
  var ui = { tab: "players", selPlayer: null, selTile: null, err: "", tradeTo: null,
             view: isTV ? "3d" : "2d", follow: true, tilt: isTV ? 24 : 22,
             boardMode: "board", zoom: window.innerWidth <= 980 ? 1.4 : 1, zoomTouched: false,
             cardTile: null, cardReturnFocus: null, swapMine: null, swapTheirs: null, swapCash: 0,
             tradeReveal: false, resignArm: false, draftSel: null };
  var draft = null, draftTimer = null, draftTick = null, tradeTimer = null, auctionDeadline = 0;
  var presenting = false, dispPos = {}, diceShown = null, diceRolling = false, landTile = null, lastSeq = 0;
  var presentCard = null, presentLabel = "", presentGen = 0, presentSkip = null;
  var presentQueue = [], presentBaseV = null; /* دفعات عرض تنتظر دورها (بثّ جوال متداخل) */
  var kbMode = false, lastBoardTransform = null, pendingBoardTransform = null;
  var aiTimer = null, tickTimer = null, auctionTimer = null, helloTimer = null, presenceTimer = null;
  var presentTimer = null, presentDiceTimer = null;
  function clearPresentTimers() {
    clearTimeout(presentTimer); presentTimer = null;
    clearInterval(presentDiceTimer); presentDiceTimer = null;
  }
  var kickedPids = []; // مطرودون من هذه الغرفة: لا عودة بنفس الدعوة (يُدوَّر المفتاح أيضاً)

  function playerById(id) { return V ? V.players.filter(function (p) { return p.id === id; })[0] : null; }
  function seatIdxOf(id) { return V ? V.players.findIndex(function (p) { return p.id === id; }) : -1; }
  function colorOf(id) { var i = seatIdxOf(id); return PLAYER_COLORS[i < 0 ? 0 : i % 8]; }
  function controllable(id) {
    if (!V) return false;
    var p = playerById(id);
    if (!p || p.kind !== "human") return false;
    if (role === "local") return true;
    if (role === "phone") return seatIdxOf(id) === mySeat;
    if (role === "host") { var s = seats[seatIdxOf(id)]; return !!(s && s.kind === "local"); }
    return false;
  }
  function decisionActor() {
    if (!V || V.phase !== "playing") return null;
    var pend = V.pending;
    if (!pend) return V.currentId;
    if (pend.type === "buy" || pend.type === "choice" || pend.type === "draft") return pend.player;
    if (pend.type === "trade") return pend.to;
    if (pend.type === "debt") return pend.queue[0] ? pend.queue[0].from : V.currentId;
    if (pend.type === "auction") {
      var rest = pend.participants.filter(function (id) { return !pend.passed[id] && pend.high !== id; });
      return rest.length ? rest[0] : null;
    }
    return V.currentId;
  }
  function myId() {
    if (role === "phone" && V && V.players[mySeat]) return V.players[mySeat].id;
    var a = decisionActor();
    if (a && controllable(a)) return a;
    if (V && controllable(V.currentId)) return V.currentId;
    return null;
  }

  /* ---------- عرض الأحداث: نرد + مشي خطوة-خطوة + انتقالات ---------- */
  var EV_SOUND = { roll: "dice", buy: "coin", auctionWon: "win", build: "build", pay: "coin",
                   event: "card", gameover: "fanfare", restructure: "lose", salary: "coin", join: "join" };
  var CARD_EVENTS = { event: ["بطاقة أحداث السوق", 1700], choice: ["قرار من بطاقة", 1300],
    market: ["دورة السوق", 1500], auction: ["يبدأ مزاد", 1100], auctionWon: ["حُسم المزاد", 1300],
    debt: ["تعثّر", 1300], restructure: ["إعادة هيكلة", 1500], tradeOffer: ["عرض صفقة", 1100] };
  /* شرح النتيجة في الشريط بعد حدوثها (نص الحدث نفسه باسم فاعله) — خصوصًا
     دور الكمبيوتر: اشترى/دفع/طوّر لا تمرّ في ٩٠ms بلا تفسير. الكبرى أطول. */
  var NARRATE = { buy: 750, pay: 750, build: 750, trade: 750, salary: 650, bankrupt: 900,
    decline: 450, loan: 550, repay: 450, mortgage: 450, unmortgage: 450, sellBuilding: 450,
    sell: 450, bonus: 550, support: 550, rest: 450, traffic: 650, tradeReject: 550,
    bid: 380, passAuction: 300, endTurn: 220 };
  /* لا كشف قبل الهبوط: أثناء العرض تبقى الواجهة على الحالة السابقة (prevV) —
     القطعة والنقد والسجل والقرار لا تتحدث إلا بعد اكتمال النرد والمشي. */
  function presentEvents(evs, done, prevV) {
    evs = (evs || []).filter(function (e) { return e.seq > lastSeq; });
    if (evs.length) lastSeq = evs[evs.length - 1].seq;
    /* أثناء عرض جارٍ: بثّ مكرر (عودة جوال/حضور) بلا أحداث جديدة لا يلغي
       المشي ولا يكشف القرار، ودفعة أحداث جديدة تنتظر في الطابور بدل أن
       تقطع العرض الحالي وتقفز بالقطعة إلى النتيجة. */
    if (presenting) {
      if (evs.length) presentQueue.push({ evs: evs, done: done, prevV: prevV, newV: V });
      if (presentBaseV) V = presentBaseV;
      return;
    }
    if (FAST || REDUCED || !evs.length) {
      presentGen++; presenting = false; presentQueue = []; presentBaseV = null;
      dispPos = {}; presentCard = null; presentSkip = null; diceRolling = false;
      diceShown = V ? V.dice : null;
      if (done) done(); return;
    }
    startPresent(evs, done, prevV, V);
  }
  function startPresent(evs, done, prevV, newV) {
    clearPresentTimers();
    var gen = ++presentGen, i = 0;
    presentBaseV = prevV || newV;
    V = presentBaseV;
    presenting = true; presentLabel = "لحظة…";
    function later(fn, ms) {
      clearTimeout(presentTimer);
      presentTimer = setTimeout(function () { if (gen === presentGen) fn(); }, ms);
    }
    function finish() {
      if (gen !== presentGen) return;
      clearPresentTimers();
      presenting = false; presentCard = null; presentSkip = null;
      dispPos = {}; landTile = null; diceRolling = false; V = newV; presentBaseV = null;
      render(); afterPresent();
      var q = presentQueue.shift();
      if (q) startPresent(q.evs, q.done, q.prevV, q.newV);
      if (done) done();
    }
    presentSkip = function () {
      if (gen !== presentGen || !presentCard) return;
      clearTimeout(presentTimer); presentCard = null; next();
    };
    function next() {
      if (gen !== presentGen) return;
      if (i >= evs.length) { finish(); return; }
      var e = evs[i++];
      if (EV_SOUND[e.type]) snd(EV_SOUND[e.type]);
      var actorP = e.actor ? playerById(e.actor) : null;
      var who = actorP ? actorP.name + " " : "";
      if (e.type === "roll") {
        presentLabel = who + "يرمي النرد…"; diceRolling = true;
        diceShown = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
        render();
        clearInterval(presentDiceTimer);
        presentDiceTimer = setInterval(function () {
          var box = $(".bc-dice");
          if (box) box.innerHTML = dieHtml(1 + Math.floor(Math.random() * 6), true) +
            dieHtml(1 + Math.floor(Math.random() * 6), true);
        }, 95);
        setTimeout(function () { snd("tick"); }, 240);
        later(function () {
          clearInterval(presentDiceTimer); presentDiceTimer = null;
          diceShown = e.dice; diceRolling = false; render(); next();
        }, 680);
      } else if (e.type === "move" && e.actor) {
        presentLabel = who + "يمشي خانة خانة…";
        var steps = Math.abs(e.steps || 0), from = e.from,
            dir = (e.to - from + 32) % 32 === steps ? 1 : -1, k = 0;
        dispPos[e.actor] = from; render();
        (function hop() {
          if (gen !== presentGen) return;
          if (k >= steps) {
            dispPos[e.actor] = e.to; landTile = e.to;
            presentLabel = who + "وصل إلى " + D.TILES[e.to].name + "!";
            render(); later(function () { landTile = null; next(); }, 320); return;
          }
          k++; dispPos[e.actor] = (from + dir * k + 32) % 32; snd("step"); render();
          later(hop, steps <= 8 ? 215 : steps <= 12 ? 150 : Math.max(48, Math.round(1400 / steps)));
        })();
      } else if (e.type === "land") {
        landTile = e.tile; presentLabel = e.msg || (who + "وصل!"); render();
        later(function () { landTile = null; next(); }, 280);
      } else if (CARD_EVENTS[e.type]) {
        presentCard = { title: CARD_EVENTS[e.type][0],
          msg: e.type === "tradeOffer" && !tradeVisible(e) ? tradeOfferText(e) : (e.msg || "") };
        presentLabel = CARD_EVENTS[e.type][0] + "…"; render();
        later(function () { presentCard = null; next(); }, CARD_EVENTS[e.type][1]);
      } else if (e.type === "offer") {
        presentLabel = "عرض شراء…"; render(); later(next, 350);
      } else if (e.type === "gameover") {
        presentLabel = e.msg || "انتهت المباراة"; render(); later(next, 550);
      } else if (NARRATE[e.type] && e.msg) {
        presentLabel = e.msg; render(); later(next, NARRATE[e.type]);
      } else {
        render(); later(next, 90);
      }
    }
    next();
  }
  /* بعد الهبوط: تركيز الريموت/لوحة المفاتيح على القرار، وتمرير الجوال إليه إن كان خارج الشاشة */
  function afterPresent() {
    var btn = $(".decision .btn:not(:disabled)");
    if (!btn) return;
    if (kbMode || document.body.getAttribute("data-tv"))
      try { btn.focus({ preventScroll: true }); } catch (e) { btn.focus(); }
    /* الجوال: القرار شريط إبهام ثابت أسفل الشاشة — لا تمرير يقفز باللوحة
       تحت شريط الرجوع الثابت. سطح المكتب: مرّر فقط إن خرج عن الشاشة. */
    var actor = decisionActor();
    if (actor && controllable(actor) && window.innerWidth > 980 && !isTV) {
      var r = btn.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 8 || r.top < 80)
        btn.scrollIntoView({ block: "center", behavior: REDUCED ? "auto" : "smooth" });
    }
  }
  function presentCardHtml() {
    if (!presentCard) return "";
    return '<button type="button" class="present-card" data-a="present-skip" aria-label="' +
      esc(presentCard.title) + ": " + esc(presentCard.msg) + '"><span class="pc-kicker">' +
      esc(presentCard.title) + '</span><span class="pc-msg">' + esc(presentCard.msg) +
      '</span><small>اضغط للمتابعة</small></button>';
  }
  /* ---------- شاشات الإعداد ---------- */
  function render() {
    if (screen === "home") renderHome();
    else if (screen === "local") renderLocal();
    else if (screen === "hostLobby") renderHostLobby();
    else if (screen === "join") renderJoin();
    else if (screen === "phoneLobby") renderPhoneLobby();
    else if (screen === "draft") renderDraft();
    else if (screen === "game") renderGame();
  }
  /* حصة الأراضي الفعلية كما يقتطعها المحرك: min(المطلوب, floor(الأحياء/اللاعبين))
     — الوعد بالواجهة والإعدادات والترويسات يعكسها لا الاختيار الخام (09) */
  function streetCount() { return D.TILES.filter(function (t) { return t.type === "street"; }).length; }
  function distPlayerCount() {
    if (V && V.players && V.players.length) return V.players.length;
    if (screen === "local") return localSeats.length;
    if (seats.length) return seats.length;
    return localSeats.length;
  }
  function effectiveDistPer(want, n) {
    want = want || 3; n = n || distPlayerCount();
    return n >= 2 ? Math.min(want, Math.floor(streetCount() / n)) : want;
  }
  function settingsHtml() {
    var modes = Object.keys(D.MODES).map(function (k) {
      var m = D.MODES[k];
      return '<button type="button" class="chip-btn" data-a="set-mode" data-v="' + k +
        '" aria-pressed="' + (settings.mode === k) + '">' + m.name + " · " + m.desc + "</button>";
    }).join("");
    var extra = "";
    if (settings.mode === "rounds")
      extra = '<label class="f" for="setRounds">عدد الجولات (٤–٤٠)</label>' +
        '<input type="number" id="setRounds" min="4" max="40" value="' + settings.rounds + '">';
    if (settings.mode === "time")
      extra = '<label class="f" for="setTime">الوقت بالدقائق (٥–١٨٠) — تنتهي بعد إكمال الجولة</label>' +
        '<input type="number" id="setTime" min="5" max="180" value="' + settings.timeLimitMin + '">';
    var dists = [["random", "عشوائي متساوٍ (الافتراضي)"], ["draft", "اختيار بالتناوب — درافت"], ["none", "بدون توزيع"]];
    var distHtml = '<h3>توزيع الأراضي من البداية</h3><div class="row" role="group" aria-label="طريقة توزيع الأراضي">' +
      dists.map(function (d) {
        return '<button type="button" class="chip-btn" data-a="set-dist" data-v="' + d[0] +
          '" aria-pressed="' + ((settings.dist || "random") === d[0]) + '">' + d[1] + "</button>";
      }).join("") + "</div>" +
      ((settings.dist || "random") !== "none"
        ? '<div class="row" style="margin-top:8px"><span class="note dark">أراضٍ لكل لاعب:</span>' +
          [2, 3, 4].map(function (n) {
            var eff = effectiveDistPer(n);
            return '<button type="button" class="chip-btn" data-a="set-dist-per" data-v="' + n +
              '" aria-pressed="' + ((settings.distPer || 3) === n) + '"' +
              (eff < n ? ' aria-label="اختيار ' + arNum(n) + ' — فعليًا ' + arNum(eff) + ' لكل لاعب عند ' + arNum(distPlayerCount()) + ' لاعبين"' : "") +
              ">" + arNum(n) + (eff < n ? " ← فعليًا " + arNum(eff) : "") + "</button>";
          }).join("") + "</div>" +
          '<p class="note dark">' + (effectiveDistPer(settings.distPer || 3) < (settings.distPer || 3)
            ? "عند " + arNum(distPlayerCount()) + " لاعبين الحصة الفعلية " + arNum(effectiveDistPer(settings.distPer || 3)) +
              " لكل لاعب (اخترتم " + arNum(settings.distPer || 3) + "، و" + arNum(streetCount()) + " حيًا لا تكفي أكثر بتساوٍ). "
            : "") +
          'قرعة ترتيب معلنة أولًا (الأول يبدأ اللعب)، ثم التوزيع، ثم تبادل أراضٍ اختياري قبل أول رمية. الباقي يبقى للشراء والمزاد على اللوحة.</p>'
        : '<p class="note dark">كل الأراضي للشراء والمزاد أثناء اللعب، والقرعة تحدد من يبدأ.</p>');
    return '<h3>نمط اللعب</h3><div class="row">' + modes + "</div>" + extra + distHtml +
      '<p class="note dark">الفوز بالثروة (نقد + أصول − تمويل). التعثر لا يُقصي أحدًا مبكرًا: إعادة هيكلة وعودة بسيولة جديدة.</p>';
  }
  function readSettings() {
    var r = $("#setRounds"), t = $("#setTime");
    if (r) settings.rounds = Math.max(4, Math.min(40, parseInt(r.value, 10) || 10));
    if (t) settings.timeLimitMin = Math.max(5, Math.min(180, parseInt(t.value, 10) || 30));
  }
  function distSummary() {
    var d = settings.dist || "random";
    if (d === "none") return "توزيع الأراضي: بدون — الشراء والمزاد أثناء اللعب، والقرعة تحدد من يبدأ.";
    var want = settings.distPer || 3, eff = effectiveDistPer(want);
    return "توزيع الأراضي: " + (d === "draft" ? "اختيار بالتناوب (درافت)" : "عشوائي متساوٍ") +
      " · " + arNum(eff) + " لكل لاعب" + (eff < want
        ? " فعليًا (اخترتم " + arNum(want) + "، و" + arNum(streetCount()) + " حيًا لا تكفي " +
          arNum(want) + "×" + arNum(distPlayerCount()) + " بتساوٍ)" : "") +
      " · قرعة ترتيب ثم تبادل اختياري قبل اللعب.";
  }
  function tokenPicker(current, taken, attrs) {
    return '<div class="token-pick" role="group" aria-label="اختر قطعتك">' + D.TOKENS.map(function (t) {
      var dis = taken.indexOf(t.id) >= 0 && t.id !== current;
      return '<button type="button" ' + attrs + ' data-token="' + t.id + '" title="' + t.name +
        '" aria-label="قطعة ' + t.name + '" aria-pressed="' + (current === t.id) + '"' +
        (dis ? " disabled" : "") + ">" + tokenSvg(t.id, "#0b6e63") + "</button>";
    }).join("") + "</div>";
  }
  function savedGame(key, allowLobby) {
    try { var g = JSON.parse(localStorage.getItem(key) || "null");
      return g && (g.state || (allowLobby && g.code)) ? g : null; }
    catch (e) { return null; }
  }
  function guideHtml() {
    var steps = [
      ["١ · قرعة وتوزيع", "العادة عندنا: قرعة ترتيب معلنة، ثم توزيع أراضٍ من البداية — عشوائي متساوٍ افتراضيًا أو اختيار بالتناوب (درافت) من الإعدادات — وبعدها تبادل أراضٍ بينكم قبل أول رمية."],
      ["٢ · اشترِ وطوّر", "قف عند حي واشتره أو زايد عليه، وطوّره: فيلا ← عمارة ← برج ← معلم الحي. نصف الجهة أو كلها يرفع الإيجار."],
      ["٣ · دورة السوق", "كل جولة: ركود/استقرار/نمو/ازدهار تضرب الإيجارات والأسعار، والمؤشرات تنبّهك للجولة القادمة."],
      ["٤ · سيولة وفوز", "كل لفة راتب وعوائد ناقص صيانة. رهن وتمويل وتبادل ومزاد أدواتك، والتعثر يعيد هيكلتك بلا إقصاء. الفوز لأعلى ثروة عند نهاية الجولات/الوقت."]
    ];
    return '<section class="panel"><h2>كيف تُلعب؟</h2><div class="guide-grid">' +
      steps.map(function (x) { return "<div><h3>" + x[0] + "</h3><p>" + x[1] + "</p></div>"; }).join("") +
      "</div></section>";
  }
  function renderHome() {
    var sl = savedGame("re2_local"), sh = savedGame("re2_host", true);
    app.innerHTML =
      '<section class="hero"><div class="kicker">لعبة عقارات المجلس · أحياء الرياض</div>' +
      "<h1>عقارات الرياض</h1>" +
      "<p>من الرين إلى القيروان: قرعة ترتيب، توزيع أراضٍ وتبادلها من البداية، ثم شراء وتطوير إلى معالم وقراءة دورة السوق — والفوز لأعلى ثروة. الافتراضي ٤ لاعبين (٢–٨)، والكمبيوتر باستراتيجيات قوية.</p></section>" +
      (ui.err ? '<div class="err" role="alert">' + esc(ui.err) + "</div>" : "") +
      '<div class="mode-grid">' +
      '<section class="mode-card"><div class="ic">' + tokenSvg("dallah", "#f2b33d") + "</div><h2>جهاز واحد يتنقّل</h2>" +
      "<p>الجهاز يمر بينكم في المجلس، ومعكم كمبيوتر إن أردتم.</p>" +
      '<button type="button" class="btn" data-a="go-local">ابدأ على هذا الجهاز</button>' +
      (sl ? ' <button type="button" class="btn gold" data-a="resume-local">استئناف المباراة المحفوظة</button>' : "") + "</section>" +
      '<section class="mode-card"><div class="ic">' + tokenSvg("tower", "#f2b33d") + "</div><h2>شاشة TV + جوالات</h2>" +
      "<p>اللوحة على الشاشة الكبيرة، وكل لاعب يتحكم من جواله بمسح QR.</p>" +
      '<button type="button" class="btn teal" data-a="go-host">إنشاء غرفة على هذه الشاشة</button>' +
      (sh ? ' <button type="button" class="btn gold" data-a="resume-host">استئناف غرفة محفوظة</button>' : "") + "</section>" +
      '<section class="mode-card"><div class="ic">' + tokenSvg("falcon", "#f2b33d") + "</div><h2>دخول بجوالك</h2>" +
      "<p>امسح QR الشاشة أو الصق رابط الدعوة كاملًا.</p>" +
      '<button type="button" class="btn ghost" data-a="go-join">دخول غرفة</button></section></div>' +
      guideHtml();
  }
  function renderLocal() {
    var taken = localSeats.map(function (s) { return s.token; });
    app.innerHTML = '<section class="panel setup-panel"><h2>جهاز واحد يتنقّل</h2>' +
      '<p class="note dark">٢–٨ مقاعد: بشر يتناوبون الجهاز و/أو كمبيوتر باستراتيجيات مختلفة قوية.</p>' +
      localSeats.map(function (s, i) {
        return '<div class="seat-row"><span class="seat-dot" style="background:' + PLAYER_COLORS[i] + '"></span>' +
          '<input type="text" data-seat-name="' + i + '" value="' + esc(s.name) + '" placeholder="' +
          (s.kind === "ai" ? "اسم الكمبيوتر (اختياري)" : "اسم اللاعب") + '" aria-label="اسم المقعد ' + (i + 1) + '">' +
          '<select data-seat-kind="' + i + '" aria-label="نوع المقعد ' + (i + 1) + '">' +
          '<option value="human"' + (s.kind === "human" ? " selected" : "") + ">بشري</option>" +
          '<option value="ai"' + (s.kind === "ai" ? " selected" : "") + ">كمبيوتر (قوي)</option></select>" +
          tokenPicker(s.token, taken, 'data-a="local-token" data-i="' + i + '"') +
          (localSeats.length > 2 ? '<button type="button" class="mini-btn danger" data-a="local-del" data-i="' + i + '">حذف</button>' : "") +
          "</div>";
      }).join("") +
      (localSeats.length < 8 ? '<button type="button" class="btn ghost dark small" data-a="local-add">+ مقعد</button>' : "") +
      settingsHtml() +
      '<div class="row setup-actions"><button type="button" class="btn" data-a="start-local">ابدأ المباراة</button>' +
      '<button type="button" class="btn ghost dark" data-a="go-home">رجوع</button></div></section>';
  }

  /* ---------- بدء وحفظ ---------- */
  /* إعدادات الواجهة ← عقد المحرك (landDeal/rules.dealPerPlayer/قرعة) */
  function engineSettings() {
    return { mode: settings.mode, rounds: settings.rounds, timeLimitMin: settings.timeLimitMin,
      landDeal: settings.dist || "random", turnOrder: "lottery",
      rules: { dealPerPlayer: settings.distPer || 3 } };
  }
  function seedParam() { var s = params.get("seed"); return s ? (parseInt(s, 10) >>> 0) : undefined; }
  function startLocalGame(specs, restored) {
    role = "local";
    seats = specs.map(function (s) { return { kind: s.kind === "ai" ? "ai" : "local", name: s.name, token: s.token }; });
    if (restored) { S = restored; afterStart(); return; }
    S = M.createGame({ seed: seedParam(), now: Date.now(), settings: engineSettings(),
      players: specs.map(function (s) { return { name: s.name, kind: s.kind, token: s.token }; }) });
    V = M.pub(S); snd("start"); beginDistribution();
  }
  function afterStart() {
    V = M.pub(S);
    lastSeq = V.log.length ? V.log[V.log.length - 1].seq : 0;
    diceShown = V.dice; dispPos = {};
    if (V.phase === "draft" && !draft) {
      draft = { phase: "pick", method: "draft", per: 3, order: (V.order || []).slice(),
        revealed: 99, seq: [], pickIdx: V.pending ? V.pending.pickIndex : 0,
        swap: null, swapsDone: 0, deadline: 0 };
      screen = "draft"; render(); persist(); scheduleDraft(); return;
    }
    screen = "game"; snd("start"); render(); persist(); scheduleAi(); startTick();
    armAuctionTimer(); armTradeTimer();
  }
  function persist() {
    try {
      if (role === "local" && S) localStorage.setItem("re2_local", JSON.stringify({
        state: M.serialize(S), seats: seats, settings: settings, draft: draft }));
      if (role === "host") localStorage.setItem("re2_host", JSON.stringify({
        state: S ? M.serialize(S) : null, code: roomCode, settings: settings,
        kicked: kickedPids,
        draft: draft,
        seats: seats.map(function (s) { return { kind: s.kind, pid: s.pid || null, name: s.name, token: s.token }; }) }));
    } catch (e) {}
  }
  function clearSaved() {
    try { localStorage.removeItem(role === "host" ? "re2_host" : "re2_local"); } catch (e) {}
  }

  /* ---------- الغرفة: المضيف (شاشة TV مرجع) ---------- */
  /* خصوصية التفاوض: تفاصيل العرض المعلّق للطرفين فقط — لا على الشاشة العامة
     ولا في حالة بقية الجوالات. الصفقة المنجزة تبقى في السجل العام (ملكية
     ونقد تغيّرا أمام المجلس). النقد/السيولة/كشف الحساب معروضة بالتصميم. */
  function tradeOfferText(e) {
    var a = playerById(e.actor), b = playerById(e.to);
    return (a ? a.name : "لاعب") + " يعرض صفقة على " + (b ? b.name : "لاعب") + " — التفاصيل عند الطرفين";
  }
  function tradeVisible(e) {
    if (role === "local") return true;
    if (role !== "phone" || !V || !V.players[mySeat]) return false;
    var me = V.players[mySeat].id;
    return me === e.actor || me === e.to;
  }
  function viewForSeat(i) {
    if (!V || !V.pending || V.pending.type !== "trade") return V;
    var pid = V.players[i] && V.players[i].id;
    if (pid === V.pending.from || pid === V.pending.to) return V;
    var v = JSON.parse(JSON.stringify(V));
    v.pending = { type: "trade", from: V.pending.from, to: V.pending.to,
      give: { cash: 0, tiles: [] }, get: { cash: 0, tiles: [] } };
    v.log = v.log.map(function (e) {
      return e.type === "tradeOffer" ? Object.assign({}, e, { msg: tradeOfferText(e) }) : e;
    });
    return v;
  }
  function publicSeats() {
    return seats.map(function (s) {
      return { kind: s.kind, name: s.name, token: s.token, present: !!s.present };
    });
  }
  function createRoom(restored) {
    role = "host"; S = null; V = null;
    roomCode = restored ? restored.code : NET.newCode();
    roomKey = NET.storedKey(!restored);
    seats = restored ? restored.seats.map(function (s) {
      return { kind: s.kind, pid: s.pid, name: s.name, token: s.token, present: s.kind !== "phone", lastSeen: 0 };
    }) : [];
    kickedPids = restored && Array.isArray(restored.kicked) ? restored.kicked.slice() : [];
    if (restored && restored.settings) settings = restored.settings;
    if (restored && restored.state) { try { S = M.deserialize(restored.state); } catch (e) { S = null; } }
    startHostNet(); startPresence();
    refreshInvite();
    if (S) { V = M.pub(S); lastSeq = V.log.length ? V.log[V.log.length - 1].seq : 0;
      draft = restored && restored.draft ? restored.draft : null;
      if (draft) { screen = "draft"; render(); scheduleDraft(); }
      else { screen = "game"; render(); scheduleAi(); startTick(); armAuctionTimer(); armTradeTimer(); } }
    else screen = "hostLobby";
    render(); persist();
  }
  function refreshInvite() {
    NET.inviteUrlAsync(roomCode, roomKey).then(function (u) {
      invite = u;
      var parsed = NET.parseInvite(u); roomFp = parsed ? parsed.fp : null;
      if (screen === "hostLobby" || screen === "game") render();
    });
  }
  /* حضور الجوالات: نبض ping كل ~٩ث من الجوال؛ صمت >٢٠ث = غير متصل صراحة
     (يظهر زر «يلعب عنه الكمبيوتر») بدل «متصل» أبدي يجمّد الدور/المزاد/التفاوض */
  function startPresence() {
    clearInterval(presenceTimer);
    presenceTimer = setInterval(function () {
      if (role !== "host") return;
      var changed = false, now = Date.now();
      seats.forEach(function (s) {
        if (s.kind === "phone" && s.present && s.lastSeen && now - s.lastSeen > 20000) {
          s.present = false; changed = true;
        }
      });
      if (changed) { hostBroadcast(); render(); armAuctionTimer(); }
    }, 5000);
  }
  /* تدوير مفتاح الغرفة بعد طرد (نمط وش الصح/صور): الجديد يُسلَّم للباقين عبر
     القناة القديمة ثم تُعاد الغرفة به — دعوة المطرود القديمة تموت حتى بمعرّف جديد */
  function rotateRoomKey() {
    if (!roomKey || !net) { refreshInvite(); return; }
    var nk = NET.storedKey(true);
    if (!nk) return;
    seats.forEach(function (s) {
      if (s.kind === "phone" && s.pid) hostSend(s.pid, { t: "rekey", key: nk });
    });
    setTimeout(function () {
      if (role !== "host") return;
      roomKey = nk; startHostNet(); refreshInvite(); hostBroadcast(); render(); persist();
    }, 900);
  }
  function startHostNet() {
    if (net) { try { net.destroy(); } catch (e) {} }
    net = NET.host(roomCode, roomKey, {
      onMsg: hostOnMsg,
      onStatus: function (st) { connState = st; if (screen === "hostLobby") render(); },
      onReject: function (r) {
        if (r.reason === "plain") toast("محاولة دخول بالرمز وحده لغرفة مشفّرة — لازم مسح QR أو رابط الدعوة");
      },
      onConflict: function () {
        if (S) { toast("تنبيه: شاشة ثانية تستعمل نفس الغرفة — تأكدوا أن المضيف واحد"); return; }
        toast("تعارض غرفة: جدّدنا الرمز وQR — امسحوا الرمز الجديد");
        roomCode = NET.newCode(); roomKey = NET.storedKey(true);
        seats = seats.filter(function (s) { return s.kind !== "phone"; });
        startHostNet(); refreshInvite();
        render(); persist();
      }
    });
  }
  function seatByPid(pid) { return seats.filter(function (s) { return s.pid === pid; })[0] || null; }
  function freeToken() {
    var taken = seats.map(function (s) { return s.token; });
    var t = D.TOKENS.filter(function (x) { return taken.indexOf(x.id) < 0; })[0];
    return t ? t.id : null;
  }
  function hostSend(pid, msg) { if (net) { try { net.send(pid, msg); } catch (e) {} } }
  function hostBroadcast() {
    seats.forEach(function (s, i) {
      if (s.kind !== "phone" || !s.pid) return;
      if (S && draft) hostSend(s.pid, { t: "draft", draft: maskedDraftFor(i), v: V, seats: publicSeats(), settings: settings, yourSeat: i, code: roomCode });
      else if (S) hostSend(s.pid, { t: "state", v: viewForSeat(i), seats: publicSeats(), settings: settings, yourSeat: i, code: roomCode });
      else hostSend(s.pid, { t: "lobby", seats: publicSeats(), settings: settings, yourSeat: i, code: roomCode });
    });
  }
  var ACTION_TYPES = { draftPick: 1, roll: 1, buy: 1, decline: 1, bid: 1, passAuction: 1, build: 1, sellBuilding: 1,
    mortgage: 1, unmortgage: 1, tradeOffer: 1, tradeAccept: 1, tradeReject: 1, tradeCancel: 1,
    choice: 1, takeLoan: 1, repayLoan: 1, payDebt: 1, restructure: 1, resign: 1, endTurn: 1 };
  function sanitizeBundle(b) {
    if (!b || typeof b !== "object") return null;
    var cash = Math.floor(b.cash);
    if (!(cash >= 0 && cash <= 100000) || !Array.isArray(b.tiles) || b.tiles.length > 25) return null;
    var tiles = b.tiles.map(function (x) { return Math.floor(x); });
    if (tiles.some(function (t) { return !(t >= 0 && t < 32); })) return null;
    return { cash: cash, tiles: tiles };
  }
  function sanitizeAction(a) {
    if (!a || !ACTION_TYPES[a.type] || typeof a.id !== "string" || !a.id || a.id.length > 80) return null;
    var out = { id: a.id, type: a.type, now: Date.now() };
    if (a.tile != null) { if (!(typeof a.tile === "number" && a.tile >= 0 && a.tile < 32)) return null; out.tile = Math.floor(a.tile); }
    if (a.amount != null) { if (!(typeof a.amount === "number" && isFinite(a.amount) && a.amount >= 0 && a.amount <= 100000)) return null; out.amount = Math.floor(a.amount); }
    if (a.index != null) out.index = a.index === 1 ? 1 : 0;
    if (a.type === "tradeOffer") {
      if (typeof a.to !== "string" || !/^p[1-8]$/.test(a.to)) return null;
      out.to = a.to; out.give = sanitizeBundle(a.give); out.get = sanitizeBundle(a.get);
      if (!out.give || !out.get) return null;
    }
    return out;
  }
  function hostOnMsg(pid, m) {
    if (!m || typeof m.t !== "string") return;
    var seat = seatByPid(pid);
    if (kickedPids.indexOf(pid) >= 0) { hostSend(pid, { t: "kicked" }); return; }
    if (m.t === "hello" || m.t === "join") {
      if (!seat) {
        if (S) { hostSend(pid, { t: "full", msg: "المباراة بدأت والمقاعد مقفلة" }); return; }
        if (seats.length >= 8) { hostSend(pid, { t: "full", msg: "الغرفة ممتلئة (٨ لاعبين)" }); return; }
        var want = D.TOKENS.some(function (t) { return t.id === m.token; }) ? m.token : null;
        var token = want && seats.every(function (s) { return s.token !== want; }) ? want : freeToken();
        var nm0 = cleanName(m.name, "لاعب"), nmB = nm0, nmK = 2;
        while (seats.some(function (s) { return s.name === nm0; })) nm0 = nmB + " " + nmK++; // اسم مكرر يُميَّز (v208)
        seat = { kind: "phone", pid: pid, name: nm0, token: token, present: true, lastSeen: Date.now() };
        seats.push(seat); snd("join");
        if (screen === "hostLobby") render();
        persist();
      } else {
        var wasAbsent = !seat.present;
        seat.present = true; seat.lastSeen = Date.now();
        if (wasAbsent && screen === "game") render();
      }
      hostBroadcast();
      return;
    }
    if (!seat) return;
    var wasAbsent2 = !seat.present;
    seat.present = true; seat.lastSeen = Date.now();
    if (m.t === "ping") {
      hostSend(pid, { t: "pong" });
      if (wasAbsent2) { hostBroadcast(); render(); }
    } else if (m.t === "lobbySet" && !S) {
      var rn = cleanName(m.name, seat.name);
      if (seats.some(function (s) { return s !== seat && s.name === rn; })) hostSend(pid, { t: "note", msg: "الاسم مستخدم من لاعب آخر" });
      else seat.name = rn;
      if (m.token && seats.every(function (s) { return s === seat || s.token !== m.token; })) seat.token = m.token;
      else if (m.token && m.token !== seat.token) hostSend(pid, { t: "note", msg: "هذه القطعة مأخوذة من لاعب آخر" });
      hostBroadcast(); if (screen === "hostLobby") render(); persist();
    } else if (m.t === "act" && S) {
      if (presenting) { hostSend(pid, { t: "ack", id: m.action && m.action.id, ok: false, msg: "لحظة… النرد/المشي لم يكتمل" }); return; }
      var idx = seats.indexOf(seat), p = S.players[idx];
      if (!p) return;
      if (p.kind !== "human") { hostSend(pid, { t: "ack", id: m.action && m.action.id, ok: false, msg: "مقعدك يلعب عنه الكمبيوتر حاليًا" }); return; }
      var a = sanitizeAction(m.action);
      if (!a) { hostSend(pid, { t: "ack", id: m.action && m.action.id, ok: false, msg: "إجراء غير صالح" }); return; }
      var res = applyAs(p.id, a);
      hostSend(pid, { t: "ack", id: a.id, ok: res.ok, msg: res.ok ? "" : res.msg });
    } else if (m.t === "draftPick" && S && draft) {
      var di = seats.indexOf(seat);
      if (!draftPickBy(di, Math.floor(m.tile))) hostSend(pid, { t: "note", msg: "مو دورك أو الأرض مأخوذة" });
    } else if (m.t === "swapPropose" && S && draft) {
      if (!swapProposeBy(seats.indexOf(seat), Math.floor(m.mine), Math.floor(m.theirs)))
        hostSend(pid, { t: "note", msg: "تعذر عرض التبادل الآن" });
    } else if (m.t === "swapRespond" && S && draft) {
      swapRespondBy(seats.indexOf(seat), !!m.accept);
    } else if (m.t === "leave") {
      if (!S) { seats = seats.filter(function (s) { return s !== seat; }); hostBroadcast(); render(); persist(); }
      else { seat.present = false; hostBroadcast(); render(); }
    }
  }
  function renderHostLobby() {
    var canStart = seats.length >= 2 && seats.length <= 8;
    app.innerHTML = '<section class="panel" style="text-align:center"><h2>غرفة الشاشة المشتركة</h2>' +
      '<p class="note dark">كل لاعب يمسح QR بجواله. رمز الغرفة:</p>' +
      '<div class="room-code" aria-label="رمز الغرفة ' + roomCode.split("").join(" ") + '">' + roomCode + "</div>" +
      (invite ? '<div class="qr-box">' + NET.qrSvg(invite) + "</div>" : '<p class="note dark">جاري تجهيز QR…</p>') +
      '<p class="note dark">' + esc(NET.encLabel(roomKey, roomFp)) + "</p>" +
      '<p class="note dark">حالة الاتصال: ' + esc(connState || "…") + " · الرمز وحده لا يدخل غرفة مشفّرة — لازم QR أو رابط الدعوة كاملًا.</p>" +
      '<div class="row" style="justify-content:center"><button type="button" class="btn ghost dark small" data-a="copy-invite">نسخ رابط الدعوة</button></div>' +
      '<h3 style="text-align:start">المقاعد (' + arNum(seats.length) + " من ٨)</h3>" +
      (seats.length ? '<div class="lobby-seats">' + seats.map(function (s, i) {
        return '<div class="lobby-seat"><span class="tk">' + tokenSvg(s.token, PLAYER_COLORS[i]) + "</span><span class=\"grow\"><b>" +
          esc(s.name) + '</b><small><span class="dot' + (s.present ? " on" : "") + '"></span> ' +
          (s.kind === "phone" ? "جوال" : s.kind === "local" ? "من هذه الشاشة" : "كمبيوتر (استراتيجية قوية)") +
          " · قطعة " + tokenName(s.token) + '</small></span>' +
          '<button type="button" class="mini-btn danger" data-a="host-kick" data-i="' + i + '">إزالة</button></div>';
      }).join("") + "</div>" : '<p class="note dark">لسا ما دخل أحد — امسحوا QR أو أضيفوا مقاعد من هنا.</p>') +
      '<div class="row" style="justify-content:center">' +
      (seats.length < 4 ? '<button type="button" class="btn gold small" data-a="host-fill4">أكمل إلى ٤ لاعبين بالكمبيوتر</button>' : "") +
      (seats.length < 8 ? '<button type="button" class="btn ghost dark small" data-a="host-add-local">+ لاعب من هذه الشاشة</button>' +
        '<button type="button" class="btn ghost dark small" data-a="host-add-ai">+ كمبيوتر</button>' : "") + "</div>" +
      '<div style="text-align:start">' + settingsHtml() + "</div>" +
      '<div class="row" style="justify-content:center;margin-top:16px">' +
      '<button type="button" class="btn" data-a="start-host"' + (canStart ? "" : " disabled") + ">ابدأ المباراة</button>" +
      '<button type="button" class="btn ghost dark" data-a="go-home">رجوع</button></div>' +
      (canStart ? "" : '<p class="note dark">تحتاج مقعدين على الأقل.</p>') + "</section>";
  }

  /* ---------- الجوال ---------- */
  function renderJoin() {
    app.innerHTML = '<section class="panel"><h2>دخول بجوالك</h2>' +
      (ui.err ? '<div class="err" role="alert">' + esc(ui.err) + "</div>" : "") +
      '<p class="note dark">الأسهل: امسح QR من الشاشة المشتركة. أو الصق رابط الدعوة كاملًا هنا (الرمز وحده لا يكفي لغرفة مشفّرة).</p>' +
      '<label class="f" for="joinName">اسمك</label><input type="text" id="joinName" value="' + esc(joinForm.name) + '" maxlength="24">' +
      '<label class="f">قطعتك</label>' + tokenPicker(joinForm.token, [], 'data-a="join-token"') +
      '<label class="f" for="joinInvite">رابط الدعوة</label><input type="text" id="joinInvite" dir="ltr" placeholder="الصق الرابط كاملًا">' +
      '<div class="row" style="margin-top:16px"><button type="button" class="btn" data-a="join-go">ادخل الغرفة</button>' +
      '<button type="button" class="btn ghost dark" data-a="go-home">رجوع</button></div></section>';
  }
  function joinRoom(code, key, fp) {
    role = "phone"; roomCode = code; roomFp = fp || null; mySeat = -1;
    /* مفتاح مدوَّر بعد طرد غيرنا ينجو من تحديث الصفحة (الرابط القديم ميت) */
    try {
      var rk = sessionStorage.getItem("mono_roomkey_" + code);
      if (NET.validKey && NET.validKey(rk)) key = rk;
    } catch (e) {}
    roomKey = key;
    var pid = NET.phonePid(code);
    if (net) { try { net.destroy(); } catch (e) {} }
    net = NET.join(code, pid, key, {
      onMsg: phoneOnMsg,
      onStatus: function (st) { connState = st; if (screen === "phoneLobby") render(); },
      onOpen: function () { phoneHello(); },
      onReject: function () {}
    });
    screen = "phoneLobby"; render();
    /* hello فورًا وكل ٣ ثوانٍ حتى يرد المضيف: onOpen وحده لا يصل عبر
       BroadcastChannel المحلي ولا قبل اتصال الوسيط (نفس نمط جوالات الألعاب الأخرى) */
    phoneHello();
    clearInterval(helloTimer);
    var pingTick = 0;
    helloTimer = setInterval(function () {
      if (role !== "phone") { clearInterval(helloTimer); helloTimer = null; return; }
      if (mySeat < 0) { phoneHello(); return; }
      /* نبض بعد الجلوس: يثبت حضورنا عند المضيف ويثبت حضوره عندنا
         (بلا نبض كان بانر «انقطع المضيف» يظهر كاذباً بعد ٢٥ث انتظار) */
      if (++pingTick % 3 === 0 && net) { try { net.send({ t: "ping" }); } catch (e) {} }
    }, 3000);
  }
  function phoneHello() {
    if (net) { try { net.send({ t: "hello", name: joinForm.name || "لاعب", token: joinForm.token }); } catch (e) {} }
  }
  function phoneOnMsg(m) {
    if (!m || typeof m.t !== "string") return;
    if (m.t === "lobby") {
      seats = m.seats; settings = m.settings; mySeat = m.yourSeat;
      if (screen !== "phoneLobby") screen = "phoneLobby";
      render();
    } else if (m.t === "state") {
      var first = !V, prevV = V;
      seats = m.seats; settings = m.settings; mySeat = m.yourSeat;
      V = m.v; draft = null;
      if (first) lastSeq = V.log.length ? V.log[V.log.length - 1].seq : 0;
      screen = "game";
      var evs = V.log.filter(function (e) { return e.seq > lastSeq; });
      presentEvents(evs, function () { armAuctionTimer(); armTradeTimer(); }, prevV);
      render(); startTick();
    } else if (m.t === "draft") {
      seats = m.seats; settings = m.settings; mySeat = m.yourSeat; V = m.v; draft = m.draft;
      screen = "draft"; render(); startTick();
    } else if (m.t === "rekey" && m.key) {
      try { sessionStorage.setItem("mono_roomkey_" + roomCode, m.key); } catch (e) {}
      joinRoom(roomCode, m.key, roomFp);
    } else if (m.t === "kicked") {
      clearInterval(helloTimer); helloTimer = null;
      if (net) { try { net.destroy(); } catch (e) {} net = null; }
      try { sessionStorage.removeItem("mono_roomkey_" + roomCode); } catch (e) {}
      mySeat = -1; seats = []; V = null;
      ui.err = "أخرجك المضيف من الغرفة — الدعوة القديمة ما عادت تدخّلك.";
      screen = "join"; render();
    } else if (m.t === "full") {
      /* رفض صريح نهائي: لا إعادة محاولة صامتة تدخلنا إذا تحرر مقعد لاحقاً */
      clearInterval(helloTimer); helloTimer = null;
      if (net) { try { net.destroy(); } catch (e) {} net = null; }
      mySeat = -1; ui.err = m.msg; screen = "join"; render();
    } else if (m.t === "pong") { /* حضور المضيف مؤكد عند طبقة الشبكة */ }
    else if (m.t === "note") toast(m.msg);
    else if (m.t === "ack" && !m.ok && m.msg) toast(m.msg);
  }
  function renderPhoneLobby() {
    var me = seats[mySeat];
    var taken = seats.map(function (s) { return s.token; });
    app.innerHTML = '<section class="panel"><h2>' + (mySeat >= 0 ? "أنت في الغرفة " : "جاري الدخول إلى الغرفة ") + esc(roomCode) + "</h2>" +
      '<p class="note dark">حالة الاتصال: ' + esc(connState || "…") + (mySeat >= 0 ? " · بانتظار المضيف يبدأ المباراة من الشاشة." : " · بانتظار رد المضيف — تأكد أنك مسحت QR الحالي.") + "</p>" +
      '<p class="note dark">' + distSummary() + "</p>" +
      '<label class="f" for="phoneName">اسمك</label><input type="text" id="phoneName" value="' +
        esc(me ? me.name : joinForm.name) + '" maxlength="24">' +
      '<label class="f">قطعتك</label>' + tokenPicker(me ? me.token : joinForm.token, taken, 'data-a="phone-token"') +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn teal small" data-a="phone-save">حفظ الاسم والقطعة</button></div>' +
      "<h3>المقاعد (" + arNum(seats.length) + ")</h3>" +
      '<div class="lobby-seats">' + seats.map(function (s, i) {
        return '<div class="lobby-seat"><span class="tk">' + tokenSvg(s.token, PLAYER_COLORS[i]) + '</span><span class="grow"><b>' +
          esc(s.name) + (i === mySeat ? " (أنت)" : "") + '</b><small><span class="dot' + (s.present ? " on" : "") +
          '"></span> ' + (s.kind === "phone" ? "جوال" : s.kind === "local" ? "الشاشة" : "كمبيوتر") + "</small></span></div>";
      }).join("") + "</div>" +
      '<button type="button" class="btn ghost dark" data-a="go-home">خروج</button></section>';
  }
  function leaveToHome() {
    if (net) { try { if (role === "phone") net.send({ t: "leave" }); } catch (e) {} try { net.destroy(); } catch (e) {} net = null; }
    clearTimeout(aiTimer); clearInterval(tickTimer); clearTimeout(auctionTimer); clearInterval(helloTimer); helloTimer = null;
    clearTimeout(draftTimer); clearInterval(draftTick); clearTimeout(tradeTimer); draft = null;
    clearInterval(presenceTimer); presenceTimer = null; kickedPids = [];
    presentGen++; clearPresentTimers(); presenting = false; presentQueue = []; presentBaseV = null; presentCard = null; presentSkip = null; dispPos = {}; landTile = null; diceRolling = false;
    role = null; S = null; V = null; seats = []; mySeat = -1; screen = "home"; ui.err = "";
    render();
  }

  /* ---------- تطبيق الإجراءات والذكاء ---------- */
  function applyAs(pid, action) {
    action.id = action.id || uid();
    action.now = action.now || Date.now();
    var prevV = V;
    var res = M.applyAction(S, pid, action);
    if (!res.ok) { toast(res.msg || "إجراء غير مسموح"); return res; }
    V = M.pub(S);
    if (draft && draft.phase === "pick") {
      draft.deadline = 0; syncDraftFromEngine();
      if (V.phase !== "draft") setTimeout(function () { if (draft && draft.phase === "pick") toExchange(); }, 0);
      else setTimeout(scheduleDraft, 0);
    }
    if (!V.pending || V.pending.type !== "trade") ui.tradeReveal = false;
    if (role === "host") hostBroadcast();
    persist();
    if (S.phase === "gameover") clearSaved();
    presentEvents(res.events, function () { scheduleAi(); armAuctionTimer(); armTradeTimer(); }, prevV);
    render();
    return res;
  }
  function sendAction(pid, action) {
    if (presenting) return;
    action.id = uid();
    if (role === "phone") {
      if (net) { try { net.send({ t: "act", action: action }); } catch (e) { toast("الاتصال مقطوع — حاول مجددًا"); } }
      return;
    }
    applyAs(pid, action);
  }
  function scheduleAi() {
    clearTimeout(aiTimer);
    if (!S || (screen !== "game" && screen !== "draft") || presenting) return;
    var actor = M.decisionMaker(S);
    if (!actor) return;
    var p = S.players.filter(function (x) { return x.id === actor; })[0];
    if (!p || p.kind !== "ai") return;
    aiTimer = setTimeout(function () {
      if (!S || presenting) { scheduleAi(); return; }
      var r = M.aiStep(S);
      if (!r.ok) { /* لا تعليق صامت: أعد المحاولة مرة ثم نبه */ 
        var r2 = M.aiStep(S);
        if (!r2.ok) { toast("تعذر على الكمبيوتر إكمال دوره"); return; }
        r = r2;
      }
      var prevV = V;
      V = M.pub(S);
      if (role === "host") hostBroadcast();
      persist();
      if (S.phase === "gameover") clearSaved();
      presentEvents(r.events, function () { scheduleAi(); armAuctionTimer(); armTradeTimer(); }, prevV);
      if (draft && draft.phase === "pick") {
        draft.deadline = 0; syncDraftFromEngine();
        if (V.phase !== "draft") { toExchange(); return; }
        render(); persist(); if (role === "host") hostBroadcast(); scheduleDraft();
      } else render();
    }, FAST ? 30 : 750);
  }
  /* مزاد لا يعلّق المجلس: انسحاب تلقائي بعد ٢٥ ثانية لمن جاء دوره ولم يزايد */
  function armAuctionTimer() {
    clearTimeout(auctionTimer);
    if (!V || !V.pending || V.pending.type !== "auction") { auctionDeadline = 0; return; }
    if (presenting) { auctionTimer = setTimeout(armAuctionTimer, 600); return; }
    var actor = decisionActor();
    if (!actor) { auctionDeadline = 0; return; }
    var actorP = playerById(actor);
    if (!actorP || actorP.kind !== "human") { auctionDeadline = 0; return; }
    /* المضيف مرجع: ينفّذ الانسحاب التلقائي حتى لو جوال صاحب الدور بالخلفية
       أو منقطع؛ والجوال نفسه ينفّذه إن كان حاضرًا — أولهما يحسم، والثاني
       يجد الدور تغيّر فلا يفعل شيئًا. */
    var enforce = role === "host" || role === "local" || controllable(actor);
    var hadDeadline = !!auctionDeadline;
    if (!enforce) { auctionDeadline = Date.now() + 25000; if (!hadDeadline && screen === "game") render(); return; }
    auctionDeadline = Date.now() + (FAST ? 4000 : 25000);
    if (!hadDeadline && screen === "game" && !presenting) render();
    auctionTimer = setTimeout(function () {
      if (!V || !V.pending || V.pending.type !== "auction" || decisionActor() !== actor) return;
      if (presenting) { armAuctionTimer(); return; }
      auctionDeadline = 0;
      if (role === "phone") sendAction(actor, { type: "passAuction" });
      else applyAs(actor, { type: "passAuction" });
    }, FAST ? 4000 : 25000);
  }
  /* عرض تبادل بلا رد لا يجمّد المجلس: رفض تلقائي بعد ٩٠ ثانية (المضيف/الجهاز
     الواحد مرجع، وجوال المستقبِل ينفّذ إن حضر) */
  function armTradeTimer() {
    clearTimeout(tradeTimer);
    if (!V || !V.pending || V.pending.type !== "trade" || presenting) return;
    var to = V.pending.to, from = V.pending.from;
    var toP = playerById(to);
    if (!toP || toP.kind !== "human") return;
    if (!(role === "host" || role === "local" || controllable(to))) return;
    tradeTimer = setTimeout(function () {
      if (!V || !V.pending || V.pending.type !== "trade" ||
          V.pending.to !== to || V.pending.from !== from || presenting) return;
      toast("انتهى وقت عرض التبادل — رُفض تلقائيًا");
      if (role === "phone") sendAction(to, { type: "tradeReject" });
      else applyAs(to, { type: "tradeReject" });
    }, FAST ? 30000 : 90000);
  }
  function startTick() {
    clearInterval(tickTimer);
    tickTimer = setInterval(function () {
      if (!V || (screen !== "game" && screen !== "draft")) return;
      var dc = $("#draft-count");
      if (dc) dc.textContent = draftCountdownText();
      var el = $("#clock");
      if (el) el.textContent = clockText();
      if (auctionDeadline && V.pending && V.pending.type === "auction" && !presenting) {
        var bars = document.querySelectorAll(".auction-bar i");
        var left = Math.max(0, auctionDeadline - Date.now());
        bars.forEach(function (b) { b.style.width = Math.round(left / 250) + "%"; });
        document.querySelectorAll(".auction-count").forEach(function (c) {
          c.textContent = "⏱ " + arNum(Math.ceil(left / 1000)) + " ث للانسحاب التلقائي";
        });
      }
    }, 1000);
  }
  function clockText() {
    if (!V) return "";
    if (V.deadline) {
      var left = Math.max(0, V.deadline - Date.now());
      var m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
      return "الوقت " + arNum(m) + ":" + arNum(("0" + s).slice(-2)) + (left === 0 ? " (تُكمل الجولة)" : "");
    }
    var el2 = Math.max(0, Date.now() - (V.startedAt || Date.now()));
    return "الوقت " + arNum(Math.floor(el2 / 60000)) + " د";
  }


  /* ---------- قرعة الترتيب وتوزيع الأراضي والتبادل قبل اللعب ----------
     عادة المجلس: ٤ لاعبين، قرعة معلنة (الأول/الثاني/الثالث…)، أراضٍ توزع
     من البداية ثم تُتبادل. الطريقة من الإعدادات: عشوائي متساوٍ (الافتراضي)
     أو اختيار بالتناوب درافت (ثعباني: ١٢٣٤٤٣٢١) أو بدون. الملكية تُكتب في
     حالة المحرك قبل أول رمية — لا تغيير في محرك الاقتصاد. */
  function ownableTiles() { return D.TILES.filter(function (t) { return t.type === "street" || t.type === "metro"; }); }
  function seatControllable(i) {
    if (!V || !V.players[i] || V.players[i].kind !== "human") return false;
    if (role === "local") return true;
    if (role === "phone") return i === mySeat;
    if (role === "host") { var st = seats[i]; return !!(st && st.kind === "local"); }
    return false;
  }
  function draftLog(msg, actorId) {
    if (!S) return;
    S.log.push({ seq: ++S.seq, type: "distribute", actor: actorId || null, msg: msg, round: 1 });
    if (S.log.length > 900) S.log.splice(0, S.log.length - 900);
  }
  function bundleOf(pid) { return ownableTiles().filter(function (t) { return V.props[t.i].owner === pid; }); }
  function bundleValue(pid) { return bundleOf(pid).reduce(function (a, t) { return a + t.price; }, 0); }
  function beginDistribution() {
    /* المحرك حسم القرعة والتوزيع العشوائي/حالة الدرافت؛ الواجهة تعرض
       القرعة، تدير اختيارات الدرافت عبر إجراءات المحرك، ثم التبادل. */
    V = M.pub(S);
    var n = S.players.length;
    var method = settings.dist || "random";
    var per = S.pending && S.pending.type === "draft"
      ? Math.round(S.pending.totalPicks / n)
      : effectiveDistPer(settings.distPer || 3, n);
    draft = { phase: "lottery", method: method, per: per,
              order: (V.order || S.players.map(function (_, i) { return i; })).slice(),
              revealed: 0, seq: [], pickIdx: 0, swap: null, swapsDone: 0, deadline: 0 };
    screen = "draft"; ui.draftSel = null;
    render(); persist(); if (role === "host") hostBroadcast();
    scheduleDraft();
  }
  function syncDraftFromEngine() {
    if (!draft) return;
    V = M.pub(S);
    if (V.phase === "draft" && V.pending && V.pending.type === "draft") {
      draft.phase = "pick"; draft.pickIdx = V.pending.pickIndex;
    }
  }
  function scheduleDraft() {
    clearTimeout(draftTimer); clearInterval(draftTick);
    if (!draft || role === "phone") return; /* المضيف/الجهاز الواحد هو المرجع */
    if (draft.phase === "lottery") {
      draftTimer = setTimeout(function () {
        if (!draft || draft.phase !== "lottery") return;
        draft.revealed++;
        snd("tick");
        if (draft.revealed >= draft.order.length) finishLottery();
        else { render(); persist(); if (role === "host") hostBroadcast(); scheduleDraft(); }
      }, FAST ? 70 : 700);
      return;
    }
    if (draft.phase === "pick") {
      syncDraftFromEngine();
      if (!V.pending || V.pending.type !== "draft") { toExchange(); return; }
      var picker = seatIdxOf(V.pending.player);
      if (!draft.deadline) draft.deadline = Date.now() + (FAST ? 20000 : 30000);
      var p = S.players[picker];
      if (p.kind === "ai") {
        draftTimer = setTimeout(function () { scheduleAi(); }, FAST ? 60 : 500);
      } else {
        draftTick = setInterval(function () {
          if (!draft || draft.phase !== "pick") { clearInterval(draftTick); return; }
          var el = $("#draft-count");
          if (el) el.textContent = draftCountdownText();
          if (Date.now() >= draft.deadline) {
            clearInterval(draftTick);
            toast("انتهى وقت الاختيار — اخترنا الأعلى قيمة لـ" + p.name);
            draftPickBy(picker, aiDraftChoice(picker));
          }
        }, 500);
      }
      return;
    }
    if (draft.phase === "exchange" && FAST) {
      draftTimer = setTimeout(function () { if (draft && draft.phase === "exchange" && !draft.swap) finishDistribution(); }, 1000);
    }
  }
  function draftCountdownText() {
    if (!draft || !draft.deadline) return "";
    return "⏱ " + arNum(Math.max(0, Math.ceil((draft.deadline - Date.now()) / 1000))) + " ث";
  }
  function finishLottery() {
    syncDraftFromEngine();
    if (V.phase === "draft") {
      draft.phase = "pick"; draft.deadline = 0;
      render(); persist(); if (role === "host") hostBroadcast(); scheduleDraft();
    } else if (draft.method !== "none" && draft.per > 0) toExchange();
    else finishDistribution();
  }
  function toExchange() {
    draft.phase = "exchange"; draft.deadline = 0; draft.swap = null;
    V = M.pub(S); render(); persist(); if (role === "host") hostBroadcast(); scheduleDraft();
  }
  function aiDraftChoice(seatIdx) {
    var pid = S.players[seatIdx].id, best = null, bestScore = -1;
    var pool = S.pending && S.pending.pool ? S.pending.pool : null;
    ownableTiles().forEach(function (t) {
      if (S.props[t.i].owner || (pool && pool.indexOf(t.i) < 0)) return;
      var score = t.price + (t.type === "metro" ? 35 : 0);
      if (t.zone) {
        var mine = D.TILES.filter(function (x) { return x.zone === t.zone && S.props[x.i].owner === pid; }).length;
        score += mine * 55;
        if (mine + 1 >= zoneSize(t.zone)) score += 140;
      }
      if (score > bestScore) { bestScore = score; best = t.i; }
    });
    return best;
  }
  function draftPickBy(seatIdx, tile) {
    if (!draft || draft.phase !== "pick" || role === "phone") return false;
    if (!S.pending || S.pending.type !== "draft") return false;
    if (seatIdxOf(S.pending.player) !== seatIdx) return false;
    var res = applyAs(S.pending.player, { type: "draftPick", tile: tile });
    if (!res.ok) return false;
    snd("coin");
    draft.deadline = 0;
    syncDraftFromEngine();
    if (V.phase !== "draft") { toExchange(); return true; }
    render(); persist(); if (role === "host") hostBroadcast(); scheduleDraft();
    return true;
  }
  function swapProposeBy(fromSeat, mine, theirs) {
    if (!draft || draft.phase !== "exchange" || draft.swap || role === "phone") return false;
    var a = S.players[fromSeat];
    if (!a || !S.props[mine] || !S.props[theirs]) return false;
    if (S.props[mine].owner !== a.id) return false;
    var toId = S.props[theirs].owner;
    if (!toId || toId === a.id) return false;
    var toSeat = S.players.findIndex(function (x) { return x.id === toId; });
    draft.swap = { from: fromSeat, to: toSeat, mine: mine, theirs: theirs };
    snd("card");
    V = M.pub(S); render(); persist(); if (role === "host") hostBroadcast();
    if (S.players[toSeat].kind === "ai") {
      clearTimeout(draftTimer);
      draftTimer = setTimeout(function () {
        if (!draft || !draft.swap) return;
        var give = D.TILES[draft.swap.theirs], get = D.TILES[draft.swap.mine];
        var completes = get.zone && D.TILES.filter(function (x) {
          return x.zone === get.zone && S.props[x.i].owner === toId; }).length + 1 >= zoneSize(get.zone);
        swapRespondBy(toSeat, get.price >= give.price * 0.92 || (completes && get.price >= give.price * 0.75));
      }, FAST ? 150 : 900);
    }
    return true;
  }
  function swapRespondBy(seatIdx, accept) {
    if (!draft || !draft.swap || draft.swap.to !== seatIdx || role === "phone") return false;
    var sw = draft.swap, from = S.players[sw.from], to = S.players[sw.to];
    if (accept) {
      S.props[sw.mine].owner = to.id; S.props[sw.theirs].owner = from.id;
      draft.swapsDone++;
      draftLog("تبادل أراضٍ: " + from.name + " أعطى " + D.TILES[sw.mine].name +
        " وأخذ " + D.TILES[sw.theirs].name + " من " + to.name, from.id);
      snd("win");
    } else {
      draftLog(to.name + " رفض عرض تبادل من " + from.name + " (التفاصيل عند الطرفين)", to.id);
      snd("lose");
    }
    draft.swap = null; ui.draftSel = null;
    V = M.pub(S); render(); persist(); if (role === "host") hostBroadcast(); scheduleDraft();
    return true;
  }
  function finishDistribution() {
    if (!draft) return;
    if (S && S.phase === "draft") { toast("اكملوا الدرافت أولًا"); return; }
    clearTimeout(draftTimer); clearInterval(draftTick);
    draftLog("اكتمل التوزيع" + (draft.swapsDone ? " و" + arNum(draft.swapsDone) + " تبادل" : "") +
      " — يبدأ " + S.players[S.current].name);
    draft = null; ui.draftSel = null;
    V = M.pub(S); lastSeq = V.log.length ? V.log[V.log.length - 1].seq : 0;
    screen = "game"; snd("start");
    if (role === "host") hostBroadcast();
    render(); persist(); scheduleAi(); startTick(); armAuctionTimer();
  }
  function maskedDraftFor(seatIdx) {
    if (!draft) return null;
    var d = JSON.parse(JSON.stringify(draft));
    if (d.swap && seatIdx !== d.swap.from && seatIdx !== d.swap.to)
      d.swap = { from: d.swap.from, to: d.swap.to, masked: true };
    return d;
  }

  function landChip(t, extra) {
    var owner = V.props[t.i] && V.props[t.i].owner ? playerById(V.props[t.i].owner) : null;
    return '<span class="land-chip" style="--zc:' + (t.zone ? D.ZONES[t.zone].color : "#177e89") +
      ";--zs:" + (t.zone ? D.ZONES[t.zone].soft : "#dceeed") + '">' + zoneArt(t.zone, "chip-art") +
      "<b>" + esc(t.name) + "</b><small>" + fmt(t.price) + " ألف" +
      (owner ? " · " + esc(owner.name) : "") + "</small>" + (extra || "") + "</span>";
  }
  function bundlesHtml() {
    return '<div class="bundles">' + draft.order.map(function (si, rank) {
      var p = V.players[si], lands = bundleOf(p.id);
      return '<section class="bundle' + (draft.phase === "pick" && V.pending && seatIdxOf(V.pending.player) === si ? " picking" : "") +
        '" style="--pc:' + PLAYER_COLORS[si % 8] + '"><header><span class="rank">' + arNum(rank + 1) +
        '</span><span class="tok">' + tokenSvg(p.token, PLAYER_COLORS[si % 8]) + "</span><b>" + esc(p.name) +
        (p.kind === "ai" ? " (كمبيوتر)" : "") + (si === mySeat && role === "phone" ? " (أنت)" : "") +
        '</b><span class="bundle-total">' + arNum(lands.length) + " أراضٍ · " + money(bundleValue(p.id)) + "</span></header>" +
        '<div class="bundle-lands">' + (lands.length ? lands.map(function (t) { return landChip(t); }).join("")
          : '<span class="note dark">لسا ما عنده أراضٍ</span>') + "</div></section>";
    }).join("") + "</div>";
  }
  function renderDraft() {
    if (!V || !draft) { renderHome(); return; }
    document.body.classList.add("in-game");
    var phaseTitle = draft.phase === "lottery" ? "قرعة الترتيب"
      : draft.phase === "pick" ? "الدرافت: اختيار بالتناوب" : "تبادل الأراضي قبل اللعب";
    var h = '<div class="game-head"><h1>عقارات الرياض</h1><span class="head-pill market">' + phaseTitle + "</span>" +
      '<span class="head-pill">' + esc(distSummary()) + "</span>" +
      (role === "host" ? '<span class="head-pill">غرفة ' + esc(roomCode) + "</span>" : "") +
      '<button type="button" class="chip-btn" data-a="go-home" data-remote-back>خروج</button></div>';
    if (draft.phase === "lottery") {
      h += '<section class="lottery" aria-live="polite"><h2>من الأول؟</h2><div class="lottery-row">' +
        draft.order.map(function (si, rank) {
          var p = V.players[si], shown = rank < draft.revealed;
          return '<div class="lot-card' + (shown ? " shown" : "") + '" style="--pc:' + PLAYER_COLORS[si % 8] + '">' +
            '<span class="lot-rank">' + (shown ? arNum(rank + 1) : "؟") + "</span>" +
            (shown ? '<span class="tok big">' + tokenSvg(p.token, PLAYER_COLORS[si % 8]) + "</span><b>" + esc(p.name) + "</b>" +
              (rank === 0 ? "<small>يبدأ اللعب</small>" : "") : "<b>…</b>") + "</div>";
        }).join("") + "</div>" +
        (role !== "phone" ? '<button type="button" class="btn gold" data-a="draft-skip-lottery">إظهار الترتيب كاملًا</button>'
                          : '<p class="note">الترتيب يظهر على الشاشة…</p>') + "</section>";
    } else if (draft.phase === "pick") {
      var picker = V.pending ? seatIdxOf(V.pending.player) : draft.order[0], pp = V.players[picker];
      var mine = seatControllable(picker);
      h += '<div class="' + (mine ? "pass-banner" : "wait-banner") + '" role="status">' +
        (mine ? "دورك يا " + esc(pp.name) + " — اختر أرضًا" + (role === "local" ? " (الجهاز عندك)" : "")
              : "بانتظار اختيار <b>" + esc(pp.name) + "</b>" + (pp.kind === "ai" ? " (كمبيوتر)" : "")) +
        ' · اختيار ' + arNum((V.pending ? V.pending.pickIndex : 0) + 1) + " من " + arNum(V.pending ? V.pending.totalPicks : 0) +
        ' <span id="draft-count">' + draftCountdownText() + "</span></div>" +
        bundlesHtml() +
        '<section class="card"><h2>الأراضي المتاحة</h2><div class="pick-grid">' +
        ownableTiles().filter(function (t) {
          return !V.props[t.i].owner && (!V.pending || !V.pending.pool || V.pending.pool.indexOf(t.i) >= 0);
        }).map(function (t) {
          var zoneMine = t.zone ? zoneOwned(pp.id, t.zone) : 0;
          return '<button type="button" class="pick-land" data-a="draft-pick" data-i="' + t.i + '"' +
            (mine ? "" : " disabled") + ' style="--zc:' + (t.zone ? D.ZONES[t.zone].color : "#177e89") +
            ";--zs:" + (t.zone ? D.ZONES[t.zone].soft : "#dceeed") + '">' + zoneArt(t.zone, "pick-art") +
            "<b>" + esc(t.name) + "</b><small>" + (t.zone ? D.ZONES[t.zone].name + " · عندك " + arNum(zoneMine) + "/" + arNum(zoneSize(t.zone)) : "محطة مترو") +
            "</small><span>" + money(t.price) + " · إيجار " + money(Math.round(t.price * D.BASE_RENT_RATE)) + "</span></button>";
        }).join("") + "</div></section>";
    } else {
      h += exchangeHtml() + bundlesHtml();
    }
    app.innerHTML = h + '<div class="draft-board">' + boardHtml() + "</div>" + cardHtml();
    markNoZoom();
    afterBoardRender();
  }
  function exchangeHtml() {
    var h = '<section class="card exchange"><h2>تبادل الأراضي</h2>';
    if (draft.swap) {
      var sw = draft.swap, from = V.players[sw.from], to = V.players[sw.to];
      var party = role === "local" || seatControllable(sw.from) || seatControllable(sw.to) ||
        (role === "phone" && (mySeat === sw.from || mySeat === sw.to));
      if (sw.masked || !party) {
        h += '<p class="swap-public" role="status">عرض تبادل بين <b>' + esc(from.name) + "</b> و<b>" + esc(to.name) +
          "</b> — التفاصيل عند الطرفين.</p>";
      } else if (role === "host" && !ui.tradeReveal) {
        h += '<p class="swap-public" role="status">عرض تبادل بين <b>' + esc(from.name) + "</b> و<b>" + esc(to.name) +
          '</b> — التفاصيل محجوبة عن الشاشة العامة.</p><button type="button" class="btn gold small" data-a="trade-reveal">إظهار للطرف فقط</button>';
      } else {
        h += '<p role="status"><b>' + esc(from.name) + "</b> يعرض " + landChip(D.TILES[sw.mine]) +
          " مقابل " + landChip(D.TILES[sw.theirs]) + " من <b>" + esc(to.name) + "</b></p>";
        if (seatControllable(sw.to))
          h += '<div class="row"><button type="button" class="btn" data-a="swap-respond" data-v="1">اقبل التبادل</button>' +
            '<button type="button" class="btn ghost dark" data-a="swap-respond" data-v="0">ارفض</button></div>';
        else h += '<p class="note dark">بانتظار رد ' + esc(to.name) + "…</p>";
      }
      return h + startDraftBtn() + "</section>";
    }
    var proposers = V.players.map(function (p, i) { return i; }).filter(seatControllable);
    if (!proposers.length) {
      h += '<p class="note dark">التبادل بين اللاعبين من جوالاتهم أو الشاشة. ' +
        (role === "phone" ? "ما عندك أراضٍ للتبادل أو بانتظار المضيف يبدأ." : "بانتظارهم…") + "</p>";
      return h + startDraftBtn() + "</section>";
    }
    var sel = ui.draftSel || (ui.draftSel = { from: proposers[0], mine: null, theirs: null });
    if (proposers.indexOf(sel.from) < 0) sel.from = proposers[0];
    var me = V.players[sel.from];
    h += '<p class="note dark">اختر أرضك ثم أرض الطرف الثاني وأرسل العرض — يقبل أو يرفض، والتفاصيل عند الطرفين فقط.</p>';
    if (proposers.length > 1)
      h += '<div class="row" role="group" aria-label="من يعرض التبادل">' + proposers.map(function (i) {
        return '<button type="button" class="chip-btn dark-chip" data-a="swap-from" data-i="' + i +
          '" aria-pressed="' + (sel.from === i) + '">' + esc(V.players[i].name) + "</button>";
      }).join("") + "</div>";
    h += "<h3>أرضي — " + esc(me.name) + '</h3><div class="pick-grid small">' +
      bundleOf(me.id).map(function (t) {
        return '<button type="button" class="pick-land' + (sel.mine === t.i ? " sel" : "") +
          '" data-a="swap-mine" data-i="' + t.i + '" aria-pressed="' + (sel.mine === t.i) +
          '" style="--zc:' + (t.zone ? D.ZONES[t.zone].color : "#177e89") + ";--zs:" +
          (t.zone ? D.ZONES[t.zone].soft : "#dceeed") + '"><b>' + esc(t.name) + "</b><small>" + money(t.price) + "</small></button>";
      }).join("") + "</div><h3>مقابل أرض من…</h3>" +
      '<div class="pick-grid small">' + ownableTiles().filter(function (t) {
        var o = V.props[t.i].owner; return o && o !== me.id;
      }).map(function (t) {
        var o = playerById(V.props[t.i].owner);
        return '<button type="button" class="pick-land' + (sel.theirs === t.i ? " sel" : "") +
          '" data-a="swap-theirs" data-i="' + t.i + '" aria-pressed="' + (sel.theirs === t.i) +
          '" style="--zc:' + (t.zone ? D.ZONES[t.zone].color : "#177e89") + ";--zs:" +
          (t.zone ? D.ZONES[t.zone].soft : "#dceeed") + '"><b>' + esc(t.name) + "</b><small>" +
          esc(o.name) + " · " + money(t.price) + "</small></button>";
      }).join("") + "</div>" +
      (sel.mine != null && sel.theirs != null
        ? '<p class="swap-diff">الفرق بالقيمة: ' + money(Math.abs(D.TILES[sel.mine].price - D.TILES[sel.theirs].price)) +
          (D.TILES[sel.mine].price === D.TILES[sel.theirs].price ? " (متساويتان)" :
           D.TILES[sel.mine].price > D.TILES[sel.theirs].price ? " لصالح الطرف الثاني" : " لصالحك") + "</p>" : "") +
      '<div class="row"><button type="button" class="btn" data-a="swap-propose"' +
      (sel.mine == null || sel.theirs == null ? " disabled" : "") + ">أرسل عرض التبادل</button></div>" +
      startDraftBtn() + "</section>";
    return h;
  }
  function startDraftBtn() {
    if (role === "phone") return '<p class="note dark">المضيف يبدأ اللعب من الشاشة متى ما خلّصتم التبادل.</p>';
    return '<div class="row" style="margin-top:12px"><button type="button" class="btn big-roll" data-a="draft-start">' +
      (draft.swapsDone ? "خلّصنا — ابدأ اللعب" : "ابدأ اللعب (تخطي التبادل)") + "</button></div>";
  }
  /* ---------- اللوحة ---------- */
  function tilePos(i) {
    if (i <= 8) return { col: 8 - i, row: 8 };
    if (i <= 16) return { col: 0, row: 8 - (i - 8) };
    if (i <= 24) return { col: i - 16, row: 0 };
    return { col: 8, row: i - 24 };
  }
  function dieHtml(v, rolling) {
    var pips = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    var cells = "";
    for (var i = 0; i < 9; i++) cells += '<span class="pip' + ((pips[v] || []).indexOf(i) >= 0 ? " on" : "") + '"></span>';
    return '<div class="die' + (rolling ? " rolling" : "") + '" role="img" aria-label="' +
      (rolling ? "نرد يتدحرج" : "نرد " + v) + '">' + cells + "</div>";
  }
  function rentApprox(i, level) {
    var t = D.TILES[i];
    if (t.type === "metro") return D.METRO_RENT[1];
    return Math.round(t.price * D.BASE_RENT_RATE * D.LEVELS[level || 0].rentMult * V.marketInfo.rentMult / 5) * 5;
  }
  /* وسط اللوحة = القرار الحالي وأثره، لا عنوانًا فقط: مالك/قيمة/إيجار/
     أثر الشراء على السيولة/البديل — بلا أزرار (الأزرار عند الإبهام/الريموت). */
  function centerHtml() {
    var curP = playerById(V.currentId), pend = V.pending, actor = decisionActor();
    var actorP = actor ? playerById(actor) : null;
    var head = '<div class="bc-top"><span class="bc-title">عقارات الرياض</span>' +
      '<span class="bc-market">' + V.marketInfo.icon + " " + V.marketInfo.name + " ← " +
      V.marketNextInfo.icon + " " + V.marketNextInfo.name + " · الجولة " +
      arNum(V.settings.rounds ? Math.min(V.round, V.settings.rounds) : V.round) +
      (V.settings.rounds ? "/" + arNum(V.settings.rounds) : "") + "</span></div>";
    var dice = '<div class="bc-dice">' + (diceShown
      ? dieHtml(diceShown[0], diceRolling) + dieHtml(diceShown[1], diceRolling)
      : '<span class="bc-wait">النرد بانتظار أول رمية</span>') +
      (curP ? '<span class="bc-turn"><span class="tok big">' + tokenSvg(curP.token, colorOf(curP.id)) +
        "</span> دور <b>" + esc(curP.name) + "</b></span>" : "") + "</div>";
    var box = "";
    function stat(label, val, cls) {
      return '<span class="bc-stat ' + (cls || "") + '"><small>' + label + "</small><b>" + val + "</b></span>";
    }
    if (draft) {
      box = '<div class="bc-decision"><b>' + (draft.phase === "lottery" ? "قرعة الترتيب" :
        draft.phase === "pick" ? "الدرافت: " + esc(V.pending ? playerById(V.pending.player).name : "") + " يختار" :
        "تبادل الأراضي قبل اللعب") + "</b><span>" + esc(distSummary()) + "</span></div>";
    } else if (presenting) {
      box = '<div class="bc-decision" role="status"><b>' + esc(presentLabel || "لحظة…") + "</b></div>";
    } else if (V.phase === "gameover") {
      /* الفائز في وسط اللوحة نفسه (أول ما يُرى)، لا عنوان مكرر (09 ٤) */
      box = '<div class="bc-decision"><b>' + esc(winnerLine()) + "</b><span>" +
        esc(V.endReason || "") + "</span></div>";
    } else if (pend && pend.type === "buy") {
      var t = D.TILES[pend.tile], p = playerById(pend.player);
      var liqAfter = Math.max(0, Math.round(p.liquidity - pend.price + pend.price * 0.5));
      box = '<div class="bc-decision buy">' + zoneArt(t.zone, "bc-art") +
        "<b>تشتري " + esc(t.name) + "؟</b><div class=\"bc-stats\">" +
        stat("السعر", money(pend.price)) + stat("إيجارها الآن", money(rentApprox(pend.tile, 0))) +
        stat("نقد " + esc(p.name) + " بعدها", money(p.cash - pend.price), p.cash < pend.price ? "bad" : "") +
        stat("سيولة تقريبية بعدها", money(liqAfter)) + "</div>" +
        "<span>البديل: الرفض يرسلها لمزاد بدونك" +
        (t.zone ? " · عندك من " + D.ZONES[t.zone].name + " " + arNum(zoneOwned(p.id, t.zone)) + "/" + arNum(zoneSize(t.zone)) : "") +
        "</span></div>";
    } else if (pend && pend.type === "auction") {
      var at = D.TILES[pend.tile];
      var minBid = pend.high ? pend.bid + 10 : pend.bid;
      box = '<div class="bc-decision auction">' + zoneArt(at.zone, "bc-art") +
        "<b>مزاد: " + esc(at.name) + "</b><div class=\"bc-stats\">" +
        stat("أعلى مزايدة", money(pend.bid)) +
        stat("الأعلى الآن", pend.high ? esc(playerById(pend.high).name) : "سعر الافتتاح") +
        stat("أقل مزايدة تالية", money(minBid)) +
        stat("قيمتها السوقية", money(V.prices[pend.tile])) + "</div>" +
        '<span class="bc-parts">' + pend.participants.map(function (id) {
          var q = playerById(id);
          return '<i class="bc-part' + (pend.passed[id] ? " out" : pend.high === id ? " high" : "") +
            '" style="--pc:' + colorOf(id) + '">' + esc(q.name) + (pend.passed[id] ? " انسحب" : "") + "</i>";
        }).join("") + "</span>" +
        (actorP ? "<span>الدور على <b>" + esc(actorP.name) + "</b> — زايد أو انسحب (انسحاب تلقائي بعد ٢٥ ثانية)</span>" : "") +
        auctionBarHtml() + "</div>";
    } else if (pend && pend.type === "trade") {
      var from = playerById(pend.from), to = playerById(pend.to);
      var party = role === "local" || (role === "phone" && V.players[mySeat] &&
        (V.players[mySeat].id === pend.from || V.players[mySeat].id === pend.to));
      box = '<div class="bc-decision trade"><b>عرض تبادل</b>' +
        (party
          ? "<span>" + esc(from.name) + " يعطي <b>" + esc(bundleText(pend.give)) + "</b> مقابل <b>" +
            esc(bundleText(pend.get)) + "</b></span>" + tradePreviewHtml(pend) +
            "<span>البديل: الرفض يبقي كل شيء كما هو</span>"
          : "<span>بين <b>" + esc(from.name) + "</b> و<b>" + esc(to.name) + "</b> — التفاصيل عند الطرفين فقط</span>") +
        "</div>";
    } else if (pend && pend.type === "debt") {
      var q = pend.queue[0], dp = playerById(q.from);
      box = '<div class="bc-decision danger"><b>تعثّر ' + esc(dp.name) + "</b><div class=\"bc-stats\">" +
        stat("المطلوب", money(q.amount)) + stat("نقده", money(dp.cash)) +
        stat("سيولته الكاملة", money(dp.liquidity)) + "</div>" +
        "<span>" + esc(q.reason) + " — البديل: إعادة هيكلة وعودة بلا إقصاء</span></div>";
    } else if (pend && pend.type === "choice") {
      box = '<div class="bc-decision"><b>قرار ' + esc(actorP ? actorP.name : "") + "</b><span>" +
        esc(pend.text) + "</span></div>";
    } else if (curP) {
      box = '<div class="bc-decision"><b>' + (V.stage === "awaitRoll" ? "ارمِ النرد" : "قرارات قبل إنهاء الدور") +
        '</b><div class="bc-stats">' + stat("نقد " + esc(curP.name), money(curP.cash)) +
        stat("سيولته", money(curP.liquidity)) + stat("ثروته", money(curP.netWorth)) +
        stat("أراضيه", arNum(ownedBy(curP.id).length)) + "</div>" +
        "<span>طوّر أو بادل أراضٍ أو موّل — ثم " + (V.stage === "awaitRoll" ? "ارمِ" : "أنهِ الدور") + "</span></div>";
    }
    return '<div class="board-center">' + head + dice + box + "</div>";
  }
  function auctionBarHtml() {
    if (!auctionDeadline) return "";
    var left = Math.max(0, auctionDeadline - Date.now());
    return '<span class="auction-bar" aria-hidden="true"><i style="width:' +
      Math.round(left / 250) + '%"></i></span><span class="auction-count">⏱ ' +
      arNum(Math.ceil(left / 1000)) + " ث للانسحاب التلقائي</span>";
  }
  function boardTransform() {
    if (ui.view !== "3d") return "";
    var curP = playerById(V.currentId);
    var focusPos = curP ? (dispPos[curP.id] != null ? dispPos[curP.id] : curP.pos) : 0;
    var fp = tilePos(focusPos);
    var tx = ui.follow ? Math.max(-3, Math.min(3, (4 - fp.col) * 0.75)) : 0;
    var ty = ui.follow ? Math.max(-3, Math.min(3, (4 - fp.row) * 0.75)) : 0;
    /* مقياس ٠٫٩ مع حشوة المسرح: الميلان والتتبع لا يقصّان أي خانة */
    return "rotateX(" + ui.tilt + "deg) scale(" + (ui.follow ? 0.94 : 0.9) +
      ") translate(" + tx + "%," + ty + "%)";
  }
  function tileHtml(t) {
    var pos = tilePos(t.i), pr = V.props[t.i];
    var owner = pr && pr.owner ? playerById(pr.owner) : null;
    var corner = [0, 8, 16, 24].indexOf(t.i) >= 0;
    var here = V.players.filter(function (p) {
      return p.alive && (dispPos[p.id] != null ? dispPos[p.id] : p.pos) === t.i;
    });
    var band = t.zone ? D.ZONES[t.zone].color : t.type === "metro" ? "#177e89" : "transparent";
    var foot = "";
    if (pr && !owner) foot = fmt(V.prices[t.i]);
    else if (owner) foot = pr.mortgaged ? "رهن" : "إيجار " + fmt(V.rents[t.i]);
    else if (t.type === "start") foot = "راتب " + fmt(V.settings.salary);
    var curP = playerById(V.currentId);
    var focusPos = curP ? (dispPos[curP.id] != null ? dispPos[curP.id] : curP.pos) : -1;
    return '<button type="button" class="tile' + (corner ? " corner" : "") +
      (landTile === t.i ? " landed" : "") + (ui.cardTile === t.i ? " sel" : "") +
      (focusPos === t.i ? " focus-tile" : "") +
      '" style="grid-column:' + (pos.col + 1) + ";grid-row:" + (pos.row + 1) +
      (t.zone ? ";background:linear-gradient(180deg," + D.ZONES[t.zone].soft + ",#fffdf6 78%)" : "") +
      '" data-a="tile" data-i="' + t.i +
      '" aria-label="' + esc(t.name) + (t.zone ? "، " + D.ZONES[t.zone].name : "") +
      (owner ? "، مالكه " + esc(owner.name) + (pr.level ? "، " + D.LEVELS[pr.level].name : "") : pr ? "، للبيع " + money(V.prices[t.i]) : "") +
      (foot ? "، " + esc(foot) : "") +
      (here.length ? "، واقف هنا: " + here.map(function (p) { return esc(p.name); }).join("، ") : "") + '">' +
      '<span class="band" style="background:' + band + '">' + zoneArt(t.zone, "band-art") + "</span>" +
      (owner ? '<span class="owner-bar" style="background:' + colorOf(owner.id) + '"></span>' +
        '<span class="owner-dot" style="background:' + colorOf(owner.id) + '" title="' + esc(owner.name) + '"></span>' : "") +
      tileIcon(t.type) +
      (pr && pr.level ? buildingSvg(pr.level) : "") +
      '<span class="tname' + (t.name.length > 13 ? " long" : "") + '">' + esc(t.name) + "</span>" +
      (pr && pr.level ? levelPips(pr.level) + '<span class="lvl">' + D.LEVELS[pr.level].name + "</span>" : "") +
      '<span class="tprice">' + foot + "</span>" +
      (here.length ? '<span class="tokens">' + here.map(function (p) {
        return '<span class="tok' + (p.id === V.currentId ? " cur" : "") + '" title="' + esc(p.name) +
          '">' + tokenSvg(p.token, colorOf(p.id)) + "</span>";
      }).join("") + "</span>" : "") +
      (pr && pr.mortgaged ? '<span class="mort">رهن</span>' : "") +
      "</button>";
  }
  function boardToolsHtml() {
    var zoomPct = Math.round(ui.zoom * 100);
    return '<div class="board-tools" role="group" aria-label="عرض اللوحة">' +
      '<button type="button" class="chip-btn" data-a="board-mode" data-v="board" aria-pressed="' + (ui.boardMode === "board") + '">اللوحة</button>' +
      '<button type="button" class="chip-btn" data-a="board-mode" data-v="list" aria-pressed="' + (ui.boardMode === "list") + '">قائمة الأحياء</button>' +
      (ui.boardMode === "board"
        ? '<button type="button" class="chip-btn" data-a="view" data-v="2d" aria-pressed="' + (ui.view === "2d") + '">٢D واضحة</button>' +
          '<button type="button" class="chip-btn" data-a="view" data-v="3d" aria-pressed="' + (ui.view === "3d") + '">٣D</button>' +
          (ui.view === "3d" ? '<button type="button" class="chip-btn" data-a="follow" aria-pressed="' + ui.follow + '">كاميرا تتبّع</button>' +
            '<label class="lbl">ميلان <input type="range" id="tilt" min="0" max="42" value="' + ui.tilt + '" aria-label="ميلان اللوحة"></label>' : "") +
          '<span class="zoom-tools" role="group" aria-label="تكبير اللوحة">' +
          '<button type="button" class="chip-btn zoom-btn" data-a="zoom" data-v="-1" aria-label="تصغير اللوحة">−</button>' +
          '<button type="button" class="chip-btn" data-a="zoom-fit" aria-label="نظرة شاملة على كل اللوحة">' +
            (ui.zoom <= 1.01 ? "شاملة" : arNum(zoomPct) + "٪") + "</button>" +
          '<button type="button" class="chip-btn zoom-btn" data-a="zoom" data-v="1" aria-label="تكبير اللوحة">+</button></span>'
        : "") +
      "</div>";
  }
  function boardHtml() {
    if (ui.boardMode === "list") return boardToolsHtml() + listHtml();
    var transform = boardTransform();
    pendingBoardTransform = transform;
    return boardToolsHtml() +
      '<div class="board-viewport" id="boardViewport"><div class="board-stage">' +
      '<div class="board3d' + (ui.view === "2d" ? " flat" : "") +
      '" style="--zoom:' + ui.zoom + ";transform:" + (lastBoardTransform || transform || "none") + '">' +
      '<div class="board-face">' + D.TILES.map(tileHtml).join("") + centerHtml() + "</div></div></div></div>" +
      (ui.zoom > 1.01 ? '<p class="board-hint">اسحب للتنقل في اللوحة المكبّرة، واضغط أي خانة لبطاقتها الكبيرة. «شاملة» تعيد كل اللوحة.</p>' : "");
  }
  /* قائمة بديلة كاملة: كل خانة صف كبير قابل للمس/الريموت، مجمعة بالجهة */
  function listHtml() {
    var groups = Object.keys(D.ZONES).map(function (z) {
      return { title: D.ZONES[z].name, zone: z, tiles: D.TILES.filter(function (t) { return t.zone === z; }) };
    });
    groups.push({ title: "محطات المترو", zone: null, tiles: D.TILES.filter(function (t) { return t.type === "metro"; }) });
    groups.push({ title: "خانات خاصة", zone: null, tiles: D.TILES.filter(function (t) { return !t.zone && t.type !== "metro"; }) });
    return '<div class="tile-list">' + groups.map(function (g) {
      return '<section class="tile-group"><h3>' + zoneArt(g.zone, "group-art") + esc(g.title) + "</h3>" +
        g.tiles.map(function (t) {
          var pr = V.props[t.i], owner = pr && pr.owner ? playerById(pr.owner) : null;
          var here = V.players.filter(function (p) { return p.alive && p.pos === t.i; });
          return '<button type="button" class="tile-row" data-a="tile" data-i="' + t.i +
            '" style="--zc:' + (t.zone ? D.ZONES[t.zone].color : "#177e89") + '">' +
            '<span class="row-art">' + (zoneArt(t.zone, "row-zone-art") || tileIcon(t.type)) + "</span>" +
            '<span class="grow"><b>' + esc(t.name) + "</b><small>" +
            (owner ? "المالك " + esc(owner.name) + (pr.level ? " · " + D.LEVELS[pr.level].name : "") +
              (pr.mortgaged ? " · مرهون" : " · إيجار " + money(V.rents[t.i]))
              : pr ? "للبيع · " + money(V.prices[t.i]) + " · إيجار " + money(rentApprox(t.i, 0))
              : esc(t.note || "")) +
            (here.length ? " · واقف: " + here.map(function (p) { return esc(p.name); }).join("، ") : "") +
            "</small></span>" +
            (pr && pr.level ? levelPips(pr.level) : "") +
            (owner ? '<span class="tok">' + tokenSvg(owner.token, colorOf(owner.id)) + "</span>"
                   : pr ? '<span class="row-price">' + fmt(V.prices[t.i]) + "</span>" : "") +
            "</button>";
        }).join("") + "</section>";
    }).join("") + "</div>";
  }
  /* بطاقة عقار كبيرة: ملخص بصري بلا جدول — سلم مستويات، مالك/قيمة/إيجار،
     كلفة التطوير التالي وأثر الشراء على السيولة إن كان القرار قائمًا. */
  function cardHtml() {
    if (ui.cardTile == null || !V) return "";
    var i = ui.cardTile, t = D.TILES[i], pr = V.props[i];
    var owner = pr && pr.owner ? playerById(pr.owner) : null;
    var pend = V.pending;
    var buyP = pend && pend.type === "buy" && pend.tile === i ? playerById(pend.player) : null;
    var ladder = "";
    if (t.type === "street") {
      ladder = '<div class="ladder" aria-label="مستويات التطوير والإيجار">' + D.LEVELS.map(function (lv, l) {
        var rent = rentApprox(i, l);
        var cost = l === 0 ? "" : "تطوير " + money(Math.round(t.price * lv.costRate / 5) * 5);
        return '<div class="rung' + (pr && pr.level === l ? " cur" : "") + '">' +
          '<span class="rung-bld">' + (l ? buildingSvg(l) : zoneArt(t.zone, "rung-art")) + "</span>" +
          "<b>" + lv.name + "</b><small>إيجار " + money(rent) + (cost ? "<br>" + cost : "") + "</small>" +
          '<i style="height:' + (18 + l * 16) + '%"></i></div>';
      }).join("") + "</div>" +
      '<p class="note dark">نصف الجهة +١٨٪ إيجار، وكلها +٤٥٪ وخصم تطوير ١٥٪.</p>';
    }
    return '<div class="card-backdrop" data-a="card-close-bg"><section class="big-card" role="dialog" aria-modal="true" aria-label="بطاقة ' +
      esc(t.name) + '">' +
      '<div class="big-card-head" style="--zc:' + (t.zone ? D.ZONES[t.zone].color : "#177e89") + '">' +
      skylineSvg(t.zone, pr ? pr.level : 0) +
      '<div class="big-card-title"><small>' + (t.zone ? D.ZONES[t.zone].name : t.type === "metro" ? "محطة مترو" : "خانة خاصة") +
      "</small><h2>" + esc(t.name) + "</h2></div>" +
      '<button type="button" class="card-x" data-a="card-close" aria-label="إغلاق البطاقة">✕</button></div>' +
      '<div class="big-card-body">' +
      (t.note ? "<p>" + esc(t.note) + "</p>" : "") +
      (pr ? '<div class="fin-grid">' +
        finBox("قيمة السوق الآن", money(V.prices[i])) +
        finBox("المالك", owner ? esc(owner.name) : "السوق — للبيع") +
        finBox(pr.mortgaged ? "الحالة" : "الإيجار الحالي", pr.mortgaged ? "مرهون" : money(V.rents[i])) +
        (t.zone ? finBox("من الجهة", owner ? arNum(zoneOwned(owner.id, t.zone)) + "/" + arNum(zoneSize(t.zone)) : arNum(zoneSize(t.zone)) + " أحياء") : "") +
        (owner && t.type === "street" && pr.level < 4 && !pr.mortgaged
          ? finBox("التطوير التالي", D.LEVELS[pr.level + 1].name + " · " + money(buildCostUi(owner, i))) : "") +
        finBox("قيمة الرهن", money(Math.round(t.price * 0.5))) +
        "</div>" : "") +
      (buyP ? '<p class="buy-impact">قرار شراء قائم لـ<b>' + esc(buyP.name) + "</b>: نقد " + money(buyP.cash) +
        " ← " + money(buyP.cash - pend.price) + " · سيولة تقريبية " + money(buyP.liquidity) +
        " ← " + money(Math.max(0, Math.round(buyP.liquidity - pend.price + pend.price * 0.5))) +
        ". البديل: الرفض يرسلها لمزاد بدونه.</p>" : "") +
      ladder +
      '<div class="row big-card-nav">' +
      '<button type="button" class="btn ghost dark small" data-a="card-nav" data-v="-1">→ الخانة السابقة</button>' +
      '<button type="button" class="btn ghost dark small" data-a="card-nav" data-v="1">الخانة التالية ←</button>' +
      '<button type="button" class="btn small" data-a="card-close">إغلاق</button></div>' +
      "</div></section></div>";
  }
  function zoneSize(z) { return D.TILES.filter(function (t) { return t.zone === z; }).length; }
  function zoneOwned(pid, z) {
    return D.TILES.filter(function (t) { return t.zone === z && V.props[t.i].owner === pid; }).length;
  }
  function ownedBy(pid) {
    return D.TILES.filter(function (t) { return V.props[t.i] && V.props[t.i].owner === pid; });
  }

  /* ---------- لوحة الإجراءات ---------- */
  var pendingManageHtml = "";
  function actionHtml() {
    pendingManageHtml = "";
    if (V.phase === "gameover") return gameOverHtml();
    var actor = decisionActor(), pend = V.pending;
    var actorP = actor ? playerById(actor) : null;
    var mine = actor && controllable(actor);
    var head = "";
    if (presenting) head = '<div class="wait-banner" role="status">' + esc(presentLabel || "لحظة…") + "</div>";
    else if (actorP && !mine)
      head = '<div class="wait-banner" role="status">' +
        (actorP.kind === "ai"
          ? "<b>" + esc(actorP.name) + "</b>" +
            (actorP.name.indexOf("كمبيوتر") < 0 ? " (كمبيوتر)" : "") + " يفكّر…" +
            (pend && pend.type === "auction" ? " في المزاد" : pend && pend.type === "trade" ? " في عرضك" : "")
          : "بانتظار <b>" + esc(actorP.name) + "</b>" +
            (pend && pend.type === "auction" ? " في المزاد" : pend && pend.type === "trade" ? " يرد على العرض" : "")) + "</div>";
    else if (mine && role !== "phone")
      head = '<div class="pass-banner">دورك يا ' + esc(actorP.name) + (role === "local" ? " — الجهاز عندك" : "") + "</div>";
    if (!mine || presenting) {
      var cancel = "";
      if (!presenting && pend && pend.type === "trade" && myId() === pend.from)
        cancel = '<div class="decision trade-wait"><h2>عرضك بانتظار ' + esc(playerById(pend.to).name) + "</h2>" +
          "<p>تعطي: <b>" + esc(bundleText(pend.give)) + "</b> مقابل <b>" + esc(bundleText(pend.get)) + "</b></p>" +
          tradePreviewHtml(pend) +
          '<p class="note dark">ينتهي العرض تلقائيًا بعد ٩٠ ثانية بلا رد.</p>' +
          '<button type="button" class="btn ghost dark" data-a="act" data-type="tradeCancel">إلغاء العرض</button></div>';
      if (isTV) { pendingManageHtml = mine ? "" : manageHintHtml(); return head + cancel; }
      return head + cancel + (mine ? "" : manageHintHtml());
    }
    var p = actorP, h = head;
    if (pend && pend.type === "buy") {
      var t = D.TILES[pend.tile];
      h += '<div class="decision"><h2>تشتري ' + esc(t.name) + "؟</h2>" +
        "<p>السعر <b>" + money(pend.price) + "</b> · نقدك " + money(p.cash) +
        (t.zone ? " · عندك من " + D.ZONES[t.zone].name + " " + arNum(zoneOwned(p.id, t.zone)) + "/" + arNum(zoneSize(t.zone)) : "") +
        "</p><p>بعد الشراء: نقدك <b>" + money(p.cash - pend.price) + "</b> · سيولتك التقريبية <b>" +
        money(Math.max(0, Math.round(p.liquidity - pend.price + pend.price * 0.5))) + "</b> · إيجارها <b>" +
        money(rentApprox(pend.tile, 0)) + "</b></p>" +
        '<p class="note dark">البديل: الرفض يرسله لمزاد بدونك. تقدر تموّل/ترهن قبل القرار من «إدارة أصولي» تحت.</p>' +
        '<div class="row"><button type="button" class="btn" data-a="act" data-type="buy"' +
        (p.cash < pend.price ? " disabled" : "") + ">اشترِ بـ" + money(pend.price) + "</button>" +
        '<button type="button" class="btn ghost dark" data-a="act" data-type="decline">ارفض ← مزاد</button></div></div>';
    } else if (pend && pend.type === "auction") {
      var at = D.TILES[pend.tile];
      var minBid = pend.high ? pend.bid + 10 : pend.bid;
      h += '<div class="decision auction"><h2>مزاد: ' + esc(at.name) + "</h2>" +
        "<p>أعلى مزايدة <b>" + money(pend.bid) + "</b>" +
        (pend.high ? " من " + esc(playerById(pend.high).name) : " (سعر الافتتاح)") +
        " · نقدك " + money(p.cash) + "</p>" +
        '<p class="note dark">' + pend.participants.map(function (id) {
          return esc(playerById(id).name) + (pend.passed[id] ? " ✕" : pend.high === id ? " (الأعلى)" : "");
        }).join(" · ") + "</p>" +
        '<div class="row">' + [0, 30, 80].map(function (inc) {
          var amt = minBid + inc;
          return '<button type="button" class="btn teal small" data-a="bid" data-amt="' + amt + '"' +
            (amt > p.cash ? " disabled" : "") + ">زايد " + money(amt) + "</button>";
        }).join("") +
        '<button type="button" class="btn ghost dark small" data-a="act" data-type="passAuction">انسحب</button></div>' +
        auctionBarHtml() +
        '<p class="note dark">لا تعادل: كل مزايدة بعد الافتتاح أعلى من الحالية بـ١٠ على الأقل. انسحاب تلقائي بعد ٢٥ ثانية.</p></div>';
    } else if (pend && pend.type === "choice") {
      h += '<div class="decision"><h2>قرارك</h2><p>' + esc(pend.text) + '</p><div class="row">' +
        pend.options.map(function (o, i) {
          return '<button type="button" class="btn' + (i ? " teal" : "") + '" data-a="choice" data-i="' + i + '">' + esc(o.label) + "</button>";
        }).join("") + "</div></div>";
    } else if (pend && pend.type === "trade") {
      var from = playerById(pend.from);
      if (role === "host" && !ui.tradeReveal) {
        /* شاشة عامة: حتى لو الطرف على الشاشة، التفاصيل محجوبة حتى يطلبها */
        h += '<div class="decision"><h2>عرض تبادل لـ' + esc(p.name) + "</h2>" +
          '<p>من ' + esc(from.name) + ' — التفاصيل محجوبة عن الشاشة العامة.</p><div class="row">' +
          '<button type="button" class="btn gold" data-a="trade-reveal">إظهار للطرف فقط</button></div></div>';
      } else {
        h += '<div class="decision"><h2>عرض من ' + esc(from.name) + "</h2><p>يعطيك: <b>" +
          esc(bundleText(pend.give)) + "</b><br>مقابل: <b>" + esc(bundleText(pend.get)) + '</b></p>' +
          tradePreviewHtml(pend) +
          '<p class="note dark">البديل: الرفض يبقي كل شيء كما هو. ينتهي تلقائيًا بعد ٩٠ ثانية.</p><div class="row">' +
          '<button type="button" class="btn" data-a="act" data-type="tradeAccept">اقبل الصفقة</button>' +
          '<button type="button" class="btn ghost dark" data-a="act" data-type="tradeReject">ارفض</button></div></div>';
      }
    } else if (pend && pend.type === "debt") {
      var q = pend.queue[0];
      h += '<div class="decision danger"><h2>تعثّر: تحتاج ' + money(q.amount) + "</h2>" +
        "<p>" + esc(q.reason) + (q.to ? " إلى " + esc(playerById(q.to).name) : "") +
        " · نقدك " + money(p.cash) + " · سيولتك الكاملة " + money(p.liquidity) + "</p>" +
        '<p class="note dark">اجمع السيولة من «إدارة أصولي» (بيع تطوير/رهن/تمويل) ثم ادفع' +
        (p.liquidity >= q.amount ? " — سيولتك تغطي الدين فإعادة الهيكلة غير متاحة." :
          "، أو أعد الهيكلة: تسلّم أصولك وتبدأ " +
          ((p.rescueNext || 0) > 0 ? "بـ" + money(p.rescueNext) : "بلا سيولة إنقاذ (استنفدت الحزم)") +
          " — ما تطلع من اللعبة.") + "</p>" +
        '<div class="row"><button type="button" class="btn" data-a="act" data-type="payDebt"' +
        (p.cash < q.amount ? " disabled" : "") + ">ادفع " + money(q.amount) + "</button>" +
        '<button type="button" class="btn danger" data-a="act" data-type="restructure"' +
        (p.liquidity >= q.amount ? " disabled" : "") + ">إعادة هيكلة</button></div></div>";
    } else if (!pend && V.stage === "awaitRoll") {
      h += '<div class="decision"><button type="button" class="btn big-roll" data-a="act" data-type="roll">ارمِ النرد</button>' +
        '<div class="row decision-sub"><button type="button" class="btn teal small" data-a="open-exchange">⇄ تبادل أراضٍ</button></div>' +
        '<p class="note dark">الزوجي يعطيك رمية إضافية. طوّر أو بادل قبل الرمي إن أردت.</p></div>';
    } else if (!pend && V.stage === "awaitEnd") {
      h += '<div class="decision"><button type="button" class="btn big-roll teal" data-a="act" data-type="endTurn">إنهاء الدور ←</button>' +
        '<div class="row decision-sub"><button type="button" class="btn teal small" data-a="open-exchange">⇄ تبادل أراضٍ</button></div>' +
        '<p class="note dark">قبل ما تنهي: طوّر، فك رهن، سدّد تمويل، أو بادل أرضًا.</p></div>';
    }
    if (isTV) { pendingManageHtml = manageHtml(p); return h; }
    return h + manageHtml(p);
  }
  /* قيمة الأصل كما يحسبها المحرك (assetValue): مرهون نصف السعر، ومطوّر
     سعر + مبانٍ بخصم تصفية — فرق التبادل بها لا بالسعر الاسمي (09) */
  function assetValueUi(i) {
    var t = D.TILES[i], pr = V.props[i];
    if (pr.mortgaged) return Math.round(t.price * 0.5);
    var bv = 0; for (var l = 1; l <= (pr.level || 0); l++) bv += t.price * D.LEVELS[l].costRate;
    return t.price + Math.round(Math.round(bv) * 0.9);
  }
  function tileTag(i) {
    var pr = V.props[i];
    return (pr.level ? " (" + D.LEVELS[pr.level].name + ")" : "") +
      (pr.mortgaged ? " (مرهونة — لا إيجار، فك رهنها " + money(Math.round(D.TILES[i].price * 0.56 / 5) * 5) + ")" : "");
  }
  function bundleText(b) {
    var parts = b.tiles.map(function (i) { return D.TILES[i].name + tileTag(i); });
    if (b.cash) parts.push(money(b.cash) + " نقدًا");
    return parts.join(" + ") || "لا شيء";
  }
  /* استهلاك tradePreview من المحرك قبل القبول: نقد/ثروة/سيولة/أصول وحصة
     جهة قبل←بعد للطرفين، وقيمتا الطرفين بقيمة الأصل (09) */
  function tradePreviewHtml(pend) {
    var pv = pend && pend.preview; if (!pv || !pv.from || !pv.to) return "";
    function side(s) {
      var zones = Object.keys(s.zoneShareBefore || {}).filter(function (z) {
        return s.zoneShareAfter && s.zoneShareAfter[z] !== s.zoneShareBefore[z];
      }).map(function (z) {
        var size = zoneSize(z);
        return "حصة " + D.ZONES[z].name + " " + arNum(Math.round(s.zoneShareBefore[z] * size)) + "/" + arNum(size) +
          " ← " + arNum(Math.round(s.zoneShareAfter[z] * size)) + "/" + arNum(size);
      });
      return "<b>" + esc(s.name) + "</b>: نقد " + money(s.before.cash) + " ← " + money(s.after.cash) +
        " · ثروة " + money(s.before.netWorth) + " ← " + money(s.after.netWorth) +
        " · سيولة " + money(s.before.liquidity) + " ← " + money(s.after.liquidity) +
        " · أصول " + arNum(s.before.assets) + " ← " + arNum(s.after.assets) +
        (zones.length ? " · " + zones.join("، ") : "");
    }
    return '<p class="note dark">أثر الصفقة قبل القبول — قيمة ما يعطيه ' + esc(pv.from.name) + " " +
      money(pv.giveValue) + " مقابل " + money(pv.getValue) + " (بقيمة الأصل: المستوى والرهن محسوبان).<br>" +
      side(pv.to) + "<br>" + side(pv.from) + "</p>";
  }
  function manageHintHtml() {
    var id = myId();
    if (!id) return "";
    return manageHtml(playerById(id), true);
  }
  /* إدارة الأصول: تطوير/بيع/رهن/تمويل/تفاوض — تظهر لصاحب القرار أو لاعب الجوال */
  function manageHtml(p, hintOnly) {
    if (!p) return "";
    var pend = V.pending;
    var restricted = pend && (pend.type === "debt" || pend.type === "buy");
    var canAct = !presenting && (decisionActor() === p.id || (!pend && V.currentId === p.id));
    var assets = ownedBy(p.id);
    var h = '<div class="card manage"><h2>إدارة أصولي — ' + esc(p.name) + "</h2>" +
      '<div class="fin-grid">' +
      finBox("النقد", money(p.cash)) + finBox("الثروة", money(p.netWorth)) +
      finBox("السيولة", money(p.liquidity)) +
      finBox("عوائد/لفة", money(p.yieldPerLap - p.upkeepPerLap)) +
      (p.loan ? finBox("تمويل قائم", money(p.loan.balance)) : finBox("حد التمويل", money(p.loanLimit))) +
      (p.discount ? finBox("خصم تطوير", arNum(Math.round(p.discount * 100)) + "٪") : "") +
      "</div>";
    if (!assets.length) h += '<p class="note dark">ما عندك أصول بعد — اقف عند حي واشتره أو ادخل مزادًا.</p>';
    h += assets.map(function (t) {
      var pr = V.props[t.i];
      var btns = "";
      if (canAct && !restricted && t.type === "street" && !pr.mortgaged && pr.level < 4 && !p.freezeBuild) {
        var cost = buildCostUi(p, t.i);
        btns += '<button type="button" class="mini-btn" data-a="tile-act" data-type="build" data-tile="' + t.i + '"' +
          (p.cash < cost ? " disabled" : "") + ">طوّر إلى " + D.LEVELS[pr.level + 1].name + " (" + money(cost) + ")</button>";
      }
      if (canAct && pr.level)
        btns += '<button type="button" class="mini-btn" data-a="tile-act" data-type="sellBuilding" data-tile="' + t.i + '">بع مستوى تطوير</button>';
      if (canAct && !pr.mortgaged && !pr.level)
        btns += '<button type="button" class="mini-btn" data-a="tile-act" data-type="mortgage" data-tile="' + t.i + '">ارهن (+' +
          money(Math.round(t.price * 0.5)) + ")</button>";
      if (canAct && !restricted && pr.mortgaged)
        btns += '<button type="button" class="mini-btn" data-a="tile-act" data-type="unmortgage" data-tile="' + t.i + '">فك الرهن (' +
          money(Math.round(t.price * 0.56 / 5) * 5) + ")</button>";
      return '<div class="asset-row"><span class="asset-dot" style="background:' +
        (t.zone ? D.ZONES[t.zone].color : "#177e89") + '"></span><span class="grow"><b>' + esc(t.name) + "</b> <small>" +
        (t.type === "street" ? D.LEVELS[pr.level].name + " · " : "محطة · ") +
        (pr.mortgaged ? "مرهون" : "إيجار " + money(V.rents[t.i])) + "</small></span>" + btns + "</div>";
    }).join("");
    if (canAct && p.loanLimit >= 50)
      h += '<div class="row" style="margin-top:8px"><button type="button" class="btn gold small" data-a="loan">تمويل حتى ' +
        money(p.loanLimit) + " (٦٪/جولة)</button></div>";
    if (canAct && !restricted && p.loan)
      h += '<div class="row" style="margin-top:8px"><button type="button" class="btn teal small" data-a="repay"' +
        (p.cash <= 0 ? " disabled" : "") + ">سدّد التمويل (" + money(Math.min(p.cash, p.loan.balance)) + ")</button></div>";
    if (canAct && !pend) h += tradeBuilderHtml(p);
    if (hintOnly && !canAct) h += '<p class="note dark">إدارتك تفتح في دورك أو عند قرار يخصك.</p>';
    if (p.alive && controllable(p.id) && !(pend && pend.type === "auction"))
      h += '<div class="resign-row">' + (ui.resignArm
        ? '<span>انسحاب نهائي: أصولك ترجع للسوق بلا سيولة إنقاذ. متأكد؟</span>' +
          '<button type="button" class="mini-btn danger" data-a="resign-confirm">نعم، انسحب نهائيًا</button>' +
          '<button type="button" class="mini-btn" data-a="resign-cancel">تراجع</button>'
        : '<button type="button" class="mini-btn danger" data-a="resign-arm">انسحاب من المباراة</button>') + "</div>";
    return h + "</div>";
  }
  function finBox(label, val) {
    return '<div class="fin-box"><small>' + label + "</small><b>" + val + "</b></div>";
  }
  function buildCostUi(p, i) {
    var t = D.TILES[i], pr = V.props[i];
    var c = t.price * D.LEVELS[pr.level + 1].costRate;
    if (t.zone && zoneOwned(p.id, t.zone) >= zoneSize(t.zone)) c *= 0.85;
    if (p.discount) c *= (1 - p.discount);
    return Math.round(c / 5) * 5;
  }
  function captureTradeDraft() {
    var box = $(".trade-box");
    if (!box) return;
    var toEl = $("#tradeTo");
    ui.tradeDraft = { pid: box.getAttribute("data-pid"), to: toEl ? toEl.value : ui.tradeTo,
      open: box.open, give: collectTrade().give, get: collectTrade().get };
  }
  /* تبادل مركزي سريع: أرضي مقابل أرضه + فرق نقد اختياري، بلا جداول */
  function quickSwapHtml(p) {
    var mine = ownedBy(p.id);
    var theirs = ownableTiles().filter(function (t) {
      var o = V.props[t.i].owner; return o && o !== p.id && playerById(o).alive;
    });
    if (!mine.length || !theirs.length)
      return '<p class="note dark">التبادل يحتاج أرضًا عندك وأرضًا عند غيرك.</p>';
    if (ui.swapMine == null || !mine.some(function (t) { return t.i === ui.swapMine; })) ui.swapMine = mine[0].i;
    if (ui.swapTheirs == null || !theirs.some(function (t) { return t.i === ui.swapTheirs; })) ui.swapTheirs = theirs[0].i;
    var a = D.TILES[ui.swapMine], b = D.TILES[ui.swapTheirs], ownerB = playerById(V.props[b.i].owner);
    function opts(list, cur, withOwner) {
      return list.map(function (t) {
        var o = withOwner ? playerById(V.props[t.i].owner) : null;
        return '<option value="' + t.i + '"' + (t.i === cur ? " selected" : "") + ">" + esc(t.name) + esc(tileTag(t.i)) +
          (o ? " — " + esc(o.name) : "") + " (قيمة أصل " + fmt(assetValueUi(t.i)) + ")</option>";
      }).join("");
    }
    /* الفرق بقيمة الأصل (مستوى/رهن) شاملًا النقد: ما آخذه − ما أعطيه */
    var diff = (assetValueUi(b.i) + Math.max(0, -ui.swapCash)) - (assetValueUi(a.i) + Math.max(0, ui.swapCash));
    return '<div class="quick-swap"><label class="f" for="swapMine">أعطي أرضي</label>' +
      '<select id="swapMine">' + opts(mine, ui.swapMine, false) + "</select>" +
      '<div class="swap-vs" aria-hidden="true">⇄</div>' +
      '<label class="f" for="swapTheirs">آخذ أرض</label>' +
      '<select id="swapTheirs">' + opts(theirs, ui.swapTheirs, true) + "</select>" +
      '<label class="f">فرق نقد مني (ألف، سالب = آخذ)</label>' +
      '<div class="row cash-stepper"><button type="button" class="mini-btn" data-a="swap-cash" data-v="-10" aria-label="إنقاص الفرق">−١٠</button>' +
      '<b class="swap-cash-val">' + arNum(ui.swapCash) + "</b>" +
      '<button type="button" class="mini-btn" data-a="swap-cash" data-v="10" aria-label="زيادة الفرق">+١٠</button></div>' +
      '<p class="swap-diff">قيمة ما آخذه مقابل ما أعطيه (بقيمة الأصل: المستوى والرهن محسوبان): ' +
      (diff === 0 ? "متساوية" : diff > 0 ? "أعلى بـ" + money(diff) + " لصالحي" : "أقل بـ" + money(-diff)) +
      " · العرض يروح لـ" + esc(ownerB.name) + " وحده، وبقية المجلس يرون «عرض تبادل» فقط.</p>" +
      '<button type="button" class="btn" data-a="swap-send">أرسل عرض التبادل</button></div>';
  }
  function tradeBuilderHtml(p) {
    var others = V.players.filter(function (q) { return q.alive && q.id !== p.id; });
    if (!others.length) return "";
    var draft = ui.tradeDraft && ui.tradeDraft.pid === p.id ? ui.tradeDraft : null;
    var wantTo = draft ? draft.to : ui.tradeTo;
    var toId = wantTo && others.some(function (q) { return q.id === wantTo; }) ? wantTo : others[0].id;
    if (draft && draft.to !== toId) draft = null;
    var to = playerById(toId);
    function checks(list, name, picked) {
      if (!list.length) return '<span class="note dark">لا أصول</span>';
      return list.map(function (t) {
        return '<label class="check"><input type="checkbox" name="' + name + '" value="' + t.i + '"' +
          (picked && picked.indexOf(t.i) >= 0 ? " checked" : "") + "> " +
          esc(t.name) + esc(tileTag(t.i)) + " (قيمة أصل " + fmt(assetValueUi(t.i)) + ")</label>";
      }).join("");
    }
    return '<details class="trade-box" id="exchangeBox" data-pid="' + p.id + '"' + (draft && draft.open ? " open" : "") +
      '><summary>⇄ تبادل أراضٍ</summary>' + quickSwapHtml(p) +
      '<details class="trade-adv"><summary>صفقة موسّعة (أراضٍ متعددة ونقد)</summary>' +
      '<label class="f" for="tradeTo">مع</label><select id="tradeTo">' +
      others.map(function (q) { return '<option value="' + q.id + '"' + (q.id === toId ? " selected" : "") + ">" + esc(q.name) + "</option>"; }).join("") +
      "</select>" +
      '<div class="trade-cols"><div><h4>أعطي</h4>' + checks(ownedBy(p.id), "giveTile", draft && draft.give.tiles) +
      '<label class="f">نقد (ألف)</label><input type="number" id="giveCash" min="0" value="' +
      (draft ? draft.give.cash : 0) + '"></div>' +
      "<div><h4>آخذ من " + esc(to.name) + "</h4>" + checks(ownedBy(to.id), "getTile", draft && draft.get.tiles) +
      '<label class="f">نقد (ألف)</label><input type="number" id="getCash" min="0" value="' +
      (draft ? draft.get.cash : 0) + '"></div></div>' +
      '<button type="button" class="btn small" data-a="trade-send" data-to="' + toId + '">أرسل العرض</button></details></details>';
  }

  /* ---------- اللاعبون والمحفظة وكشف الحساب والسجل ---------- */
  function playersHtml(compact) {
    var sorted = V.players.slice().sort(function (a, b) { return b.netWorth - a.netWorth; });
    var lead = Math.max.apply(null, V.players.map(function (p) { return p.netWorth; }).concat([1]));
    return '<div class="card' + (compact ? " compact" : "") + '"><h2>الترتيب بالثروة</h2>' + sorted.map(function (p, rank) {
      var seat = seats[seatIdxOf(p.id)];
      var absent = role === "host" && seat && seat.kind === "phone" && !seat.present;
      return '<button type="button" class="player-row' + (p.id === V.currentId ? " cur" : "") +
        (!p.alive ? " out" : "") + '" data-a="sel-player" data-id="' + p.id + '">' +
        '<span class="rank">' + arNum(rank + 1) + '</span><span class="tok">' + tokenSvg(p.token, colorOf(p.id)) + "</span>" +
        '<span class="grow"><b>' + esc(p.name) + (p.kind === "ai" ? " (كمبيوتر)" : "") +
        (absent ? " (غير متصل)" : "") + "</b>" +
        '<small>نقد ' + money(p.cash) + " · سيولة " + money(p.liquidity) + " · أصول " + arNum(ownedBy(p.id).length) +
        (p.loan ? " · تمويل " + money(p.loan.balance) : "") +
        (p.restructures ? " · إعادة هيكلة ×" + arNum(p.restructures) : "") + "</small>" +
        '<span class="wealth-bar"><span style="width:' + Math.max(3, Math.round(p.netWorth / lead * 100)) +
        "%;background:" + colorOf(p.id) + '"></span></span></span>' +
        '<span class="wealth">' + money(p.netWorth) + "</span></button>" +
        (role === "host" && absent && p.kind === "human"
          ? '<button type="button" class="mini-btn" data-a="convert-ai" data-id="' + p.id + '">يلعب عنه الكمبيوتر حتى يرجع</button>' : "") +
        (role === "host" && seat && seat.kind === "phone" && p.kind === "ai"
          ? '<button type="button" class="mini-btn" data-a="convert-human" data-id="' + p.id + '">رجّع التحكم لجواله</button>' : "");
    }).join("") + "</div>";
  }
  function portfolioHtml(p) {
    if (!p) return "";
    var assets = ownedBy(p.id);
    var zones = Object.keys(D.ZONES).map(function (z) {
      var c = zoneOwned(p.id, z);
      return c ? '<span class="zone-chip" style="background:' + D.ZONES[z].soft + ";border-color:" + D.ZONES[z].color +
        '">' + D.ZONES[z].name + " " + arNum(c) + "/" + arNum(zoneSize(z)) + "</span>" : "";
    }).join("");
    return '<div class="card"><h2>محفظة ' + esc(p.name) + "</h2>" +
      '<div class="fin-grid">' + finBox("الثروة", money(p.netWorth)) + finBox("النقد", money(p.cash)) +
      finBox("السيولة", money(p.liquidity)) + finBox("عوائد/لفة", money(p.yieldPerLap)) +
      finBox("صيانة/لفة", money(p.upkeepPerLap)) +
      finBox("إيجار قبضه", money(p.stats.rentEarned)) + "</div>" +
      (zones ? '<div class="row">' + zones + "</div>" : "") +
      (assets.length ? assets.map(function (t) {
        var pr = V.props[t.i];
        return '<div class="asset-row"><span class="asset-dot" style="background:' +
          (t.zone ? D.ZONES[t.zone].color : "#177e89") + '"></span><span class="grow"><b>' + esc(t.name) +
          "</b> <small>" + (t.type === "street" ? D.LEVELS[pr.level].name : "محطة مترو") +
          (pr.mortgaged ? " · مرهون" : " · إيجار " + money(V.rents[t.i])) + "</small></span>" +
          "<span>" + money(t.price) + "</span></div>";
      }).join("") : '<p class="note dark">لا أصول بعد.</p>') + "</div>";
  }
  function statementHtml(p) {
    if (!p) return "";
    var entries = p.ledger.slice().reverse();
    var tin = 0, tout = 0;
    /* قيد «مجموع مرحّل» ضغطٌ لقيود محذوفة لا حركة جديدة: لا يدخل المجاميع */
    p.ledger.forEach(function (e) { if (e.type === "carry") return; if (e.amount > 0) tin += e.amount; else tout -= e.amount; });
    return '<div class="card"><h2>كشف حساب ' + esc(p.name) + "</h2>" +
      '<div class="fin-grid">' + finBox("الرصيد", money(p.cash)) + finBox("مجموع الداخل", money(tin)) +
      finBox("مجموع الخارج", money(tout)) + finBox("الثروة", money(p.netWorth)) + "</div>" +
      '<div class="ledger">' + entries.map(function (e) {
        return '<div class="ledger-row"><span class="grow"><b>' + esc(e.note || e.type) + "</b> <small>جولة " +
          arNum(e.round) + '</small></span><span class="' + (e.amount >= 0 ? "pos" : "neg") + '">' +
          (e.amount >= 0 ? "+" : "−") + fmt(Math.abs(e.amount)) + '</span><span class="bal">' + fmt(e.balance) + "</span></div>";
      }).join("") + "</div></div>";
  }
  function logHtml() {
    return '<div class="card"><h2>سجل المجلس</h2><div class="log">' +
      V.log.slice().reverse().slice(0, 80).map(function (e) {
        var msg = e.type === "tradeOffer" && !tradeVisible(e) ? tradeOfferText(e) : e.msg;
        return '<div class="log-row"><small>ج' + arNum(e.round || 1) + "</small> " + esc(msg) + "</div>";
      }).join("") + "</div></div>";
  }
  function winnerLine() {
    var st = V.standings || [];
    if (V.tied) return "🤝 تعادل! " + st.filter(function (s) {
      return (V.winners || []).indexOf(s.id) >= 0; }).map(function (s) { return s.name; }).join(" و");
    var w = st[0];
    return w ? "🏆 فاز " + w.name + " بثروة " + money(w.netWorth) : "انتهت المباراة";
  }
  function gameOverHtml() {
    var st = V.standings || [];
    return '<div class="decision gameover"><h2>' + esc(winnerLine()) +
      (V.tied ? "" : " — انتهت المباراة") + '</h2><p>' + esc(V.endReason || "") + "</p>" +
      st.map(function (s, i) {
        var p = playerById(s.id);
        return '<div class="asset-row"><span class="rank">' + arNum(i + 1) + '</span><span class="tok">' +
          (p ? tokenSvg(p.token, colorOf(s.id)) : "") + '</span><span class="grow"><b>' + esc(s.name) +
          "</b> <small>نقد " + money(s.cash) + " · أصول " + arNum(s.assets) + "</small></span><b>" +
          money(s.netWorth) + "</b></div>";
      }).join("") +
      '<div class="row" style="margin-top:12px">' +
      (role === "phone"
        ? '<p class="note dark">المضيف يقدر يبدأ مباراة ثانية بنفس اللاعبين من الشاشة.</p>'
        : '<button type="button" class="btn" data-a="replay-same">مباراة ثانية بنفس اللاعبين</button>') +
      '<button type="button" class="btn ghost dark" data-a="go-home">تغيير اللاعبين/النمط</button></div></div>';
  }
  function renderGame() {
    if (!V) { renderHome(); return; }
    captureTradeDraft();
    document.body.classList.add("in-game");
    var ae = document.activeElement, fkey = null;
    if (ae && ae.getAttribute && ae.getAttribute("data-a"))
      fkey = ["data-a", "data-type", "data-v", "data-i", "data-id", "data-amt"]
        .map(function (k) { return ae.getAttribute(k) || ""; }).join("|");
    var mode = D.MODES[V.settings.mode];
    var sel = playerById(ui.selPlayer) || playerById(myId()) || playerById(V.currentId);
    var tabs = [["players", "الترتيب"], ["portfolio", "المحفظة"], ["statement", "كشف الحساب"], ["log", "السجل"]];
    var tabHtml = '<div class="tabs" role="tablist">' + tabs.map(function (t) {
        return '<button type="button" role="tab" class="chip-btn" data-a="tab" data-v="' + t[0] +
          '" aria-selected="' + (ui.tab === t[0]) + '">' + t[1] + "</button>";
      }).join("") + "</div>" +
      (ui.tab === "players" ? playersHtml() :
       ui.tab === "portfolio" ? portfolioHtml(sel) :
       ui.tab === "statement" ? statementHtml(sel) : logHtml());
    /* TV: الدور/العقار/النرد/المزاد/الترتيب في شاشة واحدة بلا تمرير صفحة —
       القرار والترتيب ثابتان، والإدارة/التبويبات تمر داخل عمودها فقط. */
    var actionPart = actionHtml();
    var side = isTV
      ? '<div class="side tv-side">' + actionPart +
        '<div class="tv-standings">' + playersHtml(true) + "</div>" +
        '<div class="side-scroll">' + pendingManageHtml + tabHtml + "</div></div>"
      : '<div class="side">' + actionHtml() + tabHtml + "</div>";
    app.innerHTML =
      '<div class="game-head"><h1>عقارات الرياض</h1>' +
      '<span class="head-pill">' + mode.name + " · الجولة " + arNum(V.settings.rounds ? Math.min(V.round, V.settings.rounds) : V.round) +
      (V.settings.rounds ? "/" + arNum(V.settings.rounds) : "") + "</span>" +
      '<span class="head-pill market">' + V.marketInfo.icon + " " + V.marketInfo.name +
      " ← " + V.marketNextInfo.icon + " " + V.marketNextInfo.name + "</span>" +
      '<span class="head-pill" id="clock">' + clockText() + "</span>" +
      (role === "host" ? '<span class="head-pill">غرفة ' + esc(roomCode) + "</span>" : "") +
      (role === "phone" && seats[mySeat] ? '<span class="head-pill">أنت: ' + esc(seats[mySeat].name) + "</span>" : "") +
      '<button type="button" class="chip-btn" data-a="go-home" data-remote-back>خروج</button></div>' +
      '<div class="game-grid"><div class="board-col">' + boardHtml() + "</div>" +
      side + "</div>" + presentCardHtml() + cardHtml();
    if (fkey && ui.cardTile == null) {
      var cand = app.querySelectorAll("[data-a]");
      for (var ci = 0; ci < cand.length; ci++) {
        var ck = ["data-a", "data-type", "data-v", "data-i", "data-id", "data-amt"]
          .map(function (k) { return cand[ci].getAttribute(k) || ""; }).join("|");
        if (ck === fkey) { try { cand[ci].focus({ preventScroll: true }); } catch (e) {} break; }
      }
    }
    markNoZoom();
    afterBoardRender();
    /* نهاية المباراة: بطاقة الفائز/الترتيب لأول الشاشة مرة واحدة (جوال؛
       TV شاشة واحدة أصلًا) بدل بقائها تحت الطيّة (09 ٤) */
    if (V.phase === "gameover" && !isTV && !gameOverScrolled) {
      gameOverScrolled = true;
      var go = app.querySelector(".decision.gameover");
      if (go) requestAnimationFrame(function () {
        go.scrollIntoView({ block: "start", behavior: "smooth" }); });
    } else if (V.phase !== "gameover") gameOverScrolled = false;
  }
  var gameOverScrolled = false;
  /* حاويات تمريرنا (لوحة مكبرة/قرار/بطاقة) لا يصغّرها ولا يصفّحها majlis.js */
  function markNoZoom() {
    document.querySelectorAll(".board-viewport,.decision,.side-scroll,.big-card,.tile-list,.ledger,.log")
      .forEach(function (el) { el.setAttribute("data-mj-nozoom", ""); });
  }
  var lastFocusTile = null;
  function afterBoardRender() {
    var boardEl = $(".board3d");
    if (boardEl && pendingBoardTransform !== null) {
      var targetT = pendingBoardTransform;
      requestAnimationFrame(function () {
        boardEl.style.transform = targetT || "none";
        lastBoardTransform = targetT;
      });
    }
    var tilt = $("#tilt");
    if (tilt) tilt.addEventListener("input", function () {
      ui.tilt = parseInt(tilt.value, 10);
      var b = $(".board3d");
      if (b) { b.style.transform = boardTransform(); lastBoardTransform = b.style.transform; }
    });
    /* لوحة مكبرة: وسّط خانة صاحب الدور/الهبوط عند تغيّرها فقط، لا عند كل رسم */
    var vp = $("#boardViewport");
    if (vp && ui.zoom > 1.01 && V) {
      var curP = playerById(V.currentId);
      var focus = landTile != null ? landTile
        : curP ? (dispPos[curP.id] != null ? dispPos[curP.id] : curP.pos) : null;
      if (focus != null && focus !== lastFocusTile) {
        lastFocusTile = focus;
        requestAnimationFrame(function () { centerViewportOn(focus); });
      }
    }
    if (vp) attachPinch(vp);
  }
  function centerViewportOn(tileIdx) {
    var vp = $("#boardViewport");
    var el = vp && vp.querySelector('[data-a="tile"][data-i="' + tileIdx + '"]');
    if (!vp || !el) return;
    var vr = vp.getBoundingClientRect(), er = el.getBoundingClientRect();
    vp.scrollLeft += (er.left + er.width / 2) - (vr.left + vr.width / 2);
    vp.scrollTop += (er.top + er.height / 2) - (vr.top + vr.height / 2);
    /* لا يخرج وسط اللوحة (القرار) عن المنفذ افتراضيًا: التتبع يقترب من
       الخانة بقدر ما يسمح بقاء الوسط كاملًا داخل العرض (09 ٢) */
    var bc = vp.querySelector(".board-center");
    if (bc) {
      vr = vp.getBoundingClientRect();
      var cr = bc.getBoundingClientRect();
      if (cr.width <= vr.width) {
        if (cr.left < vr.left) vp.scrollLeft += cr.left - vr.left;
        else if (cr.right > vr.right) vp.scrollLeft += cr.right - vr.right;
      }
      cr = bc.getBoundingClientRect();
      if (cr.height <= vr.height) {
        if (cr.top < vr.top) vp.scrollTop += cr.top - vr.top;
        else if (cr.bottom > vr.bottom) vp.scrollTop += cr.bottom - vr.bottom;
      }
    }
  }
  /* قرص بإصبعين للتكبير (مستويات ثابتة) + نقر مزدوج على خانة */
  function attachPinch(vp) {
    if (vp.__pinch) return; vp.__pinch = true;
    var pts = {}, startDist = 0, startZoom = ui.zoom;
    vp.addEventListener("pointerdown", function (e) { pts[e.pointerId] = e; });
    vp.addEventListener("pointerup", function (e) { delete pts[e.pointerId]; startDist = 0; });
    vp.addEventListener("pointercancel", function (e) { delete pts[e.pointerId]; startDist = 0; });
    vp.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = e;
      var list = Object.keys(pts).map(function (k) { return pts[k]; });
      if (list.length !== 2) return;
      var d = Math.hypot(list[0].clientX - list[1].clientX, list[0].clientY - list[1].clientY);
      if (!startDist) { startDist = d; startZoom = ui.zoom; return; }
      var z = Math.max(1, Math.min(2.4, startZoom * d / startDist));
      if (Math.abs(z - ui.zoom) > 0.12) setZoom(z);
    });
    vp.addEventListener("dblclick", function (e) {
      var t = e.target.closest && e.target.closest('[data-a="tile"]');
      if (t) { setZoom(ui.zoom > 1.2 ? 1 : 1.8); lastFocusTile = null;
        setTimeout(function () { centerViewportOn(parseInt(t.getAttribute("data-i"), 10)); }, 60); }
    });
  }
  function setZoom(z) {
    ui.zoom = Math.max(1, Math.min(2.4, Math.round(z * 20) / 20));
    ui.zoomTouched = true; lastFocusTile = null;
    render();
  }
  /* ---------- أحداث النقر ---------- */
  function collectTrade() {
    function tiles(name) {
      return Array.prototype.map.call(document.querySelectorAll('input[name="' + name + '"]:checked'),
        function (el) { return parseInt(el.value, 10); });
    }
    return {
      give: { cash: Math.max(0, parseInt(($("#giveCash") || {}).value, 10) || 0), tiles: tiles("giveTile") },
      get: { cash: Math.max(0, parseInt(($("#getCash") || {}).value, 10) || 0), tiles: tiles("getTile") }
    };
  }
  /* درع نقر مزدوج عابر للشاشات (درس Couples): النقرة الثانية من مزدوجة على
     «اشترِ/إنهاء الدور» تقع على زر القرار الجديد بنفس الموضع (إنهاء/رمي
     اللاعب التالي) فتُنفّذ قرارًا لم يقصده أحد. detail>1 مرفوض للأفعال
     الحاسمة، وأي فعل حاسم ثانٍ خلال ٣٥٠ms من سابقه مرفوض (ريموت/Enter
     detail=0 أيضًا) — المزايدة المتعمدة أبطأ من ذلك بطبيعتها. */
  var lastDecisiveAt = 0;
  var DECISIVE = ["act", "bid", "choice", "replay-same", "start-local", "start-host", "tile-act", "loan", "repay", "trade-send", "swap-send", "swap-propose", "swap-respond", "draft-pick", "draft-start", "resign-confirm"];
  app.addEventListener("click", function (ev) {
    var el = ev.target.closest("[data-a]");
    if (!el || el.disabled) return;
    var a = el.getAttribute("data-a");
    if (DECISIVE.indexOf(a) >= 0) {
      if (ev.detail > 1) return;
      var nowMs = Date.now();
      if (nowMs - lastDecisiveAt < 350) return;
      lastDecisiveAt = nowMs;
    }
    if (a === "present-skip") { if (presentSkip) presentSkip(); return; }
    /* قفل إدخال أثناء النرد/المشي/البطاقة: تصفّح فقط، لا أفعال ولا خروج */
    if (presenting && screen === "game" &&
        ["tile", "tab", "view", "follow", "sel-player", "board-mode", "zoom", "zoom-fit",
         "card-close", "card-close-bg", "card-nav"].indexOf(a) < 0) return;
    if (a === "go-home") { leaveToHome(); }
    else if (a === "replay-same") {
      if (!V || V.phase !== "gameover" || role === "phone") return;
      if (role === "local") {
        startLocalGame(seats.map(function (s) {
          return { name: s.name, kind: s.kind === "ai" ? "ai" : "human", token: s.token }; }), null);
      } else if (role === "host") {
        S = M.createGame({ seed: seedParam(), now: Date.now(), settings: engineSettings(),
          players: seats.map(function (s) { return { name: s.name, kind: s.kind === "ai" ? "ai" : "human", token: s.token }; }) });
        V = M.pub(S); snd("start"); beginDistribution();
      }
    }
    else if (a === "go-local") { screen = "local"; render(); }
    else if (a === "go-host") { if (!NET || !NET.available) { ui.err = "الغرف غير متاحة في هذا المتصفح"; render(); return; } createRoom(null); }
    else if (a === "go-join") { screen = "join"; ui.err = ""; render(); }
    else if (a === "resume-local") {
      var sl = savedGame("re2_local");
      if (sl) { try { settings = sl.settings || settings;
        startLocalGame(sl.seats.map(function (s) { return { name: s.name, kind: s.kind === "ai" ? "ai" : "human", token: s.token }; }),
          M.deserialize(sl.state));
        if (sl.draft) { draft = sl.draft; V = M.pub(S); screen = "draft"; render(); scheduleDraft(); }
        } catch (e) { toast("تعذر استئناف الحفظ"); } }
    }
    else if (a === "resume-host") { var sh = savedGame("re2_host", true); if (sh) createRoom(sh); }
    else if (a === "set-mode") { if (screen === "local") syncLocalSeats(); /* تغيير النمط لا يمسح أسماء/أنواع المقاعد المعدّلة */
      readSettings(); settings.mode = el.getAttribute("data-v"); render(); }
    else if (a === "set-dist") { if (screen === "local") syncLocalSeats(); readSettings();
      settings.dist = el.getAttribute("data-v"); render(); }
    else if (a === "set-dist-per") { if (screen === "local") syncLocalSeats(); readSettings();
      settings.distPer = parseInt(el.getAttribute("data-v"), 10); render(); }
    else if (a === "host-fill4") {
      readSettings();
      while (seats.length < 4) seats.push({ kind: "ai", name: D.AI_NAMES[seats.length],
        token: freeToken(), present: true });
      render(); persist();
    }
    else if (a === "local-add") {
      syncLocalSeats(); readSettings();
      var taken = localSeats.map(function (s) { return s.token; });
      var free = D.TOKENS.filter(function (t) { return taken.indexOf(t.id) < 0; })[0];
      localSeats.push({ name: "", kind: "ai", token: free ? free.id : "palm" });
      render();
    }
    else if (a === "local-del") { syncLocalSeats(); readSettings(); localSeats.splice(parseInt(el.getAttribute("data-i"), 10), 1); render(); }
    else if (a === "local-token") {
      syncLocalSeats(); readSettings();
      localSeats[parseInt(el.getAttribute("data-i"), 10)].token = el.getAttribute("data-token");
      render();
    }
    else if (a === "start-local") {
      syncLocalSeats(); readSettings();
      var specs = localSeats.map(function (s, i) {
        return { name: s.kind === "ai" ? cleanName(s.name, D.AI_NAMES[i]) : cleanName(s.name, "لاعب " + arNum(i + 1)),
                 kind: s.kind, token: s.token };
      });
      startLocalGame(specs, null);
    }
    else if (a === "host-add-local" || a === "host-add-ai") {
      readSettings();
      if (seats.length < 8) seats.push({ kind: a === "host-add-ai" ? "ai" : "local",
        name: a === "host-add-ai" ? D.AI_NAMES[seats.length] : "لاعب الشاشة " + arNum(seats.length + 1),
        token: freeToken(), present: true });
      render(); persist();
    }
    else if (a === "host-kick") {
      var ki = parseInt(el.getAttribute("data-i"), 10), ks = seats[ki];
      if (!ks) return;
      seats.splice(ki, 1);
      if (ks.kind === "phone" && ks.pid) {
        kickedPids.push(ks.pid);
        hostSend(ks.pid, { t: "kicked" });
        hostBroadcast(); render(); persist(); rotateRoomKey();
      } else { hostBroadcast(); render(); persist(); }
    }
    else if (a === "copy-invite") {
      if (navigator.clipboard && invite) navigator.clipboard.writeText(invite).then(function () { toast("نُسخ رابط الدعوة"); });
    }
    else if (a === "start-host") {
      readSettings();
      if (seats.length < 2) return;
      S = M.createGame({ seed: seedParam(), now: Date.now(), settings: engineSettings(),
        players: seats.map(function (s) { return { name: s.name, kind: s.kind === "ai" ? "ai" : "human", token: s.token }; }) });
      V = M.pub(S); snd("start"); beginDistribution();
    }
    else if (a === "join-token") { joinForm.token = el.getAttribute("data-token"); joinForm.name = ($("#joinName") || {}).value || joinForm.name; render(); }
    else if (a === "join-go") {
      joinForm.name = cleanName(($("#joinName") || {}).value, "لاعب");
      var inv = ($("#joinInvite") || {}).value || "";
      var parsed = NET && NET.parseInvite ? NET.parseInvite(inv) : null;
      if (!parsed || !parsed.code) { ui.err = "الصق رابط الدعوة كاملًا كما وصل من الشاشة (فيه رمز الغرفة ومفتاحها)."; render(); return; }
      ui.err = "";
      joinRoom(parsed.code, parsed.key, parsed.fp);
    }
    else if (a === "phone-token") {
      var me = seats[mySeat];
      if (net) { try { net.send({ t: "lobbySet", name: ($("#phoneName") || {}).value || (me && me.name),
        token: el.getAttribute("data-token") }); } catch (e) {} }
    }
    else if (a === "phone-save") {
      if (net) { try { net.send({ t: "lobbySet", name: cleanName(($("#phoneName") || {}).value, "لاعب"),
        token: seats[mySeat] ? seats[mySeat].token : joinForm.token }); } catch (e) {} }
      toast("حُفظ");
    }
    else if (a === "view") { ui.view = el.getAttribute("data-v"); render(); }
    else if (a === "follow") { ui.follow = !ui.follow; render(); }
    else if (a === "tile") {
      var i = parseInt(el.getAttribute("data-i"), 10);
      if (screen === "draft" && draft && draft.phase === "pick") {
        var picker = V.pending ? seatIdxOf(V.pending.player) : -1;
        if (seatControllable(picker) && V.props[i] && !V.props[i].owner) {
          if (role === "phone") { if (net) net.send({ t: "act", action: { id: uid(), type: "draftPick", tile: i } }); }
          else draftPickBy(picker, i);
          return;
        }
      }
      ui.cardTile = i; ui.cardReturnFocus = el; render();
      var x = $(".card-x"); if (x) try { x.focus({ preventScroll: true }); } catch (e) {}
    }
    else if (a === "card-close" || a === "card-close-bg") {
      if (a === "card-close-bg" && ev.target !== el) return;
      ui.cardTile = null; render();
      if (ui.cardReturnFocus && document.contains(ui.cardReturnFocus))
        try { ui.cardReturnFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    else if (a === "card-nav") {
      ui.cardTile = (ui.cardTile + parseInt(el.getAttribute("data-v"), 10) + 32) % 32; render();
      var nx = document.querySelector('[data-a="card-nav"][data-v="' + el.getAttribute("data-v") + '"]');
      if (nx) try { nx.focus({ preventScroll: true }); } catch (e) {}
    }
    else if (a === "board-mode") { ui.boardMode = el.getAttribute("data-v"); render(); }
    else if (a === "zoom") { setZoom(ui.zoom + parseInt(el.getAttribute("data-v"), 10) * 0.3); }
    else if (a === "zoom-fit") { setZoom(ui.zoom > 1.01 ? 1 : (window.innerWidth <= 980 ? 1.4 : 1.4)); }
    else if (a === "draft-skip-lottery") {
      if (draft && draft.phase === "lottery" && role !== "phone") {
        clearTimeout(draftTimer); draft.revealed = draft.order.length; finishLottery();
      }
    }
    else if (a === "draft-pick") {
      var tileI = parseInt(el.getAttribute("data-i"), 10);
      if (role === "phone") { if (net) net.send({ t: "act", action: { id: uid(), type: "draftPick", tile: tileI } }); }
      else if (draft && V.pending) draftPickBy(seatIdxOf(V.pending.player), tileI);
    }
    else if (a === "swap-from") { ui.draftSel = { from: parseInt(el.getAttribute("data-i"), 10), mine: null, theirs: null }; render(); }
    else if (a === "swap-mine") { if (ui.draftSel) ui.draftSel.mine = parseInt(el.getAttribute("data-i"), 10); render(); }
    else if (a === "swap-theirs") { if (ui.draftSel) ui.draftSel.theirs = parseInt(el.getAttribute("data-i"), 10); render(); }
    else if (a === "swap-propose") {
      var sel2 = ui.draftSel;
      if (sel2 && sel2.mine != null && sel2.theirs != null) {
        if (role === "phone") { if (net) net.send({ t: "swapPropose", mine: sel2.mine, theirs: sel2.theirs }); }
        else swapProposeBy(sel2.from, sel2.mine, sel2.theirs);
      }
    }
    else if (a === "swap-respond") {
      var acc = el.getAttribute("data-v") === "1";
      if (role === "phone") { if (net) net.send({ t: "swapRespond", accept: acc }); }
      else if (draft && draft.swap) swapRespondBy(draft.swap.to, acc);
      ui.tradeReveal = false;
    }
    else if (a === "draft-start") { if (role !== "phone") finishDistribution(); }
    else if (a === "trade-reveal") { ui.tradeReveal = true; render(); }
    else if (a === "open-exchange") {
      var box = $("#exchangeBox");
      if (box) { box.open = true; box.scrollIntoView({ block: "center", behavior: REDUCED ? "auto" : "smooth" });
        var sm = $("#swapMine"); if (sm) try { sm.focus({ preventScroll: true }); } catch (e) {} }
    }
    else if (a === "swap-cash") {
      ui.swapCash = Math.max(-500, Math.min(500, ui.swapCash + parseInt(el.getAttribute("data-v"), 10)));
      render();
      var eb = $("#exchangeBox"); if (eb) eb.open = true;
    }
    else if (a === "swap-send") {
      var sid = myId();
      if (sid && ui.swapMine != null && ui.swapTheirs != null) {
        var ownerId = V.props[ui.swapTheirs].owner;
        var give = { cash: Math.max(0, ui.swapCash), tiles: [ui.swapMine] };
        var get = { cash: Math.max(0, -ui.swapCash), tiles: [ui.swapTheirs] };
        sendAction(sid, { type: "tradeOffer", to: ownerId, give: give, get: get });
      }
    }
    else if (a === "resign-arm") { ui.resignArm = true; render(); }
    else if (a === "resign-cancel") { ui.resignArm = false; render(); }
    else if (a === "resign-confirm") {
      ui.resignArm = false;
      var rid = myId();
      if (rid) sendAction(rid, { type: "resign" });
    }
    else if (a === "tab") { ui.tab = el.getAttribute("data-v"); render(); }
    else if (a === "sel-player") { ui.selPlayer = el.getAttribute("data-id"); ui.tab = "portfolio"; render(); }
    else if (a === "act") { var actor = decisionActor(); if (actor) sendAction(actor, { type: el.getAttribute("data-type") }); }
    else if (a === "bid") { var actor2 = decisionActor(); if (actor2) sendAction(actor2, { type: "bid", amount: parseInt(el.getAttribute("data-amt"), 10) }); }
    else if (a === "choice") { var actor3 = decisionActor(); if (actor3) sendAction(actor3, { type: "choice", index: parseInt(el.getAttribute("data-i"), 10) }); }
    else if (a === "tile-act") {
      var id = myId();
      if (id) sendAction(id, { type: el.getAttribute("data-type"), tile: parseInt(el.getAttribute("data-tile"), 10) });
    }
    else if (a === "loan") {
      var id2 = myId(), p = playerById(id2);
      if (id2 && p) sendAction(id2, { type: "takeLoan", amount: p.loanLimit });
    }
    else if (a === "repay") {
      var id3 = myId(), p2 = playerById(id3);
      if (id3 && p2 && p2.loan) sendAction(id3, { type: "repayLoan", amount: Math.min(p2.cash, p2.loan.balance) });
    }
    else if (a === "trade-send") {
      var id4 = myId(), bundle = collectTrade();
      if (id4) sendAction(id4, { type: "tradeOffer", to: el.getAttribute("data-to"), give: bundle.give, get: bundle.get });
    }
    else if (a === "convert-ai" || a === "convert-human") {
      if (role === "host" && S) {
        var pl = S.players.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0];
        if (pl) { pl.kind = a === "convert-ai" ? "ai" : "human";
          if (pl.kind === "ai" && !pl.profile) pl.profile = "balanced";
          V = M.pub(S); hostBroadcast(); persist(); render(); scheduleAi(); }
      }
    }
  });
  app.addEventListener("change", function (ev) {
    if (ev.target.id === "swapMine" || ev.target.id === "swapTheirs") {
      if (ev.target.id === "swapMine") ui.swapMine = parseInt(ev.target.value, 10);
      else ui.swapTheirs = parseInt(ev.target.value, 10);
      render();
      var eb2 = $("#exchangeBox"); if (eb2) eb2.open = true;
      var back = document.getElementById(ev.target.id);
      if (back) try { back.focus({ preventScroll: true }); } catch (e) {}
    }
    if (ev.target.id === "tradeTo") {
      captureTradeDraft();
      ui.tradeTo = ev.target.value;
      if (ui.tradeDraft) { ui.tradeDraft.to = ui.tradeTo; ui.tradeDraft.get = { cash: 0, tiles: [] }; }
      render();
    }
  });
  function syncLocalSeats() {
    localSeats.forEach(function (s, i) {
      var n = document.querySelector('[data-seat-name="' + i + '"]');
      var k = document.querySelector('[data-seat-kind="' + i + '"]');
      if (n) s.name = n.value;
      if (k) s.kind = k.value;
    });
  }
  document.addEventListener("keydown", function (ev) {
    if (["Tab", "Space", "Enter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(ev.code) >= 0)
      kbMode = true;
    if (ev.code === "Escape" && ui.cardTile != null) { ui.cardTile = null; render(); return; }
    if ((screen === "game" || screen === "draft") && !ev.repeat &&
        !(ev.target && ev.target.matches && ev.target.matches("input,select,textarea")) &&
        (ev.key === "+" || ev.key === "=" || ev.key === "-" || ev.key === "0")) {
      if (ev.key === "0") setZoom(1);
      else setZoom(ui.zoom + (ev.key === "-" ? -0.3 : 0.3));
      return;
    }
    if (screen !== "game" || ev.repeat ||
        (ev.target && ev.target.matches && ev.target.matches("input,select,textarea"))) return;
    if (presenting) {
      if (presentCard && (ev.code === "Space" || ev.code === "Enter")) {
        ev.preventDefault(); if (presentSkip) presentSkip();
      }
      return;
    }
    if (ev.target.closest && ev.target.closest("button,a,input,select,textarea,[tabindex]")) return;
    var actor = decisionActor();
    if (!actor || !controllable(actor) || !V || V.pending) return;
    if (ev.code === "Space" || ev.code === "Enter") {
      ev.preventDefault();
      sendAction(actor, { type: V.stage === "awaitRoll" ? "roll" : "endTurn" });
    }
  });

  /* ---------- إقلاع: دخول مباشر من QR ---------- */
  (function init() {
    var room = params.get("room");
    if (room && NET && NET.available) {
      joinForm.name = cleanName(params.get("name") || "", "لاعب");
      var hashKey = NET.keyFromHash(), storedRk = null;
      try { storedRk = sessionStorage.getItem("mono_roomkey_" + room); } catch (e) {}
      if (!hashKey && !(NET.validKey && NET.validKey(storedRk)) &&
          params.get("local") !== "1") {
        // 21b: رمز بلا مفتاح لا يفتح قناة مكشوفة ولا يصل لمضيف مشفّر
        screen = "join";
        ui.err = "الرمز وحده ما يدخّلك غرفة مشفّرة (غرفة " + room + ") — امسح QR من الشاشة أو الصق رابط الدعوة كاملًا هنا.";
        render();
        return;
      }
      joinRoom(room, hashKey, NET.fpFromHash());
      return;
    }
    render();
  })();
})();
