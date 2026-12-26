/* «رتّبها» — محرك اللعبة: لوحة أرقام مخفية، ترتيب بالسحب أو الأزرار أو لوحة المفاتيح، جولات خاصة، مضيف أو تلقائي. */
(function () {
  "use strict";
  var U = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */

  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var K = { game: "rt_game_v1", settings: "rt_settings_v1", used: "rt_used_v1" };
  var CATS = window.RT_CATS, LEVELS = window.RT_LEVELS, BANK = window.RT_QUESTIONS;
  var COLORS = ["#3ee6b5", "#ff8a3d", "#6aa8ff", "#ff5f8f", "#ffd166", "#b58cff"];
  var FUNNY = ["فريق الكبسة المحترقة", "فريق المكيف على 16", "فريق الشاهي الثقيل", "فريق نومة العصر", "فريق الواي فاي الضعيف", "فريق المطب الصناعي",
    "فريق التميس الحار", "فريق الريموت الضايع", "فريق الدلة الفاضية", "فريق قروب العائلة", "فريق اللقيمات", "فريق نسيت الباسوورد",
    "فريق الشاحن المستلف", "فريق الكشتة", "فريق السمبوسة", "فريق أبو الحروف", "فريق الإشارة الصفراء", "فريق آخر العنقود"];
  var SPECIALS = {
    speed: { name: "جولة السرعة ⚡", desc: "عندكم 25 ثانية بس!" },
    challenge: { name: "جولة التحدي 🧩", desc: "بطاقات أكثر وترتيب أصعب" },
    all: { name: "جولة الكل يشارك 👥", desc: "كل الفرق تحل نفس السؤال، فريق بعد فريق" },
    unknown: { name: "جولة المجهول ❓", desc: "البطاقات تظهر… وطريقة الترتيب تنكشف بعد شوي" },
    decider: { name: "جولة الحسم 🔥", desc: "سؤال صعب لكل الفرق بنفس السؤال — والنقاط مضاعفة للكل" }
  };
  var SPEED_TIME = 25, UNKNOWN_DELAY = 8, PICK_TIME = 25, pickLeft = null;
  /* (1.10) اللعبة ما تلعب نفسها: الاختيار التلقائي للرقم وانتهاء الوقت «تصرفات بدالكم». لو صار واحد منها ومحد لمس شي بعده،
     الثاني ما يصير — اللعبة توقف وتنتظركم (محد قاعد: فتحوا الباب، يصبّون الشاهي…). أي ضغطة أو زر ريموت يرجّع العدّاد */
  var autoRun = 0, pickIdle = false;
  function woke() { autoRun = 0; if (pickIdle) { pickIdle = false; pickLeft = null; if (game && game.phase === "pick" && view === "game") { var pc = document.querySelector(".pickcd"); if (pc) pc.innerHTML = '⏱ يُفتح رقم عشوائي بعد <b id="pick-left">' + PICK_TIME + "</b> ث"; } } }
  document.addEventListener("pointerdown", woke, true); document.addEventListener("keydown", woke, true);

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) { return U.esc(s); } /* ALAAB_UTIL */
  function shuffle(a) { return U.shuffleInPlace(a); } /* خلط بالمكان كما كان */
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function q(id) { for (var i = 0; i < BANK.length; i++) if (BANK[i].id === id) return BANK[i]; return null; }
  function cat(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return { name: id, icon: "" }; }
  function lvlName(l) { for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === +l) return LEVELS[i].name; return ""; }
  function ptsWord(n) { n = Math.abs(n); return n === 1 ? "نقطة" : n === 2 ? "نقطتين" : (n >= 3 && n <= 10 ? "نقاط" : "نقطة"); }

  /* ordering math: number of swapped pairs (one adjacent swap = one mistake) */
  function inversions(order) { var c = 0; for (var i = 0; i < order.length; i++) for (var j = i + 1; j < order.length; j++) if (order[i] > order[j]) c++; return c; }
  /* 10 perfect, 6 one mistake, then 4/2 by how close (share of pairs wrong), 0 at half the pairs or more (no better than a random guess).
     التدرّج يكافئ القرب خصوصاً مع 6-7 بطاقات: خطآن من 21 زوجاً غير خطأين من 6 أزواج. */
  function maxPairs(n) { return n * (n - 1) / 2; }
  function basePoints(err, n) { if (err === 0) return 10; if (err === 1) return 6; var mp = maxPairs(n || 5); return err >= mp / 2 ? 0 : err <= mp / 4 ? 4 : 2; }
  function errLabel(err, n) { return err === 0 ? "ترتيب كامل" : err === 1 ? "خطأ واحد" : basePoints(err, n) === 0 ? "لخبطة كاملة" : basePoints(err, n) === 4 ? "قريب جداً" : "فيه لخبطة"; }
  window.RT_SCORE = { inversions: inversions, basePoints: basePoints };

  /* ---------- settings ---------- */
  var defaults = { format: "2", names: ["فريق الصقور", "فريق النخيل", "فريق النجوم", "فريق القمر", "فريق الفرسان", "فريق الواحة"], level: 1, perTeam: 3, timer: 45, host: "auto", specials: true, speedBonus: true, music: false, sound: true, cats: null }; // cats: null = كل التصنيفات
  var settings = Object.assign(clone(defaults), Store.get(K.settings, {}) || {});
  (function () { var P = window.MAJLIS_PREFS && MAJLIS_PREFS(); if (!P) return; var pick = function (k, m) { return m[P[k]]; }; if (P.teams) { settings.format = String(Math.min(6, P.teams.length)); settings.names = P.teams.concat(defaults.names.slice(P.teams.length)); } settings.level = pick("level", { easy: 1, mix: 2, hard: 3 }); settings.perTeam = pick("length", { short: 2, normal: 3, long: 4 }); settings.timer = pick("time", { fast: 30, normal: 45, slow: 60 }); })(); // إعدادات المجلس
  (function () { var FT = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS(); if (FT) { var t = FT.slice(0, 6); settings.format = String(t.length); settings.names = t.concat(defaults.names.slice(t.length)); } })(); // فرق بطولة ألعاب
  (function () { var W = window.MAJLIS_WHO && MAJLIS_WHO(); if (!W) return; var t = W.names.slice(0, 6); settings.format = W.kind === "players" && t.length === 2 ? "pvp" : String(t.length); settings.names = t.concat(defaults.names.slice(t.length)); })(); // «مين بيلعب؟» من «ألعاب»
  if (["pvp", "2", "3", "4", "5", "6"].indexOf(String(settings.format)) < 0) settings.format = "2"; settings.format = String(settings.format);
  if ([1, 2, 3].indexOf(+settings.level) < 0) settings.level = 1; settings.level = +settings.level;
  settings.perTeam = Math.min(8, Math.max(1, Math.round(+settings.perTeam) || 3));
  if ([0, 30, 45, 60, 90, 120].indexOf(+settings.timer) < 0) settings.timer = 45; settings.timer = +settings.timer;
  if (settings.host !== "host") settings.host = "auto";
  if (!Array.isArray(settings.cats) || !settings.cats.length || settings.cats.some(function (c) { return !CATS.some(function (x) { return x.id === c; }); })) settings.cats = null;
  if (settings.cats && settings.cats.length >= CATS.length) settings.cats = null;
  if (!Array.isArray(settings.names)) settings.names = defaults.names.slice();
  for (var ni = 0; ni < 6; ni++) if (typeof settings.names[ni] !== "string") settings.names[ni] = defaults.names[ni];
  function saveSettings() { Store.set(K.settings, settings); }
  /* names list: the one registered on the entrance screen, else common names */
  var NM_BOYS = ["محمد", "أحمد", "عبدالله", "عبدالرحمن", "فهد", "خالد", "سلطان", "سعود", "تركي", "فيصل", "ناصر", "يوسف", "عمر", "بدر", "نواف", "عبدالعزيز"];
  var NM_GIRLS = ["نورة", "سارة", "ريم", "لمى", "هيا", "منى", "مها", "العنود", "دانة", "جود", "كادي", "ترف", "أسماء"];
  function nmShuf(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var NM_COMMON = nmShuf(NM_BOYS).concat(nmShuf(NM_GIRLS));
  function nmList() { try { var r = JSON.parse(localStorage.getItem("majlis_names") || "[]"); r = Array.isArray(r) ? r.map(function (x) { return (x == null || typeof x === "object" ? "" : String(x)).trim().slice(0, 16); }).filter(Boolean) : []; return r.length ? r : NM_COMMON; } catch (e) { return NM_COMMON; } }
  function nmChips(inputs) { var all = nmList(); return '<div class="chips namepick">' + all.map(function (c) { var used = inputs.indexOf(c) >= 0; return '<button class="chip" data-pickname="' + esc(c) + '" aria-pressed="' + used + '">' + (used ? "✓ " : "") + esc(c) + "</button>"; }).join("") + "</div>"; }
  /* pick: put the name in the first slot that is not already a listed name; pick again to clear it */
  function nmPick(slots, nm, blank) { var all = nmList(), at = slots.indexOf(nm); if (at >= 0) { slots[at] = blank(at); return; } for (var i = 0; i < slots.length; i++) if (all.indexOf(slots[i]) < 0) { slots[i] = nm; return; } slots[slots.length - 1] = nm; }

  function teamCount() { return settings.format === "pvp" ? 2 : +settings.format; }

  var view = "home", setupErr = "", modal = null;
  var game = validGame(Store.get(K.game, null));
  if (game && game.phase === "play" && game.cur) game.cur.paused = true;
  /* saved data from an older version, another tab or a manual edit must never break the page */
  function validGame(g) {
    try {
      if (!g || !Array.isArray(g.teams) || g.teams.length < 2 || !Array.isArray(g.tiles) || typeof g.turn !== "number") return null;
      if (["pick", "intro", "cover", "play", "reveal", "scores", "over"].indexOf(g.phase) < 0) return null;
      if (g.teams.length > 6 || !(g.turn >= 0) || g.tiles.some(function (t) { return !t || typeof t.n !== "number" || (t.opened && !(t.team >= 0 && t.team < g.teams.length)); })) return null;
      if (!g.settings || typeof g.settings !== "object" || !(g.total >= g.teams.length) || g.turn > g.total || !(g.start >= 0 && g.start < g.teams.length)) return null;
      if (!(g.tiebreaks >= 0 && g.tiebreaks <= 2) || !(g.specialsSeen >= 0)) return null;
      if (g.phase !== "pick" && g.phase !== "over") {
        var c = g.cur, qq = c && q(c.qid);
        if (!c || !qq || !Array.isArray(c.order) || !Array.isArray(c.start) || !Array.isArray(c.queue) || !Array.isArray(c.results)) return null;
        var perm = function (a) { return a.length === qq.items.length && a.slice().sort(function (x, y) { return x - y; }).every(function (v, i) { return v === i; }); };
        if (!perm(c.order) || !perm(c.start)) return null;
        if (!c.queue.length || c.queue.some(function (t) { return !(t >= 0 && t < g.teams.length); }) || !(c.qi >= 0 && c.qi < c.queue.length)) return null;
        if (new Set(c.queue).size !== c.queue.length) return null; // فريق مكرر بالطابور يلعب مرتين بنفس السؤال
        if ([null, "speed", "challenge", "all", "unknown", "decider"].indexOf(c.special || null) < 0) return null;
        if (!(c.limit >= 0) || !(c.timeLeft >= 0) || !(c.elapsed >= 0) || !(c.ruleLeft >= 0) || !(c.autoLeft >= 0)) return null;
        if (c.results.length > c.queue.length || c.results.some(function (r) { return !r || !(r.team >= 0 && r.team < g.teams.length) || !Array.isArray(r.order) || !perm(r.order); })) return null;
      }
      g.teams.forEach(function (t) { t.score = +t.score || 0; t.perfect = +t.perfect || 0; t.streak = +t.streak || 0; t.name = String(t.name || "فريق"); });
      if (!Array.isArray(g.used)) g.used = []; if (!Array.isArray(g.log)) g.log = [];
      return g;
    } catch (e) { return null; }
  }
  function saveGame() { if (game) Store.set(K.game, game); else Store.del(K.game); }
  saveGame();

  /* ---------- audio ---------- */
  var actx = null;
  function ac() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) {} return actx; }
  function tone(f, d, type, v, delay, f2) { if (settings.sound) U.tone(f, d, type, v || .15, delay, f2); }
  function noise(d, v, delay, freq) {
    if (!settings.sound) return; var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return; v = (v || .2) * _g; var a = ac(); if (!a) return;
    try {
      var len = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, len, a.sampleRate), data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + (delay || 0);
      s.buffer = buf; f.type = "bandpass"; f.frequency.setValueAtTime(freq || 800, t); f.frequency.exponentialRampToValueAtTime((freq || 800) * 3, t + d);
      g.gain.value = v || .2; s.connect(f); f.connect(g); g.connect(a.destination); s.start(t);
    } catch (e) {}
  }
  var SFX = {
    whoosh: function () { noise(.45, .25, 0, 400); tone(300, .4, "sine", .06, 0, 900); },
    tick: function () { tone(1400, .04, "square", .04); },
    pick: function () { tone(660, .08, "triangle", .1); },
    drop: function () { tone(520, .08, "triangle", .1); tone(780, .1, "triangle", .08, .05); },
    beep: function (hi) { tone(hi ? 1200 : 800, .14, "square", .07); },
    roll: function () { for (var i = 0; i < 22; i++) noise(.05, .12, i * (0.12 - i * .004), 2000); },
    win: function () { [523, 659, 784, 1046, 784, 1046, 1318].forEach(function (f, i) { tone(f, .3, "triangle", .16, i * .1); }); },
    mid: function () { [523, 659, 784].forEach(function (f, i) { tone(f, .25, "triangle", .13, i * .1); }); },
    wah: function () { [392, 370, 349, 311].forEach(function (f, i) { tone(f, i === 3 ? .8 : .32, "sawtooth", .07, i * .34, f * .97); }); },
    fanfare: function () { [392, 523, 659, 784, 659, 784, 1046, 1318, 1568].forEach(function (f, i) { tone(f, .32, "triangle", .15, i * .13); }); }
  };
  /* light background loop */
  var musicTimer = null, musicStep = 0, musicNext = 0;
  var PROG = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]];
  function musicTick() {
    var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return;
    var a = ac(); if (!a || !settings.music) return;
    while (musicNext < a.currentTime + .25) {
      var bar = Math.floor(musicStep / 8) % 4, beat = musicStep % 8, ch = PROG[bar];
      var t = musicNext - a.currentTime;
      try {
        var o = a.createOscillator(), g = a.createGain(), at = a.currentTime + Math.max(0, t);
        o.type = "triangle"; o.frequency.value = ch[beat % 3] * (beat >= 4 ? 2 : 1);
        g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.028 * _g, at + .01); g.gain.exponentialRampToValueAtTime(.0001, at + .28);
        o.connect(g); g.connect(a.destination); o.start(at); o.stop(at + .3);
        if (beat === 0 || beat === 4) { var b = a.createOscillator(), bg = a.createGain(); b.type = "sine"; b.frequency.value = ch[0] / 2; bg.gain.setValueAtTime(.0001, at); bg.gain.exponentialRampToValueAtTime(.06 * _g, at + .02); bg.gain.exponentialRampToValueAtTime(.0001, at + .5); b.connect(bg); bg.connect(a.destination); b.start(at); b.stop(at + .55); }
      } catch (e) {}
      musicNext += .3125; musicStep++;
    }
  }
  function setMusic(on) {
    settings.music = on; saveSettings();
    if (on) { var a = ac(); if (!a) return; musicNext = a.currentTime + .05; if (!musicTimer) musicTimer = setInterval(musicTick, 100); }
    else if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  /* ---------- game setup ---------- */
  function newGame(keepTeams) {
    var n = teamCount();
    var teams = keepTeams ? keepTeams.map(function (t, i) { return { name: t.name, color: COLORS[i], score: 0, perfect: 0 }; })
      : settings.names.slice(0, n).map(function (nm, i) { nm = (nm || "").trim(); return { name: nm || (settings.format === "pvp" ? "اللاعب " + (i + 1) : defaults.names[i]), color: COLORS[i], score: 0, perfect: 0 }; });
    var total = settings.perTeam * teams.length;
    var tilesN = Math.min(30, total + Math.max(3, Math.ceil(total * .25)));
    var tiles = []; for (var i = 1; i <= tilesN; i++) tiles.push({ n: i, opened: false, team: -1 });
    /* عدالة: بادئ عشوائي — الجولات الخاصة لا تظهر بالدور الأول، فالبادئ الثابت
       كان يعطي الفريق الثاني فرصًا خاصة أكثر (fairness/09 P1-5) */
    game = { uid: Date.now(), settings: clone(settings), teams: teams, turn: 0, start: Math.floor(Math.random() * teams.length), total: total, tiles: tiles, used: [], phase: "pick", cur: null, specialsSeen: 0, lastSpecial: null, tiebreaks: 0, log: [] };
    focusTile = 0;
  }
  function teamOfTurn(t) { return ((game.start || 0) + t) % game.teams.length; }

  function chooseSpecial() {
    var s = game.settings;
    if (window.RT_FORCE_SPECIAL !== undefined) return window.RT_FORCE_SPECIAL; // test hook
    /* عدالة البداية: لا جولة خاصة في أول دورة كاملة (كان البادئ وحده محمياً
       والبقية يتحملون سرعة/تحدي/مجهول بلا تعويض)، والمفروضة آخر المباراة
       لضمان جولة خاصة تكون مشتركة (الكل/الحسم) فلا تثقل فريقاً واحداً */
    if (!s.specials || game.turn < game.teams.length) return null;
    var remaining = game.total - game.turn;
    var force = game.specialsSeen === 0 && remaining <= 2;
    if (!force && Math.random() > .20) return null; // خاصة ٢٠٪ لا ٣٢٪ (تجربة 24)
    var opts = (force ? ["all", "decider"] : ["speed", "challenge", "all", "unknown", "decider"]).filter(function (k) { return k !== game.lastSpecial; });
    return pick(opts);
  }

  var resetArm = 0;
  function usedCount() { var u = Store.get(K.used, []); if (!Array.isArray(u)) return 0; return BANK.filter(function (x) { return u.indexOf(x.id) >= 0; }).length; }
  function pickQuestion(special, levelOverride) {
    var s = game.settings, hist = Store.get(K.used, []); if (!Array.isArray(hist)) hist = [];
    var level = levelOverride || (special === "decider" ? Math.min(3, s.level + 1) : s.level);
    var src = window.MAJLIS_PASS ? MAJLIS_PASS.scoped("rt", BANK, hist) : BANK;
    var free = function (x) { return game.used.indexOf(x.id) < 0; };
    var size = function (x) { return special === "challenge" ? x.items.length >= 6 : true; };
    var cats = Array.isArray(s.cats) && s.cats.length ? s.cats : null;
    var inCat = function (x) { return !cats || cats.indexOf(x.cat) >= 0; };
    var tries = [
      function (x) { return free(x) && size(x) && inCat(x) && x.lvl === level; },
      function (x) { return free(x) && size(x) && inCat(x) && Math.abs(x.lvl - level) <= 1; },
      function (x) { return free(x) && size(x) && inCat(x); },
      function (x) { return free(x) && inCat(x); },
      function (x) { return free(x) && size(x) && x.lvl === level; },
      function (x) { return free(x); },
      function () { return true; }
    ];
    // never repeat a question that was ever played, until the whole bank has been used; then start a new cycle
    var choose = function (onlyFresh) {
      for (var i = 0; i < tries.length; i++) {
        var pool = src.filter(tries[i]);
        if (onlyFresh) pool = pool.filter(function (x) { return hist.indexOf(x.id) < 0; });
        /* ذاكرة «شوهد» المشتركة: ما لُعب «ترتيب» بجولات (نفس البنك) أو قبل تصفير
           الدورة هنا يتراجع، والأقدم مشاهدةً يتقدّم عند الاستنفاد — لا إفراغ أبدًا */
        if (pool.length && window.ALAAB_SEEN) pool = ALAAB_SEEN.preferId(pool, "rt", function (x) { return x.id; }, 3);
        if (pool.length) return pick(pool);
      }
      return null;
    };
    var c = choose(true);
    if (!c) { hist = []; c = choose(false); }
    if (!c) return null;
    if (window.ALAAB_SEEN) ALAAB_SEEN.markId("rt", c.id);
    game.used.push(c.id); hist.push(c.id); Store.set(K.used, hist);
    return c.id;
  }

  function scrambled(n) {
    var o = []; for (var i = 0; i < n; i++) o.push(i);
    do { shuffle(o); } while (n > 2 && inversions(o) < 2);
    return o;
  }

  function openTile(idx) {
    if (game.phase !== "pick") return;
    var tile = game.tiles[idx]; if (!tile || tile.opened) return;
    var team = teamOfTurn(game.turn), special = chooseSpecial();
    tile.opened = true; tile.team = team;
    if (special) { game.specialsSeen++; game.lastSpecial = special; }
    var qid = pickQuestion(special);
    /* عدالة: الحسم ×2 لكل الفرق بنفس السؤال (كان لفريق السحب وحده بالحظ —
       fairness/09 P0-4)؛ وكـ«الكل يشارك» لا ياكل دور ساحبه */
    startRound({ team: team, tile: tile.n, special: special, qid: qid, queue: (special === "all" || special === "decider") ? game.teams.map(function (t, i) { return (team + i) % game.teams.length; }) : [team] });
  }

  function startRound(o) {
    var qq = q(o.qid), start = scrambled(qq.items.length);
    var limit = o.special === "speed" ? SPEED_TIME : (+game.settings.timer || 0);
    game.cur = { team: o.team, tile: o.tile, special: o.special, qid: o.qid, queue: o.queue, qi: 0, start: start, order: start.slice(),
      limit: limit, timeLeft: limit, elapsed: 0, ruleLeft: o.special === "unknown" ? UNKNOWN_DELAY : 0, paused: false,
      results: [], revealed: false, tiebreak: !!o.tiebreak, autoLeft: 0 };
    game.phase = "intro"; introLeft = 2;
    SFX.whoosh();
    commit();
    runIntro();
  }

  var introTimer = null, introLeft = 2;
  function runIntro() {
    clearInterval(introTimer);
    introTimer = setInterval(function () {
      if (!game || game.phase !== "intro") { clearInterval(introTimer); return; }
      introLeft--;
      if (introLeft <= 0) { clearInterval(introTimer); beginTeamTurn(); return; }
      SFX.beep(false);
      var el = document.getElementById("count"); if (el) { el.textContent = introLeft; el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; }
    }, 1000);
    SFX.beep(false);
  }

  function beginTeamTurn() {
    var c = game.cur;
    if (c.queue.length > 1) { game.phase = "cover"; }
    else { game.phase = "play"; dealAnim = true; SFX.whoosh(); }
    commit();
  }

  function startPlay() { if (game.phase !== "cover") return; var c = game.cur; c.order = c.start.slice(); c.timeLeft = c.limit; c.elapsed = 0; c.ruleLeft = c.special === "unknown" ? UNKNOWN_DELAY : 0; c.paused = false; game.phase = "play"; dealAnim = true; focusCard = 0; grabbed = false; SFX.whoosh(); commit(); }

  function submit(auto) {
    var c = game.cur; if (game.phase !== "play") return;
    var team = c.queue[c.qi], err = inversions(c.order), base = basePoints(err, c.order.length), bonus = 0;
    if (game.settings.speedBonus && err === 0 && !c.tiebreak && c.limit) {
      var eff = Math.max(0, c.elapsed - (c.special === "unknown" ? UNKNOWN_DELAY : 0)); // ثواني إخفاء القاعدة مو من وقت الحل
      bonus = eff <= c.limit / 3 ? 3 : eff <= c.limit * 2 / 3 ? 1 : 0;
    }
    var mult = c.special === "decider" ? 2 : 1;
    // ما تحسّن عن الخلطة الأصلية (أو تركها مثل ما هي) = صفر، عشان «اعتماد» بدون ترتيب ما يجيب نقاط
    var still = base > 0 && err > 0 && err >= inversions(c.start); if (still) base = 0;
    c.results.push({ team: team, order: c.order.slice(), errors: err, base: base, bonus: bonus, mult: mult, points: (base + bonus) * mult, timedOut: !!auto, still: still, el: c.elapsed || 0 });
    grabbed = false;
    if (c.qi + 1 < c.queue.length) { c.qi++; game.phase = "cover"; SFX.drop(); commit(); return; }
    game.phase = "reveal"; c.revealed = false;
    commit();
    if (game.settings.host !== "host") doRevealSoon();
  }

  var revealTimer = null;
  function doRevealSoon() { SFX.roll(); clearTimeout(revealTimer); revealTimer = setTimeout(doReveal, 900); }
  function doReveal() {
    var c = game.cur; if (!c || c.revealed || game.phase !== "reveal") return;
    c.revealed = true;
    c.results.forEach(function (r) {
      var t = game.teams[r.team];
      if (r.errors === 0) { t.streak = (t.streak || 0) + 1; t.perfect++; } else t.streak = 0;
      if (r.errors === 0 && t.streak >= 2 && !c.tiebreak) { r.streakBonus = Math.min(3, t.streak - 1); r.points += r.streakBonus; toast("🔥 " + t.name + " — " + t.streak + " ترتيب كامل ورا بعض! +" + r.streakBonus); }
      t.score += r.points;
      game.log.push({ team: r.team, qid: c.qid, points: r.points, errors: r.errors, turn: game.turn, tiebreak: c.tiebreak, el: r.el || 0 });
    });
    var best = Math.min.apply(null, c.results.map(function (r) { return r.errors; }));
    if (best === 0) { SFX.win(); confettiBurst = true; } else if (best === 1) SFX.mid(); else SFX.wah();
    c.autoLeft = game.settings.host === "host" ? 0 : 7; // كشف+شرح مختصر، والضغطة تتقدم قبلها
    revealAnim = true;
    commit();
  }

  function toScores() { if (game.phase !== "reveal" && game.phase !== "play") return; if (game.phase === "reveal" && !game.cur.revealed) return; game.phase = "scores"; if (game.cur) game.cur.autoLeft = game.settings.host === "host" ? 0 : 4; SFX.pick(); commit(); }

  function nextTurn() {
    if (game.phase !== "scores") return;
    if (game.cur && game.cur.tiebreak) { afterTiebreak(); return; }
    if (!(game.cur && (game.cur.special === "all" || game.cur.special === "decider"))) game.turn++; // «الكل يشارك»/الحسم جولة إضافية للجميع، ما تاكل دور الفريق اللي سحبها
    if (game.turn < game.total) {
      /* long matches: when every number has been opened, deal a fresh board */
      if (game.tiles.every(function (t) { return t.opened; })) {
        var start = game.tiles[game.tiles.length - 1].n, left = game.total - game.turn, nn = Math.min(30, left + Math.max(3, Math.ceil(left * .25)));
        game.tiles = []; for (var i = 1; i <= nn; i++) game.tiles.push({ n: start + i, opened: false, team: -1 });
        toast("لوحة أرقام جديدة! 🎲");
      }
      game.phase = "pick"; game.cur = null; focusTile = firstFreeTile(); commit(); return;
    }
    checkEnd();
  }

  function leaders() { var top = Math.max.apply(null, game.teams.map(function (t) { return t.score; })); return game.teams.map(function (t, i) { return t.score === top ? i : -1; }).filter(function (i) { return i >= 0; }); }
  /* (2.09/01+09) صفر بلا إنجاز = بلا فائز، وكل متوجٍ يحتاج إنجازًا محتسبًا:
     الإنجاز نقاط من جولة مكشوفة معتمدة في السجل فقط (اعتماد كما ظهر/تخطي/
     إلغاء/إنهاء مبكر لا يصنع إنجازاً). تعديل ± يُكتب صراحة في السجل قيدَ
     مضيفٍ معلنًا (adjust) ويغيّر المجموع، لكنه لا يصنع إنجازًا وحده: فريق
     صفره المحتسب لا يدخل حسمًا ولا تتويجًا ولا مركزًا أول بالشرف ولو عادل
     صاحب إنجاز أو تجاوزه بالتعديل، وصاحب الإنجاز لا يضيع تتويجه بسببه. */
  function countedPts(i) { return (game.log || []).reduce(function (sum, e) { return e && !e.adjust && e.team === i && isFinite(+e.points) ? sum + (+e.points) : sum; }, 0); }
  function adjustPts(i) { return (game.log || []).reduce(function (sum, e) { return e && e.adjust && e.team === i && isFinite(+e.points) ? sum + (+e.points) : sum; }, 0); }
  function eligible(i) { return game.teams[i].score > 0 && countedPts(i) > 0; }
  function champions() {
    var elig = game.teams.map(function (t, i) { return i; }).filter(eligible);
    if (!elig.length) return [];
    var top = Math.max.apply(null, elig.map(function (i) { return game.teams[i].score; }));
    return elig.filter(function (i) { return game.teams[i].score === top; });
  }
  function hasAchievement() { return champions().length > 0; }
  function checkEnd() {
    if (!hasAchievement()) { finish(); return; } // لا جولة حسم على صفر للجميع
    var L = champions(); // الحسم بين المؤهلين فقط، لا شبحي بتعديل
    if (L.length > 1 && game.tiebreaks < 2) {
      game.tiebreaks++;
      var qid = pickQuestion("decider", 3);
      startRound({ team: L[0], tile: 0, special: "all", qid: qid, queue: L, tiebreak: true });
      return;
    }
    finish();
  }
  function afterTiebreak() { checkEnd(); }
  function finish() { stopAll(); game.phase = "over"; game.cur = null; game.noCount = !hasAchievement(); if (!game.noCount) SFX.fanfare(); commit(); }
  function firstFreeTile() { for (var i = 0; i < game.tiles.length; i++) if (!game.tiles[i].opened) return i; return 0; }

  /* ---------- ticking ---------- */
  var ticker = null;
  function ensureTicker() { if (!ticker) ticker = setInterval(tick, 1000); }
  function stopAll() { clearInterval(introTimer); clearTimeout(revealTimer); }
  function tick() {
    if (!game || view !== "game") return;
    var c = game.cur;
    if (game.phase !== "pick") pickLeft = null;
    if (game.phase === "pick" && !modal && game.settings.host !== "host" && !pickIdle) {
      pickLeft = pickLeft == null ? PICK_TIME : pickLeft - 1;
      var pl = document.getElementById("pick-left"); if (pl) pl.textContent = Math.max(0, pickLeft);
      if (pickLeft <= 0) {
        pickLeft = null;
        if (autoRun >= 1) { pickIdle = true; render(); return; } // محد لمس شي من آخر تصرف تلقائي: ننتظرهم
        autoRun++; var free = []; game.tiles.forEach(function (t, i) { if (!t.opened) free.push(i); }); if (free.length) openTile(free[Math.floor(Math.random() * free.length)]); return;
      }
    }
    if (game.phase === "play" && c && !c.paused && !modal) {
      c.elapsed++;
      var ruleHidden = c.ruleLeft > 0; // ثواني إخفاء القاعدة لا تأكل من مؤقّت الحل (كانت تنقصه)
      if (c.ruleLeft > 0) {
        c.ruleLeft--;
        if (c.ruleLeft === 0) { SFX.whoosh(); render(); }
        else { var rl = document.getElementById("rule-left"); if (rl) rl.textContent = c.ruleLeft; }
      }
      if (c.limit && !ruleHidden) {
        c.timeLeft--;
        if (c.timeLeft <= 5 && c.timeLeft > 0) SFX.beep(c.timeLeft <= 3);
        if (c.timeLeft <= 0) {
          if (autoRun >= 1) { c.paused = true; c.idle = true; c.timeLeft = c.limit; c.elapsed = 0; c.order = c.start.slice(); c.ruleLeft = c.special === "unknown" ? UNKNOWN_DELAY : 0; commit(); return; } // الرقم انفتح لحاله ومحد لعب: نوقف ونرجّع الوقت كامل
          autoRun++; c.timeLeft = 0; SFX.beep(true); submit(true); return;
        }
        var el = document.getElementById("timer"); if (el) { el.textContent = c.timeLeft; el.classList.toggle("warn", c.timeLeft <= 10); }
      }
      saveGame();
    } else if (game.phase === "reveal" && c && c.revealed && c.autoLeft > 0 && !modal) {
      c.autoLeft--;
      var al = document.getElementById("auto-left"); if (al) al.textContent = c.autoLeft;
      if (c.autoLeft === 0) toScores();
    } else if (game.phase === "scores" && c && c.autoLeft > 0 && !modal) {
      c.autoLeft--;
      var sl = document.getElementById("auto-left"); if (sl) sl.textContent = c.autoLeft;
      if (c.autoLeft === 0) nextTurn();
    }
  }

  /* ---------- rendering ---------- */
  var focusTile = 0, focusCard = 0, grabbed = false, dealAnim = false, revealAnim = false, confettiBurst = false;
  function commit() { saveGame(); render(); }

  function strip(active) {
    var top = Math.max.apply(null, game.teams.map(function (t) { return t.score; }));
    return '<div class="strip" style="--n:' + game.teams.length + '">' + game.teams.map(function (t, i) {
      return '<div class="chipteam' + (i === active ? " on" : "") + (top > 0 && t.score === top ? " lead" : "") + '" style="--c:' + t.color + '"><span class="n">' + esc(t.name) + '</span><span class="s">' + t.score + "</span></div>";
    }).join("") + "</div>";
  }
  function topbar(info) {
    return '<div class="topbar"><div class="info">' + info + '</div><div class="top-actions">' +
      '<button class="btn ghost" data-ui="scores" title="تعديل النقاط">±<span class="lbl"> النقاط</span></button>' +
      '<button class="btn ghost" data-ui="music" title="الموسيقى (M)">' + (settings.music ? "🎵" : "🔕") + '<span class="lbl"> موسيقى</span></button>' +
      '<button class="btn ghost" data-ui="sound" title="المؤثرات" aria-label="المؤثرات الصوتية" aria-pressed="' + (settings.sound ? "true" : "false") + '">' + (settings.sound ? "🔊" : "🔇") + "</button>" +
      '<button class="btn ghost" data-ui="fullscreen" title="ملء الشاشة (F)" aria-label="ملء الشاشة">⛶</button>' +
      '<button class="btn ghost" data-ui="end" title="إنهاء">✕<span class="lbl"> إنهاء</span></button></div></div>';
  }
  function turnLabel() { var c = game.cur; if (c && c.tiebreak) return "جولة فاصلة"; return "الجولة " + (Math.floor(game.turn / game.teams.length) + 1) + " من " + game.settings.perTeam; }

  function vPick() {
    var team = teamOfTurn(game.turn), t = game.teams[team], n = game.tiles.length;
    /* جوال طولي: أعمدة أقل حتى لا تصير الأرقام شرائط ضيقة؛ --rows يحدّ ارتفاع الصف بالـCSS */
    var portrait = window.innerWidth < window.innerHeight;
    var cols = Math.min(n, Math.max(3, Math.ceil(Math.sqrt(n * (portrait ? 1 : 1.9)))));
    var rows = Math.ceil(n / cols);
    var tiles = game.tiles.map(function (x, i) {
      return '<button class="tile" data-tile="' + i + '" id="tile-' + i + '"' + (x.opened ? " disabled" : "") + ' aria-label="رقم ' + x.n + '">' + (x.opened ? '<span class="used">' + esc(game.teams[x.team].name) + "</span>" : x.n) + "</button>";
    }).join("");
    return '<section class="screen">' + topbar("<span>" + turnLabel() + "</span>") + strip(team) +
      '<div class="spot" style="--c:' + t.color + '"><span class="muted">الدور على</span><span class="who">' + esc(t.name) + '</span><span class="muted">اختاروا رقماً ليفتح سؤالكم — بعض الأرقام فيها مفاجآت 🎁</span>' + (game.settings.host !== "host" ? '<span class="muted pickcd">' + (pickIdle ? "⏸ اللعبة واقفة لين ترجعون — اختاروا رقم" : '⏱ يُفتح رقم عشوائي بعد <b id="pick-left">' + (pickLeft == null ? PICK_TIME : Math.max(0, pickLeft)) + "</b> ث") + "</span>" : "") + '</div>' +
      '<div class="board" style="--cols:' + cols + ';--rows:' + rows + '">' + tiles + "</div></section>";
  }

  function vIntro() {
    var c = game.cur, t = game.teams[c.team], sp = c.special && SPECIALS[c.special];
    var who = c.tiebreak ? "تعادل! " + c.queue.map(function (i) { return esc(game.teams[i].name); }).join(" و ") : esc(t.name);
    return '<section class="screen">' + topbar("<span>" + turnLabel() + "</span>") + strip(c.queue.length > 1 ? -1 : c.team) +
      '<div class="cover"><div class="round-no">' + (c.tiebreak ? "⚔️ جولة فاصلة — سؤال خبراء" : turnLabel() + (c.tile ? " · الرقم " + c.tile : "")) + "</div>" +
      '<div class="spot" style="--c:' + (c.queue.length > 1 ? "var(--gold)" : t.color) + '"><span class="who">' + who + "</span></div>" +
      (sp && !c.tiebreak ? '<div class="special"><b>' + sp.name + "</b><span>" + sp.desc + "</span></div>" : "") +
      '<div class="count" id="count">' + introLeft + "</div></div></section>";
  }

  function vCover() {
    var c = game.cur, t = game.teams[c.queue[c.qi]];
    return '<section class="screen">' + topbar("<span>" + turnLabel() + '</span><span class="pill sp">' + (c.tiebreak ? "جولة فاصلة" : (SPECIALS[c.special] || SPECIALS.all).name) + "</span>") + strip(c.queue[c.qi]) +
      '<div class="cover"><div class="round-no">الفريق ' + (c.qi + 1) + " من " + c.queue.length + '</div><div class="spot" style="--c:' + t.color + '"><span class="who">' + esc(t.name) + "</span></div>" +
      '<p class="subtitle" style="font-size:1.2em">جاء دوركم! بقية الفرق: لا تشوفون الشاشة ولا تتكلمون 🤐</p>' +
      '<button class="btn go huge" data-ui="start-play">جاهزين 🚀</button></div></section>';
  }

  function vPlay() {
    var c = game.cur, qq = q(c.qid), team = game.teams[c.queue[c.qi]], n = qq.items.length;
    var ruleHidden = c.ruleLeft > 0;
    var info = "<span>" + turnLabel() + '</span><span class="pill">' + cat(qq.cat).icon + " " + esc(cat(qq.cat).name) + '</span><span class="pill">' + lvlName(qq.lvl) + "</span>" +
      (c.special ? '<span class="pill sp">' + (c.tiebreak ? "جولة فاصلة" : SPECIALS[c.special].name) + "</span>" : "");
    var cards = c.order.map(function (idx, pos) {
      return '<li class="card' + (pos === focusCard ? " focus" : "") + (pos === focusCard && grabbed ? " grab" : "") + '" data-pos="' + pos + '" tabindex="-1" aria-label="' + esc(qq.items[idx][0]) + " — مكانها الحالي " + (pos + 1) + " من " + n + '">' +
        '<span class="rk">' + (pos + 1) + '</span><span class="tx">' + esc(qq.items[idx][0]) + "</span>" +
        '<span class="mv"><button data-move="' + pos + ':-1" aria-label="تحريك ' + esc(qq.items[idx][0]) + ' للأعلى"' + (pos === 0 ? " disabled" : "") + ">▲</button>" +
        '<button data-move="' + pos + ':1" aria-label="تحريك ' + esc(qq.items[idx][0]) + ' للأسفل"' + (pos === n - 1 ? " disabled" : "") + ">▼</button></span></li>";
    }).join("");
    var timer = c.limit ? '<div class="timer' + (c.timeLeft <= 10 ? " warn" : "") + '" id="timer" role="timer" aria-label="الوقت المتبقي بالثواني">' + c.timeLeft + "</div>" : "";
    var html = '<section class="screen">' + topbar(info) + strip(c.queue[c.qi]) +
      '<div class="qhead"><div class="t"><h2><span style="color:' + team.color + '">' + esc(team.name) + "</span> · " + esc(qq.title) + "</h2>" +
      '<div class="rule' + (ruleHidden ? " hidden" : "") + '">' + (ruleHidden ? '❓ طريقة الترتيب تنكشف بعد <span id="rule-left">' + c.ruleLeft + '</span> ثوانٍ… خمّنوا!' : "رتّبوها " + esc(qq.rule)) + "</div></div>" + timer + "</div>" +
      '<div class="arena"><div class="end">⬆ ' + (ruleHidden ? "؟" : esc(qq.top)) + '</div><ol class="cards' + (dealAnim ? " enter" : "") + '" id="cards" style="--n:' + n + '">' + cards + '</ol><div class="end">⬇ ' + (ruleHidden ? "؟" : esc(qq.bottom)) + "</div></div>" +
      (c.paused && c.idle ? '<p class="idle-note" role="status">😴 وقفنا اللعبة لأن محد لعب — الوقت رجع من البداية. اضغطوا «▶ كمّلوا» لما تجهزون</p>' : "") +
      '<div class="actionbar"><button class="btn go huge" data-ui="submit" id="submit-btn">اعتماد الترتيب ✅</button>' +
      (c.order.join() !== c.start.join() && !c.paused ? '<button class="btn big" data-ui="reset-order" title="إرجاع البطاقات لخلطتها الأولى">↩ الخلطة الأولى</button>' : "") +
      (c.paused ? '<button class="btn hot big" data-ui="pause">▶ كمّلوا</button>' : (c.limit ? '<button class="btn big" data-ui="pause">⏸</button>' : "")) +
      (game.settings.host === "host" ? '<button class="btn big" data-ui="skip">تخطي السؤال</button>' : "") +
      '<span class="kbd-hint">اسحب البطاقة أو استخدم ▲▼ — بالكيبورد: الأسهم للتنقل، Enter لمسك البطاقة وتحريكها</span></div></section>';
    dealAnim = false;
    return html;
  }

  function vReveal() {
    var c = game.cur, qq = q(c.qid), n = qq.items.length;
    if (!c.revealed) {
      var waitHost = game.settings.host === "host";
      return '<section class="screen">' + topbar("<span>" + turnLabel() + "</span>") + strip(-1) +
        '<div class="cover"><div class="round-no">' + esc(qq.title) + '</div><div class="spot"><span class="who">' + (waitHost ? "الإجابات معتمدة ✅" : "لحظة الحقيقة… 🥁") + "</span></div>" +
        (waitHost ? '<button class="btn hot huge" data-ui="reveal">اكشف الإجابة 🎬</button>' : '<div class="count" id="count">🥁</div>') + "</div></section>";
    }
    var single = c.results.length === 1, r0 = c.results[0];
    var correct = qq.items.map(function (it, i) {
      return '<li class="rv ok" style="animation-delay:' + (.15 + i * .18) + 's"><span class="rk">' + (i + 1) + '</span><span class="tx">' + esc(it[0]) + "</span>" + (it[1] ? '<span class="dt">' + esc(it[1]) + "</span>" : '<span></span>') + "</li>";
    }).join("");
    var exact = function (r) { return r.order.filter(function (idx, pos) { return idx === pos; }).length; };
    var detail = function (r) { // تفصيل النقاط كاملاً: الأساس والسرعة والمضاعفة والسلسلة
      return (r.still ? "ما تحسّن عن الخلطة" : errLabel(r.errors, n)) + " " + r.base + (r.bonus ? " + ⚡" + r.bonus : "") + (r.mult > 1 ? " ×2" : "") + (r.streakBonus ? " + 🔥" + r.streakBonus : "");
    };
    var left;
    if (single) {
      left = '<div class="col"><h3>ترتيب ' + esc(game.teams[r0.team].name) + " — " + exact(r0) + " من " + n + ' بمكانها</h3><ol style="--n:' + n + '">' + r0.order.map(function (idx, pos) {
        var ok = idx === pos, near = !ok && Math.abs(idx - pos) === 1;
        return '<li class="rv ' + (ok ? "ok" : near ? "near" : "no") + '" style="animation-delay:' + (pos * .1) + 's"><span class="rk">' + (pos + 1) + '</span><span class="tx">' + esc(qq.items[idx][0]) + (ok ? "" : "<small>مكانها الصحيح: " + (idx + 1) + (near ? " — قريبة!" : "") + '</small>') + '</span><span class="mk">' + (ok ? "✅" : near ? "🟡" : "❌") + "</span></li>";
      }).join("") + "</ol></div>";
    } else {
      var ranked = c.results.slice().sort(function (a, b) { return b.points - a.points || a.errors - b.errors; });
      left = '<div class="col"><h3>نتائج الفرق — من الأعلى نقاطاً</h3><ol style="--n:' + c.results.length + '">' + ranked.map(function (r, i) {
        var t = game.teams[r.team];
        return '<li class="rv ' + (r.errors === 0 ? "ok" : r.base > 0 ? "near" : "no") + '" style="animation-delay:' + (i * .15) + 's;border-inline-start:8px solid ' + t.color + '"><span class="rk">' + (r.errors === 0 ? "🏆" : r.errors === 1 ? "👌" : "😅") + '</span><span class="tx">' + esc(t.name) + "<small>" + detail(r) + " · " + exact(r) + "/" + n + " بمكانها" + (r.timedOut ? " · خلص الوقت" : "") + '</small></span><span class="dt">+' + r.points + "</span></li>";
      }).join("") + "</ol></div>";
    }
    var best = single ? r0 : null, verdict = "";
    if (single) {
      var seed = qq.id.charCodeAt(1) + game.turn; // عبارة ثابتة للجولة، ما تتغير مع إعادة الرسم
      verdict = r0.errors === 0 ? '<div class="big good">ترتيب كامل! 🎉</div>' : r0.errors === 1 ? '<div class="big mid">خطأ واحد بس! 👌</div>' : r0.base === 0 ? '<div class="big bad">' + ["ولا وحدة بمكانها تقريباً 🙈", "عكستوها؟ 😂", "الترتيب زعلان منكم 😅"][seed % 3] + "</div>" : '<div class="big ' + (r0.base >= 4 ? "mid" : "bad") + '">' + (r0.base >= 4 ? "قريب جداً! 👏" : ["قريبة… من بعيد 😅", "اللخبطة واضحة 🙃", "الترتيب له رأي ثاني 😂"][seed % 3]) + "</div>";
      verdict += '<div class="pts"><span>' + ((r0.still ? "ما تحسّن عن الخلطة" : errLabel(r0.errors, n)) + " " + r0.base) + "</span>" + (r0.bonus ? "<span>⚡ سرعة +" + r0.bonus + "</span>" : "") + (r0.mult > 1 ? "<span>🔥 الحسم ×2</span>" : "") + (r0.streakBonus ? "<span>🔥 سلسلة +" + r0.streakBonus + "</span>" : "") + (r0.timedOut ? "<span>⏰ خلص الوقت</span>" : "") + '<span class="tot">+' + r0.points + " " + ptsWord(r0.points) + "</span></div>";
    } else verdict = '<div class="big good">' + (c.tiebreak ? "نتيجة الجولة الفاصلة" : "النتائج 👥") + "</div>";
    var nextBtn = game.settings.host === "host" ? '<button class="btn go huge" data-ui="to-scores">لوحة النتائج 📊</button>' :
      '<button class="btn go huge" data-ui="to-scores">لوحة النتائج 📊 <span class="muted" style="font-size:.5em">(<span id="auto-left">' + c.autoLeft + "</span>)</span></button>";
    var html = '<section class="screen">' + topbar("<span>" + turnLabel() + "</span><span class=\"pill\">" + esc(qq.title) + "</span>") + strip(-1) +
      '<div class="verdict">' + verdict + "</div>" +
      '<div class="compare">' + left + '<div class="col correct"><h3>الترتيب الصحيح: ' + esc(qq.top) + " فوق ⬇ " + esc(qq.bottom) + ' تحت</h3><ol style="--n:' + n + '">' + correct + "</ol></div></div>" +
      '<div class="explain"><b>💡 </b>' + esc(qq.ex) + "</div>" +
      '<div class="actionbar">' + nextBtn + "</div></section>";
    revealAnim = false;
    return html;
  }

  function barsHTML() {
    /* بالنهاية الترتيب ترتيب تتويج: غير المؤهل لا يأخذ مركزًا أول ولو عادل/
       تجاوز بالمجموع المعدّل (مجموعه يبقى ظاهرًا)؛ أثناء اللعب بالمجموع */
    var champ = game.phase === "over" ? champions() : [];
    var top = champ.length ? game.teams[champ[0]].score : null;
    function rankScore(x) { return top != null && !eligible(x.i) ? Math.min(x.t.score, top - 1) : x.t.score; }
    var sorted = game.teams.map(function (t, i) { return { t: t, i: i }; })
      .sort(function (a, b) { return rankScore(b) - rankScore(a) || b.t.score - a.t.score; });
    var max = Math.max(1, Math.max.apply(null, sorted.map(function (x) { return x.t.score; }))), last = null, rank = 0;
    return '<div class="bars">' + sorted.map(function (x, k) {
      if (rankScore(x) !== last) { rank = k + 1; last = rankScore(x); }
      return '<div class="bar' + (rank === 1 && x.t.score > 0 && (top == null || eligible(x.i)) ? " lead" : "") + '" style="--c:' + x.t.color + '"><span class="r">' + rank + '</span><span class="n">' + esc(x.t.name) + '</span><span class="track"><span class="fill" style="display:block;--w:' + Math.max(3, Math.round(x.t.score / max * 100)) + '%;animation-delay:' + (k * .12) + 's"></span></span><span class="s">' + x.t.score + "</span></div>";
    }).join("") + "</div>";
  }

  function vScores() {
    var c = game.cur, step = (c.special === "all" || c.special === "decider") ? 0 : 1; // «الكل يشارك»/الحسم ما تاكل دور
    var last = !c.tiebreak && game.turn + step >= game.total;
    var nextTeam = !last && !c.tiebreak ? game.teams[teamOfTurn(game.turn + step)] : null;
    return '<section class="screen">' + topbar("<span>" + turnLabel() + "</span>") +
      '<div class="page-head" style="justify-content:center"><h2>لوحة النتائج 📊</h2></div>' + barsHTML() +
      '<div class="actionbar"><button class="btn go huge" data-ui="next">' + (nextTeam ? "الدور التالي: " + esc(nextTeam.name) + " ▶" : (hasAchievement() ? "النتيجة النهائية 🏆" : "النتيجة 🏁")) + (c.autoLeft ? ' <span class="muted" style="font-size:.5em">(<span id="auto-left">' + c.autoLeft + "</span>)</span>" : "") + "</button>" +
      '<span class="muted">باقي ' + Math.max(0, game.total - game.turn - step) + " دور</span></div></section>";
  }

  function overAwards() {
    if (!hasAchievement()) return [];
    var H = window.MAJLIS_HONOR; if (!H) return [];
    var lg = (game.log || []).filter(function (e) { return !e.tiebreak && !e.adjust; });
    var st = game.teams.map(function (t, i) {
      var run = 0, best = 0, fast = null;
      lg.filter(function (e) { return e.team === i; }).forEach(function (e) { if (e.errors === 0) { run++; if (run > best) best = run; if (e.el > 0 && (fast === null || e.el < fast)) fast = e.el; } else run = 0; });
      return { name: t.name, perfect: t.perfect || 0, streak: best, fast: fast };
    });
    var a = H.top(st, function (x) { return x.name; }, function (x) { return x.perfect; }, 0), b = H.top(st, function (x) { return x.name; }, function (x) { return x.streak; }, 1), c = H.top(st, function (x) { return x.name; }, function (x) { return x.fast; }, null, true);
    return [a && { icon: "🎯", title: "الأدق", who: a.who, note: a.v + " ترتيب كامل" }, c && { icon: "⚡", title: "الأسرع", who: c.who, note: "ترتيب كامل في " + c.v + " ث" }, b && { icon: "🔥", title: "أطول سلسلة", who: b.who, note: b.v + " ورا بعض" }].filter(Boolean);
  }
  /* إفصاح التعديل اليدوي بالنهاية: قيد مضيف معلن بالسجل، لا نقاط جولات */
  function adjustNote(top) {
    var parts = [];
    game.teams.forEach(function (t, i) {
      var adj = adjustPts(i); if (!adj) return;
      parts.push("تعديل مضيف مسجل بالسجل: " + esc(t.name) + " " + (adj > 0 ? "+" : "") + adj +
        " (نقاط جولاته المحتسبة " + countedPts(i) + ")" +
        (top != null && !eligible(i) && t.score >= top
          ? " — وصل مجموعه بالتعديل بلا نقاط جولات محتسبة فما دخل التتويج" : ""));
    });
    return parts.length ? '<p class="subtitle">' + parts.join(" · ") + "</p>" : "";
  }
  function vOver() {
    if (!hasAchievement()) {
      return '<section class="final"><div class="muted" style="font-size:1.3em">لم تُحتسب أي لعبة</div>' +
        '<div style="font-size:2em;font-weight:900">ما فيه فائز بعد</div>' +
        '<p class="subtitle">ما فيه فريق عنده نقاط جولات محتسبة موجبة — اعتماد كما ظهر/تخطي/تعديل مضيف وحده لا يصنع إنجازًا، فلا تتويج ولا حسم ولا شرف ولا جوائز ولا مؤثرات على صفر محتسب.</p>' +
        adjustNote(null) +
        '<div class="pts">' + game.teams.map(function (t) { return '<span>' + esc(t.name) + ' · ' + t.score + ' ' + ptsWord(t.score) + '</span>'; }).join("") + '</div>' +
        '<div class="row"><button class="btn go big" data-ui="continue-extra">▶ استكمال بجولة جديدة</button><button class="btn big" data-ui="rematch">🔁 إعادة المباراة</button><button class="btn big ghost" data-ui="home-clear">عودة</button></div></section>';
    }
    var L = champions(), top = game.teams[L[0]].score;
    var aw = overAwards();
    /* الشرف يرتّب بالنقاط: غير المؤهل (صفر محتسب) يُسقَّف تحت البطل حتى لا
       يأخذ مركزًا أول بمجموع معدّل، مع بقاء مجموعه الحقيقي ظاهرًا بالشاشة */
    if (window.MAJLIS_HONOR) MAJLIS_HONOR.record({ game: "rt", uid: "rt" + game.uid, team: game.settings.format !== "pvp",
      winner: L.length === 1 ? game.teams[L[0]].name : undefined,
      standings: game.teams.map(function (t, i) { return { name: t.name, score: eligible(i) ? t.score : Math.min(t.score, top - 1) }; }), awards: aw });
    return '<canvas id="confetti" aria-hidden="true"></canvas><section class="final"><div class="trophy" aria-hidden="true">🏆</div>' +
      '<div class="muted" style="font-size:1.3em">' + (L.length > 1 ? "تعادل بعد الجولات الفاصلة — الفوز مشترك" : "الفريق الفائز") + "</div>" +
      '<div class="champ">' + L.map(function (i) { return esc(game.teams[i].name); }).join(" و ") + "</div>" +
      '<div class="pts"><span class="tot">' + top + " " + ptsWord(top) + "</span><span>🎯 " + Math.max.apply(null, L.map(function (i) { return game.teams[i].perfect; })) + " ترتيب كامل</span></div>" + adjustNote(top) + barsHTML() + (window.MAJLIS_HONOR ? MAJLIS_HONOR.awardsHTML(aw) : "") +
      '<div class="row"><button class="btn go big" data-ui="rematch">مباراة جديدة بنفس الفرق 🔁</button><button class="btn big" data-ui="setup">تعديل الإعدادات</button><button class="btn big ghost" data-ui="home-clear">الصفحة الأولى</button></div></section>';
  }

  function summary() {
    var n = teamCount();
    return (settings.format === "pvp" ? "لاعب ضد لاعب" : n === 2 ? "فريقان" : n + " فرق") + " · " + (settings.perTeam === 1 ? "دور واحد" : settings.perTeam === 2 ? "دوران" : settings.perTeam + " أدوار") + " لكل فريق · مستوى " + lvlName(settings.level) + (settings.cats ? " · " + settings.cats.length + (settings.cats.length === 1 ? " تصنيف" : " تصنيفات") : "") + " · " + (settings.timer ? settings.timer + " ثانية" : "بدون مؤقت") + " · " + (settings.host === "host" ? "مع مضيف" : "تلقائي");
  }

  function vHome() {
    var resumable = game && game.phase !== "over";
    // «بيت اللعبة» الموحّد (نسخة 0.96 — MAJLIS_HOME في majlis.js)
    return '<section class="home mj-home" data-mjhome="rt"><div class="logo mj-emb" aria-hidden="true"><span>1</span><span>2</span><span>3</span><span>4</span></div>' +
      '<h1 class="title mj-title">رتّب <em>وفوز</em></h1>' +
      '<p class="subtitle mj-sub">بطاقات مبعثرة… وعليكم ترتيبها: من الأقدم للأحدث، من الأصغر للأكبر، من البداية للنهاية.</p>' +
      '<p class="rt-example" aria-hidden="true"><span>⬆ الأقدم</span><i>←</i><span>راديو</span><i>←</i><span>تلفزيون</span><i>←</i><span>جوال</span><i>←</i><span>الأحدث ⬇</span></p>' +
      MAJLIS_HOME.acts({ key: "rt", wrap: "home-stack", resume: resumable ? { a: 'data-ui="resume"', t: "كمّل المباراة" } : null,
        start: { a: 'data-ui="homestart"', cls: "start" }, more: [{ a: 'data-ui="setup"', t: "⚙️ الإعدادات" }] }) +
      "</section>";
  }

  function vSetup() {
    var s = settings, n = teamCount();
    var formats = [["pvp", "لاعب ضد لاعب"], ["2", "فريق ضد فريق"], ["3", "3 فرق"], ["4", "4 فرق"], ["5", "5 فرق"], ["6", "6 فرق"]];
    var inputs = ""; for (var i = 0; i < n; i++) inputs += '<div class="team-input"><span class="sw" style="background:' + COLORS[i] + '"></span><input id="tn-' + i + '" data-name="' + i + '" maxlength="24" value="' + esc(s.names[i]) + '" aria-label="اسم ' + (s.format === "pvp" ? "اللاعب" : "الفريق") + " " + (i + 1) + '"><button class="btn dice" data-dice="' + i + '" title="اسم عشوائي" aria-label="اسم عشوائي">🎲</button></div>';
    var who = window.MAJLIS_WHO && MAJLIS_WHO();
    var bar = MAJLIS_TABS.bar("rt", [["teams", s.format === "pvp" ? "<i>🙋</i> اللاعبين" : "<i>👥</i> الفرق"], ["level", "<i>❓</i> الأسئلة والوقت"], ["mode", "<i>🎤</i> الإدارة والإضافات"]], "tab"); // تبويبات فوق (نسخة 0.89)
    var c1 = '<div ' + MAJLIS_TABS.pane("rt", "teams", "setup-col panel") + '>' + (who ? '<div class="field">' + MAJLIS_WHO_NOTE(s.names.slice(0, n)) + "</div>" : '<div class="field"><span class="label">نظام اللعب</span><div class="chips">' +
      formats.map(function (f) { return '<button class="chip" data-format="' + f[0] + '" aria-pressed="' + (s.format === f[0]) + '">' + f[1] + "</button>"; }).join("") + "</div></div>" +
      '<div class="field"><span class="label">الأسماء</span><div class="team-inputs">' + inputs + '</div><button class="btn small" data-ui="all-funny">🎲 أسماء مضحكة للكل</button>' + nmChips(s.names.slice(0, n)) + "</div>") + "</div>";
    var c2 = '<div ' + MAJLIS_TABS.pane("rt", "level", "setup-col panel") + '><div class="field"><span class="label">مستوى الصعوبة</span><div class="chips">' +
      LEVELS.map(function (l) { return '<button class="chip" data-level="' + l.id + '" aria-pressed="' + (s.level === l.id) + '">' + l.name + "</button>"; }).join("") +
      '</div><p class="hint">' + ["", "معلومات معروفة تحتاج تفكير", "تحتاج تركيز ومعرفة جيدة", "معلومات أقل شيوعاً حتى بين المثقفين"][s.level] + "</p></div>" +
      '<div class="field"><span class="label">عدد الأدوار لكل فريق</span><div class="stepper"><button class="btn" data-ui="per-" aria-label="أقل">−</button><output>' + s.perTeam + '</output><button class="btn" data-ui="per+" aria-label="أكثر">+</button></div><p class="hint">مجموع الجولات: ' + s.perTeam * n + "</p></div>" +
      '<div class="field"><span class="label">التصنيفات</span><div class="chips">' +
      '<button class="chip" data-cat="all" aria-pressed="' + (!s.cats) + '">الكل</button>' +
      CATS.map(function (c) { var on = !s.cats || s.cats.indexOf(c.id) >= 0; var cnt = BANK.filter(function (x) { return x.cat === c.id; }).length; return '<button class="chip" data-cat="' + c.id + '" aria-pressed="' + on + '">' + c.icon + " " + esc(c.name) + ' <span class="muted">' + cnt + "</span></button>"; }).join("") +
      '</div><p class="hint">' + (s.cats ? "الأسئلة من " + s.cats.length + (s.cats.length === 1 ? " تصنيف واحد" : " تصنيفات") + " بس — لو خلصت أسئلتها بالمباراة تتوسع تلقائياً." : "كل التصنيفات مفتوحة. اضغطوا تصنيفاً لاستبعاده من المباراة.") + "</p></div>" +
      '<div class="field"><span class="label">مدة الجولة</span><div class="chips">' + [[0, "بدون مؤقت"], [30, "30 ث ⚡"], [45, "45 ث"], [60, "60 ث"], [90, "90 ث"], [120, "120 ث"]].map(function (t) { return '<button class="chip" data-timer="' + t[0] + '" aria-pressed="' + (s.timer === t[0]) + '">' + t[1] + "</button>"; }).join("") + "</div></div></div>";
    var c3 = '<div ' + MAJLIS_TABS.pane("rt", "mode", "setup-col panel") + '><div class="field"><span class="label">طريقة الإدارة</span><div class="chips">' +
      '<button class="chip" data-host="auto" aria-pressed="' + (s.host === "auto") + '">تلقائي 🤖</button><button class="chip" data-host="host" aria-pressed="' + (s.host === "host") + '">مع مضيف 🎤</button></div>' +
      '<p class="hint">' + (s.host === "host" ? "المضيف يكشف الإجابات بنفسه ويتحكم في الانتقال، ويقدر يتخطى السؤال." : "اللعبة تكشف الإجابة بعد الاعتماد وتنتقل للنتائج تلقائياً.") + "</p></div>" +
      '<div class="field"><span class="label">إضافات</span><div class="toggles">' +
      [["specials", "🎁 الجولات الخاصة", "سرعة، تحدي، الكل يشارك، المجهول، الحسم — تظهر عشوائياً"], ["speedBonus", "⚡ نقاط السرعة", "+3 أو +1 للترتيب الكامل السريع (مع المؤقت)"], ["music", "🎵 موسيقى خلفية", "خفيفة ويمكن إيقافها"], ["sound", "🔊 المؤثرات", "أصوات الكشف والتحريك والعد"]]
        .map(function (t) { return '<label class="toggle"><input type="checkbox" id="opt-' + t[0] + '" data-opt="' + t[0] + '"' + (s[t[0]] ? " checked" : "") + "><span><b>" + t[1] + "</b><small>" + t[2] + "</small></span></label>"; }).join("") + "</div></div></div>";
    return '<section class="screen"><div class="page-head"><h2>إعداد المباراة</h2></div>' +
      bar +
      '<div class="setup-body">' + c1 + c2 + c3 + "</div>" + (setupErr ? '<p class="error">' + esc(setupErr) + "</p>" : "") +
      '<div class="setup-foot"><span class="summary">' + esc(summary()) + '</span><button class="btn go huge" data-ui="start">ابدأ المباراة ▶</button></div></section>';
  }

  /* «طريقة اللعب» المصوّرة (نسخة 0.92 — MAJLIS_HOWTO في majlis.js) */
  MAJLIS_HOWTO.add("rt", {
    name: (window.ALAAB_NAME ? ALAAB_NAME("rt") : "رتّبها"), icon: "🔢", color: "#c22e1c", btn: "كيف نرتّبها؟", peek: ["🔢", "🃏", "🏆"], start: '[data-ui="homestart"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h;
      return [
        { t: "اختاروا رقم 🎲", p: "الفريق صاحب الدور يختار رقم من اللوحة، وكل رقم يفتح سؤال مختلف… وبعض الأرقام فيها مفاجآت 🎁.",
          art: h.g(4, [["✓", "w"], "2", "3", ["✓", "w"], "5", ["6", "a pop glow", 1], "7", "8", "9", ["✓", "w"], "11", "12"], "big") },
        { t: "بطاقات مخربطة + قاعدة", p: "تطلع بطاقات مبعثرة وقاعدة الترتيب، مثل: <b>من الأقدم للأحدث</b>. البطاقة الأولى فوق والأخيرة تحت.",
          art: h.v(h.p("⬇ من الأقدم للأحدث", "a", 0) + h.c("📱 الجوال", "", 0.6) + h.c("📻 الراديو", "", 0.9) + h.c("📺 التلفزيون", "", 1.2)) },
        { t: "رتّبوها واعتمدوا ✅", p: "حرّكوها بالسحب أو بأزرار <b>▲▼</b> أو بالريموت (OK يمسك البطاقة والأسهم تحرّكها)، وبعدها <b>«اعتماد الترتيب»</b>.",
          art: h.v(h.p("⬇ من الأقدم للأحدث", "a", 0) + h.r(h.p("1", "", 0.4) + h.c("📻 الراديو", "g", 0.4), "nw") + h.r(h.p("2", "", 0.8) + h.c("📺 التلفزيون", "g", 0.8), "nw") + h.r(h.p("3", "", 1.2) + h.c("📱 الجوال", "g", 1.2), "nw") + h.c("✔ ترتيب كامل!", "y pop", 2)) },
        { t: "النقاط 🏆", p: "ينكشف الترتيب الصحيح مع شرح المعلومة، وتنضاف النقاط لحالها.",
          tip: "نقاط السرعة (لو فعّلتوها ومعها مؤقت): +3 للترتيب الكامل بأول ثلث الوقت، و+1 بالثلث الثاني. وترتيبان كاملان ورا بعض يعطون نقاط سلسلة 🔥.",
          art: h.pts([["10", "ترتيب صحيح بالكامل"], ["6", "خطأ واحد (بطاقتين متبادلة)"], ["4", "قريب جداً من الصحيح"], ["2", "فيه لخبطة بس أحسن من العشوائي"], ["0", "نصف الأزواج أو أكثر غلط"]], 0) },
        { t: "الجولات الخاصة 🎁", p: "لو فعّلتوها تطلع عشوائياً وتقلب الموازين!",
          tip: "تعادل بالنهاية؟ سؤال خبراء فاصل للمتعادلين بس.",
          art: h.r(h.c("⚡ السرعة<small>25 ثانية بس</small>", "y", 0) + h.c("🧩 التحدي<small>6 بطاقات وأكثر</small>", "", 0.3) + h.c("👥 الكل يشارك<small>نفس السؤال للكل</small>", "", 0.6) + h.c("❓ المجهول<small>القاعدة بعد 8 ثواني</small>", "", 0.9) + h.c("🔥 الحسم<small>نقاط مضاعفة</small>", "rd", 1.2)) }
      ];
    }
  });

  function vModal() {
    if (!modal) return "";
    var inner = "";
    if (modal.type === "scores") {
      inner = "<h2>تعديل النقاط</h2>" + game.teams.map(function (t, i) {
        return '<div class="score-row" style="--c:' + t.color + '"><span class="n">' + esc(t.name) + '</span><button class="btn" data-sc="' + i + ':-1" aria-label="إنقاص">−</button><input id="sc-' + i + '" type="number" data-scv="' + i + '" value="' + modal.vals[i] + '" aria-label="نقاط ' + esc(t.name) + '"><button class="btn" data-sc="' + i + ':1" aria-label="زيادة">+</button></div>';
      }).join("") + '<p class="hint">التعديل ينكتب صراحة في سجل المباراة قرارَ مضيف، ولا يصنع إنجازًا وحده: التتويج يحتاج نقاط جولات محتسبة.</p><div class="actions"><button class="btn go big" data-ui="scores-save">حفظ</button><button class="btn big" data-ui="close">إلغاء</button></div>';
    } else if (modal.type === "confirm") {
      var t = { end: ["إنهاء المباراة؟", "تظهر النتيجة النهائية الحين."], skip: ["تخطي السؤال؟", "ينتقل الدور بدون نقاط لهذا السؤال."] }[modal.what];
      inner = "<h2>" + t[0] + "</h2><p>" + t[1] + '</p><div class="actions"><button class="btn go big" data-ui="confirm-yes">إيه</button><button class="btn big" data-ui="close">لا</button></div>';
    }
    return '<div class="modal-back" data-ui="backdrop"><div class="modal panel" role="dialog" aria-modal="true">' + inner + "</div></div>";
  }

  function passSync() {
    try {
      var u = Store.get(K.used, []); if (!Array.isArray(u)) u = [];
      var played = BANK.filter(function (x) { return u.indexOf(x.id) >= 0; }).length;
      window.MAJLIS_PASS && MAJLIS_PASS.sets("rt", BANK.length, BANK.length - played, { ids: BANK.map(function (q) { return q.id; }), used: u, reset: function () { Store.set(K.used, []); } });
    } catch (e) {}
  }
  function render() {
    passSync();
    try { renderInner(); } catch (err) {
      if (window.console) console.error(err);
      game = null; saveGame(); view = "home"; modal = null; renderInner(); toast("صار خلل في المباراة المحفوظة، فبدأنا من جديد");
    }
  }
  function renderInner() {
    var app = document.getElementById("app"), html, af = document.activeElement, bar = af && af.closest ? af.closest(".topbar") : null, bu = bar && !af.closest(".mj-topnav") && af.getAttribute("data-ui"); // (1.72) واقف بالشريط فوق: يبقى فيه (كان العدّاد يرجّع التركيز للأرقام كل ثانية)
    if (view === "game" && game) {
      html = { pick: vPick, intro: vIntro, cover: vCover, play: vPlay, reveal: vReveal, scores: vScores, over: vOver }[game.phase]();
    } else if (view === "setup") html = vSetup();
    else html = vHome();
    (window.MAJLIS_PAINT || function (r, h) { r.innerHTML = h; })(app, html + vModal(), view === "setup" ? "setup" : ""); // الإعدادات: تحديث جزئي (أخف على التلفزيون والتحديد يبقى)
    if (view === "game" && game) {
      if (game.phase === "pick") { var tl = document.getElementById("tile-" + focusTile); if (bar && !modal) { if (bu) { var bb = document.querySelector('.topbar [data-ui="' + bu + '"]'); if (bb) bb.focus({ preventScroll: true }); } } else if (tl && !modal) tl.focus({ preventScroll: true }); }
      if ((game.phase === "over" && hasAchievement()) || confettiBurst) { confetti(game.phase === "over" ? 9000 : 2600); confettiBurst = false; }
    }
  }

  function toast(t) { U.toast(t, { ms: 2000 }); }

  function confetti(ms) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var c = document.getElementById("confetti");
    if (!c) { c = document.createElement("canvas"); c.id = "confetti"; c.setAttribute("aria-hidden", "true"); document.body.appendChild(c); setTimeout(function () { c.remove(); }, ms + 500); }
    var ctx = c.getContext("2d"), W = c.width = innerWidth, H = c.height = innerHeight, cols = COLORS.concat(["#ffffff"]), ps = [];
    for (var i = 0; i < 170; i++) ps.push({ x: Math.random() * W, y: -Math.random() * H * .6, w: 6 + Math.random() * 8, h: 8 + Math.random() * 10, vy: 2.5 + Math.random() * 3, vx: -1.5 + Math.random() * 3, r: Math.random() * 6, vr: -.12 + Math.random() * .24, c: cols[i % cols.length] });
    var t0 = performance.now();
    (function f(now) {
      if (!c.isConnected) return;
      ctx.clearRect(0, 0, W, H);
      ps.forEach(function (p) { p.y += p.vy; p.x += p.vx; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
      if (now - t0 < ms) requestAnimationFrame(f); else ctx.clearRect(0, 0, W, H);
    })(t0);
  }

  /* ---------- moving cards ---------- */
  function move(pos, dir) {
    var c = game.cur, to = pos + dir; if (to < 0 || to >= c.order.length) return;
    var t = c.order[pos]; c.order[pos] = c.order[to]; c.order[to] = t;
    focusCard = to; SFX.tick(); commit();
    var el = document.querySelector('.card[data-pos="' + to + '"]'); if (el) el.classList.add("drop");
  }
  function moveTo(from, to) {
    var c = game.cur; if (from === to) return;
    var x = c.order.splice(from, 1)[0]; c.order.splice(to, 0, x); focusCard = to; SFX.drop(); commit();
    var el = document.querySelector('.card[data-pos="' + to + '"]'); if (el) el.classList.add("drop");
  }

  var drag = null;
  document.addEventListener("pointerdown", function (e) {
    if (view !== "game" || !game || game.phase !== "play" || modal || game.cur.paused) return;
    var card = e.target.closest(".card"); if (!card || e.target.closest("button")) return;
    var cards = Array.prototype.slice.call(document.querySelectorAll(".card"));
    var from = +card.dataset.pos, r0 = cards[0].getBoundingClientRect(), r1 = cards.length > 1 ? cards[1].getBoundingClientRect() : r0;
    drag = { el: card, from: from, to: from, startY: e.clientY, step: (r1.top - r0.top) || r0.height, cards: cards, id: e.pointerId, moved: false };
    try { card.setPointerCapture(e.pointerId); } catch (er) {}
    card.classList.add("drag", "grab");
    focusCard = from; SFX.pick();
  });
  document.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dy = e.clientY - drag.startY; if (Math.abs(dy) > 4) drag.moved = true;
    drag.el.style.transform = "translateY(" + dy + "px) scale(1.02)";
    var to = Math.max(0, Math.min(drag.cards.length - 1, drag.from + Math.round(dy / drag.step)));
    if (to !== drag.to) { drag.to = to; SFX.tick(); }
    drag.cards.forEach(function (c, i) {
      if (c === drag.el) return;
      var shift = 0;
      if (drag.from < drag.to && i > drag.from && i <= drag.to) shift = -drag.step;
      if (drag.from > drag.to && i >= drag.to && i < drag.from) shift = drag.step;
      c.style.transform = shift ? "translateY(" + shift + "px)" : "";
    });
  });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var d = drag; drag = null;
    if (d.moved && d.to !== d.from) moveTo(d.from, d.to);
    else { d.el.style.transform = ""; d.el.classList.remove("drag", "grab"); d.cards.forEach(function (c) { c.style.transform = ""; }); render(); }
  }
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);

  /* ---------- UI actions ---------- */
  function go(v) { view = v; setupErr = ""; modal = null; render(); }
  function startMatch(keep) {
    if (!keep) {
      document.querySelectorAll("[data-name]").forEach(function (i) { settings.names[+i.dataset.name] = i.value; });
      saveSettings();
      var seen = {}, dup = "";
      settings.names.slice(0, teamCount()).forEach(function (nm) { nm = (nm || "").trim(); if (nm && !dup) { if (seen[nm]) dup = nm; seen[nm] = 1; } });
      if (dup) { setupErr = "الاسم «" + dup + "» مكرر، غيّروا واحد منهم."; MAJLIS_TABS.set("rt", "teams"); view = "setup"; render(); return; }
      setupErr = "";
    }
    newGame(keep); view = "game"; ensureTicker(); if (settings.music) setMusic(true); commit();
  }
  function readScoreInputs() { document.querySelectorAll("[data-scv]").forEach(function (inp) { var v = Math.round(+inp.value); modal.vals[+inp.dataset.scv] = isFinite(v) ? Math.max(-999, Math.min(999, v)) : 0; }); }

  function ui(a, el, ev) {
    switch (a) {
      case "home": stopAll(); if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } go("home"); break; // العدّاد والموسيقى يوقفون، و«كمّل» يرجّعهم
      case "home-clear": game = null; saveGame(); stopAll(); go("home"); break;
      case "setup": go("setup"); break;
      case "howto": MAJLIS_HOWTO.open("rt"); break;
      case "reset-used":
        if (Date.now() - resetArm < 4000) { Store.set(K.used, []); resetArm = 0; toast("تم التصفير — كل الأسئلة صارت جديدة"); }
        else { resetArm = Date.now(); setTimeout(function () { if (view === "home") render(); }, 4100); }
        render(); break;
      case "homestart": if (window.MAJLIS_WHO && MAJLIS_WHO()) { startMatch(); break; } MAJLIS_TABS.set("rt", "teams"); go("setup"); break; // الأسماء من «ألعاب» → على طول
      case "quick": case "start": startMatch(); break;
      case "rematch": startMatch(game.teams); break;
      case "continue-extra": // استكمال صريح بعد صفر للجميع: جولة جديدة للكل، ولا تتويج إلا بإنجاز موجب
        if (!game || game.phase !== "over" || hasAchievement()) break;
        game.noCount = false; game.tiebreaks = 0; ensureTicker();
        startRound({ team: 0, tile: 0, special: "all", qid: pickQuestion("decider", 3), queue: game.teams.map(function (t, i) { return i; }), tiebreak: true });
        break;
      case "resume": view = "game"; ensureTicker(); if (game.phase === "intro") { introLeft = 3; runIntro(); } if (game.phase === "reveal" && !game.cur.revealed && game.settings.host !== "host") doRevealSoon(); if (settings.music) setMusic(true); render(); break;
      case "per-": settings.perTeam = Math.max(1, settings.perTeam - 1); saveSettings(); render(); break;
      case "per+": settings.perTeam = Math.min(8, settings.perTeam + 1); saveSettings(); render(); break;
      case "all-funny":
        var names = shuffle(FUNNY.slice()); for (var i = 0; i < 6; i++) settings.names[i] = names[i]; saveSettings(); render(); break;
      case "music": setMusic(!settings.music); render(); break;
      case "sound": settings.sound = !settings.sound; saveSettings(); render(); break;
      case "fullscreen": try { if (!document.fullscreenElement) { var pr = document.documentElement.requestFullscreen(); if (pr && pr.catch) pr.catch(function () {}); } else document.exitFullscreen(); } catch (er) {} break;
      case "end": modal = { type: "confirm", what: "end" }; render(); break;
      case "skip": modal = { type: "confirm", what: "skip" }; render(); break;
      case "confirm-yes":
        var w = modal.what; modal = null;
        if (w === "end") finish();
        else if (w === "skip") { game.cur.results = []; toScores(); }
        break;
      case "close": modal = null; render(); break;
      case "backdrop": if (ev.target === el) { modal = null; render(); } break;
      case "scores": if (game) { modal = { type: "scores", vals: game.teams.map(function (t) { return t.score; }) }; render(); } break;
      case "scores-save": readScoreInputs(); game.teams.forEach(function (t, i) {
        var delta = modal.vals[i] - t.score; t.score = modal.vals[i];
        /* التعديل قرار مضيف معلن: قيد صريح بالسجل، لا نقاط جولة محتسبة */
        if (delta) game.log.push({ team: i, qid: null, points: delta, errors: null, turn: game.turn, tiebreak: false, adjust: true, el: 0 });
      }); modal = null; toast("تم تعديل النقاط وانكتب بالسجل"); commit(); break;
      case "start-play": startPlay(); break;
      case "submit": submit(false); break;
      case "reset-order": if (game.phase === "play" && !game.cur.paused) { game.cur.order = game.cur.start.slice(); grabbed = false; focusCard = 0; SFX.drop(); commit(); } break;
      case "pause": game.cur.paused = !game.cur.paused; game.cur.idle = false; commit(); break;
      case "reveal": doReveal(); break;
      case "to-scores": toScores(); break;
      case "next": nextTurn(); break;
    }
  }

  var REPEATABLE = { "per-": 1, "per+": 1, scores: 0, music: 1, sound: 1 };
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-ui],[data-tile],[data-move],[data-format],[data-level],[data-timer],[data-host],[data-cat],[data-tab],[data-dice],[data-sc]");
    if (!el) return;
    /* a double-click must not press the button that appears under the cursor after the first click */
    if (e.detail > 1 && (el.dataset.tile != null || (el.dataset.ui && !REPEATABLE[el.dataset.ui]))) return;
    var d = el.dataset;
    if (d.ui) return ui(d.ui, el, e);
    if (d.tile) { focusTile = +d.tile; SFX.pick(); openTile(+d.tile); return; }
    if (d.move) { if (game.cur.paused) return; var m = d.move.split(":"); move(+m[0], +m[1]); return; }
    if (d.format) { keepNames(); settings.format = d.format; saveSettings(); render(); return; }
    if (d.level) { keepNames(); settings.level = +d.level; saveSettings(); render(); return; }
    if (d.timer != null) { keepNames(); settings.timer = +d.timer; saveSettings(); render(); return; }
    if (d.host) { keepNames(); settings.host = d.host; saveSettings(); render(); return; }
    if (d.cat) { keepNames();
      if (d.cat === "all") settings.cats = null;
      else { var cur = settings.cats ? settings.cats.slice() : CATS.map(function (c) { return c.id; });
        var at = cur.indexOf(d.cat); if (at >= 0) { if (cur.length > 1) cur.splice(at, 1); } else cur.push(d.cat);
        settings.cats = cur.length >= CATS.length ? null : cur; }
      saveSettings(); render(); return; }
    if (d.dice) { keepNames(); var used = settings.names; settings.names[+d.dice] = pick(FUNNY.filter(function (x) { return used.indexOf(x) < 0; })); saveSettings(); render(); return; }
    if (d.sc) { readScoreInputs(); var p = d.sc.split(":"); modal.vals[+p[0]] += +p[1]; var inp = document.getElementById("sc-" + p[0]); if (inp) inp.value = modal.vals[+p[0]]; return; }
  });
  // التركيز الحقيقي يمشي مع مؤشر البطاقة (بعد إعادة الرسم مباشرة، قبل ما يرجّعه majlis.js لبطاقة قديمة)
  function focusCardEl() { var li = document.querySelector('#cards .card[data-pos="' + focusCard + '"]'); if (li) try { li.focus({ preventScroll: true }); } catch (x) {} }
  function keepNames() { document.querySelectorAll("[data-name]").forEach(function (i) { settings.names[+i.dataset.name] = i.value; }); }
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el.dataset.opt) { keepNames(); if (el.dataset.opt === "music") setMusic(el.checked); else { settings[el.dataset.opt] = el.checked; saveSettings(); } render(); }
    else if (el.dataset.name) { keepNames(); saveSettings(); }
  });

  document.addEventListener("keydown", function (e) {
    var k = e.key;
    if (e.repeat && (k === "Enter" || k === " ")) { e.preventDefault(); return; }
    if (modal) {
      if (k === "Escape") { modal = null; render(); }
      else if (k === "Enter" && modal.type === "scores") { e.preventDefault(); ui("scores-save"); }
      return;
    }
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName || "")) return;
    if (k === "m" || k === "M") { setMusic(!settings.music); render(); return; }
    if (k === "f" || k === "F") { ui("fullscreen"); return; }
    if (view !== "game" || !game) return;
    var ph = game.phase;
    if (ph === "pick") {
      // زر مركّز بالشريط العلوي (± النقاط، الموسيقى، إنهاء…): Enter والأسهم له هو — كان Enter عليه يفتح رقم من اللوحة
      var onTile = e.target.closest && e.target.closest("[data-tile]");
      if (!onTile && e.target.closest && e.target.closest("button, a[href]")) return;
      if (onTile) focusTile = +onTile.dataset.tile; // وصلوا لرقم بـTab: Enter يفتح نفس الرقم المركّز عليه
      var n = game.tiles.length, cols = Math.min(n, Math.max(3, Math.ceil(Math.sqrt(n * (window.innerWidth < window.innerHeight ? 1 : 1.9))))), d = 0;
      if (k === "ArrowLeft") d = 1; else if (k === "ArrowRight") d = -1; else if (k === "ArrowDown") d = cols; else if (k === "ArrowUp") d = -cols;
      // نتخطى الأرقام المفتوحة؛ وعند طرف اللوحة نخلي السهم لتنقّل الريموت العام عشان يوصل لأزرار فوق
      if (d) { var nx = focusTile + d; while (nx >= 0 && nx < n && game.tiles[nx].opened) nx += d; if (nx >= 0 && nx < n) { e.preventDefault(); focusTile = nx; var t = document.getElementById("tile-" + nx); if (t) t.focus(); SFX.tick(); } return; }
      if (k === "Enter" || k === " ") { e.preventDefault(); if (!game.tiles[focusTile].opened) { SFX.pick(); openTile(focusTile); } }
      return;
    }
    if (ph === "play") {
      var c = game.cur; if (c.paused) { if ((k === "Enter" || k === " ") && e.target.tagName !== "BUTTON") { e.preventDefault(); ui("pause"); } return; }
      // الريموت: ▼ بعد آخر بطاقة يوصل «اعتماد الترتيب»، و▲ من الاعتماد يرجع لآخر بطاقة، و▲ فوق أول بطاقة يطلع للشريط العلوي
      // (كانت الأسهم كلها تحرّك مؤشر البطاقات بس، فاللي معه ريموت بس ما يقدر يعتمد ولا يوقف ولا ينهي)
      var last = c.order.length - 1;
      if (e.target.id === "submit-btn" && k === "ArrowUp") { e.preventDefault(); grabbed = false; focusCard = last; SFX.tick(); render(); focusCardEl(); return; }
      if (k === "ArrowDown" && e.target.closest && e.target.closest(".topbar")) { e.preventDefault(); SFX.tick(); focusCardEl(); return; }
      if (e.target.id === "submit-btn" || (e.target.closest && e.target.closest("button, a[href]") && !e.target.closest(".card"))) return;
      if (k === "ArrowUp" || k === "ArrowDown") {
        e.preventDefault(); var dir = k === "ArrowUp" ? -1 : 1;
        // ماسك بطاقة ووصلت الطرف: نفلتها ونكمّل التنقل (كان السهم ما يسوي شي ويحسب الريموت علّق)
        if (grabbed && ((dir > 0 && focusCard >= last) || (dir < 0 && focusCard <= 0))) { grabbed = false; SFX.drop(); render(); }
        if (grabbed) { move(focusCard, dir); focusCardEl(); }
        else if (dir > 0 && focusCard >= last) { var sb = document.getElementById("submit-btn"); if (sb) { sb.focus(); SFX.tick(); } }
        else if (dir < 0 && focusCard <= 0) { var tb = document.querySelector(".topbar .top-actions button"); if (tb) { tb.focus(); SFX.tick(); } }
        else { focusCard = Math.max(0, Math.min(last, focusCard + dir)); SFX.tick(); render(); focusCardEl(); }
        return;
      }
      if (k === "Enter" || k === " ") { e.preventDefault(); grabbed = !grabbed; if (grabbed) SFX.pick(); else SFX.drop(); render(); focusCardEl(); return; }
      if (k === "Escape") { grabbed = false; render(); }
      return;
    }
    if ((k === "Enter" || k === " ") && e.target.tagName !== "BUTTON") {
      e.preventDefault();
      if (ph === "cover") startPlay();
      else if (ph === "reveal") { if (!game.cur.revealed) { if (game.settings.host === "host") doReveal(); } else toScores(); }
      else if (ph === "scores") nextTurn();
    }
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && game && game.phase === "play" && game.cur && !game.cur.paused && game.cur.limit) { game.cur.paused = true; commit(); }
  });
  if (game && game.phase !== "over") ensureTicker();
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-pickname]"); if (!b || view !== "setup") return;
    keepNames(); var n = teamCount(), slots = settings.names.slice(0, n);
    nmPick(slots, b.getAttribute("data-pickname"), function (i) { return settings.format === "pvp" ? "اللاعب " + (i + 1) : defaults.names[i]; });
    for (var i = 0; i < n; i++) settings.names[i] = slots[i];
    saveSettings(); render();
  });
  render();
})();
