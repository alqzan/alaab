/* «ألعاب» — نظام إدارة محتوى محلي (CMS) بلا خادم: مسودة ← مراجعة ← اعتماد/تعطيل،
   بلاغات، وسوم حساسية، وتقييم بنك من ١٠٠ (صحة ٢٥ · وضوح ٢٠ · متعة ٢٠ · عدالة ١٥ ·
   لغة ١٠ · أصالة ١٠) والاعتماد من ٨٥ فأعلى فقط. التخزين localStorage على الجهاز.

   صدق الزرع (إصلاح تدقيق 2026-12-24): عناصر البنوك تُزرع بحالة «seeded»:
   تلعب فعليًا لكنها ليست «معتمدة» ولا تحمل درجة فردية مختلقة (كانت ٩١ للكل).
   تحمل فقط مصدر مراجعة البنك ودرجته المتوقعة على مستوى اللعبة إن وُثّقت
   (docs/bank-quality.md / docs/agent-reports/new-games-quality.md)، ودرجاتها
   الفردية صفرية حتى يقيّمها إنسان في اللوحة ويعتمدها من ٨٥ فأعلى.
   تحرير عنصر مزروع يُطبَّق فوق كائن البنك في filterBank (override) فيغيّر اللعب،
   وحذفه tombstone معطّل لا يعيده للعب (الحذف الحقيقي لليدوي/المستورد فقط).
   الحساسية تُفرض: وضع المضيف «عائلي» يستبعد adult، و«آمن فقط» يستبعد
   adult وfamily معًا، وblocked لا يلعب أبدًا. تعطيل كل البنك لا يعيد المعطّل
   بصمت: filterBank يعيد فارغًا ويسجّل bankWarning تعرضه اللعبة/اللوحة. */
