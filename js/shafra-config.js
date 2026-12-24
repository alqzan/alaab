/* إعداد اللعبة كله هنا: الاسم والروابط ومفتاح التشغيل. تغيير الاسم = تعديل هذا الملف بس.
 * DEFAULT=true (1.81، بطلب المستخدم) → الجديدة للكل. للرجوع للقديمة عند الكل: DEFAULT=false وpublished=false.
 * ?cn=solo = «بدون جوالات»: يفتح القديمة (شاشة وحدة + قائد آلي) هالمرة بس، وما ينحفظ.
 * على جهاز واحد: codenames.html?cn=new يشغّل الجديدة على هذا الجهاز، و?cn=old يرجّع القديمة فوراً (majlis_cn3؛ المفتاح القديم majlis_cn2 متروك لأن باركود القائد كان يحفظ فيه «قديمة»). */
(function () {
  "use strict";
  var C = { DEFAULT: true, name: "الشفرة", short: "الشفرة", icon: "🗝️", page: "codenames.html", oldPages: ["codenames.html"], published: true };
  var K = "majlis_cn3", q = new URLSearchParams(location.search), f = q.get("cn"), v = null;
  try { if (f === "new" || f === "old") localStorage.setItem(K, f === "new" ? "1" : "0"); v = localStorage.getItem(K); } catch (e) {}
  if (f === "new" || f === "old") v = f === "new" ? "1" : "0";
  var fam = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS(); // داخل بطولة ألعاب تبقى القديمة: الجديدة ما تنربط نتيجتها بالبطولة للحين
  var spy = /^#(cap|spy)=/.test(location.hash); // باركود القائد حق «بدون جوالات» يفتح القديمة دايماً
  C.on = !spy && (q.has("room") || q.has("tv") || !fam && (f === "solo" ? false : v === null ? C.DEFAULT : v === "1")); // رابط غرفة = دايماً النسخة الجديدة
  C.label = C.published ? C.name : "كود نيمز"; // الاسم الظاهر بالرئيسية واللوحات والنسخة القديمة
  window.SHAFRA_CFG = C;
})();
