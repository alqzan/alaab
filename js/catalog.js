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
  /* قائمة اللعب الحر (2.05): التقدّم مربوط بحدث انتهاء فعلي موحّد مع البطولة
     والمنظّم (__alaabFinish في index) — الخروج المبكر لا يُحتسب إكمالاً.
     queueCur خانة جارية/معلّقة بعد خروج مبكر، queueAt اللي بعدها،
     queueFin وصل حدث انتهاء الجارية، queueOpen الرابط كما فُتح فعلاً
     (نمط مختار قد يختلف عن بطاقة القائمة). الكل محفوظ لإعادة التحميل. */
  var queueMode = false, queueAt = load("alaab_queue_at", -1);
  var queueCur = load("alaab_queue_cur", -1);
  var queueFin = load("alaab_queue_fin", false) === true;
  var queueOpen = load("alaab_queue_open", "");
  if (typeof queueOpen !== "string") queueOpen = "";
  var queuePlaying = false, queueEarly = false, queueLast = -1, queueWatch = null;
  if (!(queueCur >= 0 && queueCur < queue.length)) { queueCur = -1; queueFin = false; queueOpen = ""; }
  if (queueCur >= 0) queueAt = queueCur + 1; // خانة معلّقة: اللي بعدها ثابت مهما كان المحفوظ
  if (!(queueAt >= 0 && queueAt <= queue.length)) queueAt = -1;
  function saveQueue() {
    save("alaab_queue", queue); save("alaab_queue_at", queueAt); save("alaab_queue_cur", queueCur);
    save("alaab_queue_fin", queueFin); save("alaab_queue_open", queueOpen);
  }

  /* لفّ كل بطاقة: زر قلب مستقل + سطر عدد/جهاز + زر لعب ظاهر */
  var cards = [].slice.call(grid.querySelectorAll("a.game"));
  var HREF_MIG = { "couples-online.html": "couples.html",
    "makrak.html?game=oskari&rounds=3": "makrak.html?game=silent&rounds=3",
    "makrak.html?game=shafra&rounds=3": "codenames.html",
    "makrak.html?game=who&rounds=3": "min-akoon.html" };
  var knownHrefs = {}; cards.forEach(function (a) { knownHrefs[a.getAttribute("href")] = 1; });
  queue = queue.map(function (h) { return HREF_MIG[h] || h; })
    .filter(function (h) { return typeof h === "string" && knownHrefs[h]; });
  if (queueCur >= queue.length) { queueCur = -1; queueFin = false; queueOpen = ""; }
  if (queueAt > queue.length) queueAt = -1;
  if (queueCur >= 0) queueAt = queueCur + 1;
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

  /* لعب حر: قائمة متتابعة — وضع اختيار، ثم تشغيل بالترتيب.
     التقدّم بعد كل لعبة مربوط بحدث انتهاء فعلي (__alaabFinish الموحّد مع
     البطولة والمنظّم): إن خلصت فعلاً عرضنا التالية (مع إعادة/إنهاء)، وإن
     خرجوا قبل النهاية بقينا على نفس الخانة بخيارات صريحة: استكمال /
     تخطي / إعادة القائمة من الأول / إنهاء القائمة. الخروج وحده لا يقدّم. */
  var qBtn = document.getElementById("queuebtn"), qBar = document.getElementById("queuebar");
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function cardOf(href) { return cards.filter(function (a) { return a.getAttribute("href") === href; })[0] || null; }
  function nameOf(href) { var a = cardOf(href); return a ? a.querySelector("h2").textContent.trim() : href; }
  function paintQueue(msg, force) {
    if (!qBar) return;
    var on = force || queueMode || queue.length > 0 || queueAt >= 0;
    qBar.className = "queue-bar" + (on ? " on" : "");
    if (!on) { qBar.innerHTML = ""; return; }
    var def = queueMode ? "🎮 وضع قائمة اللعب: اضغطوا البطاقات بالترتيب"
      : queuePlaying ? "🎮 تلعبون الحين: " + nameOf(queue[queueCur])
      : queueEarly && queueCur >= 0 ? "↩️ خرجتوا من «" + nameOf(queue[queueCur]) + "» قبل ما تخلص — ما احتسبناها. لسّا دورها (" + (queueCur + 1) + "/" + queue.length + ")"
      : queueAt >= 0 && queueAt < queue.length ? "🎮 قائمة اللعب — التالية (" + (queueAt + 1) + "/" + queue.length + ")"
      : "🎮 قائمة اللعب";
    var h = "<span>" + esc(msg || def) + "</span>";
    h += queue.map(function (href, i) {
      return '<span class="q-chip">' + (i + 1) + ". " + esc(nameOf(href)) +
        '<button type="button" data-qdup="' + i + '" aria-label="تكرار ' + esc(nameOf(href)) + '">+</button>' +
        '<button type="button" data-qdel="' + i + '" aria-label="حذف ' + esc(nameOf(href)) + '">✕</button></span>';
    }).join("");
    if (queuePlaying) h += "<span>🎮 تلعبون الحين…</span>";
    else if (queueEarly && queueCur >= 0) {
      h += '<button type="button" class="cat-btn" data-qresume="1">▶ أكملوها</button>' +
        '<button type="button" class="cat-btn" data-qskip="1">⏭ تخطّوها</button>' +
        '<button type="button" class="cat-btn" data-qreplay="1">🔁 إعادة القائمة من الأول</button>' +
        '<button type="button" class="cat-btn" data-qend="1">إنهاء القائمة</button>';
    } else if (queueAt >= 0 && queueAt < queue.length) {
      h += '<button type="button" class="cat-btn" data-qnext="1">▶ التالية: ' + esc(nameOf(queue[queueAt])) + "</button>";
      if (queueLast >= 0 && queueLast === queueAt - 1)
        h += '<button type="button" class="cat-btn" data-qagain="1">🔁 إعادة «' + esc(nameOf(queue[queueLast])) + '»</button>';
      h += '<button type="button" class="cat-btn" data-qend="1">إنهاء القائمة</button>';
    } else if (queue.length) {
      h += '<button type="button" class="cat-btn" data-qstart="1">▶ ابدأوا القائمة</button>' +
        '<button type="button" class="cat-btn" data-qclear="1">مسح</button>';
    }
    qBar.innerHTML = h;
  }
  function stopWatch() { if (queueWatch) { queueWatch.stop(); queueWatch = null; } }
  function armWatch(href) {
    queueOpen = href; stopWatch();
    if (window.__alaabFinish) queueWatch = window.__alaabFinish.watch(href, function () {
      if (queueCur >= 0 && queuePlaying) { queueFin = true; saveQueue(); }
    });
    saveQueue();
  }
  var pendingQueueIdx = -1; // خانة قائمة فتحت اختيار نمط ولسا ما اختير/أُلغي
  function openHref(href, idx) {
    var a = cardOf(href); if (!a) return;
    if (idx != null && a.hasAttribute("data-modes") && modeDlg) pendingQueueIdx = idx;
    else if (idx != null) armWatch(href);
    a.click();
  }
  /* تشغيل خانة: exactHref لاستكمال نفس النمط المفتوح سابقاً بلا إعادة اختيار */
  function launchQueue(idx, exactHref) {
    if (!(idx >= 0 && idx < queue.length)) return;
    queueMode = false; if (qBtn) qBtn.setAttribute("aria-pressed", "false");
    queueCur = idx; queueAt = idx + 1; queueFin = false; queueEarly = false;
    queuePlaying = true; queueLast = -1; saveQueue();
    paintQueue("🎮 تلعبون الحين: " + nameOf(queue[idx]));
    if (exactHref) { /* استكمال: نفس الرابط المفتوح سابقاً ولو ساوى رابط البطاقة (نمط افتراضي) */
      armWatch(exactHref);
      if (window.__alaabOpenGame) window.__alaabOpenGame(exactHref); else location.href = exactHref;
    } else openHref(queue[idx], idx);
  }
  function endQueue(msg) {
    stopWatch(); queue = []; queueAt = -1; queueCur = -1; queueFin = false;
    queueOpen = ""; queuePlaying = false; queueEarly = false; queueLast = -1; pendingQueueIdx = -1;
    saveQueue(); paintQueue(msg, !!msg);
  }
  /* خانة خلصت فعلاً (حدث انتهاء): تقدّم واحد، أو ختام القائمة */
  function queueAdvance() {
    var doneIdx = queueCur, doneName = nameOf(queue[doneIdx]);
    queueLast = doneIdx; queueCur = -1; queueFin = false; queueOpen = "";
    queuePlaying = false; queueEarly = false;
    if (queueAt < queue.length) { saveQueue(); paintQueue("✅ خلصتوا «" + doneName + "» — جاهزين للتالية؟"); }
    else endQueue("🏁 خلصت قائمة اللعب!");
  }
  if (qBtn) qBtn.addEventListener("click", function () {
    queueMode = !queueMode; qBtn.setAttribute("aria-pressed", String(queueMode)); paintQueue();
  });
  grid.addEventListener("click", function (e) {
    if (!queueMode) return;
    var a = e.target.closest("a.game"); if (!a || e.target.closest(".fav-btn")) return;
    e.preventDefault(); e.stopPropagation();
    var href = a.getAttribute("href"), i = queue.indexOf(href);
    if (i >= 0) {
      queue.splice(i, 1);
      if (queueAt > i) queueAt--;
      if (queueCur > i) queueCur--;
      else if (queueCur === i) { queueCur = -1; queueEarly = false; queueFin = false; queueOpen = ""; }
      if (queueLast > i) queueLast--; else if (queueLast === i) queueLast = -1;
    } else queue.push(href);
    saveQueue(); paintQueue();
  }, true);
  if (qBar) qBar.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-qdup")) {
      var di = +b.getAttribute("data-qdup"); queue.splice(di + 1, 0, queue[di]);
      if (queueAt > di) queueAt++; if (queueCur > di) queueCur++; if (queueLast > di) queueLast++;
      saveQueue(); paintQueue();
    } else if (b.hasAttribute("data-qdel")) {
      var qi = +b.getAttribute("data-qdel"); queue.splice(qi, 1);
      if (queueAt > qi) queueAt--;
      if (queueCur > qi) queueCur--;
      else if (queueCur === qi) { queueCur = -1; queueEarly = false; queueFin = false; queueOpen = ""; }
      if (queueLast > qi) queueLast--; else if (queueLast === qi) queueLast = -1;
      if (queueAt > queue.length) queueAt = -1;
      if (!queue.length) { endQueue(); return; }
      if (queueCur < 0 && queueAt >= queue.length) { endQueue("🏁 خلصت قائمة اللعب!"); return; }
      saveQueue(); paintQueue();
    }
    else if (b.hasAttribute("data-qclear") || b.hasAttribute("data-qend")) endQueue();
    else if (b.hasAttribute("data-qstart")) launchQueue(0);
    else if (b.hasAttribute("data-qnext")) launchQueue(queueAt);
    else if (b.hasAttribute("data-qresume")) launchQueue(queueCur, queueOpen);
    else if (b.hasAttribute("data-qagain")) launchQueue(queueLast);
    else if (b.hasAttribute("data-qreplay")) launchQueue(0);
    else if (b.hasAttribute("data-qskip")) {
      var skipped = nameOf(queue[queueCur]);
      queueCur = -1; queueFin = false; queueOpen = ""; queueEarly = false; queueLast = -1;
      if (queueAt < queue.length) { saveQueue(); paintQueue("⏭ تخطيتوا «" + skipped + "» — التالية جاهزة"); }
      else endQueue("🏁 خلصت قائمة اللعب!");
    }
  });
  /* رجوع من لعبة القائمة: الحكم بحدث الانتهاء لا بمجرد الإغلاق.
     لعبة غريبة أثناء قائمة محفوظة لا تمسّ موضعها (queuePlaying فقط). */
  var play = document.getElementById("play");
  if (play && window.MutationObserver) new MutationObserver(function () {
    if (!play.hidden || !queuePlaying) return;
    queuePlaying = false;
    if (queueWatch) { queueWatch.check(); stopWatch(); } /* فحص أخير قبل الحكم */
    if (queueFin) queueAdvance();
    else { queueEarly = true; saveQueue(); paintQueue(); }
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
      if (pendingQueueIdx >= 0) armWatch(href); // اختير النمط: خانة القائمة صارت تُلعب فعلاً ومراقبة برابطها الفعلي
      pendingQueueIdx = -1;
      if (window.__alaabOpenGame) window.__alaabOpenGame(href); else location.href = href;
    } else if (pendingQueueIdx >= 0) {
      /* إلغاء النمط من القائمة: الخانة ما انلعبت، نرجّع الموضع لها بدل
         تعليق الشريط على «تلعبون الحين» بلا زر تالية */
      queueAt = pendingQueueIdx; queueCur = -1; queuePlaying = false; queueEarly = false;
      queueFin = false; queueOpen = ""; pendingQueueIdx = -1;
      saveQueue(); paintQueue("🎮 قائمة اللعب — اختاروا النمط متى ما جاهزين");
    }
  });
  /* إعادة تحميل أثناء خانة قائمة: إن الرابط يعيد فتح لعبتها (#play=…) أعد
     تسليح المراقب فيُحكم على خروجها كأن الانقطاع ما صار؛ وإن وصل انتهاؤها
     قبل إعادة التحميل تقدّمنا؛ وإلا فهي خروج مبكر/انقطاع بخياراته الصريحة. */
  var advancedOnLoad = false;
  if (queueCur >= 0 && queueCur < queue.length) {
    var hm = /^#play=([\w.-]+\.html(?:\?[\w=&-]+)?)$/.exec(location.hash), card0 = cardOf(queue[queueCur]);
    var modes0 = card0 && card0.getAttribute("data-modes") ? card0.getAttribute("data-modes").split(";").map(function (m) { return m.slice(m.lastIndexOf("|") + 1); }) : [];
    if (hm && (hm[1] === queue[queueCur] || modes0.indexOf(hm[1]) >= 0 || hm[1] === queueOpen)) {
      queuePlaying = true; queueEarly = false; armWatch(hm[1]);
    } else if (queueFin) { queueAdvance(); advancedOnLoad = true; }
    else queueEarly = true;
  }
  paintFavs(); applyFilter(["all", "1", "2", "many", "fav"].indexOf(filter) >= 0 ? filter : "all");
  if (!advancedOnLoad) paintQueue();
  window.__alaabCatalog = { favs: function () { return favs.slice(); }, queue: function () { return queue.slice(); },
    filter: function () { return filter; }, setFilter: applyFilter, cards: cards.length,
    metaIds: Object.keys(META), queueAt: function () { return queueAt; },
    queueCur: function () { return queueCur; }, queueFinished: function () { return queueFin; },
    queueEarly: function () { return queueEarly; } };
})();