(function () {
  "use strict";
  var KEY = "alaab_cms_v1", HOST_KEY = "alaab_host_v1",
      GAME_SET_KEY = "alaab_game_settings_v1", PIN_KEY = "alaab_admin_pin_v1";
  var WEIGHTS = { accuracy: 25, clarity: 20, fun: 20, fairness: 15, language: 10, originality: 10 };
  var LABELS = { accuracy: "الصحة", clarity: "الوضوح", fun: "المتعة", fairness: "العدالة", language: "اللغة", originality: "الأصالة" };
  var STATUSES = ["draft", "review", "seeded", "approved", "disabled", "reported"];
  var STATUS_AR = { draft: "مسودة", review: "قيد المراجعة", seeded: "مزروع — يلعب، غير معتمد فرديًا",
    approved: "معتمد", disabled: "معطّل", reported: "مُبلَّغ عنه" };
  var SENSITIVITY = ["safe", "family", "adult", "blocked"];
  var SENS_AR = { safe: "آمن للجميع", family: "عائلي (يُفضّل إشراف)", adult: "للكبار/الأزواج", blocked: "محظور — لا يُعتمد ولا يلعب" };
  var HOST_MODES = ["standard", "family", "safe"];
  var HOST_MODE_AR = { standard: "عادي (كل الحساسيات عدا المحظور)",
    family: "عائلي (يستبعد محتوى الكبار adult)",
    safe: "آمن فقط (يستبعد adult وfamily)" };
  var APPROVE_MIN = 85;
  /* درجة البنك المتوقعة على مستوى اللعبة من تقارير جودة موثقة — ليست درجة عنصر.
     ما لا تقرير له: expectedGrade=null ويُزرع «غير متحقق» بلا أي ادعاء. */
  var BANK_META = {
    mz: { grade: 7,   review: "docs/agent-reports/new-games-quality.md", sensitivity: "safe" },
    bm: { grade: 5.5, review: "docs/agent-reports/new-games-quality.md", sensitivity: "safe" },
    nh: { grade: 6.5, review: "docs/agent-reports/new-games-quality.md", sensitivity: "safe" },
    wsh: { grade: 8.5, review: "docs/bank-quality.md + quality-wsh.md", sensitivity: "family" },
    sj: { grade: 8.5, review: "docs/bank-quality.md + quality-sj.md", sensitivity: "safe" },
    hu: { grade: 8,   review: "docs/bank-quality.md + quality-hu.md", sensitivity: "safe" },
    kh: { grade: 8,   review: "docs/bank-quality.md + quality-kh.md", sensitivity: "safe" },
    br: { grade: 8.5, review: "docs/bank-quality.md + quality-br.md", sensitivity: "safe" },
    cp: { grade: 8.5, review: "docs/bank-quality.md + quality-cp.md", sensitivity: "adult" },
    rt: { grade: 8.5, review: "docs/bank-quality.md + quality-rt.md", sensitivity: "safe" },
    sw: { grade: 8,   review: "docs/bank-quality.md + quality-sw.md", sensitivity: "safe" }
  };
  var FAKE_SEED_SCORES = { accuracy: 23, clarity: 18, fun: 18, fairness: 14, language: 9, originality: 9 };

  var saveErrorListeners = [], lastSaveError = "", bankWarnings = {};
  function notifySaveError(msg) {
    lastSaveError = msg;
    saveErrorListeners.forEach(function (fn) { try { fn(msg); } catch (e) {} });
    try {
      if (typeof window !== "undefined" && window.dispatchEvent && typeof CustomEvent !== "undefined")
        window.dispatchEvent(new CustomEvent("alaab-save-error", { detail: msg }));
    } catch (e) {}
  }
  /* الحفظ لا يُبتلع: يعيد false وينبّه المستمعين (اللوحة تعرضه) عند امتلاء التخزين */
  function saveKey(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); lastSaveError = ""; return true; }
    catch (e) {
      notifySaveError("فشل الحفظ على الجهاز (مساحة التخزين ممتلئة غالبًا) — آخر تغيير لم يُحفظ. " +
        "صدّروا JSON من اللوحة وحرّروا مساحة ثم أعيدوا المحاولة.");
      return false;
    }
  }
  function loadKey(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key) || "null"); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function isFakeSeed(it) {
    if (!it || it.source !== "bank" || it.status !== "approved" || it.verified) return false;
    var s = it.scores || {};
    return Object.keys(FAKE_SEED_SCORES).every(function (k) { return +s[k] === FAKE_SEED_SCORES[k]; });
  }
  function load() {
    var v = loadKey(KEY, null);
    if (!v || !Array.isArray(v.items)) return { items: [], reports: [] };
    v.reports = Array.isArray(v.reports) ? v.reports : [];
    /* ترحيل الزرع القديم: «معتمد ٩١» المختلق يصير seeded بدرجات صفرية ومصدر موثق */
    var migrated = false;
    v.items.forEach(function (it) {
      if (isFakeSeed(it)) {
        var meta = BANK_META[it.game] || {};
        it.status = "seeded"; it.scores = {}; it.verified = false;
        if (!it.reviewSource) it.reviewSource = meta.review || "";
        if (it.expectedGrade == null) it.expectedGrade = meta.grade != null ? meta.grade : null;
        migrated = true;
      }
    });
    if (migrated) saveKey(KEY, v);
    return v;
  }
  function save(db) { return saveKey(KEY, db); }
  var SAVE_FAIL = { ok: false, error: "فشل الحفظ على الجهاز — لم يُحفظ التغيير (مساحة ممتلئة غالبًا)" };

  function clampScores(s) {
    var out = {}; s = s || {};
    Object.keys(WEIGHTS).forEach(function (k) {
      var v = +s[k]; out[k] = isFinite(v) ? Math.max(0, Math.min(WEIGHTS[k], v)) : 0;
    });
    return out;
  }
  function score(item) {
    var s = clampScores(item && item.scores), t = 0;
    Object.keys(WEIGHTS).forEach(function (k) { t += s[k]; });
    return Math.round(t * 10) / 10;
  }
  function cleanTags(t) {
    if (typeof t === "string") t = t.split(/[،,]/);
    if (!Array.isArray(t)) return [];
    return t.map(function (x) { return String(x || "").trim().slice(0, 30); }).filter(Boolean).slice(0, 12);
  }
  function normalize(it, old) {
    it = it || {}; old = old || {};
    var status = STATUSES.indexOf(it.status) >= 0 ? it.status : (old.status || "draft");
    var meta = BANK_META[it.game || old.game] || {};
    return {
      id: String(it.id || old.id || ("cms" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36))),
      game: String(it.game || old.game || "").slice(0, 24),
      title: String(it.title != null ? it.title : old.title || "").slice(0, 160),
      body: String(it.body != null ? it.body : old.body || "").slice(0, 600),
      answer: String(it.answer != null ? it.answer : old.answer || "").slice(0, 300),
      tags: cleanTags(it.tags != null ? it.tags : old.tags),
      sensitivity: SENSITIVITY.indexOf(it.sensitivity) >= 0 ? it.sensitivity : (old.sensitivity || "safe"),
      status: status,
      scores: clampScores(it.scores || old.scores),
      source: ["bank", "manual", "import"].indexOf(it.source) >= 0 ? it.source : (old.source || "manual"),
      /* مصدر مراجعة البنك ودرجته المتوقعة (مستوى لعبة) — لا درجة عنصر مختلقة */
      reviewSource: String(it.reviewSource != null ? it.reviewSource : old.reviewSource || meta.review || "").slice(0, 160),
      expectedGrade: it.expectedGrade != null ? +it.expectedGrade
        : (old.expectedGrade != null ? old.expectedGrade : (meta.grade != null ? meta.grade : null)),
      verified: !!(it.verified != null ? it.verified : old.verified),
      edited: !!(it.edited != null ? it.edited : old.edited),
      tombstone: !!(it.tombstone != null ? it.tombstone : old.tombstone),
      difficulty: String(it.difficulty != null ? it.difficulty : old.difficulty || "").slice(0, 24),
      sourceUrl: String(it.sourceUrl != null ? it.sourceUrl : old.sourceUrl || "").slice(0, 300),
      prevStatus: STATUSES.indexOf(it.prevStatus) >= 0 ? it.prevStatus : (old.prevStatus || ""),
      created: old.created || it.created || Date.now(),
      updated: Date.now()
    };
  }
  function approveCheck(item) {
    if (item.sensitivity === "blocked") return "وسم الحساسية «محظور» يمنع الاعتماد";
    if (!item.title.trim()) return "العنوان فاضي";
    var sc = score(item);
    if (sc < APPROVE_MIN) return "التقييم " + sc + " من ١٠٠ — الاعتماد من " + APPROVE_MIN +
      " فأعلى بتقييم بشري فعلي (المزروع seeded يلعب دون ادعاء اعتماد)";
    return "";
  }
  function hostSettings() {
    var h = loadKey(HOST_KEY, {});
    return { mode: HOST_MODES.indexOf(h.mode) >= 0 ? h.mode : "standard" };
  }
  function sensitivityAllowed(sens, mode) {
    if (sens === "blocked") return false;
    if (mode === "family") return sens !== "adult";
    if (mode === "safe") return sens === "safe";
    return true;
  }
  function pinHash(pin) { /* حاجز محلي بسيط على الجهاز — ليس أمانًا حقيقيًا (الباك-إند لاحقًا) */
    var h = 5381, s = "alaab-admin:" + String(pin);
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return "h" + h.toString(36);
  }

  window.ALAAB_CONTENT = {
    WEIGHTS: WEIGHTS, LABELS: LABELS, STATUSES: STATUSES, STATUS_AR: STATUS_AR,
    SENSITIVITY: SENSITIVITY, SENS_AR: SENS_AR, APPROVE_MIN: APPROVE_MIN,
    HOST_MODES: HOST_MODES, HOST_MODE_AR: HOST_MODE_AR,
    score: score, approveCheck: approveCheck,
    bankMeta: function (game) { return BANK_META[game] || null; },
    onSaveError: function (fn) { if (typeof fn === "function") saveErrorListeners.push(fn); },
    lastSaveError: function () { return lastSaveError; },
    bankWarning: function (game) { return bankWarnings[game] || null; },
    hostSettings: hostSettings,
    setHostMode: function (mode) {
      if (HOST_MODES.indexOf(mode) < 0) return { ok: false, error: "وضع غير معروف" };
      return saveKey(HOST_KEY, { mode: mode }) ? { ok: true, mode: mode } : SAVE_FAIL;
    },
    sensitivityAllowed: sensitivityAllowed,
    /* إعدادات ألعاب من اللوحة (جولات/مؤقت/لاعبون) — تقرأها الألعاب فعليًا عند البدء */
    gameSettings: function (game) {
      var all = loadKey(GAME_SET_KEY, {});
      return (all && all[game]) || {};
    },
    setGameSettings: function (game, patch) {
      var all = loadKey(GAME_SET_KEY, {}); if (!all || typeof all !== "object") all = {};
      var cur = Object.assign({}, all[game] || {});
      ["rounds", "timer", "players"].forEach(function (k) {
        if (patch && patch[k] != null && patch[k] !== "") {
          var v = Math.round(+patch[k]);
          if (isFinite(v)) cur[k] = k === "players" ? Math.max(2, Math.min(8, v))
            : k === "rounds" ? Math.max(1, Math.min(30, v)) : Math.max(0, Math.min(600, v));
        }
      });
      all[game] = cur;
      return saveKey(GAME_SET_KEY, all) ? { ok: true, settings: cur } : SAVE_FAIL;
    },
    clearGameSettings: function (game) {
      var all = loadKey(GAME_SET_KEY, {}); delete all[game];
      return saveKey(GAME_SET_KEY, all) ? { ok: true } : SAVE_FAIL;
    },
    hasPin: function () { return !!loadKey(PIN_KEY, ""); },
    setPin: function (pin) {
      pin = String(pin || "");
      if (pin.length < 4) return { ok: false, error: "PIN من ٤ خانات على الأقل" };
      return saveKey(PIN_KEY, pinHash(pin)) ? { ok: true } : SAVE_FAIL;
    },
    clearPin: function () {
      try { localStorage.removeItem(PIN_KEY); return { ok: true }; }
      catch (e) { return SAVE_FAIL; }
    },
    checkPin: function (pin) {
      var stored = loadKey(PIN_KEY, "");
      return !stored || stored === pinHash(pin);
    },
    list: function (filter) {
      filter = filter || {};
      return load().items.filter(function (it) {
        if (filter.game && it.game !== filter.game) return false;
        if (filter.status && it.status !== filter.status) return false;
        if (filter.sensitivity && it.sensitivity !== filter.sensitivity) return false;
        if (filter.q) {
          var hay = (it.title + " " + it.body + " " + it.answer + " " + (it.tags || []).join(" ")).toLowerCase();
          if (hay.indexOf(String(filter.q).toLowerCase()) < 0) return false;
        }
        return true;
      });
    },
    get: function (id) { return load().items.filter(function (x) { return x.id === id; })[0] || null; },
    upsert: function (item) {
      var db = load(), i = -1;
      db.items.forEach(function (x, k) { if (x.id === item.id) i = k; });
      var old = i >= 0 ? db.items[i] : null;
      var it = normalize(item, old);
      /* تحرير عنصر بنك = override يُطبَّق في اللعب؛ نعلّمه edited عند تغيّر حقول المحتوى */
      if (old && it.source === "bank" && (it.title !== old.title || it.body !== old.body ||
          it.answer !== old.answer || it.sensitivity !== old.sensitivity ||
          it.tags.join("|") !== (old.tags || []).join("|"))) it.edited = true;
      if (it.status === "approved") {
        var err = approveCheck(it); if (err) return { ok: false, error: err };
        it.verified = true;
      }
      if (i >= 0) db.items[i] = it; else db.items.push(it);
      return save(db) ? { ok: true, item: it } : SAVE_FAIL;
    },
    setStatus: function (id, status) {
      if (STATUSES.indexOf(status) < 0) return { ok: false, error: "حالة غير معروفة" };
      var db = load(), it = null;
      db.items.forEach(function (x) { if (x.id === id) it = x; });
      if (!it) return { ok: false, error: "العنصر غير موجود" };
      if (status === "approved") {
        var err = approveCheck(it); if (err) return { ok: false, error: err };
        it.verified = true;
      }
      if (status !== "disabled") it.tombstone = false;
      it.status = status; it.updated = Date.now();
      return save(db) ? { ok: true, item: it } : SAVE_FAIL;
    },
    /* حذف عنصر بنك = tombstone معطّل يبقى خارج اللعب؛ الحذف الحقيقي لليدوي/المستورد فقط */
    remove: function (id) {
      var db = load(), it = null;
      db.items.forEach(function (x) { if (x.id === id) it = x; });
      if (!it) return { ok: false, error: "العنصر غير موجود" };
      if (it.source === "bank") {
        it.status = "disabled"; it.tombstone = true; it.updated = Date.now();
        return save(db) ? { ok: true, tombstone: true, item: it } : SAVE_FAIL;
      }
      db.items = db.items.filter(function (x) { return x.id !== id; });
      return save(db) ? { ok: true, tombstone: false } : SAVE_FAIL;
    },
    /* بلاغ لاعب: يُسجَّل ويحوّل العنصر إلى «مُبلَّغ عنه» بانتظار المراجعة (يخرج من اللعب) */
    report: function (game, itemId, reason, title) {
      var db = load(), it = null;
      db.items.forEach(function (x) { if (x.id === itemId) it = x; });
      if (!it) { /* عنصر بنك لم يُزرع بعد: نزرعه كمُبلَّغ عنه حتى لا يرجع للعب */
        var meta = BANK_META[game] || {};
        it = normalize({ id: itemId, game: game, title: title || itemId, status: "reported",
          source: "bank", sensitivity: meta.sensitivity || "safe", prevStatus: "seeded" });
        db.items.push(it);
      } else { it.prevStatus = it.status; it.status = "reported"; }
      it.updated = Date.now();
      db.reports.push({ id: "rep" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
        game: game, itemId: itemId,
        reason: String(reason || "بلاغ من داخل اللعبة").slice(0, 200), at: Date.now(), resolved: false });
      return save(db) ? { ok: true } : SAVE_FAIL;
    },
    reports: function () { return load().reports.slice().reverse(); },
    /* معالجة بلاغ بقرار مرتبط بالعنصر: restore يعيده لحالته قبل البلاغ، disable يعطّله */
    resolveReport: function (id, decision) {
      var db = load(), rep = null;
      db.reports.forEach(function (r) { if (r.id === id) { r.resolved = true; rep = r; } });
      if (rep && (decision === "restore" || decision === "disable")) {
        db.items.forEach(function (x) {
          if (x.id !== rep.itemId) return;
          if (decision === "disable") { x.status = "disabled"; x.tombstone = x.source === "bank"; }
          else if (x.status === "reported")
            x.status = x.prevStatus && x.prevStatus !== "reported" ? x.prevStatus
              : (x.source === "bank" ? "seeded" : "review");
          x.updated = Date.now();
        });
      }
      return save(db) ? { ok: true } : SAVE_FAIL;
    },
    /* زرع بنك لعبة في اللوحة (مرة واحدة لكل عنصر) بحالة seeded صادقة:
       يلعب، بلا درجة فردية، مع مصدر مراجعة البنك ودرجته المتوقعة إن وُثّقت */
    seed: function (game, items, meta) {
      meta = meta || BANK_META[game] || {};
      var db = load(), have = {}, added = 0;
      db.items.forEach(function (x) { have[x.id] = 1; });
      (items || []).forEach(function (raw) {
        if (!raw || !raw.id || have[raw.id]) return;
        db.items.push(normalize(Object.assign({ game: game, status: "seeded", source: "bank",
          scores: {}, verified: false, edited: false,
          sensitivity: raw.sensitivity || meta.sensitivity || "safe",
          reviewSource: meta.review || "", expectedGrade: meta.grade != null ? meta.grade : null }, raw,
          { status: "seeded", source: "bank", scores: {} })));
        have[raw.id] = 1; added++;
      });
      if (added && !save(db)) return { ok: false, added: 0, error: SAVE_FAIL.error };
      return { ok: true, added: added };
    },
    /* بنك اللعب الفعلي:
       - يلعب: غير المزروع أصلًا (بنك اللعبة كما هو)، وseeded، وapproved.
       - يخرج: draft/review/disabled/reported/blocked، وadult في وضع عائلي،
         وfamily في وضع «آمن فقط» (حساسية غير المزروع = افتراضي اللعبة الموثق).
       - تحرير مزروع (edited) يُطبَّق فوق كائن البنك: opts.applyOverride(bankItem, cms)
         أو mapCustom(cms, bankItem) مدموجًا فوق الأصل.
       - اليدوي/المستورد المعتمد يدخل عبر mapCustom.
       - بنك فارغ بعد الترشيح يبقى فارغًا مع bankWarning صريح — لا عودة صامتة للمعطّل. */
    filterBank: function (game, bank, idOf, mapCustom, opts) {
      opts = opts || {};
      var mode = HOST_MODES.indexOf(opts.sensitivityMode) >= 0 ? opts.sensitivityMode : hostSettings().mode;
      var meta = BANK_META[game] || {};
      var defaultSens = opts.defaultSensitivity || meta.sensitivity || "safe";
      var db = load(), byId = {};
      db.items.forEach(function (x) { if (x.game === game) byId[x.id] = x; });
      var out = [];
      (bank || []).forEach(function (b) {
        var it = byId[idOf(b)];
        if (!it) {
          if (sensitivityAllowed(defaultSens, mode)) out.push(b);
          return;
        }
        if (it.status !== "approved" && it.status !== "seeded") return;
        if (!sensitivityAllowed(it.sensitivity, mode)) return;
        if (it.edited && it.source === "bank") {
          var overridden = null;
          if (opts.applyOverride) overridden = opts.applyOverride(b, it);
          else if (mapCustom) {
            var mapped = mapCustom(it, b);
            if (mapped) overridden = Array.isArray(b) ? mapped
              : Object.assign({}, b, mapped, { id: b.id != null ? b.id : mapped.id });
          }
          out.push(overridden || b);
        } else out.push(b);
      });
      if (mapCustom) db.items.forEach(function (x) {
        if (x.game === game && x.status === "approved" && x.source !== "bank" &&
            sensitivityAllowed(x.sensitivity, mode)) {
          var mapped = mapCustom(x, null); if (mapped) out.push(mapped);
        }
      });
      if ((bank || []).length && !out.length) {
        bankWarnings[game] = { game: game, mode: mode, at: Date.now(),
          reason: "كل عناصر بنك «" + game + "» خارج اللعب (تعطيل/بلاغ/وضع حساسية «" +
            HOST_MODE_AR[mode] + "») — لم يُعد أي عنصر معطّل بصمت؛ راجعوا لوحة التحكم." };
        if (opts.onEmpty) try { opts.onEmpty(bankWarnings[game]); } catch (e) {}
      } else delete bankWarnings[game];
      return out;
    },
    exportJSON: function () {
      var db = load();
      return JSON.stringify({ version: 2, exportedAt: Date.now(), items: db.items,
        reports: db.reports, host: hostSettings(),
        gameSettings: loadKey(GAME_SET_KEY, {}) }, null, 2);
    },
    importJSON: function (text) {
      var v; try { v = JSON.parse(text); } catch (e) { return { ok: false, error: "JSON غير صالح" }; }
      var items = Array.isArray(v) ? v : v.items;
      if (!Array.isArray(items)) return { ok: false, error: "ما فيه قائمة عناصر (items)" };
      var db = load(), have = {}, added = 0, rejected = 0, reportsAdded = 0;
      db.items.forEach(function (x) { have[x.id] = 1; });
      items.forEach(function (raw) {
        if (!raw || typeof raw !== "object") { rejected++; return; }
        var it = normalize(Object.assign({}, raw,
          { source: raw.source === "bank" ? "bank" : "import" }));
        if (have[it.id]) it.id = it.id + "-" + Math.floor(Math.random() * 1e5).toString(36);
        if (isFakeSeed(it)) { /* مستورد «معتمد ٩١» قديم لا يتجاوز الصدق أيضًا */
          it.status = "seeded"; it.scores = {};
        } else if (it.status === "approved" && approveCheck(it)) it.status = "review";
        if (it.status === "approved") it.verified = true;
        have[it.id] = 1; db.items.push(it); added++;
      });
      /* البلاغات تُحفظ عند الاستيراد (كانت تُفقد) وتُدمج بلا تكرار */
      if (Array.isArray(v.reports)) {
        var haveRep = {};
        db.reports.forEach(function (r) { haveRep[r.id] = 1; });
        v.reports.forEach(function (r) {
          if (!r || typeof r !== "object" || !r.itemId) return;
          var rep = { id: String(r.id || ("rep" + Math.floor(Math.random() * 1e9).toString(36))),
            game: String(r.game || "").slice(0, 24), itemId: String(r.itemId),
            reason: String(r.reason || "").slice(0, 200), at: +r.at || Date.now(),
            resolved: !!r.resolved };
          if (haveRep[rep.id]) return;
          haveRep[rep.id] = 1; db.reports.push(rep); reportsAdded++;
        });
      }
      if (!save(db)) return SAVE_FAIL;
      if (v.host && HOST_MODES.indexOf(v.host.mode) >= 0) saveKey(HOST_KEY, { mode: v.host.mode });
      if (v.gameSettings && typeof v.gameSettings === "object") saveKey(GAME_SET_KEY, v.gameSettings);
      return { ok: true, added: added, rejected: rejected, reportsAdded: reportsAdded };
    },
    counts: function () {
      var c = { total: 0, tombstones: 0, edited: 0 };
      STATUSES.forEach(function (s) { c[s] = 0; });
      var db = load();
      db.items.forEach(function (x) {
        c.total++; if (c[x.status] != null) c[x.status]++;
        if (x.tombstone) c.tombstones++; if (x.edited) c.edited++;
      });
      c.openReports = db.reports.filter(function (r) { return !r.resolved; }).length;
      return c;
    }
  };
})();
