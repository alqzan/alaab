/* «خمّن وش هو؟» — محرك اللعبة. يدير الأدوار والوقت والنقاط بدون مقدّم. يعمل محلياً ويحفظ في localStorage. */
(function () {
  "use strict";
  var U = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */

  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} },
    raw: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    setRaw: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  };
  var K = { bank: "kh_bank_v1", game: "kh_game_v1", settings: "kh_settings_v1", used: "kh_used_v1", img: "kh_img_" };
  var CATS = window.KH_CATS, LEVELS = window.KH_LEVELS;
  var TEAM_COLORS = ["#ffb703", "#2ec4b6", "#ff5d73", "#4cc9f0"];
  var TEAM_NAMES = ["فريق النخلة", "فريق الدلة", "فريق الصقر", "فريق الهيل"];
  var ATTEMPTS = 5, QUICK_BONUS_SEC = 20, REDO_MAX = 2, PAUSE_BUDGET_SEC = 60; /* (P2-9) إعادة الدور مرتين لكل لاعب بالمباراة، والإيقاف ٦٠ث بالدور ثم استئناف تلقائي — أدوات مضيف محدودة لا صيد عنصر سهل/تفكير بلا حد */

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  /* (1.11) مذكر/مؤنث: اللاعب يتخاطب حسب اسمه (MAJLIS_G)، وفرق البطولة بالجمع («يا بنات لفّن وجيهكن») */
  function gOf(name) {
    var grp = false;
    try { var FT = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS(); if (FT && FT.indexOf(name) >= 0) grp = JSON.parse(localStorage.getItem("majlis_fam") || "{}").kind !== "players"; } catch (e) {}
    return window.MAJLIS_G ? MAJLIS_G.of(name, grp) : "m";
  }
  function gw(name, m, f, mp, fp) { return window.MAJLIS_G ? MAJLIS_G.form(gOf(name), m, f, mp, fp) : m; }
  function gVoc(name) { name = String(name == null ? "" : name); return gOf(name).length > 1 ? name.replace(/^ال(?=\S{2})/, "") : name; } // «يا بنات» بدل «يا البنات»
  function gAtt(n) { return n === 1 ? "محاولة وحدة" : n === 2 ? "محاولتين" : n + (n <= 10 ? " محاولات" : " محاولة"); }
  function curName() { var c = game && game.cur, p = c && game.players[c.player]; return p ? p.name : ""; }
  function esc(s) { return U.esc(s); } /* ALAAB_UTIL */
  function shuffle(a) { return U.shuffleInPlace(a); } /* خلط بالمكان كما كان */
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function cat(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return { id: id, name: id, icon: "❓" }; }
  function lvl(id) { for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === +id) return LEVELS[i]; return { id: 0, name: "منوّع" }; }
  function ptsWord(n) { n = Math.abs(n); return n === 1 ? "نقطة" : n === 2 ? "نقطتين" : (n >= 3 && n <= 10 ? "نقاط" : "نقطة"); }

  /* ---------- bank ---------- */
  var RECAT = window.KH_RECAT || {};
  function defaultBank() {
    var out = [];
    Object.keys(window.KH_RAW).forEach(function (c) {
      window.KH_RAW[c].forEach(function (r, i) { out.push({ id: c + "-" + (i + 1), cat: RECAT[r[0]] || c, name: r[0], emoji: r[1], syn: r[2] ? r[2].split("|") : [], lvl: r[3] }); });
    });
    return out;
  }
  var bank = Store.get(K.bank, null);
  /* bank v4: «من حياتنا السعودية» انقسمت لفئات (القهوة والضيافة، أكلاتنا الشعبية، التراث واللبس…) — ننقل عناصر البنك المحفوظ لفئتها الجديدة */
  var V4 = Store.get("kh_bank_ver", 1) < 4 && Array.isArray(bank);
  if (V4) { var nm2cat = {}; defaultBank().forEach(function (it) { nm2cat[it.name] = it.cat; }); bank.forEach(function (it) { if (it && it.cat === "saudi") it.cat = nm2cat[it.name] && nm2cat[it.name] !== "saudi" ? nm2cat[it.name] : "daily"; }); }
  if (Array.isArray(bank)) bank = bank.filter(function (it) { return it && typeof it.id === "string" && typeof it.name === "string" && it.name.trim() && CATS.some(function (c) { return c.id === it.cat; }); }).map(function (it) { it.syn = Array.isArray(it.syn) ? it.syn.map(String) : []; it.lvl = [1, 2, 3, 4].indexOf(+it.lvl) >= 0 ? +it.lvl : 2; it.emoji = String(it.emoji || "❓"); return it; });
  if (!Array.isArray(bank) || !bank.length) bank = defaultBank();
  /* bank v2 added new «تحدي العائلة» items (saudi-44 onward): give them to families who saved their own bank, once */
  if (Store.get("kh_bank_ver", 1) < 2) {
    var have = {}; bank.forEach(function (it) { have[it.id] = 1; });
    defaultBank().forEach(function (it) { var m = /^saudi-(\d+)$/.exec(it.id); if (m && +m[1] >= 44 && !have[it.id]) bank.push(it); });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 2);
  }
  /* bank v3 appended new items to every category: add them once for families with a saved bank */
  if (Store.get("kh_bank_ver", 1) < 3) {
    var OLDN = { home: 28, kitchen: 18, food: 48, animals: 46, clothes: 27, transport: 27, tech: 27, tools: 29, saudi: 76, surprise: 36 };
    var have3 = {}; bank.forEach(function (it) { have3[it.id] = 1; });
    defaultBank().forEach(function (it) { var m = /^([a-z]+)-(\d+)$/.exec(it.id); if (m && OLDN[m[1]] && +m[2] > OLDN[m[1]] && !have3[it.id]) bank.push(it); });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 3);
  }
  if (Store.get("kh_bank_ver", 1) < 4) {
    var have4 = {}; bank.forEach(function (it) { have4[it.name] = 1; });
    defaultBank().forEach(function (it) { if (!have4[it.name]) bank.push(it); });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 4);
  }
  /* bank v5 (1.13) doubled every category (new items appended after these counts): add them once for families with a saved bank — what they deleted stays deleted */
  if (Store.get("kh_bank_ver", 1) < 5) {
    var OLD5 = { home: 28, kitchen: 19, food: 62, animals: 57, clothes: 28, transport: 30, tech: 31, tools: 31, hosp: 24, folk: 26, heritage: 24, daily: 19, ramadan: 14, barr: 14, games: 13, school: 13, places: 16, surprise: 40 };
    var have5 = {}; bank.forEach(function (it) { have5[it.id] = 1; have5["n:" + it.name] = 1; });
    defaultBank().forEach(function (it) { var m = /^([a-z]+)-(\d+)$/.exec(it.id); if (m && OLD5[m[1]] && +m[2] > OLD5[m[1]] && !have5[it.id] && !have5["n:" + it.name]) bank.push(it); });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 5);
  }
  /* bank v6 (1.42): عناصر كانت بفئة غلط انتقلت لفئتها (KH_RECAT) — نفس الشي للبنك المحفوظ، بس لو العائلة ما غيّرت فئتها */
  if (Store.get("kh_bank_ver", 1) < 6) {
    var orig6 = {}; Object.keys(window.KH_RAW).forEach(function (c) { window.KH_RAW[c].forEach(function (r) { orig6[r[0]] = c; }); });
    bank.forEach(function (it) { var to = RECAT[it.name]; if (to && it.cat === orig6[it.name]) it.cat = to; });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 6);
  }
  /* bank v7 (1.44): أربع فئات جديدة (معالم العالم، جسم الإنسان، الفضاء والطقس، أشياء زمان) تنضاف للبنك المحفوظ */
  if (Store.get("kh_bank_ver", 1) < 7) {
    var NEW7 = { world: 1, body: 1, space: 1, old: 1 }, have7 = {}; bank.forEach(function (it) { have7[it.id] = 1; have7["n:" + it.name] = 1; });
    defaultBank().forEach(function (it) { var m = /^([a-z]+)-\d+$/.exec(it.id); if (m && NEW7[m[1]] && !have7[it.id] && !have7["n:" + it.name]) bank.push(it); });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 7);
  }
  /* bank v8 (تدقيق بصري 2026-12-25): إيموجي كان يصوّر شيئاً ثانياً («طاولة» 🪑) يُصحَّح في البنك المحفوظ،
     والمُعاد تسميته يتبع اسمه الجديد، والمنقول لفئة موضوعه ينتقل — بس اللي ما غيّرته العائلة بنفسها
     (الاسم والإيموجي مثل الافتراضي القديم، والفئة مثل فئة البنك الأصلية). */
  if (Store.get("kh_bank_ver", 1) < 8) {
    var FX = window.KH_FIXES || {}, orig8 = {}, defId8 = {};
    Object.keys(window.KH_RAW).forEach(function (c) { window.KH_RAW[c].forEach(function (r, i) { orig8[r[0]] = c; defId8[r[0]] = c + "-" + (i + 1); }); });
    bank.forEach(function (it) {
      var rn = FX.rename && FX.rename[it.name];
      if (rn && (it.emoji === rn[1] || (it.name === "وسادة نوم" && it.emoji === "🛏️"))) { it.name = rn[0]; it.emoji = rn[1]; it.syn = rn[2] ? rn[2].split("|") : []; }
      else if (FX.emoji && FX.emoji[it.name] && defId8[it.name] === it.id) it.emoji = FX.emoji[it.name];
      var to8 = FX.recat && FX.recat[it.name];
      if (to8 && it.cat === orig8[it.name]) it.cat = to8;
    });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 8);
  }
  /* bank v9 (موجة بصرية 2026-12-25): إيموجي مصحّح («سبورة بيضاء» ⬜ تختفي على الكريمي،
     «دومينو» 🎲 نرد)، «غواصة» 🤿 غوّاص فعلاً فأعيدت تسميتها ونُقلت للألعاب،
     و«مصعد المبنى» من النقل للبيت — بنفس حماية v8 لما غيّرته العائلة. */
  if (Store.get("kh_bank_ver", 1) < 9) {
    var FX9 = window.KH_FIXES9 || {}, orig9 = {};
    Object.keys(window.KH_RAW).forEach(function (c) { window.KH_RAW[c].forEach(function (r) { orig9[r[0]] = c; }); });
    bank.forEach(function (it) {
      var rn9 = FX9.rename && FX9.rename[it.name];
      if (rn9) { it.name = rn9[0]; it.emoji = rn9[1]; it.syn = rn9[2] ? rn9[2].split("|") : []; }
      else if (FX9.emoji && FX9.emoji[it.name]) it.emoji = FX9.emoji[it.name];
      var to9 = FX9.recat && FX9.recat[it.name];
      if (to9 && it.cat === orig9[it.name]) it.cat = to9;
    });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 9);
  }
  /* bank v10 (تدقيق جودة 2026-12-25): نسخ مكررة أُعيدت تسميتها لشيء مميز، إيموجي
     يصوّر شيئاً ثانياً صُحّح، ومرادفات مضللة/متصادمة حُذفت وأُضيفت الصحيحة —
     بس اللي ما غيّرته العائلة (الاسم والإيموجي مثل الافتراضي القديم). */
  if (Store.get("kh_bank_ver", 1) < 10) {
    var FX10 = window.KH_FIXES10 || {};
    bank.forEach(function (it) {
      var rn10 = FX10.rename && FX10.rename[it.name];
      if (rn10 && it.emoji === rn10[3]) { it.name = rn10[0]; it.emoji = rn10[1]; it.syn = rn10[2] ? rn10[2].split("|") : []; }
      else if (FX10.emoji && FX10.emoji[it.name] && it.emoji === FX10.emoji[it.name][0]) it.emoji = FX10.emoji[it.name][1];
      var rem10 = (FX10.synRemove && FX10.synRemove[it.name]) || [];
      if (rem10.length) it.syn = (it.syn || []).filter(function (s) { return rem10.indexOf(s) < 0; });
      ((FX10.synAdd && FX10.synAdd[it.name]) || []).forEach(function (s) { if (it.syn.indexOf(s) < 0) it.syn.push(s); });
    });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 10);
  }
  /* bank v11 (نفض 25): «مسبح سباق» كان بفئة معالم سعودية وهو رياضة — ينقل
     للرياضة والألعاب في البنك المحفوظ إن لم تغيّره العائلة عن فئته الأصلية. */
  if (Store.get("kh_bank_ver", 1) < 11) {
    bank.forEach(function (it) { if (it.name === "مسبح سباق" && it.cat === "places") it.cat = "games"; });
    if (Store.raw(K.bank)) Store.set(K.bank, bank);
    Store.set("kh_bank_ver", 11);
  }
  /* المتشابهات: اسم ← أسماء من نفس مجموعاته (KH_SIM)، مع عدد المجموعات المشتركة للترتيب */
  var SIM = {};
  (window.KH_SIM || []).forEach(function (g) { g.forEach(function (a) { var m = SIM[a] || (SIM[a] = {}); g.forEach(function (b) { if (b !== a) m[b] = (m[b] || 0) + 1; }); }); });
  function saveBank() { Store.set(K.bank, bank); }
  /* التلميح (درجتين، يدفع المخمّن من وقته — والسؤال بـ«إيه/لا» يبقى أساس اللعبة):
     ١) 🗣️ كلمة من العائلة: الباقين يقولون كلمة وحدة توصف الشيء (بدون اسمه ولا حروفه) — ياخذ ثلث الوقت الباقي
     ٢) 🎯 ست خيارات: واحد منها الصح ويضغط اللي يشوفه (الغلط ياخذ محاولة) — ويبقى له ١٠ ثواني بس
     (أول حرف انشال: كان يكشف الجواب من بين الخيارات. مع الخيارات: فرصة وحدة، والوقت ما يزيد أبداً) */
  var HINT_MAX = 2, HINT_OPTS = 6, HINT_LAST_SEC = 10;
  var HINT_NAME = ["", "🗣️ كلمة من العائلة", "🎯 ٦ خيارات"];
  function hintCostText(lv) { return lv === 1 ? "ثلث الوقت" : "فرصة وحدة"; }
  /* خيارات 🎯: الجواب + ٥ قريبة دلالياً دائماً، لا بعيدة واضحة (تدقيق 2026-12-25).
     الترتيب بنقاط قرب: مجموعة متشابهة (KH_SIM) ×١٠٠ (تتقدّم دائماً)، كلمة مشتركة ×٤٠، نفس الإيموجي ×٣٠،
     قرب الموضع داخل الفئة (البنك مرتب موضوعياً: الفواكه جنب بعض…) حتى ١٢، نفس المستوى ×١.
     من نفس الفئة فقط (إلا لو البنك المحفوظ ما فيه ٥ منها). ما ندخل شي يطابق الجواب
     (اسمه أو مرادفه) ولا اسماً يحوي اسم الجواب أو العكس («ثعلب»/«ثعلب الصحراء») عشان ما يصير جوابين صح. */
  function nameKey(s) { return norm(s).split(" ").map(function (w) { return w.length > 3 && w.indexOf("ال") === 0 ? w.slice(2) : w; }).join(" "); }
  function hintPool(it) {
    var sim = SIM[it.name] || {}, nm = {}, pos = {}, same = [];
    bank.forEach(function (x) { if (x.cat === it.cat) { pos[x.id] = same.length; same.push(x); } });
    var aKey = nameKey(it.name), aToks = aKey.split(" "), keys = {};
    var keyOf = function (x) { return keys[x.id] || (keys[x.id] = nameKey(x.name)); };
    /* فحص رخيص قبل matches الثقيلة: التطابق/التسامح الإملائي يحتاج أول حرف متقارب أو مرادف مشترك */
    var aForms = [it.name].concat(it.syn || []).map(function (s) { return norm(s).replace(/ /g, ""); });
    var ok = function (x) {
      if (!x || x.id === it.id || x.name === it.name || nm[x.name]) return false;
      var bKey = keyOf(x);
      if (aKey.indexOf(bKey) >= 0 || bKey.indexOf(aKey) >= 0) return false;
      var bForms = [x.name].concat(x.syn || []).map(function (s) { return norm(s).replace(/ /g, ""); });
      var near = bForms.some(function (b) { return aForms.some(function (a) { return a === b || fold(a.charAt(0)) === fold(b.charAt(0)); }); });
      if (near && (matches(x.name, it) || matches(it.name, x))) return false;
      nm[x.name] = 1; return true;
    };
    var scored = same.filter(ok).map(function (x) {
      var s = (sim[x.name] || 0) * 100;
      if (x.emoji === it.emoji) s += 30;
      if (keyOf(x).split(" ").some(function (t) { return t.length > 2 && aToks.indexOf(t) >= 0; })) s += 40;
      s += Math.max(0, 12 - Math.abs(pos[x.id] - pos[it.id]));
      if (x.lvl === it.lvl) s += 1;
      return { x: x, s: s };
    });
    shuffle(scored);
    scored.sort(function (p, q) { return q.s - p.s; });
    var out = scored.map(function (o) { return o.x; });
    if (out.length < HINT_OPTS - 1) shuffle(bank.slice()).forEach(function (x) { if (x.cat !== it.cat && ok(x)) out.push(x); });
    return out;
  }
  /* الخمسة المعروضة (موجة بصرية 2026-12-25): متى توفرت خمسة متشابهات (KH_SIM)
     فالخيارات منها حصراً — الخلط من أقرب عشرة كان يُدخل بعيدين («سد وادي نمار»
     مع «مسرح مكشوف»). النقص يُستكمل بأعلى نقاط القرب (كلمة مشتركة/إيموجي/موضع). */
  function pickOpts(it) {
    var pool = hintPool(it), sim = SIM[it.name] || {};
    var near = pool.filter(function (x) { return sim[x.name]; });
    /* داخل المتشابهات نفسها: ميل لقرب الطول وعدد الكلمات وبادئة «ال» عشان الجواب
       ما يبرز وحده أطول/أقصر بفارق واضح (تدقيق 2026-12-25: ٧٢/٢٠٢٤ توليدة قبلها)،
       مع عشوائية تبقي الخمسة تتغير كل مرة. القرب الدلالي ما يتأثر: الكل متشابهات. */
    var words = function (s) { return s.split(" ").length; };
    var chosen = near.map(function (x) {
      var s = Math.abs(x.name.length - it.name.length) + 2 * Math.abs(words(x.name) - words(it.name)) +
        ((/^ال/.test(x.name) !== /^ال/.test(it.name)) ? 2 : 0) + Math.random() * 2;
      return { x: x, s: s };
    }).sort(function (p, q) { return p.s - q.s; }).slice(0, HINT_OPTS - 1).map(function (o) { return o.x; });
    if (chosen.length < HINT_OPTS - 1) {
      var have = {}; chosen.forEach(function (x) { have[x.id] = 1; });
      pool.forEach(function (x) { if (chosen.length < HINT_OPTS - 1 && !have[x.id]) chosen.push(x); });
    }
    return chosen.map(function (x) { return x.name; }).concat(it.name);
  }
  function hintOpts(it) {
    var c = game.cur;
    if (c.hintOptsFor !== it.id || !Array.isArray(c.hintOpts)) {
      c.hintOpts = shuffle(pickOpts(it)); c.hintOptsFor = it.id;
    }
    return c.hintOpts;
  }
  function hintHTML(it, lv) {
    var out = [];
    out.push('<div class="hint-row"><b>🗣️</b> العائلة تعطيك <b>كلمة وحدة</b> توصف الشيء — بدون اسمه ولا حروفه</div>');
    if (lv >= 2) out.push('<div class="hint-row"><b>🎯</b> ' + gw(curName(), "اختار", "اختاري", "اختاروا", "اختارن") + " واحد — " + gw(curName(), "عندك", "عندك", "عندكم", "عندكن") + ' <b>فرصة وحدة</b> · كلها قريبة من الجواب من ' + cat(it.cat).icon + " «" + esc(cat(it.cat).name) + "»</div>" + '<div class="hint-opts">' + hintOpts(it).map(function (nm) { return '<button class="chip" data-act="pickopt" data-v="' + esc(nm) + '">' + esc(nm) + "</button>"; }).join("") + "</div>");
    return out.join("");
  }
  function item(id) { for (var i = 0; i < bank.length; i++) if (bank[i].id === id) return bank[i]; return null; }
  function photo(id) { return Store.raw(K.img + id); }
  /* photo shown in play: the family's own photo first, then the bundled photo pack (if enabled) */
  function packPhoto(id) { var P = window.KH_PHOTOS; return settings.photos !== false && P && P[id] ? P[id].src : null; }
  function shownPhoto(id) { return photo(id) || packPhoto(id); }

  /* ---------- answer matching ---------- */
  /* حدود المعنى (6.5): أرقام عربية تتحول لا تُحذف (سيارة١≠سيارة٢)، همزة أخيرة
     تُحذف من الطويل فقط (مساء=مسا، ماء≠ما)، «ال» لا تُنزع من الله/الآن، بدائل لهجية */
  var KH_ALIAS = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
    "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ" };
  function norm(s) {
    s = String(s || "").toLowerCase()
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); })
      .replace(/[ً-ْٰـ]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/[^ء-يa-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    if (!s) return s;
    return s.split(" ").map(function (w) {
      if (w.length >= 4) w = w.replace(/ء/g, "");
      if (KH_ALIAS[w]) return KH_ALIAS[w];
      if (["الله", "الان", "التي", "الذي", "اللذين", "اللاتي", "اللواتي"].indexOf(w) >= 0) return w;
      return w.length > 3 && w.indexOf("ال") === 0 ? w.slice(2) : w;
    }).join(" ");
  }
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    var d = []; for (var i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (var j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  /* typed=true للتخمين المكتوب فقط: يقبل «هذا جمل» باحتواء الكلمات (بلا نفي).
     خيارات الاختيار لا احتواء فيها (خيار «سمكة قرش» ما يصح لشيء «قرش») */
  function matches(guess, it, typed) {
    var g = norm(guess); if (!g) return false;
    var gs = g.replace(/ /g, ""), gt = g.split(" ");
    var NEG = ["مو", "مش", "ليس", "لا", "ما", "غير", "بدون", "مب", "مهو", "ماهو", "موب"];
    function firstOk(x, y) {
      if (x.charAt(0) === y.charAt(0)) return true;
      // زوج لهجي بأول الكلمة فقط: تلاجة/ثلاجة، دهب/ذهب، ضبي/ظبي — لا جمر/قمر
      return ["تث", "ثت", "دذ", "ذد", "ضظ", "ظض"].indexOf(x.charAt(0) + y.charAt(0)) >= 0;
    }
    return [it.name].concat(it.syn || []).some(function (c) {
      var n = norm(c); if (!n) return false;
      var ns = n.replace(/ /g, ""), nt = n.split(" ");
      if (g === n || gs === ns) return true;
      if (typed && !gt.some(function (w) { return NEG.indexOf(w) >= 0 && nt.indexOf(w) < 0; })) {
        for (var k = 0; k + nt.length <= gt.length; k++)
          if (gt.slice(k, k + nt.length).join("") === ns) return true;
      }
      // لهجتنا: برقر = برجر، تلاجة = ثلاجة… (ما لم تكن الكلمة لشيء ثاني في البنك)
      if (firstOk(gs, ns) && fold(gs) === fold(ns) && !ownedByOther(gs, it, true)) return true; // برقر=برجر، بس جمر≠قمر
      if (ns.charAt(ns.length - 1) === "ه" && gs === ns.slice(0, -1)) return false; // طيار ≠ طيارة
      if (gs.charAt(gs.length - 1) === "ه" && ns === gs.slice(0, -1)) return false; // والعكس
      if ((gs.match(/\d+/g) || []).join() !== (ns.match(/\d+/g) || []).join()) return false;
      var tol = ns.length >= 9 ? 2 : ns.length >= 5 ? 1 : 0;
      // التسامح الإملائي فقط لأخطاء الكتابة: أول حرف ثابت/لهجي، والتخمين ما يكون اسماً أو مرادفاً لشيء ثاني في البنك (سيارة ≠ طيارة)
      return tol > 0 && firstOk(gs, ns) && lev(gs, ns) <= tol && !ownedByOther(gs, it);
    });
  }
  function fold(s) { return s.replace(/[قغ]/g, "ج").replace(/ث/g, "ت").replace(/ذ/g, "د").replace(/ظ/g, "ض"); }
  function ownedByOther(gs, it, folded) {
    var key = folded ? fold(gs) : gs;
    for (var i = 0; i < bank.length; i++) {
      var b = bank[i]; if (b.id === it.id || b.name === it.name) continue;
      var cs = [b.name].concat(b.syn || []);
      for (var k = 0; k < cs.length; k++) { var x = norm(cs[k]).replace(/ /g, ""); if ((folded ? fold(x) : x) === key) return true; }
    }
    return false;
  }
  window.KH_MATCH = matches; // exposed for tests
  window.KH_TEST = { pool: hintPool, pick: pickOpts, pickOpts: pickOpts, bank: function () { return bank; } }; // خيارات 🎯 للاختبار

  /* ---------- settings ---------- */
  var defaults = {
    mode: "solo", players: ["فهد", "نورة", "سلطان", "ريم"], teamOf: [0, 1, 0, 1], teamCount: 2,
    cats: [], level: 0, rounds: 3, turnTime: 90, memTime: 6,
    double: true, surprise: true, random: false, sound: true, photos: true
  };
  var settings = Object.assign(clone(defaults), Store.get(K.settings, {}) || {});
  (function () { var P = window.MAJLIS_PREFS && MAJLIS_PREFS(); if (!P) return; var pick = function (k, m) { return m[P[k]]; }; if (P.teams) { settings.mode = "solo"; settings.players = P.teams.slice(0, 16); settings.teamOf = P.teams.map(function (x, i) { return i % 2; }); } settings.level = pick("level", { easy: 1, mix: 0, hard: 3 }); settings.rounds = pick("length", { short: 1, normal: 2, long: 3 }); settings.turnTime = pick("time", { fast: 60, normal: 90, slow: 120 }); })(); // إعدادات المجلس
  (function () { var FT = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS(); if (FT) { settings.mode = "solo"; settings.players = FT.slice(0, 16); settings.teamOf = FT.map(function (x, i) { return i % 2; }); } })(); // فرق بطولة ألعاب: كل فريق يلعب كلاعب
  if (["solo", "teams", "duel"].indexOf(settings.mode) < 0) settings.mode = "solo";
  if (!Array.isArray(settings.players)) settings.players = defaults.players.slice();
  settings.players = settings.players.map(function (x) { return String(x == null ? "" : x).slice(0, 16); }).slice(0, 16);
  if (!Array.isArray(settings.teamOf)) settings.teamOf = settings.players.map(function (x, i) { return i % 2; });
  settings.teamCount = [2, 3, 4].indexOf(+settings.teamCount) >= 0 ? +settings.teamCount : 2;
  if (!Array.isArray(settings.cats)) settings.cats = []; settings.cats = settings.cats.filter(function (c) { return CATS.some(function (x) { return x.id === c; }); });
  settings.level = [0, 1, 2, 3, 4].indexOf(+settings.level) >= 0 ? +settings.level : 0;
  settings.rounds = Math.min(10, Math.max(1, Math.round(+settings.rounds) || 3));
  settings.turnTime = [45, 60, 90, 120].indexOf(+settings.turnTime) >= 0 ? +settings.turnTime : 90;
  settings.memTime = [4, 6, 8, 10].indexOf(+settings.memTime) >= 0 ? +settings.memTime : 6;
  function saveSettings() { Store.set(K.settings, settings); }
  /* names: the list registered on the entrance screen (shared across games), else common names */
  var BOYS = ["محمد", "أحمد", "عبدالله", "عبدالرحمن", "فهد", "خالد", "سلطان", "سعود", "تركي", "فيصل", "ناصر", "يوسف", "عمر", "بدر", "نواف", "عبدالعزيز", "إبراهيم"];
  var GIRLS = ["نورة", "سارة", "ريم", "لمى", "هيا", "منى", "مها", "العنود", "دانة", "جود", "كادي", "ترف", "أسماء"];
  function shuf(a) { return U.shuffle(a); }
  var COMMON = shuf(BOYS).concat(shuf(GIRLS));
  function regNames() { try { var r = JSON.parse(localStorage.getItem("majlis_names") || "[]"); return Array.isArray(r) ? r.map(function (x) { return (x == null || typeof x === "object" ? "" : String(x)).trim().slice(0, 16); }).filter(Boolean).slice(0, 16) : []; } catch (e) { return []; } }
  // «مين بيلعب؟» من «ألعاب»: الفرق تلعب كأنها لاعبين (كل فريق دور)، والأفراد قائمة اللاعبين
  (function () { var W = window.MAJLIS_WHO && MAJLIS_WHO(); if (!W) return; var n = W.names.slice(0, 16);
    if (settings.players.join("|") !== n.join("|")) { settings.players = n; settings.teamOf = n.map(function (x, i) { return i % (settings.teamCount || 2); }); }
    if (W.kind === "teams") settings.mode = "solo"; else if (settings.mode === "duel" && n.length !== 2) settings.mode = "solo"; })();
  (function seed() { var r = regNames(), def = defaults.players.join("|"); if (r.length >= 2 && settings.players.join("|") === def) { settings.players = r.slice(); settings.teamOf = r.map(function (x, i) { return i % settings.teamCount; }); } })();

  var view = location.hash === "#bank" ? "bank" : "home", setupErr = "", modal = null, bankF = { cat: "", lvl: "", q: "" }, pendingDel = null;
  var game = validGame(Store.get(K.game, null));
  function validGame(g) {
    try {
      if (!g || !Array.isArray(g.players) || g.players.length < 2 || !g.settings || !Array.isArray(g.order)) return null;
      if (["handoff", "memorize", "ready", "guess", "result", "over"].indexOf(g.phase) < 0) return null;
      if (g.phase !== "over" && (!g.cur || !item(g.cur.itemId) || typeof g.cur.player !== "number" || !g.players[g.cur.player])) return null;
      if (!Array.isArray(g.used)) g.used = []; if (!Array.isArray(g.log)) g.log = [];
      g.players.forEach(function (p) { p.score = +p.score || 0; p.wins = +p.wins || 0; p.turns = +p.turns || 0; p.name = String(p.name || "لاعب"); });
      return g;
    } catch (e) { return null; }
  }
  if (game && game.phase === "guess") game.cur.paused = true;
  if (game && game.phase === "memorize") game.phase = "handoff";
  function saveGame() { if (game) Store.set(K.game, game); else Store.del(K.game); }
  saveGame();

  /* ---------- sound ---------- */
  function tone(f, d, type, v, delay) { if (settings.sound) U.tone(f, d, type, v || .16, delay); }
  var SFX = {
    pop: function () { tone(520, .12, "triangle", .14); tone(780, .16, "triangle", .1, .07); },
    go: function () { [440, 660, 880].forEach(function (f, i) { tone(f, .15, "square", .07, i * .09); }); },
    correct: function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, .28, "triangle", .17, i * .08); }); },
    wrong: function () { tone(200, .3, "sawtooth", .09); tone(150, .4, "sawtooth", .08, .14); },
    tick: function () { tone(1000, .05, "square", .05); },
    buzzer: function () { tone(140, .9, "sawtooth", .12); tone(110, .9, "square", .06, .05); },
    win: function () { [392, 523, 659, 784, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, .3, "triangle", .16, i * .12); }); }
  };

  var LINES = {
    correct: ["كفووو! 🔥", "يا سلام عليك! 👏", "ذيب! 🐺", "ما شاء الله عليك 🌟", "أسطورة! 😎", "صح لسانك!", "والله إنك فنان 🎨", "يا حلوك يا ذكي"],
    fail: ["راحت عليك 😅", "هاردلك 🤏", "قريبة… بس لا!", "المرة الجاية إن شاء الله", "والله صعبة ذي 😬"],
    wrong: ["لا مو هي ❌", "حاول مرة ثانية", "لا لا لا!", "مو هذي 🙈", "جرّب كلمة ثانية 🤔"],
    time: ["خلص الوقت! ⏰", "الوقت ما ينتظر أحد 😅"]
  };

  /* ---------- game setup ---------- */
  function validate() {
    var names = settings.players.map(function (n) { return n.trim(); }).filter(Boolean);
    if (names.length < 2) return "أضف لاعبين اثنين على الأقل.";
    if (settings.mode === "duel" && names.length !== 2) return "المواجهة للاعبين اثنين بس — خلّ اثنين في القائمة أو اختر نمط ثاني.";
    if (settings.mode === "teams") {
      if (settings.teamCount > names.length) return "عدد الفرق أكثر من عدد اللاعبين.";
      for (var t = 0; t < settings.teamCount; t++) if (!settings.teamOf.slice(0, names.length).some(function (x) { return x === t; })) return TEAM_NAMES[t] + " ما فيه أحد — اضغط على دائرة اللون جنب اسم اللاعب لتغيير فريقه.";
    }
    return "";
  }

  function newGame() {
    var names = settings.players.map(function (n) { return n.trim(); });
    var players = [];
    names.forEach(function (n, i) { if (n) players.push({ name: n, team: settings.mode === "teams" ? (settings.teamOf[i] || 0) % settings.teamCount : -1, score: 0, wins: 0, turns: 0 }); });
    game = {
      uid: Date.now(), settings: clone(settings), players: players,
      teams: settings.mode === "teams" ? TEAM_NAMES.slice(0, settings.teamCount).map(function (n, i) { return { name: n, color: TEAM_COLORS[i], turns: 0 }; }) : [],
      round: 1, k: 0, order: [], used: [], phase: "handoff", cur: null, log: [], lastPerformer: -1
    };
    buildOrder();
    startTurn();
  }

  function buildOrder() {
    var n = game.settings.mode === "teams" ? game.teams.length : game.players.length;
    var o = []; for (var i = 0; i < n; i++) o.push((i + game.round - 1) % n);
    if (game.settings.random) { shuffle(o); if (o.length > 1 && o[0] === game.lastPerformer) o.push(o.shift()); }
    game.order = o;
  }

  function roundFlags() {
    var s = game.settings, R = s.rounds;
    return {
      double: !!s.double && game.round === R && R >= 1,
      surprise: !!s.surprise && R >= 2 && game.round === Math.ceil(R / 2) && !(s.double && game.round === R)
    };
  }

  function performerPlayer(slot) {
    if (game.settings.mode !== "teams") return slot;
    var t = game.teams[slot];
    var members = game.players.map(function (p, i) { return p.team === slot ? i : -1; }).filter(function (i) { return i >= 0; });
    var idx;
    if (game.settings.random) {
      var minTurns = Math.min.apply(null, members.map(function (i) { return game.players[i].turns; }));
      idx = pick(members.filter(function (i) { return game.players[i].turns === minTurns; }));
    } else idx = members[t.turns % members.length];
    t.turns++;
    return idx;
  }

  var resetArm = 0;
  function usedCount() { var u = Store.get(K.used, []); if (!Array.isArray(u)) return 0; return bank.filter(function (it) { return u.indexOf(it.id) >= 0; }).length; }
  function pickItem(surprise) {
    var s = game.settings, allC = CATS.map(function (c) { return c.id; });
    var cats = surprise ? ["surprise"] : (s.cats.length ? s.cats : allC);
    var level = s.level;
    var free = function (it) { return game.used.indexOf(it.id) < 0; };
    if (s.random && !surprise) {
      var avail = bank.filter(function (it) { return cats.indexOf(it.cat) >= 0 && free(it); });
      if (avail.length) { var r = pick(avail); cats = [r.cat]; level = s.level ? s.level : r.lvl; }
    }
    var hist = Store.get(K.used, []); if (!Array.isArray(hist)) hist = [];
    var src = window.MAJLIS_PASS ? MAJLIS_PASS.scoped("kh", bank, hist) : bank;
    var tries = [
      function (it) { return cats.indexOf(it.cat) >= 0 && (!level || it.lvl === level) && free(it); },
      function (it) { return cats.indexOf(it.cat) >= 0 && free(it); },
      function (it) { return free(it); },
      function () { return true; }
    ];
    // never repeat something that was ever played, until the whole bank has been used; then start a new cycle
    var choose = function (onlyFresh) {
      for (var i = 0; i < tries.length; i++) {
        var pool = src.filter(tries[i]);
        if (onlyFresh) pool = pool.filter(function (it) { return hist.indexOf(it.id) < 0; });
        if (pool.length) return pick(pool);
      }
      return null;
    };
    var chosen = choose(true);
    if (!chosen) { hist = []; chosen = choose(false); }
    if (!chosen) return null;
    game.used.push(chosen.id); hist.push(chosen.id); Store.set(K.used, hist);
    return chosen.id;
  }

  function startTurn(keepPlayer) {
    var f = roundFlags();
    var slot = game.order[game.k];
    var p = keepPlayer != null ? keepPlayer : performerPlayer(slot);
    game.lastPerformer = slot;
    game.cur = {
      player: p, itemId: pickItem(f.surprise), attempts: ATTEMPTS, guesses: [], lastTyped: null,
      timeLeft: game.settings.turnTime, elapsed: 0, itemElapsed: 0, memLeft: game.settings.memTime,
      paused: false, pauseLeft: PAUSE_BUDGET_SEC, double: f.double, surprise: f.surprise, duelCount: 0, duelPts: 0, flash: null, result: null, feedback: null
    };
    game.phase = "handoff";
  }

  function nextPerformerName() {
    var k = game.k + 1, r = game.round;
    if (k >= game.order.length) { k = 0; r++; }
    if (r > game.settings.rounds) return null;
    if (game.settings.mode !== "teams") {
      if (k === 0 && game.settings.random) return "عشوائي 🎲";
      return game.players[game.order[k]].name;
    }
    if (k === 0 && game.settings.random) return "عشوائي 🎲";
    var slot = game.order[k], t = game.teams[slot];
    var members = game.players.filter(function (p) { return p.team === slot; });
    return game.settings.random ? t.name : members[t.turns % members.length].name + " (" + t.name + ")";
  }

  /* ---------- turn flow ---------- */
  var timerId = null;
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
  function ensureTimer() {
    if (timerId) return;
    timerId = setInterval(tick, 1000);
  }
  function tick() {
    if (!game || !game.cur || view !== "game") return;
    var c = game.cur;
    if (game.phase === "memorize") {
      c.memLeft--;
      if (c.memLeft <= 0) { startGuess(); return; } // بدء تلقائي بعد الحفظ، بلا شاشة وسيطة
      var m = document.getElementById("mem-left"); if (m) m.textContent = c.memLeft;
      var mr = document.getElementById("mem-ring"); if (mr) mr.style.setProperty("--p", c.memLeft / game.settings.memTime);
      saveGame(); return;
    }
    if (game.phase === "result" && !modal) { // النتيجة تتقدم تلقائياً بعد ٣ ثوانٍ
      c.resultLeft = (c.resultLeft == null ? 3 : c.resultLeft) - 1;
      var rl = document.getElementById("result-left"); if (rl) rl.textContent = Math.max(0, c.resultLeft);
      if (c.resultLeft <= 0) advance(); else saveGame();
      return;
    }
    if (game.phase === "guess" && c.paused && !modal && !c.pendingEnd) {
      c.pauseLeft = (c.pauseLeft == null ? PAUSE_BUDGET_SEC : c.pauseLeft) - 1;
      if (c.pauseLeft <= 0) { c.pauseLeft = 0; c.paused = false; SFX.pop(); commit(); } else saveGame();
      return;
    }
    if (game.phase !== "guess" || c.paused || modal) return;
    c.timeLeft--; c.elapsed++; c.itemElapsed++;
    if (c.timeLeft <= 5 && c.timeLeft > 0) SFX.tick();
    if (c.timeLeft <= 0) { c.timeLeft = 0; SFX.buzzer(); endTurn("time"); return; }
    var el = document.getElementById("time-left"); if (el) el.textContent = c.timeLeft;
    var ring = document.getElementById("ring");
    if (ring) { ring.style.setProperty("--p", c.timeLeft / game.settings.turnTime); ring.classList.toggle("warn", c.timeLeft <= 10); }
    saveGame();
  }

  var ACT_PHASE = { peek: "handoff", memdone: "memorize", start: "ready", pause: "guess", guess: "guess", "quick-wrong": "guess", "quick-right": "guess", spoken: "guess", check: "guess", "judge-yes": "guess", "judge-no": "guess", "judge-vote": "guess", object: "guess", "vote-done": "guess", skip: "guess", redo: "guess", next: "result", "accept-end": "guess" };
  function act(name, el) {
    var c = game && game.cur;
    if (!game || (ACT_PHASE[name] && game.phase !== ACT_PHASE[name])) return;
    if ((name === "vote-done" && (!modal || modal.type !== "vote")) || (name === "confirm-yes" && (!modal || modal.type !== "confirm"))) return;
    if ((name === "judge-yes" || name === "judge-no" || name === "judge-vote") && (!modal || modal.type !== "judge")) return;
    switch (name) {
      case "peek": game.phase = "memorize"; c.memLeft = game.settings.memTime; c.flash = null; SFX.pop(); ensureTimer(); commit(); break;
      case "memdone": startGuess(); break; // حفظناها = بدء فوري
      case "start": startGuess(); break;
      case "pause": if (!c.paused && !(c.pauseLeft > 0)) break; c.paused = !c.paused; commit(); break;
      case "hint":
        if (game.phase === "guess" && !c.paused && !c.pendingEnd && (c.hintFor !== c.itemId || (c.hintN || 1) < HINT_MAX)) {
          c.hintN = c.hintFor === c.itemId ? (c.hintN || 1) + 1 : 1; c.hintFor = c.itemId;
          if (c.hintN >= 2) { c.timeLeft = Math.min(c.timeLeft, HINT_LAST_SEC); c.attempts = Math.min(c.attempts, 1); c.feedback = null; /* «باقي لك ٣ محاولات» صار غلط: باقي فرصة وحدة */ } else c.timeLeft = Math.max(1, Math.ceil(c.timeLeft * 2 / 3)); SFX.pop(); commit();
        }
        break;
      case "guess": modal = { type: "guess" }; render(); var gi = document.getElementById("guess-input"); if (gi) gi.focus(); break;
      case "spoken": modal = { type: "judge" }; render(); break;
      // زر سريع (نسخة 0.90): المخمّن قال جواب بصوت وطلع غلط — ضغطة وحدة تنقص محاولة بدل «خمّن» ← «قلتها بصوت» ← «غلط»
      case "quick-wrong": if (!c.paused && !c.pendingEnd) wrong(null, false); break;
      // زر سريع (نسخة 0.97): قالها بصوت وطلعت صح — ضغطة وحدة بدل «خمّن» ← «قلتها بصوت» ← «صح ✅»
      case "quick-right": if (game.phase === "guess" && !c.paused && !c.pendingEnd) correct(null); break;
      case "pickopt": if (game.phase === "guess" && !c.paused && !c.pendingEnd) { var ov = el.getAttribute("data-v") || ""; if (c.guesses.indexOf(ov) >= 0) return; if (matches(ov, item(c.itemId))) correct(ov); else wrong(ov, false); } break;
      case "check":
        var v = (document.getElementById("guess-input") || {}).value || "";
        if (!v.trim()) return;
        modal = null;
        if (matches(v, item(c.itemId), true)) correct(v.trim());
        else wrong(v.trim(), true);
        break;
      case "judge-yes": modal = null; correct(null); break;
      case "judge-no": modal = null; wrong(null, false); break;
      case "judge-vote": modal = { type: "vote", ctx: "judge", votes: {} }; render(); break;
      case "object": modal = { type: "vote", ctx: "object", votes: {} }; render(); break;
      case "vote-done": finishVote(); break;
      case "skip": modal = { type: "confirm", what: "skip" }; render(); break;
      case "redo": if (((game.redos || {})[c.player] || 0) >= REDO_MAX) break; modal = { type: "confirm", what: "redo" }; render(); break;
      case "end": modal = { type: "confirm", what: "end" }; render(); break;
      case "confirm-yes":
        var w = modal.what; modal = null;
        if (w === "skip") { if (game.settings.mode === "duel") duelNext("pass"); else endTurn("skip"); }
        else if (w === "redo") { game.redos = game.redos || {}; if ((game.redos[c.player] || 0) >= REDO_MAX) { render(); break; } game.redos[c.player] = (game.redos[c.player] || 0) + 1; startTurn(c.player); SFX.pop(); commit(); }
        else if (w === "end") finishGame();
        break;
      case "next": advance(); break;
      case "accept-end": acceptEnd(); break;
      case "board": modal = { type: "board" }; render(); break;
    }
  }

  function voters() {
    var c = game.cur;
    // يصوّت الكل غير المخمّن (فريقه والخصم) — لو صوّت الخصم بروحه صار هو الحكم على نفسه
    return game.players.map(function (p, i) { return i; }).filter(function (i) { return i !== c.player; });
  }

  function finishVote() {
    var vs = modal.votes, yes = 0, no = 0;
    Object.keys(vs).forEach(function (k) { if (vs[k] === true) yes++; else if (vs[k] === false) no++; });
    if (!yes && !no) return;
    var ctx = modal.ctx; modal = null;
    var ok = yes >= no; // التعادل لصالح المخمّن
    if (ctx === "object") {
      if (ok) { game.cur.attempts++; game.cur.guesses.pop(); game.cur.pendingEnd = false; game.cur.paused = false; correct(game.cur.lastTyped); }
      else if (game.cur.pendingEnd) { game.cur.lastTyped = null; acceptEnd(); }
      else { game.cur.feedback = { text: "العائلة قالت: غلط 🗳️", cls: "bad" }; game.cur.lastTyped = null; commit(); }
    } else { if (ok) correct(null); else wrong(null, false); }
  }

  function correct(text) {
    var c = game.cur, p = game.players[c.player];
    var attemptNo = ATTEMPTS - c.attempts + 1;
    var base = attemptNo === 1 ? 15 : 10, hints = c.hintFor === c.itemId ? (c.hintN || 1) : 0;
    var bonus = c.itemElapsed <= QUICK_BONUS_SEC && !hints ? 5 : 0, cost = 0; // التلميح يدفع من الوقت، والنقاط كاملة (بس بدون مكافأة السرعة)
    /* (2.10 متعة) مكافأة صعوبة: الشيء الصعب كان يساوي السهل نقاطًا فتصير
       قرعة العنصر حظًا صافيًا. صعب +5 وتحدي العائلة +10، والسهل/المتوسط كما هما. */
    var it0 = item(c.itemId), diff = it0 && it0.lvl >= 4 ? 10 : it0 && it0.lvl === 3 ? 5 : 0;
    var mult = c.double ? 1.5 : 1; // أخيرة ×١٫٥ لا ×٢ (تجربة 24)
    var total = Math.round((base + bonus + diff) * mult);
    p.score += total; p.wins++;
    game.log.push({ player: c.player, item: c.itemId, points: total, round: game.round, secs: c.itemElapsed, a: attemptNo });
    var breakdown = { base: base, bonus: bonus, diff: diff, mult: mult, total: total, attemptNo: attemptNo, secs: c.itemElapsed, hint: cost };
    SFX.correct();
    if (game.settings.mode === "duel") { c.duelCount++; c.duelPts += total; duelNext("correct", breakdown); return; }
    endTurn("correct", breakdown);
  }

  function wrong(text, typed) {
    var c = game.cur;
    c.attempts--;
    c.guesses.push(text || "؟");
    c.lastTyped = typed ? text : null;
    SFX.wrong();
    shakeNext = true;
    if (c.attempts <= 0) {
      if (typed) { c.pendingEnd = true; c.paused = true; c.feedback = { text: "خلصت المحاولات 💔 — إذا تشوفون إنها صح اعترضوا", cls: "bad" }; commit(); return; }
      acceptEnd(); return;
    }
    c.feedback = { text: pick(LINES.wrong) + " — باقي " + gw(curName(), "لك", "لك", "لكم", "لكن") + " " + gAtt(c.attempts), cls: "bad" };
    commit();
  }

  function startGuess() {
    var c = game.cur; game.phase = "guess"; c.paused = false; SFX.go(); ensureTimer(); commit();
  }
  function acceptEnd() {
    var c = game.cur; c.pendingEnd = false; c.paused = false;
    if (game.settings.mode === "duel") duelNext("attempts"); else endTurn("attempts");
  }

  function duelNext(why, breakdown) {
    var c = game.cur, prev = item(c.itemId);
    c.flash = { why: why, name: prev ? prev.name : "", pts: breakdown ? breakdown.total : 0 };
    c.itemId = pickItem(c.surprise);
    c.attempts = ATTEMPTS; c.guesses = []; c.lastTyped = null; c.itemElapsed = 0; c.feedback = null;
    game.phase = "handoff";
    commit();
  }

  function endTurn(reason, breakdown) {
    var c = game.cur, p = game.players[c.player];
    p.turns++;
    c.result = { reason: reason, breakdown: breakdown || null, line: pick(reason === "correct" ? LINES.correct : reason === "time" ? LINES.time : LINES.fail) };
    if (game.settings.mode === "duel" && reason === "time") c.result.line = c.duelCount ? (c.duelCount + " أشياء في " + game.settings.turnTime + " ثانية! 🔥") : pick(LINES.fail);
    if (reason !== "correct" && reason !== "time") SFX.wrong();
    game.phase = "result"; c.resultLeft = 3; ensureTimer();
    commit();
  }

  function advance() {
    var willEnd = game.k + 1 >= game.order.length && game.round + 1 > game.settings.rounds;
    game.k++;
    if (game.k >= game.order.length) {
      game.k = 0; game.round++;
      if (game.round > game.settings.rounds) { finishGame(); return; }
      buildOrder();
    }
    startTurn();
    commit();
  }

  function finishGame() { stopTimer(); game.phase = "over"; SFX.win(); commit(); }

  /* ---------- rendering ---------- */
  var shakeNext = false;
  function commit() { saveGame(); render(); }

  function itemVisual(it, cls) {
    var ph = shownPhoto(it.id);
    return ph ? '<img class="big-photo ' + (cls || "") + '" src="' + ph + '" alt="صورة الشيء" decoding="async">' : '<div class="big-emoji ' + (cls || "") + '" aria-hidden="true">' + (it.emoji || "❓") + "</div>";
  }

  function rankedPlayers() { return game.players.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) { return b.p.score - a.p.score || b.p.wins - a.p.wins; }); }
  function rankedTeams() {
    return game.teams.map(function (t, i) {
      var ms = game.players.filter(function (p) { return p.team === i; });
      return { t: t, i: i, score: ms.reduce(function (s, p) { return s + p.score; }, 0), wins: ms.reduce(function (s, p) { return s + p.wins; }, 0), members: ms };
    }).sort(function (a, b) { return b.score - a.score || b.wins - a.wins; });
  }
  function withRanks(list, key) { var last = null, r = 0; return list.map(function (x, k) { var s = key(x); if (s !== last) { r = k + 1; last = s; } x.rank = r; return x; }); }

  function boardHTML(compact) {
    var cur = game.cur ? game.cur.player : -1, html = "";
    if (game.settings.mode === "teams") {
      withRanks(rankedTeams(), function (x) { return x.score; }).forEach(function (x) {
        var mine = cur >= 0 && game.players[cur].team === x.i;
        html += '<div class="lb-row lb-team' + (mine ? " me" : "") + '" style="--team:' + x.t.color + '">' + (compact ? "" : '<span class="r">' + x.rank + "</span>") + '<span class="n">' + esc(compact ? x.t.name.replace("فريق ", "") : x.t.name) + (compact ? "" : ' <small>✓' + x.wins + "</small>") + '</span><span class="s">' + x.score + "</span></div>";
        if (!compact) html += '<div class="lb-members">' + x.members.map(function (p) { return esc(p.name) + " " + p.score; }).join(" · ") + "</div>";
      });
    } else {
      withRanks(rankedPlayers(), function (x) { return x.p.score; }).forEach(function (x) {
        html += '<div class="lb-row' + (x.i === cur ? " me" : "") + '">' + (compact ? "" : '<span class="r">' + x.rank + "</span>") + '<span class="n">' + (compact ? x.rank + ". " : "") + esc(x.p.name) + (compact ? "" : ' <small>✓' + x.p.wins + "</small>") + '</span><span class="s">' + x.p.score + "</span></div>";
      });
    }
    return html;
  }

  function topbar() {
    var c = game.cur, s = game.settings, it = c && item(c.itemId);
    var info = '<span>الجولة ' + Math.min(game.round, s.rounds) + " من " + s.rounds + "</span>";
    if (c && c.double) info += '<span class="pill hot">🔥 الجولة الأخيرة ×١٫٥</span>';
    if (c && c.surprise) info += '<span class="pill surprise">🎉 جولة المفاجأة</span>';
    if (s.random) info += '<span class="pill">🎲 عشوائي</span>';
    if (it && (game.phase === "guess" || game.phase === "ready" || game.phase === "result")) info += '<span class="pill">' + cat(it.cat).icon + " " + esc(cat(it.cat).name) + "</span>";
    return '<div class="topbar"><div class="info">' + info + "</div>" +
      '<div class="top-actions"><button class="btn ghost" data-act="board" title="الترتيب">🏆<span class="lbl"> الترتيب</span></button>' +
      '<button class="btn ghost" data-ui="fullscreen" title="ملء الشاشة">⛶<span class="lbl"> ملء الشاشة</span></button>' +
      '<button class="btn ghost" data-ui="sound" title="الصوت" aria-label="الصوت" aria-pressed="' + (settings.sound ? "true" : "false") + '">' + (settings.sound ? "🔊" : "🔇") + "</button>" +
      '<button class="btn ghost" data-act="end" title="إنهاء">✕<span class="lbl"> إنهاء</span></button></div></div>';
  }

  function vGame() {
    var c = game.cur, s = game.settings, p = game.players[c.player], it = item(c.itemId);
    var who = esc(p.name) + (s.mode === "teams" ? '<small>' + esc(game.teams[p.team].name) + "</small>" : "");
    var stage = "", actions = "";
    if (!it) { stage = '<p class="instr">ما فيه أشياء كفاية في البنك.</p>'; actions = '<button class="btn go big" data-act="end">إنهاء</button>'; }
    else if (game.phase === "handoff") {
      var flash = "";
      if (c.flash) flash = c.flash.why === "correct" ? '<div class="feedback good pop">✅ صح! +' + c.flash.pts + " — كمّل!</div>"
        : '<div class="feedback bad">' + (c.flash.why === "pass" ? "⏭ باص" : "💔 خلصت المحاولات") + " — كانت: " + esc(c.flash.name) + "</div>";
      var banner = (!c.flash && game.k === 0 && (c.double || c.surprise)) ? '<div class="banner ' + (c.double ? "hot" : "surprise") + ' pop">' + (c.double ? "🔥 الجولة الأخيرة! النقاط ×١٫٥" : "🎉 جولة المفاجأة! أشياء غريبة وغير متوقعة") + "</div>" : "";
      stage = banner + flash + '<div class="peek-icon" aria-hidden="true">🙈</div><div class="who"><small>الدور على</small>' + who + "</div>" +
        '<p class="instr">يا ' + esc(gVoc(p.name)) + " " + gw(p.name, "لف وجهك", "لفّي وجهك", "لفّوا وجيهكم", "لفّن وجيهكن") + " عن الشاشة! والباقين اضغطوا «وريني» 👀</p>" +
        (s.mode === "duel" && c.elapsed ? '<p class="muted">باقي من وقتك ' + c.timeLeft + " ثانية · ✅ " + c.duelCount + "</p>" : "");
      actions = '<button class="btn go huge" data-act="peek">وريني 👀</button>';
    } else if (game.phase === "memorize") {
      stage = itemVisual(it, "pop") + '<div class="item-name pop">' + esc(it.name) + "</div>" +
        '<div class="ring mem-ring" id="mem-ring" style="--p:' + (c.memLeft / s.memTime) + '"><span id="mem-left">' + c.memLeft + "</span></div>" +
        '<p class="instr warn">احفظوها بسرعة! 🤫 لا أحد يقولها</p>';
      actions = '<button class="btn yes huge" data-act="memdone">حفظناها ✅</button>';
    } else if (game.phase === "ready") {
      stage = '<div class="peek-icon" aria-hidden="true">✅</div><div class="who"><small>اختفت! ' + gw(p.name, "التفت", "التفتي", "التفتوا", "التفتن") + " للشاشة يا</small>" + who + "</div>" +
        '<p class="instr">' + gw(p.name, "اسأل", "اسألي", "اسألوا", "اسألن") + " أسئلة جوابها «إيه» أو «لا» بس. " + gw(p.name, "عندك", "عندك", "عندكم", "عندكن") + " " + ATTEMPTS + " محاولات و" + (s.mode === "duel" ? c.timeLeft : s.turnTime) + " ثانية" + (s.mode === "duel" ? " لأكبر عدد من الأشياء" : "") + ".</p>";
      actions = '<button class="btn go huge" data-act="start">يلا نبدأ ⏱</button>';
    } else if (game.phase === "guess") {
      var hearts = ""; for (var i = 0; i < ATTEMPTS; i++) hearts += '<span class="' + (i < c.attempts ? "" : "off") + '">❤️</span>';
      stage = '<div class="who" style="font-size:clamp(22px,4vh,44px)">' + esc(p.name) + (s.mode === "duel" ? " · ✅ " + c.duelCount : "") + "</div>" +
        '<div class="ring' + (c.timeLeft <= 10 ? " warn" : "") + (c.paused ? " paused" : "") + '" id="ring" style="--p:' + (c.timeLeft / s.turnTime) + '"><span id="time-left">' + (c.paused && !c.pendingEnd ? "⏸ متوقف" : c.timeLeft) + "</span></div>" +
        '<div class="hearts' + (shakeNext ? " shake" : "") + '" aria-label="المحاولات الباقية ' + c.attempts + '">' + hearts + "</div>" +
        '<div class="feedback ' + (c.feedback ? c.feedback.cls : "") + '">' + (c.feedback ? esc(c.feedback.text) : "اسأل… والباقين يجاوبون «إيه» أو «لا» بس") + "</div>" +
        (c.hintFor === c.itemId ? '<div class="hint-box"><b>💡 تلميح ' + (c.hintN || 1) + "/" + HINT_MAX + "</b>" + hintHTML(it, c.hintN || 1) + "</div>" : "") +
        (c.guesses.length ? '<div class="guess-list">' + c.guesses.map(function (g) { return "<span>" + esc(g) + "</span>"; }).join("") + "</div>" : "") +
        (c.lastTyped && !c.pendingEnd ? '<button class="btn small ghost" data-act="object">🙋 اعتراض! كانت صح</button>' : "");
      if (c.pendingEnd) actions = '<button class="btn huge" data-act="object">🙋 اعتراض</button><button class="btn go huge" data-act="accept-end">تمام ▶</button>';
      else actions = '<button class="btn go huge" data-act="guess"' + (c.paused ? " disabled" : "") + ">خمّن 💡</button>" +
        '<button class="btn yes big quick-right" data-act="quick-right"' + (c.paused ? " disabled" : "") + ' title="قالها بصوت وطلعت صح: تنحسب النقاط على طول">✅ <span class="kh-w">تخمين </span>صح</button>' +
        '<button class="btn no big quick-wrong" data-act="quick-wrong"' + (c.paused ? " disabled" : "") + ' title="قال جواب غلط: تنقص محاولة">❌ <span class="kh-w">تخمين </span>غلط</button>' +
        '<button class="btn big hint-btn" data-act="hint"' + (c.paused || (c.hintFor === c.itemId && (c.hintN || 1) >= HINT_MAX) ? " disabled" : "") + ">" + (function () { var nx = c.hintFor === c.itemId ? Math.min(HINT_MAX, (c.hintN || 1) + 1) : 1; return "💡 " + HINT_NAME[nx].replace(/^\S+ /, "") + ' <small class="hc">(' + hintCostText(nx) + ")</small>"; })() + "</button>" +
        '<button class="btn big" data-act="pause"' + (!c.paused && !(c.pauseLeft > 0) ? " disabled" : "") + ">" + (c.paused ? "▶ كمّل (" + Math.max(0, c.pauseLeft == null ? PAUSE_BUDGET_SEC : c.pauseLeft) + "ث)" : "⏸ وقف") + "</button>" +
        '<button class="btn big" data-act="skip">' + (s.mode === "duel" ? "باص ⏭" : "تخطي ⏭") + "</button>" +
        (s.mode === "duel" ? "" : '<button class="btn big" data-act="redo"' + (((game.redos || {})[c.player] || 0) >= REDO_MAX ? " disabled" : "") + ">إعادة 🔄 (" + Math.max(0, REDO_MAX - ((game.redos || {})[c.player] || 0)) + ")</button>");
    } else if (game.phase === "result") {
      var r = c.result, b = r.breakdown, ok = r.reason === "correct";
      var why = { time: "خلص الوقت ⏰", attempts: "خلصت المحاولات الخمس 💔", skip: "تم التخطي ⏭" }[r.reason] || "";
      var chips = "";
      if (b) {
        chips = '<div class="pts"><span>' + (b.attemptNo === 1 ? "من أول محاولة 15" : "تخمين صحيح 10") + "</span>" +
          (b.bonus ? "<span>⚡ أسرع من " + QUICK_BONUS_SEC + " ثانية +" + b.bonus + "</span>" : "") +
          (b.diff ? "<span>🧗 صعوبة الشيء +" + b.diff + "</span>" : "") +
          (b.hint ? "<span>💡 تلميح −" + b.hint + "</span>" : "") +
          (b.mult > 1 ? "<span>🔥 دبل ×2</span>" : "") + '<span class="total">+' + b.total + " " + ptsWord(b.total) + "</span></div>";
      } else if (s.mode === "duel") chips = '<div class="pts"><span>✅ ' + c.duelCount + ' أشياء</span><span class="total">+' + c.duelPts + " " + ptsWord(c.duelPts) + "</span></div>";
      else chips = '<div class="pts"><span>' + why + '</span><span class="total">0 نقاط</span></div>';
      var good = ok || (s.mode === "duel" && c.duelCount > 0);
      stage = '<div class="comment ' + (good ? "" : "sad") + ' pop">' + esc(r.line) + "</div>" + itemVisual(it, "pop") +
        '<div class="item-name">' + (ok ? "" : '<span class="muted" style="font-size:.45em;display:block">' + (s.mode === "duel" ? "آخر شيء كان" : "الجواب كان") + "</span>") + esc(it.name) + "</div>" + chips;
      var nxt = nextPerformerName();
      actions = '<button class="btn go huge" data-act="next">' + (nxt ? "التالي ▶" : "النتيجة النهائية 🏆") + ' (<span id="result-left">' + (c.resultLeft == null ? 3 : c.resultLeft) + '</span>)</button>' + (nxt ? '<span class="muted">الدور الجاي: ' + esc(nxt) + " · يتقدم تلقائياً</span>" : '<span class="muted">يتقدم تلقائياً</span>');
    }
    shakeNext = false;
    return '<section class="screen">' + topbar() +
      '<div class="lb-strip">' + boardHTML(true) + "</div>" +
      '<div class="game-body"><div class="stage' + (game.phase === "handoff" || game.phase === "ready" ? " cover" : "") + '">' + stage + "</div>" +
      '<aside class="board panel"><h3>الترتيب</h3>' + boardHTML(false) + "</aside></div>" +
      '<div class="actionbar' + (game.phase === "guess" && !game.cur.pendingEnd ? " ab-guess" + (s.mode === "duel" ? " duel" : "") : "") + '">' + actions + "</div></section>";
  }

  function overAwards() {
    var H = window.MAJLIS_HONOR; if (!H) return [];
    var st = game.players.map(function (p, i) { var l = game.log.filter(function (e) { return e.player === i; }); return { name: p.name, first: l.filter(function (e) { return e.a === 1; }).length, fast: l.reduce(function (m, e) { return e.secs > 0 && (m === null || e.secs < m) ? e.secs : m; }, null), wins: p.wins }; });
    var f = H.top(st, function (x) { return x.name; }, function (x) { return x.fast; }, null, true), o = H.top(st, function (x) { return x.name; }, function (x) { return x.first; }, 0), w = H.top(st, function (x) { return x.name; }, function (x) { return x.wins; }, 0);
    return [f && { icon: "⚡", title: "أسرع تخمين", who: f.who, note: f.v + " ث" }, o && { icon: "🎯", title: "من أول محاولة", who: o.who, note: o.v + (o.v === 1 ? " مرة" : " مرات") }, w && { icon: "⭐", title: "أكثر تخمينات", who: w.who, note: w.v + " صح" }].filter(Boolean);
  }
  /* المتعادلين على المركز الأول: خانات (لاعب أو فريق) */
  function tieLeaders() {
    var T = game.settings.mode === "teams";
    var L = T ? rankedTeams().map(function (x) { return { slot: x.i, name: x.t.name, score: x.score, wins: x.wins }; }) : game.players.map(function (p, i) { return { slot: i, name: p.name, score: p.score, wins: p.wins }; });
    var top = Math.max.apply(null, L.map(function (x) { return x.score; }));
    return top > 0 ? L.filter(function (x) { return x.score === top; }) : [];
  }
  function vOver() {
    var aw = overAwards(), TL = tieLeaders(), tied = TL.length > 1, TR = game.tie, wName = TR && TR.win ? TR.win : null;
    if (window.MAJLIS_HONOR) MAJLIS_HONOR.record({ game: "kh", uid: "kh" + game.uid, team: game.settings.mode === "teams", winner: wName, standings: game.settings.mode === "teams" ? rankedTeams().map(function (x) { return { name: x.t.name, score: x.score }; }) : game.players.map(function (p) { return { name: p.name, score: p.score }; }), awards: aw });
    var rp = withRanks(rankedPlayers(), function (x) { return x.p.score; });
    var top = rp[0].p.score, champs = rp.filter(function (x) { return x.p.score === top; });
    var head, star = "";
    if (game.settings.mode === "teams") {
      // في الفرق: الفريق هو البطل، واللاعب الأعلى «نجم اللعبة»
      var rt = rankedTeams(), tt = rt[0].score, wins = rt.filter(function (x) { return x.score === tt; });
      if (wName) wins = wins.filter(function (x) { return x.t.name === wName; });
      head = '<div class="muted" style="font-size:1.2em">' + (wins.length > 1 ? (tied && !TR ? "⚔️ تعادل!" : "تعادل!") : "الفريق الفايز") + '</div><div class="champ">' + wins.map(function (x) { return esc(x.t.name); }).join(" و ") + "</div>" +
        '<div class="pts"><span class="total">' + tt + " " + ptsWord(tt) + "</span></div>";
      star = '<div class="banner surprise">⭐ نجم اللعبة: ' + champs.map(function (x) { return esc(x.p.name); }).join(" و ") + " (" + top + ")</div>";
    } else {
      if (wName) champs = champs.filter(function (x) { return x.p.name === wName; });
      head = '<div class="muted" style="font-size:1.2em">' + (champs.length > 1 ? (tied && !TR ? "⚔️ تعادل!" : "الأبطال") : "البطل") + "</div>" +
        '<div class="champ">' + champs.map(function (x) { return esc(x.p.name); }).join(" و ") + "</div>" +
        '<div class="pts"><span class="total">' + top + " " + ptsWord(top) + "</span><span>✓ " + champs[0].p.wins + " " + (champs[0].p.wins >= 3 && champs[0].p.wins <= 10 ? "تخمينات" : "تخمين") + " صح</span></div>";
    }
    var pend = tied && !TR; if (pend) { head = ""; star = ""; }
    var noWin = !wName && !(game.settings.mode === "teams" ? rankedTeams()[0].score > 0 : top > 0); // (2.10 عدالة) صفر للكل: لا «أبطال» ولا كأس ولا نجم
    if (noWin) { head = '<div class="muted" style="font-size:1.2em">لا فائز — ما أحد سجّل نقاطًا</div>'; star = ""; }
    return '<canvas id="confetti" aria-hidden="true"></canvas><section class="final">' +
      '<div class="trophy" aria-hidden="true">' + (noWin ? "🏁" : tied && !TR ? "⚔️" : "🏆") + "</div>" + head + star +
      (!tied ? "" : TR ? MAJLIS_TIE.note(TR.note) : MAJLIS_TIE.panel({ names: TL.map(function (x) { return x.name; }), attr: "data-ui", round: (game.tbr || 0) < 3, roundLabel: "دور حسم لكل واحد", stat: "أكثر تخمينات صح", cls: { go: "btn go big", ghost: "btn big" } })) +
      '<div class="board panel">' + boardHTML(false) + "</div>" + (window.MAJLIS_HONOR && !pend ? MAJLIS_HONOR.awardsHTML(aw) : "") +
      '<div class="row"><button class="btn go big" data-ui="replay">نلعب مرة ثانية 🔁</button><button class="btn big" data-ui="setup">تعديل الإعدادات</button><button class="btn big ghost" data-ui="home-clear">الصفحة الأولى</button></div></section>';
  }

  function summary() {
    var n = settings.players.filter(function (x) { return x.trim(); }).length;
    var m = { solo: "فردي", teams: settings.teamCount + " فرق", duel: "مواجهة" }[settings.mode];
    return m + " · " + n + " لاعبين · " + settings.rounds + " جولات · " + settings.turnTime + " ثانية · " + (settings.level ? lvl(settings.level).name : "صعوبة منوّعة") + " · " + (settings.cats.length ? settings.cats.length + " تصنيفات" : "كل التصنيفات");
  }

  function vHome() {
    var resumable = game && game.phase !== "over";
    // «بيت اللعبة» الموحّد (نسخة 0.96 — MAJLIS_HOME في majlis.js)
    return '<section class="home mj-home" data-mjhome="kh"><div class="emoji-row mj-emb" aria-hidden="true"><span>🐪</span><span>☕</span><span>🎲</span></div>' +
      '<h1 class="title mj-title">خمّن وش هو؟</h1>' +
      '<p class="subtitle mj-sub">واحد ما يشوف الشاشة، والباقين يشوفون الشيء. يسأل أسئلة جوابها «إيه» أو «لا» ويخمّن قبل لا يخلص الوقت!</p>' +
      MAJLIS_HOME.acts({ key: "kh", wrap: "home-stack", resume: resumable ? { a: 'data-ui="resume"', t: "كمّل اللعبة (الجولة " + game.round + ")" } : null,
        start: { a: 'data-ui="quick"', cls: "start" }, more: [{ a: 'data-ui="setup"', t: "⚙️ الإعدادات" }] }) +
      "</section>";
  }

  function vSetup() {
    var s = settings, isTeams = s.mode === "teams";
    var pl = s.players.map(function (n, i) {
      var t = (s.teamOf[i] || 0) % s.teamCount;
      return '<span class="pchip">' + (isTeams ? '<button class="team-dot" data-team-cycle="' + i + '" style="background:' + TEAM_COLORS[t] + '" title="' + TEAM_NAMES[t] + ' — اضغط للتغيير" aria-label="فريق ' + esc(n) + ": " + TEAM_NAMES[t] + '"></button>' : "") + esc(n) +
        '<button class="x" data-del-player="' + i + '" aria-label="حذف ' + esc(n) + '">✕</button></span>';
    }).join("");
    var who = window.MAJLIS_WHO && MAJLIS_WHO();
    MAJLIS_TABS.bar("kh", TABS_KH, "tab"); // الشريط أول (يحدد التبويب المفتوح قبل اللوحات)
    if (who && who.kind === "teams") return vSetupWith('<div ' + MAJLIS_TABS.pane("kh", "players", "setup-col panel") + '><div class="field">' + MAJLIS_WHO_NOTE() + '<p class="hint">كل فريق ياخذ دوره ويخمّن كأنه لاعب واحد.</p></div></div>');
    var col1 = '<div ' + MAJLIS_TABS.pane("kh", "players", "setup-col panel") + '>' +
      '<div class="field"><span class="label">نمط اللعب</span><div class="chips">' +
      [["solo", "فردي 🙋"], ["teams", "فرق 👥"], ["duel", "مواجهة ⚔️"]].map(function (m) { return '<button class="chip" data-mode="' + m[0] + '" aria-pressed="' + (s.mode === m[0]) + '">' + m[1] + "</button>"; }).join("") + "</div>" +
      '<p class="hint">' + { solo: "كل لاعب يلعب لنفسه ويجمع نقاطه.", teams: "الفرق تتناوب، وأعضاء كل فريق يتناوبون على التخمين.", duel: "لاعبين اثنين، وكل واحد يخمّن أكبر عدد من الأشياء في وقته." }[s.mode] + "</p></div>" +
      (isTeams ? '<div class="field"><span class="label">عدد الفرق</span><div class="chips">' + [2, 3, 4].map(function (n) { return '<button class="chip" data-teams="' + n + '" aria-pressed="' + (s.teamCount === n) + '">' + n + "</button>"; }).join("") + '</div><p class="hint">اضغط الدائرة الملونة جنب الاسم لتغيير فريقه.</p></div>' : "") +
      (who ? '<div class="field">' + MAJLIS_WHO_NOTE() + '<div class="player-list">' + pl + "</div></div></div>" : '<div class="field"><span class="label">اللاعبين (' + s.players.length + ')</span><form class="add-row" id="add-player"><input id="new-player" maxlength="16" placeholder="اكتب الاسم واضغط إضافة"><button class="btn go" type="submit">إضافة</button></form>' +
      '<div class="chips namepick">' + (regNames().length ? regNames() : COMMON).map(function (c) { var used = s.players.some(function (n) { return n.trim() === c; }); return '<button class="chip" data-pickname="' + esc(c) + '" aria-pressed="' + used + '">' + (used ? "✓ " : "") + esc(c) + "</button>"; }).join("") + "</div>" +
      '<div class="player-list">' + pl + "</div></div></div>");
    return vSetupWith(col1);
  }
  // تبويبات فوق (نسخة 0.89 — MAJLIS_TABS): كل تبويب يركب بالشاشة بدون نزول
  var TABS_KH = [["players", "<i>🙋</i> اللاعبين"], ["items", "<i>🧩</i> الأشياء"], ["rounds", "<i>🔁</i> الجولات"], ["extras", "<i>✨</i> الإضافات"]];
  function vSetupWith(col1) {
    var s = settings, isTeams = s.mode === "teams";
    var col2 = '<div ' + MAJLIS_TABS.pane("kh", "items", "setup-col panel") + '>' +
      '<div class="field"><span class="label">التصنيفات</span><div class="chips"><button class="chip" data-cat="all" aria-pressed="' + (!s.cats.length) + '">🎲 الكل</button>' +
      CATS.map(function (c) { return '<button class="chip" data-cat="' + c.id + '" aria-pressed="' + (s.cats.indexOf(c.id) >= 0) + '">' + c.icon + " " + c.name + "</button>"; }).join("") + "</div></div>" +
      '<div class="field"><span class="label">الصعوبة</span><div class="chips"><button class="chip" data-level="0" aria-pressed="' + (!s.level) + '">منوّعة</button>' +
      LEVELS.map(function (l) { return '<button class="chip" data-level="' + l.id + '" aria-pressed="' + (s.level === l.id) + '">' + l.name + "</button>"; }).join("") +
      '</div><p class="hint">' + (s.level ? lvl(s.level).hint : "خليط من كل المستويات") + "</p></div></div>";
    var col3 = '<div ' + MAJLIS_TABS.pane("kh", "rounds", "setup-col panel") + '>' +
      '<div class="field"><span class="label">عدد الجولات</span><div class="stepper"><button class="btn" data-ui="rounds-" aria-label="أقل">−</button><output>' + s.rounds + '</output><button class="btn" data-ui="rounds+" aria-label="أكثر">+</button></div><p class="hint">في كل جولة يلعب كل ' + (isTeams ? "فريق" : "لاعب") + " مرة.</p></div>" +
      '<div class="field"><span class="label">وقت ' + (s.mode === "duel" ? "كل لاعب" : "الدور") + '</span><div class="chips">' + [45, 60, 90, 120].map(function (t) { return '<button class="chip" data-time="' + t + '" aria-pressed="' + (s.turnTime === t) + '">' + t + " ث</button>"; }).join("") + "</div></div>" +
      '<div class="field"><span class="label">وقت حفظ الشيء</span><div class="chips">' + [4, 6, 8, 10].map(function (t) { return '<button class="chip" data-mem="' + t + '" aria-pressed="' + (s.memTime === t) + '">' + t + " ث</button>"; }).join("") + "</div></div>" +
      "</div>";
    var col4 = '<div ' + MAJLIS_TABS.pane("kh", "extras", "setup-col panel") + '>' +
      '<div class="field"><span class="label">إضافات الحماس</span><div class="toggles">' +
      [["double", "🔥 الجولة الأخيرة ×١٫٥", "النقاط ×١٫٥ في آخر جولة"], ["surprise", "🎉 جولة المفاجأة", "جولة في النص كلها أشياء غريبة"], ["random", "🎲 النمط العشوائي", "النظام يختار التصنيف والصعوبة واللاعب"], ["sound", "🔊 الأصوات", "مؤقت وأصوات للصح والغلط"], ["photos", "📷 صور حقيقية", "صورة بدل الرمز للأشياء اللي لها صورة"]]
        .map(function (t) { return '<label class="toggle"><input type="checkbox" id="opt-' + t[0] + '" data-opt="' + t[0] + '"' + (s[t[0]] ? " checked" : "") + "><span><b>" + t[1] + "</b><small>" + t[2] + "</small></span></label>"; }).join("") +
      "</div></div></div>";
    return '<section class="screen"><div class="page-head"><h2>جهّزوا اللعبة</h2></div>' +
      MAJLIS_TABS.bar("kh", TABS_KH, "tab") +
      '<div class="setup-body">' + col1 + col2 + col3 + col4 + "</div>" + (setupErr ? '<p class="error">' + esc(setupErr) + "</p>" : "") +
      '<div class="setup-foot"><span class="summary">' + esc(summary()) + '</span><button class="btn go huge" data-ui="start">ابدأ 🎮</button></div></section>';
  }

  /* «طريقة اللعب» المصوّرة (نسخة 0.92 — MAJLIS_HOWTO في majlis.js) */
  MAJLIS_HOWTO.add("kh", {
    name: "خمّن وش هو؟", icon: "🙈", color: "#a8281f", btn: "كيف نخمّن؟", peek: ["🙈", "🗣️", "💡"], start: '[data-ui="quick"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h;
      return [
        { t: "واحد يعطي الشاشة ظهره 🙈", p: "صاحب الدور يلف وجهه عن التلفزيون، والباقين يضغطون <b>«وريني»</b> ويحفظون الشيء بسرعة قبل لا يختفي.",
          tip: "فردي 🙋 · فرق 👥 · مواجهة ⚔️ — تختارونها من الإعدادات.",
          art: h.r(h.v(h.e("🙈", "xl wig", 0) + h.p("صاحب الدور", "", 0)) + h.tv(h.e("🐪", "pop", 1) + h.x("جمل", "big", 1.4)) + h.v(h.e("👀", "xl", 2) + h.p("العائلة", "", 2)), "nw") },
        { t: "أسئلة جوابها «إيه» أو «لا» بس", p: "يلتفت ويضغط <b>«يلا نبدأ»</b>، ويسأل والعائلة تجاوب. ممنوع أحد يقول الاسم أو يأشّر عليه!",
          art: h.chat(h.b("هو حيوان؟", "me r", 0) + h.b("إيه ✅", "ok l", 0.8) + h.b("يطير؟", "me r", 1.6) + h.b("لا ❌", "no l", 2.4) + h.b("يعيش بالصحراء؟", "me r", 3.2) + h.b("إيه ✅", "ok l", 4)) },
        { t: "خمّن قبل لا يخلص الوقت ⏱️", p: "عرفها؟ يضغط <b>«خمّن 💡»</b> ويكتبها، أو يقولها بصوت: صح؟ <b>«✅ تخمين صح»</b>. غلط؟ <b>«❌ تخمين غلط»</b> وتنقص محاولة من الخمس.",
          art: h.v(h.r(h.b("جمل!", "me", 0) + h.e("✅", "pop", 1) + h.c("+10", "g big pop", 1.5)) + h.r(h.e("❤️", "sm", 2) + h.e("❤️", "sm", 2.1) + h.e("❤️", "sm", 2.2) + h.e("❤️", "sm", 2.3) + h.e("❤️", "sm gone", 2.4), "tight") + h.p("5 محاولات · كل غلط ينقص واحدة", "", 3)) },
        { t: "علقت؟ خذ تلميح 💡", p: "التلميح ينقص من وقتك: <b>🗣️ كلمة من العائلة</b> توصف الشيء بدون اسمه، أو <b>🎯 " + HINT_OPTS + " خيارات</b> وفرصة وحدة بس.",
          tip: "مع التلميح ما فيه مكافأة السرعة.",
          art: h.r(h.c(h.e("🗣️", "sm") + "كلمة وحدة<small>«سفينة الصحراء»</small>", "", 0) + h.x("أو", "big", 1) + h.c(h.e("🎯", "sm") + HINT_OPTS + " خيارات<small>فرصة وحدة</small>", "y", 2)) },
        { t: "النقاط 🏆", p: "اللي يخمّن صح ياخذ النقاط، وكل ما كان أسرع وأقل محاولات كسب أكثر.",
          tip: "اختلفتوا على جواب؟ «اعتراض» ويصوّت الكل غير المخمّن، والتعادل لصالحه.",
          art: h.pts([["10", "تخمين صحيح"], ["15", "صح من أول محاولة"], ["+5", "عرفها بأول " + QUICK_BONUS_SEC + " ثانية"], ["+5/+10", "الشيء صعب / تحدي العائلة 🧗"], ["0", "خلص الوقت أو المحاولات"]], 0) }
      ];
    }
  });

  function vBank() {
    var list = bank.filter(function (it) {
      if (bankF.cat && it.cat !== bankF.cat) return false;
      if (bankF.lvl && it.lvl !== +bankF.lvl) return false;
      if (bankF.q && norm(it.name + " " + it.syn.join(" ")).indexOf(norm(bankF.q)) < 0) return false;
      return true;
    });
    var items = list.map(function (it) {
      var ph = shownPhoto(it.id);
      var del = pendingDel === it.id ? '<button class="btn small no" data-del-yes="' + it.id + '">تأكيد</button><button class="btn small ghost" data-del-no="1">لا</button>' : '<button class="btn small ghost" data-del="' + it.id + '" aria-label="حذف ' + esc(it.name) + '">🗑</button>';
      return '<div class="bank-item"><span class="em">' + (ph ? '<img src="' + ph + '" alt="" loading="lazy" decoding="async">' : it.emoji) + '</span><span style="min-width:0"><span class="nm">' + esc(it.name) + '</span><span class="mt">' + cat(it.cat).icon + " " + lvl(it.lvl).name + " · " + it.syn.length + " مرادف</span></span>" +
        '<span class="acts"><button class="btn small" data-edit="' + it.id + '">تعديل</button>' + del + "</span></div>";
    }).join("");
    return '<section class="screen"><div class="page-head"><h2>بنك الأشياء</h2><div class="row"><button class="btn go" data-ui="new-item">إضافة شيء</button></div></div>' +
      '<div class="warn-note">الشاشة هذي تكشف كل الأشياء — افتحوها بعيد عن اللاعبين. تقدرون تضيفون صورة حقيقية لأي شيء من زر «تعديل».</div>' +
      '<div class="bank-tools"><select id="bf-cat" data-bf="cat" aria-label="التصنيف"><option value="">كل التصنيفات</option>' + CATS.map(function (c) { return '<option value="' + c.id + '"' + (bankF.cat === c.id ? " selected" : "") + ">" + c.icon + " " + c.name + "</option>"; }).join("") + "</select>" +
      '<select id="bf-lvl" data-bf="lvl" aria-label="الصعوبة"><option value="">كل المستويات</option>' + LEVELS.map(function (l) { return '<option value="' + l.id + '"' + (+bankF.lvl === l.id ? " selected" : "") + ">" + l.name + "</option>"; }).join("") + "</select>" +
      '<input id="bf-q" type="search" data-bf="q" placeholder="بحث" value="' + esc(bankF.q) + '"><span class="muted">' + list.length + " من " + bank.length + "</span></div>" +
      '<div class="scroll"><div class="bank-grid">' + (items || '<p class="muted">ما فيه نتائج.</p>') + "</div></div>" +
      '<div class="row"><button class="btn small ghost" data-ui="reset-bank">استعادة البنك الأصلي</button></div></section>';
  }

  function vModal() {
    if (!modal) return "";
    var m = modal, inner = "";
    if (m.type === "guess") {
      inner = "<h2>وش تخمينك؟ 🤔</h2>" +
        '<form id="guess-form" class="form-grid" style="text-align:center"><input class="guess-input" id="guess-input" autocomplete="off" maxlength="40" placeholder="اكتب هنا…" aria-label="التخمين">' +
        '<div class="actions"><button class="btn go big" type="submit">تحقق ✅</button><button class="btn big" type="button" data-act="spoken">قلتها بصوت — احكموا 🗣️</button></div></form>' +
        '<p class="muted">الوقت واقف ' + gw(curName(), "وأنت تكتب", "وأنتي تكتبين", "وأنتم تكتبون", "وأنتن تكتبن") + ". باقي " + gw(curName(), "لك", "لك", "لكم", "لكن") + " " + gAtt(game.cur.attempts) + '.</p><div class="actions"><button class="btn small ghost" data-ui="close">رجوع</button></div>';
    } else if (m.type === "judge") {
      inner = "<h2>العائلة تحكم ⚖️</h2><p>" + esc(game.players[game.cur.player].name) + " " + gw(curName(), "قال جوابه", "قالت جوابها", "قالوا جوابهم", "قالن جوابهن") + " بصوت. صح ولا غلط؟</p>" +
        '<div class="actions"><button class="btn yes big" data-act="judge-yes">صح ✅</button><button class="btn no big" data-act="judge-no">غلط ❌</button><button class="btn big" data-act="judge-vote">مختلفين؟ تصويت 🗳️</button></div>';
    } else if (m.type === "vote") {
      var vs = voters(), yes = 0, no = 0;
      Object.keys(m.votes).forEach(function (k) { if (m.votes[k] === true) yes++; else if (m.votes[k] === false) no++; });
      inner = "<h2>تصويت 🗳️</h2><p>" + (m.ctx === "object" ? "«" + esc(game.cur.lastTyped) + "» — هل هي نفس الشيء؟" : "هل كان جواب " + esc(game.players[game.cur.player].name) + " صح؟") + '</p><p class="muted">كل واحد يصوّت (ما يصوّت المخمّن). التعادل لصالح المخمّن.</p>' +
        '<div class="voters">' + vs.map(function (i) {
          return '<div class="voter"><span class="n">' + esc(game.players[i].name) + '</span><button class="v-yes" data-vote="' + i + ':1" aria-pressed="' + (m.votes[i] === true) + '">👍 صح</button><button class="v-no" data-vote="' + i + ':0" aria-pressed="' + (m.votes[i] === false) + '">👎 غلط</button></div>';
        }).join("") + '</div><div class="tally">👍 ' + yes + " — 👎 " + no + "</div>" +
        '<div class="actions"><button class="btn go big" data-act="vote-done"' + (yes + no ? "" : " disabled") + ">احسم النتيجة</button><button class=\"btn ghost\" data-ui=\"close\">رجوع</button></div>";
    } else if (m.type === "confirm") {
      var t = { skip: game.settings.mode === "duel" ? ["باص؟", "تنتقل لشيء جديد بدون نقاط، والوقت يكمّل."] : ["تخطي الدور؟", "ينتقل الدور للي بعده بدون نقاط."], redo: ["إعادة الدور؟", "نفس اللاعب يبدأ من جديد بشيء ثاني ووقت كامل — مرتين بس لكل لاعب بالمباراة. مفيدة لو أحد قالها بالغلط 😅"], end: ["إنهاء اللعبة؟", "تطلع النتيجة النهائية الحين."] }[m.what];
      inner = "<h2>" + t[0] + "</h2><p>" + t[1] + '</p><div class="actions"><button class="btn go big" data-act="confirm-yes">إيه</button><button class="btn big" data-ui="close">لا، رجوع</button></div>';
    } else if (m.type === "board") {
      inner = '<h2>الترتيب 🏆</h2><div class="board" style="padding:0">' + boardHTML(false) + '</div><div class="actions"><button class="btn big" data-ui="close">تمام</button></div>';
    } else if (m.type === "edit") {
      var it = m.it, ph = m.photo;
      inner = "<h2>" + (m.isNew ? "إضافة شيء" : "تعديل") + '</h2><form id="item-form" class="form-grid">' +
        '<div class="two-col"><label>الاسم<input id="if-name" required maxlength="30" value="' + esc(it.name) + '"></label><label>الرمز (إيموجي)<input id="if-emoji" maxlength="8" value="' + esc(it.emoji) + '"></label></div>' +
        '<label>المرادفات المقبولة (افصلها بفاصلة)<input id="if-syn" value="' + esc(it.syn.join("، ")) + '"></label>' +
        '<div class="two-col"><label>التصنيف<select id="if-cat">' + CATS.map(function (c) { return '<option value="' + c.id + '"' + (it.cat === c.id ? " selected" : "") + ">" + c.icon + " " + c.name + "</option>"; }).join("") + '</select></label>' +
        '<label>الصعوبة<select id="if-lvl">' + LEVELS.map(function (l) { return '<option value="' + l.id + '"' + (it.lvl === l.id ? " selected" : "") + ">" + l.name + "</option>"; }).join("") + "</select></label></div>" +
        '<label>صورة حقيقية (اختياري)<input type="file" id="if-photo" accept="image/*"></label>' +
        (ph ? '<div class="photo-prev"><img src="' + ph + '" alt="معاينة" loading="lazy" decoding="async"><button type="button" class="btn small no" data-ui="photo-del">حذف الصورة</button></div>' : "") +
        (m.err ? '<p class="error">' + esc(m.err) + "</p>" : "") +
        '<div class="actions"><button class="btn go big" type="submit">حفظ</button><button class="btn big" type="button" data-ui="close">إلغاء</button></div></form>';
    } else if (m.type === "reset") {
      inner = '<h2>استعادة البنك الأصلي؟</h2><p>تنحذف الأشياء المضافة والتعديلات (الصور تبقى للأشياء الأصلية).</p><div class="actions"><button class="btn no big" data-ui="reset-yes">استعادة</button><button class="btn big" data-ui="close">رجوع</button></div>';
    }
    return '<div class="modal-back" data-ui="backdrop"><div class="modal panel" role="dialog" aria-modal="true">' + inner + "</div></div>";
  }

  function passSync() {
    try {
      var u = Store.get(K.used, []); if (!Array.isArray(u)) u = [];
      var played = bank.filter(function (it) { return u.indexOf(it.id) >= 0; }).length;
      window.MAJLIS_PASS && MAJLIS_PASS.sets("kh", bank.length, bank.length - played, { ids: bank.map(function (q) { return q.id; }), used: u, reset: function () { Store.set(K.used, []); } });
    } catch (e) {}
  }
  function render() {
    passSync();
    try { renderInner(); } catch (err) {
      if (window.console) console.error(err);
      game = null; saveGame(); view = "home"; modal = null; renderInner(); toast("صار خلل في اللعبة المحفوظة، فبدأنا من جديد");
    }
  }
  function renderInner() {
    var app = document.getElementById("app"), html;
    if (view === "game" && game) html = game.phase === "over" ? vOver() : vGame();
    else if (view === "setup") html = vSetup();
    else if (view === "bank") html = vBank();
    else html = vHome();
    (window.MAJLIS_PAINT || function (r, h) { r.innerHTML = h; })(app, html + vModal(), view === "setup" ? "setup" : ""); // الإعدادات: تحديث جزئي (أخف على التلفزيون والتحديد يبقى)
    if (view === "game" && game && game.phase === "over" && ((game.tie && game.tie.win) || Math.max.apply(null, game.players.map(function (p) { return p.score; })) > 0)) confetti(); // لا كونفيتي عند صفر الكل
  }

  function toast(t) { U.toast(t, { ms: 2200 }); }

  function confetti() {
    var c = document.getElementById("confetti");
    if (!c || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var ctx = c.getContext("2d"), W = c.width = innerWidth, H = c.height = innerHeight, cols = ["#ffb703", "#ff5d73", "#2ec4b6", "#4cc9f0", "#8bd450", "#fff8ec"], ps = [];
    for (var i = 0; i < 180; i++) ps.push({ x: Math.random() * W, y: -Math.random() * H, w: 6 + Math.random() * 8, h: 8 + Math.random() * 10, vy: 2 + Math.random() * 3, vx: -1.5 + Math.random() * 3, r: Math.random() * 6, vr: -.1 + Math.random() * .2, c: cols[i % cols.length] });
    var t0 = performance.now();
    (function f(now) {
      if (!document.getElementById("confetti")) return;
      ctx.clearRect(0, 0, W, H);
      ps.forEach(function (p) { p.y += p.vy; p.x += p.vx; p.r += p.vr; if (p.y > H + 20 && now - t0 < 6000) { p.y = -20; p.x = Math.random() * W; } ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
      if (now - t0 < 9000) requestAnimationFrame(f);
    })(t0);
  }

  /* ---------- images ---------- */
  function resizeImage(file, cb) {
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 520, w = img.width, h = img.height, k = Math.min(1, max / Math.max(w, h));
        var cv = document.createElement("canvas"); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        cb(cv.toDataURL("image/jpeg", .75));
      };
      img.onerror = function () { cb(null); };
      img.src = r.result;
    };
    r.onerror = function () { cb(null); };
    r.readAsDataURL(file);
  }

  /* ---------- UI events ---------- */
  function go(v) { view = v; setupErr = ""; pendingDel = null; modal = null; render(); }
  function startGame() {
    setupErr = validate();
    if (setupErr) { view = "setup"; MAJLIS_TABS.set("kh", "players"); render(); return; }
    saveSettings(); newGame(); view = "game"; ensureTimer(); commit();
  }
  function primary() {
    if (modal || view !== "game" || !game) return;
    var map = { handoff: "peek", memorize: "memdone", ready: "start", guess: game.cur.pendingEnd ? "accept-end" : game.cur.paused ? "pause" : "guess", result: "next" };
    if (map[game.phase]) act(map[game.phase]);
  }

  function ui(name, el, ev) {
    switch (name) {
      case "home": go("home"); break;
      case "home-clear": game = null; saveGame(); stopTimer(); go("home"); break;
      case "setup": go("setup"); break;
      case "howto": MAJLIS_HOWTO.open("kh"); break;
      case "reset-used":
        if (Date.now() - resetArm < 4000) { Store.set(K.used, []); resetArm = 0; toast("تم التصفير — كل الأشياء صارت جديدة"); }
        else { resetArm = Date.now(); setTimeout(function () { if (view === "home") render(); }, 4100); }
        render(); break;
      case "bank": go("bank"); break;
      case "quick": if (window.MAJLIS_WHO && MAJLIS_WHO()) { startGame(); break; } view = "setup"; MAJLIS_TABS.set("kh", "players"); setupErr = ""; render(); break;
      case "start": case "replay": startGame(); break;
      case "tie-round": (function () { var L = tieLeaders(); if (L.length < 2) return; game.tbr = (game.tbr || 0) + 1; game.tie = null; game.order = L.map(function (x) { return x.slot; }); game.k = 0; game.round = game.settings.rounds; startTurn(); commit(); toast("⚔️ دور الحسم!"); })(); break;
      case "tie-stat": case "tie-share": (function () {
        var L = tieLeaders();
        if (name === "tie-share") game.tie = { note: "🤝 تعادل — الفوز مشترك" };
        else { var d = MAJLIS_TIE.decide(L, function (x) { return x.name; }, [{ label: "أكثر تخمينات صح", get: function (x) { return x.wins; } }]); game.tie = { note: d.note, win: d.winner ? d.winner.name : null }; if (d.winner) SFX.win(); }
        commit(); })(); break;
      case "resume": view = "game"; ensureTimer(); render(); break;
      case "rounds-": settings.rounds = Math.max(1, settings.rounds - 1); saveSettings(); render(); break;
      case "rounds+": settings.rounds = Math.min(10, settings.rounds + 1); saveSettings(); render(); break;
      case "fullscreen": try { if (!document.fullscreenElement) { var pr = document.documentElement.requestFullscreen(); if (pr && pr.catch) pr.catch(function () {}); } else document.exitFullscreen(); } catch (e) {} break;
      case "sound": settings.sound = !settings.sound; saveSettings(); render(); break;
      case "close": modal = null; render(); break;
      case "backdrop": if (ev.target === el && modal && modal.type !== "vote") { modal = null; render(); } break;
      case "new-item": modal = { type: "edit", isNew: true, it: { id: "", cat: bankF.cat || "surprise", name: "", emoji: "❓", syn: [], lvl: +bankF.lvl || 2 }, photo: null }; render(); break;
      case "photo-del": modal.photo = null; modal.photoDel = true; keepForm(); render(); break;
      case "reset-bank": modal = { type: "reset" }; render(); break;
      case "reset-yes": bank = defaultBank(); saveBank(); modal = null; toast("رجع البنك الأصلي"); render(); break;
    }
  }
  function keepForm() {
    var it = modal.it, g = function (id) { var e = document.getElementById(id); return e ? e.value : ""; };
    it.name = g("if-name"); it.emoji = g("if-emoji"); it.syn = g("if-syn").split(/[,،]/).map(function (x) { return x.trim(); }).filter(Boolean); it.cat = g("if-cat"); it.lvl = +g("if-lvl");
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-act],[data-ui],[data-mode],[data-teams],[data-cat],[data-level],[data-time],[data-mem],[data-tab],[data-del-player],[data-pickname],[data-team-cycle],[data-vote],[data-edit],[data-del],[data-del-yes],[data-del-no]");
    if (!el || el === document.documentElement) return; // (1.58) html[data-mode=dark] كان يلتقط كـ«نمط اللعب» فتنكسر الإعدادات بالداكن عند أي ضغطة بمساحة فاضية
    var d = el.dataset;
    if (e.detail > 1 && (d.act || (d.ui && d.ui !== "rounds-" && d.ui !== "rounds+"))) return;
    if (d.ui) return ui(d.ui, el, e);
    if (d.act) return act(d.act, el);
    if (d.mode) { settings.mode = d.mode; if (d.mode === "teams") settings.teamOf = settings.players.map(function (n, i) { return i % settings.teamCount; }); saveSettings(); setupErr = ""; render(); return; }
    if (d.teams) { settings.teamCount = +d.teams; settings.teamOf = settings.players.map(function (n, i) { return i % settings.teamCount; }); saveSettings(); render(); return; }
    if (d.cat) {
      if (d.cat === "all") settings.cats = [];
      else { var i = settings.cats.indexOf(d.cat); if (i >= 0) settings.cats.splice(i, 1); else settings.cats.push(d.cat); if (settings.cats.length === CATS.length) settings.cats = []; }
      saveSettings(); render(); return;
    }
    if (d.level != null) { settings.level = +d.level; saveSettings(); render(); return; }
    if (d.time) { settings.turnTime = +d.time; saveSettings(); render(); return; }
    if (d.mem) { settings.memTime = +d.mem; saveSettings(); render(); return; }
    if (d.pickname) {
      var pn = d.pickname, ix = -1; settings.players.forEach(function (n, q) { if (ix < 0 && n.trim() === pn) ix = q; });
      if (ix >= 0) { settings.players.splice(ix, 1); settings.teamOf.splice(ix, 1); }
      else if (settings.players.length >= 16) { setupErr = "الحد الأقصى 16 لاعب."; }
      else { settings.players.push(pn); settings.teamOf.push((settings.players.length - 1) % settings.teamCount); setupErr = ""; }
      saveSettings(); render(); return;
    }
    if (d.delPlayer != null) { var k = +d.delPlayer; settings.players.splice(k, 1); settings.teamOf.splice(k, 1); saveSettings(); render(); return; }
    if (d.teamCycle != null) { var j = +d.teamCycle; settings.teamOf[j] = ((settings.teamOf[j] || 0) + 1) % settings.teamCount; saveSettings(); setupErr = ""; render(); return; }
    if (d.vote) { var v = d.vote.split(":"); modal.votes[v[0]] = v[1] === "1"; render(); return; }
    if (d.edit) { var it = item(d.edit); modal = { type: "edit", isNew: false, it: clone(it), photo: photo(it.id) }; render(); return; }
    if (d.del) { pendingDel = d.del; render(); return; }
    if (d.delNo) { pendingDel = null; render(); return; }
    if (d.delYes) { bank = bank.filter(function (x) { return x.id !== d.delYes; }); Store.del(K.img + d.delYes); saveBank(); pendingDel = null; toast("انحذف"); render(); return; }
  });

  document.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target;
    if (f.id === "add-player") {
      var inp = document.getElementById("new-player"), n = inp.value.trim();
      if (!n) return;
      if (settings.players.length >= 16) { setupErr = "الحد الأقصى 16 لاعب."; render(); return; }
      if (settings.players.some(function (x) { return x.trim() === n; })) { setupErr = "الاسم «" + n + "» موجود، اكتبوا اسم ثاني."; render(); return; }
      settings.players.push(n); settings.teamOf.push((settings.players.length - 1) % settings.teamCount); saveSettings(); setupErr = ""; render();
      var ni = document.getElementById("new-player"); if (ni) ni.focus();
    } else if (f.id === "guess-form") act("check");
    else if (f.id === "item-form") {
      keepForm();
      var it = modal.it;
      if (!it.name.trim()) { modal.err = "اكتب اسم الشيء."; render(); return; }
      it.name = it.name.trim(); it.emoji = it.emoji.trim() || "❓";
      if (!it.id) it.id = "u" + Date.now();
      var i = bank.findIndex(function (x) { return x.id === it.id; });
      if (i >= 0) bank[i] = it; else bank.push(it);
      saveBank();
      if (modal.photo) { if (!Store.setRaw(K.img + it.id, modal.photo)) toast("المساحة ما تكفي للصورة — جرّب صورة أصغر"); }
      else if (modal.photoDel) Store.del(K.img + it.id);
      modal = null; toast("انحفظ ✅"); render();
    }
  });

  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el.dataset.opt) { settings[el.dataset.opt] = el.checked; saveSettings(); render(); }
    else if (el.dataset.bf && el.tagName === "SELECT") { bankF[el.dataset.bf] = el.value; render(); }
    else if (el.id === "if-photo" && el.files && el.files[0]) {
      keepForm();
      resizeImage(el.files[0], function (url) { if (!modal) return; if (url) { modal.photo = url; modal.photoDel = false; } else modal.err = "ما قدرت أقرأ الصورة."; render(); });
    }
  });
  document.addEventListener("input", function (e) {
    if (e.target.dataset.bf === "q") { bankF.q = e.target.value; render(); var s = document.getElementById("bf-q"); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
  });
  document.addEventListener("keydown", function (e) {
    if (e.repeat && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); return; }
    if (e.key === "Escape" && modal && modal.type !== "vote") { modal = null; render(); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName || "") || modal) return;
    if (e.key === " " || e.key === "Enter") {
      if (e.target.tagName === "BUTTON" || e.target.tagName === "A") return;
      if (view === "game") { e.preventDefault(); primary(); }
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && game && game.phase === "guess" && !game.cur.paused) { game.cur.paused = true; commit(); }
  });

  if (game && game.phase !== "over") ensureTimer();
  render();
})();
