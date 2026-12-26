/* «حروف وألوف» — محرك اللوحة والأسئلة (بلا أي اعتماد على الواجهة).
   · لوحة سداسية (Hex): الفريق 0 يربط الجانب الأيسر بالأيمن، والفريق 1 يربط العلوي بالسفلي.
   · التحقق من المسار المتصل بالبحث في الشبكة (BFS)، وحساب أقرب مسافة للفوز (Dijkstra).
   · تطبيع الإجابات العربية (الهمزات، التشكيل، «ال»، التاء المربوطة…). */
(function (root) {
  "use strict";

  /* ---------- اللوحة ---------- */
  var DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, 1], [1, -1]];
  function neighbors(i, n) {
    var r = Math.floor(i / n), c = i % n, out = [];
    for (var k = 0; k < 6; k++) {
      var rr = r + DIRS[k][0], cc = c + DIRS[k][1];
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
    }
    return out;
  }
  function isStart(i, n, team) { return team === 0 ? i % n === 0 : Math.floor(i / n) === 0; }
  function isGoal(i, n, team) { return team === 0 ? i % n === n - 1 : Math.floor(i / n) === n - 1; }

  // owners: مصفوفة طولها n*n فيها -1 (محايد) أو 0 أو 1. يرجع مسار الخلايا الفائز أو null.
  function winPath(owners, n, team) {
    var prev = {}, queue = [], i;
    for (i = 0; i < n * n; i++) if (owners[i] === team && isStart(i, n, team)) { prev[i] = -1; queue.push(i); }
    while (queue.length) {
      var cur = queue.shift();
      if (isGoal(cur, n, team)) { var path = [], p = cur; while (p !== -1) { path.push(p); p = prev[p]; } return path.reverse(); }
      var nb = neighbors(cur, n);
      for (var k = 0; k < nb.length; k++) { var x = nb[k]; if (owners[x] === team && prev[x] === undefined) { prev[x] = cur; queue.push(x); } }
    }
    return null;
  }
  // أقل عدد من الخلايا المحايدة يحتاج الفريق أن يربحها ليكمل مساراً متصلاً (Infinity إن انسدّ الطريق)
  function remaining(owners, n, team) {
    var N = n * n, dist = [], done = [], i;
    for (i = 0; i < N; i++) { dist[i] = Infinity; done[i] = false; }
    function cost(j) { return owners[j] === team ? 0 : owners[j] === -1 ? 1 : Infinity; }
    for (i = 0; i < N; i++) if (isStart(i, n, team)) dist[i] = cost(i);
    for (;;) {
      var best = -1;
      for (i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (best < 0 || dist[i] < dist[best])) best = i;
      if (best < 0) break;
      done[best] = true;
      var nb = neighbors(best, n);
      for (var k = 0; k < nb.length; k++) { var c = cost(nb[k]); if (c < Infinity && dist[best] + c < dist[nb[k]]) dist[nb[k]] = dist[best] + c; }
    }
    var m = Infinity;
    for (i = 0; i < N; i++) if (isGoal(i, n, team) && dist[i] < m) m = dist[i];
    return m;
  }

  /* ---------- الحروف ---------- */
  var LETTERS = "ابتثجحخدذرزسشصضطظعغفقكلمنهوي".split("");
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // n*n حرفاً: بدون تكرار ما دام العدد ≤ 28، وإلا نكمل من حروف عشوائية
  function makeLetters(n) {
    var need = n * n, pool = shuffle(LETTERS), out = pool.slice(0, Math.min(need, 28));
    while (out.length < need) out.push(LETTERS[Math.floor(Math.random() * 28)]);
    return shuffle(out);
  }

  /* ---------- تطبيع الإجابات ---------- */
  /* حدود المعنى (6.5): أرقام عربية تتحول (١٢=12)، همزة أخيرة تُحذف من الطويل
     فقط (مساء=مسا، ماء≠ما)، «ال» لا تُنزع من الله/الآن، بدائل لهجية محسومة */
  var HU_ALIAS = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
    "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ",
    "الما": "ماء" }; // «الماء» بعد حذف الهمزة = «الما»؛ نردّها «ماء» حتى لا تصير «ما» بعد نزع «ال»
  var HU_NUM = { "صفر": "0", "واحد": "1", "واحده": "1", "اثنان": "2", "اثنين": "2", "ثلاث": "3", "ثلاثه": "3",
    "اربع": "4", "اربعه": "4", "خمس": "5", "خمسه": "5", "ست": "6", "سته": "6", "سبع": "7", "سبعه": "7",
    "ثماني": "8", "ثمانيه": "8", "تسع": "9", "تسعه": "9", "عشره": "10" }; // كلمة عدد مفردة = رقمها (ثلاثة=3)؛ «ستة عشر» تبقى كلمتين فلا تساوي 16
  function norm(s) {
    s = String(s == null ? "" : s).toLowerCase();
    s = s.replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
         .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); });
    s = s.replace(/[ً-ْـٰ]/g, "");           // تشكيل وتطويل
    s = s.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
    s = s.replace(/[^؀-ۿa-z0-9\s]/g, " ").replace(/[،؛؟]/g, " ");
    s = s.replace(/\s+/g, " ").trim();
    if (!s) return s;
    return s.split(" ").map(function (w) {
      if (w.length >= 4) w = w.replace(/ء/g, "");
      return HU_ALIAS[w] || w;
    }).join(" ");
  }
  function core(s) {
    s = norm(s).replace(/ (عليه|عليها|عليهما) السلام$/, "").replace(/^(سوره|ايه|مسجد|جبل|غزوه|معركه|مدينه) /, "");
    return s.split(" ").map(function (w) {
      if (["الله", "الان", "التي", "الذي", "اللذين", "اللاتي", "اللواتي"].indexOf(w) >= 0) return w;
      w = w.length > 3 ? w.replace(/^ال/, "") : w;
      return HU_NUM[w] || w;
    }).join(" ").trim();
  }
  function lev(a, b) {
    if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 3;
    var prev = [], i, j; for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) { var cur = [i]; for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[b.length];
  }
  // هل نص اللاعب يطابق الإجابة المعتمدة (أو أحد بدائلها)؟ others = أسئلة نفس الحرف (اختياري):
  // التسامح الإملائي/الجزئي لا يقبل كلمة هي إجابة معتمدة لسؤال آخر بنفس الحرف
  // (بيوت≠بيروت، آيسلندا≠أيرلندا، التكوير≠التكبير) — لكن المطابقة التامة تبقى مقبولة (عمان/عمّان).
  function matches(input, q, others) {
    var inp = core(input); if (!inp) return false;
    var cands = [q.a].concat(q.alt || []), k, a;
    for (k = 0; k < cands.length; k++) { a = core(cands[k]); if (a && a === inp) return true; }
    if (others) for (k = 0; k < others.length; k++) {
      if (others[k] === q || others[k].id === q.id) continue;
      var oc = [others[k].a].concat(others[k].alt || []);
      for (var j = 0; j < oc.length; j++) if (core(oc[j]) === inp) return false;
    }
    var GENERIC = ["ابو","بن","ابن","في","من","ايه","دين","اكبر","سلام","الله"]; // بصيغة core بعد نزع «ال»
    var NEG = ["مو", "مش", "ليس", "لا", "ما", "غير", "بدون", "مب", "مهو", "ماهو", "موب"];
    var iw0 = inp.split(" ");
    for (k = 0; k < cands.length; k++) {
      a = core(cands[k]); if (!a) continue;
      var aw = a.split(" ");
      // احتواء بلا نفي: «هذا ابن خلدون» يقبل، «مو ابن خلدون» لا
      if (!iw0.some(function (w) { return NEG.indexOf(w) >= 0 && aw.indexOf(w) < 0; }) && a.replace(/ /g, "").length >= 3) {
        for (var m = 0; m + aw.length <= iw0.length; m++)
          if (iw0.slice(m, m + aw.length).join("") === a.replace(/ /g, "")) return true;
      }
      var firstOk = a.charAt(0) === inp.charAt(0) ||
        ["تث", "ثت", "دذ", "ذد", "ضظ", "ظض"].indexOf(inp.charAt(0) + a.charAt(0)) >= 0;
      var digitOk = (inp.match(/\d+/g) || []).join() === (a.match(/\d+/g) || []).join();
      var taMarbutaOnly = inp + "ه" === a || a + "ه" === inp; // طيار≠طيارة
      // التسامح الإملائي بحرف واحد بشرط ثبات أول 3 حروف: بيوت≠بيروت، آيسلندا≠أيرلندا، التكوير≠التكبير
      if (a.length >= 5 && firstOk && digitOk && !taMarbutaOnly && a.slice(0, 3) === inp.slice(0, 3) && lev(a, inp) <= 1) return true;
      if (aw.length > 1 && iw0.length === 1 && inp.length >= 3 && GENERIC.indexOf(inp) < 0 && aw.indexOf(inp) > 0) return true;
      // بادئة متعددة الكلمات من الإجابة: «ابو بكر» لـ«أبو بكر الصديق» (لا كلمة عامة وحدها)
      if (aw.length > iw0.length && iw0.length > 1 && inp.replace(/ /g, "").length >= 5 &&
          iw0.every(function (w, i) { return aw[i] === w; })) return true;
    }
    return false;
  }

  /* ---------- الأسئلة ---------- */
  // data = window.HU_DATA ({questions: {حرف: [...]}}); opts = {level: "medium|hard|mixed", cats: [..]}; used = كائن معرّفات
  function pool(data, letter, opts, used, level) {
    var list = (data.questions[letter] || []).filter(function (q) { return !used[q.id]; });
    if (opts.cats && opts.cats.length) { var f = list.filter(function (q) { return opts.cats.indexOf(q.c) >= 0; }); if (f.length) list = f; }
    if (level) return list.filter(function (q) { return q.l === level; }); // فارغ = جرّب المستوى التالي في pickQuestion
    return list;
  }
  function pickQuestion(data, letter, opts, used, forceHard) {
    /* توزيع موزون لا طبقة صارمة: البنك 1047 م١/732 م٢/126 م٣، فالطبقة الصارمة كانت تعني:
       «متوسط»=م٢ دائماً (وتختفي «عامة» لأن 302/314 منها م١)، و«صعب/حسم»=نفس أسئلة م٣ القليلة تتكرر.
       الآن: متوسط 45٪م١+55٪م٢، صعب/حسم 70٪م٢+30٪م٣ (إن وُجد بالحرف)، مختلط 50/45/5. */
    var W = (forceHard || opts.level === "hard") ? { 2: .7, 3: .3 } : opts.level === "medium" ? { 1: .45, 2: .55 } : { 1: .5, 2: .45, 3: .05 };
    var byLvl = {}, tot = 0, list = [];
    [1, 2, 3].forEach(function (lv) { if (W[lv]) { byLvl[lv] = pool(data, letter, opts, used, lv); if (byLvl[lv].length) tot += W[lv]; } });
    if (tot > 0) { var r = Math.random() * tot; for (var lv2 = 1; lv2 <= 3 && !list.length; lv2++) { if (!byLvl[lv2] || !byLvl[lv2].length) continue; r -= W[lv2]; if (r <= 0) list = byLvl[lv2]; } if (!list.length) list = (byLvl[3] && byLvl[3].length) ? byLvl[3] : (byLvl[2] && byLvl[2].length) ? byLvl[2] : byLvl[1]; }
    if (!list.length) list = pool(data, letter, opts, used, 0);
    if (!list.length) return null;
    /* ذاكرة «شوهد» عبر البنوك: نفضّل إجابة لم تظهر في وش الصح/سين جيم */
    if (root.ALAAB_SEEN) { list = ALAAB_SEEN.preferQ(list, function (q) { return q.q; }, 2); list = ALAAB_SEEN.prefer(list, function (q) { return q.a; }, 2); }
    var q = list[Math.floor(Math.random() * list.length)];
    if (root.ALAAB_SEEN) { ALAAB_SEEN.mark(q.a); ALAAB_SEEN.markQ(q.q); }
    return q;
  }
  function hasQuestion(data, letter, used) { return (data.questions[letter] || []).some(function (q) { return !used[q.id]; }); }

  var api = { neighbors: neighbors, winPath: winPath, remaining: remaining, makeLetters: makeLetters, LETTERS: LETTERS, norm: norm, matches: matches, pickQuestion: pickQuestion, hasQuestion: hasQuestion, isStart: isStart, isGoal: isGoal };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HU_ENGINE = api;
})(typeof window !== "undefined" ? window : globalThis);
