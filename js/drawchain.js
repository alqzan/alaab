/* «رسمة تتناقل» — كل لاعب يبدأ سلسلة بعبارة، واللي بعده يرسمها، واللي بعده
   يخمّن الرسم كتابة، وتتناقل حتى تكمل الدورة على جهاز واحد. الكشف سلسلة
   سلسلة، والتصويت لأطرف تحوّل وأدق رسم. الرسم بلا حروف ولا أرقام. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var BANK = window.DRAWCHAIN_BANK || [];
  var DEFAULTS = ["سارة", "محمد", "نورة", "خالد", "ريم", "فهد", "لمى", "عمر"];
  var SKEY = "dc_settings_v1";
  var settings = Object.assign({ timer: 45, guessTimer: 0, sound: 1 }, NG.Store.get(SKEY, {})); // مؤقت التخمين اختياري ومطفي افتراضيًا
  NG.setSound(settings.sound);
  var names = NG.savedNames(5, DEFAULTS).slice(0, 6);
  while (names.length < 4) names.push(DEFAULTS[names.length]);
  var game = null, stopTimer = null, err = "";
  /* حماية النقر المزدوج/السريع (2.04): درع ٣٠٠ms بعد كل تقدّم يصدّ النقرة
     الثانية الواقعة على الزر الجديد تحت الإصبع (كشف سر/تخطي كشف/صفقة ثانية)،
     وقفل للنقرات الاصطناعية المتكررة — نفس نمط عقلية/تلميح/النصف. */
  var guard = NG.transitionGuard(app);
  var ADV = ["pass-ok", "seed-ok", "reroll", "own", "draw-ok", "draw-skip", "guess-ok", "guess-skip", "chain", "reveal-next", "reveal-all", "chain-next", "vote-start", "vote", "reveal-again", "over-back", "start", "again", "resume", "discard", "home", "how"];
  var STATE_KEY = "dc_state_v1";
  function validSaved(s) {
    function int(v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; }
    if (["seed-pass", "seed", "turn-pass", "draw", "guess", "reveal", "vote-pass", "vote"].indexOf(s.phase) < 0) return false;
    if (!Array.isArray(s.players) || s.players.length < 4 || s.players.length > 6) return false;
    var n = s.players.length;
    if (!s.players.every(function (p) { return p && typeof p.name === "string" && p.name && p.name.length <= 40 &&
        (p.points == null || (typeof p.points === "number" && isFinite(p.points) && p.points >= 0 && p.points <= 999)); })) return false;
    if (!Array.isArray(s.chains) || s.chains.length !== n) return false;
    for (var c = 0; c < n; c++) {
      if (!Array.isArray(s.chains[c]) || s.chains[c].length > n) return false;
      for (var e = 0; e < s.chains[c].length; e++) {
        var x = s.chains[c][e];
        if (!x || !int(x.by, 0, n - 1)) return false;
        /* تناوب صارم: نص، رسم، نص… — ورسمٌ بصيغة data صارمة فقط: img يُزرع
           في src بلا هروب كامل، فاقتباس واحد فيه كان يكسر الخاصية. */
        if (e % 2 === 0) { if (x.type !== "text" || typeof x.text !== "string" || x.text.length > 200) return false; }
        else if (x.type !== "draw" || typeof x.img !== "string" || x.img.length > 1500000 ||
            !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(x.img)) return false;
      }
    }
    if (!Array.isArray(s.turns) || s.turns.length !== n * (n - 1)) return false;
    if (!s.turns.every(function (t) { return t && int(t.chain, 0, n - 1) && int(t.step, 1, n - 1); })) return false;
    if (!int(s.at, 0, s.turns.length)) return false;
    if (s.phase === "seed" && (typeof s.seedText !== "string" || !s.seedText || s.seedText.length > 200)) return false;
    if (s.seedText != null && (typeof s.seedText !== "string" || s.seedText.length > 200)) return false;
    if (s.voteKind != null && s.voteKind !== "funny" && s.voteKind !== "accurate") return false;
    if (s.seenChains != null && (!Array.isArray(s.seenChains) || s.seenChains.length > n ||
        !s.seenChains.every(function (v) { return int(v, 0, n - 1); }))) return false;
    if (s.phase === "turn-pass" || s.phase === "draw" || s.phase === "guess") {
      if (s.at >= s.turns.length) return false;
      var t = s.turns[s.at], prev = s.chains[t.chain][t.step - 1];
      /* turn-pass أيضاً: بلا سابق تنهار شاشة الرسم بعد «أنا جاهز» (عدائي نهائي) */
      if (!prev) return false;
      if (t.step % 2 === 1 && prev.type !== "text") return false;
      if (t.step % 2 === 0 && prev.type !== "draw") return false;
    }
    if (s.phase === "vote" || s.phase === "vote-pass") {
      /* التصويت يقرأ أول/آخر كل سلسلة ورسمًا مع عبارته: سلاسل فارغة/ناقصة تنهار */
      if (!s.chains.every(function (ch) { return ch.length >= 2; })) return false;
    }
    if (s.phase === "reveal") {
      if (!int(s.revealChain, 0, n - 1) || !s.chains[s.revealChain].length) return false;
      if (!int(s.revealStep, 0, s.chains[s.revealChain].length - 1)) return false;
    }
    if ((s.phase === "seed-pass" || s.phase === "seed" || s.phase === "vote-pass" || s.phase === "vote") && !int(s.at, 0, n - 1)) return false;
    if (s.timerSecs != null && [0, 45, 60, 90].indexOf(s.timerSecs) < 0) return false;
    if (s.guessTimerSecs != null && [0, 30, 60].indexOf(s.guessTimerSecs) < 0) return false;
    if (s.deadlineAt != null && !(typeof s.deadlineAt === "number" && isFinite(s.deadlineAt) && s.deadlineAt >= 0)) return false;
    if (s.draftImg != null && s.draftImg !== "" && (typeof s.draftImg !== "string" || s.draftImg.length > 1500000 ||
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s.draftImg))) return false;
    if (s.draftStrokes != null && !int(s.draftStrokes, 0, 10000)) return false;
    return true;
  }
  var saved = NG.loadState(STATE_KEY, validSaved);
  var COLORS = ["#17323a", "#c22e1c", "#1d4ed8", "#0b6e63", "#f2b33d", "#b83a5c", "#92400e"];
  var COLOR_NAMES = ["حبري", "مرجاني", "أزرق", "فيروزي", "ذهبي", "وردي", "بني"];

  function saveSettings() { NG.Store.set(SKEY, settings); }
  /* مؤقتا المباراة مجمّدان وموعد نهائي محفوظ (P1-5): إرسال فارغ أو
     تحديث+استئناف لا يعيد الوقت ولا يمحو الرسمة الجارية */
  function drawSecs() { return game && game.timerSecs != null ? game.timerSecs : settings.timer; }
  function guessSecs() { return game && game.guessTimerSecs != null ? game.guessTimerSecs : settings.guessTimer; }
  function armDeadline(secs) {
    var key = game.at + ":" + game.phase;
    if (game.deadlineFor !== key) {
      game.deadlineFor = key;
      game.deadlineAt = secs ? Date.now() + secs * 1000 : 0;
    }
  }
  function deadlineTimer(elId, total, onExpire) {
    var iv = setInterval(tick, 200);
    function tick() {
      var left = Math.max(0, Math.ceil((((game && game.deadlineAt) || 0) - Date.now()) / 1000));
      var el = document.getElementById(elId);
      if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 10);
        if (total) el.style.backgroundSize = Math.max(0, Math.round(100 * left / total)) + "% 100%"; }
      if (left <= 5 && left > 0 && tick._s !== left) { tick._s = left; NG.SFX.tick(); }
      if (left <= 0) { clearInterval(iv); onExpire(); }
    }
    tick();
    return function () { clearInterval(iv); };
  }
  function leftNow() { return Math.max(0, Math.ceil(((game && game.deadlineAt || Date.now()) - Date.now()) / 1000)); }
  /* تركيز الريموت على «ابدأوا» يقفز بالصفحة ويخفي العنوان؛ نعيد الأعلى بعد
     استقراره، ويُلغى فور لمس/تمرير المستخدم حتى لا نخطف الشاشة منه */
  function scrollTopSoon() {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", scrollTopSoon, { once: true }); return;
    }
    var timers = [0, 200, 600, 1300].map(function (ms) {
      return setTimeout(function () { window.scrollTo(0, 0);
        var ae = document.activeElement;
        /* v208 ريموت: لا blur يترك BODY (أول سهم يقع بحقل اسم)؛ ركّز أول
           شريحة إعداد مرئية بلا تمرير، والأسهم تكمل منها لابدأوا */
        if (ae && ae.getAttribute && ae.getAttribute("data-a") === "start") {
          var chip = app.querySelector('[data-k="timer"]');
          if (chip) try { chip.focus({ preventScroll: true }); } catch (e) { chip.focus(); }
          else ae.blur();
        } }, ms);
    });
    function cancel() { timers.forEach(clearTimeout);
      removeEventListener("pointerdown", cancel); removeEventListener("wheel", cancel);
      removeEventListener("keydown", cancel); }
    addEventListener("pointerdown", cancel); addEventListener("wheel", cancel, { passive: true });
    addEventListener("keydown", cancel);
    setTimeout(cancel, 1600);
  }

  function renderHome(top) {
    game = null; err = "";
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<svg class="dc-hero" viewBox="0 0 240 84" aria-hidden="true" focusable="false">' +
      '<rect x="6" y="14" width="62" height="44" rx="14" fill="#fff6e9"/>' +
      '<path d="M18 36q9-12 18 0t18 0" fill="none" stroke="#c22e1c" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M74 36h14M82 29l7 7-7 7" fill="none" stroke="#f2b33d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="96" y="8" width="62" height="56" rx="10" fill="#fffdf6" stroke="#f2b33d" stroke-width="4"/>' +
      '<path d="M108 50l19-22 19 22z" fill="none" stroke="#0b6e63" stroke-width="5" stroke-linejoin="round"/>' +
      '<circle cx="143" cy="22" r="6" fill="#f2b33d"/>' +
      '<path d="M164 36h14M172 29l7 7-7 7" fill="none" stroke="#f2b33d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="184" y="14" width="50" height="44" rx="14" fill="#fff6e9"/>' +
      '<circle cx="198" cy="36" r="4.5" fill="#17323a"/><circle cx="209" cy="36" r="4.5" fill="#17323a"/><circle cx="220" cy="36" r="4.5" fill="#17323a"/></svg>' +
      '<h1 class="ng-title">رسمة <span class="acc">تتناقل</span></h1>' +
      '<p class="ng-sub">اكتب عبارة، اللي بعدك يرسمها، اللي بعده يخمّن الرسم… وش بترجع لك بالنهاية؟</p>' +
      '<p class="dc-flow" aria-hidden="true"><b>عبارة</b><i>←</i><b>رسم</b><i>←</i><b>تخمين</b><i>←</i><b>رسم</b><i>←</i><b>؟</b></p>' +
      (saved && saved.phase !== "over" ? NG.resumeHTML("سلاسل " + NG.arNum(saved.players.length) + " لاعبين") : "") +
      '<div class="ng-card"><div class="ng-field"><span class="ng-label">اللاعبون (٤–٦)</span>' +
      NG.namesHTML(names, 4, 6) + "</div>" +
      NG.chipsHTML("وقت الرسم", "timer", [[45, "٤٥ ث"], [60, "٦٠ ث"], [90, "٩٠ ث"], [0, "بدون وقت"]], settings.timer) +
      NG.chipsHTML("وقت التخمين", "guessTimer", [[0, "بدون وقت"], [30, "٣٠ ث"], [60, "٦٠ ث"]], settings.guessTimer) +
      NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row dc-cta"><button type="button" class="ng-btn big" data-a="start" data-remote-first data-nav-first>▶ ابدأوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">❓ كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">جهاز واحد يتنقّل للرسم · بنك ' + NG.arNum(BANK.length) + " عبارة</p></section></div>";
    if (top) scrollTopSoon();
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen"><h1 class="ng-title">كيف نلعب؟</h1>' +
      '<div class="ng-card wide"><ol class="ng-rules">' +
      "<li>كل لاعب يستلم <b>عبارة سرية</b> (أو يكتب عبارته) ويبدأ بها سلسلته.</li>" +
      "<li>تتناقل السلاسل على الجهاز: اللي بعدك <b>يرسم</b> عبارتك (بلا حروف ولا أرقام)، واللي بعده <b>يخمّن</b> الرسم كتابة، ثم رسم للتخمين… حتى تكمل الدورة.</li>" +
      "<li>الكشف <b>سلسلة سلسلة</b>: شوفوا كيف تحوّلت العبارة من يد ليد — خطوة خطوة أو «اكشف السلسلة كلها» دفعة وحدة.</li>" +
      "<li>التصويت بتمرير واحد لكل لاعب: <b>أطرف تحوّل</b> (+٢ لصاحب السلسلة) ثم <b>أدق رسم</b> (+١ للرسّام). الأعلى نقاطًا يفوز.</li>" +
      '</ol><button type="button" class="ng-btn big" data-a="home" data-remote-first data-remote-safe data-nav-first>فهمت — يلا</button></div></section></div>';
  }
  function unseenChain() {
    var seen = game.seenChains || [];
    for (var i = 0; i < game.chains.length; i++) if (seen.indexOf(i) < 0) return i;
    return -1;
  }
  function actorOf(turn) { return (turn.chain + turn.step) % game.players.length; }
  function save() {
    if (!game || game.phase === "over") return;
    NG.saveState(STATE_KEY, { uid: game.uid, players: game.players, chains: game.chains, turns: game.turns,
      at: game.at, phase: game.phase, seedText: game.seedText, rerolled: game.rerolled, ownMode: game.ownMode,
      revealChain: game.revealChain, revealStep: game.revealStep, voteKind: game.voteKind,
      seenChains: game.seenChains, finished: !!game.finished,
      timerSecs: drawSecs(), guessTimerSecs: guessSecs(),
      deadlineAt: game.deadlineAt || 0, deadlineFor: game.deadlineFor || "",
      draftImg: game.phase === "draw" ? (game.draftImg || "") : "",
      draftStrokes: game.phase === "draw" ? (game.draftStrokes || 0) : 0 });
  }
  function render() {
    if (!game) return renderHome();
    save();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var h = '<div class="ng-wrap">';
    if (game.phase === "seed-pass") {
      h += NG.passHTML("✍️", game.players[game.at].name, "بتستلم عبارة بداية سلسلتك سرًا", "أنا " + game.players[game.at].name + " — ورّني عبارتي");
    } else if (game.phase === "seed") {
      h += '<section class="ng-screen"><p class="ng-kicker">عبارة بداية سلسلتك يا ' + NG.esc(game.players[game.at].name) + "</p>" +
        '<div class="dc-progress" aria-hidden="true"><i style="width:' + Math.round(100 * game.at / game.players.length) + '%"></i></div>' +
        '<div class="ng-card"><p class="ng-big-word">' + NG.esc(game.seedText) + "</p>" +
        '<p class="dc-step-note">اللي بعدك بيرسمها — واللي بعده يخمّن الرسم، فاختر عبارة تنرسم</p>' +
        '<div class="ng-row">' +
        (game.rerolled ? "" : '<button type="button" class="ng-btn ghost small" data-a="reroll">🎲 عبارة ثانية</button>') +
        '<button type="button" class="ng-btn ghost small" data-a="own">✍️ أكتب عبارتي</button></div>' +
        (game.ownMode ? '<input class="ng-input" id="own" maxlength="50" placeholder="عبارتك القصيرة القابلة للرسم…" aria-label="عبارتك">' : "") +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<button type="button" class="ng-btn big" data-a="seed-ok" data-remote-first data-nav-first>ثبّت ومرّر الجهاز</button></div></section>';
    } else if (game.phase === "turn-pass") {
      var t = game.turns[game.at], actor = actorOf(t);
      h += '<section class="ng-screen"><p class="ng-kicker">تقدّم السلاسل: ' + NG.arNum(game.at) + "/" + NG.arNum(game.turns.length) + "</p>" +
        '<div class="dc-progress" aria-hidden="true"><i style="width:' + Math.round(100 * game.at / game.turns.length) + '%"></i></div>' +
        NG.passHTML(t.step % 2 === 1 ? "🎨" : "🔍", game.players[actor].name,
          t.step % 2 === 1 ? "دورك ترسم عبارة سرية — بلا حروف ولا أرقام" : "دورك تخمّن رسمة سرية كتابة",
          "أنا " + game.players[actor].name + " — يلا") + "</section>";
    } else if (game.phase === "draw") {
      var t2 = game.turns[game.at], prev = game.chains[t2.chain][t2.step - 1];
      h += '<section class="ng-screen"><p class="ng-kicker">ارسم يا ' + NG.esc(game.players[actorOf(t2)].name) + " — بلا حروف ولا أرقام:</p>" +
        '<p class="ng-clue">«' + NG.esc(prev.text) + "»</p>" +
        (drawSecs() ? '<span class="ng-timer" id="timer" role="timer">' + NG.arNum(game.deadlineAt ? leftNow() : drawSecs()) + "</span>" : "") +
        '<div class="ng-canvas-box"><canvas class="ng-canvas" id="cv" width="800" height="600" aria-label="لوحة الرسم"></canvas>' +
        '<div class="dc-tools"><div class="ng-tools" role="group" aria-label="ألوان الرسم">' +
        COLORS.map(function (c, i) {
          return '<button type="button" class="ng-swatch" data-a="color" data-v="' + c + '" style="background:' + c +
            '" aria-label="لون ' + COLOR_NAMES[i] + '" aria-pressed="' + String(game.color === c) + '"></button>';
        }).join("") + '</div><div class="ng-tools" role="group" aria-label="الفرشاة والتراجع">' +
        '<button type="button" class="ng-btn ghost small" data-a="brush" data-v="4" aria-pressed="' + String(game.brush === 4) + '"><span class="dc-dot s"></span>رفيع</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="brush" data-v="9" aria-pressed="' + String(game.brush === 9) + '"><span class="dc-dot m"></span>وسط</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="brush" data-v="18" aria-pressed="' + String(game.brush === 18) + '"><span class="dc-dot l"></span>عريض</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="color" data-v="#fffdf6" aria-pressed="' + String(game.color === "#fffdf6") + '">🧽 ممحاة</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="undo" disabled>↩ تراجع</button>' +
        '<button type="button" class="ng-btn ghost small" data-a="clear" disabled>🧹 مسح</button></div></div>' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="draw-ok" data-remote-first data-nav-first>خلصت — مرّر الجهاز</button>' +
        '<button type="button" class="ng-btn ghost" data-a="draw-skip">تخطي بلا عقوبة</button></div></div></section>';
    } else if (game.phase === "guess") {
      var t3 = game.turns[game.at], prev3 = game.chains[t3.chain][t3.step - 1];
      h += '<section class="ng-screen"><p class="ng-kicker">وش هالرسمة يا ' + NG.esc(game.players[actorOf(t3)].name) + "؟</p>" +
        '<img class="ng-chain-img" src="' + NG.esc(prev3.img) + '" alt="رسمة للتخمين">' +
        '<div class="ng-card">' + (guessSecs() ? '<span class="ng-timer" id="gtimer" role="timer">' + NG.arNum(game.deadlineAt ? leftNow() : guessSecs()) + "</span>" : "") + '<p class="dc-step-note">اكتب وش تشوف بالرسمة بالضبط — حتى لو طلع غريب، هذا هو الضحك</p><input class="ng-input" id="guess" maxlength="50" autocomplete="off" placeholder="تخمينك: وش كان يرسم؟" aria-label="تخمينك">' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="guess-ok" data-remote-first data-nav-first>ثبّت التخمين ومرّر الجهاز</button>' +
        '<button type="button" class="ng-btn ghost" data-a="guess-skip">تخطي بلا عقوبة</button></div></div></section>';
    } else if (game.phase === "reveal") {
      var chain = game.chains[game.revealChain], starter = game.players[game.revealChain].name;
      h += '<section class="ng-screen"><p class="ng-verdict">سلسلة ' + NG.esc(starter) + " 🎬</p>" +
        '<p class="ng-kicker">سلسلة ' + NG.arNum(game.revealChain + 1) + " من " + NG.arNum(game.chains.length) +
        " · خطوة " + NG.arNum(game.revealStep + 1) + " من " + NG.arNum(chain.length) + "</p>" +
        '<div class="ng-row" role="group" aria-label="اختيار السلسلة">' + game.chains.map(function (_, i) {
          return '<button type="button" class="ng-chip" data-a="chain" data-v="' + i + '" aria-pressed="' + String(i === game.revealChain) + '">' +
            NG.esc(game.players[i].name) + "</button>";
        }).join("") + "</div>" +
        chain.slice(0, game.revealStep + 1).map(function (e, i) {
          return '<div class="ng-chain-step' + (i === game.revealStep ? " dc-latest" : "") + '"><span class="who">' +
            (i === 0 ? "بدأها " + NG.esc(game.players[e.by].name) : e.type === "draw" ? "رسمها " + NG.esc(game.players[e.by].name) : "خمّنها " + NG.esc(game.players[e.by].name)) +
            "</span>" + (e.type === "draw"
              ? '<img class="ng-chain-img" src="' + NG.esc(e.img) + '" alt="رسمة ' + NG.esc(game.players[e.by].name) + '">'
              : '<div class="dc-step-text"><p class="ng-clue">«' + NG.esc(e.text) + "»</p></div>") + "</div>";
        }).join("") +
        '<div class="ng-row">' +
        (game.revealStep < chain.length - 1
          ? '<button type="button" class="ng-btn big" data-a="reveal-next" data-remote-first data-nav-first>وش صار بعدها؟ ←</button>' +
            '<button type="button" class="ng-btn ghost" data-a="reveal-all">اكشف السلسلة كلها</button>'
          : game.revealChain < game.chains.length - 1
            ? '<button type="button" class="ng-btn big" data-a="chain-next" data-remote-first data-nav-first>السلسلة الجاية ←</button>'
            : game.finished
              ? '<button type="button" class="ng-btn big" data-a="over-back" data-remote-first data-nav-first>🏆 رجوع للنتيجة</button>'
              : unseenChain() >= 0
                /* التصويت بعد رؤية كل السلاسل: القفز لآخر سلسلة كان يفتح
                   التصويت على سلاسل ما انشافت أصلًا */
                ? '<button type="button" class="ng-btn big" data-a="chain" data-v="' + unseenChain() +
                  '" data-remote-first data-nav-first>👀 باقي سلسلة ' + NG.esc(game.players[unseenChain()].name) + " ما شفتوها</button>"
                : '<button type="button" class="ng-btn big" data-a="vote-start" data-remote-first data-nav-first>🗳️ يلا نصوّت</button>') +
        "</div></section>";
    } else if (game.phase === "vote-pass") {
      h += NG.passHTML("🗳️", game.players[game.at].name,
        "صوّت لأطرف تحوّل ثم أدق رسم (مو سلسلتك ولا رسمك) — بتمرير واحد",
        "أنا " + game.players[game.at].name + " — صوّت");
    } else if (game.phase === "vote") {
      var opts = [];
      if (game.voteKind === "funny") {
        opts = game.chains.map(function (ch, i) {
          return { v: i, label: "سلسلة " + game.players[i].name + ": «" + ch[0].text + "» ← «" +
            (ch[ch.length - 1].type === "text" ? ch[ch.length - 1].text : "رسمة أخيرة") + "»", mine: i === game.at };
        });
      } else {
        game.chains.forEach(function (ch, ci) {
          ch.forEach(function (e, ei) {
            if (e.type === "draw") opts.push({ v: ci + ":" + ei, img: e.img,
              label: "رسم " + game.players[e.by].name + " لعبارة «" + ch[ei - 1].text + "»", mine: e.by === game.at });
          });
        });
      }
      h += '<section class="ng-screen"><p class="ng-verdict">' +
        (game.voteKind === "funny" ? "😂 أطرف تحوّل؟" : "🎯 أدق رسم؟") + "</p>" +
        '<p class="ng-kicker">صوت ' + NG.esc(game.players[game.at].name) + " سرّي — مصوّت " +
        NG.arNum(game.at + 1) + " من " + NG.arNum(game.players.length) + "</p>" +
        '<div class="ng-vote-grid' + (game.voteKind === "accurate" ? " dc-vote-imgs" : "") + '">' + opts.filter(function (o) { return !o.mine; }).map(function (o) {
          return '<button type="button" class="ng-vote" data-a="vote" data-v="' + o.v + '">' +
            (o.img ? '<img src="' + NG.esc(o.img) + '" alt="">' : "") + NG.esc(o.label) + "</button>";
        }).join("") + "</div></section>";
    } else if (game.phase === "over") {
      var rows = game.players.map(function (p) { return { name: p.name, score: p.points }; });
      var sorted = rows.slice().sort(function (a, b) { return b.score - a.score; });
      h += '<section class="ng-screen"><div class="ng-hero-ic" aria-hidden="true">🏆</div>' +
        '<p class="ng-verdict">' + (sorted[0].score === sorted[1].score ? "تعادل بالضحك والدقة!" : NG.esc(sorted[0].name) + " نجم السلاسل!") + "</p>" +
        NG.standingsHTML(rows, "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first data-remote-safe data-nav-first>🔁 لعبة ثانية</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button>' +
        '<button type="button" class="ng-btn ghost" data-a="reveal-again">🎬 إعادة الكشف</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    if (game.phase === "draw") { bindCanvas(); startDrawTimer(); }
    if (game.phase === "guess") startGuessTimer();
    if (game.phase === "guess" || (game.phase === "seed" && game.ownMode)) {
      var inp = app.querySelector("input"); if (inp) inp.focus();
    }
    NG.focusFirst(app);
    if (game.phase === "reveal" && game._scrollLatest) {
      game._scrollLatest = false;
      var last = app.querySelector(".dc-latest");
      if (last) requestAnimationFrame(function () {
        last.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      });
    }
  }
  function startDrawTimer() {
    if (!drawSecs()) return;
    armDeadline(drawSecs()); save();
    stopTimer = deadlineTimer("timer", drawSecs(), function () { if (game && game.phase === "draw") submitDraw(true); });
  }
  function startGuessTimer() {
    if (!guessSecs()) return;
    armDeadline(guessSecs()); save();
    stopTimer = deadlineTimer("gtimer", guessSecs(), function () { // انتهى وقت التخمين: يُثبَّت المكتوب إن صلح، وإلا كالتخطي بلا عقوبة
      if (!game || game.phase !== "guess") return;
      var g = ((document.getElementById("guess") || {}).value || "").trim();
      var t = game.turns[game.at];
      game.chains[t.chain].push({ type: "text", text: g.length >= 2 ? g : "شيء غامض", by: actorOf(t) });
      advanceTurn();
    });
  }
  /* ---------- لوحة الرسم ---------- */
  var cv = null, ctx = null, drawing = false, lastPt = null;
  function bindCanvas() {
    cv = document.getElementById("cv"); if (!cv) return;
    ctx = cv.getContext("2d");
    ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    game.undoStack = []; game.strokes = game.draftStrokes || 0;
    if (game.draftImg) { /* استئناف: الرسمة الجارية ترجع كما هي لا لوحة بيضاء */
      var dim = new Image();
      dim.onload = function () { ctx.drawImage(dim, 0, 0, cv.width, cv.height); renderKeepCanvas(); };
      dim.src = game.draftImg;
    }
    function pos(e) {
      var r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * cv.width, (e.clientY - r.top) / r.height * cv.height];
    }
    cv.addEventListener("pointerdown", function (e) {
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      game.undoStack.push({ img: cv.toDataURL(), strokes: game.strokes });
      if (game.undoStack.length > 30) game.undoStack.shift();
      drawing = true; lastPt = pos(e); game.strokes++;
      ctx.strokeStyle = game.color; ctx.lineWidth = game.brush;
      ctx.beginPath(); ctx.moveTo(lastPt[0], lastPt[1]); ctx.lineTo(lastPt[0] + .1, lastPt[1] + .1); ctx.stroke();
    });
    cv.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      var p = pos(e);
      ctx.strokeStyle = game.color; ctx.lineWidth = game.brush;
      ctx.beginPath(); ctx.moveTo(lastPt[0], lastPt[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
      lastPt = p;
    });
    ["pointerup", "pointercancel"].forEach(function (ev) {
      cv.addEventListener(ev, function () { drawing = false;
        game.draftImg = cv.toDataURL("image/jpeg", .82); game.draftStrokes = game.strokes;
        save(); renderKeepCanvas(); });
    });
  }
  function submitDraw(timedOut) {
    if (!cv) return;
    if (!game.strokes && !timedOut) { err = "ارسم شيئًا أول — حتى لو خطوط بسيطة";
      var ee = document.getElementById("err"); if (ee) ee.textContent = err;
      var db = app.querySelector('[data-a="draw-ok"]'); if (db) db.disabled = false;
      return; } /* بلا render: لا مؤقت يتصفّر ولا لوحة تتمسح، والزر يرجع مفعّلًا */
    err = "";
    var t = game.turns[game.at];
    /* تصغير للذاكرة: ٥٠٠×٣٧٥ JPEG */
    var small = document.createElement("canvas"); small.width = 500; small.height = 375;
    var sctx = small.getContext("2d");
    sctx.fillStyle = "#fffdf6"; sctx.fillRect(0, 0, 500, 375);
    sctx.drawImage(cv, 0, 0, 500, 375);
    game.chains[t.chain].push({ type: "draw", img: small.toDataURL("image/jpeg", .82), by: actorOf(t) });
    advanceTurn();
  }
  function advanceTurn() {
    game.draftImg = ""; game.draftStrokes = 0; game.deadlineAt = 0; game.deadlineFor = "";
    game.at++; NG.SFX.tap();
    if (game.at >= game.turns.length) {
      game.phase = "reveal"; game.revealChain = 0; game.revealStep = 0; NG.SFX.fanfare();
    } else game.phase = "turn-pass";
    render();
  }
  function endGame() {
    game.phase = "over"; game.finished = true; NG.clearState(STATE_KEY); saved = null;
    var sorted = game.players.slice().sort(function (a, b) { return b.points - a.points; });
    /* الجوائز تتقاسمها المتعادلون (كان الأول بالترتيب ياخذها وحده عند التعادل) */
    var awards = [], fA = NG.topAward(game.players, function (x) { return x.name; },
        function (x) { return x.funny || 0; }, 0),
      aA = NG.topAward(game.players, function (x) { return x.name; },
        function (x) { return x.accurate || 0; }, 0);
    if (fA) awards.push({ icon: "😂", title: "أطرف تحوّل", who: fA.who,
      note: NG.arNum(fA.v) + " صوت ضحك" });
    if (aA) awards.push({ icon: "🎯", title: "أدق رسم", who: aA.who,
      note: NG.arNum(aA.v) + " صوت دقة" });
    game.honorHTML = NG.record("dc", game.uid,
      game.players.map(function (p) { return { name: p.name, score: p.points }; }),
      { allowZero: true, winner: sorted[0].points > sorted[1].points ? sorted[0].name : null,
        awards: awards });
    NG.SFX.fanfare(); render();
  }
  function startGame() {
    names = NG.readNames(app);
    err = NG.validateNames(names, 4);
    if (err) { var el = document.getElementById("err"); if (el) el.textContent = err; var sb = app.querySelector('[data-a="start"]'); if (sb) sb.disabled = false; return; }
    names = names.map(function (n) { return n.trim(); });
    NG.saveNames(names);
    var n = names.length, turns = [];
    for (var s = 1; s < n; s++) for (var c = 0; c < n; c++) turns.push({ chain: c, step: s });
    game = { uid: NG.uid("dc"), timerSecs: settings.timer, guessTimerSecs: settings.guessTimer,
      deck: NG.deck("dc_used_v1", BANK, function (x) { return x.id; }),
      players: names.map(function (nm) { return { name: nm, points: 0, funny: 0, accurate: 0 }; }),
      chains: names.map(function () { return []; }), turns: turns,
      at: 0, phase: "seed-pass", color: COLORS[0], brush: 9, seenChains: [], finished: false };
    game.seedText = game.deck.next().text; game.rerolled = false; game.ownMode = false;
    render();
  }

  function onClick(e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a"), v = b.getAttribute("data-v");
    /* idempotent: تعطيل زر الإرسال فورًا — الضغطة المكررة على نفس الزر لا تكرر الأثر،
       وزر اللاعب التالي عنصر جديد مفعّل */
    if (["clue-ok","ans-ok","guess-ok","draw-ok","seed-ok","approve","lock","side","start","again"].indexOf(a) >= 0) {
      if (b.disabled) return;
      b.disabled = true;
    }
    if (a === "chip") {
      if (NG.readNames(app).length) names = NG.readNames(app);
      var k = b.getAttribute("data-k");
      settings[k] = +v;
      if (k === "sound") NG.setSound(settings.sound);
      saveSettings(); renderHome(); return;
    }
    var na = NG.namesAction(a, v, names, app, DEFAULTS);
    if (na) { names = na; renderHome(); return; }
    if (a === "resume" && saved) {
      game = Object.assign({ seenChains: [], finished: false }, saved,
        { deck: NG.deck("dc_used_v1", BANK, function (x) { return x.id; }),
          color: COLORS[0], brush: 9 });
      if (game.timerSecs == null) game.timerSecs = settings.timer;
      if (game.guessTimerSecs == null) game.guessTimerSecs = settings.guessTimer;
      err = ""; render(); return;
    }
    if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); return; }
    if (a === "how") { renderHow(); scrollTopSoon(); return; }
    if (a === "home") return renderHome(true);
    if (a === "start" || a === "again") {
      if (a === "again") { names = game.players.map(function (p) { return p.name; }); renderHome(true); }
      return startGame();
    }
    if (!game) return;
    if (a === "pass-ok") {
      if (game.phase === "seed-pass") { game.phase = "seed"; err = ""; }
      else if (game.phase === "turn-pass") { game.phase = game.turns[game.at].step % 2 === 1 ? "draw" : "guess"; err = ""; }
      else if (game.phase === "vote-pass") { game.phase = "vote"; }
      render();
    }
    else if (a === "reroll") { game.seedText = game.deck.next().text; game.rerolled = true; render(); }
    else if (a === "own") { game.ownMode = true; render(); }
    else if (a === "seed-ok") {
      var text = game.seedText;
      if (game.ownMode) {
        text = ((document.getElementById("own") || {}).value || "").trim();
        if (text.length < 3) { err = "اكتب عبارة قصيرة قابلة للرسم"; render(); return; }
      }
      /* عبارتا بداية متطابقتان = سلسلتان نسخة وتصويت مشوّش */
      var flatSeed = NG.norm(text).replace(/ /g, "");
      if (game.chains.some(function (ch) {
            return ch.length && NG.norm(ch[0].text).replace(/ /g, "") === flatSeed; })) {
        err = "هذي العبارة بدأت سلسلة ثانية — اختر غيرها"; render(); return;
      }
      err = "";
      game.chains[game.at].push({ type: "text", text: text, by: game.at });
      game.at++; NG.SFX.tap();
      if (game.at >= game.players.length) { game.at = 0; game.phase = "turn-pass"; }
      else {
        game.phase = "seed-pass"; game.seedText = game.deck.next().text;
        game.rerolled = false; game.ownMode = false;
      }
      render();
    }
    else if (a === "color") { game.color = v; renderKeepCanvas(); }
    else if (a === "brush") { game.brush = +v; renderKeepCanvas(); }
    else if (a === "undo") {
      var prev = game.undoStack && game.undoStack.pop();
      if (prev && ctx) { game.strokes = prev.strokes;
        var img = new Image(); img.onload = function () { ctx.drawImage(img, 0, 0);
          game.draftImg = cv.toDataURL("image/jpeg", .82); game.draftStrokes = game.strokes; save(); }; img.src = prev.img; }
      renderKeepCanvas();
    }
    else if (a === "clear") {
      if (ctx && game.strokes) { game.undoStack.push({ img: cv.toDataURL(), strokes: game.strokes });
        ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, cv.width, cv.height); game.strokes = 0;
        game.draftImg = ""; game.draftStrokes = 0; save(); }
      renderKeepCanvas();
    }
    else if (a === "draw-ok") submitDraw(false);
    else if (a === "draw-skip") submitDraw(true);
    else if (a === "guess-skip") {
      var t4 = game.turns[game.at];
      game.chains[t4.chain].push({ type: "text", text: "شيء غامض", by: actorOf(t4) });
      advanceTurn();
    }
    else if (a === "guess-ok") {
      var g = ((document.getElementById("guess") || {}).value || "").trim();
      if (g.length < 2) { err = "اكتب تخمينك للرسمة";
        var ge = document.getElementById("err"); if (ge) ge.textContent = err;
        var gb = app.querySelector('[data-a="guess-ok"]'); if (gb) gb.disabled = false;
        return; }
      err = "";
      var t = game.turns[game.at];
      game.chains[t.chain].push({ type: "text", text: g, by: actorOf(t) });
      advanceTurn();
    }
    else if (a === "chain") { game.revealChain = +v;
      game.revealStep = (game.seenChains || []).indexOf(+v) >= 0 ? game.chains[+v].length - 1 : 0;
      game._scrollLatest = true; render(); }
    else if (a === "reveal-next") { game.revealStep++;
      if (game.revealStep >= game.chains[game.revealChain].length - 1 &&
          (game.seenChains || []).indexOf(game.revealChain) < 0)
        (game.seenChains = game.seenChains || []).push(game.revealChain);
      game._scrollLatest = true; render(); }
    else if (a === "reveal-all") { game.revealStep = game.chains[game.revealChain].length - 1;
      if ((game.seenChains || []).indexOf(game.revealChain) < 0)
        (game.seenChains = game.seenChains || []).push(game.revealChain);
      game._scrollLatest = true; render(); }
    else if (a === "chain-next") {
      if ((game.seenChains || []).indexOf(game.revealChain) < 0)
        (game.seenChains = game.seenChains || []).push(game.revealChain);
      game.revealChain++; game.revealStep = 0; game._scrollLatest = true; render();
    }
    else if (a === "over-back") { game.phase = "over"; render(); }
    else if (a === "vote-start") {
      if (unseenChain() >= 0) { game.revealChain = unseenChain(); game.revealStep = 0; render(); return; }
      game.voteKind = "funny"; game.at = 0; game.phase = "vote-pass"; render();
    }
    else if (a === "vote") {
      if (game.voteKind === "funny") { game.players[+v].points += 2; game.players[+v].funny = (game.players[+v].funny || 0) + 1; }
      else {
        var parts = v.split(":");
        var drawer = game.chains[+parts[0]][+parts[1]].by; game.players[drawer].points += 1; game.players[drawer].accurate = (game.players[drawer].accurate || 0) + 1;
      }
      NG.SFX.tap();
      if (game.voteKind === "funny") { game.voteKind = "accurate"; render(); }
      else {
        game.at++; game.voteKind = "funny";
        if (game.at >= game.players.length) endGame();
        else { game.phase = "vote-pass"; render(); }
      }
    }
    else if (a === "reveal-again") { game.phase = "reveal"; game.revealChain = 0; game.revealStep = 0; render(); }
  }
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]");
    var adv = b && ADV.indexOf(b.getAttribute("data-a")) >= 0;
    if (adv && !guard.tryAdvance(e)) return;
    onClick(e);
    if (adv) guard.shield();
  });
  app.addEventListener("input", function () { guard.reset(); });
  /* تغيير اللون/الفرشاة لا يمسح الرسمة: نحدّث الأزرار فقط */
  function renderKeepCanvas() {
    [].forEach.call(app.querySelectorAll(".ng-swatch"), function (s) {
      s.setAttribute("aria-pressed", String(s.getAttribute("data-v") === game.color));
    });
    [].forEach.call(app.querySelectorAll('[data-a="color"]:not(.ng-swatch)'), function (s) {
      s.setAttribute("aria-pressed", String(s.getAttribute("data-v") === game.color));
    });
    [].forEach.call(app.querySelectorAll('[data-a="brush"]'), function (s) {
      s.setAttribute("aria-pressed", String(+s.getAttribute("data-v") === game.brush));
    });
    var u = app.querySelector('[data-a="undo"]'), cl = app.querySelector('[data-a="clear"]');
    if (u) u.disabled = !(game.undoStack && game.undoStack.length);
    if (cl) cl.disabled = !game.strokes;
  }
  app.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    if (e.target.id === "guess") { e.preventDefault(); var b = app.querySelector('[data-a="guess-ok"]'); if (b) b.click(); }
    if (e.target.id === "own") { e.preventDefault(); var b2 = app.querySelector('[data-a="seed-ok"]'); if (b2) b2.click(); }
  });
  renderHome(true);
  window.__drawchain = { game: function () { return game; } };
})();
