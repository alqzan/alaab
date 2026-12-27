/* «ألعاب» — التنقل بأسهم الريموت/الكيبورد بين الأزرار حسب مكانها على الشاشة.
   ما يتدخل لو اللعبة نفسها تعاملت مع السهم (preventDefault) أو لو الكتابة داخل حقل. */
(function () {
  if (window.__majlisNav) return; window.__majlisNav = true;
  /* وضع التلفزيون لكل الصفحات: كان يُفعَّل في index.html فقط (ومونوبولي على
     body)، ففتح لعبة مباشرة أو داخل إطار الرئيسية بـ?tv=1/اختيار محفوظ
     لا يصلها data-tv أبدًا — لا حلقة تركيز كبيرة ولا أهداف TV. هنا نفس
     عقد الرئيسية: ?tv=1 يفعّل ويحفظ، ?tv=0 يلغي، وalaab_tv المحفوظة
     تنطبق، وتبديلها من الرئيسية يصل إطار اللعبة حيًا عبر storage.
     نفس الكود في alaab-remote.js لصفحات Couples بلا هذا الملف، والحارس
     __alaabTvBoot يمنع الازدواج عند اجتماعهما. */
  if (!window.__alaabTvBoot) {
    window.__alaabTvBoot = true;
    var applyTv = function (forceOff) {
      var on = false;
      try { on = localStorage.getItem("alaab_tv") === "1"; } catch (e) {
        on = /[?&]tv=1(&|$)/.test(location.search);
      }
      /* لعبة فعّلت TV بنفسها على body (مونوبولي عند عرض ≥1600) تُحترم
         وتُرفع لـhtml أيضًا، ولا تُمسح إلا بإلغاء صريح (?tv=0/تبديل) */
      if (!on && !forceOff && document.body &&
          document.body.getAttribute("data-tv") === "1") on = true;
      var root = document.documentElement;
      if (on) root.setAttribute("data-tv", "1"); else root.removeAttribute("data-tv");
      if (document.body) {
        if (on) document.body.setAttribute("data-tv", "1");
        else if (forceOff) document.body.removeAttribute("data-tv");
      }
      return on;
    };
    try {
      var tvq = new URLSearchParams(location.search).get("tv");
      if (tvq === "1") localStorage.setItem("alaab_tv", "1");
      else if (tvq === "0") localStorage.removeItem("alaab_tv");
    } catch (e) {}
    applyTv(tvq === "0");
    if (!document.body) document.addEventListener("DOMContentLoaded", function () { applyTv(tvq === "0"); });
    window.addEventListener("storage", function (e) { if (e.key === "alaab_tv") applyTv(!e.newValue); });
    window.ALAAB_TV = {
      on: function () { return document.documentElement.getAttribute("data-tv") === "1"; },
      set: function (on) {
        try { if (on) localStorage.setItem("alaab_tv", "1"); else localStorage.removeItem("alaab_tv"); } catch (e) {}
        return applyTv(!on);
      }
    };
  }
  /* مفاتيح ريموتات التلفزيون الحقيقية: webOS يرسل رجوع 461، وTizen يرسله
     10009، وبعضها Select/OK بدل Enter أو أسهم بلا key. Backspace رجوع
     فقط خارج الكتابة (داخل حقل يبقى حذف حرف). */
  function keyOf(e) {
    var k = e.key || "", c = e.keyCode || e.which || 0;
    if (k === "Select" || k === "OK") return "Enter";
    if (k === "Escape" || k === "BrowserBack" || k === "GoBack" || k === "XF86Back") return "Escape";
    if (c === 461 || c === 10009) return "Escape";
    if (c === 8 && k === "Backspace") {
      var t = e.target;
      var typing = t && ((/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || t.isContentEditable);
      return typing ? k : "Escape";
    }
    if (!k || k === "Unidentified")
      return { 37: "ArrowLeft", 38: "ArrowUp", 39: "ArrowRight", 40: "ArrowDown", 13: "Enter", 27: "Escape" }[c] || k;
    return k;
  }
  var DIRS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  /* الحقول ضمن التنقّل (كانت الأسهم لا تصلها أبدًا): الكتابة محفوظة بقاعدة typing تحت */
  var SEL = 'button:not([disabled]), a[href], summary, [tabindex]:not([tabindex="-1"]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
  function visible(el) {
    if (!el.getClientRects().length || el.closest('[inert],[hidden],[aria-hidden="true"]')) return false;
    var r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
    /* تحت الطية مسموح (كان مستبعدًا فلا يصله الريموت): التركيز يمرّر للعنصر.
       الشفاف تمامًا (opacity:0) مستبعد: كان التركيز يقف عليه فتختفي الحلقة. */
    var cs = getComputedStyle(el);
    /* بطاقات الكتالوج تحت الطية opacity:0 حتى يكشفها التمرير؛ استبعادها
       كان يعلّق ▼ منتصف الكتالوج TV (تدقيق 23a) — التركيز يمرّر ويكشفها */
    return cs.visibility !== "hidden" && cs.pointerEvents !== "none" &&
      (cs.opacity !== "0" || el.classList.contains("game")) && cs.display !== "none";
  }
  // نافذة مفتوحة (<dialog> أو role="dialog"/aria-modal — كل نوافذ الألعاب والرئيسية): الأسهم تبقى داخلها
  // (كانت تطلع لأزرار اللعبة اللي وراها: بسجل التلميحات بالكلمات المشفّرة ▼ ثم OK كان يختار كلمة مخفية ورا النافذة)
  function scope() {
    var d = [].slice.call(document.querySelectorAll('dialog[open], [aria-modal="true"], [role="dialog"]')).filter(function (el) { return el.getClientRects().length && !el.closest("[hidden]"); }).pop();
    return d || document;
  }
  function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r }; }
  window.addEventListener("keydown", function (e) {
    var dir = DIRS[keyOf(e)];
    if (!dir || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var t = e.target;
    var typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|radio|button|submit)$/.test(t.type || "")) || (t && t.isContentEditable);
    // خانة كتابة بسطر واحد: ▲▼ تطلّع منها لأقرب زر (الريموت ما فيه Tab — كان اللاعب يعلق بخانة «التخمين» بخمّن وما يوصل «قلتها بصوت»).
    // ◀▶ تبقى لتحريك المؤشر، وخانات الأرقام/التاريخ والخانات اللي فيها اقتراحات (list) تبقى أسهمها لها.
    var leave = typing && dir[1] && t.tagName === "INPUT" && (!t.hasAttribute("list") || document.documentElement.getAttribute("data-tv") === "1") && /* 25: حقل datalist (أسماء برا) كان يحبس ريموت TV بلا Tab؛ خارج TV تبقى أسهم الاقتراحات */ !/^(number|range|date|time|datetime-local|month|week)$/.test(t.type || "");
    if (typing && !leave) return;
    var list = [].slice.call(scope().querySelectorAll(SEL)).filter(visible);
    if (!list.length) return;
    var cur = document.activeElement;
    /* v205: أزرار الزوايا الثابتة (.fs شاشة كاملة/رئيسية/إعدادات، وزر الصوت العائم #alaab-audio-ui) كانت تخطف
       ▲ من بطاقات TV فيختفي التركيز خلف الشريط اللاصق؛ لا تُقصد بالأسهم إلا
       من الشريط العلوي نفسه (رأس/شريط تصنيف/شريط لعبة) أو من زر ثابت آخر. */
    var topZone = cur && cur !== document.body && (cur.classList.contains("fs") || cur.closest("#alaab-audio-ui") ||
      cur.closest(".cat-bar,.home-head,.mj-topnav,header"));
    if (!topZone) list = list.filter(function (el) { return !el.classList.contains("fs") && !el.closest("#alaab-audio-ui"); });
    // التركيز ضايع (الشاشة انرسمت من جديد): نرجع لآخر زر كان عليه بدل أول زر بالشاشة (غالباً «→ رجوع»)
    // وأول ضغطة بدون تركيز: العنصر المعلّم data-remote-first أو data-nav-first (الرئيسية: أول لعبة بدل «شاشة كاملة» بالزاوية)
    if (!cur || cur === document.body || (list.indexOf(cur) < 0 && !leave)) {
      e.preventDefault();
      /* أول سهم والتركيز ضايع/برا النافذة: إجراء آمن فقط (neverAuto) — كان
         يقع على list[0] ولو «إنهاء» بنافذة تأكيد فُتحت بالنقر (P1-7) */
      var safePick = list.filter(function (el) { return el.hasAttribute("data-remote-first") && !neverAuto(el); })[0] ||
        list.filter(function (el) { return el.hasAttribute("data-nav-first") && !neverAuto(el); })[0] ||
        list.filter(function (el) { return !neverAuto(el); })[0];
      if (!(window.MAJLIS_REFOCUS && MAJLIS_REFOCUS())) {
        var scEl = scope();
        /* الاختيار الآمن داخل نافذة فقط: خارجها أول عنصر بالشاشة هو عقد
           التنقل القائم (▲ المتكرر يوصل الشريط العلوي/رجوع قصدًا) */
        if (scEl !== document && safePick) safePick.focus();
        else if (scEl !== document && !(cur && scEl.contains(cur))) { if (!scEl.hasAttribute("tabindex")) scEl.setAttribute("tabindex", "-1"); scEl.focus(); }
        else (list.filter(function (el) { return el.hasAttribute("data-remote-first") && !neverAuto(el); })[0] ||
              list.filter(function (el) { return el.hasAttribute("data-nav-first") && !neverAuto(el); })[0] ||
              list[0]).focus();
      }
      if (document.activeElement && document.activeElement.scrollIntoView)
        document.activeElement.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    /* v208: قلب المفضلة (.fav-btn) صغير أعلى بطاقة الكتالوج؛ بحساب مركز-لمركز
       كان ▼ من بطاقة (mono العريضة خصوصًا) يقع على قلب الصف اللي تحتها ثم
       يمشي عمود القلوب فلا يوصل بطاقة ثانية أبدًا — فخ ريموت موثق
       (docs/v208/14-matrix-fixes.md). القاعدة بأضيق حد: ▼/▲ تنقّل بين
       البطاقات نفسها لا القلوب، والقلب يُقصد قصدًا بـ▲ من بطاقته (هو
       أعلىها) ويُخرج منه بأي سهم لبطاقة (لا سلسلة قلوب أفقيًا بعد). */
    var favWrap = cur.closest && cur.closest(".card-wrap");
    if (favWrap && dir[1] < 0 && cur.classList.contains("game")) {
      var favBtn = favWrap.querySelector(".fav-btn");
      if (favBtn && visible(favBtn)) { e.preventDefault(); favBtn.focus(); favBtn.scrollIntoView({ block: "nearest", inline: "nearest" }); return; }
    }
    if (dir[1] || cur.classList.contains("fav-btn"))
      list = list.filter(function (el) { return !el.classList.contains("fav-btn"); });
    /* والخروج من القلب لبطاقة أولًا: بلا هذا كان ▲/◀▶ منه يقفز لشريط
       التصنيف اللاصق متخطيًا صف البطاقات اللي فوقه. إن ما فيه بطاقة
       بالاتجاه (قلب أول صف و▲) يرجع الشريط متاحًا كالمعتاد. */
    if (cur.classList.contains("fav-btn")) {
      var cc = center(cur), cardList = list.filter(function (el) { return el.classList.contains("game"); });
      if (cardList.some(function (el) { var p = center(el); return (dir[0] ? (p.x - cc.x) * dir[0] : (p.y - cc.y) * dir[1]) > 4; }))
        list = cardList;
    }
    var c = center(cur), best = null, bestScore = Infinity;
    var leaveRow = Infinity; if (leave) list.forEach(function (el) { if (el !== cur) { var m = (center(el).y - c.y) * dir[1]; if (m > 4 && m < leaveRow) leaveRow = m; } });
    // ◀▶ على تبويب: تمشي بين تبويبات نفس الشريط بس (التبويبات عريضة فكان السهم ينط لزر تحته بدل التبويب اللي جنبه) — نسخة 0.89
    var tabBar = dir[0] && cur.getAttribute("role") === "tab" && cur.closest('[role="tablist"]');
    if (tabBar) { e.preventDefault(); list = list.filter(function (el) { return el.getAttribute("role") === "tab" && tabBar.contains(el); }); }
    // (1.72) ◀▶ وهو بشريط اللعبة فوق: يمشي على الشريط نفسه لين «رجوع» و«ألعاب» (كان ينزل لأزرار النقاط اللي تحته)
    var tn = dir[0] && document.querySelector(".mj-topnav");
    if (tn && visible(tn) && Math.abs(center(tn).y - c.y) < 26) { var row = list.filter(function (el) { var p = center(el); return el !== cur && Math.abs(p.y - c.y) < 26 && (p.x - c.x) * dir[0] > 4; }); if (row.length) list = row; }
    list.forEach(function (el, idx) {
      if (el === cur) return;
      var p = center(el), dx = p.x - c.x, dy = p.y - c.y;
      var main = dir[0] ? dx * dir[0] : dy * dir[1], side = dir[0] ? Math.abs(dy) : Math.abs(dx);
      if (main <= 4) return;
      var score = leave ? (main > leaveRow + 50 ? 1e9 + main : idx) : main + side * 2.2; /* v204: الخروج من خانة كتابة ▼/▲ لأول زر بأقرب سطر (تحقق) لا لزر محاذٍ أبعد (رجوع) */
      if (score < bestScore) { bestScore = score; best = el; }
    });
    // طالع من خانة كتابة وما فيه زر بهالاتجاه (خانة التلميح بالكلمات المشفّرة بآخر سطر والأرقام جنبها): أقرب زر لها
    // نفضّل اللي بنفس السطر (الخطوة التالية بالنموذج: الأرقام ثم «أعطِ التلميح») قبل الأزرار اللي فوق
    if (!best && leave) list.forEach(function (el) { if (el === cur) return; var p = center(el), dy = Math.abs(p.y - c.y), d = Math.abs(p.x - c.x) + dy + (dy < c.r.height / 2 ? 0 : 1e4); if (d < bestScore) { bestScore = d; best = el; } });
    /* 2.10: التفاف عند الحافة — ▼ من آخر زر (CTA أسفل شاشة الإعداد في
       hn/الألعاب الأربع الجديدة) كان لا ينقل التركيز أبدًا فيعلق الريموت؛
       يلتف لأبعد عنصر بالاتجاه المعاكس بنفس العمود تقريبًا. داخل نافذة
       يبقى الالتفاف داخلها لأن list مقيدة بـscope أصلًا. */
    /* الالتفاف فقط عند حافة التمرير فعلًا: إن الصفحة تقدر تتمّرر بالاتجاه
       نترك التمرير الافتراضي يكشف الهدف (rattebha: ▼ من آخر بطاقة يمرّر
       ثم يوصل «اعتماد» — الالتفاف المبكر كان ينط للشريط العلوي) */
    var atEdge = dir[1] > 0 ? scrollY + innerHeight >= document.documentElement.scrollHeight - 2
      : dir[1] < 0 ? scrollY <= 2
      : dir[0] > 0 ? scrollX + innerWidth >= document.documentElement.scrollWidth - 2 : scrollX <= 2;
    /* لا التفاف من CTA الأساسي نفسه (اعتماد/ابدأ): ▼ عنده تبقى/تمرّر كما
       وثّق remote-traps؛ الالتفاف لزر ثانوي بآخر الشاشة (كيف نلعب؟) */
    var isCta = cur.matches && cur.matches('.go,.mj-cta,.huge,#submit-btn,[data-a="start"]');
    if (!best && !leave && atEdge && !isCta) {
      var wrapScore = Infinity;
      list.forEach(function (el) {
        if (el === cur) return;
        var p = center(el), dx = p.x - c.x, dy = p.y - c.y;
        var main = dir[0] ? dx * dir[0] : dy * dir[1], side = dir[0] ? Math.abs(dy) : Math.abs(dx);
        if (main >= -4) return;
        var score = -main + side * 2.2;
        if (score < wrapScore) { wrapScore = score; best = el; }
      });
    }
    // داخل لشريط تبويبات من برا (▲ من الإعدادات): نوقف على التبويب المفتوح، مو أقرب زر له — السهم يفتح التبويب اللي يوقف عليه
    if (best && best.getAttribute("role") === "tab") { var tl = best.closest('[role="tablist"]'), on = tl && !tl.contains(cur) && tl.querySelector('[role="tab"][aria-selected="true"]'); if (on && visible(on)) best = on; }
    if (best) { e.preventDefault(); best.focus(); best.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    else if (cur && cur !== document.body) {
      /* لا مرشح بالاتجاه والتركيز نفسه خارج الشاشة (بداية hint1 جوال):
         مرّر إليه بدل بقاء حلقة لا تُرى */
      var cr = cur.getBoundingClientRect();
      if (cr.bottom < 0 || cr.top > innerHeight || cr.right < 0 || cr.left > innerWidth) {
        e.preventDefault(); cur.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
  });

  /* ===== v205: ريموت النوافذ — رجوع/تأكيد/تركيز بعد الإغلاق =====
     قبل: Escape بنافذة اختيار النمط ما يسوي شي، وبعد «رجوع» أو إغلاق
     البطولة بالريموت يضيع التركيز على BODY، وEnter بلا تركيز ما يسوي شي.
     الحين: رجوع يضغط زر إغلاق النافذة نفسها (منطق الصفحة يبقى هو المسؤول)،
     وإن أغلقتها الصفحة بنفسها ما نتدخل؛ وبعد أي إغلاق يرجع التركيز للعنصر
     اللي فتح النافذة إن ضاع؛ وتأكيد بلا تركيز ينقل لأول إجراء. */
  var DLG = 'dialog[open], [aria-modal="true"], [role="dialog"]';
  var lastOutside = null, kbUsed = false, dlgWasOpen = false, openSet = [], dlgTimer = null;
  function dialogEl() {
    return [].slice.call(document.querySelectorAll(DLG))
      .filter(function (el) { return el.getClientRects().length && !el.closest("[hidden]"); }).pop() || null;
  }
  function focusTo(el) {
    if (!el || !visible(el)) return false;
    el.focus();
    try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
    return document.activeElement === el;
  }
  /* لا تركيز تلقائي على مدمّر/خروج (نفس قاعدة alaab-remote): نافذة أول
     أزرارها «إنهاء/تخطي/مغادرة» كان Enter التالي يفعّلها بلا قصد */
  /* عقد ريموت موحد (majlis-nav + alaab-remote): نفس القائمة حرفيًا —
     لا تركيز تلقائي على مدمّر/خروج بأي تسمية إنجليزية أو عربية */
  var NEVER_TOKENS = { skip: 1, skipround: 1, end: 1, leave: 1, discard: 1,
    delete: 1, remove: 1, reject: 1, reset: 1, home: 1, clear: 1, quit: 1,
    exit: 1, kick: 1, lobby: 1, newroom: 1, again: 1 };
  function neverAuto(el) {
    if (!el) return true;
    if (el.hasAttribute("data-remote-safe")) return false; /* قصد صريح من الصفحة: إجراء أول آمن رغم اسمه */
    if (el.hasAttribute("data-remote-never")) return true;
    if (el.classList.contains("cp-home") || el.classList.contains("mk-home") ||
        el.classList.contains("fs") || el.closest("#alaab-audio-ui")) return true;
    var key = (el.id || "") + " " + (el.getAttribute("data-act") || "") + " " + (el.getAttribute("data-a") || "");
    var tokens = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/);
    for (var i = 0; i < tokens.length; i++) if (NEVER_TOKENS[tokens[i]]) return true;
    if (/(^| )(new room|skip round)( |$)/.test(tokens.join(" "))) return true; /* new-room/newRoom لا يطابقان newroom وحدهما */
    var href = el.getAttribute("href") || "";
    if (/(^|\/)index\.html/.test(href) || el.classList.contains("mj-back") ||
        el.classList.contains("f-home")) return true; /* رابط الرئيسية لا تركيز تلقائي */
    var label = (el.getAttribute("aria-label") || "") + " " + (el.textContent || "");
    return /إنهاء|تخطي|تخطّي|مغادرة|انسحاب|الخروج|حذف|مسح|طرد|الصفحة الأولى|الرئيسية|لعبة جديدة|غرفة جديدة/.test(label);
  }
  function firstIn(root) {
    var list = [].slice.call(root.querySelectorAll(SEL)).filter(visible);
    return list.filter(function (el) { return el.hasAttribute("data-remote-first") && !neverAuto(el); })[0] ||
      list.filter(function (el) { return (el.hasAttribute("data-nav-first") || el.hasAttribute("autofocus")) && !neverAuto(el); })[0] ||
      list.filter(function (el) { return !neverAuto(el); })[0] || null;
  }
  function restoreFocus(forceFrom) {
    var cur = document.activeElement;
    /* forceFrom: العنصر اللي كان عليه التركيز لحظة Escape — إن بقي هو نفسه
       (هرب خلف النافذة بـTab/نقر) نرجع للفاتح؛ إن الصفحة نقلته بنفسها نحترمها */
    if (cur && cur !== document.body && document.contains(cur) && visible(cur) && !cur.disabled &&
        cur !== forceFrom) return;
    if (lastOutside && !lastOutside.disabled && focusTo(lastOutside)) return; /* عودة لموضع قصدي للمستخدم ولو اسمه مدمر (زر إنهاء فتح التأكيد) */
    /* زر الفتح أُعيد رسمه (innerHTML): نجد نظيره بنفس الهوية بدل السقوط
       لأول عنصر بالصفحة — كان يقع على رابط «🎮 ألعاب» وEnter يخرج للرئيسية */
    if (lastOutside) {
      var la = lastOutside.getAttribute("data-a"), lact = lastOutside.getAttribute("data-act"), lid = lastOutside.id;
      /* data-act قد يحمل JSON بعلامات اقتباس: بلا هروب يرمي querySelector
         خطأ صفحة (تكامل 2.12/20، جناح doubleclick-general) */
      var esc = function (s) { return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"'); };
      var twin = (lid && document.getElementById(lid)) ||
        (la && document.querySelector('[data-a="' + esc(la) + '"]')) ||
        (lact && document.querySelector('[data-act="' + esc(lact) + '"]'));
      if (twin && twin !== lastOutside && !twin.disabled && focusTo(twin)) return;
    }
    var marked = document.querySelector("[data-remote-first],[data-nav-first]");
    if (marked && !neverAuto(marked) && focusTo(marked)) return;
    focusTo(firstIn(document));
  }
  document.addEventListener("focusin", function (e) {
    if (e.target && e.target !== document.body && !e.target.closest(DLG)) lastOutside = e.target;
  });
  function watchDialogs() {
    var now = [].slice.call(document.querySelectorAll(DLG))
      .filter(function (el) { return el.getClientRects().length && !el.closest("[hidden]"); });
    var opened = now.filter(function (el) { return openSet.indexOf(el) < 0; });
    var closed = openSet.filter(function (el) { return now.indexOf(el) < 0; });
    openSet = now;
    /* نافذة فتحت والتركيز براها: عقد الحوار يوجب تركيزًا داخلها مهما كانت
       طريقة الفتح (نقر/لمس/ريموت) — بالريموت أول إجراء آمن، وبالنقر/اللمس
       حاوية النافذة نفسها (لا لوحة مفاتيح جوال ولا حلقة على مدمّر؛ أول سهم
       أو Tab يدخل للإجراء الآمن). بلا فاتح معروف وبلا كيبورد لا نسرق شيئًا
       (نافذة حاضرة من التحميل). إن الصفحة ركّزت بنفسها ما نلمس شي. */
    if (opened.length && (kbUsed || lastOutside)) {
      var d = opened[opened.length - 1], cur = document.activeElement;
      if (!cur || cur === document.body || !d.contains(cur)) {
        if (kbUsed) focusTo(firstIn(d));
        else { if (!d.hasAttribute("tabindex")) d.setAttribute("tabindex", "-1"); d.focus(); }
      }
    }
    if (closed.length) setTimeout(restoreFocus, 30);
    /* 25: إعادة رسم بلا نافذة كانت تُسقط التركيز لـbody في hurouf-lab/
       min-akoon (فقد 45/50 مرة بمسار ريموت كامل) ولا يرجع إلا بسهم.
       بمستخدم كيبورد/ريموت فقط: نستعيد للتوأم/الأساسي الآمن فورًا. */
    else if (kbUsed && !now.length && lastOutside &&
        (!document.activeElement || document.activeElement === document.body) &&
        (!document.contains(lastOutside) || !visible(lastOutside)))
      setTimeout(restoreFocus, 30);
  }
  function startWatch() {
    if (!window.MutationObserver || !document.body) return;
    new MutationObserver(function () {
      clearTimeout(dlgTimer); dlgTimer = setTimeout(watchDialogs, 30);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "open"] });
    watchDialogs();
  }
  if (document.body) startWatch();
  else document.addEventListener("DOMContentLoaded", startWatch);

  function closeBtnIn(d) {
    var b = d.querySelector("[data-mode-close],[data-close],[data-remote-close],[data-a=\"close\"],[data-act=\"close\"]");
    if (b && visible(b)) return b;
    var list = [].slice.call(d.querySelectorAll("button, a[href]")).filter(visible);
    return list.filter(function (el) {
      return /^(رجوع|إغلاق|تراجع|تمام|إلغاء|لا|تخطي|✕|×|🎮 ألعاب)/.test((el.textContent || "").trim()) ||
        el.classList.contains("f-home");
    })[0] || null;
  }
  window.addEventListener("keydown", function (e) {
    kbUsed = true;
    if (keyOf(e) === "Escape") dlgWasOpen = !!dialogEl();
  }, true);
  window.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    /* Tab داخل نافذة مفتوحة يدور فيها ولا يهرب لأزرار وراها (aria-modal) */
    if (e.key === "Tab") {
      var td = dialogEl(); if (!td) return;
      var tl = [].slice.call(td.querySelectorAll(SEL)).filter(visible);
      if (!tl.length) { e.preventDefault(); return; }
      var ti = tl.indexOf(document.activeElement);
      e.preventDefault();
      focusTo(ti < 0 ? (e.shiftKey ? tl[tl.length - 1] : (firstIn(td) || tl[0]))
                     : tl[(ti + (e.shiftKey ? -1 : 1) + tl.length) % tl.length]);
      return;
    }
    var back = keyOf(e) === "Escape";
    if (back) {
      /* alaab-remote قد يشاركنا الصفحة: معالجة وحدة للضغطة الوحدة */
      if (window.__alaabBackAt && Date.now() - window.__alaabBackAt < 80) return;
      var d = dialogEl();
      if (d) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        var wasFocus = document.activeElement, b = closeBtnIn(d);
        if (b) b.click();
        else if (d.tagName === "DIALOG" && d.close) d.close();
        else focusTo(firstIn(d)); /* لا إخفاء يتجاوز منطق الصفحة: العقد يوجب زر إغلاق */
        setTimeout(function () { if (!dialogEl()) restoreFocus(wasFocus); }, 60);
        return;
      }
      if (dlgWasOpen) return; /* الصفحة أغلقت نافذتها بنفس الضغطة: تركيزها هي يكفي */
      var et = e.target;
      if (et && ((/^(INPUT|TEXTAREA|SELECT)$/.test(et.tagName) && !/^(checkbox|radio|button|submit)$/.test(et.type || "")) || et.isContentEditable)) return; /* Escape بالكتابة لا يسرق التركيز للرئيسية */
      /* الطبقة اللي عليها التركيز أولًا: لوحة مفتوحة (منظّم) قبل قائمة مفتوحة وراها */
      var tog = document.querySelector('[aria-expanded="true"][aria-controls]');
      var panel = tog && document.getElementById(tog.getAttribute("aria-controls"));
      if (tog && panel && !panel.hidden &&
          (panel.contains(document.activeElement) || document.activeElement === tog)) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        tog.click(); focusTo(tog); return;
      }
      var det = document.querySelector("details[open]");
      if (det && det.contains(document.activeElement)) { /* لا سرقة: Escape يغلق ما عليه التركيز فقط */
        e.preventDefault(); window.__alaabBackAt = Date.now();
        det.open = false; focusTo(det.querySelector("summary")); return;
      }
      /* لا نافذة: رجوع ينقل التركيز لزر الرجوع/أول بطاقة (تأكيد بعده يفعّله) */
      var home = document.querySelector("[data-remote-back], .mj-topnav a[href], .cp-home, .mk-home, [data-remote-first], [data-nav-first]");
      if (home && visible(home) && document.activeElement !== home) {
        e.preventDefault(); window.__alaabBackAt = Date.now(); focusTo(home);
      }
      return;
    }
    /* تأكيد والتركيز ضايع/على عنوان: أول إجراء بالنافذة أو الشاشة.
       على زر/رابط التأكيد طبيعي من المتصفح وما نلمسه. */
    if (keyOf(e) === "Enter" || e.key === " ") {
      var cur = document.activeElement;
      if (!cur || cur === document.body || /^H[1-6]$/.test(cur.tagName) ||
          (dialogEl() && cur === dialogEl())) {
        var marked2 = document.querySelector("[data-remote-first],[data-nav-first]");
        var target = firstIn(dialogEl() || document) ||
          (marked2 && !neverAuto(marked2) ? marked2 : null);
        if (target) { e.preventDefault(); focusTo(target); }
      }
    }
  });
})();

