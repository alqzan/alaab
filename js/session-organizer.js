/* «ألعاب» 2.10 — منظّم الجلسة (ALAAB_ORGANIZER).
   يعتمد على مصدر البيانات الموحّد js/games-data.js (ALAAB_GAMES) وحده:
   لا أعداد لاعبين ولا مدد منسوخة هنا. المنطق نقيّ قابل للاختبار في
   Node (module.exports) وفي المتصفح؛ ربط الواجهة في index.html يبقى
   عند مالكها (خطوات الدمج في docs/v210/02-data-organizer.md) — هذا
   الملف لا يلمس DOM إلا إن فُعّل صراحةً بـ data-organizer-v210.

   مبادئ الترتيب:
   - فلتر صارم: لا تُرشَّح لعبة لا تعمل بعددكم الفعلي وأجهزتكم.
   - كسر حاجز أولًا (opener خفيفة)، إيقاع طاقة يتصاعد ثم يهدأ،
     ختام قوي (finisher) للجلسات الطويلة.
   - تنويع ميكانيكيات: تكرار نفس الميكانيكية يُضعف الوزن بقوة،
     وألعاب المباراة (mk-*) بسقف، و«مباراة كاملة» لا تجتمع مع أجزائها.
   - عشوائي موزون ضد التكرار: المفضلة والجو يرفعان الوزن، واللعب
     الأخير (history باضمحلال زمني) يخفضه — بلا إقصاء وبلا أولوية
     دائمة لأي لعبة (عقارات الرياض ضمنها؛ تحدّها مدّتها فقط).
   - الخروج المبكر لا يُحتسب إكمالًا: advance("left") يبقي الموضع
     ويعرض خيارات صريحة (leaveOptions). */
