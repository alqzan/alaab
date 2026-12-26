/* «جولات» — أدوات مشتركة بين شاشة التلفزيون والجوال: الخريطة، أشكال «سرعة البديهة»، الرسمات، المطابقة. */
(function () {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var AVS = { "@dabb": "ضب", "@jerboa": "جربوع", "@dove": "حمامة", "@dukhal": "دخل", "@fennec": "حصني", "@camel": "بعير", "@falcon": "صقر", "@cat": "قطو", "@oryx": "مها", "@gazelle": "غزال", "@horse": "حصان", "@wolf": "ذيب", "@hedgehog": "قنفذ", "@turtle": "سلحفاة", "@bee": "نحلة", "@owl": "بومة", "@dolphin": "دلفين", "@leopard": "نمر", "@hoopoe": "هدهد", "@goat": "تيس", "@sheep": "خروف", "@rabbit": "أرنب", "@hubara": "حبارى", "@hamour": "هامور", "@ibex": "وعل" }; // (1.44) كلها رسم بنفس أسلوب الضب والجربوع بدل إيموجي الجهاز
  function AV(av) {
    av = String(av == null ? "" : av);
    if (Object.prototype.hasOwnProperty.call(AVS, av)) return '<img class="avimg" src="img/av/' + av.slice(1) + '.svg" alt="' + AVS[av] + '">';
    return esc(av) || "🙂";
  }
  var TEAMS = [
    { name: "الصقور", icon: "🦅", color: "#dc2626" }, { name: "النخيل", icon: "🌴", color: "#047857" }, { name: "الهيل", icon: "☕", color: "#1d4ed8" },
    { name: "الغزلان", icon: "🦌", color: "#b45309" }, { name: "النجوم", icon: "⭐", color: "#7c3aed" }, { name: "الموج", icon: "🌊", color: "#0e7490" }
  ];

  /* ---------- الخريطة (إسقاط متساوي المسافات: 1000×500) ---------- */
  function px(lon) { return (lon + 180) / 360 * 1000; }
  function py(lat) { return (90 - lat) / 180 * 500; }
  function box(v) { var x0 = px(v[0]), x1 = px(v[2]), y0 = py(v[3]), y1 = py(v[1]); return [x0, y0, x1 - x0, y1 - y0]; }
  function unproj(x, y) { return { lat: Math.max(-90, Math.min(90, 90 - y / 500 * 180)), lon: Math.max(-180, Math.min(180, x / 1000 * 360 - 180)) }; }
  function km(a, b) {
    var R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  /* pins: [{lat, lon, c (لون), t (نص صغير), k: "true"|"team"|"sug"}] · lines من كل دبوس للحقيقة */
  function pinsMarkup(vb, pins) {
    var w = vb[2], r = w / 70, fs = w / 34;
    var truth = (pins || []).filter(function (p) { return p.k === "true"; })[0], placed = [], heads = [];
    // (1.49) الأقرب (رقم ١) فوق، والأبعد تحته؛ والنجمة تحت الكل
    var list = (pins || []).slice().sort(function (a, b) { return (b.k === "true" ? 1e3 : b.n || 0) - (a.k === "true" ? 1e3 : a.n || 0); });
    return list.map(function (p) {
      var x = px(p.lon), y = py(p.lat), s = "";
      if (p.n && p.k === "team") { // دبابيس متطابقة المكان تتزاحم: نزيحها جنب بعض عشان كل رقم يبان
        for (var sh = 0, x0 = x; sh < 8 && heads.some(function (q) { return Math.abs(q.x - x) < r * 1.9 && Math.abs(q.y - y) < r * 1.2; }); sh++) x = x0 + (sh % 2 ? -1 : 1) * r * 2.1 * Math.ceil((sh + 1) / 2);
        heads.push({ x: x, y: y });
      }
      if (truth && p.k === "team") s += '<line x1="' + x.toFixed(2) + '" y1="' + y.toFixed(2) + '" x2="' + px(truth.lon).toFixed(2) + '" y2="' + py(truth.lat).toFixed(2) + '" stroke="' + p.c + '" stroke-width="' + (r / 3).toFixed(3) + '" stroke-dasharray="' + (r / 1.5).toFixed(3) + '" opacity=".9"/>';
      if (p.k === "true") s += '<g class="jw-star"><circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + (r * 1.5).toFixed(3) + '" fill="#facc15" stroke="#111827" stroke-width="' + (r / 3).toFixed(3) + '"/><circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + (r * 0.45).toFixed(3) + '" fill="#111827"/></g>';
      else if (p.k === "sug") s += '<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + (r * 0.7).toFixed(3) + '" fill="' + p.c + '" fill-opacity=".55" stroke="#111827" stroke-width="' + (r / 5).toFixed(3) + '"/>';
      else {
        s += '<path d="M' + x.toFixed(2) + " " + y.toFixed(2) + "l" + (-r).toFixed(3) + " " + (-2.2 * r).toFixed(3) + "a" + (r * 1.05).toFixed(3) + " " + (r * 1.05).toFixed(3) + " 0 1 1 " + (2 * r).toFixed(3) + ' 0z" fill="' + p.c + '" stroke="#111827" stroke-width="' + (r / 4).toFixed(3) + '"/>';
        if (p.n) s += '<circle cx="' + x.toFixed(2) + '" cy="' + (y - 2.2 * r).toFixed(2) + '" r="' + (r * 0.78).toFixed(3) + '" fill="#fff"/><text x="' + x.toFixed(2) + '" y="' + (y - 2.2 * r + r * 0.38).toFixed(2) + '" font-size="' + (r * 1.1).toFixed(3) + '" text-anchor="middle" class="jw-pn">' + p.n + "</text>";
      }
      if (p.t && !p.n) {
        // (1.32) الاسم ما ينقص بحرف الخريطة: نثبّته جوّا الإطار، ونقلبه تحت الدبوس لو ما كفى فوق، ونفرّق الأسماء المتقاربة
        var half = Math.min(vb[2] / 2, fs * (0.34 * String(p.t).length + 0.5)), lx = Math.max(vb[0] + half, Math.min(vb[0] + vb[2] - half, x)), ly = y - (p.k === "true" ? 2 : 3) * r;
        if (ly < vb[1] + fs * 1.05) ly = y + (p.k === "true" ? 2.4 : 1.4) * r + fs;
        for (var g = 0, step = ly > y ? fs * 1.05 : -fs * 1.05; g < 8; g++) { var hit = placed.some(function (q) { return Math.abs(q.x - lx) < (q.h + half) * 0.95 && Math.abs(q.y - ly) < fs * 1.0; }); if (!hit) break; ly += step; }
        ly = Math.max(vb[1] + fs * 0.95, Math.min(vb[1] + vb[3] - fs * 0.45, ly)); placed.push({ x: lx, y: ly, h: half });
        s += '<text x="' + lx.toFixed(2) + '" y="' + ly.toFixed(2) + '" font-size="' + fs.toFixed(3) + '" text-anchor="middle" class="jw-mt" stroke-width="' + (fs / 6).toFixed(3) + '">' + esc(p.t) + "</text>";
      }
      return s;
    }).join("");
  }
  function mapSvg(vb, pins, opt) {
    opt = opt || {};
    var M = window.JW_MAP || { world: "", region: "" };
    return '<svg class="jw-map" viewBox="' + vb.map(function (n) { return n.toFixed(2); }).join(" ") + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="خريطة"' + (opt.id ? ' id="' + opt.id + '"' : "") + ">" +
      '<rect x="-1000" y="-500" width="3000" height="1500" class="jw-sea"/>' +
      (opt.grid ? gridLines(vb) : "") +
      '<path d="' + M.world + '" class="jw-land" vector-effect="non-scaling-stroke"/><path d="' + M.region + '" class="jw-land2" vector-effect="non-scaling-stroke"/>' +
      '<g class="jw-pins">' + pinsMarkup(vb, pins) + "</g></svg>";
  }
  function gridLines(vb) {
    var s = "", step = vb[2] > 400 ? 50 : vb[2] > 120 ? 13.89 : 6.94; // 18° · 5° · 2.5°
    for (var x = Math.ceil(vb[0] / step) * step; x < vb[0] + vb[2]; x += step) s += '<line x1="' + x.toFixed(2) + '" y1="' + vb[1].toFixed(2) + '" x2="' + x.toFixed(2) + '" y2="' + (vb[1] + vb[3]).toFixed(2) + '" class="jw-grid" vector-effect="non-scaling-stroke"/>';
    for (var y = Math.ceil(vb[1] / step) * step; y < vb[1] + vb[3]; y += step) s += '<line x1="' + vb[0].toFixed(2) + '" y1="' + y.toFixed(2) + '" x2="' + (vb[0] + vb[2]).toFixed(2) + '" y2="' + y.toFixed(2) + '" class="jw-grid" vector-effect="non-scaling-stroke"/>';
    return s;
  }

  /* ---------- «سرعة البديهة»: الأشكال والألوان ---------- */
  var COLS = [
    { h: "#ef4444", m: "الأحمر", f: "الحمراء", w: "أحمر" }, { h: "#2563eb", m: "الأزرق", f: "الزرقاء", w: "أزرق" }, { h: "#16a34a", m: "الأخضر", f: "الخضراء", w: "أخضر" },
    { h: "#facc15", m: "الأصفر", f: "الصفراء", w: "أصفر" }, { h: "#9333ea", m: "البنفسجي", f: "البنفسجية", w: "بنفسجي" }, { h: "#f97316", m: "البرتقالي", f: "البرتقالية", w: "برتقالي" }
  ];
  var SHAPES = [
    { n: "الدائرة", pl: "دوائر", f: 1, d: '<circle cx="50" cy="50" r="38"/>' },
    { n: "المربع", pl: "مربعات", f: 0, d: '<rect x="14" y="14" width="72" height="72" rx="6"/>' },
    { n: "المثلث", pl: "مثلثات", f: 0, d: '<path d="M50 10 90 86H10z"/>' },
    { n: "النجمة", pl: "نجوم", f: 1, d: '<path d="M50 6l12.6 27.4 29.9 3.3-22.3 20.2 6.2 29.5L50 71.4 23.6 86.4l6.2-29.5L7.5 36.7l29.9-3.3z"/>' },
    { n: "المعيّن", pl: "معيّنات", f: 0, d: '<path d="M50 6 88 50 50 94 12 50z"/>' },
    { n: "القلب", pl: "قلوب", f: 0, d: '<path d="M50 88C20 66 8 50 8 32 8 18 19 9 31 9c9 0 15 5 19 12 4-7 10-12 19-12 12 0 23 9 23 23 0 18-12 34-42 56z"/>' }
  ];
  /* خانة: {s شكل, c لون, n عدد (1–4), w كلمة لون (اختبار ستروب)} */
  function cellSvg(c) {
    var col = COLS[c.c] || COLS[0];
    if (c.w != null) return '<svg viewBox="0 0 100 100" class="jw-cell" aria-hidden="true"><text x="50" y="62" text-anchor="middle" font-size="30" font-weight="800" fill="' + col.h + '" stroke="#111827" stroke-width="1.2">' + COLS[c.w].w + "</text></svg>";
    var n = c.n || 1, sh = SHAPES[c.s] || SHAPES[0], pos = [[[0, 0, 1]], [[-22, 0, .55], [22, 0, .55]], [[-24, -20, .48], [24, -20, .48], [0, 22, .48]], [[-23, -23, .46], [23, -23, .46], [-23, 23, .46], [23, 23, .46]]][n - 1];
    return '<svg viewBox="0 0 100 100" class="jw-cell" aria-hidden="true">' + pos.map(function (p) { return '<g transform="translate(' + (50 + p[0]) + " " + (50 + p[1]) + ") scale(" + p[2] + ') translate(-50 -50)" fill="' + col.h + '" stroke="#111827" stroke-width="' + (4 / p[2]).toFixed(1) + '" stroke-linejoin="round">' + sh.d + "</g>"; }).join("") + "</svg>";
  }

  /* ---------- الرسم: خطوط مضغوطة [[x,y,x,y…], …] من 0 إلى 1000 ---------- */
  function strokesSvg(st, cls) {
    var d = (st || []).map(function (s) {
      if (!Array.isArray(s) || s.length < 2) return "";
      var o = "M" + s[0] + " " + s[1];
      if (s.length === 2) o += "l0.1 0";
      for (var i = 2; i + 1 < s.length; i += 2) o += "L" + s[i] + " " + s[i + 1];
      return o;
    }).join("");
    return '<svg viewBox="0 0 1000 1000" class="' + (cls || "jw-draw") + '" aria-hidden="true"><rect width="1000" height="1000" fill="#fff"/><path d="' + d + '" fill="none" stroke="#111827" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* ---------- مطابقة النصوص العربية ---------- */
  /* حدود المعنى (6.5): همزة أخيرة تُحذف من الطويل فقط (مساء=مسا، ماء≠ما)،
     «ال» لا تُنزع من الله/الآن (عبد الله=عبدالله)، بدائل لهجية محسومة */
  var SP_ALIAS = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
    "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ" };
  function normSp(s) {
    s = String(s || "").toLowerCase().replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }).replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); });
    s = s.replace(/[ً-ٰٟـ]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/گ/g, "ك").replace(/[ڤ]/g, "ف").replace(/[پ]/g, "ب").replace(/چ/g, "ج");
    s = s.replace(/[^ء-يa-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
    if (!s) return s;
    return s.split(" ").map(function (w) {
      if (w.length >= 4) w = w.replace(/ء/g, "");
      return SP_ALIAS[w] || w;
    }).join(" ");
  }
  function stripAl(w) {
    if (["الله", "الان", "التي", "الذي", "اللذين", "اللاتي", "اللواتي"].indexOf(w) >= 0) return w;
    return w.length > 3 && w.indexOf("ال") === 0 ? w.slice(2) : w.length > 4 && /^(وال|بال|فال|كال)/.test(w) ? w.slice(3) : w;
  }
  function lev(a, b) {
    if (a === b) return 0; var m = a.length, n = b.length; if (!m || !n) return m || n;
    var prev = [], cur, i, j; for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) { cur = [i]; for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[n];
  }
  /* هل النص هو الجواب (أو بديل له)؟ مسامح بحرف للكلمات الطويلة، ويقبل «هذا جمل».
     حدود fuzzy: أول حرف ثابت (أو زوج لهجي ث/ت ذ/د ظ/ض)، أرقام مختلفة ترفض،
     وفرق تاء مربوطة أخيرة فقط يرفض (طيار≠طيارة؛ البديل الصريح بالبنك يقبل) */
  function same(text, answers) {
    var t = normSp(text); if (!t) return false;
    var toks = t.split(" ").map(stripAl), flat = toks.join("");
    var NEG = ["مو", "مش", "ليس", "لا", "ما", "غير", "بدون", "مب", "مهو", "ماهو", "موب"];
    function firstOk(x, y) {
      if (x.charAt(0) === y.charAt(0)) return true;
      var p = x.charAt(0) + y.charAt(0);
      return ["تث", "ثت", "دذ", "ذد", "ضظ", "ظض"].indexOf(p) >= 0;
    }
    function fuzzyOk(x, y, tol) {
      if (!firstOk(x, y) || lev(x, y) > tol) return false;
      if ((x.match(/\d+/g) || []).join() !== (y.match(/\d+/g) || []).join()) return false;
      if (x + "ه" === y || y + "ه" === x) return false;
      return true;
    }
    for (var i = 0; i < answers.length; i++) {
      var a = normSp(answers[i]); if (!a) continue;
      var at = a.split(" ").map(stripAl), af = at.join("");
      if (flat === af) return true;
      /* نفي بأي موضع («ما هو جمل»، «غير جمل») ما يُحسب جوابًا ولو احتوى الكلمة،
         إلا إن النفي نفسه جزء من الجواب المعتمد */
      if (toks.some(function (w) { return NEG.indexOf(w) >= 0 && at.indexOf(w) < 0; })) continue;
      if (af.length >= 5 && fuzzyOk(flat, af, 1)) return true;
      if (af.length >= 8 && fuzzyOk(flat, af, 2)) return true;
      for (var k = 0; k + at.length <= toks.length; k++) if (toks.slice(k, k + at.length).join("") === af) return true;
      if (at.length === 1 && af.length >= 5) for (k = 0; k < toks.length; k++) if (fuzzyOk(toks[k], af, 1)) return true;
    }
    return false;
  }
  function fmtNum(n) {
    if (n == null || isNaN(n)) return "—";
    var a = Math.abs(n), s = a >= 100 || a === Math.round(a) ? Math.round(n).toString() : (Math.round(n * 100) / 100).toString();
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function parseNum(s) {
    s = String(s == null ? "" : s).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }).replace(/٫/g, ".").replace(/[٬,\s]/g, "");
    var m = s.match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN;
  }

  /* (1.12) العدد بالعربي: ١ مرة وحدة · ٢ مرتين · ٣–١٠ مرات · ١١+ مرة */
  function cnt(n, one, two, few, many) { n = +n || 0; return n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + " " + few : n + " " + many; }
  function times(n) { return cnt(n, "مرة وحدة", "مرتين", "مرات", "مرة"); }
  function pts(n) { return cnt(n, "نقطة وحدة", "نقطتين", "نقاط", "نقطة"); }
  window.JW_UI = { cnt: cnt, times: times, pts: pts, esc: esc, AV: AV, AVS: AVS, TEAMS: TEAMS, px: px, py: py, box: box, unproj: unproj, km: km, mapSvg: mapSvg, pinsMarkup: pinsMarkup, COLS: COLS, SHAPES: SHAPES, cellSvg: cellSvg, strokesSvg: strokesSvg, normSp: normSp, stripAl: stripAl, lev: lev, same: same, fmtNum: fmtNum, parseNum: parseNum };
})();
