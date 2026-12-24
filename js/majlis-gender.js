/* «ألعاب» — المذكر والمؤنث (نسخة 1.11، بطلب المستخدم: «اذا تقدر تعرف الاسم اذا هو ذكر او انثى وتكتب لها او له كل شيء مؤنث او مذكر… يصير شيخة الجلسة»)
 * MAJLIS_G.of(name, group)  → "m" | "f" | "mp" | "fp"  (group = فريق/جماعة، وإلا شخص واحد)
 * MAJLIS_G.t(name, group, m, f, mp, fp) → الكلمة المناسبة (لو ناقصة: fp ← mp، f ← m، mp ← m)
 * MAJLIS_G.many(names, group, m, f, mp, fp) → لأكثر من اسم (متعادلين): جمع، ومؤنث لو كلهم مؤنث
 * التخمين من الاسم (قائمة أسماء بنات شائعة + التاء المربوطة/الهمزة/الألف المقصورة، مع استثناءات الأولاد مثل حمزة وأسامة وعلاء ومصطفى)
 * وكلمات الجماعة (البنات، الحريم… = مؤنث). التخمين ممكن يغلط، فالتصحيح بضغطة يُحفظ في majlis_gender {الاسم: m|f|mp|fp} ويغلب التخمين.
 */
(function () {
  "use strict";
  var KEY = "majlis_gender";
  var FEM = ("مريم زينب نوف هند ريم شهد رغد لجين غدير اريج عبير هيا العنود عنود الجازي جازي موضي نوال احلام بدور مشاعل ابتسام ايمان افنان وجدان حنان اسيل رهف ديم ديما شوق ملاك وعد امل سعاد عهود بشاير جنى جنا لين تالا رزان روان رنا رند رنيم سجى سديم سدن غلا غيد لمار ليان ليانا ميار ميس مها نجد نجود هتون هيام وجد يارا ياسمين جوري جيهان دلال ريما ريناد ريتاج رتاج رتيل رسيل سلاف سما شذى عفاف غرام فجر لمى لما ليال مرام منار مي ميرال نغم نهى نهاد وئام اماني تهاني ليلي سلمي هدي مني ندي بشري نجوي سلوي لبني ذكري رؤى رؤي نورا نوران سوزان مرح الاء الآء آلاء ايلاف ايلين اروى اروي لولو جود? ").replace(/\S+\?/g, "").split(/\s+/).filter(Boolean);
  var MASC_TA = "حمزة اسامة طلحة عبيدة معاوية عروة عكرمة قتيبة حذيفة ميسرة خليفة ربيعة عطية جبلة سلامة عبادة ثعلبة مسلمة امية جنادة قدامة نوفة? طه".replace(/\S+\?/g, "").split(/\s+/).filter(Boolean);
  var MASC_ALEF = "علاء بهاء ضياء زكرياء رجاء".split(" ");
  var MASC_YA = "مصطفى موسى عيسى يحيى مرتضى مجتبى مرتجى المصطفى".split(" ");
  var FP_W = /(^|[\s«(])(ال)?(بنات|بنيات|حريم|نساء|نسوان|سيدات|خوات|اخوات|امهات|عمات|خالات|جدات|صبايا|بنوتات|ملكات|اميرات|شيخات|بطلات|فتيات|طالبات|زميلات|صديقات|ربع البنات)([\s»)]|$)/;
  var F_KIN = /^(امي|ماما|مامتي|يمه|يمة|يما|يمي|جدتي|يدتي|الجدة|جدة|عمتي|خالتي|اختي|بنتي|زوجتي|مرتي|حرمتي|الوالدة|الوالده|ام|بنت|خالة|خاله|عمة|عمه|الخالة|العمة|اخت|الاخت)$/;
  var M_KIN = /^(ابوي|ابويه|بابا|يبه|يبا|يباه|جدي|يدي|الجد|عمي|خالي|اخوي|ولدي|الوالد|ابو|بو|ولد|خال|عم|الخال|العم|اخ|الاخ)$/;
  function norm(n) {
    return String(n == null ? "" : n).trim().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/\s+/g, " ");
  }
  function guess1(n) { // شخص واحد
    n = norm(n); if (!n) return "m";
    var ws = n.split(" "), w = ws[0];
    if (F_KIN.test(w) || F_KIN.test(n)) return "f";
    if (M_KIN.test(w) || M_KIN.test(n)) return "m";
    var bare = w.replace(/^ال/, ""), ya = w.replace(/ي$/, "ى");
    if (FEM.indexOf(w) >= 0 || FEM.indexOf(bare) >= 0 || FEM.indexOf(n) >= 0) return "f";
    if (/^عبد|الله$|اله$/.test(w) || w === "طه") return "m";
    if (/[ةه]$/.test(w)) return MASC_TA.indexOf(w.replace(/ه$/, "ة")) >= 0 ? "m" : "f";
    if (/اء$/.test(w)) return MASC_ALEF.indexOf(w) >= 0 ? "m" : "f";
    if (/ى$/.test(w) || (/ي$/.test(w) && MASC_YA.indexOf(ya) >= 0)) return MASC_YA.indexOf(ya) >= 0 ? "m" : "f";
    return "m";
  }
  function guessGroup(n) { // فريق: جمع، ومؤنث لو كلمة جماعة بنات أو كل الأسماء فيه بنات («نورة وسارة»)
    n = norm(n); if (!n) return "mp";
    if (FP_W.test(n)) return "fp";
    var parts = n.replace(/^فريق\s+/, "").split(/\s+و\s*|\s*[،,&+]\s*/).filter(Boolean);
    if (parts.length > 1 && parts.every(function (p) { return guess1(p) === "f"; })) return "fp";
    return "mp";
  }
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  function of(name, group) {
    var k = String(name == null ? "" : name).trim(), o = load()[k];
    if (o === "m" || o === "f" || o === "mp" || o === "fp") {
      if (group) return o === "f" || o === "fp" ? "fp" : "mp";
      return o === "f" || o === "fp" ? "f" : "m";
    }
    return group ? guessGroup(k) : guess1(k);
  }
  function guessed(name, group) { return group ? guessGroup(name) : guess1(name); }
  function set(name, g) { // g: m|f|mp|fp — لو يطابق التخمين ننظف التخزين
    var k = String(name == null ? "" : name).trim(); if (!k) return;
    var o = load(), grp = g === "mp" || g === "fp";
    if (guessed(k, grp) === g) delete o[k]; else o[k] = g;
    var keys = Object.keys(o); if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(function (x) { delete o[x]; });
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }
  function pickForm(g, m, f, mp, fp) {
    if (g === "fp") return fp != null ? fp : mp != null ? mp : f != null ? f : m;
    if (g === "mp") return mp != null ? mp : m;
    if (g === "f") return f != null ? f : m;
    return m;
  }
  function t(name, group, m, f, mp, fp) { return pickForm(of(name, group), m, f, mp, fp); }
  function many(names, group, m, f, mp, fp) {
    names = (names || []).filter(function (x) { return x != null && String(x).trim(); });
    if (names.length <= 1) return t(names[0], group, m, f, mp, fp);
    var fem = names.every(function (n) { var g = of(n, group); return g === "f" || g === "fp"; });
    return pickForm(fem ? "fp" : "mp", m, f, mp, fp);
  }
  function isF(name, group) { var g = of(name, group); return g === "f" || g === "fp"; }
  /* «كم فوز»: ١ فوز واحد · ٢ فوزين · ٣–١٠ انتصارات · ١١+ فوز */
  function wins(n) { n = +n || 0; return n === 1 ? "فوز واحد" : n === 2 ? "فوزين" : n >= 3 && n <= 10 ? n + " انتصارات" : n + " فوز"; }
  window.MAJLIS_G = { KEY: KEY, of: of, guess: guessed, set: set, t: t, many: many, isF: isF, form: pickForm, wins: wins };
})();
