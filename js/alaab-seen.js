/* «ألعاب» — ذاكرة «شوهد» عبر البنوك: إجابات وش الصح ∩ سين جيم ∩ حروف وألوف تتقاطع ~٢٣٠ إجابة،
 * فمن لعب لعبة يعرف إجابات الأخرى. هذه الذاكرة المشتركة (localStorage على جهاز المضيف) تسجّل
 * الإجابة المطبَّعة عند ظهورها في أي لعبة، وتفضّل عند الاختيار الأسئلة ذات الإجابات غير المشاهدة
 * (تفضيل لا منع: إذا لم يبقَ غير مشاهد رجعنا للكل حتى لا تنكسر اللعبة). تنتهي الذاكرة بعد ٩٠ يومًا
 * وتُقصّ عند ٤٠٠٠ إجابة (الأحدث يبقى). تعمل في المتصفح وفي Node (بلا تخزين) للاختبار. */
(function (root) {
  "use strict";
  var KEY = "alaab_seen_v1", TTL = 90 * 24 * 3600 * 1000, CAP = 4000;
  function norm(s) {
    return String(s == null ? "" : s).trim().toLowerCase()
      .replace(/[ً-ٰٟـ]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/^ال(?=\S)/, "").replace(/\s+/g, " ");
  }
  var mem = null;
  function load() {
    if (mem) return mem;
    mem = {};
    try {
      var raw = root.localStorage && root.localStorage.getItem(KEY);
      var o = raw ? JSON.parse(raw) : null;
      if (o && typeof o === "object") {
        var now = Date.now();
        Object.keys(o).forEach(function (k) { if (now - (+o[k] || 0) < TTL) mem[k] = +o[k]; });
      }
    } catch (e) {}
    return mem;
  }
  function save() {
    try {
      var keys = Object.keys(mem);
      if (keys.length > CAP) {
        keys.sort(function (a, b) { return mem[a] - mem[b]; });
        keys.slice(0, keys.length - CAP).forEach(function (k) { delete mem[k]; });
      }
      if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(mem));
    } catch (e) {}
  }
  function mark(answer) {
    var k = norm(answer); if (!k) return;
    load(); mem[k] = Date.now(); save();
  }
  function markMany(list) { (list || []).forEach(mark); }
  function isSeen(answer) { var k = norm(answer); return !!k && !!load()[k]; }
  /* يفضّل غير المشاهد: يرجّع الجزء غير المشاهد إن وُجد بحد أدنى (min)، وإلا القائمة كاملة */
  function prefer(list, getAnswer, min) {
    if (!list || !list.length) return list;
    var fresh = list.filter(function (x) { return !isSeen(getAnswer(x)); });
    return fresh.length >= Math.max(1, min || 1) ? fresh : list;
  }
  /* (P2-6) السؤال نفسه عبر البنوك (75 مجموعة متطابقة حرفياً): مفتاح q:
     بنفس الذاكرة/الانتهاء، فتفضيل سؤال لم يُرَ نصّه في لعبة ثانية. */
  function markQ(q) { var k = norm(q); if (!k) return; load(); mem["q:" + k] = Date.now(); save(); }
  function isSeenQ(q) { var k = norm(q); return !!k && !!load()["q:" + k]; }
  function preferQ(list, getQ, min) {
    if (!list || !list.length) return list;
    var fresh = list.filter(function (x) { return !isSeenQ(getQ(x)); });
    return fresh.length >= Math.max(1, min || 1) ? fresh : list;
  }
  function count() { return Object.keys(load()).length; }
  function clear() { mem = {}; try { if (root.localStorage) root.localStorage.removeItem(KEY); } catch (e) {} }
  var api = { norm: norm, mark: mark, markMany: markMany, isSeen: isSeen, prefer: prefer, markQ: markQ, isSeenQ: isSeenQ, preferQ: preferQ, count: count, clear: clear };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ALAAB_SEEN = api;
})(typeof window !== "undefined" ? window : globalThis);
