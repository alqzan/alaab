/* «المافيا» — منطق اللعبة لوحده: بدون واجهة ولا اتصال ولا مؤقتات (الوقت ينعطى من برا)، فينختبر بـnode.
 * الحالة كائن عادي ينحفظ كـJSON. الجهاز المضيف (التلفزيون أو جوال المضيف) هو الوحيد اللي يشيلها كاملة،
 * وكل جوال ياخذ view(S, id) بس: نسخة مفلترة ما فيها دور أحد غيره (إلا شركاء المافيا، واللي انكشف للجميع). */
(function (root) {
  "use strict";
  var MIN = 5, MAX = 16;
  var ROLES = {
    mafia: { name: "المافيا", team: "mafia", icon: "🎩", desc: "كل ليلة تختار ضحية. لا تخلّيهم يشكّون فيك." },
    forger: { name: "المزوّر", team: "mafia", icon: "🎭", desc: "من المافيا، ويطلع للشايب إنك مو مافيا." },
    doctor: { name: "الدكتور", team: "town", icon: "🩺", desc: "كل ليلة تحمي واحد. تقدر تحمي نفسك، بس مو نفس الشخص ليلتين ورا بعض." },
    sheikh: { name: "الشايب", team: "town", icon: "👴", desc: "كل ليلة تسأل عن واحد وتعرف: مافيا أو لا." },
    citizen: { name: "المواطن", team: "town", icon: "🏠", desc: "سلاحك الكلام والتصويت. اكشفوا المافيا." },
    sniper: { name: "القنّاص", team: "town", icon: "🎯", desc: "طلقة وحدة طول اللعبة. لو أصابت مواطن تطلع معه." },
    mayor: { name: "العمدة", team: "town", icon: "📜", desc: "تقدر تكشف نفسك وقت النقاش، وبعدها صوتك بصوتين." },
    jester: { name: "المهبول", team: "jester", icon: "🤪", desc: "تفوز لحالك إذا طلّعوك بأغلبية أصوات الأحياء." }
  };
  var EXTRAS = { sniper: 8, forger: 9, mayor: 8, jester: 8 };
  var DEF = { killers: 0, night: 30, talk: 180, vote: 30, quiet: true, reveal: true, extras: [] };
  var T = { reveal: 20, nightMin: 15, dawn: 9, runoff: 20, word: 15, role: 8, none: 9 };
  var CHOICES = { night: [20, 30, 45, 60], talk: [60, 120, 180, 300], vote: [20, 30, 45, 60] };

  /* بنك محتوى عام: بطاقة نقاش واحدة ببداية النقاش (نفسها للكل، ما تطلب كشف دور ولا تعطي معلومة سرية)،
     وسطر فجر لا يلمّح لسبب الموت ولا دور القاتل. ما تتكرر البطاقة/السطر بنفس الجولة. */
  var TALK_CARDS = [
    ["قراءة التصويت","من غيّر رأيه بعد أول اتهام؟ ولماذا؟"],["قراءة التصويت","من صوّت بسرعة قبل سماع الدفاع؟"],
    ["قراءة التصويت","من يتبع الأغلبية دائماً ولا يقود اتهاماً؟"],["قراءة التصويت","لو أعدنا تصويت الأمس الآن، من يخرج؟"],
    ["قراءة التصويت","من استفاد أكثر من خروج آخر لاعب؟"],["قراءة التصويت","من كان صوته حاسماً في التعادل؟"],
    ["قراءة التصويت","من يهدد بالتصويت ولا ينفذ؟"],["قراءة التصويت","من دافع عن شخص ثم صوّت ضده؟"],
    ["قراءة التصويت","من لم يصوّت عليه أحد حتى الآن؟"],["قراءة التصويت","ما الصوت الذي لا تستطيع تفسيره؟"],
    ["قراءة التصويت","من يطلب «ما نصوّت» كلما اقترب الخطر منه؟"],["قراءة التصويت","لو كان عندك صوتان اليوم، أين يذهبان؟"],
    ["قراءة السلوك","من صار أهدأ بعد الليلة الماضية؟"],["قراءة السلوك","من يضحك كلما ضاق عليه النقاش؟"],
    ["قراءة السلوك","من يكرر عبارة غيره بدل رأيه؟"],["قراءة السلوك","من يسأل كثيراً ولا يجيب؟"],
    ["قراءة السلوك","من يراقب وجوه الناس أكثر مما يسمع كلامهم؟"],["قراءة السلوك","من تغيرت ثقته فجأة؟"],
    ["قراءة السلوك","من يحاول إنهاء النقاش بسرعة؟"],["قراءة السلوك","من يطيل النقاش عندما يكون متهماً فقط؟"],
    ["قراءة السلوك","من يعتذر قبل أن يتهمه أحد؟"],["قراءة السلوك","من يبدو مرتاحاً أكثر من اللازم؟"],
    ["قراءة السلوك","من يدافع عن الجميع حتى لا يخطئ؟"],["قراءة السلوك","من يختار أضعف صوت في المجلس هدفاً؟"],
    ["فرضيات","لو كان الخارج بالأمس بريئاً، من قادنا إليه؟"],["فرضيات","لو بقي مافيا واحد، من الأقدر على التخفي؟"],
    ["فرضيات","لو كان الشايب بيننا صامتاً، لماذا يصمت؟"],["فرضيات","لو حمى الدكتور نفسه، ماذا يعني ذلك؟"],
    ["فرضيات","من المستفيد من بقاء لاعب مثير للشك؟"],["فرضيات","لو كانت المافيا اثنين، من الثنائي الأقرب؟"],
    ["فرضيات","من لا يمكن أن يكون مع من في فريق واحد؟"],["فرضيات","ما المعلومة التي لو ظهرت تغير كل شيء؟"],
    ["فرضيات","لو أخطأنا اليوم، ما خطتنا غداً؟"],["فرضيات","من تثق به اليوم ولا تثق به غداً؟"],
    ["فرضيات","أي اتهام يبدو مصمماً أكثر من اللازم؟"],["فرضيات","ما أضعف دليل يبني عليه المجلس؟"],
    ["ضغط لطيف","اختر شخصاً وقل له: أقنعني في جملة واحدة."],["ضغط لطيف","كل واحد يسمي مشتبهه الأول دون شرح، ثم نناقش."],
    ["ضغط لطيف","من يجرؤ أن يعد المجلس بصوته من الآن؟"],["ضغط لطيف","لو كنت مافيا، من أول من ستضحي به؟"],
    ["ضغط لطيف","لو كنت بريئاً، لماذا تبدو مريباً؟"],["ضغط لطيف","من تريد سماع دفاعه قبل أي اتهام جديد؟"],
    ["ضغط لطيف","أعطِ كل متهم فرصة سؤال واحد لخصمه."],["ضغط لطيف","من يغير اتهامه إذا ظهر دليل واحد؟"],
    ["ضغط لطيف","ما السؤال الذي يخافه المتهم؟"],["ضغط لطيف","من يستحق فرصة أخيرة اليوم؟"],
    ["ضغط لطيف","لو أخطأ اتهامك، هل تعتذر أم تصر؟"],["ضغط لطيف","من يلعب للمجلس ومن يلعب لنفسه؟"],
    ["نهاية اللعبة","بقي القليل؛ من أخطر صوت هادئ؟"],["نهاية اللعبة","لا مجال لخطأين: ما الدليل الأقوى؟"],
    ["نهاية اللعبة","من نجا أكثر مما يستحق؟"],["نهاية اللعبة","لو انتهت اللعبة الليلة، من يندم على صوته؟"],
    ["ضحية الليل","من كان آخر من تحدث مع ضحية الليلة؟"],["ضحية الليل","لماذا اختيرت ضحية الليلة دون غيرها؟ ما الذي كانت تعرفه أو تهدد به؟"],["ضحية الليل","من ارتاح أكثر بعد غياب ضحية الليلة؟"],["ليلة هادئة","ليلة بلا ضحية: حماية ناجحة أم تمويه؟"],["ليلة هادئة","ليلة بلا ضحية: هل أخطأت المافيا أم نجح الدكتور؟ من يتصرف كأنه يعرف؟"],["ليلة هادئة","ما أول اتهام بعد ليلة هادئة، ومن صاحبه؟"],
    ["المهبول","من يطلب التصويت عليه بصوت عالٍ؟ احذروا الفخ."],["المهبول","من يتصرف بغرابة اليوم: مهبول يجرّكم، أم مافيا يختبئ خلفه؟"],["المزوّر","نتيجة الشايب قد تكون مزوّرة؛ ما دليلك الثاني؟"],["المزوّر","من نجا بنتيجة «مو مافيا» واحدة ولا دليل غيرها؟"],["العمدة","صوت العمدة المضاعف: متى يستحق أن يُكشف؟"],["العمدة","لو انكشف العمدة اليوم، أين يذهب صوتاه؟"],["كلمة أخيرة","لو خرجت اليوم، ما كلمتك الأخيرة للمجلس؟"],
    ["الغياب","من غاب عن نقاش الأمس ثم حضر للتصويت؟"],["تغيّر السبب","من غيّر سبب اتهامه ثلاث مرات؟"]
  ];
  var DAWN_LINES = {
    none: ["عدّت الليلة على خير، وبقي الشك صاحياً.","صباح هادئ… أهدأ مما ينبغي.","لم يطح أحد الليلة.","نامت الديرة وصحت كاملة، والأسئلة ناقصة.","لا غائب اليوم، والاتهامات حاضرة.","نجت الديرة ليلة أخرى.","الهدوء نفسه صار مريباً.","كل الكراسي ممتلئة، وكل العيون مفتوحة.","ليلة بلا ضحية، ونهار بلا رحمة.","ما نقص العدد، نقصت الثقة.","صباح الخير للجميع… مؤقتاً.","لم يمت أحد، لكن براءة أحدكم ماتت."],
    one: ["صحت الديرة على كرسي فاضٍ: {name}.","غاب {name} عن صباح اليوم.","الليلة أخذت {name} وتركت لنا الشك.","ناقصنا {name}، وزايد علينا السؤال.","انتهت حكاية {name} قبل الفجر.","{name} لم يعد بيننا.","صباح ثقيل على الديرة بعد رحيل {name}.","طاح {name}، وبقي الفاعل بيننا.","{name} غاب عن الفجر، وكل الأسماء صارت متهمة.","ودّعنا {name} دون أن نعرف الحقيقة كاملة.","الليلة اختارت {name}.","كرسي {name} فاضٍ، والمجلس ممتلئ بالشك."],
    two: ["صحينا ناقصين اثنين: {names}.","ليلة واحدة أخذت {names}.","كرسيان فاضيان: {names}، وسؤال واحد كبير.","غاب {names} قبل طلوع الشمس.","الديرة فقدت {names} في ليلة واحدة.","{names} خارج المجلس، والخطر داخله.","صباح قاسٍ: لا {names} اليوم.","نقص العدد {names}، وزاد الشك أضعافاً.","الليلة لم تكن رحيمة بـ{names}.","انتهت جولة {names}، وبدأت محاكمة الباقين.","غياب {names} في فجر واحد لا يمر بهدوء.","{names} رحلا، وتركوا لنا أصعب نقاش."]
  };
  /* إعدادات مسبقة متوازنة: min/max عدد اللاعبين اللي تناسبهم؛ ما فيه إعداد «قاتلين كثير» جاهز */
  var PRESETS = [
    { id: "first", name: "أول مرة", min: 5, max: 8, desc: "واضحة وسريعة، بلا أدوار زيادة", set: { killers: 0, night: 30, talk: 180, vote: 30, quiet: true, reveal: true, extras: [] } },
    { id: "balanced", name: "المجلس المتوازن", min: 9, max: 12, desc: "العمدة يساعد البلدة، و٩–١٠ أصعب عليها", set: { killers: 0, night: 30, talk: 180, vote: 30, quiet: true, reveal: true, extras: ["mayor"] } },
    { id: "forger", name: "خداع الشايب", min: 9, max: 14, desc: "المزوّر بس: نتيجة الشايب مو يقين كامل", set: { killers: 0, night: 30, talk: 180, vote: 30, quiet: true, reveal: true, extras: ["forger"] } },
    { id: "sniper", name: "طلقة واحدة", min: 10, max: 14, desc: "القنّاص بس: قرار واحد يقلب الليلة", set: { killers: 0, night: 30, talk: 180, vote: 30, quiet: true, reveal: true, extras: ["sniper"] } },
    { id: "jester", name: "فوضى المهبول", min: 12, max: 16, desc: "لا تصدقوا كل من يطلب التصويت عليه: يفوز بالأغلبية بس", set: { killers: 0, night: 30, talk: 180, vote: 30, quiet: true, reveal: true, extras: ["jester"] } },
    { id: "big", name: "ليلة كبيرة", min: 13, max: 16, desc: "نقاش أطول وضجيج أقل، إضافة وحدة", set: { killers: 0, night: 45, talk: 300, vote: 45, quiet: true, reveal: true, extras: ["mayor"] } },
    { id: "pro", name: "محترفون", min: 12, max: 16, desc: "ما ينكشف دور اللي يطلع، ومعكم المزوّر والعمدة", set: { killers: 0, night: 30, talk: 180, vote: 30, quiet: true, reveal: false, extras: ["forger", "mayor"] } }
  ];

  /* عشوائي آمن بدون انحياز؛ الاختبارات تقدر تستبدله بـE.rand */
  var api = { MIN: MIN, MAX: MAX, ROLES: ROLES, EXTRAS: EXTRAS, DEF: DEF, T: T, CHOICES: CHOICES, TALK_CARDS: TALK_CARDS, DAWN_LINES: DAWN_LINES, PRESETS: PRESETS };
  api.rand = function (n) {
    var c = root.crypto || (typeof require === "function" ? require("crypto").webcrypto : null), a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
    do { c.getRandomValues(a); } while (a[0] >= lim);
    return a[0] % n;
  };
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = api.rand(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function create(now) {
    return { v: 1, phase: "LOBBY", stage: "", pn: 0, night: 0, at: now || 0, ends: 0, total: 0, nid: 1, host: null, set: JSON.parse(JSON.stringify(DEF)),
      players: [], wait: [], picks: {}, votes: {}, ghostDay: {}, cands: null, notes: {}, dawn: null, card: null, usedCards: [], usedDawn: [], lastVote: null, lastProtect: null, win: null, nights: [], ballots: [], game: 0 };
  }
  function by(S, id) { for (var i = 0; i < S.players.length; i++) if (S.players[i].id === id) return S.players[i]; return null; }
  function anyBy(S, id) { var p = by(S, id); if (p) return p; for (var i = 0; i < S.wait.length; i++) if (S.wait[i].id === id) return S.wait[i]; return null; }
  function alive(S) { return S.players.filter(function (p) { return p.alive; }); }
  function team(p) { return ROLES[p.role] ? ROLES[p.role].team : ""; }
  function isMaf(p) { return team(p) === "mafia"; }
  function normName(s) { return String(s || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim().toLowerCase(); }

  /* ---------------- الإعدادات والتوزيع ---------------- */
  /* محاكاة 6.3 الموسعة (docs/v208/16-63-mafia-sim.js، ٢٠٠٠/خلية، ٣ درجات مهارة):
     هبوط حاد ٨←٩ بكل النماذج (بلدة base ‏٦٥٪←٣٤٪)، ١٢ قريب للتوازن base،
     ١٣–١٦ تميل للبلدة base/strong وللمافيا weak، و١٦ بثلاثة قاتلين مافيا ٦٤٪ base.
     التوزيع الافتراضي ما يتغير بلا ٢٠ مباراة بشرية؛ الشارة بس تصف الميل بصدق. */
  function autoKillers(n) { return n >= 9 ? 2 : 1; }
  function maxKillers(n) { return Math.max(1, Math.floor(n / 3)); }
  function killers(S, n) { return Math.max(1, Math.min(maxKillers(n), S.set.killers || autoKillers(n))); }
  function extraWhy(S, id, n) { // "" = يمشي
    if (n < EXTRAS[id]) return "من " + EXTRAS[id] + " لاعبين";
    if (id === "forger" && killers(S, n) < 2) return "يحتاج قاتلين";
    return "";
  }
  function extras(S, n) { return S.set.extras.filter(function (id) { return !extraWhy(S, id, n); }); }
  function deck(S, n) {
    var k = killers(S, n), ex = extras(S, n), d = [], i;
    for (i = 0; i < k; i++) d.push("mafia");
    if (ex.indexOf("forger") >= 0) d[0] = "forger";
    d.push("doctor", "sheikh");
    ex.forEach(function (x) { if (x !== "forger") d.push(x); });
    while (d.length < n) d.push("citizen");
    return d;
  }
  function setOption(S, key, v) {
    if (S.phase !== "LOBBY") return false;
    var st = S.set;
    if (key === "killers") { v = Math.floor(+v); if (!(v >= 0 && v <= maxKillers(Math.max(MIN, S.players.length)))) return false; st.killers = v; return true; }
    if (CHOICES[key]) { if (CHOICES[key].indexOf(+v) < 0) return false; st[key] = +v; return true; }
    if (key === "quiet" || key === "reveal") { st[key] = !!v; return true; }
    if (key === "extra" && EXTRAS.hasOwnProperty(v)) {
      var i = st.extras.indexOf(v);
      if (i >= 0) { st.extras.splice(i, 1); return true; }
      st.extras = extras(S, S.players.length); // اللي ما عاد يناسب العدد ما ياخذ مكان
      if (st.extras.length >= 2 || extraWhy(S, v, S.players.length)) return false;
      st.extras.push(v); return true;
    }
    return false;
  }

  /* العدد نقص: القاتلون المخزّنون ينقصّون للحد الحالي، ما يرجعون فجأة لو كبر العدد */
  function clampSet(S) { var n = S.players.length; if (n >= MIN && S.set.killers > maxKillers(n)) S.set.killers = maxKillers(n); }
  function applyPreset(S, id) {
    if (S.phase !== "LOBBY") return false;
    var pr = null; PRESETS.forEach(function (x) { if (x.id === id) pr = x; }); if (!pr) return false;
    var n = S.players.length; if (n >= MIN && (n < pr.min || n > pr.max)) return false; // قبل ما يكتمل العدد: ينحفظ وينتظر
    S.set = JSON.parse(JSON.stringify(pr.set)); clampSet(S); return true;
  }
  /* شارة توازن حية: ميل محاكاة 6.3 بثلاث درجات مهارة، لا وعد توازن بشري.
     ٩–١٢ تميل للمافيا بالنموذج الأساسي (أشدها ٩–١٠)، ٧–٨ للبلدة شوي،
     و٥ و١٣–١٦ حسّاسة لقوة النقاش فلا ادّعاء اتجاه واحد. */
  function balance(S, n) {
    n = Math.max(MIN, n || S.players.length); var k = killers(S, n), auto = autoKillers(n), ex = extras(S, n), notes = [], level = "ok";
    if (k >= auto + 2) { notes.push("يميل بقوة للمافيا"); level = "mafia"; }
    else if (k === auto + 1) { notes.push("يميل للمافيا"); level = "mafia"; }
    else if (k < auto) { notes.push("يميل للبلدة"); level = "town"; }
    else if (n === 7 || n === 8) { notes.push("يميل للبلدة شوي"); level = "town"; }
    else if (n === 9 || n === 10) { notes.push("يميل للمافيا: قاتلان من بدري"); level = "mafia"; }
    else if (n === 11 || n === 12) { notes.push("يميل للمافيا شوي، حسب قوة النقاش"); level = "mafia"; }
    else notes.push("حسّاس لقوة النقاش");
    /* محاكاة مستهدفة N=1000/خلية (base، أعيدت ٢٠٢٦-١٢-٢٥): إطفاء الليلة
       الهادية عند ٥ بلدة ٤٨٫٠٪←٣٢٫٥٪ وعند ١٦ ‏٦٠٫٠٪←٥٧٫٩٪، والمزوّر وحده
       عند ١٢ ‏٤٧٫٢٪←٣٧٫٦٪ وعند ١٦ ‏٥٠٫٥٪، والعمدة+القنّاص عند ١٢ ‏٥٤٫١٪.
       فالاتجاه يُذكر دائماً، لكن مستوى «مافيا» ما يُفرض على ١٥–١٦ لأن
       البلدة ما زالت فوق النصف هناك بالنموذج الأساسي. */
    if (!S.set.quiet) { notes.push("بدون ليلة هادية: أصعب على البلدة"); if (level === "ok" && n <= 14) level = "mafia"; }
    if (ex.indexOf("forger") >= 0) { notes.push("المزوّر يميل للمافيا"); if (level === "ok" && n <= 14) level = "mafia"; }
    if (ex.indexOf("mayor") >= 0 && ex.indexOf("sniper") >= 0) { notes.push("العمدة+القنّاص يميل للبلدة شوي"); if (level === "ok") level = "town"; }
    if (ex.indexOf("jester") >= 0) { notes.push("فوضوي: المهبول يفوز لحاله لو طلّعتوه بأغلبية الأحياء"); if (level === "ok") level = "chaos"; }
    return { level: level, t: notes.length ? notes.join(" · ") : "متوازن تقريباً" };
  }

  /* إعدادات محفوظة من قبل: ناخذ منها اللي يصلح بس */
  function useSet(S, o) {
    if (!o || typeof o !== "object") return;
    ["killers", "night", "talk", "vote", "quiet", "reveal"].forEach(function (k) { if (o[k] != null) setOption(S, k, o[k]); });
    if (Array.isArray(o.extras)) S.set.extras = o.extras.filter(function (x, i, a) { return EXTRAS.hasOwnProperty(x) && a.indexOf(x) === i; }).slice(0, 2);
  }

  /* ---------------- الدخول والاتصال ---------------- */
  function join(S, name, av, now) {
    name = String(name || "").replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim().slice(0, 14);
    if (!name) return { err: "اكتب اسمك" };
    var nn = normName(name), all = S.players.concat(S.wait);
    if (all.some(function (p) { return normName(p.name) === nn; })) return { err: "الاسم مستخدم، جرّب غيره" };
    if (all.length >= MAX) return { err: "الغرفة مليانة (" + MAX + " لاعب)" };
    /* أفاتار من قائمة مسموحة فقط: قيمة حرة من الجوال لا تدخل الحالة ولا DOM */
    var AVATARS = ["🦊", "🐪", "🦅", "🐱", "🐼", "🦁", "🐸", "🐙", "🦄", "🐧", "🐢", "🐝", "🦉", "🐬", "🐯", "🐨", "🐵", "🦒", "🐳", "🦜"];
    if (AVATARS.indexOf(av) < 0) av = AVATARS[S.nid % AVATARS.length];
    var p = { id: "p" + S.nid++, name: name, av: av, on: true, offAt: 0, seen: true, miss: 0, alive: false, role: "", shown: false };
    if (S.phase === "LOBBY") S.players.push(p); else S.wait.push(p);
    if (!S.host) S.host = p.id;
    return { id: p.id, wait: S.phase !== "LOBBY" };
  }
  function setOnline(S, id, on, now) {
    var p = anyBy(S, id); if (!p || p.on === on) return false;
    p.on = on; if (on) { p.seen = true; p.miss = 0; p.offAt = 0; } else p.offAt = now;
    return true;
  }
  function newHost(S) {
    /* المضيف من اللاعبين أولاً: منتظر الجولة الجاية ما يدير لعبة ما يلعبها */
    var c = S.players.filter(function (p) { return p.on; })[0] || S.wait.filter(function (p) { return p.on; })[0] || S.players[0] || S.wait[0];
    if (c) S.host = c.id; else S.host = null;
  }
  function remove(S, id) { // من غرفة الانتظار بس (وقائمة المنتظرين للجولة الجاية)
    var i, n = S.players.length + S.wait.length;
    if (S.phase === "LOBBY") S.players = S.players.filter(function (p) { return p.id !== id; });
    S.wait = S.wait.filter(function (p) { return p.id !== id; });
    if (S.players.length + S.wait.length === n) return false;
    clampSet(S); if (S.host === id) newHost(S);
    return true;
  }

  /* ---------------- المراحل ---------------- */
  function go(S, phase, sec, now, stage) {
    if (S.phase !== "LOBBY" && S.phase !== "GAME_OVER") S.players.forEach(function (p) { if (!p.on && !p.seen) p.miss++; p.seen = p.on; });
    S.phase = phase; S.stage = stage || ""; S.pn++; S.paused = 0; S.holdLeft = null; S.at = now; S.total = sec * 1000; S.ends = sec ? now + sec * 1000 : 0; S.notes = {};
  }
  function start(S, now) {
    if (S.phase !== "LOBBY") return "";
    if (S.players.length < MIN) return "تحتاجون " + MIN + " لاعبين على الأقل";
    deal(S, now); return "ok";
  }
  function deal(S, now) {
    var d = shuffle(deck(S, S.players.length));
    S.set.extras = extras(S, S.players.length);
    S.players.forEach(function (p, i) { p.role = d[i]; p.alive = true; p.shown = false; p.knew = false; p.res = []; p.sus = 0; p.susN = 0; p.gp = 0; p.gpN = 0; p.gd = 0; p.gdN = 0; p.against = 0; p.shots = d[i] === "sniper" ? 1 : 0; p.openMayor = false; p.cause = ""; p.miss = 0; p.seen = p.on; });
    S.night = 0; S.lastProtect = null; S.win = null; S.nights = []; S.ballots = []; S.dawn = null; S.lastVote = null; S.picks = {}; S.votes = {}; S.ghostDay = {}; S.ghostDayScored = null; S.cands = null; S.card = null; S.speaker = null; S.game++; // usedCards/usedDawn تبقى عبر الإعادة بنفس الليلة: بطاقة/سطر فجر ما يتكرران لين ينفد المناسب
    go(S, "ROLE_REVEAL", T.reveal, now);
  }
  function quiet(S) { return S.set.quiet && S.night === 1; }
  function startNight(S, now) { S.night++; S.picks = {}; S.dawn = null; S.lastVote = null; S.cands = null; S.card = null; go(S, "NIGHT", S.set.night, now); }

  /* سؤال كل واحد بالليل — الشاشة نفسها للجميع، وهذا السطر بس يختلف */
  function task(S, p) {
    if (!p.alive) return "ghost";
    if (p.role === "sheikh") return "ask";
    if (quiet(S)) return "suspect";
    if (isMaf(p)) return "kill";
    if (p.role === "doctor") return "protect";
    if (p.role === "sniper" && p.shots > 0) return "shoot";
    return "suspect";
  }
  function pickErr(S, p, target) {
    if (target === "none") return "";
    var t = by(S, target), k = task(S, p);
    if (!t || !t.alive) return "اختر واحد من القائمة";
    if (k === "kill" && isMaf(t)) return t.id === p.id ? "ما تقدر تختار نفسك" : "هذا معك، اختر غيره";
    if (k === "protect") return t.id === S.lastProtect ? "اخترته البارحة، اختر غيره" : "";
    if (k !== "ghost" && t.id === p.id) return "ما تقدر تختار نفسك";
    return "";
  }


  function pickUnused(list, used, key) {
    var free = []; for (var i = 0; i < list.length; i++) if (used.indexOf(key + i) < 0) free.push(i);
    if (!free.length) { for (var j = used.length - 1; j >= 0; j--) if (used[j].indexOf(key) === 0) used.splice(j, 1); free = list.map(function (_, i) { return i; }); }
    var x = free[api.rand(free.length)]; used.push(key + x); return x;
  }
  /* بطاقة النقاش قريبة من سياق الجولة العلني فقط (لا سرّ فيها): بطاقة «ليلة هادئة»
   * لليلة بلا ضحية، و«ضحية الليل» لو طاح أحد، وبطاقات الأدوار الإضافية لو الدور
   * ضمن إعدادات اللعبة المعلنة، وبطاقات تصويت/خروج الأمس بعد أول تصويت فعلي،
   * و«نهاية اللعبة» لما يقلّ الأحياء. قبل كان أي بطاقة تطلع بأي سياق فتبدو بعيدة. */
  function talkCard(S) {
    var dawnKind = S.dawn && S.dawn.kind, voted = (S.ballots || []).length > 0,
      extrasOn = S.set.extras || [], aliveN = alive(S).length;
    var allowed = [];
    TALK_CARDS.forEach(function (c, i) {
      var cat = c[0], ok = true;
      if (cat === "ليلة هادئة") ok = dawnKind === "none";
      else if (cat === "ضحية الليل") ok = dawnKind === "one" || dawnKind === "two";
      else if (cat === "المهبول") ok = extrasOn.indexOf("jester") >= 0;
      else if (cat === "المزوّر") ok = extrasOn.indexOf("forger") >= 0;
      else if (cat === "العمدة") ok = extrasOn.indexOf("mayor") >= 0;
      else if (cat === "نهاية اللعبة") ok = aliveN <= 6;
      else if (cat === "قراءة التصويت" || /الأمس|الخارج|آخر لاعب|خروج/.test(c[1])) ok = voted;
      if (ok) allowed.push(i);
    });
    var free = allowed.filter(function (i) { return S.usedCards.indexOf("c" + i) < 0; });
    if (!free.length) { /* نفدت المناسبة: نعيدها هي فقط، لا نكسر السياق */
      S.usedCards = S.usedCards.filter(function (k) { return allowed.indexOf(+k.slice(1)) < 0; });
      free = allowed;
    }
    var x = free[api.rand(free.length)]; S.usedCards.push("c" + x); S.card = x;
  }
  /* فوز المافيا بالتعادل العددي مو تلقائي: عمدة حيّ (ولو ما انكشف بعد —
     يقدر يكشف بالنقاش الجاي) صوته بصوتين فيقلب التعادل، وقنّاص بطلقة
     باقية يقدر يقتل مافيا بالليل، ومافيا منقطع ما يصوّت فالبلدة المتصلة
     تقدر تطلّعه الحين. ولو كل الأحياء منقطعين ما نحسم شي لين يرجع أحد:
     الوقت أصلاً واقف (holdLeft) والحسم المبكر يظلم أول راجع من البلدة.
     كل حالة تُعاد عند نهاية التصويت/الليل/الإقصاء فما تعلّق اللعبة. */
  function winner(S) {
    var a = alive(S), maf = a.filter(isMaf), m = maf.length;
    if (!m) return { team: "town" };
    var w = function (p) { return p.role === "mayor" ? 2 : 1; }, rest = a.filter(function (p) { return !isMaf(p); });
    var weight = rest.reduce(function (s, p) { return s + w(p); }, 0);
    if (m < weight) return null;
    if (rest.some(function (p) { return p.role === "sniper" && p.shots > 0; })) return null;
    if (!a.some(function (p) { return p.on; })) return null;
    var connWeight = rest.filter(function (p) { return p.on; }).reduce(function (s, p) { return s + w(p); }, 0);
    if (connWeight > maf.filter(function (p) { return p.on; }).length) return null;
    return { team: "mafia" };
  }
  function out(p, cause, reveal) { p.alive = false; p.cause = cause; if (reveal) p.shown = true; }

  function endNight(S, now) {
    var q = quiet(S), rec = { n: S.night, quiet: q, protect: null, kill: null, killSaved: false, ask: null, shot: null, out: [], sus: {} }, dead = {}, P = S.picks;
    var live = alive(S), one = function (r) { return live.filter(function (p) { return p.role === r; })[0]; };
    var got = function (p) { return p && P[p.id] && P[p.id] !== "none" && !pickErr(S, p, P[p.id]) ? P[p.id] : null; };
    var doc = one("doctor"), she = one("sheikh"), sn = one("sniper");
    // الاختيارات تنقرا كلها قبل ما يتغيّر شي (lastProtect جزء من التحقق)
    var protect = q ? null : got(doc), ask = got(she), shot = !q && sn && sn.shots > 0 ? got(sn) : null, votes = {}, top = 0, cand = [];
    if (!q) live.filter(isMaf).forEach(function (m) { var t = got(m); if (t) { votes[t] = (votes[t] || 0) + 1; top = Math.max(top, votes[t]); } });
    live.forEach(function (p) { if (task(S, p) === "suspect" && !isMaf(p)) { var t = got(p); if (t) { p.susN++; rec.sus[p.id] = t; if (isMaf(by(S, t))) p.sus++; } } });
    S.players.forEach(function (p) { if (!p.alive) { var t = got(p); if (t) { p.gpN++; if (isMaf(by(S, t))) p.gp++; } } });
    if (!q) S.lastProtect = protect;
    rec.protect = protect;
    if (top) { for (var k in votes) if (votes[k] === top) cand.push(k); rec.kill = cand[api.rand(cand.length)]; if (rec.kill === protect) rec.killSaved = true; else dead[rec.kill] = 1; }
    if (shot) {
      sn.shots--; rec.shot = { id: shot, saved: shot === protect, both: false };
      if (shot !== protect) { dead[shot] = 1; if (team(by(S, shot)) === "town") { dead[sn.id] = 1; rec.shot.both = true; } }
    }
    if (ask) { var maf = by(S, ask).role === "mafia"; rec.ask = { id: ask, maf: maf }; she.res.push({ n: S.night, id: ask, maf: maf }); }
    // بترتيب الجلوس، عشان ما ينعرف مين طاح بسبب مين
    S.players.forEach(function (p) { if (dead[p.id]) { out(p, "night", S.set.reveal); rec.out.push(p.id); } });
    S.nights.push(rec); var dk = rec.out.length > 1 ? "two" : rec.out.length ? "one" : "none"; S.dawn = { out: rec.out.slice(), kind: dk, line: pickUnused(DAWN_LINES[dk], S.usedDawn, dk) }; S.win = winner(S); S.picks = {};
    go(S, "DAWN", T.dawn, now);
  }

  function weight(p) { return p.role === "mayor" && p.openMayor ? 2 : 1; }
  function endVote(S, now) {
    var tally = {}, none = 0, votes = {}, top = 0, lead = [], runoff = S.phase === "RUNOFF";
    var scoreGhosts = function (outId) { // توقعات الأشباح النهارية: سرية لين نهاية اللعبة، تنحسب مرة باليوم
      if (runoff && S.ghostDayScored === S.night) return;
      var any = false;
      S.players.forEach(function (p) { var t = (S.ghostDay || {})[p.id]; if (!p.alive && t) { any = true; p.gdN = (p.gdN || 0) + 1; if (t === outId) p.gd = (p.gd || 0) + 1; } });
      if (any) S.ghostDayScored = S.night;
    };
    alive(S).forEach(function (p) { var v = S.votes[p.id]; if (!v) return; votes[p.id] = v; if (v === "none") none += weight(p); else { tally[v] = (tally[v] || 0) + weight(p); by(S, v).against += weight(p); } });
    Object.keys(tally).forEach(function (k) { if (tally[k] > top) { top = tally[k]; lead = [k]; } else if (tally[k] === top) lead.push(k); });
    /* (2.10 عدالة) عتبة مشاركة معلنة: ما يطلع أحد إلا إذا صوّت نصف الأحياء على
       الأقل (و«ما أصوّت على أحد» مشاركة تنحسب) وكان الأعلى أكثر من «ما أصوّت».
       قبلها صوت واحد يخرج لاعبًا إذا امتنع/انقطع الباقون عن التصويت أصلًا. */
    var part = Object.keys(votes).length, need = Math.ceil(alive(S).length / 2), quorum = part >= need;
    var rec = { n: S.night, runoff: runoff, votes: votes, tally: tally, none: none, out: null, tie: false, part: part, need: need, quorum: quorum, alive: alive(S).length };
    S.votes = {}; S.ballots.push(rec); S.lastVote = rec;
    if (quorum && top && top > none && lead.length === 1) {
      var p = by(S, lead[0]), aliveN = alive(S).length; rec.out = p.id; rec.alive = aliveN; out(p, "vote", false);
      /* المهبول ما يفوز بمجرد الأعلى أصواتاً (كان يفوز ٢٨–٣٠٪ بالمحاكاة): لازم أغلبية الأحياء */
      scoreGhosts(p.id);
      S.win = p.role === "jester" ? (top * 2 > aliveN ? { team: "jester", id: p.id } : winner(S)) : winner(S);
      S.cands = null; go(S, "VOTE_RESULT", T.word, now, "word"); return;
    }
    rec.tie = !!(quorum && top && top > none && lead.length > 1); // بلا عتبة مشاركة ما فيه إعادة أصلًا: النتيجة «ما طلع أحد»
    if (rec.tie && !runoff) { S.cands = S.players.filter(function (x) { return lead.indexOf(x.id) >= 0; }).map(function (x) { return x.id; }); go(S, "RUNOFF", T.runoff, now); return; }
    scoreGhosts(null);
    S.cands = null; go(S, "VOTE_RESULT", T.none, now, "none");
  }
  function over(S, now) { go(S, "GAME_OVER", 0, now); }
  function next(S, now) {
    switch (S.phase) {
      case "ROLE_REVEAL": startNight(S, now); break;
      case "NIGHT": endNight(S, now); break;
      case "DAWN": if (S.win) over(S, now); else { talkCard(S); S.ghostDay = {}; S.ready = {};
        /* متحدث أول متناوب بترتيب الجلوس بين الأحياء: النقاش ما يفتتحه نفس الصوت العالي كل يوم، ولا معلومة دور فيه */
        var idx = S.players.map(function (x) { return x.id; }).indexOf(S.speaker), sp = null;
        for (var k = 1; k <= S.players.length; k++) { var cand = S.players[(idx + k) % S.players.length]; if (cand.alive) { sp = cand.id; break; } }
        S.speaker = sp; go(S, "DISCUSSION", S.set.talk, now); } break;
      case "DISCUSSION": S.votes = {}; go(S, "VOTING", S.set.vote, now); break;
      case "VOTING": case "RUNOFF": endVote(S, now); break;
      case "VOTE_RESULT":
        if (S.stage === "word" && S.set.reveal) { by(S, S.lastVote.out).shown = true; S.stage = "role"; S.holdLeft = null; S.at = now; S.total = T.role * 1000; S.ends = now + S.total; }
        else if (S.win) over(S, now); else startNight(S, now);
        break;
    }
  }
  /* ينادى كل ربع ثانية تقريباً. يرجّع true لو تغيّر شي */
  function tick(S, now) {
    var ch = false, h = S.host && anyBy(S, S.host);
    /* نقل القيادة مقفل بالليل مثل زر الإخراج: التاج يتحرك على الجوالات
       فيعلن إن المضيف بالذات منقطع، والانقطاع مخفي بالليل عمداً. أدوات
       المضيف أصلاً مقفلة بالليل، فالنقل ينتظر الفجر بلا خسارة. */
    if (h && !h.on && S.phase !== "NIGHT" && now - h.offAt > 30000 && S.players.some(function (p) { return p.on; })) { newHost(S); ch = true; }
    if (!S.ends || S.paused) return ch;
    var conn = alive(S).filter(function (p) { return p.on; });
    /* غائب واحد ما يجمّد اللعبة، لكن غياب كل الأحياء (انقطاع شبكة المجلس)
       ما يدوّر المراحل على الفاضي: الوقت يقف مكانه لين يرجع واحد على الأقل،
       وpub().waiting يعلنها على الشاشة. الباقي من المرحلة محفوظ كما هو. */
    if (!conn.length && alive(S).length) { // ولا حيّ أصلاً (ماتوا كلهم بنفس الليلة): ما ننتظر أحد، الفجر يمشي للنهاية
      if (S.holdLeft == null) { S.holdLeft = Math.max(0, S.ends - now); ch = true; }
      S.ends = now + S.holdLeft; S.at = S.ends - S.total;
      return ch;
    }
    if (S.holdLeft != null) S.holdLeft = null;
    if (now >= S.ends) { next(S, now); return true; }
    if (S.phase === "ROLE_REVEAL" && conn.every(function (p) { return p.knew; })) { next(S, now); return true; }
    /* إجماع «جاهز» بعد ١٥ث على الأقل (بطاقة النقاش والمتحدث الأول ينسمعون):
       واحد ما ضغط = النقاش يكمل، فلا أغلبية تخنق صوتًا ولا ضغط اجتماعي بأسماء */
    if (S.phase === "DISCUSSION" && now >= S.at + 15000 && conn.length && conn.every(function (p) { return S.ready && S.ready[p.id]; })) { next(S, now); return true; }
    if (S.phase === "NIGHT" && now >= S.at + T.nightMin * 1000 && conn.every(function (p) { return S.picks[p.id]; })) { next(S, now); return true; }
    if ((S.phase === "VOTING" || S.phase === "RUNOFF") && now >= S.at + 3000 && conn.every(function (p) { return S.votes[p.id]; })) { next(S, now); return true; }
    return ch;
  }
  /* جوال المضيف نام والساعة وقفت: نأخّر كل شي بنفس المدة بدل ما تطير المراحل */
  function shift(S, ms) { S.at += ms; if (S.ends) S.ends += ms; S.players.concat(S.wait).forEach(function (p) { if (p.offAt) p.offAt += ms; }); if (S.extAt) S.extAt += ms; if (S.paused) S.paused += ms; }

  /* ---------------- الأفعال: كل فعل ينفحص هنا مو بالواجهة ----------------
     who = معرّف اللاعب، أو "@tv" لأزرار شاشة العرض. يرجّع true لو تغيّر شي */
  function act(S, who, m, now) {
    var p = who === "@tv" ? null : by(S, who), host = who === "@tv" || (who && who === S.host), r;
    if (!m || typeof m !== "object") return false;
    if (m.pn != null && m.pn !== S.pn) return false; // وصل متأخر: المرحلة تغيّرت
    if (S.paused && m.a !== "resume" && m.a !== "abort") return false; // موقّفة: ولا اختيار ينحسب
    switch (m.a) {
      case "knew": if (!p || S.phase !== "ROLE_REVEAL" || p.knew) return false; p.knew = true; return true;
      case "pick":
        if (!p || S.phase !== "NIGHT" || m.pn !== S.pn || typeof m.to !== "string" || S.picks[p.id] === m.to) return false;
        r = pickErr(S, p, m.to); if (r) { S.notes[p.id] = r; return true; }
        delete S.notes[p.id]; S.picks[p.id] = m.to; return true;
      case "vote":
        if (!p || !p.alive || (S.phase !== "VOTING" && S.phase !== "RUNOFF") || m.pn !== S.pn || typeof m.to !== "string" || S.votes[p.id] === m.to) return false;
        if (m.to !== "none") { var t = by(S, m.to); if (!t || !t.alive || t.id === p.id || (S.cands && S.cands.indexOf(t.id) < 0)) return false; }
        S.votes[p.id] = m.to; return true;
      case "ghostDay": // الميت يتوقع سراً مين بيطلع اليوم — ما يبان لأحد ولا يؤثر بالتصويت
        if (!p || p.alive || ["DISCUSSION", "VOTING", "RUNOFF"].indexOf(S.phase) < 0 || typeof m.to !== "string") return false;
        var gt = by(S, m.to); if (!gt || !gt.alive || gt.id === p.id || (S.phase === "RUNOFF" && S.cands && S.cands.indexOf(gt.id) < 0)) return false;
        if (!S.ghostDay) S.ghostDay = {};
        if (S.ghostDay[p.id] === m.to) return false;
        S.ghostDay[p.id] = m.to; return true;
      case "ready": // (2.11) «جاهز للتصويت»: إجماع الأحياء المتصلين ينهي نقاشًا حُسم بدل انتظار المؤقت كاملًا
        if (!p || !p.alive || S.phase !== "DISCUSSION") return false;
        S.ready = S.ready || {}; if (S.ready[p.id]) delete S.ready[p.id]; else S.ready[p.id] = 1; return true;
      case "mayor":
        if (!p || !p.alive || S.phase !== "DISCUSSION") return false;
        if (p.role !== "mayor") { S.notes[p.id] = "أنت مو العمدة"; return true; }
        if (p.openMayor) return false; p.openMayor = true; return true;
    }
    if (!host) return false;
    switch (m.a) {
      case "start": r = start(S, now); return r === "ok";
      case "set": return setOption(S, m.k, m.v);
      case "preset": return applyPreset(S, m.id);
      case "kick": return m.id !== S.host || who === "@tv" ? remove(S, m.id) : false;
      case "pause": if (S.paused || !S.ends) return false; S.paused = now; return true;
      case "resume": if (!S.paused) return false; r = now - S.paused; S.paused = 0; S.at += r; S.ends += r; if (S.extAt) S.extAt += r; return true;
      case "extend": if (S.phase !== "DISCUSSION" || now - (S.extAt || 0) < 1200) return false; S.extAt = now; S.ends += 60000; if (S.holdLeft != null) S.holdLeft += 60000; S.total = Math.max(S.total, S.ends - now); return true;
      case "endtalk": if (S.phase !== "DISCUSSION" || m.pn !== S.pn) return false; next(S, now); return true;
      case "evict":
        var e = by(S, m.id); if (!canEvict(S, e)) return false;
        out(e, "evict", S.set.reveal);
        delete S.votes[e.id]; Object.keys(S.votes).forEach(function (k) { if (S.votes[k] === e.id) delete S.votes[k]; });
        S.win = S.win || winner(S);
        if (S.win) { over(S, now); return true; }
        if (S.phase === "RUNOFF") { S.cands = S.cands.filter(function (x) { return x !== e.id; }); if (S.cands.length < 2) { S.cands = null; S.lastVote = { n: S.night, runoff: true, votes: {}, tally: {}, none: 0, out: null, tie: false }; go(S, "VOTE_RESULT", T.none, now, "none"); } }
        return true;
      case "again": case "lobby": case "abort":
        if (m.a === "abort" ? S.phase === "LOBBY" : S.phase !== "GAME_OVER") return false;
        S.picks = {}; S.votes = {}; S.cands = null;
        S.players = S.players.concat(S.wait).slice(0, MAX); S.wait = [];
        if (m.a === "again" && S.players.length >= MIN) { deal(S, now); return true; }
        S.players.forEach(function (x) { x.role = ""; x.alive = false; x.shown = false; }); S.night = 0; S.win = null; S.nights = []; S.ballots = []; S.dawn = null; S.lastVote = null;
        go(S, "LOBBY", 0, now); return true;
    }
    return false;
  }
  // الإخراج مقفل بالليل: وجود الزر نفسه يعلن إن فلان منقطع
  function canEvict(S, p) { return !!(p && p.alive && !p.on && p.miss >= 2 && ["DISCUSSION", "VOTING", "RUNOFF"].indexOf(S.phase) >= 0); }

  /* ---------------- النهاية ---------------- */
  function titles(S) {
    var P = S.players, B = S.ballots || [], NT = S.nights || [], o = [];
    var best = function (list, f, min) { var m = min || 0, r = null; list.forEach(function (p) { var x = f(p); if (x > m) { m = x; r = p; } }); return r ? { id: r.id, n: m, p: r } : null; };
    var add = function (icon, t, a, d) { if (a) o.push({ icon: icon, t: t, id: a.id, d: d }); };
    var times = function (n) { return n === 1 ? "مرة" : n === 2 ? "مرتين" : n + " مرات"; };
    var a = best(P.filter(function (p) { return !isMaf(p); }), function (p) { return p.sus; });
    add("🔮", "أقوى حدس", a, a && "شك بالمافيا " + times(a.n));
    a = best(P.filter(function (p) { return team(p) === "town"; }), function (p) { return p.against; });
    add("😢", "المظلوم", a, a && "أصوات ضده: " + a.n);
    a = best(P, function (p) { return p.gp; });
    add("👻", "شبح فاهم", a, a && "توقّع صح: " + a.n);
    a = best(P, function (p) { return p.gd || 0; });
    add("☀️", "شبح النهار", a, a && "توقّع مين بيطلع بالتصويت صح: " + a.n + " من " + (a.p.gdN || 0));
    /* ١٨ لقب إضافي من سجلات التصويت والليالي الموجودة — ما تنعرض إلا بنهاية اللعبة */
    var votedMaf = function (p) { return B.filter(function (b) { var t = b.votes[p.id]; return t && t !== "none" && by(S, t) && isMaf(by(S, t)); }).length; };
    a = best(P.filter(function (p) { return !isMaf(p); }), votedMaf, 1);
    add("🎙️", "صوت المجلس", a, a && "صوّت ضد مافيا " + times(a.n));
    var flip = null;
    B.forEach(function (b, i) { if (flip || !b.runoff || !b.out || !isMaf(by(S, b.out))) return; var first = B.filter(function (x) { return x.n === b.n && !x.runoff; })[0]; if (!first) return;
      P.forEach(function (p) { if (!flip && b.votes[p.id] === b.out && first.votes[p.id] && first.votes[p.id] !== b.out) flip = { id: p.id }; }); });
    add("🔄", "قلب الطاولة", flip, "غيّر صوته بالإعادة وطلع مافيا");
    var survivedTop = function (p) { return B.filter(function (b) { var top = 0; Object.keys(b.tally).forEach(function (k) { top = Math.max(top, b.tally[k]); }); return top > 0 && b.tally[p.id] === top && b.out !== p.id; }).length; };
    a = best(P.filter(function (p) { return p.alive; }), survivedTop);
    add("🛡️", "الناجي", a, a && "نجا وهو الأعلى أصواتاً " + times(a.n));
    var defended = function (p) { return B.filter(function (b) { if (b.out || b.votes[p.id] !== "none") return false; var lead = null, top = 0;
      Object.keys(b.tally).forEach(function (k) { if (b.tally[k] > top) { top = b.tally[k]; lead = k; } }); return lead && team(by(S, lead)) === "town"; }).length; };
    a = best(P.filter(function (p) { return team(p) === "town"; }), defended);
    add("⚖️", "المحامي", a, a && "صوّت «ما أحد» ونجا بريء " + times(a.n));
    var silent = null; P.forEach(function (p) { if (!isMaf(p) && p.sus >= 2 && p.susN && p.sus / p.susN >= 2 / 3 && (!silent || p.sus > silent.n)) silent = { id: p.id, n: p.sus, of: p.susN }; });
    add("🦉", "الصياد الصامت", silent, silent && "شكّه صح " + silent.n + " من " + silent.of);
    a = best(P.filter(function (p) { return !isMaf(p) && p.susN >= 3 && p.sus > 0; }), function (p) { return p.sus / p.susN; });
    add("📡", "رادار الديرة", a, a && "نسبة شك صحيحة " + a.p.sus + " من " + a.p.susN);
    a = best(P.filter(function (p) { return p.gpN >= 2 && p.gp > 0; }), function (p) { return p.gp / p.gpN; });
    add("🌙", "شبح لا ينام", a, a && "توقعاته بعد الموت " + a.p.gp + " من " + a.p.gpN);
    var firstSus = null;
    NT.forEach(function (rec) { if (firstSus) return; P.forEach(function (p) { var t = rec.sus && rec.sus[p.id]; if (!firstSus && t && !isMaf(p) && by(S, t) && isMaf(by(S, t)) && !by(S, t).alive) firstSus = { id: p.id, n: rec.n }; }); });
    add("🔎", "أول من شك", firstSus, firstSus && "شك بالمافيا من ليلة " + firstSus.n);
    var wrong = B.filter(function (b) { return b.out && team(by(S, b.out)) === "town"; });
    var duped = wrong.length >= 2 ? P.filter(function (p) { return team(p) === "town" && wrong.every(function (b) { return b.votes[p.id] === b.out; }); })[0] : null;
    add("🙈", "آخر من صدّق", duped && { id: duped.id }, "صوّت ضد بريء بكل جولة خاطئة (" + wrong.length + ")");
    var doc = P.filter(function (p) { return p.role === "doctor"; })[0];
    var saves = NT.filter(function (rec) { return rec.protect && (rec.kill === rec.protect || (rec.shot && rec.shot.id === rec.protect)); }).length;
    add("🩺", "حارس الليل", doc && saves ? { id: doc.id } : null, "أنقذ هدفاً فعلياً " + times(saves));
    var she = P.filter(function (p) { return p.role === "sheikh"; })[0];
    var early = NT.filter(function (rec) { return rec.n < 3 && rec.ask && rec.ask.maf; })[0];
    add("👴", "عين الشايب", she && early ? { id: she.id } : null, early && "وجد مافيا بليلة " + early.n);
    var fo = P.filter(function (p) { return p.role === "forger" && p.alive; })[0];
    var foAsked = fo && NT.some(function (rec) { return rec.ask && rec.ask.id === fo.id; });
    add("🎭", "المزوّر المثالي", foAsked ? { id: fo.id } : null, "سأل عنه الشايب وطلع بريئاً وبقي للنهاية");
    var sn = P.filter(function (p) { return p.role === "sniper"; })[0], shotRec = NT.filter(function (rec) { return rec.shot; })[0];
    if (sn && shotRec) { var st = team(by(S, shotRec.shot.id));
      if (st === "mafia") add("🎯", "طلقة في محلها", { id: sn.id }, "أصاب فريق المافيا");
      else if (st === "town") add("💔", "طلقة الندم", { id: sn.id }, "أصاب واحد من البلدة"); }
    var my = P.filter(function (p) { return p.role === "mayor" && p.openMayor; })[0], decisive = my && B.some(function (b) {
      if (!b.out || !isMaf(by(S, b.out)) || b.votes[my.id] !== b.out) return false;
      var other = b.none; Object.keys(b.tally).forEach(function (k) { if (k !== b.out) other = Math.max(other, b.tally[k]); });
      return (b.tally[b.out] || 0) - 2 <= other; });
    add("📜", "عمدة المجلس", decisive ? { id: my.id } : null, "كشف نفسه وقلب تصويتاً بصوتيه");
    add("🤪", "مهبول محترف", S.win && S.win.team === "jester" ? { id: S.win.id } : null, "فاز بالتصويت عليه");
    var innocent = P.filter(function (p) { return isMaf(p) && p.alive && !p.against; })[0];
    add("😇", "وجه بريء", innocent && { id: innocent.id }, "مافيا وما أخذ ولا صوت حتى النهاية");
    var scape = null; wrong.forEach(function (b) { if ((b.tally[b.out] || 0) >= 3 && (!scape || b.tally[b.out] > scape.n)) scape = { id: b.out, n: b.tally[b.out] }; });
    add("🐏", "كبش المجلس", scape, scape && "بريء طلع بـ" + scape.n + " أصوات");
    return o;
  }

  /* ---------------- نسخة كل جهاز ---------------- */
  /* العام: يروح للكل ولشاشة العرض — ما فيه ولا شي سري */
  function pub(S, now) {
    var n = S.players.length, done = S.phase === "GAME_OVER", night = S.phase === "NIGHT";
    var v = {
      phase: S.phase, stage: S.stage, pn: S.pn, night: S.night, quiet: quiet(S), paused: S.paused ? 1 : 0, left: S.ends ? Math.max(0, S.ends - (S.paused || now)) : 0, total: S.total, host: S.host,
      set: { killers: S.set.killers, k: killers(S, Math.max(MIN, n)), auto: autoKillers(Math.max(MIN, n)), bal: balance(S, n), maxK: maxKillers(Math.max(MIN, n)), night: S.set.night, talk: S.set.talk, vote: S.set.vote, quiet: S.set.quiet, reveal: S.set.reveal, extras: S.phase === "LOBBY" ? S.set.extras.slice() : extras(S, n), why: {} },
      players: S.players.map(function (p) {
        var o = { id: p.id, name: p.name, av: p.av, alive: S.phase === "LOBBY" ? true : p.alive };
        if (!night && !p.on) { o.off = 1; if (canEvict(S, p)) o.ev = 1; } // بالليل ما نعلن مين انقطع
        if (p.shown || done) o.role = p.role;
        if (p.openMayor) o.mayor = 1;
        return o;
      }),
      wait: S.wait.map(function (p) { return { id: p.id, name: p.name, av: p.av }; })
    };
    Object.keys(EXTRAS).forEach(function (x) { v.set.why[x] = extraWhy(S, x, n); });
    /* كل الأحياء منقطعين والوقت واقف: إعلان جماعي بس، ما يسمّي أحد ولا دوره */
    if (S.ends && S.phase !== "LOBBY" && !done && alive(S).length && !alive(S).some(function (p) { return p.on; })) v.waiting = 1;
    if (S.phase === "DAWN" && S.dawn) { v.out = S.dawn.out; v.dawnLine = DAWN_LINES[S.dawn.kind][S.dawn.line]; }
    if (S.phase === "DISCUSSION" && S.card != null && TALK_CARDS[S.card]) v.card = { c: TALK_CARDS[S.card][0], t: TALK_CARDS[S.card][1] };
    if (S.phase === "DISCUSSION" && S.speaker) v.speaker = S.speaker;
    if (S.phase === "DISCUSSION") { var ca = alive(S).filter(function (p) { return p.on; }); v.ready = { n: ca.filter(function (p) { return S.ready && S.ready[p.id]; }).length, of: ca.length }; } // عدد بس، بلا أسماء
    if (S.phase === "VOTING" || S.phase === "RUNOFF") { v.voted = alive(S).filter(function (p) { return S.votes[p.id]; }).length; v.voters = alive(S).length; v.need = Math.ceil(v.voters / 2); } // عتبة المشاركة المعلنة
    if (S.phase === "RUNOFF") v.cands = S.cands;
    if (S.phase === "RUNOFF" || S.phase === "VOTE_RESULT") v.ballot = S.lastVote;
    if (done) { v.win = S.win; v.nights = S.nights; v.ballots = S.ballots; v.titles = titles(S); v.ghosts = S.players.filter(function (p) { return p.gpN || p.gdN; }).map(function (p) { return { id: p.id, n: p.gp, of: p.gpN, dn: p.gd || 0, dof: p.gdN || 0 }; }); }
    return v;
  }
  function view(S, id, now) {
    var v = pub(S, now), p = by(S, id), w = anyBy(S, id);
    if (!p) { if (!w) return null; v.me = { id: id, name: w.name, av: w.av, wait: 1, host: S.host === id }; return v; }
    v.me = { id: id, name: p.name, av: p.av, alive: S.phase === "LOBBY" ? true : p.alive, host: S.host === id, note: S.notes[id] || "" };
    if (S.phase === "LOBBY") return v;
    v.me.role = p.role; v.me.knew = !!p.knew; v.me.res = p.res.slice(); if (p.role === "sniper") v.me.shots = p.shots;
    v.me.partners = isMaf(p) ? S.players.filter(function (x) { return isMaf(x) && x.id !== id; }).map(function (x) {
      return { id: x.id, pick: S.phase === "NIGHT" && p.alive && !quiet(S) && x.alive ? S.picks[x.id] || "" : "" }; }) : [];
    if (S.phase === "NIGHT") { v.me.task = task(S, p); v.me.pick = S.picks[id] || ""; }
    if (S.phase === "VOTING" || S.phase === "RUNOFF") v.me.vote = S.votes[id] || "";
    if (!p.alive && ["DISCUSSION", "VOTING", "RUNOFF"].indexOf(S.phase) >= 0) v.me.ghostDay = (S.ghostDay || {})[id] || "";
    if (S.phase === "DISCUSSION") v.me.ready = !!(S.ready && S.ready[id]);
    return v;
  }

  api.create = create; api.useSet = useSet; api.join = join; api.setOnline = setOnline; api.start = start; api.act = act; api.tick = tick; api.shift = shift; api.view = view; api.pub = pub;
  api.by = by; api.anyBy = anyBy; api.deck = deck; api.killers = killers; api.autoKillers = autoKillers; api.maxKillers = maxKillers; api.balance = balance; api.applyPreset = applyPreset; api.titles = titles; api.talkCard = talkCard; api.winner = winner; api.team = team; api.task = task; api.normName = normName;
  if (typeof module === "object" && module.exports) module.exports = api; else root.MAFIA = api;
})(typeof window === "object" ? window : globalThis);
