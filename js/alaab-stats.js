/* «ألعاب» — إحصائيات محلية وحالة الكتالوج (تعطيل/حذف) — بلا خادم ولا حساب.
   كل البيانات في localStorage على هذا الجهاز فقط، ولا تغادره أبدًا.
   ALAAB_STATS.event(gameId, type): open|start|complete|skip|replay|roundStart|roundComplete|
   continue|abandon|interrupt|resumeOk|resumeFail — مؤشرات متعة اجتماعية لا استخدام فقط:
   زمن الوصول لأول لعب، إكمال الجولة، الاستمرار الطوعي، انسحاب/تخطي، استئناف، تنوع فائزين.
   ALAAB_CATALOG_STATE: تعطيل/حذف بطاقة من الكتالوج محليًا (قابل للاسترجاع من اللوحة). */
(function () {
  "use strict";
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  var lastSaveError = "";
  /* فشل الحفظ لا يُبتلع: يُسجَّل ويُبث حدثًا تعرضه اللوحة */
  function save(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); lastSaveError = ""; return true; }
    catch (e) {
      lastSaveError = "فشل حفظ الإحصائيات/حالة الكتالوج على الجهاز (مساحة ممتلئة غالبًا)";
      try { if (window.dispatchEvent && typeof CustomEvent !== "undefined")
        window.dispatchEvent(new CustomEvent("alaab-save-error", { detail: lastSaveError })); } catch (e2) {}
      return false;
    }
  }
  var SKEY = "alaab_stats_v1", CKEY = "alaab_catalog_state_v1", SNAP = "alaab_catalog_snapshot_v1";
  var TYPES = { open: 1, start: 1, complete: 1, skip: 1, replay: 1, roundStart: 1,
    roundComplete: 1, "continue": 1, abandon: 1, interrupt: 1, resumeOk: 1, resumeFail: 1 };

  function blank() { return { open: 0, start: 0, complete: 0, skip: 0, replay: 0, roundStart: 0,
    roundComplete: 0, "continue": 0, abandon: 0, interrupt: 0, resumeOk: 0, resumeFail: 0,
    firstPlayMsTotal: 0, firstPlaySamples: 0, winners: {}, last: 0 }; }
  function all() { var s = load(SKEY, {}); return (s && typeof s === "object" && !Array.isArray(s)) ? s : {}; }

  window.ALAAB_STATS = {
    lastSaveError: function () { return lastSaveError; },
    event: function (game, type) {
      if (!game || !TYPES[type]) return;
      var s = all(); if (!s[game]) s[game] = blank();
      s[game][type] = (+s[game][type] || 0) + 1; s[game].last = Date.now();
      save(SKEY, s);
    },
    get: function (game) { var s = all(); return Object.assign(blank(), s[game] || {}); },
    all: all,
    /* ملخص مرتب بالشعبية (بدايات اللعب) مع نسب إكمال/تخطي/إعادة */
    summary: function () {
      var s = all(), rows = Object.keys(s).map(function (id) {
        var g = Object.assign(blank(), s[id]);
        var base = Math.max(1, g.start);
        return { id: id, open: g.open, start: g.start, complete: g.complete, skip: g.skip,
          replay: g.replay, last: g.last,
          completionRate: g.start ? g.complete / base : 0,
          skipRate: g.start ? g.skip / base : 0,
          replayRate: g.complete ? g.replay / Math.max(1, g.complete) : 0,
          roundStart: g.roundStart || 0, roundComplete: g.roundComplete || 0,
          roundCompletionRate: g.roundStart ? (g.roundComplete || 0) / g.roundStart : 0,
          voluntaryContinue: g["continue"] || 0,
          voluntaryRate: g.roundComplete ? (g["continue"] || 0) / g.roundComplete : 0,
          abandon: g.abandon || 0,
          withdrawalRate: g.roundStart ? ((g.skip || 0) + (g.abandon || 0)) / g.roundStart : 0,
          interrupt: g.interrupt || 0, resumeOk: g.resumeOk || 0, resumeFail: g.resumeFail || 0,
          resumeRate: (g.resumeOk || 0) + (g.resumeFail || 0)
            ? (g.resumeOk || 0) / ((g.resumeOk || 0) + (g.resumeFail || 0)) : 0,
          avgFirstPlaySec: g.firstPlaySamples ? (g.firstPlayMsTotal / g.firstPlaySamples) / 1000 : 0,
          uniqueWinners: Object.keys(g.winners || {}).length,
          winnerDiversity: g.complete ? Math.min(1, Object.keys(g.winners || {}).length / g.complete) : 0 };
      });
      var totalStart = rows.reduce(function (a, r) { return a + r.start; }, 0);
      rows.forEach(function (r) { r.popularity = totalStart ? r.start / totalStart : 0; });
      return rows.sort(function (a, b) { return b.start - a.start || b.open - a.open; });
    },
    reset: function () { save(SKEY, {}); }
  };

  /* قياس اجتماعي + حفظ حالة للاستئناف بعد انقطاع (إغلاق/مكالمة/بطارية) */
  var homeAt = {};
  window.ALAAB_SOCIAL = {
    homeShown: function (game) { homeAt[game] = Date.now(); },
    started: function (game) {
      ALAAB_STATS.event(game, "start");
      if (homeAt[game]) {
        var ms = Date.now() - homeAt[game];
        if (ms >= 0 && ms < 30 * 60 * 1000) {
          var s = all(); if (!s[game]) s[game] = blank();
          s[game].firstPlayMsTotal = (+s[game].firstPlayMsTotal || 0) + ms;
          s[game].firstPlaySamples = (+s[game].firstPlaySamples || 0) + 1;
          save(SKEY, s);
        }
        delete homeAt[game];
      }
    },
    winner: function (game, name) {
      if (!name) return;
      var s = all(); if (!s[game]) s[game] = blank();
      if (!s[game].winners) s[game].winners = {};
      s[game].winners[String(name).slice(0, 24)] = (+s[game].winners[String(name).slice(0, 24)] || 0) + 1;
      save(SKEY, s);
    },
    saveSnapshot: function (game, snap) {
      try { localStorage.setItem("alaab_resume_" + game, JSON.stringify(
        Object.assign({ at: Date.now() }, snap))); } catch (e) {}
    },
    loadSnapshot: function (game) {
      try {
        var v = JSON.parse(localStorage.getItem("alaab_resume_" + game) || "null");
        if (!v || !v.at || Date.now() - v.at > 24 * 3600 * 1000) return null;
        return v;
      } catch (e) { ALAAB_STATS.event(game, "resumeFail"); return null; }
    },
    clearSnapshot: function (game) { try { localStorage.removeItem("alaab_resume_" + game); } catch (e) {} },
    watchInterrupt: function (game, getSnap) {
      document.addEventListener("visibilitychange", function () {
        if (document.hidden) { var snap = getSnap && getSnap(); if (snap) {
          ALAAB_STATS.event(game, "interrupt"); window.ALAAB_SOCIAL.saveSnapshot(game, snap); } }
      });
    }
  };

  function state() {
    var s = load(CKEY, {});
    return { disabled: Array.isArray(s.disabled) ? s.disabled : [],
             deleted: Array.isArray(s.deleted) ? s.deleted : [] };
  }
  window.ALAAB_CATALOG_STATE = {
    get: state,
    isHidden: function (id) { var s = state(); return s.disabled.indexOf(id) >= 0 || s.deleted.indexOf(id) >= 0; },
    /* mode: "on" | "disabled" | "deleted" — الحذف محلي من الكتالوج فقط، لا يمس ملفات اللعبة */
    set: function (id, mode) {
      var s = state();
      s.disabled = s.disabled.filter(function (x) { return x !== id; });
      s.deleted = s.deleted.filter(function (x) { return x !== id; });
      if (mode === "disabled") s.disabled.push(id);
      if (mode === "deleted") s.deleted.push(id);
      save(CKEY, s); return s;
    },
    saveSnapshot: function (cards) { if (Array.isArray(cards) && cards.length) save(SNAP, cards); },
    snapshot: function () { var s = load(SNAP, []); return Array.isArray(s) ? s : []; }
  };
})();
