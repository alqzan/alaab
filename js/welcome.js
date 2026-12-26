/* «ألعاب» v206 — أول شاشة شرح مبسّط وثلاثة أسئلة (عدد/جهاز/طريقة لعب) ثم الألعاب.
   لا dialog ولا حبس ريموت: لوحات عادية، الأسهم تنقّل مكاني (majlis-nav)،
   Escape/رجوع = الخطوة السابقة، و«كل الألعاب» ظاهر بكل شاشة.
   يُحمَّل بعد catalog.js وبعد سكربت الجلسة في index حتى تكون كل المعالجات جاهزة.
   القرار الأول (إظهار/إخفاء بلا وميض) بسكربت مبكر في رأس index؛ هنا السلوك فقط.
   مفتاح اختبارات: ?welcome=0 يتخطى، ?welcome=1 يفرض الشرح. */
(function () {
  "use strict";
  var root = document.documentElement;
  var welcome = document.getElementById("welcome");
  if (!welcome) return;
  var KEY = "alaab_welcome";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; } }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  var saved = load();
  var state = {
    people: saved.people || null, device: saved.device || null, mode: saved.mode || null
  };
  var step = 0, changing = false;

  var PEOPLE_TXT = { "1": "شخص واحد", "2": "شخصان", "4": "٣–٤", "6": "٥–٨", "10": "٩ فأكثر / فرق" };
  var DEVICE_TXT = { b: "شاشة وجوالات", s: "شاشة وحدة", p: "جوال واحد يتنقّل", t: "جهازان" };
  var MODE_TXT = { one: "لعبة وحدة الحين", session: "رتّبوا لنا جلسة",
    tournament: "بطولة بنقاط", queue: "نختار ألعاب ورا بعض" };

  var panels = [].slice.call(welcome.querySelectorAll(".w-panel"));
  var summary = document.getElementById("choicesummary");
  var summaryText = document.getElementById("choicetext");

  /* data-nav-first واحد فقط داخل main: بالترحيب على إجراء الخطوة، وبالألعاب
     على أول بطاقة ظاهرة (حتى لو الترشيح أخفى البطاقة الأصلية). */
  function setNavFirst(el) {
    if (!el) return;
    [].forEach.call(document.querySelectorAll("main [data-nav-first]"), function (x) {
      if (x !== el) x.removeAttribute("data-nav-first");
    });
    el.setAttribute("data-nav-first", "");
  }
  function firstVisibleCard() {
    return [].slice.call(document.querySelectorAll(".games a.game"))
      .filter(function (a) { return !a.parentNode.hidden; })[0] || null;
  }
  window.__alaabSyncNavFirst = function () {
    if (root.getAttribute("data-welcome") === "1") return;
    var card = firstVisibleCard();
    if (card) setNavFirst(card);
  };

  function paintOptions() {
    [].forEach.call(welcome.querySelectorAll("[data-w-people]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-w-people") === state.people));
    });
    [].forEach.call(welcome.querySelectorAll("[data-w-device]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-w-device") === state.device));
    });
    [].forEach.call(welcome.querySelectorAll("[data-w-mode]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-w-mode") === state.mode));
    });
    /* بطولة لشخص واحد ما تنفع: معطّلة مع سبب ظاهر، لا مخفية بصمت */
    var tour = welcome.querySelector('[data-w-mode="tournament"]');
    var note = document.getElementById("wmodenote");
    if (tour) {
      var solo = state.people === "1";
      tour.disabled = solo;
      var small = tour.querySelector("small");
      if (small) small.textContent = solo
        ? "تحتاج فريقين على الأقل — ما تناسب شخصًا واحدًا"
        : "عدة ألعاب ورا بعض، نقاط تتراكم، وبطل بالنهاية";
      if (note) {
        note.hidden = !solo;
        note.textContent = solo ? "البطولة تحتاج فريقين على الأقل، فهي مقفلة لشخص واحد — الباقي كله متاح." : "";
      }
    }
  }

  function showStep(n, focus) {
    step = n;
    panels.forEach(function (p) { p.hidden = +p.getAttribute("data-step") !== n; });
    paintOptions();
    var panel = panels[n];
    var target = n === 0 ? document.getElementById("wstart")
      : panel.querySelector('[aria-pressed="true"]:not([disabled])') ||
        panel.querySelector(".w-opt:not([disabled])");
    setNavFirst(target);
    if (focus && target) target.focus();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function arNum(n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); }
  function summaryPaint(suit, suitable) {
    if (!summary || !summaryText) return;
    var cat = window.__alaabCatalog;
    var total = cat ? cat.cards : 29;
    if (state.people && state.device && state.mode) {
      summary.hidden = false;
      var head = "أنتم " + PEOPLE_TXT[state.people] + " · عندكم " + DEVICE_TXT[state.device] +
        " · " + MODE_TXT[state.mode] + ". ";
      if (suit && (suit.people || suit.device)) {
        var hidden = total - suitable;
        summaryText.textContent = head + "المناسبة لكم " + arNum(suitable) + " من " + arNum(total) + " لعبة" +
          (hidden > 0 ? "، و" + arNum(hidden) + " ثانية ما تناسب عددكم أو أجهزتكم — «كل الألعاب» يعرضها كلها." : ".");
      } else {
        summaryText.textContent = head + "تعرضون كل الألعاب (" + arNum(total) + ") الحين.";
      }
    } else if (saved.returning || saved.skipped) {
      summary.hidden = false;
      summaryText.textContent = "أهلًا بعودتكم — كل الألعاب (" + arNum(total) +
        ") قدامكم، أو قولوا لنا عددكم وأجهزتكم ونرشّح المناسبة.";
    } else {
      summary.hidden = true;
    }
  }
  window.__alaabSuitChanged = function (suit, suitable) { summaryPaint(suit, suitable); };

  function applySuitability() {
    var cat = window.__alaabCatalog;
    if (!cat) return;
    if (state.people && state.device) cat.setSuitability(state.people, state.device);
    else cat.clearSuitability();
  }

  function toGames(focusCard) {
    root.setAttribute("data-welcome", "0");
    changing = false;
    window.__alaabSyncNavFirst();
    summaryPaint(window.__alaabCatalog ? window.__alaabCatalog.suitability() : null,
      window.__alaabCatalog ? window.__alaabCatalog.suitableCount() : 29);
    try { window.scrollTo(0, 0); } catch (e) {}
    if (focusCard) {
      var card = firstVisibleCard();
      if (card) card.focus();
    }
  }

  function closeSessionBox() {
    var btn = document.getElementById("sessionbtn");
    var box = document.getElementById("sessionbox");
    if (btn && box && !box.hidden) btn.click();
  }

  function finish(mode) {
    state.mode = mode;
    saved = { done: true, people: state.people, device: state.device, mode: mode, at: Date.now() };
    save(saved);
    paintOptions();
    applySuitability();
    if (window.__alaabCatalog) window.__alaabCatalog.setFilter("all");
    toGames(false);

    if (mode === "session") {
      /* تعبئة منظّم الجلسة بنقر أزراره نفسها حتى تتحدث حالته الداخلية، ثم اقتراح فوري */
      /* العدد الفعلي من مدى الترحيب: نأخذ وسطه للمنظّم (عدّاده يعدّله) */
      if (window.__alaabSession) __alaabSession.setSel({
        people: { "1": 1, "2": 2, "4": 4, "6": 6, "10": 10 }[state.people] || 4,
        device: state.device });
      var box = document.getElementById("sessionbox");
      var openBtn = document.getElementById("sessionbtn");
      if (box && box.hidden && openBtn) openBtn.click();
      var planBtn = document.getElementById("sessionplan");
      if (planBtn) planBtn.click();
      var startBtn = document.getElementById("sessionstart");
      var focusEl = (startBtn && !startBtn.disabled) ? startBtn : planBtn;
      if (focusEl) focusEl.focus();
    } else if (mode === "tournament") {
      closeSessionBox();
      var fam = document.getElementById("fambtn");
      if (fam) fam.click();
    } else if (mode === "queue") {
      closeSessionBox();
      var q = document.getElementById("queuebtn");
      /* زر القائمة تبديل: لا ننقره إلا وهو مطفي حتى ما نطفي قائمة جارية */
      if (q && q.getAttribute("aria-pressed") !== "true") q.click();
      var card = firstVisibleCard();
      if (card) card.focus({ preventScroll: true });
      try { window.scrollTo(0, 0); } catch (e) {}
    } else {
      closeSessionBox();
      var first = firstVisibleCard();
      if (first) first.focus({ preventScroll: true });
      try { window.scrollTo(0, 0); } catch (e) {}
    }
  }

  function skipToAll() {
    if (!saved.done || changing) {
      saved = { done: true, skipped: !(state.people && state.device && state.mode),
        people: state.people, device: state.device, mode: state.mode, at: Date.now() };
      save(saved);
    }
    if (window.__alaabCatalog) {
      window.__alaabCatalog.clearSuitability();
      window.__alaabCatalog.setFilter("all");
    }
    toGames(true);
  }

  function back() {
    /* أثناء تغيير اختيارات عائد: رجوع من أول سؤال يرجع للألعاب، لا لشرح يعرفه */
    if (changing && step <= 1) { toGames(true); return; }
    if (step > 0) { showStep(step - 1, true); return; }
    if (changing) { toGames(true); }
  }

  /* إجراءات الرئيسية الخمسة (v210): رتّبوا جلسة / استكمال من شاشة الترحيب.
     «العبوا الآن» بيد catalog.js (جلسة فورية)، «اختاروا» data-w-all،
     و«انضمّوا برمز» لوحتها بيد catalog.js قرب الكتالوج. */
  function leaveWelcome() {
    if (!saved.done || changing) {
      saved = { done: true, skipped: !(state.people && state.device && state.mode),
        people: state.people, device: state.device, mode: state.mode, at: Date.now() };
      save(saved);
    }
    if (window.__alaabCatalog) {
      window.__alaabCatalog.clearSuitability();
      window.__alaabCatalog.setFilter("all");
    }
    toGames(false);
  }
  document.addEventListener("click", function (e) {
    var act = e.target.closest("[data-home]");
    if (!act) return;
    var kind = act.getAttribute("data-home");
    if (kind === "session") {
      leaveWelcome();
      var box = document.getElementById("sessionbox"), btn = document.getElementById("sessionbtn");
      if (box && box.hidden && btn) btn.click();
      if (box) { box.scrollIntoView({ block: "start" });
        var f = box.querySelector("button:not([disabled])"); if (f) f.focus({ preventScroll: true }); }
    } else if (kind === "resume") {
      var strip = document.getElementById("returnstrip");
      var note = document.getElementById("resumenote");
      if (strip && !strip.hidden && strip.querySelector("button")) {
        if (note) note.hidden = true;
        leaveWelcome();
        strip.scrollIntoView({ block: "center" });
        strip.querySelector("button").focus({ preventScroll: true });
      } else if (note) {
        note.hidden = false;
        note.textContent = "ما فيه جلسة أو لعبة محفوظة بعد على هالجهاز — «العبوا الآن» يبدأ جلسة، وبعدها يظهر الاستكمال هنا.";
      }
    }
  });

  welcome.addEventListener("click", function (e) {
    if (e.target.closest("[data-w-all]")) { skipToAll(); return; }
    if (e.target.closest("[data-w-back]")) { back(); return; }
    if (e.target.closest("#wstart,[data-w-start]")) { showStep(1, true); return; }
    var p = e.target.closest("[data-w-people]");
    if (p) { state.people = p.getAttribute("data-w-people"); showStep(2, true); return; }
    var d = e.target.closest("[data-w-device]");
    if (d) { state.device = d.getAttribute("data-w-device"); showStep(3, true); return; }
    var m = e.target.closest("[data-w-mode]");
    if (m && !m.disabled) { finish(m.getAttribute("data-w-mode")); }
  });

  /* ريموت: رجوع يرجع خطوة (قبل معالج majlis-nav العام)، بلا حبس داخل لوحة */
  document.addEventListener("keydown", function (e) {
    if (root.getAttribute("data-welcome") !== "1") return;
    if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack" || e.key === "XF86Back") {
      e.preventDefault(); e.stopPropagation();
      back();
    }
  }, true);

  var changeBtn = document.getElementById("changechoices");
  if (changeBtn) changeBtn.addEventListener("click", function () {
    changing = true;
    root.setAttribute("data-welcome", "1");
    showStep(1, true);
  });
  var allBtn = document.getElementById("showallgames");
  if (allBtn) allBtn.addEventListener("click", function () {
    if (window.__alaabCatalog) {
      window.__alaabCatalog.clearSuitability();
      window.__alaabCatalog.setFilter("all");
    }
    summaryPaint({ people: null, device: null }, 29);
    var card = firstVisibleCard();
    if (card) card.focus();
  });

  /* بداية: ترحيب لأول مرة، أو ألعاب مع ترشيح محفوظ للعائد الذي أكمل الخطوات */
  if (root.getAttribute("data-welcome") === "1") {
    showStep(0, false);
  } else {
    if (state.people && state.device && saved.done) applySuitability();
    window.__alaabSyncNavFirst();
    summaryPaint(window.__alaabCatalog ? window.__alaabCatalog.suitability() : null,
      window.__alaabCatalog ? window.__alaabCatalog.suitableCount() : 29);
  }

  window.__alaabWelcome = {
    state: function () { return { people: state.people, device: state.device, mode: state.mode, step: step }; },
    show: function () { changing = true; root.setAttribute("data-welcome", "1"); showStep(0, true); }
  };
})();
