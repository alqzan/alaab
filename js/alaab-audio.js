/* «ألعاب» — نظام صوتي موحّد لكل الألعاب (بعد 2.06).
   WebAudio توليدي بالكامل: لا ملفات صوت خارجية ولا شبكة.
   - أصوات: نقر/انتقال/اختيار، صح/خطأ/نقاط، عدّ مؤقت/انتهاء، فوز/خسارة/تعادل،
     دور/انضمام/مغادرة/رسالة، كشف/بدء/جرس/تصفيق مولّد.
   - كتم ومستوى ووضع هادئ محفوظة (alaab_audio_v1) وتتزامن بين الصفحات/الإطارات.
   - لا يُنشأ AudioContext قبل أول إيماءة مستخدم (autoplay): play() قبلها يُسقَط.
   - تقليل إزعاج: خنق لكل صوت، سقف أصوات متزامنة، كتم عند إخفاء التبويب،
     ووضع هادئ يكتم النقر/العدّ ويخفّض الباقي.
   - ربط مشترك بلا تعديل كل لعبة: نقرات الأزرار/الروابط (مع منع الازدواج مع
     صوت اللعبة نفسها)، MAJLIS_HONOR.record/ALAAB_FINISH = نهاية، مؤقتات DOM
     المعروفة (عدّ آخر ٥ ثوانٍ + انتهاء)، تنبيهات toast، شاشات تمرير الجهاز،
     وأحداث DOM: alaab:sfx {name} وalaab:turn/join/leave/message/correct/…
   - الأنظمة القديمة (tone في كل لعبة) تمرّ عبر ALAAB_AUDIO.gate() فيحترم
     كتمها ومستواها العام، وHU_AUDIO/SJ_AUDIO/NG.SFX تفوّض هنا مباشرة.
   - تحكم عربي عائم يُحقن تلقائيًا (إيقافه: <html data-audio-ui="off"> أو
     window.ALAAB_AUDIO_NO_UI قبل التحميل)، أو mountControl(el) لحقن داخلي. */
