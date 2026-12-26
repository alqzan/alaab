/* «ألعاب» — لوحة تحكم محلية بلا كود وبلا خادم:
   ١) إدارة محتوى: مسودة/مراجعة/مزروع يلعب غير معتمد/اعتماد (٨٥+ بتقييم بشري)/
      تعطيل/بلاغ + حساسية مفروضة في اللعب + تقييم ١٠٠. بنوك مغطاة بمحوّلات
      js/alaab-banks.js (١١ لعبة/وضعًا) تُزرع عند الطلب حتى لا تنفجر مساحة الجهاز.
   ٢) الكتالوج: تعطيل/حذف/استرجاع لعبة محليًا.  ٣) إعدادات: وضع عائلي،
      جولات/مؤقت/لاعبون للألعاب الثلاث، PIN محلي اختياري.  ٤) إحصائيات محلية.
   كل شيء في localStorage على هذا الجهاز؛ لا يُرسل أي شيء لأي مكان. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var tab = "content", err = "", msg = "";
  var filter = { game: "", status: "", q: "" };
  var selectedId = null;
  var GAME_NAMES = {};
  ALAAB_BANKS.games().forEach(function (g) { GAME_NAMES[g] = ALAAB_BANKS.nameOf(g); });
  var MANUAL_GAMES = ["mz", "bm", "nh"]; /* اليدوي المعتمد يدخل لعبها فقط */
  var unlocked = !ALAAB_CONTENT.hasPin() ||
    (function () { try { return sessionStorage.getItem("alaab_admin_unlocked") === "1"; } catch (e) { return false; } })();
  var catalogCards = ALAAB_CATALOG_STATE.snapshot();

  function esc(s) { return NG.esc(s); }
  function seedSmall() { /* البنوك الثلاثة الصغيرة محمّلة أصلًا في admin.html */
    var n = 0, fail = "";
    MANUAL_GAMES.forEach(function (g) {
      var r = ALAAB_BANKS.seed(g);
      if (r.ok) n += r.added; else fail = r.error;
    });
    if (fail) err = fail;
    return n;
  }
  /* بنوك كبيرة: تُحمَّل بياناتها عند الطلب وتُزرع لعبةً لعبة (مساحة الجهاز محدودة) */
  function loadScripts(list) {
    return list.reduce(function (chain, src) {
      return chain.then(function () {
        return new Promise(function (resolve, reject) {
          var el = document.createElement("script");
          el.src = src; el.onload = resolve; el.onerror = reject;
          document.body.appendChild(el);
        });
      });
    }, Promise.resolve());
  }
  function seedGame(game) {
    var bank = ALAAB_BANKS.BANKS[game];
    if (!bank) { err = "اختر لعبة مغطاة أولًا من فلتر اللعبة"; render(); return; }
    msg = "جارٍ تحميل بنك " + GAME_NAMES[game] + " وزرعه…"; render();
    loadScripts(bank.scripts).then(function () {
      var r = ALAAB_BANKS.seed(game);
      err = ""; msg = "";
      if (!r.ok) err = r.error;
      else msg = r.added ? "زُرع " + NG.arNum(r.added) + " عنصرًا من " + GAME_NAMES[game] +
        " بحالة «مزروع — يلعب، غير معتمد فرديًا»" : "بنك " + GAME_NAMES[game] + " مزروع أصلًا — لا جديد";
      render();
    }).catch(function () { err = "تعذّر تحميل بيانات البنك"; msg = ""; render(); });
  }
  function scoreCell(it) {
    var sc = ALAAB_CONTENT.score(it);
    if (it.status === "seeded" && !sc)
      return "غير مُقيّم فرديًا" + (it.expectedGrade != null
        ? '<div class="ng-mini">درجة بنك متوقعة ' + NG.arNum(it.expectedGrade) + "/١٠</div>" : "");
    return NG.arNum(sc) + "/١٠٠" + (sc >= ALAAB_CONTENT.APPROVE_MIN ? " ✅" : "");
  }
  function emptyBankWarnings() {
    var byGame = {};
    ALAAB_CONTENT.list({}).forEach(function (it) {
      if (it.source !== "bank") return;
      byGame[it.game] = byGame[it.game] || { total: 0, playable: 0 };
      byGame[it.game].total++;
      if (it.status === "seeded" || it.status === "approved") byGame[it.game].playable++;
    });
    return Object.keys(byGame).filter(function (g) {
      return byGame[g].total && !byGame[g].playable; }).map(function (g) {
      return "⚠️ بنك «" + (GAME_NAMES[g] || g) + "» كله خارج اللعب (" +
        NG.arNum(byGame[g].total) + " عنصرًا معطّلًا/مُبلَّغًا) — اللعبة ستعلن فراغها ولن يعود المعطّل بصمت.";
    });
  }
  function loadCatalog() {
    if (catalogCards.length) return;
    if (!window.fetch) return;
    fetch("index.html").then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      catalogCards = [].slice.call(doc.querySelectorAll("a.game")).map(function (a) {
        return { id: a.getAttribute("data-g") || a.getAttribute("href"),
          name: (a.querySelector("h2") || {}).textContent || a.getAttribute("href"),
          href: a.getAttribute("href") };
      });
      if (tab === "catalog") render();
    }).catch(function () {});
  }
  function tabsHTML() {
    var c = ALAAB_CONTENT.counts();
    return '<div class="ng-tabs" role="tablist">' +
      [["content", "🗂 إدارة المحتوى (" + NG.arNum(c.total) + ")"],
       ["catalog", "🎮 ألعاب الكتالوج"],
       ["settings", "⚙️ إعدادات المضيف والألعاب"],
       ["stats", "📊 إحصائيات اللعب"]].map(function (t) {
        return '<button type="button" class="ng-chip" data-a="tab" data-v="' + t[0] +
          '" aria-pressed="' + String(tab === t[0]) + '">' + t[1] + "</button>";
      }).join("") + "</div>" +
      (c.openReports ? '<p class="ng-sub">🚩 بلاغات مفتوحة: <b>' + NG.arNum(c.openReports) + "</b></p>" : "") +
      (err ? '<p class="ng-err" role="alert">' + esc(err) + "</p>" : "") +
      (msg ? '<p class="ng-sub">' + esc(msg) + "</p>" : "");
  }
  function statusBtns(it) {
    var next = { draft: [["review", "أرسل للمراجعة"], ["disabled", "عطّل"]],
      review: [["approved", "✅ اعتمد"], ["draft", "رجّع مسودة"], ["disabled", "عطّل"]],
      seeded: [["approved", "✅ اعتمد بعد التقييم"], ["review", "أرسل للمراجعة"], ["disabled", "عطّل"]],
      approved: [["disabled", "عطّل"], ["review", "أعد المراجعة"]],
      disabled: (it.source === "bank" ? [["seeded", "أعد للعب كمزروع"]] : [])
        .concat([["review", "أعد للمراجعة"], ["draft", "مسودة"]]),
      reported: [["review", "راجع البلاغ"], ["disabled", "عطّل نهائيًا"], ["approved", "✅ اعتمد رغم البلاغ"]] }[it.status] || [];
    return next.map(function (n) {
      return '<button type="button" class="ng-btn small" data-a="status" data-v="' + esc(it.id) + "|" + n[0] + '">' + n[1] + "</button>";
    }).join(" ");
  }
  function editorHTML(it) {
    if (!it) return "";
    var sc = ALAAB_CONTENT.score(it);
    return '<div class="ng-card wide"><h2>✏️ تحرير وتقييم: ' + esc(it.title) + "</h2>" +
      '<div class="ng-form">' +
      '<label>العنوان <input class="ng-input" id="ed-title" value="' + esc(it.title) + '"></label>' +
      '<label>النص/الوصف <input class="ng-input" id="ed-body" value="' + esc(it.body) + '"></label>' +
      '<label>الإجابة/القيمة <input class="ng-input" id="ed-answer" value="' + esc(it.answer) + '"></label>' +
      '<label>وسوم (بفواصل) <input class="ng-input" id="ed-tags" value="' + esc(it.tags.join("، ")) + '"></label>' +
      '<label>الحساسية <select class="ng-select" id="ed-sens">' +
      ALAAB_CONTENT.SENSITIVITY.map(function (s) {
        return '<option value="' + s + '"' + (s === it.sensitivity ? " selected" : "") + ">" +
          ALAAB_CONTENT.SENS_AR[s] + "</option>"; }).join("") + "</select></label>" +
      Object.keys(ALAAB_CONTENT.WEIGHTS).map(function (k) {
        var max = ALAAB_CONTENT.WEIGHTS[k];
        return '<div class="ng-slider-row"><span>' + ALAAB_CONTENT.LABELS[k] + " (من " + NG.arNum(max) + ')</span>' +
          '<b id="sc-' + k + '">' + NG.arNum(it.scores[k] || 0) + "</b>" +
          '<input type="range" min="0" max="' + max + '" step="1" value="' + (it.scores[k] || 0) +
          '" data-score="' + k + '" aria-label="' + ALAAB_CONTENT.LABELS[k] + '"></div>';
      }).join("") +
      (it.source === "bank" ? '<p class="ng-mini">عنصر بنك' +
        (it.reviewSource ? " · مصدر مراجعة البنك: " + esc(it.reviewSource) : " · بلا مصدر مراجعة موثق") +
        (it.expectedGrade != null ? " · درجة البنك المتوقعة " + NG.arNum(it.expectedGrade) + "/١٠ (مستوى لعبة، لا عنصر)" : "") +
        (it.edited ? " · ✏️ معدَّل من اللوحة ويُطبَّق في اللعب" : "") +
        (it.tombstone ? " · 🪦 معطّل نهائيًا (tombstone)" : "") + "</p>" : "") +
      '<p class="ng-sub">المجموع: <b id="sc-total">' + NG.arNum(sc) + "</b> / ١٠٠ — الاعتماد من " +
      NG.arNum(ALAAB_CONTENT.APPROVE_MIN) + " فأعلى" + (sc >= ALAAB_CONTENT.APPROVE_MIN ? " ✅" : " ⚠️") + "</p>" +
      '<div class="ng-row"><button type="button" class="ng-btn ok" data-a="save-edit">💾 احفظ التحرير والتقييم</button>' +
      '<button type="button" class="ng-btn danger" data-a="delete-item">' +
      (it.source === "bank" ? "🪦 عطّل نهائيًا (لن يعود للعب)" : "🗑 احذف العنصر فعليًا") + "</button>" +
      '<button type="button" class="ng-btn ghost" data-a="close-edit">إغلاق</button></div>' +
      "</div></div>";
  }
  function contentHTML() {
    var items = ALAAB_CONTENT.list(filter);
    var reports = ALAAB_CONTENT.reports().filter(function (r) { return !r.resolved; });
    var h = '<div class="ng-card wide"><div class="ng-form">' +
      '<label>اللعبة <select class="ng-select" id="f-game"><option value="">الكل</option>' +
      Object.keys(GAME_NAMES).map(function (g) {
        return '<option value="' + g + '"' + (filter.game === g ? " selected" : "") + ">" + GAME_NAMES[g] + "</option>";
      }).join("") + "</select></label>" +
      '<label>الحالة <select class="ng-select" id="f-status"><option value="">الكل</option>' +
      ALAAB_CONTENT.STATUSES.map(function (s) {
        return '<option value="' + s + '"' + (filter.status === s ? " selected" : "") + ">" +
          ALAAB_CONTENT.STATUS_AR[s] + "</option>"; }).join("") + "</select></label>" +
      '<label>بحث <input class="ng-input" id="f-q" value="' + esc(filter.q) + '" placeholder="كلمة في العنوان أو الوسوم…"></label>' +
      '<div class="ng-row"><button type="button" class="ng-btn" data-a="apply-filter">🔍 طبّق الفلترة</button>' +
      '<button type="button" class="ng-btn ghost" data-a="seed">🌱 ازرع البنوك الصغيرة الثلاثة</button>' +
      '<button type="button" class="ng-btn ghost" data-a="seed-game">🌱 ازرع بنك اللعبة المختارة بالفلتر</button></div>' +
      '<p class="ng-mini">وضع المضيف الحالي: <b>' + ALAAB_CONTENT.HOST_MODE_AR[ALAAB_CONTENT.hostSettings().mode] +
      "</b> (يُغيَّر من تبويب الإعدادات ويُفرض في اللعب). التغطية: " +
      NG.arNum(ALAAB_BANKS.games().length) + " لعبة/وضعًا بمحوّلات بنوك؛ بقية الكتالوج بلا إدارة محتوى بعد. " +
      "المزروع يلعب دون ادعاء اعتماد فردي؛ الاعتماد بتقييم بشري ٨٥+ فقط.</p>" +
      emptyBankWarnings().map(function (w) { return '<p class="ng-err" role="alert">' + esc(w) + "</p>"; }).join("") +
      "</div></div>";
    if (reports.length) {
      h += '<div class="ng-card wide"><h2>🚩 بلاغات مفتوحة</h2>' + reports.map(function (r) {
        return '<p class="ng-sub">' + esc(GAME_NAMES[r.game] || r.game) + " · " + esc(r.itemId) + " — " + esc(r.reason) +
          ' <button type="button" class="ng-btn small ok" data-a="resolve" data-v="' + esc(r.id) + '|restore">أعد العنصر للعب</button>' +
          ' <button type="button" class="ng-btn small danger" data-a="resolve" data-v="' + esc(r.id) + '|disable">عطّل العنصر</button></p>';
      }).join("") + "</div>";
    }
    h += '<div class="ng-table-wrap"><table class="ng-table"><thead><tr><th>العنصر</th><th>اللعبة</th>' +
      "<th>الحالة</th><th>التقييم</th><th>الحساسية</th><th>إجراءات</th></tr></thead><tbody>" +
      (items.length ? items.slice(0, 200).map(function (it) {
        var sc = ALAAB_CONTENT.score(it);
        return "<tr><td><b>" + esc(it.title) + '</b><div class="ng-mini">' + esc(it.body) +
          (it.answer ? " · " + esc(it.answer) : "") +
          (it.tags.length ? " · 🏷 " + esc(it.tags.join("، ")) : "") +
          (it.edited ? " · ✏️ معدَّل ويُطبَّق في اللعب" : "") +
          (it.tombstone ? " · 🪦 tombstone" : "") + "</div></td>" +
          "<td>" + esc(GAME_NAMES[it.game] || it.game) + "</td>" +
          '<td><span class="ng-status ' + it.status + '">' + ALAAB_CONTENT.STATUS_AR[it.status] + "</span></td>" +
          '<td class="num">' + scoreCell(it) + "</td>" +
          "<td>" + ALAAB_CONTENT.SENS_AR[it.sensitivity] + "</td>" +
          '<td><button type="button" class="ng-btn small" data-a="edit" data-v="' + esc(it.id) + '">✏️ حرّر/قيّم</button> ' +
          statusBtns(it) + "</td></tr>";
      }).join("") : '<tr><td colspan="6">لا عناصر هنا — ازرعوا البنوك أو أضيفوا عنصرًا جديدًا تحت.</td></tr>') +
      "</tbody></table>" +
      (items.length > 200 ? '<p class="ng-mini">يُعرض أول ٢٠٠ من ' + NG.arNum(items.length) + " — ضيّقوا الفلترة</p>" : "") +
      "</div>";
    h += editorHTML(selectedId ? ALAAB_CONTENT.get(selectedId) : null);
    h += '<div class="ng-card wide"><h2>➕ عنصر جديد (مسودة)</h2><div class="ng-form">' +
      '<label>اللعبة <select class="ng-select" id="new-game">' +
      MANUAL_GAMES.map(function (g) { return '<option value="' + g + '">' + GAME_NAMES[g] + "</option>"; }).join("") +
      "</select></label>" +
      '<p class="ng-mini">العنصر اليدوي المعتمد يدخل لعب هذه الثلاث فقط؛ بنوك الألعاب الأخرى مركّبة الصيغة ' +
      "(مشتتات/صور/ترتيب) فتُدار بالتحرير والتعطيل والبلاغ لا بالإضافة اليدوية.</p>" +
      '<label>العنوان <input class="ng-input" id="new-title" placeholder="المزاد: اسم الفئة · السوق: اسم البضاعة · النصف: الكلمة الأولى"></label>' +
      '<label>النص <input class="ng-input" id="new-body" placeholder="المزاد: وصف الفئة · السوق: وصف البضاعة · النصف: الكلمة الثانية"></label>' +
      '<label>الإجابة/القيمة <input class="ng-input" id="new-answer" placeholder="المزاد: السقف (رقم) · السوق: القيمة الأساسية · النصف: روابط مقبولة بفواصل"></label>' +
      '<label>وسوم <input class="ng-input" id="new-tags" placeholder="وسم، وسم"></label>' +
      '<label>الحساسية <select class="ng-select" id="new-sens">' +
      ALAAB_CONTENT.SENSITIVITY.map(function (s) { return '<option value="' + s + '">' + ALAAB_CONTENT.SENS_AR[s] + "</option>"; }).join("") +
      "</select></label>" +
      '<p class="ng-mini">يبدأ مسودة بتقييم صفري: قيّموه من «حرّر/قيّم» ثم أرسلوه للمراجعة واعتمدوه من ٨٥ فأعلى ليدخل اللعب.</p>' +
      '<button type="button" class="ng-btn big" data-a="add-item">أضف كمسودة</button>' +
      "</div></div>";
    h += '<div class="ng-card wide"><h2>⬇️⬆️ تصدير واستيراد</h2>' +
      '<textarea class="ng-textarea" id="io" aria-label="بيانات المحتوى JSON" placeholder="الصقوا JSON هنا للاستيراد، أو اضغطوا تصدير لعرض الحالي"></textarea>' +
      '<div class="ng-row"><button type="button" class="ng-btn" data-a="export">تصدير JSON</button>' +
      '<button type="button" class="ng-btn" data-a="import">استيراد JSON</button></div>' +
      '<p class="ng-mini">المستورد المعتمد بتقييم أقل من ٨٥ يرجع تلقائيًا لقيد المراجعة — لا تجاوز لبوابة الجودة.</p></div>';
    return h;
  }
  function catalogHTML() {
    var st = ALAAB_CATALOG_STATE.get();
    if (!catalogCards.length)
      return '<div class="ng-card wide"><p class="ng-sub">ما وصلت قائمة الكتالوج بعد — افتحوا <a href="index.html">الصفحة الرئيسية</a> مرة واحدة ثم ارجعوا هنا.</p></div>';
    return '<p class="ng-sub">التعطيل والحذف هنا <b>محليان على هذا الجهاز</b>: البطاقة تختفي من الكتالوج وقائمة اللعب والمفضلة، وملفات اللعبة لا تُمس. الاسترجاع من هنا أي وقت.</p>' +
      '<div class="ng-table-wrap"><table class="ng-table"><thead><tr><th>اللعبة</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>' +
      catalogCards.map(function (c) {
        var mode = st.deleted.indexOf(c.id) >= 0 ? "deleted" : st.disabled.indexOf(c.id) >= 0 ? "disabled" : "on";
        var label = mode === "on" ? "✅ ظاهرة" : mode === "disabled" ? "⏸ معطّلة" : "🗑 محذوفة من الكتالوج";
        return "<tr><td><b>" + esc(c.name.trim()) + '</b><div class="ng-mini">' + esc(c.href) + "</div></td>" +
          "<td>" + label + "</td><td>" +
          (mode !== "on" ? '<button type="button" class="ng-btn small ok" data-a="cat" data-v="' + esc(c.id) + '|on">استرجع</button> ' : "") +
          (mode === "on" ? '<button type="button" class="ng-btn small warn" data-a="cat" data-v="' + esc(c.id) + '|disabled">عطّل</button> ' : "") +
          (mode !== "deleted" ? '<button type="button" class="ng-btn small danger" data-a="cat" data-v="' + esc(c.id) + '|deleted">احذف من الكتالوج</button>' : "") +
          "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function pct(x) { return NG.arNum(Math.round(x * 100)) + "٪"; }
  function statsHTML() {
    var rows = ALAAB_STATS.summary();
    var nameOf = {};
    catalogCards.forEach(function (c) { nameOf[c.id] = c.name.trim(); });
    Object.keys(GAME_NAMES).forEach(function (g) { nameOf[g] = GAME_NAMES[g]; });
    var tot = rows.reduce(function (a, r) {
      a.start += r.start; a.complete += r.complete; a.skip += r.skip; a.replay += r.replay; return a;
    }, { start: 0, complete: 0, skip: 0, replay: 0 });
    var h = '<div class="ng-stat-cards">' +
      [["بدايات لعب", tot.start], ["إكمالات", tot.complete], ["تخطيات", tot.skip], ["إعادات", tot.replay]]
        .map(function (s) { return '<div class="ng-stat-card"><b>' + NG.arNum(s[1]) + "</b><span>" + s[0] + "</span></div>"; }).join("") +
      "</div>" +
      '<p class="ng-sub">إحصائيات هذا الجهاز فقط، تُسجَّل من فتح البطاقة وبدء اللعبة وإكمالها وتخطي جولاتها وإعادتها. الألعاب القديمة تظهر من أول فتح لبطاقتها.</p>';
    h += '<p class="ng-kicker">مؤشرات المتعة الاجتماعية (لا الاستخدام فقط)</p>' +
      '<div class="ng-table-wrap"><table class="ng-table"><thead><tr><th>اللعبة</th><th>الشعبية</th>' +
      "<th>زمن أول لعب</th><th>إكمال الجولة</th><th>استمرار طوعي</th><th>انسحاب/تخطي</th>" +
      "<th>استئناف ناجح</th><th>تنوع الفائزين</th><th>إكمال اللعبة</th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (r) {
        return "<tr><td><b>" + esc(nameOf[r.id] || r.id) + "</b>" +
          '<div class="ng-mini">فتح ' + NG.arNum(r.open) + " · بدأ " + NG.arNum(r.start) +
          " · أكمل " + NG.arNum(r.complete) + " · إعادة " + NG.arNum(r.replay) + "</div></td>" +
          '<td class="num">' + pct(r.popularity) + "</td>" +
          '<td class="num">' + (r.avgFirstPlaySec ? NG.arNum(Math.round(r.avgFirstPlaySec)) + " ث" : "—") + "</td>" +
          '<td class="num">' + pct(r.roundCompletionRate) + " (" + NG.arNum(r.roundComplete) + "/" + NG.arNum(r.roundStart) + ")</td>" +
          '<td class="num">' + pct(r.voluntaryRate) + " (" + NG.arNum(r.voluntaryContinue) + ")</td>" +
          '<td class="num">' + pct(r.withdrawalRate) + " (" + NG.arNum(r.skip + r.abandon) + ")</td>" +
          '<td class="num">' + (r.resumeOk + r.resumeFail ? pct(r.resumeRate) + " (" + NG.arNum(r.resumeOk) + "/" + NG.arNum(r.resumeOk + r.resumeFail) + ")" : "—") + "</td>" +
          '<td class="num">' + NG.arNum(r.uniqueWinners) + " فائزًا مختلفًا</td>" +
          '<td class="num">' + pct(r.completionRate) + "</td></tr>";
      }).join("") : '<tr><td colspan="9">لا إحصائيات بعد — العبوا لعبة وارجعوا.</td></tr>') +
      "</tbody></table></div>" +
      '<p class="ng-mini">الاستمرار الطوعي = ضغط «الجولة الجاية/لعبة ثانية» بعد إكمال جولة. ' +
      'زمن أول لعب = من ظهور شاشة اللعبة لضغط البدء. لا قياسات ميدانية مدّعاة: هذه أرقام هذا الجهاز فقط.</p>' +
      '<div class="ng-row"><button type="button" class="ng-btn danger" data-a="reset-stats">🧹 صفّروا الإحصائيات</button></div>';
    return h;
  }
  function settingsHTML() {
    var mode = ALAAB_CONTENT.hostSettings().mode;
    var h = '<div class="ng-card wide"><h2>👨‍👩‍👧 وضع المضيف (الحساسية)</h2>' +
      '<p class="ng-sub">يُفرض فعليًا في ترشيح البنوك المغطاة: «عائلي» يستبعد محتوى الكبار (adult — Couples كله)، ' +
      'و«آمن فقط» يستبعد adult وfamily معًا (منها فئات وش الصح غير المصنفة عائلية). المحظور لا يلعب أبدًا.</p>' +
      '<div class="ng-form"><label>الوضع <select class="ng-select" id="host-mode">' +
      ALAAB_CONTENT.HOST_MODES.map(function (m) {
        return '<option value="' + m + '"' + (m === mode ? " selected" : "") + ">" +
          ALAAB_CONTENT.HOST_MODE_AR[m] + "</option>"; }).join("") + "</select></label>" +
      '<button type="button" class="ng-btn" data-a="save-host">احفظ وضع المضيف</button></div></div>';
    h += '<div class="ng-card wide"><h2>🎮 إعدادات الألعاب الثلاث (تُقرأ فعليًا عند بدء اللعبة وتتغلب على إعداداتها المحلية)</h2>' +
      MANUAL_GAMES.map(function (g) {
        var gs = ALAAB_CONTENT.gameSettings(g);
        var timerLabel = g === "mz" ? "سقف وقت المزايدة (ث)" : g === "bm" ? "وقت التفاوض (ث، ٠=بلا وقت)" : "وقت المحاولة (ث، ٠=بلا وقت)";
        return '<div class="ng-form"><h3>' + GAME_NAMES[g] + "</h3>" +
          '<label>الجولات <input class="ng-input" type="number" min="1" max="30" id="gs-' + g + '-rounds" value="' + (gs.rounds || "") + '" placeholder="افتراضي اللعبة"></label>' +
          "<label>" + timerLabel + ' <input class="ng-input" type="number" min="0" max="600" id="gs-' + g + '-timer" value="' + (gs.timer != null ? gs.timer : "") + '" placeholder="افتراضي اللعبة"></label>' +
          '<label>عدد اللاعبين الافتراضي <input class="ng-input" type="number" min="2" max="8" id="gs-' + g + '-players" value="' + (gs.players || "") + '" placeholder="٤"></label>' +
          '<div class="ng-row"><button type="button" class="ng-btn" data-a="save-game-set" data-v="' + g + '">احفظ إعدادات ' + GAME_NAMES[g] + "</button>" +
          '<button type="button" class="ng-btn ghost" data-a="clear-game-set" data-v="' + g + '">أعد الافتراضي</button></div></div>';
      }).join("") +
      '<p class="ng-mini">بقية الألعاب إعداداتها داخل صفحاتها/غرفها؛ توحيدها في اللوحة مرحلة لاحقة.</p></div>';
    h += '<div class="ng-card wide"><h2>🔐 PIN اللوحة (اختياري، محلي)</h2>' +
      '<p class="ng-sub">' + (ALAAB_CONTENT.hasPin()
        ? "PIN مفعّل: اللوحة تُقفل عند فتحها في جلسة متصفح جديدة."
        : "لا PIN حاليًا: أي شخص على الجهاز يفتح اللوحة.") +
      " حاجز محلي بسيط على هذا الجهاز فقط — ليس حسابًا ولا صلاحيات؛ تلك مع الباك-إند.</p>" +
      '<div class="ng-form"><label>PIN جديد (٤+ خانات) <input class="ng-input" type="password" inputmode="numeric" id="pin-new" autocomplete="new-password"></label>' +
      '<div class="ng-row"><button type="button" class="ng-btn" data-a="set-pin">فعّل/غيّر PIN</button>' +
      (ALAAB_CONTENT.hasPin() ? '<button type="button" class="ng-btn danger" data-a="clear-pin">ألغِ PIN</button>' : "") +
      "</div></div></div>";
    h += '<div class="ng-card wide"><h2>🗂 تغطية إدارة المحتوى</h2><p class="ng-sub">مغطاة بمحوّلات بنوك (زرع/تحرير يُطبَّق/تعطيل/حساسية): ' +
      ALAAB_BANKS.games().map(function (g) { return GAME_NAMES[g]; }).join("، ") +
      ".</p><p class='ng-mini'>غير مغطاة بعد: بقية الكتالوج (ألعاب المباراة بأنماطها، المافيا، الشفرة، لمّة، فك الحروف، " +
      "من أنا؟ ببنكه المحلي الخاص، وعلى نفس الموجة وعقلية المجلس وتلميح ما يتكرر ورسمة تتناقل) — بنوك مركّبة. " +
      "زر بلاغ داخل الجولة في المزاد/السوق/النصف؛ القديمة تُبلَّغ بتعطيلها من هنا.</p></div>";
    return h;
  }
  function lockHTML() {
    return '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">🔐</div>' +
      '<h1 class="ng-title">لوحة تحكم <span class="acc">ألعاب</span></h1>' +
      '<p class="ng-sub">اللوحة مقفلة بـPIN محلي على هذا الجهاز.</p>' +
      (err ? '<p class="ng-err" role="alert">' + esc(err) + "</p>" : "") +
      '<div class="ng-card"><div class="ng-form">' +
      '<label>PIN <input class="ng-input" type="password" inputmode="numeric" id="pin-in" autocomplete="current-password"></label>' +
      '<button type="button" class="ng-btn big" data-a="unlock">افتح اللوحة</button>' +
      "</div></div></section></div>";
  }
  function render() {
    if (!unlocked) { app.innerHTML = lockHTML(); return; }
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<div class="ng-hero-ic" aria-hidden="true">🛠️</div>' +
      '<h1 class="ng-title">لوحة تحكم <span class="acc">ألعاب</span></h1>' +
      '<p class="ng-sub">إدارة محتوى وإحصائيات على هذا الجهاز فقط — بلا حساب وبلا خادم وبلا كود.</p>' +
      tabsHTML() +
      (tab === "content" ? contentHTML() : tab === "catalog" ? catalogHTML()
        : tab === "settings" ? settingsHTML() : statsHTML()) +
      "</section></div>";
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  app.addEventListener("input", function (e) {
    if (!e.target.hasAttribute || !e.target.hasAttribute("data-score")) return;
    var k = e.target.getAttribute("data-score");
    var lab = document.getElementById("sc-" + k); if (lab) lab.textContent = NG.arNum(e.target.value);
    var total = 0;
    [].forEach.call(app.querySelectorAll("[data-score]"), function (s) { total += +s.value || 0; });
    var t = document.getElementById("sc-total"); if (t) t.textContent = NG.arNum(total);
  });
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a"), v = b.getAttribute("data-v") || "";
    err = ""; msg = "";
    if (a === "tab") { tab = v; if (tab === "catalog") loadCatalog(); }
    else if (a === "unlock") {
      if (ALAAB_CONTENT.checkPin(val("pin-in"))) {
        unlocked = true;
        try { sessionStorage.setItem("alaab_admin_unlocked", "1"); } catch (e) {}
        msg = "فُتحت اللوحة";
      } else err = "PIN غير صحيح";
    }
    else if (a === "seed") { var n = seedSmall(); if (!err) msg = n ? "زُرع " + NG.arNum(n) + " عنصرًا جديدًا بحالة مزروع" : "البنوك الصغيرة مزروعة أصلًا — لا جديد"; }
    else if (a === "seed-game") { seedGame(val("f-game") || filter.game); return; }
    else if (a === "save-host") {
      var rh = ALAAB_CONTENT.setHostMode(val("host-mode"));
      if (!rh.ok) err = rh.error; else msg = "وضع المضيف: " + ALAAB_CONTENT.HOST_MODE_AR[rh.mode] + " — يُفرض في اللعب فورًا";
    }
    else if (a === "save-game-set") {
      var rg = ALAAB_CONTENT.setGameSettings(v, { rounds: val("gs-" + v + "-rounds"),
        timer: val("gs-" + v + "-timer"), players: val("gs-" + v + "-players") });
      if (!rg.ok) err = rg.error; else msg = "حُفظت إعدادات " + GAME_NAMES[v] + " — تقرأها اللعبة عند بدئها";
    }
    else if (a === "clear-game-set") {
      var rc = ALAAB_CONTENT.clearGameSettings(v);
      if (!rc.ok) err = rc.error; else msg = "رجعت " + GAME_NAMES[v] + " لإعداداتها الافتراضية/المحلية";
    }
    else if (a === "set-pin") {
      var rp = ALAAB_CONTENT.setPin(val("pin-new"));
      if (!rp.ok) err = rp.error;
      else { try { sessionStorage.setItem("alaab_admin_unlocked", "1"); } catch (e) {} msg = "فُعّل PIN اللوحة على هذا الجهاز"; }
    }
    else if (a === "clear-pin") {
      var rd = ALAAB_CONTENT.clearPin();
      if (!rd.ok) err = rd.error; else msg = "أُلغي PIN اللوحة";
    }
    else if (a === "apply-filter") {
      filter = { game: val("f-game"), status: val("f-status"), q: val("f-q").trim() };
    }
    else if (a === "status") {
      var p = v.split("|"), r = ALAAB_CONTENT.setStatus(p[0], p[1]);
      if (!r.ok) err = r.error; else msg = "صارت الحالة: " + ALAAB_CONTENT.STATUS_AR[p[1]];
    }
    else if (a === "edit") selectedId = v;
    else if (a === "close-edit") selectedId = null;
    else if (a === "delete-item") {
      if (selectedId) {
        var rr = ALAAB_CONTENT.remove(selectedId);
        if (!rr.ok) err = rr.error;
        else { selectedId = null; msg = rr.tombstone
          ? "عُطّل العنصر نهائيًا (tombstone) — لن يعود للعب، واسترجاعه من حالة «معطّل»"
          : "حُذف العنصر فعليًا من اللوحة"; }
      }
    }
    else if (a === "save-edit") {
      var it = ALAAB_CONTENT.get(selectedId); if (!it) return;
      var scores = {};
      [].forEach.call(app.querySelectorAll("[data-score]"), function (s) { scores[s.getAttribute("data-score")] = +s.value; });
      var r2 = ALAAB_CONTENT.upsert(Object.assign({}, it, {
        title: val("ed-title"), body: val("ed-body"), answer: val("ed-answer"),
        tags: val("ed-tags"), sensitivity: val("ed-sens"), scores: scores }));
      if (!r2.ok) err = r2.error; else msg = "حُفظ — التقييم " + NG.arNum(ALAAB_CONTENT.score(r2.item)) + "/١٠٠";
    }
    else if (a === "add-item") {
      if (!val("new-title").trim()) { err = "العنوان مطلوب"; render(); return; }
      var r3 = ALAAB_CONTENT.upsert({ game: val("new-game"), title: val("new-title"), body: val("new-body"),
        answer: val("new-answer"), tags: val("new-tags"), sensitivity: val("new-sens"),
        status: "draft", source: "manual", scores: {} });
      if (!r3.ok) err = r3.error;
      else { selectedId = r3.item.id; msg = "أُضيفت مسودة — قيّموها تحت ثم راجعوها واعتمدوها"; }
    }
    else if (a === "resolve") {
      var rp2 = v.split("|"), rres = ALAAB_CONTENT.resolveReport(rp2[0], rp2[1]);
      if (!rres.ok) err = rres.error;
      else msg = rp2[1] === "disable" ? "عولج البلاغ وعُطّل العنصر" : "عولج البلاغ وأُعيد العنصر لحالته قبل البلاغ";
    }
    else if (a === "export") {
      render();
      var io = document.getElementById("io"); if (io) { io.value = ALAAB_CONTENT.exportJSON(); io.select(); }
      return;
    }
    else if (a === "import") {
      var r4 = ALAAB_CONTENT.importJSON(val("io"));
      if (!r4.ok) err = r4.error;
      else msg = "استُورد " + NG.arNum(r4.added) + " عنصرًا و" + NG.arNum(r4.reportsAdded || 0) +
        " بلاغًا" + (r4.rejected ? " ورُفض " + NG.arNum(r4.rejected) : "");
    }
    else if (a === "cat") {
      var cp = v.split("|"); ALAAB_CATALOG_STATE.set(cp[0], cp[1]);
      msg = cp[1] === "on" ? "رجعت البطاقة للكتالوج" : cp[1] === "disabled" ? "عُطّلت البطاقة محليًا" : "حُذفت البطاقة من الكتالوج محليًا";
    }
    else if (a === "reset-stats") { ALAAB_STATS.reset(); msg = "صُفّرت الإحصائيات"; }
    render();
  });
  ALAAB_CONTENT.onSaveError(function (m) { if (err !== m) { err = m; render(); } });
  seedSmall();
  loadCatalog();
  render();
  window.__admin = { seedSmall: seedSmall, seedGame: seedGame, render: render };
})();
