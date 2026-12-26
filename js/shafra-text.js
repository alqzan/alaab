/* «شفرة ألعاب» — ضبط التلميح بالعربي. check(w, words) → {err} ممنوع، أو {warn} تنبيه للكابتن بس وهو يقرر. */
(function (root) {
  "use strict";
  function base(s) { return String(s == null ? "" : s).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, "").trim(); }
  function letters(s) { return s.replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/[ىی]/g, "ي").replace(/ک/g, "ك").replace(/ؤ/g, "و").replace(/ئ/g, "ي").toLowerCase(); }
  /* «الـ» وحروف العطف والجر الملتصقة: تنشال بس لما بعدها «الـ» واضحة، فـ«وردة» و«بحر» و«ألبوم» ما تنلمس.
     حدود المعنى (6.5): الله/الآن ما تُنزع «ال» منهما، همزة أخيرة تُحذف من الطويل
     فقط (مساء=مسا، ماء≠ما)، وبدائل لهجية حتى «شاهي» ما يمر تلميحًا لـ«شاي» */
  var ALIAS = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
    "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ" };
  function norm(s) {
    var raw = base(s), t = letters(raw);
    var keep = ["الله", "الان", "التي", "الذي", "اللذين", "اللاتي", "اللواتي"];
    if (keep.indexOf(t) >= 0) return t;
    if (/^[وفبك]/.test(t) && keep.indexOf(t.slice(1)) >= 0) return t.slice(1);
    /* همزة قطع + لام بأول الكلمة (ألبوم/ألماس/ألوان) اللام من أصلها، مو «ال» التعريف:
       التعريف همزته وصل تُكتب ألفاً بلا همزة. ننزع حرف العطف/الجر بس ونخلي الباقي. */
    var hz = /^[وفبك]?[أإآ]ل/.exec(raw);
    if (hz) t = t.slice(hz[0].length - 2);
    else {
      var m = /^[وف]?[بك]?ال(?=.{2})/.exec(t) || /^[وف]?لل(?=.{3})/.exec(t);
      if (m) t = t.slice(m[0].length);
    }
    if (t.length >= 4) t = t.replace(/ء/g, "");
    return ALIAS[t] || t;
  }
  /* هيكل تقريبي للجذر: يخطئ أحياناً، ولذلك يستخدم للتنبيه فقط */
  function skel(n) {
    var t = n;
    if (t.length > 4) t = t.replace(/(ات|ون|ين|ان|يه|تي)$/, "");
    if (t.length > 3) t = t.replace(/[هي]$/, "");
    if (t.length > 5) t = t.replace(/^(است|مست|يست|تست)/, "");
    if (t.length > 3) t = t.replace(/^(مت|من|ان|م|ت|ي|ا)(?=.{3})/, "");
    var c = t.replace(/[اوي]/g, ""); return c.length >= 3 ? c : "";
  }
  function stem(n) { return n.length > 4 ? n.replace(/(ات|ون|ين|ه)$/, "") : n; }
  function related(a, b) {
    if (a === b) return "same";
    if (a.length >= 3 && b.length >= 3 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)) return "part";
    var x = skel(a), y = skel(b); return (x && x === y) || stem(a) === stem(b) ? "root" : "";
  }
  function check(w, words) {
    var t = base(w);
    if (!t) return { err: "اكتب كلمة التلميح" };
    if (/\s/.test(t)) return { err: "كلمة وحدة بس. الاسم المركّب اكتبه ملصوق، مثل عبدالله" };
    if (/[0-9٠-٩۰-۹]/.test(t)) return { err: "الرقم له خانته، هنا كلمة بس" };
    if (!/^[A-Za-z\u00C0-\u024F\u0621-\u064A\u066E-\u06D3]+$/.test(t)) return { err: "حروف بس، بدون رموز" };
    if (t.length < 2) return { err: "التلميح قصير مرة" };
    if (t.length > 20) return { err: "التلميح طويل مرة" };
    var n = norm(t), near = [];
    for (var i = 0; i < words.length; i++) {
      var r = related(n, norm(words[i]));
      if (r === "same") return { err: "«" + words[i] + "» موجودة على اللوحة" };
      if (r) near.push(words[i]);
    }
    return near.length ? { w: t, warn: "قريبة من «" + near.slice(0, 2).join("» و«") + "». ممكن يعترضون عليك" } : { w: t };
  }
  var api = { base: base, norm: norm, skel: skel, related: related, check: check };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SHAFRA_TEXT = api;
})(typeof window !== "undefined" ? window : this);