(function (root) {
  "use strict";
  if (root.ALAAB_AUDIO) return;
  var KEY = "alaab_audio_v1";
  var prefs = { muted: false, volume: 0.8, quiet: false };
  try {
    var saved = JSON.parse(root.localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") {
      prefs.muted = saved.muted === true;
      prefs.quiet = saved.quiet === true;
      if (typeof saved.volume === "number" && isFinite(saved.volume))
        prefs.volume = Math.min(1, Math.max(0, saved.volume));
    }
  } catch (e) {}
  function savePrefs() {
    try { root.localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  var ctx = null, master = null, gestured = false, voices = 0;
  var played = {}, dropped = 0, lastAt = {}, lastAnyAt = 0, lastName = "", log = [];
  var listeners = [];

  function ensureCtx() {
    if (!gestured) return null; /* autoplay: لا سياق قبل إيماءة */
    if (!ctx) {
      try {
        var C = root.AudioContext || root.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = prefs.muted ? 0 : prefs.volume;
        var comp = null;
        try {
          comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -18; comp.ratio.value = 6;
          master.connect(comp); comp.connect(ctx.destination);
        } catch (e) { master.connect(ctx.destination); }
      } catch (e) { ctx = null; return null; }
    }
    /* suspended وinterrupted (iOS بعد مكالمة/قفل) كلاهما يحتاج resume:
       كان الثاني يبقى صامتًا بقية الجلسة رغم أن الواجهة تقول شغّال */
    if (ctx.state !== "running") { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function applyGain() {
    if (master && ctx) {
      try { master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.volume, ctx.currentTime, 0.03); }
      catch (e) { master.gain.value = prefs.muted ? 0 : prefs.volume; }
    }
  }
  function emit() {
    var s = state();
    listeners.slice().forEach(function (fn) { try { fn(s); } catch (e) {} });
    paintUI();
  }

  /* ---------- مولّدات النغمات ---------- */
  function tone(f, d, type, vol, when, slideTo) {
    if (!ctx || voices >= 40) return;
    var t = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(Math.max(20, f), t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + d);
    var v = (vol || 0.12) * (prefs.quiet ? 0.6 : 1);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(master);
    voices++; o.onended = function () { voices = Math.max(0, voices - 1); };
    o.start(t); o.stop(t + d + 0.05);
  }
  function noise(d, vol, when, hp, lp) {
    if (!ctx || voices >= 40) return;
    var t = ctx.currentTime + (when || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * d));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = hp ? "highpass" : "lowpass"; f.frequency.value = hp || lp || 1200;
    g.gain.value = (vol || 0.06) * (prefs.quiet ? 0.6 : 1);
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(master);
    voices++; s.onended = function () { voices = Math.max(0, voices - 1); };
    s.start(t);
  }
  function seq(notes, type, vol, step, dur) {
    notes.forEach(function (f, i) { tone(f, dur || 0.24, type || "triangle", vol || 0.13, i * (step || 0.1)); });
  }

  var SFX = {
    tap: function () { tone(540, 0.06, "triangle", 0.055); },
    pop: function () { tone(660, 0.07, "sine", 0.07, 0, 880); },
    select: function () { tone(620, 0.07, "triangle", 0.07); tone(830, 0.1, "triangle", 0.06, 0.06); },
    nav: function () { tone(440, 0.09, "triangle", 0.07); tone(660, 0.13, "triangle", 0.07, 0.08); },
    back: function () { tone(660, 0.09, "triangle", 0.06); tone(440, 0.13, "triangle", 0.06, 0.08); },
    start: function () { seq([392, 523, 659], "triangle", 0.11, 0.1, 0.2); },
    go: function () { tone(880, 0.28, "triangle", 0.14); tone(1320, 0.3, "sine", 0.07, 0.02); },
    reveal: function () { noise(0.25, 0.04, 0, 2500); seq([392, 587, 784], "triangle", 0.1, 0.09, 0.22); },
    correct: function () { seq([523, 659, 784, 1046], "triangle", 0.13, 0.08, 0.24); },
    wrong: function () { tone(210, 0.4, "sawtooth", 0.08, 0, 125); tone(155, 0.45, "square", 0.045, 0.05); },
    score: function () { seq([660, 880, 1100], "triangle", 0.09, 0.06, 0.14); },
    tick: function () { tone(1050, 0.05, "square", 0.04); },
    urgent: function () { tone(1400, 0.06, "square", 0.055); tone(1400, 0.06, "square", 0.055, 0.14); },
    timeout: function () { seq([440, 349, 262], "square", 0.075, 0.17, 0.3); },
    turn: function () { tone(587, 0.12, "triangle", 0.1); tone(880, 0.18, "triangle", 0.1, 0.11); },
    join: function () { seq([523, 784, 1046], "sine", 0.1, 0.09, 0.2); },
    leave: function () { seq([784, 587, 440], "sine", 0.08, 0.1, 0.2); },
    message: function () { tone(880, 0.1, "sine", 0.08); tone(1175, 0.16, "sine", 0.07, 0.1); },
    error: function () { tone(185, 0.22, "square", 0.07); tone(185, 0.28, "square", 0.07, 0.26); },
    bell: function (team) {
      var base = team === 1 ? 988 : 784;
      tone(base, 0.55, "sine", 0.2); tone(base * 2.01, 0.4, "sine", 0.09);
      tone(base * 3.02, 0.25, "sine", 0.045); tone(base * 0.5, 0.35, "triangle", 0.07);
    },
    win: function () {
      [523, 659, 784, 659, 784, 1046, 1318].forEach(function (f, i) {
        tone(f, 0.34, "triangle", 0.14, i * 0.12); tone(f / 2, 0.34, "sine", 0.06, i * 0.12);
      });
      noise(0.5, 0.035, 0.85, 3000);
    },
    finish: function () { seq([523, 659, 784, 1046], "triangle", 0.12, 0.12, 0.34); },
    lose: function () { seq([392, 349, 311, 262], "triangle", 0.11, 0.2, 0.4); },
    draw: function () { tone(523, 0.3, "triangle", 0.1); tone(523, 0.42, "triangle", 0.1, 0.32); },
    applause: function () {
      for (var i = 0; i < 42; i++) {
        var at = Math.random() * 1.5;
        noise(0.07, 0.028 + Math.random() * 0.03, at, 900 + Math.random() * 1600);
      }
    }
  };
  var ALIAS = {
    good: "correct", ok: "correct", bad: "wrong", wah: "wrong", miss: "wrong",
    fanfare: "win", champion: "win", buzzer: "timeout", end: "timeout",
    clue: "reveal", whoosh: "nav", drop: "select", pick: "select", sel: "select",
    open: "reveal", life: "join", dbl: "score", none: "draw", call: "message",
    paint: "reveal", decider: "urgent", intro: "start"
  };
  /* خنق لكل صوت (ms): يمنع التكرار المزعج من النقر السريع/إعادة الرسم */
  var THROTTLE = {
    tap: 90, pop: 90, select: 90, nav: 160, back: 160, tick: 450, urgent: 350,
    message: 2200, join: 1200, leave: 1200, turn: 900, score: 350, correct: 250,
    wrong: 250, reveal: 300, start: 800, go: 600, timeout: 1200, error: 700,
    bell: 400, win: 2500, finish: 2500, lose: 2500, draw: 2000, applause: 3000
  };
  var QUIET_SUPPRESS = { tap: 1, pop: 1, select: 1, nav: 1, back: 1, tick: 1 };

  function resolve(name) {
    name = String(name || "").toLowerCase();
    return SFX[name] ? name : (ALIAS[name] || null);
  }
  function play(name, opts) {
    opts = opts || {};
    var n = resolve(name);
    if (!n) return false;
    var now = Date.now();
    if (prefs.muted && !opts.force) { dropped++; return false; }
    if (prefs.quiet && QUIET_SUPPRESS[n] && !opts.force) { dropped++; return false; }
    if (typeof document !== "undefined" && document.hidden && !opts.force) { dropped++; return false; }
    if (!opts.force && lastAt[n] && now - lastAt[n] < (THROTTLE[n] || 150)) { dropped++; return false; }
    if (!ensureCtx()) { dropped++; return false; } /* قبل أول إيماءة أو بلا WebAudio */
    try { SFX[n](opts.arg); } catch (e) { return false; }
    lastAt[n] = now; lastAnyAt = now; lastName = n;
    played[n] = (played[n] || 0) + 1;
    log.push({ name: n, at: now, source: opts.source || "api" });
    if (log.length > 80) log.shift();
    return true;
  }
  /* عدّ تنازلي مسموع: tick كل ثانية ثم go، ويرجّع دالة إلغاء */
  function countdown(from, onDone) {
    var left = Math.max(1, Math.round(from || 3)), timers = [], cancelled = false;
    var step = function () {
      if (cancelled) return;
      if (left > 0) { play(left <= 1 ? "urgent" : "tick", { source: "countdown" }); left--; timers.push(setTimeout(step, 1000)); }
      else { play("go", { source: "countdown" }); if (onDone) onDone(); }
    };
    step();
    return function () { cancelled = true; timers.forEach(clearTimeout); };
  }

  /* بوابة الأنظمة القديمة: تُنادى من tone() في كل لعبة.
     ترجّع معامل مستوى (0 = صامت: كتم عام/تبويب مخفي) وتسجّل أن صوتًا صدر
     حتى لا يضيف الربط المشترك صوتًا مكررًا فوق صوت اللعبة. */
  function gate(note) {
    if (note !== false) { lastAnyAt = Date.now(); }
    if (prefs.muted) return 0;
    if (typeof document !== "undefined" && document.hidden) return 0;
    var scale = prefs.volume / 0.8;
    if (prefs.quiet) scale *= 0.55;
    return Math.min(1.25, scale);
  }
  function noteExternal(name) {
    lastAnyAt = Date.now();
    if (name) { var n = resolve(name); if (n) { lastAt[n] = lastAnyAt; lastName = n; } }
  }

  function state() {
    return {
      muted: prefs.muted, volume: prefs.volume, quiet: prefs.quiet,
      gestured: gestured, unlocked: !!ctx && ctx.state === "running",
      ctxState: ctx ? ctx.state : "none",
      played: Object.assign({}, played), dropped: dropped,
      lastName: lastName, lastAnyAt: lastAnyAt, voices: voices
    };
  }

  /* ---------- أول إيماءة: فتح السياق بصمت (لا صوت مفاجئ) ---------- */
  function onGesture() {
    gestured = true;
    ensureCtx();
  }
  if (typeof document !== "undefined") {
    ["pointerdown", "touchstart", "keydown"].forEach(function (ev) {
      document.addEventListener(ev, onGesture, { capture: true, passive: true });
    });
    /* إخفاء التبويب/الإطار يوقف حتى الأصوات المجدولة (تصفيق/فوز كان يكمل
       من تبويب مخفي)، والعودة تستأنف إن سبقت إيماءة */
    document.addEventListener("visibilitychange", function () {
      if (!ctx) return;
      try {
        if (document.hidden) ctx.suspend();
        else if (gestured) ctx.resume();
      } catch (e) {}
    });
    /* مزامنة الكتم/المستوى بين الرئيسية وإطار اللعبة والتبويبات */
    root.addEventListener("storage", function (e) {
      if (e.key !== KEY || !e.newValue) return;
      try {
        var v = JSON.parse(e.newValue);
        prefs.muted = v.muted === true; prefs.quiet = v.quiet === true;
        if (typeof v.volume === "number") prefs.volume = Math.min(1, Math.max(0, v.volume));
        applyGain(); emit();
      } catch (err) {}
    });
  }

  /* ---------- ربط مشترك عبر DOM ---------- */
  function anySoundSince(t) { return lastAnyAt >= t; }
  function scheduleIfSilent(name, clickAt, delay, source) {
    if (anySoundSince(clickAt - 120)) return; /* اللعبة أصدرت صوتها بنفسها */
    setTimeout(function () {
      if (!anySoundSince(clickAt)) play(name, { source: source || "dom" });
    }, delay || 60);
  }
  function bindDOM() {
    if (typeof document === "undefined" || bindDOM.done) return;
    bindDOM.done = true;

    document.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest("#alaab-audio-ui")) return;
      var el = t.closest("[data-sfx],button,a,[role='button'],summary,label,input,select");
      if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return;
      if (el.closest && el.closest("[data-no-sfx]")) return;
      var explicit = el.getAttribute && el.getAttribute("data-sfx");
      if (explicit === "none") return;
      if (explicit) { play(explicit, { source: "data-sfx" }); return; }
      var tag = el.tagName;
      if (tag === "INPUT") {
        var type = (el.type || "").toLowerCase();
        if (["checkbox", "radio", "button", "submit", "reset", "range"].indexOf(type) < 0) return;
        if (type === "range") return; /* منزلق: لا صوت لكل حركة */
      }
      if (tag === "LABEL" && !el.querySelector("input[type=checkbox],input[type=radio]")) return;
      var name = "tap";
      if (tag === "A") name = (el.getAttribute("href") || "").charAt(0) === "#" ? "select" : "nav";
      else if (tag === "SELECT" || (tag === "INPUT" && (el.type === "checkbox" || el.type === "radio"))) name = "select";
      else {
        var a = el.getAttribute("data-a") || el.getAttribute("data-act") || "";
        var label = (el.getAttribute("aria-label") || el.textContent || "").trim();
        if (/^(back|home|exit|close)$/.test(a) || /رجوع|خروج|إغلاق/.test(label.slice(0, 24))) name = "back";
        else if (/ابدأ|العب|يلا|كمّل|التالي/.test(label.slice(0, 24))) name = "nav";
      }
      scheduleIfSilent(name, Date.now(), 60, "click");
    });
    document.addEventListener("change", function (e) {
      var t = e.target;
      if (!t || t.closest && t.closest("#alaab-audio-ui")) return;
      if (t.tagName === "SELECT") scheduleIfSilent("select", Date.now(), 60, "change");
    });

    /* صوت حركة الريموت: الأسهم/رجوع تنقل التركيز بصمت في كل الصفحات
       (النقر وحده كان مسموعًا). إن تغيّر العنصر المركّز فعلًا ولم تُصدر
       اللعبة صوتها، نقرة خفيفة — الوضع الهادئ يكتمها (pop ضمن QUIET_SUPPRESS)
       والخنق يمنع الازدحام عند التمرير السريع. كتابة داخل حقل لا صوت لها
       (الأسهم للمؤشر)، ومنزلق الصوت لا يغيّر التركيز فلا صوت مكرر. */
    document.addEventListener("keydown", function (e) {
      var c = e.keyCode || e.which || 0;
      var isArrow = /^Arrow(Up|Down|Left|Right)$/.test(e.key || "") || (c >= 37 && c <= 40);
      var isBack = e.key === "Escape" || e.key === "BrowserBack" || e.key === "GoBack" ||
        e.key === "XF86Back" || c === 461 || c === 10009;
      if (!isArrow && !isBack) return;
      var t = e.target;
      if (t && ((/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) &&
          !/^(checkbox|radio|button|submit)$/.test(t.type || "")) || t.isContentEditable)) return;
      var before = document.activeElement, at = Date.now();
      setTimeout(function () {
        if (document.activeElement && document.activeElement !== before &&
            document.activeElement !== document.body)
          scheduleIfSilent(isBack ? "back" : "pop", at, 20, "remote-focus");
      }, 30);
    });

    /* أحداث صريحة من أي لعبة/نظام شبكي */
    document.addEventListener("alaab:sfx", function (e) {
      var d = e.detail || {};
      play(typeof d === "string" ? d : d.name, { source: "event", arg: d.arg });
    });
    ["turn", "join", "leave", "message", "correct", "wrong", "win", "lose",
     "draw", "score", "timeout", "start", "reveal", "error", "finish"].forEach(function (n) {
      document.addEventListener("alaab:" + n, function () { play(n, { source: "event" }); });
    });

    /* نهاية اللعبة عبر النقطة المشتركة: record/ALAAB_FINISH.
       يُجدول الصوت بعد ٤٥٠ms ويُلغى إن أصدرت اللعبة فانفارها بنفسها
       (أي صوت قديم خلال ٨٠٠ms قبل التسجيل أو بعده = لا ازدواج). */
    var finishSeen = {};
    function onFinish(kind, key) {
      var now = Date.now();
      if (key && finishSeen[key] && now - finishSeen[key] < 10000) return;
      if (key) finishSeen[key] = now;
      if (anySoundSince(now - 800)) return;
      setTimeout(function () {
        if (!anySoundSince(now)) play(kind, { source: "finish" });
      }, 450);
    }
    function wrapFinish() {
      if (root.MAJLIS_HONOR && root.MAJLIS_HONOR.record && !root.MAJLIS_HONOR.record.__alaabAudio) {
        var orig = root.MAJLIS_HONOR.record;
        var wrapped = function (o) {
          var r = orig.apply(this, arguments);
          try {
            var rows = (o && o.standings) || [];
            var best = rows.length ? Math.max.apply(null, rows.map(function (x) { return +x.score || 0; })) : 0;
            var leaders = rows.filter(function (x) { return (+x.score || 0) === best; }).length;
            var kind = (!rows.length || best <= 0 || leaders === rows.length) ? "draw" : "win";
            onFinish(kind, (o && (o.uid || o.game)) || "");
          } catch (e) {}
          return r;
        };
        wrapped.__alaabAudio = true;
        root.MAJLIS_HONOR.record = wrapped;
      }
      if (root.ALAAB_FINISH && !root.ALAAB_FINISH.__alaabAudio) {
        var origF = root.ALAAB_FINISH;
        var wrappedF = function (game) {
          var r = origF.apply(this, arguments);
          if (r) onFinish("finish", "finish:" + game);
          return r;
        };
        wrappedF.__alaabAudio = true;
        root.ALAAB_FINISH = wrappedF;
      }
    }
    wrapFinish();
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wrapFinish);

    /* تنبيهات وشاشات تمرير: toast جديد = رسالة، .ng-pass = دور لاعب */
    var bootAt = Date.now();
    var timerDirty = true; /* v208: إبطال كاش عناصر المؤقت عند أي تغيّر DOM */
    try {
      var mo = new MutationObserver(function (muts) {
        timerDirty = true;
        if (Date.now() - bootAt < 800) return;
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          var nodes = m.addedNodes || [];
          for (var j = 0; j < nodes.length; j++) {
            var nd = nodes[j];
            if (nd.nodeType !== 1) continue;
            if (nd.classList && nd.classList.contains("ng-pass")) { play("turn", { source: "pass" }); return; }
            if (nd.querySelector && nd.querySelector(".ng-pass")) { play("turn", { source: "pass" }); return; }
            if ((nd.classList && nd.classList.contains("toast")) || nd.id === "toast" || nd.id === "s-toast") {
              if ((nd.textContent || "").trim()) play("message", { source: "toast" });
              return;
            }
          }
          if (m.type === "characterData") {
            var p = m.target && m.target.parentElement;
            if (p && (p.id === "toast" || p.id === "s-toast" || (p.classList && p.classList.contains("toast")))) {
              if ((p.textContent || "").trim() && !p.hidden) play("message", { source: "toast" });
              return;
            }
          }
        }
      });
      var startMO = function () { if (document.body) mo.observe(document.body, { childList: true, subtree: true, characterData: true }); };
      if (document.body) startMO(); else document.addEventListener("DOMContentLoaded", startMO);
    } catch (e) {}

    /* مؤقتات DOM: عدّ آخر ٥ ثوانٍ وانتهاء، لمن لا صوت مؤقت عنده أصلًا.
       يُلغى إن صدر أي صوت (tick اللعبة) حول نفس الثانية. */
    var timerState = {};
    var TIMER_SEL = "#timer,.ng-timer,[data-timer],.cp-timer,.timer,.ptimer b,#s-timer,#d-timer-n,.mk-count[data-count]";
    function parseSecs(text) {
      var s = String(text || "").replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
        .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); });
      var mm = s.match(/(\d{1,2}):(\d{2})/);
      if (mm) return (+mm[1]) * 60 + (+mm[2]);
      var n = s.match(/\d{1,3}/);
      return n ? +n[0] : null;
    }
    /* v208 أداء: كان querySelectorAll على كامل DOM كل 400ms طوال الجلسة حتى
       بلا أي مؤقت على الشاشة. الآن تُكاش العناصر ولا يُعاد المسح إلا بعد تغيّر
       DOM فعلي (المراقب أعلاه يبطل الكاش) — تغيّر نص المؤقت نفسه تغيّر DOM
       فيُعاد المسح وقت الحاجة بالضبط، والشاشة الساكنة بلا مسح إطلاقًا. */
    var timerEls = null;
    setInterval(function () {
      if (document.hidden || prefs.muted || !gestured) return;
      if (timerDirty || !timerEls) {
        try { timerEls = document.querySelectorAll(TIMER_SEL); } catch (e) { return; }
        timerDirty = false;
      }
      var els = timerEls;
      var now = Date.now();
      for (var i = 0; i < els.length && i < 8; i++) {
        var el = els[i];
        if (el.offsetParent === null && el.getClientRects && !el.getClientRects().length) continue;
        var v = parseSecs(el.textContent);
        if (v == null || v > 3600) continue;
        var key = (el.id || (el.className || "t")) + "#" + i;
        var prev = timerState[key];
        timerState[key] = { v: v, at: now };
        if (!prev || prev.v === v) continue;
        if (prev.v - v === 1 && now - prev.at < 2200) {
          if (v > 0 && v <= 5) scheduleIfSilent(v <= 2 ? "urgent" : "tick", now - 200, 30, "timer-dom");
          else if (v === 0) scheduleIfSilent("timeout", now - 200, 30, "timer-dom");
        }
      }
    }, 400);
  }

  /* ---------- واجهة تحكم عربية ---------- */
  var ui = null, uiBtn = null, uiQuick = null, uiPanel = null, uiMute = null, uiRange = null, uiQuiet = null, uiVal = null;
  function paintUI() {
    if (!uiBtn) return;
    uiBtn.textContent = "⚙️";
    uiBtn.setAttribute("aria-label", "إعدادات الصوت");
    uiBtn.removeAttribute("aria-pressed");
    if (uiQuick) {
      uiQuick.textContent = (prefs.muted || prefs.volume === 0) ? "🔇" : "🔊";
      uiQuick.setAttribute("aria-label", prefs.muted ? "تشغيل الصوت" : "كتم الصوت");
      uiQuick.setAttribute("aria-pressed", String(prefs.muted));
    }
    if (uiMute) {
      uiMute.textContent = prefs.muted ? "🔇 الصوت مكتوم — شغّله" : "🔊 الصوت شغّال — اكتمه";
      uiMute.setAttribute("aria-pressed", String(prefs.muted));
    }
    if (uiRange && document.activeElement !== uiRange) uiRange.value = String(Math.round(prefs.volume * 100));
    if (uiVal) uiVal.textContent = Math.round(prefs.volume * 100) + "٪";
    if (uiQuiet) uiQuiet.checked = prefs.quiet;
  }
  function buildUI(container) {
    if (ui) {
      /* (2.12/14) تكرار تحكم: mountControl بعد الحقن التلقائي كان
         يرجّع الرصيف العائم ويتجاهل الحاوية، والعكس يبقيه داخليًا.
         الآن يُنقل التحكم الوحيد نفسه للمكان المطلوب. */
      var want = container || document.body;
      if (want && ui.parentNode !== want) {
        want.appendChild(ui);
        ui.className = container ? "inline" : "aa-lb";
        ui.style.left = ui.style.top = ui.style.right = ui.style.bottom = ui.style.transform = "";
        dockPos = container ? "inline" : "aa-lb";
        if (!container) watchDock();
      }
      return ui;
    }
    if (!document.getElementById("alaab-audio-css")) {
      var st = document.createElement("style");
      st.id = "alaab-audio-css";
      st.textContent =
        /* (2.11/01) رصيف عائم متجنّب: الحاوية لا تحجب (pointer-events
           none) والأزرار فقط تلتقط؛ وموضعه ينتقل تلقائيًا لأقرب ركن/
           حافة خالية من عناصر تفاعلية (avoidDock) بدل حجب زر اللعبة
           تحتها — كان يغطي رقائق إعداد برا السالفة عند 390 قصيرًا. */
        "#alaab-audio-ui{position:fixed;z-index:9990;font-family:inherit;direction:rtl;pointer-events:none}" +
        "#alaab-audio-ui{display:flex;gap:8px;align-items:flex-end}" +
        "#alaab-audio-ui>*{pointer-events:auto}" +
        "#alaab-audio-ui.aa-col{flex-direction:column;align-items:flex-start}" +
        "#alaab-audio-ui.aa-lb{left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px))}" +
        "#alaab-audio-ui.aa-rb{right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px))}" +
        "#alaab-audio-ui.aa-lt{left:calc(12px + env(safe-area-inset-left,0px));top:calc(12px + env(safe-area-inset-top,0px))}" +
        "#alaab-audio-ui.aa-rt{right:calc(12px + env(safe-area-inset-right,0px));top:calc(12px + env(safe-area-inset-top,0px))}" +
        "#alaab-audio-ui.aa-lm{left:calc(12px + env(safe-area-inset-left,0px));top:50%;transform:translateY(-50%)}" +
        "#alaab-audio-ui.aa-rm{right:calc(12px + env(safe-area-inset-right,0px));top:50%;transform:translateY(-50%)}" +
        "#alaab-audio-ui.aa-kb-hide{display:none}" +
        "#alaab-audio-ui.inline{position:static;pointer-events:auto}" +
        "#alaab-audio-btn,#alaab-audio-quick-mute{width:44px;height:44px;border-radius:50%;border:3px solid #2a1d14;background:#fff8e6;" +
        "font-size:20px;line-height:1;cursor:pointer;box-shadow:2px 2px 0 #2a1d14;padding:0}" +
        "#alaab-audio-btn:focus-visible,#alaab-audio-quick-mute:focus-visible,#alaab-audio-panel button:focus-visible,#alaab-audio-panel input:focus-visible{outline:3px solid #1d4ed8;outline-offset:2px}" +
        "#alaab-audio-panel{position:absolute;left:0;bottom:54px;width:min(260px,calc(100vw - 24px));background:#fff8e6;color:#2a1d14;" +
        "border:3px solid #2a1d14;border-radius:16px;box-shadow:3px 3px 0 #2a1d14;padding:12px;display:grid;gap:10px}" +
        "#alaab-audio-ui.aa-rb #alaab-audio-panel,#alaab-audio-ui.aa-rt #alaab-audio-panel,#alaab-audio-ui.aa-rm #alaab-audio-panel{left:auto;right:0}" +
        "#alaab-audio-ui.aa-lt #alaab-audio-panel,#alaab-audio-ui.aa-rt #alaab-audio-panel{bottom:auto;top:54px}" +
        "#alaab-audio-ui.aa-lm #alaab-audio-panel,#alaab-audio-ui.aa-rm #alaab-audio-panel{bottom:auto;top:0}" +
        "#alaab-audio-ui.aa-col.aa-lb #alaab-audio-panel,#alaab-audio-ui.aa-col.aa-rb #alaab-audio-panel{bottom:106px}" +
        "#alaab-audio-ui.inline #alaab-audio-panel{position:static;margin-top:8px}" +
        "#alaab-audio-panel[hidden]{display:none}" +
        "#alaab-audio-panel .aa-title{font-weight:900;font-size:16px}" +
        "#alaab-audio-panel button{font:inherit;font-weight:800;border:2px solid #2a1d14;border-radius:12px;" +
        "background:#fff;color:#2a1d14;padding:9px 10px;cursor:pointer;min-height:44px}" +
        "#alaab-audio-panel>*{min-width:0;box-sizing:border-box}" +
        "#alaab-audio-panel label{display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;width:100%}" +
        "#alaab-audio-panel input[type=range]{flex:1;min-width:0;min-height:44px;accent-color:#b45309}" +
        "#alaab-audio-val{min-width:3.4ch;text-align:center}" +
        "#alaab-audio-panel input[type=checkbox]{width:22px;height:22px;accent-color:#b45309}" +
        /* تلفزيون: زر ولوحة يُقرآن ويُضغطان بالريموت من مسافة مجلس */
        "html[data-tv='1'] #alaab-audio-btn,html[data-tv='1'] #alaab-audio-quick-mute{width:60px;height:60px;font-size:26px}" +
        "html[data-tv='1'] #alaab-audio-panel{bottom:70px;width:min(340px,calc(100vw - 24px));font-size:19px}" +
        "html[data-tv='1'] #alaab-audio-ui.aa-lt #alaab-audio-panel,html[data-tv='1'] #alaab-audio-ui.aa-rt #alaab-audio-panel{bottom:auto;top:70px}" +
        "html[data-tv='1'] #alaab-audio-panel button{min-height:56px;font-size:19px}" +
        /* v209 visual-fixes ٣: تمرير التركيز/المرساة يقف فوق الزرين
           العائمين لا تحتهما؛ وحجز نهاية الصفحة نفسه في حاويات الصفحات
           (كتالوج main 96px، عقارات #app 96px، Couples 76px) حتى لا
           تنتفخ شاشة واحدة مضغوطة بحشوة جسم عامة. */
        "@media (max-width:760px){html{scroll-padding:calc(68px + env(safe-area-inset-top,0px)) 68px calc(68px + env(safe-area-inset-bottom,0px))}}" +
        "@media print{#alaab-audio-ui{display:none}}";
      (document.head || document.documentElement).appendChild(st);
    }
    ui = document.createElement("div");
    ui.id = "alaab-audio-ui";
    ui.setAttribute("data-no-sfx", "");
    ui.className = container ? "inline" : "aa-lb";
    ui.innerHTML =
      '<button type="button" id="alaab-audio-quick-mute" aria-pressed="false">🔊</button>' +
      '<button type="button" id="alaab-audio-btn" aria-haspopup="true" aria-expanded="false" aria-label="إعدادات الصوت">⚙️</button>' +
      '<div id="alaab-audio-panel" role="group" aria-label="إعدادات الصوت" hidden>' +
      '<div class="aa-title">🔊 صوت ألعاب</div>' +
      '<button type="button" id="alaab-audio-mute" aria-pressed="false"></button>' +
      '<label>المستوى <input type="range" id="alaab-audio-vol" min="0" max="100" step="5" aria-label="مستوى الصوت">' +
      '<b id="alaab-audio-val"></b></label>' +
      '<label><input type="checkbox" id="alaab-audio-quiet"> وضع هادئ (بلا نقر وعدّ)</label>' +
      '<button type="button" id="alaab-audio-test">▶ جرّب الصوت</button>' +
      "</div>";
    (container || document.body).appendChild(ui);
    uiBtn = ui.querySelector("#alaab-audio-btn");
    uiQuick = ui.querySelector("#alaab-audio-quick-mute");
    uiPanel = ui.querySelector("#alaab-audio-panel");
    uiMute = ui.querySelector("#alaab-audio-mute");
    uiRange = ui.querySelector("#alaab-audio-vol");
    uiQuiet = ui.querySelector("#alaab-audio-quiet");
    uiVal = ui.querySelector("#alaab-audio-val");
    uiBtn.addEventListener("click", function () {
      var open = uiPanel.hidden;
      uiPanel.hidden = !open;
      uiBtn.setAttribute("aria-expanded", String(open));
      if (open) paintUI();
    });
    document.addEventListener("click", function (e) {
      if (uiPanel && !uiPanel.hidden && !ui.contains(e.target)) {
        uiPanel.hidden = true; uiBtn.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && uiPanel && !uiPanel.hidden) {
        uiPanel.hidden = true; uiBtn.setAttribute("aria-expanded", "false"); uiBtn.focus();
      }
    });
    uiMute.addEventListener("click", function () { api.setMuted(!prefs.muted); });
    uiQuick.addEventListener("click", function () { api.setMuted(!prefs.muted); });
    uiRange.addEventListener("input", function () { api.setVolume((+uiRange.value) / 100, true); });
    uiRange.addEventListener("change", function () { play("select", { source: "ui" }); });
    uiQuiet.addEventListener("change", function () { api.setQuiet(uiQuiet.checked); });
    ui.querySelector("#alaab-audio-test").addEventListener("click", function () {
      gestured = true; ensureCtx();
      play("correct", { source: "ui", force: prefs.quiet });
    });
    paintUI();
    if (!container) watchDock();
    return ui;
  }

  /* ---------- تجنّب حجب عناصر اللعبة (2.11/01) ----------
     يقيس تقاطع مستطيل الرصيف مع كل عنصر تفاعلي مرئي، وينتقل لأول
     موضع (ركن/حافة × صف/عمود) بلا تقاطع، أو الأقل تقاطعًا إن ضاقت
     الشاشة كلها. يعيد القياس عند تغيّر الشاشة/التمرير/الحجم/التركيز،
     ويختفي أثناء لوحة مفاتيح افتراضية تغطي أسفل الشاشة. لا يتحرك
     واللوحة مفتوحة، ولا يترك موضعًا خاليًا (هستيريسيس ضد القفز). */
  var dockPos = "aa-lb", dockOverlap = 0, dockTimer = null, dockWatching = false;
  function dockRects() {
    var out = [], els = document.querySelectorAll(
      "button,a[href],input,select,textarea,[data-a],[role='button'],summary,label[for]");
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      /* زر إدارة الغرفة يتنازل للرصيف (يتجنّبه هو) حتى لا يطاردا بعضهما */
      if (ui.contains(el) || el.disabled || el.classList.contains("ahop-btn")) continue;
      if (el.checkVisibility && !el.checkVisibility()) continue;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight ||
          r.right < 0 || r.left > innerWidth) continue;
      /* أولوية الأقرب للحافة: سقف ٤٠٠ كان يقطع عناصر كتالوج كثيف
         بترتيب DOM فيفوت ما عند مواضع الرصيف فعلًا */
      var edge = Math.min(r.left, r.top, innerWidth - r.right, innerHeight - r.bottom);
      out.push({ r: r, focus: el === document.activeElement, edge: edge });
    }
    out.sort(function (a, b) { return a.edge - b.edge; });
    return out.slice(0, 400);
  }
  function overlapArea(cand, rects) {
    var total = 0;
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i].r;
      var ix = Math.min(r.right, cand.right) - Math.max(r.left, cand.left);
      var iy = Math.min(r.bottom, cand.bottom) - Math.max(r.top, cand.top);
      /* (2.12/14) أي تقاطع ولو طرفًا («المزيد» بالكتالوج ٢٨×٤٢)
         عقوبته ثابتة كبيرة فوق المساحة: موضع بلا أي لمس يفوز دائمًا،
         وبين المتقاطعة يُفضَّل الأقل عناصر ثم الأصغر مساحة */
      if (ix > 0 && iy > 0) total += 4000 + ix * iy * (rects[i].focus ? 10 : 1);
      var cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      if (cx >= cand.left && cx <= cand.right && cy >= cand.top && cy <= cand.bottom)
        total += 1000000;
    }
    return total;
  }
  /* تكرار تحكم: صفحة فيها زر صوت/كتم ظاهر خاص بها لا تحتاج زر الكتم
     السريع فوقه؛ يبقى ⚙️ للمستوى/الهادئ وتصغر بصمة الرصيف للنصف */
  function syncQuick() {
    if (!uiQuick) return false;
    var own = document.querySelector("[data-a='sound'],[data-a='mute']");
    var hide = !!(own && !ui.contains(own) &&
      (!own.checkVisibility || own.checkVisibility()));
    uiQuick.style.display = hide ? "none" : "";
    return hide;
  }
  function avoidDock() {
    if (!ui || ui.className.indexOf("inline") >= 0) return;
    if (uiPanel && !uiPanel.hidden) return;
    var single = syncQuick();
    var s = document.documentElement.getAttribute("data-tv") === "1" ? 60 : 44;
    var m = 12, W = innerWidth, H = innerHeight;
    var vv = root.visualViewport;
    var vh = vv ? Math.min(H, vv.height + (vv.offsetTop || 0)) : H;
    var rects = dockRects();
    function search(one) {
      var rw = one ? s : 2 * s + 8, rh = s, cw = s, ch = one ? s : 2 * s + 8;
      var fracs = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], shapes = [];
      fracs.forEach(function (f) {
        var x = m + f * Math.max(0, W - 2 * m - rw);
        shapes.push([(x + rw / 2 < W / 2 ? "aa-lb" : "aa-rb"), rw, rh, x, vh - m - rh]);
      });
      fracs.forEach(function (f) {
        var y = m + f * Math.max(0, vh - 2 * m - ch);
        shapes.push(["aa-lm aa-col", cw, ch, m, y]);
        shapes.push(["aa-rm aa-col", cw, ch, W - m - cw, y]);
      });
      fracs.forEach(function (f) {
        var x = m + f * Math.max(0, W - 2 * m - rw);
        shapes.push([(x + rw / 2 < W / 2 ? "aa-lt" : "aa-rt"), rw, rh, x, m]);
      });
      var best = null, bestScore = Infinity;
      shapes.forEach(function (sh, i) {
        var cand = { left: sh[3], top: sh[4], right: sh[3] + sh[1], bottom: sh[4] + sh[2] };
        var score = overlapArea(cand, rects) + i;
        if (score < bestScore) { bestScore = score; best = sh; }
      });
      return { best: best, score: bestScore, one: one };
    }
    var found = search(single);
    /* بصمة كاملة بلا فجوة (كتالوج كثيف): زر ⚙️ وحده (الكتم داخل
       لوحته) بموضع خالٍ خير من زرين فوق «المزيد» */
    if (!single && found.score >= 4000) {
      var oneFound = search(true);
      if (oneFound.score < found.score) found = oneFound;
    }
    if (uiQuick) uiQuick.style.display = (single || found.one) ? "none" : "";
    var ur = ui.getBoundingClientRect();
    var curScore = overlapArea(
      { left: ur.left, top: ur.top, right: ur.right, bottom: ur.bottom }, rects);
    dockOverlap = Math.round(Math.min(found.score, curScore));
    if (curScore < 4000 && (single || !found.one || uiQuick.style.display === "none"))
      return; /* موضعنا بلا أي لمس: لا قفز */
    if (found.best && (found.score < curScore || curScore >= 4000)) {
      var best = found.best;
      dockPos = best[0] + "@" + Math.round(best[3]) + "," + Math.round(best[4]) +
        (found.one && !single ? ":single" : "");
      ui.className = best[0] + (ui.className.indexOf("aa-kb-hide") >= 0 ? " aa-kb-hide" : "");
      ui.style.left = best[3] + "px"; ui.style.top = best[4] + "px";
      ui.style.right = "auto"; ui.style.bottom = "auto"; ui.style.transform = "none";
    }
  }
  function queueDock() {
    if (dockTimer) return;
    dockTimer = setTimeout(function () { dockTimer = null; avoidDock(); }, 120);
  }
  function kbCheck() {
    if (!ui) return;
    var ae = document.activeElement;
    var typing = ae && !ui.contains(ae) &&
      (ae.tagName === "TEXTAREA" || ae.isContentEditable ||
       (ae.tagName === "INPUT" && !/^(checkbox|radio|button|submit|range)$/.test(ae.type || "")));
    var vv = root.visualViewport;
    var kbOpen = vv && vv.height < innerHeight * 0.72;
    var hide = typing && (kbOpen || innerHeight < 500);
    ui.classList.toggle("aa-kb-hide", !!hide);
    if (!hide) queueDock();
  }
  function watchDock() {
    queueDock();
    if (dockWatching) return; dockWatching = true;
    try {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++)
          if (!ui.contains(muts[i].target)) { queueDock(); return; }
      }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
    root.addEventListener("resize", queueDock);
    root.addEventListener("orientationchange", queueDock);
    document.addEventListener("scroll", queueDock, { capture: true, passive: true });
    document.addEventListener("focusin", function () { kbCheck(); queueDock(); });
    document.addEventListener("focusout", function () { setTimeout(kbCheck, 60); });
    if (root.visualViewport) root.visualViewport.addEventListener("resize", kbCheck);
  }
  function mountUI() {
    if (typeof document === "undefined") return;
    if (root.ALAAB_AUDIO_NO_UI) return;
    if (document.documentElement && document.documentElement.getAttribute("data-audio-ui") === "off") return;
    var go = function () { if (document.body && !ui) buildUI(null); };
    if (document.body) go();
    else document.addEventListener("DOMContentLoaded", go);
  }

  var api = {
    play: play,
    countdown: countdown,
    gate: gate,
    noteExternal: noteExternal,
    unlock: function () { gestured = true; return !!ensureCtx(); },
    isMuted: function () { return prefs.muted; },
    setMuted: function (on) {
      prefs.muted = !!on; savePrefs(); applyGain(); emit();
      if (!prefs.muted) play("select", { source: "ui" });
      return prefs.muted;
    },
    toggleMute: function () { return api.setMuted(!prefs.muted); },
    setVolume: function (v, fromUI) {
      v = Math.min(1, Math.max(0, +v || 0));
      prefs.volume = v;
      if (v > 0 && prefs.muted) prefs.muted = false;
      savePrefs(); applyGain(); emit();
      return prefs.volume;
    },
    setQuiet: function (on) { prefs.quiet = !!on; savePrefs(); emit(); return prefs.quiet; },
    state: state,
    names: Object.keys(SFX),
    onChange: function (fn) { if (typeof fn === "function") listeners.push(fn); },
    mountControl: function (el) { return buildUI(el || null); },
    _dock: function () { return { pos: dockPos, overlap: dockOverlap }; },
    _log: function () { return log.slice(); }
  };
  root.ALAAB_AUDIO = api;

  bindDOM();
  mountUI();
})(typeof window !== "undefined" ? window : globalThis);
