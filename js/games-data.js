/* «ألعاب» 2.10 — مصدر البيانات الموحّد لكل لعبة (ALAAB_GAMES).
   هذا الملف هو المرجع الواحد الذي تعتمد عليه بطاقة الكتالوج، وفلتر
   العدد/الجهاز، ومنظّم الجلسة، وأي إعداد يرشّح لعبة. لا تُنسخ أعداد
   اللاعبين أو الأجهزة أو المدد في أي ملف آخر؛ من يحتاجها يقرأ من هنا
   (cardMeta للبطاقة/الفلتر بشكل META القديم، وsuitable للترشيح).

   قاعدة صارمة: min/max هما حدّا التشغيل الفعلي داخل اللعبة نفسها،
   لا «العدد المثالي». الترشيح (suitable) لا يعيد أبدًا لعبة لا تعمل
   بالعدد/الجهاز المطلوب — ideal وحده يؤثر في الترتيب لا في القبول.
   إصلاحا 2.10 الموثّقان في docs/v210/02-data-organizer.md:
   - رسمة تتناقل (dc): اللعبة ٤–٦ (js/drawchain.js) وكانت بيانات
     الترشيح تقول حتى ٨، فتُرشَّح لسبعة/ثمانية ولا تعمل.
   - مراجعة 2.10 المستقلة (docs/v210/12b-review-fixes.md): حدود
     مصغرات المباراة من محركها (زوجية ٤–٨، غيرها ٢–٨، الكاملة ٢ أو
     ٤–٨)، الشفرة ٢ أو ٤–١٦ (ثلاثة بلا وضع)، ألعاب الفريقين تبدأ
     بشخصين (واحد لكل فريق)، وCouples لا تُرشَّح إلا بموافقة صريحة.
   - وش الصح؟ (wsh): اللعبة تبدأ بلاعبين متصلين (js/wsh-host.js)
     وسقف غرفتها ١٦، وكانت بيانات الترشيح تقول ٣–١٢ فتُحجب عن
     اثنين رغم أنها تعمل، وتُرشَّح لثلاثة عشر فأكثر بلا سقف صحيح.

   الأجهزة (devices = ما تدعمه اللعبة أصلًا):
     s شاشة واحدة · b شاشة + جوالات · p جهاز واحد يتنقّل · t جهازان
   التوافق عند الترشيح (deviceOk) محافظ: لا نعد بما لا يعمل.
     - المتاح b يشغّل الكل (الشاشة للعرض والجوالات للتمرير/الإدخال).
     - المتاح p يشغّل p، ويشغّل s (الجوال شاشةً) — لا يشغّل b.
     - المتاح t يشغّل t وp وs — لا يشغّل b (يلزم جوال لكل لاعب).
     - المتاح s يشغّل s فقط.
   يعمل في المتصفح (window.ALAAB_GAMES) وفي Node (module.exports)
   حتى يختبره tools/v210-data-organizer-test.js بلا DOM. */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ALAAB_GAMES = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  /* [id, الاسم, href, min, max, idealMin, idealMax, devices, دقائق نموذجية,
      mechanic, moods(l ضحك c منافسة h هدوء f عائلي), role(opener/core/finisher),
      energy ١ هادئ..٣ عالٍ, نص اللاعبين للبطاقة, نص الجهاز للبطاقة] */
  var ROWS = [
    ["mono", "عقارات الرياض", "monopoly.html", 2, 8, 3, 6, "bp", 45, "board", "cf", "finisher", 2, "👥 ٢–٨", "📺+📱 شاشة وجوالات / جهاز واحد"],
    ["mak", "من أنا؟", "min-akoon.html", 2, 12, 2, 8, "sb", 10, "guessing", "lfc", "opener", 2, "👥 لاعبان فأكثر · ٢–٦ فرق", "📺 شاشة وحدة"],
    ["kh", "خمّن وش هو؟", "khammen.html", 2, 16, 2, 8, "sbp", 12, "guessing", "lf", "opener", 2, "👥 ٢–١٦", "📺📱 أي جهاز"],
    ["hf", "فكّ الحروف", "huruf.html", 1, 12, 1, 6, "s", 8, "word", "cf", "opener", 1, "👥 ١–١٢", "📺 شاشة وحدة"],
    ["hu", "حروف وألوف", "hurouf.html", 2, 16, 4, 8, "b", 20, "word", "cf", "core", 3, "👥 فريقان · ٢–١٦", "📺+📱 شاشة وجرس جوال"],
    ["sw", "تحدي الصور", "suwar.html", 2, 16, 4, 10, "bs", 15, "trivia", "cf", "core", 2, "👥 فريقان · ٢–١٦", "📺+📱 شاشة وجوالات"],
    ["sj", "سين جيم", "seenjeem.html", 2, 16, 4, 12, "bs", 25, "trivia", "cf", "core", 3, "👥 ٢–٤ فرق · شخصان فأكثر", "📺+📱 شاشة وجوالات"],
    ["cn", "الشفرة", "codenames.html", 2, 16, 4, 8, "bsp", 15, "word", "chf", "core", 2, "👥 ٢ ثنائي / ٤–١٦ فريقان", "📺+📱 جوالات أو شاشة"],
    ["wsh", "وش الصح؟", "wsh.html", 2, 16, 3, 10, "b", 15, "bluff", "lf", "core", 2, "👥 اثنان فأكثر", "📺+📱 تلفزيون وجوالات"],
    ["br", "برا السالفة", "bara.html", 3, 10, 4, 8, "p", 12, "deduction", "lf", "core", 2, "👥 ٣–١٠", "📱 جهاز واحد يتنقّل"],
    ["jw", "لمّة", "jawlat.html", 2, 24, 4, 12, "b", 30, "mixed", "lfc", "core", 2, "👥 ٢–٢٤", "📺+📱 شاشة وجوالات"],
    ["maf", "المافيا", "mafia.html", 5, 16, 7, 12, "bp", 25, "deduction", "ch", "finisher", 3, "👥 ٥–١٦", "📱 جوالات + شاشة اختيارية"],
    ["mk-reveal", "اكشف واخسر", "makrak.html?game=reveal&rounds=3", 2, 8, 4, 4, "bp", 10, "bidding", "lc", "core", 2, "👥 ٢–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["mk-warret", "ورّط خويك", "makrak.html?game=warret&rounds=3", 4, 8, 4, 4, "bp", 10, "bluff", "lc", "core", 2, "👥 ٤–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["mk-impossible", "الجواب المستحيل", "makrak.html?game=impossible&rounds=3", 2, 8, 4, 4, "bp", 10, "trivia", "lf", "core", 2, "👥 ٢–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["mk-telepathy", "التخاطر", "makrak.html?game=telepathy&rounds=3", 4, 8, 4, 4, "bp", 10, "telepathy", "lhf", "core", 1, "👥 ٤–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["mk-distribute", "وزّع يا الحبيب", "makrak.html?game=distribute&rounds=3", 4, 8, 4, 4, "bp", 10, "prediction", "c", "core", 2, "👥 ٤–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["mk-trust", "عون ولا فرعون", "makrak.html?game=trust&rounds=3", 2, 8, 4, 4, "bp", 10, "trust", "ch", "core", 2, "👥 ٢–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["mk-izhalni", "ازهلني", "makrak.html?game=izhalni&rounds=3", 4, 8, 4, 4, "bp", 10, "prediction", "hf", "core", 1, "👥 ٤–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["mk-silent", "بدون كلام", "makrak.html?game=silent&rounds=3", 4, 8, 4, 4, "bp", 10, "acting", "lf", "core", 3, "👥 ٤–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["mk-full", "مباراة كاملة", "makrak.html", 2, 8, 4, 4, "bp", 45, "mixed", "lcf", "finisher", 3, "👥 ٢ أو ٤–٨ (٢ ضد ٢ مثالي)", "📺+📱 مضيف وجوالات / جهاز واحد"],
    ["cp", "ألعاب Couples", "couples.html", 2, 2, 2, 2, "pt", 20, "couples", "h", "core", 1, "👥 شخصان", "📱 جهاز / جهازان"],
    ["rt", "رتّبها", "rattebha.html", 2, 12, 2, 8, "s", 10, "ranking", "cf", "opener", 1, "👥 لاعبان فأكثر · ٢–٦ فرق", "📺 شاشة وحدة"],
    ["wv", "على نفس الموجة", "wave.html", 2, 10, 4, 8, "p", 12, "spectrum", "lhf", "core", 1, "👥 فريقان · ٢–١٠", "📱 جهاز واحد يتنقّل"],
    ["aq", "عقلية المجلس", "aql.html", 3, 10, 4, 8, "p", 12, "majority", "lf", "opener", 2, "👥 ٣–١٠", "📱 جهاز واحد يتنقّل"],
    ["hn", "تلميح ما يتكرر", "hint1.html", 3, 8, 3, 6, "p", 12, "coop", "hf", "core", 1, "👥 ٣–٨ تعاونية صافية", "📱 جهاز واحد يتنقّل"],
    ["dc", "رسمة تتناقل", "drawchain.html", 4, 6, 4, 6, "p", 15, "drawing", "lf", "core", 2, "👥 ٤–٦", "📱 جهاز واحد يتنقّل"],
    ["bm", "السوق الأسود", "souq.html", 3, 8, 4, 6, "p", 20, "negotiation", "c", "finisher", 3, "👥 ٣–٨ تجار", "📱 جهاز واحد يتنقّل"],
    ["nh", "النصف الآخر", "nisf.html", 2, 8, 2, 6, "p", 10, "matching", "hf", "opener", 1, "👥 ٢–٨", "📱 جهاز واحد يتنقّل"],
    ["gs", "غرفة الأسرار", "secrets.html", 2, 8, 3, 6, "p", 15, "logic", "chf", "core", 2, "👥 ٢–٨ تعاونية", "📱 جهاز واحد يتنقّل"],
    ["ct", "تعليمات متضاربة", "conflict.html", 3, 8, 4, 7, "p", 15, "negotiation", "lc", "core", 2, "👥 ٣–٨", "📱 جهاز واحد يتنقّل"],
    ["mm", "ذاكرة المجلس", "memory.html", 2, 8, 2, 6, "p", 10, "memory", "cf", "opener", 2, "👥 ٢–٨", "📱 جهاز واحد يتنقّل"],
    ["dr", "المخرج", "director.html", 4, 8, 4, 8, "p", 15, "spatial", "lfc", "core", 2, "👥 ٤–٨ فريقان", "📱 جهاز واحد يتنقّل"]
  ];

  /* أنماط البطاقة (data-modes) وأسماء بديلة للبحث — من index/catalog الحاليين */
  var MODES = {
    mak: [["💡 تلميحات متدرجة", "min-akoon.html"], ["🔔 جرس سريع (مين ذا؟)", "makrak.html?game=who&rounds=3"]],
    cn: [["🧭 اللوحة (25 كلمة)", "codenames.html"], ["🔐 الخانات (5 كلمات)", "makrak.html?game=shafra&rounds=3"]],
    "mk-warret": [["🪤 ورّط خويك (زميلك يسمّي)", "makrak.html?game=warret&rounds=3"], ["🔨 المزاد (أنت تسمّي وتزايد على الوقت)", "mzad.html"]],
    "mk-silent": [["🎭 عادي (الأوسكاري)", "makrak.html?game=oskari&rounds=3"], ["🤐 مركّب (بدون كلام)", "makrak.html?game=silent&rounds=3"]],
    cp: [["📱 جهاز واحد", "couples.html"], ["📱📱 جهازان", "couples-online.html"]]
  };
  var ALIASES = {
    mono: "monopoly riyadh عقارات الرياض مونوبولي الرياض عقار احياء لوحية بنك مزاد رهن فنادق سوق تطوير",
    dc: "رسم رسمة سلسلة تلفون خربان draw",
    wsh: "كذبة حقيقة مزيّفة fibbage",
    cp: "كبلز زوجين ثنائي couples",
    maf: "مافيا ذئب مستذئب mafia",
    cn: "شفرة كلمات codenames",
    gs: "أسرار قفل تعاونية منطق ألغاز غرفة هروب",
    ct: "تعليمات سرية تفاوض إقناع متضاربة",
    mm: "ذاكرة سلسلة استرجاع مقلوبة",
    dr: "مخرج مشهد بناء توجيه مكاني فريقان"
  };

  /* أعداد داخل الحدّين لا وضع لها في المحرك: الشفرة ثلاثة (ثنائي أو
     فريقان بكابتن ومخمّن)، والمباراة الكاملة ثلاثة (١ ضد ٢ مرفوضة). */
  var EXCEPT = { cn: [3], "mk-full": [3] };
  var GAMES = ROWS.map(function (r) {
    return Object.freeze({
      id: r[0], name: r[1], href: r[2],
      players: Object.freeze({ min: r[3], max: r[4], ideal: Object.freeze([r[5], r[6]]), label: r[13],
        except: Object.freeze((EXCEPT[r[0]] || []).slice()) }),
      devices: r[7], deviceLabel: r[14],
      minutes: r[8], mechanic: r[9], moods: r[10], role: r[11], energy: r[12],
      modes: Object.freeze((MODES[r[0]] || []).map(function (m) {
        return Object.freeze({ label: m[0], href: m[1] });
      })),
      aliases: ALIASES[r[0]] || "",
      couples: r[0] === "cp",
      match: r[0].indexOf("mk-") === 0,
      /* عقارات الرياض: تطويرها مجمّد في 2.10 — لا أولوية تسويقية دائمة
         في أي ترشيح؛ تدخل بالوزن نفسه كغيرها وتحدّها مدّتها فقط. */
      frozen: r[0] === "mono"
    });
  });
  var BY_ID = {}, BY_HREF = {};
  GAMES.forEach(function (g) {
    BY_ID[g.id] = g; BY_HREF[g.href] = g;
    g.modes.forEach(function (m) { if (!BY_HREF[m.href]) BY_HREF[m.href] = g; });
  });

  function get(id) { return BY_ID[id] || null; }
  function byHref(href) { return BY_HREF[href] || null; }
  function all() { return GAMES.slice(); }

  /* توافق الجهاز: exact = مدعوم أصلًا، ok = يعمل بالمتاح، لا = لا يعمل */
  function deviceFit(game, available) {
    if (!available) return "exact";
    if (game.devices.indexOf(available) >= 0) return "exact";
    if (available === "b") return "ok";
    if (available === "p" && game.devices.indexOf("s") >= 0) return "ok";
    if (available === "t" && (game.devices.indexOf("p") >= 0 || game.devices.indexOf("s") >= 0)) return "ok";
    return null;
  }
  function peopleOk(game, people) {
    return typeof people === "number" && isFinite(people) &&
      people >= game.players.min && people <= game.players.max &&
      game.players.except.indexOf(people) < 0;
  }
  /* قابلية تشغيل صارمة لعدد فعلي محدد وجهاز متاح محدد */
  function playable(game, opts) {
    opts = opts || {};
    if (!game) return false;
    if (opts.people != null && !peopleOk(game, opts.people)) return false;
    if (opts.device && !deviceFit(game, opts.device)) return false;
    return true;
  }
  /* فئات فلتر الكتالوج مشتقة من الحدّين الفعليين لا مكتوبة يدويًا:
     لعبة حدّها الأدنى ٤ لا تظهر في فلتر «اثنان» مهما كانت فرقًا. */
  function categories(game) {
    var c = [];
    if (game.players.min <= 1) c.push("1");
    if (game.players.min <= 2 && game.players.max >= 2) c.push("2");
    for (var n = 3; n <= game.players.max; n++) if (peopleOk(game, n)) { c.push("many"); break; }
    return c;
  }
  /* شكل META القديم في catalog.js حتى يستهلكه بلا تغيير منطق */
  function cardMeta(id) {
    var g = get(id); if (!g) return null;
    return { c: categories(g), p: g.players.label, d: g.deviceLabel,
             r: [g.players.min, g.players.max], dev: g.devices };
  }
  function catalogMeta() {
    var out = {}; GAMES.forEach(function (g) { out[g.id] = cardMeta(g.id); }); return out;
  }

  var MOOD_LABEL = { l: "ضحك وخفة", c: "منافسة وحماس", h: "هدوء وحوار", f: "عائلي مختلط" };
  var DEV_LABEL = { s: "شاشة وحدة", b: "شاشة وجوالات", p: "جوال يتنقّل", t: "جهازان" };

  /* الترشيح: فلتر صارم أولًا (لا لعبة غير قابلة للتشغيل أبدًا)،
     ثم ترتيب بالملاءمة. opts:
       people عدد فعلي محدد — أو peopleRange [أدنى,أعلى] فيُشترط أن
         تعمل اللعبة لكل عدد في المدى (ضمان، لا تخمين من «٣–٤»)؛
       device s/b/p/t · mood l/c/h/f · maxMinutes سقف مدة اللعبة الواحدة
       favorites [ids] · history {id: مرات لعب أخيرة} (يُضعف الوزن)
       exclude [ids] · includeCouples: Couples لا تُرشَّح إلا بـtrue صريحة
       (موافقة المستخدم) — الافتراضي استبعاد، لا اقتراح تلقائي لشخصين */
  function suitable(opts) {
    opts = opts || {};
    var favs = opts.favorites || [], hist = opts.history || {}, excl = opts.exclude || [];
    return GAMES.filter(function (g) {
      if (excl.indexOf(g.id) >= 0) return false;
      if (opts.people != null && !peopleOk(g, opts.people)) return false;
      if (opts.peopleRange) {
        for (var pn = opts.peopleRange[0]; pn <= opts.peopleRange[1]; pn++)
          if (!peopleOk(g, pn)) return false;
      }
      if (opts.device && !deviceFit(g, opts.device)) return false;
      if (opts.maxMinutes && g.minutes > opts.maxMinutes) return false;
      if (g.couples && opts.includeCouples !== true) return false;
      return true;
    }).map(function (g) {
      var score = 10, why = [];
      var fit = deviceFit(g, opts.device);
      if (opts.device) { score += fit === "exact" ? 4 : 1;
        why.push(fit === "exact" ? "تناسب أجهزتكم (" + DEV_LABEL[opts.device] + ")" : "تشتغل بأجهزتكم"); }
      if (opts.mood && g.moods.indexOf(opts.mood) >= 0) { score += 5; why.push("جوّها " + MOOD_LABEL[opts.mood]); }
      else if (opts.mood === "f") score += 1;
      var people = opts.people != null ? opts.people
        : opts.peopleRange ? (opts.peopleRange[0] + opts.peopleRange[1]) / 2 : null;
      if (people != null && people >= g.players.ideal[0] && people <= g.players.ideal[1]) {
        score += 3; why.push("عددكم مثالي لها");
      }
      if (favs.indexOf(g.id) >= 0) { score += 4; why.push("من مفضلتكم"); }
      var played = hist[g.id] || 0;
      if (played) score -= Math.min(8, played * 3); /* ضد التكرار: لا إقصاء، إضعاف */
      why.push("~" + g.minutes + " دقيقة");
      if (g.id === "gs" || g.id === "mono" || g.id === "cp")
        why.push("بلا نقاط شيخ جلسة"); /* إفصاح D8: تعاونية/مجمّدة/ثنائية */
      return { game: g, id: g.id, href: g.href, score: score, why: why };
    }).sort(function (a, b) { return b.score - a.score || a.game.minutes - b.game.minutes; });
  }

  /* اتساق داخلي: يمسكه الاختبار قبل أي دمج */
  function validate() {
    var errors = [], seen = {};
    GAMES.forEach(function (g) {
      if (seen[g.id]) errors.push("id مكرر " + g.id); seen[g.id] = 1;
      if (!(g.players.min >= 1 && g.players.max >= g.players.min)) errors.push(g.id + ": حدّا لاعبين");
      if (!(g.players.ideal[0] >= g.players.min && g.players.ideal[1] <= g.players.max &&
            g.players.ideal[0] <= g.players.ideal[1])) errors.push(g.id + ": ideal خارج الحدّين");
      if (!/^[sbpt]+$/.test(g.devices)) errors.push(g.id + ": devices");
      if (!(g.minutes > 0)) errors.push(g.id + ": minutes");
      if (["opener", "core", "finisher"].indexOf(g.role) < 0) errors.push(g.id + ": role");
      if (!g.mechanic || !g.moods) errors.push(g.id + ": mechanic/moods");
      g.players.except.forEach(function (n) {
        if (!(n > g.players.min && n < g.players.max)) errors.push(g.id + ": except خارج الحدّين " + n);
      });
      /* نص البطاقة إن ذكر مدى رقميًا صريحًا (٤–٦) وجب أن يطابق الحدّين */
      var m = /([٠-٩0-9]+)\s*[–-]\s*([٠-٩0-9]+)/.exec(g.players.label);
      if (m) {
        var num = function (s) { return +s.replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }); };
        /* «٢–٦ فرق» مدى فرق لا أشخاص — يُستثنى بنصّه. ولعبة فيها
           عدد مستثنى (الشفرة/المباراة الكاملة) نصّها «٢ … / ٤–١٦»
           فيُفحص ذكر الحدّين لا المدى الأول وحده. */
        if (g.players.label.indexOf("فرق") < 0 && !g.players.except.length &&
            (num(m[1]) !== g.players.min || num(m[2]) !== g.players.max))
          errors.push(g.id + ": نص البطاقة " + m[0] + " لا يطابق " + g.players.min + "–" + g.players.max);
        if (g.players.except.length) {
          var ar = function (n) { return String(n).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[+d]; }); };
          if (g.players.label.indexOf(ar(g.players.min)) < 0 ||
              g.players.label.indexOf(ar(g.players.max)) < 0)
            errors.push(g.id + ": نص البطاقة لا يذكر حدّيها مع الاستثناء");
        }
      }
    });
    if (GAMES.length !== 33) errors.push("العدد " + GAMES.length + " لا 33");
    return errors;
  }

  return {
    all: all, get: get, byHref: byHref, playable: playable, peopleOk: peopleOk,
    deviceFit: deviceFit, categories: categories, cardMeta: cardMeta,
    catalogMeta: catalogMeta, suitable: suitable, validate: validate,
    MOOD_LABEL: MOOD_LABEL, DEV_LABEL: DEV_LABEL, version: "2.11"
  };
});
