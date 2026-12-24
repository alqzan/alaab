/* ألعاب Couples — محرك اللعب الثنائي على جهاز واحد (تمرير الجهاز بين الشريكين)
   الأنماط: تخمين، هذا ولا ذاك، مين أكثر؟، ذكريات وحوار، تحديات، ليلة كاملة.
   المستويات: خفيف (أساسي) / رومانسي (أساسي+رومانسي) / جريء (جريء+رومانسي).
   ذاكرة «شوهدت» محلية تمنع تكرار البطاقات بين الجلسات لين يخلص البنك. */
(function () {
  "use strict";
  var D = window.COUPLES_DATA;
  var app = document.getElementById("cpApp");
  var scoreEl = document.getElementById("cpScore");
  var backEl = document.getElementById("cpBack");
  var statusEl = document.querySelector("[data-alaab-status]");
  var MODES = {
    guess: { ic: "💘", name: "من يعرف الثاني أكثر؟", desc: "واحد يجاوب عن نفسه سرًّا، والثاني يخمّن إجابته. كل تخمين صح يقربكم أكثر." },
    either: { ic: "⚖️", name: "هذا ولا ذاك؟", desc: "كل واحد يختار سرًّا بين خيارين… إذا تطابقتوا: قلبا توافق (+٢) ونقطة لكل واحد، وإذا اختلفتوا: بلا قلوب." },
    more: { ic: "👉", name: "مين أكثر؟", desc: "عبارة وحدة، وكل واحد يشير سرًّا لمين تنطبق عليه أكثر. إذا اتفقتوا على نفس الشخص: قلبا توافق (+٢) ونقطة لكل واحد." },
    talk: { ic: "💬", name: "ذكريات وحوار", desc: "أسئلة قرب وذكريات وامتنان. اكتبوا سرًّا أو قولها بصوت، ثم اكشفوا وقارنوا." },
    challenge: { ic: "🎭", name: "تحديات الثنائي", desc: "تحديات مرحة بمؤقت: تقليد، تمثيل، ضحك، وذكريات سريعة." },
    mix: { ic: "🌙", name: "ليلة كاملة", desc: "مزيج من كل الألعاب الخمس بالتناوب — سهرة ثنائية متكاملة من أولها لآخرها." }
  };
  var LEVELS = { light: "🌤️ خفيف", romantic: "🌹 رومانسي", bold: "🔥 جريء" };
  var S = null; // حالة الجلسة
  /* قفل انتقال بمعرّف شاشة + درع زمني عبر الشاشات (2.05): كل رسم شاشة يولّد
     معرّفاً جديداً ويفك قفل الشاشة، لكنه لا يفك الدرع الزمني. أول نقرة
     انتقالية (تخطي/تأكيد/جوائز/إجابة/انتقال) تحجز شاشتها وتختم وقتها؛
     النقرة الثانية بعد ٤٠ms — ولو وقعت على زر الشاشة الجديدة الظاهر تحت
     الإصبع نفسه (مثلاً «سويناها» ثم «سويناها» بالتحدي التالي) — تُرفض ولا
     تحجز الشاشة الجديدة، فالنقرة المقصودة بعد الدرع (٣٠٠ms) تشتغل عادي.
     نقرة على زر قديم منفصل بعد إعادة الرسم تُرفض بالمعرّف دائماً، وضغطة
     مفتاح/ريموت مكررة يصدّها الدرع نفسه. أزرار غير انتقالية (مؤقت/نسخ)
     لا تحجز ولا تختم. */
  var screenSeq = 0, transitionLock = false, lastClaimAt = 0;
  var TRANSITION_GUARD_MS = 300;
  function newScreen() { screenSeq++; transitionLock = false; return screenSeq; }
  function claim(tok) {
    if (tok !== screenSeq || transitionLock) return false;
    var now = Date.now();
    if (now - lastClaimAt < TRANSITION_GUARD_MS) return false;
    lastClaimAt = now;
    transitionLock = true;
    app.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
    return true;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function savedNames() { var n = store("couples_names"); return (n && n[0] && n[1]) ? n : ["", ""]; }
  function bestHearts() { try { var v = +localStorage.getItem("couples_best") || 0; return v <= 100 ? v : 0; } catch (e) { return 0; } }
  function announce(msg) { if (statusEl) statusEl.textContent = msg; }
  function focusHead() {
    var h = app.querySelector("[data-focus]") || app.querySelector("h2");
    if (h) { h.setAttribute("tabindex", "-1"); try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
  }

  /* ---------- ذاكرة البطاقات المشاهدة (مفاتيح فقط، بلا إجابات) ---------- */
  function seenMap() { var m = store("couples_seen_v1"); return (m && typeof m === "object") ? m : {}; }
  function cardKey(kind, x) {
    if (kind === "talk") return x[1];
    if (kind === "either") return x.slice().sort().join("|");
    return Array.isArray(x) ? x[0] : x;
  }
  /* يختار n بطاقة: غير المشاهدة أولاً؛ إذا خلصت غير المشاهدة يُصفَّر النوع ويبدأ دورة جديدة */
  function pick(kind, pool, n, seen) {
    var used = {};
    (seen[kind] || []).forEach(function (k) { used[k] = 1; });
    var fresh = shuffle(pool.filter(function (x) { return !used[cardKey(kind, x)]; }));
    var old = shuffle(pool.filter(function (x) { return used[cardKey(kind, x)]; }));
    if (fresh.length < n) { seen[kind] = []; fresh = fresh.concat(old); old = []; }
    var out = fresh.slice(0, n);
    seen[kind] = (seen[kind] || []).concat(out.map(function (x) { return cardKey(kind, x); }));
    if (seen[kind].length > pool.length) seen[kind] = seen[kind].slice(-pool.length);
    return out;
  }
  function seenCount() {
    var m = seenMap(), c = 0;
    Object.keys(m).forEach(function (k) { c += (m[k] || []).length; });
    return c;
  }

  function renderScore() {
    if (!S) { scoreEl.hidden = true; scoreEl.innerHTML = ""; if (backEl) backEl.hidden = true; return; }
    if (backEl) backEl.hidden = false;
    scoreEl.hidden = false;
    scoreEl.innerHTML =
      "<span>💗 توافق: " + S.hearts + "</span>" +
      "<span>" + esc(S.names[0]) + ": " + S.pts[0] + "</span>" +
      "<span>" + esc(S.names[1]) + ": " + S.pts[1] + "</span>" +
      (S.streak >= 2 ? "<span>🔥 سلسلة " + S.streak + "</span>" : "");
  }
  function roundWeight(r) { return (r.kind === "either" || r.kind === "talk" || r.kind === "more") ? 2 : 1; }
  function progress() {
    return '<div class="cp-row cp-tools"><button type="button" class="cp-btn ghost sm" id="cpSkipRound">تخطي هالجولة ⏭️</button>' +
      '<button type="button" class="cp-btn ghost sm" id="cpEndSession">إنهاء الجلسة ✕</button></div>' + progressBar();
  }
  function progressBar() {
    var pct = Math.round((S.idx / S.rounds.length) * 100);
    return '<div class="cp-prog" role="progressbar" aria-valuemin="0" aria-valuemax="' + S.rounds.length +
      '" aria-valuenow="' + S.idx + '" aria-label="تقدم الجلسة"><i style="width:' + pct + '%"></i></div>' +
      '<div class="cp-meta"><span>' + MODES[S.mode].ic + " " + MODES[S.mode].name + " · " + LEVELS[S.level] + "</span>" +
      "<span>الجولة " + (S.idx + 1) + " من " + S.rounds.length + "</span></div>";
  }
  /* تخطي جولة ما انحسمت نتيجتها يخرجها من مقام التوافق — ما يعاقب النسبة.
     جولة انكشفت/انحسبت (resolved) تبقى بالمقام حتى لو ضغطوا تخطي بدل التالي. */
  function skipCurrent() {
    var r = S.rounds[S.idx];
    if (r && !S.resolved) {
      S.maxHearts = Math.max(0, S.maxHearts - roundWeight(r));
      if (S.stats[r.kind]) S.stats[r.kind].max = Math.max(0, S.stats[r.kind].max - roundWeight(r));
    }
    S.streak = 0;
    advance();
  }
  document.addEventListener("click", function (e) {
    if (!e.target) return;
    /* روابط الانتقال (كل الألعاب/جهازان) تحت درع الانتقال نفسه: نقرة ثانية
       من مزدوجة «التالي» لا تقع على رابط شاشة النهاية وتنقّل بعيداً. */
    var a = e.target.closest ? e.target.closest("a[href]") : null;
    if (a) {
      var now = Date.now();
      if (now - lastClaimAt < TRANSITION_GUARD_MS) { e.preventDefault(); e.stopPropagation(); return; }
      lastClaimAt = now;
      return;
    }
    if (!S) return;
    if (e.target.id === "cpSkipRound") { if (!claim(screenSeq)) return; stopTimer(); skipCurrent(); }
    if (e.target.id === "cpEndSession") { if (!claim(screenSeq)) return; stopTimer(); home(); }
  }, true);
  /* أزرار الخيارات بالمفاتيح ١–٤ (ريموت/لوحة مفاتيح) — مو أثناء الكتابة */
  document.addEventListener("keydown", function (e) {
    if (!S || /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || "")) return;
    var map = { "1": 0, "2": 1, "3": 2, "4": 3, "١": 0, "٢": 1, "٣": 2, "٤": 3 };
    if (!(e.key in map)) return;
    var opts = app.querySelectorAll(".cp-opt:not(:disabled)");
    if (opts[map[e.key]]) opts[map[e.key]].click();
  });
  /* خصوصية: إذا اختفى التبويب أثناء شاشة سرية، غطاء يخفيها لين يرجع صاحبها */
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && S && S.secret && !document.getElementById("cpCover")) {
      var c = document.createElement("div");
      c.id = "cpCover"; c.className = "cp-cover";
      c.innerHTML = '<div><div class="big" aria-hidden="true">🔒</div><p>الشاشة السرية مخفية</p>' +
        '<button type="button" class="cp-btn" id="cpUncover">أنا صاحب الدور، أظهرها</button></div>';
      document.body.appendChild(c);
      /* إزالة الغطاء انتقال أيضاً: نقرة ثانية سريعة لا تقع على خيار سري تحته */
      document.getElementById("cpUncover").onclick = function () {
        var now = Date.now();
        if (now - lastClaimAt < TRANSITION_GUARD_MS) return;
        lastClaimAt = now; c.remove();
      };
    }
  });

  /* ---------- شاشة البداية ---------- */
  function bankTotal(level) {
    var b = banks(level), m = moreBank(level), t = m.length;
    Object.keys(b).forEach(function (k) { t += b[k].length; });
    return t;
  }
  function home(note, presetLevel) {
    S = null; renderScore(); stopTimer();
    var tok = newScreen();
    var n = savedNames(), best = bestHearts(), prefs = store("couples_prefs") || {};
    var len0 = [6, 10, 16, 24].indexOf(prefs.len) >= 0 ? prefs.len : 10;
    /* الجريء لا يُحفظ افتراضياً للجلسة التالية أبداً: أي تفضيل قديم محفوظ
       بمستوى جريء يُرحَّل لرومانسي ويُعاد كتابته، والاختيار الجريء يلزم كل مرة. */
    if (prefs.level === "bold") { prefs.level = "romantic"; store("couples_prefs", prefs); }
    var level0 = LEVELS[presetLevel] && presetLevel !== "bold" ? presetLevel
               : (LEVELS[prefs.level] && prefs.level !== "bold" ? prefs.level : "light");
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
      '<div class="cp-modes">' + modes + "</div>" +
      '<div class="cp-row"><a class="cp-btn gold" style="text-decoration:none" href="couples-online.html">📱📱 كل واحد من جهازه (غرفة برمز)</a></div>' +
      (best ? '<p class="cp-sub">🏆 أعلى توافق وصلتوا له: ' + best + "٪</p>" : "") +
      (seen ? '<p class="cp-sub">🃏 ذاكرة البطاقات: ' + seen + ' بطاقة شفتوها قبل — ما تتكرر لين يخلص البنك. ' +
        '<button type="button" class="cp-link" id="cpResetSeen">تصفير الذاكرة</button></p>' : "") +
      '<p class="cp-sub">🔒 الإجابات السرية تبقى على هذا الجهاز بس، ولا تُحفظ بعد الجلسة. أي بطاقة تقدرون تتخطونها بدون ما تنقص نسبتكم.</p></div>';
    var len = len0, level = level0;
    function levelNote() {
      document.getElementById("cpLevelNote").textContent =
        (level === "bold" ? "🔥 المستوى الجريء: أسئلة وتحديات قرب للبالغين بتلميح ذكي وذوق راقٍ. قبل البدء بنطلب موافقة كل طرف لوحده (شاشة لكل واحد مع تمرير الجهاز)، وما ينحفظ الجريء كمستوى افتراضي للجلسة الجاية. تقدرون تتخطون أي بطاقة، وحدودكم دايمًا محترمة." :
         level === "romantic" ? "🌹 المستوى الرومانسي: كلام حلو وذكريات وقرب أكثر، مع أساس الخفيف." :
         "🌤️ الخفيف: ضحك وذكريات وقرب هادي.") +
        " بنك هالمستوى: " + bankTotal(level) + " بطاقة.";
    }
    levelNote();
    document.getElementById("cpSwap").onclick = function () {
      var a = document.getElementById("cpN1"), b = document.getElementById("cpN2"), t = a.value; a.value = b.value; b.value = t;
    };
    var rs = document.getElementById("cpResetSeen");
    if (rs) rs.onclick = function () { if (!claim(tok)) return; try { localStorage.removeItem("couples_seen_v1"); } catch (e) {} home(); };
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
        store("couples_prefs", { len: len, level: level === "bold" ? "romantic" : level });
        if (level === "bold") boldConsent(b.dataset.mode, len, [a, c], function () { start(b.dataset.mode, len, [a, c], "bold"); });
        else start(b.dataset.mode, len, [a, c], level);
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
      var ptok = newScreen();
      app.innerHTML =
        '<div class="cp-card cp-pass"><div class="big" aria-hidden="true">📱🔥</div>' +
        "<h2 data-focus>مرّروا الجهاز إلى " + esc(names[who]) + "</h2>" +
        '<p class="cp-sub">قبل المستوى الجريء، كل واحد يقرر لوحده. الشاشة الجاية خاصة بـ' + esc(names[who]) + " بس.</p>" +
        '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="cpConsentReady">أنا ' +
        esc(names[who]) + "، جاهز/ة</button></div></div>";
      focusHead();
      var rb = document.getElementById("cpConsentReady");
      rb.disabled = true; setTimeout(function () { rb.disabled = false; }, 650);
      rb.onclick = function () {
        if (!claim(ptok)) return;
        var ctok = newScreen();
        app.innerHTML =
          '<div class="cp-card"><span class="cp-tag">🔥 موافقة — ' + esc(names[who]) + " بس</span>" +
          '<h2 class="cp-q" data-focus>توافق على المستوى الجريء الليلة؟</h2>' +
          '<p class="cp-sub">أسئلة وتحديات قرب للبالغين بتلميح ذكي. تقدر تتخطى أي بطاقة بدون ما تنقص نسبتكم، ' +
          "وتقدر توقف الجلسة بأي وقت، وحدودك محترمة دايمًا. قرارك ما يظهر لشريكك: بنسأله لوحده بعدك، " +
          "والجريء ما يبدأ إلا بموافقتكم الاثنين.</p>" +
          '<div class="cp-row"><button type="button" class="cp-btn" id="cpConsentYes">✅ أوافق على الجريء</button>' +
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
  function banks(level) {
    var L = window.COUPLES_LEVELS || {};
    var b = { guess: D.guess.slice(), either: D.either.slice(), talk: D.talk.slice(), challenge: D.challenge.slice() };
    if ((level === "romantic" || level === "bold") && L.romantic) {
      if (level === "romantic") {
        b.guess = b.guess.concat(L.romantic.guess); b.either = b.either.concat(L.romantic.either);
        b.talk = b.talk.concat(L.romantic.talk); b.challenge = b.challenge.concat(L.romantic.challenge);
      } else if (L.bold) {
        b.guess = L.bold.guess.concat(L.romantic.guess); b.either = L.bold.either.concat(L.romantic.either);
        b.talk = L.bold.talk.concat(L.romantic.talk); b.challenge = L.bold.challenge.concat(L.romantic.challenge);
      }
    }
    return b;
  }
  /* «مين أكثر؟» جهاز واحد فقط — نفس تركيبة المستويات، خارج banks() الموحّدة مع الأونلاين */
  function moreBank(level) {
    var L = window.COUPLES_LEVELS || {};
    if (level === "romantic" && L.romantic) return (D.more || []).concat(L.romantic.more || []);
    if (level === "bold" && L.bold && L.romantic) return (L.bold.more || []).concat(L.romantic.more || []);
    return (D.more || []).slice();
  }
  function toRound(kind, x) {
    if (kind === "guess") return { kind: kind, q: x[0], opts: shuffle(x[1]) };
    if (kind === "either") return { kind: kind, opts: shuffle(x) };
    if (kind === "talk") return { kind: kind, tag: x[0], q: x[1] };
    if (kind === "challenge") return { kind: kind, q: x[0], secs: x[1] };
    return { kind: kind, q: x };
  }
  function buildRounds(mode, len, level) {
    var b = banks(level); b.more = moreBank(level);
    var seen = seenMap(), out = [], i;
    if (mode !== "mix") {
      out = pick(mode, b[mode], len, seen).map(function (x) { return toRound(mode, x); });
    } else {
      var order = ["guess", "either", "more", "talk", "challenge"], counts = {};
      for (i = 0; i < len; i++) counts[order[i % order.length]] = (counts[order[i % order.length]] || 0) + 1;
      var pools = {};
      order.forEach(function (k) { pools[k] = pick(k, b[k], counts[k] || 0, seen).map(function (x) { return toRound(k, x); }); });
      for (i = 0; out.length < len; i++) {
        var k2 = order[i % order.length];
        if (pools[k2].length) out.push(pools[k2].shift());
        if (i > len * 6) break;
      }
    }
    store("couples_seen_v1", seen);
    return out;
  }

  function start(mode, len, names, level) {
    S = { mode: mode, level: level || "light", names: names, rounds: buildRounds(mode, len, level), idx: 0,
          hearts: 0, pts: [0, 0], timer: null, kindCount: {}, stats: {}, streak: 0, secret: false, maxHearts: 0 };
    S.maxHearts = S.rounds.reduce(function (a, r) { return a + roundWeight(r); }, 0);
    S.rounds.forEach(function (r) {
      S.stats[r.kind] = S.stats[r.kind] || { hearts: 0, max: 0 };
      S.stats[r.kind].max += roundWeight(r);
    });
    renderScore(); next();
  }
  function stopTimer() { if (S && S.timer) { clearInterval(S.timer); S.timer = null; } }
  function addHearts(n) { S.hearts += n; var k = S.rounds[S.idx].kind; if (S.stats[k]) S.stats[k].hearts += n; }
  function next() {
    stopTimer();
    if (S.idx >= S.rounds.length) return end();
    var r = S.rounds[S.idx]; S.resolved = false; S.secret = false;
    S.kindCount[r.kind] = (S.kindCount[r.kind] || 0); S.subject = S.kindCount[r.kind] % 2; S.kindCount[r.kind]++; // تناوب عادل داخل كل نوع لعبة حتى في «ليلة كاملة»
    announce("الجولة " + (S.idx + 1) + " من " + S.rounds.length + ": " + MODES[r.kind].name);
    ({ guess: guessSecret, either: eitherSecret, more: moreSecret, talk: talkWrite, challenge: challengeCard })[r.kind](r);
  }
  function advance() { S.idx++; renderScore(); next(); }

  function passScreen(toIdx, note, cb) {
    S.secret = false;
    var tok = newScreen();
    app.innerHTML = progress() +
      '<div class="cp-card cp-pass"><div class="big" aria-hidden="true">📱💗</div>' +
      "<h2 data-focus>مرّروا الجهاز إلى " + esc(S.names[toIdx]) + "</h2>" +
      '<p class="cp-sub">' + esc(note) + "</p>" +
      '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="cpReady">أنا ' +
      esc(S.names[toIdx]) + "، جاهز/ة</button></div></div>";
    focusHead();
    var rb = document.getElementById("cpReady"); rb.disabled = true; setTimeout(function () { rb.disabled = false; }, 650);
    rb.onclick = function () { if (claim(tok)) cb(); };
  }
  function secretCard(tag, inner) {
    S.secret = true;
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
          var pickI = +b.dataset.i, ok = pickI === secret; S.resolved = true; S.secret = false;
          if (ok) { S.pts[other] += 2; addHearts(1); S.streak++; } else S.streak = 0;
          renderScore();
          app.querySelectorAll(".cp-opt").forEach(function (x) {
            var i = +x.dataset.i;
            x.disabled = true;
            if (i === secret) x.classList.add("right");
            else if (i === pickI) x.classList.add("wrong");
            else x.classList.add("dim");
          });
          app.querySelector(".cp-card").insertAdjacentHTML("beforeend",
            '<p class="cp-verdict">' + (ok ? "🎯 عرفته! +٢ لـ" + esc(S.names[other]) + " وقلب توافق 💗" + (S.streak >= 2 ? " 🔥 سلسلة " + S.streak : "")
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
    S.resolved = true; S.secret = false;
    var match = picks[0] === picks[1];
    if (match) { addHearts(2); S.pts[0] += 1; S.pts[1] += 1; S.streak++; } else S.streak = 0;
    renderScore();
    app.innerHTML = progress() + '<div class="cp-card">' +
      '<h2 class="cp-verdict" data-focus>' + (match ? matchTxt : diffTxt) + "</h2>" +
      '<div class="cp-reveal">' +
      "<div><b>" + esc(S.names[0]) + "</b><p>" + esc(labels[picks[0]]) + "</p></div>" +
      "<div><b>" + esc(S.names[1]) + "</b><p>" + esc(labels[picks[1]]) + "</p></div></div>" +
      '<p class="cp-sub" style="text-align:center;margin-top:12px">' + (match ? hintMatch : hintDiff) + "</p>" +
      '<p class="cp-sub" style="text-align:center">' + (match ? "التطابق = قلبا توافق (+٢) ونقطة لكل واحد." : "الاختلاف = بلا قلوب هالجولة، وبلا خصم من نسبتكم غير هالجولة نفسها.") + "</p>" + nextRow() + "</div>";
    wireNext();
  }
  function eitherSecret(r) {
    duoSecret(r, "⚖️", "هذا… ولا ذاك؟", r.opts, function (picks) {
      duoReveal(r, picks, r.opts, "💗 تطابقتوا! +٢ توافق", "🌗 اختلفتوا… وهذي سالفة حلوة",
        "نفس الذوق، نفس الموجة.", "كل واحد يقول ليه اختار خياره بدقيقة — يمكن تقنعون بعض.");
    });
  }
  function moreSecret(r) {
    duoSecret(r, "👉", r.q, S.names, function (picks) {
      duoReveal(r, picks, S.names, "👉 اتفقتوا على نفس الشخص! +٢ توافق", "🤔 كل واحد شايفها غير…",
        "تعرفون بعض زين، حتى بنقاط الضعف اللطيفة.", "دافعوا عن اختياركم بضحكة — مين حجته أقوى؟");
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
          '<textarea class="cp-write" id="cpWrite" maxlength="400" placeholder="اكتب إجابتك هنا… أو اتركها فاضية وقولها بصوت وقت الكشف"></textarea>' +
          '<p class="cp-sub cp-count"><span id="cpCount">0</span>/400</p>' +
          '<div class="cp-row"><button type="button" class="cp-btn" id="cpDone">خلصت، مرّر الجهاز</button>' +
          '<button type="button" class="cp-btn ghost" id="cpVoice">🎙️ بقولها بصوت</button></div>');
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
    S.secret = false;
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
    S.secret = false;
    var tok = newScreen();
    app.innerHTML = progress() + '<div class="cp-card"><span class="cp-tag">🎭 تحدي الثنائي</span>' +
      '<h2 class="cp-q" data-focus>' + esc(r.q) + '</h2><div class="cp-timer" id="cpTimer" role="timer" aria-label="الوقت المتبقي بالثواني">' + r.secs + "</div>" +
      '<div class="cp-row" style="justify-content:center">' +
      '<button type="button" class="cp-btn" id="cpStart">▶ ابدأ المؤقت</button>' +
      '<button type="button" class="cp-btn ghost" id="cpPause" disabled>⏸️ إيقاف</button>' +
      '<button type="button" class="cp-btn ghost" id="cpPlus">+١٥ ث</button>' +
      '<button type="button" class="cp-btn gold" id="cpDid">✅ سويناها!</button>' +
      '<button type="button" class="cp-btn ghost" id="cpSkip">تخطي</button></div></div>';
    focusHead();
    var left = r.secs, el = document.getElementById("cpTimer");
    var startBtn = document.getElementById("cpStart"), pauseBtn = document.getElementById("cpPause");
    function paint() {
      el.textContent = Math.max(0, left);
      el.classList.toggle("urgent", left <= 5 && left > 0);
    }
    function tick() {
      left--; paint();
      if (left <= 0) {
        stopTimer(); el.textContent = "⏰ خلص الوقت!"; el.classList.remove("urgent");
        pauseBtn.disabled = true; startBtn.disabled = false; startBtn.textContent = "↻ من جديد";
        announce("خلص وقت التحدي");
        try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
      }
    }
    startBtn.onclick = function () {
      if (left <= 0) left = r.secs;
      paint(); stopTimer(); S.timer = setInterval(tick, 1000);
      startBtn.disabled = true; startBtn.textContent = "⏳ يمشي…"; pauseBtn.disabled = false;
    };
    pauseBtn.onclick = function () {
      if (S.timer) { stopTimer(); pauseBtn.textContent = "▶️ كمّل"; }
      else { S.timer = setInterval(tick, 1000); pauseBtn.textContent = "⏸️ إيقاف"; }
    };
    document.getElementById("cpPlus").onclick = function () { left += 15; paint(); };
    document.getElementById("cpDid").onclick = function () {
      if (!claim(tok)) return;
      S.resolved = true; addHearts(1); S.pts[0] += 1; S.pts[1] += 1; advance();
    };
    document.getElementById("cpSkip").onclick = function () { if (claim(tok)) skipCurrent(); }; // تخطي التحدي يخرج من المقام مثل تخطي الجولة
  }

  /* ---------- النهاية ---------- */
  function end() {
    stopTimer(); S.secret = false;
    /* حدث انتهاء فعلي لمنظّم الجلسة (2.04): يُبث عند شاشة النهاية فقط،
       لا عند الخروج المبكر. Couples لا تحمّل majlis.js فتبث الرسالة الخام. */
    try { if (window.parent !== window) window.parent.postMessage({ majlis: { alaabFinish: { v: 1, game: "cp", at: Date.now() } } }, "*"); } catch (e) {}
    var tok = newScreen();
    var maxHearts = S.maxHearts;
    var pct = maxHearts ? Math.round((S.hearts / maxHearts) * 100) : null; // كل الجولات اتخطّت: ما فيه نسبة أصلاً
    var title = pct == null ? "🌙 سهرة خفيفة" :
                pct >= 80 ? "💞 ثنائي على نفس الموجة" :
                pct >= 55 ? "💗 قربكم يبان" :
                pct >= 30 ? "🌤️ بداية حلوة لمعرفة أعمق" : "🌱 كل اختلاف سالفة تنتظركم";
    var best = bestHearts();
    if (pct != null && pct > best) { try { localStorage.setItem("couples_best", pct); } catch (e) {} best = pct; }
    /* تخطي الكل: لا قلب ولا نسبة ولا «أعلى توافق» يُحتسب من جلسة بلا جولة محسوبة */
    var heartsRow = pct == null ? "🌙" : "💗".repeat(Math.max(1, Math.min(10, Math.round(pct / 10))));
    var breakdown = Object.keys(S.stats).filter(function (k) { return S.stats[k].max > 0; }).map(function (k) {
      return "<span>" + MODES[k].ic + " " + MODES[k].name + ": " + S.stats[k].hearts + "/" + S.stats[k].max + " 💗</span>";
    }).join("");
    app.innerHTML =
      '<div class="cp-hero"><p class="cp-kicker">خلصت السهرة</p><h1 data-focus>' + esc(title) + "</h1></div>" +
      '<div class="cp-card cp-end"><div class="hearts" aria-hidden="true">' + heartsRow + "</div>" +
      (pct == null
        ? '<p class="cp-q">ما انلعبت جولة محسوبة الليلة — تخطيتوا الكل، فما فيه قلوب ولا نسبة توافق.</p>'
        : '<p class="cp-q">توافقكم الليلة: ' + S.hearts + " قلب (" + pct + "٪)</p>") +
      '<div class="cp-stats"><span>' + esc(S.names[0]) + ": " + S.pts[0] + " نقطة</span>" +
      "<span>" + esc(S.names[1]) + ": " + S.pts[1] + " نقطة</span>" +
      (pct == null ? "" : "<span>🏆 أعلى توافق: " + best + "٪</span>") + "</div>" +
      (breakdown ? '<div class="cp-stats cp-breakdown">' + breakdown + "</div>" : "") +
      '<p class="cp-sub">النقاط للضحك، والقلوب للذكرى. أهم نتيجة: السوالف اللي فتحتها اللعبة.</p>' +
      '<div class="cp-row" style="justify-content:center">' +
      '<button type="button" class="cp-btn" id="cpAgain">🔁 العبوا مرة ثانية</button>' +
      '<button type="button" class="cp-btn gold" id="cpCopy">📋 انسخوا النتيجة</button>' +
      '<button type="button" class="cp-btn ghost" id="cpHome">اختيار لعبة ثانية</button>' +
      '<a class="cp-btn ghost" data-home style="text-decoration:none" href="index.html">🎮 كل الألعاب</a></div>' +
      '<p class="cp-sub" id="cpCopied" aria-live="polite"></p></div>';
    focusHead(); announce("خلصت السهرة: " + title);
    var mode = S.mode, len = S.rounds.length, names = S.names, level = S.level;
    var summary = "💞 ألعاب Couples — " + names[0] + " و" + names[1] + "\n" +
      MODES[mode].ic + " " + MODES[mode].name + " · " + LEVELS[level] + " · " + len + " جولة\n" +
      title + " — توافق " + S.hearts + " قلب" + (pct == null ? "" : " (" + pct + "٪)") +
      "\nالنقاط: " + names[0] + " " + S.pts[0] + " · " + names[1] + " " + S.pts[1];
    document.getElementById("cpAgain").onclick = function () {
      if (!claim(tok)) return;
      if (level === "bold") boldConsent(mode, len, names, function () { start(mode, len, names, "bold"); });
      else start(mode, len, names, level);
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
  if (backEl) backEl.onclick = function () {
    var now = Date.now();
    if (transitionLock || now - lastClaimAt < TRANSITION_GUARD_MS) return;
    lastClaimAt = now; stopTimer(); home();
  };
  wireHomeLinks();
  home();
})();
