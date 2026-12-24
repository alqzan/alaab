/* «ألعاب» — محوّلات بنوك الألعاب للوحة التحكم (CMS).
   كل محوّل: يزرع بنك لعبته في اللوحة بحالة seeded (seedItems) ويطبّق
   filterBank على بنك اللعبة في مكانه قبل أن يقرأه محركها (apply):
   المعطّل/المُبلَّغ/المحظور يخرج، وتحرير اللوحة يُطبَّق فوق العنصر،
   ووضع المضيف العائلي يستبعد adult. اليدوي المعتمد يدخل فقط ألعاب
   mz/bm/nh (لها mapCustom داخل لعبتها)؛ بقية البنوك بصيغ مركّبة
   (مشتتات/صور/ترتيب) لا تقبل عنصرًا يدويًا من حقول اللوحة العامة.
   زر بلاغ داخل اللعب موجود في mz/bm/nh؛ الألعاب القديمة متعددة
   الأجهزة لا تعرض «العنصر الحالي» بواجهة موحدة، فبلاغها من اللوحة
   (تعطيل/حذف tombstone) لا زر داخل الجولة — حدّ موثق لا ادعاء. */
(function () {
  "use strict";
  function C() { return window.ALAAB_CONTENT; }
  function filterInPlace(game, arr, idOf, applyOverride) {
    if (!Array.isArray(arr) || !C()) return arr;
    var before = arr.length;
    var out = C().filterBank(game, arr.slice(), idOf, null,
      applyOverride ? { applyOverride: applyOverride } : null);
    arr.splice.apply(arr, [0, arr.length].concat(out));
    if (before && !arr.length) showEmptyWarning(game);
    return arr;
  }
  function showEmptyWarning(game) {
    if (typeof document === "undefined" || !document.addEventListener) return;
    var w = C() && C().bankWarning(game);
    document.addEventListener("DOMContentLoaded", function () {
      if (!document.body || document.getElementById("alaab-bank-warning")) return;
      var d = document.createElement("div");
      d.id = "alaab-bank-warning"; d.setAttribute("role", "alert");
      d.style.cssText = "position:fixed;inset:auto 12px 12px 12px;z-index:9999;background:#7a1f1f;" +
        "color:#fff;padding:14px 16px;border-radius:14px;font-family:'Thmanyah Sans','Segoe UI',Tahoma,sans-serif;text-align:center;line-height:1.7";
      var adv = false; try { adv = localStorage.getItem("majlis_dev") === "1"; } catch (e) {}
      d.textContent = "⚠️ " + ((w && w.reason) || "بنك هذه اللعبة فارغ بعد ترشيح إعدادات المحتوى.") +
        (adv ? " افتحوا admin.html لاسترجاع العناصر أو تغيير وضع الحساسية."
             : " راجعوا إعدادات المحتوى المتقدمة لاسترجاع العناصر.");
      document.body.appendChild(d);
    });
  }

  var BANKS = {
    mz: { name: "المزاد (وضع ورّط خويك)", scripts: ["js/mzad-data.js"],
      seedItems: function () { return (window.MZAD_BANK || []).map(function (x) {
        return { id: x.id, title: x.cat, body: x.prompt, answer: String(x.cap), tags: [x.level], difficulty: x.level }; }); },
      apply: function () {} /* filterBank داخل js/mzad.js */ },
    bm: { name: "السوق الأسود", scripts: ["js/souq-data.js"],
      seedItems: function () { return ((window.SOUQ_BANK || {}).goods || []).map(function (x) {
        return { id: x.id, title: x.name, body: x.desc, answer: String(x.base), tags: [x.cat] }; }); },
      apply: function () {} },
    nh: { name: "النصف الآخر", scripts: ["js/nisf-data.js"],
      seedItems: function () { return (window.NISF_BANK || []).map(function (x) {
        return { id: x.id, title: x.a, body: x.b, answer: x.links.join("، "), tags: [x.cat] }; }); },
      apply: function () {} },

    wsh: { name: "وش الصح؟", scripts: ["js/wsh-data.js"],
      /* فئات WSH_FAMILY_CATS موثقة عائلية = safe؛ الباقي family (يحتاج إشرافًا/غير
         مصنف عائليًا) فيخرج في وضع «آمن فقط» ويبقى في «عائلي» (لا adult هنا) */
      sensOf: function (x) {
        return (window.WSH_FAMILY_CATS || []).indexOf(x.cat) >= 0 ? "safe" : "family"; },
      seedItems: function () { var s = this.sensOf; return (window.WSH_QUESTIONS || []).map(function (x) {
        return { id: x.id, title: x.text, body: x.note || "", answer: x.answer,
          tags: [x.cat, "مستوى " + x.lvl], sensitivity: s(x), difficulty: String(x.lvl) }; }); },
      apply: function () {
        filterInPlace("wsh", window.WSH_QUESTIONS, function (x) { return x.id; },
          function (b, it) { return Object.assign({}, b, { text: it.title, answer: it.answer, note: it.body }); });
      } },
    sj: { name: "سين جيم", scripts: ["js/seenjeem-data.js"],
      seedItems: function () { return ((window.SJ_DATA || {}).questions || []).map(function (x) {
        return { id: x.id, title: x.q, body: "", answer: x.a, tags: [x.c, String(x.p)] }; }); },
      apply: function () {
        if (window.SJ_DATA) filterInPlace("sj", window.SJ_DATA.questions, function (x) { return x.id; },
          function (b, it) { return Object.assign({}, b, { q: it.title, a: it.answer }); });
      } },
    hu: { name: "حروف وألوف", scripts: ["js/hurouf-data.js"],
      seedItems: function () {
        var out = [], qs = (window.HU_DATA || {}).questions || {};
        Object.keys(qs).forEach(function (letter) { qs[letter].forEach(function (x) {
          out.push({ id: x.id, title: x.q, body: "", answer: x.a,
            tags: [letter, x.c, "مستوى " + x.l], difficulty: String(x.l) }); }); });
        return out; },
      apply: function () {
        var qs = (window.HU_DATA || {}).questions || {};
        Object.keys(qs).forEach(function (letter) {
          filterInPlace("hu", qs[letter], function (x) { return x.id; },
            function (b, it) { return Object.assign({}, b, { q: it.title, a: it.answer }); });
        });
      } },
    kh: { name: "خمّن وش هو؟", scripts: ["js/khammen-data.js"],
      /* صف خام [الاسم، الإيموجي، المرادفات، المستوى] بلا id: المعرف فئة+اسم */
      idOf: function (cat, row) { return "kh:" + cat + ":" + row[0]; },
      seedItems: function () {
        var out = [], raw = window.KH_RAW || {}, idOf = this.idOf;
        Object.keys(raw).forEach(function (cat) { raw[cat].forEach(function (r) {
          out.push({ id: idOf(cat, r), title: r[0], body: r[1] || "", answer: r[2] || "",
            tags: [cat, "مستوى " + r[3]], difficulty: String(r[3]),
            sensitivity: r[3] === 4 ? "family" : "safe" }); }); });
        return out; },
      apply: function () {
        var raw = window.KH_RAW || {}, idOf = this.idOf;
        Object.keys(raw).forEach(function (cat) {
          filterInPlace("kh", raw[cat], function (r) { return idOf(cat, r); },
            function (b, it) { return [it.title, it.body, it.answer, b[3]]; });
        });
      } },
    br: { name: "برا السالفة", scripts: ["js/bara-data.js"],
      seedItems: function () { return (window.BR_BANK || []).map(function (x) {
        return { id: x.id, title: x.w, body: x.cat, answer: "", tags: [x.cat] }; }); },
      apply: function () {
        filterInPlace("br", window.BR_BANK, function (x) { return x.id; },
          function (b, it) { return Object.assign({}, b, { w: it.title }); });
      } },
    cp: { name: "Couples", scripts: ["js/couples-data.js", "js/couples-levels.js"],
      /* كل محتوى Couples adult: وضع عائلي يفرّغ البنك بتنبيه صريح لا لعب صامت */
      scopes: function () {
        var out = [{ scope: "data", data: window.COUPLES_DATA || {} }];
        var lv = window.COUPLES_LEVELS || {};
        Object.keys(lv).forEach(function (k) { out.push({ scope: k, data: lv[k] || {} }); });
        return out; },
      toCMS: function (scope, section, x, i) {
        var base = { id: "cp:" + scope + ":" + section + ":" + i, sensitivity: "adult",
          tags: [scope, section] };
        if (section === "guess") return Object.assign(base,
          { title: x[0], body: (x[1] || []).join("، "), answer: "" });
        if (section === "either") return Object.assign(base, { title: x[0], body: x[1], answer: "" });
        if (section === "talk") return Object.assign(base, { title: x[0], body: x[1], answer: "" });
        if (section === "challenge") return Object.assign(base,
          { title: x[0], body: "", answer: String(x[1] == null ? "" : x[1]) });
        return Object.assign(base, { title: String(x), body: "", answer: "" }); /* more */
      },
      seedItems: function () {
        var out = [], toCMS = this.toCMS;
        this.scopes().forEach(function (s) {
          Object.keys(s.data).forEach(function (section) {
            (s.data[section] || []).forEach(function (x, i) { out.push(toCMS(s.scope, section, x, i)); });
          });
        });
        return out; },
      apply: function () {
        var toCMS = this.toCMS;
        this.scopes().forEach(function (s) {
          Object.keys(s.data).forEach(function (section) {
            var arr = s.data[section];
            if (!Array.isArray(arr)) return;
            /* المعرف بالفهرس الأصلي قبل الترشيح: نلتقطه قبل أي حذف */
            var ids = arr.map(function (x, i) { return toCMS(s.scope, section, x, i).id; });
            var idByItem = new Map(); arr.forEach(function (x, i) { idByItem.set(x, ids[i]); });
            filterInPlace("cp", arr, function (x) { return idByItem.get(x); },
              function (b, it) {
                if (section === "guess") return [it.title, it.body.split(/[،,]/).map(function (t) { return t.trim(); }).filter(Boolean)];
                if (section === "either" || section === "talk") return [it.title, it.body];
                if (section === "challenge") return [it.title, +it.answer || b[1]];
                return it.title;
              });
          });
        });
      } },
    rt: { name: "رتّبها", scripts: ["js/rattebha-data.js"],
      /* ترتيب العناصر لا يُحرَّر من حقول اللوحة العامة؛ التحرير للعنوان/القاعدة فقط */
      seedItems: function () { return (window.RT_QUESTIONS || []).map(function (x) {
        return { id: x.id, title: x.title, body: x.rule,
          answer: (x.items || []).map(function (i) { return i[0]; }).join(" ← "),
          tags: [x.cat, "مستوى " + x.lvl], difficulty: String(x.lvl) }; }); },
      apply: function () {
        filterInPlace("rt", window.RT_QUESTIONS, function (x) { return x.id; },
          function (b, it) { return Object.assign({}, b, { title: it.title, rule: it.body }); });
      } },
    sw: { name: "تحدي الصور", scripts: ["js/suwar-data.js"],
      seedItems: function () { return (window.SW_PUZZLES || []).map(function (x) {
        return { id: x.id, title: "لغز " + x.id + " (" + (x.t || "") + ")", body: x.r || "",
          answer: x.a, tags: [x.c, "مستوى " + x.l], difficulty: String(x.l) }; }); },
      apply: function () {
        filterInPlace("sw", window.SW_PUZZLES, function (x) { return x.id; },
          function (b, it) { return Object.assign({}, b, { a: it.answer, r: it.body }); });
      } }
  };

  window.ALAAB_BANKS = {
    BANKS: BANKS,
    games: function () { return Object.keys(BANKS); },
    nameOf: function (g) { return (BANKS[g] || {}).name || g; },
    /* زرع بنك لعبة محمّلة بياناتها في الصفحة الحالية (اللوحة تحمّل scripts عند الطلب) */
    seed: function (game) {
      var b = BANKS[game];
      if (!b || !C()) return { ok: false, added: 0, error: "لعبة غير مغطاة بمحوّل" };
      return C().seed(game, b.seedItems());
    },
    apply: function (game) {
      var b = BANKS[game];
      if (b && b.apply) b.apply();
    }
  };
})();
