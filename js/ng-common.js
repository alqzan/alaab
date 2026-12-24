/* «ألعاب» — أساس مشترك للألعاب الأربع الجديدة (على نفس الموجة، عقلية المجلس،
   تلميح ما يتكرر، رسمة تتناقل): جهاز واحد يتنقّل بين اللاعبين بشاشات سرية،
   أسماء محفوظة (majlis_names)، بنوك بلا تكرار، تطبيع عربي، مؤقت، صوت،
   وتسجيل نتيجة في شيخ الجلسة/بطولة ألعاب عبر MAJLIS_HONOR. */
(function () {
  "use strict";
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function shuf(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function uid(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  var AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; }); }

  /* تطبيع عربي للمقارنة: همزات، تاء مربوطة، ألف مقصورة، تشكيل، «ال» التعريف، ترقيم */
  function norm(s) {
    s = String(s == null ? "" : s).trim().toLowerCase();
    s = s.replace(/[\u064B-\u0652\u0640]/g, "");
    s = s.replace(/[إأآٱ]/g, "ا").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
         .replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ء/g, "");
    s = s.replace(/[^\u0621-\u064Aa-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    s = s.split(" ").map(function (w) { return w.length > 3 && w.indexOf("ال") === 0 ? w.slice(2) : w; }).join(" ");
    return s;
  }
  /* تقارب صرفي: تساوٍ بعد التطبيع، أو أحدهما بادئة للآخر بفرق قصير (بحر/بحري، قهوة/قهوتي) */
  function nearWord(a, b) {
    a = norm(a); b = norm(b);
    if (!a || !b) return false;
    if (a === b) return true;
    var s = a.length <= b.length ? a : b, l = a.length <= b.length ? b : a;
    return s.length >= 3 && l.indexOf(s) === 0 && l.length - s.length <= 2;
  }

  /* بنك بلا تكرار عبر الجلسات: يُحفظ المستعمل في localStorage، ويتصفّر عند النفاد */
  function deck(key, items, idOf) {
    var used = Store.get(key, []);
    if (!Array.isArray(used)) used = [];
    var pool = items.filter(function (it) { return used.indexOf(idOf(it)) < 0; });
    if (pool.length < Math.min(12, items.length)) { used = []; pool = items.slice(); }
    var order = shuf(pool), at = 0;
    return {
      next: function () {
        if (at >= order.length) { used = []; order = shuf(items); at = 0; }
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
  function tone(f, d, type, v, delay) {
    if (!soundOn) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (delay || 0);
      o.type = type || "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(v || .07, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + .02);
    } catch (e) {}
  }
  var SFX = {
    tap: function () { tone(660, .07, "triangle", .05); },
    good: function () { tone(660, .12, "triangle", .08); tone(880, .16, "triangle", .08, .1); },
    bad: function () { tone(220, .22, "sawtooth", .05); },
    tick: function () { tone(990, .05, "square", .035); },
    fanfare: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, .22, "triangle", .09, i * .13); }); }
  };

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

  function record(game, uidv, standings, opts) {
    opts = opts || {};
    if (!window.MAJLIS_HONOR) return "";
    MAJLIS_HONOR.record({ game: game, uid: uidv, team: !!opts.team,
      winner: opts.winner || null, allowZero: !!opts.allowZero,
      standings: standings, awards: opts.awards || [] });
    return MAJLIS_HONOR.awardsHTML(opts.awards || []);
  }

  /* شاشة تمرير الجهاز: لا يُعرض السر إلا بعد ضغطة صاحب الدور */
  function passHTML(icon, name, sub, btn) {
    return '<section class="ng-screen ng-pass">' +
      '<div class="ng-pass-ic" aria-hidden="true">' + icon + "</div>" +
      '<p class="ng-kicker">مرّروا الجهاز إلى</p>' +
      '<h2 class="ng-pass-name">' + esc(name) + "</h2>" +
      (sub ? '<p class="ng-sub">' + esc(sub) + "</p>" : "") +
      '<button type="button" class="ng-btn big" data-a="pass-ok" data-remote-first>' + esc(btn || "أنا " + name + " — يلا") + "</button>" +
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
    var sorted = rows.slice().sort(function (a, b) { return b.score - a.score; });
    var max = Math.max(1, sorted.length ? sorted[0].score : 1);
    return '<ol class="ng-stand">' + sorted.map(function (r, i) {
      var medal = ["🥇", "🥈", "🥉"][i] || arNum(i + 1) + ".";
      return '<li class="' + (i === 0 ? "top" : "") + '"><span class="ng-medal" aria-hidden="true">' + medal + "</span>" +
        '<span class="ng-stand-name">' + esc(r.name) + (r.badge ? ' <span class="ng-badge">' + esc(r.badge) + "</span>" : "") + "</span>" +
        '<span class="ng-bar"><i style="width:' + Math.round(100 * Math.max(0, r.score) / max) + '%"></i></span>' +
        '<b class="ng-stand-score">' + arNum(r.score) + (unit ? " " + esc(unit) : "") + "</b></li>";
    }).join("") + "</ol>";
  }

  /* استئناف طبيعي: تُحفظ حالة اللعبة الجارية، وبعد تحديث/انقطاع تُعرض
     «كمّلوا من وين وقفتوا» بدل ضياع الجلسة. */
  function saveState(key, state) { Store.set(key, state); }
  function loadState(key) { var s = Store.get(key, null); return s && typeof s === "object" ? s : null; }
  function clearState(key) { try { localStorage.removeItem(key); } catch (e) {} }
  function resumeHTML(label) {
    return '<div class="ng-card" role="group" aria-label="استئناف لعبة محفوظة">' +
      '<p class="ng-sub" style="color:#17323a">⏸️ عندكم لعبة ما خلصت' + (label ? " — " + esc(label) : "") + "</p>" +
      '<div class="ng-row"><button type="button" class="ng-btn big" data-a="resume" data-remote-first>▶ كمّلوا من وين وقفتوا</button>' +
      '<button type="button" class="ng-btn ghost" data-a="discard">لعبة جديدة</button></div></div>';
  }

  window.NG = {
    esc: esc, Store: Store, shuf: shuf, uid: uid, arNum: arNum, norm: norm, nearWord: nearWord,
    deck: deck, savedNames: savedNames, saveNames: saveNames, SFX: SFX, timer: timer,
    record: record, passHTML: passHTML, namesHTML: namesHTML, readNames: readNames,
    namesAction: namesAction, validateNames: validateNames, chipsHTML: chipsHTML,
    standingsHTML: standingsHTML,
    saveState: saveState, loadState: loadState, clearState: clearState, resumeHTML: resumeHTML,
    setSound: function (on) { soundOn = !!on; },
    focusFirst: function (root) {
      var el = root.querySelector("[data-remote-first]") || root.querySelector("input:not([type=hidden])") ||
        root.querySelector("button:not([disabled])");
      if (el && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches) el.focus();
      else if (el && el.tagName === "BUTTON") el.focus();
    }
  };
})();
