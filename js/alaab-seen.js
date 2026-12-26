/* «ألعاب» — ذاكرة «شوهد» عبر البنوك والجلسات: إجابات وش الصح ∩ سين جيم ∩ حروف تتقاطع،
 * وأسئلة/عناصر جولات ورتّبها تتكرر، ومجموعات grp (حقيقة واحدة بصيغتين) تُسرّب إجابة
 * سؤال بسؤال آخر. هذه الذاكرة المشتركة (localStorage على جهاز المضيف) تسجّل عند الاختيار:
 * الإجابة المطبَّعة، نص السؤال (q:)، مجموعة الحقيقة (grp:)، ومعرّف العنصر بنطاقه (id:).
 * عند الاختيار تفضّل غير المشاهد؛ وإن لم يكفِ غيرُ المشاهد فالأقدم مشاهدةً (نافذة الثلث
 * الأقدم، بحد أدنى min) — تفضيل لا منع: لا ترجع قائمة فارغة أبدًا ما دامت المدخلات غير
 * فارغة، فلا تنكسر لعبة عند استنفاد البنك. تنتهي الذاكرة بعد ٩٠ يومًا وتُقصّ عند ٤٠٠٠
 * مفتاح (الأحدث يبقى). تعمل في المتصفح وفي Node (بلا تخزين) للاختبار. */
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
  /* مفتاح خام جاهز (q:/grp:/id: أو إجابة مطبَّعة): التسجيل والقراءة بزمن المشاهدة */
  function markKey(k) { if (!k) return; load(); mem[k] = Date.now(); save(); }
  function atKey(k) { return k ? (+load()[k] || 0) : 0; }
  function mark(answer) { var k = norm(answer); if (k) markKey(k); }
  function markMany(list) { (list || []).forEach(mark); }
  function isSeen(answer) { var k = norm(answer); return !!k && !!atKey(k); }
  function markQ(q) { var k = norm(q); if (k) markKey("q:" + k); }
  function isSeenQ(q) { var k = norm(q); return !!k && !!atKey("q:" + k); }
  /* مجموعة حقيقة واحدة/متقاربة (grp ببيانات وش الصح): ظهور عضو = مشاهدة للمجموعة كلها */
  function grpKey(g) { g = String(g == null ? "" : g).trim(); return g ? "grp:" + g : ""; }
  function markGrp(g) { markKey(grpKey(g)); }
  function isSeenGrp(g) { return !!atKey(grpKey(g)); }
  /* معرّف عنصر بنطاق لعبة/نوع (id:<scope>:<id>) — لبنوك بلا نص/إجابة قابلة للمقارنة،
   * وللتقاطع بين لعبتين على بنك واحد (رتّبها ∩ ترتيب جولات بنفس المعرّف الأصلي). */
  function idKey(scope, id) {
    scope = String(scope == null ? "" : scope).trim(); id = String(id == null ? "" : id).trim();
    return scope && id ? "id:" + scope + ":" + id : "";
  }
  function markId(scope, id) { markKey(idKey(scope, id)); }
  function isSeenId(scope, id) { return !!atKey(idKey(scope, id)); }

  /* نواة التفضيل: درجة العنصر = أحدث زمن مشاهدة بين مفاتيحه (0 = لم يُشاهد).
   * غير المشاهد يكفي (≥min) ← هو وحده. وإلا نافذة الأقدم: مرتبة تصاعديًا بالزمن
   * (غير المشاهد أولًا) بحجم max(min, ثلث القائمة) — فلا يعود الأحدث إلا عند
   * استنفاد حقيقي، ولا تفرغ القائمة أبدًا. */
  function preferKeys(list, getKeys, min) {
    if (!list || !list.length) return list;
    var scored = list.map(function (x) {
      var ks = getKeys(x) || [], at = 0;
      for (var i = 0; i < ks.length; i++) at = Math.max(at, atKey(ks[i]));
      return { x: x, at: at };
    });
    var fresh = scored.filter(function (s) { return !s.at; });
    if (fresh.length >= Math.max(1, min || 1)) return fresh.map(function (s) { return s.x; });
    var n = Math.min(list.length, Math.max(Math.max(1, min || 1), Math.ceil(list.length / 3)));
    return scored.slice().sort(function (a, b) { return a.at - b.at; }).slice(0, n).map(function (s) { return s.x; });
  }
  function prefer(list, getAnswer, min) {
    return preferKeys(list, function (x) { var k = norm(getAnswer(x)); return k ? [k] : []; }, min);
  }
  function preferQ(list, getQ, min) {
    return preferKeys(list, function (x) { var k = norm(getQ(x)); return k ? ["q:" + k] : []; }, min);
  }
  /* بلا grp = لا مجموعة تُسرَّب، فهو «جديد» دائمًا من هذه الزاوية */
  function preferGrp(list, getGrp, min) {
    return preferKeys(list, function (x) { var k = grpKey(getGrp(x)); return k ? [k] : []; }, min);
  }
  function preferId(list, scope, getId, min) {
    return preferKeys(list, function (x) { var k = idKey(scope, getId(x)); return k ? [k] : []; }, min);
  }
  function count() { return Object.keys(load()).length; }
  function clear() { mem = {}; try { if (root.localStorage) root.localStorage.removeItem(KEY); } catch (e) {} }
  var api = { norm: norm, mark: mark, markMany: markMany, isSeen: isSeen, prefer: prefer,
    markQ: markQ, isSeenQ: isSeenQ, preferQ: preferQ,
    markGrp: markGrp, isSeenGrp: isSeenGrp, preferGrp: preferGrp,
    markId: markId, isSeenId: isSeenId, preferId: preferId,
    markKey: markKey, atKey: atKey, preferKeys: preferKeys, idKey: idKey,
    count: count, clear: clear };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ALAAB_SEEN = api;
})(typeof window !== "undefined" ? window : globalThis);
