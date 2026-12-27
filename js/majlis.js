/* «ألعاب» — shared helpers loaded by every game page (in <head>, before the game's own code).
 *
 * 1) One continuous full screen for the whole site.
 *    The hub opens each game inside a full-window frame named "majlis-play". Inside that frame the
 *    game's own full-screen button asks the hub to go full screen instead, so switching games or going
 *    back to the hub never drops out of full screen. Links back to index.html close the frame.
 *
 * 2) No scrolling, ever.
 *    Any box that would need scrolling is first shrunk to fit (up to 30% smaller). Long lists that still
 *    don't fit are shown page by page with ‹ › buttons (also mouse wheel, PageUp/PageDown).
 */
(function () {
  "use strict";
  var inShell = false;
  try { inShell = window.name === "majlis-play" && window.parent !== window; } catch (e) {}

  /* ---------------- 1) full screen through the hub ---------------- */
  if (inShell) {
    var fsOn = false, fsWaiters = [];
    var send = function (msg) { try { window.parent.postMessage({ majlis: msg }, "*"); } catch (e) {} };
    window.addEventListener("message", function (e) {
      if (e.source !== window.parent || !e.data || e.data.majlisFs === undefined) return;
      var was = fsOn; fsOn = !!e.data.majlisFs;
      fsWaiters.splice(0).forEach(function (f) { f(); });
      if (was !== fsOn) { try { document.dispatchEvent(new Event("fullscreenchange")); } catch (err) {} }
    });
    var ask = function (msg) { return new Promise(function (res) { fsWaiters.push(res); send(msg); setTimeout(res, 800); }); };
    try {
      Object.defineProperty(Document.prototype, "fullscreenElement", { configurable: true, get: function () { return fsOn ? document.documentElement : null; } });
      Object.defineProperty(Document.prototype, "webkitFullscreenElement", { configurable: true, get: function () { return fsOn ? document.documentElement : null; } });
      Element.prototype.requestFullscreen = function () { return ask("fs-on"); };
      Element.prototype.webkitRequestFullscreen = Element.prototype.requestFullscreen;
      Document.prototype.exitFullscreen = function () { return ask("fs-off"); };
    } catch (e) {}
    send("hello");
    /* بطولة ألعاب: لما تخلص اللعبة وتظهر النتيجة، نرجع تلقائياً لجدول البطولة بعد ثوانٍ */
    (function () {
      var done = false, SKIP = /^majlis|_used|_bank|_settings|_custom|_img/, snap = {};
      // صورة من التخزين لحظة فتح اللعبة: النتيجة نقراها بس من الحفظ اللي تغيّر خلال هذي اللعبة
      // (كل ألعاب البطولة بنفس الأسماء، فحفظ لعبة سابقة كان ينقرا بدل نتيجة اللعبة الحالية)
      try { for (var si = 0; si < localStorage.length; si++) { var sk = localStorage.key(si); if (!SKIP.test(sk)) snap[sk] = localStorage.getItem(sk); } } catch (e) {}
      function over() {
        var pg = location.pathname.split("/").pop();
        var st = function (k) { try { return JSON.parse(localStorage.getItem(k) || "null") || {}; } catch (e) { return {}; } };
        if (pg === "min-akoon.html") return !!document.querySelector(".winner");
        if (pg === "khammen.html" || pg === "rattebha.html") return !!document.querySelector(".final");
        if (pg === "huruf.html") return !!document.querySelector(".champ");
        if (pg === "seenjeem.html") return !!document.querySelector(".win");
        if (pg === "hurouf.html") { var t = document.querySelector(".win .trophy"); return !!(t && t.textContent.indexOf("🏆") >= 0); }
        if (pg === "bara.html") return st("br_game_v1").phase === "over";
        if (pg === "wsh.html") return st("wsh_host_v1").phase === "final";
        if (pg === "suwar.html") return st("sw_host_v1").phase === "final"; // (1.05) صور وألغاز والكلمات المشفّرة ما كان يطلع لهم زر الرجوع
        if (pg === "codenames.html") return st("cn_game_v1").phase === "over";
        if (pg === "jawlat.html") return st("jw_host_v1").phase === "final"; // (1.12) جولات
        /* ألعاب ng-common الجديدة + المزاد: شاشة النهاية فيها ترتيب وزر إعادة،
           ولوحة تعادل معلّقة (tie-share) تعني الحسم لم يُختر بعد فلا نرجع */
        if (/^(wave|aql|hint1|drawchain|souq|nisf|mzad)\.html$/.test(pg))
          return !!(document.querySelector(".ng-stand") && document.querySelector('[data-a="again"]') && !document.querySelector('[data-a="tie-share"]'));
        if (pg === "makrak.html") { var kk = document.querySelector(".mk-kicker"); return !!(kk && kk.textContent.indexOf("انتهت المباراة") >= 0); }
        return false;
      }
      /* (1.10) الشريط ما يغطي أزرار نتيجة اللعبة: يصير شريط بأسفل الشاشة، وصفحة اللعبة كلها تصغر شوي فوقه (scale من فوق)
         عشان كل شي فيها يبان كامل. الشريط والزر الصغير داخل <html> برا <body> فما يصغرون معها */
      var fitCss = null, fitEl = null;
      function fit(el) {
        fitEl = el;
        if (!fitCss) {
          fitCss = document.createElement("style"); fitCss.id = "mj-famend-css";
          fitCss.textContent = "html.mj-famend body{transform:scale(var(--mj-k,1));transform-origin:50% 0;transition:transform .35s ease}@media (prefers-reduced-motion:reduce){html.mj-famend body{transition:none}}";
          (document.head || document.documentElement).appendChild(fitCss);
          window.addEventListener("resize", function () { if (fitEl) fit(fitEl); });
        }
        // (1.19) الشريط يتغيّر طوله (الخط يتحمّل، النص يلتف) ← نعيد الحساب، وإلا يغطي أزرار النتيجة بالشاشات القصيرة
        if (el && !el.__mjRO && window.ResizeObserver) { el.__mjRO = new ResizeObserver(function () { if (fitEl === el && el.isConnected) fit(el); }); el.__mjRO.observe(el); }
        // (1.19) من مقاس التخطيط مو من getBoundingClientRect — الشريط وقت دخلته (translateY) كان يطلع تحت الشاشة فالصفحة ما تصغر كفاية
        var de = document.documentElement, top = innerHeight;
        if (el && el.isConnected) top = innerHeight - (parseFloat(getComputedStyle(el).bottom) || 0) - el.offsetHeight;
        var k = Math.max(.55, Math.min(1, (top - 8) / Math.max(1, innerHeight)));
        de.style.setProperty("--mj-k", k.toFixed(4)); de.classList.add("mj-famend");
      }
      function back() {
        if (done) return; done = true;
        var left = 10, box = document.createElement("div"), ink = "var(--sd-ink, #111827)";
        box.setAttribute("role", "status"); box.className = "mj-famback";
        box.style.cssText = "position:fixed;z-index:2147483001;left:0;right:0;bottom:0;box-sizing:border-box;background:var(--sd-cream,#fffbeb);color:" + ink + ";border-top:3px solid " + ink + ";box-shadow:0 -8px 30px rgba(0,0,0,.22);padding:.45em clamp(12px,3vw,40px) .55em;font:900 clamp(14px,min(1.35vw,2.4vh),24px)/1.3 Thmanyah Sans,sans-serif;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:.25em 1em;direction:rtl;overflow:hidden";
        var ic = document.createElement("span"), head = document.createElement("b"), txt = document.createElement("span"), row = document.createElement("span"), go = document.createElement("button"), stay = document.createElement("button"), bar = document.createElement("i");
        ic.textContent = "🏁"; ic.setAttribute("aria-hidden", "true"); ic.style.cssText = "font-size:1.6em;line-height:1";
        head.textContent = "خلصت اللعبة! 🎉"; head.style.cssText = "font-size:1.1em";
        row.style.cssText = "display:flex;gap:.5em;flex-wrap:wrap";
        go.textContent = "📊 النتيجة الحين"; go.setAttribute("data-mj-famback", ""); stay.textContent = "خلّونا هنا";
        [go, stay].forEach(function (x, j) { x.type = "button"; x.style.cssText = "font:900 .95em Thmanyah Sans,sans-serif;color:" + (j ? ink : "#fff") + ";border:2px solid " + ink + ";border-radius:999px;padding:.2em 1em;background:" + (j ? "transparent" : "var(--sd-green,#047857)") + ";cursor:pointer"; });
        bar.style.cssText = "position:absolute;inset-inline:0;top:0;height:5px;background:var(--sd-gold,#fbbf24);transform-origin:right;transition:transform 1s linear";
        row.appendChild(go); row.appendChild(stay); [ic, head, txt, row, bar].forEach(function (x) { box.appendChild(x); }); document.documentElement.appendChild(box);
        try { box.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,1.2,.4,1)" }); } catch (e) {}
        var tick = function () { txt.textContent = "🏆 بطولة ألعاب: نشوف نتيجة اللعبة وترتيب البطولة بعد " + left + " ث"; bar.style.transform = "scaleX(" + (left / 10) + ")"; };
        tick(); fit(box); // (1.19) بعد ما ينكتب النص — قبل كان يقيس شريط فاضي
        /* v208: تنظيف واحد لكل مخارج الشريط — قبل كانت مستمعات halt (capture)
           تبقى حية وماسكة DOM الشريط إن خرجنا بزر/انتهاء عدّ لا بضغطة خارجية. */
        var halt = function (ev) { if (box.contains(ev.target)) return; stop(); bar.style.display = "none"; txt.textContent = "🏆 بطولة ألعاب: اضغطوا «📊 النتيجة الحين» لما تخلصون"; fit(box); };
        var iv = setInterval(function () { left--; if (left <= 0) { stop(); send("famback"); } else tick(); }, 1000);
        function stop() { clearInterval(iv); document.removeEventListener("pointerdown", halt, true); document.removeEventListener("keydown", halt, true); }
        go.onclick = function () { stop(); send("famback"); };
        document.addEventListener("pointerdown", halt, true); document.addEventListener("keydown", halt, true);
        stay.onclick = function () { stop(); box.remove(); pill(); };
      }
      /* (1.05) «خلّونا هنا» ما يشيل طريق الرجوع: يبقى زر صغير «🏆 رجوع للبطولة» بالزاوية لين يرجعون (1.10: والصفحة تبقى مصغّرة فوقه شوي) */
      function pill() {
        var b = document.createElement("button"), ink = "var(--sd-ink, #111827)";
        b.type = "button"; b.className = "mj-fampill"; b.setAttribute("data-mj-famback", ""); b.textContent = "🏆 رجوع للبطولة";
        b.style.cssText = "position:fixed;z-index:2147483001;left:clamp(10px,2vw,26px);bottom:clamp(6px,1.2vh,14px);font:900 clamp(14px,min(1.3vw,2.4vh),22px)/1.2 Thmanyah Sans,sans-serif;color:#fff;background:var(--sd-green,#047857);border:3px solid " + ink + ";border-radius:999px;padding:.4em 1.1em;box-shadow:0 5px 0 rgba(0,0,0,.25),0 10px 24px rgba(0,0,0,.25);cursor:pointer;direction:rtl";
        b.onclick = function () { send("famback"); };
        document.documentElement.appendChild(b); fit(b);
      }
      /* نقترح الفايز على المجلس من نتيجة اللعبة المحفوظة: أي قائمة فيها أسماء فرق الجولة ونقاطها */
      function winners() {
        var ft = MAJLIS_FAM_TEAMS(), best = null;
        /* نتيجة سجّلتها اللعبة نفسها عبر MAJLIS_HONOR.record (أدق من مسح التخزين،
           وتشمل ألعاباً تمسح حالتها عند النهاية مثل الموجة) */
        if (Array.isArray(window.__majlisFamScores)) {
          var hit = window.__majlisFamScores.filter(function (x) { return x && ft.indexOf(x.n) >= 0; });
          if (hit.length >= 2) return hit;
        }
        function walk(o, d) {
          if (!o || typeof o !== "object" || d > 5 || best) return;
          if (Array.isArray(o)) {
            var hits = o.filter(function (x) { return x && typeof x.name === "string" && typeof x.score === "number" && ft.indexOf(x.name.trim()) >= 0; });
            if (hits.length >= 2) { best = hits; return; }
          }
          Object.keys(o).forEach(function (k) { walk(o[k], d + 1); });
        }
        for (var i = 0; i < localStorage.length && !best; i++) { var k = localStorage.key(i), v; if (SKIP.test(k)) continue; v = localStorage.getItem(k); if (snap[k] === v) continue; try { walk(JSON.parse(v), 0); } catch (e) {} }
        if (!best) return null;
        return best.map(function (x) { return { n: x.name.trim(), s: x.score }; }); // الترتيب الكامل (المجلس يرتّب المراكز منه)
      }
      // نهاية لعبة سابقة محفوظة (بطولة جديدة بنفس الألعاب) ما تنحسب: لازم شي يتغيّر في الحفظ خلال هذي الجلسة
      var moved = false;
      function touched() { if (moved) return true; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (!SKIP.test(k) && localStorage.getItem(k) !== snap[k]) return (moved = true); } } catch (e) {} return false; }
      /* النهاية المكتشفة ترجع للبطولة دائماً: بالنقاط المقترحة إن قُرئت،
         وإلا بترتيب يدوي — لا تبقى البطولة معلّقة لأن لعبة ما حفظت نقاطها */
      var famIv = setInterval(function () { if (done) { clearInterval(famIv); return; } if (window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS() && touched() && over()) { clearInterval(famIv); var w = null; try { w = winners(); } catch (e) {} if (w) send({ famscores: w }); back(); } }, 1000);
    })();
    // links to the hub close the frame instead of loading the hub inside it
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest('a[href="index.html"], a[href="./index.html"]');
      if (!a) return;
      e.preventDefault(); send("home");
    }, true);
    // keyboard shortcut F11-style: let Escape-from-fullscreen be handled by the browser on the hub
  } else {
    /* (1.43) اللعبة مفتوحة لحالها بمتصفح ما يدعم الشاشة الكاملة (الآيفون): زر اللعبة يطلع شرح «إضافة إلى الشاشة الرئيسية» بدل ما يسوي ولا شي */
    var de = document.documentElement, fsOk = !!(de.requestFullscreen || de.webkitRequestFullscreen) && (document.fullscreenEnabled === true || document.webkitFullscreenEnabled === true);
    if (!fsOk) {
      var fsHint = function () {
        if (window.MAJLIS_FSHINT) { window.MAJLIS_FSHINT.show(); return; }
        var sc = document.createElement("script"); sc.src = "js/majlis-iosfs.js"; sc.onload = function () { if (window.MAJLIS_FSHINT) window.MAJLIS_FSHINT.show(); };
        (document.head || de).appendChild(sc);
      };
      try { Element.prototype.requestFullscreen = function () { fsHint(); return Promise.resolve(); }; } catch (e) {}
    }
  }

  /* ---------------- 2) fit or page every box that would scroll ---------------- */
  var MIN_ZOOM = 0.7, minZoom = function () { return innerHeight < 520 ? 0.4 : MIN_ZOOM; }, pagers = [], pageMemo = {}, queued = false;
  // التصغير اللي ركب آخر مرة لكل صندوق: نطبّقه فوراً على الصندوق الجديد بعد كل رسم (قبل ما ينرسم)،
  // عشان الشاشة ما تطلع بحجمها الكامل ثم تتصغّر بعد كل ضغطة (كان يبان «لاق» ونطّة بالتلفزيون)
  var zoomMemo = {}, zoomTails = {}, noFit = {}, sizeKey = function () { return innerWidth + "x" + innerHeight; };
  function ownTok(n) { return n.id || (typeof n.className === "string" ? n.className : "") || n.tagName; }
  function remember(el) { var k = sig(el), z = parseFloat(el.style.zoom) || 1; if (z < 1) { zoomMemo[k] = el.style.zoom; zoomTails[ownTok(el)] = 1; } else delete zoomMemo[k]; }
  function applyMemo(el) { if (el.nodeType !== 1 || el.style.zoom || !zoomTails[ownTok(el)]) return; var z = zoomMemo[sig(el)]; if (z) el.style.zoom = z; }
  function noZoom(st) { return String(st || "").replace(/(^|;)\s*zoom\s*:[^;]*;?/gi, "$1").replace(/\s+/g, ""); }
  var growNo = {}, growTimer = 0; // آخر تجربة تكبير فشلت لكل صندوق: بصمة الصندوق وقتها
  function idxOf(el) { var i = 0; while ((el = el.previousElementSibling)) i++; return i; } // عمودين بنفس الكلاس: كل واحد بذاكرته
  function growFp(el) { return el.style.zoom + "|" + el.clientWidth + "x" + el.clientHeight + "|" + el.getElementsByTagName("*").length; }
  var canZoom = (function () { try { return CSS.supports("zoom", "0.9"); } catch (e) { return false; } })();

  function sig(el) {
    var s = "", n = el;
    for (var i = 0; n && n !== document.body && i < 4; i++, n = n.parentElement) s = (n.id || (typeof n.className === "string" ? n.className : "") || n.tagName) + ">" + s;
    return s;
  }
  function scrollable(el) {
    if (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.hasAttribute("data-free-scroll")) return false;
    // شاشات الإعداد: تمرير عادي بدل التصغير، عشان أزرار الاختيار ما تصير أصغر من إصبع على الجوال
    // (لوحات التبويبات mj-pane مستثناة: صغيرة أصلاً، ولو زادت شوي تتصغّر بدل ما تنزل)
    if (el.matches && el.matches(".setup-col:not(.mj-pane), .setup-body, .setup") && innerHeight < 700) return false;
    // ألعاب ng (2.10/10d): .ng-wrap منفذ تمرير حر محجوز فوق CTA/الصوت الثابتين — تمرير عادي بكل المقاسات، لا تصغير يصغّر أهداف اللمس
    if (el.classList && el.classList.contains("ng-wrap")) return false;
    var cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    if (!/(auto|scroll)/.test(cs.overflowY) && !el.hasAttribute("data-majlis-paged")) return false;
    return el.clientHeight > 40 && el.clientWidth > 40;
  }
  function overflowing(el) { return el.scrollHeight > el.clientHeight + 3; }

  // a "list" = many rows of the same kind (bank items, words, players...). Only lists are split into pages.
  function isList(el) {
    var counts = {}, best = 0, all = el.querySelectorAll("*");
    for (var i = 0; i < all.length && i < 3000; i++) {
      var n = all[i], par = n.parentElement; if (!par) continue;
      var k = (par === el ? "" : "p") + n.tagName;
      k += "@" + (par.dataset && par.dataset.mjid ? par.dataset.mjid : (par.dataset.mjid = Math.random().toString(36).slice(2, 8)));
      counts[k] = (counts[k] || 0) + 1; if (counts[k] > best) best = counts[k];
    }
    return best >= 8;
  }
  function hasForm(el) { return !!el.querySelector("input:not([type]), input[type=text], input[type=search], input[type=number], textarea"); }
  function inPopup(el) { return !!(el.closest('.modal, [role="dialog"], .modal-back, dialog') || el.querySelector('.modal, [role="dialog"]')); }
  function fitZoom(el) {
    if (!canZoom || el.hasAttribute("data-majlis-paged")) return false;
    // only shrink text-like boxes; long lists go to pages
    if (el.__mjList && el.querySelectorAll("*").length > 400) return false; // long lists go straight to pages
    var cur = parseFloat(el.style.zoom) || 1, key = sig(el), gk = key + "#" + idxOf(el);
    if (!overflowing(el)) {
      // grow back if there is room (after a resize)
      // (لين ما يرجع لحجمه أو يقرب يفيض — مو خطوة وحدة بس)
      // كل تجربة تكبير = إعادة حساب الصفحة كاملة مرتين. لو جرّبنا وفشلنا بنفس المقاس ونفس عدد العناصر ما نعيدها
      // مع كل ضغطة (كانت تقريباً ثلث لاق شاشة الإعدادات بالتلفزيون) — نعيدها احتياطاً بعد ٤ ثواني بدون ضغطات
      if (cur < 1 && growNo[gk] === growFp(el)) {
        clearTimeout(growTimer); growTimer = setTimeout(function () { growTimer = 0; growNo = {}; queue(); }, 4000);
      } else {
        for (var g = cur; g < 1;) { var f0 = growFp(el), nz = Math.min(1, +(g + 0.05).toFixed(2)); el.style.zoom = nz < 1 ? nz : ""; if (overflowing(el)) { el.style.zoom = g; growNo[gk] = f0; break; } g = nz; }
        if (g >= 1) delete growNo[gk];
      }
      remember(el); return true;
    }
    if (noFit[key] === sizeKey()) return false; // جربناه بهالمقاس وما ركب: لا نعيد المحاولة كل مرة
    var min = el.classList.contains("mj-pane") ? 0.75 : el.__mjList ? minZoom() : 0.5; // لوحة إعدادات: ما تصغر لدرجة ما تنقرا
    for (var z = cur - 0.05; z >= min - 0.001; z -= 0.05) { el.style.zoom = z.toFixed(2); if (!overflowing(el)) { remember(el); return true; } }
    el.style.zoom = ""; delete zoomMemo[key]; noFit[key] = sizeKey();
    return false;
  }

  function pageStarts(el, avail) {
    // page boundaries snap to the top of the row that would be cut
    var base = el.getBoundingClientRect().top - el.scrollTop, rows = [], all = el.querySelectorAll("*");
    for (var i = 0; i < all.length && i < 4000; i++) {
      var r = all[i].getBoundingClientRect(); if (!r.height || r.height > avail * 0.6) continue;
      rows.push([r.top - base, r.bottom - base]);
    }
    var starts = [0], total = el.scrollHeight, s = 0, guard = 0;
    while (s + avail < total - 2 && guard++ < 500) {
      var line = s + avail, cut = line;
      for (var k = 0; k < rows.length; k++) if (rows[k][0] > s + 1 && rows[k][0] < cut && rows[k][1] > line + 1) cut = rows[k][0];
      if (cut <= s + 10) cut = line;
      starts.push(cut); s = cut;
    }
    return starts;
  }

  function makePager(el) {
    var bar = document.createElement("div");
    bar.className = "majlis-pager"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "صفحات");
    bar.innerHTML = '<button type="button" data-p="-1" aria-label="الصفحة السابقة">›</button><span></span><button type="button" data-p="1" aria-label="الصفحة التالية">‹</button>';
    document.body.appendChild(bar);
    var pg = { el: el, bar: bar, starts: [0], i: 0, key: sig(el) };
    bar.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) go(pg, pg.i + +b.dataset.p); });
    el.addEventListener("wheel", function (e) {
      if (!el.hasAttribute("data-majlis-paged")) return;
      e.preventDefault(); var now = Date.now(); if (now - (pg.last || 0) < 350) return; pg.last = now; go(pg, pg.i + (e.deltaY > 0 ? 1 : -1));
    }, { passive: false });
    var ty = null;
    el.addEventListener("touchstart", function (e) { ty = e.touches[0].clientY; }, { passive: true });
    el.addEventListener("touchmove", function (e) { if (el.hasAttribute("data-majlis-paged")) e.preventDefault(); }, { passive: false });
    el.addEventListener("touchend", function (e) {
      if (ty === null || !el.hasAttribute("data-majlis-paged")) return;
      var dy = ty - e.changedTouches[0].clientY; ty = null; if (Math.abs(dy) > 40) go(pg, pg.i + (dy > 0 ? 1 : -1));
    });
    pagers.push(pg); return pg;
  }
  function go(pg, i) {
    i = Math.max(0, Math.min(pg.starts.length - 1, i)); pg.i = i; pageMemo[pg.key] = i;
    pg.el.scrollTop = pg.starts[i];
    var next = pg.starts[i + 1], avail = pg.el.clientHeight - pg.reserve;
    var shown = next !== undefined ? next - pg.starts[i] : avail;
    pg.el.style.clipPath = "inset(0 0 " + Math.max(0, pg.el.clientHeight - shown) + "px 0)";
    var span = pg.bar.querySelector("span"); span.textContent = "صفحة " + (i + 1) + " من " + pg.starts.length;
    pg.bar.children[0].disabled = i === 0; pg.bar.children[2].disabled = i === pg.starts.length - 1;
  }
  function place(pg) {
    var r = pg.el.getBoundingClientRect(), b = pg.bar;
    b.style.top = Math.round(r.bottom - b.offsetHeight - 6) + "px";
    b.style.left = Math.round(r.left + r.width / 2 - b.offsetWidth / 2) + "px";
  }
  // a list under a popup must not show its page buttons on top of the popup
  function covered(pg) {
    var r = pg.el.getBoundingClientRect(), was = pg.bar.style.visibility;
    pg.bar.style.visibility = "hidden";
    var pts = [[r.left + r.width / 2, r.top + Math.min(r.height / 2, 60)], [r.left + r.width / 2, r.bottom - 30]], hit = 0;
    for (var i = 0; i < pts.length; i++) {
      var x = Math.max(0, Math.min(innerWidth - 1, pts[i][0])), y = Math.max(0, Math.min(innerHeight - 1, pts[i][1]));
      var top = document.elementFromPoint(x, y);
      if (top && !pg.el.contains(top) && !top.contains(pg.el)) hit++;
    }
    pg.bar.style.visibility = was;
    return hit === pts.length;
  }
  function setupPaging(el) {
    var pg = null;
    for (var i = 0; i < pagers.length; i++) if (pagers[i].el === el) pg = pagers[i];
    if (!pg) pg = makePager(el);
    el.setAttribute("data-majlis-paged", "");
    pg.bar.hidden = false;
    pg.reserve = pg.bar.offsetHeight + 12;
    var keepTop = pg.starts[pg.i] || 0;
    pg.starts = pageStarts(el, el.clientHeight - pg.reserve);
    var idx = pageMemo[pg.key] || 0;
    if (keepTop) for (var k = 0; k < pg.starts.length; k++) if (pg.starts[k] <= keepTop) idx = k;
    go(pg, Math.min(idx, pg.starts.length - 1)); place(pg);
  }
  function dropPager(pg) {
    pg.el.removeAttribute("data-majlis-paged"); pg.el.style.clipPath = ""; pg.bar.remove();
  }

  var busy = false;
  function run() {
    queued = false; if (busy) return; busy = true;
    try {
      pagers = pagers.filter(function (pg) { if (!pg.el.isConnected) { pg.bar.remove(); return false; } return true; });
      var els = document.querySelectorAll("body *");
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        // أغلب العناصر ما تفيض وما هي مصغّرة: نتخطاها قبل getComputedStyle (الغالي) — قراءة الأحجام هنا ما تعيد حساب شي
        if (!el.hasAttribute("data-majlis-paged") && !el.style.zoom && !overflowing(el)) continue;
        if (el.closest(".majlis-pager")) continue;
        // (1.21) خريطة/لوحة لمس (data-mj-nozoom): CSS zoom يخرب إحداثيات اللمس بسفاري الآيفون (الدبوس ينحط يسار الإصبع) — لا نصغّرها ولا اللي فوقها
        if (el.hasAttribute("data-mj-nozoom") || el.querySelector("[data-mj-nozoom]")) { if (el.style.zoom) el.style.zoom = ""; continue; }
        if (!scrollable(el)) {
          // صندوق مصغّر ما عاد يتمرّر (مثلاً لفّ الجهاز لمقاس جوال): يرجع لحجمه — الشاشات اللي تتحدّث بالأجزاء ما تنبني من جديد فما يروح لحاله
          if (el.style.zoom && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden") { el.style.zoom = ""; delete zoomMemo[sig(el)]; }
          continue;
        }
        if (el.hasAttribute("data-majlis-paged")) {
          el.style.clipPath = ""; var save = el.scrollTop; el.scrollTop = 0;
          var stillLong = overflowing(el); el.scrollTop = save;
          if (stillLong) { setupPaging(el); continue; }
          for (var k = 0; k < pagers.length; k++) if (pagers[k].el === el) { dropPager(pagers[k]); pagers.splice(k, 1); break; }
          continue;
        }
        if (!overflowing(el) && !(parseFloat(el.style.zoom) < 1)) continue;
        // inside a popup, only a plain list (no buttons in it) may be split into pages
        el.__mjList = !el.classList.contains("mj-pane") && isList(el) && !hasForm(el) && !(inPopup(el) && el.querySelector("button, a[href]")); // لوحة إعدادات ما تنقسم صفحات
        if (fitZoom(el)) continue;
        if (!el.__mjList) continue; // popups, forms and text never get split into pages
        setupPaging(el);
      }
      pagers.forEach(function (pg) {
        if (getComputedStyle(pg.el).display === "none" || !pg.el.getClientRects().length || covered(pg)) { pg.bar.hidden = true; return; }
        if (pg.el.hasAttribute("data-majlis-paged")) { pg.bar.hidden = false; place(pg); }
      });
    } catch (e) {}
    busy = false;
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(function () { setTimeout(run, 30); }); } }

  var css = document.createElement("style");
  css.textContent =
    ".majlis-pager{position:fixed;z-index:2147483000;display:flex;align-items:center;gap:6px;direction:rtl;background:#fff;color:#111827;border:3px solid #111827;border-radius:999px;box-shadow:4px 4px 0 #111827;padding:3px 6px;font:700 16px/1 Thmanyah Sans,'Segoe UI',Tahoma,sans-serif}" +
    ".majlis-pager[hidden]{display:none}" +
    ".majlis-pager button{width:40px;height:34px;border:2px solid #111827;border-radius:999px;background:#fbbf24;color:#111827;font:900 22px/1 Thmanyah Sans,sans-serif;cursor:pointer;padding:0 0 3px}" +
    ".majlis-pager button:disabled{background:#e5e7eb;color:#9ca3af;cursor:default}" +
    ".majlis-pager span{min-width:96px;white-space:nowrap;text-align:center}" +
    "[data-majlis-paged]{overflow:hidden!important;scroll-behavior:auto!important}" +
    // تبويبات الإعدادات (MAJLIS_TABS تحت): الأزرار بشكل «chip» حق كل لعبة، واللوحة المخفية ما تاخذ مكان
    ".mj-tabs{display:flex;gap:.5em;flex:none;min-width:0;margin:0;padding:0}" +
    ".mj-tabs>.mj-tab{flex:1 1 0;min-width:0;margin:0!important;display:block;padding:.45em .5em;line-height:1.3;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:900}" +
    ".mj-tab>i{font-style:normal}" +
    "@media (max-width:520px){.mj-tab>i,.mj-tab .mj-long{display:none}.mj-tabs{gap:.3em}.mj-tabs>.mj-tab{padding-inline:.2em;font-size:.92em}}" + // الجوال الضيق: بدون الرمز والكلمة الطويلة
    ".mj-off{display:none!important}" +
    ".mj-pane{min-height:0;min-width:0;overflow-y:auto;overflow-x:hidden}" +
    // الجوال: أسفل الإعدادات سطر ملخّص واحد والأزرار جنب بعض (كانت فوق بعض وتاكل ربع الشاشة)
    "@media (max-width:600px){html .setup-foot{flex-wrap:wrap;gap:6px}html .setup-foot>.summary{flex:1 1 100%;order:-1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:.8em;max-width:100%}html .setup-foot>.btn{flex:1 1 0;min-width:0;width:auto;padding-inline:.5em;white-space:nowrap}html .setup-foot>.btn.huge,html .setup-foot>.btn.big{font-size:clamp(17px,5vw,22px);min-height:48px;padding-block:.15em}}";
  (document.head || document.documentElement).appendChild(css);

  function start() {
    run();
    new MutationObserver(function (list) {
      var i, m, t, hit = false;
      for (i = 0; i < list.length; i++) { // الصناديق الجديدة تاخذ تصغيرها المحفوظ قبل أول رسم
        m = list[i]; if (m.type !== "childList" || !m.addedNodes.length) continue;
        for (var a = 0; a < m.addedNodes.length; a++) { var nd = m.addedNodes[a]; if (nd.nodeType !== 1) continue; applyMemo(nd); var ds = nd.getElementsByTagName("*"); for (var d = 0; d < ds.length && d < 4000; d++) applyMemo(ds[d]); }
      }
      for (i = 0; i < list.length && !hit; i++) {
        m = list[i]; t = m.target;
        if (t.nodeType !== 1) t = t.parentElement;
        if (!t || (t.closest && t.closest(".majlis-pager"))) continue;
        // تغييراتنا نحن (التصغير/الصفحات) ما تعيد الفحص — كانت تدخل في حلقة لا تنتهي لما صندوق ما يركب حتى بأصغر حجم
        if (m.type === "attributes" && m.attributeName === "style" && (t.hasAttribute("data-majlis-paged") || t.style.zoom || noZoom(m.oldValue) === noZoom(t.getAttribute("style")))) continue;
        hit = true;
      }
      if (hit) queue();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["class", "hidden", "style", "open", "aria-selected"], characterData: true });
    window.addEventListener("resize", function () { noFit = {}; zoomMemo = {}; zoomTails = {}; growNo = {}; queue(); }); // مقاس جديد = نحسب التصغير من جديد
    document.addEventListener("keydown", function (e) {
      if (e.key !== "PageDown" && e.key !== "PageUp") return;
      var vis = pagers.filter(function (pg) { return !pg.bar.hidden; }); if (!vis.length) return;
      e.preventDefault(); var pg = vis[vis.length - 1]; go(pg, pg.i + (e.key === "PageDown" ? 1 : -1));
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.MAJLIS = { refit: queue, inShell: inShell };
  /* تحديث الشاشة بالأجزاء اللي تغيّرت بس بدل innerHTML كامل: نفس الأزرار تبقى (التحديد ما يضيع)، والمتصفح يعيد حساب
     الجزء المتغيّر بس (شاشة إعدادات التلفزيون كانت تنبني كاملة مع كل ضغطة = لاق). يحافظ على تصغير التركيب (zoom) */
  // رسم شاشة: نفس الشاشة (key) مرسومة من قبل = تحديث جزئي، غير كذا innerHTML كامل. key فاضي = دايماً كامل
  window.MAJLIS_PAINT = function (root, html, key) { if (key && root.__mjKey === key) window.MAJLIS_MORPH(root, html); else root.innerHTML = html; root.__mjKey = key || null; };
  window.MAJLIS_MORPH = function (root, html) {
    var t = document.createElement(root.tagName); t.innerHTML = html; kids(root, t);
    function own(n) { while (n && n.__mjx) n = n.nextSibling; return n; } // (1.72) عناصر من برا اللعبة (شريط «ألعاب / رجوع») تبقى مكانها
    function kids(a, b) {
      var ac = own(a.firstChild), bc = b.firstChild, nb, na;
      while (bc) {
        nb = bc.nextSibling;
        if (!ac) a.appendChild(bc);
        else if (ac.nodeType === bc.nodeType && (ac.nodeType !== 1 || ac.tagName === bc.tagName)) {
          if (ac.nodeType === 1) { attrs(ac, bc); kids(ac, bc); } else if (ac.nodeValue !== bc.nodeValue) ac.nodeValue = bc.nodeValue;
          ac = own(ac.nextSibling);
        } else { na = own(ac.nextSibling); a.replaceChild(bc, ac); ac = na; }
        bc = nb;
      }
      while (ac) { na = own(ac.nextSibling); a.removeChild(ac); ac = na; }
    }
    function attrs(a, b) {
      var i, n, v, z;
      for (i = 0; i < b.attributes.length; i++) {
        n = b.attributes[i].name; v = b.attributes[i].value;
        if (n === "style") { if (noZoom(a.getAttribute("style")) !== noZoom(v)) { z = a.style.zoom; a.setAttribute("style", z ? v + (/;\s*$/.test(v) || !v.trim() ? "" : ";") + " zoom: " + z : v); } } // كتابة وحدة (التصغير يبقى)
        else if (a.getAttribute(n) !== v) a.setAttribute(n, v);
      }
      for (i = a.attributes.length - 1; i >= 0; i--) {
        n = a.attributes[i].name; if (b.hasAttribute(n) || /^data-(mj|majlis)/.test(n)) continue;
        if (n === "style" && a.style.zoom) { if (noZoom(a.getAttribute("style"))) { z = a.style.zoom; a.setAttribute("style", "zoom: " + z); } } // فيه تصغير بس: نخليه
        else a.removeAttribute(n);
      }
      if (a.tagName === "OPTION") a.selected = b.hasAttribute("selected");
      if (a.tagName === "TEXTAREA" && a !== document.activeElement && a.value !== b.value) a.value = b.value;
      if (a.tagName === "INPUT" && a !== document.activeElement) {
        if (a.type === "checkbox" || a.type === "radio") a.checked = b.hasAttribute("checked"); // value هنا = خاصية الـHTML نفسها (اتزامنت فوق)
        else if (a.value !== (b.getAttribute("value") || "")) a.value = b.getAttribute("value") || "";
      }
    }
  };
  /* بطولة ألعاب: لو اللعبة مفتوحة ضمن البطولة، ترجع أسماء الفرق عشان اللعبة تعبّيها تلقائياً بدل ما يكتبونها من جديد */
  /* إعدادات اللعب الموحّدة من شاشة البداية: الفرق والصعوبة وطول اللعبة ووقت الجواب */
  window.MAJLIS_PREFS = function () {
    try {
      var p = JSON.parse(localStorage.getItem("majlis_prefs") || "null"); if (!p || typeof p !== "object") return null;
      var teams = Array.isArray(p.teams) ? p.teams.map(function (t) { return String(t || "").trim().slice(0, 20); }).filter(Boolean) : [];
      var ft = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS(); if (ft) teams = ft;
      return { teams: teams.length >= 2 ? teams : null, level: ["easy", "mix", "hard"].indexOf(p.level) >= 0 ? p.level : "mix", length: ["short", "normal", "long"].indexOf(p.length) >= 0 ? p.length : "normal", time: ["fast", "normal", "slow"].indexOf(p.time) >= 0 ? p.time : "normal" };
    } catch (e) { return null; }
  };
  /* «مين بيلعب؟» من «ألعاب»: {kind: "teams"|"players", names:[...]} — تنعكس على كل الألعاب. بطولة ألعاب تتقدّم عليها */
  window.MAJLIS_WHO = function () {
    var ft = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS(); if (ft) { var fk = "teams"; try { fk = JSON.parse(localStorage.getItem("majlis_fam") || "{}").kind === "players" ? "players" : "teams"; } catch (e) {} return { kind: fk, names: ft, fam: true }; }
    try {
      var w = JSON.parse(localStorage.getItem("majlis_who") || "null"); if (!w || !Array.isArray(w.names)) return null;
      var n = w.names.map(function (x) { return String(x || "").trim().slice(0, 18); }).filter(Boolean);
      return n.length >= 2 ? { kind: w.kind === "players" ? "players" : "teams", names: n.slice(0, 10) } : null;
    } catch (e) { return null; }
  };
  /* سطر بدل حقول الأسماء داخل اللعبة: الأسماء جاية من «ألعاب» + زر تغيير يرجع للمجلس */
  window.MAJLIS_WHO_NOTE = function (names) {
    var W = MAJLIS_WHO(); if (!W) return "";
    var e = function (x) { return String(x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    return '<div class="who-note" style="display:flex;flex-wrap:wrap;gap:.4em;align-items:center;font-weight:900;background:#fff;color:#111827;border:3px solid #111827;border-radius:14px;padding:.35em .7em">' +
      "<span>" + (W.kind === "teams" ? "👥 الفرق" : "🙋 اللاعبين") + " من «ألعاب»:</span><b>" + (names || W.names).map(e).join("، ") + "</b>" +
      (W.fam ? "<small>(بطولة ألعاب)</small>" : '<a href="index.html#who" target="_top" onclick="try{if(window.parent!==window){parent.postMessage({majlis:\'who\'},\'*\');return false}}catch(x){}" style="margin-inline-start:auto;color:#1d4ed8">✏️ تغيير</a>') + "</div>";
  };
  window.MAJLIS_FAM_TEAMS = function () {
    try {
      var f = JSON.parse(localStorage.getItem("majlis_fam") || "null");
      if (!f || !f.waiting || !Array.isArray(f.teams) || f.idx >= (f.games || []).length) return null;
      var n = f.teams.map(function (t) { return String(t && t.name || "").trim().slice(0, 20); });
      if (f.idx >= (+f.nReg || f.games.length) && Array.isArray(f.tb)) n = f.tb.map(function (i) { return n[i]; }); // لعبة فاصلة: المتعادلين بس
      n = n.filter(Boolean);
      return n.length >= 2 ? n : null;
    } catch (e) { return null; }
  };

  /* ---------------- 3) التركيز يبقى مكانه بعد إعادة رسم الشاشة (كيبورد / ريموت التلفزيون) ---------------- */
  (function () {
    var last = null, kb = false;
    function cssEsc(v) { try { return CSS.escape(v); } catch (e) { return String(v).replace(/["\\]/g, "\\$&"); } }
    function selOf(el) {
      if (!el || el === document.body || el === document.documentElement) return null;
      if (el.id) return "#" + cssEsc(el.id);
      var sel = el.tagName.toLowerCase(), has = false, a = el.attributes;
      for (var i = 0; i < a.length; i++) if (a[i].name.indexOf("data-") === 0 && a[i].name !== "data-mjid") { sel += "[" + a[i].name + '="' + String(a[i].value).replace(/["\\]/g, "\\$&") + '"]'; has = true; }
      return has ? sel : null;
    }
    function lost() { var ae = document.activeElement; return !ae || ae === document.body || ae === document.documentElement; }
    // نرجّع التركيز لآخر زر كان عليه (لو الشاشة انرسمت من جديد وضاع). يرجّع true لو رجع
    function restore() {
      if (!kb || !last || !lost() || (document.hasFocus && !document.hasFocus())) return false; // التركيز برا الصفحة (نافذة/إطار ثاني): لا نسحبه
      var el = null; try { el = document.querySelector(last); } catch (e) {}
      if (!el || el.disabled) return false;
      // نافذة مفتوحة والزر وراها: لا نرجّع التركيز له (OK كان يشغّله من ورا النافذة) — أول سهم يدخل النافذة
      var m = [].slice.call(document.querySelectorAll('dialog[open], [aria-modal="true"], [role="dialog"]')).filter(function (x) { return x.getClientRects().length && !x.closest("[hidden]"); }).pop();
      if (m && !m.contains(el)) return false;
      try { el.focus({ preventScroll: true }); } catch (e) {}
      return document.activeElement === el;
    }
    // نتذكّر آخر شي وقف عليه التركيز بالريموت/الكيبورد (مو بس اللي انضغط عليه OK)
    document.addEventListener("focusin", function (e) { if (kb) last = selOf(e.target); }, true);
    document.addEventListener("keydown", function (e) {
      kb = true;
      if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") { var s = selOf(document.activeElement); if (s) last = s; } // ضغطة والتركيز ضايع: لا ننسى مكانه
    }, true);
    document.addEventListener("pointerdown", function () { kb = false; last = null; }, true);
    window.MAJLIS_REFOCUS = restore;
    // فوراً بعد إعادة الرسم (قبل أي ضغطة ثانية) — كان بعد ٣٠ms، ولو ضغط OK مرتين أو OK ثم سهم بسرعة يضيع التحديد
    // والسهم يروح لأول زر بالشاشة («→ رجوع») فالضغطة اللي بعدها تطلّعه من الإعدادات
    function arm() { new MutationObserver(function () { if (kb && last && lost()) restore(); }).observe(document.body, { childList: true, subtree: true }); }
    if (document.body) arm(); else document.addEventListener("DOMContentLoaded", arm);
  })();

  /* ---------------- 4) تبويبات الإعدادات (نسخة 0.89) ----------------
     كل لعبة: أزرار فوق (الفرق / الجولات / الأسئلة …) مثل «من أنا؟»، ولوحة وحدة ظاهرة تركب بالشاشة بدون نزول.
     اللعبة ترسم الشريط بـ bar() أول، ثم كل لوحة بـ pane(). التبديل يغيّر الكلاسات بس (بدون إعادة رسم اللعبة)
     فيصير فوري حتى بالتلفزيون، والسهم على الزر يفتح تبويبه على طول (الريموت ما يحتاج OK). */
  (function () {
    var cur = {}, lists = {};
    function sync(key) {
      var c = key + ":" + cur[key];
      [].forEach.call(document.querySelectorAll('[data-mjtabs="' + key + '"] [data-mjtab]'), function (b) { var on = String(b.getAttribute("data-mjtab") === c); b.setAttribute("aria-selected", on); b.setAttribute("aria-pressed", on); });
      [].forEach.call(document.querySelectorAll('[data-mjpane^="' + key + ':"]'), function (p) { p.classList.toggle("mj-off", p.getAttribute("data-mjpane") !== c); });
      try { document.dispatchEvent(new CustomEvent("mjtab", { detail: { key: key, id: cur[key] } })); } catch (e) {}
    }
    var T = window.MAJLIS_TABS = {
      // list = [[id, "عنوان"], ...] — العنوان ممكن يبدأ بـ <i>رمز</i> (يختفي بالجوال الضيق). cls = كلاس أزرار اللعبة
      bar: function (key, list, cls) {
        lists[key] = list.map(function (t) { return t[0]; });
        if (lists[key].indexOf(cur[key]) < 0) cur[key] = lists[key][0];
        return '<div class="mj-tabs" role="tablist" data-mjtabs="' + key + '">' + list.map(function (t) {
          var on = String(t[0] === cur[key]);
          return '<button type="button" class="' + (cls || "chip") + ' mj-tab" role="tab" data-mjtab="' + key + ":" + t[0] + '" aria-selected="' + on + '" aria-pressed="' + on + '">' + t[1] + "</button>";
        }).join("") + "</div>";
      },
      // خصائص اللوحة: '<div ' + MAJLIS_TABS.pane("mak", "teams", "panel") + '>'
      pane: function (key, id, cls) {
        var c = cur[key] != null ? cur[key] : lists[key] && lists[key][0];
        return 'class="mj-pane mjp-' + id + (cls ? " " + cls : "") + (c != null && c !== id ? " mj-off" : "") + '" data-mjpane="' + key + ":" + id + '" role="tabpanel"';
      },
      get: function (key) { return cur[key]; },
      set: function (key, id) { if (cur[key] === id) return; cur[key] = id; sync(key); }
    };
    function hit(e) { var b = e.target && e.target.closest && e.target.closest("[data-mjtab]"); if (!b) return null; var v = b.getAttribute("data-mjtab"), i = v.indexOf(":"); return [v.slice(0, i), v.slice(i + 1)]; }
    // بالماوس/اللمس: التبديل مع «click» بس. لو تبدّل مع التركيز (لحظة الضغط) كانت النافذة تصغر قبل ما ينرفع الإصبع
    // فالضغطة تنحسب على الخلفية وتقفل نافذة «وش السالفة». بالريموت/الكيبورد: السهم على الزر يفتحه على طول
    var ptr = 0;
    document.addEventListener("pointerdown", function () { ptr = Date.now(); }, true);
    document.addEventListener("click", function (e) { ptr = 0; var h = hit(e); if (h) T.set(h[0], h[1]); }, true);
    document.addEventListener("focusin", function (e) { var h = hit(e); if (h && Date.now() - ptr > 1000) T.set(h[0], h[1]); });
  })();
})();

/* ---------------- لوحة الشرف المشتركة + جوائز نهاية اللعبة ----------------
 * كل لعبة تنادي MAJLIS_HONOR.record({game, uid, team, standings:[{name,score}], awards:[...]}) أول ما تطلع النتيجة،
 * team: النتيجة لفرق ولا للاعبين (شيخ الجلسة ينقسم فرق/لاعبين). لو ما انرسل: حسب اللعبة (TEAM_GAMES)
 * والمجلس يسجّل الفايز والمراكز فوراً (لكل لاعب: لعبة، مركز، نقاط). awardsHTML تعرض جوائز مثل «الأسرع» و«الأدق». */
(function () {
  "use strict";
  var KEY = "majlis_honor";
  var TEAM_GAMES = { cn: 1, hu: 1, sj: 1, sw: 1, mak: 1, rt: 1, jw: 1 }; // فرق (من أنا؟ ورتّبها يرسلون team لأن فيهم وضع لاعبين)؛ برا السالفة ووش الصح وفك الحروف وخمّن بدون team = لاعبين
  function isTeam(o) { return o.team != null ? !!o.team : !!TEAM_GAMES[o.game]; }
  /* (1.10) داخل بطولة ألعاب: البطولة هي اللي تحدد فرق ولا لاعبين (خمّن مثلاً تاخذ الفرق كأنهم لاعبين فكانت تنحفظ «لاعبين») */
  function famTeam(rows) {
    try {
      var ft = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS(); if (!ft) return null;
      if (!rows.every(function (x) { return ft.indexOf(x.n) >= 0; })) return null;
      return JSON.parse(localStorage.getItem("majlis_fam") || "{}").kind !== "players";
    } catch (e) { return null; }
  }
  var NAMES = { mak: "من أنا؟", kh: "خمّن وش هو؟", hf: "فك الحروف", rt: "رتّبها", wsh: "وش الصح؟", br: "برا السالفة", hu: "حروف وألوف", sj: "سين جيم", sw: "تحدي الصور", cn: "الشفرة", jw: "لمّة", wv: "على نفس الموجة", aq: "عقلية المجلس", hn: "تلميح ما يتكرر", dc: "رسمة تتناقل", mz: "المزاد", bm: "السوق الأسود", nh: "النصف الآخر", gs: "غرفة الأسرار", ct: "تعليمات متضاربة", mm: "ذاكرة المجلس", dr: "المخرج", maf: "المافيا", mono: "عقارات الرياض", cp: "Couples" };
  function load() { try { var h = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(h) ? h : []; } catch (e) { return []; } }
  function ranked(rows) {
    var s = rows.slice().sort(function (a, b) { return b.s - a.s; }), out = [], r = 0, prev = null;
    s.forEach(function (x, i) { if (prev === null || x.s !== prev) { r = i + 1; prev = x.s; } out.push({ n: x.n, s: x.s, r: r }); });
    return out;
  }
  var lastSaved = false;
  /* حدث انتهاء فعلي للعبة (2.04) — آلية عامة لمنظّم الجلسة وغيره:
     اللعبة تبث للمجلس (الأب) مرة واحدة عند بلوغ شاشة النتيجة/النهاية فعلياً:
       window.parent.postMessage({ majlis: { alaabFinish: { v: 1, game: "<id>", at: <ms> } } }, "*")
     مجرد الخروج/إغلاق الإطار لا يبث شيئاً، فلا يُحتسب إكمالاً. أغلب الألعاب
     تصل هنا عبر MAJLIS_HONOR.record() عند النتيجة فيُبث الحدث تلقائياً حتى لو
     لم تُحفظ النتيجة في لوحة الشرف (صفر/تعادل). لعبة بلا record تنادي
     ALAAB_FINISH("<id>") بنفسها عند نهايتها (أو تبث الرسالة الخام أعلاه إن
     لم تحمّل majlis.js — مثل Couples). البث مرة واحدة لكل تحميل صفحة:
     إعادة اللعب داخل نفس الإطار لا تعيد البث (خانة الجلسة احتُسبت أصلاً). */
  var finishSent = false;
  function alaabFinish(game) {
    if (finishSent) return false;
    finishSent = true;
    try {
      if (window.parent !== window)
        window.parent.postMessage({ majlis: { alaabFinish: { v: 1, game: String(game || ""), at: Date.now() } } }, "*");
    } catch (e) {}
    return true;
  }
  window.ALAAB_FINISH = alaabFinish;
  function record(o) {
    lastSaved = false;
    try {
      if (!o || !o.game || !Array.isArray(o.standings)) return null;
      alaabFinish(o.game); /* record تُنادى عند النتيجة: انتهاء فعلي ولو لم تُحفظ اللوحة */
      var rows = o.standings.map(function (x) { return { n: String(x && x.name != null ? x.name : "").trim().slice(0, 24), s: Math.round(+(x && x.score) || 0) }; }).filter(function (x) { return x.n; });
      if (rows.length < 2) return null;
      var rk = ranked(rows);
      var ftm = famTeam(rows); if (ftm != null) { o = Object.create(o); o.team = ftm; }
      // كسر التعادل (جولة حسم أو إحصاء): الفايز المحدد يبقى الأول، والباقين المتعادلين معه يصيرون ثاني
      var fw = o.winner != null ? String(o.winner).trim().slice(0, 24) : "";
      if (fw && rk.some(function (x) { return x.r === 1 && x.n === fw; })) rk.forEach(function (x) { if (x.r === 1 && x.n !== fw) x.r = 2; }), rk.sort(function (a, b) { return a.r - b.r; }); else fw = "";
      /* نقاط هذي النهاية لبطولة ألعاب (حتى لو صفر/تعادل ما انحفظ باللوحة):
         الفايز بكسر تعادل يتقدّم بنصف نقطة ترتيبياً فقط حتى لا يقترح تعادلاً */
      window.__majlisFamScores = rows.map(function (x) { return { n: x.n, s: x.s + (fw && x.n === fw ? 0.5 : 0) }; });
      if (rk[0].s <= 0 && !o.allowZero) return null;
      var h = load(), uid = o.uid ? String(o.uid) : ""; if (uid === o.game || /undefined$|null$|NaN$/.test(uid)) uid = ""; // معرّف ناقص = ما نعتمد عليه
      var sig = o.game + "|" + rk.map(function (x) { return x.n + ":" + x.s; }).join(",") + (fw ? "|w:" + fw : "");
      for (var i = h.length - 1; i >= 0 && i >= h.length - 30; i--) {
        var e = h[i]; if (!e || e.game !== o.game) continue;
        if (uid && e.uid === uid) { lastSaved = true; if (e.sig !== sig) { var w0 = rk.filter(function (x) { return x.r === 1; }).map(function (x) { return x.n; }); e.rows = rk; e.sig = sig; e.winner = w0.join(" و "); e.team = isTeam(o); e.awards = (o.awards || []).slice(0, 6); try { localStorage.setItem(KEY, JSON.stringify(h)); } catch (er) {} } return e; }
        if (!uid && e.sig === sig && Date.now() - new Date(e.date).getTime() < 180000) { lastSaved = true; return e; }
      }
      var win = rk.filter(function (x) { return x.r === 1; }).map(function (x) { return x.n; });
      var rec = { date: new Date().toISOString(), kind: "game", game: o.game, gname: o.game === "cn" && window.SHAFRA_CFG ? SHAFRA_CFG.label : (window.ALAAB_NAME ? ALAAB_NAME(o.game) : NAMES[o.game] || o.game), uid: uid, sig: sig, team: isTeam(o), winner: win.join(" و "), rows: rk, awards: (o.awards || []).slice(0, 6) };
      h.push(rec); localStorage.setItem(KEY, JSON.stringify(h.slice(-400)));
      lastSaved = true; return rec;
    } catch (e) { return null; }
  }
  /* جوائز: [{icon, title, who, note}] → شريط شارات يُضاف في شاشة النتيجة */
  function esc(t) { return window.ALAAB_UTIL.esc(t); }
  function awardsHTML(list) {
    list = (list || []).filter(function (a) { return a && a.who; });
    if (!list.length) return !lastSaved ? "" : '<p class="mj-note" style="margin:.3em 0;font-weight:900;text-align:center">🏅 انحسبت النتيجة في «شيخ الجلسة»</p>';
    if (!document.getElementById("mj-aw-css")) {
      var st = document.createElement("style"); st.id = "mj-aw-css";
      st.textContent = ".mj-awards{display:flex;flex-wrap:wrap;gap:.5em;justify-content:center;margin:.4em auto 0;max-width:min(96vw,1100px)}.mj-aw{display:grid;grid-template-columns:auto 1fr;gap:0 .5em;align-items:center;background:#fff;color:#111827;border:3px solid #111827;border-radius:16px;box-shadow:3px 3px 0 #111827;padding:.25em .8em;font:900 clamp(13px,min(1.5vw,2.6vh),22px)/1.25 Thmanyah Sans,'Segoe UI',Tahoma,sans-serif;text-align:start}.mj-aw .ic{grid-row:1/3;font-size:1.7em}.mj-aw b{font-weight:900}.mj-aw i{font-style:normal;color:#047857}.mj-aw small{grid-column:2;color:#4b5563;font-weight:700;font-size:.8em}";
      (document.head || document.documentElement).appendChild(st);
    }
    return '<div class="mj-awards" role="list" aria-label="جوائز اللعبة">' + list.map(function (a) { return '<div class="mj-aw" role="listitem"><span class="ic" aria-hidden="true">' + esc(a.icon || "🏅") + "</span><b>" + esc(a.title) + "</b><i>" + esc(a.who) + "</i>" + (a.note ? "<small>" + esc(a.note) + "</small>" : "") + "</div>"; }).join("") + "</div>" + (!lastSaved ? "" : '<p class="mj-note" style="margin:.3em 0 0;font-weight:900;text-align:center;font-size:clamp(12px,1.6vh,18px)">🏅 انحفظت النتيجة في لوحة الشرف</p>');
  }
  /* أكبر قيمة في قائمة: pick(items, fn, min) → {who: "أ و ب", v} أو null (لو القيمة ≤ min) */
  function top(items, nameOf, valOf, min, lowest) {
    var best = null, who = [];
    items.forEach(function (x) { var v = valOf(x); if (v == null || isNaN(v)) return; if (best === null || (lowest ? v < best : v > best)) { best = v; who = [nameOf(x)]; } else if (v === best) who.push(nameOf(x)); });
    if (best === null || (min != null && (lowest ? best >= min : best <= min))) return null;
    if (items.length > 1 && who.length === items.length) return null; // الكل متعادل = ما فيه جائزة
    return { who: who.join(" و "), v: best };
  }
  window.MAJLIS_HONOR = { KEY: KEY, NAMES: NAMES, isTeam: isTeam, load: load, record: record, ranked: ranked, awardsHTML: awardsHTML, top: top };

  /* ---------------- لحظة الحسم: نفس الشكل في كل الألعاب لما يتعادل المتصدرين ----------------
     panel({names, attr, round, stat, cls}) → لوحة «⚔️ تعادل!» بثلاث خيارات (جولة حسم / الإحصاء / نخليها تعادل)
     decide(items, name(it), [{label, get(it)}]) → {winner, note} أو {winner:null, note} لو حتى الإحصاء متعادل */
  (function () {
    var st = document.createElement("style");
    st.textContent = ".mj-tie{display:flex;flex-direction:column;align-items:center;gap:.45em;margin:.2em auto;padding:.6em 1.2em;max-width:min(100%,900px);background:#fff8e6;border:3px solid #2a1d14;border-radius:18px;box-shadow:3px 3px 0 #2a1d14;color:#2a1d14;text-align:center}" +
      ".mj-tie-h{font-weight:900;font-size:clamp(18px,3vh,32px);line-height:1.2}.mj-tie-s{font-weight:700;opacity:.8;font-size:.9em}.mj-tie-b{display:flex;flex-wrap:wrap;gap:.5em;justify-content:center}" +
      ".mj-tie-note{display:inline-block;margin:.2em auto;padding:.25em 1em;border-radius:999px;background:#fff8e6;border:2px solid #2a1d14;color:#2a1d14;font-weight:900}";
    (document.head || document.documentElement).appendChild(st);
    function e(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function panel(o) {
      var a = o.attr || "data-a", c = o.cls || {}, go = c.go || "btn go big", gh = c.ghost || "btn";
      var b = function (v, label, k) { return '<button type="button" class="' + k + '" ' + a + '="' + v + '">' + label + "</button>"; };
      return '<div class="mj-tie" role="group" aria-label="تعادل"><div class="mj-tie-h">⚔️ تعادل بين ' + o.names.map(e).join(" و ") + "!</div>" +
        '<div class="mj-tie-s">كيف تحسمونها؟</div><div class="mj-tie-b">' +
        (o.round ? b("tie-round", "⚡ " + (o.roundLabel || "جولة حسم"), go) : "") +
        (o.stat ? b("tie-stat", "🏅 بالإحصاء: " + e(o.stat), gh) : "") +
        b("tie-share", "🤝 نخليها تعادل", gh) + "</div></div>";
    }
    function decide(items, name, crit) {
      var pool = items.slice();
      for (var i = 0; i < crit.length; i++) {
        var vals = pool.map(function (x) { return +crit[i].get(x) || 0; }), best = Math.max.apply(null, vals);
        var top = pool.filter(function (x, k) { return vals[k] === best; });
        if (top.length === 1) {
          var rest = vals.filter(function (v) { return v !== best; }), second = rest.length ? Math.max.apply(null, rest) : best;
          return { winner: top[0], note: "🏅 كسر التعادل لصالح " + name(top[0]) + ": " + crit[i].label + " (" + best + " مقابل " + second + ")" };
        }
        pool = top;
      }
      return { winner: null, note: "🤝 حتى الإحصاء متعادل — الفوز مشترك" };
    }
    function note(t) { return t ? '<div class="mj-tie-note">' + e(t) + "</div>" : ""; }
    window.MAJLIS_TIE = { panel: panel, decide: decide, note: note };
  })();
})();

/* ---------------- 5) «طريقة اللعب» المصوّرة (نسخة 0.92) ----------------
   بدل صفحة نص طويلة: كل لعبة لها زر بشكلها (أيقونة تتبدّل + لونها) ونافذة لقطات مصوّرة تتحرك، كل لقطة تكفي بشاشة وحدة.
   اللعبة تسجّل شرحها:  MAJLIS_HOWTO.add(key, { name, icon, color, btn, peek: [٣ رموز], start: "محدد زر البدء", slides: [{ t, p, tip, art }] أو دالة ترجعها })
   وترسم الزر:          MAJLIS_HOWTO.button(key[, "sm"])   — أي عنصر فيه data-mjhow="key" يفتح الشرح.
   الرسومات من أدوات MAJLIS_HOWTO.h (فقاعات، بطاقات، حروف، تلفزيون، جوال، شبكة، نقاط) وكلها تظهر بالتتابع.
   الريموت: ◀ التالي، ▶ السابق، ▲ زر الإغلاق، ▼ الأزرار تحت، OK يضغط، رجوع/Esc يقفل. اللمس: سحب يمين/يسار. */
(function () {
  "use strict";
  if (window.MAJLIS_HOWTO) return;
  var REG = {}, key = null, list = [], idx = 0, back = null, prevFocus = null, fitT = 0, wheelAt = 0, openedAt = 0, downOnBack = false, endOpt = null;
  function esc(t) { return window.ALAAB_UTIL.esc(t); }

  /* ---- أدوات الرسم: (محتوى، كلاس، ترتيب الظهور) — الترتيب يعطي حركة دخول متتابعة ---- */
  var ENTRY = /(^|\s)(in|pop|fl|sh|dr|gone)(\s|$)/;
  // الكلاس الأساسي mh-… والتعديلات (لون/حجم/حركة) في data-m — عشان CSS اللعبة (.pop, .big, .tv …) ما يلمسها
  function at(base, mods, d) {
    var m = mods || "";
    if (d != null && !ENTRY.test(m)) m += " in";
    m = m.replace(/^\s+|\s+$/g, "");
    return (base ? ' class="mh-' + base + '"' : "") + (m ? ' data-m="' + m + '"' : "") + (d != null ? ' style="--d:' + d + '"' : "");
  }
  var h = {
    e: function (x, m, d) { return "<span" + at("e", m, d) + ' aria-hidden="true">' + x + "</span>"; },   // رمز كبير (xl / sm / xs)
    b: function (x, m, d) { return "<span" + at("bub", m, d) + ">" + x + "</span>"; },                     // فقاعة كلام (r يمين، l يسار، me/ok/no/y ألوان)
    c: function (x, m, d) { return "<span" + at("cd", m, d) + ">" + x + "</span>"; },                      // بطاقة (a لون اللعبة، g أخضر، rd أحمر، y ذهبي، k داكن، bl أزرق، o برتقالي، w محايد)
    t: function (x, m, d) { return "<span" + at("tl", m, d) + ">" + x + "</span>"; },                      // حرف بمربع
    p: function (x, m, d) { return "<span" + at("pl", m, d) + ">" + x + "</span>"; },                      // شارة صغيرة
    x: function (x, m, d) { return "<span" + at("tx", m, d) + ">" + x + "</span>"; },                      // نص حر (big = كبير)
    r: function (x, m) { return "<div" + at("sc", m) + ">" + x + "</div>"; },                              // صف/مشهد (nw بدون لف، tight متلاصق)
    v: function (x, m) { return "<div" + at("col", m) + ">" + x + "</div>"; },                             // عمود
    chat: function (x) { return '<div class="mh-chat">' + x + "</div>"; },
    tv: function (x, m, d) { return "<div" + at("tv", m, d) + ">" + x + "</div>"; },
    ph: function (x, m, d) { return "<div" + at("ph", m, d) + '><div class="mh-scr">' + x + "</div></div>"; },
    g: function (cols, cells, m) {                                                                        // شبكة: خلايا نص أو [نص، تعديل، ترتيب]
      return "<div" + at("gr", m) + ' style="--c:' + cols + '">' + cells.map(function (x) { x = Array.isArray(x) ? x : [x]; return "<span" + at("gc", x[1], x[2]) + ">" + x[0] + "</span>"; }).join("") + "</div>";
    },
    pts: function (rows, d0) { return '<div class="mh-pts">' + rows.map(function (r, i) { var d = d0 == null ? null : d0 + i * 0.6; return "<b" + at("pn", "", d) + ">" + r[0] + "</b><span" + at("pt", "", d) + ">" + r[1] + "</span>"; }).join("") + "</div>"; },
    hex: function (rows) {                                                                                // لوحة خلايا سداسية: صفوف [حرف، تعديل، ترتيب]
      return '<div class="mh-hb">' + rows.map(function (row) { return '<div class="mh-hr">' + row.map(function (x) { x = Array.isArray(x) ? x : [x]; return "<span" + at("hx", x[1], x[2]) + ">" + x[0] + "</span>"; }).join("") + "</div>"; }).join("") + "</div>";
    }
  };

  function add(k, cfg) { REG[k] = cfg; }
  function slidesOf(c) { var s = typeof c.slides === "function" ? c.slides() : c.slides; return Array.isArray(s) ? s : []; }
  function button(k, size) {
    var c = REG[k]; if (!c) return "";
    var n = slidesOf(c).length, peek = c.peek && c.peek.length ? c.peek : [c.icon];
    return '<button type="button" class="btn' + (size === "sm" ? " mj-howbtn sm" : " big mj-howbtn") + (peek.length > 1 ? "" : " one") + '" data-mjhow="' + esc(k) + '" style="--a:' + esc(c.color) + '">' +
      '<span class="mj-hw-ic" aria-hidden="true">' + peek.map(function (e, i) { return '<i style="--i:' + i + '">' + e + "</i>"; }).join("") + "</span>" +
      '<span class="mj-hw-tx"><b>' + esc(c.btn || "طريقة اللعب") + "</b>" + (size === "sm" ? "" : "<small>شرح مصوّر · " + n + " لقطات</small>") + "</span></button>";
  }

  function ensure() {
    if (back) return;
    back = document.createElement("div");
    back.className = "mjh"; back.hidden = true;
    back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-labelledby", "mjh-t");
    back.innerHTML = '<div class="mjh-card"><header class="mjh-head"><span class="mjh-ic" aria-hidden="true"></span><h2 id="mjh-t"></h2><span class="mjh-n"></span>' +
      '<button type="button" class="mjh-x" data-mjh="x" aria-label="إغلاق الشرح">✕</button></header>' +
      '<div class="mjh-body" aria-live="polite"></div>' +
      '<footer class="mjh-foot"><button type="button" class="mjh-prev" data-mjh="prev">→ السابق</button><div class="mjh-dots"></div><button type="button" class="mjh-next" data-mjh="next"></button></footer></div>';
    document.body.appendChild(back);
    back.addEventListener("click", function (e) {
      var b = e.target.closest("[data-mjh]");
      // الخلفية تقفل بس لو الضغطة بدأت عليها — سحب من داخل الكرت، أو ضغطة ثانية مستعجلة على زر الفتح، كانت تقفله (نسخة 0.94)
      if (!b) { if (e.target === back && downOnBack) close(); downOnBack = false; return; }
      var a = b.getAttribute("data-mjh");
      if (a === "x") close();
      else if (a === "prev") go(idx - 1);
      else if (a === "next") { if (idx < list.length - 1) go(idx + 1); else play(); }
      else if (a.charAt(0) === "d") go(+a.slice(1));
    });
    var markDown = function (e) { downOnBack = e.target === back && Date.now() - openedAt > 450; };
    back.addEventListener("mousedown", markDown);
    back.addEventListener("touchstart", markDown, { passive: true });
    back.addEventListener("wheel", function (e) { e.preventDefault(); var now = Date.now(); if (now - wheelAt < 450 || Math.abs(e.deltaY) < 8) return; wheelAt = now; go(idx + (e.deltaY > 0 ? 1 : -1)); }, { passive: false });
    var sx = null, sy = null;
    back.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    back.addEventListener("touchend", function (e) {
      if (sx == null) return; var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) go(idx + (dx > 0 ? 1 : -1)); // عربي: السحب لليمين يجيب اللي بعدها
    }, { passive: true });
    window.addEventListener("resize", function () { if (!back.hidden) { clearTimeout(fitT); fitT = setTimeout(fit, 80); } });
  }

  // الأزرار اللي تنضغط بالريموت داخل النافذة: ✕ فوق، والسابق/التالي تحت
  function onKey(e) {
    if (!back || back.hidden) return;
    var k = e.key, x = back.querySelector(".mjh-x"), pv = back.querySelector(".mjh-prev"), nx = back.querySelector(".mjh-next"), a = document.activeElement;
    var inside = back.contains(a);
    if (k === "Escape" || k === "Esc" || k === "GoBack" || k === "BrowserBack" || (k === "Backspace" && !/INPUT|TEXTAREA/.test(a && a.tagName))) close();
    else if (k === "ArrowLeft") go(idx + 1);
    else if (k === "ArrowRight") go(idx - 1);
    else if (k === "ArrowUp") x.focus();
    else if (k === "ArrowDown") (a === nx || a === pv ? a : nx).focus();
    else if (k === "Tab") { var f = [x, pv, nx].filter(function (b) { return !b.disabled; }), i = f.indexOf(a); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
    else if (k === "Enter" || k === " " || k === "Spacebar") { if (!inside) { nx.focus(); e.preventDefault(); } e.stopPropagation(); return; } // OK على زر: ينضغط عادي، بس ما يوصل للعبة ورا
    else { e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
  }

  // داخل إطار الرئيسية: نبلّغها إن الشرح مفتوح، عشان زر «رجوع» بالريموت (تاريخ المتصفح) يقفل الشرح بس مو اللعبة كلها (نسخة 0.94)
  var shell = false; try { shell = window.name === "majlis-play" && window.parent !== window; } catch (e) {}
  function tellShell(on) { if (shell) try { window.parent.postMessage({ majlis: { howto: on } }, "*"); } catch (e) {} }
  if (shell) window.addEventListener("message", function (e) { if (e.source === window.parent && e.data && e.data.majlisHowto === "close") close(); });
  // opts.end = {label, fn}: زر آخر لقطة يسوي شي ثاني بدل «يلا نلعب» (فعل مخصص اختياري؛ كل الألعاب مفتوحة بلا اشتراك فما فيه قفل يستخدمه)
  function open(k, at0, opts) {
    var c = REG[k]; if (!c) return false;
    ensure(); key = k; list = slidesOf(c); if (!list.length) return false;
    endOpt = opts && opts.end && typeof opts.end.fn === "function" ? opts.end : null;
    if (!back.contains(document.activeElement)) prevFocus = document.activeElement; // فتح وهو مفتوح ما يضيّع وين نرجع
    openedAt = Date.now(); downOnBack = false;
    back.style.setProperty("--a", c.color || "#a8281f");
    back.querySelector(".mjh-ic").textContent = c.icon || "❓";
    back.querySelector("#mjh-t").innerHTML = '<span class="mjh-pre">طريقة اللعب · </span>' + esc(c.name);
    back.querySelector(".mjh-dots").innerHTML = list.map(function (s, i) { return '<button type="button" tabindex="-1" data-mjh="d' + i + '" aria-label="اللقطة ' + (i + 1) + '"></button>'; }).join("");
    back.hidden = false;
    document.documentElement.classList.add("mjh-open");
    document.addEventListener("keydown", onKey, true);
    go(Math.max(0, Math.min(list.length - 1, at0 || 0)), true);
    back.querySelector(".mjh-next").focus();
    tellShell(true);
    return true;
  }
  function close() {
    if (!back || back.hidden) return;
    back.hidden = true; document.documentElement.classList.remove("mjh-open");
    document.removeEventListener("keydown", onKey, true);
    tellShell(false);
    var f = prevFocus && document.contains(prevFocus) ? prevFocus : document.querySelector('[data-mjhow="' + key + '"]');
    if (f && f.focus) try { f.focus(); } catch (e) {}
  }
  // آخر لقطة: «يلا نلعب» يقفل الشرح ويضغط زر البدء الظاهر (لو موجود ومو معطّل)
  // ولو فيه لعبة محفوظة («كمّل» ظاهر) يضغطه هو — زر البدء كان يمسحها بدون تأكيد (نسخة 0.94)
  var RESUME = '[data-a="resume"], [data-ui="resume"], [data-act="resume"], #h-resume';
  function shown(sel) { return sel ? [].slice.call(document.querySelectorAll(sel)).filter(function (b) { return !b.disabled && b.getClientRects().length && !b.closest("[hidden]") && !b.closest(".mjh"); })[0] : null; }
  function play() {
    var c = REG[key], sel = c && c.start;
    if (endOpt) { var e = endOpt; close(); e.fn(); return; } // فعل مخصص لآخر لقطة: ما نضغط «ابدأ» اللي ورا الشرح
    close();
    var btn = shown(RESUME) || shown(sel);
    if (btn) btn.click();
  }

  function go(i, first) {
    if (i < 0 || i >= list.length || (!first && i === idx && !back.hidden && back.querySelector(".mjh-txt"))) return;
    idx = i;
    var s = list[i], last = i === list.length - 1, body = back.querySelector(".mjh-body");
    body.innerHTML = '<div class="mjh-art">' + (s.art || "") + "</div>" +
      '<div class="mjh-txt"><span class="mjh-no" aria-hidden="true">' + (i + 1) + "</span><h3>" + s.t + "</h3>" + (s.p ? "<p>" + s.p + "</p>" : "") + (s.tip ? '<p class="mjh-tip">' + s.tip + "</p>" : "") + "</div>";
    back.querySelector(".mjh-n").textContent = (i + 1) + " / " + list.length;
    [].forEach.call(back.querySelectorAll(".mjh-dots button"), function (d, k) { d.classList.toggle("on", k === i); d.setAttribute("aria-current", k === i ? "step" : "false"); });
    var pv = back.querySelector(".mjh-prev"), nx = back.querySelector(".mjh-next"), had = document.activeElement === pv;
    pv.disabled = i === 0;
    nx.textContent = last ? (endOpt ? endOpt.label : "فهمت! يلا نلعب 🎮") : "التالي ←";
    nx.classList.toggle("go", last); back.querySelector(".mjh-foot").classList.toggle("last", last);
    if (had && pv.disabled) nx.focus();
    fit();
  }
  // كل لقطة تكفي بالشاشة: نصغّر الخط شوي شوي لين ما يفيض شي (والحركة واقفة وقت القياس)
  function fit() {
    if (!back || back.hidden) return;
    var card = back.querySelector(".mjh-card"), body = back.querySelector(".mjh-body"), art = back.querySelector(".mjh-art"), txt = back.querySelector(".mjh-txt");
    if (!txt) return;
    card.classList.add("mjh-measure");
    var over = function () { return body.scrollHeight > body.clientHeight + 2 || txt.scrollHeight > txt.clientHeight + 2 || art.scrollHeight > art.clientHeight + 2 || art.scrollWidth > art.clientWidth + 2; };
    var k = 1, ka = 1, n; card.style.setProperty("--k", "1"); art.style.setProperty("--ka", "1");
    var txtOver = function () { return txt.scrollHeight > txt.clientHeight + 2 || txt.scrollWidth > txt.clientWidth + 2; };
    var artOver = function () { return art.scrollHeight > art.clientHeight + 2 || art.scrollWidth > art.clientWidth + 2 || body.scrollHeight > body.clientHeight + 2; };
    var setK = function (v) { k = Math.round(v * 100) / 100; card.style.setProperty("--k", k.toFixed(2)); };
    var setA = function (v) { ka = Math.round(v * 100) / 100; art.style.setProperty("--ka", ka.toFixed(2)); };
    // الرسمة والكلام ينقاسون كل واحد لحاله (خط الرسمة ما يتأثر بـ--k): الكلام الطويل يصغّر الكلام بس،
    // والرسمة العريضة تصغر هي (لين ٠٫٥٥) — قبل كانت تصغر مرتين فيطلع خط ٥px بالجوال الأفقي (نسخة 0.94)
    var stacked = getComputedStyle(body).gridTemplateColumns.split(" ").length < 2;
    for (n = 0; n < 40; n++) {
      if (txtOver() && k > 0.5) setK(k - 0.05);
      else if (artOver() && ka > 0.55) setA(ka - 0.05);
      // باقي زحمة: تصغير الكلام يفيد بس لو الرسمة تحته (الجوال الطولي) — يكبر مكانها
      else if (stacked && over() && k > 0.75) setK(k - 0.05);
      else if (artOver() && ka > 0.4) setA(ka - 0.05);
      else if (stacked && over() && k > 0.5) setK(k - 0.05);
      else break;
    }
    // والرسمة تكبر لين تعبّي مكانها (التلفزيون الكبير كانت صغيرة بوسط صندوق فاضي)
    if (ka >= 1) for (var g = 0; g < 7; g++) { var was = ka; setA(ka + 0.1); if (artOver()) { setA(was); break; } }
    void card.offsetWidth; card.classList.remove("mjh-measure");
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-mjhow]");
    if (b && open(b.getAttribute("data-mjhow"))) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  var css = document.createElement("style"); css.id = "mjh-css";
  css.textContent = [
    /* الزر: أيقونة بلون اللعبة تتبدّل رموزها + لمعة خفيفة */
    ".mj-howbtn{--a:#a8281f;display:inline-flex!important;align-items:center;justify-content:center;gap:.55em;position:relative;overflow:hidden;isolation:isolate;padding-inline:.45em 1.1em!important}",
    ".mj-howbtn .mj-hw-ic{position:relative;flex:none;width:1.9em;height:1.9em;border-radius:.55em;background:var(--a);border:3px solid var(--sd-ink,#2a1d14);box-shadow:2px 2px 0 var(--dk-shadow,var(--sd-ink,#2a1d14));display:grid;place-items:center;overflow:hidden}",
    ".mj-howbtn .mj-hw-ic i{grid-area:1/1;font-style:normal;font-size:1.05em;line-height:1;opacity:0;animation:mjHwPeek 6s infinite both;animation-delay:calc(var(--i) * 2s)}",
    ".mj-howbtn.one .mj-hw-ic i{opacity:1;animation:none}",
    ".mj-howbtn .mj-hw-tx{display:flex;flex-direction:column;align-items:flex-start;line-height:1.15;text-align:start}",
    ".mj-howbtn .mj-hw-tx small{font-size:.52em;font-weight:700;opacity:.78;margin-top:.15em}",
    ".mj-howbtn::after{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(100deg,transparent 35%,rgba(255,255,255,.45) 50%,transparent 65%);transform:translateX(130%);animation:mjHwShine 6s 1.2s infinite}",
    ".mj-howbtn.sm{font-size:inherit}.mj-howbtn.sm .mj-hw-ic{width:1.6em;height:1.6em}",
    "@keyframes mjHwPeek{0%{opacity:0;transform:scale(.3) rotate(-25deg)}5%,28%{opacity:1;transform:none}33%,100%{opacity:0;transform:scale(.3) rotate(25deg)}}",
    "@keyframes mjHwShine{0%,72%{transform:translateX(130%)}100%{transform:translateX(-130%)}}",
    /* النافذة */
    ".mjh{position:fixed;inset:0;z-index:2147482800;display:grid;place-items:center;padding:max(16px,2.2vh) max(12px,2vw) max(12px,2vh);background:rgba(42,29,20,.58);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);animation:mjhFade .2s both}",
    ".mjh[hidden]{display:none}html.mjh-open .majlis-pager{visibility:hidden}",
    ".mjh-card{--k:1;--mi:var(--sd-ink,#2a1d14);--mp:var(--sd-cream,#fbf3e2);--ms:var(--sd-sand,#efe2c8);--ms2:var(--sd-sand-3,#e4d2ae);--msh:var(--dk-shadow,var(--sd-ink,#2a1d14));--lt:#fff8ec;width:min(1500px,100%);height:min(920px,100%);display:flex;flex-direction:column;background:var(--mp);color:var(--mi);border:3px solid var(--mi);border-radius:20px;box-shadow:6px 6px 0 var(--msh);overflow:hidden;font-family:Thmanyah Sans,Thmanyah Sans,'Segoe UI',Tahoma,sans-serif;font-size:calc(var(--k) * clamp(12px, min(1.42vw, 2.55vh), 30px));animation:mjhUp .3s both;direction:rtl;text-align:right}",
    ".mjh-head{display:flex;align-items:center;gap:.6em;padding:.45em .7em;background:var(--a);color:var(--lt);border-bottom:3px solid var(--mi)}",
    ".mjh-ic{flex:none;width:2.1em;height:2.1em;border-radius:.6em;background:var(--lt);border:3px solid #2a1d14;display:grid;place-items:center;font-size:1.25em;line-height:1}",
    ".mjh-head h2{margin:0;flex:1;min-width:0;font-family:Thmanyah Serif Display,Thmanyah Sans,sans-serif;font-weight:400;font-size:1.65em;line-height:1.15;color:var(--lt);text-shadow:2px 2px 0 rgba(0,0,0,.28);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".mjh-n{flex:none;font-weight:900;background:rgba(0,0,0,.25);color:var(--lt);border-radius:99px;padding:.12em .75em;direction:ltr}",
    ".mjh button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".mjh-x{flex:none;min-width:44px;min-height:44px;width:2.1em;height:2.1em;border-radius:.6em;border:3px solid #2a1d14;background:var(--lt);color:#2a1d14;font-weight:900;font-size:1.05em;box-shadow:2px 2px 0 #2a1d14}",
    ".mjh-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:1em;padding:1em 1.1em;overflow:hidden}",
    ".mjh-art{position:relative;min-height:0;min-width:0;border:3px solid var(--mi);border-radius:16px;background:var(--ms);background-image:repeating-linear-gradient(135deg,transparent 0 22px,rgba(0,0,0,.035) 22px 24px);display:flex;align-items:center;justify-content:center;padding:.9em;overflow:hidden;font-size:calc(var(--ka,1) * 1.05em / var(--k,1));font-weight:900}",
    ".mjh-art::before{content:'';position:absolute;inset:auto 0 0 0;height:8px;background:repeating-linear-gradient(90deg,var(--a) 0 18px,var(--mi) 18px 22px,var(--ms2) 22px 40px,var(--mi) 40px 44px)}",
    ".mjh-txt{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:.55em;min-width:0;min-height:0}",
    ".mjh-no{display:grid;place-items:center;width:1.9em;height:1.9em;border-radius:50%;background:var(--a);color:var(--lt);border:3px solid var(--mi);font-family:Thmanyah Serif Display,Thmanyah Sans,sans-serif;font-size:1.45em;line-height:1;box-shadow:3px 3px 0 var(--msh)}",
    ".mjh-txt h3{margin:0;font-family:Thmanyah Serif Display,Thmanyah Sans,sans-serif;font-weight:400;font-size:2.05em;line-height:1.15;color:var(--mi)}",
    ".mjh-txt p{margin:0;font-weight:700;font-size:1.14em;line-height:1.65}",
    ".mjh-txt b{color:var(--a)}html[data-mode='dark'] .mjh-txt b{color:var(--sd-gold,#d6a944)}",
    ".mjh-tip{background:var(--ms);border:2px dashed var(--a);border-radius:12px;padding:.4em .7em;font-size:1em!important}",
    ".mjh-foot{display:flex;align-items:center;gap:.8em;padding:.55em 1em;border-top:3px solid var(--mi);background:var(--ms)}",
    ".mjh-dots{flex:1;display:flex;justify-content:center;align-items:center;gap:.45em;min-width:0;overflow:hidden}",
    // جوال ضيّق، آخر لقطة: «فهمت! يلا نلعب» عريض فالنقاط كانت تركب على «السابق» — نخفيها (العداد فوق يكفي) (نسخة 0.94)
    "@media (max-width:440px){.mjh-foot.last{justify-content:space-between}.mjh-foot.last .mjh-dots{display:none}}",
    ".mjh-dots button{flex:none!important;width:.75em!important;height:.75em!important;min-width:0!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;border-radius:99px!important;box-shadow:none!important;background:var(--a)!important;transition:width .3s,background-color .3s}",
    // النقاط الباهتة بلون شفاف مو opacity — الجربوع كان يحسبها «زر أسود» (نسخة 0.94)
    ".mjh-dots button:not(.on){background:rgba(42,29,20,.28)!important}html[data-mode='dark'] .mjh-dots button:not(.on){background:rgba(226,212,184,.3)!important}",
    ".mjh-dots button.on{width:2.2em!important}@media (max-width:760px){.mjh-dots{gap:.3em}.mjh-dots button{width:.55em!important;height:.55em!important}.mjh-dots button.on{width:1.4em!important}}",
    ".mjh-prev,.mjh-next{min-height:46px;border:3px solid var(--mi);border-radius:12px;padding:.3em 1.1em;font-weight:900;box-shadow:3px 3px 0 var(--msh);white-space:nowrap}",
    ".mjh-prev{background:var(--mp);color:var(--mi)}.mjh-prev:disabled{opacity:.35;box-shadow:none;cursor:default}",
    ".mjh-next{background:var(--a);color:var(--lt);font-size:1.12em}.mjh-next.go{background:var(--sd-green,#2f5d46);animation:mjhGlow 1.6s infinite}",
    ".mjh button:focus-visible{outline:4px solid var(--sd-gold,#d4a22a);outline-offset:3px}",
    ".mjh button:active:not(:disabled){transform:translate(2px,2px);box-shadow:1px 1px 0 var(--msh)}",
    "@media (max-width:560px),(max-aspect-ratio:1/1){.mjh-body{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;gap:.7em;padding:.7em}.mjh-txt{justify-content:flex-start;gap:.4em}.mjh-txt h3{font-size:1.75em}.mjh-no{display:none}.mjh-card{font-size:calc(var(--k) * clamp(13px, 3.9vw, 22px))}.mjh-head h2{font-size:1.3em}.mjh-pre{display:none}.mjh-prev{padding-inline:.7em}}",
    "@media (max-height:460px){.mjh{padding:6px}.mjh-body{padding:.5em .7em;gap:.6em}.mjh-no{display:none}.mjh-head{padding:.2em .6em}.mjh-ic{width:1.7em;height:1.7em}.mjh-head h2{font-size:1.35em}.mjh-x{min-width:38px;min-height:38px}.mjh-foot{padding:.3em .8em}.mjh-prev,.mjh-next{min-height:38px;padding-block:.15em}.mjh-art{padding:.5em;border-radius:12px}.mjh-txt{gap:.35em}.mjh-txt p{line-height:1.5}}",
    "/* أدوات الرسم (كلاس mh-… + تعديلات data-m) */",
    ".mjh-art .mh-sc{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.6em;max-width:100%}",
    ".mjh-art .mh-col{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.55em;max-width:100%}",
    ".mjh-art .mh-sc[data-m~=nw]{flex-wrap:nowrap}.mjh-art .mh-sc[data-m~=tight]{gap:.25em}.mjh-art .mh-sc[data-m~=wide]{gap:1.4em}",
    ".mjh-art .mh-e{display:inline-block;font-size:3em;line-height:1.05}.mjh-art .mh-e[data-m~=xl]{font-size:4.4em}.mjh-art .mh-e[data-m~=sm]{font-size:1.8em}.mjh-art .mh-e[data-m~=xs]{font-size:1.3em}",
    ".mjh-art .mh-bub{position:relative;display:inline-block;background:var(--mp);color:var(--mi);border:3px solid var(--mi);border-radius:1em;padding:.32em .85em;box-shadow:3px 3px 0 var(--msh);max-width:18em;line-height:1.35}",
    ".mjh-art .mh-bub[data-m~=me]{background:var(--a);color:var(--lt)}.mjh-art .mh-bub[data-m~=ok]{background:#2f5d46;color:#fff8ec}.mjh-art .mh-bub[data-m~=no]{background:#a8281f;color:#fff8ec}.mjh-art .mh-bub[data-m~=y]{background:#d4a22a;color:#2a1d14}",
    ".mjh-art .mh-chat{display:flex;flex-direction:column;gap:.45em;width:min(100%,24em)}.mjh-art .mh-chat [data-m~=r]{align-self:flex-start;border-bottom-right-radius:.2em}.mjh-art .mh-chat [data-m~=l]{align-self:flex-end;border-bottom-left-radius:.2em}",
    ".mjh-art .mh-cd{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:.1em;background:var(--mp);color:var(--mi);border:3px solid var(--mi);border-radius:.6em;padding:.35em .75em;box-shadow:3px 3px 0 var(--msh);text-align:center;line-height:1.25}",
    ".mjh-art .mh-cd small{font-size:.72em;font-size:max(.72em,9px);font-weight:700;opacity:.85}",
    ".mjh-art .mh-tl{display:inline-grid;place-items:center;width:1.95em;height:1.95em;font-family:Thmanyah Serif Display,Thmanyah Sans,sans-serif;font-weight:400;font-size:1.7em;line-height:1;background:var(--mp);color:var(--mi);border:3px solid var(--mi);border-radius:.3em;box-shadow:3px 3px 0 var(--msh);padding-top:.12em}",
    ".mjh-art .mh-pl{display:inline-flex;align-items:center;gap:.3em;border:2px solid var(--mi);border-radius:99px;padding:.12em .7em;background:var(--mp);color:var(--mi);white-space:nowrap}",
    ".mjh-art [data-m~=big]{font-family:Thmanyah Serif Display,Thmanyah Sans,sans-serif;font-weight:400;font-size:2.3em;line-height:1}",
    ".mjh-art .mh-tv{position:relative;display:flex;align-items:center;justify-content:center;gap:.4em;min-width:7.5em;min-height:4.6em;padding:.55em .9em;margin-bottom:.7em;background:#2a1d14;color:#fbf3e2;border:.28em solid #1b150f;border-radius:.6em}",
    ".mjh-art .mh-tv::after{content:\"\";position:absolute;bottom:-.8em;left:50%;width:3em;height:.42em;margin-left:-1.5em;background:#1b150f;border-radius:0 0 .3em .3em}",
    ".mjh-art .mh-ph{display:inline-flex;flex-direction:column;width:6.6em;min-height:9.5em;padding:.55em .35em;background:#2a1d14;border:2px solid #1b150f;border-radius:1.05em;box-shadow:3px 3px 0 var(--msh)}",
    ".mjh-art .mh-scr{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.3em;padding:.35em;background:#fbf3e2;color:#2a1d14;border-radius:.55em;font-size:.82em;font-size:max(.82em,9px);text-align:center}",
    ".mjh-art .mh-gr{display:grid;grid-template-columns:repeat(var(--c),max-content);gap:.28em;justify-content:center}",
    ".mjh-art .mh-gc{display:grid;place-items:center;min-width:2.15em;height:2.15em;padding:0 .3em;border:2px solid var(--mi);border-radius:.35em;background:var(--mp);color:var(--mi);font-size:.95em}",
    ".mjh-art .mh-gr[data-m~=big] .mh-gc{min-width:2.6em;height:2.6em;font-size:1.15em}",
    ".mjh-art .mh-gr[data-m~=mini]{gap:.18em}.mjh-art .mh-gr[data-m~=mini] .mh-gc{min-width:1.15em;height:1.15em;padding:0;border-width:1px;border-radius:.2em}",
    ".mjh-art .mh-cd[data-m~=tall]{min-width:3.6em;min-height:5em;font-size:1.3em;border-radius:.45em}",
    ".mjh-art .mh-pts{display:grid;grid-template-columns:auto auto;gap:.4em .7em;align-items:center;justify-content:center}",
    ".mjh-art .mh-pn{display:block;min-width:2.3em;text-align:center;padding:.06em .35em;font-family:Thmanyah Serif Display,Thmanyah Sans,sans-serif;font-weight:400;font-size:1.5em;line-height:1.2;background:var(--a);color:var(--lt);border:3px solid var(--mi);border-radius:.45em;box-shadow:2px 2px 0 var(--msh)}",
    ".mjh-art .mh-pt{font-weight:900}",
    ".mjh-art .mh-hb{display:inline-flex;flex-direction:column;padding:.45em .6em;border-inline:.42em solid #2c5a8c;border-block:.42em solid #d9661f;border-radius:.5em;background:var(--mp)}",
    ".mjh-art .mh-hr{display:flex;gap:.12em;margin-top:-.42em}.mjh-art .mh-hr:first-child{margin-top:0}.mjh-art .mh-hr:nth-child(even){margin-inline-start:1.08em}",
    ".mjh-art .mh-hx{display:grid;place-items:center;width:2.05em;height:2.35em;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);background:var(--ms2);color:var(--mi);font-family:Thmanyah Serif Display,Thmanyah Sans,sans-serif;font-weight:400;font-size:1.15em;padding-top:.1em}",
    ".mjh-art .mh-cd[data-m~=a],.mjh-art .mh-tl[data-m~=a],.mjh-art .mh-pl[data-m~=a],.mjh-art .mh-gc[data-m~=a],.mjh-art .mh-hx[data-m~=a]{background:var(--a);color:var(--lt)}",
    ".mjh-art .mh-cd[data-m~=g],.mjh-art .mh-tl[data-m~=g],.mjh-art .mh-pl[data-m~=g],.mjh-art .mh-gc[data-m~=g],.mjh-art .mh-hx[data-m~=g]{background:#2f5d46;color:#fff8ec}",
    ".mjh-art .mh-cd[data-m~=rd],.mjh-art .mh-tl[data-m~=rd],.mjh-art .mh-pl[data-m~=rd],.mjh-art .mh-gc[data-m~=rd],.mjh-art .mh-hx[data-m~=rd]{background:#a8281f;color:#fff8ec}",
    ".mjh-art .mh-cd[data-m~=y],.mjh-art .mh-tl[data-m~=y],.mjh-art .mh-pl[data-m~=y],.mjh-art .mh-gc[data-m~=y],.mjh-art .mh-hx[data-m~=y]{background:#d4a22a;color:#2a1d14}",
    ".mjh-art .mh-cd[data-m~=k],.mjh-art .mh-tl[data-m~=k],.mjh-art .mh-pl[data-m~=k],.mjh-art .mh-gc[data-m~=k],.mjh-art .mh-hx[data-m~=k]{background:#2a1d14;color:#fbf3e2}",
    ".mjh-art .mh-cd[data-m~=bl],.mjh-art .mh-tl[data-m~=bl],.mjh-art .mh-pl[data-m~=bl],.mjh-art .mh-gc[data-m~=bl],.mjh-art .mh-hx[data-m~=bl]{background:#2c5a8c;color:#fff8ec}",
    ".mjh-art .mh-cd[data-m~=o],.mjh-art .mh-tl[data-m~=o],.mjh-art .mh-pl[data-m~=o],.mjh-art .mh-gc[data-m~=o],.mjh-art .mh-hx[data-m~=o]{background:#d9661f;color:#fff8ec}",
    ".mjh-art .mh-cd[data-m~=w],.mjh-art .mh-tl[data-m~=w],.mjh-art .mh-pl[data-m~=w],.mjh-art .mh-gc[data-m~=w],.mjh-art .mh-hx[data-m~=w]{background:#e9dcc0;color:#2a1d14}",
    ".mjh-art [data-m~=strike]{text-decoration:line-through;text-decoration-thickness:.12em;opacity:.55}",
    ".mjh-art [data-m~=glow]{box-shadow:0 0 0 .2em var(--sd-gold,#d4a22a),3px 3px 0 var(--msh)}",
    ".mjh-art [data-m~=arrow]{font-size:1.9em;line-height:1;color:var(--a)}html[data-mode=\"dark\"] .mjh-art [data-m~=arrow]{color:var(--sd-gold,#d6a944)}",
    "/* الحركة: كل عنصر بترتيبه (--d × نص ثانية) */",
    ".mjh-art [data-m~=in]{animation:mjhIn .5s calc(var(--d,0) * .55s) both}",
    ".mjh-art [data-m~=pop]{animation:mjhPop .55s calc(var(--d,0) * .55s) both}",
    ".mjh-art [data-m~=fl]{animation:mjhFlip .7s calc(var(--d,0) * .55s) both}",
    ".mjh-art [data-m~=sh]{animation:mjhIn .45s calc(var(--d,0) * .55s) both,mjhShake .5s calc(var(--d,0) * .55s + .45s) both}",
    ".mjh-art [data-m~=dr]{animation:mjhDrop .6s calc(var(--d,0) * .55s) both}",
    ".mjh-art [data-m~=gone]{animation:mjhIn .4s calc(var(--d,0) * .55s) both,mjhGone .5s calc(var(--d,0) * .55s + .9s) forwards}",
    ".mjh-art [data-m~=wig]{animation:mjhWig 2s 1s infinite}.mjh-art [data-m~=in][data-m~=wig]{animation:mjhIn .5s calc(var(--d,0) * .55s) both,mjhWig 2s calc(var(--d,0) * .55s + .6s) infinite}.mjh-art [data-m~=pop][data-m~=wig]{animation:mjhPop .55s calc(var(--d,0) * .55s) both,mjhWig 2s calc(var(--d,0) * .55s + .6s) infinite}",
    ".mjh-art [data-m~=bob]{animation:mjhBob 2.4s infinite ease-in-out}.mjh-art [data-m~=in][data-m~=bob]{animation:mjhIn .5s calc(var(--d,0) * .55s) both,mjhBob 2.4s calc(var(--d,0) * .55s + .5s) infinite ease-in-out}",
    ".mjh-art [data-m~=ring]{animation:mjhRing 1.2s infinite}.mjh-art [data-m~=pop][data-m~=ring]{animation:mjhPop .55s calc(var(--d,0) * .55s) both,mjhRing 1.2s calc(var(--d,0) * .55s + .6s) infinite}",
    ".mjh-art [data-m~=beat]{animation:mjhBeat 1.4s infinite}.mjh-art [data-m~=pop][data-m~=beat]{animation:mjhPop .55s calc(var(--d,0) * .55s) both,mjhBeat 1.4s calc(var(--d,0) * .55s + .6s) infinite}",
    "@keyframes mjhFade{from{opacity:0}}@keyframes mjhUp{from{opacity:0;transform:translateY(18px) scale(.98)}}",
    "@keyframes mjhIn{from{opacity:0;transform:translateY(.5em)}}",
    "@keyframes mjhPop{0%{opacity:0;transform:scale(.3)}70%{opacity:1;transform:scale(1.12)}100%{transform:scale(1)}}",
    "@keyframes mjhFlip{0%{opacity:0;transform:perspective(400px) rotateY(90deg)}100%{opacity:1;transform:none}}",
    "@keyframes mjhDrop{0%{opacity:0;transform:translateY(-1.2em)}60%{opacity:1;transform:translateY(.15em)}100%{transform:none}}",
    "@keyframes mjhShake{0%,100%{transform:none}20%{transform:translateX(-.25em) rotate(-3deg)}40%{transform:translateX(.25em) rotate(3deg)}60%{transform:translateX(-.18em)}80%{transform:translateX(.18em)}}",
    "@keyframes mjhWig{0%,60%,100%{transform:none}70%{transform:rotate(-9deg)}80%{transform:rotate(8deg)}90%{transform:rotate(-4deg)}}",
    "@keyframes mjhBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-.18em)}}",
    "@keyframes mjhRing{0%,50%,100%{transform:none}10%{transform:rotate(16deg)}20%{transform:rotate(-14deg)}30%{transform:rotate(10deg)}40%{transform:rotate(-6deg)}}",
    "@keyframes mjhBeat{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}",
    "@keyframes mjhGone{to{opacity:.18;transform:scale(.8);filter:grayscale(1)}}",
    "@keyframes mjhGlow{0%,100%{box-shadow:3px 3px 0 var(--msh)}50%{box-shadow:3px 3px 0 var(--msh),0 0 0 .28em rgba(212,162,42,.55)}}",
    ".mjh-measure *,.mjh-measure{animation:none!important;transition:none!important}.mjh-measure .mjh-art{justify-content:flex-start!important;align-items:flex-start!important}",
    "@media (prefers-reduced-motion:reduce){.mjh *,.mjh,.mj-howbtn::after{animation:none!important;transition:none!important}.mj-howbtn .mj-hw-ic i{animation:none!important;opacity:0}.mj-howbtn .mj-hw-ic i:first-child{opacity:1}}"
  ].join("\n");
  (document.head || document.documentElement).appendChild(css);

  window.MAJLIS_HOWTO = { add: add, button: button, open: open, close: close, h: h, isOpen: function () { return !!(back && !back.hidden); }, has: function (k) { return !!REG[k]; }, color: function (k) { return REG[k] && REG[k].color; } };
})();

/* ================= «بيت اللعبة»: الصفحة الأولى لكل لعبة بنفس الترتيب والمقاسات، وكل لعبة بلونها (نسخة 0.96) =================
 * MAJLIS_HOME.acts({ key, wrap, resume:{a,t}|null, start:{a,cls}, more:[{a,t}] }) يرسم الأزرار:
 *   كمّل (لو فيه لعبة محفوظة) → ابدأ اللعب / لعبة جديدة → صف: طريقة اللعب · ⚙️ الإعدادات · …
 * أول زر (كمّل أو ابدأ) بلون اللعبة (من MAJLIS_HOWTO) وعليه data-nav-first عشان أول ضغطة سهم بالريموت توصله.
 * وأي عنصر عليه [data-mjhome] يلبس خلفية تراثية هادية (نور بالوسط وشريط سدو تحت) ويلوّن أزراره بلون اللعبة. */
(function () {
  "use strict";
  if (window.MAJLIS_HOME) return;
  var root = document.documentElement;
  function btn(o, cls, first) {
    return '<button type="button" class="btn big ' + cls + (o.cls ? " " + o.cls : "") + '" ' + o.a + (first ? " data-nav-first" : "") + ">" + o.t + "</button>";
  }
  function acts(o) {
    var r = o.resume, st = o.start || {};
    var start = { a: st.a, cls: st.cls, t: r ? "لعبة جديدة 🎮" : "ابدأ اللعب 🎮" };
    return '<div class="mj-acts' + (o.wrap ? " " + o.wrap : "") + '">' +
      (r ? btn({ a: r.a, cls: r.cls, t: "▶ " + r.t }, "mj-cta mj-resume", true) : "") +
      btn(start, r ? "mj-new" : "mj-cta", !r) +
      '<div class="row mj-row">' + (window.MAJLIS_HOWTO ? MAJLIS_HOWTO.button(o.key) : "") + (o.more || []).map(function (m) { return btn(m, "mj-sec"); }).join("") + "</div></div>";
  }
  // لون اللعبة + علامة «بالصفحة الأولى» على html (للخلفية) — نراقب الرسم لأن الألعاب ترسم بـ innerHTML
  var bg = null, rq = false;
  function sync() {
    rq = false;
    var el = document.querySelector("[data-mjhome]"), on = !!(el && el.getClientRects().length && !el.closest("[hidden]"));
    if (on) {
      var c = window.MAJLIS_HOWTO && MAJLIS_HOWTO.color(el.getAttribute("data-mjhome"));
      if (c && root.style.getPropertyValue("--gc") !== c) root.style.setProperty("--gc", c);
      if (!bg) { bg = document.createElement("div"); bg.className = "mj-home-bg"; bg.setAttribute("aria-hidden", "true"); document.body.insertBefore(bg, document.body.firstChild); }
    }
    if (root.classList.contains("mj-at-home") !== on) root.classList.toggle("mj-at-home", on);
  }
  function queue() { if (!rq) { rq = true; (window.requestAnimationFrame || setTimeout)(sync); } }
  function watch() { sync(); try { new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }); } catch (e) {} window.addEventListener("hashchange", queue); }
  if (document.body) watch(); else document.addEventListener("DOMContentLoaded", watch);

  var SADU = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='14'%3E%3Crect width='72' height='14' fill='%23a8281f'/%3E%3Crect width='72' height='2' fill='%232a1d14'/%3E%3Crect y='12' width='72' height='2' fill='%232a1d14'/%3E%3Cpath d='M0 7 L9 3 L18 7 L9 11Z M36 7 L45 3 L54 7 L45 11Z' fill='%23fbf3e2'/%3E%3Cpath d='M18 7 L27 3 L36 7 L27 11Z M54 7 L63 3 L72 7 L63 11Z' fill='%23d4a22a'/%3E%3C/svg%3E\")";
  var css = document.createElement("style"); css.id = "mj-home-css";
  css.textContent = [
    /* الخلفية: الزخرفة تبقى على الأطراف، والوسط نور رملي هادي ورا الكلام، وشريط سدو منسوج تحت يقابل اللي فوق */
    ".mj-home-bg{display:none}",
    "html.mj-at-home .mj-home-bg{display:block;position:fixed;inset:0;z-index:-1;pointer-events:none;" +
      "background:radial-gradient(ellipse 62% 58% at 50% 48%,rgba(251,243,226,.94) 0,rgba(251,243,226,.78) 45%,rgba(251,243,226,0) 100%)," +
      "linear-gradient(180deg,rgba(42,29,20,0) 0,rgba(42,29,20,0) 82%,rgba(42,29,20,.07) 100%)}",
    "html.mj-at-home .mj-home-bg::after{content:'';position:absolute;left:0;right:0;bottom:0;height:14px;background:" + SADU + " 0 0/72px 14px;box-shadow:0 -2px 0 rgba(42,29,20,.3);opacity:.9}",
    "html[data-mode='dark'].mj-at-home .mj-home-bg{background:radial-gradient(ellipse 62% 58% at 50% 48%,rgba(56,46,36,.95) 0,rgba(56,46,36,.75) 45%,rgba(56,46,36,0) 100%)}",
    /* الترتيب: شعار ← عنوان ← سطر تعريف ← الزر الكبير ← صف الأزرار الثانية — بنفس المسافات بكل لعبة */
    ".mj-home:not([hidden]){display:flex!important;flex:1 1 auto!important;align-self:stretch;flex-direction:column;align-items:center;justify-content:center!important;text-align:center;gap:clamp(8px,1.7vh,22px)!important;min-height:0;padding-bottom:18px!important}",
    ".mj-home .mj-title{margin:0!important;line-height:1.05;font-size:clamp(46px,min(7.2vw,12vh),132px)!important}",
    ".mj-home .mj-title small{display:block;font-size:clamp(15px,min(1.45vw,2.6vh),30px)!important;margin-top:.45em!important;line-height:1.3}",
    /* الشعار فوق العنوان: نفس الارتفاع تقريباً بكل لعبة */
    ".mj-home .emoji-row.mj-emb{font-size:clamp(30px,6.4vh,74px)!important;gap:.3em}",
    ".mj-home .logo-star.mj-emb{width:clamp(58px,10.5vh,118px)!important}.mj-home .logo-star.mj-emb span{font-size:clamp(26px,5vh,52px)!important}",
    ".mj-home .logo.mj-emb span{width:clamp(44px,min(5.6vw,8.6vh),92px)!important;font-size:clamp(24px,min(3.2vw,5vh),52px)!important}",
    ".mj-home .mj-title::after{content:'';display:block;width:min(4.2em,60%);height:.13em;min-height:5px;margin:.22em auto 0;border-radius:99px;background:repeating-linear-gradient(90deg,var(--gc,#2f5d46) 0 .55em,var(--sd-gold,#d4a22a) .55em .75em,var(--gc,#2f5d46) .75em 1.3em,var(--sd-ink,#2a1d14) 1.3em 1.42em)}",
    ".mj-home .mj-title small::after,.mj-home .mj-title em::after{display:none}",
    ".mj-home .mj-sub{margin:0!important;max-width:min(36em,92vw);font-size:clamp(15px,min(1.35vw,2.5vh),28px)!important;font-weight:700;line-height:1.55;color:var(--sd-brown,#6b4a2f)!important}",
    "html[data-mode='dark'] .mj-home .mj-sub{color:#cdbb98!important}",
    ".mj-home .sadu{display:none!important}",
    "body .mj-acts{display:flex!important;flex-direction:column!important;align-items:center;gap:clamp(8px,1.5vh,18px)!important;margin:clamp(4px,1vh,14px) 0 0!important;width:auto!important;max-width:none!important}",
    /* الزر الكبير: لون اللعبة وحافة سدو منسوجة */
    "html:root body [data-mjhome] .btn.mj-cta{--b:var(--gc,#2f5d46);position:relative;overflow:hidden;min-width:min(9.5em,86vw);min-height:2.35em;padding:.32em 1.5em .42em!important;font-size:clamp(22px,min(2.5vw,4.4vh),50px)!important;font-weight:900;line-height:1.2;border:3px solid var(--sd-ink,#2a1d14)!important;border-radius:20px!important;background:var(--b)!important;color:#fff8ec!important;box-shadow:5px 5px 0 var(--dk-shadow,var(--sd-ink,#2a1d14))!important;text-shadow:0 2px 0 rgba(0,0,0,.25)}",
    "html:root body [data-mjhome] .btn.mj-cta::after{content:'';position:absolute;left:0;right:0;bottom:0;height:.2em;background:repeating-linear-gradient(90deg,rgba(0,0,0,.28) 0 .5em,var(--sd-gold,#d4a22a) .5em .72em,rgba(255,248,236,.55) .72em .86em,var(--sd-gold,#d4a22a) .86em 1.08em);pointer-events:none}",
    "html:root body [data-mjhome] .btn.mj-cta:disabled{filter:grayscale(.65);opacity:.6;box-shadow:none!important}",
    /* لعبة جديدة (لما فيه محفوظة): نفس العرض، فاتح بحافة بلون اللعبة */
    "html:root body [data-mjhome] .btn.mj-new{min-width:min(9.5em,86vw);min-height:2.1em;padding:.28em 1.4em!important;font-size:clamp(18px,min(1.9vw,3.4vh),38px)!important;font-weight:900;border:3px solid var(--sd-ink,#2a1d14)!important;border-radius:18px!important;background:var(--sd-cream,#fbf3e2)!important;color:var(--gc,#2f5d46)!important;box-shadow:4px 4px 0 var(--dk-shadow,var(--sd-ink,#2a1d14))!important}",
    "html[data-mode='dark']:root body [data-mjhome] .btn.mj-new{color:var(--sd-ink,#e2d4b8)!important}",
    /* الصف الثاني: طريقة اللعب + الإعدادات + … كلها نفس الطول */
    "body .mj-acts .mj-row{display:flex!important;flex-wrap:wrap;justify-content:center;align-items:stretch;gap:clamp(8px,1vw,16px)!important;margin:clamp(2px,.6vh,8px) 0 0!important}",
    "body .mj-acts .mj-row>.btn{margin:0!important;align-self:stretch!important;height:auto!important;min-height:clamp(46px,6vh,74px);padding-block:.25em!important;font-size:clamp(15px,min(1.35vw,2.5vh),27px)!important;border-radius:16px!important}",
    "html:root body [data-mjhome] .btn.mj-sec:not([hidden]){display:inline-flex!important;align-items:center;justify-content:center;gap:.35em;padding:.25em 1.1em!important;font-weight:900;border:3px solid var(--sd-ink,#2a1d14)!important;background:var(--sd-cream,#fbf3e2)!important;color:var(--sd-ink,#2a1d14)!important;box-shadow:3px 3px 0 var(--dk-shadow,var(--sd-ink,#2a1d14))!important}",
    ".mj-row>.mj-howbtn{--a:var(--gc)}",
    "html:root body [data-mjhome] .btn.mj-cta:focus-visible,html:root body [data-mjhome] .btn.mj-new:focus-visible,html:root body [data-mjhome] .btn.mj-sec:focus-visible{outline:4px solid var(--sd-gold,#d4a22a)!important;outline-offset:4px}",
    "@media (hover:hover){html:root body [data-mjhome] .btn.mj-cta:hover{filter:brightness(1.08)}html:root body [data-mjhome] .btn.mj-sec:hover,html:root body [data-mjhome] .btn.mj-new:hover{border-color:var(--gc,#2f5d46)!important}}",
    "html:root body [data-mjhome] .btn.mj-cta:active:not(:disabled),html:root body [data-mjhome] .btn.mj-new:active,html:root body [data-mjhome] .btn.mj-sec:active{transform:translate(3px,3px);box-shadow:1px 1px 0 var(--sd-ink,#2a1d14)!important}",
    /* جوال طولي: الأزرار بعرض مريح، والصف الثاني تحت بعض لو ما كفى */
    "@media (max-width:560px){.mj-home{gap:clamp(8px,1.6vh,16px)!important}html:root body [data-mjhome] .btn.mj-cta,html:root body [data-mjhome] .btn.mj-new{width:min(20em,86vw);font-size:clamp(20px,5.6vw,26px)!important}body .mj-acts .mj-row{width:min(100%,92vw)}body .mj-acts .mj-row>.btn{flex:1 1 0;min-width:0}body .mj-acts .mj-row>.mj-howbtn{flex:1 1 100%}}",
    /* جوال أفقي / شاشة قصيرة: نصغّر الشعار والعنوان عشان كل شي يكفي بدون نزول */
    "@media (max-height:520px){.mj-home{gap:6px!important;padding-bottom:16px!important}.mj-home .mj-emb{display:none!important}.mj-home .mj-title{font-size:clamp(28px,9vh,48px)!important}.mj-home .mj-title small{font-size:13px!important;margin-top:.2em!important}.mj-home .mj-title::after{margin-top:.12em}.mj-home .mj-sub{display:none!important}body .mj-acts{gap:6px!important;margin-top:2px!important}html:root body [data-mjhome] .btn.mj-cta{font-size:20px!important;min-height:2em;padding-block:.15em .3em!important}html:root body [data-mjhome] .btn.mj-new{font-size:17px!important}body .mj-acts .mj-row{margin-top:0!important}body .mj-acts .mj-row>.btn{min-height:40px;font-size:14px!important}}"
  ].join("");
  (document.head || root).appendChild(css);
  window.MAJLIS_HOME = { acts: acts };
})();

/* ---------------- 3) بوابة النقر المزدوج العامة (2.08) ----------------
 * خارج Couples (لها بوابتها البنيوية الخاصة ولا تحمّل هذا الملف):
 * دروع الألعاب القديمة ٣٠٠ms (ng-common transitionGuard / detail>1 /
 * حارس مكرك ٧٠٠ms) كانت تترك نقرة ثانية بعد 330–800ms بموضع الإصبع
 * نفسه تنفّذ إجراء الشاشة الجديدة (إيقاف يُستأنف، مزايدة تتكرر، سر
 * اللاعب التالي ينكشف، شراء/تصويت/حكم إجابة يتقدّم جولة زيادة).
 * البوابة هنا بهوية إجراء لا بمجرد مهلة أطول: كل تفعيل مقبول يُسجَّل
 * بهويته (اسم الإجراء + مؤهلاته: فريق/قيمة/نوع) وموضعه ووقت الحدث،
 * والنقرة التالية خلال ١١٠٠ms تُرفض فقط بإشارة بنيوية:
 *   ١) detail>1 (سلسلة نقر المتصفح)؛
 *   ٢) نفس العنصر أو نفس هوية الإجراء بعد إعادة الرسم (نقاط حكم +١،
 *      إيقاف/استئناف، مزايدة بنفس القيمة…)؛
 *   ٣) عنصر جديد بموضع الإصبع نفسه (≤٢٨px أو داخل مستطيله) — انتقال
 *      الشاشة تحت الإصبع؛
 *   ٤) ضغطة بدأت (pointerdown) قبل التفعيل السابق ووصلت نقرتها بعده؛
 *   ٥) سلسلة Enter/مسافة (ريموت) بلا تنقّل مقصود (سهم/Tab) بينهما،
 *      وتكرار مفتاح مضغوط؛
 * وفوقها أرضية ٣٠٠ms انتقال→انتقال لأي موضع.
 * (2.11/01) تصنيف حسب الإجراء/الشاشة: التنقّل الآمن (how/home/close/
 * data-remote-safe) لا يُرفض ولا يحجب ما بعده — كان «كيف نلعب؟» يُسجَّل
 * حاجبًا فتُبتلع «فهمت — يلا» الواقعة تحت الإصبع نفسه حتى ١١٠٠ms في
 * تعليمات متضاربة/المخرج. ونقرة لمس/ماوس مقصودة بموضع مختلف بوضوح
 * (>٧٢px وخارج مستطيل السابق) وإجراء مختلف تمرّ من ٤٠ms: الارتداد
 * الحقيقي يقع بنفس الموضع/الإجراء فيبقى محجوبًا (خصوصية/نقاط)،
 * والأرضية تبقى لسلاسل المفاتيح/الريموت بلا موضع. الرفض مرئي:
 * وميض إطار على الزر + dataset بسبب وسياق شاشة/جولة، لا صمت.
 * النقرة المرفوضة لا تُسجَّل فلا تمدّد النافذة: نقرة مقصودة بموضع
 * مختلف بعد ٣٠٠ms تعمل، وبعد النافذة يعمل كل شيء. إجراءات الاختيار
 * والإعدادات وأدوات التكرار المشروع (عدّادات، تنقّل، تبويبات، فحص
 * خانة عقار…) مستثناة من الرفض. النقرات البرمجية (detail=0 بلا مفتاح
 * حديث: استئناف/ريموت داخلي/اختبارات) تمرّ ولا تُسجَّل. */
(function () {
  "use strict";
  if (window.__majlisGate) return; window.__majlisGate = true;
  var WIN = 1100, FLOOR = 300, KEYWIN = 1000;
  var last = null, lastDown = null, lastKey = null, nav = false, lastEdit = 0;
  /* اختيار/إعدادات/أدوات: لا تُرفض أبداً (لكن بعضها يُسجَّل لأنه قد
     ينقل الشاشة، فالنقرة الحساسة تحت الإصبع بعده تُرفض بالموضع).
     وانتقالات التركيز التلقائي بالريموت (tocats/start/leave): الشاشة
     الجديدة تركّز زرها الأساسي بنفسها، فـOK التالية خلال ثانية قصدٌ
     مشروع لا ارتداد — رفضها بسلسلة المفتاح كان يبتلع ضغطة «اختاروا
     الفئات» و«يلا نبدأ» و«إيه، نطلع» في سين جيم (nav-remote بالهدوء).
     تبقى مسجّلة، فالضغطة الحساسة بعدها (فتح سؤال تحت الارتداد)
     تُرفض كالمعتاد، وleave لا يصلها الارتداد أصلًا لأن التركيز
     الابتدائي بنافذة الخروج على «نكمل اللعب» الآمن. */
  var EXEMPT = {};
  ("how howto home back settings setup menu gmenu qr report share copy sound music sfx mute fs fullscreen " +
   "close modal-close ov-close close-back backdrop sec cat look setcol setface team mode sm tab view follow " +
   "map map-show map-hide name-add name-del tadd tdel local-add local-del host-add-local host-add-ai " +
   "price-preset merge chain tile sel-player nudge yr-step per+ per- rounds+ rounds- pl+ pl- pg " +
   "brush color pin-undo clear gall gup gdn cedit bank-edit edit fav local-token host-token phone-token " +
   "cats-none cats-all cat-all fill chip rounds talk ask pickname len target playmode tocats start leave").split(" ").forEach(function (n) { EXEMPT[n] = 1; });
  /* أدوات تكرار/تصفح: لا تُرفض ولا تُسجَّل حتى لا تحجب قصداً بعدها.
     رقائق الإعدادات (chip/rounds/talk/ask/pickname/len/target/playmode)
     اختيار لا انتقال شاشة: تسجيلها كان يحجب «ابدأ» السريع بعدها بأرضية
     ٣٠٠ms (كسر بدء NG/برا/رتّبها عند النقر السريع المشروع) */
  var NORECORD = {};
  ("nudge yr-step per+ per- rounds+ rounds- pl+ pl- pg brush color pin-undo tile sel-player " +
   "tab view follow map map-show map-hide fav sound music sfx mute fs fullscreen " +
   "how howto home back chip rounds talk ask pickname len target playmode").split(" ")
    .forEach(function (n) { NORECORD[n] = 1; });
  var page = (location.pathname.split("/").pop() || "");
  function ident(el) {
    var name = "", qual = [];
    var act = el.getAttribute("data-act");
    if (act) {
      try {
        var o = JSON.parse(act);
        name = o.t || "act";
        Object.keys(o).sort().forEach(function (k) {
          if (k !== "t" && k !== "adjId" && k !== "uid" && k !== "id" && k !== "inner")
            qual.push(k + "=" + o[k]);
        });
        if (o.inner) qual.push("inner=" + (o.inner.t || ""));
      } catch (e) { name = "act"; qual.push(act); }
    } else {
      name = el.getAttribute("data-a") || el.getAttribute("data-ui") ||
        (el.hasAttribute("data-tile") ? "tile-move" : "") ||
        (el.hasAttribute("data-move") ? "move" : "") ||
        (el.hasAttribute("data-sc") ? "score-adj" : "") ||
        (el.hasAttribute("data-award") ? "award" : "") ||
        el.id || el.getAttribute("href") || el.tagName;
      ["data-v", "data-i", "data-type", "data-amt", "data-t", "data-id",
       "data-tile", "data-move", "data-sc", "data-award", "data-d"]
        .forEach(function (a) { if (el.hasAttribute(a)) qual.push(a + "=" + el.getAttribute(a)); });
      /* (P2-12) زر مجهول بلا data-a/id/href: هويته كانت BUTTON| فيُرفض أي
         زر مجهول ثانٍ كنقرة مزدوجة ولو بعيداً. الهوية الآن نص/aria-label/
         title + كلاس + سياق (أسلاف: id/كلاس/data، ونص الصف القصير،
         وترتيبه بين أزرار أبيه): «دخول» في صف أحمد غير «دخول» في صف
         سارة، وأيقونة فارغة في سياقين مختلفين إجراءان. ونفس الزر بعد
         إعادة رسم بنفس السياق يبقى نفسه. */
      if (name === el.tagName) {
        var lbl = (el.getAttribute("aria-label") || el.getAttribute("title") ||
                   el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
        if (lbl) qual.push("lbl=" + lbl);
        if (el.className && typeof el.className === "string") qual.push("cls=" + el.className.trim().split(/\s+/).slice(0, 3).join("."));
        var ctx = [], anc = el.parentElement;
        for (var d = 0; anc && anc !== document.body && d < 3; d++, anc = anc.parentElement) {
          var tok = anc.tagName.toLowerCase() + (anc.id ? "#" + anc.id : "");
          if (typeof anc.className === "string" && anc.className.trim())
            tok += "." + anc.className.trim().split(/\s+/).slice(0, 2).join(".");
          ["data-a", "data-ui", "data-mjpane", "role"].forEach(function (a) {
            if (anc.hasAttribute && anc.hasAttribute(a)) tok += "[" + a + "=" + anc.getAttribute(a) + "]";
          });
          ctx.push(tok);
          var at = (anc.textContent || "").replace(/\s+/g, " ").trim();
          if (at && at.length <= 60 && at !== lbl) ctx.push("txt=" + at.slice(0, 40));
        }
        if (ctx.length) qual.push("ctx=" + ctx.join(">"));
        if (el.parentElement) {
          var sibs = el.parentElement.querySelectorAll(":scope > button, :scope > a");
          for (var si = 0; si < sibs.length; si++) if (sibs[si] === el) { qual.push("idx=" + si); break; }
        }
      }
    }
    return { name: name, id: name + "|" + qual.join("&"), anon: name === el.tagName };
  }
  function exempt(el, name) {
    if (EXEMPT[name] || /^set-/.test(name)) return true;
    if (name === "add" && page !== "mzad.html") return true; /* إضافة لاعب لا إجابة مزاد */
    if (name === "undo" && page === "drawchain.html") return true; /* تراجع رسم */
    if (el.getAttribute("role") === "tab" || el.hasAttribute("aria-expanded")) return true;
    /* زر موسوم آمنًا للريموت (فهمت/تراجع) آمن للمس أيضًا، إلا المدمّر
       (leave/حذف) فيبقى بفحص الارتداد الموسّع أدناه */
    if (el.hasAttribute("data-remote-safe") &&
        !/^(leave|name-del|local-del|tdel)$/.test(name)) return true;
    if (el.closest && el.closest("#alaab-audio-ui,.ahop-btn,.ahop-panel,.majlis-pager,.fav-btn,.mjh-next,.mjh-prev")) return true;
    /* رقائق إعدادات تحمل صفة اختيار صريحة */
    var chip = ["data-format", "data-level", "data-timer", "data-cat", "data-tab",
                "data-dice", "data-set", "data-filter", "data-mode"];
    for (var i = 0; i < chip.length; i++) if (el.hasAttribute(chip[i])) return true;
    return false;
  }
  /* سياق الشاشة/الجولة: عنوان الشاشة + شارة الجولة إن وجدت — هوية
     الرفض تشمل أين حدث، فـ«التالي» بجولة غير «التالي» بجولة أخرى
     بالسجل، وإن بقي حجب الارتداد بنفس الموضع حمايةً للنقاط */
  function screenCtx(el) {
    var scope = (el.closest && el.closest("#app,main,section")) || document;
    var h = scope.querySelector && scope.querySelector("h1,h2,.ng-title,.title");
    var badge = document.querySelector(".badge,.ng-kicker,[data-round]");
    var s = ((h && h.textContent) || "") + "|" + ((badge && badge.textContent) || "");
    return s.replace(/\s+/g, " ").trim().slice(0, 60);
  }
  /* رفض مرئي لا صامت: وميض إطار ذهبي على الزر المرفوض (يحترم تقليل
     الحركة بوميض ثابت قصير) حتى يفهم اللاعب أن ضغطته وصلت وتُركت */
  var flashCss = false;
  function flash(el) {
    try {
      if (!flashCss) {
        flashCss = true;
        var st = document.createElement("style"); st.id = "mj-gate-css";
        st.textContent = ".mj-gate-flash{outline:4px solid #d4a22a!important;outline-offset:3px!important}" +
          "@media (prefers-reduced-motion:no-preference){.mj-gate-flash{animation:mjGateFlash .45s ease}" +
          "@keyframes mjGateFlash{0%{transform:scale(.96)}60%{transform:scale(1.03)}100%{transform:none}}}";
        (document.head || document.documentElement).appendChild(st);
      }
      el.classList.add("mj-gate-flash");
      setTimeout(function () { el.classList.remove("mj-gate-flash"); }, 480);
    } catch (err) {}
  }
  document.addEventListener("keydown", function (e) {
    if (/^Arrow/.test(e.key) || e.key === "Tab") nav = true;
    else if (e.key === "Enter" || e.key === " ")
      lastKey = { t: e.timeStamp, repeat: !!e.repeat };
  }, true);
  document.addEventListener("keyup", function (e) {
    if (e.key === " ") lastKey = { t: e.timeStamp, repeat: false };
  }, true);
  /* تعديل حقل بعد نقرة مقبولة = قصد إعادة إرسال (تصحيح تلميح مرفوض مثلًا):
     النقرة التالية لا تُبتلع كارتداد، والخطأ القديم يزول لحظة الكتابة
     بدل اتهام قيمة لم تعد بالحقل. ارتداد بلا كتابة بين النقرتين يبقى محجوبًا. */
  document.addEventListener("input", function (e) {
    lastEdit = e.timeStamp;
    var errs = document.querySelectorAll(".ng-err");
    for (var i = 0; i < errs.length; i++) if (errs[i].textContent) errs[i].textContent = "";
  }, true);
  document.addEventListener("pointerdown", function (e) {
    if (e.isPrimary === false) return;
    lastDown = { t: e.timeStamp, x: e.clientX, y: e.clientY };
  }, true);
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest && e.target.closest("button,a[href]");
    if (!el || el.disabled) return;
    var hasPos = e.detail > 0 || e.clientX !== 0 || e.clientY !== 0;
    var keySrc = !hasPos && lastKey && e.timeStamp - lastKey.t < 80;
    if (!hasPos && !keySrc) return; /* برمجية: تمرّ ولا تُسجَّل */
    var idn = ident(el), ex = exempt(el, idn.name);
    /* (P2-13) إعفاء leave/start/tocats وحذف الأسماء مبرَّر لسلاسل ريموت
       (تركيز تلقائي ثم OK مقصودة)، لا للمس: نقرة حساسة ثم leave/start أو
       حذف ثانٍ تحت الإصبع خلال النافذة تُفحص كأي إجراء (موضع/أرضية).
       وللخروج/حذف الأسماء باللمس منطقة ارتداد موسّعة: انحراف إصبع
       الارتداد أو انزلاق قائمة الحذف صفاً يجعل النقرة الثانية على بعد
       ٥٠–٦٠px من الأولى لا فوقها تماماً، فخلال ٦٥٠ms تُرفض إن وقعت
       ضمن ٧٢px أو مستطيل الزر+٢٤. نقرة بعيدة بوضوح (قصد) تمرّ،
       والمرفوضة لا تمدّد النافذة فإعادة المحاولة بعدها تعمل. start/
       tocats باللمس بالفحص العادي فقط: بدء سريع بموضع مختلف قصد مشروع،
       وارتداده بنفس الموضع محجوب أصلاً. Enter/ريموت بلا موضع: الإعفاء
       باقٍ كما هو (سلاسل سين جيم المقصودة ٦٦٧–٨٩٦ms). */
    if (ex && hasPos && /^(leave|start|tocats|name-del|local-del|tdel)$/.test(idn.name)) ex = false;
    var destructive = hasPos && /^(leave|name-del|local-del|tdel)$/.test(idn.name);
    if (!ex && last && lastEdit <= last.t) {
      var dt = e.timeStamp - last.t, reason = "";
      if (dt <= WIN) {
        var bothPos = hasPos && last.hasPos;
        var dx = bothPos ? e.clientX - last.x : 0, dy = bothPos ? e.clientY - last.y : 0;
        var dist2 = dx * dx + dy * dy, r = bothPos ? el.getBoundingClientRect() : null;
        var nearPos = bothPos && (dist2 <= 28 * 28 ||
          (last.x >= r.left - 8 && last.x <= r.right + 8 &&
           last.y >= r.top - 8 && last.y <= r.bottom + 8));
        var rebound = destructive && bothPos && dt <= 650 && (dist2 <= 72 * 72 ||
          (last.x >= r.left - 24 && last.x <= r.right + 24 &&
           last.y >= r.top - 24 && last.y <= r.bottom + 24));
        /* قصد واضح باللمس/الماوس: موضع مختلف بوضوح وإجراء مختلف
           وضغطة بدأت بعد التفعيل السابق — تمرّ من ٤٠ms بلا أرضية.
           الارتداد لا ينطبق عليه أيٌّ منها (نفس الموضع/الإجراء، أو
           ضغطة بدأت قبل) فيبقى محجوبًا حمايةً للخصوصية والنقاط. */
        var clearIntent = bothPos && dist2 > 72 * 72 && !nearPos &&
          idn.id !== last.id && !(lastDown && lastDown.t < last.t);
        /* (2.12/20 تكامل) استثناء «قصد مختلف بعد ٦٥٠ms» من 14 أُلغي:
           كسر عقد حماية النقر المزدوج الحاسمة (tier A): مزايدة→مزايدة
           وتحكيم→فتح وتخطي→فتح بنفس الموضع عند ~٨٠٠ms صارت تنفّذ
           الثانية. ضغطة الارتداد الحقيقية تبدأ أيضًا بعد السابق فلا
           تمييز موثوقًا. الحماية الكاملة ١١٠٠ms بنفس الموضع بعد إجراء
           حساس باقية؛ القصد بموضع مختلف بوضوح يمر (clearIntent)،
           وبنفس الموضع يمر بعد النافذة، وإدارة الغرفة/الصوت معفاة. */
        var deliberate = false;
        if (e.detail > 1 && !deliberate) reason = "detail";
        else if (el === last.el && !clearIntent) reason = "same-el";
        /* (P2-12) مجهول الهوية ولو تطابقت هويته النصية/السياقية: نقرة
           لمس بعيدة عن موضع الأولى قصدٌ لا ارتداد (الارتداد يقع بنفس
           الموضع فيُحجب بـsame-pos)، فلا يسبق same-action فحصَ الموضع.
           بالمفاتيح (ريموت) يبقى same-action/key-chain حارساً.
           (2.11) ونفس الإجراء المعروف بموضع بعيد بعد الأرضية قصدٌ
           أيضًا (التالي بجولة جديدة بموضع آخر)، لا ارتداد. */
        else if (idn.id === last.id && !(bothPos && !nearPos && (idn.anon || dt >= FLOOR)))
          reason = "same-action";
        else if (rebound) reason = "rebound-destructive";
        /* موضع الإصبع نفسه يحجب فقط بعد إجراء حساس؛ بعد تنقّل آمن
           مسجَّل (إعدادات/إغلاق) النقرة التالية قصد لا ارتداد سر */
        else if (nearPos && last.sensitive && !deliberate) reason = "same-pos";
        else if (bothPos && last.sensitive && lastDown && lastDown.t < last.t && e.timeStamp - lastDown.t <= WIN)
          reason = "down-before";
        else if (keySrc && last.key && !nav && dt <= KEYWIN) reason = "key-chain";
        else if (keySrc && lastKey.repeat && dt <= KEYWIN) reason = "key-repeat";
        else if (dt < FLOOR && last.sensitive && !clearIntent) reason = "floor";
      }
      if (reason) {
        e.preventDefault(); e.stopImmediatePropagation();
        flash(el);
        try { document.documentElement.dataset.mjGateReject =
          idn.name + ":" + reason + ":" + Math.round(dt) + ":" + screenCtx(el); } catch (err) {}
        return; /* لا تسجيل: النافذة لا تتمدد */
      }
    }
    if (ex && (NORECORD[idn.name] ||
        (el.closest && el.closest("#alaab-audio-ui,.ahop-btn,.ahop-panel,.majlis-pager,.fav-btn,.mjh-next,.mjh-prev"))))
      return;
    last = { t: e.timeStamp, x: e.clientX, y: e.clientY, hasPos: hasPos,
             el: el, id: idn.id, name: idn.name, anon: !!idn.anon,
             sensitive: !ex, key: !!keySrc, ctx: screenCtx(el) };
    nav = false;
  }, true);
})();
