/* (1.43) الشاشة الكاملة بالآيفون: سفاري الآيفون ما يسمح بالشاشة الكاملة لصفحة (بس للفيديو) — حتى iOS 26.
 * بدل زر ما يسوي شي: نافذة تشرح «إضافة إلى الشاشة الرئيسية» (من iOS 26 أي موقع ينضاف ينفتح كتطبيق بدون شريط سفاري).
 * وإذا الموقع مفتوح من الشاشة الرئيسية (standalone) نقول إنه بأكبر شاشة ممكنة.
 * window.MAJLIS_FSHINT = { supported(), standalone(), iphone(), show() } — يستعمله index.html وjs/majlis.js */
(function () {
  "use strict";
  if (window.MAJLIS_FSHINT) return;
  var d = document, el = d.documentElement, ua = navigator.userAgent || "";
  function mm(q) { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } }
  function standalone() { return !!(navigator.standalone || mm("(display-mode: standalone)") /* لا «fullscreen»: يطابق لو المتصفح نفسه بملء الشاشة (ماك/F11) وكان يخفي الزر */); }
  function supported() { var f = el.requestFullscreen || el.webkitRequestFullscreen; return !!f && (d.fullscreenEnabled === true || d.webkitFullscreenEnabled === true); }
  function iphone() { return /iPhone|iPod/.test(ua); }
  var box = null, last = null;
  function close() { if (!box) return; box.remove(); box = null; d.removeEventListener("keydown", key, true); try { if (last && last.focus) last.focus(); } catch (e) {} }
  function key(e) { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); close(); } }
  function show() {
    if (box) return;
    last = d.activeElement;
    var app = standalone(), ios = iphone() || /iPad/.test(ua);
    var body = app
      ? '<p style="margin:0 0 .6em">✅ أنتم فاتحين «ألعاب» من الشاشة الرئيسية — هذي أكبر شاشة يسمح فيها ' + (ios ? "الآيفون" : "جهازكم") + ".</p>"
      : (ios ? '<p style="margin:0 0 .5em">سفاري الآيفون ما يسمح بالشاشة الكاملة للصفحات. البديل: افتحوا «ألعاب» كتطبيق بدون شريط سفاري:</p>' +
          '<ol style="margin:0 0 .7em;padding-inline-start:1.3em;line-height:1.9"><li>اضغطوا زر المشاركة <b>⬆️</b> بسفاري</li><li>اختاروا <b>«إضافة إلى الشاشة الرئيسية»</b> (وخلّوا «فتح كتطبيق ويب» شغّال)</li><li>افتحوا <b>«ألعاب»</b> من أيقونته على الشاشة</li></ol>'
        : '<p style="margin:0 0 .6em">متصفحكم ما يدعم الشاشة الكاملة. جرّبوا كروم أو سفاري على الكمبيوتر، أو أضيفوا الموقع للشاشة الرئيسية بالجوال.</p>');
    box = d.createElement("aside");
    box.id = "mj-fshint"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "الشاشة الكاملة");
    box.setAttribute("style", "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,12,6,.6);direction:rtl;font-family:Thmanyah Sans,system-ui,sans-serif");
    box.innerHTML = '<section style="background:#fbf3e2;color:#2a1d14;border:3px solid #2a1d14;border-radius:18px;box-shadow:6px 6px 0 #2a1d14;max-width:440px;width:100%;padding:18px 20px;font-size:17px;font-weight:700;text-align:right">' +
      '<h2 style="margin:0 0 .5em;font-size:1.3em;font-family:Thmanyah Serif Display,Thmanyah Sans,sans-serif;font-weight:400">' + (app ? "📱 أنتم بالشاشة الكاملة" : "📱 الشاشة الكاملة بالآيفون") + "</h2>" + body +
      '<button type="button" data-mjfs="ok" style="display:block;width:100%;min-height:48px;border:3px solid #2a1d14;border-radius:14px;background:#2f5d46;color:#fff;font:inherit;font-size:1.1em;font-weight:900;cursor:pointer">تم 👍</button></section>';
    box.addEventListener("click", function (e) { if (e.target === box || (e.target.closest && e.target.closest("[data-mjfs]"))) close(); });
    (d.body || el).appendChild(box);
    d.addEventListener("keydown", key, true);
    var b = box.querySelector("button"); if (b) b.focus();
  }
  window.MAJLIS_FSHINT = { supported: supported, standalone: standalone, iphone: iphone, show: show, close: close };
})();
