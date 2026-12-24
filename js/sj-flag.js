/* مفتاح تشغيل «سين جيم» الجديدة. DEFAULT = true → الجديدة لكل الناس (1.76). false يرجّع القديمة للكل فوراً.
   seenjeem.html?sj=new يشغّلها على هذا الجهاز، و?sj=old يرجّع القديمة فوراً (ينحفظ بـ majlis_sj2). */
(function () {
  "use strict";
  var DEFAULT = true, K = "majlis_sj2", v = null, q = new URLSearchParams(location.search).get("sj");
  try { if (q === "new" || q === "old") localStorage.setItem(K, q === "new" ? "1" : "0"); v = localStorage.getItem(K); } catch (e) { v = q === "new" ? "1" : q === "old" ? "0" : null; }
  window.SJ_NEW = { on: v === "1" || (v !== "0" && DEFAULT), set: function (on) { try { localStorage.setItem(K, on ? "1" : "0"); } catch (e) {} } };
})();