/* شكل الموقع منفصل عن تنقّل الريموت فوق: الافتراضي هوية «ألعاب» الجديدة
   (css/alaab-theme.css يُحمَّل أخيرًا في كل صفحة). «سدو» خيار اختياري فقط:
   لا يُحقن ولا يُفعَّل إلا بإعداد صريح majlis_theme=sadu (لا واجهة له حاليًا). */
(function () {
  "use strict";
  var root = document.documentElement;
  var sadu = false;
  try { sadu = localStorage.getItem("majlis_theme") === "sadu"; } catch (e) {}
  if (sadu) {
    root.setAttribute("data-theme", "sadu");
    /* زخرفة منطقة لكل لعبة مع السدو فقط: نجد للرئيسية، عسير لفك الحروف، حجاز لخمّن، الأحساء لرتّبها، حائل لمن أنا؟، العلا لبرا السالفة */
    var PAT = { "index.html": "ula", "": "ula", "huruf.html": "asir", "khammen.html": "hijaz", "rattebha.html": "ahsa", "min-akoon.html": "hail", "bara.html": "ula", "seenjeem.html": "tihama", "hurouf.html": "najran", "hurouf-lab.html": "najran", "wsh.html": "jazan", "suwar.html": "ahsa", "codenames.html": "jouf", "jawlat.html": "jazan", "mafia.html": "ula" };
    var pg = location.pathname.split("/").pop();
    if (PAT[pg]) root.setAttribute("data-pat", PAT[pg]);
    if (!document.getElementById("majlis-theme-css") && !document.querySelector('link[href$="majlis-sadu.css"]')) {
      var l = document.createElement("link"); l.id = "majlis-theme-css"; l.rel = "stylesheet"; l.href = "css/majlis-sadu.css"; (document.head || root).appendChild(l);
    }
  } else {
    root.setAttribute("data-theme", "alaab");
    root.removeAttribute("data-pat");
  }
  /* الوضع الداكن (🌙): يتفعّل من زر في الرئيسية وينطبق على كل الألعاب (majlis_dark = 1) */
  var DK = "majlis_dark";
  function isDark() { try { return localStorage.getItem(DK) === "1"; } catch (e) { return false; } }
  /* v208 أداء: أنماط الداكن (28KB) لا تُحمَّل في الوضع الفاتح أصلًا؛ تُحقن عند
     الحاجة فقط (بدء داكن/تبديل/تغيّر من تبويب آخر). كل قواعدها مقيدة
     بـ[data-mode="dark"] فوصولها المتأخر لا يغيّر الفاتح. */
  function ensureDarkCss() {
    if (document.querySelector('link[href$="majlis-dark.css"]')) return;
    var d = document.createElement("link"); d.rel = "stylesheet"; d.href = "css/majlis-dark.css"; (document.head || root).appendChild(d);
  }
  function apply() { if (isDark()) { ensureDarkCss(); root.setAttribute("data-mode", "dark"); } else root.removeAttribute("data-mode"); }
  apply();
  window.addEventListener("storage", function (e) { if (e.key === DK) apply(); });
  window.MAJLIS_DARK = { on: isDark, toggle: function () { try { localStorage.setItem(DK, isDark() ? "0" : "1"); } catch (e) {} apply(); return isDark(); } };
  /* تصغير/تكبير الشاشة (A− / A+ في الرئيسية): نسبة وحدة لكل الموقع تنحفظ (majlis_zoom). داخل إطار اللعبة ما نطبّقها مرة ثانية لأن الرئيسية مطبّقتها */
  var ZK = "majlis_zoom", ZMIN = 0.7, ZMAX = 1.3, ZSTEP = 0.1;
  function getZ() { try { var v = parseFloat(localStorage.getItem(ZK)); return v >= ZMIN - 0.001 && v <= ZMAX + 0.001 ? Math.round(v * 10) / 10 : 1; } catch (e) { return 1; } }
  function applyZ() { var framed = false; try { framed = window.top !== window; } catch (e) { framed = true; } var z = getZ(); root.style.zoom = framed || z === 1 ? "" : String(z); root.classList.toggle("majlis-zoomed", !framed && z > 1); if (framed || z === 1) root.style.removeProperty("--mz"); else root.style.setProperty("--mz", String(z)); /* (1.59) vw/vh ما تتقلّص مع zoom الصفحة (٩٢vh×١٫٣ = ١٢٠٪ من الشاشة): الحوارات تقسم عليه calc(92vh / var(--mz, 1)) */ }
  /* عند التكبير قد يزيد المحتوى عن الشاشة في بعض الألعاب: نسمح بتمرير الصفحة بدل ما ينقص منها شي */
  (function () { var st = document.createElement("style"); st.id = "majlis-zoom-css"; st.textContent = "html.majlis-zoomed body { overflow-y: auto !important; }"; (document.head || root).appendChild(st); })();
  applyZ();
  window.addEventListener("storage", function (e) { if (e.key === ZK) applyZ(); });
  window.MAJLIS_ZOOM = { min: ZMIN, max: ZMAX, get: getZ, set: function (z) { z = Math.max(ZMIN, Math.min(ZMAX, Math.round(z * 10) / 10)); try { localStorage.setItem(ZK, String(z)); } catch (e) {} applyZ(); return z; }, step: function (d) { return this.set(getZ() + d * ZSTEP); } };
})();

