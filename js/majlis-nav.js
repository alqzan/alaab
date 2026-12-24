/* «ألعاب» — التنقل بأسهم الريموت/الكيبورد بين الأزرار حسب مكانها على الشاشة.
   ما يتدخل لو اللعبة نفسها تعاملت مع السهم (preventDefault) أو لو الكتابة داخل حقل. */
(function () {
  if (window.__majlisNav) return; window.__majlisNav = true;
  var DIRS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  /* الحقول ضمن التنقّل (كانت الأسهم لا تصلها أبدًا): الكتابة محفوظة بقاعدة typing تحت */
  var SEL = 'button:not([disabled]), a[href], summary, [tabindex]:not([tabindex="-1"]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
  function visible(el) {
    if (!el.getClientRects().length || el.closest("[inert],[hidden]")) return false;
    var r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
    /* تحت الطية مسموح (كان مستبعدًا فلا يصله الريموت): التركيز يمرّر للعنصر */
    var cs = getComputedStyle(el); return cs.visibility !== "hidden" && cs.pointerEvents !== "none";
  }
  // نافذة مفتوحة (<dialog> أو role="dialog"/aria-modal — كل نوافذ الألعاب والرئيسية): الأسهم تبقى داخلها
  // (كانت تطلع لأزرار اللعبة اللي وراها: بسجل التلميحات بالكلمات المشفّرة ▼ ثم OK كان يختار كلمة مخفية ورا النافذة)
  function scope() {
    var d = [].slice.call(document.querySelectorAll('dialog[open], [aria-modal="true"], [role="dialog"]')).filter(function (el) { return el.getClientRects().length && !el.closest("[hidden]"); }).pop();
    return d || document;
  }
  function center(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r }; }
  window.addEventListener("keydown", function (e) {
    var dir = DIRS[e.key];
    if (!dir || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var t = e.target;
    var typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|radio|button|submit)$/.test(t.type || "")) || (t && t.isContentEditable);
    // خانة كتابة بسطر واحد: ▲▼ تطلّع منها لأقرب زر (الريموت ما فيه Tab — كان اللاعب يعلق بخانة «التخمين» بخمّن وما يوصل «قلتها بصوت»).
    // ◀▶ تبقى لتحريك المؤشر، وخانات الأرقام/التاريخ والخانات اللي فيها اقتراحات (list) تبقى أسهمها لها.
    var leave = typing && dir[1] && t.tagName === "INPUT" && !t.hasAttribute("list") && !/^(number|range|date|time|datetime-local|month|week)$/.test(t.type || "");
    if (typing && !leave) return;
    var list = [].slice.call(scope().querySelectorAll(SEL)).filter(visible);
    if (!list.length) return;
    var cur = document.activeElement;
    /* v205: أزرار الزوايا الثابتة (.fs شاشة كاملة/رئيسية/إعدادات) كانت تخطف
       ▲ من بطاقات TV فيختفي التركيز خلف الشريط اللاصق؛ لا تُقصد بالأسهم إلا
       من الشريط العلوي نفسه (رأس/شريط تصنيف/شريط لعبة) أو من زر ثابت آخر. */
    var topZone = cur && cur !== document.body && (cur.classList.contains("fs") ||
      cur.closest(".cat-bar,.home-head,.mj-topnav,header"));
    if (!topZone) list = list.filter(function (el) { return !el.classList.contains("fs"); });
    // التركيز ضايع (الشاشة انرسمت من جديد): نرجع لآخر زر كان عليه بدل أول زر بالشاشة (غالباً «→ رجوع»)
    // وأول ضغطة بدون تركيز: العنصر المعلّم data-nav-first (الرئيسية: أول لعبة بدل «شاشة كاملة» بالزاوية)
    if (!cur || cur === document.body || (list.indexOf(cur) < 0 && !leave)) { e.preventDefault(); if (!(window.MAJLIS_REFOCUS && MAJLIS_REFOCUS())) (list.filter(function (el) { return el.hasAttribute("data-nav-first"); })[0] || list[0]).focus(); document.activeElement.scrollIntoView({ block: "nearest", inline: "nearest" }); return; }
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
    // داخل لشريط تبويبات من برا (▲ من الإعدادات): نوقف على التبويب المفتوح، مو أقرب زر له — السهم يفتح التبويب اللي يوقف عليه
    if (best && best.getAttribute("role") === "tab") { var tl = best.closest('[role="tablist"]'), on = tl && !tl.contains(cur) && tl.querySelector('[role="tab"][aria-selected="true"]'); if (on && visible(on)) best = on; }
    if (best) { e.preventDefault(); best.focus(); best.scrollIntoView({ block: "nearest", inline: "nearest" }); }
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
  function firstIn(root) {
    var list = [].slice.call(root.querySelectorAll(SEL)).filter(visible);
    return list.filter(function (el) { return el.hasAttribute("data-nav-first") || el.hasAttribute("autofocus"); })[0] ||
      list.filter(function (el) { return !el.classList.contains("fs"); })[0] || list[0] || null;
  }
  function restoreFocus() {
    var cur = document.activeElement;
    if (cur && cur !== document.body && document.contains(cur) && !cur.closest("[hidden]")) return;
    if (focusTo(lastOutside)) return;
    focusTo(document.querySelector("[data-nav-first]") || firstIn(document));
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
    /* نافذة فتحت والتركيز براها ضايع: أول إجراء فيها (بس بعد استخدام ريموت/كيبورد،
       حتى ما نسرق تركيز لمس/كتابة). إن الصفحة ركّزت بنفسها ما نلمس شي. */
    if (opened.length && kbUsed) {
      var d = opened[opened.length - 1], cur = document.activeElement;
      if (!cur || cur === document.body || !d.contains(cur)) focusTo(firstIn(d));
    }
    if (closed.length) setTimeout(restoreFocus, 30);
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
    var b = d.querySelector("[data-mode-close],[data-close],[data-remote-close]");
    if (b && visible(b)) return b;
    var list = [].slice.call(d.querySelectorAll("button, a[href]")).filter(visible);
    return list.filter(function (el) {
      return /^(رجوع|إغلاق|تخطي|✕|×|🎮 ألعاب)/.test((el.textContent || "").trim()) ||
        el.classList.contains("f-home");
    })[0] || null;
  }
  window.addEventListener("keydown", function (e) {
    kbUsed = true;
    if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.key === "XF86Back")
      dlgWasOpen = !!dialogEl();
  }, true);
  window.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var back = e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.key === "XF86Back";
    if (back) {
      /* alaab-remote قد يشاركنا الصفحة: معالجة وحدة للضغطة الوحدة */
      if (window.__alaabBackAt && Date.now() - window.__alaabBackAt < 80) return;
      var d = dialogEl();
      if (d) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        var b = closeBtnIn(d);
        if (b) b.click();
        else if (d.tagName === "DIALOG" && d.close) d.close();
        else d.hidden = true;
        setTimeout(restoreFocus, 60);
        return;
      }
      if (dlgWasOpen) return; /* الصفحة أغلقت نافذتها بنفس الضغطة: تركيزها هي يكفي */
      /* الطبقة اللي عليها التركيز أولًا: لوحة مفتوحة (منظّم) قبل قائمة مفتوحة وراها */
      var tog = document.querySelector('[aria-expanded="true"][aria-controls]');
      var panel = tog && document.getElementById(tog.getAttribute("aria-controls"));
      if (tog && panel && !panel.hidden &&
          (panel.contains(document.activeElement) || document.activeElement === tog)) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        tog.click(); focusTo(tog); return;
      }
      var det = document.querySelector("details[open]");
      if (det) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        det.open = false; focusTo(det.querySelector("summary")); return;
      }
      /* لا نافذة: رجوع ينقل التركيز لزر الرجوع/أول بطاقة (تأكيد بعده يفعّله) */
      var home = document.querySelector("[data-remote-back], .mj-topnav a[href], .cp-home, .mk-home, [data-nav-first]");
      if (home && visible(home) && document.activeElement !== home) {
        e.preventDefault(); window.__alaabBackAt = Date.now(); focusTo(home);
      }
      return;
    }
    /* تأكيد والتركيز ضايع/على عنوان: أول إجراء بالنافذة أو الشاشة.
       على زر/رابط التأكيد طبيعي من المتصفح وما نلمسه. */
    if (e.key === "Enter" || e.key === " ") {
      var cur = document.activeElement;
      if (!cur || cur === document.body || /^H[1-6]$/.test(cur.tagName)) {
        var target = firstIn(dialogEl() || document) ||
          document.querySelector("[data-nav-first]");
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
  function apply() { if (isDark()) root.setAttribute("data-mode", "dark"); else root.removeAttribute("data-mode"); }
  if (!document.querySelector('link[href$="majlis-dark.css"]')) { var d = document.createElement("link"); d.rel = "stylesheet"; d.href = "css/majlis-dark.css"; (document.head || root).appendChild(d); }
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
