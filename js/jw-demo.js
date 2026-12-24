/* (1.52) شرح اللعبة قبل ما تبدأ بمثال متحرّك: جملة تشرح الفكرة + «مثال» صغير من بنك اللعبة نفسه (صور وبيانات حقيقية) يمشي على ٣ خطوات:
   ١ يطلع السؤال ← ٢ تجاوبون ← ٣ نكشف الجواب ومين الأقرب. الأنيميشن CSS بدورة --cy (css/jw-demo.css). ES5. */
(function () {
  "use strict";
  var U = function () { return window.JW_UI; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var TM = [["الصقور", "🦅", "#dc2626"], ["النخيل", "🌴", "#15803d"], ["الهيل", "☕", "#1d4ed8"]];
  var F = '<i class="dm-f" aria-hidden="true">👆</i>';
  function find(list, re, key) { var a = (list || []).filter(function (x) { return re.test(x[key || "n"] || ""); }); return a[0] || (list || [])[0] || {}; }
  function chips(vals, cls) { return '<div class="dm-tm ' + (cls || "") + '">' + vals.map(function (v, i) { return '<span style="--c:' + TM[i][2] + '"><b>' + TM[i][1] + " " + TM[i][0] + "</b><em>" + esc(v) + "</em></span>"; }).join("") + "</div>"; }
  function mapEx(view, pinTeam, truth, team2) {
    var vb = U().box((window.JW_VIEWS || {})[view] || [-170, -58, 180, 80]), base = U().mapSvg(vb, [], { grid: true });
    var vbs = vb.map(function (n) { return n.toFixed(2); }).join(" ");
    var ovl = function (cls, pins) { return '<svg class="jw-map dm-ov ' + cls + '" viewBox="' + vbs + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g class="jw-pins">' + U().pinsMarkup(vb, pins) + "</g></svg>"; };
    return '<div class="dm-map">' + base + ovl("dm-in2", [{ lat: pinTeam[0], lon: pinTeam[1], c: TM[0][2], k: "team", n: 1 }]) + ovl("dm-in3", [{ lat: truth[0], lon: truth[1], k: "true" }, { lat: pinTeam[0], lon: pinTeam[1], c: TM[0][2], k: "team", n: 1 }].concat(team2 ? [{ lat: team2[0], lon: team2[1], c: TM[1][2], k: "team", n: 2 }] : [])) + F + "</div>";
  }
  var R = {
    order: function () {
      var items = ["محرّم", "صفر", "ربيع الأول", "رجب"], shuf = [2, 0, 3, 1];
      return { say: "نعرض عليكم عدة أشياء من نفس الفئة، وتطلبون ترتيبها بطريقة معينة", ex: "رتّبوا الأشهر الهجرية من الأول للأخير",
        sc: '<div class="dm-cards">' + items.map(function (t, i) { return '<div class="dm-cd" style="--d:' + (i - shuf[i]) + ';--j:' + i + '"><b class="dm-nb">' + (i + 1) + "</b>" + esc(t) + "</div>"; }).join("") + F + "</div>",
        cap: ["بطاقات مخلوطة من نفس الفئة", "تضغطونها بالترتيب المطلوب من جوالكم", "نكشف الترتيب الصح"] };
    },
    quiz: function () {
      return { say: "نسأل سؤال وتختارون جوابكم من أربع خيارات — والأسرع أكثر نقاط", ex: "وش عاصمة اليابان؟",
        sc: '<div class="dm-opts">' + ["طوكيو", "أوساكا", "كيوتو", "سيول"].map(function (o, i) { return '<div class="dm-op' + (i === 0 ? " dm-win" : "") + '"><b>' + (i + 1) + "</b>" + o + (i === 0 ? '<i class="dm-ck">✅</i>' : "") + "</div>"; }).join("") + F + '</div><p class="dm-note dm-in3">⚡ أسرع واحد أخذ ٩٢ نقطة</p>',
        cap: ["سؤال وأربع خيارات", "تضغطون جوابكم من الجوال", "نكشف الصح — والأسرع أكثر نقاط"] };
    },
    quick: function () {
      var sh = ["#facc15|c", "#2563eb|c", "#16a34a|d", "#a855f7|s", "#facc15|d", "#dc2626|s", "#facc15|s", "#16a34a|c", "#dc2626|d"];
      return { say: "يطلع شرط وأشكال قدامكم — تضغطون الشكل الصح بأسرع ما تقدرون", ex: "وين الدائرة الزرقاء؟",
        sc: '<div class="dm-grid">' + sh.map(function (x, i) { var p = x.split("|"); return '<i class="dm-sh dm-' + p[1] + (i === 1 ? " dm-win" : "") + '" style="--c:' + p[0] + '"></i>'; }).join("") + F + '</div><p class="dm-note dm-in3">⚡ ٠٫٨ ثانية — +٣٣ نقطة</p>',
        cap: ["شرط وتسع أشكال", "تضغطون الشكل الصح بسرعة", "الأسرع أكثر نقاط"] };
    },
    price: function () {
      var it = find((window.JW_BANK || {}).price, /بيج ماك/), p = it.p || 19;
      return { say: "نعرض منتجاً حقيقياً وتكتبون سعره — الأقرب للسعر الصح يكسب", ex: esc(it.n || "ساندويتش بيج ماك") + " — كم سعره بالريال؟",
        sc: '<div class="dm-prod"><span class="dm-big">' + esc(it.ic || "🍔") + '</span><div class="dm-ty"><span class="dm-type">' + (p + 3) + ' ريال</span></div>' + F + "</div>" + chips([(p + 3) + " ريال", (p - 8) + " ريال", (p + 21) + " ريال"], "dm-in2") + '<p class="dm-key dm-in3">✅ السعر الصح: <b>' + p + " ريال</b> · الأقرب: 🦅 الصقور</p>",
        cap: ["منتج حقيقي على الشاشة", "تكتبون تقديركم من الجوال", "نكشف السعر الصح ومين الأقرب"] };
    },
    num: function () {
      var it = find((window.JW_BANK || {}).num, /سطح الأرض/, "q"), a = it.a == null ? 71 : it.a;
      return { say: "سؤال جوابه رقم — قرّبوا من الجواب قد ما تقدرون", ex: esc(it.q || "كم نسبة الماء من سطح الأرض؟"),
        sc: '<div class="dm-prod"><div class="dm-ty big"><span class="dm-type">' + (a - 6) + "%</span></div>" + F + "</div>" + chips([(a - 6) + "%", (a + 14) + "%", (a - 31) + "%"], "dm-in2") + '<p class="dm-key dm-in3">✅ الجواب: <b>' + a + "%</b> · الأقرب: 🦅 الصقور</p>",
        cap: ["سؤال جوابه رقم", "تكتبون تقديركم", "الأقرب للرقم الصح يكسب"] };
    },
    snap: function () {
      return { say: "لقطة تتكشف شوي شوي — خمّنوا وش هي، وكل ما بكّرتوا أكثر نقاط", ex: "وش في اللقطة؟",
        sc: '<div class="dm-snap"><span class="dm-big dm-bl">🐪</span><div class="dm-pt"><b>١٠٠</b><b>٧٠</b><b>٤٠</b></div></div><div class="dm-ty dm-in2"><span class="dm-type2">جمل</span>' + F + '</div><p class="dm-key dm-in3">✅ جمل — +١٠٠ لأنكم عرفتوها بدري</p>',
        cap: ["لقطة مغبّشة تتوضّح", "تكتبون جوابكم بدري قد ما تقدرون", "كل ما بكّرتوا زادت النقاط"] };
    },
    draw: function () {
      return { say: "كل فريق عنده رسّام يرسم كلمة سرية من جواله — وفريقه يخمّن", ex: "الكلمة السرية: «بيت» 🤫",
        sc: '<svg class="dm-sv" viewBox="0 0 100 70"><path class="dm-st1" pathLength="1" d="M18 62 V32 L50 8 L82 32 V62 Z"/><path class="dm-st2" pathLength="1" d="M42 62 V44 H58 V62"/><path class="dm-st3" pathLength="1" d="M64 34 H74 V44 H64 Z"/></svg><div class="dm-bub dm-in3"><i>💬 قطة؟</i><i class="dm-win">💬 بيت! ✅</i></div>',
        cap: ["الرسّام يشوف الكلمة بجواله بس", "يرسم والفريق يشوف الرسمة", "فريقه يخمّن الكلمة ويقيّمونها"] };
    },
    pin: function () {
      return { say: "نسأل عن مكان — وتثبّتون دبوسكم على الخريطة، والأقرب يكسب", ex: "وين أهرامات الجيزة؟",
        sc: mapEx("me", [33.5, 36], [29.98, 31.13], [21, 56]) + '<p class="dm-key dm-in3">⭐ المكان الصح · 🦅 الأقرب: ٣٠٣ كم</p>',
        cap: ["سؤال عن مكان", "تثبّتون الدبّوس على الخريطة", "نكشف المكان ومين الأقرب"] };
    },
    wh: function () {
      var c = find(window.WH_CLIPS, /./, "country"), w = (window.WH_CLIPS || []).filter(function (x) { return x.id === "wh16"; })[0] || c, k = (window.FD_COUNTRIES || {})[w.country] || { lat: 61, lon: 8 };
      return { say: "نعرض صورة من مكان بالعالم — وتثبّتون دبوسكم وين هو", ex: "وين هالمكان؟",
        sc: '<div class="dm-split"><div class="dm-ph"><img src="img/wh/' + esc(w.id) + '.jpg" alt="" loading="lazy" decoding="async"></div>' + mapEx("eu", [56, 15], [k.lat, k.lon], [50, 5]) + '</div><p class="dm-key dm-in3">⭐ ' + esc((window.FD_COUNTRIES[w.country] || {}).n || "") + " — الأقرب يكسب</p>",
        cap: ["صورة من مكان حقيقي", "تثبّتون الدبّوس على الخريطة", "نكشف الدولة ومين الأقرب"] };
    },
    year: function () {
      var y = (window.JW_YEARS || [])[0] || {}, t = y.y || 1903;
      return { say: "صورة حقيقية قديمة — خمّنوا السنة اللي انلقطت فيها", ex: "في أي سنة التُقطت هذه الصورة؟",
        sc: '<div class="dm-split"><div class="dm-ph dm-sepia"><img src="' + esc(y.img || "img/yr/00652085.jpg") + '" alt="" loading="lazy" decoding="async"></div><div class="dm-yr"><b class="dm-yv"><span class="dm-yn1">١٩٥٠</span><span class="dm-yn2">' + (t + 7) + '</span></b><div class="dm-sl"><i class="dm-th"></i></div>' + F + '<p class="dm-key dm-in3">✅ ' + t + " — الأقرب كسب</p></div></div>",
        cap: ["صورة قديمة حقيقية", "كل واحد يختار السنة من جواله", "نكشف السنة الصحيحة"] };
    },
    desc: function () {
      return { say: "نعرض صورة مليانة تفاصيل، تختفي، وتجاوبون أسئلة عنها", ex: "شوفوا وركّزوا… بتختفي!",
        sc: '<div class="dm-ds"><div class="dm-scn dm-out2"><span>🌴</span><span>⛵</span><span>🐬</span><span>🏖️</span><span>☂️</span><span>🌴</span></div><div class="dm-q dm-in2"><b>كم نخلة كانت بالصورة؟</b><div class="dm-opts four"><div class="dm-op">١</div><div class="dm-op dm-win">٢</div><div class="dm-op">٣</div><div class="dm-op">٤</div></div>' + F + "</div></div>",
        cap: ["شوفوا الصورة واحفظوا التفاصيل", "الصورة تختفي ويجيكم سؤال عنها", "نكشف الإجابات"] };
    },
    fd1: function () {
      var d = find(window.FD_DISHES, /كبة/, "ar"), cn = window.FD_COUNTRIES || {}, g = (window.FD_GEO || {}).flag || function () { return ""; };
      var op = [d.c || "LB", "IN", "MX"];
      return { say: "نعرض صورة طبق — وتخمّنون من أي دولة هو", ex: "من أي دولة يتحدر هذا الطبق؟",
        sc: '<div class="dm-split"><div class="dm-ph"><img src="' + esc(d.img || "img/fd/kibbeh.jpg") + '" alt="" loading="lazy" decoding="async"><b class="dm-nm dm-in3">' + esc(d.ar || "كبة") + '</b></div><div class="dm-opts">' + op.map(function (c, i) { return '<div class="dm-op' + (i === 0 ? " dm-win" : "") + '"><span class="dm-fl">' + g(c) + "</span>" + esc((cn[c] || {}).n || c) + (i === 0 ? '<i class="dm-ck">✅</i>' : "") + "</div>"; }).join("") + F + "</div></div>",
        cap: ["صورة طبق حقيقي", "تختارون الدولة من جوالكم", "نكشف بلد الطبق"] };
    },
    hl: function () {
      return { say: "الأولى رقمها قدامكم — والثانية فوق ولا تحت؟", ex: "أحمد عنده ٣ أقلام — سارة عندها أكثر ولا أقل؟",
        sc: '<div class="dm-opts">' + ["⬆️ أكثر", "⬇️ أقل"].map(function (o, i) { return '<div class="dm-op' + (i === 0 ? " dm-win" : "") + '">' + o + (i === 0 ? '<i class="dm-ck">✅</i>' : "") + "</div>"; }).join("") + F + '</div><p class="dm-note dm-in3">✏️ سارة عندها ٥ أقلام</p>',
        cap: ["بطاقة معروفة وبطاقة مخفية", "تختارون من جوالكم", "ينكشف الرقم وتكمل السلسلة"] };
    },
    fd2: function () {
      var fd = window.FD_DISHES || [], cn = window.FD_COUNTRIES || {}, g = (window.FD_GEO || {}).flag || function () { return ""; };
      var pick = function (c, re) { var a = fd.filter(function (x) { return x.c === c; }); return (re && a.filter(function (x) { return re.test(x.id); })[0]) || a[0] || {}; };
      var L = [pick("IT"), pick("JP"), pick("TR", /adana/), pick("MX"), pick("IN")], ok = 2;
      return { say: "نعرض دولة — وتختارون الطبق اللي يخصها من خمسة أطباق", ex: "وش الطبق اللي يرتبط بتركيا " + g("TR") + "؟",
        sc: '<div class="dm-dish">' + L.map(function (d, i) { return '<div class="dm-dh' + (i === ok ? " dm-win" : "") + '"><img src="' + esc(d.img || "") + '" alt="" loading="lazy" decoding="async"><b>' + esc(d.ar || "") + (i === ok ? '<i class="dm-ck">✅</i>' : "") + "</b></div>"; }).join("") + F + "</div>",
        cap: ["دولة و٥ أطباق", "تختارون الطبق من جوالكم", "نكشف الطبق الصح"] };
    }
  };
  function html(k) {
    var f = R[k]; if (!f) return ""; var d; try { d = f(); } catch (e) { return ""; }
    return '<div class="jw-demo" data-k="' + k + '"><p class="dm-say">' + d.say + '</p><div class="dm-ex"><span class="dm-exl">مثال</span><b class="dm-ext">' + d.ex + '</b><div class="dm-sc">' + d.sc + "</div></div>" +
      '<ol class="dm-caps">' + d.cap.map(function (c, i) { return '<li class="dm-cp" style="--i:' + i + '"><b>' + (i + 1) + "</b><span>" + c + "</span></li>"; }).join("") + "</ol></div>";
  }
  window.JW_DEMO = { html: html, keys: function () { return Object.keys(R); } };
})();
