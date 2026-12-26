/* «سين جيم» — المنطق فقط (بدون واجهة): بناء اللوحة، الأدوار، النقاط، وسائل المساعدة، الإحصاءات.
   الواجهة في seenjeem-tv.js وجوال المتحكم في seenjeem-phone.js. يعمل في المتصفح وفي Node للاختبار. */
(function (root) {
  "use strict";
  var ROWS = [200, 200, 400, 400, 600, 600];
  var LIFE = ["two", "dbl"];
  var LIFE_NAME = { two: "جاوب جوابين", call: "اتصال بصديق", dbl: "دبل النقاط" };

  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  /* صعوبة فرعية داخل الدرجة (نفس حقل d بالنسخة الجديدة): 1 أسهلها، 3 أصعبها، بلا d = 2 */
  function sub(q) { var d = q && +q.d; return d === 1 || d === 3 ? d : 2; }
  function byDiff(diff, pool) { return function (a, b) { return diff === "hard" ? (sub(b) - sub(a)) || (pool.indexOf(b) - pool.indexOf(a)) : (sub(a) - sub(b)) || (pool.indexOf(a) - pool.indexOf(b)); }; }

  /* يختار سؤالين لكل (فئة، قيمة). difficulty: mix | easy | hard
     used: خريطة بالأسئلة التي لُعبت في مباريات سابقة (نفضّل غيرها). extra: أسئلة مضافة من المستخدم. */
  function buildBoard(data, cats, difficulty, used, extra, rnd) {
    rnd = rnd || Math.random; used = used || {}; extra = extra || [];
    var all = data.questions.concat(extra), cells = [];
    cats.forEach(function (cid) {
      [200, 400, 600].forEach(function (p) {
        var pool = all.filter(function (q) { return q.c === cid && q.p === p; });
        var SEEN = root.ALAAB_SEEN;
        var seenQ = function (q) { return SEEN && (SEEN.isSeen(q.a) || SEEN.isSeenQ(q.q)); };
        var fresh = pool.filter(function (q) { return !used[q.id] && !seenQ(q); });
        var old = pool.filter(function (q) { return used[q.id] || seenQ(q); });
        var pick;
        if (difficulty === "easy" || difficulty === "hard") {
          // «أسهل/أصعب» بالصعوبة الفرعية d داخل الدرجة (الجديد أولًا ثم المعاد)، لا بموضع المصدر
          pick = fresh.slice().sort(byDiff(difficulty, pool)).concat(old.slice().sort(byDiff(difficulty, pool))).slice(0, 2);
        } else if (fresh.length >= 2) {
          pick = shuffle(fresh, rnd).slice(0, 2);
        } else {
          /* استنفاد: الأقدم مشاهدةً أولًا (نافذة الثلث الأقدم) لا أيّ معادٍ عشوائيًا */
          var at = function (q) { return SEEN ? Math.max(SEEN.atKey(SEEN.norm(q.a)), SEEN.atKey("q:" + SEEN.norm(q.q))) : 0; };
          var win = old.slice().sort(function (a, b) { return at(a) - at(b); })
            .slice(0, Math.max(2 - fresh.length, Math.ceil(old.length / 3)));
          pick = fresh.concat(shuffle(win, rnd)).slice(0, 2);
        }
        pick = shuffle(pick, rnd);
        pick.forEach(function (q) { cells.push({ id: q.id, c: cid, p: p, q: q.q, a: q.a, st: 0, by: -1 }); });
      });
    });
    // الترتيب: عمود لكل فئة، 6 صفوف حسب القيمة
    var out = [];
    cats.forEach(function (cid, ci) { cells.filter(function (x) { return x.c === cid; }).sort(function (a, b) { return a.p - b.p; }).forEach(function (x) { out.push(x); }); });
    return out;
  }

  function newState(opts, data, used, extra, rnd) {
    var o = opts || {};
    function team(n, d) { return { name: String(n || d).slice(0, 18), score: 0, correct: 0, life: { two: 0, call: 0, dbl: 0 } }; }
    // من 2 إلى 4 فرق (names)، أو n0/n1 للتوافق مع القديم. 36 سؤالاً تنقسم بالتساوي على 2 و3 و4
    var DN = ["الفريق الأول", "الفريق الثاني", "الفريق الثالث", "الفريق الرابع"];
    var names = Array.isArray(o.names) && o.names.length >= 2 ? o.names.slice(0, 4) : [o.n0, o.n1];
    return {
      /* بادئ عشوائي مثل الجديدة (كان فريق 0 دائمًا يأخذ أول اختيار وزيادة الأدوار) */
      v: 1, teams: names.map(function (n, i) { return team(n, DN[i]); }), turn: Math.floor((rnd || Math.random)() * names.length), cats: o.cats.slice(),
      swaps: names.map(function () { return 1; }), returns: names.map(function () { return 1; }), out: [],
      time: o.time || 30, diff: o.diff || "mix", phase: "board", cur: null, log: [],
      cells: buildBoard(data, o.cats, o.diff || "mix", used, extra, rnd), startedAt: Date.now()
    };
  }

  function Game(state, env) { // env اختياري للتبديل: {data, used, extra, rnd}
    var S = state;
    if (!Array.isArray(S.swaps)) S.swaps = S.teams.map(function () { return 1; });
    if (!Array.isArray(S.returns)) S.returns = S.teams.map(function () { return 1; });
    if (!Array.isArray(S.out)) S.out = [];
    function remaining() { return S.cells.filter(function (c) { return !c.st; }).length; }
    function finish() { S.phase = "end"; S.cur = null; S.endedAt = Date.now(); }
    var api = {
      state: S,
      remaining: remaining,
      pick: function (i) {
        var c = S.cells[i];
        if (S.phase !== "board" || !c || c.st) return { ok: false };
        var reopen = !!c.seen; c.seen = 1; // انشاف قبل الرجوع: الوسائل تنقفل عليه (مثل الجديدة)
        S.phase = "q"; S.cur = { i: i, revealed: false, attempt: 1, twoBy: -1, dblBy: -1, callUsed: false, sw: 0, reopen: reopen };
        return { ok: true };
      },
      /* تبديل السؤال: مرة لكل فريق، نفس الفئة والقيمة، والمحاولات ما تتجدد (مثل الجديدة) */
      canSwap: function () {
        if (S.phase !== "q" || !S.cur || S.cur.revealed || S.swaps[S.turn] <= 0 || !env || !env.data) return false;
        var c = S.cells[S.cur.i], ban = {}; S.cells.forEach(function (x) { ban[x.id] = 1; }); S.out.forEach(function (id) { ban[id] = 1; });
        return env.data.questions.concat(env.extra || []).some(function (q) { return q.c === c.c && q.p === c.p && !ban[q.id] && q.q && q.a; });
      },
      swap: function () {
        if (!api.canSwap()) return { ok: false };
        var c = S.cells[S.cur.i], ban = {}, used = (env && env.used) || {}, rnd = (env && env.rnd) || Math.random;
        S.cells.forEach(function (x) { ban[x.id] = 1; }); S.out.forEach(function (id) { ban[id] = 1; });
        var pool = env.data.questions.concat(env.extra || []).filter(function (q) { return q.c === c.c && q.p === c.p && !ban[q.id] && q.q && q.a; });
        var fresh = pool.filter(function (q) { return !used[q.id]; }), cand = fresh.length ? fresh : pool;
        var q = S.diff === "easy" || S.diff === "hard" ? cand.slice().sort(byDiff(S.diff, pool))[0] : shuffle(cand, rnd)[0];
        // البديل ما انشاف: قفل وسائل السؤال المرجوع منه ما ينتقل له (مثل الجديدة)
        S.out.push(c.id); c.id = q.id; c.q = q.q; c.a = q.a; S.cur.sw = (S.cur.sw || 0) + 1; S.cur.reopen = false; S.swaps[S.turn]--;
        return { ok: true, id: c.id };
      },
      lifeLeft: function (team) { if (!S.teams[team] || team !== Math.floor(team)) return []; return LIFE.filter(function (k) { return !S.teams[team].life[k]; }); },
      canUse: function (kind) {
        var cur = S.cur; if (S.phase !== "q" || !cur || cur.revealed || cur.reopen || LIFE.indexOf(kind) < 0) return false;
        if (S.teams[S.turn].life[kind]) return false;
        if (kind === "two") return cur.twoBy < 0;
        if (kind === "dbl") return cur.dblBy < 0;
        if (kind === "call") return !cur.callUsed;
        return false;
      },
      useLife: function (kind) {
        if (LIFE.indexOf(kind) < 0 || !api.canUse(kind)) return { ok: false };
        var t = S.turn; S.teams[t].life[kind] = 1;
        if (kind === "two") S.cur.twoBy = t; else if (kind === "dbl") S.cur.dblBy = t; else S.cur.callUsed = true;
        return { ok: true, kind: kind, team: t };
      },
      // المحاولة الأولى خاطئة مع «جاوب جوابين» → المحاولة الثانية
      wrongAttempt: function () {
        var cur = S.cur; if (S.phase !== "q" || !cur || cur.revealed || cur.twoBy < 0 || cur.attempt !== 1) return { ok: false };
        cur.attempt = 2; return { ok: true };
      },
      reveal: function () { if (S.phase !== "q" || !S.cur || S.cur.revealed) return { ok: false }; S.cur.revealed = true; if (root.ALAAB_SEEN) { ALAAB_SEEN.mark(S.cells[S.cur.i].a); ALAAB_SEEN.markQ(S.cells[S.cur.i].q); } return { ok: true }; },
      // team: 0 | 1 | -1 (لا أحد). لا تُحتسب النقاط إلا مرة واحدة للسؤال.
      award: function (team) {
        var cur = S.cur; if (S.phase !== "q" || !cur || !cur.revealed) return { ok: false };
        if (team !== -1 && !(team >= 0 && team < S.teams.length && team === Math.floor(team))) return { ok: false };
        var c = S.cells[cur.i]; if (c.st) return { ok: false };
        c.st = 1; c.by = team;
        var pts = 0, dbl = false;
        if (team >= 0) { dbl = cur.dblBy === team; pts = c.p * (dbl ? 2 : 1); S.teams[team].score += pts; S.teams[team].correct++; }
        S.log.push({ i: cur.i, c: c.c, p: c.p, team: team, pts: pts, dbl: cur.dblBy >= 0, dblWon: dbl, asked: S.turn, two: cur.twoBy >= 0, call: cur.callUsed });
        S.turn = (S.turn + 1) % S.teams.length; S.cur = null; S.phase = "board";
        if (!remaining()) finish();
        return { ok: true, pts: pts, dbl: dbl, team: team };
      },
      // عودة للّوحة بدون احتساب: مرة وحدة لكل فريق بكلفة معلنة (الرجوع المجاني استكشاف للوحة)
      canCancel: function () { var cur = S.cur; return S.phase === "q" && !!cur && !cur.revealed && cur.twoBy < 0 && cur.dblBy < 0 && !cur.callUsed && !cur.sw && S.returns[S.turn] > 0; },
      cancel: function () {
        if (!api.canCancel()) return { ok: false };
        S.returns[S.turn]--; S.cur = null; S.phase = "board"; return { ok: true, left: S.returns[S.turn] };
      },
      // تراجع عن آخر فائز: يرجّع الخلية والنقاط والدور ووسائل المساعدة المستخدمة في ذلك السؤال
      undo: function () {
        if (S.phase === "q" || !S.log.length) return { ok: false };
        var e = S.log.pop(), c = S.cells[e.i]; c.st = 0; delete c.by;
        if (e.team >= 0 && S.teams[e.team]) { var t = S.teams[e.team]; t.score = Math.max(0, t.score - e.pts); t.correct = Math.max(0, t.correct - 1); }
        var a = S.teams[e.asked]; if (a) { if (e.two) a.life.two = 0; if (e.dbl) a.life.dbl = 0; if (e.call) a.life.call = 0; }
        S.turn = e.asked; S.cur = null; S.phase = "board"; delete S.endedAt;
        return { ok: true, entry: e };
      },
      // تعديل يدوي لنقاط فريق (حد أدنى صفر)
      adjust: function (team, d) {
        if (!(team >= 0 && team < S.teams.length && team === Math.floor(team)) || !isFinite(d)) return { ok: false };
        S.teams[team].score = Math.max(0, S.teams[team].score + Math.round(d)); return { ok: true, score: S.teams[team].score };
      },
      end: function () { finish(); },
      // -1 = تعادل على المركز الأول
      winner: function () { var L = api.leaders(); return L.length === 1 && S.teams[L[0]].score > 0 ? L[0] : -1; },
      /* (2.10 عدالة) مثل الجديدة: قمة موجبة بلا أي إجابة صحيحة (تعديل يدوي وحده) ما تتوج أحدًا،
         والمتعادل اليدوي ما يدخل الحسم مع مجاوب. صفر الكل يبقى قادةً لحسم اللوحة الكاملة. */
      leaders: function () { var sc = S.teams.map(function (t) { return t.score; }), top = Math.max.apply(null, sc), L = sc.map(function (x, i) { return x === top ? i : -1; }).filter(function (i) { return i >= 0; }); if (!(top > 0)) return L; return L.filter(function (i) { return S.teams[i].correct > 0; }); },
      stats: function () {
        var T = S.teams, unanswered = S.cells.filter(function (c) { return !c.st || c.by < 0; }).length, idx = T.map(function (x, i) { return i; });
        var z = function (v) { return T.map(function () { return v; }); };
        var best = z(null), streak = z(0), run = z(0), dblWins = z(0), lifeUsed = z(0);
        S.log.forEach(function (e) {
          idx.forEach(function (t) {
            if (e.team === t) { run[t]++; streak[t] = Math.max(streak[t], run[t]); if (!best[t] || e.pts > best[t].pts) best[t] = e; if (e.dblWon) dblWins[t]++; } else run[t] = 0;
          });
        });
        idx.forEach(function (t) { lifeUsed[t] = LIFE.filter(function (k) { return T[t].life[k]; }).length; });
        var tieWon = S.tieRes && S.tieRes.pts === 0 && S.tieRes.win >= 0 ? S.tieRes.win : -1;
        return { scores: T.map(function (t) { return t.score; }), correct: T.map(function (t) { return t.correct; }), unanswered: unanswered, best: best, streak: streak, dblWins: dblWins, lifeUsed: lifeUsed, winner: api.winner(), tieWon: tieWon, tiePts: 0, swapsLeft: S.swaps.slice(), returnsLeft: S.returns.slice() };
      }
    };
    return api;
  }

  function validState(s) {
    return !!s && s.v === 1 && Array.isArray(s.teams) && s.teams.length >= 2 && s.teams.length <= 4 && Array.isArray(s.cells) && s.cells.length === 36 && ["board", "q", "end"].indexOf(s.phase) >= 0 && s.turn >= 0 && s.turn < s.teams.length;
  }

  var api = { ROWS: ROWS, LIFE: LIFE, LIFE_NAME: LIFE_NAME, buildBoard: buildBoard, newState: newState, Game: Game, validState: validState, shuffle: shuffle, sub: sub };
  root.SJ_ENGINE = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
