/* «ألعاب» 2.10 — أساس مشترك لألعاب التنوع الأربع فقط (غرفة الأسرار،
   تعليمات متضاربة، ذاكرة المجلس، المخرج): شاشة بداية موحدة الشكل، عدّاد
   بموعد نهائي لا يتصفّر بإعادة الرسم، ونهاية بإعادة لعب. يعتمد NG من
   ng-common.js (أسماء، شرائح، تمرير جهاز، صوت، ترتيب، تسجيل شيخ الجلسة). */
(function () {
  "use strict";
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر"];

  /* شاشة البداية: عنوان + وصف + أسماء + شرائح إعدادات + ابدأ/كيف نلعب.
     opts: {icon,titleHTML,sub,min,max,names,fieldsHTML,foot} */
  function homeHTML(o) {
    return '<div class="ng-wrap"><section class="ng-screen ng-home">' +
      '<div class="ng-hero-ic" aria-hidden="true">' + o.icon + "</div>" +
      '<h1 class="ng-title">' + o.titleHTML + "</h1>" +
      '<p class="ng-sub">' + o.sub + "</p>" + (o.resumeHTML || "") +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اللاعبون (' +
      NG.arNum(o.min) + "–" + NG.arNum(o.max) + ")</span>" +
      NG.namesHTML(o.names, o.min, o.max) + "</div>" +
      (o.fieldsHTML || "") +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row"><button type="button" class="ng-btn big" data-a="start" data-remote-first data-nav-first>▶ ابدأوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      (o.foot ? '<p class="ng-hint">' + o.foot + "</p>" : "") +
      "</section></div>";
  }
  function howHTML(rules) {
    return '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      rules.map(function (r) { return "<li>" + r + "</li>"; }).join("") +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first data-remote-safe data-nav-first>فهمت — يلا</button>' +
      "</div></section></div>";
  }
  /* نهاية: عنوان حكم + محتوى + إعادة/رئيسية */
  function endHTML(verdict, bodyHTML, againLabel) {
    return '<div class="ng-wrap"><section class="ng-screen">' +
      '<p class="ng-verdict">' + verdict + "</p>" + (bodyHTML || "") +
      '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first data-nav-first>' +
      NG.esc(againLabel || "🔁 جولة جديدة") + "</button>" +
      '<button type="button" class="ng-btn ghost" data-a="home">🏠 الرئيسية</button></div>' +
      "</section></div>";
  }
  /* عدّاد بموعد نهائي (deadline) يعرض في #timer ولا يعيد الوقت عند إعادة
     الرسم؛ onEnd مرة واحدة. يرجّع دالة إيقاف. */
  function countdown(deadlineAt, onEnd) {
    var fired = false;
    function tick() {
      var left = Math.max(0, Math.ceil((deadlineAt - Date.now()) / 1000));
      var el = document.getElementById("timer");
      if (el) { el.textContent = "⏱️ " + NG.arNum(left); el.classList.toggle("low", left <= 10); }
      if (left <= 5 && left > 0 && tick._s !== left) { tick._s = left; NG.SFX.tick(); }
      if (left <= 0 && !fired) { fired = true; clearInterval(iv); if (onEnd) onEnd(); }
    }
    var iv = setInterval(tick, 200);
    tick();
    return function () { clearInterval(iv); };
  }
  function timerHTML() {
    return '<span class="ng-timer" id="timer" role="timer" aria-label="الوقت المتبقي">⏱️</span>';
  }
  /* معالج نقر موحد: يقرأ data-a/data-v ويحمي من النقر المزدوج على أزرار
     التقدم (نفس درع ng-common). handler(a, v, el, ev) */
  function bind(app, advanceActions, handler) {
    var guard = NG.transitionGuard(app);
    var lastKey = "", lastAt = 0;
    app.addEventListener("click", function (e) {
      var el = e.target.closest ? e.target.closest("[data-a]") : null;
      if (!el || el.disabled) return;
      var a = el.getAttribute("data-a"), v = el.getAttribute("data-v");
      /* نقرة مزدوجة على نفس الزر خلال ٤٠٠ms (لمس+اصطناعية) لا تكرر الأثر:
         تلميح يُخصم مرتين أو بلاطة تُدفع مرتين. الشرائح والأسماء مستثناة. */
      var key = a + "|" + v, now = Date.now();
      if (a !== "chip" && a !== "name-add" && a !== "name-del" &&
          key === lastKey && now - lastAt < 400) return;
      lastKey = key; lastAt = now;
      if (advanceActions.indexOf(a) >= 0 && !guard.tryAdvance(e)) return;
      handler(a, v, el, e);
      if (advanceActions.indexOf(a) >= 0) guard.shield();
    });
    return guard;
  }
  /* قراءة الأسماء من الشاشة والتحقق؛ يرجّع null ويعرض الخطأ عند الفشل */
  function readValidNames(app, min) {
    var names = NG.readNames(app);
    var err = NG.validateNames(names, min);
    var el = document.getElementById("err");
    if (err) { if (el) el.textContent = err; NG.SFX.bad(); return null; }
    NG.saveNames(names);
    return names;
  }
  window.DV = { DEFAULTS: DEFAULTS, homeHTML: homeHTML, howHTML: howHTML,
    endHTML: endHTML, countdown: countdown, timerHTML: timerHTML,
    bind: bind, readValidNames: readValidNames };
})();