(function (root, factory) {
  "use strict";
  var games = null;
  if (typeof module !== "undefined" && module.exports) {
    try { games = require("./games-data.js"); } catch (e) { games = null; }
  }
  if (!games && root) games = root.ALAAB_GAMES;
  var api = factory(games);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ALAAB_ORGANIZER = api;
})(typeof window !== "undefined" ? window : null, function (GAMES) {
  "use strict";

  /* أسئلة المنظّم: مصدر واحد لبناء الواجهة — العدد فعلي محدد لا مدى
     («٣–٤» كانت ترشّح لعبة حدّها ٤ لثلاثة أشخاص)، والأسماء/الفرق
     تُحفظ في majlis_who المشترك مع بقية الألعاب لا في مفتاح خاص. */
  var QUESTIONS = [
    { key: "people", label: "كم عددكم بالضبط؟", type: "stepper", min: 1, max: 16, default: 4 },
    { key: "device", label: "وش الأجهزة؟", type: "choice", default: "b",
      options: [["b", "📺+📱 شاشة وجوالات"], ["s", "📺 شاشة وحدة"],
                ["p", "📱 جوال يتنقّل"], ["t", "📱📱 جهازان"]] },
    { key: "minutes", label: "كم عندكم وقت؟", type: "choice", default: 60,
      options: [[15, "١٥ دقيقة"], [30, "نصف ساعة"], [60, "ساعة"], [90, "ساعة ونصف+"]] },
    { key: "strict", label: "الالتزام بالمدة؟", type: "choice", default: 0,
      options: [[0, "مرن: تقريبًا"], [1, "صارم: ما نتجاوز الوقت"]] },
    { key: "mood", label: "وش الجو؟", type: "choice", default: "l",
      options: [["l", "😄 ضحك وخفة"], ["c", "🔥 منافسة وحماس"],
                ["h", "🌙 هدوء وحوار"], ["f", "👨‍👩‍👧 عائلي مختلط"]] },
    { key: "names", label: "أسماء اللاعبين أو الفرق (اختياري)", type: "names" }
  ];

  function mulberry32(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function weightedPick(cands, rng) {
    var total = cands.reduce(function (s, c) { return s + c.weight; }, 0);
    if (!(total > 0)) return null;
    var r = rng() * total;
    for (var i = 0; i < cands.length; i++) { r -= cands[i].weight; if (r <= 0) return cands[i]; }
    return cands[cands.length - 1];
  }
  function targetCount(budget) { return budget <= 15 ? 2 : budget <= 30 ? 3 : budget <= 60 ? 4 : 6; }

  /* خطة جلسة: opts {people, device, minutes, mood, favorites, history,
     exclude, includeCouples, seed|rng}. يعيد {items, totalMinutes,
     budget, reason?} وكل item {id, href, name, phase, minutes,
     mechanic, why[]} — phase: opener|core|finisher. */
  function isStrict(opts) { return !!(opts && (opts.strict === true || opts.strict === 1 || opts.strict === "1")); }
  function totals(items, budget, strict) {
    var total = items.reduce(function (s2, i) { return s2 + i.minutes; }, 0);
    return { totalMinutes: total, budget: budget, strict: !!strict,
      remainingMinutes: Math.max(0, budget - total), overBy: Math.max(0, total - budget),
      fitsBudget: total <= budget };
  }
  function planSession(opts) {
    opts = opts || {};
    var strict = isStrict(opts);
    if (!GAMES) return Object.assign({ items: [], reason: "no-data" }, totals([], opts.minutes || 0, strict));
    var budget = opts.minutes || 60;
    var rng = opts.rng || mulberry32(opts.seed != null ? opts.seed : (Date.now() % 2147483647));
    var pool = GAMES.suitable({
      people: opts.people, device: opts.device, mood: opts.mood,
      favorites: opts.favorites, history: opts.history, exclude: opts.exclude,
      includeCouples: opts.includeCouples
    });
    if (!pool.length) return Object.assign({ items: [],
      reason: "ما فيه لعبة تعمل بهذا العدد والأجهزة — جرّبوا تغيير الأجهزة." }, totals([], budget, strict));
    var want = Math.min(targetCount(budget), pool.length);
    if (strict) {
      /* صارم: نقلّل عدد الألعاب قبل أي تجاوز — مجموع أقصر want لعبة
         لازم يتّسع، وإن لم تتّسع أقصر لعبة أصلًا فخطة فارغة صادقة */
      var shortest = pool.map(function (c) { return c.game.minutes; }).sort(function (a, b) { return a - b; });
      while (want > 0 && shortest.slice(0, want).reduce(function (a, b) { return a + b; }, 0) > budget) want--;
      if (!want) return Object.assign({ items: [],
        reason: "أقصر لعبة تعمل بعددكم أطول من وقتكم الصارم — زيدوا الوقت أو خفّفوا الالتزام." },
        totals([], budget, strict));
    }
    var picked = [], usedMech = {}, mkCount = 0;
    var mkCap = want >= 6 ? 2 : 1;
    for (var slot = 0; slot < want; slot++) {
      var spent = picked.reduce(function (s, p) { return s + p.game.minutes; }, 0);
      var last = slot === want - 1;
      var phase = slot === 0 && want > 1 ? "opener"
        : last && budget >= 45 && want > 2 ? "finisher" : "core";
      /* احتياطي للخانات الباقية حتى لا تأكل لعبة طويلة الجلسة كلها،
         واحتياطي أكبر للختامية حتى تجد مكانها في الوقت فعلًا */
      var reserve = 0;
      var finMins = pool.filter(function (c) { return c.game.role === "finisher"; })
        .map(function (c) { return c.game.minutes; });
      var finReserve = finMins.length ? Math.min.apply(null, finMins) : 8;
      for (var r = slot + 1; r < want; r++)
        reserve += (r === want - 1 && budget >= 45 && want > 2) ? finReserve : 11;
      var fits = function (c, slack) {
        if (picked.some(function (p) { return p.id === c.id; })) return false;
        if (c.game.match && mkCount >= mkCap) return false;
        if (c.id === "mk-full" && mkCount > 0) return false;
        if (picked.some(function (p) { return p.id === "mk-full"; }) && c.game.match) return false;
        var cap = budget - spent - reserve + slack;
        return c.game.minutes <= Math.max(cap, slot === 0 ? budget : 0);
      };
      /* انضباط وقت: داخل الميزانية أولًا، وسماح ١٠٪ فقط إن لم يوجد
         مرشح أصلًا (المدد تقريبية) — والصارم بلا أي سماح */
      var poolFit = pool.filter(function (c) { return fits(c, 0); });
      if (!poolFit.length && !strict) poolFit = pool.filter(function (c) { return fits(c, budget * 0.1); });
      var cands = poolFit.map(function (c) {
        var w = Math.max(1, c.score);
        if (phase === "opener") w *= c.game.role === "opener" ? 3.5 : c.game.role === "finisher" ? 0.15 : 1;
        if (phase === "finisher") w *= c.game.role === "finisher" ? 3.5 : 0.7;
        if (phase === "core" && c.game.role === "finisher" && budget < 60) w *= 0.4;
        /* تنويع الميكانيكيات: مجاورة أشد عقوبة من تكرار بعيد */
        var prev = picked[picked.length - 1];
        if (prev && prev.game.mechanic === c.game.mechanic) w *= 0.08;
        else if (usedMech[c.game.mechanic]) w *= 0.3;
        /* إيقاع الطاقة: خفيفة أولًا، ذروة بالوسط، هدوء نسبي بالختام */
        var frac = want === 1 ? 0.5 : slot / (want - 1);
        var targetE = opts.mood === "h" ? 1.3 : 1.6 + Math.sin(frac * Math.PI) * 1.1;
        w *= Math.max(0.35, 1 - 0.3 * Math.abs(c.game.energy - targetE));
        /* لعبة أطول بكثير من متوسط الخانة تخنق بقية الجلسة */
        var avgSlot = budget / want;
        if (c.game.minutes > avgSlot * 1.5) w *= 0.3;
        else if (c.game.minutes > avgSlot * 1.2) w *= 0.65;
        return { id: c.id, href: c.href, game: c.game, score: c.score, why: c.why, weight: w, phase: phase };
      });
      /* بنية مضمونة لا مرجّحة فقط: الافتتاحية من ألعاب كسر الحاجز إن
         وُجدت، والختامية محفوظة للخانة الأخيرة ولا تُستهلك في الوسط */
      if (phase === "opener") {
        var openers = cands.filter(function (c) { return c.game.role === "opener"; });
        if (openers.length) cands = openers;
      } else if (phase === "finisher") {
        var finishers = cands.filter(function (c) { return c.game.role === "finisher"; });
        if (finishers.length) cands = finishers;
      } else if (budget >= 45 && want > 2) {
        var coreOnly = cands.filter(function (c) { return c.game.role !== "finisher"; });
        if (coreOnly.length) cands = coreOnly;
      }
      /* الخانة قبل الختامية: لا تأخذ ميكانيكية الختامية الوحيدة القابلة
         فعليًا للخانة الأخيرة فتتجاور مكررة رغمًا. «القابلة فعليًا»
         تُحسب لكل مرشح بوقته المتبقي وقيود المباراة، لا بوجود ختاميات
         في المجموعة لا تتسع لها الميزانية (تعليمات متضاربة negotiation
         قبل السوق الأسود: الختاميات الأخرى ٤٥د أو خارج العدد، فبقيت
         bm وحدها متسعةً وتجاورت مكررة). */
      if (phase === "core" && slot === want - 2 && budget >= 45) {
        var avoiding = cands.filter(function (cand) {
          var remaining = budget - spent - cand.game.minutes;
          var mkAfter = mkCount + (cand.game.match ? 1 : 0);
          var fins = pool.filter(function (c) {
            if (c.game.role !== "finisher" || c.id === cand.id) return false;
            if (picked.some(function (p) { return p.id === c.id; })) return false;
            if (c.game.match && mkAfter >= mkCap) return false;
            if (c.id === "mk-full" && mkAfter > 0) return false;
            if (picked.some(function (p) { return p.id === "mk-full"; }) && c.game.match) return false;
            return true;
          });
          var strictFins = fins.filter(function (c) { return c.game.minutes <= remaining; });
          var feasible = strictFins.length || strict ? strictFins
            : fins.filter(function (c) { return c.game.minutes <= remaining + budget * 0.1; });
          var mechs = {};
          feasible.forEach(function (c) { mechs[c.game.mechanic] = 1; });
          var mechList = Object.keys(mechs);
          return !(mechList.length === 1 && mechList[0] === cand.game.mechanic);
        });
        if (avoiding.length) cands = avoiding;
      }
      /* لا ميكانيكية مكررة متجاورة إن وُجد بديل أصلًا (إقصاء لا إضعاف).
         إن أفرغ تقييد الطور (افتتاحية/ختامية) البدائل وبقي بديل خارج
         الطور، التنويع يقدَّم على الطور (مراجعة 2.10 D5: خطط شاشة
         واحدة بمجموعة ضيقة كررت متجاورة رغم وجود بديل). */
      var prevPick = picked[picked.length - 1];
      if (prevPick) {
        var varied = cands.filter(function (c) { return c.game.mechanic !== prevPick.game.mechanic; });
        if (!varied.length) {
          /* تخفيف الاحتياطي الزمني أيضًا: يكفي أن تتسع اللعبة لما
             تبقّى من الميزانية (+١٠٪) ولو أكلت خانات لاحقة */
          var relaxed = pool.filter(function (c) {
            return !picked.some(function (p) { return p.id === c.id; }) &&
              c.game.mechanic !== prevPick.game.mechanic &&
              !(c.game.match && mkCount >= mkCap) &&
              c.game.minutes <= (strict ? budget : budget * 1.1) - spent;
          }).map(function (c) {
            return { id: c.id, href: c.href, game: c.game, score: c.score, why: c.why,
              weight: Math.max(1, c.score), phase: phase };
          });
          if (relaxed.length) varied = relaxed;
        }
        if (varied.length) cands = varied;
      }
      /* نظر للأمام: لا تختر ميكانيكية تترك الخانات الباقية كلها من
         نفس الميكانيكية (مجموعة ضيقة: تخمين/تريفيا مكررتان) إن وُجد
         مرشح آخر يبقي بديلًا مختلفًا لما بعد. */
      if (slot < want - 1 && cands.length > 1) {
        /* جدوى ترتيب الخانات الباقية بلا تجاور مكرر (بحث صغير: ≤٥) */
        var canArrange = function (counts, r, prevMech) {
          if (!r) return true;
          return Object.keys(counts).some(function (m) {
            if (!counts[m] || m === prevMech) return false;
            counts[m]--; var ok = canArrange(counts, r - 1, m); counts[m]++;
            return ok;
          });
        };
        var safe = cands.filter(function (cand) {
          var counts = {};
          pool.forEach(function (c) {
            if (c.id === cand.id || picked.some(function (p) { return p.id === c.id; })) return;
            counts[c.game.mechanic] = (counts[c.game.mechanic] || 0) + 1;
          });
          return canArrange(counts, want - slot - 1, cand.game.mechanic);
        });
        if (safe.length) cands = safe;
      }
      var chosen = weightedPick(cands, rng);
      if (!chosen) break;
      /* الطور يصف اللعبة المختارة فعلًا: لا «ختامية» إن لم توجد ختامية
         قابلة للتشغيل بعددكم/وقتكم (اثنان مثلًا) */
      if (chosen.phase === "finisher" && chosen.game.role !== "finisher") chosen.phase = "core";
      picked.push(chosen);
      usedMech[chosen.game.mechanic] = 1;
      if (chosen.game.match) mkCount++;
    }
    var items = picked.map(function (p) {
      return { id: p.id, href: p.href, name: p.game.name, phase: p.phase,
        minutes: p.game.minutes, mechanic: p.game.mechanic,
        why: p.why.concat(p.phase === "opener" ? ["كسر حاجز خفيف للبداية"]
          : p.phase === "finisher" ? ["ختام قوي للجلسة"] : []) };
    });
    return Object.assign({ items: items }, totals(items, budget, strict));
  }

  /* تبديل لعبة في الخطة ببديل موزون: لا يكرر الخطة، يفضّل ميكانيكية
     مختلفة عن الجيران، ويحترم ميزانية الوقت والعدد/الجهاز صرامةً. */
  function swapItem(items, index, opts) {
    opts = opts || {};
    if (!items[index]) return null;
    var rng = opts.rng || mulberry32(opts.seed != null ? opts.seed : (Date.now() % 2147483647));
    var others = items.filter(function (_, i) { return i !== index; });
    var spentOthers = others.reduce(function (s, i) { return s + i.minutes; }, 0);
    var budget = opts.minutes || 60;
    var pool = GAMES.suitable({
      people: opts.people, device: opts.device, mood: opts.mood,
      favorites: opts.favorites, history: opts.history,
      exclude: others.map(function (i) { return i.id; }).concat([items[index].id], opts.exclude || []),
      includeCouples: opts.includeCouples
    }).filter(function (c) {
        var cap = (isStrict(opts) ? budget : budget * 1.15) - spentOthers;
        if (opts.maxMinutes != null) cap = Math.min(cap, opts.maxMinutes);
        return c.game.minutes <= cap;
      })
      .map(function (c) {
        var w = Math.max(1, c.score);
        if (opts.preferShorter) w *= Math.max(0.2, 1 + (items[index].minutes - c.game.minutes) / 10);
        [items[index - 1], items[index + 1]].forEach(function (n) {
          if (n && n.mechanic === c.game.mechanic) w *= 0.1;
        });
        if (others.some(function (i) { return i.mechanic === c.game.mechanic; })) w *= 0.4;
        if (index === 0 && c.game.role === "opener") w *= 3;
        if (index === items.length - 1 && budget >= 45 && c.game.role === "finisher") w *= 3;
        return { id: c.id, href: c.href, game: c.game, why: c.why, weight: w };
      });
    var chosen = weightedPick(pool, rng);
    if (!chosen) return null;
    return { id: chosen.id, href: chosen.href, name: chosen.game.name,
      phase: items[index].phase, minutes: chosen.game.minutes,
      mechanic: chosen.game.mechanic, why: chosen.why };
  }

  /* تقصير خطة قائمة بالاستبدال أولًا: أطول لعبة تُستبدل بأقصر بديل
     مشروع (عدد/جهاز/جو/ميزانية صارمة) حتى يتّسع المجموع، والحذف
     آخر حل ويُعلن في dropped — لا تقصير صامت يغيّر عدد الألعاب. */
  function shortenPlan(items, opts) {
    opts = opts || {};
    var budget = opts.minutes || 60;
    var out = (items || []).map(function (i) { return Object.assign({}, i); });
    var replaced = [], dropped = [];
    var total = function () { return out.reduce(function (s2, i) { return s2 + i.minutes; }, 0); };
    for (var guard = 0; guard < out.length * 4 + 4 && total() > budget && out.length; guard++) {
      var order = out.map(function (_, i) { return i; })
        .sort(function (a, b) { return out[b].minutes - out[a].minutes; });
      var done = false;
      for (var k = 0; k < order.length && !done; k++) {
        var idx = order[k];
        var alt = swapItem(out, idx, Object.assign({}, opts, {
          minutes: budget, strict: true, preferShorter: true,
          maxMinutes: out[idx].minutes - 1,
          seed: (opts.seed != null ? opts.seed : 1) + guard * 131 + idx }));
        if (alt) {
          replaced.push({ from: out[idx].id, to: alt.id, saved: out[idx].minutes - alt.minutes });
          out[idx] = alt; done = true;
        }
      }
      if (!done) { /* لا بديل أقصر مشروع: احذف الأطول غير الافتتاحية إن أمكن */
        var di = order.filter(function (i) { return out[i].phase !== "opener"; })[0];
        if (di == null) di = order[0];
        dropped.push(out[di].id); out.splice(di, 1);
      }
    }
    return Object.assign({ items: out, replaced: replaced, dropped: dropped },
      totals(out, budget, true));
  }

  /* ===== حالة الجلسة الجارية ===== */
  function cleanNames(names) {
    if (!Array.isArray(names)) return [];
    var seen = {}, out = [];
    names.forEach(function (n) {
      n = String(n || "").trim().slice(0, 40);
      if (n && !seen[n]) { seen[n] = 1; out.push(n); }
    });
    return out.slice(0, 16);
  }
  function assignTeams(names, teamCount, rng) {
    names = cleanNames(names); teamCount = Math.max(2, Math.min(teamCount || 2, names.length || 2));
    var shuffled = names.slice(), r = rng || Math.random;
    for (var i = shuffled.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = t;
    }
    var teams = []; for (var k = 0; k < teamCount; k++) teams.push([]);
    shuffled.forEach(function (n, i) { teams[i % teamCount].push(n); });
    return teams;
  }
  function createSession(plan, opts) {
    opts = opts || {};
    var items = (plan && plan.items) || plan || [];
    return {
      v: 1, plan: items.map(function (i) { return i.id || i; }),
      hrefs: items.map(function (i) { return i.href || (GAMES.get(i.id || i) || {}).href; }),
      idx: 0, done: [], skipped: [], status: "ready",
      people: opts.people || null, device: opts.device || null, mood: opts.mood || null,
      budgetMin: opts.minutes || (plan && plan.budget) || 60,
      strict: isStrict(opts) || !!(plan && plan.strict),
      names: cleanNames(opts.names), kind: opts.kind === "players" ? "players" : "teams",
      teams: Array.isArray(opts.teams) ? opts.teams.map(cleanNames) : [],
      startedAt: opts.now || Date.now(), currentStartedAt: null
    };
  }
  /* تهجير جلسة 2.09 (alaab_session {plan:[hrefs],idx,finished,playing,
     people?,minutes?,device?,mood?,startedAt?}) إلى حالة منظّم 2.10 دون
     فقد دلالة الاستئناف: playing بلا انتهاء = خروج مبكر يُستأنف صراحة
     («أكملوها») لا «جلستكم جاهزة»، والإعدادات تُحفظ كما هي إن صلحت. */
  function migrateLegacy(legacy, now) {
    if (!legacy || !Array.isArray(legacy.plan) || !legacy.plan.length || !GAMES) return null;
    var items = [];
    for (var i = 0; i < legacy.plan.length; i++) {
      var g = GAMES.byHref(legacy.plan[i]);
      if (!g) return null;
      items.push({ id: g.id, href: legacy.plan[i] });
    }
    var people = Number.isInteger(legacy.people) && legacy.people >= 1 && legacy.people <= 16
      ? legacy.people : null;
    var minutes = [15, 30, 60, 90].indexOf(legacy.minutes) >= 0 ? legacy.minutes
      : (typeof legacy.minutes === "number" && legacy.minutes > 0 ? legacy.minutes : 60);
    var state = createSession({ items: items, budget: minutes }, {
      people: people,
      device: ["s", "b", "p", "t"].indexOf(legacy.device) >= 0 ? legacy.device : null,
      mood: ["l", "c", "h", "f"].indexOf(legacy.mood) >= 0 ? legacy.mood : null,
      minutes: minutes,
      names: Array.isArray(legacy.names) ? legacy.names : [],
      now: typeof legacy.startedAt === "number" && legacy.startedAt > 0 ? legacy.startedAt : now
    });
    state.idx = Math.max(0, Math.min(Math.floor(legacy.idx) || 0, state.plan.length - 1));
    state.done = state.plan.slice(0, state.idx);
    state.status = legacy.playing && !legacy.finished ? "early-exit" : "ready";
    state.pendingFinished = !!legacy.finished;
    return state;
  }
  function progress(state, now) {
    now = now || Date.now();
    var total = state.plan.length;
    var remaining = state.plan.slice(state.idx).reduce(function (s, id) {
      var g = GAMES.get(id); return s + (g ? g.minutes : 0);
    }, 0);
    var elapsed = Math.max(0, (now - state.startedAt) / 60000);
    return {
      index: Math.min(state.idx, total), total: total,
      doneCount: state.done.length, skippedCount: state.skipped.length,
      percent: total ? Math.round(100 * (state.done.length + state.skipped.length) / total) : 100,
      current: state.idx < total ? state.plan[state.idx] : null,
      upcoming: state.plan.slice(state.idx + 1),
      elapsedMin: Math.round(elapsed),
      remainingBudgetMin: Math.max(0, Math.round(state.budgetMin - elapsed)),
      estimatedRemainingMin: remaining,
      strict: !!state.strict,
      estimatedOverBy: Math.max(0, remaining - Math.max(0, Math.round(state.budgetMin - elapsed))),
      overBudget: elapsed > state.budgetMin
    };
  }
  /* finished|skipped يتقدّمان؛ left يبقي الموضع (خروج مبكر لا إكمال) */
  function advance(state, outcome, now) {
    if (outcome === "start") { state.status = "playing"; state.currentStartedAt = now || Date.now(); return state; }
    if (outcome === "left") { state.status = "early-exit"; return state; }
    if (outcome === "resume") { state.status = "playing"; state.currentStartedAt = now || Date.now(); return state; }
    if (outcome === "finished" || outcome === "skipped") {
      if (state.idx < state.plan.length)
        (outcome === "finished" ? state.done : state.skipped).push(state.plan[state.idx]);
      state.idx++; state.currentStartedAt = null;
      state.status = state.idx >= state.plan.length ? "done" : "ready";
      return state;
    }
    if (outcome === "end") { state.status = "left"; return state; }
    return state;
  }
  function leaveOptions(state) {
    var cur = state.plan[state.idx], g = cur && GAMES.get(cur);
    var name = g ? g.name : "";
    if (state.status === "done") return [{ id: "new", label: "🧭 جلسة جديدة" }, { id: "close", label: "إغلاق" }];
    var opts = [];
    if (state.status === "early-exit") {
      opts.push({ id: "resume", label: "▶ أكملوها: «" + name + "»" });
      opts.push({ id: "skip", label: "⏭ تخطّوها" });
      opts.push({ id: "swap", label: "🔀 بدّلوها بلعبة ثانية" });
    } else if (cur) {
      opts.push({ id: "play", label: "▶ العبوا «" + name + "»" });
      opts.push({ id: "swap", label: "🔀 بدّلوها" });
    }
    opts.push({ id: "end-keep", label: "إنهاء الجلسة (يبقى تقدّمكم ونقاطكم)" });
    opts.push({ id: "end-clear", label: "إنهاء ومسح الجلسة" });
    return opts;
  }

  /* ===== الحفظ: الجلسة بمفتاحها، والأسماء بالمفتاح المشترك ===== */
  var SESSION_KEY = "alaab_organizer", HISTORY_KEY = "alaab_organizer_history";
  function serialize(state) { return JSON.stringify(state); }
  function deserialize(text) {
    try {
      var s = JSON.parse(text || "null");
      if (!s || s.v !== 1 || !Array.isArray(s.plan) || !s.plan.length) return null;
      if (!s.plan.every(function (id) { return !!GAMES.get(id); })) return null;
      s.idx = Math.max(0, Math.min(Math.floor(s.idx) || 0, s.plan.length));
      if (!Array.isArray(s.hrefs) || s.hrefs.length !== s.plan.length)
        s.hrefs = s.plan.map(function (id) { return GAMES.get(id).href; });
      s.done = Array.isArray(s.done) ? s.done : [];
      s.skipped = Array.isArray(s.skipped) ? s.skipped : [];
      s.names = cleanNames(s.names);
      s.teams = Array.isArray(s.teams) ? s.teams.map(cleanNames) : [];
      if (["ready", "playing", "early-exit", "done", "left"].indexOf(s.status) < 0) s.status = "ready";
      /* أُعيد التحميل وهي تُلعب: خروج مبكر بخياراته، لا «التالي» صامت */
      if (s.status === "playing") s.status = "early-exit";
      return s;
    } catch (e) { return null; }
  }
  function storageOf(opts) {
    if (opts && opts.storage) return opts.storage;
    try { return typeof localStorage !== "undefined" ? localStorage : null; } catch (e) { return null; }
  }
  function saveSession(state, opts) {
    var st = storageOf(opts); if (!st) return false;
    try { st.setItem(SESSION_KEY, serialize(state)); return true; } catch (e) { return false; }
  }
  function loadSession(opts) {
    var st = storageOf(opts); if (!st) return null;
    try { return deserialize(st.getItem(SESSION_KEY)); } catch (e) { return null; }
  }
  function clearSession(opts) {
    var st = storageOf(opts); if (!st) return;
    try { st.removeItem(SESSION_KEY); } catch (e) {}
  }
  /* الأسماء/الفرق: majlis_who {kind, names} + majlis_names — نفس ما
     تقرأه الألعاب، فلا تُكتب الأسماء مرتين في مكانين يتناقضان. */
  function saveNames(names, kind, opts) {
    var st = storageOf(opts), clean = cleanNames(names);
    if (!st || clean.length < 2) return false;
    try {
      st.setItem("majlis_who", JSON.stringify({ kind: kind === "players" ? "players" : "teams", names: clean }));
      st.setItem("majlis_names", JSON.stringify(clean));
      return true;
    } catch (e) { return false; }
  }
  function loadNames(opts) {
    var st = storageOf(opts); if (!st) return null;
    try {
      var w = JSON.parse(st.getItem("majlis_who") || "null");
      if (w && Array.isArray(w.names) && w.names.length >= 2)
        return { kind: w.kind === "players" ? "players" : "teams", names: cleanNames(w.names) };
    } catch (e) {}
    return null;
  }
  /* سجل اللعب الأخير باضمحلال: نصف عمر ٧ أيام، فلا تُحجب لعبة للأبد */
  function recordPlay(history, id, now) {
    history = history || {}; now = now || Date.now();
    var e = history[id] || { count: 0, last: 0 };
    e.count += 1; e.last = now; history[id] = e;
    return history;
  }
  function historyWeights(history, now) {
    now = now || Date.now(); var out = {};
    Object.keys(history || {}).forEach(function (id) {
      var e = history[id]; if (!e) return;
      var days = Math.max(0, (now - (e.last || 0)) / 86400000);
      out[id] = (e.count || 0) * Math.pow(0.5, days / 7);
    });
    return out;
  }
  function loadHistory(opts) {
    var st = storageOf(opts); if (!st) return {};
    try { return JSON.parse(st.getItem(HISTORY_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function saveHistory(history, opts) {
    var st = storageOf(opts); if (!st) return false;
    try { st.setItem(HISTORY_KEY, JSON.stringify(history)); return true; } catch (e) { return false; }
  }

  return {
    QUESTIONS: QUESTIONS, planSession: planSession, swapItem: swapItem, shortenPlan: shortenPlan,
    createSession: createSession, migrateLegacy: migrateLegacy, progress: progress, advance: advance,
    leaveOptions: leaveOptions, assignTeams: assignTeams, cleanNames: cleanNames,
    serialize: serialize, deserialize: deserialize,
    saveSession: saveSession, loadSession: loadSession, clearSession: clearSession,
    saveNames: saveNames, loadNames: loadNames,
    recordPlay: recordPlay, historyWeights: historyWeights,
    loadHistory: loadHistory, saveHistory: saveHistory,
    SESSION_KEY: SESSION_KEY, HISTORY_KEY: HISTORY_KEY, version: "2.12"
  };
});
