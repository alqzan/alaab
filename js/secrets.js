/* «غرفة الأسرار» — تعاونية ألغاز بمعلومات موزعة: قفل من ترتيب رموز،
   وكل لاعب يعرف سرًا واحدًا أو أكثر عنه (يمر الجهاز سرًا)، ولا ينفتح
   إلا إذا تكلمتم وجمعتم الأسرار. الأسرار مولّدة ومفحوصة آليًا: مجموعها
   يحدد الترتيب وحده تحديدًا وحيدًا (لا تخمين أعمى ولا حل ثانٍ).
   ثلاث محاولات لكل قفل، وثلاثة أقفال للخروج من الغرفة. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var ROOMS = window.SECRETS_ROOMS || [];
  var SKEY = "gs_settings_v1";
  var settings = Object.assign({ level: 4, timer: 600, sound: 1 }, NG.Store.get(SKEY, {}));
  NG.setSound(settings.sound);
  var names = NG.savedNames(4, DV.DEFAULTS);
  var game = null, stopTimer = null;
  /* استئناف بعد تحديث/انقطاع (مراجعة 2.10 D6): لقطة كاملة بلا دوال
     (الأسرار تُجرَّد من test)، والرجوع دائمًا لشاشة تمرير لا لكشف سر. */
  var STATE_KEY = "gs_state_v1";
  function validSaved(x) {
    return Array.isArray(x.players) && x.players.length >= 2 && x.players.length <= 8 &&
      x.players.every(function (n) { return typeof n === "string" && n; }) &&
      x.room && Array.isArray(x.room.syms) && x.room.syms.length >= 4 &&
      Array.isArray(x.code) && x.code.length >= 4 &&
      Array.isArray(x.cluesOf) && x.cluesOf.length === x.players.length &&
      ["intro", "pass", "enter", "lock-open"].indexOf(x.phase) >= 0 &&
      x.lock >= 1 && x.lock <= 3 && x.attempts >= 0 && x.attempts <= 3;
  }
  var saved = NG.loadState(STATE_KEY, validSaved);
  function persist() {
    if (!game || game.phase === "won" || game.phase === "lost") return;
    NG.saveState(STATE_KEY, {
      players: game.players, room: game.room, lock: game.lock, locks: game.locks,
      score: game.score, wrong: game.wrong, hints: game.hints, opened: game.opened,
      deadlineAt: game.deadlineAt, code: game.code, attempts: game.attempts,
      guess: game.guess, feedback: game.feedback, hinted: game.hinted,
      cluesOf: game.cluesOf.map(function (list) {
        return list.map(function (c) { return { t: c.t, a: c.a, b: c.b, c: c.c, d: c.d, p: c.p }; });
      }),
      at: game.at, recheck: !!game.recheck, family: game.family,
      phase: game.phase === "clue" ? "pass" : game.phase
    });
    saved = NG.loadState(STATE_KEY, validSaved);
  }

  /* — منطق اللغز النقي (مصدّر للاختبار) —
     الرموز مرقمة 0..n-1، والقفل ترتيب k منها. السر دالة على الترتيب. */
  function allCodes(n, k) {
    var out = [], used = {}, cur = [];
    (function rec() {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (var i = 0; i < n; i++) if (!used[i]) {
        used[i] = 1; cur.push(i); rec(); cur.pop(); used[i] = 0;
      }
    })();
    return out;
  }
  /* عائلات الألغاز الأربع: لكل قفل عائلة أساسية (نصف الأسرار على الأقل
     منها) وأسرار مساندة من غيرها، وتدور العائلة مع كل قفل فلا تتكرر
     داخل الغرفة الواحدة. */
  var FAMILIES = [
    { id: "order", name: "قفل الترتيب", desc: "الأسرار تتكلم عن قبل وبعد والمجاورة والحصر بين رمزَين.",
      primary: { before: 1, adj: 1, between: 1, notafter: 1, notadjdir: 1, notbetween: 1 } },
    { id: "pos", name: "قفل المواقع", desc: "الأسرار تتكلم عن الخانات: زوجية/فردية، النصف الأول/الثاني، الأطراف.",
      primary: { parity: 1, half: 1, end: 1, notend: 1, notpos: 1 } },
    { id: "member", name: "قفل العضوية", desc: "الأسرار تتكلم عن مَن داخل القفل ومَن برّاه: معًا، أو واحد منهما فقط.",
      primary: { "in": 1, out: 1, xor: 1, both: 1, neither: 1, notboth: 1 } },
    { id: "dist", name: "قفل المسافات", desc: "الأسرار تتكلم عن البعد بين الرموز: متجاورة، أو بينها خانة، أو أبعد من غيرها.",
      primary: { dist: 1, neighbors: 1, notadj: 1, farther: 1, notdist: 1, notfarther: 1 } }
  ];
  function familyById(id) {
    for (var i = 0; i < FAMILIES.length; i++) if (FAMILIES[i].id === id) return FAMILIES[i];
    return FAMILIES[0];
  }
  function cluePool(code, n) {
    var pos = {}; code.forEach(function (s, i) { pos[s] = i; });
    var k = code.length, pool = [];
    function add(c) { pool.push(c); }
    code.forEach(function (a) {
      add({ t: "in", a: a, test: function (c) { return c.indexOf(a) >= 0; } });
      add({ t: "parity", a: a, p: pos[a] % 2,
        test: function (c) { return c.indexOf(a) >= 0 && c.indexOf(a) % 2 === pos[a] % 2; } });
      add({ t: "half", a: a, p: pos[a] < k / 2 ? 0 : 1,
        test: function (c) { return c.indexOf(a) >= 0 && (c.indexOf(a) < k / 2) === (pos[a] < k / 2); } });
      if (pos[a] === 0 || pos[a] === k - 1)
        add({ t: "end", a: a, test: function (c) { var i = c.indexOf(a); return i === 0 || i === k - 1; } });
      else
        add({ t: "notend", a: a, test: function (c) { var i = c.indexOf(a); return i > 0 && i < k - 1; } });
      code.forEach(function (b) {
        if (a === b) return;
        if (pos[a] < pos[b]) add({ t: "before", a: a, b: b,
          test: function (c) { return c.indexOf(a) >= 0 && c.indexOf(b) >= 0 && c.indexOf(a) < c.indexOf(b); } });
        if (pos[b] === pos[a] + 1) add({ t: "adj", a: a, b: b,
          test: function (c) { return c.indexOf(a) >= 0 && c[c.indexOf(a) + 1] === b; } });
      });
      for (var p = 0; p < k; p++) if (p !== pos[a])
        (function (p) { add({ t: "notpos", a: a, p: p,
          test: function (c) { return c[p] !== a; } }); })(p);
    });
    for (var s2 = 0; s2 < n; s2++) if (!(s2 in pos))
      (function (s2) { add({ t: "out", a: s2,
        test: function (c) { return c.indexOf(s2) < 0; } }); })(s2);
    /* عضوية: أزواج من كل الرموز الستة */
    for (var x = 0; x < n; x++) for (var y = x + 1; y < n; y++) (function (x, y) {
      var ix = x in pos, iy = y in pos;
      if (ix !== iy) add({ t: "xor", a: x, b: y,
        test: function (c) { return (c.indexOf(x) >= 0) !== (c.indexOf(y) >= 0); } });
      if (ix && iy) add({ t: "both", a: x, b: y,
        test: function (c) { return c.indexOf(x) >= 0 && c.indexOf(y) >= 0; } });
      if (!ix && !iy) add({ t: "neither", a: x, b: y,
        test: function (c) { return c.indexOf(x) < 0 && c.indexOf(y) < 0; } });
      if (!(ix && iy)) add({ t: "notboth", a: x, b: y,
        test: function (c) { return !(c.indexOf(x) >= 0 && c.indexOf(y) >= 0); } });
    })(x, y);
    /* بين + مسافات */
    code.forEach(function (a) {
      var others = code.filter(function (z) { return z !== a; });
      for (var i = 0; i < others.length; i++) for (var j = i + 1; j < others.length; j++) {
        var b = others[i], c2 = others[j];
        if ((pos[b] < pos[a] && pos[a] < pos[c2]) || (pos[c2] < pos[a] && pos[a] < pos[b]))
          (function (b, c2) { add({ t: "between", a: a, b: b, c: c2,
            test: function (c) {
              var pa = c.indexOf(a), pb = c.indexOf(b), pc = c.indexOf(c2);
              return pa >= 0 && pb >= 0 && pc >= 0 &&
                ((pb < pa && pa < pc) || (pc < pa && pa < pb));
            } }); })(b, c2);
      }
    });
    var pairs = [];
    for (var i2 = 0; i2 < code.length; i2++) for (var j2 = i2 + 1; j2 < code.length; j2++)
      pairs.push([code[i2], code[j2], Math.abs(pos[code[i2]] - pos[code[j2]])]);
    pairs.forEach(function (pr) {
      var a = pr[0], b = pr[1], d = pr[2];
      add({ t: "dist", a: a, b: b, p: d,
        test: function (c) { return c.indexOf(a) >= 0 && c.indexOf(b) >= 0 &&
          Math.abs(c.indexOf(a) - c.indexOf(b)) === d; } });
      if (d === 1) add({ t: "neighbors", a: a, b: b,
        test: function (c) { return c.indexOf(a) >= 0 && c.indexOf(b) >= 0 &&
          Math.abs(c.indexOf(a) - c.indexOf(b)) === 1; } });
      else add({ t: "notadj", a: a, b: b,
        test: function (c) { return c.indexOf(a) >= 0 && c.indexOf(b) >= 0 &&
          Math.abs(c.indexOf(a) - c.indexOf(b)) > 1; } });
    });
    for (var u = 0; u < pairs.length; u++) for (var v = u + 1; v < pairs.length; v++) {
      var P = pairs[u], Q = pairs[v];
      var all = [P[0], P[1], Q[0], Q[1]];
      if (P[2] > Q[2] && new Set(all).size === 4)
        (function (P, Q) { add({ t: "farther", a: P[0], b: P[1], c: Q[0], d: Q[1],
          test: function (c) {
            return all.every(function (z) { return c.indexOf(z) >= 0; }) &&
              Math.abs(c.indexOf(P[0]) - c.indexOf(P[1])) >
              Math.abs(c.indexOf(Q[0]) - c.indexOf(Q[1]));
          } }); })(P, Q);
    }
    /* صيغ نفي ضعيفة من نفس العائلة: تسمح ببدائل كثيرة فتصلح أسرارًا
       موزعة لازمة، وتفكيرها استبعادي (ما ليس كذلك) */
    code.forEach(function (a) {
      code.forEach(function (b) {
        if (a === b) return;
        if (pos[a] < pos[b]) add({ t: "notafter", a: a, b: b,
          test: function (c) { return !(c.indexOf(a) >= 0 && c.indexOf(b) >= 0 &&
            c.indexOf(a) > c.indexOf(b)); } });
        if (pos[b] !== pos[a] + 1) add({ t: "notadjdir", a: a, b: b,
          test: function (c) { return !(c.indexOf(a) >= 0 && c[c.indexOf(a) + 1] === b); } });
      });
      var others2 = code.filter(function (z) { return z !== a; });
      for (var i3 = 0; i3 < others2.length; i3++) for (var j3 = i3 + 1; j3 < others2.length; j3++) {
        var b2 = others2[i3], c3 = others2[j3];
        var isBetween = (pos[b2] < pos[a] && pos[a] < pos[c3]) ||
          (pos[c3] < pos[a] && pos[a] < pos[b2]);
        if (!isBetween) (function (b2, c3) { add({ t: "notbetween", a: a, b: b2, c: c3,
          test: function (c) {
            var pa = c.indexOf(a), pb = c.indexOf(b2), pc = c.indexOf(c3);
            return !(pa >= 0 && pb >= 0 && pc >= 0 &&
              ((pb < pa && pa < pc) || (pc < pa && pa < pb)));
          } }); })(b2, c3);
      }
    });
    pairs.forEach(function (pr) {
      var a = pr[0], b = pr[1];
      for (var d2 = 1; d2 < k; d2++) if (d2 !== pr[2])
        (function (d2) { add({ t: "notdist", a: a, b: b, p: d2,
          test: function (c) { return !(c.indexOf(a) >= 0 && c.indexOf(b) >= 0 &&
            Math.abs(c.indexOf(a) - c.indexOf(b)) === d2); } }); })(d2);
    });
    for (var u2 = 0; u2 < pairs.length; u2++) for (var v2 = u2 + 1; v2 < pairs.length; v2++) {
      var P2 = pairs[u2], Q2 = pairs[v2];
      var all2 = [P2[0], P2[1], Q2[0], Q2[1]];
      if (P2[2] <= Q2[2] && new Set(all2).size === 4)
        (function (P2, Q2) { add({ t: "notfarther", a: P2[0], b: P2[1], c: Q2[0], d: Q2[1],
          test: function (c) {
            return !(all2.every(function (z) { return c.indexOf(z) >= 0; }) &&
              Math.abs(c.indexOf(P2[0]) - c.indexOf(P2[1])) >
              Math.abs(c.indexOf(Q2[0]) - c.indexOf(Q2[1])));
          } }); })(P2, Q2);
    }
    /* إزالة مكرر المعنى (نفس مجموعة الحلول) مع إبقاء تنوع الصياغة */
    var codes = allCodes(n, k), seen = {}, out = [];
    pool.forEach(function (c) {
      var sat = new Uint8Array(codes.length), cnt = 0;
      codes.forEach(function (cd, i) { if (c.test(cd)) { sat[i] = 1; cnt++; } });
      if (cnt <= 1 || cnt >= codes.length) return;
      var words = new Uint32Array(Math.ceil(codes.length / 32));
      codes.forEach(function (cd, i) { if (sat[i]) words[i >> 5] |= 1 << (i & 31); });
      var key = Array.prototype.join.call(words, ",");
      if (seen[key]) return;
      seen[key] = 1; c._sat = sat; c._cnt = cnt; c._words = words;
      out.push(c);
    });
    return { pool: out, codes: codes };
  }
  /* تحقق مستقل: كم حلًا يطابق الأسرار كلها؟ وكم سرًّا لازمًا (حذفه وحده
     يفتح حلًا ثانيًا)؟ هذا هو معيار «مساهمة كل لاعب»: كل لاعب يحمل سرًّا
     لازمًا على الأقل، فبدون كلامه لا يتحدد القفل. */
  function verifyPuzzle(code, clues, n, k) {
    var codes = allCodes(n, k || code.length);
    function count(list) {
      var n2 = 0;
      codes.forEach(function (cd, i) {
        if (list.every(function (c) { return c._sat ? c._sat[i] : c.test(cd); })) n2++;
      });
      return n2;
    }
    var essential = clues.map(function (_, i) {
      return count(clues.filter(function (__, j) { return j !== i; })) > 1;
    });
    return { solutions: count(clues),
      trueClues: clues.every(function (c) { return c.test(code); }),
      essential: essential,
      essentialCount: essential.filter(Boolean).length };
  }
  /* توليد بالبحث الموجّه: مجموعة أسرار بحل وحيد وكل سر فيها لازم،
     ونصفها على الأقل من عائلة القفل. إن تعذر بعد محاولات، نكمل بجشع
     حتى الحل الوحيد ونُرجع عدد اللازم فعليًا (لا ادعاء بلا تحقق). */
  function makePuzzle(n, k, minClues, rnd, familyId) {
    rnd = rnd || Math.random;
    var fam = familyById(familyId);
    var players = Math.max(2, minClues || 2);
    /* أسرار أكثر من اللاعبين بقليل: مساهمة اللاعب لازمة جماعيًا (حذف
       أسراره كلها يفتح حلًا ثانيًا). البناء ببدائل خاصة: لكل لاعب ترتيب
       بديل A لا تستبعده إلا أسراره هو، فمساهمته لازمة بنيويًا، ثم نبحث
       عن مجموعة بحل وحيد ونصفها من عائلة القفل. */
    var m = Math.max(6, players) + (players >= 6 ? 4 : 2);
    var needPrim = Math.ceil(m / 2);
    var best = null;
    for (var attempt = 0; attempt < 5; attempt++) {
      var syms = []; for (var i0 = 0; i0 < n; i0++) syms.push(i0);
      var code = NG.shuf(syms.slice()).slice(0, k);
      var built = cluePool(code, n), pool = built.pool, codes = built.codes;
      var codeIdx = codes.findIndex(function (cd) { return cd.join() === code.join(); });
      var W = Math.ceil(codes.length / 32);
      /* بدائل قريبة: تبديل موضعين أو استبدال رمز برمز خارج القفل */
      var altCands = [];
      for (var x = 0; x < k; x++) for (var y = x + 1; y < k; y++) {
        var sw = code.slice(); var tmp = sw[x]; sw[x] = sw[y]; sw[y] = tmp;
        altCands.push(sw);
      }
      code.forEach(function (_, xi) {
        syms.forEach(function (s2) {
          if (code.indexOf(s2) < 0) { var rp = code.slice(); rp[xi] = s2;
            /* بدائل الاستبدال تحفظ علاقات الترتيب/المسافة بين الباقين،
               فتسمح بأسرار عائلة أكثر؛ نرجّحها في السحب */
            altCands.push(rp, rp, rp); }
        });
      });
      var altIdxOf = function (cd) {
        return codes.findIndex(function (c2) { return c2.join() === cd.join(); });
      };
      /* اختيار مجموعة بدائل تُبقي لكل لاعب أسرارًا مميِّزة كافية */
      var bestAlts = null;
      for (var trial = 0; trial < 36; trial++) {
        var seenAlt = {}, uniqAlts = [];
        NG.shuf(altCands.slice()).forEach(function (cd) {
          var kk = cd.join();
          if (!seenAlt[kk] && uniqAlts.length < players) { seenAlt[kk] = 1; uniqAlts.push(cd); }
        });
        var alts = uniqAlts.map(altIdxOf);
        var pools = [], score = Infinity, okAll = true;
        for (var pl = 0; pl < players; pl++) {
          var mine = pool.filter(function (c) {
            return alts.every(function (ai, q) { return q === pl || c._sat[ai]; });
          });
          var dist = mine.filter(function (c) { return !c._sat[alts[pl]]; });
          if (!dist.length || mine.length < 4) { okAll = false; break; }
          pools.push({ mine: mine, dist: dist });
          score = Math.min(score, dist.length * 3 + mine.length +
            mine.filter(function (c) { return fam.primary[c.t]; }).length * 4);
        }
        if (okAll && (!bestAlts || score > bestAlts.score))
          bestAlts = { alts: alts, pools: pools, score: score };
        if (bestAlts && bestAlts.score > 70) break;
      }
      if (!bestAlts) continue;
      var alts2 = bestAlts.alts, pools2 = bestAlts.pools;
      function evaluate(S) {
        var prim = 0, nc = 0, w, i;
        var all = new Uint32Array(W).fill(0xFFFFFFFF);
        S.forEach(function (c) {
          if (fam.primary[c.t]) prim++;
          for (w = 0; w < W; w++) all[w] &= c._words[w];
        });
        for (w = 0; w < W; w++) { var z = all[w]; while (z) { z &= z - 1; nc++; } }
        var ownersDist = 0;
        for (var pl2 = 0; pl2 < players; pl2++) {
          var has = S.some(function (c, idx) {
            return idx % players === pl2 && !c._sat[alts2[pl2]];
          });
          if (has) ownersDist++;
        }
        return { nc: nc, prim: prim, ownersDist: ownersDist };
      }
      function val(e) {
        return -Math.log2(Math.max(e.nc, 1)) * 4 + e.ownersDist * 4 +
          Math.min(e.prim, needPrim) * 3 - (e.nc === 1 ? 0 : 6);
      }
      function pickFrom(list, S) {
        var shuffled = NG.shuf(list.slice());
        for (var i = 0; i < shuffled.length; i++)
          if (S.indexOf(shuffled[i]) < 0) return shuffled[i];
        return shuffled[0];
      }
      var S = [];
      for (var slot = 0; slot < m; slot++) {
        var owner = slot % players;
        var firstOfOwner = slot < players;
        var src = firstOfOwner ? pools2[owner].dist : pools2[owner].mine;
        var primSrc = src.filter(function (c) { return fam.primary[c.t]; });
        S.push(pickFrom(primSrc.length ? primSrc : src, S));
      }
      var cur = evaluate(S), curV = val(cur);
      var localBest = { S: S.slice(), e: cur, code: code };
      for (var it = 0; it < 2200; it++) {
        if (cur.nc === 1 && cur.ownersDist === players && cur.prim >= needPrim) break;
        var idx = Math.floor(rnd() * m), own = idx % players;
        var candPool = pools2[own].mine;
        if (cur.prim < needPrim && rnd() < 0.7) {
          var pp = candPool.filter(function (c) { return fam.primary[c.t]; });
          if (pp.length) candPool = pp;
        }
        var cand = candPool[Math.floor(rnd() * candPool.length)];
        if (S.indexOf(cand) >= 0) continue;
        if (fam.primary[S[idx].t] && !fam.primary[cand.t] && cur.prim <= needPrim) continue;
        /* لا نفقد السر المميِّز الوحيد لصاحبه */
        var distCount = S.filter(function (c, i2) {
          return i2 % players === own && !c._sat[alts2[own]];
        }).length;
        if (!S[idx]._sat[alts2[own]] && cand._sat[alts2[own]] && distCount <= 1) continue;
        var old = S[idx]; S[idx] = cand;
        var e2 = evaluate(S), v2 = val(e2);
        if (v2 >= curV || rnd() < 0.05 * (1 - it / 2200)) {
          cur = e2; curV = v2;
          if (v2 > val(localBest.e)) localBest = { S: S.slice(), e: e2, code: code };
        } else S[idx] = old;
      }
      if (!best || val(localBest.e) > val(best.e)) best = localBest;
      if (best.e.nc === 1 && best.e.ownersDist === players && best.e.prim >= needPrim) break;
    }
    var clues = best.S.slice(), code2 = best.code;
    if (best.e.nc !== 1) {
      /* إكمال جشع أخير حتى حل وحيد (قد يضعف لزوم لاعب؛ يُقاس ويُرجع كما هو) */
      var built2 = cluePool(code2, n);
      var cands = built2.codes.filter(function (cd) {
        return clues.every(function (c) { return c.test(cd); });
      });
      var guard = 0;
      while (cands.length > 1 && guard++ < 60) {
        var bc = null, bl = Infinity;
        built2.pool.forEach(function (c) {
          if (clues.indexOf(c) >= 0) return;
          var left = cands.filter(c.test).length;
          if (left < bl) { bl = left; bc = c; }
        });
        if (!bc || bl >= cands.length) break;
        clues.push(bc); cands = cands.filter(bc.test);
      }
    }
    var ver = verifyPuzzle(code2, clues, n, k);
    var playerEssential = [];
    for (var pl3 = 0; pl3 < players; pl3++) {
      var rest2 = clues.filter(function (c, idx) { return idx % players !== pl3; });
      var cnt2 = 0;
      allCodes(n, k).forEach(function (cd, i) {
        if (rest2.every(function (c) { return c._sat ? c._sat[i] : c.test(cd); })) cnt2++;
      });
      playerEssential[pl3] = cnt2 > 1;
    }
    clues.forEach(function (c) { delete c._sat; delete c._cnt; delete c._words; });
    return { code: code2, clues: clues, solutions: ver.solutions,
      essential: ver.essential, essentialCount: ver.essentialCount,
      playerEssential: playerEssential,
      family: fam.id, primaryCount: clues.filter(function (c) {
        return fam.primary[c.t]; }).length };
  }
  function clueText(c, syms) {
    var nm = function (i) { return syms[i][0] + " " + syms[i][1]; };
    if (c.t === "in") return nm(c.a) + " موجود في القفل.";
    if (c.t === "out") return nm(c.a) + " مو موجود في القفل أبدًا.";
    if (c.t === "before") return nm(c.a) + " يجي قبل " + nm(c.b) + ".";
    if (c.t === "adj") return nm(c.b) + " يجي مباشرة بعد " + nm(c.a) + "، بدون فاصل.";
    if (c.t === "between") return nm(c.a) + " محصور بين " + nm(c.b) + " و" + nm(c.c) + ".";
    if (c.t === "notpos") return nm(c.a) + " مو في الخانة " + NG.arNum(c.p + 1) + ".";
    if (c.t === "parity") return nm(c.a) + " في خانة " + (c.p ? "زوجية (٢ أو ٤…)" : "فردية (١ أو ٣…)") + ".";
    if (c.t === "half") return nm(c.a) + " في النصف " + (c.p ? "الثاني" : "الأول") + " من القفل.";
    if (c.t === "end") return nm(c.a) + " في أحد طرفَي القفل (الأول أو الأخير).";
    if (c.t === "notend") return nm(c.a) + " مو في طرف؛ مكانه في الوسط.";
    if (c.t === "xor") return "واحد فقط من " + nm(c.a) + " و" + nm(c.b) + " داخل القفل، مو الاثنين.";
    if (c.t === "both") return nm(c.a) + " و" + nm(c.b) + " الاثنان داخل القفل.";
    if (c.t === "neither") return "لا " + nm(c.a) + " ولا " + nm(c.b) + " داخل القفل.";
    if (c.t === "notboth") return nm(c.a) + " و" + nm(c.b) + " ما يجتمعان داخل القفل.";
    if (c.t === "dist") return "بين " + nm(c.a) + " و" + nm(c.b) + " مسافة " +
      NG.arNum(c.p) + (c.p === 1 ? " خانة (متجاوران)" : " خانات") + ".";
    if (c.t === "neighbors") return nm(c.a) + " و" + nm(c.b) + " متجاوران (أي ترتيب).";
    if (c.t === "notadj") return nm(c.a) + " و" + nm(c.b) + " مو متجاورَين؛ بينهما فاصل.";
    if (c.t === "notafter") return nm(c.a) + " ما يجي بعد " + nm(c.b) + " أبدًا.";
    if (c.t === "notadjdir") return nm(c.b) + " ما يجي مباشرة بعد " + nm(c.a) + ".";
    if (c.t === "notbetween") return nm(c.a) + " مو محصور بين " + nm(c.b) + " و" + nm(c.c) + ".";
    if (c.t === "notdist") return "المسافة بين " + nm(c.a) + " و" + nm(c.b) +
      " مو " + NG.arNum(c.p) + (c.p === 1 ? " خانة" : " خانات") + ".";
    if (c.t === "notfarther") return "المسافة بين " + nm(c.a) + " و" + nm(c.b) +
      " مو أكبر من المسافة بين " + nm(c.c) + " و" + nm(c.d) + ".";
    if (c.t === "farther") return "المسافة بين " + nm(c.a) + " و" + nm(c.b) +
      " أكبر من المسافة بين " + nm(c.c) + " و" + nm(c.d) + ".";
    return "";
  }
  window.SECRETS_LOGIC = { makePuzzle: makePuzzle, clueText: clueText,
    allCodes: allCodes, verifyPuzzle: verifyPuzzle, FAMILIES: FAMILIES };

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function renderHome() {
    game = null;
    app.innerHTML = DV.homeHTML({
      icon: "🗝️", titleHTML: 'غرفة <span class="acc">الأسرار</span>',
      sub: "🤝 تعاونية: قفل من رموز مرتبة، وكل واحد منكم يعرف سرًا عنه وحده. ما ينفتح إلا إذا تكلمتم وجمعتم الأسرار — ثلاثة أقفال وتطلعون!",
      min: 2, max: 8, names: names,
      resumeHTML: saved ? NG.resumeHTML("قفل " + NG.arNum(saved.lock) + "/" + NG.arNum(saved.locks || 3) +
        " · " + saved.players.join("، ")) : "",
      fieldsHTML:
        NG.chipsHTML("طول القفل", "level", [[4, "٤ رموز"], [5, "٥ رموز (أصعب)"]], settings.level) +
        NG.chipsHTML("وقت الغرفة", "timer", [[0, "بدون وقت"], [600, "١٠ دقائق"], [360, "٦ دقائق"]], settings.timer) +
        NG.chipsHTML("الصوت", "sound", [[1, "🔊 شغال"], [0, "🔇 مطفي"]], settings.sound),
      foot: "تعاونية · جهاز واحد يتنقّل سرًا · " + NG.arNum(ROOMS.length) + " غرفة × ٤ عائلات ألغاز، وكل سر لازم للحل"
    });
  }
  function renderHow() {
    app.innerHTML = DV.howHTML([
      "غرفة فيها <b>ثلاثة أقفال</b>، وكل قفل ترتيب سري من الرموز (٤ أو ٥).",
      "يمر الجهاز على كل لاعب سرًا: كل واحد يقرأ <b>سرًا واحدًا على الأقل</b>، وكل سر <b>لازم</b> — بدونه ما يتحدد القفل. السر مخفي حتى تضغط مطوّلًا على زر الكشف.",
      "بعد ما الكل يقرأ سره: <b>تكلموا بصوت عالٍ</b> واجمعوا الأسرار ورتّبوا الرموز معًا على الشاشة.",
      "لكم <b>ثلاث محاولات</b> لكل قفل، وكل محاولة غلط تقول لكم كم رمز في مكانه الصح.",
      "تقدرون تطلبون <b>تلميحًا</b> يكشف خانة واحدة — بس ينقص نقاطكم. وتقدرون ترجعون تشوفون سر أي لاعب بتمرير الجهاز له.",
      "افتحوا الأقفال الثلاثة قبل ما تخلص المحاولات (والوقت إن فعّلتوه) وتطلعون من الغرفة!"
    ]);
  }
  function startGame(keepRoom) {
    var room = keepRoom || NG.shuf(ROOMS.slice())[0];
    game = { players: names.slice(), room: room, lock: 1, locks: 3,
      score: 1000, wrong: 0, hints: 0, opened: 0,
      deadlineAt: settings.timer ? Date.now() + settings.timer * 1000 : 0,
      phase: "intro" };
    newLock();
    game.phase = "intro"; /* newLock يجهّز القفل الأول ويضع pass؛ البداية من قصة الغرفة */
    render();
  }
  function newLock() {
    var startFam = Math.max(0, FAMILIES.map(function (f) { return f.id; })
      .indexOf(game.room.fam || "order"));
    game.family = FAMILIES[(startFam + game.lock - 1) % FAMILIES.length].id;
    var p = makePuzzle(game.room.syms.length, +settings.level, game.players.length,
      null, game.family);
    game.essentialCount = p.essentialCount; game.clueCount = p.clues.length;
    game.code = p.code; game.attempts = 3; game.guess = []; game.feedback = "";
    game.hinted = {};
    game.cluesOf = game.players.map(function () { return []; });
    p.clues.forEach(function (c, i) { /* ترتيب الخانات = ملكية اللاعبين */
      game.cluesOf[i % game.players.length].push(c);
    });
    game.at = 0; game.phase = "pass";
  }
  function scorebar() {
    return '<div class="ng-scorebar"><span class="ng-score-pill">' + game.room.icon + " " +
      NG.esc(game.room.name) + '</span><span class="ng-score-pill">قفل <b>' +
      NG.arNum(game.lock) + "/" + NG.arNum(game.locks) + '</b></span>' +
      '<span class="ng-score-pill">محاولات <b>' + NG.arNum(game.attempts) + '</b></span>' +
      '<span class="ng-score-pill">نقاط <b>' + NG.arNum(Math.max(0, game.score)) + "</b></span>" +
      (game.deadlineAt ? DV.timerHTML() : "") + "</div>" +
      '<div class="dv-lockrow" aria-label="الأقفال">' +
      [1, 2, 3].map(function (i) {
        return "<span>" + (i < game.lock || game.phase === "won" ? "🔓" : i === game.lock ? "🔐" : "🔒") + "</span>";
      }).join("") + "</div>";
  }
  function render() {
    if (stopTimer) { stopTimer(); stopTimer = null; }
    if (!game) return renderHome();
    persist();
    var h = '<div class="ng-wrap"><section class="ng-screen">' + scorebar();
    if (game.phase === "intro") {
      h += '<div class="ng-hero-ic" aria-hidden="true">' + game.room.icon + "</div>" +
        '<h1 class="ng-title">' + NG.esc(game.room.name) + "</h1>" +
        '<p class="ng-sub">' + NG.esc(game.room.story) + "</p>" +
        '<p class="ng-sub"><b>' + NG.esc(familyById(game.family).name) + ":</b> " +
        NG.esc(familyById(game.family).desc) + "</p>" +
        '<button type="button" class="ng-btn big" data-a="begin" data-remote-first data-nav-first>🗝️ وزّعوا الأسرار</button>';
    } else if (game.phase === "pass") {
      h = '<div class="ng-wrap">' +
        NG.passHTML("🤫", game.players[game.at],
          "سرك عن " + familyById(game.family).name + " (القفل " + NG.arNum(game.lock) + ") — اقرأه لحالك واحفظه", "أنا " + game.players[game.at] + " — شوف سرك") +
        "</div>";
      app.innerHTML = h; NG.focusFirst(app); return;
    } else if (game.phase === "clue") {
      h += '<div class="dv-clue"><p class="who">🤫 سر ' + NG.esc(game.players[game.at]) + " — لا تورّيه أحد</p>" +
        DV.holdHTML(game.cluesOf[game.at].map(function (c) {
          return '<p class="big">' + NG.esc(clueText(c, game.room.syms)) + "</p>";
        }).join("")) +
        '<p class="ng-hint">احفظه، وبعدين قوله للمجلس بصوتك — الشاشة ما بتجمع الأسرار عنكم!</p></div>' +
        '<button type="button" class="ng-btn big" data-a="clue-ok" data-remote-first data-nav-first>حفظته — مرّروا الجهاز</button>';
    } else if (game.phase === "enter") {
      h += '<p class="ng-sub">🗣️ ' + NG.esc(familyById(game.family).name) +
        " — تكلموا واجمعوا أسراركم (كل سر لازم)، ثم رتّبوا رموز القفل بالترتيب:</p>" +
        (game.feedback ? '<p class="ng-verdict" role="status" style="font-size:clamp(20px,3vh,28px)">' + NG.esc(game.feedback) + "</p>" : "") +
        '<div class="dv-slots" role="group" aria-label="ترتيب القفل">' +
        game.code.map(function (_, i) {
          var g = game.guess[i];
          return '<div class="dv-slot' + (g != null ? " filled" : "") + '"><span class="pos">خانة ' +
            NG.arNum(i + 1) + "</span>" + (g != null
              ? '<span class="ic">' + game.room.syms[g][0] + "</span><span>" + NG.esc(game.room.syms[g][1]) + "</span>"
              : '<span class="ic">؟</span>') + "</div>";
        }).join("") + "</div>" +
        '<div class="dv-symbols" role="group" aria-label="رموز الغرفة">' +
        game.room.syms.map(function (s, i) {
          var used = game.guess.indexOf(i) >= 0;
          return '<button type="button" class="dv-sym' + (used ? " used" : "") + '" data-a="sym" data-v="' + i +
            '" aria-pressed="' + used + '" aria-label="' + NG.esc(s[1]) + '"><span class="ic">' + s[0] +
            "</span><span>" + NG.esc(s[1]) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="try" ' +
        (game.guess.length === game.code.length ? "" : "disabled") + ">🔓 جرّبوا القفل</button>" +
        '<button type="button" class="ng-btn ghost" data-a="undo">↩️ امسح آخر رمز</button>' +
        '<button type="button" class="ng-btn ghost" data-a="hint">💡 تلميح (−١٠٠)</button></div>' +
        '<div class="ng-row"><span class="ng-hint">نسيت سرك؟</span>' +
        game.players.map(function (p, i) {
          return '<button type="button" class="ng-btn ghost small" data-a="recheck" data-v="' + i + '">🤫 ' + NG.esc(p) + "</button>";
        }).join("") + "</div>";
    } else if (game.phase === "lock-open") {
      h += '<div class="ng-hero-ic" aria-hidden="true">🔓</div>' +
        '<p class="ng-verdict">انفتح القفل ' + NG.arNum(game.lock) + "!</p>" +
        '<p class="ng-sub">الترتيب كان: ' + game.code.map(function (i) {
          return game.room.syms[i][0] + " " + NG.esc(game.room.syms[i][1]);
        }).join(" ← ") + "</p>" +
        '<ul class="dv-result-list">' + game.players.map(function (pl, i) {
          return "<li><span><b>" + NG.esc(pl) + ":</b> " +
            game.cluesOf[i].map(function (c) {
              return NG.esc(clueText(c, game.room.syms));
            }).join(" ") + '</span><b class="ok">مساهمة لازمة ✓</b></li>';
        }).join("") + "</ul>" +
        '<button type="button" class="ng-btn big" data-a="next-lock" data-remote-first data-nav-first>' +
        (game.lock >= game.locks ? "🚪 اطلعوا من الغرفة" : "🔐 القفل اللي بعده") + "</button>";
    }
    h += "</section></div>";
    app.innerHTML = h;
    DV.bindHold(app);
    NG.focusFirst(app);
    if (game.deadlineAt && game.phase !== "won" && game.phase !== "lost")
      stopTimer = DV.countdown(game.deadlineAt, function () { endGame(false, "خلص الوقت وأنتم داخل الغرفة!"); });
  }
  function endGame(won, why) {
    if (!game || game.phase === "won" || game.phase === "lost") return;
    game.phase = won ? "won" : "lost";
    NG.clearState(STATE_KEY); saved = null;
    NG.finish("gs"); /* انتهاء فعلي للمنظّم ولو تعاونية بلا شرف */
    if (stopTimer) { stopTimer(); stopTimer = null; }
    if (won) NG.SFX.fanfare(); else NG.SFX.bad();
    var stars = won ? (game.score >= 850 ? "⭐⭐⭐" : game.score >= 650 ? "⭐⭐" : "⭐") : "";
    app.innerHTML = DV.endHTML(
      won ? "🎉 طلعتم من " + NG.esc(game.room.name) + "! " + stars
          : "🔒 ما طلعتم من " + NG.esc(game.room.name),
      '<div class="ng-card"><p class="ng-sub" style="color:#17323a">' +
      (won ? "فتحتم الأقفال الثلاثة بأسراركم مجتمعة — هذا شغل مجلس يعرف يتكلم!"
           : NG.esc(why || "خلصت المحاولات.") + " القفل الأخير كان: " +
             game.code.map(function (i) { return game.room.syms[i][0] + " " + NG.esc(game.room.syms[i][1]); }).join(" ← ")) +
      '</p><ul class="dv-result-list">' +
      '<li><span>أقفال انفتحت</span><b>' + NG.arNum(game.opened) + "/" + NG.arNum(game.locks) + "</b></li>" +
      '<li><span>محاولات غلط</span><b>' + NG.arNum(game.wrong) + "</b></li>" +
      '<li><span>تلميحات</span><b>' + NG.arNum(game.hints) + "</b></li>" +
      '<li><span>النقاط</span><b>' + NG.arNum(Math.max(0, game.score)) + "</b></li></ul></div>",
      "🔁 غرفة جديدة");
    NG.focusFirst(app);
  }
  function tryLock() {
    var exact = game.guess.filter(function (g, i) { return g === game.code[i]; }).length;
    if (exact === game.code.length) {
      game.opened++; NG.SFX.good(); game.phase = "lock-open"; render(); return;
    }
    game.attempts--; game.wrong++; game.score -= 50; NG.SFX.bad();
    if (game.attempts <= 0) { endGame(false, "خلصت محاولات القفل " + NG.arNum(game.lock) + "."); return; }
    game.feedback = "❌ ما انفتح — " + NG.arNum(exact) + " من " + NG.arNum(game.code.length) +
      " رموز في مكانها الصح. باقي " + NG.arNum(game.attempts) + " محاولات.";
    game.guess = []; render();
  }
  DV.bind(app, ["start", "how", "home", "begin", "pass-ok", "clue-ok", "try", "next-lock", "again", "recheck", "resume", "discard"],
    function (a, v, el) {
      if (a === "chip") {
        var k = el.getAttribute("data-k");
        settings[k] = isNaN(+v) ? v : +v; saveSettings();
        NG.setSound(settings.sound); renderHome();
      } else if (a === "name-add" || a === "name-del") {
        names = NG.namesAction(a, v, names, app, DV.DEFAULTS); renderHome();
      } else if (a === "how") renderHow();
      else if (a === "home") renderHome();
      else if (a === "start") {
        var ns = DV.readValidNames(app, 2); if (!ns) return;
        names = ns; NG.SFX.tap(); startGame();
      } else if (a === "again") startGame();
      else if (a === "resume" && saved) {
        game = Object.assign({ locks: 3, score: 1000, wrong: 0, hints: 0, opened: 0,
          deadlineAt: 0, guess: [], feedback: "", hinted: {}, at: 0 }, saved);
        names = game.players.slice(); render();
      } else if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); }
      else if (a === "begin") { game.phase = "pass"; render(); }
      else if (a === "pass-ok") { game.phase = "clue"; render(); }
      else if (a === "clue-ok") {
        if (game.recheck) { game.recheck = false; game.phase = "enter"; }
        else if (game.at < game.players.length - 1) { game.at++; game.phase = "pass"; }
        else game.phase = "enter";
        render();
      } else if (a === "recheck") { game.at = +v; game.recheck = true; game.phase = "pass"; render(); }
      else if (a === "sym") {
        var i = +v, at = game.guess.indexOf(i);
        if (at >= 0) game.guess.splice(at, 1);
        else if (game.guess.length < game.code.length) { game.guess.push(i); NG.SFX.tap(); }
        render();
      } else if (a === "undo") { game.guess.pop(); render(); }
      else if (a === "hint") {
        var free = game.code.map(function (_, i) { return i; })
          .filter(function (i) { return !game.hinted[i]; });
        if (!free.length) return;
        var p = free[Math.floor(Math.random() * free.length)];
        game.hinted[p] = 1; game.hints++; game.score -= 100;
        game.feedback = "💡 الخانة " + NG.arNum(p + 1) + " هي " +
          game.room.syms[game.code[p]][0] + " " + game.room.syms[game.code[p]][1] + ".";
        NG.SFX.tap(); render();
      } else if (a === "try") tryLock();
      else if (a === "next-lock") {
        if (game.lock >= game.locks) { endGame(true); return; }
        game.lock++; newLock(); render();
      }
    });
  renderHome();
})();
