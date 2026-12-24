/* «ألعاب» — وحدة ريموت مستقلة (أسهم مكانية + Enter + Back) لصفحات بلا تنقّل قديم:
   Couples (جهاز/جهازان) ومكرك. لا تعرف شيئًا عن منطق اللعب أو الشبكة:
   تتنقّل بين العناصر التفاعلية الظاهرة حسب مكانها، تحفظ التركيز عند إعادة
   الرسم بـ innerHTML (تحديثات حية)، ولا تكسر الكتابة داخل الحقول.
   Back/Escape: ينقل التركيز لزر الرجوع/الرئيسية (حلقة واضحة) وEnter يؤكّد —
   لا خروج مفاجئ من جلسة بضغطة واحدة. */
(function () {
  "use strict";
  if (window.__alaabRemote) return; window.__alaabRemote = true;
  var DIRS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  var SEL = 'button:not([disabled]), a[href], summary, input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var PRIMARY = ["[data-remote-first]", ".cp-opt", ".mk-opt", ".mk-buzz", ".cp-mode",
    ".cp-btn:not(.ghost)", ".mk-btn:not(.ghost):not(.small)", "#coCreate", "#mkCreate"];
  var hadFocus = false, lastSig = "", lastHead = "", timer = null;
  var lastOutside = null, dlgWasOpen = false; /* v205: تركيز بعد النوافذ */

  function visible(el) {
    if (!el || !el.getClientRects().length || el.closest("[inert],[hidden]")) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false; /* تحت الطية مسموح: التركيز يمرّر لها */
    var cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && cs.pointerEvents !== "none";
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
  function focusEl(el) {
    if (!el) return false;
    if (!/^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) && !el.hasAttribute("tabindex"))
      el.setAttribute("tabindex", "-1");
    el.focus();
    try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
    return document.activeElement === el;
  }
  function primary() {
    for (var i = 0; i < PRIMARY.length; i++) {
      var el = scope().querySelector(PRIMARY[i]);
      if (el && visible(el) && !el.disabled) return el;
    }
    var list = candidates();
    return list.filter(function (el) { return !el.classList.contains("cp-home") && !el.classList.contains("mk-home"); })[0] || list[0] || null;
  }
  function heading() {
    var h = scope().querySelector("h1, h2");
    return h && visible(h) ? h : null;
  }
  function focusFirst() { return focusEl(primary() || heading()); }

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
  function restore() {
    var cur = document.activeElement;
    /* v205: تركيز داخل نافذة أُغلقت (مخفي) تركيز ضايع فعليًا لا باقٍ */
    if (cur && cur !== document.body && document.contains(cur) && visible(cur)) {
      /* كنا على عنوان المرحلة لأن الإجراء كان معطّلًا (زر «جاهز»): انتقل له عند تفعيله */
      if (/^H[1-6]$/.test(cur.tagName) && primary()) focusEl(primary());
      announce(); return;
    }
    if (!hadFocus) return;
    /* v205: نافذة أُغلقت وضاع التركيز: ارجع للي فتحها قبل أي تخمين آخر */
    var sc = scope();
    if (sc === document && lastOutside && document.contains(lastOutside) &&
        visible(lastOutside) && !lastOutside.disabled && focusEl(lastOutside)) {
      announce(); return;
    }
    var match = null;
    if (lastSig) {
      match = candidates().filter(function (el) { return sigOf(el) === lastSig; })[0] || null;
      if (!match && lastSig.split("|")[0]) {
        var byId = document.getElementById(lastSig.split("|")[0]);
        if (byId && visible(byId) && !byId.disabled) match = byId;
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
    if (e.key === "Escape" || e.key === "BrowserBack" || e.key === "GoBack" || e.key === "XF86Back")
      dlgWasOpen = scope() !== document;
  }, true);
  window.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    var typing = t && ((/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) &&
      !/^(checkbox|radio|button|submit)$/.test(t.type || "")) || t.isContentEditable);

    if (e.key === "Escape" || e.key === "BrowserBack" || e.key === "GoBack" || e.key === "XF86Back") {
      /* majlis-nav قد يشاركنا الصفحة: معالجة وحدة للضغطة الوحدة */
      if (window.__alaabBackAt && Date.now() - window.__alaabBackAt < 80) return;
      /* v205: نافذة مفتوحة: رجوع يغلقها بزرها (كان ينقل التركيز لزر الرئيسية
         وراها)، وبعد الإغلاق يرجع التركيز للي فتحها. */
      var sc = scope();
      if (sc !== document) {
        e.preventDefault(); window.__alaabBackAt = Date.now();
        var cb = sc.querySelector("[data-mode-close],[data-close],[data-remote-close]") ||
          [].slice.call(sc.querySelectorAll("button, a[href]")).filter(visible).filter(function (el) {
            return /^(رجوع|إغلاق|تخطي|✕|×|🎮 ألعاب)/.test((el.textContent || "").trim()) ||
              el.classList.contains("f-home");
          })[0];
        if (cb) cb.click();
        else if (sc.tagName === "DIALOG" && sc.close) sc.close();
        else sc.hidden = true;
        setTimeout(restore, 60);
        return;
      }
      if (dlgWasOpen) return; /* الصفحة أغلقت نافذتها بنفس الضغطة */
      if (typing) { e.preventDefault(); focusEl(primary() || heading()); return; }
      var back = document.querySelector("[data-remote-back], .cp-home, .mk-home");
      if (back && visible(back) && document.activeElement !== back) { e.preventDefault(); focusEl(back); }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      /* الأزرار والروابط تُفعَّل أصلًا؛ العنوان/الفراغ ينقل لأول إجراء */
      var cur0 = document.activeElement;
      if (!typing && (!cur0 || cur0 === document.body || /^H[1-6]$/.test(cur0.tagName))) {
        e.preventDefault(); focusFirst();
      }
      return;
    }
    var dir = DIRS[e.key];
    if (!dir || e.shiftKey) return;
    /* الكتابة: ◀▶ للمؤشر، و▲▼ تخرج من حقل سطر واحد لأقرب عنصر (لا Tab بالريموت).
       textarea والأرقام/القوائم تبقى أسهمها لها. */
    var leave = typing && dir[1] && t.tagName === "INPUT" && !t.hasAttribute("list") &&
      !/^(number|range|date|time|datetime-local|month|week)$/.test(t.type || "");
    if (typing && !leave) return;
    var list = candidates();
    if (!list.length) return;
    var cur = document.activeElement;
    /* v205: أزرار الزوايا الثابتة (.fs) لا تخطف الأسهم من المحتوى؛
       تُقصد فقط من الشريط العلوي أو من زر ثابت آخر (نفس قاعدة majlis-nav) */
    var topZone = cur && cur !== document.body && (cur.classList.contains("fs") ||
      cur.closest(".cat-bar,.home-head,.mj-topnav,header"));
    if (!topZone) list = list.filter(function (el) { return !el.classList.contains("fs"); });
    if (!cur || cur === document.body || (list.indexOf(cur) < 0 && !/^H[1-6]$/.test(cur.tagName) && !leave)) {
      e.preventDefault(); focusFirst(); return;
    }
    var c = center(cur), best = null, bestScore = Infinity;
    var leaveRow = Infinity; if (leave) list.forEach(function (el, idx) { if (el !== cur) { var m = (center(el).y - c.y) * dir[1]; if (m > 4 && m < leaveRow) leaveRow = m; } });
    list.forEach(function (el) {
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
    if (best) { e.preventDefault(); focusEl(best); }
  });

  window.ALAAB_REMOTE = { focusFirst: focusFirst, announce: announce };

  /* تركيز أولي واضح (حلقة الثيم) + إعلان المرحلة */
  function init() { statusEl(); hadFocus = true; focusFirst(); announce(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