/* 25: حالة انقطاع/عودة موحدة لكل الصفحات (كانت الغرف فقط تُظهرها وبعضها
   صامتًا في الردهة؛ قياس 25-offline: لا شريط في 12/12 صفحة عينة).
   حارس مفرد يمنع الازدواج عند اجتماع majlis-nav وalaab-remote. */
(function () {
  "use strict";
  if (window.__alaabNetBanner) return; window.__alaabNetBanner = true;
  var el = null, hideT = 0;
  function show(ok) {
    if (!document.body) return;
    if (!el) {
      el = document.createElement("div");
      el.id = "alaab-net-banner"; el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.className = "alaab-net-banner" + (ok ? " ok" : "");
    el.textContent = ok ? "رجع الاتصال ✓"
      : "انقطع الاتصال — اللعب على هذا الجهاز يكمل، والغرف تعيد الاتصال أول ما يرجع النت";
    el.hidden = false;
    clearTimeout(hideT);
    hideT = setTimeout(function () { if (el) el.hidden = true; }, ok ? 3500 : 8000); /* لا يحجب أسفل الشاشة طوال جلسة محلية بلا نت */
  }
  window.addEventListener("offline", function () { show(false); });
  window.addEventListener("online", function () { show(true); });
  /* لا شريط عند الفتح بلا نت: اللعب المحلي مقصود بلا اتصال والغرف تعرض
     حالتها بنفسها؛ الشريط لانقطاع يحدث أثناء الجلسة فقط. */
})();

/* 2.10 (بند ١٠): منطقة حالة aria-live لشاشات دخول ١٢ لعبة كانت بلا أي
   منطقة حية (mak/kh/hf/hu/sw/sj/cn/wsh/br/jw/maf/rt) — قارئ الشاشة لا
   يسمع تغيّر المرحلة. نفس عقد alaab-remote: منطقة صغيرة مخفية بصريًا
   تعلن عنوان الشاشة عند تغيّره فقط (لا نصوص سرية: العنوان ظاهر أصلًا،
   وبطاقة سر المافيا aria-live=off تبقى كما هي). صفحات alaab-remote
   (Couples/مكرك/ng) عندها منطقتها وإعلانها فلا ازدواج، والرئيسية
   عندها مناطقها. */
(function () {
  "use strict";
  function init() {
    if (window.ALAAB_REMOTE || !document.body || document.body.hasAttribute("data-hub")) return;
    if (document.querySelector("[data-alaab-status]")) return;
    var el = document.createElement("div");
    el.className = "alaab-sr-status"; el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite"); el.setAttribute("data-alaab-status", "");
    document.body.appendChild(el);
    var last = "", timer = null;
    function announce() {
      var h = document.querySelector("h1, h2");
      var text = h && h.getClientRects().length ? h.textContent.trim().replace(/\s+/g, " ").slice(0, 160) : "";
      if (text && text !== last) { last = text; el.textContent = text; }
    }
    announce();
    if (window.MutationObserver)
      new MutationObserver(function () {
        clearTimeout(timer); timer = setTimeout(announce, 120);
      }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
