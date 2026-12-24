/* «ألعاب» — الكتالوج الواحد: فلترة بعدد الأشخاص، مفضلة محفوظة، اقتراح،
   ولعب حر بقائمة متتابعة. البطولة زر وضع فوق الكتالوج (منطقها في index). */
(function () {
  "use strict";
  var META = {
    mak: { c: ["1", "2", "many"], p: "👥 ١–٦ فرق", d: "📺 شاشة وحدة" },
    kh: { c: ["2", "many"], p: "👥 ٢–١٦", d: "📺📱 أي جهاز" },
    hf: { c: ["1", "2", "many"], p: "👥 واحد فأكثر", d: "📺 شاشة وحدة" },
    hu: { c: ["2", "many"], p: "👥 فريقان", d: "📺+📱 شاشة وجرس جوال" },
    sw: { c: ["2", "many"], p: "👥 فريقان فأكثر", d: "📺+📱 شاشة وجوالات" },
    sj: { c: ["2", "many"], p: "👥 ٢–٤ فرق", d: "📺+📱 شاشة وجوالات" },
    cn: { c: ["2", "many"], p: "👥 ٢ ثنائي / ٤+ فريقان", d: "📺+📱 جوالات أو شاشة" },
    wsh: { c: ["2", "many"], p: "👥 اثنان فأكثر", d: "📺+📱 تلفزيون وجوالات" },
    br: { c: ["many"], p: "👥 ٣–١٠", d: "📱 جهاز واحد يتنقّل" },
    jw: { c: ["2", "many"], p: "👥 اثنان فأكثر", d: "📺+📱 شاشة وجوالات" },
    maf: { c: ["many"], p: "👥 ٥ فأكثر", d: "📱 جوالات + شاشة اختيارية" },
    cp: { c: ["2"], p: "👥 شخصان", d: "📱 جهاز / جهازان" },
    rt: { c: ["1", "2", "many"], p: "👥 ١–٦ فرق", d: "📺 شاشة وحدة" },
    wv: { c: ["many"], p: "👥 فريقان", d: "📱 جهاز واحد يتنقّل" },
    aq: { c: ["many"], p: "👥 ٣–١٠", d: "📱 جهاز واحد يتنقّل" },
    hn: { c: ["many"], p: "👥 ٣–٨ تعاونية صافية", d: "📱 جهاز واحد يتنقّل" },
    dc: { c: ["many"], p: "👥 ٤–٦", d: "📱 جهاز واحد يتنقّل" },
    bm: { c: ["many"], p: "👥 ٣–٨ تجار", d: "📱 جهاز واحد يتنقّل" },
    nh: { c: ["2", "many"], p: "👥 ٢–٨", d: "📱 جهاز واحد يتنقّل" }
  };
  /* ألعاب المباراة الـ11 + الكاملة: إدخال صريح لكل بطاقة (META مصدر الحقيقة الواحد) */
  ["mk-reveal", "mk-warret", "mk-impossible",
   "mk-telepathy", "mk-distribute", "mk-trust", "mk-izhalni", "mk-silent", "mk-full"]
    .forEach(function (id) { META[id] = { c: ["many"], p: "👥 ٤ (٢ ضد ٢)", d: "📺+📱 مضيف وجوالات / جهاز واحد" }; });
  function meta(a) { var g = a.getAttribute("data-g") || ""; return META[g] || { c: ["2", "many"], p: "👥 جماعية", d: "📺📱" }; }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var grid = document.querySelector(".games");
  if (!grid) return;
  /* لوحة التحكم: لقطة الكتالوج + إخفاء المعطّل/المحذوف محليًا قبل أي لفّ أو فلترة */
  if (window.ALAAB_CATALOG_STATE) {
    ALAAB_CATALOG_STATE.saveSnapshot([].slice.call(grid.querySelectorAll("a.game")).map(function (a) {
      return { id: a.getAttribute("data-g") || a.getAttribute("href"),
        name: ((a.querySelector("h2") || {}).textContent || "").trim(), href: a.getAttribute("href") };
    }));
    [].slice.call(grid.querySelectorAll("a.game")).forEach(function (a) {
      if (ALAAB_CATALOG_STATE.isHidden(a.getAttribute("data-g") || a.getAttribute("href"))) a.remove();
    });
  }
  var favs = load("alaab_favs", []); if (!Array.isArray(favs)) favs = [];
  var FAV_MIG = { cpo: "cp", "mk-oskari": "mk-silent", "mk-shafra": "cn", "mk-who": "mak" };
  favs = favs.map(function (id) { return FAV_MIG[id] || id; })
    .filter(function (id, i, a) { return typeof id === "string" && id !== "enc" && a.indexOf(id) === i; });
  var queue = load("alaab_queue", []); if (!Array.isArray(queue)) queue = [];
  var filter = load("alaab_filter", "all");
  var queueMode = false, queueAt = load("alaab_queue_at", -1);
  var queueCur = load("alaab_queue_cur", -1); // خانة تُلعب الحين (أو تنتظر اختيار نمطها)
  if (!(queueCur >= 0 && queueCur < queue.length)) queueCur = -1;
  var queueWasCur = queueCur;
  if (queueCur >= 0) queueAt = queueCur; // إعادة تحميل أثناء لعبة القائمة: نرجع لنفس الخانة لا من الأول ولا نتخطاها
  queueCur = -1;
  if (!(queueAt >= 0 && queueAt < queue.length)) queueAt = -1;
  function saveQueue() { save("alaab_queue", queue); save("alaab_queue_at", queueAt); save("alaab_queue_cur", queueCur); }

  /* لفّ كل بطاقة: زر قلب مستقل + سطر عدد/جهاز + زر لعب ظاهر */
  var cards = [].slice.call(grid.querySelectorAll("a.game"));
  var HREF_MIG = { "couples-online.html": "couples.html",
    "makrak.html?game=oskari&rounds=3": "makrak.html?game=silent&rounds=3",
    "makrak.html?game=shafra&rounds=3": "codenames.html",
    "makrak.html?game=who&rounds=3": "min-akoon.html" };
  var knownHrefs = {}; cards.forEach(function (a) { knownHrefs[a.getAttribute("href")] = 1; });
  queue = queue.map(function (h) { return HREF_MIG[h] || h; })
    .filter(function (h) { return typeof h === "string" && knownHrefs[h]; });
  if (queueAt >= queue.length) queueAt = -1;
  cards.forEach(function (a) {
    var m = meta(a), id = a.getAttribute("data-g") || a.getAttribute("href");
    a.setAttribute("data-cats", m.c.join(" "));
    var metaRow = document.createElement("span"); metaRow.className = "card-meta";
    metaRow.innerHTML = "<span>" + m.p + "</span><span>" + m.d + "</span>";
    var play = document.createElement("span"); play.className = "play-pill"; play.textContent = "▶ العب";
    a.appendChild(metaRow); a.appendChild(play);
    var wrap = document.createElement("div"); wrap.className = "card-wrap"; wrap.setAttribute("data-card", id);
    a.parentNode.insertBefore(wrap, a); wrap.appendChild(a);
    var fav = document.createElement("button");
    fav.type = "button"; fav.className = "fav-btn"; fav.setAttribute("data-fav", id);
    var name = (a.querySelector("h2") || {}).textContent || id;
    fav.setAttribute("aria-label", "مفضلة: " + name.trim());
    wrap.appendChild(fav);
  });
  var empty = document.createElement("p"); empty.className = "cat-empty"; empty.hidden = true;
  empty.textContent = "ما فيه ألعاب هنا بعد — اضغطوا القلب ❤️ على أي بطاقة وتطلع بالمفضلة.";
  grid.appendChild(empty);

  function paintFavs() {
    [].forEach.call(grid.querySelectorAll(".fav-btn"), function (b) {
      var on = favs.indexOf(b.getAttribute("data-fav")) >= 0;
      b.setAttribute("aria-pressed", String(on)); b.textContent = on ? "♥" : "♡";
      b.title = on ? "إزالة من المفضلة" : "إضافة للمفضلة";
    });
  }
  function visibleCards() {
    return cards.filter(function (a) { return !a.parentNode.hidden; });
  }
  var note = document.getElementById("catnote");
  function suggestText() {
    var vis = visibleCards();
    if (!vis.length) return filter === "fav" ? "المفضلة فاضية — القلب على البطاقة يحفظها هنا." : "";
    var pick = vis.filter(function (a) { return favs.indexOf(a.getAttribute("data-g")) >= 0; })[0] ||
      vis.filter(function (a) { return a.querySelector(".rec-pick"); })[0] || vis[0];
    var nm = pick.querySelector("h2").textContent.trim();
    var who = { "1": "لشخص واحد", "2": "لشخصين", many: "لأكثر من اثنين / فرق", fav: "من مفضلتكم", all: "لليوم" }[filter] || "";
    return "اقتراحنا " + who + ": <b>" + nm + "</b> · " + vis.length + " لعبة ظاهرة";
  }
  function applyFilter(f) {
    filter = f; save("alaab_filter", f);
    [].forEach.call(document.querySelectorAll("[data-filter]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-filter") === f));
    });
    cards.forEach(function (a) {
      var show = f === "all" ? true : f === "fav" ? favs.indexOf(a.getAttribute("data-g")) >= 0
        : (" " + a.getAttribute("data-cats") + " ").indexOf(" " + f + " ") >= 0;
      a.parentNode.hidden = !show;
    });
    empty.hidden = visibleCards().length > 0;
    if (note) note.innerHTML = suggestText();
    var act = document.activeElement;
    if (act && act.closest && act.closest(".card-wrap[hidden]")) {
      var fb = document.querySelector('[data-filter="' + f + '"]'); if (fb) fb.focus();
    }
  }
  document.querySelector(".cat-bar").addEventListener("click", function (e) {
    var b = e.target.closest("[data-filter]"); if (b) applyFilter(b.getAttribute("data-filter"));
  });
  grid.addEventListener("click", function (e) {
    var card = e.target.closest("a.game");
    if (card && !queueMode && !e.target.closest(".fav-btn") && window.ALAAB_STATS)
      ALAAB_STATS.event(card.getAttribute("data-g") || card.getAttribute("href"), "open");
    var fav = e.target.closest(".fav-btn");
    if (fav) {
      var id = fav.getAttribute("data-fav"), i = favs.indexOf(id);
      if (i >= 0) favs.splice(i, 1); else favs.push(id);
      save("alaab_favs", favs); paintFavs(); applyFilter(filter);
      return;
    }
  });

  /* اقتراح عشوائي من الظاهر */
  var sugBtn = document.getElementById("suggestbtn");
  if (sugBtn) sugBtn.addEventListener("click", function () {
    var vis = visibleCards(); if (!vis.length) return;
    var a = vis[Math.floor(Math.random() * vis.length)];
    [].forEach.call(grid.querySelectorAll(".card-wrap.suggested"), function (w) { w.classList.remove("suggested"); });
    a.parentNode.classList.add("suggested");
    var rm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    a.scrollIntoView({ block: "center", behavior: rm ? "auto" : "smooth" }); a.focus();
    if (note) note.innerHTML = "🎲 جرّبوا: <b>" + a.querySelector("h2").textContent.trim() + "</b>";
  });

  /* لعب حر: قائمة متتابعة — وضع اختيار، ثم تشغيل بالترتيب */
  var qBtn = document.getElementById("queuebtn"), qBar = document.getElementById("queuebar");
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function cardOf(href) { return cards.filter(function (a) { return a.getAttribute("href") === href; })[0] || null; }
  function nameOf(href) { var a = cardOf(href); return a ? a.querySelector("h2").textContent.trim() : href; }
  var queuePlaying = false;
  function paintQueue(msg, force) {
    if (!qBar) return;
    var on = force || queueMode || queue.length > 0 || queueAt >= 0;
    qBar.className = "queue-bar" + (on ? " on" : "");
    if (!on) { qBar.innerHTML = ""; return; }
    var h = "<span>" + (msg || (queueMode ? "🎮 وضع قائمة اللعب: اضغطوا البطاقات بالترتيب" : "🎮 قائمة اللعب")) + "</span>";
    h += queue.map(function (href, i) {
      return '<span class="q-chip">' + (i + 1) + ". " + esc(nameOf(href)) +
        '<button type="button" data-qdup="' + i + '" aria-label="تكرار ' + esc(nameOf(href)) + '">+</button>' +
        '<button type="button" data-qdel="' + i + '" aria-label="حذف ' + esc(nameOf(href)) + '">✕</button></span>';
    }).join("");
    if (queuePlaying) h += "<span>🎮 تلعبون الحين…</span>";
    else if (queueAt >= 0 && queueAt < queue.length)
      h += '<button type="button" class="cat-btn" data-qnext="1">▶ التالية: ' + esc(nameOf(queue[queueAt])) + "</button>";
    else if (queue.length)
      h += '<button type="button" class="cat-btn" data-qstart="1">▶ ابدأوا القائمة</button>';
    if (queue.length) h += '<button type="button" class="cat-btn" data-qclear="1">مسح</button>';
    qBar.innerHTML = h;
  }
  var pendingQueueIdx = -1; // خانة قائمة فتحت اختيار نمط ولسا ما اختير/أُلغي
  function openHref(href, idx) {
    var a = cardOf(href); if (!a) return;
    if (idx != null && a.hasAttribute("data-modes") && modeDlg) pendingQueueIdx = idx;
    a.click();
  }
  if (qBtn) qBtn.addEventListener("click", function () {
    queueMode = !queueMode; qBtn.setAttribute("aria-pressed", String(queueMode)); paintQueue();
  });
  grid.addEventListener("click", function (e) {
    if (!queueMode) return;
    var a = e.target.closest("a.game"); if (!a || e.target.closest(".fav-btn")) return;
    e.preventDefault(); e.stopPropagation();
    var href = a.getAttribute("href"), i = queue.indexOf(href);
    if (i >= 0) queue.splice(i, 1); else queue.push(href);
    saveQueue(); paintQueue();
  }, true);
  if (qBar) qBar.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-qdup")) { var di = +b.getAttribute("data-qdup"); queue.splice(di + 1, 0, queue[di]); if (queueAt > di) queueAt++; if (queueCur > di) queueCur++; saveQueue(); paintQueue(); }
    else if (b.hasAttribute("data-qdel")) { var qi = +b.getAttribute("data-qdel"); queue.splice(qi, 1); if (queueAt > qi) queueAt--; if (queueCur > qi) queueCur--; else if (queueCur === qi) queueCur = -1; if (queueAt >= queue.length) queueAt = -1; saveQueue(); paintQueue(); }
    else if (b.hasAttribute("data-qclear")) { queue = []; queueAt = -1; queueCur = -1; queuePlaying = false; pendingQueueIdx = -1; saveQueue(); paintQueue(); }
    else if (b.hasAttribute("data-qstart")) {
      queueMode = false; if (qBtn) qBtn.setAttribute("aria-pressed", "false");
      queueCur = 0; var href = queue[0]; queueAt = 1; queuePlaying = true; saveQueue(); paintQueue("🎮 تلعبون الحين: " + nameOf(href)); openHref(href, 0);
    } else if (b.hasAttribute("data-qnext")) {
      var qi2 = queueAt, h2 = queue[qi2]; queueCur = qi2; queueAt = qi2 + 1; queuePlaying = true; saveQueue(); paintQueue("🎮 تلعبون الحين: " + nameOf(h2)); openHref(h2, qi2);
    }
  });
  /* رجوع من لعبة القائمة: اعرض التالية */
  var play = document.getElementById("play");
  if (play && window.MutationObserver) new MutationObserver(function () {
    /* الرجوع يقدّم القائمة فقط لو اللعبة اللي انقفلت هي لعبة القائمة الجارية؛
       لعبة غريبة أثناء قائمة محفوظة لا تمسّ موضعها */
    if (play.hidden && queuePlaying) {
      queuePlaying = false; queueCur = -1;
      if (queueAt < queue.length) { saveQueue(); paintQueue("✅ خلصتوا — جاهزين للتالية؟"); }
      else { queueAt = -1; queue = []; saveQueue(); paintQueue("🏁 خلصت قائمة اللعب!", true); }
    }
  }).observe(play, { attributes: true, attributeFilter: ["hidden"] });

  var modeDlg = document.getElementById("modedlg");
  grid.addEventListener("click", function (e) {
    if (queueMode || e.target.closest(".fav-btn")) return;
    var a = e.target.closest("a.game[data-modes]"); if (!a || !modeDlg) return;
    e.preventDefault(); e.stopPropagation();
    var modes = a.getAttribute("data-modes").split(";").map(function (m) { var i = m.lastIndexOf("|"); return { label: m.slice(0, i), href: m.slice(i + 1) }; });
    modeDlg.innerHTML = "<h2>" + esc(a.querySelector("h2").textContent.trim()) + " — اختاروا النمط</h2>" +
      '<div class="cat-row">' + modes.map(function (m) {
        return '<button type="button" class="cat-btn mode" data-mode-href="' + esc(m.href) + '">' + esc(m.label) + "</button>";
      }).join("") + '<button type="button" class="cat-btn" data-mode-close="1">رجوع</button></div>';
    modeDlg.hidden = false;
    var first = modeDlg.querySelector("[data-mode-href]"); if (first) first.focus();
  }, true);
  if (modeDlg) modeDlg.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    modeDlg.hidden = true;
    if (b.hasAttribute("data-mode-href")) {
      var href = b.getAttribute("data-mode-href");
      pendingQueueIdx = -1; // اختير النمط: خانة القائمة صارت تُلعب فعلاً
      if (window.__alaabOpenGame) window.__alaabOpenGame(href); else location.href = href;
    } else if (pendingQueueIdx >= 0) {
      /* إلغاء النمط من القائمة: الخانة ما انلعبت، نرجّع الموضع لها بدل
         تعليق الشريط على «تلعبون الحين» بلا زر تالية */
      queueAt = pendingQueueIdx; queueCur = -1; queuePlaying = false; pendingQueueIdx = -1;
      saveQueue(); paintQueue("🎮 قائمة اللعب — اختاروا النمط متى ما جاهزين");
    }
  });
  /* إعادة تحميل والرابط يعيد فتح لعبة القائمة الجارية (#play=…): رجوعها
     يقدّم القائمة كأن الانقطاع ما صار */
  if (queueWasCur >= 0 && queueWasCur < queue.length) {
    var hm = /^#play=([\w.-]+\.html(?:\?[\w=&-]+)?)$/.exec(location.hash), card0 = cardOf(queue[queueWasCur]);
    var modes0 = card0 && card0.getAttribute("data-modes") ? card0.getAttribute("data-modes").split(";").map(function (m) { return m.slice(m.lastIndexOf("|") + 1); }) : [];
    if (hm && (hm[1] === queue[queueWasCur] || modes0.indexOf(hm[1]) >= 0)) {
      queueCur = queueWasCur; queueAt = queueWasCur + 1; queuePlaying = true; saveQueue();
    }
  }
  paintFavs(); applyFilter(["all", "1", "2", "many", "fav"].indexOf(filter) >= 0 ? filter : "all");
  paintQueue(queuePlaying ? "🎮 تلعبون الحين: " + nameOf(queue[queueCur])
    : queueAt >= 0 && queueAt < queue.length ? "🎮 قائمة لعب محفوظة — كمّلوا من وين وقفتوا" : undefined);
  window.__alaabCatalog = { favs: function () { return favs.slice(); }, queue: function () { return queue.slice(); },
    filter: function () { return filter; }, setFilter: applyFilter, cards: cards.length,
    metaIds: Object.keys(META), queueAt: function () { return queueAt; } };
})();
