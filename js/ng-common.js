/* «ألعاب» — أساس مشترك للألعاب الأربع الجديدة (على نفس الموجة، عقلية المجلس،
   تلميح ما يتكرر، رسمة تتناقل): جهاز واحد يتنقّل بين اللاعبين بشاشات سرية،
   أسماء محفوظة (majlis_names)، بنوك بلا تكرار، تطبيع عربي، مؤقت، صوت،
   وتسجيل نتيجة في شيخ الجلسة/بطولة ألعاب عبر MAJLIS_HONOR. */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  function esc(s) { return AU.esc(s); } /* ALAAB_UTIL */
  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function shuf(a) { return AU.shuffle(a); }
  function uid(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  var AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; }); }

  /* تطبيع عربي للمقارنة: همزات، تاء مربوطة، ألف مقصورة، تشكيل، «ال» التعريف، ترقيم.
     حدود المعنى (6.5): الهمزة الأخيرة تُحذف من الطويل فقط (مساء=مسا، لكن ماء≠ما)،
     و«ال» لا تُنزع من الله/الآن/التي/الذي (كانت الله=له والآن=ان)، والأرقام العربية
     تتحول لا تُحذف (كانت سيارة١=سيارة٢)، وبدائل لهجية محسومة (شاهي=شاي، مويه=ماء). */
  var NORM_ALIAS = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
    "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ" };
  var NORM_KEEP_AL = { "الله": 1, "الان": 1, "التي": 1, "الذي": 1, "اللذين": 1, "اللاتي": 1, "اللواتي": 1 };
  function norm(s) {
    s = String(s == null ? "" : s).trim().toLowerCase();
    s = s.replace(/[٠-٩]/g, function (d) { return AR_DIGITS.indexOf(d); })
         .replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); });
    s = s.replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, "");
    s = s.replace(/[إأآٱ]/g, "ا").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
         .replace(/ة/g, "ه").replace(/ى/g, "ي");
    s = s.replace(/[^\u0621-\u064Aa-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    if (!s) return s;
    return s.split(" ").map(function (w) {
      if (w.length >= 4) w = w.replace(/ء/g, "");
      if (NORM_ALIAS[w]) return NORM_ALIAS[w];
      return w.length > 3 && w.indexOf("ال") === 0 && !NORM_KEEP_AL[w] ? w.slice(2) : w;
    }).join(" ");
  }
  /* تقارب صرفي: تساوٍ بعد التطبيع، أو بادئة بلاحقة صرفية فقط (بحر/بحري، كتاب/كتابي)
     لا أي حرفين (باب≠بابا، بحر≠بحرا) — اللاحقة من قائمة مغلقة */
  function nearWord(a, b) {
    a = norm(a); b = norm(b);
    if (!a || !b) return false;
    if (a === b) return true;
    var s = a.length <= b.length ? a : b, l = a.length <= b.length ? b : a;
    if (s.length < 3 || l.indexOf(s) !== 0) return false;
    return ["ي", "تي", "ات", "ون", "ين", "ان", "ه", "ها", "هم", "نا", "ك", "كم", "كن"].indexOf(l.slice(s.length)) >= 0;
  }

  /* بنك بلا تكرار عبر الجلسات: يُحفظ المستعمل في localStorage. عند النفاد
     لا يتصفّر الكل دفعة واحدة (كان يعيد عناصر لُعبت قبل جلستين): يبقى أحدث
     ٢٠٪ محظورًا ويُفتح الباقي، فلا يتكرر القريب أبدًا (مسار متعة 2.08) */
  function deck(key, items, idOf) {
    var used = Store.get(key, []);
    if (!Array.isArray(used)) used = [];
    function reopen() {
      var keep = Math.min(used.length, Math.max(1, Math.floor(items.length / 5)));
      used = keep ? used.slice(-keep) : [];
      var p = items.filter(function (it) { return used.indexOf(idOf(it)) < 0; });
      return p.length ? p : items.slice();
    }
    var pool = items.filter(function (it) { return used.indexOf(idOf(it)) < 0; });
    if (pool.length < Math.min(12, items.length)) pool = reopen();
    var order = shuf(pool), at = 0;
    return {
      next: function () {
        if (at >= order.length) { order = shuf(reopen()); at = 0; }
        var it = order[at++];
        used.push(idOf(it)); Store.set(key, used.slice(-2000));
        return it;
      },
      left: function () { return order.length - at; }
    };
  }

  /* أسماء: تفضيل المحفوظة من الكتالوج/البطولة، وإلا افتراضية */
  function savedNames(n, defaults) {
    var s = Store.get("majlis_names", []);
    var out = [];
    if (Array.isArray(s)) s.forEach(function (x) {
      x = String(x || "").trim().slice(0, 24);
      if (x && out.indexOf(x) < 0) out.push(x);
    });
    out = out.slice(0, Math.max(n, out.length));
    while (out.length < n) out.push(defaults[out.length % defaults.length] + (out.length >= defaults.length ? " " + arNum(Math.floor(out.length / defaults.length) + 1) : ""));
    return out;
  }
  function saveNames(names) {
    var clean = names.map(function (x) { return String(x || "").trim().slice(0, 24); }).filter(Boolean);
    if (clean.length) Store.set("majlis_names", clean);
  }

  /* صوت خفيف (WebAudio) — ينطفئ من الإعدادات */
  var ac = null, soundOn = true;
  function tone(f, d, type, v, delay) { if (soundOn) AU.tone(f, d, type, v || .07, delay); }
  var SFX = {};
  ["tap", "good", "bad", "tick", "fanfare"].forEach(function (n) {
    SFX[n] = function () {
      if (!soundOn) return;
      if (window.ALAAB_AUDIO) { ALAAB_AUDIO.play(n, { source: "ng" }); return; }
      ({ tap: function () { tone(660, .07, "triangle", .05); },
         good: function () { tone(660, .12, "triangle", .08); tone(880, .16, "triangle", .08, .1); },
         bad: function () { tone(220, .22, "sawtooth", .05); },
         tick: function () { tone(990, .05, "square", .035); },
         fanfare: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, .22, "triangle", .09, i * .13); }); }
      })[n]();
    };
  });

  /* مؤقت: onTick(secLeft) كل ثانية، onEnd عند الصفر. يرجّع دالة إيقاف */
  function timer(seconds, onTick, onEnd) {
    var left = seconds, stopped = false;
    if (onTick) onTick(left);
    var iv = setInterval(function () {
      if (stopped) return;
      left--;
      if (left <= 5 && left > 0) SFX.tick();
      if (onTick) onTick(Math.max(0, left));
      if (left <= 0) { clearInterval(iv); if (onEnd) onEnd(); }
    }, 1000);
    return function () { stopped = true; clearInterval(iv); };
  }

  /* — التعادل والنقاط (بنود ٩–١١): مراكز متساوية، لا فائز/لقب عند تعادل
     الكل أو صفر الكل، جولة فاصلة اختيارية أو حسم بالإحصاء أو فوز مشترك — */
  /* ترتيب تنافسي: المتعادلون نفس المركز والمركز التالي يقفز (١،١،٣) */
  function rankRows(rows) {
    var sorted = (rows || []).slice().sort(function (a, b) { return b.score - a.score; });
    var rank = 0, prev = null;
    return sorted.map(function (r, i) {
      if (prev === null || r.score !== prev) { rank = i + 1; prev = r.score; }
      return { name: r.name, score: r.score, badge: r.badge, noMedal: !!r.noMedal, rank: rank };
    });
  }
  function tieInfo(rows) {
    rows = rows || [];
    var best = rows.length ? Math.max.apply(null, rows.map(function (r) { return r.score; })) : 0;
    var leaders = rows.filter(function (r) { return r.score === best; });
    return { best: best, leaders: leaders, tied: leaders.length > 1,
      allTied: rows.length > 1 && leaders.length === rows.length,
      allZero: rows.length > 0 && rows.every(function (r) { return !(r.score > 0); }) };
  }
  /* جائزة إحصائية: الأعلى قيمةً (المتعادلون يتقاسمونها)، ولا جائزة إن
     القيمة صفر/أقل من الحد أو الكل متعادل فيها (لقب بلا معنى) */
  function topAward(items, nameOf, valOf, min) {
    var best = null, who = [];
    (items || []).forEach(function (x) {
      var v = valOf(x); if (v == null || isNaN(v)) return;
      if (best === null || v > best) { best = v; who = [nameOf(x)]; }
      else if (v === best) who.push(nameOf(x));
    });
    if (best === null || best <= (min || 0)) return null;
    if (items.length > 1 && who.length === items.length) return null;
    return { who: who.join(" و "), names: who, v: best };
  }
  /* حسم بالإحصاء: معايير مرتبة، أول معيار يفرّق يحدد الفائز؛
     crit: [{label, get, fmt?}] — fmt تعرض القيمة (للمعايير العكسية) */
  function decideTie(items, nameOf, crit) {
    var pool = (items || []).slice();
    for (var i = 0; i < (crit || []).length; i++) {
      var vals = pool.map(function (x) { return +crit[i].get(x) || 0; });
      var best = Math.max.apply(null, vals);
      var top = pool.filter(function (x, k) { return vals[k] === best; });
      if (top.length === 1) {
        var rest = vals.filter(function (v) { return v !== best; });
        var second = rest.length ? Math.max.apply(null, rest) : best;
        var fmt = crit[i].fmt || function (v) { return arNum(v); };
        return { winner: top[0], note: "🏅 كسر التعادل لصالح " + nameOf(top[0]) + ": " +
          crit[i].label + " (" + fmt(best) + " مقابل " + fmt(second) + ")" };
      }
      pool = top;
    }
    return { winner: null, note: "🤝 حتى الإحصاء متعادل — الفوز مشترك" };
  }
  /* لوحة لحظة الحسم: جولة فاصلة (اختيارية) / بالإحصاء / نخليها تعادل.
     الأزرار data-a: tie-round · tie-stat · tie-share */
  function tiePanelHTML(names, opts) {
    opts = opts || {};
    return '<div class="ng-card" role="group" aria-label="تعادل على الصدارة">' +
      '<p class="ng-verdict" style="color:#17323a">⚔️ تعادل بين ' +
      names.map(esc).join(" و ") + '!</p><p class="ng-sub" style="color:#17323a">كيف تحسمونها؟</p>' +
      '<div class="ng-row">' +
      (opts.round ? '<button type="button" class="ng-btn big" data-a="tie-round">⚡ ' +
        esc(opts.roundLabel || "جولة فاصلة") + "</button>" : "") +
      (opts.stat ? '<button type="button" class="ng-btn ghost" data-a="tie-stat">🏅 بالإحصاء: ' +
        esc(opts.stat) + "</button>" : "") +
      '<button type="button" class="ng-btn ghost" data-a="tie-share">🤝 نخليها تعادل</button>' +
      "</div></div>";
  }
  function tieNoteHTML(note) {
    return note ? '<p class="ng-sub" role="status">' + esc(note) + "</p>" : "";
  }

  /* — حماية النقر المزدوج/السريع —
     once(): معرف إجراء يُطالب به مرة واحدة (idempotent) ضد إعادة الإرسال
     وسباق المؤقت مع النقر. transitionGuard(): درع شفاف ٣٠٠ms بعد كل
     إجراء يغيّر الشاشة فيصدّ النقرة الثانية الواقعة على الزر الجديد تحت
     الإصبع (كشف سر اللاعب التالي/تخطي شاشة)، وقفل زمني للنقرات
     الاصطناعية (Enter/ريموت: detail=0) اللي تتجاوز الدرع. */
  function once() {
    var seen = {};
    return {
      claim: function (id) { if (seen[id]) return false; seen[id] = 1; return true; },
      has: function (id) { return !!seen[id]; }
    };
  }
  function transitionGuard(app, ms) {
    ms = ms || 300;
    var last = 0, shieldEl = null, shieldT = null;
    return {
      /* قبل تنفيذ إجراء تقدّم: يرجّع false إن نقرة اصطناعية سريعة مكررة */
      tryAdvance: function (e) {
        var now = Date.now();
        if (e && e.detail === 0 && now - last < ms) return false;
        last = now; return true;
      },
      /* كتابة اللاعب = قصد واضح، تلغي قفل النقرات الاصطناعية */
      reset: function () { last = 0; },
      /* بعد تغيير الشاشة: درع يبتلع النقرة الثانية لنفس الموضع */
      shield: function () {
        if (!app || !document.body) return;
        if (!shieldEl) {
          shieldEl = document.createElement("div");
          shieldEl.setAttribute("aria-hidden", "true");
          shieldEl.style.cssText = "position:fixed;inset:0;z-index:9999;background:transparent";
        }
        if (!shieldEl.parentNode) document.body.appendChild(shieldEl);
        if (shieldT) clearTimeout(shieldT);
        shieldT = setTimeout(function () {
          if (shieldEl && shieldEl.parentNode) shieldEl.parentNode.removeChild(shieldEl);
          shieldT = null;
        }, ms);
      }
    };
  }

  /* بث انتهاء فعلي مستقل عن تسجيل الشرف: نهاية صفر/تعادل الكل لعبة
     منتهية للمنظّم ولو لم تُسجَّل في شيخ الجلسة (مراجعة 2.10 D1). */
  function finish(game) {
    try {
      if (window.ALAAB_FINISH) window.ALAAB_FINISH(game);
      else if (window.parent !== window)
        window.parent.postMessage({ majlis: { alaabFinish: { v: 1, game: String(game || ""), at: Date.now() } } }, "*");
    } catch (e) {}
  }
  function record(game, uidv, standings, opts) {
    opts = opts || {};
    finish(game);
    /* صفر الكل أو تعادل الكل: لا فائز ولا لقب ولا تسجيل في شيخ الجلسة
       (الكل مركز أول يلوّث الإحصاء ويُحسب فوزًا للجميع) — مهما طلبت
       اللعبة allowZero. الصدارة المشتركة الجزئية تُسجَّل فوزًا مشتركًا. */
    var info = tieInfo(standings || []);
    if (!standings || standings.length < 2 || info.best <= 0 || info.allTied) return "";
    if (!window.MAJLIS_HONOR) return "";
    var winner = opts.winner || null;
    if (winner && !info.leaders.some(function (r) { return r.name === winner; })) winner = null;
    var awards = (opts.awards || []).filter(function (a) { return a && a.who; });
    MAJLIS_HONOR.record({ game: game, uid: uidv, team: !!opts.team,
      winner: winner, allowZero: !!opts.allowZero,
      standings: standings, awards: awards });
    return MAJLIS_HONOR.awardsHTML(awards);
  }

  /* شاشة تمرير الجهاز: لا يُعرض السر إلا بعد ضغطة صاحب الدور */
  function passHTML(icon, name, sub, btn) {
    return '<section class="ng-screen ng-pass">' +
      '<div class="ng-pass-ic" aria-hidden="true">' + icon + "</div>" +
      '<p class="ng-kicker">مرّروا الجهاز إلى</p>' +
      '<h2 class="ng-pass-name">' + esc(name) + "</h2>" +
      (sub ? '<p class="ng-sub">' + esc(sub) + "</p>" : "") +
      '<button type="button" class="ng-btn big" data-a="pass-ok" data-remote-first data-nav-first>' + esc(btn || "أنا " + name + " — يلا") + "</button>" +
      '<p class="ng-hint">الباقون: لا تطالعون الشاشة 🙈</p></section>';
  }

  /* محرر أسماء: حقول + إضافة/حذف، min/max */
  function namesHTML(names, min, max, label) {
    var h = '<div class="ng-names" role="group" aria-label="' + esc(label || "أسماء اللاعبين") + '">';
    names.forEach(function (n, i) {
      h += '<div class="ng-name-row"><span class="ng-avatar" aria-hidden="true">' + esc((n || "؟").trim().charAt(0) || "؟") + "</span>" +
        '<input class="ng-input" data-name="' + i + '" value="' + esc(n) + '" maxlength="24" autocomplete="off" aria-label="اسم اللاعب ' + arNum(i + 1) + '">' +
        (names.length > min ? '<button type="button" class="ng-icon-btn" data-a="name-del" data-v="' + i + '" aria-label="حذف ' + esc(n) + '">✕</button>' : "") +
        "</div>";
    });
    if (names.length < max) h += '<button type="button" class="ng-btn ghost" data-a="name-add">＋ لاعب زيادة</button>';
    return h + "</div>";
  }
  function readNames(root) {
    return [].slice.call(root.querySelectorAll("[data-name]")).map(function (i) { return i.value.trim().slice(0, 24); });
  }
  /* يعالج إضافة/حذف الأسماء؛ يرجّع القائمة الجديدة أو null إن لم يكن الحدث منها */
  function namesAction(a, v, names, root, defaults) {
    if (a === "name-add") { var cur = readNames(root); cur.push(defaults[cur.length % defaults.length]); return cur; }
    if (a === "name-del") { var c2 = readNames(root); c2.splice(+v, 1); return c2; }
    return null;
  }
  function validateNames(names, min) {
    var clean = names.map(function (n) { return n.trim(); });
    if (clean.some(function (n) { return !n; })) return "فيه اسم فاضي — عبّوه أو احذفوه";
    if (clean.length < min) return "تحتاجون " + arNum(min) + " لاعبين على الأقل";
    var seen = {};
    for (var i = 0; i < clean.length; i++) {
      var k = norm(clean[i]);
      if (seen[k]) return "الاسم «" + clean[i] + "» مكرر — غيّروا واحدًا منها";
      seen[k] = 1;
    }
    return "";
  }

  function chipsHTML(label, key, options, value) {
    return '<div class="ng-field"><span class="ng-label">' + esc(label) + '</span><div class="ng-chips" role="group" aria-label="' + esc(label) + '">' +
      options.map(function (o) {
        return '<button type="button" class="ng-chip" data-a="chip" data-k="' + key + '" data-v="' + esc(o[0]) + '" aria-pressed="' + String(String(o[0]) === String(value)) + '">' + esc(o[1]) + "</button>";
      }).join("") + "</div></div>";
  }

  function standingsHTML(rows, unit) {
    /* ميداليات بالمركز لا بالترتيب: المتعادلون نفس الميدالية والمركز
       (١،١،٣)، وصفر الكل بلا ميداليات ولا تمييز متصدر */
    var ranked = rankRows(rows);
    var max = ranked.length ? ranked[0].score : 0;
    var counts = {};
    ranked.forEach(function (r) { counts[r.rank] = (counts[r.rank] || 0) + 1; });
    return '<ol class="ng-stand">' + ranked.map(function (r) {
      var medal = r.score > 0 && r.rank <= 3 && !r.noMedal ? ["🥇", "🥈", "🥉"][r.rank - 1] : arNum(r.rank) + ".";
      return '<li class="' + (r.rank === 1 && r.score > 0 && !r.noMedal ? "top" : "") +
        (counts[r.rank] > 1 ? " tied" : "") + '" data-rank="' + r.rank +
        '" aria-label="المركز ' + arNum(r.rank) + (counts[r.rank] > 1 ? " (متعادل)" : "") + ": " + esc(r.name) + '">' +
        '<span class="ng-medal" aria-hidden="true">' + medal + "</span>" +
        '<span class="ng-stand-name">' + esc(r.name) + (r.badge ? ' <span class="ng-badge">' + esc(r.badge) + "</span>" : "") + "</span>" +
        '<span class="ng-bar"><i style="width:' + (max > 0 ? Math.round(100 * Math.max(0, r.score) / max) : 0) + '%"></i></span>' +
        '<b class="ng-stand-score">' + arNum(r.score) + (unit ? " " + esc(unit) : "") + "</b></li>";
    }).join("") + "</ol>";
  }

  /* استئناف طبيعي: تُحفظ حالة اللعبة الجارية، وبعد تحديث/انقطاع تُعرض
     «كمّلوا من وين وقفتوا» بدل ضياع الجلسة. */
  function saveState(key, state) { Store.set(key, state); }
  /* حالة محفوظة ناقصة/من إصدار أقدم لا تقتل الصفحة: مدقّق اللعبة يفحص
     الشكل كاملاً، والفاسد يُمسح وترجع اللعبة لشاشتها الأولى (P2 موجة/رسم). */
  function loadState(key, validate) {
    var s = Store.get(key, null);
    if (!s || typeof s !== "object" || Array.isArray(s)) return null;
    if (validate) {
      var ok = false;
      try { ok = !!validate(s); } catch (e) { ok = false; }
      if (!ok) { clearState(key); return null; }
    }
    return s;
  }
  function clearState(key) { try { localStorage.removeItem(key); } catch (e) {} }
  function resumeHTML(label) {
    return '<div class="ng-card" role="group" aria-label="استئناف لعبة محفوظة">' +
      '<p class="ng-sub" style="color:#17323a">⏸️ عندكم لعبة ما خلصت' + (label ? " — " + esc(label) : "") + "</p>" +
      '<div class="ng-row"><button type="button" class="ng-btn big" data-a="resume" data-remote-first data-nav-first>▶ كمّلوا من وين وقفتوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="discard">لعبة جديدة</button></div></div>';
  }

  window.NG = {
    esc: esc, Store: Store, shuf: shuf, uid: uid, arNum: arNum, norm: norm, nearWord: nearWord,
    deck: deck, savedNames: savedNames, saveNames: saveNames, SFX: SFX, timer: timer,
    record: record, finish: finish, passHTML: passHTML, namesHTML: namesHTML, readNames: readNames,
    namesAction: namesAction, validateNames: validateNames, chipsHTML: chipsHTML,
    standingsHTML: standingsHTML, rankRows: rankRows, tieInfo: tieInfo,
    topAward: topAward, decideTie: decideTie, tiePanelHTML: tiePanelHTML,
    tieNoteHTML: tieNoteHTML, once: once, transitionGuard: transitionGuard,
    saveState: saveState, loadState: loadState, clearState: clearState, resumeHTML: resumeHTML,
    setSound: function (on) { soundOn = !!on; },
    focusFirst: function (root) {
      /* العلامتان بمنتقيين منفصلين: جمعهما داخل قوسين واحدين بمسافة منتقٍ
         غير صالح يرمي بكل رندر، وحذف إحداهما يركّز على أول زر عادي بدل الأساسي */
      var el = root.querySelector("[data-remote-first]") || root.querySelector("[data-nav-first]") ||
        root.querySelector("input:not([type=hidden])") || root.querySelector("button:not([disabled])");
      /* 2.10: بلا تمرير — تركيز الدخول كان يمرّر الإعداد لزر البدء أسفل
         الشاشة فيغطي الشريط الثابت/الصوت الأسماء والخيارات */
      if (el && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches) el.focus({ preventScroll: true });
      else if (el && el.tagName === "BUTTON") el.focus({ preventScroll: true });
    }
  };
})();
