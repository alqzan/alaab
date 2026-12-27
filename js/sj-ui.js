/* «سين جيم» الجديدة — الواجهة (التلفزيون / جهاز واحد). تشتغل بس لو المفتاح مفتوح (js/sj-flag.js)، والمنطق كله بـ js/sj-core.js.
   ثلاث ضغطات للسؤال: افتح ← اكشف ← مين جاوب صح؟ ثم ترجع اللوحة لحالها. */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var qs = new URLSearchParams(location.search);
  if (qs.has("room") || qs.has("join") || !(window.SJ_NEW && SJ_NEW.on)) return;
  var C = window.SJ_CORE, D = window.SJ_DATA, A = window.SJ_AUDIO, ART = window.SJ_ART, H = document.documentElement;
  H.classList.add("sj2");
  function esc(s) { return AU.esc(s); } /* ALAAB_UTIL */
  function get(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null || (d && typeof d === "object" && typeof v !== "object") ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var K = { set: "sj2_settings_v1", match: "sj2_match_v1", old: "sj_settings_v1", used: "sj_used_v1", custom: "sj_custom_v1", backup: "sj2_backup_v1", room: "sj_room_v1" };
  var COL = ["#2563c9", "#c2410c", "#15803d", "#8b3fd1", "#c2257a", "#0b7285"], COLN = ["أزرق", "برتقالي", "أخضر", "بنفسجي", "وردي", "تركوازي"], FACE = ["falcon", "camel", "oryx", "jerboa"], NAMES = ["الفريق الأول", "الفريق الثاني", "الفريق الثالث", "الفريق الرابع"], TIMES = [20, 30, 45, 60], DIFFS = [["mix", "منوّعة"], ["easy", "أسهل"], ["hard", "أصعب"]];
  var AV = "falcon camel oryx jerboa leopard wolf horse owl fennec gazelle dolphin turtle hedgehog rabbit cat hoopoe ibex sheep goat bee dove dabb hamour hubara dukhal".split(" ");
  /* أقسام الفئات (للتصفية بس) */
  var SEC = [["all", "الكل"], ["home", "ديرتنا والدين", "ksa watani folk ramadan islam quran"], ["know", "علوم ومعلومات", "gen sci tech space body math animal hist geo flags"], ["fun", "رياضة وترفيه", "sport film anime kids cars food famous riddle"], ["word", "لغة ومهن", "arabic english jobs"], ["mine", "أسئلتكم"]];
  var HELP = { two: ["②", "جاوب جوابين"], dbl: ["×2", "دبل النقاط"] };
  var still = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

  /* نسخة احتياطية من بيانات الجهاز أول مرة (السجل والإعدادات القديمة) — النسخة الجديدة ما تمسحها، والقديمة تقراها مثل ما هي */
  if (!get(K.backup, null)) put(K.backup, { at: Date.now(), used: get(K.used, {}), settings: get(K.old, null) });

  /* ---------- البيانات ---------- */
  var custom, CATS, bank;
  function load() { custom = get(K.custom, {}); if (!Array.isArray(custom.q)) custom.q = []; if (!Array.isArray(custom.cats)) custom.cats = []; CATS = D.cats.concat(custom.cats); bank = C.Bank(D.questions.concat(custom.q)); }
  load();
  function cat(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i]; return { id: id, name: id, icon: "❔" }; }
  function used() { return get(K.used, {}) || {}; }
  function mark(id) { var u = used(); u[id] = Date.now(); put(K.used, u); } // وقت آخر مشاهدة؛ القديمة تقرا أي قيمة كـ«انلعب»

  /* ---------- الإعدادات: الأسماء من «ألعاب» أو البطولة أول، ثم آخر أسماء هنا، ثم النسخة الحالية ---------- */
  function who() { var W = window.MAJLIS_WHO && MAJLIS_WHO(); return W && W.names.length <= 4 ? W : null; }
  var set = (function () {
    var o = get(K.old, {}) || {}, n = get(K.set, {}) || {}, P = (window.MAJLIS_PREFS && MAJLIS_PREFS()) || {}, W = who(), list = function (x) { return Array.isArray(x) && x.length >= 2 ? x : null; };
    var sig = JSON.stringify([P.teams || 0, P.level || 0, P.time || 0]); if (n.sig === sig) P = {}; // إعدادات المجلس تتقدّم أول ما تتغيّر هناك، وبعدها يمشي اللي عدّلتوه هنا
    var names = (W ? W.names : P.teams || list(n.names) || list(o.names) || NAMES.slice(0, 2)).slice(0, 4).map(function (x, i) { return String(x || NAMES[i]).trim().slice(0, 18) || NAMES[i]; });
    var ids = CATS.map(function (c) { return c.id; }), known = function (a) { return (Array.isArray(a) ? a : []).filter(function (c, i, z) { return ids.indexOf(c) >= 0 && z.indexOf(c) === i; }).slice(0, 6); }, cats = known(o.cats);
    var own = (Array.isArray(n.own) ? n.own : []).filter(function (x) { return x && ids.indexOf(x.c) >= 0 && x.t >= 0 && x.t < names.length; }).slice(0, 6);
    return { names: names, looks: Array.isArray(n.looks) ? n.looks.slice(0, 4) : [], own: own, doff: own.length && +n.doff >= 0 ? +n.doff % names.length : Math.floor(Math.random() * names.length), cats: cats.length === 6 ? cats : ["ksa", "gen", "sport", "film", "geo", "islam"], len: names.length === 4 ? 36 : n.len === 36 ? 36 : 18, sig: sig, time: { fast: 20, normal: 30, slow: 45 }[P.time] || ("time" in n ? +n.time || 0 : TIMES.indexOf(+o.time) >= 0 ? +o.time : 30), diff: ["easy", "hard"].indexOf(P.level || n.diff || o.diff) >= 0 ? P.level || n.diff || o.diff : "mix", sound: o.sound !== false, music: !!o.music }; // صعوبة فاسدة بالتخزين ترجع «منوّعة» بشريحة مختارة
  })();
  function saveSet() { put(K.set, { sig: set.sig, len: set.len, time: set.time, diff: set.diff, names: who() ? (get(K.set, {}) || {}).names : set.names, looks: set.looks, own: set.own, doff: set.doff }); }
  function newDoff() { set.doff = Math.floor(Math.random() * set.names.length); } // بادئ مسودة الفئات عشوائي كل مباراة (عدالة حصة 2/2/1/1)
  /* لون ووجه لكل فريق، وما يتكررون */
  function looks() {
    var uc = {}, uf = {}, i, l, free = function (list, u) { return list.filter(function (x) { return !u[x]; })[0]; }, ci = COL.map(function (_, k) { return k; });
    for (i = 0; i < set.names.length; i++) { l = set.looks[i] || {}; l = { col: ci.indexOf(l.col) >= 0 && !uc[l.col] ? l.col : uc[i] ? free(ci, uc) : i, face: AV.indexOf(l.face) >= 0 && !uf[l.face] ? l.face : uf[FACE[i]] ? free(AV, uf) : FACE[i] }; uc[l.col] = 1; uf[l.face] = 1; set.looks[i] = l; }
    return set.looks;
  }
  A.enable(set.sound);
  function saveSound() { var o = get(K.old, {}) || {}; o.sound = set.sound; o.music = set.music; put(K.old, o); }

  /* ---------- الحالة ---------- */
  var G = null, view = "home", modal = "", last = null, undoAt = 0, undoT = 0, T = { left: 0, run: false }, tick = Date.now(), lastSec = -1, focusCell = -1, changed = 0, shown = "", hit = null, note = "", sec = "all", find = "", pickT = 0, bypass = false, leave = "home", X = null;
  function make(S) { G = C.Game(S, { bank: bank, used: used }); }
  function saved() { var m = get(K.match, null); return m && C.valid(m.S) ? m : null; }
  function save() { if (G) put(K.match, { S: G.S, left: T.left }); }

  /* ---------- الهيكل: الشريط والفرق ثابتين، واللوحة تبقى تحت السؤال — فالرجوع لها فوري ---------- */
  var root = document.createElement("div"); root.id = "sj2";
  root.innerHTML = '<div class="s2-top"><div class="bar-r s2-nav"></div><div class="s2-count" id="s2-count" role="status"></div><div class="s2-tools"><button type="button" class="s2-ic" data-a="sfx" id="s2-sfx"></button><button type="button" class="s2-ic" data-a="menu" aria-label="القائمة">☰</button></div></div>' +
    '<div class="s2-teams" id="s2-teams"></div><div class="s2-stage" id="s2-stage"><div class="s2-home" id="s2-home" hidden></div><div class="s2-page" id="s2-setup" data-free-scroll hidden></div><div class="s2-pick" id="s2-cats" hidden></div><div class="s2-page" id="s2-editor" data-free-scroll hidden></div><div class="s2-board" id="s2-board" data-free-scroll hidden></div><div class="s2-q" id="s2-q" hidden></div><div class="s2-end" id="s2-end" hidden></div></div><div id="s2-modal"></div><div class="s2-toast" id="s2-toast" role="status" hidden></div>';
  var app = document.getElementById("app"); app.parentNode.insertBefore(root, app); app.hidden = true;
  function $(id) { return document.getElementById("s2-" + id); }
  function show(el, on) { if (el.hidden === on) el.hidden = !on; }
  function team(t) { return G.S.teams[t]; }
  function pic(f) { return '<i class="s2-face"><img src="img/av/' + f + '.svg" alt=""></i>'; }
  function face(t) { return pic(AV.indexOf(team(t).face) >= 0 ? team(t).face : FACE[t]); }
  function col(t) { return "--c:" + (COL[team(t).col] || COL[t]); }
  function lcol(t) { return "--c:" + COL[looks()[t].col]; } // قبل ما تبدأ اللعبة
  function toast(t) { AU.toast(t, { el: $("toast"), ms: 2200 }); }

  function paintTop() {
    var S = G && G.S, on = view === "play", n = on ? G.left() - (S.phase === "q" || S.phase === "a" ? 1 : 0) : 0;
    H.setAttribute("data-s2", on ? S.phase : view);
    var c = !on || S.phase === "end" ? "" : S.phase === "tie" ? "⚔️ سؤال الحسم" : "باقي <b>" + n + "</b><span> " + (n > 10 ? "سؤال" : "أسئلة") + "</span>";
    if ($("count").innerHTML !== c) $("count").innerHTML = c; show($("count"), !!c);
    $("sfx").textContent = set.sound ? "🔊" : "🔇"; $("sfx").setAttribute("aria-label", set.sound ? "كتم الصوت" : "تشغيل الصوت"); $("sfx").setAttribute("aria-pressed", String(!set.sound));
  }
  function paintTeams() {
    var on = view === "play" && G.S.phase !== "end", el = $("teams"); show(el, on); if (!on) return;
    el.setAttribute("data-n", G.S.teams.length);
    el.innerHTML = G.S.teams.map(function (tm, t) {
      return '<div class="s2-tm' + (G.S.phase !== "tie" && G.S.turn === t ? " on" : "") + '" style="' + col(t) + '">' + face(t) + '<div class="s2-nm"><b>' + esc(tm.name) + "</b><span>" + G.S.helps.map(function (k) { return '<i class="' + (tm.life[k] ? "off" : "") + '" title="' + HELP[k][1] + '">' + HELP[k][0] + "</i>"; }).join("") + '</span></div><div class="s2-sc" data-sc="' + t + '">' + tm.score + "</div></div>";
    }).join("");
  }
  /* عدّاد النقاط + فقاعة «+20» — ما توقف الضغطة اللي بعدها */
  function count(t, from, to, x2) {
    var el = document.querySelector('[data-sc="' + t + '"]'); if (!el || from === to) return;
    var card = el.parentNode, b = document.createElement("span"); b.className = "s2-plus"; b.textContent = (to > from ? "+" : "−") + Math.abs(to - from) + (x2 ? " ×2" : ""); card.appendChild(b); setTimeout(function () { b.remove(); }, 1300);
    if (still.matches) return; card.classList.add("gain"); var t0 = performance.now();
    (function step(n) { var k = Math.min(1, Math.max(0, (n - t0) / 450)); el.textContent = Math.round(from + (to - from) * k); if (k < 1 && el.isConnected) requestAnimationFrame(step); else el.textContent = to; })(t0);
  }

  /* ---------- اللوحة ---------- */
  /* (2.10 متعة) حسم حسابي: لو المتصدر ما عاد يُلحق حتى لو أخذ غيره كل
     الباقي (مع دبله على أعلى خلية)، الأسئلة الباقية ميتة — نعلنها ونعرض
     الإنهاء فورًا بدل إكمال لوحة محسومة. الاختيار للمجلس: يكمل أو ينهي. */
  function clinched() {
    var S = G.S; if (!S.log.length) return -1;
    var rem = S.cells.filter(function (x) { return !x.st; });
    if (!rem.length) return -1;
    var sum = rem.reduce(function (a, x) { return a + x.p; }, 0);
    var mx = Math.max.apply(null, rem.map(function (x) { return x.p; }));
    var top = Math.max.apply(null, S.teams.map(function (t) { return t.score; }));
    var leaders = S.teams.map(function (t, i) { return t.score === top ? i : -1; }).filter(function (i) { return i >= 0; });
    if (leaders.length !== 1 || top <= 0) return -1;
    var canCatch = S.teams.some(function (t, i) {
      if (i === leaders[0]) return false;
      var extra = S.helps.indexOf("dbl") >= 0 && !t.life.dbl ? mx : 0;
      return t.score + sum + extra >= top;
    });
    return canCatch ? -1 : leaders[0];
  }
  function line() {
    var S = G.S, tm = team(S.turn), cl = clinched();
    return '<div class="s2-line' + (Date.now() < undoAt ? " un" : "") + '"><p style="' + col(S.turn) + '">الدور على <b>' + esc(tm.name) + "</b><span>… اختاروا سؤال</span></p>" +
      (cl >= 0 ? '<em role="status">🏁 محسومة حسابيًا لـ' + esc(team(cl).name) + ' — الباقي ما يغيّر الفائز</em><button type="button" class="s2-undo" data-a="askstop"><span>إعلان الفائز الحين</span></button>' : "") +
      (Date.now() < undoAt ? '<button type="button" class="s2-undo" data-a="undo"><i style="animation-duration:' + (undoAt - Date.now()) + 'ms"></i><span>↩ تراجع</span></button>' : "") + (note ? '<em role="status">' + esc(note) + "</em>" : "") + "</div>";
  }
  function paintBoard() {
    var S = G.S;
    $("board").innerHTML = line() + '<div class="s2-grid" data-per="' + S.per + '">' + S.cats.map(function (id) {
      var c = cat(id), a = ART(id, c.icon), left = G.catLeft(id), row = "", k;
      // العمود = الدرجة (سهل/متوسط/صعب)، وباللعبة الكاملة صفّين
      for (k = 0; k < S.per; k++) C.GRADES.forEach(function (g) {
        var ii = S.cells.map(function (x, i) { return x.c === id && x.p === g ? i : -1; }).filter(function (i) { return i >= 0; })[k], x = S.cells[ii];
        row += '<button type="button" class="s2-b g' + g + '" data-a="open" data-v="' + ii + '"' + (x.st ? ' disabled' + (x.by >= 0 ? ' data-by style="' + col(x.by) + '"' : "") : "") + ' aria-label="' + esc(c.name) + " " + g + " " + C.NAME[g] + (x.st ? " — انلعب" : "") + '"><b>' + g + "</b><small>" + C.NAME[g] + "</small></button>";
      });
      return '<section class="s2-cat' + (left ? "" : " done") + '" data-c="' + esc(id) + '"><div class="s2-art" style="background:' + a.bg + '">' + a.svg + (left ? "" : '<span class="s2-fin">انتهى</span>') + '</div><h3><span>' + esc(c.name) + '</span></h3><div class="s2-bs">' + row + "</div></section>";
    }).join("") + "</div>";
  }

  /* ---------- السؤال والإجابة (نفس البطاقة، فالسؤال يبقى فوق الإجابة) ---------- */
  function secs() { return Math.max(0, Math.ceil(T.left / 1000)); }
  function ring() { return !G.S.time || G.S.phase !== "q" ? "" : '<button type="button" class="s2-time' + (T.left <= 0 ? " out" : T.run ? "" : " hold") + '" id="s2-time" data-a="pause" style="--p:' + (T.left / (G.S.time * 1000)).toFixed(3) + '" aria-label="' + (T.run ? "وقّف الوقت" : "كمّل الوقت") + '"><b class="s2-tk">' + secs() + "</b></button>"; }
  function paintQ() {
    var S = G.S, tie = S.phase === "tie", q = tie ? S.tie : G.cell(), rv = tie ? S.tie.rev : S.phase === "a", c = cat(q.c), a = ART(q.c, c.icon), cur = S.cur, t = S.turn, foot;
    var who = tie ? '<span class="s2-who tie">أول فريق يجاوب صح يفوز · الحسم للفوز بس، بدون نقاط (وتنحسب إجابة صحيحة)</span>' : '<span class="s2-who" style="' + col(t) + '">يجاوب: <b>' + esc(team(t).name) + "</b></span>";
    var head = '<header><span class="s2-from"><i style="background:' + a.bg + '">' + a.svg + "</i>" + esc(c.name) + '</span><span class="s2-gr g' + (tie ? 60 : q.p) + '">' + (tie ? "صعب" : "<b>" + q.p + "</b> " + C.NAME[q.p]) + "</span>" + (cur && cur.dbl ? '<span class="s2-x2">×2 دبل</span>' : "") + (cur && cur.two ? '<span class="s2-x2 b">المحاولة ' + cur.attempt + " من 2</span>" : "") + (cur && cur.reopen && !rv ? '<span class="s2-x2 b">👁 انشاف قبل — الوقت النص</span>' : "") + who + (rv ? '<button type="button" class="s2-flag" data-a="askrep"' + (X.reported(q.id) ? " disabled>🚩 وصل البلاغ" : ">🚩 بلّغ عن السؤال") + "</button>" : ring()) + "</header>";
    if (!rv) {
      var sw = G.canSwap && !tie && G.canSwap();
      foot = '<div class="s2-go"><button type="button" class="s2-cta" data-a="reveal">اكشف الإجابة</button></div>' + (tie ? '<div class="s2-more"><button type="button" class="s2-s" data-a="tiestat">🏅 بالإحصاء</button><button type="button" class="s2-s" data-a="tieshare">🤝 نخليها تعادل</button></div>' :
        '<div class="s2-more">' + S.helps.map(function (k) { return '<button type="button" class="s2-s help" data-a="help" data-v="' + k + '"' + (G.canHelp(k) ? "" : " disabled") + "><b>" + HELP[k][0] + "</b> " + HELP[k][1] + "</button>"; }).join("") + (cur.two && cur.attempt === 1 ? '<button type="button" class="s2-s bad" data-a="wrong">✘ الأولى غلط</button>' : "") +
        '<button type="button" class="s2-s" data-a="swap"' + (sw ? "" : " disabled") + '>🔄 بدّل السؤال <small>' + (S.swaps[S.turn] ? "مرة لفريقكم · يستهلك الاستبدال" : "استخدمتوها") + "</small></button>" + (G.canClose() ? '<button type="button" class="s2-s" data-a="closeq">↩ رجوع للّوحة <small>مرة وحدة لفريقكم</small></button>' : "") + '<button type="button" class="s2-s" data-a="skip">⏭ تخطّوا السؤال <small>بلا كشف وبلا نقاط</small></button></div>');
    } else {
      var L = tie ? G.leaders() : S.teams.map(function (_, i) { return i; });
      /* خيارا الحسم يبقيان بعد الكشف: كانا يختفيان فيضطر المجلس لـ«محد جاوب» وسؤال جديد عشان يتعادل/يحسم بالإحصاء */
      foot = '<p class="s2-ask">مين جاوب صح؟</p><div class="s2-aw" data-n="' + L.length + '">' + L.map(function (i) { return '<button type="button" class="s2-tb" data-a="award" data-v="' + i + '" style="' + col(i) + '">' + face(i) + "<span>" + esc(team(i).name) + "</span></button>"; }).join("") + '<button type="button" class="s2-tb no" data-a="award" data-v="-1"><span>محد جاوب</span></button></div>' + (tie ? '<div class="s2-more"><button type="button" class="s2-s" data-a="tiestat">🏅 بالإحصاء</button><button type="button" class="s2-s" data-a="tieshare">🤝 نخليها تعادل</button></div>' : "");
    }
    $("q").className = "s2-q" + (rv ? " rv" : "") + (cur && cur.dbl ? " dbl" : "");
    $("q").innerHTML = head + '<div class="s2-body"><div class="s2-qt" id="s2-qt"><span>' + esc(q.q) + "</span></div>" + media(q) + (rv ? '<div class="s2-ans" id="s2-ans"><small>الإجابة</small><span>' + esc(q.a) + "</span></div>" : "") + "</div><footer>" + foot + "</footer>";
    fitAll();
  }
  /* صورة/صوت السؤال: لو ما تحمّلت الصورة نعيد المحاولة أو نبدّل السؤال مجاناً */
  function media(q) { return (q.img ? '<div class="s2-media"><img src="' + esc(q.img) + '" alt="صورة السؤال" data-qimg decoding="async"></div>' : "") + (q.aud ? '<audio class="s2-aud" controls preload="auto" src="' + esc(q.aud) + '"></audio>' : ""); }
  document.addEventListener("error", function (e) { var m = e.target && e.target.hasAttribute && e.target.hasAttribute("data-qimg") && e.target.parentNode; if (m) { m.innerHTML = '<div class="s2-noimg"><b>الصورة ما تحمّلت</b><button type="button" class="s2-s" data-a="reimg">🔁 حاول مرة ثانية</button>' + (G.S.phase === "q" && G.canSwap(true) ? '<button type="button" class="s2-s" data-a="freeswap">🔄 بدّل السؤال مجاناً</button>' : "") + "</div>"; fitAll(); } }, true);
  document.addEventListener("load", function (e) { if (e.target && e.target.hasAttribute && e.target.hasAttribute("data-qimg")) fitAll(); }, true);
  /* أكبر خط يركب بمكانه بدون نزول ولا قص (أطول سؤال بالبنك ١١٣ حرفًا، والمضاف من المستخدم لين ٢٠٠).
     الحد الأدنى ١١/١٣ ملاذ أخير بس: لو النص ما ركب بـ١٣ أصلًا (شاشة قصيرة/سؤال مخصص طويل)
     يصغر بدل ما يفيض ويتداخل مع الأزرار — ومتى ما ركب بـ١٣ أو أكبر ما ينزل عنه */
  function fit(box, max, min) {
    var el = box && box.querySelector("span"); if (!el) return; var lo = min, hi = max, k, v, cs = getComputedStyle(box), H = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), W = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    for (k = 0; k < 7; k++) { v = (lo + hi) / 2; el.style.fontSize = v + "px"; if (el.offsetHeight <= H && el.scrollWidth <= W + 1) lo = v; else hi = v; }
    el.style.fontSize = Math.floor(lo) + "px";
  }
  function fitAll() { if ($("q").hidden) return; var tall = innerHeight > innerWidth, u = tall ? innerWidth * 1.7 : Math.min(innerWidth, innerHeight * 1.78), rv = $("ans"); fit($("qt"), u * (rv ? .033 : .05), 11); if (rv) fit(rv, u * .06, 13); }

  /* ---------- النتيجة ---------- */
  function paintEnd() {
    var S = G.S, w = S.win, st = G.stats(), HN = window.MAJLIS_HONOR, tw = S.tie && S.tie.won != null, top = Math.max.apply(null, S.teams.map(function (t) { return t.score; })) || 1;
    /* «لم تُلعب جولة» وصفر بلا فائز ما يتسجلون بسجل الشرف؛ فائز حسم بعد لوحة كاملة صفرية يتسجل (allowZero) */
    if (HN && !S.noRound && (w >= 0 || Math.max.apply(null, S.teams.map(function (t) { return t.score; })) > 0)) HN.record({ game: "sj", uid: S.id, winner: tw ? team(S.tie.won).name : w >= 0 && G.leaders().length > 1 ? team(w).name : null, allowZero: w >= 0, standings: S.teams.map(function (t) { return { name: t.name, score: t.score }; }), awards: [] });
    $("end").innerHTML = '<div class="s2-win"' + (w >= 0 ? ' style="' + col(w) + '"' : "") + '><i class="win" hidden></i>' + (S.noRound ? "<h2>لم تُلعب جولة</h2>" : w >= 0 ? face(w) + "<h2>فاز " + esc(team(w).name) + "</h2>" : "<h2>تعادل</h2>") + (S.noRound ? "<p>انتهت قبل ما ينحسب أي سؤال — لا فائز ولا نقاط</p>" : S.note ? "<p>" + esc(S.note) + "</p>" : tw ? "<p>حسمها سؤال التعادل — إجابته انحسبت «صح» وبدون نقاط إضافية</p>" : "") +
      '<div class="s2-fs">' + S.teams.map(function (t, i) { return '<div class="' + (i === w ? "w" : "") + '" style="' + col(i) + ";--h:" + (t.score / top).toFixed(3) + '"><span>' + esc(t.name) + "</span><b>" + t.score + "</b><small>" + t.correct + " صح" + (st.streak[i] > 1 ? " · " + st.streak[i] + " ورا بعض" : "") + "</small></div>"; }).join("") + "</div>" +
      '<div class="s2-more"><button type="button" class="s2-cta" data-a="again">جولة ثانية</button><a class="s2-s" href="index.html" data-hub>رجوع للألعاب</a>' + (G.canUndo() ? '<button type="button" class="s2-s" data-a="undo">↩ تراجع</button>' : "") + "</div></div>";
  }
  /* احتفال خفيف: قصاصات بـ transform، ما توقف أي ضغطة */
  function party() {
    if (still.matches || !root.animate) return; var w = G.S.win, cs = [w >= 0 ? COL[team(w).col] || COL[w] : "#2f6b4f", "#ffd34d", "#fdf3df"], box = document.createElement("div"), i, e; box.className = "s2-party"; box.setAttribute("aria-hidden", "true");
    for (i = 0; i < 36; i++) { e = document.createElement("i"); e.style.cssText = "left:" + (Math.random() * 100).toFixed(1) + "%;background:" + cs[i % 3]; box.appendChild(e); e.animate([{ transform: "translateY(-8vh) rotate(0)", opacity: 1 }, { transform: "translate(" + ((Math.random() - .5) * 16).toFixed(1) + "vw,108vh) rotate(" + Math.round(Math.random() * 900 - 450) + "deg)", opacity: 1 }], { duration: 1700 + Math.random() * 1500, delay: Math.random() * 500, easing: "cubic-bezier(.3,.2,.7,1)", fill: "both" }); }
    root.appendChild(box); setTimeout(function () { box.remove(); }, 3900);
  }

  /* ---------- الصفحة الأولى والإعداد ---------- */
  function paintHome() {
    var m = saved(), S = m && m.S;
    $("home").innerHTML = '<section class="mj-home" data-mjhome="sj"><h1 class="mj-title">سين جيم<small>' + (S ? S.teams.map(function (t) { return esc(t.name) + " " + t.score; }).join(" · ") + " · باقي " + S.cells.filter(function (c) { return !c.st; }).length : "6 فئات، وكل ما صعب السؤال زادت نقاطه") + "</small></h1>" +
      '<div class="s2-grades" aria-hidden="true"><span class="g20"><b>20</b>سهل</span><span class="g40"><b>40</b>متوسط</span><span class="g60"><b>60</b>صعب</span></div>' +
      MAJLIS_HOME.acts({ key: "sj", wrap: "stack", resume: m ? { a: 'data-a="resume"', t: "نكمل اللعبة؟" } : null, start: { a: 'data-a="setup"' }, more: [{ a: 'data-a="settings"', t: "⚙️ الإعدادات" }] }) + "</section>";
  }
  function chips(list, cur, a) { return '<div class="s2-chips">' + list.map(function (x) { return '<button type="button" class="s2-chip" data-a="' + a + '" data-v="' + x[0] + '" aria-pressed="' + (String(cur) === String(x[0])) + '">' + x[1] + "</button>"; }).join("") + "</div>"; }
  function paintSetup() {
    var W = who(), n = set.names.length; looks();
    $("setup").innerHTML = '<div class="s2-sheet"><h2>مين بيلعب؟</h2><div class="s2-tes" data-n="' + n + '">' + set.names.map(function (nm, i) {
      return '<div class="s2-te" style="' + lcol(i) + '"><button type="button" class="s2-look" data-a="look" data-v="' + i + '" aria-label="وجه ولون ' + esc(nm) + '">' + pic(set.looks[i].face) + "<small>غيّر</small></button>" + (W ? "<b>" + esc(nm) + "</b>" : '<input type="text" id="tn' + i + '" maxlength="18" value="' + esc(nm) + '" aria-label="اسم الفريق ' + (i + 1) + '" autocomplete="off">') + "</div>";
    }).join("") + "</div>" + (W ? MAJLIS_WHO_NOTE(set.names) : '<div class="s2-more"><button type="button" class="s2-s" data-a="tadd"' + (n >= 4 ? " disabled" : "") + '>＋ زيدوا فريق</button><button type="button" class="s2-s" data-a="tdel"' + (n <= 2 ? " disabled" : "") + ">− نقّصوا فريق</button></div>") +
      '<div class="s2-opts"><div class="big"><h3>طول اللعبة</h3>' + chips([[18, "<b>سريعة</b><small>18 سؤال</small>"], [36, "<b>كاملة</b><small>36 سؤال</small>"]], set.len, "len") + (n === 4 ? "<p>مع 4 فرق اللعبة كاملة 36 سؤالًا حتى تتساوى الأدوار (٩ لكل فريق).</p>" : "") + "</div><div><h3>وقت السؤال</h3>" + chips(TIMES.map(function (t) { return [t, t + " ث"]; }), set.time, "time") + "</div><div><h3>الأسئلة</h3>" + chips(DIFFS, set.diff, "diff") + "<p>داخل كل درجة: أسهل أسئلتها أو أصعبها.</p></div></div>" +
      '<footer><button type="button" class="s2-cta" data-a="tocats">اختاروا الفئات</button><button type="button" class="s2-s" data-a="qr">📱 جوال المقدم</button><button type="button" class="s2-s" data-a="editor">✏️ إدارة الأسئلة</button></footer></div>';
  }
  function names() { if (who()) return; set.names = set.names.map(function (n, i) { var el = document.getElementById("tn" + i); return el ? el.value.trim().slice(0, 18) || NAMES[i] : n; }); }

  /* ---------- اختيار الفئات بالتناوب ---------- */
  function draft() { return C.Draft(set.names.length, set.own, set.doff); }
  function openCats() { return bank.open(CATS.map(function (c) { return c.id; }), set.len, used()); }
  function paintCats() {
    var secs = SEC.filter(function (x) { return x[0] !== "mine" || custom.cats.length; });
    $("cats").innerHTML = '<div class="s2-line" id="s2-pline"></div><div class="s2-find"><input type="search" id="s2-find" placeholder="دوّر على فئة" aria-label="دوّر على فئة" value="' + esc(find) + '" autocomplete="off"><div class="s2-secs" data-free-scroll>' + secs.map(function (x) { return '<button type="button" class="s2-chip" data-a="sec" data-v="' + x[0] + '" aria-pressed="' + (sec === x[0]) + '">' + x[1] + "</button>"; }).join("") + '</div></div><div class="s2-cg" id="s2-cg" data-free-scroll></div><div class="s2-tray" id="s2-tray"></div>';
    paintPick();
  }
  function paintPick() {
    var d = draft(), t = d.turn(), st = openCats(), n = C.norm(find), s0 = SEC.filter(function (x) { return x[0] === sec; })[0] || SEC[0], ids = s0[2] ? s0[2].split(" ") : null, a = document.activeElement, keep = a && a.closest("#s2-cg, #s2-tray") ? a.getAttribute("data-a") + "|" + a.getAttribute("data-v") : "";
    var list = CATS.filter(function (c) { return (!n || C.norm(c.name).indexOf(n) >= 0) && (n || !ids || ids.indexOf(c.id) >= 0) && (n || sec !== "mine" || custom.cats.indexOf(c) >= 0); });
    /* تقدم المسودة الكلي ظاهر (متعة 2.08): «١ من ٣» لكل فريق وحده كان يخفي
       كم تبقّى على اللعب، فيبدو الاختيار بلا نهاية */
    $("pline").innerHTML = t < 0 ? "<p>اكتملت الفئات الست — يلا نبدأ 🎮</p>" : '<p style="' + lcol(t) + '">الدور على <b>' + esc(set.names[t]) + "</b><span>… اختاروا فئة — اخترتم " + set.own.length + " من 6، باقي " + (6 - set.own.length) + "</span></p>";
    $("cg").innerHTML = list.map(function (c) {
      var o = d.of(c.id), x = st[c.id], art = ART(c.id, c.icon), off = o < 0 && !x.can;
      return '<button type="button" class="s2-cc' + (o >= 0 ? " on" : "") + '" data-a="cat" data-v="' + esc(c.id) + '" aria-pressed="' + (o >= 0) + '"' + (off ? " disabled" : "") + (o >= 0 ? ' style="' + lcol(o) + '"' : "") + '><span class="s2-art" style="background:' + art.bg + '">' + art.svg + (o >= 0 ? pic(set.looks[o].face) : "") + "</span><b>" + esc(c.name) + "</b>" + (off ? "<small>" + esc(x.why) + "</small>" : o < 0 && !x.fresh ? "<small>أسئلتها معادة</small>" : "") + "</button>";
    }).join("") || '<p class="s2-none">ما لقينا فئة بهالاسم</p>';
    var slots = "", i; for (i = 0; i < 6; i++) { var ow = set.own[i], c = ow && cat(ow.c), ar = ow && ART(ow.c, c.icon); slots += ow ? '<span class="s2-slot" style="' + lcol(ow.t) + '" title="' + esc(c.name) + '"><i style="background:' + ar.bg + '">' + ar.svg + "</i></span>" : '<span class="s2-slot no"></span>'; }
    $("tray").innerHTML = '<div class="s2-slots" aria-label="المختار ' + set.own.length + ' من 6">' + slots + '</div><button type="button" class="s2-s" data-a="fill"' + (t < 0 ? " disabled" : "") + '>🎲 اختر لنا</button><button type="button" class="s2-s" data-a="clear"' + (set.own.length ? "" : " disabled") + '>مسح</button><button type="button" class="s2-cta sm" data-a="start"' + (t < 0 ? "" : " disabled") + ">يلا نبدأ</button>";
    if (keep) { var k = keep.split("|"), el = [].filter.call($("cats").querySelectorAll('[data-a="' + k[0] + '"]'), function (e) { return (e.getAttribute("data-v") || "null") === k[1] && !e.disabled; })[0]; if (t < 0) el = $("tray").querySelector(".s2-cta"); if (el) el.focus({ preventScroll: true }); }
  }
  function tapCat(id) {
    var d = draft(); if (d.of(id) < 0 && d.full()) { toast("خلصتوا الست. اضغطوا على وحدة مختارة عشان تشيلونها"); return; }
    if (d.of(id) < 0 && !openCats()[id].can) return; d.tap(id); set.own = d.own; saveSet(); A.play("pick"); paintPick();
  }

  /* ---------- الرسم ---------- */
  function paint(from) {
    var S = G && G.S, ph = view === "play" ? S.phase : view, isQ = ph === "q" || ph === "a" || ph === "tie";
    /* مفتاح الشاشة للريموت: اللوحة/النتيجة بعدّاد الجولات، فأمر جوال متأخر من لوحة سابقة ما يفتح سؤالًا باللوحة الجديدة */
    var key = ph + "|" + (S && isQ ? (S.cur ? S.cur.i + G.cell().id : S.tie.id + S.tie.rev) : S && view === "play" ? S.log.length + ":" + G.left() + ":" + S.win : ""); if (key !== shown) { shown = key; changed = Date.now(); }
    paintTop(); paintTeams();
    ["home", "setup", "cats", "editor", "end"].forEach(function (k) { show($(k), ph === k); if (ph !== k && $(k).firstChild) $(k).innerHTML = ""; });
    if (ph === "home") paintHome(); if (ph === "setup") { paintSetup(); $("setup").scrollTop = 0; } if (ph === "cats") paintCats(); if (ph === "editor") $("editor").innerHTML = X.editor(); if (ph === "end") paintEnd(); else $("end").innerHTML = "";
    if (ph === "board") paintBoard();
    show($("board"), ph === "board" || (isQ && !!from)); show($("q"), isQ);
    if (isQ) paintQ(); $("stage").scrollTop = 0; if (ph !== "q" || !from) $("board").classList.remove("under");
    if (from && isQ) grow(from);
    try { sessionStorage.setItem("sj2_view", view === "play" || view === "home" ? "" : view); } catch (e) {}
    drawModal(); focus(); guard(); X.push();
  }
  /* البطاقة تكبر لين تصير شاشة السؤال (transform/opacity بس) */
  function grow(r) {
    var q = $("q"), b = $("board"); b.classList.add("under");
    function end() { if (!q.hidden) b.hidden = true; b.classList.remove("under"); }
    if (still.matches || !q.animate) { end(); return; }
    var z = q.getBoundingClientRect(), s = "translate(" + (r.left + r.width / 2 - z.left - z.width / 2) + "px," + (r.top + r.height / 2 - z.top - z.height / 2) + "px) scale(" + (r.width / z.width) + "," + (r.height / z.height) + ")";
    q.animate([{ transform: s, opacity: .4 }, { transform: "none", opacity: 1 }], { duration: 240, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = end; setTimeout(end, 320);
  }
  function focus() {
    if (modal) { var m = $("modal").querySelector("[data-f],button"); if (m) m.focus({ preventScroll: true }); return; }
    var ph = view === "play" ? G.S.phase : view, el = null;
    if (ph === "board") el = root.querySelector('.s2-b[data-v="' + focusCell + '"]:not([disabled])') || (focusCell >= 0 && root.querySelector('.s2-cat[data-c="' + G.S.cells[focusCell].c + '"] .s2-b:not([disabled])')) || root.querySelector(".s2-b:not([disabled])");
    else if (ph === "q" || ph === "tie") el = root.querySelector('.s2-cta, .s2-tb'); else if (ph === "a") el = root.querySelector('.s2-tb[data-v="' + G.S.turn + '"]'); else if (ph === "setup") el = root.querySelector("#s2-setup .s2-cta"); else if (ph === "cats") el = root.querySelector("#s2-tray .s2-cta:not([disabled])") || root.querySelector(".s2-cc:not([disabled])"); else if (ph !== "editor") el = root.querySelector("#s2-" + ph + " [data-a]");
    if (el) el.focus({ preventScroll: true });
  }

  /* ---------- النوافذ ---------- */
  function drawModal() {
    var h = "", S = G && G.S;
    if (modal === "menu") h = "<h2>القائمة</h2>" + (view === "play" ? '<div class="s2-adj"><p>تعديل النقاط</p>' + S.teams.map(function (t, i) { return '<div style="' + col(i) + '"><b>' + esc(t.name) + '</b><button type="button" data-a="adj" data-t="' + i + '" data-v="-10" aria-label="نقّص 10">−</button><output>' + t.score + '</output><button type="button" data-a="adj" data-t="' + i + '" data-v="10" aria-label="زوّد 10">+</button></div>'; }).join("") + "</div>" : "") +
      '<div class="s2-more">' + (view === "play" && G.canUndo() ? '<button type="button" class="s2-s" data-a="undo">↩ تراجع عن آخر سؤال</button>' : "") + '<button type="button" class="s2-s" data-a="music" aria-pressed="' + set.music + '">🎵 الموسيقى: ' + (set.music ? "شغّالة" : "مطفية") + '</button><button type="button" class="s2-s" data-a="fs">⛶ شاشة كاملة</button><button type="button" class="s2-s" data-a="qr">📱 جوال المقدم</button>' + (view === "play" && S.phase !== "end" ? '<button type="button" class="s2-s bad" data-a="askstop">إنهاء اللعبة</button>' : "") + '</div><button type="button" class="s2-cta sm" data-a="close" data-f>تم</button>';
    if (modal === "stop") h = '<h2>ننهي اللعبة؟</h2><p>' + (S && !S.log.length ? "ما انحسب أي سؤال بعد — بتنتهي «لم تُلعب جولة» بدون فائز." : "تنحسب النتيجة الحين ونعلن الفايز.") + '</p><div class="s2-more"><button type="button" class="s2-cta sm" data-a="close" data-f>لا، نكمل</button><button type="button" class="s2-s bad" data-a="stop">إيه، أنهوها</button></div>';
    if (modal === "exit") h = '<h2>تطلعون من اللعبة؟</h2><p>اللعبة محفوظة، وتكملونها متى ما بغيتوا.</p><div class="s2-more"><button type="button" class="s2-cta sm" data-a="close" data-f>نكمل اللعب</button><button type="button" class="s2-s bad" data-a="leave">إيه، نطلع</button></div>';
    if (modal === "look") { var o = set.looks, me = pickT; h = "<h2>وجه ولون " + esc(set.names[me]) + '</h2><div class="s2-cols">' + COL.map(function (c, i) { var t = o.slice(0, set.names.length).some(function (l, k) { return k !== me && l.col === i; }); return '<button type="button" data-a="setcol" data-v="' + i + '" style="--c:' + c + '" aria-label="' + COLN[i] + '" aria-pressed="' + (o[me].col === i) + '"' + (t ? " disabled" : "") + "></button>"; }).join("") + '</div><div class="s2-faces">' + AV.map(function (f) { var t = o.slice(0, set.names.length).some(function (l, k) { return k !== me && l.face === f; }); return '<button type="button" data-a="setface" data-v="' + f + '" aria-label="' + f + '" aria-pressed="' + (o[me].face === f) + '"' + (t ? " disabled" : "") + ">" + pic(f) + "</button>"; }).join("") + '</div><button type="button" class="s2-cta sm" data-a="close" data-f>تم</button>'; }
    if (!h && modal) h = X.modal(modal);
    var el = $("modal"), html = h ? '<div class="s2-back"><div class="s2-box" role="dialog" aria-modal="true">' + h + "</div></div>" : ""; if (el.innerHTML !== html) el.innerHTML = html;
  }

  /* ---------- الأفعال ---------- */
  function start() {
    var L = looks(), own = {}; set.own.forEach(function (x) { own[x.c] = x.t; }); if (set.own.length === 6) set.cats = set.own.map(function (x) { return x.c; });
    var S = C.newGame({ teams: set.names.map(function (n, i) { return { name: n || NAMES[i], col: L[i].col, face: L[i].face }; }), cats: set.cats, own: own, len: set.len, time: set.time, diff: set.diff }, bank, used());
    if (!S) { toast("فيه فئة ناقصها أسئلة. غيّروها"); return; } make(S); view = "play"; modal = ""; undoAt = 0; focusCell = -1; set.own = []; newDoff(); saveSet(); note = S.old.length ? "خلصت الأسئلة الجديدة في: " + S.old.map(function (c) { return cat(c).name; }).join("، ") + " — نعيد الأقدم" : ""; T.run = false; A.play("intro"); save();
    try { if (localStorage.getItem("majlis_mode") === "phones" && !X.roster()) modal = "qr"; } catch (e) {} // «كل واحد بجواله» من «ألعاب»: الرمز يطلع لحاله مثل النسخة الحالية
    paint();
  }
  function go(v) { modal = ""; view = v; if (v === "cats") { set.own = set.own.filter(function (x) { return openCats()[x.c].can; }); sec = "all"; find = ""; } if (v === "editor") X.open(); saveSet(); paint(); }
  function resume() { var m = saved(); if (!m) return; make(m.S); T = { left: +m.left || 0, run: m.S.phase === "q" && +m.left > 0 }; view = "play"; undoAt = 0; lastSec = -1; paint(); }
  /* (2.11) سؤال انفتح ورُجع منه ثم انفتح: وقته النص. الرجوع كان يمنح اطلاعًا
     مجانيًا ثم وقتًا كاملًا بعد تشاور/بحث أثناء أدوار غيرهم؛ النصف يبقي الرجوع
     إنقاذًا من ضغطة غلط ولا يجعله استكشافًا رابحًا (الوسائل مقفلة عليه أصلًا) */
  function clock(frac) { T = { left: Math.round(G.S.time * 1000 * (frac || 1)), run: G.S.time > 0 }; lastSec = -1; }
  function open(i, el) {
    var card = el && el.closest(".s2-cat"), r = card && card.getBoundingClientRect(), x = G.open(i); if (!x.ok) return;
    mark(x.id); focusCell = i; undoAt = 0; note = x.reopen ? "👁 سؤال انشاف قبل — الوقت النص" : ""; clock(x.reopen ? 0.5 : 1); A.play("pick"); save(); paint(r);
  }
  function reveal() { if (!G.reveal().ok) return; T.run = false; A.play("reveal"); save(); paint(); }
  function award(t) {
    var b = t >= 0 ? team(t).score : 0, r = G.award(t); if (!r.ok) return; T.run = false;
    if (!r.tie) { undoAt = Date.now() + 5000; clearTimeout(undoT); undoT = setTimeout(function () { var u = root.querySelector(".s2-undo"); if (u) { var f = u === document.activeElement; u.remove(); if (f) focus(); } }, 5000); }
    if (G.S.phase === "tie") mark(G.S.tie.id);
    A.play(t < 0 ? "none" : r.x2 ? "dbl" : "correct"); var fin = G.S.phase === "end"; if (fin) { undoAt = 0; if (G.S.win >= 0) setTimeout(function () { A.play("win"); }, 350); }
    save(); paint(); if (fin && G.S.win >= 0) party(); if (t >= 0 && !r.tie) count(t, b, team(t).score, r.x2);
  }
  function skip() { // تخطي بلا كشف: نفس إيقاع «محد جاوب» (تراجع ٥ث، حسم/نهاية لو آخر خلية)
    if (!G.skip().ok) return; T.run = false; undoAt = Date.now() + 5000; clearTimeout(undoT); undoT = setTimeout(function () { var u = root.querySelector(".s2-undo"); if (u) { var f = u === document.activeElement; u.remove(); if (f) focus(); } }, 5000);
    if (G.S.phase === "tie") mark(G.S.tie.id); A.play("none"); var fin = G.S.phase === "end"; if (fin) undoAt = 0; save(); paint();
  }
  function undo() { var was = G.S.phase === "end"; if (!G.undo().ok) return; if (was) unhonor(G.S.id); undoAt = 0; modal = ""; view = "play"; if (G.S.phase === "q") clock(); else T.run = false; A.play("tap"); save(); paint(); }
  function unhonor(uid) { var k = (window.MAJLIS_HONOR && MAJLIS_HONOR.KEY) || "majlis_honor", h = get(k, []); if (Array.isArray(h)) put(k, h.filter(function (e) { return !(e && e.uid === uid); })); }
  /* الخروج من نص اللعبة يطلب تأكيد (زر رجوع، ألعاب، ورجوع المتصفح/الريموت) */
  function live() { return view === "play" && G.S.phase !== "end"; }
  function back() { if (modal) { modal = ""; drawModal(); focus(); return; } if (live()) { leave = "home"; modal = "exit"; drawModal(); focus(); } else if (view === "cats" || view === "editor") go("setup"); else if (view === "setup") { names(); go("home"); } else goHome(); }
  function out() {
    if (leave === "home") { goHome(); return; } modal = ""; T.run = false; save(); drawModal(); try { sessionStorage.setItem("sj2_view", ""); } catch (e) {} tell(false);
    var a = document.querySelector(".mj-topnav a.home-pill"); bypass = true; if (a) a.click(); bypass = false;
  }
  window.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest(".mj-topnav a.home-pill, #sj2 [data-hub]"); if (!a || bypass) return; if (live()) { e.preventDefault(); e.stopImmediatePropagation(); leave = "hub"; modal = "exit"; drawModal(); focus(); } else { try { sessionStorage.setItem("sj2_view", ""); } catch (x) {} } }, true);
  /* رجوع المتصفح: داخل الرئيسية نستخدم نفس اتفاق «طريقة اللعب» (majlisHowto) فالرئيسية تبلّغنا بدل ما تقفل اللعبة؛ ولحالها نحط خطوة بالتاريخ */
  var shell = false, held = false; try { shell = window.name === "majlis-play" && window.parent !== window; } catch (e) {}
  function tell(on) { if (shell) try { window.parent.postMessage({ majlis: { howto: on } }, "*"); } catch (e) {} }
  function guarded() { return view !== "home" && !(view === "play" && G.S.phase === "end"); }
  function guard() { var g = guarded(); if (shell) { if (g !== held) { held = g; tell(g); } return; } if (g && !held) { held = true; try { if (!(history.state && history.state.sj2)) history.pushState({ sj2: 1 }, ""); } catch (e) {} } }
  if (shell) window.addEventListener("message", function (e) { if (e.source !== window.parent || !e.data || e.data.majlisHowto !== "close") return; if (guarded()) { back(); held = guarded(); setTimeout(function () { tell(guarded()); }, 0); } });
  else window.addEventListener("popstate", function () { if (!held) return; held = false; if (guarded()) { back(); guard(); } else history.back(); });

  function goHome() { if (view === "play") { T.run = false; save(); if (G.S.phase === "end") put(K.match, null); } view = "home"; modal = ""; paint(); }

  function act(a, el) {
    var v = el.getAttribute("data-v"), r;
    switch (a) {
      case "start": start(); break;
      case "resume": resume(); break;
      case "home": back(); break;
      case "leave": out(); break;
      case "setup": case "settings": go("setup"); break;
      case "editor": names(); go("editor"); break;
      case "again": set.own = []; if (G) { set.names = G.S.teams.map(function (t) { return t.name; }); put(K.match, null); } go("cats"); break;
      case "tadd": names(); if (set.names.length < 4) { set.names.push(NAMES[set.names.length]); if (set.names.length === 4) set.len = 36; set.own = []; newDoff(); } saveSet(); paint(); break;
      case "tdel": names(); if (set.names.length > 2) { set.names.pop(); set.own = []; newDoff(); } saveSet(); paint(); break;
      case "len": case "time": case "diff": names(); set[a] = a === "diff" ? v : a === "len" && set.names.length === 4 ? 36 : +v; saveSet(); A.play("tap"); r = $("setup").scrollTop; paintSetup(); $("setup").scrollTop = r; el = $("setup").querySelector('[data-a="' + a + '"][data-v="' + v + '"]'); if (el) el.focus({ preventScroll: true }); break;
      case "look": names(); pickT = +v; modal = "look"; saveSet(); drawModal(); focus(); break;
      case "setcol": case "setface": set.looks[pickT][a === "setcol" ? "col" : "face"] = a === "setcol" ? +v : v; saveSet(); A.play("tap"); drawModal(); el = $("modal").querySelector('[data-a="' + a + '"][data-v="' + v + '"]'); if (el) el.focus({ preventScroll: true }); break;
      case "tocats": names(); go("cats"); break;
      case "sec": sec = v; find = ""; $("find").value = ""; [].forEach.call($("cats").querySelectorAll('[data-a="sec"]'), function (b) { b.setAttribute("aria-pressed", String(b === el)); }); paintPick(); $("cg").scrollTop = 0; break;
      case "cat": tapCat(v); break;
      /* «اختر لنا»: الفئات الجديدة أولًا ثم المعادة (الخلط داخل كل طبقة بس —
         خلط الكل كان يلغي ترتيب الأفضلية ويختار معادة رغم وجود جديدة) */
      case "fill": var d = draft(), st = openCats(), can = CATS.filter(function (c) { return st[c.id].can; }); d.fill(can.filter(function (c) { return st[c.id].fresh; }).map(function (c) { return c.id; })); if (!d.full()) d.fill(can.filter(function (c) { return !st[c.id].fresh; }).map(function (c) { return c.id; })); set.own = d.own; saveSet(); A.play("life"); paintPick(); break;
      case "clear": set.own = []; newDoff(); saveSet(); A.play("tap"); paintPick(); break;
      case "askrep": modal = "report"; drawModal(); focus(); break;
      case "report": X.report(G.S.phase === "tie" ? G.S.tie : G.cell(), v); modal = ""; toast("انحفظ البلاغ"); paint(); break;
      case "reimg": paintQ(); break;
      case "freeswap": r = G.swap(true); if (r.ok) { mark(r.id); clock(); A.play("pick"); save(); paint(); } break;
      case "open": open(+v, el); break;
      case "reveal": reveal(); break;
      case "award": award(+v); break;
      case "skip": skip(); break;
      case "undo": undo(); break;
      case "help": if (G.help(v).ok) { A.play(v === "dbl" ? "dbl" : "life"); save(); paint(); } break;
      case "wrong": if (G.wrong().ok) { clock(); A.play("wrong"); save(); paint(); } break;
      case "swap": r = G.swap(); if (r.ok) { mark(r.id); clock(); A.play("pick"); save(); paint(); } break;
      case "closeq": if (G.close().ok) { T.run = false; A.play("tap"); save(); paint(); } break;
      /* الريموت يرسل الحالة المطلوبة (0/1) لا toggle: أمر مكرر/متأخر ما يعكس الوقت. ضغطة الشاشة بلا قيمة = تبديل */
      case "pause": var want = v === "0" ? false : v === "1" ? true : !T.run; if (T.left > 0 && want !== T.run) { T.run = want; tick = Date.now(); A.play("tap"); save(); paintTime(true); } break;
      case "tieshare": if (G.tieSet(-1, "الفوز مشترك").ok) { save(); paint(); } break;
      case "tiestat": var st = G.stats(), d = MAJLIS_TIE.decide(G.leaders(), function (t) { return team(t).name; }, [{ label: "أكثر إجابات صحيحة", get: function (t) { return team(t).correct; } }, { label: "أطول سلسلة", get: function (t) { return st.streak[t]; } }]); G.tieSet(d.winner == null ? -1 : d.winner, d.note); A.play("win"); save(); paint(); break;
      case "menu": modal = "menu"; drawModal(); focus(); break;
      case "askstop": modal = "stop"; drawModal(); focus(); break;
      case "stop": modal = ""; undoAt = 0; G.stop(); if (G.S.phase === "tie") mark(G.S.tie.id); T.run = false; if (G.S.win >= 0) A.play("win"); save(); paint(); if (G.S.phase === "end" && G.S.win >= 0) party(); break;
      case "close": r = modal; modal = ""; drawModal(); if (r === "look") { paintSetup(); el = $("setup").querySelector('[data-a="look"][data-v="' + pickT + '"]'); if (el) { el.focus({ preventScroll: true }); break; } } focus(); break;
      case "adj": var t = +el.getAttribute("data-t"), b = team(t).score; if (G.adjust(t, +v).ok) { save(); paintTeams(); count(t, b, team(t).score); var sel = '[data-a="adj"][data-t="' + t + '"][data-v="' + v + '"]'; drawModal(); var bt = $("modal").querySelector(sel); if (bt) bt.focus(); } break;
      case "sfx": set.sound = !set.sound; A.enable(set.sound); if (!set.sound) { set.music = false; A.music(false); } saveSound(); paintTop(); break;
      case "music": set.music = !set.music; A.music(set.music); saveSound(); drawModal(); break;
      case "fs": try { if (!document.fullscreenElement) { var p = H.requestFullscreen(); if (p && p.catch) p.catch(function () {}); } else document.exitFullscreen(); } catch (e) {} break;
      default: X.act(a, v || "");
    }
  }
  /* ضغطة مزدوجة: الثانية تقع على زر من الشاشة الجديدة (اكشف ← فريق). نفس المكان أو نفس المفتاح خلال ٣٥٠ms من تبديل الشاشة = ما تنحسب */
  document.addEventListener("click", function (e) {
    var el = e.target.closest && e.target.closest("[data-a]"); if (!el || el.disabled || el.tagName === "INPUT") return;
    if (/^(home-pill)/.test(el.className) && el.tagName === "A") return;
    var now = Date.now(), at = { x: e.clientX, y: e.clientY, k: e.detail === 0 };
    if (hit && now - changed < 350 && at.k === hit.k && (at.k || Math.abs(at.x - hit.x) + Math.abs(at.y - hit.y) < 60)) return;
    hit = at; A.unlock(); if (set.music && !A._m) { A._m = 1; A.music(true); } act(el.getAttribute("data-a"), el);
  });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-hub]")) try { if (window.parent === window) sessionStorage.setItem("majlis_started", "1"); } catch (x) {} });
  document.addEventListener("input", function (e) { if (e.target.id === "s2-find") { find = e.target.value; paintPick(); $("cg").scrollTop = 0; } });
  document.addEventListener("change", function (e) { if (/^tn\d$/.test(e.target.id)) { names(); saveSet(); } });
  document.addEventListener("keydown", function (e) {
    var tag = (e.target.tagName || "").toLowerCase(), k = e.key; if (/^(input|textarea|select)$/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat && (k === "Enter" || k === " ")) { e.preventDefault(); return; } // ضغطة مطوّلة ما تكمّل على زر الشاشة الجاية
    if (modal) { if (k === "Escape") { e.preventDefault(); modal = ""; drawModal(); focus(); } return; }
    if (view !== "play") return; var ph = G.S.phase, rv = ph === "a" || (ph === "tie" && G.S.tie.rev);
    if (k === " ") { if (!rv && (ph === "q" || ph === "tie")) { e.preventDefault(); if (Date.now() - changed > 150) reveal(); } else if (rv) e.preventDefault(); return; } // المسافة تكشف بس، وما تعطي نقاط
    if (rv && /^[0-4]$/.test(k)) { e.preventDefault(); if (k === "0") award(-1); else if (G.S.teams[+k - 1]) award(+k - 1); }
    else if (ph === "q" && k === "0") { e.preventDefault(); if (Date.now() - changed > 150) skip(); } // ٠ قبل الكشف = تخطي، وبعده = محد جاوب
  });
  document.addEventListener("keyup", function (e) { if (e.key === " " && view === "play" && !modal && /^(q|a|tie)$/.test(G.S.phase) && e.target.tagName === "BUTTON") e.preventDefault(); });

  /* ---------- جوال المقدم: وش يشوف؟ (الإجابة ما تنحط بالرسالة إلا بعد الكشف) ---------- */
  function state() {
    if (view !== "play" || !G) return { t: "state", v: 2, k: shown, phase: "idle" };
    var S = G.S, ph = S.phase, tie = ph === "tie", c = tie ? S.tie : G.cell(), rv = tie ? S.tie.rev : ph === "a", un = Date.now() < undoAt || (ph === "end" && G.canUndo()); // المقدم يقدر يتراجع عن آخر سؤال من جواله حتى بالنتيجة
    var o = { t: "state", v: 2, k: shown, phase: ph, turn: S.turn, win: S.win, undo: un, noRound: !!S.noRound, note: S.note || "", teams: S.teams.map(function (t, i) { return { n: t.name, s: t.score, cr: t.correct, c: COL[t.col] || COL[i], f: AV.indexOf(t.face) >= 0 ? t.face : FACE[i] }; }) };
    if (ph === "board") { o.cats = S.cats.map(function (id) { return { id: id, n: cat(id).name }; }); o.cells = S.cells.map(function (x) { return { c: x.c, p: x.p, st: x.st }; }); }
    if (c) { o.cur = { c: cat(c.c).name, p: tie ? 60 : c.p, q: c.q, time: tie ? 0 : S.time, left: T.left, run: T.run }; if (rv) { o.cur.a = c.a; o.cur.who = tie ? G.leaders() : S.teams.map(function (_, i) { return i; }); } if (S.cur) { o.cur.dbl = S.cur.dbl; o.cur.helps = S.helps.map(function (h) { return { k: h, i: HELP[h][0], t: HELP[h][1], on: G.canHelp(h) }; }); o.cur.wrong = S.cur.two && S.cur.attempt === 1; o.cur.swaps = S.swaps[S.turn]; o.cur.swap = !rv && G.canSwap(); o.cur.close = G.canClose(); } }
    o.sig = [o.teams, o.turn, un, o.win, o.note, o.noRound, o.cells ? o.cells.map(function (x) { return x.st; }).join("") : "", c ? [c.q, rv, T.run, S.cur, S.swaps] : 0]; return o;
  }
  function remote(m) {
    /* نافذة مفتوحة بالشاشة (قائمة/خروج/إنهاء/رمز): أمر الجوال ما يقفلها بصمت ولا ينفّذ وراها */
    if (view !== "play" || modal) { X.push(); return; }
    var v = String(m.v == null ? "" : m.v), fake = { getAttribute: function (k) { return k === "data-v" ? v : null; } };
    if (m.c === "open") open(+v, root.querySelector('.s2-b[data-v="' + (+v || 0) + '"]')); else if (/^(reveal|award|undo|help|wrong|swap|closeq|pause|skip|tieshare|tiestat)$/.test(m.c)) act(m.c, fake); X.push();
  }
  X = window.SJ_EXTRA({ esc: esc, get: get, put: put, K: K, D: D, C: C, cat: cat, toast: toast, paint: function () { paint(); }, state: state, cmd: remote, key: function () { return shown; }, view: function () { return view; }, custom: function () { return custom; }, setCustom: function (c) { put(K.custom, c); load(); }, cats: function () { return CATS; }, modal: function (m) { if (m == null) return modal; modal = m; drawModal(); focus(); } });

  /* ---------- «طريقة اللعب» للنسخة الجديدة ---------- */
  if (window.MAJLIS_HOWTO) MAJLIS_HOWTO.add("sj", {
    name: "سين جيم", icon: "❓", color: "#7a2e1d", btn: "كيف نجمع النقاط؟", peek: ["❓", "💰", "🏆"], start: '#s2-home [data-a="setup"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h; return [
        { t: "اختاروا 6 فئات 🗂️", p: "كل فريق يختار فئة بالدور لين تكتمل <b>6 فئات</b>. مستعجلين؟ اضغطوا <b>«اختر لنا»</b>.", art: h.g(3, [["🏰", "w", 0], ["⚽", "w", .3], ["🌍", "w", .6], ["🍲", "w", .9], ["🚀", "w", 1.2], ["🎬", "w", 1.5]]) },
        { t: "اختاروا السؤال 👆", p: "صاحب الدور يختار الفئة والدرجة: <b>20 سهل</b> أو <b>40 متوسط</b> أو <b>60 صعب</b>.", art: h.r(h.g(1, [["20", "a"], ["40", "a glow pop", .5], ["60", "a"]], "big") + h.x("←", "arrow", 1) + h.c("🌍 جغرافيا<small>40 متوسط</small>", "w fl", 1.5), "nw") },
        { t: "اكشفوا وحددوا مين جاوب ✅", p: "اضغطوا <b>«اكشف الإجابة»</b> ثم الفريق اللي جاوب صح. أي فريق يقدر ياخذ النقاط، والدور يروح للي بعده.", tip: "غلطتوا بالضغطة؟ «تراجع» يطلع 5 ثواني، وباقي بالقائمة ☰.", art: h.v(h.c("اكشف الإجابة", "k", 0) + h.r(h.p("الفريق الأول", "", .8) + h.p("الفريق الثاني ✓", "g", 1.1) + h.p("محد جاوب", "", 1.4))) },
        { t: "وسائل المساعدة 🛟", p: "لكل فريق مرة وحدة: <b>② جاوب جوابين</b> و<b>×2 دبل النقاط</b>، قبل كشف الإجابة. ولكل فريق <b>تبديل سؤال</b> مرة وحدة و<b>رجوع للّوحة</b> مرة وحدة بعد فتح سؤال بالغلط. وسؤال ما يناسب؟ <b>تخطّوه</b> بلا كشف وبلا نقاط، والدور يروح للي بعده.", art: h.r(h.c(h.x("②", "big") + "جاوب جوابين", "", 0) + h.c(h.x("×2", "big") + "دبل النقاط", "y", .8), "nw wide") },
        { t: "الأعلى نقاط يفوز 🏆", p: "تعادلتوا؟ يطلع <b>سؤال حسم</b> صعب، وأول فريق يجاوب صح يفوز — الحسم للفوز بس وبدون نقاط، وتنحسب إجابة صحيحة.", art: h.e("🏆", "xl pop", .3) }
      ];
    }
  });

  /* ---------- الوقت: ينبّه بس، ما يكشف ---------- */
  function paintTime(full) { var el = $("time"); if (!el) return; if (full) { var had = document.activeElement === el || !document.activeElement || document.activeElement === document.body; el.outerHTML = ring(); el = $("time"); if (el && had) el.focus({ preventScroll: true }); return; } el.style.setProperty("--p", Math.max(0, T.left / (G.S.time * 1000)).toFixed(3)); var b = el.firstChild, s = String(secs()); if (b.textContent !== s) b.textContent = s; el.classList.toggle("low", T.left > 0 && T.left <= 5000); }
  setInterval(function () {
    var n = Date.now(), d = Math.min(500, n - tick); tick = n; if (view !== "play" || !G || G.S.phase !== "q" || !T.run || modal) return;
    T.left = Math.max(0, T.left - d); var s = secs();
    if (!T.left) { T.run = false; A.play("timeout"); save(); var el = $("time"); if (el) { el.className = "s2-time out"; el.style.setProperty("--p", 0); el.firstChild.textContent = "0"; } return; }
    if (s !== lastSec) { lastSec = s; if (s <= 5) A.play("urgent"); if (s % 3 === 0) save(); } paintTime();
  }, 200);
  addEventListener("resize", function () { clearTimeout(fitAll.t); fitAll.t = setTimeout(fitAll, 80); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
  if (window.MAJLIS_PASS && MAJLIS_PASS.sets) try { var sjTotal = MAJLIS_PASS.bankTotal ? MAJLIS_PASS.bankTotal("sj") : 0; if (sjTotal) MAJLIS_PASS.sets("sj", sjTotal, sjTotal); } catch (e) {}
  window.SJ2 = { get G() { return G; }, get T() { return T; }, get view() { return view; }, set: set, start: start, resume: resume, paint: paint, go: go, state: state, make: function (S) { make(S); view = "play"; paint(); } };
  // تحديث الصفحة: النتيجة ترجع نتيجة، والإعداد/الفئات ترجع لنفس الشاشة، وغيرها «نكمل اللعبة؟»
  var m0 = saved(), v0 = ""; try { v0 = sessionStorage.getItem("sj2_view") || ""; } catch (e) {}
  if (/^#pack=/.test(location.hash)) { X.pack(location.hash); try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} view = "editor"; modal = "import"; paint(); }
  else if (/^(setup|cats|editor)$/.test(v0)) { view = v0; paint(); } else if (m0 && m0.S.phase === "end") resume(); else paint();
})();
