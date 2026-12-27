/* «ألعاب» — الكتالوج الواحد: فلترة بعدد الأشخاص، مفضلة محفوظة، اقتراح،
   ولعب حر بقائمة متتابعة. البطولة زر وضع فوق الكتالوج (منطقها في index). */
(function () {
  "use strict";
  /* مصدر البيانات الموحّد (v210): لا أعداد منسوخة هنا — الحدود والفئات
     والأجهزة من ALAAB_GAMES، ومنها إصلاحا رسمة تتناقل ٤–٦ ووش الصح ٢–١٦.
     النوع (جو البطاقة) مشتق من mechanic، والإيموجي في نصوص المصدر يُجرّد
     عند العرض فقط (هوية أخف) دون مسّ البيانات. */
  var TYPE_TXT = { q: "أسئلة ومعرفة", bluff: "خداع وتمثيل", words: "حروف وكلمات",
    board: "لوحية واستراتيجية", party: "جمعة وضحك", couple: "أزواج وشخصان" };
  var MECH_TYPE = { guessing: "q", trivia: "q", ranking: "q", word: "words",
    coop: "words", matching: "words", bluff: "bluff", deduction: "bluff",
    acting: "bluff", trust: "bluff", bidding: "bluff", telepathy: "bluff",
    prediction: "bluff", board: "board", negotiation: "board", logic: "board",
    mixed: "party", spectrum: "party", majority: "party", drawing: "party",
    memory: "party", spatial: "party", couples: "couple" };
  function stripEmoji(t) {
    return String(t || "").replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, "")
      .replace(/\s*\+\s*/g, " ").replace(/\s+/g, " ").trim();
  }
  var META = {};
  if (window.ALAAB_GAMES) {
    var rawMeta = ALAAB_GAMES.catalogMeta();
    Object.keys(rawMeta).forEach(function (id) {
      var m = rawMeta[id], g = ALAAB_GAMES.get(id);
      META[id] = { c: m.c, p: stripEmoji(m.p), d: stripEmoji(m.d), r: m.r, dev: m.dev,
        t: MECH_TYPE[g && g.mechanic] || "party" };
    });
  }
  function meta(a) { var g = a.getAttribute("data-g") || ""; return META[g] || { c: ["2", "many"], p: "جماعية", d: "أي جهاز", t: "party" }; }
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
  function qIdx(v) { /* مؤشر محفوظ كنص («1») كان يصير «11/2» بالشريط */
    if (typeof v === "string" && /^-?\d+$/.test(v)) v = +v;
    return typeof v === "number" && isFinite(v) && v >= -1 ? Math.floor(v) : -1;
  }
  var queueMode = false, queueAt = qIdx(load("alaab_queue_at", -1));
  var queueCur = qIdx(load("alaab_queue_cur", -1));
  var queueLast = qIdx(load("alaab_queue_last", -1)); /* آخر منتهية: زر «إعادة» ينجو من التحديث */
  var queueFin = load("alaab_queue_fin", false) === true;
  var queueOpen = load("alaab_queue_open", "");
  if (typeof queueOpen !== "string") queueOpen = "";
  var queuePlaying = false, queueEarly = false, queueWatch = null, queueDoneOnLoad = false;
  if (!(queueCur >= 0 && queueCur < queue.length)) { queueCur = -1; queueFin = false; queueOpen = ""; }
  if (queueCur >= 0) queueAt = queueCur + 1; // خانة معلّقة: اللي بعدها ثابت مهما كان المحفوظ
  if (!(queueAt >= 0 && queueAt <= queue.length)) queueAt = -1;
  function saveQueue() {
    save("alaab_queue", queue); save("alaab_queue_at", queueAt); save("alaab_queue_cur", queueCur);
    save("alaab_queue_fin", queueFin); save("alaab_queue_open", queueOpen);
    save("alaab_queue_last", queueLast);
  }

  /* لفّ كل بطاقة: زر قلب مستقل + سطر عدد/جهاز + زر لعب ظاهر */
  var cards = [].slice.call(grid.querySelectorAll("a.game"));
  var HREF_MIG = { "couples-online.html": "couples.html",
    "makrak.html?game=oskari&rounds=3": "makrak.html?game=silent&rounds=3",
    "makrak.html?game=shafra&rounds=3": "codenames.html",
    "makrak.html?game=who&rounds=3": "min-akoon.html" };
  var knownHrefs = {}; cards.forEach(function (a) { knownHrefs[a.getAttribute("href")] = 1; });
  /* ترحيل/حذف روابط محفوظة (لعبة عُطّلت أو حُذفت) يحرّك المواضع مع خاناتها:
     بلا إعادة رسم كان حذف خانة قبل الجارية/التالية يزحّف المؤشر للعبة ثانية */
  var qRemap = [], qKept = [];
  queue.forEach(function (h, i) {
    h = HREF_MIG[h] || h;
    if (typeof h === "string" && knownHrefs[h]) { qRemap[i] = qKept.length; qKept.push(h); }
    else qRemap[i] = -1;
  });
  function qRemapAt(idx) { /* أول خانة باقية عند idx أو بعده، أو نهاية القائمة */
    if (idx < 0) return -1;
    for (var i = idx; i < qRemap.length; i++) if (qRemap[i] >= 0) return qRemap[i];
    return qKept.length;
  }
  if (queueCur >= 0) {
    if (qRemap[queueCur] >= 0) queueCur = qRemap[queueCur];
    else { queueAt = qRemapAt(queueCur + 1); queueCur = -1; queueFin = false; queueOpen = ""; }
  } else queueAt = qRemapAt(queueAt);
  queueLast = queueLast >= 0 && qRemap[queueLast] >= 0 ? qRemap[queueLast] : -1;
  queue = qKept;
  if (queueCur >= 0) queueAt = queueCur + 1;
  else if (queue.length && queueAt >= queue.length) {
    /* موضع منتهٍ محفوظ: ختام صريح، لا «ابدأوا القائمة» تعيدها من الصفر صامتة */
    queue = []; queueAt = -1; queueLast = -1; queueFin = false; queueOpen = "";
    queueDoneOnLoad = true; saveQueue();
  }
  if (queueCur >= 0 && queueOpen) {
    /* رابط مفتوح لا يخص خانته (حالة قديمة/متلبسة): ما يصير استئنافًا للعبة ثانية */
    var curCard = cards.filter(function (a) { return a.getAttribute("href") === queue[queueCur]; })[0];
    var curModes = curCard && curCard.getAttribute("data-modes")
      ? curCard.getAttribute("data-modes").split(";").map(function (m) { return m.slice(m.lastIndexOf("|") + 1); }) : [];
    if (queueOpen !== queue[queueCur] && curModes.indexOf(queueOpen) < 0) queueOpen = "";
  }
  cards.forEach(function (a) {
    var m = meta(a), id = a.getAttribute("data-g") || a.getAttribute("href");
    a.setAttribute("data-cats", m.c.join(" "));
    var metaRow = document.createElement("span"); metaRow.className = "card-meta";
    metaRow.innerHTML = '<span class="card-type">' + (TYPE_TXT[m.t] || "") + "</span>" +
      '<span class="meta-line">' + (/^[٠-٩–+ ]+$/.test(m.p) ? m.p + " لاعبين" : m.p) +
      " · ~" + arNum((window.ALAAB_GAMES && ALAAB_GAMES.get(id) || {}).minutes || "") +
      " دقيقة · " + m.d + "</span>";
    var play = document.createElement("span"); play.className = "play-pill"; play.textContent = "العبوا ▶";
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
  empty.textContent = "ما فيه ألعاب هنا بعد — اضغطوا القلب ♥ على أي بطاقة وتطلع بالمفضلة.";
  grid.appendChild(empty);

  /* فئات قليلة بعدّاد: العدد بجانب كل فلتر من المصدر نفسه */
  (function paintCounts() {
    var counts = { all: cards.length, "1": 0, "2": 0, many: 0 };
    var typeCounts = { all: cards.length };
    cards.forEach(function (a) {
      var m = meta(a);
      m.c.forEach(function (c) { counts[c]++; });
      typeCounts[m.t] = (typeCounts[m.t] || 0) + 1;
    });
    [].forEach.call(document.querySelectorAll("[data-filter]"), function (b) {
      var k = b.getAttribute("data-filter");
      if (counts[k] != null && k !== "fav") b.textContent += " (" + arNum(counts[k]) + ")";
    });
    [].forEach.call(document.querySelectorAll("[data-typefilter]"), function (b) {
      var k = b.getAttribute("data-typefilter");
      if (typeCounts[k] != null) b.textContent += " (" + arNum(typeCounts[k]) + ")";
    });
  })();
  /* شارة صادقة: لعبتموها أخيرًا من السجل المحلي فقط */
  (function recentBadges() {
    var recent = load("alaab_recent", []); if (!Array.isArray(recent)) recent = [];
    cards.forEach(function (a) {
      if (recent.indexOf(a.getAttribute("href")) < 0) return;
      var b = document.createElement("span");
      b.className = "recent-badge"; b.textContent = "لعبتموها أخيرًا";
      a.appendChild(b);
    });
  })();
  /* صفوف موقفية بعناوين وعدّاد عند غياب بحث/فلتر: كل لعبة مرة واحدة
     في أول صف يناسبها، شبكة لا تمرير أفقي (ريموت TV) */
  /* ترتيب اكتشاف الأقسام (v212): قلب المجلس أولًا (خداع)، ثم الخفيف
     (جمعة وضحك)، ثم الذهني، ثم اللوحي الطويل، والأزواج أخيرًا قسمًا
     مخصصًا لا يزاحم اكتشاف الجمعات — وشرائح «الجو؟» بنفس الترتيب. */
  var GROUPS = [
    { key: "bluff", title: "خداع وضحك", types: ["bluff"] },
    { key: "party", title: "جمعة وضحك", types: ["party"] },
    { key: "mind", title: "أسئلة وحروف", types: ["q", "words"] },
    { key: "board", title: "لوحية واستراتيجية", types: ["board"] },
    { key: "couple", title: "أزواج وشخصان", types: ["couple"] }
  ];
  var groupHeads = [];
  (function groupGrid() {
    var frag = document.createDocumentFragment();
    GROUPS.forEach(function (g) {
      var members = cards.filter(function (a) { return g.types.indexOf(meta(a).t) >= 0; });
      if (!members.length) return;
      var h = document.createElement("h3");
      h.className = "shelf-head"; h.setAttribute("data-group", g.key);
      h.id = "shelf-" + g.key;
      h.innerHTML = esc(g.title) + ' <small>(' + arNum(members.length) + " لعبة)</small>";
      groupHeads.push(h); frag.appendChild(h);
      members.forEach(function (a) { frag.appendChild(a.parentNode); });
    });
    var emptyEl = grid.querySelector(".cat-empty");
    grid.insertBefore(frag, emptyEl);
  })();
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
  /* v206: ترشيح بعدد/جهاز من خطوات الترحيب + بحث بالاسم، فوق فلتر العدد/المفضلة.
     البحث والمفضلة يتجاوزان الترشيح مؤقتًا (من يدور على لعبة يعرفها يلقاها)،
     ونقر فلتر عدد/الكل يدويًا يلغي الترشيح — والـ٣٣ كلها ترجع دائمًا بزر «كل الألعاب». */
  var suit = { people: null, device: null }, query = "";
  /* فلاتر مرحلية (v210): العدد أولًا، ثم «فلاتر أكثر» تكشف الجهاز والجو.
     كلها تتقاطع مع البحث والمفضلة، ومسح واحد يرجّع الكل. */
  var devFilter = "all", typeFilter = "all";
  function devOk(a) {
    if (devFilter === "all") return true;
    var g = window.ALAAB_GAMES && ALAAB_GAMES.get(a.getAttribute("data-g"));
    return !g || !!ALAAB_GAMES.deviceFit(g, devFilter);
  }
  function typeOk(a) { return typeFilter === "all" || meta(a).t === typeFilter; }
  function paintStage() {
    [].forEach.call(document.querySelectorAll("[data-devfilter]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-devfilter") === devFilter)); });
    [].forEach.call(document.querySelectorAll("[data-typefilter]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-typefilter") === typeFilter)); });
    var n = (devFilter !== "all") + (typeFilter !== "all") + (filter !== "all") + !!query;
    var mf = document.getElementById("morefilters");
    if (mf) mf.textContent = "الأجهزة؟" + (devFilter !== "all" ? " (مفعّل)" : "");
    var cf = document.getElementById("clearfilters");
    if (cf) cf.hidden = !n;
  }
  var PEOPLE_RANGE = { "1": [1, 1], "2": [2, 2], "4": [3, 4], "6": [5, 8], "10": [9, 99] };
  function suitOk(a) {
    /* ترشيح صارم من المصدر الموحّد: مدى العدد مضمون لكل قيمه
       (لعبة حدّها ٤ لا تُرشَّح لمدى ٣–٤)، والجهاز بتوافق المصدر. */
    var g = window.ALAAB_GAMES && ALAAB_GAMES.get(a.getAttribute("data-g"));
    if (!g) return true;
    if (suit.people) {
      var want = PEOPLE_RANGE[String(suit.people)];
      if (want && !(g.players.min <= want[0] && g.players.max >= want[1])) return false;
    }
    if (suit.device && !ALAAB_GAMES.deviceFit(g, suit.device)) return false;
    return true;
  }
  function suitableCount() { return cards.filter(suitOk).length; }
  /* تطبيع عربي للبحث: تشكيل/تطويل، ة/ه، ي/ى، همزات، و«ال» التعريف بأول الكلمة */
  function normAr(t) {
    return String(t || "")
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "")
      .replace(/[^\w\s\u0621-\u064A]/g, " ").toLowerCase()
      .split(/\s+/).map(function (w) { return w.length > 3 && w.indexOf("ال") === 0 ? w.slice(2) : w; })
      .join(" ").trim();
  }
  /* أسماء بديلة للبحث: من يكتب monopoly بالإنجليزية أو «أحياء/لوحية» يلقى
     مونوبولي الرياض (قبل كانت صفر نتيجة بالإنجليزية) */
  var ALIAS = { mono: "monopoly riyadh عقارات الرياض مونوبولي الرياض عقار احياء لوحية بنك مزاد رهن فنادق سوق تطوير",
    sj: "سينجيم سن جيم سنجيم مسابقة اسئلة", maf: "مافيا ذئب مستذئب", br: "برا السالفه كذاب",
    cp: "ازواج زوجين كابلز couples", cn: "شفرة كلمات سرية codenames",
    hu: "حروف الوف جرس", hf: "فك الحروف كلمات", jw: "لمه جلسة العاب" };
  function searchOk(a) {
    if (!query) return true;
    var m = meta(a);
    var hay = normAr(((a.querySelector("h2") || {}).textContent || "") + " " +
      ((a.querySelector("p") || {}).textContent || "") + " " +
      (TYPE_TXT[m.t] || "") + " " + m.p + " " + m.d + " " +
      (ALIAS[a.getAttribute("data-g")] || "") + " " +
      ((window.ALAAB_GAMES && ALAAB_GAMES.get(a.getAttribute("data-g"))) || {}).aliases);
    return normAr(query).split(/\s+/).every(function (w) { return !w || hay.indexOf(w) >= 0; });
  }
  /* أرقام عربية مشرقية مثل بقية الواجهة (الملخص والبطاقات)، لا لاتينية،
     مع صياغة عدد سليمة: لعبة واحدة/لعبتان/٣ ألعاب/٣٣ لعبة */
  function arNum(n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); }
  function gamesCount(n) {
    if (n === 1) return "لعبة واحدة";
    if (n === 2) return "لعبتان";
    return arNum(n) + (n >= 3 && n <= 10 ? " ألعاب" : " لعبة");
  }
  function visibleCount(n) {
    if (n === 1) return "لعبة واحدة ظاهرة";
    if (n === 2) return "لعبتان ظاهرتان";
    return arNum(n) + (n >= 3 && n <= 10 ? " ألعاب ظاهرة" : " لعبة ظاهرة");
  }
  function suggestText() {
    var vis = visibleCards();
    if (query) return vis.length ? "لقينا " + gamesCount(vis.length) +
      (vis.length === 2 ? " تطابقان" : " تطابق") + " بحثكم" +
      (vis.some(function (a) {
        return normAr((a.querySelector("h2") || {}).textContent).indexOf(normAr(query)) < 0;
      }) ? " — بعضها طابق الجو أو الاسم البديل" : "") :
      "ما لقينا لعبة بهالاسم — جرّبوا كلمة ثانية أو «كل الألعاب».";
    if (!vis.length) return filter === "fav" ? "المفضلة فاضية — القلب على البطاقة يحفظها هنا." : "";
    var pick = vis.filter(function (a) { return favs.indexOf(a.getAttribute("data-g")) >= 0; })[0] ||
      vis.filter(function (a) { return a.querySelector(".rec-pick"); })[0] || vis[0];
    var nm = pick.querySelector("h2").textContent.trim();
    var suitOn = (suit.people || suit.device) && filter !== "fav";
    var who = suitOn && filter === "all" ? "المناسب لعددكم وأجهزتكم"
      : { "1": "لشخص واحد", "2": "لشخصين", many: "لأكثر من اثنين / فرق", fav: "من مفضلتكم", all: "لليوم" }[filter] || "";
    return "اقتراحنا " + who + ": <b>" + nm + "</b> · " + visibleCount(vis.length);
  }
  function applyFilter(f, manual) {
    filter = f; save("alaab_filter", f);
    /* نقر يدوي على الكل/عدد = قرار صريح يعرض حسبه ويلغي ترشيح الخطوات؛
       المفضلة لا تلغيه (تجاوز مؤقت ويرجع الترشيح عند «الكل» من الترحيب) */
    if (manual && f !== "fav" && (suit.people || suit.device)) suit = { people: null, device: null };
    var suitActive = !!(suit.people || suit.device) && !query && f !== "fav";
    /* ترشيح الترحيب فعّال: الظاهر جزء من الكل (٣ من ٣٣ مثلًا)، فلا زر فلتر
       مضغوط ذهبيًا — «الكل» المضغوط يوهم أن الكل ظاهر. نقر أي فلتر يدويًا
       يلغي الترشيح أعلاه فيرجع المضغوط مطابقًا للظاهر. البحث/المفضلة
       يتجاوزان الترشيح فلا يدخلان هنا (suitActive مطفي معهما). */
    [].forEach.call(document.querySelectorAll("[data-filter]"), function (b) {
      b.setAttribute("aria-pressed", String(!suitActive && b.getAttribute("data-filter") === f));
    });
    cards.forEach(function (a) {
      var show = f === "all" ? true : f === "fav" ? favs.indexOf(a.getAttribute("data-g")) >= 0
        : (" " + a.getAttribute("data-cats") + " ").indexOf(" " + f + " ") >= 0;
      if (show && suitActive) show = suitOk(a);
      if (show) show = devOk(a) && typeOk(a);
      if (show && query) show = searchOk(a);
      a.parentNode.hidden = !show;
    });
    paintStage();
    var plain = f === "all" && !query && !suitActive && devFilter === "all" && typeFilter === "all";
    groupHeads.forEach(function (h) { h.hidden = !plain; });
    var gt = document.getElementById("gridtitle");
    if (gt) {
      var visN = visibleCards().length;
      var label = { "1": "تناسب شخصًا واحدًا", "2": "تناسب اثنين", many: "تناسب فرقًا",
        fav: "مفضلتكم" }[f];
      if (query) label = "نتائج بحثكم";
      else if (suitActive) label = "تناسب عددكم وأجهزتكم";
      else if (typeFilter !== "all") label = TYPE_TXT[typeFilter];
      gt.hidden = plain || !label;
      if (!gt.hidden) gt.textContent = label + " (" + arNum(visN) + " لعبة)";
    }
    empty.hidden = visibleCards().length > 0;
    empty.textContent = query ? "ما لقينا لعبة بهالاسم — جرّبوا كلمة ثانية، أو امسحوا البحث وشوفوا كل الألعاب."
      : filter === "fav" && devFilter === "all" && typeFilter === "all"
        ? "ما فيه ألعاب هنا بعد — اضغطوا القلب ♥ على أي بطاقة وتطلع بالمفضلة."
        : "ما فيه لعبة تطابق هالفلاتر معًا — جرّبوا تخفيف فلتر أو «مسح كل الفلاتر».";
    if (note) note.innerHTML = suggestText();
    var act = document.activeElement;
    if (act && act.closest && act.closest(".card-wrap[hidden]")) {
      var fb = document.querySelector('[data-filter="' + f + '"]'); if (fb) fb.focus();
    }
    if (window.__alaabSuitChanged) window.__alaabSuitChanged(
      { people: suit.people, device: suit.device }, suitableCount(), visibleCards().length);
    if (window.__alaabSyncNavFirst) window.__alaabSyncNavFirst();
  }
  document.querySelector(".cat-bar").addEventListener("click", function (e) {
    var b = e.target.closest("[data-filter]"); if (b) { applyFilter(b.getAttribute("data-filter"), true); return; }
    var dv = e.target.closest("[data-devfilter]");
    if (dv) { devFilter = dv.getAttribute("data-devfilter"); applyFilter(filter); return; }
    var tp = e.target.closest("[data-typefilter]");
    if (tp) { typeFilter = tp.getAttribute("data-typefilter"); applyFilter(filter); return; }
    if (e.target.closest("#morefilters")) {
      var stage = document.getElementById("stagefilters"), mf = document.getElementById("morefilters");
      var open = stage.hidden; stage.hidden = !open;
      mf.setAttribute("aria-expanded", String(open));
      return;
    }
    if (e.target.closest("#clearfilters")) {
      devFilter = "all"; typeFilter = "all"; query = "";
      if (searchIn) searchIn.value = "";
      if (clearBtn) clearBtn.hidden = true;
      applyFilter("all", true);
    }
  });
  /* بحث بالاسم: تصفية حية، Enter ينقل التركيز لأول نتيجة (لا يفتح لعبة)، Escape يمسح */
  var searchIn = document.getElementById("gamesearch"), clearBtn = document.getElementById("clearsearch");
  if (searchIn) {
    searchIn.addEventListener("input", function () {
      query = searchIn.value.trim();
      if (clearBtn) clearBtn.hidden = !query;
      applyFilter(filter);
    });
    searchIn.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        var first = visibleCards()[0]; if (first) first.focus();
      } else if (e.key === "Escape" && query) {
        e.preventDefault(); e.stopPropagation();
        searchIn.value = ""; query = ""; if (clearBtn) clearBtn.hidden = true; applyFilter(filter);
      }
    });
  }
  if (clearBtn) clearBtn.addEventListener("click", function () {
    if (searchIn) { searchIn.value = ""; searchIn.focus(); }
    query = ""; clearBtn.hidden = true; applyFilter(filter);
  });
  grid.addEventListener("click", function (e) {
    var card = e.target.closest("a.game");
    if (card && !queueMode && !e.target.closest(".fav-btn") && window.ALAAB_STATS)
      ALAAB_STATS.event(card.getAttribute("data-g") || card.getAttribute("href"), "open");
    var fav = e.target.closest(".fav-btn");
    if (fav) {
      var id = fav.getAttribute("data-fav"), i = favs.indexOf(id);
      if (i >= 0) favs.splice(i, 1); else favs.push(id);
      save("alaab_favs", favs); paintFavs(); applyFilter(filter); paintReturnStrip();
      if (i < 0) { fav.classList.remove("just-faved"); void fav.offsetWidth;
        fav.classList.add("just-faved");
        /* الإزالة عند animationend لا بعد 450ms ثابتة: تحت الحمل قد يتأخر
           أول إطار عن المؤقّت فتُزال النبضة قبل أن تبدأ أصلًا (قياس 0).
           مؤقّت احتياطي أطول فقط لو ضاع الحدث (تقليل حركة مثلًا). */
        fav.addEventListener("animationend", function h(e) {
          if (e.animationName === "al-heart") { fav.classList.remove("just-faved");
            fav.removeEventListener("animationend", h); }
        });
        setTimeout(function(){ fav.classList.remove("just-faved"); }, 2500); }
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
    if (note) {
      var sugB = document.createElement("b");
      sugB.textContent = a.querySelector("h2").textContent.trim();
      note.textContent = "جرّبوا: ";
      note.appendChild(sugB);
    }
  });

  /* لعب حر: قائمة متتابعة — وضع اختيار، ثم تشغيل بالترتيب.
     التقدّم بعد كل لعبة مربوط بحدث انتهاء فعلي (__alaabFinish الموحّد مع
     البطولة والمنظّم): إن خلصت فعلاً عرضنا التالية (مع إعادة/إنهاء)، وإن
     خرجوا قبل النهاية بقينا على نفس الخانة بخيارات صريحة: استكمال /
     تخطي / إعادة القائمة من الأول / إنهاء القائمة. الخروج وحده لا يقدّم. */
  var qBtn = document.getElementById("queuebtn"), qBar = document.getElementById("queuebar");
  function esc(t) { return window.ALAAB_UTIL.esc(t); } /* يضيف هروب ' أيضًا */
  function cardOf(href) { return cards.filter(function (a) { return a.getAttribute("href") === href; })[0] || null; }
  function nameOf(href) { var a = cardOf(href); return a ? a.querySelector("h2").textContent.trim() : href; }
  function paintQueue(msg, force) {
    if (!qBar) return;
    var on = force || queueMode || queue.length > 0 || queueAt >= 0;
    qBar.className = "queue-bar" + (on ? " on" : "");
    if (!on) { qBar.innerHTML = ""; return; }
    var def = queueMode ? "وضع قائمة اللعب: اضغطوا البطاقات بالترتيب"
      : queuePlaying ? "تلعبون الحين: " + nameOf(queue[queueCur])
      : queueEarly && queueCur >= 0 ? "↩️ خرجتوا من «" + nameOf(queue[queueCur]) + "» قبل ما تخلص — ما احتسبناها. لسّا دورها (" + arNum(queueCur + 1) + "/" + arNum(queue.length) + ")"
      : queueAt >= 0 && queueAt < queue.length ? "قائمة اللعب — التالية (" + arNum(queueAt + 1) + "/" + arNum(queue.length) + ")"
      : "قائمة اللعب";
    var pts = ""; /* متصدر نقاط الجلسة الموحدة (نفس قانون البطولة والمنظّم) */
    try { var sp = window.__alaabSessionPoints && __alaabSessionPoints();
      if (sp && sp.length && sp[0].pts > 0) pts = " · 👑 نقاط الجلسة: " + sp[0].n + " (" + arNum(Math.round(sp[0].pts * 100) / 100).replace(".", "٫") + ")";
    } catch (e) {}
    var h = "<span>" + esc((msg || def) + pts) + "</span>";
    h += queue.map(function (href, i) {
      return '<span class="q-chip">' + arNum(i + 1) + ". " + esc(nameOf(href)) +
        '<button type="button" data-qdup="' + i + '" aria-label="تكرار ' + esc(nameOf(href)) + '">+</button>' +
        '<button type="button" data-qdel="' + i + '" aria-label="حذف ' + esc(nameOf(href)) + '">✕</button></span>';
    }).join("");
    if (queuePlaying) h += "<span>تلعبون الحين…</span>";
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
  var queuePoll = 0;
  function stopWatch() {
    if (queuePoll) { clearInterval(queuePoll); queuePoll = 0; }
    if (queueWatch) { queueWatch.stop(); queueWatch = null; }
  }
  function armWatch(href) {
    queueOpen = href; stopWatch();
    if (window.__alaabPlayOwner) __alaabPlayOwner.set("queue", href);
    if (window.__alaabFinish) {
      queueWatch = window.__alaabFinish.watch(href, function () {
        if (queueCur >= 0 && queuePlaying) { queueFin = true; saveQueue(); }
      });
      /* فحص DOM متقارب: نبضة المراقب الموحّد ثانية، والخروج بعد شاشة
         النتيجة مباشرة يزيل الإطار قبل «الفحص الأخير» فيضيع الانتهاء */
      queuePoll = setInterval(function () { if (queueWatch) queueWatch.check(); }, 200);
    }
    saveQueue();
  }
  var pendingQueueIdx = -1; // خانة قائمة فتحت اختيار نمط ولسا ما اختير/أُلغي
  function openHref(href, idx) {
    var a = cardOf(href); if (!a) return;
    if (idx != null && a.hasAttribute("data-modes") && modeDlg) { pendingQueueIdx = idx; a.click(); return; }
    a.click(); /* الفتح اليدوي يعلّم المالك «حر» — نعيد تعليمه قائمةً بعده */
    if (idx != null) armWatch(href);
  }
  /* تشغيل خانة: exactHref لاستكمال نفس النمط المفتوح سابقاً بلا إعادة اختيار */
  function launchQueue(idx, exactHref) {
    if (!(idx >= 0 && idx < queue.length)) return;
    queueMode = false; if (qBtn) qBtn.setAttribute("aria-pressed", "false");
    queueCur = idx; queueAt = idx + 1; queueFin = false; queueEarly = false;
    queuePlaying = true;
    if (!exactHref) queueOpen = ""; /* خانة جديدة: رابط الخانة السابقة ما يتلبس استئنافها لو أُعيد التحميل قبل اختيار النمط */
    saveQueue();
    paintQueue("تلعبون الحين: " + nameOf(queue[idx]));
    if (exactHref) { /* استكمال: نفس الرابط المفتوح سابقاً ولو ساوى رابط البطاقة (نمط افتراضي) */
      if (window.__alaabOpenGame) window.__alaabOpenGame(exactHref, "queue"); else location.href = exactHref;
      armWatch(exactHref);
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
      if (!queue.length) { endQueue(); return; }
      if (queueCur < 0 && queueAt >= queue.length) { endQueue("🏁 خلصت قائمة اللعب!"); return; }
    } else queue.push(href);
    saveQueue(); paintQueue();
  }, true);
  if (qBar) qBar.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-qdup")) {
      var di = +b.getAttribute("data-qdup"); queue.splice(di + 1, 0, queue[di]);
      if (queueAt > di + 1) queueAt++; if (queueCur > di) queueCur++; if (queueLast > di) queueLast++;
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
    if (play.hidden) paintReturnStrip();
    if (!play.hidden || !queuePlaying) return;
    queuePlaying = false;
    if (queueWatch) { queueWatch.check(); stopWatch(); } /* فحص أخير قبل الحكم */
    if (queueFin) queueAdvance();
    else { queueEarly = true; saveQueue(); paintQueue(); }
  }).observe(play, { attributes: true, attributeFilter: ["hidden"] });

  var modeDlg = document.getElementById("modedlg"), modeOpener = null;
  grid.addEventListener("click", function (e) {
    if (queueMode || e.target.closest(".fav-btn")) return;
    var a = e.target.closest("a.game[data-modes]"); if (!a || !modeDlg) return;
    e.preventDefault(); e.stopPropagation();
    modeOpener = a;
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
      var wasQueue = pendingQueueIdx >= 0;
      pendingQueueIdx = -1;
      if (window.__alaabOpenGame) window.__alaabOpenGame(href, wasQueue ? "queue" : "free"); else location.href = href;
      if (wasQueue) armWatch(href); // اختير النمط: خانة القائمة صارت تُلعب فعلاً ومراقبة برابطها الفعلي
    } else if (pendingQueueIdx >= 0) {
      /* إلغاء النمط من القائمة: الخانة ما انلعبت، نرجّع الموضع لها بدل
         تعليق الشريط على «تلعبون الحين» بلا زر تالية */
      queueAt = pendingQueueIdx; queueCur = -1; queuePlaying = false; queueEarly = false;
      queueFin = false; queueOpen = ""; pendingQueueIdx = -1;
      saveQueue(); paintQueue("قائمة اللعب — اختاروا النمط متى ما جاهزين");
    }
    if (!b.hasAttribute("data-mode-href") && modeOpener) modeOpener.focus();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modeDlg && !modeDlg.hidden) {
      e.preventDefault(); e.stopPropagation();
      var cb = modeDlg.querySelector("[data-mode-close]"); if (cb) cb.click();
    }
  }, true);
  /* إعادة تحميل أثناء خانة قائمة: إن الرابط يعيد فتح لعبتها (#play=…) أعد
     تسليح المراقب فيُحكم على خروجها كأن الانقطاع ما صار؛ وإن وصل انتهاؤها
     قبل إعادة التحميل تقدّمنا؛ وإلا فهي خروج مبكر/انقطاع بخياراته الصريحة. */
  var advancedOnLoad = false;
  if (queueCur >= 0 && queueCur < queue.length) {
    var hm = /^#play=([\w.-]+\.html(?:\?[\w=&-]+)?)$/.exec(location.hash), card0 = cardOf(queue[queueCur]);
    var modes0 = card0 && card0.getAttribute("data-modes") ? card0.getAttribute("data-modes").split(";").map(function (m) { return m.slice(m.lastIndexOf("|") + 1); }) : [];
    if (hm && (hm[1] === queue[queueCur] || modes0.indexOf(hm[1]) >= 0 || hm[1] === queueOpen) &&
        (!window.__alaabPlayOwner || __alaabPlayOwner.owns("queue", hm[1]))) {
      queuePlaying = true; queueEarly = false; armWatch(hm[1]);
    } else if (queueFin) { queueAdvance(); advancedOnLoad = true; }
    else if (!queueOpen && card0 && card0.hasAttribute("data-modes")) {
      /* تحديث أثناء اختيار النمط: الخانة ما انفتحت أصلًا (بلا أنماط = خروج مبكر) */
      queueAt = queueCur; queueCur = -1; queueEarly = false; saveQueue();
    } else queueEarly = true;
  }
  /* ===== v209 تبسيط الدخول =====
     العودة: شريط واحد «كمّلوا من وين وقفتوا» — جلسة جارية، مفضلة، آخر
     ألعاب (alaab_recent من index عند كل فتح) — ضغطة واحدة تفتح اللعبة.
     أول مرة: «ابدأ سهرة» ضغطة واحدة ترتّب جلسة افتراضية وتفتح أول لعبة،
     والشرح المطوّل اختياري خلف زر. */
  var strip = document.getElementById("returnstrip");
  function cardById(id) { return cards.filter(function (a) { return a.getAttribute("data-g") === id; })[0] || null; }
  function cardByAnyHref(href) {
    return cardOf(href) || cards.filter(function (a) {
      return a.hasAttribute("data-modes") && a.getAttribute("data-modes").split(";")
        .some(function (m) { return m.slice(m.lastIndexOf("|") + 1) === href; });
    })[0] || null;
  }
  function chipHTML(kind, href, a) {
    var id = a.getAttribute("data-g"), nm = a.querySelector("h2").textContent.trim();
    return '<button type="button" class="rs-chip" data-rs="' + kind + '" data-rs-href="' + esc(href) +
      '" aria-label="العبوا ' + esc(nm) + '"><img src="img/covers/' + esc(id) +
      '.svg" alt="" width="800" height="500" loading="lazy" decoding="async"><span>' + esc(nm) + "</span></button>";
  }
  function paintReturnStrip() {
    if (!strip) return;
    var groups = [];
    var org = load("alaab_organizer", null);
    var sess = org && Array.isArray(org.hrefs) && org.status !== "done" && org.status !== "left"
      ? { plan: org.hrefs, idx: org.idx, finished: false } : load("alaab_session", null);
    /* جلسة منتهية لم تتقدم بعد (تحديث قبل الخروج/رسم قبل سكربت الجلسة):
       الموضع الفعلي هو التالية، وإن كانت الأخيرة فلا رقاقة — لا وعد ميت
       ولا رقاقة تسمّي لعبة وتفتح غيرها (09) */
    var sIdx = sess && Array.isArray(sess.plan) ? sess.idx + (sess.finished ? 1 : 0) : -1;
    var sessChip = false;
    var earlyExit = !!document.querySelector("#sessionbar [data-sskip]");
    if (!earlyExit && sess && Array.isArray(sess.plan) && sess.plan.length && sIdx >= 0 && sIdx < sess.plan.length) {
      var sc = cardByAnyHref(sess.plan[sIdx]);
      if (sc) {
        sessChip = true;
        /* استئناف واحد ظاهر: الرقاقة هنا، وشريط الجلسة تحتها يختفي
           (rs-dup) وبقيت أزراره مصدر الإجراء؛ التخطي/الإنهاء ينتقلان
           للشريط حتى لا يضيع أي إجراء (09-visual-play ١) */
        var early = !!document.querySelector("#sessionbar [data-sskip]");
        groups.push('<span class="rs-lab">▶ جلستكم</span>' +
          '<button type="button" class="rs-chip rs-go" data-rs="session" aria-label="كمّلوا الجلسة: ' +
          esc(nameOf(sess.plan[sIdx])) + '"><span>كمّلوا: ' + esc(nameOf(sess.plan[sIdx])) +
          " (" + arNum(sIdx + 1) + "/" + arNum(sess.plan.length) + ")</span></button>" +
          (early ? '<button type="button" class="rs-chip rs-alt" data-rs="session-skip">⏭ تخطّوها</button>' : "") +
          '<button type="button" class="rs-chip rs-alt" data-rs="session-end" aria-label="إنهاء الجلسة">✕ إنهاء الجلسة</button>');
      }
    }
    /* شريط الجلسة يبقى ظاهرًا دائمًا: فيه التقدّم وخيارات المغادرة
       (تبديل/إنهاء مع بقاء التقدم) التي لا يحملها شريط العودة */
    var sBar = document.getElementById("sessionbar");
    if (sBar) sBar.classList.remove("rs-dup");
    if (!sessChip && queue.length) {
      groups.push('<span class="rs-lab">قائمتكم</span>' +
        '<button type="button" class="rs-chip rs-go" data-rs="queue"><span>قائمة اللعب (' +
        arNum(queue.length) + ")</span></button>");
    }
    var favCards = favs.map(cardById).filter(Boolean).slice(0, 6);
    if (favCards.length) groups.push('<span class="rs-lab">مفضلتكم ♥</span>' +
      favCards.map(function (a) { return chipHTML("fav", a.getAttribute("href"), a); }).join(""));
    var recent = load("alaab_recent", []); if (!Array.isArray(recent)) recent = [];
    if (!recent.length) { var last = null; try { last = localStorage.getItem("majlis_last"); } catch (e) {} if (last) recent = [last]; }
    var seen = {}, recChips = [];
    recent.forEach(function (href) {
      if (typeof href !== "string" || seen[href] || recChips.length >= 6) return;
      var a = cardByAnyHref(href); if (!a) return;
      if (favs.indexOf(a.getAttribute("data-g")) >= 0) return; /* لا تكرار مع المفضلة */
      seen[href] = 1; recChips.push(chipHTML("recent", href, a));
    });
    if (recChips.length) groups.push('<span class="rs-lab">آخر ألعاب</span>' + recChips.join(""));
    strip.hidden = !groups.length;
    strip.innerHTML = groups.length
      ? '<span class="rs-title">كمّلوا من وين وقفتوا</span><div class="rs-row">' + groups.join("") + "</div>" : "";
  }
  if (strip) strip.addEventListener("click", function (e) {
    var b = e.target.closest("[data-rs]"); if (!b) return;
    var kind = b.getAttribute("data-rs"), href = b.getAttribute("data-rs-href");
    if (kind === "session") {
      var nx = document.querySelector("#sessionbar [data-snext]");
      if (nx) { nx.click(); return; }
      var bar = document.getElementById("sessionbar");
      if (bar) { bar.scrollIntoView({ block: "center" }); var fb = bar.querySelector("button"); if (fb) fb.focus(); }
      return;
    }
    if (kind === "session-end" || kind === "session-skip") {
      var act = document.querySelector(kind === "session-end"
        ? "#sessionbar [data-send]" : "#sessionbar [data-sskip]");
      if (act) act.click();
      setTimeout(paintReturnStrip, 0);
      return;
    }
    if (kind === "queue") {
      if (qBar) { qBar.scrollIntoView({ block: "center" });
        var qb = qBar.querySelector("[data-qnext],[data-qresume],[data-qstart],button"); if (qb) qb.focus(); }
      return;
    }
    var a = cardByAnyHref(href); if (!a) return;
    if (href === a.getAttribute("href")) a.click(); /* نفس مسار البطاقة: نمط/قائمة/إحصائية */
    else { /* آخر لعبة بنمطها المفتوح سابقًا: بلا إعادة اختيار */
      if (window.ALAAB_STATS) ALAAB_STATS.event(a.getAttribute("data-g"), "open");
      if (window.__alaabOpenGame) window.__alaabOpenGame(href, "free"); else location.href = href;
    }
  });
  /* شريط الجلسة يعيد رسم نفسه بعد انتهاء/خروج مبكر/إنهاء: زامِن الرقاقة
     وإخفاء المكرر معه فورًا بدل بقاء رقاقة ميتة أو ازدواج راجع */
  var sessBarEl = document.getElementById("sessionbar");
  if (sessBarEl && window.MutationObserver)
    new MutationObserver(function () { paintReturnStrip(); })
      .observe(sessBarEl, { childList: true });
  /* «ابدأ سهرة»: قبل معالج الترحيب (capture) حتى لا تفتح الأسئلة */
  document.addEventListener("click", function (e) {
    if (!e.target.closest(".js-start-soiree")) return;
    e.preventDefault(); e.stopPropagation();
    try { var w = load("alaab_welcome", {}) || {};
      save("alaab_welcome", { done: true, skipped: !w.people, people: w.people || null,
        device: w.device || null, mode: "session", at: Date.now() }); } catch (err) {}
    document.documentElement.setAttribute("data-welcome", "0");
    suit = { people: null, device: null }; applyFilter("all", true);
    var sum = document.getElementById("choicesummary"); if (sum) sum.hidden = true;
    paintReturnStrip();
    var org = load("alaab_organizer", null);
    var sess = org && Array.isArray(org.hrefs) && org.status !== "done" && org.status !== "left"
      ? { plan: org.hrefs, idx: org.idx, finished: false } : load("alaab_session", null);
    if (sess && Array.isArray(sess.plan) && sess.plan.length) {
      /* جلسة جارية: لا نكتب فوقها — نكمّلها */
      var nx2 = document.querySelector("#sessionbar [data-snext]");
      if (nx2) { nx2.click(); return; }
    }
    var sBtn = document.getElementById("sessionbtn"), sBox = document.getElementById("sessionbox"),
        sStart = document.getElementById("sessionstart");
    if (sBox && sBox.hidden && sBtn) sBtn.click(); /* يقترح الترتيب الافتراضي */
    if (sStart && !sStart.disabled) sStart.click(); /* ويفتح أول لعبة فورًا */
    else if (sBtn) sBtn.focus();
  }, true);
  var explainBtn = document.getElementById("wexplainbtn"), explain = document.getElementById("wexplain");
  if (explainBtn && explain) explainBtn.addEventListener("click", function () {
    var open = explain.hidden;
    explain.hidden = !open;
    explainBtn.setAttribute("aria-expanded", String(open));
    explainBtn.textContent = open ? "إخفاء الشرح" : "كيف تشتغل؟";
    if (open) explain.scrollIntoView({ block: "start", behavior: "smooth" });
  });
  /* «المزيد»: إغلاق بنقر خارجها أو Escape مع رجوع التركيز لملخصها */
  var more = document.getElementById("moremenu");
  if (more) {
    document.addEventListener("click", function (e) {
      if (more.open && !e.target.closest("#moremenu")) more.open = false;
    });
    more.addEventListener("click", function (e) {
      if (e.target.closest("#whobtn,#enclink")) more.open = false;
    });
    document.addEventListener("keydown", function (e) {
      /* نافذة مفتوحة فوق القائمة (أسماء/إعدادات/نمط) تأخذ Escape أولًا */
      var dlgOpen = ["spnames", "devbox", "famdlg", "honordlg", "modedlg"].some(function (id) {
        var d = document.getElementById(id); return d && !d.hidden; });
      if (e.key === "Escape" && more.open && !dlgOpen) {
        e.preventDefault(); e.stopPropagation(); more.open = false;
        var sm = more.querySelector("summary"); if (sm) sm.focus();
      }
    }, true);
  }
  /* انضمّوا لغرفة (21b): الغرف مشفّرة ورمز الغرفة وحده للتعريف —
     لا يدخّل أحدًا ولا نفتح بسببه قناة مكشوفة. الطرق الصادقة:
     (١) لصق رابط الدعوة الكامل (فيه مفتاح/سرّ في الـfragment)،
     (٢) المافيا/الشفرة يدويًا: رمز + سرّ دخول ١٠ خانات من الشاشة.
     غير ذلك رسالة صريحة بلا تنقّل. */
  var joinPanel = document.getElementById("joinpanel");
  var JOIN_PAGES = ["seenjeem.html", "codenames.html", "hurouf.html",
    "suwar.html", "wsh.html", "jawlat.html", "mafia.html", "makrak.html",
    "couples-online.html", "monopoly.html"];
  function joinErr(msg, focusId) {
    var err = document.getElementById("joinerr");
    if (err) err.textContent = msg;
    var f = focusId && document.getElementById(focusId);
    if (f) f.focus();
  }
  function normJoinCode(raw) {
    return String(raw || "")
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); })
      .toUpperCase().replace(/[^A-Z0-9]/g, "");
  }
  /* رابط دعوة ملصوق → وجهة محلية آمنة أو null. لا نثق بالمضيف/المسار:
     الصفحة من قائمة بيضاء، والرمز والـfragment بمحارف صارمة فقط. */
  function parseJoinLink(text) {
    var t = String(text || "").trim();
    if (!t) return null;
    var page = null;
    for (var i = 0; i < JOIN_PAGES.length; i++) {
      if (t.indexOf(JOIN_PAGES[i]) >= 0) { page = JOIN_PAGES[i]; break; }
    }
    if (!page) return null;
    var code = normJoinCode((t.match(/[?&]room=([A-Za-z0-9]+)/) || [])[1] || "");
    if (code.length < 3 || code.length > 8) return null;
    var frag = t.indexOf("#") >= 0 ? t.slice(t.indexOf("#") + 1) : "";
    if (!/^[A-Za-z0-9_=&-]+$/.test(frag)) return null;
    var hasKey = /(^|&)k=[A-Za-z0-9_-]{43}(&|$)/.test(frag);
    var hasSecret = /(^|&)i=[A-Z0-9]{10}(&|$)/.test(frag);
    if (!hasKey && !hasSecret) return null;
    var v2 = /[?&]v=2(&|#|$)/.test(t) && page === "seenjeem.html" ? "&v=2" : "";
    return page + "?room=" + encodeURIComponent(code) + v2 + "#" + frag;
  }
  function setJoin(open) {
    if (!joinPanel) return;
    joinPanel.hidden = !open;
    [].forEach.call(document.querySelectorAll('[data-home="join"]'), function (b) {
      b.setAttribute("aria-expanded", String(open)); });
    if (open) {
      joinPanel.scrollIntoView({ block: "center" });
      var inp = document.getElementById("joinlink");
      if (inp) inp.focus({ preventScroll: true });
    }
  }
  function syncJoinSecret() {
    var game = document.getElementById("joingame");
    var wrap = document.getElementById("joinsecretwrap");
    if (game && wrap) wrap.hidden =
      !(game.value === "mafia.html" || game.value === "codenames.html");
  }
  var joinGameSel = document.getElementById("joingame");
  if (joinGameSel) {
    joinGameSel.addEventListener("change", syncJoinSecret);
    syncJoinSecret();
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest('[data-home="join"]')) {
      setJoin(joinPanel && joinPanel.hidden);
    } else if (e.target.closest("#joinclose")) setJoin(false);
    else if (e.target.closest("#joingo")) {
      var link = (document.getElementById("joinlink") || {}).value || "";
      if (link.trim()) {
        var dest = parseJoinLink(link);
        if (!dest) {
          joinErr("الرابط ناقص — الصقوه كاملًا مثل ما وصلكم (فيه رمز الغرفة ومفتاحها بعد #)، أو امسحوا QR من شاشة المضيف.", "joinlink");
          return;
        }
        joinErr("");
        location.href = dest;
        return;
      }
      var game = document.getElementById("joingame").value;
      var code = normJoinCode(document.getElementById("joincode").value);
      if (game === "mafia.html" || game === "codenames.html") {
        var secret = normJoinCode(
          (document.getElementById("joinsecret") || {}).value);
        if (code.length !== 4) {
          joinErr("رمز الغرفة ٤ خانات — اكتبوه مثل ما يظهر على شاشة المضيف.", "joincode");
          return;
        }
        if (secret.length !== 10) {
          joinErr("سرّ الدخول ١٠ خانات، ظاهر على شاشة المضيف جنب الرمز — بدونه ما أحد يدخل الغرفة.", "joinsecret");
          return;
        }
        joinErr("");
        location.href = game + "?room=" + encodeURIComponent(code) +
          "#i=" + encodeURIComponent(secret);
        return;
      }
      joinErr("هذه اللعبة غرفتها مشفّرة: الرمز وحده ما يدخّلكم. امسحوا QR من شاشة المضيف أو الصقوا رابط الدعوة كاملًا فوق.", "joinlink");
    }
  });
  ["joinlink", "joincode", "joinsecret"].forEach(function (id) {
    var inp = document.getElementById(id);
    if (inp) inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); document.getElementById("joingo").click(); }
      if (e.key === "Escape") { e.preventDefault(); setJoin(false); }
    });
  });
  /* رفّ الليلة: ستّ بطاقات بداية سريعة — مفضلة/أخيرة أولًا ثم مرشّحة
     من المصدر الموحّد، بلا أولوية دائمة لأي لعبة */
  (function tonightShelf() {
    var row = document.getElementById("tonightrow");
    if (!row || !window.ALAAB_GAMES) return;
    var picked = [], seen = {};
    function take(id) {
      if (!id || seen[id] || picked.length >= 6) return;
      var a = cardById(id); if (!a) return;
      seen[id] = 1; picked.push(a);
    }
    /* تنويع فعلي (2.11): الشخصي (مفضلة/أخيرة) سقفه ٣ من ٦ مهما كثر،
       والنصف الثاني دائمًا أجواء/ميكانيكيات جديدة — رفّ لا يكرر ذوقك فقط */
    var why = {};
    favs.forEach(function (id) { if (picked.length < 3) { take(id); if (seen[id]) why[id] = "من مفضلتكم ♥"; } });
    var recent = load("alaab_recent", []); if (Array.isArray(recent))
      recent.forEach(function (h) { if (picked.length >= 3) return;
        var a = cardByAnyHref(h); if (a) { take(a.getAttribute("data-g"));
          if (seen[a.getAttribute("data-g")] && !why[a.getAttribute("data-g")]) why[a.getAttribute("data-g")] = "لعبتوها قريبًا"; } });
    /* تنويع الرف (مراجعة 2.10 D5): الترشيح الخام يهيمن عليه مصغرات
       المباراة (جهاز+جو+عدد مثالي). جشع بقيود: ميكانيكية لا تتكرر
       ومصغرة مباراة واحدة في الرف، ثم تخفيف تدريجي إن ضاقت المجموعة.
       المفضلة/الأخيرة اختيار المستخدم فلا تُقيَّد. */
    var ranked = ALAAB_GAMES.suitable({ people: 4, device: "b", mood: "l", favorites: favs });
    function shelfPass(uniqueMech, matchCap) {
      var mechs = {}, mk = 0;
      picked.forEach(function (a) {
        var g = ALAAB_GAMES.get(a.getAttribute("data-g"));
        if (g) { mechs[g.mechanic] = 1; if (g.match) mk++; }
      });
      ranked.forEach(function (r) {
        if (picked.length >= 6 || seen[r.id]) return;
        if (uniqueMech && mechs[r.game.mechanic]) return;
        if (r.game.match && mk >= matchCap) return;
        take(r.id); mechs[r.game.mechanic] = 1; if (r.game.match) mk++;
      });
    }
    shelfPass(true, 1);
    shelfPass(true, 2);
    shelfPass(false, 2);
    ranked.forEach(function (r) { take(r.id); });
    cards.forEach(function (a) { take(a.getAttribute("data-g")); });
    row.innerHTML = picked.map(function (a) {
      var id = a.getAttribute("data-g"), m = meta(a);
      var g = ALAAB_GAMES.get(id) || {};
      return '<button type="button" class="tonight-card" data-tonight="' + esc(id) + '">' +
        '<img src="img/covers/' + esc(id) + '.svg" alt="" width="800" height="500" loading="lazy" decoding="async">' +
        "<b>" + esc(a.querySelector("h2").textContent.trim()) + "</b><small>" +
        "<bdi>" + esc(m.p) + "</bdi> · ~<bdi>" + arNum(g.minutes || "") + "</bdi> دقيقة</small>" +
        '<span class="tonight-why">' + esc(why[id] || "جوّ مختلف الليلة") + "</span></button>";
    }).join("");
    row.addEventListener("click", function (e) {
      var b = e.target.closest("[data-tonight]"); if (!b) return;
      document.documentElement.setAttribute("data-welcome", "0");
      var a = cardById(b.getAttribute("data-tonight"));
      if (a) a.click();
    });
  })();
  /* العبوا بعدها: ثلاث من نفس الجو بعد إغلاق لعبة، وتختفي داخل جلسة/قائمة */
  (function nextUp() {
    var boxEl = document.getElementById("nextup"), playEl = document.getElementById("play");
    if (!boxEl || !playEl || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (!playEl.hidden) { boxEl.hidden = true; return; }
      var org = load("alaab_organizer", null);
      if ((org && (org.status === "playing" || org.status === "early-exit" || org.status === "ready")) ||
          queue.length) { boxEl.hidden = true; return; }
      var recent = load("alaab_recent", []);
      var last = Array.isArray(recent) && recent[0] ? cardByAnyHref(recent[0]) : null;
      if (!last) { boxEl.hidden = true; return; }
      var t = meta(last).t;
      var picks = cards.filter(function (a) { return a !== last && meta(a).t === t; }).slice(0, 3);
      if (!picks.length) { boxEl.hidden = true; return; }
      boxEl.innerHTML = "<h3>العبوا بعدها</h3><div class=\"rs-row\">" + picks.map(function (a) {
        return chipHTML("next", a.getAttribute("href"), a);
      }).join("") + "</div>";
      boxEl.hidden = false;
    }).observe(playEl, { attributes: true, attributeFilter: ["hidden"] });
    boxEl.addEventListener("click", function (e) {
      var b = e.target.closest("[data-rs-href]"); if (!b) return;
      var a = cardByAnyHref(b.getAttribute("data-rs-href")); if (a) a.click();
    });
  })();
  paintReturnStrip();
  /* سكربت الجلسة في index.html يقدّم جلسة منتهية بعد رسمنا الأول: أعد الرسم
     بعده (مهلة صفر تكفي لتنفيذ السكربتات المتزامنة التالية) وعند اكتمال
     التحميل، حتى يطابق الشريط الحالة الفعلية دائمًا (09) */
  setTimeout(paintReturnStrip, 0);
  window.addEventListener("load", paintReturnStrip);
  paintFavs(); applyFilter(["all", "1", "2", "many", "fav"].indexOf(filter) >= 0 ? filter : "all");
  if (!advancedOnLoad) paintQueue(queueDoneOnLoad ? "🏁 خلصت قائمة اللعب!" : undefined, queueDoneOnLoad);
  window.__alaabCatalog = { favs: function () { return favs.slice(); }, queue: function () { return queue.slice(); },
    filter: function () { return filter; }, setFilter: function (f) { applyFilter(f); }, cards: cards.length,
    setSuitability: function (people, device) {
      suit = { people: people || null, device: device || null }; applyFilter(filter);
    },
    clearSuitability: function () { suit = { people: null, device: null }; applyFilter(filter); },
    suitability: function () { return { people: suit.people, device: suit.device }; },
    suitableCount: suitableCount, visibleCount: function () { return visibleCards().length; },
    searchQuery: function () { return query; },
    metaIds: Object.keys(META), queueAt: function () { return queueAt; },
    queueCur: function () { return queueCur; }, queueFinished: function () { return queueFin; },
    queueEarly: function () { return queueEarly; },
    paintReturnStrip: paintReturnStrip, normAr: normAr,
    devFilter: function () { return devFilter; },
    typeFilter: function () { return typeFilter; },
    setStageFilters: function (d, t) { devFilter = d || "all"; typeFilter = t || "all"; applyFilter(filter); } };
})();
