/* ألعاب Couples — محرك اللعب الثنائي على جهاز واحد (تمرير الجهاز بين الشريكين)
   الأنماط: تخمين، هذا ولا ذاك، مين أكثر؟، ذكريات وحوار، تحديات، ليلة كاملة.
   المستويات: خفيف (أساسي) / رومانسي (أساسي+رومانسي) / جريء (جريء+رومانسي).
   ذاكرة «شوهدت» محلية ببصمات hash فقط (لا نص بطاقات) تمنع التكرار بين
   الجلسات لين يخلص البنك؛ والبيانات المحفوظة وزر مسحها معلنة بالواجهة. */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var D = window.COUPLES_DATA;
  var app = document.getElementById("cpApp");
  var scoreEl = document.getElementById("cpScore");
  var backEl = document.getElementById("cpBack");
  var statusEl = document.querySelector("[data-alaab-status]");
  var MODES = {
    guess: { ic: "💘", name: "من يعرف الثاني أكثر؟", desc: "واحد يجاوب عن نفسه سرًّا، والثاني يخمّن إجابته. كل تخمين صح يقربكم أكثر." },
    either: { ic: "⚖️", name: "هذا ولا ذاك؟", desc: "كل واحد يختار سرًّا بين خيارين… إذا تطابقتوا: قلبان (+٢)، وإذا اختلفتوا: بلا قلوب." },
    more: { ic: "👉", name: "مين أكثر؟", desc: "عبارة وحدة، وكل واحد يشير سرًّا لمين تنطبق عليه أكثر. إذا اتفقتوا على نفس الشخص: قلبان (+٢)." },
    talk: { ic: "💬", name: "ذكريات وحوار", desc: "أسئلة قرب وذكريات وامتنان. اكتبوا سرًّا أو قولها بصوت، ثم اكشفوا وقارنوا." },
    challenge: { ic: "🎭", name: "تحديات الثنائي", desc: "تحديات مرحة بمؤقت: تقليد، تمثيل، ضحك، وذكريات سريعة." },
    scenario: { ic: "🎬", name: "مواقف", desc: "موقف مفاجئ وأربعة ردود: كل واحد يختار سرًّا، والتطابق قلبان." },
    draw: { ic: "🎨", name: "ارسم وخمّن", desc: "واحد يرسم كلمة سرية على الجهاز، والثاني يخمّنها من أربع كلمات. الرسمة ما تغادر الجهاز." },
    coop: { ic: "🤝", name: "تعاون بلا قلوب", desc: "مهمة تسوونها معًا ضد الوقت — بلا نقاط ولا فائز، بس إنجاز مشترك." },
    fast: { ic: "⚡", name: "اختيار سريع", desc: "سبع ثوانٍ لكل واحد يختار سرًّا. انتهى الوقت؟ اختيار محايد، بلا إحراج ولا عقوبة." },
    mix: { ic: "🌙", name: "ليلة كاملة", desc: "مزيج من كل الألعاب التسع بالتناوب — سهرة ثنائية متكاملة من أولها لآخرها." }
  };
  var LEVELS = { light: "🌤️ خفيف", romantic: "🌹 رومانسي", bold: "🔥 جريء" };
  var S = null; // حالة الجلسة
  /* بوابة إدخال بنيوية (2.06) — لا مهلة واحدة:
     كل شاشة/مرحلة لها معرّف (screenSeq) داخل جلسة (sessionSeq) وجولة
     (S.idx)؛ أزرار الشاشة تُختم بمعرّفها، فزر قديم منفصل بعد إعادة الرسم
     يُرفض بالمعرّف دائماً، وclaim(tok) يحجز الشاشة مرة واحدة.
     النقرة الثانية من نقر مزدوج تُرفض بأي إشارة بنيوية، لا بالزمن وحده:
       ١) event.detail>1 (سلسلة نقر المتصفح — لمس/فأرة على نفس العنصر)؛
       ٢) موضع الإصبع نفسه (≤٢٨px أو داخل مستطيل الزر الجديد) على عنصر
          جديد/شاشة جديدة خلال ١١٠٠ms — يغطي فأرة detail=1 بعد استبدال
          العنصر وفواصل حتى ٨٠٠ms؛
       ٣) نفس العنصر القابل للتكرار/التبديل (+١٥/إيقاف/تبديل/نسخ/رجوع)
          خلال ١١٠٠ms؛
       ٤) ضغطة بدأت (pointerdown) قبل ولادة الشاشة الحالية ثم وصلت نقرتها
          بعد الرسم (بطء جهاز/طابور إدخال)؛
       ٥) سلسلة كيبورد/ريموت: Enter/Space أو رقم ثانٍ خلال ١٠٠٠ms بلا
          تنقّل مقصود (سهم/Tab) بعد رسم الشاشة، وتكرار مفتاح مضغوط
          (e.repeat) دائماً.
     وفوقها درع قصير ٣٠٠ms انتقال→انتقال لأي مصدر (نقر برمجي أيضاً).
     الأزمنة من event.timeStamp لا وقت المعالجة، فالنقرة المتأخرة بالطابور
     تُحسب بوقت حدوثها. النقرة المرفوضة لا تحجز الشاشة ولا تعطّل الزر ولا
     تمدّد النافذة: نقرة مقصودة بعد النافذة — أو بموضع مختلف فعلاً بعد
     ٣٠٠ms — تشتغل. اختيار مستوى/طول متماثل (idempotent) لا يُختم، لكنه
     يُحمى لو وقع تحت إصبع نقرة انتقالية على شاشة جديدة. */
  var screenSeq = 0, sessionSeq = 0, transitionLock = false;
  var screenBornAt = 0, deliberateNav = false;
  var TRANSITION_GUARD_MS = 300, POS_GUARD_MS = 1100, CHAIN_GUARD_MS = 1150, KEY_GUARD_MS = 1000;
  var lastAct = null;      // آخر تفعيل مقبول {t,x,y,hasPos,el,tok,kind,name,src,key}
  var lastDown = null;     // آخر pointerdown {t,x,y,tok}
  var lastKeyAct = null;   // مفتاح التفعيل الحالي {key,t,repeat,el}: نقرة Enter/Space الأصلية بنفس timestamp المفتاح
  var pendingKey = null;   // مفتاح رقم يولّد نقرة برمجية الآن
  function phaseId() { return sessionSeq + ":" + (S ? S.idx : -1) + ":" + screenSeq; }
  function newScreen() {
    screenSeq++; transitionLock = false;
    screenBornAt = performance.now(); deliberateNav = false;
    return screenSeq;
  }
  function claim(tok) {
    if (tok !== screenSeq || transitionLock) return false;
    transitionLock = true;
    app.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
    return true;
  }
  /* ختم أزرار/روابط الشاشة الحالية بمعرّفها ومرحلتها. العناصر المتصلة
     الباقية من الشاشة نفسها (أدوات الجولة عند الكشف) تُعاد ختمها؛ العنصر
     المنفصل القديم يحتفظ بختمه القديم فيُرفض. */
  function stampScreen() {
    app.querySelectorAll("button, a[href]").forEach(function (el) {
      el.dataset.cpTok = screenSeq; el.dataset.cpPhase = phaseId();
    });
  }
  if (window.MutationObserver) {
    new MutationObserver(stampScreen).observe(app, { childList: true, subtree: true });
  }
  function actionOf(el) {
    if (el.closest && el.closest("#cpCover")) return { kind: "transition", name: "uncover" };
    if (el.id === "cpPlus" || el.id === "cpPause" || el.id === "cpStart" || el.id === "cpDrawClear" ||
        el.id === "cpSwap" || el.id === "cpCopy") return { kind: "repeat", name: el.id };
    if (el.hasAttribute("data-level") || el.hasAttribute("data-len") || el.id === "cpHeartsOn" || el.id === "cpHeartsOff")
      return { kind: "select", name: "select:" + (el.dataset.level || el.dataset.len || el.id) };
    if (el.tagName === "A") return { kind: "transition", name: "link" };
    return { kind: "transition", name: el.id || el.className || "button" };
  }
  function gateReject(e, reason, act) {
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    app.dataset.cpGateReject = reason + ":" + act.name;
    app.dataset.cpGateRejects = (+app.dataset.cpGateRejects || 0) + 1;
    return false;
  }
  function keyFamily(k) { return (k === "Enter" || k === " ") ? "enter" : (/^[1-4١-٤]$/.test(k || "") ? "digit" : k); }
  document.addEventListener("pointerdown", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("button, a[href]") : null;
    lastDown = { t: e.timeStamp, x: e.clientX, y: e.clientY,
                 tok: el && el.dataset.cpTok ? +el.dataset.cpTok : screenSeq };
  }, true);
  document.addEventListener("click", function (e) {
    var cover = document.getElementById("cpCover");
    var el = e.target && e.target.closest ? e.target.closest("button, a[href]") : null;
    if (cover && !(e.target.closest && e.target.closest("#cpCover"))) {
      return gateReject(e, "cover", { name: el ? (el.id || "button") : "behind-cover" });
    }
    if (!el) return;
    var act = actionOf(el);
    var t = e.timeStamp || performance.now();
    var hasPos = !!(e.clientX || e.clientY);
    var src = "synthetic", key = "";
    if (e.detail > 0 || hasPos) src = "pointer";
    else if (pendingKey && performance.now() - pendingKey.t < 100) { src = "key"; key = pendingKey.key; }
    else if (lastKeyAct && Math.abs(t - lastKeyAct.t) <= 2 &&
             (lastKeyAct.el === el || keyFamily(lastKeyAct.key) === "Escape")) { src = "key"; key = lastKeyAct.key; }
    /* زر منفصل/قديم من شاشة سابقة: معرّفه لا يطابق الشاشة الحالية */
    if (act.name !== "uncover" && el.dataset.cpTok && +el.dataset.cpTok !== screenSeq) {
      return gateReject(e, "stale-screen", act);
    }
    if (src === "key" && lastKeyAct && lastKeyAct.repeat) {
      return gateReject(e, "key-repeat", act);
    }
    var prev = lastAct, dt = prev ? t - prev.t : Infinity;
    /* كشف الغطاء يُقبل دائماً (هو الإجراء الوحيد المتاح، وإعادة إخفاء
       سريعة لا تحبس صاحب الدور)؛ حمايته أن يُسجَّل تفعيلاً فتُرفض النقرة
       الثانية الواقعة على ما تحته بنفس الموضع. */
    var sameSelect = act.kind === "select" && prev && prev.kind === "select" && act.name === prev.name;
    if (prev && dt >= 0 && act.name !== "uncover") {
      if (e.detail > 1 && !sameSelect && dt <= CHAIN_GUARD_MS) {
        return gateReject(e, "detail-chain", act);
      }
      if (act.kind === "transition" && prev.kind === "transition" && dt < TRANSITION_GUARD_MS) {
        return gateReject(e, "transition-guard", act);
      }
      if (el === prev.el && !sameSelect && dt <= POS_GUARD_MS) {
        return gateReject(e, "same-element", act);
      }
      if (el !== prev.el && hasPos && prev.hasPos && dt <= POS_GUARD_MS) {
        var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        var r = el.getBoundingClientRect();
        var inside = prev.x >= r.left - 8 && prev.x <= r.right + 8 &&
                     prev.y >= r.top - 8 && prev.y <= r.bottom + 8;
        if (dx * dx + dy * dy <= 28 * 28 || inside) return gateReject(e, "same-position-new-element", act);
      }
      /* سلسلة مصدر بلا موضع (مفتاح/برمجي/تقنية مساعِدة) على شاشة وُلدت
         بعد الفعل السابق: Enter جاهز ثم رقم يختار سرّاً، أو نقرة برمجية
         ثانية تتخطى جولة ثانية — لا موضع يقارَن ولا detail، فالهوية هي
         تغيّر الشاشة/المرحلة نفسها. تنقّل مقصود (سهم/Tab) بعد ولادة
         الشاشة يثبت القصد فيمرّ، والمرفوضة لا تحجز ولا تمدّد. كشف الغطاء
         يعادل تغيّر الشاشة: ما تحته لم يكن متاحاً قبل لحظة. */
      if (src !== "pointer" && act.kind !== "select" && prev.kind !== "select" &&
          dt <= POS_GUARD_MS && !deliberateNav &&
          (prev.tok !== screenSeq || prev.name === "uncover") &&
          el.closest && el.closest(".cp-wrap")) {
        return gateReject(e, "chain-source", act);
      }
    }
    /* ضغطة بدأت على الشاشة السابقة ووصلت نقرتها بعد الرسم (جهاز بطيء) */
    if (src === "pointer" && lastDown && act.kind !== "select" && act.name !== "uncover" &&
        lastDown.t < screenBornAt - 2 && lastDown.tok !== screenSeq &&
        t - lastDown.t < 3000 &&
        Math.abs(e.clientX - lastDown.x) <= 40 && Math.abs(e.clientY - lastDown.y) <= 40) {
      return gateReject(e, "press-before-screen", act);
    }
    /* اختيار الإعدادات يُسجَّل أيضاً: نقرة ثانية بنفس الموضع على اختيار
       مختلف بعد إزاحة التخطيط سلسلة نقر لا اختيار مقصود؛ المتماثل وحده
       معفى (idempotent) ولا يحجب انتقالاً بموضع مختلف فعلاً. */
    lastAct = { t: t, x: e.clientX, y: e.clientY, hasPos: hasPos, el: el,
                tok: screenSeq, kind: act.kind, name: act.name, src: src, key: key };
  }, true);

  function esc(s) { return AU.esc(s); } /* ALAAB_UTIL */
  function shuffle(a) { return AU.shuffle(a); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function savedNames() { var n = store("couples_names"); return (n && n[0] && n[1]) ? n : ["", ""]; }
  /* استئناف جهاز واحد: لقطة بذاكرة التبويب (sessionStorage) فقط — أسماء
     وجولة وقلوب وبطاقات الجلسة، بلا أي إجابة/اختيار سري (تعيش بالذاكرة
     الحية فقط). تحديث منتصف جولة يرجع لبداية نفس الجولة ببطاقة جديدة
     التمرير، فلا ينكشف سر ولا تضيع السهرة. الجريء يطلب موافقة جديدة. */
  var RESUME_KEY = "cp_local_resume_v1";
  function saveResume() {
    if (!S || S.idx >= S.rounds.length) return;
    try { sessionStorage.setItem(RESUME_KEY, JSON.stringify({
      mode: S.mode, level: S.level, names: S.names, rounds: S.rounds,
      idx: S.idx, hearts: S.hearts, streak: S.streak, maxHearts: S.maxHearts, noHearts: !!S.noHearts,
      stats: S.stats, kindCount: S.kindCount })); } catch (e) {}
  }
  function loadResume() {
    try {
      var r = JSON.parse(sessionStorage.getItem(RESUME_KEY) || "null");
      if (!r || !MODES[r.mode] || !LEVELS[r.level] || !Array.isArray(r.names) ||
          r.names.length !== 2 || !Array.isArray(r.rounds) || !r.rounds.length ||
          !(r.idx >= 0 && r.idx < r.rounds.length) ||
          r.rounds.some(function (x) { return !x || !MODES[x.kind]; })) return null;
      return r;
    } catch (e) { return null; }
  }
  function clearResume() { try { sessionStorage.removeItem(RESUME_KEY); } catch (e) {} }
  function bestHearts() { try { var v = +localStorage.getItem("couples_best") || 0; return v <= 100 ? v : 0; } catch (e) { return 0; } }
  function announce(msg) { if (statusEl) statusEl.textContent = msg; }
  function focusHead() {
    var h = app.querySelector("[data-focus]") || app.querySelector("h2");
    if (h) { h.setAttribute("tabindex", "-1"); try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
  }

  /* ---------- ذاكرة البطاقات المشاهدة (بصمات hash فقط، بلا نص/إجابات) ----------
     v1 القديمة كانت تحفظ نص السؤال/الخيارين حرفياً. أول قراءة بعد التحديث
     ترحّلها لبصمات v2 وتمسح v1 فوراً. صدقاً: البصمة تمنع القراءة العابرة
     للتخزين، لكنها ليست تشفيراً — من يملك التخزين والبنك العام يقدر يطابق
     كل بصمة ببطاقتها بحساب بصمات البنك كله. لا ملح/سر يغيّر هذا ما دام
     السر نفسه محفوظاً على الجهاز نفسه. */
  var SEEN_KEY = "couples_seen_v2", SEEN_LEGACY_KEY = "couples_seen_v1";
  function seenHash(kind, key) { // cyrb53 ببذرتين ≈106 بت، متزامن لأن الاختيار متزامن
    var s = "alaab-couples-seen-v2\0" + kind + "\0" + String(key);
    function cyrb(seed) {
      var h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
      for (var i = 0; i < s.length; i++) {
        var ch = s.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
    }
    return cyrb(0x9e3779b9) + cyrb(0x85ebca6b);
  }
  function cleanSeen(m, legacy) {
    var out = {};
    if (!m || typeof m !== "object" || Array.isArray(m)) return out;
    Object.keys(m).forEach(function (kind) {
      if (!Array.isArray(m[kind])) return;
      var seen = {}, list = [];
      m[kind].forEach(function (v) {
        if (typeof v !== "string" || !v) return;
        var h = legacy ? seenHash(kind, v) : (/^[0-9a-f]{32}$/.test(v) ? v : null);
        if (h && !seen[h]) { seen[h] = 1; list.push(h); }
      });
      if (list.length) out[kind] = list;
    });
    return out;
  }
  function seenMap() {
    var cur = cleanSeen(store(SEEN_KEY), false), legacyRaw = null;
    try { legacyRaw = localStorage.getItem(SEEN_LEGACY_KEY); } catch (e) {}
    if (legacyRaw != null) {
      var legacy = {};
      try { legacy = cleanSeen(JSON.parse(legacyRaw), true); } catch (e) { legacy = {}; }
      Object.keys(legacy).forEach(function (kind) {
        var have = {}; (cur[kind] || []).forEach(function (h) { have[h] = 1; });
        cur[kind] = (cur[kind] || []).concat(legacy[kind].filter(function (h) { return !have[h]; }));
      });
      try { // الترحيل والمسح معاً: النص القديم لا يبقى بعد أول تشغيل ناجح
        localStorage.setItem(SEEN_KEY, JSON.stringify(cur));
        localStorage.removeItem(SEEN_LEGACY_KEY);
      } catch (e) {}
    }
    return cur;
  }
  function cardKey(kind, x) {
    if (kind === "talk") return x[1];
    if (kind === "either") return x.slice().sort().join("|");
    return Array.isArray(x) ? x[0] : x;
  }
  /* يختار n بطاقة: غير المشاهدة أولاً؛ إذا خلصت غير المشاهدة يُصفَّر النوع ويبدأ دورة جديدة */
  function pick(kind, pool, n, seen) {
    var used = {};
    (seen[kind] || []).forEach(function (h) { used[h] = 1; });
    var isSeen = function (x) { return !!used[seenHash(kind, cardKey(kind, x))]; };
    var fresh = shuffle(pool.filter(function (x) { return !isSeen(x); }));
    var old = shuffle(pool.filter(isSeen));
    if (fresh.length < n) { seen[kind] = []; fresh = fresh.concat(old); old = []; }
    var out = fresh.slice(0, n), have = {};
    (seen[kind] || []).forEach(function (h) { have[h] = 1; });
    out.forEach(function (x) {
      var h = seenHash(kind, cardKey(kind, x));
      if (!have[h]) { have[h] = 1; seen[kind] = (seen[kind] || []).concat(h); }
    });
    if (seen[kind] && seen[kind].length > pool.length) seen[kind] = seen[kind].slice(-pool.length);
    return out;
  }
  /* مسح بيانات Couples من هذا المتصفح: المحلي الدائم + جلسة الأونلاين بهذا
     التبويب + مقاعد WshNet القديمة الخاصة بـCouples. لا يمس هوية «ألعاب»
     المشتركة (IndexedDB، كل الألعاب) ولا جهاز الشريك ولا سجل المتصفح. */
  function clearCouplesData() {
    try {
      ["couples_names", "couples_prefs", "couples_best", SEEN_KEY, SEEN_LEGACY_KEY]
        .forEach(function (k) { localStorage.removeItem(k); });
      var dead = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf("wsh_seat_majlis-couples/v1/") === 0) dead.push(k);
      }
      dead.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
    try {
      var sdead = [];
      for (var j = 0; j < sessionStorage.length; j++) {
        var sk = sessionStorage.key(j);
        if (sk && (sk === "cp_host_resume_v1" || sk === RESUME_KEY || sk.indexOf("cp_seat_") === 0 ||
                   sk.indexOf("alaab_srv_seat_") === 0 || sk.indexOf("alaab_srv_inv_") === 0 ||
                   sk.indexOf("wsh_seat_majlis-couples/v1/") === 0)) sdead.push(sk);
      }
      sdead.forEach(function (k) { sessionStorage.removeItem(k); });
    } catch (e) {}
  }
  /* مقاعد WshNet القديمة الخاصة بـCouples أسرار ميتة (seatStorage:"none"
     أونلاين، وpid جديد كل تحميل): لا تنتظر زر المسح — تُمسح عند فتح صفحة
     جهاز واحد أيضاً، من التخزينين، كما تُمسح عند فتح صفحة الأونلاين.
     استكمال/مقعد cp_* بهذا التبويب لا يُمسّ هنا: قد يخص غرفة قائمة. */
  (function clearLegacyWshSeats() {
    [localStorage, sessionStorage].forEach(function (st) {
      try {
        var dead = [];
        for (var i = 0; i < st.length; i++) {
          var k = st.key(i);
          if (k && k.indexOf("wsh_seat_majlis-couples/v1/") === 0) dead.push(k);
        }
        dead.forEach(function (k) { st.removeItem(k); });
      } catch (e) {}
    });
  })();
  function seenCount() {
    var m = seenMap(), c = 0;
    Object.keys(m).forEach(function (k) { c += (m[k] || []).length; });
    return c;
  }

  function renderScore() {
    if (!S) { scoreEl.hidden = true; scoreEl.innerHTML = ""; if (backEl) backEl.hidden = true; return; }
    if (backEl) backEl.hidden = false;
    scoreEl.hidden = false;
    scoreEl.innerHTML = S.noHearts ? "<span>🤝 بلا قلوب — بس سوالف وقرب</span>" :
      "<span>💗 قلوبكم: " + S.hearts + "</span>" +
      (S.streak >= 2 ? "<span>🔥 سلسلة " + S.streak + "</span>" : "");
  }
  function roundWeight(r) { return r.kind === "coop" ? 0 : (r.kind === "either" || r.kind === "talk" || r.kind === "more" || r.kind === "scenario" || r.kind === "fast") ? 2 : 1; }
  function progress() {
    return '<div class="cp-row cp-tools"><button type="button" class="cp-btn ghost sm" id="cpSkipRound">تخطي هالجولة ⏭️</button>' +
      '<button type="button" class="cp-btn ghost sm" id="cpEndSession">إنهاء الجلسة ✕</button></div>' + progressBar();
  }
  function progressBar() {
    var pct = Math.round((S.idx / S.rounds.length) * 100);
    return '<div class="cp-prog" role="progressbar" aria-valuemin="1" aria-valuemax="' + S.rounds.length +
      '" aria-valuenow="' + (S.idx + 1) + '" aria-valuetext="الجولة ' + (S.idx + 1) + " من " + S.rounds.length +
      '" aria-label="تقدم الجلسة"><i style="width:' + pct + '%"></i></div>' +
      '<div class="cp-meta"><span>' + MODES[S.mode].ic + " " + MODES[S.mode].name + " · " + LEVELS[S.level] + "</span>" +
      "<span>الجولة " + (S.idx + 1) + " من " + S.rounds.length + "</span></div>";
  }
  /* تخطي جولة ما انحسمت نتيجتها يخرجها من سقف القلوب — بلا عقوبة.
     جولة انكشفت/انحسبت (resolved) تبقى بالمقام حتى لو ضغطوا تخطي بدل التالي. */
  function skipCurrent() {
    var r = S.rounds[S.idx];
    if (r && !S.resolved) {
      S.maxHearts = Math.max(0, S.maxHearts - roundWeight(r));
      if (S.stats[r.kind]) S.stats[r.kind].max = Math.max(0, S.stats[r.kind].max - roundWeight(r));
    }
    /* السلسلة ما تنكسر بالتخطي: تخطي بطاقة ما يريّحهم ما يعاقبهم بأي شكل */
    advance();
  }
  /* تخطي/إنهاء من أدوات الجولة: البوابة أعلاه فحصت النقرة (موضع/سلسلة/
     ختم شاشة) قبل وصولها هنا، وclaim يحجز مرحلة الجولة الحالية مرة واحدة. */
  document.addEventListener("click", function (e) {
    if (!e.target || !S) return;
    if (e.target.id === "cpSkipRound") { if (!claim(screenSeq)) return; stopTimer(); skipCurrent(); }
    if (e.target.id === "cpEndSession") { if (!claim(screenSeq)) return; stopTimer(); clearResume(); home(); }
  }, true);
  /* بوابة مفاتيح: تنقّل مقصود يفك سلسلة Enter، تكرار مضغوط يُمنع، وغطاء
     الخصوصية يحصر كل المفاتيح (أرقام/أسهم/Tab/رجوع) في زر الكشف وحده. */
  document.addEventListener("keydown", function (e) {
    var cover = document.getElementById("cpCover");
    if (cover) {
      var uncover = document.getElementById("cpUncover");
      if (e.key === "Tab" || /^Arrow/.test(e.key) ||
          ((e.key === "Enter" || e.key === " ") && document.activeElement !== uncover) ||
          /^[1-4١-٤]$/.test(e.key) ||
          e.key === "Escape" || e.key === "BrowserBack" || e.key === "GoBack" || e.key === "XF86Back") {
        e.preventDefault(); e.stopPropagation();
        if (uncover) uncover.focus();
        return;
      }
    }
    if (/^Arrow/.test(e.key) || e.key === "Tab") deliberateNav = true;
    if (e.key === "Enter" || e.key === " " || /^[1-4١-٤]$/.test(e.key) ||
        e.key === "Escape" || e.key === "BrowserBack" || e.key === "GoBack" || e.key === "XF86Back") {
      lastKeyAct = { key: e.key, t: e.timeStamp, repeat: !!e.repeat,
                     el: e.target && e.target.closest ? e.target.closest("button, a[href]") : null };
      var tgt = e.target && e.target.closest ? e.target.closest("button, a[href]") : null;
      if (e.repeat && (e.key === "Enter" || e.key === " ") && tgt) {
        e.preventDefault(); e.stopPropagation();
      }
    }
  }, true);
  /* نقرة Space الأصلية عند keyup بنفس timestamp؛ تحديث مفتاح التفعيل حتى
     تُنسب النقرة لمصدرها لا لنقرة برمجية لاحقة على نفس الزر */
  document.addEventListener("keyup", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      lastKeyAct = { key: e.key, t: e.timeStamp, repeat: false,
                     el: e.target && e.target.closest ? e.target.closest("button, a[href]") : null };
    }
  }, true);
  /* أزرار الخيارات بالمفاتيح ١–٤ (ريموت/لوحة مفاتيح) — مو أثناء الكتابة
     ولا خلف غطاء الخصوصية ولا بتكرار مفتاح مضغوط */
  document.addEventListener("keydown", function (e) {
    if (!S || e.repeat || document.getElementById("cpCover") ||
        /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || "")) return;
    var map = { "1": 0, "2": 1, "3": 2, "4": 3, "١": 0, "٢": 1, "٣": 2, "٤": 3 };
    if (!(e.key in map)) return;
    var opts = app.querySelectorAll(".cp-opt:not(:disabled)");
    if (opts[map[e.key]]) {
      pendingKey = { key: e.key, t: performance.now() };
      opts[map[e.key]].click();
      pendingKey = null;
    }
  });
  /* خصوصية: إذا اختفى التبويب أثناء شاشة سرية، غطاء يخفيها لين يرجع صاحبها.
     خلف الغطاء: inert على كل الواجهة (لا نقر ولا تركيز ولا أرقام)، حصر
     تركيز في زر الكشف، وإعادة التركيز لعنصره قبل الإخفاء بعد الكشف. */
  var coverPrevFocus = null;
  var privacyScreen = false; // شاشة سرية أو موافقة جريء: تُغطى عند إخفاء التبويب/رجوع bfcache
  function showCover() {
    if (document.getElementById("cpCover")) return;
    coverPrevFocus = document.activeElement;
    var wrap = document.querySelector(".cp-wrap");
    var c = document.createElement("div");
    c.id = "cpCover"; c.className = "cp-cover";
    c.setAttribute("role", "dialog"); c.setAttribute("aria-modal", "true");
    c.setAttribute("aria-label", "الشاشة السرية مخفية");
    c.innerHTML = '<div><div class="big" aria-hidden="true">🔒</div><p>الشاشة السرية مخفية</p>' +
      '<button type="button" class="cp-btn" id="cpUncover">أنا صاحب الدور، أظهرها</button></div>';
    document.body.appendChild(c);
    if (wrap) { wrap.inert = true; wrap.setAttribute("inert", ""); wrap.setAttribute("aria-hidden", "true"); }
    var uncover = document.getElementById("cpUncover");
    uncover.dataset.cpTok = screenSeq; uncover.dataset.cpPhase = phaseId();
    uncover.focus();
    /* إزالة الغطاء انتقال عبر البوابة: نقرة ثانية بنفس الموضع لا تقع على
       خيار سري تحته، وبعد الكشف يرجع التركيز لما كان عليه قبل الإخفاء */
    uncover.onclick = function () {
      c.remove();
      if (wrap) { wrap.inert = false; wrap.removeAttribute("inert"); wrap.removeAttribute("aria-hidden"); }
      var back = coverPrevFocus; coverPrevFocus = null;
      if (back && document.contains(back) && !back.disabled) back.focus();
      else focusHead();
    };
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && (privacyScreen || (S && S.secret))) showCover();
    else if (!document.hidden) {
      var uncover = document.getElementById("cpUncover");
      if (uncover) uncover.focus();
    }
  });
  window.addEventListener("pageshow", function (e) {
    if (e.persisted && (privacyScreen || (S && S.secret))) showCover();
  });
  /* فقدان تركيز النافذة بلا إخفاء التبويب (نافذة جنب نافذة/Alt-Tab بلا
     تصغير) كان يترك السر مقروءاً؛ والرجوع من bfcache يعيد الشاشة كما هي.
     الغطاء يظهر ولا يُرفع تلقائياً عند عودة التركيز — صاحب الدور يكشفه. */
  window.addEventListener("blur", function () { if (privacyScreen || (S && S.secret)) showCover(); });

  /* ---------- شاشة البداية ---------- */
  function bankTotal(level) {
    var b = banks(level), m = moreBank(level), t = m.length;
    Object.keys(b).forEach(function (k) { t += b[k].length; });
    return t;
  }
  function home(note, presetLevel) {
    S = null; privacyScreen = false; renderScore(); stopTimer();
    /* غطاء خصوصية من جلسة انتهت لا يحبس شاشة البداية ولا يبقي inert عليها */
    var staleCover = document.getElementById("cpCover");
    if (staleCover) {
      staleCover.remove();
      var wrap0 = document.querySelector(".cp-wrap");
      if (wrap0) { wrap0.inert = false; wrap0.removeAttribute("inert"); wrap0.removeAttribute("aria-hidden"); }
      coverPrevFocus = null;
    }
    sessionSeq++;
    var tok = newScreen();
    var n = savedNames(), prefs = store("couples_prefs") || {};
    var len0 = [6, 10, 16, 24].indexOf(prefs.len) >= 0 ? prefs.len : 10;
    /* الجريء لا يُحفظ افتراضياً للجلسة التالية أبداً: أي تفضيل قديم محفوظ
       بمستوى جريء يُرحَّل لرومانسي ويُعاد كتابته، والاختيار الجريء يلزم كل مرة. */
    if (prefs.level === "bold") { prefs.level = "romantic"; store("couples_prefs", prefs); }
    var level0 = LEVELS[presetLevel] && presetLevel !== "bold" ? presetLevel
               : (LEVELS[prefs.level] && prefs.level !== "bold" ? prefs.level : "light");
    var noHearts0 = !!prefs.noHearts; /* قبل الرسم: aria-pressed الابتدائي يعكس التفضيل المحفوظ فعلاً */
    var modes = Object.keys(MODES).map(function (k) {
      var m = MODES[k];
      return '<button type="button" class="cp-mode' + (k === "mix" ? " mix" : "") + '" data-mode="' + k + '">' +
        '<span class="ic" aria-hidden="true">' + m.ic + "</span><b>" + m.name + "</b><small>" + m.desc + "</small></button>";
    }).join("");
    var seen = seenCount();
    app.innerHTML =
      '<div class="cp-hero"><p class="cp-kicker">💞 قسم الثنائي داخل «ألعاب»</p>' +
      '<h1>ألعاب <span class="en">Couples</span></h1>' +
      "<p>سهرة لاثنين بس: تخمين وذكريات وضحك وقرب. جهاز واحد يتنقل بينكم، وكل جولة تقرّبكم خطوة.</p></div>" +
      '<div class="cp-card"><h2 data-focus>مين يلعب الليلة؟</h2>' +
      (note ? '<p class="cp-sub" role="status">' + esc(note) + '</p>' : '') +
      (loadResume() ? '<div class="cp-row" style="justify-content:center">' +
        '<button type="button" class="cp-btn gold" id="cpResume">▶ كمّلوا من وين وقفتوا — الجولة ' +
        (loadResume().idx + 1) + ' من ' + loadResume().rounds.length + '</button>' +
        '<button type="button" class="cp-btn ghost sm" id="cpDiscardResume">بداية جديدة</button></div>' : '') +
      '<div class="cp-names">' +
      '<div><label for="cpN1">الاسم الأول</label><input id="cpN1" maxlength="20" autocomplete="off" placeholder="مثال: عبدالرحمن" value="' + esc(n[0]) + '"></div>' +
      '<button type="button" class="cp-swap" id="cpSwap" aria-label="تبديل الاسمين" title="تبديل الاسمين">⇄</button>' +
      '<div><label for="cpN2">الاسم الثاني</label><input id="cpN2" maxlength="20" autocomplete="off" placeholder="اسم الشريك/ة" value="' + esc(n[1]) + '"></div>' +
      "</div>" +
      '<div class="cp-len" role="group" aria-label="طول الجلسة"><span>طول الجلسة:</span>' +
      [[6, "خفيفة ٦"], [10, "سهرة ١٠"], [16, "ليلة طويلة ١٦"], [24, "ماراثون ٢٤"]].map(function (v) {
        return '<button type="button" data-len="' + v[0] + '" aria-pressed="' + (v[0] === len0) + '">' + v[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="cp-len" role="group" aria-label="مستوى القرب"><span>مستوى القرب (للبالغين، اختياري):</span>' +
      Object.keys(LEVELS).map(function (k) {
        return '<button type="button" data-level="' + k + '" aria-pressed="' + (k === level0) + '">' + LEVELS[k] + "</button>";
      }).join("") + "</div>" +
      '<p class="cp-sub" id="cpLevelNote"></p>' +
      '<div class="cp-len" role="group" aria-label="القلوب"><span>القلوب:</span>' +
      '<button type="button" id="cpHeartsOn" aria-pressed="' + !noHearts0 + '">💗 بقلوب</button>' +
      '<button type="button" id="cpHeartsOff" aria-pressed="' + noHearts0 + '">🤝 بلا قلوب</button></div>' +
      '<div class="cp-modes">' + modes + "</div>" +
      '<div class="cp-row"><a class="cp-btn gold" style="text-decoration:none" href="couples-online.html">📱 كل واحد من جهازه — غرفة برمز</a></div>' +
      (seen ? '<p class="cp-sub">🃏 ذاكرة البطاقات: ' + seen + ' بطاقة شفتوها قبل — ما تتكرر لين يخلص البنك. ' +
        '<button type="button" class="cp-link" id="cpResetSeen">تصفير الذاكرة</button></p>' : "") +
      '<p class="cp-sub">🔒 وش ينحفظ على هذا الجهاز؟ الاسمين، طول الجلسة ومستوى «خفيف/رومانسي» (الجريء ما ينحفظ افتراضياً أبداً)، ' +
      'بصمات رقمية للبطاقات المشاهدة — مو نصها ولا إجاباتكم؛ البصمة تمنع القراءة العابرة، لكن من عنده تخزين الجهاز والبنك العام يقدر يطابقها ببطاقتها. ' +
      'الإجابات السرية تعيش بذاكرة الجلسة بس ولا تُحفظ بعدها. لقطة استئناف بذاكرة هذا التبويب (جولة وقلوب وبطاقات، بلا إجابات) ' +
      'تخليكم تكملون بعد تحديث عرضي وتموت بإغلاق التبويب أو إنهاء الجلسة. أي بطاقة تقدرون تتخطونها بدون عقوبة.</p>' +
      '<div class="cp-row"><button type="button" class="cp-btn ghost sm" id="cpClearData">🧹 مسح بيانات Couples من هذا الجهاز</button></div>' +
      '<p class="cp-sub">المسح يشيل الأسماء والتفضيلات وبصمات البطاقات، واستكمال/مقعد غرفة الأونلاين بهذا التبويب. ' +
      'ما يمسح جهاز الشريك ولا سجل المتصفح ولا لقطات الشاشة، ولا يبطل دعوة سبق شاركتوها — الإبطال من «إنهاء للجميع» داخل الغرفة.</p></div>';
    var len = len0, level = level0, noHearts = noHearts0;
    function levelNote() {
      document.getElementById("cpLevelNote").textContent =
        (level === "bold" ? "🔥 المستوى الجريء: أسئلة وتحديات قرب للبالغين بتلميح ذكي وذوق راقٍ. قبل البدء بنطلب موافقة كل طرف لوحده (شاشة لكل واحد مع تمرير الجهاز)، وما ينحفظ الجريء كمستوى افتراضي للجلسة الجاية. تقدرون تتخطون أي بطاقة، وحدودكم دايمًا محترمة." :
         level === "romantic" ? "🌹 المستوى الرومانسي: كلام حلو وذكريات وقرب أكثر، مع أساس الخفيف." :
         "🌤️ الخفيف: ضحك وذكريات وقرب هادي.") +
        " بنك هالمستوى: " + bankTotal(level) + " بطاقة.";
    }
    levelNote();
    [["cpHeartsOn", false], ["cpHeartsOff", true]].forEach(function (pair) {
      document.getElementById(pair[0]).onclick = function () {
        noHearts = pair[1];
        document.getElementById("cpHeartsOn").setAttribute("aria-pressed", !noHearts);
        document.getElementById("cpHeartsOff").setAttribute("aria-pressed", noHearts);
      };
    });
    var rbtn = document.getElementById("cpResume");
    if (rbtn) rbtn.onclick = function () {
      if (!claim(tok)) return;
      var r = loadResume(); if (!r) { home(); return; }
      function go() {
        sessionSeq++;
        S = { mode: r.mode, level: r.level, names: r.names, rounds: r.rounds,
              idx: r.idx, hearts: r.hearts || 0, pts: [0, 0], timer: null, noHearts: !!r.noHearts,
              kindCount: r.kindCount || {}, stats: r.stats || {},
              streak: r.streak || 0, secret: false, maxHearts: r.maxHearts || 0 };
        renderScore(); next();
      }
      if (r.level === "bold") boldConsent(r.mode, r.rounds.length, r.names, go);
      else go();
    };
    var dbtn = document.getElementById("cpDiscardResume");
    if (dbtn) dbtn.onclick = function () { if (!claim(tok)) return; clearResume(); home(); };
    document.getElementById("cpSwap").onclick = function () {
      var a = document.getElementById("cpN1"), b = document.getElementById("cpN2"), t = a.value; a.value = b.value; b.value = t;
    };
    var rs = document.getElementById("cpResetSeen");
    if (rs) rs.onclick = function () {
      if (!claim(tok)) return;
      try { localStorage.removeItem(SEEN_KEY); localStorage.removeItem(SEEN_LEGACY_KEY); } catch (e) {}
      home("صُفّرت ذاكرة البطاقات — البطاقات ممكن تتكرر من جديد.");
    };
    var cd = document.getElementById("cpClearData");
    if (cd) cd.onclick = function () {
      if (!confirm("مسح بيانات Couples من هذا الجهاز؟ بينمسح الاسمين والتفضيلات وبصمات البطاقات واستكمال/مقعد الأونلاين بهذا التبويب. جهاز الشريك وسجل المتصفح ما ينمسحان.")) return;
      if (!claim(tok)) return;
      clearCouplesData();
      home("انمسحت بيانات Couples من هذا الجهاز. 💗");
    };
    app.querySelectorAll("[data-level]").forEach(function (b) {
      b.onclick = function () {
        level = b.dataset.level;
        app.querySelectorAll("[data-level]").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
        levelNote();
      };
    });
    app.querySelectorAll("[data-len]").forEach(function (b) {
      b.onclick = function () {
        len = +b.dataset.len;
        app.querySelectorAll("[data-len]").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
      };
    });
    app.querySelectorAll("[data-mode]").forEach(function (b) {
      b.onclick = function () {
        if (!claim(tok)) return;
        var a = document.getElementById("cpN1").value.trim() || "الأول";
        var c = document.getElementById("cpN2").value.trim() || "الثاني";
        if (a === c) c = c + " ٢";
        store("couples_names", [a, c]);
        /* يُحفظ طول الجلسة فقط مع مستوى غير جريء — الجريء اختيار كل جلسة. */
        store("couples_prefs", { len: len, level: level === "bold" ? "romantic" : level, noHearts: noHearts });
        if (level === "bold") boldConsent(b.dataset.mode, len, [a, c], function () { start(b.dataset.mode, len, [a, c], "bold", noHearts); });
        else start(b.dataset.mode, len, [a, c], level, noHearts);
      };
    });
    announce("ألعاب Couples: اختاروا الأسماء والمستوى واللعبة");
  }

  /* موافقة مستقلة من الطرفين قبل الجريء (جهاز واحد): شاشة تمرير ثم شاشة
     موافقة لكل طرف لوحده. تُسأل الجهتين دائماً حتى لو رفض الأول، فلا يُعرف
     مَن رفض؛ والرفض من أي طرف يوقف البدء بالجريء برسالة محايدة. الموافقة
     لا تُحفظ — تُطلب من جديد كل جلسة وكل «العبوا مرة ثانية». */
  function boldConsent(mode, len, names, onBothAgree) {
    var answers = [null, null];
    function ask(who) {
      privacyScreen = false;
      var ptok = newScreen();
      app.innerHTML =
        '<div class="cp-card cp-pass"><div class="big" aria-hidden="true">📱🔥</div>' +
        "<h2 data-focus>مرّروا الجهاز إلى " + esc(names[who]) + "</h2>" +
        '<p class="cp-sub">قبل المستوى الجريء، كل واحد يقرر لوحده. الشاشة الجاية خاصة بـ' + esc(names[who]) + " بس.</p>" +
        '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="cpConsentReady" data-remote-first data-nav-first>أنا ' +
        esc(names[who]) + "، جاهز/ة</button></div></div>";
      focusHead();
      var rb = document.getElementById("cpConsentReady");
      rb.disabled = true; setTimeout(function () { rb.disabled = false; }, 650);
      rb.onclick = function () {
        if (!claim(ptok)) return;
        privacyScreen = true; // قرار الموافقة خاص بصاحبه: غطاء عند إخفاء التبويب
        var ctok = newScreen();
        app.innerHTML =
          '<div class="cp-card"><span class="cp-tag">🔥 موافقة — ' + esc(names[who]) + " بس</span>" +
          '<h2 class="cp-q" data-focus>توافق على المستوى الجريء الليلة؟</h2>' +
          '<p class="cp-sub">أسئلة وتحديات قرب للبالغين بتلميح ذكي. بضغطك «أوافق» أنت تقرّ إنك بالغ/ة وموافق/ة على هالمستوى الليلة. تقدر تتخطى أي بطاقة بدون عقوبة ولا تنكسر سلسلتكم، ' +
          "وتقدر توقف الجلسة بأي وقت، وحدودك محترمة دايمًا. قرارك ما يظهر لشريكك: بنسأله لوحده بعدك، " +
          "والجريء ما يبدأ إلا بموافقتكم الاثنين.</p>" +
          '<div class="cp-row"><button type="button" class="cp-btn" id="cpConsentYes">✅ أنا بالغ/ة وأوافق على الجريء</button>' +
          '<button type="button" class="cp-btn ghost" id="cpConsentNo">لا، أفضّل مستوى ثاني</button></div></div>';
        focusHead();
        function decide(v) {
          if (!claim(ctok)) return;
          answers[who] = v;
          if (who === 0) ask(1);
          else if (answers[0] && answers[1]) onBothAgree();
          else home("ما اكتملت موافقة الطرفين على الجريء، فما بدأنا به — اختاروا مستوى ثاني وكمّلوا سهرتكم. 💗", "romantic");
        }
        document.getElementById("cpConsentYes").onclick = function () { decide(true); };
        document.getElementById("cpConsentNo").onclick = function () { decide(false); };
      };
    }
    ask(0);
  }

  /* تركيبة المستويات موحّدة مع couples-online.js حرفياً (نفس البنوك لكل نوع):
     خفيف = الأساسي فقط، رومانسي = الأساسي + الرومانسي، جريء = الجريء + الرومانسي بلا أساسي. */
  var BANK_KINDS = ["guess", "either", "talk", "challenge", "scenario", "draw", "coop", "fast"];
  /* بطاقة مشوّهة الشكل (تحرير لوحة محتوى لا يعرف أنماط 2.10 فيحوّلها
     نصاً، أو بيانات تالفة) تُستبعد قبل اللعب بدل كسر الجولة منتصفها. */
  function validCard(kind, x) {
    var str = function (v) { return typeof v === "string" && !!v.trim(); };
    if (kind === "guess" || kind === "scenario")
      return Array.isArray(x) && str(x[0]) && Array.isArray(x[1]) && x[1].length === 4 &&
        x[1].every(str) && new Set(x[1]).size === 4;
    if (kind === "either" || kind === "fast")
      return Array.isArray(x) && x.length === 2 && str(x[0]) && str(x[1]) && x[0] !== x[1];
    if (kind === "talk") return Array.isArray(x) && str(x[0]) && str(x[1]);
    if (kind === "challenge" || kind === "coop")
      return Array.isArray(x) && str(x[0]) && x[1] >= 15 && x[1] <= 180;
    if (kind === "draw")
      return Array.isArray(x) && str(x[0]) && Array.isArray(x[1]) && x[1].length === 3 &&
        x[1].every(str) && x[1].indexOf(x[0]) < 0 && new Set(x[1]).size === 3;
    return str(x); /* more */
  }
  function banks(level) {
    var L = window.COUPLES_LEVELS || {}, b = {};
    BANK_KINDS.forEach(function (k) {
      b[k] = (D[k] || []).slice();
      if (level === "romantic" && L.romantic) b[k] = b[k].concat(L.romantic[k] || []);
      else if (level === "bold" && L.bold && L.romantic) b[k] = (L.bold[k] || []).concat(L.romantic[k] || []);
      b[k] = b[k].filter(function (x) { return validCard(k, x); });
    });
    return b;
  }
  /* «مين أكثر؟» جهاز واحد فقط — نفس تركيبة المستويات، خارج banks() الموحّدة مع الأونلاين */
  function moreBank(level) {
    var L = window.COUPLES_LEVELS || {}, out;
    if (level === "romantic" && L.romantic) out = (D.more || []).concat(L.romantic.more || []);
    else if (level === "bold" && L.bold && L.romantic) out = (L.bold.more || []).concat(L.romantic.more || []);
    else out = (D.more || []).slice();
    return out.filter(function (x) { return validCard("more", x); });
  }
  function toRound(kind, x) {
    if (kind === "guess") return { kind: kind, q: x[0], opts: shuffle(x[1]) };
    if (kind === "either") return { kind: kind, opts: shuffle(x) };
    if (kind === "talk") return { kind: kind, tag: x[0], q: x[1] };
    if (kind === "challenge" || kind === "coop") return { kind: kind, q: x[0], secs: x[1] };
    if (kind === "scenario") return { kind: kind, q: x[0], opts: shuffle(x[1]) };
    if (kind === "draw") return { kind: kind, word: x[0], opts: shuffle([x[0]].concat(x[1])) };
    if (kind === "fast") return { kind: kind, opts: shuffle(x) };
    return { kind: kind, q: x };
  }
  function buildRounds(mode, len, level) {
    var b = banks(level); b.more = moreBank(level);
    var seen = seenMap(), out = [], i;
    if (mode !== "mix") {
      out = pick(mode, b[mode], len, seen).map(function (x) { return toRound(mode, x); });
    } else {
      var order = ["guess", "either", "scenario", "talk", "draw", "more", "fast", "challenge", "coop"], counts = {};
      for (i = 0; i < len; i++) counts[order[i % order.length]] = (counts[order[i % order.length]] || 0) + 1;
      var pools = {};
      order.forEach(function (k) { pools[k] = pick(k, b[k], counts[k] || 0, seen).map(function (x) { return toRound(k, x); }); });
      for (i = 0; out.length < len; i++) {
        var k2 = order[i % order.length];
        if (pools[k2].length) out.push(pools[k2].shift());
        if (i > len * 6) break;
      }
    }
    store(SEEN_KEY, seen);
    return out;
  }

  function start(mode, len, names, level, noHearts) {
    sessionSeq++;
    S = { mode: mode, level: level || "light", names: names, rounds: buildRounds(mode, len, level), idx: 0,
          hearts: 0, pts: [0, 0], timer: null, kindCount: {}, stats: {}, streak: 0, secret: false, maxHearts: 0, noHearts: !!noHearts };
    S.maxHearts = S.rounds.reduce(function (a, r) { return a + roundWeight(r); }, 0);
    S.rounds.forEach(function (r) {
      S.stats[r.kind] = S.stats[r.kind] || { hearts: 0, max: 0 };
      S.stats[r.kind].max += roundWeight(r);
    });
    renderScore(); saveResume(); next();
  }
  function stopTimer() { if (S && S.timer) { clearInterval(S.timer); S.timer = null; } }
  function addHearts(n) { if (S.noHearts) return; var add = Math.max(0, Math.min(n, S.maxHearts - S.hearts)); S.hearts += add; var k = S.rounds[S.idx].kind; if (S.stats[k]) S.stats[k].hearts += add; } // قلوب إكمال بسقف الجلسة
  function next() {
    stopTimer();
    if (S.idx >= S.rounds.length) return end();
    var r = S.rounds[S.idx]; S.resolved = false; S.secret = false; privacyScreen = false;
    S.kindCount[r.kind] = (S.kindCount[r.kind] || 0); S.subject = S.kindCount[r.kind] % 2; S.kindCount[r.kind]++; // تناوب عادل داخل كل نوع لعبة حتى في «ليلة كاملة»
    announce("الجولة " + (S.idx + 1) + " من " + S.rounds.length + ": " + MODES[r.kind].name);
    ({ guess: guessSecret, either: eitherSecret, more: moreSecret, talk: talkWrite, challenge: challengeCard, scenario: scenarioSecret, draw: drawSecret, coop: challengeCard, fast: fastSecret })[r.kind](r);
  }
  function advance() { S.idx++; renderScore(); saveResume(); next(); }

  function passScreen(toIdx, note, cb) {
    S.secret = false; privacyScreen = false;
    var tok = newScreen();
    app.innerHTML = progress() +
      '<div class="cp-card cp-pass"><div class="big" aria-hidden="true">📱💗</div>' +
      "<h2 data-focus>مرّروا الجهاز إلى " + esc(S.names[toIdx]) + "</h2>" +
      '<p class="cp-sub">' + esc(note) + "</p>" +
      '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="cpReady" data-remote-first data-nav-first>أنا ' +
      esc(S.names[toIdx]) + "، جاهز/ة</button></div></div>";
    focusHead();
    var rb = document.getElementById("cpReady"); rb.disabled = true; setTimeout(function () { rb.disabled = false; }, 650);
    rb.onclick = function () { if (claim(tok)) cb(); };
  }
  function secretCard(tag, inner) {
    S.secret = true; privacyScreen = true;
    newScreen();
    app.innerHTML = progress() + '<div class="cp-card"><span class="cp-tag">' + esc(tag) + "</span>" + inner + "</div>";
    focusHead();
  }
  function optButtons(opts) {
    return '<div class="cp-opts">' + opts.map(function (o, i) {
      return '<button type="button" class="cp-opt" data-i="' + i + '"><span class="cp-key" aria-hidden="true">' + (i + 1) + "</span>" + esc(o) + "</button>";
    }).join("") + "</div>";
  }
  function nextRow() {
    return '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="cpNext">الجولة اللي بعدها ←</button></div>';
  }
  function wireNext() {
    var tok = newScreen(); // شاشة كشف جديدة بمعرّف جديد: زر «التالي» يُحجز مرة واحدة
    /* claim عطّل كل أزرار الشاشة السرية ومنها أدوات الجولة؛ الكشف شاشة
       جديدة فتُعاد الأدوات (تخطي/إنهاء) بدل بقائها ميتة حتى الجولة التالية */
    ["cpSkipRound", "cpEndSession"].forEach(function (id) {
      var b = document.getElementById(id); if (b) b.disabled = false;
    });
    document.getElementById("cpNext").onclick = function () { if (claim(tok)) advance(); };
    focusHead();
  }

  /* ---------- من يعرف الثاني أكثر؟ ---------- */
  function guessSecret(r) {
    var me = S.subject, other = 1 - me;
    passScreen(me, "بتجاوب عن نفسك سرًّا، و" + S.names[other] + " بيخمّن إجابتك.", function () {
      secretCard("💘 سرّي — " + S.names[me] + " بس",
        '<h2 class="cp-q" data-focus>' + esc(r.q) + '</h2><p class="cp-sub">اختر إجابتك الحقيقية، ولا تخلي ' + esc(S.names[other]) + " يشوف.</p>" + optButtons(r.opts));
      var tok = screenSeq;
      app.querySelectorAll(".cp-opt").forEach(function (b) {
        b.onclick = function () { if (claim(tok)) guessGuess(r, +b.dataset.i); };
      });
    });
  }
  function guessGuess(r, secret) {
    var me = S.subject, other = 1 - me;
    passScreen(other, "خمّن إجابة " + S.names[me] + "… تعرفه زين؟", function () {
      secretCard("💘 دور " + S.names[other] + " يخمّن",
        '<h2 class="cp-q" data-focus>وش إجابة ' + esc(S.names[me]) + "؟<br>" + esc(r.q) + "</h2>" + optButtons(r.opts));
      var tok = screenSeq;
      app.querySelectorAll(".cp-opt").forEach(function (b) {
        b.onclick = function () {
          if (!claim(tok)) return;
          var pickI = +b.dataset.i, ok = pickI === secret; S.resolved = true; S.secret = false; privacyScreen = false;
          if (ok) { addHearts(1); S.streak++; } else S.streak = 0;
          renderScore();
          /* كشف مفسَّر بلا تمييز مزدوج: شارة نصية على الصح/التخمين،
             وإسقاط تركيز الزر المضغوط حتى لا يبقى إطار ذهبي ملتبس (09 ٦) */
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
          app.querySelectorAll(".cp-opt").forEach(function (x) {
            var i = +x.dataset.i;
            x.disabled = true;
            if (i === secret) {
              x.classList.add("right");
              x.insertAdjacentHTML("beforeend", '<span class="cp-mark">✓ إجابة ' + esc(S.names[me]) + "</span>");
            } else if (i === pickI) {
              x.classList.add("wrong");
              x.insertAdjacentHTML("beforeend", '<span class="cp-mark">تخمينك</span>');
            } else x.classList.add("dim");
          });
          app.querySelector(".cp-card").insertAdjacentHTML("beforeend",
            '<p class="cp-verdict">' + (ok ? "🎯 عرفته! قلب لكم 💗" + (S.streak >= 2 ? " 🔥 سلسلة " + S.streak : "")
                                            : "🙈 لا… إجابة " + esc(S.names[me]) + " كانت: " + esc(r.opts[secret])) + "</p>" +
            '<p class="cp-sub" style="text-align:center">' + (ok ? "معرفة حقيقية، مو حظ." : "اسأله/ا ليه اختار هذي — هنا تبدأ السالفة الحلوة.") + "</p>" + nextRow());
          wireNext();
        };
      });
    });
  }

  /* ---------- هذا ولا ذاك؟ / مين أكثر؟ (اختيار سري ثنائي مشترك) ---------- */
  function duoSecret(r, tag, title, opts, reveal) {
    var first = S.subject, second = 1 - first, picks = [null, null];
    function ask(who) {
      passScreen(who, "اختر اللي تفضّله فعلًا، سرًّا عن شريكك.", function () {
        secretCard(tag + " سرّي — " + S.names[who] + " بس",
          '<h2 class="cp-q" data-focus style="text-align:center">' + esc(title) + '</h2><div class="cp-big">' +
          opts.map(function (o, i) {
            return '<button type="button" class="cp-opt" data-i="' + i + '"><span class="cp-key" aria-hidden="true">' + (i + 1) + "</span>" + esc(o) + "</button>";
          }).join("") + "</div>");
        var tok = screenSeq;
        app.querySelectorAll(".cp-opt").forEach(function (b) {
          b.onclick = function () {
            if (!claim(tok)) return;
            picks[who] = +b.dataset.i;
            if (who === first) ask(second); else reveal(picks);
          };
        });
      });
    }
    ask(first);
  }
  function duoReveal(r, picks, labels, matchTxt, diffTxt, hintMatch, hintDiff) {
    S.resolved = true; S.secret = false; privacyScreen = false;
    var neutral = picks[0] < 0 || picks[1] < 0; // انتهاء وقت «سريع»: لا تطابق ولا كسر سلسلة
    var match = !neutral && picks[0] === picks[1];
    if (match) { addHearts(2); S.streak++; } else if (!neutral) S.streak = 0;
    renderScore();
    app.innerHTML = progress() + '<div class="cp-card">' +
      '<h2 class="cp-verdict" data-focus>' + (match ? matchTxt : diffTxt) + "</h2>" +
      '<div class="cp-reveal">' +
      "<div><b>" + esc(S.names[0]) + "</b><p>" + esc(picks[0] < 0 ? "ما اختار بالوقت — ولا يهم" : labels[picks[0]]) + "</p></div>" +
      "<div><b>" + esc(S.names[1]) + "</b><p>" + esc(picks[1] < 0 ? "ما اختار بالوقت — ولا يهم" : labels[picks[1]]) + "</p></div></div>" +
      '<p class="cp-sub" style="text-align:center;margin-top:12px">' + (neutral ? "الوقت خلص قبل اختيار واحد منكم — الجولة الجاية على مهلكم." : match ? hintMatch : hintDiff) + "</p>" +
      (S.noHearts ? "" : '<p class="cp-sub" style="text-align:center">' + (match ? "التطابق = قلبان (+٢)." : "الاختلاف = بلا قلوب هالجولة، وبلا عقوبة.") + "</p>") + nextRow() + "</div>";
    wireNext();
  }
  function eitherSecret(r) {
    duoSecret(r, "⚖️", "هذا… ولا ذاك؟", r.opts, function (picks) {
      duoReveal(r, picks, r.opts, "💗 تطابقتوا! قلبان", "🌗 اختلفتوا… وهذي سالفة حلوة",
        "نفس الذوق، نفس الموجة.", "كل واحد يقول ليه اختار خياره بدقيقة — يمكن تقنعون بعض.");
    });
  }
  function moreSecret(r) {
    duoSecret(r, "👉", r.q, S.names, function (picks) {
      duoReveal(r, picks, S.names, "👉 اتفقتوا على نفس الشخص! قلبان", "🤔 كل واحد شايفها غير…",
        "تعرفون بعض زين، حتى بنقاط الضعف اللطيفة.", "دافعوا عن اختياركم بضحكة — مين حجته أقوى؟");
    });
  }

  function scenarioSecret(r) {
    duoSecret(r, "🎬", r.q, r.opts, function (picks) {
      duoReveal(r, picks, r.opts, "🎬 نفس الرد! قلبان", "🎬 ردود مختلفة… سالفة حلوة",
        "تواجهون المواقف بنفس الروح.", "كل واحد يشرح ليه اختار رده — يمكن تقنعون بعض.");
    });
  }
  /* سريع: ٧ ثوانٍ لكل طرف؛ انتهاء الوقت اختيار محايد (-1) لا يكسر سلسلة
     ولا يُحرج أحدًا. المؤقت يُلغى عند الاختيار/التخطي/الإنهاء. */
  function fastSecret(r) {
    var first = S.subject, second = 1 - first, picks = [null, null];
    function ask(who) {
      passScreen(who, "سبع ثوانٍ بس تختار سرًّا — أول ما يخطر ببالك.", function () {
        secretCard("⚡ سريع — " + S.names[who] + " بس",
          '<h2 class="cp-q" data-focus style="text-align:center">أول اختيار يخطر ببالك؟</h2>' +
          '<div class="cp-timer" id="cpFastTimer" role="timer" aria-label="الثواني المتبقية">7</div><div class="cp-big">' +
          r.opts.map(function (o, i) {
            return '<button type="button" class="cp-opt" data-i="' + i + '"><span class="cp-key" aria-hidden="true">' + (i + 1) + "</span>" + esc(o) + "</button>";
          }).join("") + "</div>");
        var tok = screenSeq, deadline = Date.now() + 7000, el = document.getElementById("cpFastTimer");
        function finish(v) {
          stopTimer();
          if (tok !== screenSeq || !S || S.rounds[S.idx] !== r) return;
          picks[who] = v;
          if (who === first) ask(second);
          else duoReveal(r, picks, r.opts, "⚡ نفس الاختيار بسرعة! قلبان", "⚡ اخترتوا غير… بسرعة بعد",
            "نفس الغريزة، نفس الموجة.", "الاختلاف السريع يكشف الذوق الحقيقي — اسألوا بعض ليه.");
        }
        stopTimer();
        S.timer = setInterval(function () {
          var left = Math.ceil((deadline - Date.now()) / 1000);
          if (el) el.textContent = Math.max(0, left);
          if (left <= 0) finish(-1);
        }, 200);
        app.querySelectorAll(".cp-opt").forEach(function (b) {
          b.onclick = function () { if (claim(tok)) finish(+b.dataset.i); };
        });
      });
    }
    ask(first);
  }
  /* رسم: الكلمة سرية عند الراسم، والرسمة تعيش بذاكرة الشاشة فقط
     (dataURL بمتغير محلي) — لا تُحفظ ولا تُرسل لأي وسيط/خادم. */
  function drawSecret(r) {
    var drawer = S.subject, guesser = 1 - drawer;
    passScreen(drawer, "بترسم كلمة سرية، و" + S.names[guesser] + " بيخمّنها من رسمتك.", function () {
      secretCard("🎨 كلمتك السرية — " + S.names[drawer] + " بس",
        '<h2 class="cp-q" data-focus style="text-align:center">ارسم: ' + esc(r.word) + "</h2>" +
        '<canvas id="cpDraw" width="640" height="420" style="width:100%;max-width:640px;height:auto;background:#fff;border-radius:14px;touch-action:none;display:block;margin:0 auto" aria-label="لوحة رسم"></canvas>' +
        '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn ghost" id="cpDrawClear">مسح الرسمة</button>' +
        '<button type="button" class="cp-btn" id="cpDrawDone">خلصت، مرّر الجهاز</button></div>');
      var tok = screenSeq, cv = document.getElementById("cpDraw"), ctx = cv.getContext("2d");
      ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#1f2430";
      var drawing = false, last = null;
      function pos(e) {
        var rect = cv.getBoundingClientRect();
        return { x: (e.clientX - rect.left) * cv.width / rect.width, y: (e.clientY - rect.top) * cv.height / rect.height };
      }
      cv.addEventListener("pointerdown", function (e) { drawing = true; last = pos(e); try { cv.setPointerCapture(e.pointerId); } catch (err) {} });
      cv.addEventListener("pointermove", function (e) {
        if (!drawing) return;
        var p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p;
      });
      ["pointerup", "pointercancel"].forEach(function (t) { cv.addEventListener(t, function () { drawing = false; }); });
      document.getElementById("cpDrawClear").onclick = function () { ctx.clearRect(0, 0, cv.width, cv.height); };
      document.getElementById("cpDrawDone").onclick = function () {
        if (!claim(tok)) return;
        var img = cv.toDataURL("image/png"); // ذاكرة فقط، تموت مع الجولة
        passScreen(guesser, "شوف رسمة " + S.names[drawer] + " وخمّن الكلمة.", function () {
          secretCard("🎨 وش رسم " + S.names[drawer] + "؟",
            '<img alt="رسمة شريكك" src="' + img + '" style="width:100%;max-width:640px;height:auto;background:#fff;border-radius:14px;display:block;margin:0 auto">' +
            '<h2 class="cp-q" data-focus style="text-align:center">وش الكلمة؟</h2>' + optButtons(r.opts));
          var gtok = screenSeq;
          app.querySelectorAll(".cp-opt").forEach(function (b) {
            b.onclick = function () {
              if (!claim(gtok)) return;
              var ok = r.opts[+b.dataset.i] === r.word;
              S.resolved = true; S.secret = false; privacyScreen = false;
              if (ok) { addHearts(1); S.streak++; } else S.streak = 0;
              renderScore();
              app.innerHTML = progress() + '<div class="cp-card">' +
                '<h2 class="cp-verdict" data-focus>' + (ok ? "🎨 عرفها من الرسمة! قلب لكم 💗" : "🙈 الكلمة كانت: " + esc(r.word)) + "</h2>" +
                '<img alt="الرسمة" src="' + img + '" style="width:100%;max-width:640px;height:auto;background:#fff;border-radius:14px;display:block;margin:0 auto">' +
                '<p class="cp-sub" style="text-align:center">' + (ok ? "رسمة واضحة وتخمين أذكى." : "الرسمة بريئة… غالبًا.") + "</p>" + nextRow() + "</div>";
              wireNext();
            };
          });
        });
      };
    });
  }

  /* ---------- ذكريات وحوار ---------- */
  function talkWrite(r) {
    var first = S.subject, second = 1 - first, answers = ["", ""];
    function ask(who) {
      passScreen(who, "جاوب على السؤال سرًّا، وبعدين نكشف الإجابتين مع بعض.", function () {
        secretCard("💬 " + r.tag + " — " + S.names[who],
          '<h2 class="cp-q" data-focus>' + esc(r.q) + "</h2>" +
          '<label class="cp-sr" for="cpWrite">إجابتك السرية</label>' +
          '<textarea class="cp-write" id="cpWrite" maxlength="400" autocomplete="off" spellcheck="false" placeholder="اكتب إجابتك هنا… أو اتركها فاضية وقولها بصوت وقت الكشف"></textarea>' +
          '<p class="cp-sub cp-count"><span id="cpCount">0</span>/400</p>' +
          '<div class="cp-row"><button type="button" class="cp-btn" id="cpDone" data-remote-never>خلصت، مرّر الجهاز</button>' +
          '<button type="button" class="cp-btn ghost" id="cpVoice" data-remote-never>🎙️ بقولها بصوت</button></div>');
        var tok = screenSeq;
        var ta = document.getElementById("cpWrite"); ta.focus();
        ta.oninput = function () { document.getElementById("cpCount").textContent = ta.value.length; };
        document.getElementById("cpDone").onclick = function () {
          if (!claim(tok)) return;
          answers[who] = ta.value.trim() || "🎙️ (بيقولها بصوت)";
          if (who === first) ask(second); else talkReveal(r, answers);
        };
        document.getElementById("cpVoice").onclick = function () {
          if (!claim(tok)) return;
          answers[who] = "🎙️ (بيقولها بصوت)";
          if (who === first) ask(second); else talkReveal(r, answers);
        };
      });
    }
    ask(first);
  }
  function talkReveal(r, answers) {
    /* انكشفت الإجابتان: الجولة انحسبت مثل كشف guess/either، فتخطي التقييم
       بعد الكشف ما يخرجها من سقف القلوب. التخطي قبل الكشف (أثناء
       الكتابة) يبقى بلا عقوبة ويخرج من المقام. */
    S.resolved = true;
    S.secret = false; privacyScreen = false;
    var tok = newScreen();
    app.innerHTML = progress() + '<div class="cp-card"><span class="cp-tag">💬 ' + esc(r.tag) + "</span>" +
      '<h2 class="cp-q" data-focus>' + esc(r.q) + '</h2><div class="cp-reveal">' +
      "<div><b>" + esc(S.names[0]) + "</b><p>" + esc(answers[0]) + "</p></div>" +
      "<div><b>" + esc(S.names[1]) + "</b><p>" + esc(answers[1]) + "</p></div></div>" +
      '<p class="cp-sub" style="margin-top:14px">خذوا وقتكم بالسوالف، ثم قيّموا قرب إجاباتكم:</p>' +
      '<div class="cp-row">' +
      '<button type="button" class="cp-btn" data-rate="2">💗 نفس الفكرة (+٢)</button>' +
      '<button type="button" class="cp-btn gold" data-rate="1">🌤️ قريبين (+١)</button>' +
      '<button type="button" class="cp-btn ghost" data-rate="0">🌗 مختلفين تمامًا</button></div></div>';
    focusHead();
    app.querySelectorAll("[data-rate]").forEach(function (b) {
      b.onclick = function () { if (!claim(tok)) return; S.resolved = true; addHearts(+b.dataset.rate); advance(); };
    });
  }

  /* ---------- تحديات ---------- */
  function challengeCard(r) {
    S.secret = false; privacyScreen = false;
    var tok = newScreen();
    app.innerHTML = progress() + '<div class="cp-card"><span class="cp-tag">' + (r.kind === "coop" ? "🤝 تعاون — بلا قلوب" : "🎭 تحدي الثنائي") + '</span>' +
      '<h2 class="cp-q" data-focus>' + esc(r.q) + '</h2><div class="cp-timer" id="cpTimer" role="timer" aria-label="الوقت المتبقي بالثواني">' + r.secs + "</div>" +
      '<div class="cp-row" style="justify-content:center">' +
      '<button type="button" class="cp-btn" id="cpStart">▶ ابدأ المؤقت</button>' +
      '<button type="button" class="cp-btn ghost" id="cpPause" disabled>⏸️ إيقاف</button>' +
      '<button type="button" class="cp-btn ghost" id="cpPlus">+١٥ ث</button>' +
      '<button type="button" class="cp-btn gold" id="cpDid">' + (r.kind === "coop" ? "✅ خلصنا معًا" : "✅ سويناها!") + '</button>' +
      '<button type="button" class="cp-btn ghost" id="cpSkip">تخطي</button></div></div>';
    focusHead();
    /* مؤقت بموعد نهائي لا بعدّ تنازلي: إخفاء التبويب يخنق setInterval
       فيمتد الوقت فعلياً؛ الموعد يجعل المتبقي زمناً حقيقياً مهما تأخر tick */
    var remainMs = r.secs * 1000, deadline = 0, el = document.getElementById("cpTimer");
    var startBtn = document.getElementById("cpStart"), pauseBtn = document.getElementById("cpPause");
    function leftSec() { return Math.max(0, Math.ceil((S.timer ? deadline - Date.now() : remainMs) / 1000)); }
    function paint() {
      var left = leftSec();
      el.textContent = left;
      el.classList.toggle("urgent", left <= 5 && left > 0);
    }
    function tick() {
      paint();
      if (deadline - Date.now() <= 0) {
        remainMs = 0; stopTimer(); el.textContent = "⏰ خلص الوقت!"; el.classList.remove("urgent");
        pauseBtn.disabled = true; startBtn.disabled = false; startBtn.textContent = "↻ من جديد";
        announce("خلص وقت التحدي");
        try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
      }
    }
    function run() { deadline = Date.now() + remainMs; stopTimer(); S.timer = setInterval(tick, 250); paint(); }
    startBtn.onclick = function () {
      if (remainMs <= 0) remainMs = r.secs * 1000;
      run();
      startBtn.disabled = true; startBtn.textContent = "⏳ يمشي…"; pauseBtn.disabled = false; pauseBtn.textContent = "⏸️ إيقاف";
    };
    pauseBtn.onclick = function () {
      if (S.timer) { remainMs = Math.max(0, deadline - Date.now()); stopTimer(); paint(); pauseBtn.textContent = "▶️ كمّل"; }
      else { run(); pauseBtn.textContent = "⏸️ إيقاف"; }
    };
    document.getElementById("cpPlus").onclick = function () {
      remainMs += 15000; if (S.timer) deadline += 15000; paint();
    };
    document.getElementById("cpDid").onclick = function () {
      if (!claim(tok)) return;
      S.resolved = true; addHearts(1);
      if (window.ALAAB_AUDIO) ALAAB_AUDIO.play("score", { source: "couples" });
      advance();
    };
    document.getElementById("cpSkip").onclick = function () { if (claim(tok)) skipCurrent(); }; // تخطي التحدي يخرج من سقف القلوب مثل تخطي الجولة
  }

  /* ---------- النهاية ---------- */
  function end() {
    stopTimer(); clearResume(); S.secret = false; privacyScreen = false;
    /* حدث انتهاء فعلي لمنظّم الجلسة (2.04): يُبث عند شاشة النهاية فقط،
       لا عند الخروج المبكر. Couples لا تحمّل majlis.js فتبث الرسالة الخام. */
    try { if (window.parent !== window) window.parent.postMessage({ majlis: { alaabFinish: { v: 1, game: "cp", at: Date.now() } } }, "*"); } catch (e) {}
    if (window.ALAAB_AUDIO) ALAAB_AUDIO.play("finish", { source: "couples" });
    var tok = newScreen();
    var maxHearts = S.maxHearts; // سقف قلوب الإكمال لهذه الجلسة
    var played = maxHearts > 0;
    var title = S.noHearts ? "🤝 سهرة بلا قلوب — بس قرب" : !played ? "🌙 سهرة خفيفة" : S.hearts >= maxHearts * 0.8 ? "💞 ثنائي على نفس الموجة" :
                S.hearts >= maxHearts * 0.55 ? "💗 قربكم يبان" :
                S.hearts >= maxHearts * 0.3 ? "🌤️ بداية حلوة لمعرفة أعمق" : "🌱 كل اختلاف سالفة تنتظركم";
    var heartsRow = !played ? "🌙" : "💗".repeat(Math.max(1, Math.min(10, S.hearts)));
    var breakdown = Object.keys(S.stats).filter(function (k) { return S.stats[k].max > 0; }).map(function (k) {
      return "<span>" + MODES[k].ic + " " + MODES[k].name + ": " + S.stats[k].hearts + " 💗</span>";
    }).join("");
    app.innerHTML =
      '<div class="cp-hero"><p class="cp-kicker">خلصت السهرة</p><h1 data-focus>' + esc(title) + "</h1></div>" +
      '<div class="cp-card cp-end"><div class="hearts" aria-hidden="true">' + heartsRow + "</div>" +
      (S.noHearts
        ? '<p class="cp-q">لعبتم بلا قلوب مثل ما اخترتم — النتيجة هي السوالف.</p>'
        : !played
        ? '<p class="cp-q">ما انلعبت جولة محسوبة الليلة — تخطيتوا الكل، فما فيه قلوب.</p>'
        : '<p class="cp-q">قلوبكم الليلة: ' + S.hearts + " قلب</p>") +
      (!S.noHearts && breakdown ? '<div class="cp-stats cp-breakdown">' + breakdown + "</div>" : "") +
      '<p class="cp-sub">القلوب للذكرى، وأهم نتيجة: السوالف اللي فتحتها اللعبة.</p>' +
      '<div class="cp-row" style="justify-content:center">' +
      '<button type="button" class="cp-btn" id="cpAgain">🔁 العبوا مرة ثانية</button>' +
      '<button type="button" class="cp-btn gold" id="cpCopy">📋 انسخوا النتيجة</button>' +
      '<button type="button" class="cp-btn ghost" id="cpHome">اختيار لعبة ثانية</button>' +
      '<a class="cp-btn ghost" data-home style="text-decoration:none" href="index.html">🎮 كل الألعاب</a></div>' +
      '<p class="cp-sub" id="cpCopied" aria-live="polite"></p></div>';
    focusHead(); announce("خلصت السهرة: " + title);
    var mode = S.mode, len = S.rounds.length, names = S.names, level = S.level, noHearts = !!S.noHearts;
    var summary = "💞 ألعاب Couples — " + names[0] + " و" + names[1] + "\n" +
      MODES[mode].ic + " " + MODES[mode].name + " · " + LEVELS[level] + " · " + len + " جولة\n" +
      title + (noHearts ? "" : " — قلوبنا " + S.hearts + " قلب");
    document.getElementById("cpAgain").onclick = function () {
      if (!claim(tok)) return;
      if (level === "bold") boldConsent(mode, len, names, function () { start(mode, len, names, "bold", noHearts); });
      else start(mode, len, names, level, noHearts);
    };
    document.getElementById("cpHome").onclick = function () { if (claim(tok)) home(); };
    document.getElementById("cpCopy").onclick = function () {
      var done = function () { document.getElementById("cpCopied").textContent = "✅ اننسخت النتيجة — الصقوها وين ما تحبون."; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summary).then(done, function () { fallback(); });
      } else fallback();
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = summary; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); }
        catch (e) { document.getElementById("cpCopied").textContent = summary; }
        ta.remove();
      }
    };
    renderScore();
  }

  function wireHomeLinks() {
    (document.querySelectorAll ? document.querySelectorAll("a[data-home]") : []).forEach(function (a) {
      a.onclick = function (e) {
        if (window.parent !== window) { e.preventDefault(); window.parent.postMessage({ majlis: "home" }, "*"); }
      };
    });
  }
  /* الرجوع انتقال عبر البوابة (نفس العنصر/الموضع/السلسلة) مثل غيره */
  if (backEl) backEl.onclick = function () { stopTimer(); clearResume(); home(); };
  wireHomeLinks();
  home();
})();
