/* «ألعاب» — المجموعات المتاحة واختيار مجموعة البداية وشريط التنقل.
 * كل الألعاب وكل المحتوى مفتوحة: لا اشتراك ولا حاجز دفع في هذا المشروع.
 * المجموعات: محتوى كل لعبة مقسوم إلى مجموعات ثابتة الحجم (مثلاً 8 بطاقات).
 * عدد المجموعات المتاحة = ما بقي من محتوى لم يُلعب بعد ÷ حجم المجموعة (للأعلى). */
(function () {
  "use strict";
  var FILES = { mak: "min-akoon.html", kh: "khammen.html", hf: "huruf.html", rt: "rattebha.html", wsh: "wsh.html", br: "bara.html", hu: "hurouf.html", sj: "seenjeem.html" };
  var SETS_KEY = "majlis_sets_v1", PICK_KEY = "majlis_pick_v1";
  var HUB_HIDDEN = {};
  var listeners = [];
  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }
  var SIZE = { mak: 8, kh: 12, rt: 8, hf: 15, wsh: 8, br: 5, hu: 1, sj: 1 }; // حروف وألوف وسين جيم: «المجموعة» = مباراة كاملة
  /* مصدر الأسماء المركزي الوحيد (بند 25): كل واجهة تقرأ من هنا، ولا اسم قديم
     بأيٍّ من الاسمين القديمين في أي نص ظاهر. الصفحات ذات العنوان الثابت في HTML
     تحمل نفس القيم، وسكربتاتها تقرأ ALAAB_NAMES عند توفره. */
  var ALAAB_NAMES = { mak: "من أنا؟", kh: "خمّن وش هو؟", hf: "فك الحروف", rt: "رتّبها", wsh: "وش الصح؟", br: "برا السالفة", hu: "حروف وألوف", sj: "سين جيم", sw: "تحدي الصور", cn: "كود نيمز", jw: "لمّة", wv: "على نفس الموجة", aq: "عقلية المجلس", hn: "تلميح ما يتكرر", dc: "رسمة تتناقل", mz: "المزاد", bm: "السوق الأسود", nh: "النصف الآخر", gs: "غرفة الأسرار", ct: "تعليمات متضاربة", mm: "ذاكرة المجلس", dr: "المخرج", maf: "المافيا", mono: "عقارات الرياض", cp: "Couples" };
  var NAMES = {}; Object.keys(FILES).concat(["sw"]).forEach(function (g) { NAMES[g] = ALAAB_NAMES[g]; });
  window.ALAAB_NAMES = ALAAB_NAMES;
  window.ALAAB_NAME = function (g) { return ALAAB_NAMES[g] || g; };
  /* بند 22: لا أعداد افتراضية مكتوبة يدويًا. العدد يُحسب من البنك الفعلي المحمّل
     في الصفحة، أو من آخر عدد سجّلته اللعبة نفسها من بنكها (majlis_sets_v1)،
     أو يُحمَّل ملف البنك كسولًا عند فتح «المجموعات» من الرئيسية. فك الحروف بنكه
     داخل صفحته فلا تحميل كسول له: قبل أول زيارة يظهر «غير محسوب بعد». */
  var BANK_SCRIPTS = { mak: "js/questions.js", kh: "js/khammen-data.js", rt: "js/rattebha-data.js", wsh: "js/wsh-data.js", br: "js/bara-data.js", hu: "js/hurouf-data.js", sj: "js/seenjeem-data.js" };
  function bankTotal(game) {
    try {
      var w = window, n = 0, k;
      if (game === "mak" && Array.isArray(w.DEFAULT_QUESTIONS)) return w.DEFAULT_QUESTIONS.length;
      if (game === "kh" && w.KH_RAW) { for (k in w.KH_RAW) n += (w.KH_RAW[k] || []).length; return n; }
      if (game === "rt" && Array.isArray(w.RT_QUESTIONS)) return w.RT_QUESTIONS.length;
      if (game === "wsh" && Array.isArray(w.WSH_QUESTIONS)) return w.WSH_QUESTIONS.length;
      if (game === "br" && Array.isArray(w.BR_BANK)) return w.BR_BANK.length;
      if (game === "hu" && w.HU_DATA && w.HU_DATA.questions) { for (k in w.HU_DATA.questions) n += (w.HU_DATA.questions[k] || []).length; return n; }
      if (game === "sj" && w.SJ_DATA && Array.isArray(w.SJ_DATA.questions)) return w.SJ_DATA.questions.length;
    } catch (e) {}
    return 0;
  }
  var bankLoading = {};
  function ensureBank(game, done) {
    if (bankTotal(game) || !BANK_SCRIPTS[game]) { done(); return; }
    if (bankLoading[game]) { bankLoading[game].push(done); return; }
    bankLoading[game] = [done];
    var sc = document.createElement("script"); sc.src = BANK_SCRIPTS[game];
    sc.onload = sc.onerror = function () { var q = bankLoading[game] || []; delete bankLoading[game]; q.forEach(function (f) { try { f(); } catch (e) {} }); };
    (document.head || document.documentElement).appendChild(sc);
  }
  function get(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  /* كسول: هذا الملف يُحمَّل بالرأس قبل alaab-util.js في أغلب الصفحات،
     فقراءة window.ALAAB_UTIL.esc وقت التحميل ترمي وتقتل الملف كله */
  var esc = function (s) { return window.ALAAB_UTIL.esc(s); };
  /* ---------------- available sets ---------------- */
  function setsInfo(game) {
    var d = get(SETS_KEY, {}), e = d && d[game], size = SIZE[game] || 8;
    var live = bankTotal(game);
    var total = live || (e ? +e.total || 0 : 0);
    /* بنك كبر منذ آخر تسجيل: الجديد كله «لم يُلعب»؛ بنك صغر: لا نتجاوز حجمه */
    var unplayed = e ? Math.max(0, Math.min(total, (+e.unplayed || 0) + Math.max(0, total - (+e.total || 0)))) : total;
    var full = total ? Math.ceil(unplayed / size) : 0;
    return { size: size, total: total, unplayed: unplayed, left: full, full: full, all: total ? Math.ceil(total / size) : 0, known: total > 0 };
  }
  var curGame = null;
  var meta = {};
  function sets(game, total, unplayed, extra) {
    curGame = game; if (extra) meta[game] = extra;
    var d = get(SETS_KEY, {}); if (!d || typeof d !== "object") d = {};
    var old = d[game];
    var prog = extra ? setList(game).map(function (x) { return x.u; }) : (old && old.prog) || [];
    if (!old || old.total !== total || old.unplayed !== unplayed || JSON.stringify(old.prog || []) !== JSON.stringify(prog)) { d[game] = { total: total, unplayed: unplayed, prog: prog }; set(SETS_KEY, d); }
    placeBadge(); setTimeout(queuePlace, 0);
  }
  function setsWord(n) { return n === 2 ? "مجموعتان متاحتان" : n >= 3 && n <= 10 ? "مجموعات متاحة" : "مجموعة متاحة"; }
  function badgeText() {
    if (!curGame) return "";
    var i = setsInfo(curGame);
    var small = window.innerWidth < 560;
    return "🎮 " + i.left + (small ? "" : " " + setsWord(i.left));
  }
  function badgeTitle() {
    var i = setsInfo(curGame);
    return NAMES[curGame] + ": " + i.left + " " + setsWord(i.left) + " (كل مجموعة " + i.size + " جولات)";
  }
  var placing = false;
  function placeBadge() {
    if (placing || !curGame || document.body.hasAttribute("data-hub")) return;
    placing = true;
    try {
      // the sets counter lives only on the game's first screen, next to the «المجموعات» button
      // عدّاد «مجموعة متاحة» انشال من شاشات الألعاب (طلب المستخدم)، فنشيله لو موجود ونطلع
      var old = document.querySelector(".sets-pill"); if (old) old.remove();
      placeSetsBtn(); placing = false; return;
      var host = null, hs = document.querySelectorAll(".home-stack .row.small, .reset-line");
      for (var k = 0; k < hs.length && !host; k++) if (hs[k].getClientRects().length > 0) host = hs[k];
      var pill = document.querySelector(".sets-pill");
      if (!host) { if (pill) pill.remove(); placing = false; return; }
      if (!pill) { pill = document.createElement("span"); pill.className = "sets-pill"; pill.setAttribute("role", "status"); pill.addEventListener("click", function () { openSets(); }); }
      var txt = badgeText(); if (pill.textContent !== txt) pill.textContent = txt;
      var ttl = badgeTitle(); if (pill.title !== ttl) pill.title = ttl;
      pill.classList.remove("fixed");
      if (pill.parentNode !== host || host.firstElementChild !== pill) host.insertBefore(pill, host.firstChild);
    } catch (e) {}
    placing = false;
  }
  /* زر «🎮 المجموعة» جنب «الإعدادات» في أول شاشة لكل لعبة: يفتح نافذة المجموعات وتختارون رقمها (نفس نافذة البداية) */
  var SETS_GAMES = { mak: 1, kh: 1, rt: 1, br: 1, hf: 1, wsh: 1 };
  function pickedSet(game) { var pick = get(PICK_KEY, {}); var x = pick && pick[game]; return x && Date.now() - x.at <= 30 * 60 * 1000 ? x.k : -1; }
  function placeSetsBtn() {
    if (!SETS_GAMES[curGame]) return;
    // مكانه في شاشة الإعدادات لكل لعبة (قبل زر «ابدأ»/«تم»)
    var HOSTS = [".setup-foot > .btn.primary, .setup-foot > .btn.go", ".br-go > .btn.go", ".c-top > .btn:not(.good):not(.ghost):not(.mj-setsbtn)", ".c-top > .btn.good", ".modal .row > .btn.go[data-a=close], .modal .row > .btn.go"];
    var anchor = null;
    for (var h = 0; h < HOSTS.length && !anchor; h++) { var el = document.querySelector(HOSTS[h]); if (el && el.getClientRects().length) anchor = el; }
    var btn = document.querySelector("[data-open-sets].mj-setsbtn");
    if (!anchor) return;
    var k = pickedSet(curGame), txt = "🎮 " + (k >= 0 ? "المجموعة " + (k + 1) : "اختر المجموعة");
    if (!btn) { btn = document.createElement("button"); btn.type = "button"; btn.setAttribute("data-open-sets", ""); }
    var cls = "btn" + (/\bbig\b|\bhuge\b/.test(anchor.className) ? " big" : "") + " mj-setsbtn";
    if (btn.className !== cls) btn.className = cls;
    if (btn.textContent !== txt) btn.textContent = txt;
    btn.title = "اختاروا رقم المجموعة اللي تبون تلعبونها";
    if (btn.nextElementSibling !== anchor) anchor.insertAdjacentElement("beforebegin", btn);
  }
  /* (1.72) شريط فوق يمين بكل لعبة: «🎮 ألعاب» (صفحة الألعاب) و«→ رجوع» (الصفحة الأولى للعبة نفسها).
     «رجوع» يحمل أمر اللعبة نفسها من <body data-back="a:home"> (يعني data-a="home")، ويختفي إذا الصفحة الأولى قدامك.
     شاشة فيها data-mjhome بس مو هي الصفحة الأولى (ردهة لمّة والمافيا): عليها data-mjback فيبقى الزر. */
  var hp = false, HOSTS = [".topbar .round-info", ".topbar .info", ".bar-r", ".d-top", ".c-top", ".page-head", ".head > .mj-navat", ".mf-nav"];
  function shown(el) { return !!el && el.getClientRects().length > 0; }
  function atStart() { return [].some.call(document.querySelectorAll("[data-mjhome]:not([data-mjback])"), shown); }
  function makeNav() {
    var nav = document.createElement("span"), pill = document.createElement("a"), label = document.body.getAttribute("data-home-label"), spec = (document.body.getAttribute("data-back") || "").split(":");
    nav.className = "mj-topnav"; nav.__mjx = 1;
    nav.addEventListener("focusin", function (e) { nav.__f = e.target; nav.__t = 0; });
    nav.addEventListener("focusout", function () { nav.__t = Date.now(); });
    pill.className = "home-pill"; pill.href = "index.html"; pill.textContent = "🎮 " + (label || "ألعاب"); pill.title = "يرجّعك لصفحة الألعاب";
    // اللعبة مفتوحة لحالها (مو داخل إطار الرئيسية): نوصل لصفحة الألعاب على طول، مو لشاشة البداية
    pill.addEventListener("click", function () { try { if (window.parent === window) sessionStorage.setItem("majlis_started", "1"); } catch (e) {} });
    nav.appendChild(pill);
    if (spec[1]) { var b = document.createElement("button"); b.type = "button"; b.className = "home-pill mj-back"; b.setAttribute("data-" + spec[0], spec[1]); b.textContent = "→ رجوع"; b.title = "يرجّعك للصفحة الأولى للعبة"; b.hidden = true; nav.appendChild(b); }
    if (window.ResizeObserver) new ResizeObserver(function () { if (nav.offsetWidth) document.documentElement.style.setProperty("--mj-navw", nav.offsetWidth + "px"); }).observe(nav);
    return nav;
  }
  function placeHome() {
    if (hp || document.body.hasAttribute("data-hub") || (!curGame && !document.body.hasAttribute("data-home-label"))) return;
    if (document.body.classList.contains("phone") && !document.querySelector(".mf-nav")) { var x = document.querySelector(".mj-topnav"); if (x) x.remove(); return; } // جوال اللاعب بدونه (جوال مضيف المافيا فيه)
    hp = true;
    try {
      var host = null, nav = document.querySelector(".mj-topnav") || placeHome.nav || (placeHome.nav = makeNav());
      for (var k = 0; k < HOSTS.length && !host; k++) { var h = document.querySelector(HOSTS[k]); if (shown(h)) host = h; }
      nav.classList.toggle("fixed", !host);
      var parent = host || document.body;
      if (nav.parentNode !== parent || (host && host.firstElementChild !== nav)) {
        // اللعبة ترسم نفسها من جديد فينشال الزر ويرجع: لو كان عليه التركيز (ريموت التلفزيون) يبقى عليه
        var f = nav.__f && (!nav.__t || Date.now() - nav.__t < 80) && (nav.contains(document.activeElement) || document.activeElement === document.body) ? nav.__f : null;
        if (host) host.insertBefore(nav, host.firstChild); else parent.appendChild(nav);
        if (f && !f.hidden) f.focus({ preventScroll: true });
      }
      var back = nav.querySelector(".mj-back"), off = atStart(); if (back && back.hidden !== off) back.hidden = off;
    } catch (e) {}
    hp = false;
  }
  document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-open-sets]"); if (b) { e.preventDefault(); openSets(); } });
  var pq = false;
  function queuePlace() { if (!pq) { pq = true; requestAnimationFrame(function () { pq = false; placeBadge(); placeHome(); hideToolLinks(); }); } }

  /* (1.64) أول ٣ مجموعات تنقل لآخر القائمة: المجموعة الرابعة بالبنك تصير الأولى (والأخيرة ٣ تصير ٢٨ ٢٩ ٣٠) */
  var ROT = 3;
  function rot(arr, size) { var c = ROT * size; return arr.length > c ? arr.slice(c).concat(arr.slice(0, c)) : arr; }
  function setList(game) {
    var m = meta[game], size = SIZE[game] || 8, out = [], k, n, u;
    if (m && m.ids) {
      var used = {}; (m.used || []).forEach(function (id) { used[id] = 1; });
      var rids = rot(m.ids, size);
      for (k = 0; k * size < rids.length; k++) {
        var ids = rids.slice(k * size, (k + 1) * size); u = ids.filter(function (id) { return used[id]; }).length;
        out.push({ k: k, n: ids.length, u: u, locked: false });
      }
      return out;
    }
    var d = get(SETS_KEY, {}), e = d && d[game], total = setsInfo(game).total, prog = (e && e.prog) || [];
    var szs = []; for (k = 0; k * size < total; k++) szs.push(Math.min(size, total - k * size));
    if (szs.length > ROT) szs = szs.slice(ROT).concat(szs.slice(0, ROT));
    for (k = 0; k < szs.length; k++) { n = szs[k]; out.push({ k: k, n: n, u: Math.min(n, +prog[k] || 0), locked: false }); }
    return out;
  }
  var RESET_KEYS = { mak: "mak_used_v1", kh: "kh_used_v1", rt: "rt_used_v1", br: "br_used_v1" };
  function resetHistory(game) {
    try {
      if (meta[game] && meta[game].reset) { meta[game].reset(); return; }
      if (RESET_KEYS[game]) localStorage.setItem(RESET_KEYS[game], "[]");
      else { var key = game === "hf" ? "tahaddi-alhuruf-v1" : "wsh_host_v1", o = JSON.parse(localStorage.getItem(key) || "null"); if (o) { if (game === "hf") o.seen = []; else o.used = []; localStorage.setItem(key, JSON.stringify(o)); } }
      var d = get(SETS_KEY, {}); if (d && d[game]) { d[game].prog = []; d[game].unplayed = d[game].total; set(SETS_KEY, d); }
    } catch (e) {}
  }
  // ids of the chosen set (sticky for 30 min) or null = no restriction
  function takeScope(game, allIds) {
    var pick = get(PICK_KEY, {}), size = SIZE[game] || 8;
    if (!pick || !pick[game] || Date.now() - pick[game].at > 30 * 60 * 1000) return null;
    var k = pick[game].k;
    var ids = rot(allIds, size).slice(k * size, (k + 1) * size); return ids.length ? ids : null;
  }
  function scoped(game, items, usedIds) {
    var sc = takeScope(game, items.map(function (x) { return x.id; })); if (!sc) return items;
    var sub = items.filter(function (x) { return sc.indexOf(x.id) >= 0 && (!usedIds || usedIds.indexOf(x.id) < 0); });
    return sub.length ? sub : items;
  }
  function choose(game, k) { var pick = get(PICK_KEY, {}); if (!pick || typeof pick !== "object") pick = {}; pick[game] = { k: k, at: Date.now() }; set(PICK_KEY, pick); }

  /* ---------------- styles ---------------- */
  var css = document.createElement("style");
  css.textContent =
    ".home-pill{min-height:clamp(36px,4.6vh,56px);display:inline-flex;align-items:center;gap:.3em;background:#fbbf24;color:#111827;border:2px solid #111827;border-radius:999px;padding:.1em .9em;font:900 clamp(14px,min(1.2vw,2.2vh),26px)/1.5 Thmanyah Sans,'Segoe UI',Tahoma,sans-serif;white-space:nowrap;text-decoration:none;box-shadow:2px 2px 0 #111827}.home-pill:hover{background:#fde68a}" +
    "button.home-pill{cursor:pointer;margin:0}.home-pill[hidden]{display:none!important}.mj-topnav{display:inline-flex;align-items:stretch;gap:clamp(6px,.6vw,12px);flex:none;direction:rtl}" +
    ".mj-topnav.fixed{position:fixed;top:clamp(8px,1.6vh,18px);right:clamp(8px,1.2vw,18px);z-index:2147482000}" +
    "html.majlis-zoomed body{position:relative}html.majlis-zoomed .mj-topnav.fixed{position:absolute}" + // مع تكبير الصفحة تتمرّر: الشريط يطلع معها بدل ما يغطي اللي تحته
    ".mp .gchips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.mp .gc{min-height:44px;border:2px solid #111827;border-radius:999px;background:#fff;color:#111827;text-decoration:none;font-weight:900;padding:.1em .9em;font-size:clamp(12px,min(1.1vw,2vh),20px)}.mp .gc.on{background:#fbbf24}" +
    ".mp .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(6px,1vw,14px)}" +
    ".mp .st{border:3px solid #111827;border-radius:16px;background:#fff;color:#111827;padding:clamp(6px,1.4vh,16px) 4px;font-family:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;box-shadow:3px 3px 0 #111827}" +
    ".mp .st b{font:400 clamp(20px,min(2.4vw,4.4vh),44px)/1 Thmanyah Serif Display,Thmanyah Sans,sans-serif}.mp .st small{font-weight:700;font-size:clamp(10px,min(.9vw,1.7vh),16px)}" +
    ".mp .st.done{background:#d1fae5}.mp .st.part{background:#fef3c7}.mp .st.lock{background:#f3f4f6;color:#6b7280}" +
    ".mp .pg{display:flex;align-items:center;justify-content:center;gap:10px;font-weight:900;font-size:clamp(12px,min(1.1vw,2vh),20px)}.mp .pg button{min-width:44px;min-height:44px;border:2px solid #111827;border-radius:999px;background:#fbbf24;font:900 1.2em/1 Thmanyah Sans,sans-serif;cursor:pointer;color:#111827}.mp .pg button:disabled{background:#e5e7eb;color:#9ca3af}" +
    ".sets-pill{display:inline-flex;align-items:center;gap:.3em;background:#fff;color:#111827;border:2px solid #111827;border-radius:999px;padding:.1em .8em;font:900 clamp(14px,min(1.1vw,2vh),24px)/1.5 Thmanyah Sans,'Segoe UI',Tahoma,sans-serif;white-space:nowrap;cursor:default;box-shadow:2px 2px 0 #111827}" +
    ".sets-pill.fixed{position:fixed;top:clamp(8px,1.6vh,18px);left:clamp(8px,1.2vw,18px);z-index:2147482000;pointer-events:none}" +
    ".mp-back{position:fixed;inset:0;z-index:2147483200;background:rgba(17,24,39,.72);display:grid;place-items:center;padding:clamp(8px,2vh,24px);direction:rtl;font-family:Thmanyah Sans,'Segoe UI',Tahoma,sans-serif;color:#111827;animation:mpfade .2s}" +
    "@keyframes mpfade{from{opacity:0}}@keyframes mppop{from{transform:scale(.92);opacity:0}}" +
    ".mp{width:min(100%,980px);max-height:100%;background:#fff;border:clamp(3px,.25vw,5px) solid #111827;border-radius:clamp(16px,2vw,28px);box-shadow:clamp(5px,.5vw,10px) clamp(5px,.5vw,10px) 0 #111827;padding:clamp(12px,2.4vh,30px) clamp(14px,2vw,34px);display:flex;flex-direction:column;gap:clamp(8px,1.6vh,18px);text-align:center;animation:mppop .25s cubic-bezier(.2,1.3,.4,1);overflow:hidden}" +
    ".mp h2{margin:0;font:400 clamp(24px,min(3vw,5.4vh),56px)/1.2 Thmanyah Serif Display,Thmanyah Sans,sans-serif}" +
    ".mp p{margin:0;font-weight:700;font-size:clamp(13px,min(1.3vw,2.4vh),24px);line-height:1.5}" +
    ".mp .row{display:flex;flex-wrap:wrap;gap:clamp(8px,1vw,16px);justify-content:center}" +
    ".mp .b{border:3px solid #111827;border-radius:999px;background:#fff;color:#111827;box-shadow:4px 4px 0 #111827;padding:.4em 1.3em;font:900 clamp(15px,min(1.5vw,2.8vh),30px)/1.3 Thmanyah Sans,sans-serif;cursor:pointer}" +
    "@media (hover:none){.mp .b:hover{transform:none;box-shadow:4px 4px 0 #111827}}.mp,.mp *{-webkit-tap-highlight-color:transparent}" +
    ".mp .b:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 #111827}.mp .b:active{transform:translate(3px,3px);box-shadow:1px 1px 0 #111827}" +
    ".mp .b.go{background:#047857;color:#fff}.mp .b.hot{background:#fbbf24}.mp .b:disabled{opacity:.5;box-shadow:none;cursor:default}" +
    ".mp .b.link{border:0;background:none;box-shadow:none;text-decoration:underline;font-size:clamp(12px,min(1.1vw,2vh),20px);padding:.1em .6em;min-height:44px}" +
    ".mp button:focus-visible,.mp a:focus-visible{outline:3px solid #f2b33d;outline-offset:2px;box-shadow:0 0 0 6px #0b2a32}" +
  (document.head || document.documentElement).appendChild(css);

  var overlay = null, state = null, setsReturnFocus = null;
  function closeSets() { if (overlay) { overlay.remove(); overlay = null; } state = null; document.removeEventListener("keydown", onKey, true); if (setsReturnFocus && setsReturnFocus.focus) try { setsReturnFocus.focus({ preventScroll: true }); } catch (e) {} setsReturnFocus = null; }
  function onKey(e) { if (e.key === "Escape" && overlay) { e.stopPropagation(); closeSets(); } }
  function openSets(game) {
    if (overlay) return;
    var g = game || curGame || "mak";
    state = { step: "sets", game: g, page: 0, hub: !curGame };
    overlay = document.createElement("div"); overlay.className = "mp-back";
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeSets(); });
    overlay.addEventListener("click", onClick);
    overlay.addEventListener("submit", function (e) { e.preventDefault(); });
    setsReturnFocus = document.activeElement;
    document.body.appendChild(overlay); document.addEventListener("keydown", onKey, true);
    draw();
    ensureBank(g, function () { if (overlay && state && state.game === g) draw(); });
    var first = overlay.querySelector(".gc.on, .st, .b"); if (first) first.focus({ preventScroll: true });
  }
  function startFromHome() { var b = document.querySelector("[data-act=homestart],[data-ui=homestart],[data-act=quick],[data-ui=quick],#h-start,[data-a=start]"); if (b) b.click(); }
  function draw() {
    if (!overlay) return;
    var s = state, h = "";
    var list = setList(s.game), per = window.innerHeight < 560 ? 8 : 12, pages = Math.max(1, Math.ceil(list.length / per)); s.page = Math.min(s.page || 0, pages - 1);
    var shown = list.slice(s.page * per, s.page * per + per), done = list.filter(function (x) { return x.u >= x.n && x.n; }).length;
    h = "<h2>🎮 المجموعات</h2>" +
      '<div class="gchips">' + Object.keys(FILES).filter(function (g) { return !HUB_HIDDEN[g] && (s.hub || g === s.game); }).map(function (g) { return '<button class="gc' + (g === s.game ? " on" : "") + '" data-g="' + g + '" type="button">' + esc(NAMES[g]) + "</button>"; }).join("") + "</div>" +
      (list.length ? "<p>اختر المجموعة اللي تبي تبدأ منها (" + done + " من " + list.length + " انلعبت) — تفتح اللعبة وتضغط «ابدأ»</p>"
        : "<p>عدد مجموعات «" + esc(NAMES[s.game] || s.game) + "» يُحسب من بنكها الفعلي داخل اللعبة — افتحوها مرة وحدة ويرجع الرقم هنا مضبوطًا.</p>") +
      '<div class="tiles">' + shown.map(function (x) {
        var st = x.u >= x.n ? "✅ لعبتها" : x.u ? "🟡 " + x.u + "/" + x.n : "⚪ جديدة";
        return '<button class="st ' + (x.u >= x.n ? "done" : x.u ? "part" : "") + '" data-k="' + x.k + '"><b>' + (x.k + 1) + "</b><small>" + st + "</small></button>";
      }).join("") + "</div>" +
      (pages > 1 ? '<div class="pg"><button data-a="pg" data-d="1" aria-label="التالي"' + (s.page >= pages - 1 ? " disabled" : "") + '>›</button><span>صفحة ' + (s.page + 1) + " من " + pages + '</span><button data-a="pg" data-d="-1" aria-label="السابق"' + (s.page <= 0 ? " disabled" : "") + ">‹</button></div>" : "") +
      '<div class="row"><button class="b link" data-a="reset">' + (s.arm && Date.now() - s.arm < 4000 ? "اضغط مرة ثانية للتأكيد" : "↺ تصفير السجل") + '</button><button class="b" data-a="close">إغلاق</button></div>';
    overlay.innerHTML = '<div class="mp" role="document" aria-live="polite">' + h + "</div>";
  }
  function onClick(e) {
    var gb = e.target.closest(".gc[data-g]");
    if (gb && state && state.step === "sets") { state.game = gb.getAttribute("data-g"); state.page = 0; state.arm = 0; draw(); var gg = state.game; ensureBank(gg, function () { if (overlay && state && state.game === gg) draw(); }); return; }
    var tk = e.target.closest("[data-k]");
    if (tk && state && state.step === "sets") {
      var k = +tk.getAttribute("data-k"), item = setList(state.game).filter(function (x) { return x.k === k; })[0];
      var gk = state.game; choose(gk, k); closeSets();
      setTimeout(function () { var a = document.querySelector('a.game[data-g="' + gk + '"]'); if (a) a.click(); else startFromHome(); }, 30); return;
    }
    var b = e.target.closest("[data-a]"); if (!b || !state) return;
    var a = b.getAttribute("data-a");
    if (a === "pg") { state.page = Math.max(0, state.page + (+b.getAttribute("data-d"))); draw(); return; }
    if (a === "reset") {
      if (state.arm && Date.now() - state.arm < 4000) { resetHistory(state.game); var m = meta[state.game]; if (m) m.used = []; state.arm = 0; draw(); }
      else { state.arm = Date.now(); draw(); }
      return;
    }
    if (a === "close") closeSets();
  }

  /* ---------------- public API ---------------- */
  window.MAJLIS_PASS = {
    SIZE: SIZE, NAMES: NAMES,
    sets: sets, setsInfo: setsInfo, openSets: openSets, takeScope: takeScope, scoped: scoped, bankTotal: bankTotal,
    onChange: function (f) { listeners.push(f); }
  };
  var TOOL_HREF = /(^|[/])(admin|hurouf-lab|encyclopedia)[.]html([?#]|$)/;
  function advancedOn() { try { return localStorage.getItem("majlis_dev") === "1" || sessionStorage.getItem("majlis_set_ok") === "1"; } catch (e) { return false; } }
  function hideToolLinks() {
    var adv = advancedOn();
    [].forEach.call(document.querySelectorAll("a[href]"), function (a) {
      if (!TOOL_HREF.test(a.getAttribute("href") || "")) return;
      if (adv) { if (a.getAttribute("data-alaab-tool")) { a.hidden = false; a.removeAttribute("aria-hidden"); a.removeAttribute("tabindex"); a.removeAttribute("data-alaab-tool"); } }
      else if (!a.hidden) { a.hidden = true; a.setAttribute("aria-hidden", "true"); a.tabIndex = -1; a.setAttribute("data-alaab-tool", "1"); }
    });
  }
  window.ALAAB_TOOLS = { advancedOn: advancedOn, refresh: hideToolLinks };
  function watchBody() { if (document.body) new MutationObserver(queuePlace).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); } // (1.57) صفحة مقفلة تتحوّل للرئيسية قد ما يكون لها body وقت التنفيذ
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { watchBody(); queuePlace(); });
  else watchBody();
  window.addEventListener("resize", queuePlace);
  window.addEventListener("storage", function (e) { if (e.key === SETS_KEY) { queuePlace(); changed(); } if (e.key === "majlis_dev") hideToolLinks(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hideToolLinks); else hideToolLinks();
})();
