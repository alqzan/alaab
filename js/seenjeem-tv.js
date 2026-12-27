/* «سين جيم» — شاشة التلفزيون: الرئيسية، الإعداد، اللوحة، السؤال، وسائل المساعدة، النهاية، إدارة الأسئلة، وتحكم الجوال (QR).
   المنطق في seenjeem-engine.js؛ هذا الملف للعرض والتحكم فقط. */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var qs = new URLSearchParams(location.search);
  if (qs.has("room")) return; // هذه الصفحة جوال المتحكم → seenjeem-phone.js
  if (window.SJ_NEW && SJ_NEW.on) return; // النسخة الجديدة شغّالة (js/sj-flag.js) → sj-ui.js
  var D = window.SJ_DATA, E = window.SJ_ENGINE, A = window.SJ_AUDIO, Net = window.WshNet;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return AU.esc(s); } /* ALAAB_UTIL */
  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var K = { settings: "sj_settings_v1", match: "sj_match_v1", used: "sj_used_v1", custom: "sj_custom_v1", room: "sj_room_v1" };
  /*RESULTS-2.05-BEGIN قواعد نتائج موحّدة (مكرك/لمّة/وش الصح/سين جيم):
     صفر الكل أو لا جولة محسوبة = لا فائز ولا ميدالية؛ تعادل إيجابي = فوز مشترك أو حسم؛
     مراكز تنافسية: المتساوون نفس المركز والميدالية والتالي يتخطى (١،١،٣ / ١،٢،٢،٤)؛
     ميدالية لمركز ≤٣ وبنقاط موجبة فقط؛ فائز كسر التعادل أول والمتعادلون معه ثانٍ. */
  function resPlaces(rows, val, winKey, key) {
    return rows.map(function (x) {
      var better = 0, xw = winKey != null && key(x) === winKey;
      rows.forEach(function (y) {
        if (y === x) return;
        var yw = winKey != null && key(y) === winKey;
        if (yw && !xw) better++;
        else if (yw === xw && val(y) > val(x)) better++;
      });
      return better + 1;
    });
  }
  function resMedal(rank, val) { return val > 0 && rank <= 3 ? ["🥇", "🥈", "🥉"][rank - 1] : ""; }
  function resKind(topVal, leaders, counted) { if (!counted || !(topVal > 0) || !leaders) return "none"; return leaders > 1 ? "tie" : "win"; } // لا قادة مؤهلين (يدوي وحده) = لا فائز
  /*RESULTS-2.05-END*/
  /* توافق 2.06 مع سين جيم الجديدة: لوحة كاملة محد جاوبها (صفر للكل) يحسمها سؤال الحسم،
     وإجابته الصحيحة تنحسب «صح» وبدون نقاط؛ إنهاء مبكر بلا جولة محسوبة = «لم تُلعب جولة». */
  function sjKind(top, leaders, counted, complete) { if (counted && complete && leaders > 1) return "tie"; return resKind(top, leaders, counted); }
  function endKind() { // none|tie|win بحالة المباراة الحالية
    if (!G) return "none";
    var L = G.leaders(), top = Math.max.apply(null, G.state.teams.map(function (t) { return t.score; })), log = (G.state.log || []).length;
    return sjKind(L.length ? top : 0, L.length, log > 0, log >= G.state.cells.length);
  }

  var TCOL = ["#3B82F6", "#F97316", "#16A34A", "#A855F7"];
  var TNAMES = ["فريق إبراهيم", "الفريق الثاني", "الفريق الثالث", "الفريق الرابع"]; // الأسماء الافتراضية (من 2 إلى 4 فرق)
  var TIMES = [20, 30, 45, 60], DIFFS = [["mix", "منوّع"], ["easy", "أسهل"], ["hard", "أصعب"]];

  /* ---------- البيانات: الأساسية + المضافة ---------- */
  var custom = Store.get(K.custom, null); if (!custom || !Array.isArray(custom.q) || !Array.isArray(custom.cats)) custom = { q: [], cats: [] };
  function saveCustom() { Store.set(K.custom, custom); }
  function allCats() { return D.cats.concat(custom.cats); }
  function catOf(id) { var l = allCats(), i; for (i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return { id: id, name: id, icon: "❔" }; }
  function allQ() { return D.questions.concat(custom.q); }
  function missing(cid) { var out = []; [200, 400, 600].forEach(function (p) { var n = allQ().filter(function (q) { return q.c === cid && q.p === p; }).length; if (n < 2) out.push(p + " (ينقص " + (2 - n) + ")"); }); return out; }

  /* ---------- الإعدادات ---------- */
  var DEF = { names: TNAMES.slice(0, 2), cats: ["ksa", "gen", "sport", "film", "geo", "islam"], time: 30, diff: "mix", sound: true, music: false };
  var settings = Object.assign({}, DEF, Store.get(K.settings, {}) || {});
  (function () { var P = window.MAJLIS_PREFS && MAJLIS_PREFS(); if (!P) return; var pick = function (k, m) { return m[P[k]]; }; if (P.teams) settings.names = P.teams.slice(0, 4); settings.diff = pick("level", { easy: "easy", mix: "mix", hard: "hard" }); settings.time = pick("time", { fast: 20, normal: 30, slow: 45 }); })(); // إعدادات المجلس
  (function () { var FT = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS(); if (FT) settings.names = FT.slice(0, 4); })(); // فرق بطولة ألعاب (حتى 4)
  // «مين بيلعب؟» من «ألعاب»: لو 2–4 أسماء تصير هي الفرق
  function whoSJ() { var W = window.MAJLIS_WHO && MAJLIS_WHO(); return W && W.names.length <= 4 ? W : null; }
  (function () { var W = whoSJ(); if (W) settings.names = W.names.slice(); })();
  (function sanitize() {
    // من n0/n1 القديمة إلى قائمة names (2–4)، و«الفريق الأول» القديم صار «فريق إبراهيم»
    if (!Array.isArray(settings.names) || settings.names.length < 2 || (settings.n0 != null && settings.names === DEF.names)) settings.names = [settings.n0 === "الفريق الأول" ? TNAMES[0] : settings.n0, settings.n1];
    settings.names = settings.names.slice(0, 4).map(function (n, i) { return String(n || TNAMES[i]).trim().slice(0, 18) || TNAMES[i]; });
    delete settings.n0; delete settings.n1;
    var ids = allCats().map(function (c) { return c.id; });
    settings.cats = (Array.isArray(settings.cats) ? settings.cats : []).filter(function (c, i, a) { return ids.indexOf(c) >= 0 && a.indexOf(c) === i; }).slice(0, 6);
    if (TIMES.indexOf(+settings.time) < 0) settings.time = 30; settings.time = +settings.time;
    if (["mix", "easy", "hard"].indexOf(settings.diff) < 0) settings.diff = "mix";
    settings.sound = settings.sound !== false; settings.music = !!settings.music;
  })();
  function saveSettings() { Store.set(K.settings, settings); }
  A.enable(settings.sound);

  /* ---------- حالة التشغيل ---------- */
  var view = "home", G = null, modal = null, showPres = false, T = { left: 0, running: false, call: false, callLeft: 0 };
  var fi = -1, gain = null, edCat = "all", edId = null, edMsg = "", armed = "", setupErr = "", lastTick = Date.now(), lastSec = -1;
  var room = null, net = null, netStatus = "connecting", roster = {};

  function saved() { var m = Store.get(K.match, null); return m && E.validState(m.state) && m.state.phase !== "end" ? m : null; }
  function persist() { if (G) Store.set(K.match, { state: G.state, left: T.left }); }
  function markUsed(id) { var u = Store.get(K.used, {}) || {}; u[id] = 1; Store.set(K.used, u); }
  function qCell() { return G && G.state.cur ? G.state.cells[G.state.cur.i] : null; }

  function toast(t) { AU.toast(t, { selector: "#toast", ms: 2200 }); }
  function celebrate() {
    var cv = $("#confetti"); if (!cv || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var cx = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
    var w = G ? G.winner() : -1, col = w >= 0 ? [TCOL[w], "#ffcf4a", "#fff"] : ["#ffcf4a", "#fff", "#3b82f6", "#f97316"], P = [], i;
    for (i = 0; i < 170; i++) P.push({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .4, vx: (Math.random() - .5) * 5, vy: 2 + Math.random() * 5, s: 6 + Math.random() * 9, c: col[i % col.length], r: Math.random() * 6, vr: (Math.random() - .5) * .35 });
    var f = 0;
    (function step() { cx.clearRect(0, 0, cv.width, cv.height); P.forEach(function (p) { p.x += p.vx; p.y += p.vy; p.vy += .05; p.r += p.vr; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); }); if (++f < 260) requestAnimationFrame(step); else cx.clearRect(0, 0, cv.width, cv.height); })();
  }

  /* ---------- بدء المباراة ---------- */
  function startNew() {
    var bad = settings.cats.filter(function (c) { return missing(c).length; });
    if (settings.cats.length !== 6) { setupErr = "اختر 6 فئات بالضبط (المختار " + settings.cats.length + ")."; render(); return; }
    if (bad.length) { setupErr = "الفئة «" + catOf(bad[0]).name + "» ينقصها أسئلة: " + missing(bad[0]).join("، "); render(); return; }
    setupErr = "";
    var used = Store.get(K.used, {}) || {};
    var st = E.newState({ names: settings.names, cats: settings.cats, time: settings.time, diff: settings.diff }, D, used, custom.q);
    G = E.Game(st, { data: D, used: used, extra: custom.q }); T = { left: 0, running: false, call: false, callLeft: 0 }; fi = firstOpen(); view = "play"; modal = null; gain = null;
    A.play("intro"); persist();
    // لو اختاروا في المجلس «كل واحد بجواله»: نفتح رمز الـQR مباشرة عشان يربطون جوال التحكم
    try { if (localStorage.getItem("majlis_mode") === "phones") { startNet(); modal = "qr"; } } catch (e) {}
    render();
  }
  var away = null; // (1.72) «رجوع» من نص سؤال: «كمّل» يرجّع الوقت (والاتصال) من نفس الثانية
  function resume() {
    if (away && away.g === G && saved()) { T = away.t; away = null; view = "play"; lastSec = -1; if (fi < 0) fi = firstOpen(); render(); return; }
    var m = saved(); if (!m) return;
    G = E.Game(m.state, { data: D, used: Store.get(K.used, {}) || {}, extra: custom.q }); T = { left: +m.left || G.state.time * 1000, running: false, call: false, callLeft: 0 }; view = "play"; fi = firstOpen(); render();
  }
  function firstOpen() { if (!G) return -1; for (var i = 0; i < 36; i++) if (!G.state.cells[i].st) return i; return -1; }

  /* ---------- أفعال اللعب (مشتركة بين التلفزيون والجوال) ---------- */
  function doPick(i) {
    if (!G || !G.pick(i).ok) return;
    A.play("pick"); T = { left: G.state.time * 1000, running: true, call: false, callLeft: 0 }; lastSec = -1; persist(); render();
  }
  function doReveal() { if (!G || !G.reveal().ok) return; T.running = false; T.call = false; A.play("reveal"); persist(); render(); }
  function doAward(team) {
    var c = qCell(), id = c && c.id, r = G && G.award(team); if (!r || !r.ok) return;
    if (id) markUsed(id);
    if (team >= 0) { gain = { team: team, pts: r.pts }; A.play(r.dbl ? "dbl" : "correct"); setTimeout(function () { A.play("score"); }, 260); } else A.play("none");
    T.running = false; T.call = false; fi = firstOpen(); persist();
    if (G.state.phase === "end") { if (endKind() === "win") setTimeout(function () { A.play("win"); celebrate(); }, 500); clearMatch(); } // صفر/تعادل معلّق: لا احتفال فائز
    render();
  }
  function clearMatch() { Store.set(K.match, null); }
  /* تراجع بعد شاشة النهاية: نشيل تسجيل المباراة من «شيخ الجلسة» (ترجع تنسجل لما تنتهي من جديد) */
  function honorDrop(uid) { try { var k = (window.MAJLIS_HONOR && MAJLIS_HONOR.KEY) || "majlis_honor", h = JSON.parse(localStorage.getItem(k) || "[]"); if (Array.isArray(h)) localStorage.setItem(k, JSON.stringify(h.filter(function (e) { return !(e && e.uid === uid); }))); } catch (e) {} }
  function doLife(kind) {
    if (!G) return; var r = G.useLife(kind); if (!r.ok) return;
    if (kind === "call") { T.running = false; T.call = true; T.callLeft = 30000; A.play("call"); }
    else if (kind === "dbl") A.play("dbl"); else A.play("life");
    persist(); render();
  }
  function doEndCall() { if (!T.call) return; T.call = false; T.callLeft = 0; T.running = G && !G.state.cur.revealed && T.left > 0; A.play("tap"); render(); }
  function doWrong() { if (!G || !G.wrongAttempt().ok) return; T.left = G.state.time * 1000; T.running = true; lastSec = -1; A.play("wrong"); persist(); render(); }
  function doPause() { if (!G || G.state.phase !== "q" || G.state.cur.revealed) return; if (T.call) return; if (T.left <= 0) return; T.running = !T.running; A.play("tap"); persist(); render(); }
  function doCancel() { if (!G || !G.cancel().ok) return; T.running = false; fi = firstOpen(); A.play("tap"); persist(); render(); }
  function doSwap() { var c = qCell(), old = c && c.id; if (!G || !G.swap().ok) return; if (old) markUsed(old); T = { left: G.state.time * 1000, running: true, call: false, callLeft: 0 }; lastSec = -1; A.play("pick"); persist(); render(); }
  function doEnd() { if (!G) return; G.end(); clearMatch(); modal = null; if (endKind() === "win") { A.play("win"); celebrate(); } render(); }

  /* ---------- المؤقت ---------- */
  setInterval(function () {
    var now = Date.now(), dt = Math.min(500, now - lastTick); lastTick = now;
    if (view !== "play" || !G || G.state.phase !== "q" || G.state.cur.revealed) return;
    if (T.call) {
      T.callLeft -= dt; if (T.callLeft <= 0) { doEndCall(); A.play("timeout"); return; }
      paintTimer(); return;
    }
    if (!T.running) return;
    T.left -= dt;
    var sec = Math.ceil(T.left / 1000);
    if (T.left <= 0) { T.left = 0; T.running = false; A.play("timeout"); persist(); render(); return; }
    if (sec !== lastSec) { lastSec = sec; if (sec <= 5) A.play("urgent"); else if (sec <= 10) A.play("tick"); }
    paintTimer();
  }, 200);
  setInterval(function () { if (G && G.state.phase === "q") { persist(); broadcast(); } }, 2000);
  function paintTimer() {
    var r = $("#ring"), n = $("#tnum"); if (!r || !n) return;
    var total = T.call ? 30000 : G.state.time * 1000, left = T.call ? T.callLeft : T.left;
    r.style.setProperty("--p", Math.max(0, left / total).toFixed(3)); n.textContent = Math.max(0, Math.ceil(left / 1000));
    r.classList.toggle("low", !T.call && left <= 5000 && left > 0);
    var cb = $("#callsec"); if (cb) cb.textContent = Math.max(0, Math.ceil(T.callLeft / 1000));
  }

  /* ---------- الشاشات ---------- */
  function vHome() {
    var m = saved();
    // «بيت اللعبة» الموحّد (نسخة 0.96 — MAJLIS_HOME في majlis.js)
    var ready = whoSJ() && settings.cats.length === 6;
    return '<section class="screen home mj-home" data-mjhome="sj"><div class="emoji-row mj-emb" aria-hidden="true"><span>❓</span><span>🏆</span><span>⏱️</span></div>' +
      '<h1 class="sj-logo mj-title">سين جيم<small>مسابقة العائلة: من 2 إلى 4 فرق · ست فئات · 36 سؤالاً</small></h1>' +
      MAJLIS_HOME.acts({ key: "sj", wrap: "stack", resume: m ? { a: 'data-a="resume"', t: "كمّل المباراة المحفوظة" } : null,
        start: { a: 'data-a="' + (ready ? "start" : "setup") + '"' },
        more: [{ a: 'data-a="settings"', t: "⚙️ الإعدادات" }] }) + "</section>"; // (0.96) «الفئات والوقت» صارت داخل الإعدادات
  }
  function chipsOf(list, cur, act) { return '<div class="chips">' + list.map(function (x) { var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x + " ثانية"; return '<button class="chip" data-a="' + act + '" data-v="' + esc(v) + '" aria-pressed="' + (String(cur) === String(v)) + '">' + esc(l) + "</button>"; }).join("") + "</div>"; }
  function vSetup() {
    var s = settings, sel = s.cats;
    var teams = whoSJ() ? MAJLIS_WHO_NOTE(s.names) : s.names.map(function (n, t) { return '<label class="tname" style="--c:' + TCOL[t] + '"><span class="dot"></span><input type="text" id="tn' + t + '" maxlength="18" value="' + esc(n) + '" aria-label="اسم الفريق ' + (t + 1) + '"></label>'; }).join("") +
      '<div class="row"><button class="btn sm" data-a="tadd"' + (s.names.length >= 4 ? " disabled" : "") + '>＋ فريق</button><button class="btn sm" data-a="tdel"' + (s.names.length <= 2 ? " disabled" : "") + ">− فريق</button><span class=\"hint\">" + s.names.length + " فرق</span></div>";
    var grid = allCats().map(function (c) {
      var i = sel.indexOf(c.id), miss = missing(c.id), dis = miss.length && i < 0;
      return '<button class="chip" data-a="cat" data-v="' + esc(c.id) + '" aria-pressed="' + (i >= 0) + '"' + (dis ? " disabled" : "") + (miss.length ? ' title="ينقص: ' + esc(miss.join("، ")) + '"' : "") + ">" + (i >= 0 ? '<span class="no">' + (i + 1) + "</span>" : "") + c.icon + " " + esc(c.name) + "</button>";
    }).join("");
    var ord = sel.map(function (id, i) { var c = catOf(id); return '<div class="it"><b>' + (i + 1) + "</b><span>" + c.icon + " " + esc(c.name) + '</span><button class="btn sm" data-a="up" data-v="' + i + '"' + (i === 0 ? " disabled" : "") + ' aria-label="للأعلى">▲</button><button class="btn sm" data-a="down" data-v="' + i + '"' + (i === sel.length - 1 ? " disabled" : "") + ' aria-label="للأسفل">▼</button></div>'; }).join("") || '<p class="hint">لم تُختر فئات بعد.</p>';
    // تبويبات فوق (نسخة 0.89 — MAJLIS_TABS): كل تبويب يركب بالشاشة بدون نزول
    var TB = MAJLIS_TABS, bar = TB.bar("sj", [["teams", "<i>👥</i> الفرق"], ["rules", "<i>⏱</i> الوقت<span class=\"mj-long\"> والصعوبة</span>"], ["cats", "<i>🗂</i> الفئات<span class=\"mj-long\"> " + sel.length + "/6</span>"], ["order", "<i>↕️</i> الترتيب"], ["more", "<i>🔊</i> الصوت<span class=\"mj-long\"> والأسئلة</span>"]]);
    return '<section class="screen ts"><div class="head"><h2>إعدادات<span class="mj-long"> سين جيم</span></h2></div>' + bar +
      '<div class="setup tabbed"><div ' + TB.pane("sj", "teams", "col panel") + '><span class="sec-t">الفرق</span><div class="field"><span class="lbl">أسماء الفرق (من 2 إلى 4)</span><div class="tnames">' + teams + "</div></div></div>" +
      '<div ' + TB.pane("sj", "rules", "col panel") + '><span class="sec-t">الوقت والصعوبة</span><div class="field"><span class="lbl">مدة الإجابة</span>' + chipsOf(TIMES, s.time, "time") + '</div>' +
      '<div class="field"><span class="lbl">مستوى صعوبة الأسئلة</span>' + chipsOf(DIFFS, s.diff, "diff") + '<span class="hint">يؤثر على اختيار الأسئلة داخل كل مستوى (200 / 400 / 600).</span></div></div>' +
      '<div ' + TB.pane("sj", "cats", "col panel") + '><span class="sec-t">اختر 6 فئات (' + sel.length + "/6)</span><div class=\"row\"><span class=\"lbl\">اختر 6 فئات (" + sel.length + "/6) — رقمها = مكانها على اللوحة</span><button class=\"btn sm\" data-a=\"rand\">🎲 اختيار عشوائي</button><button class=\"btn sm\" data-a=\"clear\">مسح</button></div><div class=\"catgrid\">" + grid + '</div></div>' +
      '<div ' + TB.pane("sj", "order", "col panel") + '><span class="sec-t">ترتيب الفئات على اللوحة</span><span class="lbl">ترتيب الفئات على اللوحة (▲▼ للتحريك)</span><div class="ord">' + ord + "</div></div>" +
      '<div ' + TB.pane("sj", "more", "col panel") + '><span class="sec-t">الصوت والأسئلة</span>' + vMore() + "</div></div>" +
      (setupErr ? '<p class="err" role="alert">' + esc(setupErr) + "</p>" : "") +
      '<div class="setup-foot"><button class="btn go huge" data-a="start"' + (sel.length === 6 ? "" : " disabled") + '>ابدأ المباراة ▶</button><span class="summary">' + s.names.map(esc).join(" ضد ") + " · " + s.time + " ث · " + ({ mix: "منوّع", easy: "أسهل", hard: "أصعب" }[s.diff]) + "</span></div></section>";
  }
  /* «طريقة اللعب» المصوّرة (نسخة 0.92 — MAJLIS_HOWTO في majlis.js) */
  MAJLIS_HOWTO.add("sj", {
    name: "سين جيم", icon: "❓", color: "#7a2e1d", btn: "كيف نجمع النقاط؟", peek: ["❓", "💰", "🏆"], start: '.home .stack > button:not([data-a="resume"])',
    slides: function () {
      var h = MAJLIS_HOWTO.h, row = function (v, d) { var a = []; for (var i = 0; i < 6; i++) a.push([v, "a", d]); return a; };
      return [
        { t: "لوحة فيها 6 فئات 🗂️", p: "من 2 إلى 4 فرق، و<b>6 فئات</b> وكل فئة 6 أسئلة: سؤالين بـ<b>200</b> وسؤالين بـ<b>400</b> وسؤالين بـ<b>600</b>.",
          art: h.g(6, [["🕌", "w", 0], ["📚", "w", 0], ["⚽", "w", 0], ["🌍", "w", 0], ["🍲", "w", 0], ["🎬", "w", 0]].concat(row(200, 0.6), row(400, 1.1), row(600, 1.6))) },
        { t: "اختاروا السؤال 👆", p: "الفرق تتناوب: كل فريق يختار <b>فئة وقيمة</b>. كل ما زادت القيمة زاد التحدي… وزادت النقاط.",
          art: h.r(h.g(1, [["200", "a"], ["400", "a glow pop", 0.5], ["600", "a"]], "big") + h.x("←", "arrow", 1) + h.c("🌍 جغرافيا · 400<small>وش عاصمة اليابان؟</small>", "w fl", 1.5), "nw") },
        { t: "جاوبوا… أو تنسرق! 🥷", p: "صاحب الدور يجاوب أول. غلط أو خلص وقته؟ <b>الفريق الثاني يقدر يسرق النقاط</b>.",
          art: h.v(h.r(h.c("الفريق الأول", "bl", 0) + h.b("كيوتو", "", 0.5) + h.e("❌", "sm pop", 1), "nw") + h.r(h.c("الفريق الثاني", "o", 1.6) + h.b("طوكيو", "", 2) + h.e("✅", "sm pop", 2.5) + h.c("+400", "g pop", 3), "nw")) },
        { t: "وسائل المساعدة 🛟", p: "لكل فريق مرة وحدة بس: <b>② جاوب جوابين</b> (محاولتين بدل وحدة) و<b>×2 دبل النقاط</b> (قبل كشف الإجابة).",
          tip: "الوسائل لصاحب الدور بالسؤال الحالي.",
          art: h.r(h.c(h.x("②", "big") + "جاوب جوابين", "", 0) + h.c(h.x("×2", "big") + "دبل النقاط", "y", 0.8), "nw wide") },
        { t: "اكشفوا وحدّدوا الفايز 🏆", p: "اضغطوا <b>«كشف الإجابة»</b> وحدّدوا مين فاز بالسؤال (أو لا أحد)، والنقاط تنضاف لحالها والسؤال يتقفل. الأعلى نقاط يفوز.",
          tip: "بالريموت: الأسهم وOK. ويقدر أحد يتحكم من جواله بزر «📱 تحكم بالجوال».",
          art: h.v(h.c("👁 كشف الإجابة", "k", 0) + h.r(h.p("الفريق الأول", "", 0.8) + h.p("الفريق الثاني ✓", "g", 1.1) + h.p("لا أحد", "", 1.4)) + h.e("🏆", "xl pop", 2.2)) }
      ];
    }
  });

  function vMore() { // تبويب «الصوت والأسئلة» داخل الإعدادات (كانت صفحة إعدادات منفصلة قبل 0.96)
    return '<label class="toggle"><input type="checkbox" data-a="sfx"' + (settings.sound ? " checked" : "") + '><span>🔊 المؤثرات الصوتية</span></label>' +
      '<label class="toggle"><input type="checkbox" data-a="mus"' + (settings.music ? " checked" : "") + '><span>🎵 موسيقى خلفية</span></label>' +
      '<button class="btn big" data-a="editor">✏️ إدارة الأسئلة والفئات (' + allQ().length + " سؤالاً، " + allCats().length + " فئة)</button>" +
      '<button class="btn" data-a="resetused">' + (armed === "used" ? "اضغط مرة ثانية للتأكيد" : "♻️ تصفير سجل الأسئلة التي لُعبت") + "</button>" +
      '<p class="hint">سجل الأسئلة هو ما يجعل كل مباراة تختار أسئلة جديدة؛ تصفيره يسمح بظهورها من جديد.</p>';
  }
  function vEditor() {
    var cats = allCats(), list = allQ().filter(function (q) { return edCat === "all" || q.c === edCat; });
    var isC = function (id) { return custom.q.some(function (x) { return x.id === id; }); };
    var ed = edId ? custom.q.filter(function (x) { return x.id === edId; })[0] : null;
    var rows = list.map(function (q) {
      var mine = isC(q.id);
      return '<div class="edrow"><span class="tag">' + esc(catOf(q.c).name) + '</span><span class="tag">' + q.p + "</span><span>" + esc(q.q) + "</span><span><b>" + esc(q.a) + "</b></span>" +
        (mine ? '<span><button class="btn sm" data-a="edit" data-v="' + esc(q.id) + '">✏️</button> <button class="btn sm bad" data-a="deleteq" data-v="' + esc(q.id) + '">' + (armed === "q" + q.id ? "تأكيد؟" : "✕") + "</button></span>" : '<span class="tag">أساسي</span>') + "</div>";
    }).join("");
    return '<section class="screen"><div class="head"><h2>إدارة الأسئلة</h2><button class="btn ghost" data-a="settings" data-v="more">رجوع للإعدادات</button></div>' +
      '<div class="panel" style="display:grid;gap:10px"><div class="edform"><div class="field"><span class="lbl">الفئة</span><select id="ed-c">' + cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + ((ed ? ed.c : (edCat !== "all" ? edCat : "")) === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") + '</select></div>' +
      '<div class="field"><span class="lbl">القيمة</span><select id="ed-p">' + [200, 400, 600].map(function (p) { return '<option value="' + p + '"' + (ed && ed.p === p ? " selected" : "") + ">" + p + "</option>"; }).join("") + '</select></div>' +
      '<div class="field"><span class="lbl">السؤال</span><input type="text" id="ed-q" maxlength="200" value="' + esc(ed ? ed.q : "") + '"></div><div class="field"><span class="lbl">الجواب (قصير وواضح)</span><input type="text" id="ed-a" maxlength="80" value="' + esc(ed ? ed.a : "") + '"></div>' +
      '<button class="btn go" data-a="saveq">' + (ed ? "حفظ التعديل" : "➕ إضافة") + "</button></div>" +
      '<div class="edform"><div class="field"><span class="lbl">فئة جديدة (الاسم)</span><input type="text" id="nc-n" maxlength="26"></div><div class="field"><span class="lbl">رمز</span><input type="text" id="nc-i" maxlength="4" value="📚"></div><div></div><div></div><button class="btn" data-a="addcat">➕ إضافة فئة</button></div>' +
      '<div class="row" style="justify-content:flex-start"><button class="btn" data-a="share"' + (custom.q.length || custom.cats.length ? "" : " disabled") + '>📤 شارك أسئلتكم (' + custom.q.length + ')</button><button class="btn" data-a="import">📥 أضف حزمة أسئلة</button></div>' +
      (edMsg ? '<p class="err" role="status">' + esc(edMsg) + "</p>" : "") +
      '<div class="field"><span class="lbl">عرض</span><select id="ed-f"><option value="all">كل الفئات</option>' + cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (edCat === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") + "</select></div></div>" +
      '<div class="scroll panel">' + (rows || '<p class="hint">لا أسئلة.</p>') + "</div></section>";
  }

  function lifeHtml(t) { return '<div class="lf">' + E.LIFE.map(function (k) { var used = G.state.teams[t].life[k]; return '<span class="l' + (used ? " used" : "") + '">' + { two: "②", call: "📞", dbl: "×2" }[k] + " " + E.LIFE_NAME[k] + "</span>"; }).join("") + "</div>"; }
  function teamCard(t) {
    var S = G.state, tm = S.teams[t], on = S.turn === t && S.phase !== "end", g = gain && gain.team === t;
    return '<div class="tc' + (on ? " on" : "") + (g ? " gain" : "") + '" style="--c:' + TCOL[t] + '"><div><div class="nm">' + esc(tm.name) + '<span class="turn">🎯 الدور</span></div>' + lifeHtml(t) + '</div><div class="sc">' + tm.score + "</div>" + '<span class="adj"><button type="button" data-a="padj" data-t="' + t + '" data-v="-100" aria-label="إنقاص ١٠٠ نقطة">−</button><button type="button" data-a="padj" data-t="' + t + '" data-v="100" aria-label="زيادة ١٠٠ نقطة">+</button></span>' + (g ? '<span class="plus">+' + gain.pts + "</span>" : "") + "</div>";
  }
  function vBoard() {
    var S = G.state, h = S.cats.map(function (id) { var c = catOf(id); return '<div class="ch"><i>' + c.icon + "</i>" + esc(c.name) + "</div>"; }).join(""), cells = "";
    for (var r = 0; r < 6; r++) for (var ci = 0; ci < 6; ci++) {
      var i = ci * 6 + r, c = S.cells[i];
      cells += '<button class="cell p' + c.p + (c.st ? " t" + (c.by < 0 ? "x" : c.by) : "") + (i === fi && !c.st ? " sel" : "") + '" data-a="pick" data-i="' + i + '"' + (c.st ? ' disabled data-mark="' + (c.by < 0 ? "✖" : "✔") + '"' : "") + ' aria-label="' + esc(catOf(c.c).name) + " " + c.p + (c.st ? " (مُجاب)" : "") + '">' + c.p + "</button>";
    }
    return '<div class="board">' + h + cells + "</div><p class=\"hintline\">دور " + esc(S.teams[S.turn].name) + " في اختيار الفئة والقيمة · المتبقي " + G.remaining() + " سؤالاً</p>";
  }
  function vQuestion() {
    var S = G.state, cur = S.cur, c = S.cells[cur.i], turn = S.turn, tm = S.teams[turn], rv = cur.revealed;
    var total = T.call ? 30000 : S.time * 1000, left = T.call ? T.callLeft : T.left;
    var life = E.LIFE.map(function (k) { return '<button class="btn sm' + (k === "dbl" ? " gold" : "") + '" data-a="life" data-v="' + k + '"' + (G.canUse(k) ? "" : " disabled") + ">" + { two: "②", call: "📞", dbl: "×2" }[k] + " " + E.LIFE_NAME[k] + "</button>"; }).join("");
    var foot;
    if (!rv) {
      foot = '<div class="qf">' + life + "</div><div class=\"qf\">" +
        (cur.twoBy >= 0 && cur.attempt === 1 ? '<button class="btn bad" data-a="wrong">✘ المحاولة الأولى خاطئة</button>' : "") +
        '<button class="btn huge gold" data-a="reveal">👁 كشف الإجابة</button>' +
        '<button class="btn" data-a="pause"' + (T.call || T.left <= 0 ? " disabled" : "") + ">" + (T.running ? "⏸ إيقاف الوقت" : "▶ استئناف") + "</button>" +
        ('<button class="btn" data-a="swap"' + (G.canSwap() ? "" : " disabled") + '>🔄 بدّل السؤال (' + (S.swaps[S.turn] ? "مرة لفريقكم" : "استخدمتوها") + ")</button>") +
        (G.canCancel() ? '<button class="btn" data-a="cancel">↩ رجوع للّوحة (مرة وحدة لفريقكم)</button>' : "") + "</div>";
    } else {
      foot = '<div class="qf"><span class="lbl">من فاز بالسؤال؟</span>' + S.teams.map(function (tm, t) { return '<button class="btn huge" style="background:' + TCOL[t] + ';color:#fff" data-a="award" data-v="' + t + '">' + esc(tm.name) + "</button>"; }).join("") + '<button class="btn huge" data-a="award" data-v="-1">لا أحد</button></div>';
    }
    var tstate = T.left <= 0 && !rv && !T.call ? '<b style="color:#b91c1c">⏰ انتهى الوقت</b>' : "";
    return '<div class="q' + (cur.dblBy >= 0 ? " dbl" : "") + (rv ? " rv" : "") + '" role="dialog" aria-label="السؤال"><div class="qh"><span class="cat">' + catOf(c.c).icon + " " + esc(catOf(c.c).name) + " — دور " + esc(tm.name) + "</span>" +
      (cur.dblBy >= 0 ? '<span class="x2">×2 دبل</span>' : "") + (cur.twoBy >= 0 ? '<span class="att">المحاولة ' + cur.attempt + " من 2</span>" : "") + '<span class="val">' + c.p + "</span></div>" +
      '<div class="qb"><div class="qt">' + esc(c.q) + "</div>" + (rv ? '<div class="ans"><small>الإجابة</small>' + esc(c.a) + "</div>" : "") +
      (!rv ? '<div class="timer"><div class="ring' + (T.call ? " call" : "") + '" id="ring" style="--p:' + Math.max(0, left / total).toFixed(3) + '"><b id="tnum">' + Math.max(0, Math.ceil(left / 1000)) + "</b></div>" + tstate + "</div>" : "") +
      (T.call ? '<div class="callban">📞 اتصال بصديق — <span id="callsec">' + Math.ceil(T.callLeft / 1000) + '</span> ثانية <button class="btn sm" data-a="callend">إنهاء الاتصال</button></div>' : "") + "</div>" + foot + "</div>";
  }
  function vEnd() {
    var S = G.state, st = G.stats(), tn = function (t) { return esc(S.teams[t].name); };
    var ids = S.teams.map(function (x, i) { return i; });
    var best = ids.map(function (t) { var b = st.best[t]; return b ? tn(t) + ": أعلى سؤال فاز به «" + esc(catOf(b.c).name) + "» بـ " + b.pts + " نقطة" + (b.dblWon ? " (دبل)" : "") : null; }).filter(Boolean);
    var hl = best.concat(ids.map(function (t) { return st.streak[t] > 1 ? tn(t) + ": أطول سلسلة إجابات صحيحة متتالية " + st.streak[t] : null; }).filter(Boolean),
      ids.map(function (t) { return st.dblWins[t] ? tn(t) + ": كسب الدبل " + st.dblWins[t] + " مرة" : null; }).filter(Boolean),
      st.lifeUsed.some(function (x) { return x > 0; }) ? [ids.map(function (t) { return tn(t) + " استخدم " + st.lifeUsed[t] + " من وسيلتين"; }).join("، ")] : []);
    var counted = (S.log || []).length > 0, L = G.leaders(), top = Math.max.apply(null, st.scores);
    var kind = sjKind(L.length ? top : 0, L.length, counted, (S.log || []).length >= S.cells.length), tied = kind === "tie", TR = S.tieRes;
    var w = tied && TR && TR.win >= 0 ? TR.win : kind === "win" ? L[0] : -1;
    var H = window.MAJLIS_HONOR, aw = [];
    if (H && counted) {
      var rows = ids.map(function (t) { return { name: S.teams[t].name, c: st.correct[t], streak: st.streak[t] || 0, dbl: st.dblWins[t] || 0, big: st.best[t] ? st.best[t].pts : 0 }; });
      var a1 = H.top(rows, function (x) { return x.name; }, function (x) { return x.c; }, 0), a2 = H.top(rows, function (x) { return x.name; }, function (x) { return x.streak; }, 1), a3 = H.top(rows, function (x) { return x.name; }, function (x) { return x.big; }, 0), a4 = H.top(rows, function (x) { return x.name; }, function (x) { return x.dbl; }, 0);
      aw = [a1 && { icon: "⭐", title: "أكثر إجابات", who: a1.who, note: a1.v + " صح" }, a2 && { icon: "🔥", title: "أطول سلسلة", who: a2.who, note: a2.v + " ورا بعض" }, a3 && { icon: "💰", title: "أعلى سؤال", who: a3.who, note: a3.v + " نقطة" }, a4 && { icon: "🎰", title: "ملك الدبل", who: a4.who, note: a4.v + (a4.v === 1 ? " مرة" : " مرات") }].filter(Boolean);
      if (kind !== "none") H.record({ game: "sj", uid: S.startedAt ? "sj" + S.startedAt : undefined, winner: w >= 0 && tied ? S.teams[w].name : null, standings: ids.map(function (t) { return { name: S.teams[t].name, score: st.scores[t] }; }), awards: aw });
    }
    var title = kind === "none" ? (!counted ? "لم تُلعب جولة" : top > 0 ? "لا فائز — النقاط اليدوية وحدها ما تصنع فائزًا" : "لا فائز — صفر للكل")
      : w >= 0 ? "الفائز: " + tn(w) + " 🏆"
      : tied && !TR ? "⚔️ تعادل بين " + L.map(tn).join(" و ") + "!"
      : "🤝 فوز مشترك: " + L.map(tn).join(" و ");
    var tieHtml = !tied ? "" : TR ? MAJLIS_TIE.note(TR.note) : S.tb ? tbCard(L) : MAJLIS_TIE.panel({ names: L.map(function (t) { return S.teams[t].name; }), attr: "data-a", round: true, roundLabel: "سؤال الحسم", stat: "أكثر إجابات صحيحة", cls: { go: "btn big go", ghost: "btn big" } });
    var order = ids.slice().sort(function (a, b) { return (w >= 0 && b === w) - (w >= 0 && a === w) || st.scores[b] - st.scores[a] || st.correct[b] - st.correct[a]; });
    var places = resPlaces(order, function (t) { return st.scores[t]; }, w >= 0 && tied ? w : null, function (t) { return t; });
    var played = (S.log || []).length, noWin = (S.log || []).filter(function (e) { return e.team < 0; }).length, left = S.cells.filter(function (c) { return !c.st; }).length;
    var statLine = !counted ? "لم تُلعب جولة — ما انحسب أي سؤال، لا فائز ولا نقاط"
      : "انلعب " + played + " سؤال · بلا فائز " + noWin + (left ? " · باقي " + left + " ما انلعب" : " من 36");
    return '<div class="win"><div class="trophy" aria-hidden="true">' + (kind === "none" ? "🏁" : w >= 0 ? "🏆" : tied && !TR ? "⚔️" : "🤝") + '</div><div class="txt"><h2 style="' + (w >= 0 ? "color:" + TCOL[w] + ";text-shadow:2px 2px 0 var(--ink)" : "") + '">' + title + "</h2>" + tieHtml +
      '<div class="stat"><span class="h">المركز والفريق</span><span class="h">النقاط</span><span class="h">إجابات صحيحة</span>' + order.map(function (t, i) { var m = kind === "none" ? "" : resMedal(places[i], st.scores[t]); return "<span>" + (m || places[i] + ".") + " " + tn(t) + "</span><b>" + st.scores[t] + "</b><b>" + st.correct[t] + "</b>"; }).join("") + "</div>" +
      '<p style="font-weight:900">' + statLine + '</p>' + (hl.length ? '<div class="hl"><b>أبرز لحظات المباراة</b>' + hl.map(function (x) { return "<span>" + x + "</span>"; }).join("") + "</div>" : "") + (H && counted ? H.awardsHTML(aw) : "") +
      '<div class="btns"><button class="btn huge go" data-a="rematch">إعادة المباراة بأسئلة جديدة</button><button class="btn big" data-a="home">الصفحة الأولى</button></div></div></div>';
  }
  /* سؤال الحسم: سؤال ما انسأل، للفرق المتعادلة بس — أول فريق يجاوب صح يفوز */
  function tbPick() {
    var S = G.state, used = Store.get(K.used, {}) || {}, inBoard = {}, seen = S.tbSeen || [];
    S.cells.forEach(function (c) { if (c && c.id) inBoard[c.id] = 1; });
    (S.out || []).forEach(function (id) { inBoard[id] = 1; }); // المبدَّل انشاف بهالمباراة: ما يرجع سؤال حسم
    var all = (D.questions || []).concat(custom.q || []).filter(function (q) { return q && q.q && q.a && !inBoard[q.id] && seen.indexOf(q.id) < 0; });
    /* الحسم موحّد مع الجديدة: صعب 600 ومن أصعب الصعب (d=3) أولًا، جديد قبل معاد */
    var fresh = all.filter(function (q) { return !used[q.id] && q.p === 600; }); if (!fresh.length) fresh = all.filter(function (q) { return q.p === 600; }); if (!fresh.length) fresh = all.filter(function (q) { return !used[q.id]; }); if (!fresh.length) fresh = all;
    var top = Math.max.apply(null, fresh.map(function (q) { return E.sub(q); })), hard = fresh.filter(function (q) { return E.sub(q) === top; });
    var q = hard[Math.floor(Math.random() * hard.length)]; if (!q) return null;
    S.tbSeen = seen.concat(q.id); return { id: q.id, q: q.q, a: q.a, c: q.c, revealed: false };
  }
  function tbCard(L) {
    var S = G.state, q = S.tb, cat = catOf(q.c);
    return '<div class="mj-tie"><div class="mj-tie-h">⚔️ سؤال الحسم</div><div class="mj-tie-s">' + esc(cat ? cat.icon + " " + cat.name : "") + " · أول فريق يجاوب صح يفوز · الحسم للفوز بس، بدون نقاط (وتنحسب إجابة صحيحة)</div>" +
      '<div style="font-weight:900;font-size:clamp(20px,3.4vh,40px);line-height:1.35">' + esc(q.q) + "</div>" +
      (q.revealed ? '<div style="font-weight:900;font-size:clamp(18px,3vh,34px);color:#2f5d46">✔ ' + esc(q.a) + "</div>" : "") +
      '<div class="mj-tie-b">' + (q.revealed ? "" : '<button class="btn big" data-a="tb-reveal">👁 كشف الإجابة</button>') +
      (q.revealed ? L.map(function (t) { return '<button class="btn big go" data-a="tb-win" data-v="' + t + '">✔ ' + esc(S.teams[t].name) + "</button>"; }).join("") : "") +
      '<button class="btn big" data-a="tb-next">✘ ولا أحد — سؤال ثاني</button></div></div>';
  }
  function vPlay() {
    var S = G.state, end = S.phase === "end";
    var top = '<div class="topbar"><div class="grp">' + (S.log.length && S.phase !== "q" ? '<button class="btn sm gold" data-a="undo">↩ تراجع عن الفائز</button>' : "") + '</div><div class="grp">' +
      '<button class="btn sm" data-a="sfx2" aria-pressed="' + settings.sound + '">' + (settings.sound ? "🔊" : "🔇") + '</button><button class="btn sm" data-a="mus2" aria-pressed="' + settings.music + '">' + (settings.music ? "🎵" : "🎶") + '</button>' +
      '<button class="btn sm" data-a="fs">⛶</button>' + (Net ? '<button class="btn sm" data-a="qr">📱 تحكم بالجوال</button>' : "") + (end ? "" : '<button class="btn sm bad" data-a="quit">✕ إنهاء</button>') + "</div></div>";
    return '<section class="screen play">' + top + '<div class="teams" style="grid-template-columns:repeat(' + S.teams.length + ',1fr)">' + S.teams.map(function (x, t) { return teamCard(t); }).join("") + '</div><div class="stage">' + (end ? vEnd() : vBoard() + (S.phase === "q" ? vQuestion() : "")) + "</div></section>";
  }
  function vModal() {
    if (!modal) return "";
    if (modal === "quit") return '<div class="modal"><div class="box" role="dialog"><h2>إنهاء المباراة؟</h2><p>ستظهر النتيجة الحالية ويُعلن الفائز.</p><div class="row"><button class="btn bad big" data-a="quityes">نعم، أنهِ المباراة</button><button class="btn big" data-a="close">لا، تابع اللعب</button></div></div></div>';
    if (modal === "qr") {
      var url = joinUrl(), n = Object.keys(roster).length;
      return '<div class="modal"><div class="box" role="dialog"><h2>📱 تحكم من الجوال</h2>' +
        (showPres ? '<div class="qr">' + qrSvg(url) + '</div><p class="hint">⚠️ هذا الرمز فيه سرّ المقدم: أي من يصوّره أو يمسحه يصير مقدماً ويشوف الإجابات. أظهره لحظة المسح بس، واخفه فوراً.</p><div class="row"><button class="btn big" data-a="hidepres">🙈 اخفِ الرمز</button></div>'
          : '<p class="hint">رمز المقدم مخفي: فيه سرّ دوره، وأي من يصوّره من الشاشة يقدر يتحكم. أظهره لحظة مسح جوال المقدم بس.</p><div class="row"><button class="btn big" data-a="showpres">👁 أظهر رمز المقدم للمسح</button></div>') +
        '<p id="net">' + netText() + " · الجوالات المتصلة: " + n + '</p><p class="hint">اختياري: جوال واحد للمقدم — يختار الأسئلة ويشوف الإجابة ويحتسب النقاط، والتلفزيون يبقى للعرض. أي جوال ثاني يمسح الرمز يُرفض.</p><div class="row">' + (n ? '<button class="btn big" data-a="kickphone">🔌 فصل الجوال المتصل</button>' : "") + '<button class="btn big" data-a="close">تم</button></div></div></div>';
    }
    if (modal === "share") {
      var link = packLink();
      return '<div class="modal"><div class="box" role="dialog"><h2>📤 شارك أسئلتكم</h2><p>أرسلوا هذا الرابط لأي عائلة. لما يفتحونه تنضاف أسئلتكم (' + custom.q.length + " سؤال" + (custom.cats.length ? " و" + custom.cats.length + " فئة" : "") + ') عندهم.</p>' +
        '<textarea id="pk-out" readonly rows="4" style="width:100%;direction:ltr;font:12px monospace">' + esc(link) + '</textarea><div class="row"><button class="btn go big" data-a="copypack">📋 نسخ الرابط</button><button class="btn big" data-a="close">إغلاق</button></div>' + (edMsg ? '<p role="status">' + esc(edMsg) + "</p>" : "") + "</div></div>";
    }
    if (modal === "import") {
      return '<div class="modal"><div class="box" role="dialog"><h2>📥 أضف حزمة أسئلة</h2><p>الصقوا الرابط أو الرمز اللي وصلكم.</p><textarea id="pk-in" rows="4" style="width:100%;direction:ltr;font:12px monospace">' + esc(pendingPack || "") + '</textarea>' +
        (packMsg ? '<p class="err" role="status">' + esc(packMsg) + "</p>" : "") + '<div class="row"><button class="btn go big" data-a="dopack">إضافة</button><button class="btn big" data-a="close">إلغاء</button></div></div></div>';
    }
    return "";
  }

  /* مشاركة حزم الأسئلة: الأسئلة والفئات المضافة تتحول لرمز داخل رابط؛ اللي يفتح الرابط تنضاف عنده (بدون تكرار) */
  var pendingPack = "", packMsg = "";
  function packCode() {
    var json = JSON.stringify({ v: 1, cats: custom.cats.map(function (c) { return { id: c.id, name: c.name, icon: c.icon }; }), q: custom.q.map(function (x) { return { c: x.c, p: x.p, q: x.q, a: x.a }; }) });
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function packLink() { return location.href.split("#")[0].split("?")[0] + "#pack=" + packCode(); }
  function readPack(txt) {
    var code = String(txt || "").trim(), m = code.match(/#pack=([A-Za-z0-9_-]+)/); if (m) code = m[1];
    code = code.replace(/-/g, "+").replace(/_/g, "/"); while (code.length % 4) code += "=";
    var obj = JSON.parse(decodeURIComponent(escape(atob(code))));
    if (!obj || !Array.isArray(obj.q)) throw new Error("bad");
    return obj;
  }
  function importPack(txt) {
    var obj; try { obj = readPack(txt); } catch (e) { packMsg = "الرمز غير صحيح أو ناقص. تأكدوا إنكم نسختوا الرابط كامل."; return false; }
    var known = {}; allCats().forEach(function (c) { known[c.id] = 1; });
    var addedC = 0; (obj.cats || []).forEach(function (c) { if (c && typeof c.id === "string" && typeof c.name === "string" && !known[c.id]) { custom.cats.push({ id: c.id.slice(0, 30), name: c.name.slice(0, 26), icon: String(c.icon || "📚").slice(0, 4) }); known[c.id] = 1; addedC++; } });
    var have = {}; allQ().forEach(function (x) { have[x.q.trim()] = 1; });
    var addedQ = 0; obj.q.forEach(function (x) {
      if (!x || typeof x.q !== "string" || typeof x.a !== "string" || !known[x.c] || [200, 400, 600].indexOf(+x.p) < 0) return;
      var qq = x.q.trim().slice(0, 200), aa = x.a.trim().slice(0, 80); if (!qq || !aa || have[qq]) return;
      custom.q.push({ id: "u" + Date.now().toString(36) + Math.floor(Math.random() * 9999), c: x.c, p: +x.p, q: qq, a: aa }); have[qq] = 1; addedQ++;
    });
    saveCustom(); edMsg = "تمت إضافة " + addedQ + " سؤال" + (addedC ? " و" + addedC + " فئة" : "") + " من الحزمة."; packMsg = ""; return true;
  }

  var KEEP = "";
  function render() {
    var app = $("#app"), a = document.activeElement, keep = a && (a.id === "ed-q" || a.id === "ed-a" || a.id === "nc-n" || a.id === "nc-i" || /^tn\d$/.test(a.id)) ? { id: a.id, v: a.value } : null;
    var body = view === "home" ? vHome() : view === "setup" ? vSetup() : view === "editor" ? vEditor() : vPlay();
    (window.MAJLIS_PAINT || function (r, h) { r.innerHTML = h; })(app, body + vModal(), view === "setup" ? view : ""); gain = null; // الإعدادات: تحديث جزئي (أخف على التلفزيون والتحديد يبقى)
    if (app.toggleAttribute) app.toggleAttribute("data-free-scroll", innerWidth <= 900 && view !== "play" && view !== "home" && view !== "setup"); // (الإعدادات صارت تبويبات تركب بالشاشة — نسخة 0.89) الجوال: تمرير عادي بدل التقليب بصفحات
    if (keep) { var el = $("#" + keep.id); if (el) { el.value = keep.v; el.focus(); } }
    if (view === "play" && G && G.state.phase === "board" && !modal) { var s = $(".cell.sel"); if (s) s.focus({ preventScroll: true }); }
    broadcast();
  }

  /* ---------- الغرفة والجوال ---------- */
  function newCode() { return "9" + String(10000 + Math.floor(Math.random() * 90000)); }
  function joinUrl() {
    var base = location.origin && location.origin !== "null" ? location.origin + location.pathname : location.href.split("?")[0].split("#")[0];
    var ps = qs.get("ps"), local = qs.get("local");
    /* رابط جوال المقدم وحده يحمل سر دوره في الـfragment: التحكم لا يُدّعى بالرمز */
    return Net.withHs(Net.invite(base + "?room=" + room + (local ? "&local=1" : ""), roomKey), Net.presenterSecret("sj_presenter_v1"));
  }
  function qrSvg(text) { return AU.qrSvg(text, 6, 24); }
  var roomKey = null, rejectNote = "";
  if (window.WshNet.identityReady) window.WshNet.identityReady.then(function () { try { render(); } catch (e) {} }); // QR يحمل بصمة المضيف متى جهزت الهوية
  function netText() { var t = { online: "🟢 الغرفة جاهزة", connecting: "🟡 جاري تجهيز الغرفة… (تأكد أن التلفزيون متصل بالإنترنت)", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال…", offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، جاري المحاولة", local: "🔵 وضع محلي" }[netStatus] || "🟡 …"; return t + " · " + Net.encLabel(roomKey, undefined, true) + (rejectNote ? " " + rejectNote : ""); }
  function startNet() {
    if (net || !Net) return;
    if (!room) { room = Store.get(K.room, null) || newCode(); Store.set(K.room, room); }
    if (!roomKey) roomKey = Net.storedKey("sj_roomkey_v1"); // E2EE: مشترك مع نسخة v2، على التلفزيون وفي fragment QR فقط
    if (!Net.localOnly && !Net.validKey(roomKey)) { netStatus = "error"; rejectNote = "⛔ بلا مفتاح تشفير ما نفتح قناة مكشوفة — جرّبوا متصفحًا حديثًا."; return; }
    net = Net.host(room, { key: roomKey, onMsg: onPhone, onStatus: function (st) { netStatus = st; var el = $("#net"); if (el) el.textContent = netText() + " · الجوالات المتصلة: " + Object.keys(roster).length; },
      onReject: function (r) { rejectNote = r.reason === "plain" ? "⚠️ رسالة غير مشفرة انرفضت — صاحبها دخل بالرمز فقط؛ يمسح QR." : "⚠️ رسالة بمفتاح خاطئ انرفضت — يمسح QR الحالي."; var el = $("#net"); if (el) el.textContent = netText(); },
      onConflict: function () { if (Object.keys(roster).length) { rejectNote = "⚠️ شاشة ثانية تستعمل نفس الغرفة — تأكدوا أن المضيف واحد."; render(); return; } room = newCode(); Store.set(K.room, room); roomKey = Net.storedKey("sj_roomkey_v1", true); roster = {}; try { net.close(); } catch (e) {} net = null; startNet(); render(); } });
  }
  function viewFor() {
    var S = G ? G.state : null, v = { t: "state", names: settings.names.slice() };
    if (!G || !S) { v.phase = "idle"; return v; }
    v.names = S.teams.map(function (t) { return t.name; }); v.phase = S.phase; v.turn = S.turn; v.scores = S.teams.map(function (t) { return t.score; });
    v.cats = S.cats.map(function (id) { var c = catOf(id); return { n: c.name, i: c.icon }; });
    v.cells = S.cells.map(function (c) { return { p: c.p, st: c.st, by: c.by }; });
    v.life = S.teams.map(function (x, t) { return E.LIFE.map(function (k) { return S.teams[t].life[k] ? 1 : 0; }); });
    if (S.cur) { var c = S.cells[S.cur.i]; v.cur = { i: S.cur.i, q: c.q, a: S.cur.revealed ? c.a : null, p: c.p, revealed: S.cur.revealed, attempt: S.cur.attempt, two: S.cur.twoBy >= 0, dbl: S.cur.dblBy >= 0, call: T.call, can: { two: G.canUse("two"), call: G.canUse("call"), dbl: G.canUse("dbl") }, swap: G.canSwap(), swaps: S.swaps[S.turn], cancel: G.canCancel(), left: T.call ? T.callLeft : T.left, running: T.running }; }
    if (S.phase === "end") { var ek = endKind(); v.win = ek === "win" ? G.leaders()[0] : ek === "tie" && S.tieRes && S.tieRes.win >= 0 ? S.tieRes.win : -1; v.noWinner = ek === "none"; v.noRound = !(S.log || []).length; v.tie = ek === "tie" && !S.tieRes; v.note = S.tieRes ? S.tieRes.note || "" : ""; v.correct = S.teams.map(function (t) { return t.correct; }); }
    return v;
  }
  function broadcast() { if (!net) return; var v = viewFor(); Object.keys(roster).forEach(function (pid) { try { net.send(pid, v); } catch (e) {} }); }
  var blocked = {};
  function onPhone(pid, m) {
    if (!m || !m.t) return;
    // جوال تحكم واحد فقط (يشوف الأجوبة): أول جوال يمسك، والباقي يُرفض حتى يفصله التلفزيون
    var now = Date.now(); Object.keys(roster).forEach(function (k) { if (now - roster[k].seen > 15000) delete roster[k]; });
    if ((m.t === "hello" || m.t === "ping") && !Net.secretEq(String(m.hs || ""), Net.presenterSecret("sj_presenter_v1"))) { try { net.send(pid, { t: "taken", kicked: false, secret: true }); } catch (e) {} return; }
    if ((m.t === "hello" || m.t === "ping") && (blocked[pid] || Object.keys(roster).some(function (k) { return k !== pid; }))) { try { net.send(pid, { t: "taken", kicked: !!blocked[pid] }); } catch (e) {} return; }
    if (m.t === "hello" || m.t === "ping") { roster[pid] = { seen: Date.now() }; try { net.send(pid, viewFor()); } catch (e) {} var el = $("#net"); if (el) el.textContent = netText() + " · الجوالات المتصلة: " + Object.keys(roster).length; return; }
    if (!roster[pid]) { try { net.send(pid, { t: "who" }); } catch (e) {} return; }
    if (m.t !== "cmd" || view !== "play" || !G) return;
    var c = m.c;
    if (c === "pick") doPick(+m.i); else if (c === "reveal") doReveal(); else if (c === "award") doAward(+m.v); else if (c === "life") doLife(String(m.v));
    else if (c === "wrong") doWrong(); else if (c === "pause") doPause(); else if (c === "cancel") doCancel(); else if (c === "swap") doSwap(); else if (c === "callend") doEndCall();
  }

  /* ---------- الأحداث ---------- */
  function act(a, el) {
    var v = el && el.getAttribute("data-v");
    switch (a) {
      case "home": away = view === "play" && G ? { g: G, t: T } : null; view = "home"; armed = ""; render(); break;
      case "tadd": collectTeams(); if (settings.names.length < 4) settings.names.push(TNAMES[settings.names.length]); saveSettings(); render(); break;
      case "tdel": collectTeams(); if (settings.names.length > 2) settings.names.pop(); saveSettings(); render(); break;
      case "kickphone": Net.presenterSecret("sj_presenter_v1", true); Object.keys(roster).forEach(function (k) { blocked[k] = 1; try { net.send(k, { t: "taken", kicked: true }); } catch (e) {} delete roster[k]; }); render(); break;
      case "setup": view = "setup"; setupErr = ""; if (MAJLIS_TABS.get("sj") === "more") MAJLIS_TABS.set("sj", "teams"); render(); break;
      case "howto": MAJLIS_HOWTO.open("sj"); break;
      case "settings": view = "setup"; setupErr = ""; armed = ""; if (v) MAJLIS_TABS.set("sj", v); render(); break; // (0.96) صفحة وحدة: الفرق، الوقت، الفئات، الترتيب، الصوت والأسئلة
      case "editor": view = "editor"; edId = null; edMsg = ""; render(); break;
      case "resume": resume(); break;
      case "start": case "rematch": collectTeams(); saveSettings(); if (a === "rematch") { view = "setup"; startNew(); } else startNew(); break;
      case "time": collectTeams(); settings.time = +v; saveSettings(); render(); break;
      case "diff": collectTeams(); settings.diff = v; saveSettings(); render(); break;
      case "cat":
        collectTeams(); var i = settings.cats.indexOf(v);
        if (i >= 0) settings.cats.splice(i, 1); else if (settings.cats.length < 6) settings.cats.push(v); else { toast("الحد الأقصى 6 فئات — ألغِ فئة أولاً"); break; }
        setupErr = ""; saveSettings(); render(); break;
      case "rand": collectTeams(); settings.cats = E.shuffle(allCats().filter(function (c) { return !missing(c.id).length; }), Math.random).slice(0, 6).map(function (c) { return c.id; }); setupErr = ""; saveSettings(); A.play("tap"); render(); break;
      case "clear": collectTeams(); settings.cats = []; saveSettings(); render(); break;
      case "up": case "down": collectTeams(); var k = +v, j = a === "up" ? k - 1 : k + 1; if (j >= 0 && j < settings.cats.length) { var t = settings.cats[k]; settings.cats[k] = settings.cats[j]; settings.cats[j] = t; saveSettings(); render(); } break;
      case "pick": doPick(+el.getAttribute("data-i")); break;
      case "reveal": doReveal(); break;
      case "award": doAward(+v); break;
      case "life": doLife(v); break;
      case "wrong": doWrong(); break;
      case "pause": doPause(); break;
      case "tie-round": if (G && endKind() === "tie") { G.state.tb = tbPick(); render(); } break;
      case "tb-reveal": if (G && G.state.tb) { G.state.tb.revealed = true; render(); } break;
      case "tb-next": if (G) { G.state.tb = tbPick(); render(); } break;
      case "tb-win": if (G && G.state.tb && G.state.tb.revealed && endKind() === "tie" && G.leaders().indexOf(+v) >= 0) { var wt = +v; markUsed(G.state.tb.id); G.state.tb = null; G.state.teams[wt].correct++; G.state.tieRes = { win: wt, pts: 0, note: "⚔️ " + G.state.teams[wt].name + " جاوب سؤال الحسم صح — انحسبت إجابة صحيحة وبدون نقاط" }; A.play("win"); celebrate(); render(); } break;
      case "tie-stat": case "tie-share": if (G && endKind() === "tie") { var SS = G.state, LL = G.leaders();
        if (a === "tie-share") SS.tieRes = { win: -1, note: "🤝 تعادل — الفوز مشترك" };
        else { var stt = G.stats(), d = MAJLIS_TIE.decide(LL, function (t) { return SS.teams[t].name; }, [{ label: "أكثر إجابات صحيحة", get: function (t) { return stt.correct[t]; } }, { label: "أطول سلسلة", get: function (t) { return stt.streak[t] || 0; } }]);
          SS.tieRes = { win: d.winner == null ? -1 : d.winner, note: d.note }; if (d.winner != null) { A.play("win"); celebrate(); } }
        render(); } break;
      case "undo": if (G) { var tr0 = G.state.tieRes; if (tr0 && tr0.pts === 0 && tr0.win >= 0 && G.state.teams[tr0.win]) G.state.teams[tr0.win].correct = Math.max(0, G.state.teams[tr0.win].correct - 1); G.state.tb = null; G.state.tieRes = null; } if (G) { var wasEnd = G.state.phase === "end", sid = G.state.startedAt; if (G.undo().ok) { if (wasEnd && sid) honorDrop("sj" + sid); gain = null; T.running = false; persist(); render(); broadcast(); } } break;
      case "padj": if (G && G.adjust(+el.getAttribute("data-t"), +v).ok) { persist(); render(); broadcast(); } break;
      case "cancel": doCancel(); break;
      case "swap": doSwap(); break;
      case "callend": doEndCall(); break;
      case "quit": modal = "quit"; render(); break;
      case "quityes": doEnd(); break;
      case "close": modal = null; showPres = false; render(); break;
      case "showpres": showPres = true; render(); break;
      case "hidepres": showPres = false; render(); break;
      case "qr": startNet(); modal = "qr"; showPres = false; render(); break;
      case "sfx2": settings.sound = !settings.sound; A.enable(settings.sound); saveSettings(); render(); break;
      case "mus2": settings.music = !settings.music; A.music(settings.music); saveSettings(); render(); break;
      case "fs": try { if (!document.fullscreenElement) { var pr = document.documentElement.requestFullscreen(); if (pr && pr.catch) pr.catch(function () {}); } else document.exitFullscreen(); } catch (e) {} break;
      case "resetused":
        if (armed === "used") { Store.set(K.used, {}); armed = ""; toast("تم تصفير السجل"); } else { armed = "used"; setTimeout(function () { if (armed === "used") { armed = ""; if (view === "setup") render(); } }, 4000); }
        render(); break;
      case "saveq": saveQuestion(); break;
      case "edit": edId = v; edMsg = ""; render(); break;
      case "deleteq":
        if (armed === "q" + v) { custom.q = custom.q.filter(function (x) { return x.id !== v; }); saveCustom(); armed = ""; if (edId === v) edId = null; } else { armed = "q" + v; setTimeout(function () { if (armed === "q" + v) { armed = ""; if (view === "editor") render(); } }, 3000); }
        render(); break;
      case "addcat": addCategory(); break;
      case "share": edMsg = ""; modal = "share"; render(); break;
      case "copypack": try { var ta = $("#pk-out"); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) {} if (navigator.clipboard) navigator.clipboard.writeText(ta.value).catch(function () {}); edMsg = "انتسخ الرابط ✔"; } catch (e) {} render(); break;
      case "import": pendingPack = ""; packMsg = ""; modal = "import"; render(); break;
      case "dopack": var tin = $("#pk-in"); if (importPack(tin ? tin.value : "")) { modal = null; view = "editor"; } else pendingPack = tin ? tin.value : ""; render(); break;
    }
  }
  function collectTeams() { settings.names = settings.names.map(function (n, i) { var el = $("#tn" + i); return el ? el.value.trim().slice(0, 18) || TNAMES[i] : n; }); }
  function saveQuestion() {
    var c = $("#ed-c").value, p = +$("#ed-p").value, q = $("#ed-q").value.trim(), a = $("#ed-a").value.trim();
    if (!q || !a) { edMsg = "اكتب السؤال والجواب."; render(); return; }
    if (allQ().some(function (x) { return x.q === q && x.id !== edId; })) { edMsg = "هذا السؤال موجود مسبقاً."; render(); return; }
    if (edId) { var it = custom.q.filter(function (x) { return x.id === edId; })[0]; if (it) { it.c = c; it.p = p; it.q = q; it.a = a; } edMsg = "تم حفظ التعديل."; }
    else { custom.q.push({ id: "u" + Date.now().toString(36) + Math.floor(Math.random() * 99), c: c, p: p, q: q, a: a }); edMsg = "تمت الإضافة. (" + missing(c).length + " نقص متبقٍ في هذه الفئة)"; if (!missing(c).length) edMsg = "تمت الإضافة."; }
    edId = null; saveCustom(); render();
  }
  function addCategory() {
    var n = $("#nc-n").value.trim(), ic = $("#nc-i").value.trim() || "📚";
    if (!n) { edMsg = "اكتب اسم الفئة."; render(); return; }
    if (allCats().some(function (c) { return c.name === n; })) { edMsg = "اسم الفئة موجود."; render(); return; }
    custom.cats.push({ id: "c" + Date.now().toString(36), name: n, icon: ic.slice(0, 4) }); saveCustom(); edMsg = "تمت إضافة الفئة. أضف لها سؤالين على الأقل من كل قيمة (200/400/600) لتظهر في الاختيار."; render();
  }

  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-a]"); if (!el) return;
    if (el.tagName === "INPUT") return;
    A.unlock(); act(el.getAttribute("data-a"), el);
  });
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el.id === "ed-f") { edCat = el.value; render(); }
    else if (el.getAttribute && el.getAttribute("data-a") === "sfx") { settings.sound = el.checked; A.enable(settings.sound); saveSettings(); }
    else if (el.getAttribute && el.getAttribute("data-a") === "mus") { settings.music = el.checked; A.unlock(); A.music(settings.music); saveSettings(); }
    else if (/^tn\d$/.test(el.id)) { collectTeams(); saveSettings(); }
  });
  document.addEventListener("keydown", function (e) {
    var tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (view !== "play" || !G || modal) return;
    var S = G.state, k = e.key;
    // OK على زر (دبل/جوابين/وقف/رجوع…) ينضغط الزر نفسه — كان يكشف الإجابة أو يفتح آخر خانة بداله (نسخة 0.93)
    var onBtn = e.target.closest && e.target.closest("button, a[href], summary, [role=button]");
    if (S.phase === "board") {
      // (1.72) الريموت: ▲ من أول صف يطلع للشريط فوق (رجوع، الصوت، إنهاء)، والأسهم هناك للتنقل العادي، و▼ يرجّع للّوحة
      var bar = e.target.closest && e.target.closest(".topbar, .mj-topnav"), up = k === "ArrowUp" && !bar && Math.max(fi, 0) % 6 === 0 && document.querySelector(".mj-back");
      if (up) { e.preventDefault(); up.focus({ preventScroll: true }); return; }
      if (bar && k === "ArrowDown") { e.preventDefault(); var cs = document.querySelector(".cell.sel"); if (cs) cs.focus({ preventScroll: true }); return; }
      if (bar && /^Arrow/.test(k)) return;
      var ci = Math.floor(Math.max(fi, 0) / 6), r = Math.max(fi, 0) % 6, ni = fi;
      // الاتجاه عكسي في RTL: السهم الأيمن = الفئة السابقة
      if (k === "ArrowRight") ci = (ci + 5) % 6; else if (k === "ArrowLeft") ci = (ci + 1) % 6; else if (k === "ArrowUp") r = (r + 5) % 6; else if (k === "ArrowDown") r = (r + 1) % 6;
      else if (k === "Enter" || k === " ") { if (onBtn && !onBtn.classList.contains("cell")) return; var fe = document.activeElement, ti = fe && fe.classList && fe.classList.contains("cell") && fe.getAttribute("data-i") != null ? +fe.getAttribute("data-i") : fi; if (ti >= 0 && S.cells[ti] && !S.cells[ti].st) { e.preventDefault(); fi = ti; doPick(ti); } return; }
      else return;
      e.preventDefault(); ni = ci * 6 + r; fi = ni; render(); return;
    }
    if (S.phase !== "q") return;
    var rv = S.cur.revealed;
    if (k === " " || k === "Enter") { if (!rv && !onBtn) { e.preventDefault(); doReveal(); } }
    else if (!rv) {
      var l = k.toLowerCase();
      if (l === "d") doLife("dbl"); else if (l === "t") doLife("two"); else if (l === "p") doPause(); else if (l === "w") doWrong(); else if (l === "escape") doCancel();
    } else {
      if (/^[1-4]$/.test(k) && +k <= S.teams.length) doAward(+k - 1); else if (k === "0") doAward(-1); // 3 و4 للفريق الثالث والرابع (الريموت)
    }
  });
  document.addEventListener("click", function () { if (settings.music) { A.unlock(); if (!A._m) { A._m = 1; A.music(true); } } }, { once: true });

  // اختبار/تشغيل مباشر: ?demo=1 يبدأ مباراة بإعدادات افتراضية
  // 21b: لا إعادة فتح تلقائية عند مجرد فتح الصفحة — زر QR/بدء المباراة
  // بوضع الجوالات هو الفتح الصريح.
  // فتح رابط حزمة أسئلة: نعرض نافذة الإضافة مباشرة
  if (/^#pack=/.test(location.hash)) { pendingPack = location.hash; packMsg = ""; view = "editor"; modal = "import"; try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
  if (window.MAJLIS_PASS && window.MAJLIS_PASS.sets) try { var sjTotal = MAJLIS_PASS.bankTotal ? MAJLIS_PASS.bankTotal("sj") : 0; if (sjTotal) MAJLIS_PASS.sets("sj", sjTotal, sjTotal); } catch (e) {}
  if (qs.get("start") === "1") { startNew(); } else render();
  window.SJ_TV = { get G() { return G; }, startNew: startNew, T: function () { return T; } };
})();
