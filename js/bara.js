/* «برا السالفة» — one of the family doesn't know the topic. Everyone gives clever hints; find the odd one out.
   Works fully offline, one shared screen (pass it around for the secret), saved in localStorage. */
(function () {
  "use strict";
  var U = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var K = { game: "br_game_v1", settings: "br_settings_v1", used: "br_used_v1" };
  var BANK = window.BR_BANK || [], CATS = window.BR_CATS || [];
  function esc(s) { return U.esc(s); } /* ALAAB_UTIL */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function catOf(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return { icon: "❓", name: "" }; }
  function wordOf(id) { for (var i = 0; i < BANK.length; i++) if (BANK[i].id === id) return BANK[i]; return null; }

  /* تخمين الكلمة بعد الانكشاف: ٨ خيارات = الكلمة + ٧ بدائل قريبة دلاليًا من نفس مجموعتها
   * الفرعية دائمًا (لا «بعيدة شوي» ولا من فئة ثانية). المجموعات أدناه تقسيم دلالي يدوي
   * لكل كلمة في البنك مرة واحدة بالضبط (٩–١٧ كلمة/مجموعة حتى يتنوع السحب)، بدل التجميع
   * الأبجدي السابق الذي كان يقرب الحروف لا المعنى. كلمة جديدة من لوحة التحكم لا مجموعة لها:
   * بدائلها من نفس فئتها فقط. ويُمنع اجتماع كلمة وأخرى تحتويها (كرة يد/كرة يد شاطئية)
   * حتى لا يصير التخمين ملتبسًا بين عام وخاص. */
  var NEAR = {
    food: [ /* رز ولحم · شعبي قمح · مقبلات شامية · عربي مطبوخ · سريع عالمي · فطور وخفيف · حلى · مشروبات */
      "b1 b2 b5 b19 b20 b449 b450 b451 b389 b390 b455 b660",
      "b4 b6 b7 b194 b195 b196 b197 b198 b641 b661 b662",
      "b12 b13 b201 b202 b452 b453 b457 b458 b469 b472 b644 b652",
      "b193 b385 b386 b387 b454 b470 b471 b642 b655 b656 b657 b658 b659",
      "b9 b10 b11 b199 b204 b205 b216 b388 b391 b392 b456 b460",
      "b3 b18 b203 b208 b209 b210 b211 b461 b462 b463 b643 b653 b654",
      "b8 b14 b17 b22 b23 b24 b206 b207 b212 b213 b214 b645 b646",
      "b15 b16 b21 b215 b464 b465 b466 b467 b468 b647 b648 b649 b650 b651"],
    animals: [ /* مفترسة · عاشبة كبيرة · صحراوية وجبلية · أليفة ومزرعة · طيور · مائية وزواحف · بحرية صغيرة · صغيرة وحشرات · غابة ورئيسيات */
      "b27 b30 b38 b43 b224 b225 b226 b486 b664 b665 b681",
      "b29 b31 b32 b237 b238 b400 b490 b491 b492 b666 b672 b673 b674 b675",
      "b25 b45 b46 b393 b394 b396 b676 b677 b678",
      "b35 b36 b217 b218 b219 b220 b221 b222 b223 b481 b496",
      "b26 b37 b39 b40 b42 b229 b230 b231 b399 b482 b483 b663",
      "b34 b41 b47 b48 b234 b235 b240 b667 b671 b680",
      "b236 b397 b398 b477 b478 b479 b480 b493 b668 b669 b670",
      "b44 b227 b228 b232 b233 b475 b476 b487 b489 b494 b679",
      "b33 b239 b473 b474 b484 b485 b488 b495"],
    places: [ /* مدن رئيسية · مدن شمال وشرق ووسط · مدن جنوب وغرب · معالم · مرافق يومية · أكل وترفيه حضري · طبيعة وتنزه · نقل */
      "b49 b50 b51 b52 b53 b54 b55 b57 b241 b242 b243 b247",
      "b244 b246 b248 b497 b498 b499 b500 b504 b505 b506 b507",
      "b245 b501 b502 b503 b508 b509 b510 b511 b512",
      "b56 b259 b401 b402 b403 b404 b405 b406 b513 b518 b519 b687 b688 b689 b690",
      "b60 b61 b65 b69 b70 b253 b254 b255 b256 b693 b694 b695 b696 b697",
      "b62 b66 b67 b72 b249 b252 b260 b261 b514 b516 b517 b691 b692",
      "b58 b63 b64 b68 b250 b251 b257 b258 b408 b515 b684 b685 b686",
      "b59 b71 b262 b263 b264 b520 b682 b683"],
    jobs: [ /* طبية · هندسة وعلم · فنون · إعلام وكتابة وتعليم · أمن وقانون وطوارئ · نقل · حرف · ضيافة وبيع ومال · رياضة وطبيعة */
      "b82 b95 b280 b281 b410 b535 b536 b537 b538 b703",
      "b76 b274 b279 b409 b523 b532 b533 b698 b699 b701",
      "b86 b284 b413 b524 b525 b527 b528 b529 b700",
      "b74 b87 b96 b275 b282 b283 b414 b415 b526 b530 b531",
      "b77 b83 b94 b265 b266 b267 b411 b534 b704",
      "b75 b81 b93 b268 b269 b278 b412 b416 b702",
      "b79 b80 b90 b91 b272 b273 b285 b286 b287 b521 b522",
      "b78 b88 b89 b270 b271 b288 b541 b542 b543 b544 b705 b706 b707",
      "b84 b85 b92 b276 b277 b539 b540 b708 b709 b710 b711"],
    home: [ /* أجهزة مطبخ · أدوات مطبخ وتقديم · أثاث · عناية وحمام ونوم · مناخ وتنظيف وغسيل · إلكترونيات · إضاءة وديكور · أبواب وعامة */
      "b97 b289 b290 b291 b292 b548 b549 b550 b722 b723 b727 b728 b729",
      "b107 b108 b119 b120 b310 b311 b312 b566 b567 b568 b730 b732 b733 b734 b735 b736",
      "b99 b101 b110 b114 b295 b419 b420 b421 b712 b716 b718 b719 b720 b721",
      "b100 b102 b297 b298 b299 b300 b301 b561 b562 b563 b564 b565 b715 b717",
      "b98 b105 b109 b293 b545 b546 b547 b551 b714 b724 b725 b726",
      "b106 b117 b118 b306 b308 b552 b553 b554 b555 b556",
      "b113 b115 b303 b304 b417 b418 b422 b423 b557 b713",
      "b103 b104 b111 b112 b116 b302 b309 b424 b558 b559 b560"],
    sport: [ /* كرة جماعية · مضرب ودقة · قتال ولياقة · مائية · سباقات وفروسية · رماية وألعاب قوى · طاولة وذهنية · أطفال وإلكترونية · مغامرة */
      "b121 b133 b139 b313 b316 b425 b432 b581 b582 b583 b584 b585 b746",
      "b128 b136 b314 b315 b317 b325 b429 b569 b570",
      "b131 b132 b137 b318 b319 b320 b426 b591 b592",
      "b122 b134 b324 b427 b590 b739 b740 b747",
      "b123 b129 b135 b138 b321 b428 b580 b741 b745",
      "b130 b144 b326 b430 b577 b578 b579 b742 b743",
      "b124 b125 b126 b141 b142 b327 b328 b329 b330 b336 b571 b572 b737 b738",
      "b127 b331 b332 b333 b334 b335 b573 b574 b575 b576",
      "b140 b322 b323 b431 b586 b587 b588 b589"],
    nature: [ /* فواكه محلية وصيفية · حمضيات واستوائية · مكسرات ومحاصيل · زهور وعطرية · أشجار ونباتات برية · مائية · تضاريس برية · طقس · فلك وسماء */
      "b145 b146 b147 b148 b149 b150 b167 b337 b338 b339 b340 b342 b344 b345 b346 b595 b596",
      "b168 b341 b347 b433 b434 b593 b594 b748 b749 b750 b751",
      "b597 b598 b599 b607 b608 b609 b752 b753",
      "b356 b600 b601 b602 b603 b604 b605 b755 b758 b767 b768",
      "b151 b343 b357 b606 b754 b762 b764 b766",
      "b152 b161 b162 b163 b348 b349 b350 b359 b437 b438 b759",
      "b153 b154 b164 b351 b352 b439 b440 b756 b757",
      "b155 b156 b160 b165 b166 b353 b354 b355 b610 b611",
      "b157 b158 b159 b358 b360 b612 b613 b614 b615 b616"],
    heritage: [ /* رمضان وعيد فطر · حج وأضحى · زواج ومناسبات · وطني ومهرجانات · فنون شعبية · لبس وزينة · ضيافة ومجلس · سلاح ونسيج وحرف · أماكن وحرف تراثية وبحر */
      "b170 b187 b361 b362 b363 b364 b365 b366 b382 b770 b772 b773",
      "b171 b622 b623 b624 b625 b626 b771 b781",
      "b169 b174 b175 b176 b191 b376 b441 b617 b618 b619 b775 b776 b777",
      "b177 b192 b377 b378 b379 b380 b381 b384 b442 b443 b444 b445 b769",
      "b172 b173 b182 b186 b367 b368 b369 b620 b621 b774",
      "b183 b184 b373 b374 b375 b627 b628 b782 b783 b784",
      "b179 b180 b181 b188 b189 b190 b371 b383 b779 b780",
      "b185 b370 b629 b630 b631 b632 b638 b639 b640 b785 b786",
      "b178 b372 b446 b447 b448 b633 b634 b635 b636 b637 b787 b788 b789 b790 b791 b792"]
  };
  function shuf(a) { return U.shuffle(a); }
  function groupOf(w) {
    var gs = NEAR[w.cat] || [];
    for (var i = 0; i < gs.length; i++) if ((" " + gs[i] + " ").indexOf(" " + w.id + " ") >= 0) return gs[i].split(" ");
    return [];
  }
  /* تطبيع كامل لتصادم الخيارات (6.5): كان «ال» فقط، فإبرة/ابرة وشاهي/شاي وفتى/فتي
     تمر خيارين لمعنى واحد. همزة أخيرة تُحذف من الطويل فقط (ماء≠ما) */
  function normW(s) {
    s = String(s || "").replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه")
      .replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/\s+/g, " ").trim();
    var alias = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
      "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ" };
    return s.split(" ").map(function (w) {
      if (w.length >= 4) w = w.replace(/ء/g, "");
      if (alias[w]) return alias[w];
      if (["الله", "الان", "التي", "الذي", "اللذين", "اللاتي", "اللواتي"].indexOf(w) >= 0) return w;
      return w.length > 3 && w.indexOf("ال") === 0 ? w.slice(2) : w;
    }).join(" ");
  }
  function containsClash(a, b) { var x = normW(a), y = normW(b); return !!x && !!y && (x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0); }
  function makeOptions(id) {
    var w = wordOf(id); if (!w) return [id];
    var grp = groupOf(w), chosen = [w];
    function take(list) {
      shuf(list).forEach(function (x) {
        if (chosen.length >= 8) return;
        var o = wordOf(x); if (!o || o.cat !== w.cat) return;
        if (chosen.some(function (c) { return c.id === o.id || containsClash(c.w, o.w); })) return;
        chosen.push(o);
      });
    }
    take(grp); /* السبعة كلها من المجموعة الفرعية نفسها */
    if (chosen.length < 8) take(BANK.filter(function (b) { return b.cat === w.cat; }).map(function (b) { return b.id; })); /* كلمة بلا مجموعة/نقص: نفس الفئة فقط، أبدًا فئة ثانية */
    return shuf(chosen.map(function (o) { return o.id; }));
  }
  window.__bara = { makeOptions: makeOptions, groupOf: groupOf, NEAR: NEAR };
  /* ---------- sound ---------- */
  function tone(f, d, type, v, when) { if (settings.sound) U.tone(f, d, type, v || .08, when); }
  var SFX = {
    tap: function () { tone(520, .08, "triangle"); },
    reveal: function () { tone(440, .12, "triangle"); tone(660, .18, "triangle", .08, .1); },
    tick: function () { tone(880, .06, "square", .05); },
    end: function () { tone(330, .5, "square", .08); tone(247, .6, "square", .07, .2); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, .3, "triangle", .12, i * .12); }); },
    wah: function () { tone(220, .4, "sawtooth", .07); tone(165, .5, "sawtooth", .06, .15); }
  };

  /* ---------- settings / state ---------- */
  var BOYS = ["محمد", "أحمد", "عبدالله", "عبدالرحمن", "فهد", "خالد", "سلطان", "سعود", "تركي", "فيصل", "ناصر", "يوسف", "عمر", "بدر", "نواف", "عبدالعزيز", "إبراهيم"];
  var GIRLS = ["نورة", "سارة", "ريم", "لمى", "هيا", "منى", "مها", "العنود", "دانة", "جود", "كادي", "ترف", "أسماء"];
  function mixed(a) { return U.shuffle(a); }
  // الأولاد أولاً ثم البنات (ترتيب كل مجموعة يتلخبط مرة وحدة عند فتح اللعبة)
  var COMMON = mixed(BOYS).concat(mixed(GIRLS));
  function regNames() { try { var r = JSON.parse(localStorage.getItem("majlis_names") || "[]"); return Array.isArray(r) ? r.map(function (x) { return (x == null || typeof x === "object" ? "" : String(x)).trim().slice(0, 16); }).filter(Boolean).slice(0, 16) : []; } catch (e) { return []; } }
  var REG = regNames(); if (REG.length) COMMON = REG;
  function toast(t) { U.toast(t, { ms: 2200 }); }
  function isDefaultName(n) { return !String(n).trim() || /^لاعب \d+$/.test(String(n).trim()); }
  var DEF = { players: ["لاعب 1", "لاعب 2", "لاعب 3", "لاعب 4"], rounds: 0, talk: 120, sound: true, ask: true };
  var settings = Object.assign(clone(DEF), Store.get(K.settings, {}) || {});
  if (!Array.isArray(settings.players)) settings.players = DEF.players.slice();
  settings.players = settings.players.map(function (n) { return String(n || "").slice(0, 16); }).slice(0, 10);
  while (settings.players.length < 3) settings.players.push("لاعب " + (settings.players.length + 1));
  if (REG.length >= 3 && settings.players.every(function (n) { return isDefaultName(n); })) settings.players = REG.slice(0, 10);
  (function () { var P = window.MAJLIS_PREFS && MAJLIS_PREFS(); if (!P) return; var pick = function (k, m) { return m[P[k]]; }; settings.rounds = pick("length", { short: 3, normal: 5, long: 8 }); settings.talk = pick("time", { fast: 60, normal: 120, slow: 180 }); })(); // إعدادات المجلس
  // «مين بيلعب؟» من «ألعاب»: اللعبة فردية، فتاخذ الأسماء لو «كل واحد لحاله» و3 أو أكثر
  function whoP() { var W = window.MAJLIS_WHO && MAJLIS_WHO(); return W && W.names.length >= 3 ? W : null; }
  (function () { var W = whoP(); if (W) { settings.players = W.names.slice(0, 10); return; } var V = window.MAJLIS_WHO && MAJLIS_WHO(); if (V && V.names.length === 2) settings.players = V.names.concat(["", ""]).slice(0, 4); })(); // لاعبين من «ألعاب» (٢) → نكمّلهم لـ٣ على الأقل
  if ([0, 3, 5, 8].indexOf(+settings.rounds) < 0) settings.rounds = 0; settings.rounds = +settings.rounds;
  if ([60, 120, 180].indexOf(+settings.talk) < 0) settings.talk = 120; settings.talk = +settings.talk;
  settings.sound = settings.sound !== false;
  function saveSettings() { Store.set(K.settings, settings); }

  var game = Store.get(K.game, null);
  function validGame(g) {
    if (!g || !Array.isArray(g.players) || g.players.length < 3 || g.players.length > 10 || +g.round < 1 || +g.total < 1) return false;
    if (["pass", "ask", "talk", "vote", "verdict", "scores", "over"].indexOf(g.phase) < 0) return false;
    return g.players.every(function (p) { return p && typeof p.name === "string" && p.name && isFinite(+p.score); });
  }
  if (!validGame(game)) game = null;
  if (game) { // لعبة محفوظة ناقصة/معدّلة ما تعلّق الشاشة، والسر ما يرجع مكشوفًا بعد تحديث
    var gn = game.players.length, clampI = function (v, hi) { v = Math.floor(+v); return isFinite(v) ? Math.max(0, Math.min(hi, v)) : 0; };
    game.idx = clampI(game.idx, gn); game.vi = clampI(game.vi, gn - 1); game.out = clampI(game.out, gn - 1);
    game.accused = +game.accused >= 0 ? clampI(game.accused, gn - 1) : -1;
    if (!game.votes || typeof game.votes !== "object" || Array.isArray(game.votes)) game.votes = {};
    if (!Array.isArray(game.history)) game.history = [];
    if (!Array.isArray(game.gain)) game.gain = [];
    game.shown = false; game.vshow = false;
  }
  if (game && game.phase === "talk") game.paused = true;
  if (game && game.phase === "vote" && !(Array.isArray(game.vorder) && game.vorder.length === game.players.length && game.vi >= 0 && game.vi < game.vorder.length)) { game.votes = {}; game.vi = 0; game.vshow = false; var st0 = +game.starter >= 0 ? +game.starter % game.players.length : 0; game.vorder = game.players.map(function (p, i) { return (st0 + i) % game.players.length; }); } // لعبة محفوظة علقت (خطأ قديم)
  function saveGame() { Store.set(K.game, game); }

  var view = "home", modal = null, setupErr = "", selected = -1, resetArm = 0, paintedAt = 0, lastHtml = "";

  /* ---------- picking a word (never repeats until the bank is used up; honours the chosen set) ---------- */
  function pickWord() {
    var hist = Store.get(K.used, []); if (!Array.isArray(hist)) hist = [];
    var src = window.MAJLIS_PASS ? MAJLIS_PASS.scoped("br", BANK, hist) : BANK;
    var fresh = src.filter(function (w) { return hist.indexOf(w.id) < 0; });
    if (!fresh.length) { fresh = BANK.filter(function (w) { return hist.indexOf(w.id) < 0; }); }
    if (!fresh.length) { hist = []; fresh = BANK.slice(); }
    var w = fresh[Math.floor(Math.random() * fresh.length)];
    hist.push(w.id); Store.set(K.used, hist);
    return w;
  }

  function newGame() {
    var names = settings.players.map(function (n, i) { n = n.trim(); return n || "لاعب " + (i + 1); });
    game = { uid: Date.now(), players: names.map(function (n) { return { name: n, score: 0 }; }), round: 0, total: settings.rounds === 0 ? names.length : settings.rounds, /* افتراضيًا بعدد اللاعبين (تجربة 24) */ phase: "pass", lastOut: -1, history: [] };
    nextRound();
  }
  function nextRound() {
    var n = game.players.length, out;
    // توزيع عادل: يُختار عشوائياً من اللي طلعوا «برا السالفة» أقل عدد مرات (وما يتكرر نفس الشخص ورا بعض)
    if (!Array.isArray(game.outN) || game.outN.length !== n) game.outN = game.players.map(function () { return 0; });
    var min = Math.min.apply(null, game.outN), pool = [];
    for (var i = 0; i < n; i++) if (game.outN[i] === min && (n < 2 || i !== game.lastOut)) pool.push(i);
    if (!pool.length) for (i = 0; i < n; i++) if (i !== game.lastOut) pool.push(i);
    // جولة الحسم: «برا السالفة» واحد من المتعادلين، فالجولة تحسم بينهم
    if (Array.isArray(game.tbPool) && game.tbPool.length) { pool = game.tbPool.slice(); game.tbPool = null; }
    out = pool[Math.floor(Math.random() * pool.length)]; game.outN[out]++;
    game.lastOut = out; game.round++; game.word = pickWord().id; game.out = out; game.idx = 0; game.shown = false;
    game.timeLeft = settings.talk; game.talkTotal = settings.talk; game.paused = false; game.accused = -1; game.guess = null; game.gain = [];
    game.phase = "pass"; game.revoteDone = false; game.voteCands = null; commit();
  }
  function commit() { saveGame(); render(); }
  /* دور الأسئلة: كل واحد يسأل اللي بعده في دائرة عشوائية — كل مرة اثنين مختلفين، وكل واحد يسأل مرة ويجاوب مرة */
  function startAsk() {
    var o = game.players.map(function (p, i) { return i; });
    for (var i = o.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = o[i]; o[i] = o[j]; o[j] = t; }
    game.pairs = o.map(function (x, k) { return [x, o[(k + 1) % o.length]]; }); game.ai = 0; game.phase = "ask"; game.asked = true;
  }
  function toTalk() { game.phase = "talk"; game.paused = false; game.timeLeft = game.asked ? Math.min(settings.talk, 60) : settings.talk; game.talkTotal = game.timeLeft; } // talkTotal: حلقة المؤقّت تبدأ ممتلئة حتى لو النقاش ٦٠ بعد الأسئلة // بعد جولة الأسئلة النقاش ٦٠ث بس، ما نعيد ١٢٠ كاملة

  /* ---------- actions ---------- */
  function act(a, el) {
    /* حارس مرحلة: ضغطة قديمة/مكررة من شاشة سابقة ما تنحسب على الشاشة الحالية
       (تصويت بعد النتيجة، تخمين ثانٍ يضاعف النقاط، إخفاء قبل الكشف يفوّت لاعبًا) */
    var ph = game && game.phase;
    if (modal && a !== "quit" && a !== "close") return;
    if ((a === "show" && !(ph === "pass" && !game.shown)) || (a === "hide" && !(ph === "pass" && game.shown)) ||
      ((a === "asknext" || a === "askskip") && ph !== "ask") || ((a === "pause" || a === "tovote") && ph !== "talk") ||
      (a === "vshow" && !(ph === "vote" && !game.vshow)) || ((a === "vote" || a === "vconf") && !(ph === "vote" && game.vshow)) ||
      ((a === "gopt" || a === "gok" || a === "gno") && ph !== "verdict") || (a === "next" && ph !== "scores") ||
      ((a === "again" || a.indexOf("tie-") === 0) && ph !== "over") ||
      ((a === "pickname" || a === "add" || a === "del" || a === "rounds" || a === "talk" || a === "ask") && view !== "setup") ||
      (a === "play" && view === "game")) return;
    SFX.tap();
    switch (a) {
      case "start": if (whoP()) { act("play"); break; } go("setup"); break;
      case "setup": go("setup"); break; // الأسماء من «ألعاب» → على طول
      case "resume": view = "game"; if (game) { game.shown = false; game.vshow = false; } render(); break;
      case "howto": MAJLIS_HOWTO.open("br"); break;
      case "home": case "back": go("home"); break;
      case "play":
        var names = settings.players.map(function (n) { return n.trim(); }).filter(Boolean);
        var uniq = names.filter(function (n, i) { return names.map(normW).indexOf(normW(n)) === i; }); // سارة/ساره اسم واحد عند التصويت
        // الرفض يظهر في الإعداد دائمًا: البدء المباشر بأسماء «ألعاب» من الرئيسية كان يصمت
        // لو الأسماء مكررة/متشابهة (setupErr لا يُرسم في الرئيسية)
        if (settings.players.length < 3) { setupErr = "لازم ٣ لاعبين على الأقل"; view = "setup"; render(); return; }
        if (names.length !== settings.players.length) { setupErr = "اكتب اسم لكل لاعب"; view = "setup"; render(); return; }
        if (uniq.length !== names.length) { setupErr = "الأسماء لازم تكون مختلفة"; view = "setup"; render(); return; }
        saveSettings(); setupErr = ""; view = "game"; newGame(); break;
      case "pickname":
        var nm = el.getAttribute("data-v"), at = -1;
        var had = -1;
        settings.players.forEach(function (n, k) { if (had < 0 && n.trim() === nm) had = k; });
        if (had >= 0) {
          if (settings.players.length > 3) settings.players.splice(had, 1); else settings.players[had] = "لاعب " + (had + 1);
          saveSettings(); render(); break;
        }
        for (var q = 0; q < settings.players.length && at < 0; q++) if (isDefaultName(settings.players[q])) at = q;
        if (at < 0 && settings.players.length < 10) { settings.players.push(nm); at = settings.players.length - 1; } else if (at >= 0) settings.players[at] = nm; else { toast("وصلتم لـ١٠ لاعبين — عدّلوا اسماً موجوداً"); break; }
        saveSettings(); render(); break;
      case "add": if (settings.players.length < 10) { settings.players.push("لاعب " + (settings.players.length + 1)); saveSettings(); render(); } break;
      case "del": var i = +el.getAttribute("data-i"); if (settings.players.length > 3) { settings.players.splice(i, 1); saveSettings(); render(); } break;
      case "rounds": settings.rounds = +el.getAttribute("data-v"); saveSettings(); render(); break;
      case "talk": settings.talk = +el.getAttribute("data-v"); saveSettings(); render(); break;
      case "sound": settings.sound = !settings.sound; saveSettings(); render(); break;
      case "show": game.shown = true; SFX.reveal(); commit(); armSecretHide("shown", game.idx); break;
      case "hide": disarmSecretHide(); game.shown = false; game.idx++; if (game.idx >= game.players.length) { game.starter = Math.floor(Math.random() * game.players.length); if (settings.ask && game.players.length >= 3) startAsk(); else { game.phase = "talk"; game.asked = false; game.timeLeft = settings.talk; game.talkTotal = settings.talk; } game.paused = false; SFX.win(); } commit(); break;
      case "ask": settings.ask = el.getAttribute("data-v") === "1"; saveSettings(); render(); break;
      case "asknext": game.ai++; if (game.ai >= game.pairs.length) toTalk(); commit(); break;
      case "askskip": toTalk(); commit(); break;
      case "pause": game.paused = !game.paused; commit(); break;
      case "tovote": startVote(); commit(); break;
      case "vshow": game.vshow = true; commit(); armSecretHide("vshow", game.vi); break;
      /* (2.10 متعة) «متأكد»: رهان ثقة اختياري قبل التصويت — صح نقطتان وغلط
         ناقص نقطة. يفرّق الشك القوي عن التخمين ويعطي المتأخر طريق عودة. */
      case "vconf": (function () { var v = game.vorder[game.vi]; game.vconf = game.vconf || {}; game.vconf[v] = !game.vconf[v]; commit(); })(); break;
      case "vote": (function () { if (game.phase !== "vote" || !game.vshow) return; var v = game.vorder[game.vi], t = +el.getAttribute("data-i"); if (t === v || t < 0 || t >= game.players.length) return; if (Array.isArray(game.voteCands) && game.voteCands.indexOf(t) < 0) return; disarmSecretHide(); game.votes[v] = t; game.vi++; game.vshow = false; if (game.vi >= game.vorder.length) tally(); SFX.reveal(); commit(); })(); break;
      case "gopt": game.pick = el.getAttribute("data-id"); finishRound(!game.escaped, game.pick === game.word); commit(); break;
      case "gok": finishRound(true, true); commit(); break;
      case "gno": finishRound(!game.escaped, false); commit(); break;
      case "next": if (game.round >= game.total) { game.phase = "over"; SFX.win(); commit(); } else nextRound(); break;
      case "again": disarmSecretHide(); game = null; saveGame(); newGame(); break;
      case "tie-round": (function () { var L = leadersIdx(); if (L.length < 2 || (game.tbr || 0) >= 3) return; game.tbr = (game.tbr || 0) + 1; game.total++; game.tie = null; game.tbPool = L; nextRound(); })(); break;
      case "tie-stat": case "tie-share": (function () {
        var L = leadersIdx(), st = statsOf();
        if (a === "tie-share") game.tie = { note: "🤝 تعادل — الفوز مشترك بين " + L.map(function (i) { return game.players[i].name; }).join(" و ") };
        else { var d = MAJLIS_TIE.decide(L, function (i) { return game.players[i].name; }, [{ label: "ما انكشف وهو برا السالفة", get: function (i) { return st[i].esc; } }, { label: "عرف الموضوع", get: function (i) { return st[i].gotTopic; } }]);
          game.tie = { note: d.note, win: d.winner == null ? -1 : d.winner }; if (d.winner != null) SFX.win(); }
        commit(); })(); break;
      case "quit": disarmSecretHide(); modal = null; game = null; saveGame(); go("home"); break; // إغلاق النافذة: بقاؤها يحجب الرئيسية ويمنع كل إجراء
      case "askquit": disarmSecretHide(); if (game) { game.shown = false; game.vshow = false; saveGame(); } modal = "quit"; render(); break; // السر ما يبقى ظاهرًا خلف نافذة الإنهاء
      case "close": modal = null; render(); break;
      case "rvskip": render(); break; // ضغطة على الكشف تخلّصه فوراً
    }
  }

  /* scoring: not caught → the odd one scores 3. Caught and then guesses the topic → 2 for them. Caught and fails → 1 for everyone else. */
  /* التصويت: كل واحد يصوّت لحاله وبالسر (تمرير الشاشة)، والأكثر أصوات ينكشف. تعادل الأصوات = ما انكشف */
  function startVote(cands) {
    var n = game.players.length, st = game.starter || 0; game.phase = "vote"; game.votes = {}; game.vconf = {}; game.vi = 0; game.vshow = false;
    game.voteCands = Array.isArray(cands) && cands.length > 1 ? cands.slice() : null; // إعادة تصويت: مرشحون متعادلون فقط
    game.vorder = game.players.map(function (p, i) { return (st + i) % n; });
  }
  function tally() {
    var cnt = game.players.map(function () { return 0; });
    Object.keys(game.votes).forEach(function (v) { cnt[game.votes[v]]++; });
    var max = Math.max.apply(null, cnt), top = []; cnt.forEach(function (c, i) { if (c === max) top.push(i); });
    // تعادل الأصوات لا يعني نجاة فورية: إعادة تصويت واحدة بين المتعادلين (كمافيا المنصة)،
    // وإن تعادلت ثانية نجا اللي برا. نقطة التصويت الصحيح تُحسب من التصويت الأخير.
    if (top.length > 1 && !game.revoteDone) { game.revoteDone = true; startVote(top); return; }
    game.tally = cnt; game.accused = top.length === 1 ? top[0] : -1; game.voteTie = top.length > 1;
    game.phase = "verdict"; game.pick = null; game.escaped = game.accused !== game.out; game.opts = makeOptions(game.word);
  }
  function finishRound(caught, guessed) {
    if (!game || game.phase !== "verdict") return; // ضغطة زايدة/مكررة ما تحتسب النقاط مرتين
    var gain = game.players.map(function () { return 0; }), V = game.votes || {};
    // نقطة لكل واحد صوّت على اللي برا السالفة (مهما كانت النتيجة)
    // و«متأكد» (2.10): صح نقطتان، غلط ناقص نقطة. (2.11) الناقص يُخصم حتى لو المجموع صفر:
    // الأرضية صفر كانت تجعل الرهان مجانيًا بالجولة الأولى ولكل متأخر عند صفر، فلا قرار أصلًا
    var VC = game.vconf || {};
    game.players.forEach(function (p, i) {
      if (i === game.out || V[i] == null) return;
      if (V[i] === game.out) gain[i] = VC[i] ? 2 : 1;
      else if (VC[i]) gain[i] = -1;
    });
    if (!caught) { gain[game.out] = guessed ? 3 : 1; SFX.wah(); }
    else { if (guessed) { gain[game.out] = 2; SFX.wah(); } else SFX.win(); } // انكشف: لو عرف الموضوع ياخذ نقطتين
    game.gain = gain; game.guess = caught ? (guessed ? "ok" : "no") : (guessed ? "free" : "free-miss");
    game.players.forEach(function (p, i) { p.score += gain[i]; });
    game.history.push({ round: game.round, word: game.word, out: game.out, accused: game.accused, guess: game.guess, votes: game.votes || null });
    game.phase = "scores";
  }

  function go(v) { view = v; setupErr = ""; render(); }

  /* ---------- timer ---------- */
  setInterval(function () {
    if (view !== "game" || !game || game.phase !== "talk" || game.paused || modal) return;
    game.timeLeft--;
    if (game.timeLeft <= 5 && game.timeLeft > 0) SFX.tick();
    if (game.timeLeft <= 0) { game.timeLeft = 0; SFX.end(); startVote(); selected = -1; commit(); return; } // نفس «نصوّت الحين» (كان يدخل التصويت بدون تجهيزه فتنهار اللعبة)
    var el = document.getElementById("t"), ring = document.getElementById("ring"), hudT = document.getElementById("hud-t");
    if (el) el.textContent = fmt(game.timeLeft);
    if (hudT) { hudT.textContent = fmt(game.timeLeft);
      var slot = hudT.closest ? hudT.closest(".al-hud__time") : null;
      if (slot) slot.classList.toggle("is-urgent", game.timeLeft <= 15); }
    if (ring) { ring.style.setProperty("--p", game.timeLeft / (game.talkTotal || settings.talk)); ring.classList.toggle("warn", game.timeLeft <= 15); }
    saveGame();
  }, 1000);
  function fmt(s) { var m = Math.floor(s / 60), r = s % 60; return m + ":" + (r < 10 ? "0" : "") + r; }

  /* ---------- views ---------- */
  function vHome() {
    var resumable = game && game.phase !== "over";
    // «بيت اللعبة» الموحّد (نسخة 0.96 — MAJLIS_HOME في majlis.js)
    return '<section class="screen home mj-home" data-mjhome="br"><div class="emoji-row mj-emb" aria-hidden="true"><span>🤫</span><span>🕵️</span><span>🎭</span></div>' +
      '<h1 class="title mj-title">برا السالفة</h1>' +
      '<p class="sub mj-sub">واحد منكم برا السالفة وما يعرف الموضوع! كل واحد يعطي تلميحة ذكية… واكشفوه قبل لا يخمّن الموضوع.</p>' +
      MAJLIS_HOME.acts({ key: "br", wrap: "home-stack", resume: resumable ? { a: 'data-a="resume"', t: "كمّل اللعبة (الجولة " + game.round + ")" } : null,
        start: { a: 'data-a="start"', cls: "start" }, more: [{ a: 'data-a="setup"', t: "⚙️ الإعدادات" }] }) +
      "</section>";
  }

  /* «طريقة اللعب» المصوّرة (نسخة 0.92 — MAJLIS_HOWTO في majlis.js) */
  MAJLIS_HOWTO.add("br", {
    name: "برا السالفة", icon: "🤫", color: "#6d2f2f", btn: "كيف نكشف اللي برا السالفة؟", peek: ["🤫", "🕵️", "🎭"], start: '.home [data-a="start"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h;
      return [
        { t: "الكل يعرف… إلا واحد! 🤫", p: "كل لاعب يشوف الشاشة <b>لحاله</b> ويعرف الموضوع (مثل: كبسة)… إلا واحد <b>برا السالفة</b> ما يعرف إلا الفئة.",
          art: h.r(h.c("🍛<small>كبسة</small>", "w tall fl", 0) + h.c("🍛<small>كبسة</small>", "w tall fl", 0.4) + h.c("❓<small>أكلات بس!</small>", "rd tall fl", 0.8) + h.c("🍛<small>كبسة</small>", "w tall fl", 1.2), "nw") },
        { t: "تلميحة وحدة لكل واحد 💬", p: "كل واحد يعطي <b>تلميحة</b> عن الموضوع بدون ما يقوله صريح. واللي برا السالفة يمثّل إنه عارف 😏.",
          art: h.chat(h.b("🧔 فيها رز", "r", 0) + h.b("🧕 أكلة الجمعة", "l", 0.9) + h.b("🤫 …أحبها مع الشاهي؟", "no r", 1.8) + h.b("🤨🤨🤨", "y l", 2.8)) },
        { t: "صوّتوا بالسر 🗳️", p: "تمرّرون الشاشة وكل واحد يضغط اللي <b>يشك فيه</b>. الأكثر أصوات ينكشف — ولو تعادلت الأصوات نعيد التصويت بين المتعادلين مرة وحدة.",
          art: h.r(h.v(h.e("📱", "xl bob", 0) + h.p("يمرّ على الكل", "", 0.4)) + h.x("←", "arrow", 1) + h.v(h.c("🤫 سعد · 3 أصوات", "rd pop", 1.6) + h.c("فهد · 1", "w", 1.9)), "nw") },
        { t: "النقاط 🏆", p: "<b>نقطة</b> لكل واحد صوّت صح. وبعدها اللي برا السالفة يخمّن الموضوع من 8 خيارات:",
          tip: "واثق من شكك؟ فعّل «🔥 متأكد» قبل التصويت: صح نقطتين وغلط ناقص نقطة — تنخصم حتى لو نقاطك صفر. ودور «برا السالفة» يتوزع على الكل بالتساوي.",
          art: h.pts([["1", "لكل واحد صوّت صح"], ["1", "برا السالفة وما انكشف"], ["3", "ما انكشف وعرف الموضوع"], ["2", "انكشف بس عرف الموضوع"]], 0) }
      ];
    }
  });

  function vSetup() {
    var s = settings, names = s.players.map(function (n, i) {
      return '<div class="name"><input data-name="' + i + '" maxlength="16" list="names-dl" value="' + esc(n) + '" aria-label="اسم اللاعب ' + (i + 1) + '">' + (s.players.length > 3 ? '<button class="x" data-a="del" data-i="' + i + '" aria-label="حذف">✕</button>' : "") + "</div>";
    }).join("");
    function chips(list, cur, a, fmtf) { return '<div class="chips">' + list.map(function (v) { return '<button class="chip" data-a="' + a + '" data-v="' + v + '" aria-pressed="' + (cur === v) + '">' + fmtf(v) + "</button>"; }).join("") + "</div>"; }
    // تبويبات فوق (نسخة 0.89 — MAJLIS_TABS): اللاعبين لحالهم والجولات لحالها، وكل تبويب يركب بالشاشة بدون نزول
    var TB = MAJLIS_TABS, bar = TB.bar("br", [["players", "<i>🙋</i> اللاعبون (" + s.players.length + ")"], ["rounds", "<i>🔁</i> الجولات والوقت"]]);
    return '<section class="screen ts"><div class="head"><h2>إعداد اللعبة</h2></div>' + bar + '<div class="br-panes">' +
      (whoP() ? '<div ' + TB.pane("br", "players", "panel") + '><div class="field">' + MAJLIS_WHO_NOTE(s.players) + "</div></div>" :
      '<div ' + TB.pane("br", "players", "panel") + '>' + (window.MAJLIS_WHO && MAJLIS_WHO() ? '<p class="hint" style="margin:0 0 .4em;font-weight:900">برا السالفة تحتاج ٣ لاعبين على الأقل — كمّلوا الأسماء ✍️</p>' : "") + '<div class="field"><span class="label">اللاعبون (' + s.players.length + ' من 10)</span><div class="names">' + names + "</div>" +
      (s.players.length < 10 ? '<button class="btn small" data-a="add">+ لاعب</button> ' : "") + '</div>' +
      '<datalist id="names-dl">' + COMMON.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + "</datalist>" +
      '<div class="field"><span class="label">اضغط الاسم يدخل، واضغطه مرة ثانية يُزال</span><div class="chips namepick">' +
      COMMON.map(function (c, ci) { var used = s.players.some(function (n) { return n.trim() === c; }); return (!REG.length && ci === BOYS.length ? '<i class="brk" aria-hidden="true"></i>' : "") + '<button class="chip" data-a="pickname" data-v="' + esc(c) + '" aria-pressed="' + used + '"' + (used ? ' title="اضغط مرة ثانية لإزالته"' : "") + ">" + (used ? "✓ " : "") + esc(c) + "</button>"; }).join("") + "</div></div></div>") +
      '<div ' + TB.pane("br", "rounds", "panel") + '><div class="row"><div class="field"><span class="label">عدد الجولات</span>' + chips([0, 3, 5, 8], s.rounds, "rounds", function (v) { return v === 0 ? "بعددهم" : v + " جولات"; }) + "</div>" +
      '<div class="field"><span class="label">طريقة اللعب</span>' + chips([1, 0], s.ask ? 1 : 0, "ask", function (v) { return v ? "🗣️ كل واحد يسأل الثاني" : "💡 تلميحات حرة"; }) + "</div>" +
      '<div class="field"><span class="label">وقت النقاش</span>' + chips([60, 120, 180], s.talk, "talk", function (v) { return { 60: "دقيقة", 120: "دقيقتين", 180: "3 دقائق" }[v] || v / 60 + " دقائق"; }) + "</div></div></div></div>" +
      (setupErr ? '<p class="error" style="color:#b91c1c;font-weight:900">' + esc(setupErr) + "</p>" : "") +
      '<div class="row br-go"><button class="btn go huge" data-a="play">ابدأ ▶</button></div></section>';
  }

  /* شريط اللعب الموحّد (.al-hud/.al-next): المطلوب/الدور/الوقت/الصدارة/الجولة/التالي.
     لا يكشف الموضوع ولا مين برا السالفة قبل مرحلة الحكم. الصوت/الإنهاء يبقيان تحته. */
  function hud() {
    var ph = game.phase, task = "", turn = "", extra = "", next = "";
    var lead = game.players.slice().sort(function (a, b) { return b.score - a.score; })[0];
    var score = lead && lead.score > 0 ? '<span class="al-hud__slot"><small>الصدارة</small><b>' +
      esc(lead.name) + " " + lead.score + "</b></span>" : "";
    if (ph === "pass") { task = game.shown ? "احفظ سرّك ومرّر الجهاز" : "مرّروا الشاشة واكشفوا السر";
      turn = game.players[game.idx].name; }
    else if (ph === "ask") { var cur = game.pairs[game.ai]; task = "سؤال واحد عن الموضوع";
      turn = game.players[cur[0]].name + " ← " + game.players[cur[1]].name;
      score = '<span class="al-hud__slot"><small>الأسئلة</small><b>' + (game.ai + 1) + "/" + game.pairs.length + "</b></span>"; }
    else if (ph === "talk") { task = game.asked ? "ناقشوا بحرية ثم صوّتوا" : "كل واحد يعطي تلميحة بالترتيب";
      turn = game.players[game.starter || 0].name;
      extra = '<span class="al-hud__slot al-hud__time' + (game.timeLeft <= 15 ? " is-urgent" : "") +
        '"><small>الوقت</small><b id="hud-t" role="timer" aria-label="الوقت المتبقي">' + fmt(game.timeLeft) + "</b></span>"; }
    else if (ph === "vote") { task = game.vshow ? "صوّت سرًّا: مين برا السالفة؟" : "مرّروا الشاشة للتصويت السري";
      turn = game.players[game.vorder[game.vi]].name;
      score = '<span class="al-hud__slot"><small>الأصوات</small><b>' + (game.vi + 1) + "/" + game.vorder.length + "</b></span>"; }
    else if (ph === "verdict") { task = "خمّن الموضوع من الخيارات"; turn = game.players[game.out].name; }
    else if (ph === "scores") { task = "نتيجة الجولة";
      next = '<button type="button" class="al-next" data-a="next">' +
        (game.round >= game.total ? "النتيجة النهائية ←" : "الجولة التالية ←") + "</button>"; }
    return '<div class="al-hud" role="status"><span class="al-hud__task"><small>المطلوب</small><b>' + esc(task) +
      '</b></span><span class="al-hud__slot"><small>الدور</small><b>' + esc(turn) + "</b></span>" + extra + score +
      '<span class="al-hud__slot"><small>الجولة</small><b>' + game.round + "/" + game.total + "</b></span>" + next + "</div>" +
      '<div class="head"><span class="row mj-navat"></span><span class="row"><button class="btn small" data-a="sound">' +
      (settings.sound ? "🔊" : "🔇") + '</button><button class="btn small" data-a="askquit">إنهاء</button></span></div>';
  }
  function topbar() { return hud(); }

  function vPass() {
    var p = game.players[game.idx], w = wordOf(game.word) || { w: "؟", cat: "" }, c = catOf(w.cat), isOut = game.idx === game.out;
    if (!game.shown) {
      return '<section class="screen">' + topbar() + '<div class="card panel"><p class="sub">مرّروا الشاشة لـ</p><div class="who">' + esc(p.name) + '</div><p class="sub">الباقين لا يطالعون! اضغط للكشف.</p>' +
        '<button class="btn go huge" data-a="show">👀 اكشف لي</button></div></section>';
    }
    return '<section class="screen">' + topbar() + '<div class="card panel"><span class="cat">' + c.icon + " الفئة: " + esc(c.name) + "</span>" +
      (isOut ? '<div class="secret out">🤫 أنت برا السالفة!</div><p class="sub">ما تعرف الموضوع. اسمع تلميحات الباقين ومثّل إنك عارف.</p>'
        : '<p class="sub">الموضوع:</p><div class="secret">' + esc(w.w) + '</div><p class="sub">لا تقوله صريح… عطهم تلميحة ذكية.</p>') +
      '<button class="btn go huge" data-a="hide">تمام، أخفيه ✔</button></div></section>';
  }

  function vAsk() {
    var n = game.pairs.length, cur = game.pairs[game.ai], A = game.players[cur[0]].name, B = game.players[cur[1]].name;
    var list = game.pairs.map(function (pr, k) { return '<span class="' + (k < game.ai ? "done" : k === game.ai ? "now" : "") + '">' + esc(game.players[pr[0]].name) + " ← " + esc(game.players[pr[1]].name) + "</span>"; }).join("");
    return '<section class="screen">' + topbar() + '<div class="card panel ask"><span class="cat">🗣️ دور الأسئلة · ' + (game.ai + 1) + " من " + n + "</span>" +
      '<p class="sub" style="margin:0">سؤال من</p><div class="who">' + esc(A) + ' <span class="arrow">🗣️ ←</span> ' + esc(B) + "</div>" +
      '<p class="sub">سؤال واحد عن الموضوع (بدون ذكره صريح)، والجواب من <b>' + esc(B) + "</b>. لما يخلص الكل يبدأ الوقت المفتوح والتصويت.</p>" +
      '<div class="order" aria-label="ترتيب الأسئلة">' + list + "</div>" +
      '<div class="row"><button class="btn big" data-a="askskip">⏭ نروح للنقاش</button><button class="btn go huge" data-a="asknext">' + (game.ai + 1 >= n ? "✔ جاوب — الوقت المفتوح" : "✔ جاوب — التالي ▶") + "</button></div></div></section>";
  }
  function vTalk() {
    var w = wordOf(game.word) || { cat: "" }, c = catOf(w.cat), n = game.players.length, st = game.starter || 0;
    var order = game.players.map(function (p, i) { return '<span' + (i === 0 ? ' class="now"' : "") + ">" + esc(game.players[(st + i) % n].name) + "</span>"; }).join("");
    return '<section class="screen">' + topbar() + '<span class="cat">' + c.icon + " الفئة: " + esc(c.name) + "</span>" +
      '<div class="ring' + (game.timeLeft <= 15 ? " warn" : "") + '" id="ring" style="--p:' + (game.timeLeft / (game.talkTotal || settings.talk)) + '"><span id="t">' + fmt(game.timeLeft) + "</span></div>" +
      (game.asked ? '<p class="sub">🔥 الوقت المفتوح: ناقشوا واسألوا بعض بحرية، وبعدها صوّتوا!</p>' :
      '<p class="sub">كل واحد يعطي تلميحة وحدة بالترتيب، يبدأ <b>' + esc(game.players[st].name) + '</b>. بعدها جولة ثانية إذا بقي وقت!</p>' +
      '<div class="order" aria-label="ترتيب التلميحات">' + order + "</div>") +
      '<div class="row"><button class="btn big" data-a="pause">' + (game.paused ? "▶ كمّل" : "⏸ إيقاف") + '</button><button class="btn go big" data-a="tovote">🗳️ نصوّت الحين</button></div></section>';
  }

  function vVote() {
    var v = game.vorder[game.vi], vp = game.players[v], n = game.vorder.length;
    var done = game.vorder.map(function (x, k) { return '<span class="' + (k < game.vi ? "done" : k === game.vi ? "now" : "") + '">' + (k < game.vi ? "✓ " : "") + esc(game.players[x].name) + "</span>"; }).join("");
    if (!game.vshow) return '<section class="screen">' + topbar() + '<div class="card panel"><span class="cat">🗳️ التصويت السري · ' + (game.vi + 1) + " من " + n + '</span><p class="sub">مرّروا الشاشة لـ</p><div class="who">' + esc(vp.name) + '</div><p class="sub">صوّت لحالك — الباقين لا يطالعون!</p>' +
      '<button class="btn go huge" data-a="vshow">🗳️ أصوّت</button><div class="order" aria-label="المصوّتين">' + done + "</div></div></section>";
    var btns = game.players.map(function (p, i) { return i === v || (Array.isArray(game.voteCands) && game.voteCands.indexOf(i) < 0) ? "" : '<button class="btn" data-a="vote" data-i="' + i + '">' + esc(p.name) + "</button>"; }).join("");
    var rev = Array.isArray(game.voteCands) ? '<p class="sub">🤷 تعادلت الأصوات! إعادة تصويت بين المتعادلين فقط — ولو تعادلت ثانية ما ينكشف أحد.</p>' : "";
    var conf = game.vconf && game.vconf[v];
    return '<section class="screen">' + topbar() + '<h2 class="verdict">' + esc(vp.name) + ': مين برا السالفة؟ 🕵️</h2>' + rev + '<p class="sub">اضغط على اللي تشك فيه — صوتك سري. لو صوّتت صح تاخذ نقطة.</p>' +
      '<div class="row"><button class="btn' + (conf ? " go" : "") + '" data-a="vconf" aria-pressed="' + !!conf + '">🔥 متأكد؟ صح نقطتين · غلط ناقص نقطة</button></div>' +
      '<div class="vote">' + btns + "</div></section>";
  }

  var revealKey = "";
  function vVerdict() {
    var out = game.players[game.out];
    if (!game.opts || !game.opts.length) game.opts = makeOptions(game.word);
    var opts = game.opts.map(function (id) { var w = wordOf(id); return w ? '<button class="btn" data-a="gopt" data-id="' + esc(id) + '">' + esc(w.w) + "</button>" : ""; }).join("");
    // كشف تدريجي (أول مرة بس): الأصوات من الأقل للأكثر ← المتهم ← الحكم ← التخمين
    var key = game.round + ":" + game.out + ":" + (game.history || []).length, anim = revealKey !== key; revealKey = key;
    var parts = game.tally ? game.players.map(function (p, i) { return { i: i, c: game.tally[i] }; }).filter(function (x) { return x.c; }).sort(function (a, b) { return a.c - b.c; }) : [];
    var chips = parts.map(function (x, k) { return '<span style="--k:' + k + '"><b>' + esc(game.players[x.i].name) + "</b> " + new Array(x.c + 1).join("🗳️") + "</span>"; }).join("");
    var acc = game.voteTie ? "🤷 الأصوات تعادلت… ما أحد انكشف!" : game.accused >= 0 ? "🫵 الأكثر أصوات: <b>" + esc(game.players[game.accused].name) + "</b> — برا السالفة ولا لا؟" : "";
    return '<section class="screen">' + topbar() + '<div class="card panel rv' + (anim ? " on" : "") + '"' + (anim ? ' data-a="rvskip" title="اضغط للتخطي"' : "") + ' style="--n:' + parts.length + '">' +
      (chips ? '<div class="tallyrow" aria-label="الأصوات">' + chips + "</div>" : "") + (acc ? '<p class="sub acc">' + acc + "</p>" : "") +
      '<div class="verdict">' + (game.escaped ? (game.voteTie ? "" : "غلط! 😎 ") + "اللي برا السالفة: <b>" + esc(out.name) + "</b>، وما انكشف" : "صح! 🎯 اللي برا السالفة: <b>" + esc(out.name) + "</b>") + "</div>" +
      '<div class="rv-after"><p class="sub">الحين دور ' + esc(out.name) + " في تخمين الموضوع من ٨ خيارات." + (game.escaped ? " (لو صاب ٣ نقاط، لو غلط نقطة وحدة)" : "") + "</p>" +
      '<div class="vote opts">' + opts + "</div>" +
      '<div class="row"><button class="btn bad big" data-a="gno">🤷 ما أعرف</button></div></div></div></section>';
  }

  function board(showGain, forced) {
    var order = game.players.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) { return b.p.score - a.p.score || (a.i === forced ? -1 : b.i === forced ? 1 : 0); });
    var top = order.length ? order[0].p.score : 0;
    var two = order.length > 5;
    return '<div class="board' + (two ? " two" : "") + '"' + (two ? ' style="--rows:' + Math.ceil(order.length / 2) + '"' : "") + ">" + order.map(function (o) {
      var g = (game.gain && game.gain[o.i]) || 0;
      return '<div class="line' + ((forced >= 0 ? o.i === forced : o.p.score === top && top > 0) ? " first" : "") + '"><b>' + esc(o.p.name) + (o.i === game.out && showGain ? " 🤫" : "") + '</b>' + (showGain && g ? '<span class="plus">' + (g > 0 ? "+" + g : g) + "</span>" : "") + '<span class="pts">' + o.p.score + "</span></div>";
    }).join("") + "</div>";
  }

  function vScores() {
    var out = game.players[game.out], w = wordOf(game.word) || { w: "؟" };
    var right = game.players.filter(function (p, i) { return i !== game.out && game.votes && game.votes[i] === game.out; }).length;
    var rightTxt = right ? "، ونقطة لكل من صوّت صح (" + right + ")" : "، وما أحد صوّت صح";
    var msg = game.guess === "free" ? "ما انكشف وعرف الموضوع! 😎 +3 لـ" + esc(out.name) + rightTxt : game.guess === "free-miss" ? "ما انكشف بس ما عرف الموضوع! +1 لـ" + esc(out.name) + rightTxt : game.guess === "ok" ? "انكشف وخمّن الموضوع! 🧠 +2 لـ" + esc(out.name) + rightTxt : "انكشف وما عرف! 🎉" + rightTxt;
    return '<section class="screen">' + topbar() + '<h2 class="verdict">' + msg + '</h2><p class="sub">الموضوع: <b>' + esc(w.w) + "</b> · اللي برا السالفة: <b>" + esc(out.name) + "</b>" + (game.pick && wordOf(game.pick) ? " · اختار: <b>" + esc(wordOf(game.pick).w) + "</b>" : "") + "</p>" + board(true) +
"</section>";
  }

  function statsOf() { return game.players.map(function (p, i) { var o = game.history.filter(function (h) { return h.out === i; }); return { name: p.name, esc: o.filter(function (h) { return h.accused !== i; }).length, gotTopic: o.filter(function (h) { return h.guess === "ok" || h.guess === "free"; }).length, outs: o.length }; }); }
  function leadersIdx() { var top = Math.max.apply(null, game.players.map(function (p) { return p.score; })); var L = []; game.players.forEach(function (p, i) { if (p.score === top) L.push(i); }); return top > 0 ? L : []; }
  function overAwards() {
    var H = window.MAJLIS_HONOR; if (!H) return [];
    var st = statsOf();
    var a = H.top(st, function (x) { return x.name; }, function (x) { return x.esc; }, 0), g = H.top(st, function (x) { return x.name; }, function (x) { return x.gotTopic; }, 0);
    return [a && { icon: "🥷", title: "أمهر متنكّر", who: a.who, note: "ما انكشف " + a.v + (a.v === 1 ? " مرة" : " مرات") }, g && { icon: "🧠", title: "خمّن الموضوع", who: g.who, note: g.v + (g.v === 1 ? " مرة" : " مرات") }].filter(Boolean);
  }
  function vOver() {
    var tie = game.tie, wi = tie && tie.win >= 0 ? tie.win : -1, L = leadersIdx(), tied = L.length > 1;
    var aw = overAwards(); if (window.MAJLIS_HONOR) MAJLIS_HONOR.record({ game: "br", uid: "br" + game.uid, winner: wi >= 0 ? game.players[wi].name : null, standings: game.players.map(function (p) { return { name: p.name, score: p.score }; }), awards: aw });
    var top = Math.max.apply(null, game.players.map(function (p) { return p.score; })), win = game.players.filter(function (p) { return p.score === top; }).map(function (p) { return esc(p.name); });
    var head = wi >= 0 ? "🏆 الفائز: " + esc(game.players[wi].name) : tied && !tie ? "⚔️ تعادل!" : "🏆 " + (win.length > 1 ? "تعادل بين " : "الفائز: ") + win.join(" و ");
    var tieHtml = !tied ? "" : !tie ? MAJLIS_TIE.panel({ names: L.map(function (i) { return game.players[i].name; }), attr: "data-a", round: (game.tbr || 0) < 3, roundLabel: "جولة حسم", stat: "أمهر متنكّر", cls: { go: "btn go big", ghost: "btn big" } }) : MAJLIS_TIE.note(tie.note);
    return '<section class="screen"><h2 class="verdict">' + head + "</h2>" + (tied && !tie ? "" : tieHtml) + board(false, wi) + (tied && !tie ? tieHtml : (window.MAJLIS_HONOR ? MAJLIS_HONOR.awardsHTML(aw) : "")) +
      '<div class="row"><button class="btn go huge" data-a="again">🔁 لعبة جديدة</button><button class="btn big" data-a="quit">الصفحة الأولى</button></div></section>';
  }

  function vModal() {
    if (modal === "quit") return '<div class="modal-back"><div class="modal panel" role="dialog" aria-modal="true" aria-label="تأكيد إنهاء اللعبة"><h2>إنهاء اللعبة؟</h2><p class="sub">تضيع النقاط الحالية.</p><div class="row"><button class="btn bad big" data-a="quit">إنهاء</button><button class="btn big" data-a="close" data-remote-first>تراجع</button></div></div></div>';
    return "";
  }

  function passSync() {
    try {
      var u = Store.get(K.used, []); if (!Array.isArray(u)) u = [];
      var played = BANK.filter(function (w) { return u.indexOf(w.id) >= 0; }).length;
      window.MAJLIS_PASS && MAJLIS_PASS.sets("br", BANK.length, BANK.length - played, { ids: BANK.map(function (w) { return w.id; }), used: u, reset: function () { Store.set(K.used, []); } });
    } catch (e) {}
  }

  function render() {
    passSync();
    var app = document.getElementById("app"), h;
    if (view === "game" && game) {
      var ph = game.phase;
      h = ph === "pass" ? vPass() : ph === "ask" ? vAsk() : ph === "talk" ? vTalk() : ph === "vote" ? vVote() : ph === "verdict" ? vVerdict() : ph === "scores" ? vScores() : ph === "over" ? vOver() : vHome();
    } else h = view === "setup" ? vSetup() : vHome();
    var focusName = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-name");
    if (h !== lastHtml) { paintedAt = Date.now(); lastHtml = h; }
    (window.MAJLIS_PAINT || function (r, h) { r.innerHTML = h; })(app, h + vModal(), view === "setup" ? "setup" : ""); // الإعدادات: تحديث جزئي (أخف على التلفزيون والتحديد يبقى)
    if (focusName != null) { var f = app.querySelector('[data-name="' + focusName + '"]'); if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) {} } }
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-a]"); if (!el || el.disabled) return;
    var A1 = el.getAttribute("data-a");
    // النقر المزدوج السريع ما يمرّر النقرة الثانية على زر الشاشة التالية (كان يكشف سر اللاعب اللي بعده)
    if (e.detail > 1 && ["show", "hide", "tovote", "pick", "accuse", "gopt", "gno", "next", "play", "start", "again", "vshow", "vote", "asknext", "askskip"].indexOf(A1) >= 0) return;
    // ضغطة وصلت بعد ظهور الشاشة بأقل من لحظة = ضغطة زايدة من الشاشة اللي قبل (ما تنحسب).
    // detail>1 يمسك نقر الفأرة المزدوج فقط؛ لمس الجوال يرسل detail=1 لكل نقرة، فالنقرة
    // الثانية كانت تقع على زر الشاشة التالية: تكشف سر اللاعب التالي أو تفوّت لاعبًا أو
    // تفتح بطاقة تصويت التالي أو تتخطى النقاط. الحارس يشمل كل انتقال شاشة حساس.
    if (["show", "hide", "vshow", "vote", "gopt", "gno", "next", "again", "asknext", "askskip", "tovote"].indexOf(A1) >= 0 && Date.now() - paintedAt < 450) return;
    act(A1, el);
  });
  document.addEventListener("input", function (e) {
    var t = e.target; if (t.hasAttribute && t.hasAttribute("data-name")) { settings.players[+t.getAttribute("data-name")] = t.value; saveSettings(); }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.hasAttribute && e.target.hasAttribute("data-name")) { e.preventDefault(); e.target.blur(); }
  });
  /* السر المكشوف يختفي وحده لو نسي اللاعب يخفيه (١٥ث للموضوع، ٢٥ث للتصويت) دون تقدّم الدور */
  var secretTimer = null;
  function disarmSecretHide() { clearTimeout(secretTimer); secretTimer = null; } // إخفاء يدوي/تصويت/إنهاء يلغي المؤقّت حتى لا يخفي كشفًا لاحقًا بنفس الرقم في جولة تالية
  function armSecretHide(kind, at) {
    clearTimeout(secretTimer);
    secretTimer = setTimeout(function () {
      if (!game) return;
      if (kind === "shown" && game.shown && game.idx === at) { game.shown = false; commit(); toast("اختفى الموضوع — اضغط «اكشف لي» إذا ما لحقت"); }
      if (kind === "vshow" && game.vshow && game.vi === at) { game.vshow = false; commit(); toast("اختفى التصويت — اضغط «أصوّت» إذا ما لحقت"); }
    }, kind === "shown" ? 15000 : 25000);
  }
  /* ثقة صاحب المجلس: السر لا يبقى مكشوفًا عند تصغير/تبديل التطبيق — إخفاء فوري دون تقدّم الدور */
  function hideSecret() { if (game && (game.shown || game.vshow)) { disarmSecretHide(); game.shown = false; game.vshow = false; commit(); } }
  document.addEventListener("visibilitychange", function () { if (document.hidden) hideSecret(); });
  window.addEventListener("blur", hideSecret); window.addEventListener("pagehide", hideSecret);
  window.addEventListener("hashchange", function () { /* no routes */ });
  render();
})();
