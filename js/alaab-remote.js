/* «ألعاب» — وحدة ريموت مستقلة (أسهم مكانية + Enter + Back) لصفحات بلا تنقّل قديم:
   Couples (جهاز/جهازان) ومكرك. لا تعرف شيئًا عن منطق اللعب أو الشبكة:
   تتنقّل بين العناصر التفاعلية الظاهرة حسب مكانها، تحفظ التركيز عند إعادة
   الرسم بـ innerHTML (تحديثات حية)، ولا تكسر الكتابة داخل الحقول.
   Back/Escape: ينقل التركيز لزر الرجوع/الرئيسية (حلقة واضحة) وEnter يؤكّد —
   لا خروج مفاجئ من جلسة بضغطة واحدة. */
(function () {
  "use strict";
  if (window.__alaabRemote) return; window.__alaabRemote = true;
  /* وضع التلفزيون لكل الصفحات (نفس كود majlis-nav.js؛ الحارس يمنع الازدواج
     عند اجتماعهما): ?tv=1 يفعّل ويحفظ، ?tv=0 يلغي، وalaab_tv المحفوظة
     تنطبق هنا أيضًا — صفحات Couples بلا majlis-nav فبدونه لا يصلها TV. */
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
  /* مفاتيح ريموتات التلفزيون الحقيقية: webOS رجوع 461، Tizen رجوع 10009،
     Select/OK بدل Enter، أسهم بلا key. Backspace رجوع خارج الكتابة فقط. */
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
  var SEL = 'button:not([disabled]), a[href], summary, input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var PRIMARY = ["[data-remote-first]", "[data-nav-first]", ".cp-opt", ".mk-opt", ".mk-buzz", ".cp-mode",
    ".cp-btn:not(.ghost)", ".mk-btn:not(.ghost):not(.small)", "#coCreate", "#mkCreate"];
  var hadFocus = false, lastSig = "", lastHead = "", timer = null;
  var lastOutside = null, dlgWasOpen = false; /* v205: تركيز بعد النوافذ */

  function visible(el) {
    if (!el || !el.getClientRects().length || el.closest('[inert],[hidden],[aria-hidden="true"]')) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false; /* تحت الطية مسموح: التركيز يمرّر لها */
    var cs = getComputedStyle(el);
    /* الشفاف تمامًا مستبعد: كان التركيز يقف عليه فتختفي الحلقة */
    return cs.visibility !== "hidden" && cs.display !== "none" && cs.pointerEvents !== "none" && cs.opacity !== "0";
  }
  function scope() {
    var d = [].slice.call(document.querySelectorAll('dialog[open], [aria-modal="true"], [role="dialog"]'))
      .filter(function (el) { return el.getClientRects().length && !el.closest("[hidden]"); }).pop();
    return d || document;
  }
  function candidates() {
    return [].slice.call(scope().querySelectorAll(SEL)).filter(visible);
  }
  function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r }; }
  function focusEl(el, keepScroll) {
    if (!el) return false;
    if (!/^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) && !el.hasAttribute("tabindex"))
      el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
    /* 2.10: لا تمرير إن كان العنصر ظاهرًا كاملًا أو ثابتًا — تمرير الدخول
       التلقائي كان يدفع شاشة الإعداد تحت الشريط/الصوت الثابتين */
    try {
      var r = el.getBoundingClientRect(), fixed = false, n = el;
      while (n && n !== document.body) { if (getComputedStyle(n).position === "fixed") { fixed = true; break; } n = n.parentElement; }
      if (!keepScroll && !fixed && (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth))
        el.scrollIntoView({ block: "nearest", inline: "nearest" });
    } catch (e) {}
    return document.activeElement === el;
  }
  /* أزرار لا يقع عليها التركيز التلقائي أبدًا (ابتدائي/استعادة/Enter على
     العنوان): تخطي/إنهاء/مغادرة/رفض/حذف/رجوع للرئيسية وأدوات الجولة
     والمرافق العائمة (صوت/ملء شاشة). تُقصد بالأسهم فقط، وEnter عليها
     بعدها فعل مقصود. الكشف برموز id/data-act مفصولة (camelCase) حتى
     لا يلتبس coSend بـ end. */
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
        el.classList.contains("fs") || el.closest(".cp-tools, #alaab-audio-ui")) return true;
    var key = (el.id || "") + " " + (el.getAttribute("data-act") || "") + " " +
      (el.getAttribute("data-a") || ""); /* v208: ألعاب ng تسمّي أفعالها data-a (skip/end/home) */
    var tokens = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/);
    for (var i = 0; i < tokens.length; i++) if (NEVER_TOKENS[tokens[i]]) return true;
    if (/(^| )(new room|skip round)( |$)/.test(tokens.join(" "))) return true; /* new-room/newRoom لا يطابقان newroom وحدهما */
    var href = el.getAttribute("href") || "";
    if (/(^|\/)index\.html/.test(href) || el.classList.contains("mj-back") ||
        el.classList.contains("f-home")) return true; /* رابط الرئيسية لا تركيز تلقائي */
    var label = (el.getAttribute("aria-label") || "") + " " + (el.textContent || "");
    return /إنهاء|تخطي|تخطّي|مغادرة|انسحاب|الخروج|حذف|مسح|طرد|الصفحة الأولى|الرئيسية|لعبة جديدة|غرفة جديدة/.test(label);
  }
  function primary() {
    var pending = false;
    for (var i = 0; i < PRIMARY.length; i++) {
      var els = scope().querySelectorAll(PRIMARY[i]);
      for (var j = 0; j < els.length; j++) {
        if (!visible(els[j]) || neverAuto(els[j])) continue; /* علامة first لا تبيح مدمّرًا */
        if (!els[j].disabled) return els[j];
        pending = true; /* إجراء أساسي معطّل مؤقتًا (زر «جاهز» 650ms) */
      }
    }
    /* لا نسقط لأزرار الأدوات (تخطي/إنهاء) لمجرد تعطيل الأساسي لحظيًا:
       التركيز يبقى على العنوان، وrestore ينقله للأساسي عند تفعيله.
       كان Enter الريموت يتخطى جولة Couples بدل تأكيد التمرير (P1).
       (خيارات معطّلة بعد الكشف لا تحجب زر «التالي» المفعّل: بحثنا الكل.) */
    if (pending) return null;
    /* احتياطي: أول مرشّح آمن فقط — إن لم يوجد (منتظر شريكه online: تخطي/
       مغادرة فقط) فلا تركيز تلقائي، والعنوان هو محطة الانتظار. */
    return candidates().filter(function (el) { return !neverAuto(el); })[0] || null;
  }
  function heading() {
    var h = scope().querySelector("h1, h2");
    return h && visible(h) ? h : null;
  }
  function focusFirst(keepScroll) { return focusEl(primary() || heading(), keepScroll); }

  /* منطقة حالة صغيرة لقارئ الشاشة بدل aria-live على main كله */
  function statusEl() {
    var el = document.querySelector("[data-alaab-status]");
    if (!el) {
      el = document.createElement("div");
      el.className = "alaab-sr-status"; el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite"); el.setAttribute("data-alaab-status", "");
      document.body.appendChild(el);
    }
    return el;
  }
  function announce() {
    var parts = [];
    var h = heading(); if (h) parts.push(h.textContent.trim());
    var v = document.querySelector(".cp-verdict, .mk-msg");
    if (v && visible(v)) parts.push(v.textContent.trim());
    var text = parts.join(" — ").replace(/\s+/g, " ").slice(0, 220);
    if (text && text !== lastHead) { lastHead = text; statusEl().textContent = text; }
  }

  function sigOf(el) {
    if (!el || el === document.body) return "";
    return [el.id || "", el.getAttribute("data-act") || "", el.getAttribute("data-a") || "",
      el.getAttribute("data-v") || "", el.getAttribute("data-mode") || "",
      (el.textContent || "").trim().slice(0, 60)].join("|");
  }
  document.addEventListener("focusin", function (e) {
    hadFocus = true; lastSig = sigOf(e.target);
    if (e.target && e.target !== document.body &&
        !e.target.closest('dialog[open], [aria-modal="true"], [role="dialog"]'))
      lastOutside = e.target;
  });

  /* إعادة الرسم بـ innerHTML تُفقد التركيز: نعيده لنفس العنصر إن وُجد
     (نفس id/data-act/النص — تحديث حي)، وإلا لأول إجراء أساسي بالمرحلة الجديدة.
     لا نسرق التركيز إن كان باقيًا، ولا نتدخّل قبل أول تركيز/تفاعل بالريموت. */
  function restore(forceFrom) {
    var cur = document.activeElement;
    /* نافذة مفتوحة والتركيز وراها (فُتحت بالنقر): عقد الحوار ينقله داخلها
       لأول إجراء آمن، لا يبقى على زر خلف aria-modal */
    var sc0 = scope();
    if (sc0 !== document && hadFocus && (!cur || cur === document.body || !sc0.contains(cur))) {
      focusEl(primary() || heading()); announce(); return;
    }
    /* v205: تركيز داخل نافذة أُغلقت (مخفي) تركيز ضايع فعليًا لا باقٍ.
       forceFrom (Escape): بقي التركيز على عنصر هرب خلف النافذة — نرجع للفاتح */
    if (cur && cur !== document.body && document.contains(cur) && visible(cur) &&
        cur !== forceFrom) {
      /* كنا على عنوان المرحلة لأن الإجراء كان معطّلًا (زر «جاهز»): انتقل له عند تفعيله */
      if (/^H[1-6]$/.test(cur.tagName) && primary()) focusEl(primary());
      announce(); return;
    }
    if (!hadFocus) return;
    /* v205: نافذة أُغلقت وضاع التركيز: ارجع للي فتحها قبل أي تخمين آخر */
    var sc = scope();
    if (sc === document && lastOutside && document.contains(lastOutside) &&
        visible(lastOutside) && !lastOutside.disabled &&
        (forceFrom || !neverAuto(lastOutside)) && /* عودة قصدية للفاتح ولو اسمه مدمّر، بس بعد Escape/إغلاق لا بعد أي إعادة رسم */
        focusEl(lastOutside)) {
      announce(); return;
    }
    var match = null;
    if (lastSig) {
      /* الاستعادة بعد إعادة رسم لا تعيد التركيز لزر مدمّر كان مقصودًا
         بالأسهم قبلها: مرحلة جديدة قد تبدأ وEnter يفعّله بلا قصد جديد */
      match = candidates().filter(function (el) {
        return sigOf(el) === lastSig && !neverAuto(el);
      })[0] || null;
      if (!match && lastSig.split("|")[0]) {
        var byId = document.getElementById(lastSig.split("|")[0]);
        if (byId && visible(byId) && !byId.disabled && !neverAuto(byId)) match = byId;
      }
    }
    focusEl(match || primary() || heading());
    announce();
  }
  if (window.MutationObserver && document.body) {
    new MutationObserver(function () {
      clearTimeout(timer); timer = setTimeout(restore, 40);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "hidden"] });
  }

  window.addEventListener("keydown", function (e) {
    if (keyOf(e) === "Escape") dlgWasOpen = scope() !== document;
  }, true);
  window.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    var typing = t && ((/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) &&
      !/^(checkbox|radio|button|submit)$/.test(t.type || "")) || t.isContentEditable);

    /* Tab داخل نافذة مفتوحة يدور فيها ولا يهرب لأزرار وراها (aria-modal) */
    if (e.key === "Tab" && scope() !== document) {
      var tl = candidates(); e.preventDefault();
      if (tl.length) {
        var ti = tl.indexOf(document.activeElement);
        focusEl(ti < 0 ? (e.shiftKey ? tl[tl.length - 1] : (primary() || tl[0]))
                       : tl[(ti + (e.shiftKey ? -1 : 1) + tl.length) % tl.length]);
      }
      return;
    }
    if (keyOf(e) === "Escape") {
      /* majlis-nav قد يشاركنا الصفحة: معالجة وحدة للضغطة الوحدة */
      if (window.__alaabBackAt && Date.now() - window.__alaabBackAt < 80) return;
      /* v205: نافذة مفتوحة: رجوع يغلقها بزرها (كان ينقل التركيز لزر الرئيسية
         وراها)، وبعد الإغلاق يرجع التركيز للي فتحها. */
      var sc = scope();
      if (sc !== document) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        var cb = sc.querySelector("[data-mode-close],[data-close],[data-remote-close],[data-a=\"close\"],[data-act=\"close\"]") ||
          [].slice.call(sc.querySelectorAll("button, a[href]")).filter(visible).filter(function (el) {
            return /^(رجوع|إغلاق|تراجع|تمام|إلغاء|لا|تخطي|✕|×|🎮 ألعاب)/.test((el.textContent || "").trim()) ||
              el.classList.contains("f-home");
          })[0];
        var wasFocus = document.activeElement;
        if (cb) cb.click();
        else if (sc.tagName === "DIALOG" && sc.close) sc.close();
        else focusEl(primary()); /* لا إخفاء يتجاوز منطق الصفحة */
        setTimeout(function () { if (scope() === document) restore(wasFocus); }, 60);
        return;
      }
      if (dlgWasOpen) return; /* الصفحة أغلقت نافذتها بنفس الضغطة */
      if (typing) { e.preventDefault(); t.blur(); return; } /* خروج من الكتابة بلا سرقة تركيز */
      /* طبقة عليها التركيز أولًا (نفس عقد majlis-nav): لوحة/قائمة مفتوحة
         تُغلق فقط إن كان التركيز فيها، لا سرقة من بعيد */
      var tog = document.querySelector('[aria-expanded="true"][aria-controls]');
      var panel = tog && document.getElementById(tog.getAttribute("aria-controls"));
      if (tog && panel && !panel.hidden &&
          (panel.contains(document.activeElement) || document.activeElement === tog)) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        tog.click(); focusEl(tog); return;
      }
      var det = document.querySelector("details[open]");
      if (det && det.contains(document.activeElement)) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        det.open = false; focusEl(det.querySelector("summary")); return;
      }
      var back = document.querySelector("[data-remote-back], .cp-home, .mk-home");
      if (back && visible(back) && document.activeElement !== back) { e.preventDefault(); focusEl(back); }
      return;
    }
    if (keyOf(e) === "Enter" || e.key === " ") {
      /* الأزرار والروابط تُفعَّل أصلًا؛ العنوان/الفراغ ينقل لأول إجراء */
      var cur0 = document.activeElement;
      if (!typing && (!cur0 || cur0 === document.body || /^H[1-6]$/.test(cur0.tagName))) {
        e.preventDefault(); focusFirst();
      }
      return;
    }
    var dir = DIRS[keyOf(e)];
    if (!dir || e.shiftKey) return;
    /* الكتابة: ◀▶ للمؤشر، و▲▼ تخرج من حقل سطر واحد لأقرب عنصر (لا Tab بالريموت).
       textarea والأرقام/القوائم تبقى أسهمها لها. */
    var leave = typing && dir[1] && t.tagName === "INPUT" && (!t.hasAttribute("list") || document.documentElement.getAttribute("data-tv") === "1") && /* 25: حقل datalist (أسماء برا) كان يحبس ريموت TV بلا Tab؛ خارج TV تبقى أسهم الاقتراحات */
      !/^(number|range|date|time|datetime-local|month|week)$/.test(t.type || "");
    if (typing && !leave) return;
    var list = candidates();
    if (!list.length) return;
    var cur = document.activeElement;
    /* v205: أزرار الزوايا الثابتة (.fs) لا تخطف الأسهم من المحتوى؛
       تُقصد فقط من الشريط العلوي أو من زر ثابت آخر (نفس قاعدة majlis-nav) */
    var topZone = cur && cur !== document.body && (cur.classList.contains("fs") || cur.closest("#alaab-audio-ui") ||
      cur.closest(".cat-bar,.home-head,.mj-topnav,header"));
    if (!topZone) list = list.filter(function (el) { return !el.classList.contains("fs") && !el.closest("#alaab-audio-ui"); });
    if (!cur || cur === document.body || (list.indexOf(cur) < 0 && !/^H[1-6]$/.test(cur.tagName) && !leave)) {
      e.preventDefault(); focusFirst(); return;
    }
    var c = center(cur), best = null, bestScore = Infinity;
    var leaveRow = Infinity; if (leave) list.forEach(function (el, idx) { if (el !== cur) { var m = (center(el).y - c.y) * dir[1]; if (m > 4 && m < leaveRow) leaveRow = m; } });
    list.forEach(function (el, idx) {
      if (el === cur) return;
      var p = center(el), dx = p.x - c.x, dy = p.y - c.y;
      var main = dir[0] ? dx * dir[0] : dy * dir[1], side = dir[0] ? Math.abs(dy) : Math.abs(dx);
      if (main <= 4) return;
      var score = leave ? (main > leaveRow + 50 ? 1e9 + main : idx) : main + side * 2.2; /* v204: الخروج من خانة كتابة ▼/▲ لأول زر بأقرب سطر (تحقق) لا لزر محاذٍ أبعد (رجوع) */
      if (score < bestScore) { bestScore = score; best = el; }
    });
    if (!best && leave) list.forEach(function (el) {
      if (el === cur) return;
      var p = center(el), dy = Math.abs(p.y - c.y);
      var d = Math.abs(p.x - c.x) + dy + (dy < c.r.height / 2 ? 0 : 1e4);
      if (d < bestScore) { bestScore = d; best = el; }
    });
    /* 2.10: التفاف عند الحافة (نفس عقد majlis-nav): ▼ من آخر زر يلتف
       لأبعد عنصر بالاتجاه المعاكس بدل تعليق الريموت */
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
    if (best) { e.preventDefault(); focusEl(best); }
  });

  window.ALAAB_REMOTE = { focusFirst: focusFirst, announce: announce };

  /* تركيز أولي واضح (حلقة الثيم) + إعلان المرحلة */
  function init() { statusEl(); hadFocus = true;
    /* 2.10: تركيز الدخول بلا تمرير (إلا TV: الحلقة لازم تنشاف) — التمرير
       كان يدفع الإعداد تحت الشريط الثابت/الصوت في mm/dr/gs/ct/cp/mk */
    focusFirst(document.documentElement.getAttribute("data-tv") !== "1"); announce(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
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
