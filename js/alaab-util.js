/* «ألعاب» — أدوات مشتركة صغيرة (دمج تدريجي 2.08+): esc/shuffle/qr/toast/tone.
   كانت مكررة داخل IIFE كل لعبة (esc ×23، shuffle ×15، tone ×14، toast ×13،
   qrSvg ×12 تقريبًا). الترحيل تدريجي: كل لعبة تبقي غلافًا بسطر واحد بنفس
   الاسم والتوقيع المحلي (يحفظ الرفع hoisting وترتيب الوسائط المختلف)،
   والمنطق هنا واحد. لا تُرحَّل نسخ المحركات ذات البذرة/العشوائي المحقون
   (monopoly/mafia/shafra/seenjeem/sj-core) لأن عشوائيها جزء من عدالة/إعادة
   تشغيل حتمية، ولا نسخ ذات دلالة مختلفة (esc بلا ' في catalog مثلًا) إلا
   بقرار صريح. يُحمَّل قبل كود اللعبة؛ qrcode.js يبقى مسؤولية الصفحة. */
(function (root) {
  "use strict";
  if (root.ALAAB_UTIL) return;

  /* هروب HTML كامل: & < > " ' — وnull/undefined يصيران "" لا "null" */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* خلط Fisher–Yates. shuffle ينسخ أولًا (الأصل لا يتغير)،
     وshuffleInPlace يخلط بمكانه ويرجع نفس المصفوفة — الفرق كان مصدر
     أخطاء صامتة بين النسخ، فصار الاسم نفسه يعلن الدلالة.
     rnd اختياري: دالة ترجع [0,1) لاختبارات حتمية. */
  function shuffleInPlace(a, rnd) {
    rnd = rnd || Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function shuffle(a, rnd) { return shuffleInPlace(a.slice(), rnd); }

  /* QR كـSVG نصي عبر مكتبة الصفحة window.qrcode؛ غيابها/فشلها = "" كما
     كانت كل النسخ (لا ترمي داخل رسم الردهة). cellSize/margin كما باللعبة. */
  function qrSvg(text, cellSize, margin) {
    try {
      var q = root.qrcode(0, "M");
      q.addData(text); q.make();
      return q.createSvgTag({ cellSize: cellSize || 6, margin: margin == null ? 24 : margin, scalable: true });
    } catch (e) { return ""; }
  }

  /* تنبيه عابر بنمطين كانا مكررين:
     - إنشاء: toast(msg, {ms}) ينشئ div.toast ويزيله بعد ms (افتراضي 2200).
     - عنصر قائم: toast(msg, {el|selector, ms, createId}) يعرض/يخفي العنصر
       ويصفّر مؤقته السابق (المؤقت على العنصر نفسه فلا يتصادم تنبيهان).
     النص دائمًا textContent لا innerHTML. */
  function toast(msg, opts) {
    opts = opts || {};
    var ms = opts.ms || 2200;
    var el = opts.el || (opts.selector && root.document ? root.document.querySelector(opts.selector) : null);
    if (!el && opts.createId && root.document) {
      el = root.document.getElementById(opts.createId);
      if (!el) {
        el = root.document.createElement("div");
        el.id = opts.createId; el.setAttribute("role", "status");
        root.document.body.appendChild(el);
      }
    }
    if (el) {
      el.textContent = msg; el.hidden = false;
      clearTimeout(el.__alaabToastT);
      el.__alaabToastT = setTimeout(function () { el.hidden = true; }, ms);
      return el;
    }
    /* elOnly: نمط العنصر القائم — غيابه صمتٌ كما كانت النسخ (لا إنشاء بديل) */
    if (opts.elOnly || opts.selector || opts.el) return null;
    if (!root.document || !root.document.body) return null;
    var d = root.document.createElement("div");
    d.className = opts.className || "toast";
    d.textContent = msg;
    root.document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, ms);
    return d;
  }

  /* نغمة WebAudio واحدة لكل الألعاب المرحّلة: تحترم ALAAB_AUDIO.gate()
     (كتم/مستوى/وضع هادئ/تبويب مخفي) إن وُجد، وإلا تعمل كما كانت النسخ
     المحلية. التوقيع الموحد (f, d, type, vol, delay, slideTo)؛ الألعاب
     ذات ترتيب مختلف (f, at, d, g, type) تعيد الترتيب في غلافها.
     علم صوت اللعبة نفسه يبقى بغلافها (settings.sound) قبل النداء. */
  var ac = null;
  function tone(f, d, type, vol, delay, slideTo) {
    var gate = root.ALAAB_AUDIO ? root.ALAAB_AUDIO.gate() : 1;
    if (!gate) return false;
    vol = (vol || 0.15) * gate;
    try {
      var C = root.AudioContext || root.webkitAudioContext;
      if (!C) return false;
      ac = ac || new C();
      if (ac.state !== "running") { try { ac.resume(); } catch (e) {} }
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (delay || 0);
      o.type = type || "sine";
      o.frequency.setValueAtTime(f, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + d);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(ac.destination);
      o.start(t); o.stop(t + d + 0.05);
      return true;
    } catch (e) { return false; }
  }

  var api = { esc: esc, shuffle: shuffle, shuffleInPlace: shuffleInPlace, qrSvg: qrSvg, toast: toast, tone: tone };
  root.ALAAB_UTIL = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
