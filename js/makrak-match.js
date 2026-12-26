/* «مكرك» — محرك وضع المباراة: مضيف/حكم + فريقان، طريق ١١ لعبة مصغرة.
 * محرك نقي بلا DOM وبلا شبكة: الحالة عند المضيف، الأفعال من اللاعبين/الحكم،
 * و viewFor تحجب الأسرار عن كل مشاهد (إجابات سرية، بطاقات تمثيل، توزيعات…).
 * مستوحى من ميكانيكا مباريات الفرق (مزايدات، جرس، تمثيل صامت، معضلة ثقة)
 * بتصميم ومحتوى أصليين لهذا المشروع. يعمل في المتصفح وفي Node للاختبار. */
(function (root) {
  "use strict";

  var GAMES = [
    { id: "who", icon: "🕵️", name: "مين ذا؟", how: "تظهر فئة، والاسم مخفي عن الكل. أسرع من يضغط الجرس من جواله يخمّن (وبجهاز واحد الحكم يقفل جرس الفريق اللي صرخ أولاً): الصح يتقدّم خطوة نحو الهدف (٣)، والتخمين المرسل ينقفل ما يتبدّل، والغلط ينكشف نصّه وينقل الفرصة للفريق الثاني وحده. الحكم يقبل أو يرفض التخمين." },
    { id: "reveal", icon: "🔍", name: "اكشف واخسر", how: "شيء مخفي وله ٦ تلميحات من الأصعب للأسهل. كل فريق يزايد سرًّا بعدد التلميحات: الأقل يرى تلميحاته وحده ويجيب. مزايد معلن من كل فريق يتبدّل كل جولة، فما يقدر زميل يبدّل مزايدة فريقه. غلط؟ الخصم يرى التلميحات كلها ويحاول. أول فريق يكسب جولتين." },
    { id: "warret", icon: "🪤", name: "ورّط خويك", how: "مزايدة علنية: كم عنصراً يقدر زميلك يسمّي من القائمة في ٦٠ ثانية؟ الأعلى يورّط خويه بالمهمة، والمسمّي من كل فريق معلن من بداية المزايدة ويتبدّل كل جولة، والحكم يشطب المكرر والخاطئ. وصل للعدد؟ نقطة جولة، وإلا النقطة للخصم. أول فريق يكسب جولتين." },
    { id: "shafra", icon: "🔐", name: "الشفرة", how: "لكل فريق ٥ كلمات مخفية بخانات حروف. واحد يعطي تلميحاً من كلمة واحدة عربية يراجعه الحكم (والمؤقت يقف أثناء المراجعة ولا لعب أثناءها)، وزميله يخمّن الكلمة — ٣ تخمينات خاطئة تحرق التلميح، وتقدرون تتخطونه مرتين باللوحة. الأدوار تتبدّل مع كل كلمة مكملة وكل جولة. أول فريق يكمل ٤ كلمات يكسب الجولة، أو الأكثر عند انتهاء الوقت." },
    { id: "oskari", icon: "🎭", name: "الأوسكاري", how: "تمثيل صامت: الممثل يرى البطاقة على جواله ويمثّل بلا كلام ولا إشارة حروف، وشريكه يخمّن. الخصم يقدر يضغط «مخالفة!» فيقف المؤقت ويحكم المضيف. كل فريق له ٩٠ ثانية، والأكثر بطاقات يفوز." },
    { id: "impossible", icon: "🧩", name: "الجواب المستحيل", how: "لغز خداعي، وكل فريق يقفل إجابته سرًّا من الجوال بيد مجيب معلن يتبدّل كل جولة (تشاورون بصوت، وهو يقفل). تنكشف الإجابتان معاً ويحكّم المضيف. ٣ ألغاز، والأكثر إجابات صحيحة يفوز." },
    { id: "telepathy", icon: "🧠", name: "التخاطر", how: "يظهر موضوع، وكل زميلين يكتبان كلمة واحدة سرًّا بنفس الوقت من جواليهما. تطابقت الكلمتان؟ نقطة. ٤ مواضيع، والحكم يقدر يحتسب القريب." },
    { id: "distribute", icon: "🪙", name: "وزّع يا الحبيب", how: "كل فريق فيه موزّع ومتوقّع، والأدوار تتبدّل كل جولة. الموزّع يخفي ١٠ توكنات على ٣ صناديق (١–٦ في الصندوق)، والمتوقّع يوزّع ١٠ توقّعاً على صناديق الخصم. نقاطك مجموع الأصغر في كل صندوق: خصمك وزّع ٦-٣-١ وتوقّعت ٥-٣-٢؟ نقاطك ٥+٣+١ = ٩. توزيعك أنت ما يجيب نقاطاً؛ وظيفته يصعّب توقّع الخصم — والمتوازن ٤-٣-٣ أسهل ما يُقرأ، فاستقطب أو خادع بعكس مكانة الصناديق. ٣ جولات بكشف عدّ تنازلي، والمجموع الأعلى يفوز. اللي ما يقفل قبل انتهاء الوقت ينحسب إدخاله عشوائياً (مو قيمة معروفة يقدر الخصم ينتظرها ويستغلها)." },
    { id: "trust", icon: "🤝", name: "عون ولا فرعون", how: "٥ جولات ثقة: تناقشون، ثم كل لاعب يصوّت سرًّا «عون» أو «تخريب» — أغلبية الفريق تحسم قراره، والقائد المعلن يحسم التعادل بس، وتقدر تغيّر صوتك لين يصوّت الكل. العوائد: عون+عون = ٣ و٣ · تخريب ضد عون = ٥ للمخرب و٠ للمعين · تخريب+تخريب = ١ و١. الجولة الأخيرة ×٢. اللي ما يصوّت يمتنع، وإذا ما صوّت أحد من فريق ينحسب قرار فريقه عشوائياً (مو «عون» معروف يقدر الخصم ينتظره ويخرب عليه). المجموع الأعلى يفوز… فهل تثق بخصمك؟" },
    { id: "izhalni", icon: "💘", name: "ازهلني", how: "سؤال تفضيلات: اللاعب يجاوب عن نفسه سرًّا، وشريكه يتوقّع إجابته بنفس الوقت. تطابق؟ نقطة. ٤ أسئلة يتبدّل فيها صاحب الإجابة، والفريقان يلعبان معاً." },
    { id: "silent", icon: "🤐", name: "بدون كلام", how: "الختام الأصعب: تمثيل صامت لعبارات مركّبة، ٧٥ ثانية لكل فريق، ومخالفات يحكمها المضيف. الأكثر بطاقات يفوز بالمباراة… وإذا تعادلت المباراة كلها، بطاقة حسم فاصلة." }
  ];

  /* تطبيع كامل (6.5): كان يفقد ؤ/ئ والتطويل والترقيم والأرقام العربية و«ال» وسط
     العبارة، فتخاطر «سؤال/سوال» و«كتــاب/كتاب» و«قهوة!/قهوة» و«عبد الله/عبدالله»
     ما يتطابق. المسافات تُحذف (مفتاح مقارنة فقط)، همزة أخيرة تُحذف من الطويل
     فقط (مساء=مسا، ماء≠ما)، «ال» لا تُنزع من الله/الآن، بدائل لهجية محسومة */
  var MK_ALIAS = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
    "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ" };
  function norm(s) {
    s = String(s == null ? "" : s).trim().toLowerCase()
      .replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); })
      .replace(/[ً-ٰٟـ]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/[^ء-يa-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
    if (!s) return s;
    return s.split(" ").map(function (w) {
      if (w.length >= 4) w = w.replace(/ء/g, "");
      if (MK_ALIAS[w]) return MK_ALIAS[w];
      if (["الله", "الان", "التي", "الذي", "اللذين", "اللاتي", "اللواتي"].indexOf(w) >= 0) return w;
      if (w.length > 3 && w.indexOf("ال") === 0) w = w.slice(2);
      return MK_ALIAS[w] || w;
    }).join("");
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function dedupeWords(list) { // كلمة واحدة = خانة واحدة: التكرار الحرفي و«ال»/ة/ى لا يصنع خانة ثانية
    var seen = {}, out = [];
    (list || []).forEach(function (w) {
      var word = typeof w === "string" ? w : (w && w.w);
      if (!word) return;
      var k = norm(word);
      if (k && !seen[k]) { seen[k] = 1; out.push(word); }
    });
    return out;
  }

  function create(data, opts) {
    opts = opts || {};
    data = Object.assign({}, data, { codeWords: dedupeWords(data.codeWords) });
    var scale = opts.timeScale || 1;
    /* لعبة منفردة من الكتالوج: opts.only + opts.rounds = جولات داخلية فعلية داخل لعبة واحدة
       (مباراة قصيرة ٣ جولات: عون ٣ لا ١٥). repeats اسم قديم لنفس المعنى. */
    var onlyGame = GAMES.filter(function (x) { return x.id === opts.only; })[0] || null;
    var roundsTarget = Math.max(1, Math.min(9, (opts.rounds | 0) || (opts.repeats | 0) || 3));
    var PLAYLIST = onlyGame ? [onlyGame] : GAMES.slice();
    function R(def) { return onlyGame ? roundsTarget : def; } // عدد الجولات الداخلية
    function needWins() { return Math.floor(R(3) / 2) + 1; }
    var nowFn = opts.now || function () { return Date.now(); };
    var rngState = (opts.seed || Math.floor(Math.random() * 1e9)) >>> 0;
    function rnd() { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; }
    function shuf(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function pickN(list, n) { return shuf(list).slice(0, Math.min(n, list.length)); }
    function pick1(list) { return list[Math.floor(rnd() * list.length)]; }

    var S = {
      phase: "lobby", gi: 0, paused: false, deadline: null, timerTotal: 0, timerLabel: "",
      teams: [0, 1].map(function (i) { return { name: (opts.teamNames || [])[i] || (i ? "الفريق الثاني" : "الفريق الأول"), pts: 0, players: [] }; }),
      results: PLAYLIST.map(function () { return null; }), only: onlyGame ? onlyGame.id : null, total: PLAYLIST.length, roundsTarget: onlyGame ? roundsTarget : null,
      g: null, msg: "", suddenWinner: null,
      adjustLog: [] // سجل تعديلات الحكم على النقاط (آخرها قابل للتراجع) — 2.05
    };
    var adjustSeen = {}; // معرّفات نقرات تعديل انحسبت: إعادة إرسال نفس النقرة لا تكرّرها
    var adjustSeq = 0;
    /* نقر مزدوج حكم على أفعال تبديلية (شطب/احتساب قريب): الثانية خلال ٧٠٠ms
       كانت تلغي الأولى بدل تكرارها، فتُرفض؛ التبديل المقصود بعدها يعمل */
    var refereeToggleAt = {}, lastRevealRejectAt = null, pausedAt = null;
    var lastJudgeTeamAt = null; // انزلاق زر تحكيم «المستحيل»: حكم الفريق الثاني خلال ٧٠٠ms يُرفض
    function refereeToggleDup(key) {
      var n = nowFn();
      if (refereeToggleAt[key] != null && n - refereeToggleAt[key] < 700) return true;
      refereeToggleAt[key] = n; return false;
    }
    var used = {}; // مفاتيح محتوى مستخدمة حتى لا يتكرر داخل المباراة
    function fresh(list, key, n) {
      var pool = list.filter(function (x, i) { return !used[key + i]; });
      if (pool.length < n) { list.forEach(function (x, i) { delete used[key + i]; }); pool = list.slice(); }
      var out = pickN(pool, n);
      out.forEach(function (x) { used[key + list.indexOf(x)] = 1; });
      return out;
    }

    /* «الجواب المستحيل»: اختيار بوسوم kind/level (2.10) — لا نوعان متتاليان
     * أبدًا (حتى عبر إعادة اللعب: lastRiddleKind يبذر أول جولة)، وتدرّج صعوبة
     * رخو من ١ إلى ٣ عبر الجولات (هدف + عشوائية، لا قفل مستوى لكل جولة)،
     * وغرامة على تكرار نوع ظهر أصلًا في اللعبة نفسها فتتنوع الأنواع ما أمكن.
     * إذا نفد تنوّع غير المستخدم (آخر دورة البنك: الأنواع الأقلية تنفد أولًا
     * لأن الحساب نصف البنك) يُستعان بأقدم لغز مستخدم من نوع مختلف قبل كسر
     * قاعدة التتالي؛ ولا تُكسر إلا لبنك أحادي النوع. used للألغاز رقم ترتيب
     * استخدام متزايد (لا ١) حتى تُعرف الأقدمية. */
    var lastRiddleKind = null, riddleUseSeq = 0;
    function pickRiddles(n) {
      var list = data.riddles || [];
      var pool = list.filter(function (x, i) { return !used["riddles" + i]; });
      if (pool.length < n) { list.forEach(function (x, i) { delete used["riddles" + i]; }); pool = list.slice(); }
      var remaining = shuf(pool), out = [], prev = lastRiddleKind;
      for (var slot = 0; slot < n; slot++) {
        var cand = remaining.filter(function (x) { return (x.kind || "?") !== prev; });
        if (!cand.length) {
          cand = list.filter(function (x) {
            return out.indexOf(x) < 0 && remaining.indexOf(x) < 0 && (x.kind || "?") !== prev;
          }).sort(function (a, b) {
            return (used["riddles" + list.indexOf(a)] || 0) - (used["riddles" + list.indexOf(b)] || 0);
          }).slice(0, 8); // الأقدم استخدامًا فقط: لا إعادة لغز قريب
          remaining = remaining.concat(cand);
        }
        if (!cand.length) cand = remaining;
        if (!cand.length) break;
        /* ترجيح لا argmin: الأقرب لهدف الصعوبة أرجح لا محتوم — argmin على
           مرشحين كثر كان يقفل كل جولة على مستوى واحد ويضخّم خلايا kind×level
           الصغيرة (منطق صعب) على حساب بقية البنك */
        var target = n <= 1 ? 2 : 1 + 2 * slot / (n - 1), best = cand[0], totalW = 0;
        var weights = cand.map(function (x) {
          var w = Math.exp(-1.0 * Math.abs((x.level || 2) - target))
            * (out.some(function (o) { return o.kind === x.kind; }) ? 0.75 : 1);
          totalW += w; return w;
        });
        var roll = rnd() * totalW;
        for (var ci = 0; ci < cand.length; ci++) { roll -= weights[ci]; if (roll <= 0) { best = cand[ci]; break; } }
        remaining.splice(remaining.indexOf(best), 1);
        out.push(best); prev = best.kind || "?";
      }
      out.forEach(function (x) { used["riddles" + list.indexOf(x)] = ++riddleUseSeq; });
      if (out.length) lastRiddleKind = prev;
      return out;
    }

    /* كلمات الشفرة الخمس أهداف مستقلة: القرب الشديد هنا يلتبس لا يقرّب، فتُختار
     * بلا تصادم (احتواء/جذر مشترك: مكتب/مكتبة، بحر/بحري) حتى يدل التلميح على كلمة
     * وحدة، مع بقاء عدم التكرار داخل المباراة كما في fresh. */
    /* مجموعات قرب المعنى (SHAFRA_WORDS.syn تمرّرها الواجهة في data.codeSyn):
       شمس+قمر على لوحة وحدة يلتبس تلميحهما ولو اختلف الجذر */
    var synGroups = (data.codeSyn || []).map(function (grp) {
      return (grp || []).map(norm).filter(Boolean);
    }).filter(function (grp) { return grp.length > 1; });
    function synClash(a, b) {
      var x = norm(a), y = norm(b);
      return synGroups.some(function (grp) { return grp.indexOf(x) >= 0 && grp.indexOf(y) >= 0; });
    }
    function codeClash(a, b) {
      var x = norm(a), y = norm(b);
      if (!x || !y || x === y) return true;
      if (x.indexOf(y) >= 0 || y.indexOf(x) >= 0) return true;
      if (synClash(x, y)) return true;
      var n = Math.min(x.length, y.length), i = 0;
      while (i < n && x[i] === y[i]) i++;
      return i >= 4;
    }
    function pickCodeWords() {
      var list = data.codeWords.map(function (w) { return typeof w === "string" ? w : w.w; }).filter(Boolean);
      var pool = list.filter(function (w, i) { return !used["code" + i]; });
      if (pool.length < 5) { list.forEach(function (w, i) { delete used["code" + i]; }); pool = list.slice(); }
      var out = [];
      shuf(pool).forEach(function (w) {
        if (out.length < 5 && !out.some(function (o) { return codeClash(o, w); })) out.push(w);
      });
      /* لا نكسر منع التصادم/القرب لمجرد نفاد غير المستخدم: نعيد كلمة مستخدمة
         قبل أن نجمع شمس+قمر؛ الملاذ الأخير لبنك أصغر من لوحة أصلاً فقط */
      if (out.length < 5) shuf(list).forEach(function (w) {
        if (out.length < 5 && out.indexOf(w) < 0 && !out.some(function (o) { return codeClash(o, w); })) out.push(w);
      });
      if (out.length < 5) shuf(pool).forEach(function (w) { if (out.length < 5 && out.indexOf(w) < 0) out.push(w); });
      out.forEach(function (w) { used["code" + list.indexOf(w)] = 1; });
      return out;
    }

    /* ---------- أدوات ---------- */
    function teamOf(pid) { for (var t = 0; t < 2; t++) if (S.teams[t].players.some(function (p) { return p.pid === pid; })) return t; return -1; }
    function player(pid) { var t = teamOf(pid); return t < 0 ? null : S.teams[t].players.filter(function (p) { return p.pid === pid; })[0]; }
    /* دور معلن متناوب (مزايد/مجيب/مزايد ورّط): صاحبه وحده يتصرف حتى لا يختطف
       الأسرع قرار فريقه، وإذا انقطع صاحبه يفتح الدور لزميله حتى لا تنتظر الجولة */
    function roleOpen(pid, designated) {
      if (!designated || pid === designated) return true;
      var d = player(designated); return !d || d.online === false;
    }
    function uniqName(name, pid) { name = String(name || "لاعب").replace(/\s+/g, " ").trim().slice(0, 24) || "لاعب"; var base = name, k = 2;
      while (S.teams.some(function (tm) { return tm.players.some(function (p) { return p.pid !== pid && p.name === name; }); })) name = base + " " + k++;
      return name; } // اسم مكرر يُميَّز بلاحقة (v208)
    function pair(t, round) { // لاعبان من الفريق يتبدّلان كل جولة (مرونة أحجام: ١..٤)
      var ps = S.teams[t].players; if (!ps.length) return [null, null];
      /* إزاحة برقم اللعبة: بلا إزاحة كان اللاعبان ٠,١ هما الزوج في كل لعبة
         بجولة واحدة (الشفرة/الأوسكاري/بدون كلام) وبادئا كل لعبة متعددة
         الجولات، فلا يمثّل ولا يلمّح من بعدهما أبدًا بفريق ٣-٤ */
      var a = ps[(round + S.gi) % ps.length], b = ps.length > 1 ? ps[(round + S.gi + 1) % ps.length] : a;
      return [a.pid, b.pid];
    }
    function setTimer(secs, label) {
      S.timerTotal = Math.round(secs * 1000 * scale); S.timerLabel = label || "";
      S.deadline = (S.paused || S.coverHeld) ? null : nowFn() + S.timerTotal; S._left = S.timerTotal;
    }
    function clearTimer() { S.deadline = null; S.timerTotal = 0; S.timerLabel = ""; S._left = null; }
    function freezeTimer() { if (S.deadline) { S._left = Math.max(0, S.deadline - nowFn()); S.deadline = null; } }
    /* المؤقت محجوب ما دام قرار حكم معلّقًا (تخمين/مخالفة/مراجعة تلميح):
       إيقاف+استئناف أو حكم مخالفة فوق تخمين معلّق لا يذيبه قبل الحكم */
    function timerHeld() {
      var g = S.g; if (S.coverHeld) return true; // غطاء تمرير الجهاز الواحد لا يأكل وقت السباق
      if (!g) return false;
      return !!g.pending || !!g.violation ||
        (g.id === "shafra" && g.teams && g.teams.some(function (tm) { return tm.clue && tm.clue.status === "review"; }));
    }
    function thawTimer() { if (!S.deadline && !S.paused && !timerHeld() && S._left != null && S.timerTotal) S.deadline = nowFn() + S._left; }
    function say(m) { S.msg = m; }

    function finishGame(winner, detail) {
      clearTimer(); S.coverHeld = false; if (S.g) S.g._next = null;
      var wgt = (!onlyGame && S.gi >= PLAYLIST.length - 2) ? 2 : 1; // آخر لعبتين بنقطتين (تجربة 24)
      if (winner === "tie") { S.teams[0].pts += wgt / 2; S.teams[1].pts += wgt / 2; }
      else if (winner === 0 || winner === 1) S.teams[winner].pts += wgt;
      S.results[S.gi] = { winner: winner, detail: detail || "", sub: S.g ? S.g.sub.slice() : [0, 0] };
      S.phase = "result";
      say(winner === "none" ? "انتهت بلا نقاط — صفر لصفر، لا فائز ولا نقطة لأحد" : winner === "tie" ? (wgt === 2 ? "تعادل! نقطة لكل فريق 🤝" : "تعادل! نصف نقطة لكل فريق 🤝") : (wgt === 2 ? "نقطتا المباراة لـ«" : "نقطة المباراة لـ«") + S.teams[winner].name + "» 🏆");
      setTimer(9, S.gi + 1 >= PLAYLIST.length ? "النتيجة النهائية بعد" : "اللعبة التالية بعد"); // تقدّم تلقائي؛ الحكم يقدر يضغط قبلها أو يوقف مؤقتاً
    }
    function finishBySub(detail) {
      var a = S.g.sub[0], b = S.g.sub[1];
      finishGame(a === b ? (a === 0 ? "none" : "tie") : a > b ? 0 : 1, detail || (a + " — " + b));
    }
    function roundEnd(next) { // عرض نتيجة الجولة ثم التالي (مؤقت أو زر الحكم)
      S.g.step = "roundEnd"; S.g._next = next; setTimer(5, "الجولة التالية");
    }
    function startCountdown() {
      S.phase = "countdown"; S.g = null; say(PLAYLIST[S.gi].icon + " " + PLAYLIST[S.gi].name);
      setTimer(3.2, "استعدوا");
    }
    function nextGame() {
      S.gi++;
      if (S.gi >= PLAYLIST.length) {
        if (S.teams[0].pts === S.teams[1].pts && !onlyGame) { startSudden(); }
        else { S.phase = "end"; S.g = null; clearTimer(); say("انتهت المباراة!"); }
        return;
      }
      startCountdown();
    }

    /* ---------- بناء كل لعبة ---------- */
    function startGame() {
      var id = PLAYLIST[S.gi].id; S.phase = "play";
      var g = { id: id, step: "", sub: [0, 0], round: 0, pending: null };
      S.g = g;
      if (id === "who") {
        var cat = fresh(data.people, "people", 1)[0];
        g.cat = cat.cat; g.queue = shuf(cat.names); g.idx = 0; g.target = R(3); g.onlyTeam = null; g.locked = null; g.lastWrong = null;
        g.step = "buzz"; setTimer(45, "مين ذا؟"); say("الفئة: " + cat.cat + " — أسرع جرس يخمّن!");
      } else if (id === "reveal") { g.items = fresh(data.reveal, "reveal", R(3)); startRevealRound(); }
      else if (id === "warret") { g.lists = fresh(data.lists, "lists", R(3)); startWarretRound(); }
      else if (id === "shafra") {
        /* المنفردة جولات لوحات حقيقية (rounds)، والمباراة الكاملة لوحة واحدة.
           roundWins مجموع الجولات، وsub كلمات اللوحة الحالية حتى الحسم */
        g.totalRounds = R(1); g.roundWins = [0, 0];
        startShafraRound();
      } else if (id === "oskari" || id === "silent") { startMime(id === "silent"); }
      else if (id === "impossible") { g.items = pickRiddles(R(3)); startImpossibleRound(); }
      else if (id === "telepathy") { g.prompts = fresh(data.telepathy, "tele", R(4)); startTeleRound(); }
      else if (id === "distribute") { g.themes = fresh(data.distribute, "dist", R(3)); startDistRound(); }
      else if (id === "trust") { var pool = data.trust.slice(0, -1), tn = R(5); g.scenes = fresh(pool, "trust", Math.max(0, tn - 1)).concat(data.trust.slice(-1)); g.totalRounds = tn; startTrustRound(); }
      else if (id === "izhalni") { g.items = fresh(data.prefs, "prefs", R(4)); startIzhRound(); }
    }

    function startShafraRound() {
      var g = S.g, words = pickCodeWords();
      g.words = words; g.step = "play"; g.sub = [0, 0]; g.pending = null;
      g.teams = [0, 1].map(function (t) {
        var pr = pair(t, g.round);
        return { giver: pr[0], guesser: pr[1], solved: words.map(function () { return false; }),
          clue: null, lastGuess: null, log: [], passes: 0 };
      });
      /* ٣ لوحات × ٢٤٠ث انتظار طويل بالمجلس؛ المنفردة ١٥٠ للوحة والمباراة ٢٤٠ */
      setTimer(onlyGame ? 150 : 240, "الشفرة");
      say((g.totalRounds > 1 ? "الجولة " + (g.round + 1) + " من " + g.totalRounds + " — " : "") +
        "كل فريق يكمل ٤ من ٥ كلمات!");
    }
    function startRevealRound() {
      var g = S.g; g.item = g.items[g.round]; g.bids = [null, null]; g.bidders = [pair(0, g.round)[0], pair(1, g.round)[0]]; g.cap = 6; g.winTeam = null; g.cluesShown = 0; g.clueTotal = 0; g.step = "bid"; g.pending = null;
      setTimer(25, "المزايدة السرية"); say("مزايدة سرية ٢٥ ثانية بيد مزايد معلن من كل فريق يتبدّل كل جولة: كم تلميحاً تحتاجون؟ الأقل يبدأ، واللي ما يزايد ينحسب له السقف (" + g.cap + ") تلقائياً.");
    }
    function resolveRevealBid() {
      var g = S.g;
      if (g.bids[0] === g.bids[1]) {
        if (g.bids[0] > 1) { g.cap = g.bids[0] - 1; g.bids = [null, null]; setTimer(25, "إعادة المزايدة"); say("تعادلت المزايدة! زايدوا من جديد بسقف " + g.cap + " خلال ٢٥ ثانية."); }
        else { g.winTeam = null; g.cluesShown = 1; g.clueTotal = 1; g.step = "race"; setTimer(45, "سباق الإجابة"); say("تعادل عند تلميح واحد! الفريقان يريان التلميح الأول — أسرع إجابة صحيحة تكسب."); }
      } else {
        g.winTeam = g.bids[0] < g.bids[1] ? 0 : 1; g.clueTotal = g.bids[g.winTeam]; g.cluesShown = 1; g.clueAt = nowFn(); g.step = "answer";
        setTimer(60, "إجابة " + S.teams[g.winTeam].name);
        say("«" + S.teams[g.winTeam].name + "» زايد بأقل (" + g.clueTotal + ") — التلميحات تنكشف له واحداً واحداً ويجيب وحده.");
      }
    }
    function startWarretRound() {
      var g = S.g; g.list = g.lists[g.round]; g.bid = 2; g.bidder = null; g.bidderPid = null;
      if (g.off == null) g.off = rnd() < .5 ? 0 : 1; // عدالة: بادئ مزايدة عشوائي ثم يتبدل (كان فريق 0 أولًا دائمًا) — بمولّد المحرك المزروع لا Math.random حتى تبقى المحاكاة حتمية
      g.turn = (g.round + g.off) % 2; g.passed = [false, false]; g.items = []; g.namer = null; g.step = "auction"; g.raises = 0; g.turnSecs = 15;
      var pr0 = pair(0, g.round), pr1 = pair(1, g.round);
      g.auctioneers = [pr0[0], pr1[0]]; g.namers = [pr0[1], pr1[1]]; // المسمّي معلن قبل المزايدة: تزايد وأنت عارف مين بيتحمّلها، ويتبدّل كل جولة
      setTimer(15, "مزايدة " + S.teams[g.turn].name); say("القائمة: " + g.list.q + " — كم يقدر خويك يسمّي؟ المسمّي معلن من الحين ويتبدّل كل جولة، ووقت الدور يقصر كل ما طالت المزايدة، واللي يمرّر ما يرجع.");
    }
    function warretTurnSecs(g) { return (g.raises || 0) >= 8 ? 7 : (g.raises || 0) >= 4 ? 10 : 15; } // مزايدة طويلة ما تتحول انتظاراً
    function warretNaming() {
      var g = S.g, ps = S.teams[g.bidder].players;
      var bi = ps.findIndex(function (x) { return x.pid === g.bidderPid; });
      g.namer = (g.namers && g.namers[g.bidder]) || (ps.length > 1 ? ps[(bi + 1) % ps.length].pid : g.bidderPid);
      g.step = "naming"; setTimer(60, "تسمية " + player(g.namer).name);
      say("انتهت المزايدة عند " + g.bid + "! " + player(g.namer).name + " يسمّي الآن ⏱️");
    }
    function warretPass(team, timedOut) {
      var g = S.g; g.passed[team] = true;
      if (g.bidder !== null && g.bidder !== team) { warretNaming(); return; }
      if (g.passed[0] && g.passed[1]) {
        clearTimer(); say("الكل مرّر! جولة بلا نقطة.");
        roundEnd(function () { afterRound(R(3), startWarretRound); }); return;
      }
      g.turn = 1 - team; g.turnSecs = warretTurnSecs(g); setTimer(g.turnSecs, "مزايدة " + S.teams[g.turn].name);
      say(S.teams[team].name + (timedOut ? " خلص وقته وانحسب تمريراً" : " مرّر") + " — الدور على الخصم، والمرّر ما يرجع.");
    }
    function startMime(hard) {
      var g = S.g; g.hard = !!hard; g.cards = fresh(hard ? data.mimeHard : data.mime, hard ? "mimeH" : "mime", 60);
      g.cardIdx = 0; g.got = [0, 0]; g.sub = [0, 0]; g.challenges = [3, 3]; g.violation = null;
      g.totalRounds = R(1); g.turnsDone = 0; g.round = 0; // منفردة rounds=3: ثلاث جولات×دور لكل فريق (كانت rounds تُتجاهل فتنتهي بدورين)
      if (S.mimeStarts == null) S.mimeStarts = rnd() < .5 ? 0 : 1; // عدالة: أول بادئ عشوائي (منفردة كانت فريق 0 دائمًا) — بمولّد المحرك المزروع
      S.mimeStarts += 1; g.startTeam = (S.mimeStarts - 1) % 2; // تبديل البادئ بين الأوسكاري وبدون كلام
      mimeTurn(g.startTeam);
    }
    function mimeTurn(t) {
      var g = S.g; g.turnTeam = t; var pr = pair(t, g.round || 0);
      g.actor = pr[0]; g.guesser = pr[1]; g.step = "mime"; g.pending = null; g.violation = null; g.skips = 0; g.skipMax = g.hard ? 3 : 5;
      setTimer(g.hard ? 75 : 90, "تمثيل " + S.teams[t].name);
      say("دور «" + S.teams[t].name + "» في التمثيل الصامت 🎭");
    }
    function mimeNextCard() { S.g.cardIdx++; S.g.pending = null; if (S.g.cardIdx >= S.g.cards.length) S.g.cards = S.g.cards.concat(shuf(S.g.cards)); }
    function startSudden() {
      S.phase = "sudden";
      var st = rnd() < .5 ? 0 : 1; // عدالة: بادئ الحسم عشوائي (كان فريق 0 دائمًا، وأول إصابة تحسم)
      S.g = { id: "silent", step: "mime", sub: [0, 0], round: 0, pending: null, hard: true, sudden: true, suddenN: 0,
              cards: fresh(data.mimeHard, "mimeH", 10), cardIdx: 0, got: [0, 0], challenges: [1, 1], turnTeam: st, violation: null };
      mimeTurn(st); S.phase = "sudden"; setTimer(30, "بطاقة الحسم");
      say("تعادلت المباراة! بطاقة حسم: أول فريق يخمّن بطاقته يفوز — سقف الحسم محاولتان لكل فريق، وبعدها تحسم مجموعات النقاط الداخلية ⚡");
    }
    function startImpossibleRound() {
      var g = S.g; g.riddle = g.items[g.round]; g.answers = [null, null]; g.answerers = [pair(0, g.round)[0], pair(1, g.round)[0]]; g.judged = [null, null]; g.step = "lock";
      setTimer(60, "اقفلوا إجاباتكم"); say("لغز خداعي — اقفلوا إجاباتكم سرًّا 🧩");
    }
    function startTeleRound() {
      var g = S.g; g.prompt = g.prompts[g.round]; g.pairs = [pair(0, g.round), pair(1, g.round)];
      g.inputs = {}; g.matched = [null, null]; g.step = "write";
      setTimer(45, "اكتبوا سرًّا"); say("الموضوع: " + g.prompt + " — كلمة واحدة، بنفس الوقت!");
    }
    function startDistRound() {
      var g = S.g; g.theme = g.themes[g.round];
      g.roles = [0, 1].map(function (t) { var pr = pair(t, g.round); return { distributor: pr[0], predictor: pr[1] }; });
      g.dist = [null, null]; g.pred = [null, null]; g.gained = null; g.step = "input";
      setTimer(90, "وزّعوا وتوقّعوا"); say(g.theme.q + ": وزّعوا ١٠ توكنات وتوقّعوا توزيع الخصم 🪙");
    }
    /* عون: كل لاعب يصوّت سرًّا والأغلبية تحسم؛ القائد يحسم التعادل بس.
       جدول القادة يُبنى بوزن الجولة (الأخيرة ×٢ إذا أكثر من جولة) حتى تتساوى
       وكالة الحسم: ٢ضد٢ و٣ جولات كان القائد الأول يقود ج١+الأخيرة×٢ (وزن ٣)
       وزميله ج٢ (وزن ١)؛ الجدول الموزون يعطي كلًّا وزن ٢. وفريق ٤ ب٣ جولات
       صار كل لاعب فيه صاحب صوت ملزم كل جولة، لا متفرجًا على قائد. */
    function trustMult(g) { return (g.totalRounds || 5) > 1 && g.round === (g.totalRounds || 5) - 1 ? 2 : 1; }
    function trustCaptain(t, round) {
      var ps = S.teams[t].players; if (!ps.length) return null;
      var n = S.g.totalRounds || 5, m = ps.length;
      var order = []; for (var r = 0; r < n; r++) order.push(r);
      order.sort(function (a, b) { // الأثقل أولًا: الأخيرة ×٢ تُسند قبل الجولات العادية
        var wa = n > 1 && a === n - 1 ? 2 : 1, wb = n > 1 && b === n - 1 ? 2 : 1;
        return wb - wa || a - b;
      });
      var agency = [], count = [], sched = [];
      for (var i = 0; i < m; i++) { agency.push(0); count.push(0); }
      order.forEach(function (r) {
        var w = n > 1 && r === n - 1 ? 2 : 1, best = 0;
        for (var j = 1; j < m; j++)
          if (agency[j] < agency[best] || (agency[j] === agency[best] && count[j] < count[best])) best = j;
        sched[r] = best; agency[best] += w; count[best]++;
      });
      return ps[(sched[round] + S.gi) % m].pid; // إزاحة برقم اللعبة كpair: ما يبدأ نفس اللاعب كل لعبة
    }
    function trustLockSecs() { // تصويت الكل بجهاز واحد تمرير متسلسل: الوقت يكبر مع عدد اللاعبين
      return Math.max(30, (S.teams[0].players.length + S.teams[1].players.length) * 7);
    }
    function startTrustRound() {
      var g = S.g; g.scene = g.scenes[g.round]; g.captains = [trustCaptain(0, g.round), trustCaptain(1, g.round)];
      g.choices = [null, null]; g.votes = {}; g.tally = null; g.gained = null; g.step = "discuss";
      setTimer(25, "نقاش"); say((trustMult(g) === 2 ? "الجولة الأخيرة ×٢! " : "") + g.scene);
    }
    function startIzhRound() {
      var g = S.g;
      /* خيارات ازهلني مؤلفة من نفس المجال؛ ترتيبها يُخلط كل جولة حتى لا يصير موضع
       * الخيار المؤلف أولًا/أخيرًا إشارة، والفريقان يريان الترتيب نفسه فتبقى المقارنة عادلة */
      g.item = { q: g.items[g.round].q, o: shuf(g.items[g.round].o) };
      g.roles = [0, 1].map(function (t) { var pr = pair(t, g.round); return { subject: pr[0], predictor: pr[1] }; });
      g.self = [null, null]; g.pred = [null, null]; g.step = "input";
      setTimer(45, "جاوب وتوقّع"); say("ازهلني: كل واحد يجاوب عن نفسه وشريكه يتوقّع 💘");
    }

    /* ---------- انتهاء المؤقت ---------- */
    function expire() {
      var g = S.g;
      if (S.phase === "countdown") { startGame(); return; }
      if (S.phase === "result") { nextGame(); return; }
      if (!g) return;
      if (g.step === "roundEnd") { advanceRound(); return; }
      switch (g.id) {
        case "who":
          if (g.step === "guess") { if (!g.pending) whoJudge(false); }
          else whoNext("انتهى الوقت! الاسم كان: " + g.queue[g.idx]);
          break;
        case "reveal":
          if (g.step === "bid") { // اللي ما زايد ينحسب له السقف المعلن، ما تتجمد المباراة
            var def = []; [0, 1].forEach(function (t) { if (g.bids[t] == null) { g.bids[t] = g.cap; def.push(S.teams[t].name); } });
            resolveRevealBid();
            if (def.length) say("انتهى وقت المزايدة: " + def.join(" و") + " انحسبت مزايدتهم " + g.cap + " (السقف المعلن). " + S.msg);
          }
          else if (g.step === "answer" || g.step === "answer2") { if (!g.pending) revealJudge(false); }
          else if (g.step === "race") { say("انتهى سباق الإجابة بلا كشف! المخفي: «" + g.item.a + "»"); roundEnd(function () { afterRound(R(3), startRevealRound); }); }
          break;
        case "warret": if (g.step === "auction") warretPass(g.turn, true); else if (g.step === "naming") warretScore(); break;
        case "shafra": endShafraBoard("انتهى الوقت — الكلمات المكملة تحسم الجولة"); break;
        case "oskari": case "silent":
          if (S.phase === "sudden") { // فشل الحسم: تنتقل البطاقة للفريق الثاني، بسقف ٤ محاولات
            g.suddenN = (g.suddenN || 0) + 1;
            if (g.suddenN >= 4) {
              var subTot = [0, 0], wins = [0, 0];
              S.results.forEach(function (r) { if (r) { subTot[0] += r.sub[0]; subTot[1] += r.sub[1]; if (r.winner === 0 || r.winner === 1) wins[r.winner]++; } });
              var w = subTot[0] !== subTot[1] ? (subTot[0] > subTot[1] ? 0 : 1) : wins[0] !== wins[1] ? (wins[0] > wins[1] ? 0 : 1) : null;
              if (w != null) { S.suddenWinner = w; S.teams[w].pts++; }
              S.phase = "end"; clearTimer();
              say(w == null ? "خلص سقف الحسم وبقي التعادل — فوز مشترك 🤝" : "خلص سقف الحسم: مجموع النقاط الداخلية حسمها لـ«" + S.teams[w].name + "» 🏆");
              return;
            }
            var t = 1 - g.turnTeam; mimeNextCard(); mimeTurn(t); S.phase = "sudden"; setTimer(30, "بطاقة الحسم");
          } else {
            g.turnsDone = (g.turnsDone || 0) + 1;
            if (g.turnsDone >= (g.totalRounds || 1) * 2) { g.sub = g.got.slice(); finishBySub("البطاقات: " + g.got[0] + " — " + g.got[1]); }
            else { g.round = Math.floor(g.turnsDone / 2); mimeNextCard(); mimeTurn(1 - g.turnTeam); }
          }
          break;
        case "impossible":
          if (g.step === "lock") impossibleCount();
          else if (g.step === "countReveal") impossibleReveal();
          /* خطوة reveal بلا مؤقت: إجابة معلقة بانتظار الحكم ما تنحسب غلط بانتهاء وقت */
          break;
        case "telepathy":
          if (g.step === "write") teleReveal();
          else if (g.step === "reveal") teleScore();
          break;
        case "distribute": if (g.step === "input") distReveal(); else if (g.step === "countReveal") distScore(); break;
        case "trust":
          if (g.step === "discuss") { g.step = "lock"; setTimer(trustLockSecs(), "صوّتوا سرًّا"); say("انتهى النقاش — صوّتوا سرًّا: عون ولا فرعون؟"); }
          else if (g.step === "lock") trustCount();
          else if (g.step === "countReveal") trustReveal();
          break;
        case "izhalni": if (g.step === "input") izhReveal(); break;
      }
    }
    function advanceRound() {
      var g = S.g, next = g._next; g._next = null;
      if (next) next();
    }
    function afterRound(maxRounds, starter) {
      var g = S.g, need = Math.floor(maxRounds / 2) + 1;
      if (g.sub[0] >= need || g.sub[1] >= need || g.round + 1 >= maxRounds) { finishBySub(); return; }
      g.round++; starter();
    }

    /* ---------- منطق كل لعبة ---------- */
    function whoNext(note) {
      var g = S.g; if (note) say(note);
      g.idx++; g.locked = null; g.onlyTeam = null; g.pending = null; g.lastWrong = null;
      if (g.idx >= g.queue.length) { finishBySub("خلصت الأسماء"); return; }
      g.step = "buzz"; setTimer(45, "مين ذا؟");
    }
    function whoJudge(ok) {
      var g = S.g, t = g.locked.team;
      if (ok) {
        g.sub[t]++; say("صح! «" + g.queue[g.idx] + "» — نقطة تقدم لـ" + S.teams[t].name);
        if (g.sub[t] >= g.target) { finishGame(t, "وصل للهدف " + g.target); return; }
        whoNext();
      } else if (g.onlyTeam === null) {
        /* التخمين المكتوب الغلط ينكشف بعد الرفض: إخفاؤه كان يخلي الخصم
           يكرّره حرفياً ويحرق فرصته الوحيدة على الاسم نفسه */
        var wrong = g.pending && g.pending.text;
        g.lastWrong = wrong ? { team: t, text: wrong } : null;
        g.onlyTeam = 1 - t; g.locked = null; g.pending = null; g.step = "buzz";
        setTimer(15, "فرصة " + S.teams[g.onlyTeam].name);
        say("غلط!" + (wrong ? " كان تخمينهم «" + wrong + "» —" : "") +
          " الفرصة الآن لـ«" + S.teams[g.onlyTeam].name + "» وحدهم 🔔");
      } else {
        var wrong2 = g.pending && g.pending.text;
        whoNext("غلط أيضاً!" + (wrong2 ? " كان تخمينهم «" + wrong2 + "» —" : "") +
          " الاسم كان: " + g.queue[g.idx]);
      }
    }
    /* نهاية لوحة شفرة: نقطة جولة للفائز، نصف لكلٍّ عند تعادل إيجابي،
       ولا شيء عند صفر-صفر. حسم مبكر إذا صار اللحاق مستحيلاً حسابياً */
    function finishShafra(detail) {
      var g = S.g; g.sub = (g.roundWins || [0, 0]).slice(); finishBySub(detail);
    }
    function awardShafraBoard() {
      var g = S.g, a = g.sub[0], b = g.sub[1];
      if (a !== b) g.roundWins[a > b ? 0 : 1]++;
      else if (a > 0) { g.roundWins[0] += 0.5; g.roundWins[1] += 0.5; }
      return a === b ? null : (a > b ? 0 : 1);
    }
    function endShafraBoard(reason) {
      var g = S.g; if (!g || g.step === "roundEnd") return;
      var board = g.sub.slice(), w = awardShafraBoard();
      var remaining = (g.totalRounds || 1) - g.round - 1;
      var diff = Math.abs(g.roundWins[0] - g.roundWins[1]);
      var tally = "جولات الشفرة " + g.roundWins[0] + " — " + g.roundWins[1];
      if (remaining <= 0 || diff > remaining) { finishShafra(reason + " · " + tally); return; }
      say((w == null ? (board[0] ? "تعادلت اللوحة " : "لوحة صفر-صفر بلا نقطة جولة — ") + board[0] + " — " + board[1]
          : "«" + S.teams[w].name + "» كسب اللوحة " + board[0] + " — " + board[1]) +
        " · " + tally + " · الجولة التالية بعد ثوانٍ");
      roundEnd(function () { g.round++; startShafraRound(); });
    }
    function revealJudge(ok) {
      var g = S.g, t = g.winTeam;
      if (ok) { g.sub[t]++; say("كشفها! «" + g.item.a + "» بـ" + g.clueTotal + " تلميحات 🔍"); }
      else if (g.step === "answer") {
        g.winTeam = 1 - t; g.clueTotal = 6; g.cluesShown = 1; g.clueAt = nowFn(); g.step = "answer2"; g.pending = null;
        setTimer(45, "فرصة الخصم بالتلميحات كلها");
        say("غلط! الخصم تنكشف له التلميحات الستة واحداً واحداً ويحاول.");
        return;
      } else say("ولا واحد كشفها! المخفي كان: «" + g.item.a + "»");
      g.pending = null; clearTimer();
      roundEnd(function () { afterRound(R(3), startRevealRound); });
    }
    function warretScore() {
      var g = S.g, valid = g.items.filter(function (x) { return x.valid; }).length;
      var ok = valid >= g.bid, winner = ok ? g.bidder : 1 - g.bidder;
      g.sub[winner]++; clearTimer();
      say((ok ? "وفّى بالوعد! " : "ورّطه وما وفّى! ") + valid + " مقبولة بعد تحكيم الحكم من " + g.bid + " — نقطة جولة لـ" + S.teams[winner].name);
      roundEnd(function () { afterRound(R(3), startWarretRound); });
    }
    function impossibleCount() { // كشف على مرحلتين: عدّ ٣ث والإجابات مقفلة، ثم الانكشاف والتحكيم بلا مؤقت
      var g = S.g; g.step = "countReveal"; setTimer(3, "الكشف");
      say("انقفلت الإجابات… الكشف بعد العدّ 🧩");
    }
    function impossibleReveal() {
      var g = S.g; g.step = "reveal"; clearTimer();
      say("انكشفت الإجابات! الحكم يحكّم كل فريق (المؤقت واقف لين يحكّم). الجواب: «" + g.riddle.a + "»");
    }
    function teleReveal() {
      var g = S.g; g.step = "reveal";
      g.matched = [0, 1].map(function (t) {
        if (g.pairs[t][0] === g.pairs[t][1]) return false; // لاعب وحده ما يطابق نفسه
        var a = g.inputs[g.pairs[t][0]], b = g.inputs[g.pairs[t][1]];
        return !!(a && b && norm(a) === norm(b));
      });
      /* تأكيد آلي: التطابق الحرفي (أو غياب كلمة) ما يحتاج حكماً؛ القريب بس ينتظر قراره */
      var needJudge = [0, 1].some(function (t) {
        var a = g.inputs[g.pairs[t][0]], b = g.inputs[g.pairs[t][1]];
        return a && b && g.pairs[t][0] !== g.pairs[t][1] && norm(a) !== norm(b);
      });
      g.autoTele = !needJudge;
      setTimer(needJudge ? 20 : 4, needJudge ? "احتساب القريب" : "التطابق الحرفي انحسب");
      say(needJudge ? "انكشفت الكلمات! الحكم يقدر يحتسب القريب ثم يكمل." : "انكشفت الكلمات! التطابق الحرفي انحسب تلقائياً 🧠");
    }
    function teleScore() {
      var g = S.g;
      [0, 1].forEach(function (t) { if (g.matched[t]) g.sub[t]++; });
      roundEnd(function () {
        if (g.round + 1 >= R(4)) finishBySub("التطابقات: " + g.sub[0] + " — " + g.sub[1]);
        else { g.round++; startTeleRound(); }
      });
    }
    function distReveal() {
      var g = S.g; g.defaulted = [];
      /* غائب = عشوائي لا [٤،٣،٣] معروفة: حالة القفل ظاهرة للكل، فالمتوقّع
         كان ينتظر لآخر ثانية، يرى موزّع الخصم ما قفل، ويقفل [٤،٣،٣] فيصيب ١٠ */
      function randDist() {
        var a = [1, 1, 1], left = 7;
        while (left > 0) { var i = Math.floor(rnd() * 3); if (a[i] < 6) { a[i]++; left--; } }
        return a;
      }
      function randPred() {
        var a = [0, 0, 0];
        for (var k = 0; k < 10; k++) a[Math.floor(rnd() * 3)]++;
        return a;
      }
      [0, 1].forEach(function (t) {
        if (!g.dist[t]) { g.dist[t] = randDist(); g.defaulted.push(S.teams[t].name + " (توزيع)"); }
        if (!g.pred[t]) { g.pred[t] = randPred(); g.defaulted.push(S.teams[t].name + " (توقع)"); }
      });
      g.step = "countReveal"; setTimer(3.2, "الكشف");
      say("انقفلت التوزيعات… الكشف بعد العدّ 🪙" + (g.defaulted.length ? " الغائب انحسب إدخاله عشوائياً: " + g.defaulted.join("، ") : ""));
    }
    function distScore() {
      var g = S.g;
      g.gained = [0, 1].map(function (t) {
        var s = 0; for (var i = 0; i < 3; i++) s += Math.min(g.pred[t][i], g.dist[1 - t][i]); return s;
      });
      g.sub[0] += g.gained[0]; g.sub[1] += g.gained[1]; clearTimer();
      say("توقّع " + S.teams[0].name + " أصاب " + g.gained[0] + "، وتوقّع " + S.teams[1].name + " أصاب " + g.gained[1] + " من ١٠");
      roundEnd(function () {
        if (g.round + 1 >= R(3)) finishBySub("مجموع التوقّع: " + g.sub[0] + " — " + g.sub[1]);
        else { g.round++; startDistRound(); }
      });
    }
    var PAYOFF = { help: { help: [3, 3], sabotage: [0, 5] }, sabotage: { help: [5, 0], sabotage: [1, 1] } };
    function trustCount() { // عدّ ٣ث قبل كشف الخيانة/العون
      var g = S.g; g.step = "countReveal"; setTimer(3, "الكشف");
      say("انقفلت الأصوات… الكشف بعد العدّ 🤝");
    }
    function trustReveal() {
      var g = S.g; g.step = "reveal"; g.defaulted = []; g.tally = [[0, 0], [0, 0]];
      /* قرار الفريق = أغلبية أصوات لاعبيه، والتعادل يحسمه صوت القائد.
         غائب يمتنع؛ فريق بلا أي صوت (أو تعادل بلا صوت قائد) = عشوائي لا
         «عون» معروف: الخصم كان ينتظر ويخرب آخر ثانية ويضمن ٥ على عونٍ مفروض */
      [0, 1].forEach(function (t) {
        S.teams[t].players.forEach(function (p) {
          var v = g.votes && g.votes[p.pid];
          if (v === "help") g.tally[t][0]++; else if (v === "sabotage") g.tally[t][1]++;
        });
        var capVote = g.votes && g.votes[g.captains[t]];
        if (g.tally[t][0] > g.tally[t][1]) g.choices[t] = "help";
        else if (g.tally[t][1] > g.tally[t][0]) g.choices[t] = "sabotage";
        else if (capVote === "help" || capVote === "sabotage") g.choices[t] = capVote;
        else { g.choices[t] = rnd() < .5 ? "help" : "sabotage"; g.defaulted.push(S.teams[t].name); }
      });
      var mult = trustMult(g);
      var p = PAYOFF[g.choices[0]][g.choices[1]];
      g.gained = [p[0] * mult, p[1] * mult];
      g.sub[0] += g.gained[0]; g.sub[1] += g.gained[1]; clearTimer();
      var names = { help: "عون 🤝", sabotage: "تخريب 😈" };
      say(S.teams[0].name + ": " + names[g.choices[0]] + " · " + S.teams[1].name + ": " + names[g.choices[1]] +
          " ← +" + g.gained[0] + " / +" + g.gained[1] + (g.defaulted.length ? " (الغائب انحسب قراره عشوائياً: " + g.defaulted.join("، ") + ")" : ""));
      roundEnd(function () {
        if (g.round + 1 >= (g.totalRounds || 5)) finishBySub("مجموع الثقة: " + g.sub[0] + " — " + g.sub[1]);
        else { g.round++; startTrustRound(); }
      });
    }
    function izhReveal() {
      var g = S.g;
      [0, 1].forEach(function (t) { if (g.roles[t].subject !== g.roles[t].predictor && g.self[t] != null && g.self[t] === g.pred[t]) g.sub[t]++; });
      say("انكشفت التفضيلات! من يازهل خويه؟ 💘");
      roundEnd(function () {
        if (g.round + 1 >= R(4)) finishBySub("التطابقات: " + g.sub[0] + " — " + g.sub[1]);
        else { g.round++; startIzhRound(); }
      });
    }

    /* ---------- الأفعال ---------- */
    function act(actor, a) {
      if (!a || !a.t) return { ok: false };
      var isHost = actor && actor.role === "host";
      var pid = actor && actor.pid, myTeam = pid ? teamOf(pid) : -1;
      var g = S.g;
      function done() { return { ok: true }; }
      function no(e) { return { ok: false, err: e }; }

      if (a.t !== "ping" && a.t !== "join" && !S.paused && S.deadline && nowFn() >= S.deadline) {
        tick(); return no("انتهى الوقت قبل هالفعل — انحسب انتهاء المرحلة أولاً");
      }
      /* إدارة اللاعبين والفرق */
      if (a.t === "join") { // لاعب يدخل/يرجع (نفس pid = نفس المقعد)
        if (!pid) return no("pid");
        var ex = player(pid);
        /* عودة بنفس pid: المقعد والاسم كما هما أثناء المباراة (إعادة تحميل
           باسم افتراضي «لاعب» كانت تمسح الاسم الأصلي)؛ التسمية بالردهة فقط */
        if (ex) { ex.online = true; ex.lastSeen = nowFn(); if (a.name && S.phase === "lobby") ex.name = uniqName(String(a.name).slice(0, 24), pid); return done(); }
        if (S.phase !== "lobby") return no("المباراة بدأت");
        var t = S.teams[0].players.length <= S.teams[1].players.length ? 0 : 1;
        if ((a.team === 0 || a.team === 1) && S.teams[a.team].players.length < 4) t = a.team;
        if (S.teams[t].players.length >= 4) t = 1 - t;
        if (S.teams[t].players.length >= 4) return no("الفرق ممتلئة");
        S.teams[t].players.push({ pid: pid, name: uniqName(String(a.name || "لاعب").slice(0, 24), pid), online: true, lastSeen: nowFn() });
        return done();
      }
      if (a.t === "ping") { var p = player(pid); if (p) { p.online = true; p.lastSeen = nowFn(); } return done(); }
      if (isHost && a.t === "movePlayer") {
        var pt = teamOf(a.pid); if (pt < 0 || S.phase !== "lobby" || S.teams[1 - pt].players.length >= 4) return no("move");
        var pl = player(a.pid); S.teams[pt].players = S.teams[pt].players.filter(function (x) { return x.pid !== a.pid; });
        S.teams[1 - pt].players.push(pl); return done();
      }
      if (isHost && a.t === "teamName" && (a.team === 0 || a.team === 1)) { S.teams[a.team].name = String(a.name || "").slice(0, 24) || S.teams[a.team].name; return done(); }
      if (isHost && a.t === "startMatch") {
        if (S.phase !== "lobby") return no("المباراة بدأت خلاص — البدء المكرر ما يعيدها");
        if (!S.teams[0].players.length || !S.teams[1].players.length) return no("يحتاج كل فريق لاعباً على الأقل");
        if (onlyGame && ["telepathy","izhalni","shafra","oskari","silent","warret","distribute"].indexOf(onlyGame.id) >= 0 &&
            (S.teams[0].players.length < 2 || S.teams[1].players.length < 2))
          return no("«" + onlyGame.name + "» تحتاج لاعبين بكل فريق (٢ ضد ٢) — الأدوار السرية ما تنلعب بلاعب وحده");
        /* مين ذا جرس أي عضو: ١ ضد ٤ أربعة أجراس وذاكرات ضد واحد، أفضلية
           بنيوية لا تحذير. فرق لاعب واحد بالكثير بالمنفردة */
        if (onlyGame && onlyGame.id === "who" &&
            Math.abs(S.teams[0].players.length - S.teams[1].players.length) > 1)
          return no("«مين ذا؟» تحتاج فرقاً متوازنة (فرق لاعب واحد بالكثير) — الجرس لأي عضو، فالأكثر عدداً أسرع بنيوياً");
        /* مباراة كاملة ١ ضد ٢+: التخاطر وازهلني مستحيلتان على الوحيد وممكنتان
           على خصمه — لعبتان محسومتان قبل اللعب. ١ ضد ١ متماثلة فتبقى. */
        if (!onlyGame && Math.min(S.teams[0].players.length, S.teams[1].players.length) < 2 &&
            S.teams[0].players.length !== S.teams[1].players.length)
          return no("فريق بلاعب واحد ضد فريق أكبر ما يقدر يلعب التخاطر وازهلني — وازِنوا الفرق (٢ ضد ٢ مثالي، أو ١ ضد ١)");
        S.gi = 0; S.paused = false; startCountdown(); return done();
      }
      /* أدوات الحكم العامة */
      if (isHost && a.t === "coverHold") { // تمرير جهاز واحد: المؤقت يقف بلا رسالة إيقاف تدهس سياق اللعبة
        if (S.timerTotal) { S.coverHeld = true; freezeTimer(); }
        return done();
      }
      if (isHost && a.t === "coverRelease") {
        if (S.coverHeld) { S.coverHeld = false; thawTimer(); }
        return done();
      }
      if (isHost && a.t === "pause") {
        if (!S.paused) { S.paused = true; pausedAt = nowFn(); freezeTimer(); say("⏸️ إيقاف مؤقت من الحكم"); }
        return done();
      }
      if (isHost && a.t === "resume") {
        if (S.paused) {
          S.paused = false;
          /* ساعة كشف تلميحات «اكشف» تُزاح بمدة الإيقاف، وإلا انكشف التلميح
             التالي فور الاستئناف وسرق الإيقافُ فاصلَ التفكير بين تلميحين */
          if (pausedAt != null && g && g.id === "reveal" && g.clueAt) g.clueAt += nowFn() - pausedAt;
          pausedAt = null; thawTimer(); say("▶️ استؤنفت المباراة");
        }
        return done();
      }
      if (isHost && a.t === "adjust" && (a.team === 0 || a.team === 1)) {
        if (S.phase === "end" || S.phase === "sudden") return no("انتهت المباراة/الحسم جارٍ — ما عاد فيه تعديل نقاط");
        if (a.delta !== 1 && a.delta !== -1) return no("تعديل الحكم نقطة وحدة: +١ أو −١");
        /* منع التكرار (2.05): نفس معرّف النقرة أبداً، أو نفس الفريق والاتجاه خلال ٧٠٠ms
           (نقر مزدوج يقع على زر أعيد رسمه بمعرّف جديد) — النقرة الثانية لا تصنع نقطة ثانية */
        var adjNow = nowFn(), adjId = typeof a.adjId === "string" && a.adjId ? a.adjId.slice(0, 64) : null;
        if (adjId && adjustSeen[adjId]) return no("انحسبت هالنقرة خلاص — ما تكرّرت");
        var lastAdj = S.adjustLog[S.adjustLog.length - 1];
        if (lastAdj && !lastAdj.undone && lastAdj.team === a.team && lastAdj.delta === a.delta && adjNow - lastAdj.at < 700)
          return no("انحسبت مرة وحدة — النقر المزدوج ما يضيف نقطة ثانية");
        var before = S.teams[a.team].pts, after = Math.max(0, before + a.delta);
        if (after === before) return no("النقاط صفر أصلاً — ما فيه شي ينخصم");
        S.teams[a.team].pts = after;
        var entry = { id: "adj" + (++adjustSeq), team: a.team, delta: after - before, before: before, after: after, at: adjNow, gi: S.gi, phase: S.phase, undone: false };
        S.adjustLog.push(entry); if (S.adjustLog.length > 30) S.adjustLog = S.adjustLog.slice(-30);
        if (adjId) adjustSeen[adjId] = entry.id;
        say("🎙️ الحكم: " + (entry.delta > 0 ? "+١" : "−١") + " لـ«" + S.teams[a.team].name + "» (" + before + " ← " + after + ")");
        return done();
      }
      if (isHost && a.t === "adjustUndo") { // تراجع عن آخر تعديل حكم لم يُتراجع عنه
        if (S.phase === "end" || S.phase === "sudden") return no("انتهت المباراة/الحسم جارٍ — ما عاد فيه تراجع عن تعديل");
        var top = null;
        for (var ai = S.adjustLog.length - 1; ai >= 0; ai--) if (!S.adjustLog[ai].undone) { top = S.adjustLog[ai]; break; }
        if (!top) return no("ما فيه تعديل حكم يتراجع عنه");
        /* زر التراجع يحمل معرّف التعديل المقصود: نقر مزدوج ثانيته تحمل معرّفاً قديماً فتُرفض
           بدل ما تتراجع عن التعديل اللي قبله */
        if (a.adjId && a.adjId !== top.id) return no("انتراجع عن هالتعديل خلاص");
        var cur = S.teams[top.team].pts, back = Math.max(0, cur - top.delta);
        S.teams[top.team].pts = back; top.undone = true; top.undoneAt = nowFn();
        say("↩️ تراجع الحكم عن تعديله: «" + S.teams[top.team].name + "» (" + cur + " ← " + back + ")");
        return done();
      }
      if (S.paused && isHost && ["skipGame","nextGame","nextRound","judge","judgeTeam","toggleMatch","confirmTele","endDiscuss","clueJudge","acceptGuess","ruleViolation","strike","endNaming"].indexOf(a.t) >= 0)
        return no("موقوفة مؤقتاً — استأنف أولاً ثم قرّر");
      if (isHost && a.t === "skipGame" && (S.phase === "play" || S.phase === "countdown")) {
        if (S.phase === "countdown") { // تخطي قبل بدء اللعب لا يمنح تعادلاً تلقائياً: قرار حكم صريح
          if (a.winner !== 0 && a.winner !== 1 && a.winner !== "tie") return no("اختر نتيجة التخطي صراحة: نقطة لفريق أو تعادل بقرارك");
          finishGame(a.winner, "تخطاها الحكم قبل البدء بقراره");
        } else if (g && g.id === "shafra") {
          if (g.step !== "roundEnd") awardShafraBoard(); // اللوحة الحالية تُحتسب، والمحسوبة لا تتضاعف
          finishShafra("أنهاها الحكم مبكراً — جولات الشفرة " + g.roundWins[0] + " — " + g.roundWins[1]);
        } else finishBySub("أنهاها الحكم مبكراً");
        return done();
      }
      if (isHost && a.t === "nextGame" && S.phase === "result") { nextGame(); return done(); }
      if (isHost && a.t === "nextRound" && S.phase === "play" && g && g.step === "roundEnd" && g._next) { clearTimer(); advanceRound(); return done(); }
      if (isHost && a.t === "rematch") {
        if (S.phase !== "lobby" && S.phase !== "end") return no("المباراة جارية — الإعادة بعد نهايتها بس");
        S.teams.forEach(function (tm) { tm.pts = 0; }); S.results = PLAYLIST.map(function () { return null; });
        S.adjustLog = []; adjustSeen = {}; S.paused = false; S.msg = ""; pausedAt = null; // إيقاف مباراة سابقة لا يجمّد الجديدة
        refereeToggleAt = {}; lastRevealRejectAt = null; lastJudgeTeamAt = null;
        S.gi = 0; S.phase = "lobby"; S.g = null; S.suddenWinner = null; S.paused = false; S.msg = ""; clearTimer(); return done();
      }
      if (!g || (S.phase !== "play" && S.phase !== "sudden")) return no("لا لعبة جارية");
      if (S.paused && !isHost) return no("موقوفة مؤقتاً");

      /* تحكيم عام: قبول/رفض إجابة معلّقة */
      if (isHost && a.t === "judge") {
        if (g.id === "who" && g.step === "guess") { whoJudge(!!a.accept); return done(); }
        if (g.id === "reveal" && (g.step === "answer" || g.step === "answer2")) {
          /* لا تحكيم بلا إجابة معلّقة: قبول بلا إجابة كان يكسب الجولة من فراغ،
             ورفض ثانٍ بعد نقل الفرصة كان يلغي فرصة الخصم قبل أن يجيب */
          if (!g.pending) return no("لا إجابة معلّقة عند الحكم — الفريق لسه يجيب");
          /* رفض مزدوج: الأول نقل الفرصة للخصم (answer2)، والثاني بلا إجابة
             معلّقة خلال ٧٠٠ms كان يلغي فرصة الخصم قبل أن يجيب */
          var rjNow = nowFn();
          if (!a.accept && g.step === "answer2" && !g.pending && lastRevealRejectAt != null && rjNow - lastRevealRejectAt < 700)
            return no("انحسب الرفض مرة وحدة — فرصة الخصم قائمة");
          if (!a.accept && g.step === "answer") lastRevealRejectAt = rjNow;
          revealJudge(!!a.accept); return done();
        }
        if ((g.id === "oskari" || g.id === "silent") && g.step === "mime" && g.violation)
          return no("فيه مخالفة مرصودة — احسمها أولاً بزرّي المخالفة");
        if ((g.id === "oskari" || g.id === "silent") && g.step === "mime" && !g.violation) {
          if (!a.accept && !g.pending) return no("ما فيه تخمين معلّق عند الحكم — كمّلوا التمثيل، والقبول بس إذا قالها بصوت");
          if (a.accept) {
            /* حارس نقر مزدوج كتعديل الحكم: قبول ثانٍ خلال ٧٠٠ms بلا تخمين معلّق جديد
               لا يصنع بطاقة ثانية (الزر يُعاد رسمه فيقع النقر على البطاقة التالية) */
            var mjNow = nowFn();
            if (!g.pending && g.lastMimeJudgeAt != null && mjNow - g.lastMimeJudgeAt < 700)
              return no("انحسبت مرة وحدة — النقر المزدوج ما يضيف بطاقة ثانية");
            g.lastMimeJudgeAt = mjNow; g.pending = null;
            mimeGot(); if (S.phase !== "end") thawTimer();
          }
          else { g.pending = null; thawTimer(); say("الحكم ما احتسب التخمين — كمّلوا التمثيل! (المؤقت كمّل من وقفته)"); }
          return done();
        }
        return no("لا شيء للتحكيم");
      }
      function mimeGot() {
        g.got[g.turnTeam]++; g.sub = g.got.slice();
        if (S.phase === "sudden") {
          S.suddenWinner = g.turnTeam; S.teams[g.turnTeam].pts++;
          S.phase = "end"; clearTimer(); say("بطاقة الحسم لـ«" + S.teams[g.turnTeam].name + "» — فاز بالمباراة! ⚡🏆");
          return;
        }
        say("خمّنها! بطاقة لـ" + S.teams[g.turnTeam].name + " (" + g.got[g.turnTeam] + ")");
        mimeNextCard();
      }

      switch (g.id) {
        case "who":
          if (a.t === "buzz" && g.step === "buzz" && myTeam >= 0 && (g.onlyTeam === null || g.onlyTeam === myTeam)) {
            g.locked = { pid: pid, team: myTeam }; g.step = "guess"; setTimer(20, "تخمين " + player(pid).name);
            say("🔔 " + player(pid).name + " ضغط أولاً! يخمّن الآن.");
            return done();
          }
          /* جهاز واحد/صراخ بالمجلس: الحكم يقفل جرس الفريق اللي صرخ أولاً،
             فيقفل لأول لاعب متصل منه بدل تمرير الجهاز أثناء السباق */
          if (isHost && a.t === "buzzAs" && g.step === "buzz" && (a.team === 0 || a.team === 1) &&
              (g.onlyTeam === null || g.onlyTeam === a.team)) {
            var cand = S.teams[a.team].players.filter(function (p) { return p.online !== false; })[0] ||
              S.teams[a.team].players[0];
            if (!cand) return no("لا لاعب بهذا الفريق");
            g.locked = { pid: cand.pid, team: a.team }; g.step = "guess"; setTimer(20, "تخمين " + cand.name);
            say("🔔 الحكم قفل الجرس لـ«" + S.teams[a.team].name + "» — " + cand.name + " يخمّن الآن.");
            return done();
          }
          if (a.t === "guess" && g.step === "guess" && g.locked && g.locked.pid === pid) {
            if (g.pending) return no("انقفل تخمينك — الحكم يقرر الحين، ما يتبدّل بعد إرساله");
            var whoTxt = String(a.text || "").trim().slice(0, 60);
            if (!whoTxt) return no("تخمين فارغ ما ينقفل ولا يجمّد المؤقت");
            g.pending = { team: myTeam, pid: pid, text: whoTxt };
            freezeTimer(); say("وصل تخمين " + player(pid).name + " — المؤقت واقف والحكم يقرر ⏸️");
            return done();
          }
          break;
        case "reveal":
          if (a.t === "bid" && g.step === "bid" && myTeam >= 0) {
            if (!roleOpen(pid, g.bidders && g.bidders[myTeam]))
              return no("المزايدة بيد مزايد فريقكم المعلن هذي الجولة — تشاوروا بصوت وهو يقفلها");
            /* لا قصّ صامت: مزايدة ٠ كانت تصير ١ (الأجرأ) بتأكيد نجاح كاذب */
            if (!Number.isInteger(a.value) || a.value < 1 || a.value > g.cap)
              return no("المزايدة عدد صحيح من ١ إلى " + g.cap);
            g.bids[myTeam] = a.value;
            if (g.bids[0] != null && g.bids[1] != null) resolveRevealBid();
            return done();
          }
          if (a.t === "answer" && myTeam >= 0 && (g.step === "answer" || g.step === "answer2" || g.step === "race")) {
            if (g.step !== "race" && myTeam !== g.winTeam) return no("مو دوركم");
            if (g.pending) return no("إجابتكم عند الحكم خلاص — ما تتبدّل وهي تنتظر قراره");
            var ansTxt = String(a.text || "").trim().slice(0, 60);
            if (!ansTxt) return no("إجابة فارغة ما توصل الحكم — اكتبوا شيئاً");
            if (g.step === "race") { g.winTeam = myTeam; g.step = "answer"; }
            g.pending = { team: myTeam, pid: pid, text: ansTxt };
            freezeTimer(); say("وصلت إجابة " + S.teams[myTeam].name + " — المؤقت واقف والحكم يقرر ⏸️");
            return done();
          }
          break;
        case "warret":
          if (g.step === "auction" && myTeam === g.turn) {
            if (!roleOpen(pid, g.auctioneers && g.auctioneers[myTeam]))
              return no("المزايدة بيد مزايد فريقكم المعلن هذي الجولة — تشاوروا بصوت وهو يزايد");
            if (g.passed[myTeam]) return no("مرّرت قبل — ما ترجع للمزايدة");
            if (a.t === "raise") {
              var rv = a.value | 0;
              var cap = (g.list && g.list.cap) || 15; // عدالة: سقف القائمة من البيانات (10/12/15) — فوقه رقم مستحيل بنيويًا
              if (rv <= g.bid || rv > cap) return no("المزايدة لازم تزيد ولا تتجاوز " + cap);
              g.bid = rv; g.bidder = myTeam; g.bidderPid = pid; g.raises = (g.raises || 0) + 1;
              if (g.passed[1 - myTeam]) { warretNaming(); return done(); } // الخصم مرّر: ما يرجع، تنتهي المزايدة
              g.turn = 1 - myTeam; g.turnSecs = warretTurnSecs(g); setTimer(g.turnSecs, "مزايدة " + S.teams[g.turn].name);
              say(S.teams[myTeam].name + " يزايد: " + rv + " عناصر على خويه! دور الخصم " + g.turnSecs + " ثانية.");
              return done();
            }
            if (a.t === "pass") { warretPass(myTeam, false); return done(); }
          }
          if (a.t === "item" && g.step === "naming" && pid === g.namer) { // قناة إدخال واحدة: المسمّي بس، الحكم يشطب
            var txt = String(a.text || "").trim().slice(0, 40); if (!txt) return no("فارغ");
            var letters = txt.replace(/[^\u0621-\u064Aa-zA-Z]/g, "");
            if (letters.length < 2 || /(..)\1{2,}/.test(letters)) return no("هذي ما تبدو إجابة — سمِّ عنصرًا حقيقيًا من القائمة");
            if (g.list.ex && g.list.ex.split(/[،,]/).some(function (e) { return norm(e.trim()) === norm(txt); }))
              return no("هذا من أمثلة الحكم — ما ينحسب");
            var dup = g.items.some(function (x) { return norm(x.text) === norm(txt); });
            g.items.push({ text: txt, valid: !dup, dup: dup });
            return done();
          }
          if (isHost && a.t === "strike" && g.step === "naming" &&
              Number.isInteger(a.i) && a.i >= 0 && a.i < g.items.length) {
            /* المكرر مشطوب بنيوياً: ضغط الحكم عليه كان يعيده «صحيحاً» فينحسب
               العنصر الواحد مرتين نحو المزايدة */
            if (g.items[a.i].dup && !g.items[a.i].valid)
              return no("هذا مكرر — المكرر ما ينحسب ولو ضغطته");
            if (refereeToggleDup("strike:" + S.gi + ":" + g.round + ":" + a.i))
              return no("انحسب الشطب مرة وحدة — النقر المزدوج ما يعيد العنصر");
            g.items[a.i].valid = !g.items[a.i].valid; return done();
          }
          if (isHost && a.t === "endNaming" && g.step === "naming") { warretScore(); return done(); }
          break;
        case "shafra": {
          var anyReview = g.teams.some(function (tm) { return tm.clue && tm.clue.status === "review"; });
          function shafraSolved(team, wi) {
            var tmS = g.teams[team];
            tmS.solved[wi] = true; tmS.clue = null; tmS.lastGuess = null;
            var cnt = tmS.solved.filter(Boolean).length; g.sub[team] = cnt;
            say("فكّ " + S.teams[team].name + " كلمة! (" + cnt + "/٥)");
            if (cnt >= 4) { endShafraBoard("أكمل «" + S.teams[team].name + "» ٤ كلمات أولاً"); return; }
            /* الأدوار تدور مع كل كلمة مكملة: الاحتياطي الثالث/الرابع يدخل
               فعلياً بدل التفرج والهمس طوال اللوحة */
            var pr = pair(team, g.round + cnt); tmS.giver = pr[0]; tmS.guesser = pr[1];
          }
          if (a.t === "clue" && myTeam >= 0 && g.teams[myTeam].giver === pid) {
            var tm = g.teams[myTeam];
            if (g.step !== "play") return no("اللوحة انتهت — الجولة التالية قريبة");
            if (tm.clue) return no("عندك تلميح قيد اللعب — تخطَّه أولاً إذا كان معتمداً");
            var wi = a.word | 0, ct = String(a.text || "").trim();
            if (wi < 0 || wi >= g.words.length || tm.solved[wi]) return no("كلمة غير صالحة");
            /* كلمة عربية واحدة فقط: شرطة تجمع كلمتين وأرقام ورموز كانت تمر */
            if (!/^[\u0621-\u064A]+$/.test(ct)) return no("التلميح كلمة عربية واحدة فقط — بلا شرطة ولا أرقام ولا رموز");
            var nc = norm(ct), nw = norm(g.words[wi]);
            /* احتواء بالاتجاهين بلا شرط طول: «يدي» لـ«يد» مشتق ممنوع مثل «بحري» لـ«بحر» */
            if (nc === nw || nw.indexOf(nc) >= 0 || nc.indexOf(nw) >= 0)
              return no("التلميح ما يكون من الكلمة نفسها ولا مشتقاً منها");
            if (g.words.some(function (w) { return norm(w) === nc; }))
              return no("التلميح كلمة أخرى على اللوحة نفسها — يضلّل المخمّن ويسرّب اللوحة");
            if (synClash(ct, g.words[wi]))
              return no("التلميح قريب بالمعنى من الكلمة نفسها — الحكم يرفض المرادف والمشتق");
            tm.clue = { word: wi, text: ct.slice(0, 30), status: "review", wrongs: [] };
            freezeTimer(); say("تلميح من " + S.teams[myTeam].name + " عند الحكم — المؤقت واقف ولا لعب أثناء المراجعة ⏸️");
            return done();
          }
          if (isHost && a.t === "clueJudge" && g.teams[a.team] && g.teams[a.team].clue && g.teams[a.team].clue.status === "review") {
            var tm2 = g.teams[a.team];
            if (a.accept) { tm2.clue.status = "approved"; say("الحكم قبل تلميح " + S.teams[a.team].name + " — وصل للمخمّن"); }
            else { tm2.log.push("رُفض تلميح: " + tm2.clue.text); tm2.clue = null; say("الحكم رفض تلميح " + S.teams[a.team].name + " — تلميح آخر!"); }
            if (!g.teams.some(function (x) { return x.clue && x.clue.status === "review"; })) thawTimer();
            return done();
          }
          /* مخرج من تلميح معتمد ضعيف/كلمة صعبة: تخطٍّ محدود مرتين باللوحة،
             بلا خصم من المؤقت المشترك (خصمه يعاقب الخصم أيضاً) */
          if (a.t === "passClue" && myTeam >= 0 &&
              (g.teams[myTeam].giver === pid || g.teams[myTeam].guesser === pid)) {
            var tmP = g.teams[myTeam];
            if (anyReview) return no("فيه تلميح عند الحكم والمؤقت واقف — لا لعب أثناء المراجعة");
            if (!tmP.clue || tmP.clue.status !== "approved") return no("لا تلميح معتمد تتخطاه");
            if ((tmP.passes || 0) >= 2) return no("خلص حد تخطي التلميح باللوحة (مرتين)");
            tmP.passes = (tmP.passes || 0) + 1;
            tmP.log.push("تخطّوا تلميح: " + tmP.clue.text); tmP.clue = null; tmP.lastGuess = null;
            say(S.teams[myTeam].name + " تخطّى التلميح — تلميح جديد من الملمّح (باقي تخطي " + (2 - tmP.passes) + ")");
            return done();
          }
          if (a.t === "guessWord" && myTeam >= 0 && g.teams[myTeam].guesser === pid) {
            var tm3 = g.teams[myTeam], wi2 = a.word | 0, gt = String(a.text || "").trim();
            /* تجميد المراجعة متماثل: الخصم ما يخمّن مجاناً وتلميحك عند الحكم */
            if (anyReview) return no("فيه تلميح عند الحكم والمؤقت واقف — لا تخمين أثناء المراجعة");
            if (!tm3.clue || tm3.clue.status !== "approved" || tm3.clue.word !== wi2) return no("لا تلميح معتمد لهذه الكلمة");
            if (!gt) return no("تخمين فارغ ما ينحسب");
            if (norm(gt) === norm(g.words[wi2])) { shafraSolved(myTeam, wi2); return done(); }
            tm3.clue.wrongs = tm3.clue.wrongs || [];
            if (tm3.clue.wrongs.some(function (x) { return norm(x) === norm(gt); }))
              return no("جرّبت «" + gt + "» خلاص على هذا التلميح — ما تنحسب مرتين");
            tm3.clue.wrongs.push(gt.slice(0, 40));
            tm3.lastGuess = { word: wi2, text: gt.slice(0, 40) };
            tm3.log.push("تخمين خاطئ: " + gt.slice(0, 40));
            if (tm3.clue.wrongs.length >= 3) {
              /* قاموس كامل بلا عقوبة كان ممكناً: الثالث الخاطئ يحرق التلميح */
              tm3.log.push("احترق التلميح بعد ٣ تخمينات خاطئة: " + tm3.clue.text);
              tm3.clue = null;
              say("٣ تخمينات خاطئة من " + S.teams[myTeam].name + " — احترق التلميح، يحتاجون تلميحاً جديداً");
            } else say("تخمين خاطئ من " + S.teams[myTeam].name + " — باقي " +
              (3 - tm3.clue.wrongs.length) + " محاولات على هذا التلميح");
            return done();
          }
          if (isHost && a.t === "acceptGuess" && g.teams[a.team] && g.teams[a.team].lastGuess) {
            if (anyReview) return no("فيه تلميح عند الحكم والمؤقت واقف — احسم المراجعة أولاً");
            var tm4 = g.teams[a.team], w4 = tm4.lastGuess.word;
            if (tm4.solved[w4]) return no("الكلمة مكملة خلاص");
            say("الحكم احتسب تخمين " + S.teams[a.team].name + " صحاً");
            shafraSolved(a.team, w4);
            return done();
          }
          break;
        }
        case "oskari": case "silent":
          if (a.t === "guess" && g.step === "mime" && pid === g.guesser && !g.violation) {
            if (g.pending) return no("تخمينك عند الحكم خلاص — ما يتبدّل وهو ينتظر قراره");
            var mimeTxt = String(a.text || "").trim().slice(0, 80);
            if (!mimeTxt) return no("تخمين فارغ ما يوقف المؤقت — اكتب شيئاً أو قله بصوت");
            g.pending = { team: g.turnTeam, pid: pid, text: mimeTxt };
            freezeTimer(); say("وصل تخمين المخمّن — المؤقت واقف والحكم يقرر ⏸️");
            return done();
          }
          if (a.t === "violation" && myTeam >= 0 && myTeam !== g.turnTeam && !g.violation && g.challenges[myTeam] > 0) {
            g.violation = { by: myTeam, pid: pid }; freezeTimer();
            say("🚨 " + player(pid).name + " رصد مخالفة! المؤقت واقف والحكم يقرر.");
            return done();
          }
          if (isHost && a.t === "ruleViolation" && g.violation) {
            if (a.upheld) { say("المخالفة ثابتة! البطاقة تُلغى."); mimeNextCard(); }
            else { g.challenges[g.violation.by]--; say("لا مخالفة! باقي اعتراضات الخصم: " + g.challenges[g.violation.by]); }
            g.violation = null; thawTimer(); return done();
          }
          if ((isHost || pid === g.actor) && a.t === "skipCard" && g.step === "mime" && !g.violation) {
            if (S.phase === "sudden") return no("بطاقة الحسم ما تتخطى — مثّلوها أو تنتهي محاولتكم بالوقت");
            /* تخطٍّ فوق تخمين معلّق كان يمسح التخمين ويترك المؤقت مجمّداً بلا
               قرار ولا موعد — دور بلا نهاية. الحكم يقرر أولاً. */
            if (g.pending) return no("فيه تخمين عند الحكم — يقرر فيه قبل أي تخطٍّ");
            if ((g.skips || 0) >= (g.skipMax || 3)) return no("خلص حد التخطي (" + (g.skipMax || 3) + " بطاقات بالدور) — مثّلوا هذي");
            var skipNow = nowFn();
            if (g.lastSkipAt != null && skipNow - g.lastSkipAt < 700)
              return no("انحسب التخطي مرة وحدة — النقر المزدوج ما يتخطى بطاقتين");
            g.lastSkipAt = skipNow;
            g.skips = (g.skips || 0) + 1;
            say("تخطّوا بطاقة بلا كشفها (باقي تخطي " + ((g.skipMax || 3) - g.skips) + ")"); mimeNextCard(); return done(); // نص البطاقة سرّي: الرسالة تصل كل المشاهدين
          }
          break;
        case "impossible":
          if (a.t === "answer" && g.step === "lock" && myTeam >= 0 && g.answers[myTeam] == null) {
            if (!roleOpen(pid, g.answerers && g.answerers[myTeam]))
              return no("القفل بيد مجيب فريقكم المعلن هذي الجولة — تشاوروا بصوت وهو يقفلها");
            var impTxt = String(a.text || "").trim().slice(0, 80);
            if (!impTxt) return no("إجابة فارغة ما تنقفل — اكتبوا شيئاً أو انتظروا انتهاء الوقت");
            g.answers[myTeam] = impTxt;
            say(S.teams[myTeam].name + " قفل إجابته 🔒");
            if (g.answers[0] != null && g.answers[1] != null) impossibleCount();
            return done();
          }
          if (isHost && a.t === "judgeTeam" && g.step === "reveal" &&
              (a.team === 0 || a.team === 1) && g.judged[a.team] == null) {
            if (a.accept && !(g.answers[a.team] && String(g.answers[a.team]).trim()))
              return no("فريق بلا إجابة ما ينحسب صح — احكموا عليه غلط أو اتركوه");
            /* بعد حكم فريق تختفي أزراره وتصعد كتلة الخصم لمكان النقر؛
               نقرة ثانية من نقر مزدوج خلال ٧٠٠ms كانت تحكّم الخصم بالغلط */
            var jtNow = nowFn();
            if (lastJudgeTeamAt != null && jtNow - lastJudgeTeamAt < 700)
              return no("انحسب الحكم مرة وحدة — انتظر لحظة ثم حكّم الفريق الثاني");
            lastJudgeTeamAt = jtNow;
            g.judged[a.team] = !!a.accept; if (a.accept) g.sub[a.team]++;
            if (g.judged[0] != null && g.judged[1] != null) {
              roundEnd(function () {
                if (g.round + 1 >= R(3)) finishBySub(); else { g.round++; startImpossibleRound(); }
              });
            }
            return done();
          }
          break;
        case "telepathy":
          if (a.t === "write" && g.step === "write" && myTeam >= 0 && g.pairs[myTeam].indexOf(pid) >= 0 && g.inputs[pid] == null) {
            var teleTxt = String(a.text || "").trim().slice(0, 30);
            if (!teleTxt || !norm(teleTxt)) return no("كلمة فارغة ما تنقفل — اكتب كلمة وحدة");
            if (/\s/.test(teleTxt)) return no("كلمة واحدة بس — العبارة تغيّر طبيعة التطابق");
            g.inputs[pid] = teleTxt;
            var all = g.pairs[0].concat(g.pairs[1]).every(function (x) { return g.inputs[x] != null; });
            if (all) teleReveal();
            return done();
          }
          if (isHost && a.t === "toggleMatch" && g.step === "reveal" && (a.team === 0 || a.team === 1)) {
            var tp = g.pairs[a.team];
            if (!tp || tp[0] === tp[1] || !g.inputs[tp[0]] || !g.inputs[tp[1]])
              return no("فريق ناقص إدخال ما ينحسب تطابقاً");
            if (refereeToggleDup("toggleMatch:" + S.gi + ":" + g.round + ":" + a.team))
              return no("انحسب الاحتساب مرة وحدة — النقر المزدوج ما يلغي القريب");
            g.matched[a.team] = !g.matched[a.team]; return done();
          }
          if (isHost && a.t === "confirmTele" && g.step === "reveal") { teleScore(); return done(); }
          break;
        case "distribute": {
          if (g.step !== "input" || myTeam < 0) break;
          var arr = Array.isArray(a.values) ? a.values.slice() : [];
          if (arr.length !== 3 || !arr.every(function (x) { return Number.isInteger(x); }) ||
              arr.reduce(function (s, x) { return s + x; }, 0) !== 10) return no("المجموع لازم ١٠ بأعداد صحيحة");
          /* القفل قفل: الواجهة تعرض «انقفل إدخالك»، والمحرك كان يقبل تبديله
             لين يقفل آخر واحد — آخر متحرك يقرأ حالة أقفال الكل ويبدّل */
          if (a.t === "distribute" && g.roles[myTeam].distributor === pid) {
            if (g.dist[myTeam]) return no("توزيعك مقفل خلاص — ما يتبدّل");
            if (arr.some(function (x) { return x < 1 || x > 6; })) return no("كل صندوق من ١ إلى ٦");
            g.dist[myTeam] = arr;
          } else if (a.t === "predict" && g.roles[myTeam].predictor === pid) {
            if (g.pred[myTeam]) return no("توقّعك مقفل خلاص — ما يتبدّل");
            if (arr.some(function (x) { return x < 0 || x > 10; })) return no("التوقع من ٠ إلى ١٠");
            g.pred[myTeam] = arr;
          } else break;
          if (g.dist[0] && g.dist[1] && g.pred[0] && g.pred[1]) distReveal();
          return done();
        }
        case "trust":
          /* كل لاعب يصوّت (advice اسم قديم لنفس الصوت)، ويقدر يغيّر صوته
             لين يصوّت الكل: نقرة خاطئة ما عادت نهائية، ولا معلومة عن صوت
             الخصم تتسرب قبل الكشف فلا ميزة لآخر مبدّل */
          if ((a.t === "choose" || a.t === "advice") && g.step === "lock" && myTeam >= 0) {
            if (a.choice !== "help" && a.choice !== "sabotage") return no("الصوت «عون» أو «تخريب» بس");
            if (!g.votes) g.votes = {};
            g.votes[pid] = a.choice;
            var voted = S.teams[myTeam].players.filter(function (p) { return g.votes[p.pid]; }).length;
            say(S.teams[myTeam].name + ": صوّت " + voted + " من " + S.teams[myTeam].players.length + " 🔒");
            var all = S.teams.every(function (tm) { return tm.players.every(function (p) { return g.votes[p.pid]; }); });
            if (all) trustCount();
            return done();
          }
          if (isHost && a.t === "endDiscuss" && g.step === "discuss") {
            g.step = "lock"; setTimer(trustLockSecs(), "صوّتوا سرًّا"); say("انتهى النقاش — صوّتوا سرًّا: عون ولا فرعون؟"); return done();
          }
          break;
        case "izhalni":
          if (g.step !== "input" || myTeam < 0) break;
          if (!Number.isInteger(a.value) || a.value < 0 || a.value >= g.item.o.length) return no("خيار غير صالح");
          var vi = a.value;
          if (a.t === "self" && g.roles[myTeam].subject === pid && g.self[myTeam] == null) g.self[myTeam] = vi;
          else if (a.t === "predict" && g.roles[myTeam].predictor === pid && g.pred[myTeam] == null) g.pred[myTeam] = vi;
          else break;
          if (g.self[0] != null && g.self[1] != null && g.pred[0] != null && g.pred[1] != null) izhReveal();
          return done();
      }
      return no("فعل غير متاح الآن");
    }

    function tick() {
      var now = nowFn();
      S.teams.forEach(function (tm) { tm.players.forEach(function (p) { p.online = now - (p.lastSeen || 0) < 15000; }); });
      var gg = S.g; // اكشف: تلميح جديد كل ٤ ثوانٍ لين يوصل عدد المزايدة
      if (gg && gg.id === "reveal" && (gg.step === "answer" || gg.step === "answer2") && !gg.pending && !S.paused &&
          gg.cluesShown < (gg.clueTotal || 0) && now >= (gg.clueAt || 0) + 4000 * scale) {
        gg.cluesShown++; gg.clueAt = now; return true;
      }
      if (S.paused || !S.deadline) return false;
      if (now >= S.deadline) { S.deadline = null; expire(); return true; }
      return false;
    }

    /* ---------- العرض المحجوب الأسرار ---------- */
    function viewFor(viewer) { // viewer: {role:'host'} | {role:'player',pid}
      var v = clone(S); delete v._left;
      var isHost = viewer && viewer.role === "host";
      var pid = viewer && viewer.pid, myTeam = pid ? teamOf(pid) : -1;
      v.you = { role: isHost ? "host" : "player", pid: pid || null, team: myTeam };
      v.gameMeta = PLAYLIST[Math.min(S.gi, PLAYLIST.length - 1)]; // gi بعد النهاية: آخر لعبة هي سياق الحسم، وnull كان يكسر الرسم
      v.road = PLAYLIST.map(function (gm, i) { return { icon: gm.icon, name: gm.name, result: S.results[i] }; });
      v.leftMs = S.deadline ? Math.max(0, S.deadline - nowFn()) : (S._left != null && S.timerTotal ? S._left : null);
      v.adjustLog = isHost ? (S.adjustLog || []).slice(-8) : []; // سجل الحكم للمضيف بس
      v.adjustCount = (S.adjustLog || []).filter(function (x) { return !x.undone; }).length;
      var g = v.g; if (!g) return v;
      if (isHost) {
        /* الحكم يحتاج أسرار بعض الألعاب للتحكيم (اسم/بطاقة/جواب)، لكن عون
           ما يحتاج شيئًا قبل الكشف: عرض المضيف كان يحمل الأصوات والمشاهد
           القادمة خامًا، وأي مشاركة شاشة تسرّبها. تُحجب كعرض اللاعب. */
        if (g.id === "trust") {
          delete g.scenes; delete g.advice;
          var revH = g.step === "roundEnd" || g.step === "reveal";
          if (!revH) {
            g.choices = (g.choices || [null, null]).map(function (c) { return c ? "locked" : null; });
            if (g.votes) Object.keys(g.votes).forEach(function (k) { g.votes[k] = "locked"; });
          }
        }
        return v;
      }
      if (g.id !== "warret") delete g.items; // عناصر التسمية في ورّط خويك علنية، وحذفها كان يكسر رسم اللاعب عند نهاية الجولة
      delete g.lists; delete g.prompts; delete g.themes; delete g.scenes;
      var revealed = g.step === "roundEnd" || g.step === "reveal";
      delete g._next;
      switch (g.id) {
        case "who": g.current = null; g.queue = null; break;
        case "reveal":
          if (!revealed) {
            var entitled = g.step === "race" || myTeam === g.winTeam;
            g.item = { a: null, c: entitled ? g.item.c.slice(0, g.cluesShown) : [] };
          }
          if (g.step === "bid") g.bids = g.bids.map(function (b, t) { return t === myTeam ? b : (b != null ? "locked" : null); });
          break;
        case "warret": if (g.list) g.list = { q: g.list.q, cap: g.list.cap || 15 }; break; // السقف علني: حجبه كان يعرض أزراراً فوقه يرفضها المحرك
        case "shafra":
          g.teams.forEach(function (tm, t) {
            var entitled = t === myTeam && (pid === tm.giver || pid === tm.guesser);
            /* الاحتياطي بلا دور حالي لا يرى التلميح المعتمد ولا السجل فيهمس
               للمخمّن؛ دوره يجي بتدوير الأدوار مع الكلمات والجولات */
            if (!entitled) {
              tm.clue = tm.clue ? { status: tm.clue.status } : null;
              tm.lastGuess = null; tm.log = [];
            } else if (pid !== tm.giver && tm.clue && tm.clue.status === "review")
              tm.clue = { status: "review" };
          });
          if (!(myTeam >= 0 && g.teams[myTeam].giver === pid)) {
            g.words = g.words.map(function (w, i) {
              var solvedMine = myTeam >= 0 && g.teams[myTeam].solved[i];
              return solvedMine ? w : w.replace(/./g, "ـ");
            });
          }
          break;
        case "oskari": case "silent":
          g.card = pid === g.actor ? g.cards[g.cardIdx] : null; g.cards = null;
          break;
        case "impossible":
          if (!revealed) {
            g.riddle = { q: g.riddle.q, a: null, why: null };
            g.answers = g.answers.map(function (ans, t) { return t === myTeam ? ans : (ans != null ? "locked" : null); });
          }
          break;
        case "telepathy":
          if (!revealed) Object.keys(g.inputs).forEach(function (k) { if (k !== pid) g.inputs[k] = "locked"; });
          break;
        case "distribute":
          if (g.step === "input" || g.step === "countReveal") {
            g.dist = g.dist.map(function (d, t) { return (t === myTeam && g.roles[t].distributor === pid) ? d : (d ? "locked" : null); });
            g.pred = g.pred.map(function (d, t) { return (t === myTeam && g.roles[t].predictor === pid) ? d : (d ? "locked" : null); });
          }
          break;
        case "trust":
          if (!revealed) {
            g.choices = g.choices.map(function (c) { return c ? "locked" : null; });
            if (g.votes) Object.keys(g.votes).forEach(function (k) { if (k !== pid) g.votes[k] = "locked"; }); // صوتك بس يبان لك
          }
          delete g.advice;
          break;
        case "izhalni":
          if (!revealed) {
            g.self = g.self.map(function (s, t) { return (t === myTeam && g.roles[t].subject === pid) ? s : (s != null ? "locked" : null); });
            g.pred = g.pred.map(function (s, t) { return (t === myTeam && g.roles[t].predictor === pid) ? s : (s != null ? "locked" : null); });
          }
          break;
      }
      if (g.pending && g.pending.team !== myTeam) g.pending = { team: g.pending.team, text: null };
      return v;
    }

    /* لقطة استئناف بعد تحديث الصفحة (جهاز واحد/مضيف): الحالة كاملة بلا
       دوال، والمؤقت يُحفظ متبقيًا لا موعدًا، و_next يُعاد بناؤه من اللعبة */
    function snapshot() {
      var st = clone(S); if (st.g) delete st.g._next; delete st._left;
      return { v: 1, state: st, used: clone(used), adjustSeen: clone(adjustSeen), adjustSeq: adjustSeq,
        refereeToggleAt: clone(refereeToggleAt), lastJudgeTeamAt: lastJudgeTeamAt, rngState: rngState,
        lastRiddleKind: lastRiddleKind, riddleUseSeq: riddleUseSeq,
        leftMs: S.deadline ? Math.max(0, S.deadline - nowFn()) : (S._left != null ? S._left : null) };
    }
    function restore(snap) {
      if (!snap || snap.v !== 1 || !snap.state) return false;
      Object.keys(S).forEach(function (k) { delete S[k]; });
      Object.assign(S, clone(snap.state));
      used = snap.used || {}; adjustSeen = snap.adjustSeen || {}; adjustSeq = snap.adjustSeq || 0;
      refereeToggleAt = snap.refereeToggleAt || {}; lastJudgeTeamAt = snap.lastJudgeTeamAt != null ? snap.lastJudgeTeamAt : null;
      lastRiddleKind = snap.lastRiddleKind || null; // لقطة قديمة بلا الحقل: لا بذرة، والقاعدة داخل اللعبة قائمة
      riddleUseSeq = snap.riddleUseSeq || Object.keys(used).reduce(function (m, k) {
        return k.indexOf("riddles") === 0 ? Math.max(m, used[k] || 0) : m; }, 0);
      rngState = (snap.rngState || rngState) >>> 0;
      S._left = snap.leftMs != null ? snap.leftMs : null; S.deadline = null;
      if (!S.paused && !timerHeld() && S.timerTotal && S._left != null) S.deadline = nowFn() + S._left;
      var g = S.g;
      if (g && g.id === "shafra" && !g.roundWins) { // لقطة قبل جولات اللوحات
        g.totalRounds = R(1); g.roundWins = [0, 0];
        (g.teams || []).forEach(function (tm) { if (tm.passes == null) tm.passes = 0; });
      }
      if (g && g.id === "trust" && !g.votes) { // لقطة قبل تصويت الكل: قرار القائد المقفل يصير صوته
        g.votes = {};
        (g.captains || []).forEach(function (c, t) { if (c && g.choices && g.choices[t]) g.votes[c] = g.choices[t]; });
        if (g.step !== "roundEnd" && g.step !== "reveal") g.choices = [null, null];
      }
      if (g && g.step === "roundEnd") {
        var adv = function (max, starter) { return function () {
          if (g.round + 1 >= max) finishBySub(); else { g.round++; starter(); } }; };
        g._next = g.id === "reveal" ? function () { afterRound(R(3), startRevealRound); }
          : g.id === "warret" ? function () { afterRound(R(3), startWarretRound); }
          : g.id === "impossible" ? adv(R(3), startImpossibleRound)
          : g.id === "telepathy" ? adv(R(4), startTeleRound)
          : g.id === "distribute" ? adv(R(3), startDistRound)
          : g.id === "trust" ? adv(g.totalRounds || 5, startTrustRound)
          : g.id === "shafra" ? function () { g.round++; startShafraRound(); }
          : g.id === "izhalni" ? adv(R(4), startIzhRound) : null;
      }
      return true;
    }
    if (opts.restore) restore(opts.restore);
    return { state: S, act: act, tick: tick, viewFor: viewFor, games: GAMES, snapshot: snapshot, restore: restore };
  }

  root.MakrakMatch = { create: create, GAMES: GAMES, norm: norm, dedupeWords: dedupeWords };
})(typeof window !== "undefined" ? window : globalThis);
