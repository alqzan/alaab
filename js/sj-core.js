/* «سين جيم» الجديدة — المنطق بس (بدون واجهة ولا تخزين): التصنيفات، بناء اللوحة، السؤال، الإجابة، الوسائل، التبديل، التراجع، الفاصل.
   SETUP → CATEGORIES → BOARD → QUESTION → ANSWER → BOARD … → RESULT
   يشتغل بالمتصفح وبـNode. الواجهة js/sj-ui.js، والاختبار jerboa/suites/sj-core.js.
   الأسئلة نفسها (js/seenjeem-data.js) ما تنلمس: 200/400/600 تتحوّل هنا لـ20/40/60 بالعرض والحساب بس. */
(function (root) {
  "use strict";
  var GRADES = [20, 40, 60], NAME = { 20: "سهل", 40: "متوسط", 60: "صعب" }, FROM = { 200: 20, 400: 40, 600: 60, 20: 20, 40: 40, 60: 60 };
  var CATS = 6, LENS = [18, 36], SWAPS = 1, RETURNS = 1, HELPS = ["two", "dbl"]; // وسائل النسخة الحالية (تبقى لين يوافق صاحب الموقع على تغييرها)
  /* التبديل والرجوع لكل فريق مرة (6.2): المشترك كان يسمح لأول فريق بحرق التبديلين
     عن الكل، والرجوع المجاني غير المحدود يسمح باستكشاف كل أسئلة اللوحة قبل الاختيار. */

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function norm(t) { return String(t == null ? "" : t).replace(/[\u064B-\u0652\u0640]/g, "").replace(/\s+/g, " ").trim(); }
  function grade(q) { return FROM[q && q.p] || 0; }
  /* صعوبة فرعية داخل الدرجة: 1 أسهلها، 3 أصعبها (حقل d بالبنك؛ المضاف يدويًا بلا d = 2) */
  function sub(q) { var d = q && +q.d; return d === 1 || d === 3 ? d : 2; }
  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  /* أسئلة ناقصها مستوى أو جواب: ما نخمّن لها — تطلع بقائمة للمراجعة وما تدخل اللعب */
  function needsReview(list) { return list.filter(function (q) { return !grade(q) || !norm(q.q) || !norm(q.a); }); }

  /* ---------- بنك الأسئلة: قراءة بس ---------- */
  function Bank(list) {
    var by = {}, twins = {};
    list.forEach(function (q) {
      var g = grade(q); if (!g || !norm(q.q) || !norm(q.a)) return;
      (by[q.c + "|" + g] = by[q.c + "|" + g] || []).push(q);
      (twins[norm(q.q)] = twins[norm(q.q)] || []).push(q.id);
    });
    /* متى انشاف؟ 0 = جديد. نفس النص بفئتين (علم المملكة…) يعتبر سؤال واحد. القديم مخزّن 1 (بدون وقت) = الأقدم */
    function seen(q, used) { return Math.max.apply(null, (twins[norm(q.q)] || [q.id]).map(function (id) { return used && used[id] ? +used[id] || 1 : 0; })); }
    function pool(c, g) { return by[c + "|" + g] || []; }
    /* الجديد أول؛ لو خلص: الأقدم مشاهدة. diff: easy/hard يختار من أول/آخر القائمة (مرتبة من الأسهل للأصعب) */
    function choose(c, g, n, used, ban, rnd, diff) {
      var ids = (ban && ban.ids) || {}, txt = (ban && ban.txt) || {};
      /* حظر النص ما ينكسر أبدًا: كسره كان يرجّع توأم سؤال على اللوحة/الحسم
         (نفس النص بفئة ثانية) إذا ضاقت البركة — النقص الصريح أصدق من التكرار */
      var free = pool(c, g).filter(function (q) { return !ids[q.id] && !txt[norm(q.q)]; });
      /* «أسهل/أصعب» بالصعوبة الفرعية d داخل الدرجة، لا بموضع السؤال بالمصدر
         (دفعات مضافة آخر البركة كانت تنعكس: الأسهل يطلع «الأصعب»). التعادل بالموضع. */
      var all = pool(c, g), pos = function (q) { return all.indexOf(q); };
      var byDiff = function (a, b) { return diff === "hard" ? (sub(b) - sub(a)) || (pos(b) - pos(a)) : (sub(a) - sub(b)) || (pos(a) - pos(b)); };
      var fresh = free.filter(function (q) { return !seen(q, used); }), old = shuffle(free.filter(function (q) { return seen(q, used); }), rnd).sort(function (a, b) { return (seen(a, used) - seen(b, used)) || (diff === "easy" || diff === "hard" ? byDiff(a, b) : 0); });
      var qs = fresh.length <= n ? fresh : diff === "easy" || diff === "hard" ? fresh.slice().sort(byDiff).slice(0, n) : shuffle(fresh, rnd).slice(0, n);
      var back = old.slice(0, Math.max(0, n - qs.length));
      return { qs: shuffle(qs.concat(back), rnd), old: back.length };
    }
    /* هل الفئة تكفي للعبة بهالطول؟ ok = فيها أسئلة كفاية · fresh = وكلها جديدة */
    function status(c, len, used) {
      var need = len / 18, miss = [], stale = [], left = 0;
      GRADES.forEach(function (g) {
        var p = pool(c, g), f = p.filter(function (q) { return !seen(q, used); }).length; left += f;
        if (p.length < need) miss.push(g); else if (f < need) stale.push(g);
      });
      return { ok: !miss.length, fresh: !miss.length && !stale.length, left: left, why: miss.length ? "ناقصها أسئلة " + miss.map(function (g) { return NAME[g]; }).join(" و") : stale.length ? "خلصت أسئلتها الجديدة" : "" };
    }
    /* اللي ينفع تختارونه: الجديد بس، إلا لو ما بقى ٦ فئات جديدة — نفتح الباقي (الأقدم مشاهدة أول) */
    function open(cats, len, used) {
      var st = {}, n = 0; cats.forEach(function (c) { st[c] = status(c, len, used); if (st[c].fresh) n++; });
      cats.forEach(function (c) { st[c].can = st[c].ok && (st[c].fresh || n < CATS); });
      return st;
    }
    return { seen: seen, pool: pool, choose: choose, status: status, open: open, list: list };
  }

  /* ---------- اختيار الفئات بالتناوب ---------- */
  /* off = إزاحة بادئ المسودة: عند ٤ فرق الحصص 2/2/1/1، وبدون إزاحة تذهب الزيادة
     دائمًا لفريقَي 0,1 ويبدأ فريق 0 الاختيار؛ الإزاحة العشوائية تدوّرها عبر المباريات */
  function quota(n, t, off) { off = ((off || 0) % n + n) % n; return Math.floor(CATS / n) + (((t - off) % n + n) % n < CATS % n ? 1 : 0); }
  function Draft(n, own, off) {
    own = own || []; // [{c, t}] بترتيب الاختيار
    off = ((off || 0) % n + n) % n;
    function count(t) { return own.filter(function (x) { return x.t === t; }).length; }
    var api = {
      own: own, count: count, off: off, quota: function (t) { return quota(n, t, off); },
      full: function () { return own.length >= CATS; },
      turn: function () { var best = -1; for (var k = 0; k < n; k++) { var t = (off + k) % n; if (count(t) < quota(n, t, off) && (best < 0 || count(t) < count(best))) best = t; } return best; },
      of: function (c) { var x = own.filter(function (o) { return o.c === c; })[0]; return x ? x.t : -1; },
      tap: function (c) { // ضغطة تختار، وثانية تلغي
        for (var i = 0; i < own.length; i++) if (own[i].c === c) { own.splice(i, 1); return { ok: true, off: true }; }
        var t = api.turn(); if (t < 0) return { ok: false };
        own.push({ c: c, t: t }); return { ok: true, t: t };
      },
      fill: function (cats, rnd) { shuffle(cats.filter(function (c) { return api.of(c) < 0; }), rnd || Math.random).some(function (c) { if (api.full()) return true; api.tap(c); return false; }); return api.full(); }
    };
    return api;
  }

  /* نص السؤال + صورة/صوت لو فيه (حقول اختيارية img وaud — ما فيه سؤال يستخدمها الحين) */
  function fill(x, q) { x.id = q.id; x.q = q.q; x.a = q.a; delete x.img; delete x.aud; if (q.img) x.img = q.img; if (q.aud) x.aud = q.aud; return x; }

  /* ---------- لعبة جديدة ---------- */
  function newGame(o, bank, used, rnd) {
    rnd = rnd || Math.random;
    /* (2.10 عدالة) ٤ فرق = ٣٦ دائمًا بالمحرّك نفسه، مو بالواجهة بس: ١٨ تعطي حصص
       أدوار 5/5/4/4 وأفضلية بادئ مقاسة ٣٠٪ (docs/v210/07) — ٣٦ تساويها ٩ لكل فريق */
    var len = o.teams && o.teams.length === 4 ? 36 : LENS.indexOf(o.len) >= 0 ? o.len : 18, per = len / 18, ban = { ids: {}, txt: {} }, cells = [], old = [];
    var cats = (o.cats || []).filter(function (c, i, a) { return a.indexOf(c) === i; });
    if (cats.length !== CATS || !o.teams || o.teams.length < 2 || o.teams.length > 4) return null;
    var bad = cats.some(function (c) {
      return GRADES.some(function (g) {
        var r = bank.choose(c, g, per, used, ban, rnd, o.diff); if (r.qs.length < per) return true;
        if (r.old && old.indexOf(c) < 0) old.push(c);
        r.qs.forEach(function (q) { ban.ids[q.id] = 1; ban.txt[norm(q.q)] = 1; cells.push(fill({ c: c, p: g, st: 0, by: -1 }, q)); });
        return false;
      });
    });
    if (bad) return null;
    return {
      /* عدالة: بادئ عشوائي — عند ٤ فرق/١٨ خلية الحصص 5/5/4/4، والبادئ الثابت
         كان يعطيها دائمًا لفريقَي 0,1؛ العشوائي يدوّرها عبر المباريات (fairness/09 P1-5) */
      v: 2, id: "sj" + (o.now || Date.now()), len: len, per: per, phase: "board", turn: Math.floor(rnd() * o.teams.length), cats: cats, own: o.own || {}, old: old,
      teams: o.teams.map(function (t) { return { name: String(t.name || "").trim().slice(0, 20), col: t.col || 0, face: t.face || "", score: 0, correct: 0, life: {} }; }),
      helps: (o.helps || HELPS).slice(), time: +o.time || 0, diff: o.diff === "easy" || o.diff === "hard" ? o.diff : "mix", // قيمة فاسدة من تخزين قديم = منوّعة، لا صعوبة وهمية بلا شريحة مختارة
      cells: cells, cur: null, swaps: o.teams.map(function () { return SWAPS; }), returns: o.teams.map(function () { return RETURNS; }), out: [], log: [], tie: null, win: null
    };
  }

  function Game(S, env) { // env: {bank, used(), rnd}
    var rnd = (env && env.rnd) || Math.random;
    /* حفظ قديم: swaps كان رقمًا مشتركًا وreturns غير موجود — يُحوَّل لحصص فرق */
    if (!Array.isArray(S.swaps)) S.swaps = S.teams.map(function () { return S.swaps > 0 ? SWAPS : 0; });
    if (!Array.isArray(S.returns)) S.returns = S.teams.map(function () { return RETURNS; });
    function used() { return env && env.used ? env.used() || {} : {}; }
    function cell() { return S.cur ? S.cells[S.cur.i] : null; }
    function left() { return S.cells.filter(function (c) { return !c.st; }).length; }
    function leaders() { if (S.phase === "tie" && S.tieTeams && S.tieTeams.length) return S.tieTeams.slice(); var top = Math.max.apply(null, S.teams.map(function (t) { return t.score; })); return S.teams.map(function (t, i) { return t.score === top ? i : -1; }).filter(function (i) { return i >= 0; }); }
    function ban() { var b = { ids: {}, txt: {} }; S.cells.forEach(function (c) { b.ids[c.id] = 1; b.txt[norm(c.q)] = 1; }); S.out.forEach(function (id) { b.ids[id] = 1; }); return b; }
    function tieQ() { // صعب، ما انسأل بهاللعبة، ومن أصعب الصعب المتاح بكل الفئات
      /* المسح كامل: الوقوف عند أول فئة فيها جديد كان يجيب d=1 رغم وجود d=3
         جديد بفئة ثانية. الأولوية: جديد ثم أعلى d؛ ولو ما فيه جديد: أعلى d
         ثم الأقدم مشاهدة. ولا تكرار نص: لو خلصت الأسئلة الصعبة غير المكررة
         نرجّع false (تعادل صريح) بدل إعادة سؤال اللوحة بتوأمه. */
      var b = ban(), u = used(), cs = {}, cand = [];
      env.bank.list.forEach(function (q) { cs[q.c] = 1; });
      Object.keys(cs).forEach(function (c) { env.bank.pool(c, 60).forEach(function (q) { if (!b.ids[q.id] && !b.txt[norm(q.q)]) cand.push(q); }); });
      if (!cand.length) return false;
      var fresh = cand.filter(function (q) { return !env.bank.seen(q, u); }), pool2 = fresh.length ? fresh : cand;
      var top = Math.max.apply(null, pool2.map(sub)); pool2 = pool2.filter(function (q) { return sub(q) === top; });
      if (!fresh.length) { var oldest = Math.min.apply(null, pool2.map(function (q) { return env.bank.seen(q, u); })); pool2 = pool2.filter(function (q) { return env.bank.seen(q, u) === oldest; }); }
      var k = shuffle(pool2, rnd)[0];
      S.out.push(k.id); S.tie = fill({ c: k.c, rev: false, n: ((S.tie && S.tie.n) || 0) + 1 }, k); return true;
    }
    /* سياسة النتيجة (2.06): جولة محسوبة = سؤال انحسب بالسجل (log) حتى لو محد جاوبه.
       إنهاء مبكر بلا أي جولة محسوبة = «لم تُلعب جولة» (noRound): لا فائز ولا حسم ولا تسجيل، حتى لو عُدّلت النقاط يدويًا.
       إنهاء مبكر بعد جولات محسوبة وصفر للكل = لا فائز ولا حسم. أما لوحة كاملة (18/36) محد جاوبها فهي لعبة محسوبة
       ويحسمها سؤال الحسم؛ وإجابته الصحيحة تنحسب «صح» بالإحصاء وبدون أي نقاط (النقاط ما تتغير بالحسم). */
    function counted() { return S.log.length > 0; }
    /* (2.10 عدالة) بوابة إنجاز: التتويج/الحسم لمن جاوب صح مرة على الأقل.
       تعديل المضيف اليدوي يصحّح بين فرق مجاوبة، لكنه وحده ما يصنع فائزًا:
       كان تخطّي سؤال واحد (جولة محسوبة) + تعديل +١٠ + إنهاء = فائز بلا إجابة.
       استثناء وحيد: لوحة كاملة متعادلة بلا أي إجابة يحسمها سؤال الحسم نفسه
       (إنجازه هو الإجابة)، مثل صفر الكل تمامًا. */
    function finish(early) {
      var L = leaders(), top = S.teams[L[0]].score, E = L.filter(function (t) { return S.teams[t].correct > 0; }); S.cur = null; delete S.tieTeams;
      if (early && !counted()) { S.phase = "end"; S.win = -1; S.noRound = true; S.note = "لم تُلعب جولة"; return; }
      if (early && !top) { S.phase = "end"; S.win = -1; S.note = "صفر للكل — لا فائز"; return; }
      if (E.length === 1 && (L.length === 1 || top > 0)) { S.phase = "end"; S.win = E[0]; if (L.length > 1) S.note = "تعادلت النقاط، والفائز هو من جاوب صح — النقاط اليدوية وحدها ما تصنع فائزًا"; return; }
      if (!E.length && (early || L.length === 1)) { S.phase = "end"; S.win = -1; S.note = top > 0 ? "لا فائز — النقاط اليدوية وحدها ما تصنع فائزًا بلا إجابة صحيحة" : "صفر للكل — لا فائز"; return; }
      S.tieTeams = E.length > 1 ? E : L;
      if (!tieQ()) { S.phase = "end"; S.win = -1; delete S.tieTeams; S.note = "خلصت أسئلة الحسم — تعادل"; return; }
      S.phase = "tie";
    }
    var api = {
      S: S, cell: cell, left: left, leaders: leaders, counted: counted,
      catLeft: function (c) { return S.cells.filter(function (x) { return x.c === c && !x.st; }).length; },
      open: function (i) {
        var c = S.cells[i]; if (S.phase !== "board" || !c || c.st) return { ok: false };
        /* سؤال انفتح وانقفل (رجوع) ثم انفتح: انشاف خلاص — الوسائل تنقفل عليه
           حتى ما يصير الرجوع وسيلة اطلاع قبل الدبل (6.2 منع استغلال رجوع) */
        var reopen = !!c.seen; c.seen = 1;
        S.phase = "q"; S.cur = { i: i, two: false, dbl: false, attempt: 1, sw: 0, reopen: reopen }; return { ok: true, id: c.id, reopen: reopen };
      },
      /* رجوع للّوحة لو انفتح السؤال بالغلط (قبل الكشف وبدون وسيلة ولا تبديل):
         مرة وحدة لكل فريق وبكلفة معلنة — السؤال انشاف، فالرجوع غير المحدود استكشاف للوحة كلها */
      canClose: function () { return S.phase === "q" && !S.cur.two && !S.cur.dbl && !S.cur.sw && S.returns[S.turn] > 0; },
      close: function () { if (!api.canClose()) return { ok: false }; S.returns[S.turn]--; S.phase = "board"; S.cur = null; return { ok: true, left: S.returns[S.turn] }; },
      canHelp: function (k) { return S.phase === "q" && !S.cur.reopen && S.helps.indexOf(k) >= 0 && !S.teams[S.turn].life[k] && !S.cur[k]; },
      help: function (k) { if (!api.canHelp(k)) return { ok: false }; S.teams[S.turn].life[k] = 1; S.cur[k] = true; return { ok: true }; },
      wrong: function () { if (S.phase !== "q" || !S.cur.two || S.cur.attempt !== 1) return { ok: false }; S.cur.attempt = 2; return { ok: true }; }, // «جاوب جوابين»: الأولى غلط
      /* بدّل السؤال: نفس الفئة والدرجة. free = صورة ما تحمّلت، ما ينحسب من الحد */
      canSwap: function (free) { return S.phase === "q" && (free || S.swaps[S.turn] > 0) && env.bank.choose(cell().c, cell().p, 1, used(), ban(), rnd).qs.length > 0; },
      swap: function (free) {
        if (S.phase !== "q" || (!free && S.swaps[S.turn] <= 0)) return { ok: false };
        var c = cell(), r = env.bank.choose(c.c, c.p, 1, used(), ban(), rnd, S.diff); if (!r.qs.length) return { ok: false, why: "none" };
        /* المحاولات ما تتجدد بالتبديل: غلطت بالأولى وبدّلت، الثانية هي أخيرتك.
           وقفل الوسائل كان على السؤال المرئي المرجوع منه؛ البديل ما انشاف،
           فتنفتح الوسائل عليه (مثل التبديل العادي ثم دبل) */
        S.out.push(c.id); fill(c, r.qs[0]); S.cur.sw++; S.cur.reopen = false; if (!free) S.swaps[S.turn]--;
        return { ok: true, id: c.id, old: r.old };
      },
      reveal: function () { if (S.phase === "tie" && !S.tie.rev) { S.tie.rev = true; return { ok: true }; } if (S.phase !== "q") return { ok: false }; S.phase = "a"; return { ok: true }; },
      /* تخطّي قبل الكشف: سؤال مكسور/مكرر/ما يناسب المجلس ما يفرض كشف جوابه.
         ينحسب جولة بلا نقاط ويمرّر الدور والخلية تنحرق (مو صيد مجاني)،
         والوسائل المستعملة عليه تبقى مستعملة. الحسم ما يتخطى قبل الكشف
         (صيد سؤال معروف) — طريقه «محد جاوب» بعد الكشف أو التعادل/الإحصاء. */
      skip: function () {
        if (S.phase !== "q") return { ok: false };
        var c = cell();
        S.log.push({ i: S.cur.i, t: -1, pts: 0, x2: false, turn: S.turn, cur: clone(S.cur), skip: true });
        c.st = 1; c.by = -1; S.turn = (S.turn + 1) % S.teams.length; S.cur = null; S.phase = "board"; if (!left()) finish();
        return { ok: true, skip: true, pts: 0, t: -1 };
      },
      /* مين جاوب صح؟ t = الفريق أو -1. مرة وحدة للسؤال، والدور دايماً للفريق اللي بعده */
      award: function (t) {
        if (t !== -1 && !S.teams[t]) return { ok: false };
        if (S.phase === "tie") {
          if (!S.tie.rev || (t >= 0 && leaders().indexOf(t) < 0)) return { ok: false };
          /* الحسم للفوز بس: pts=0 دايمًا، لكن الإجابة الصحيحة تنحسب «صح» (correct + إحصاء) */
          if (t >= 0) { S.win = t; S.phase = "end"; S.tie.won = t; S.teams[t].correct++; } else if (!tieQ()) { S.phase = "end"; S.win = -1; S.note = "خلصت أسئلة الحسم — تعادل"; }
          return { ok: true, tie: true, pts: 0, t: t };
        }
        if (S.phase !== "a") return { ok: false };
        var c = cell(), x2 = t >= 0 && S.cur.dbl && t === S.turn, pts = t < 0 ? 0 : c.p * (x2 ? 2 : 1);
        S.log.push({ i: S.cur.i, t: t, pts: pts, x2: x2, turn: S.turn, cur: clone(S.cur) });
        c.st = 1; c.by = t; if (t >= 0) { S.teams[t].score += pts; S.teams[t].correct++; }
        S.turn = (S.turn + 1) % S.teams.length; S.cur = null; S.phase = "board"; if (!left()) finish();
        return { ok: true, pts: pts, x2: x2, t: t };
      },
      /* تراجع: يرجّع النقاط والدور والدبل، ويرجع لشاشة الإجابة نفسها */
      canUndo: function () { return S.log.length > 0 && ["board", "tie", "end"].indexOf(S.phase) >= 0; },
      undo: function () {
        if (!api.canUndo()) return { ok: false };
        var e = S.log.pop(), c = S.cells[e.i]; c.st = 0; c.by = -1;
        if (e.t >= 0) { S.teams[e.t].score = Math.max(0, S.teams[e.t].score - e.pts); S.teams[e.t].correct--; }
        if (S.tie && S.tie.won != null && S.teams[S.tie.won]) S.teams[S.tie.won].correct = Math.max(0, S.teams[S.tie.won].correct - 1); // «صح» الحسم تتراجع معه
        S.turn = e.turn; S.cur = e.cur; S.phase = e.skip ? "q" : "a"; S.tie = null; S.win = null; delete S.tieTeams; delete S.note; delete S.noRound; return { ok: true }; // تراجع التخطي يرجع للسؤال بلا كشف جوابه
      },
      /* لا تعديل بعد إعلان النتيجة أو أثناء الحسم: كان يغيّر النقاط بعد
         النهاية ويبقى الفائز المعلن على حاله (نقاط بلا فائز مطابق)،
         وتصحيح آخر سؤال طريقه التراجع لا التعديل */
      adjust: function (t, d) { if (!S.teams[t] || !isFinite(d) || S.phase === "end" || S.phase === "tie") return { ok: false }; S.teams[t].score = Math.max(0, S.teams[t].score + Math.round(d)); return { ok: true }; },
      tieSet: function (win, note) { if (S.phase !== "tie" || (win >= 0 && leaders().indexOf(win) < 0)) return { ok: false }; S.phase = "end"; S.win = win; S.note = note || ""; return { ok: true }; }, // «نخليها تعادل» أو بالإحصاء
      stop: function () { if (S.phase === "end") return { ok: false }; finish(true); return { ok: true }; },
      stats: function () {
        var z = function (v) { return S.teams.map(function () { return v; }); }, streak = z(0), run = z(0), best = z(null), x2 = z(0);
        S.log.forEach(function (e) { S.teams.forEach(function (_, t) { if (e.t !== t) { run[t] = 0; return; } streak[t] = Math.max(streak[t], ++run[t]); if (!best[t] || e.pts > best[t].pts) best[t] = { pts: e.pts, c: S.cells[e.i].c, x2: e.x2 }; if (e.x2) x2[t]++; }); });
        var tieWon = S.tie && S.tie.won != null ? S.tie.won : -1;
        return { streak: streak, best: best, x2: x2, correct: S.teams.map(function (t) { return t.correct; }), tieWon: tieWon, tiePts: 0, swapsLeft: S.swaps.slice(), returnsLeft: S.returns.slice(), counted: S.log.length, none: S.cells.filter(function (c) { return !c.st || c.by < 0; }).length };
      }
    };
    return api;
  }

  /* حفظ سليم؟ (قبل «نكمل اللعبة؟») */
  function valid(S) {
    return !!S && S.v === 2 && LENS.indexOf(S.len) >= 0 && Array.isArray(S.cells) && S.cells.length === S.len && Array.isArray(S.cats) && S.cats.length === CATS && Array.isArray(S.teams) && S.teams.length >= 2 && S.teams.length <= 4 &&
      S.turn >= 0 && S.turn < S.teams.length && Array.isArray(S.log) && Array.isArray(S.out) && ["board", "q", "a", "tie", "end"].indexOf(S.phase) >= 0 && ((S.phase !== "q" && S.phase !== "a") || !!(S.cur && S.cells[S.cur.i] && !S.cells[S.cur.i].st)) && (S.phase !== "tie" || !!S.tie);
  }

  var api = { GRADES: GRADES, NAME: NAME, CATS: CATS, LENS: LENS, SWAPS: SWAPS, RETURNS: RETURNS, HELPS: HELPS, norm: norm, grade: grade, sub: sub, needsReview: needsReview, Bank: Bank, Draft: Draft, quota: quota, newGame: newGame, Game: Game, valid: valid, shuffle: shuffle };
  root.SJ_CORE = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
