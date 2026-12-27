/* «على نفس الموجة» — فريقان وقرص نصف دائري بين قطبين متضادين.
   الملمّح وحده يشوف الهدف السري (شاشة تمرير جهاز)، يعطي تلميحًا من كلمتين
   أو ثلاث بلا كلمات القطبين ولا أرقام ولا اتجاهات، وفريقه يحرّك الإبرة بمؤقت،
   والفريق الثاني يخمّن جهة الهدف. الكشف بمناطق ٢-٣-٤-٣-٢، والأول لسبع نقاط افتراضيًا. */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var BANK = window.WAVE_BANK || [], CATS = window.WAVE_CATS || [];
  var SKEY = "wv_settings_v1";
  var settings = Object.assign({ cat: "all", timer: 60, goal: 7, sound: 1,
    teams: ["الفريق الأزرق", "الفريق البرتقالي"] }, NG.Store.get(SKEY, {}));
  if (!Array.isArray(settings.teams) || settings.teams.length !== 2 ||
      !settings.teams.every(function (t) { return typeof t === "string" && t.trim() && t.length <= 24; }) ||
      NG.norm(settings.teams[0]) === NG.norm(settings.teams[1]))
    settings.teams = ["الفريق الأزرق", "الفريق البرتقالي"];
  /* إعدادات محفوظة فاسدة/من إصدار آخر لا تكسر اللعبة: قيم الشرائح فقط */
  if (!CATS.some(function (c) { return c.id === settings.cat; })) settings.cat = "all";
  if ([0, 30, 60, 90].indexOf(settings.timer) < 0) settings.timer = 60;
  if ([5, 7, 10, 15].indexOf(settings.goal) < 0) settings.goal = 7; /* ٥ سريعة شريحة قائمة — كانت تُعاد ٧ بعد التحميل */
  settings.sound = settings.sound ? 1 : 0;
  /* بطولة ألعاب/«مين بيلعب؟» بفريقين: الأسماء نفسها حتى تنتقل النتيجة للترتيب */
  (function () {
    var ft = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS();
    var who = !ft && window.MAJLIS_WHO && MAJLIS_WHO();
    var names = ft || (who && who.kind === "teams" ? who.names : null);
    if (names && names.length === 2) settings.teams = names.slice();
  })();
  NG.setSound(settings.sound);
  var game = null, stopTimer = null, err = "", pinAdvanceT = null;
  /* حماية النقر المزدوج/السريع (2.04): درع ٣٠٠ms بعد كل تقدّم يصدّ النقرة
     الثانية الواقعة على الزر الجديد تحت الإصبع (كشف سر/تخطي كشف/صفقة ثانية)،
     وقفل للنقرات الاصطناعية المتكررة — نفس نمط عقلية/تلميح/النصف. */
  var guard = NG.transitionGuard(app);
  var ADV = ["pass-ok", "clue-ok", "swap-pair", "decide", "lock", "side", "next", "start", "again", "resume", "discard", "home", "how"];
  var STATE_KEY = "wv_state_v1";
  function validSaved(s) {
    function num(v, lo, hi) { return typeof v === "number" && isFinite(v) && v >= lo && v <= hi; }
    if (["pass", "clue", "guess", "side", "reveal"].indexOf(s.phase) < 0) return false;
    if (!Array.isArray(s.teams) || s.teams.length !== 2) return false;
    if (!s.teams.every(function (t) { return t && typeof t.name === "string" && t.name && t.name.length <= 40 &&
        Number.isInteger(t.score) && t.score >= 0 && t.score <= 999 &&
        (t.bullseyes == null || (Number.isInteger(t.bullseyes) && t.bullseyes >= 0 && t.bullseyes <= 30)); })) return false;
    if (s.turn !== 0 && s.turn !== 1) return false;
    if (!Number.isInteger(s.rounds) || s.rounds < 0 || s.rounds > 30) return false;
    if (!s.pair || typeof s.pair.a !== "string" || !s.pair.a || s.pair.a.length > 60 ||
        typeof s.pair.b !== "string" || !s.pair.b || s.pair.b.length > 60) return false;
    if (!num(s.target, 0, 100) || !num(s.needle, 0, 100)) return false;
    if (typeof s.clue !== "string" || s.clue.length > 200) return false;
    if (s.stage != null && s.stage !== "suggest" && s.stage !== "decide") return false;
    if (s.pins != null && (!Array.isArray(s.pins) || s.pins.length > 3 ||
        !s.pins.every(function (v) { return num(v, 0, 100); }))) return false;
    if (s.side != null && s.side !== -1 && s.side !== 1) return false;
    if (s.swapped != null && typeof s.swapped !== "boolean") return false;
    if (s.over != null && typeof s.over !== "boolean") return false;
    if (s.deadlineAt != null && !num(s.deadlineAt, 0, 4102444800000)) return false;
    if (s.goal != null && [5, 7, 10, 15].indexOf(s.goal) < 0) return false;
    if (s.timerSecs != null && [0, 30, 60, 90].indexOf(s.timerSecs) < 0) return false;
    if (s.cat != null && typeof s.cat !== "string") return false;
    if (s.uid != null && (typeof s.uid !== "string" || s.uid.length > 60)) return false;
    return true;
  }
  var saved = NG.loadState(STATE_KEY, validSaved);

  function saveSettings() { NG.Store.set(SKEY, settings); }
  function pool(cat) { var c = cat || settings.cat; return c === "all" ? BANK : BANK.filter(function (x) { return x.cat === c; }); }
  /* إعدادات المباراة مجمّدة عند البدء وفي اللقطة (P1-4): تغيير شرائح
     الرئيسية قبل الاستئناف لا يبدّل هدف/وقت/فئة مباراة جارية */
  function matchGoal() { return game && game.goal ? game.goal : settings.goal; }
  function matchTimer() { return game && game.timerSecs != null ? game.timerSecs : settings.timer; }

  /* ---------- هندسة القرص: ٠ عند القطب الأول (يمين) و١٠٠ عند الثاني (يسار) ---------- */
  var CX = 300, CY = 300, R = 270;
  function pt(v, r) {
    var phi = Math.PI * v / 100;
    return [CX + r * Math.cos(phi), CY - r * Math.sin(phi)];
  }
  function wedge(v1, v2, r, fill, cls) {
    v1 = Math.max(0, v1); v2 = Math.min(100, v2);
    if (v2 <= v1) return "";
    var p1 = pt(v1, r), p2 = pt(v2, r);
    /* sweep=0: القوس يمرّ فوق المحور (نصف دائرة علوية) — كان 1 فانقلبت
       المناطق تحت القرص واختفى المقياس كله عن الشاشة */
    return '<path class="' + (cls || "zone") + '" fill="' + fill + '" d="M' + CX + " " + CY +
      " L" + p1[0].toFixed(1) + " " + p1[1].toFixed(1) +
      " A" + r + " " + r + " 0 0 0 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1) + ' Z"/>';
  }
  function semi(r, fill, cls, extra) {
    var p1 = pt(0, r), p2 = pt(100, r);
    return '<path class="' + cls + '" fill="' + fill + '" ' + (extra || "") + ' d="M' + p1[0].toFixed(1) + " " + p1[1].toFixed(1) +
      " A" + r + " " + r + " 0 0 0 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1) + ' Z"/>';
  }
  /* مناطق حلقية (annulus) لا أسافين للمركز: سمك اللون ثابت على القوس،
     وتدرّج قيمة واحد من الهوية ذهبي←مرجاني←مرجاني داكن (قلب الإصابة)،
     والإبرة الليلية بهالة كريمية مقروءة فوقها كلها (تدقيق audit-wave م٢/م٦/ع٢) */
  var ZONES = [ { half: 12, pts: 2, fill: "#f2b33d" }, { half: 7.5, pts: 3, fill: "#ff6b4a" },
                { half: 3, pts: 4, fill: "#c22e1c" } ];
  var R_IN = 168;
  function annulus(v1, v2, fill, cls) {
    v1 = Math.max(0, v1); v2 = Math.min(100, v2);
    if (v2 <= v1) return "";
    var o1 = pt(v1, R), o2 = pt(v2, R), i2 = pt(v2, R_IN), i1 = pt(v1, R_IN);
    return '<path class="' + cls + '" fill="' + fill + '" d="M' + o1[0].toFixed(1) + " " + o1[1].toFixed(1) +
      " A" + R + " " + R + " 0 0 0 " + o2[0].toFixed(1) + " " + o2[1].toFixed(1) +
      " L" + i2[0].toFixed(1) + " " + i2[1].toFixed(1) +
      " A" + R_IN + " " + R_IN + " 0 0 1 " + i1[0].toFixed(1) + " " + i1[1].toFixed(1) + ' Z"/>';
  }
  function pointsFor(needle, target) {
    var d = Math.abs(needle - target);
    if (d <= 3) return 4; if (d <= 7.5) return 3; if (d <= 12) return 2; return 0;
  }
  function needleText(v) {
    if (v < 18) return "قرب «" + game.pair.a + "»";
    if (v < 40) return "بين المنتصف و«" + game.pair.a + "»";
    if (v <= 60) return "قرب المنتصف";
    if (v <= 82) return "بين المنتصف و«" + game.pair.b + "»";
    return "قرب «" + game.pair.b + "»";
  }
  function dialSVG(opts) {
    /* opts: {target, needle, reveal, interactive, locked, hideNeedle, cursor, pins, pair} */
    var pair = opts.pair || (game && game.pair) || { a: "القطب الأول", b: "القطب الثاني" };
    var needle = opts.needle == null ? 50 : opts.needle;
    var h = '<svg class="ng-dial wv-dial' + (opts.interactive ? " is-live" : "") + (opts.locked ? " is-locked" : "") +
      '" id="dial" viewBox="0 0 600 330" role="' + (opts.interactive ? "slider" : "img") + '"' +
      (opts.interactive ? ' tabindex="0" aria-label="' + (opts.cursor ? "موضع اقتراحك: حرّكوه بالأسهم ثم Enter للدبوس، أو المسوا القرص" : "إبرة القرص: حرّكوها بالأسهم أو اللمس أو السحب") + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(needle) +
        '" aria-valuetext="' + NG.esc(needleText(needle)) + '"' : ' aria-label="قرص الموجة بين «' + NG.esc(pair.a) + "» و«" + NG.esc(pair.b) + '»"') + ">";
    h += '<defs>' +
      '<linearGradient id="wvFace" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#f0b294"/><stop offset=".5" stop-color="#fff6e9"/><stop offset="1" stop-color="#9fd3c9"/></linearGradient>' +
      '<radialGradient id="wvHub" cx=".38" cy=".34" r=".85">' +
      '<stop offset="0" stop-color="#ffd98a"/><stop offset=".62" stop-color="#f2b33d"/><stop offset="1" stop-color="#c98a1d"/></radialGradient></defs>';
    /* هيكل الراديو: إطار ليلي بحافة ذهبية ثم وجه كريمي بتدرّج القطبين
       (مرجاني يسارًا عند القطب الثاني، فيروزي يمينًا عند الأول) */
    h += semi(R + 14, "#0b2a32", "wv-rim");
    h += semi(R, "url(#wvFace)", "wv-face");
    [132, 92].forEach(function (r) {
      var p1 = pt(0, r), p2 = pt(100, r);
      h += '<path class="wv-guide" d="M' + p1[0].toFixed(1) + " " + p1[1].toFixed(1) +
        " A" + r + " " + r + " 0 0 0 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1) + '"/>';
    });
    /* أشعة مقياس خفيفة داخل الوجه: تربط المحور بالحلقة وتكسر فراغ المنتصف */
    for (var sv = 10; sv < 100; sv += 10) {
      var sa = pt(sv, 44), sb = pt(sv, R_IN - 6);
      h += '<line class="wv-spoke" x1="' + sa[0].toFixed(1) + '" y1="' + sa[1].toFixed(1) +
        '" x2="' + sb[0].toFixed(1) + '" y2="' + sb[1].toFixed(1) + '"/>';
    }
    /* حدّ الحلقة الداخلية: يفصل شريط المناطق عن وجه القرص حتى بلا هدف */
    var ip1 = pt(0, R_IN), ip2 = pt(100, R_IN);
    h += '<path class="wv-ring-in" d="M' + ip1[0].toFixed(1) + " " + ip1[1].toFixed(1) +
      " A" + R_IN + " " + R_IN + " 0 0 0 " + ip2[0].toFixed(1) + " " + ip2[1].toFixed(1) + '"/>';
    var badges = "";
    if (opts.target != null) {
      ZONES.forEach(function (z) {
        h += annulus(opts.target - z.half, opts.target + z.half, z.fill,
          "zone wv-zone wv-z" + z.pts + (opts.reveal ? " wv-zone-in" : ""));
      });
      /* علامة هدف مستقلة عن الإبرة: معيّن ذهبي عند الحافة + خط متقطع عبر الحلقة */
      var tp = pt(opts.target, R + 2), hp = pt(opts.target, R_IN);
      h += '<line class="wv-target-line" x1="' + hp[0].toFixed(1) + '" y1="' + hp[1].toFixed(1) +
        '" x2="' + tp[0].toFixed(1) + '" y2="' + tp[1].toFixed(1) + '"/>' +
        '<polygon class="wv-target-mark" points="' + tp[0].toFixed(1) + "," + (tp[1] - 19).toFixed(1) + " " +
        (tp[0] + 15).toFixed(1) + "," + tp[1].toFixed(1) + " " + tp[0].toFixed(1) + "," + (tp[1] + 19).toFixed(1) + " " +
        (tp[0] - 15).toFixed(1) + "," + tp[1].toFixed(1) + '"/>';
      /* شارات ٢-٣-٤-٣-٢ بالجهتين على منتصف الحلقة؛ المقصوصة عند قطب تُخفى */
      [[2, opts.target - 12, opts.target - 7.5, 246], [3, opts.target - 7.5, opts.target - 3, 190],
       [4, opts.target - 3, opts.target + 3, 219],
       [3, opts.target + 3, opts.target + 7.5, 190], [2, opts.target + 7.5, opts.target + 12, 246]].forEach(function (seg) {
        var lo = Math.max(0, seg[1]), hi = Math.min(100, seg[2]);
        if (hi - lo < (seg[0] === 4 ? 3 : 2.4)) return;
        var p = pt((lo + hi) / 2, seg[3]);
        badges += '<g class="wv-zone-badge' + (opts.reveal ? " wv-zone-in" : "") + '">' +
          '<circle cx="' + p[0].toFixed(0) + '" cy="' + p[1].toFixed(0) + '" r="16"/>' +
          '<text x="' + p[0].toFixed(0) + '" y="' + (p[1] + 8).toFixed(0) + '" text-anchor="middle">' + NG.arNum(seg[0]) + "</text></g>";
      });
    }
    /* تدريج الراديو: صغير كل ٥ وكبير كل ١٠، والمنتصف ذهبي بنقطة */
    for (var v = 0; v <= 100; v += 5) {
      var major = v % 10 === 0, a = pt(v, R - 4), b = pt(v, R - (v === 50 ? 34 : major ? 26 : 15));
      h += '<line class="wv-tick' + (v === 50 ? " wv-tick-mid" : major ? " wv-tick-major" : "") +
        '" x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '"/>';
    }
    var mp = pt(50, R - 44);
    h += '<circle class="wv-tick-dot" cx="' + mp[0].toFixed(1) + '" cy="' + mp[1].toFixed(1) + '" r="5"/>';
    /* غطاءا طرفي القوس بلوني القطبين: يربطان البطاقة تحت القرص بطرفه */
    var e0 = pt(0, R), e1 = pt(100, R);
    h += '<circle class="wv-end wv-end-a" cx="' + e0[0] + '" cy="' + e0[1] + '" r="11"/>' +
         '<circle class="wv-end wv-end-b" cx="' + e1[0] + '" cy="' + e1[1] + '" r="11"/>';
    if (opts.cursor) {
      /* مرحلة الاقتراح: مؤشر موضع مجوّف لا إبرة — ما يرسّخ الفريق عند المنتصف */
      var cp = pt(needle, (R + R_IN) / 2), cb = pt(needle, 40);
      h += '<g id="wv-cursor"><line class="wv-cursor-line" x1="' + cb[0].toFixed(1) + '" y1="' + cb[1].toFixed(1) +
        '" x2="' + cp[0].toFixed(1) + '" y2="' + cp[1].toFixed(1) + '"/>' +
        '<circle class="wv-cursor-ring" cx="' + cp[0].toFixed(1) + '" cy="' + cp[1].toFixed(1) + '" r="16"/></g>';
    } else if (!opts.hideNeedle) {
      /* إبرة ليلية بهالة كريمية: مقروءة فوق الذهبي والمرجاني والداكن والكريمي */
      var deg = ((50 - needle) * 1.8).toFixed(2);
      h += '<g id="needle" class="wv-needle' + (opts.reveal ? " wv-needle-in" : "") +
        '" style="transform:rotate(' + deg + 'deg)">' +
        '<polygon class="wv-needle-tail" points="292,300 308,300 304,324 296,324"/>' +
        '<polygon class="wv-needle-halo" points="287,304 313,304 305,50 295,50"/>' +
        '<polygon class="wv-needle-blade" points="292,304 308,304 302.5,56 297.5,56"/>' +
        '<circle class="wv-needle-grip" cx="300" cy="150" r="14"/>' +
        '<circle class="wv-needle-tip" cx="300" cy="48" r="10"/></g>';
    }
    /* دبابيس اقتراحات الفريق على حلقة المقياس نفسها، فوق الإبرة حتى تُقرأ أرقامها */
    (opts.pins || []).forEach(function (v, i) {
      var pp = pt(v, (R + R_IN) / 2), pr = pt(v, R - 6);
      h += '<g class="wv-pin' + (opts.pinsDim ? " is-dim" : "") + '">' +
        '<line class="wv-pin-stem" x1="' + pp[0].toFixed(0) + '" y1="' + pp[1].toFixed(0) +
        '" x2="' + pr[0].toFixed(0) + '" y2="' + pr[1].toFixed(0) + '"/>' +
        '<circle cx="' + pp[0].toFixed(0) + '" cy="' + pp[1].toFixed(0) + '" r="20"/>' +
        '<text x="' + pp[0].toFixed(0) + '" y="' + (pp[1] + 7).toFixed(0) + '" text-anchor="middle">' + NG.arNum(i + 1) + "</text></g>";
    });
    h += '<circle class="wv-hub-ring" cx="' + CX + '" cy="' + CY + '" r="21"/>' +
      '<circle class="wv-hub" cx="' + CX + '" cy="' + CY + '" r="16" fill="url(#wvHub)"/>' +
      '<circle class="wv-hub-dot" cx="' + CX + '" cy="' + CY + '" r="5"/>' + badges + "</svg>";
    return h;
  }
  function dialHTML(opts) {
    var badge = opts.secret ? '<span class="wv-dial-badge wv-badge-secret">سرّي — عيونك بس</span>' :
      opts.locked ? '<span class="wv-dial-badge wv-badge-locked">الإبرة مثبّتة</span>' : "";
    return '<div class="ng-dial-box wv-dial-panel' + (opts.secret ? " is-secret" : "") +
      (opts.reveal ? " is-reveal" : "") + '">' + badge + dialSVG(opts) +
      '<div class="ng-poles wv-poles">' +
      '<span class="pole-r wv-pole wv-pole-a"><i aria-hidden="true"></i>' + NG.esc(game.pair.a) + "</span>" +
      '<span class="pole-l wv-pole wv-pole-b"><i aria-hidden="true"></i>' + NG.esc(game.pair.b) + "</span></div></div>";
  }
  function scorebar() {
    return '<div class="ng-scorebar wv-scorebar" aria-label="النتيجة">' + game.teams.map(function (t, i) {
      return '<span class="ng-score-pill wv-score wv-team-' + i + (game.turn === i ? " turn" : "") + '">' +
        '<i class="wv-team-dot" aria-hidden="true"></i><span class="wv-score-name">' + NG.esc(t.name) + "</span>" +
        (game.turn === i ? '<em class="wv-turn-tag">دوره</em>' : "") +
        "<b>" + NG.arNum(t.score) + "</b></span>";
    }).join("") + '<span class="ng-score-pill wv-goal">الأول لـ' + NG.arNum(matchGoal()) +
      " · باقي للصدارة " + NG.arNum(Math.max(0, matchGoal() - Math.max(game.teams[0].score, game.teams[1].score))) + "</span></div>";
  }
  /* أيقونات SVG أصلية بدل الإيموجي المهيمن (DESIGN.md) */
  var IC = {
    radio: '<svg viewBox="0 0 120 84" aria-hidden="true"><path class="ic-arc" d="M14 66 A48 48 0 0 1 106 66"/><path class="ic-arc ic-arc2" d="M30 66 A32 32 0 0 1 90 66"/><line class="ic-needle" x1="60" y1="66" x2="86" y2="30"/><circle class="ic-hub" cx="60" cy="66" r="7"/><circle class="ic-tip" cx="88" cy="27" r="5"/><path class="ic-wave" d="M96 12 a14 14 0 0 1 10 12"/><path class="ic-wave" d="M102 4 a22 22 0 0 1 14 18"/></svg>',
    eyeOff: '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="ic-eye" d="M6 32 Q32 10 58 32 Q32 54 6 32 Z"/><circle class="ic-pupil" cx="32" cy="32" r="8"/><line class="ic-slash" x1="12" y1="54" x2="52" y2="10"/></svg>',
    target: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="ic-ring1" cx="32" cy="32" r="26"/><circle class="ic-ring2" cx="32" cy="32" r="17"/><circle class="ic-ring3" cx="32" cy="32" r="8"/></svg>',
    flame: '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="ic-flame" d="M32 4 Q44 20 50 32 Q54 46 44 55 Q32 64 20 55 Q10 46 15 33 Q19 24 26 17 Q25 27 31 31 Q29 16 32 4 Z"/></svg>',
    check: '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="ic-check" d="M12 34 L27 49 L53 16"/></svg>',
    miss: '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="ic-arc" d="M10 50 A24 24 0 0 1 54 50"/><line class="ic-needle" x1="32" y1="50" x2="14" y2="34"/><circle class="ic-hub" cx="32" cy="50" r="5"/><path class="ic-wave" d="M44 14 a12 12 0 0 1 8 10"/></svg>',
    trophy: '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="ic-cup" d="M18 8 h28 v14 a14 14 0 0 1 -28 0 Z"/><path class="ic-ear" d="M18 13 H8 a10 10 0 0 0 12 12"/><path class="ic-ear" d="M46 13 h10 a10 10 0 0 1 -12 12"/><rect class="ic-stem" x="29" y="36" width="6" height="10"/><rect class="ic-base" x="20" y="48" width="24" height="7" rx="3"/></svg>',
    lock: '<svg class="wv-ic-inline" viewBox="0 0 64 64" aria-hidden="true"><rect class="ic-lock-body" x="14" y="28" width="36" height="28" rx="7"/><path class="ic-lock-shackle" d="M22 28 v-6 a10 10 0 0 1 20 0 v6"/><circle class="ic-lock-dot" cx="32" cy="42" r="5"/></svg>',
    swap: '<svg class="wv-ic-inline" viewBox="0 0 64 64" aria-hidden="true"><path class="ic-swap" d="M14 24 h32 M38 13 l11 11 -11 11 M50 44 H18 M26 33 L15 44 l11 11"/></svg>',
    chevR: '<svg class="wv-ic-inline wv-chev" viewBox="0 0 64 64" aria-hidden="true"><path d="M24 12 L44 32 L24 52"/></svg>',
    chevR2: '<svg class="wv-ic-inline wv-chev" viewBox="0 0 64 64" aria-hidden="true"><path d="M14 12 L34 32 L14 52 M34 12 L54 32 L34 52"/></svg>',
    chevL: '<svg class="wv-ic-inline wv-chev" viewBox="0 0 64 64" aria-hidden="true"><path d="M40 12 L20 32 L40 52"/></svg>',
    chevL2: '<svg class="wv-ic-inline wv-chev" viewBox="0 0 64 64" aria-hidden="true"><path d="M50 12 L30 32 L50 52 M30 12 L10 32 L30 52"/></svg>'
  };

  /* ---------- التحقق من التلميح ---------- */
  /* اتجاه/موضع/أرقام مكتوبة: «باليمين» و«يمينًا» و«بالنص» و«ثمانين» كانت
     تمرّ لأن المقارنة حرفية — نجرّب صيغ الكلمة بلا سوابق (ب/ل/و/ال)
     وبلا لواحق صرفية، ولا نرفض إلا إن بقيت كلمة محظورة فعلًا */
  var BANNED = ["يمين", "يسار", "شمال", "جنوب", "شرق", "غرب", "فوق", "تحت", "وسط", "منتصف", "نص",
    "طرف", "قطب", "حافة", "اتجاه", "جهة", "ناحية", "أقصى", "أدنى", "أول", "ثاني", "نصف", "درجة", "بالمئة", "بالمية",
    "صفر", "واحد", "اثنين", "اثنان", "ثلاثة", "ثلاث", "أربعة", "أربع", "خمسة", "خمس", "ستة", "ست",
    "سبعة", "سبع", "ثمانية", "ثمان", "تسعة", "تسع", "عشرة", "عشر",
    "عشرين", "ثلاثين", "أربعين", "خمسين", "ستين", "سبعين", "ثمانين", "تسعين", "مية", "مئة", "مائة", "ألف"];
  var BANNED_N = BANNED.map(function (b) { return NG.norm(b); });
  function clueWords(clue) {
    /* التطبيع يفصل الترقيم والشرطات: «أ-ب-ج-د» أربع كلمات لا كلمة */
    var n = NG.norm(clue);
    return n ? n.split(" ") : [];
  }
  function wordForms(w) {
    var forms = [w], cur = [w], i, j, x;
    for (i = 0; i < 3; i++) {
      var next = [];
      cur.forEach(function (c) {
        ["بال", "وال", "فال", "كال", "لل", "ال", "ب", "ل", "و", "ف", "ك"].forEach(function (p) {
          if (c.length > p.length + 1 && c.indexOf(p) === 0) next.push(c.slice(p.length));
        });
      });
      next.forEach(function (n) { if (forms.indexOf(n) < 0) forms.push(n); });
      cur = next;
    }
    var base = forms.slice();
    base.forEach(function (c) {
      ["ها", "هم", "نا", "كم", "كن", "تي", "ات", "ون", "ين", "ان", "ه", "ي", "ك", "ا"].forEach(function (s) {
        if (c.length > s.length + 1 && c.slice(-s.length) === s) {
          x = c.slice(0, -s.length);
          if (forms.indexOf(x) < 0) forms.push(x);
        }
      });
    });
    for (j = 0; j < forms.length; j++) if (!forms[j]) forms.splice(j--, 1);
    return forms;
  }
  function clueError(clue, pair) {
    var words = clueWords(clue);
    if (words.length < 2 || words.length > 3) return "التلميح كلمتين أو ثلاث بس — لا أكثر ولا أقل";
    if (/[0-9٠-٩۰-۹]/.test(clue)) return "ممنوع الأرقام بالتلميح";
    var poleWords = (pair.a + " " + pair.b).split(/\s+/);
    var shown = clue.trim().split(/\s+/).filter(Boolean);
    for (var i = 0; i < words.length; i++) {
      var forms = wordForms(words[i]), label = shown[i] || words[i];
      if (forms.some(function (f) { return BANNED_N.indexOf(f) >= 0; }))
        return "ممنوع كلمات الاتجاه والأرقام («" + label + "») — لمّحوا بالمثال نفسه";
      if (forms.some(function (f) {
            return poleWords.some(function (p) { return NG.nearWord(f, p); });
          }))
        return "«" + label + "» من كلمات القطبين — ممنوعة بالتلميح";
    }
    return "";
  }

  /* ---------- الشاشات ---------- */
  function renderHome(keepScroll) {
    var keepY = keepScroll ? window.scrollY : 0;
    game = null; err = "";
    /* P1-4: مع استئناف قائم تُخفى الشرائح كلها — إعدادات المباراة مجمّدة
       في اللقطة، وتغييرها يكون بعد «لعبة جديدة» فقط */
    var hasResume = !!(saved && saved.phase !== "over");
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen wv-home">' +
      '<div class="wv-hero" aria-hidden="true">' + IC.radio + "</div>" +
      '<h1 class="ng-title">على نفس <span class="acc">الموجة</span></h1>' +
      '<p class="ng-sub">قطبان متضادان وهدف سري ما يشوفه إلا الملمّح. تلميح قصير، وإبرة فريقكم لازم توصل لنفس الموجة!</p>' +
      '<ol class="wv-steps" aria-label="خطوات اللعب"><li><b>' + NG.arNum(1) + "</b> الملمّح يشوف الهدف</li>" +
      "<li><b>" + NG.arNum(2) + "</b> يلمّح بكلمتين أو ثلاث</li>" +
      "<li><b>" + NG.arNum(3) + "</b> اقتراحات الفريق ثم حسم الكابتن</li></ol>" +
      (saved && saved.phase !== "over" ? NG.resumeHTML(saved.teams.map(function (t) { return t.name + " " + NG.arNum(t.score); }).join(" · ")) : "") +
      '<div class="ng-card wv-setup"><div class="ng-field"><span class="ng-label">اسم الفريقين</span>' +
      '<div class="ng-names">' + settings.teams.map(function (t, i) {
        return '<div class="ng-name-row"><span class="ng-avatar wv-avatar-' + i + '" aria-hidden="true"></span>' +
          '<input class="ng-input" data-team="' + i + '" value="' + NG.esc(t) + '" maxlength="24" aria-label="اسم الفريق ' + NG.arNum(i + 1) + '"></div>';
      }).join("") + "</div></div>" +
      (hasResume ? '<p class="ng-hint">⏸️ إعدادات المباراة المنقطعة ثابتة كما بدأت — كمّلوها، أو «لعبة جديدة» لتغيير الإعدادات</p>' :
      NG.chipsHTML("فئة الأضداد", "cat", CATS.map(function (c) { return [c.id, c.name]; }), settings.cat) +
      NG.chipsHTML("وقت تحريك الإبرة", "timer", [[30, "٣٠ ثانية"], [60, "٦٠ ثانية"], [90, "٩٠ ثانية"], [0, "بدون وقت"]], settings.timer) +
      /* متعة 2.08 (مراجعة عدائية): لعب متوسط مقاس أخذ ١٢ جولة/١١٦ ضغطة
         لهدف ٧ — خيار ٥ سريعة لمجلس عابر، والافتراضي يبقى ٧. */
      NG.chipsHTML("الفوز عند", "goal", [[5, "٥ سريعة"], [7, "٧ نقاط"], [10, "١٠ نقاط"], [15, "١٥ نقطة"]], settings.goal) +
      NG.chipsHTML("الصوت", "sound", [[1, "شغال"], [0, "مطفي"]], settings.sound)) +
      '<p class="ng-err" id="err" role="alert"></p>' +
      '<div class="ng-row wv-cta"><button type="button" class="ng-btn big wv-start" data-a="start" data-remote-first data-nav-first>ابدأوا اللعب</button>' +
      '<button type="button" class="ng-btn ghost" data-a="how">كيف نلعب؟</button></div></div>' +
      '<p class="ng-hint">فريقان · جهاز واحد يتنقّل للملمّح · بنك ' + NG.arNum(BANK.length) + " زوج أضداد</p>" +
      "</section></div>";
    if (window.scrollTo) window.scrollTo(0, keepY);
    /* وحدة الريموت تعيد التركيز بعد ٤٠ms وتمّرر لزر البدء: نرجع لمكاننا بعدها */
    setTimeout(function () { if (window.scrollTo) window.scrollTo(0, keepY); }, 90);
    if (!keepScroll) setTimeout(function () { if (window.scrollTo) window.scrollTo(0, 0); }, 500);
  }
  function renderHow() {
    app.innerHTML = '<div class="ng-wrap"><section class="ng-screen">' +
      '<h1 class="ng-title">كيف نلعب؟</h1><div class="ng-card wide"><ol class="ng-rules">' +
      "<li>يطلع <b>قطبان متضادان</b> على قرص نصف دائري، وموضع <b>هدف سري</b> يشوفه ملمّح الفريق وحده بعد تمرير الجهاز له.</li>" +
      "<li>الملمّح يكتب <b>تلميحًا من كلمتين أو ثلاث</b> يعبّر عن موضع الهدف — ممنوع كلمات القطبين والأرقام وكلمات الاتجاه (يمين/يسار…).</li>" +
      "<li><b>مرحلة الاقتراحات:</b> كل واحد من الفريق يلمس القرص ويحط <b>دبوس اقتراحه</b> (٣ دبابيس بالكثير) — بلا ما أحد يفرض رأيه.</li>" +
      "<li><b>مرحلة الحسم:</b> كابتن الجولة (واحد من الفريق غير الملمّح، يتبدّل كل جولة) يحرّك <b>الإبرة</b> بين الدبابيس ويعتمدها بزر واحد. المؤقت مقسوم بين المرحلتين ويتقدم وحده.</li>" +
      "<li>الفريق الثاني يخمّن: الهدف <b>باتجاه أي قطب</b> من الإبرة؟ صح = نقطة — إلا إذا جاب فريق الإبرة قلب الهدف (٤) فما فيه نقطة جهة.</li>" +
      "<li>الكشف بمناطق <b>٢-٣-٤-٣-٢</b>: كل ما قربت الإبرة من قلب الهدف زادت النقاط.</li>" +
      "<li>يتبادل الفريقان التلميح، والأول لـ<b>" + NG.arNum(settings.goal) + " نقاط</b> بعد تساوي الأدوار يفوز — ولو طالت المباراة فالأعلى بعد ٣٠ جولة.</li>" +
      '</ol><figure class="wv-how-dial">' +
      dialSVG({ target: 68, needle: 63, pair: { a: "بارد", b: "حار" } }) +
      '<figcaption>المعيّن الذهبي = الهدف السري · الإبرة الليلية = تخمين الفريق · المناطق ٢-٣-٤-٣-٢ وقلبها ٤</figcaption></figure>' +
      '<button type="button" class="ng-btn big" data-a="home" data-remote-first data-remote-safe data-nav-first>فهمت — يلا</button></div></section></div>';
    if (window.scrollTo) window.scrollTo(0, 0);
    setTimeout(function () { if (window.scrollTo) window.scrollTo(0, 0); }, 90);
  }
  function newRound() {
    game.pair = game.deck.next();
    game.target = 10 + Math.floor(Math.random() * 81); /* ١٠–٩٠ حتى تبقى المناطق داخل القرص غالبًا */
    game.needle = 50; game.clue = ""; game.side = null; game.phase = "pass"; game.swapped = false;
    game.stage = "suggest"; game.pins = []; game.deadlineAt = 0;
    render();
  }
  function save() {
    if (!game || game.phase === "over") return;
    NG.saveState(STATE_KEY, { uid: game.uid, teams: game.teams, turn: game.turn, rounds: game.rounds,
      pair: game.pair, target: game.target, needle: game.needle, clue: game.clue,
      stage: game.stage, pins: game.pins, swapped: !!game.swapped,
      deadlineAt: game.deadlineAt || 0, goal: matchGoal(), timerSecs: matchTimer(), cat: game.cat || settings.cat,
      side: game.side, phase: game.phase, over: game.over });
  }
  function render() {
    if (!game) return renderHome();
    save();
    if (stopTimer) { stopTimer(); stopTimer = null; }
    var turnTeam = game.teams[game.turn], other = game.teams[1 - game.turn];
    var h = '<div class="ng-wrap">';
    if (game.phase === "pass") {
      h += '<section class="ng-screen ng-pass wv-pass">' +
        '<div class="wv-pass-disc" aria-hidden="true">' + IC.eyeOff + "</div>" +
        '<p class="ng-kicker">مرّروا الجهاز إلى</p>' +
        '<h2 class="ng-pass-name">ملمّح ' + NG.esc(turnTeam.name) + "</h2>" +
        '<p class="ng-sub">أنت بس بتشوف الهدف السري — خذ الجهاز ولا توري أحد</p>' +
        '<button type="button" class="ng-btn big" data-a="pass-ok" data-remote-first data-nav-first>أنا الملمّح — ورّني الهدف</button>' +
        '<p class="ng-hint">الباقون: لا تطالعون الشاشة</p></section>';
    } else if (game.phase === "clue") {
      h += '<section class="ng-screen wv-clue-screen">' + scorebar() +
        '<p class="ng-kicker">الهدف السري ظاهر لك بس يا ملمّح ' + NG.esc(turnTeam.name) + "</p>" +
        dialHTML({ target: game.target, needle: game.target, secret: true, hideNeedle: true }) +
        '<div class="ng-card wv-clue-card"><label class="ng-label" for="clue">تلميحك: كلمتين أو ثلاث تعبّر عن موضع الهدف</label>' +
        '<input class="ng-input wv-clue-input" id="clue" maxlength="40" autocomplete="off" placeholder="مثال: جلسة بلوت طويلة" value="' + NG.esc(game.clue) + '">' +
        '<p class="wv-word-count" id="clue-count" aria-live="polite"></p>' +
        '<p class="wv-banned"><span>ممنوع</span><span>كلمات القطبين</span><span>الأرقام</span><span>يمين/يسار والاتجاهات</span></p>' +
        '<p class="ng-err" id="err" role="alert">' + NG.esc(err) + "</p>" +
        '<button type="button" class="ng-btn big" data-a="clue-ok" data-remote-first data-nav-first>ثبّت التلميح ومرّر الجهاز</button>' +
        (game.swapped ? "" : '<button type="button" class="ng-btn ghost small" data-a="swap-pair">' + IC.swap + " زوج ثاني (مرة بالجولة، بلا عقوبة)</button>") +
        "</div></section>";
    } else if (game.phase === "guess") {
      /* «اقتراحات ثم حسم» (متعة 2.08): مرحلتان واضحتان وزر واحد بكل مرحلة.
         ١) الفريق يحط دبابيس اقتراحه على القرص ٢) كابتن الجولة يعتمد الإبرة.
         المؤقت مقسوم نصفين ويتقدم وحده — ما أحد ينتظر ولا صوت يطغى. */
      var sug = game.stage !== "decide";
      h += '<section class="ng-screen wv-guess-screen">' + scorebar() +
        '<div class="wv-clue-banner"><p class="wv-clue-line"><span class="ng-kicker">تلميح ' + NG.esc(turnTeam.name) + ":</span> " +
        '<span class="ng-clue wv-clue-text">«' + NG.esc(game.clue) + "»</span></p>" +
        (matchTimer() ? '<span class="ng-timer wv-timer" id="timer" role="timer" aria-label="الوقت المتبقي">' + NG.arNum(stageSecs()) + "</span>" : "") + "</div>" +
        '<div class="wv-stagebar" role="status"><span class="wv-stage-pill' + (sug ? " is-on" : " is-done") + '"><b>' + NG.arNum(1) + "</b> اقتراحات</span>" +
        '<span class="wv-stage-arrow" aria-hidden="true">←</span>' +
        '<span class="wv-stage-pill' + (sug ? "" : " is-on") + '"><b>' + NG.arNum(2) + "</b> حسم الكابتن</span>" +
        '<span class="wv-stage-note">' + (sug
          ? "كل واحد من " + NG.esc(turnTeam.name) + " يلمس القرص ويحط دبوسه"
          : "كابتن " + NG.esc(turnTeam.name) + " يحرّك الإبرة بين الدبابيس ويعتمدها") + "</span></div>" +
        dialHTML({ target: null, needle: game.needle, interactive: true, cursor: sug, pins: game.pins || [] }) +
        (sug ? '<p class="ng-hint" id="pin-count">' + pinText() + "</p>" +
          ((game.pins || []).length ? '<button type="button" class="ng-btn ghost small" data-a="pin-undo">احذفوا آخر دبوس</button>' : "")
             : '<div class="ng-row wv-nudges" role="group" aria-label="تحريك الإبرة">' +
        '<button type="button" class="ng-btn ghost small wv-nudge wv-nudge-a" data-a="nudge" data-v="-5" aria-label="خمس درجات نحو ' + NG.esc(game.pair.a) + '">' + IC.chevR2 + ' نحو «' + NG.esc(game.pair.a) + "»</button>" +
        '<button type="button" class="ng-btn ghost small wv-nudge" data-a="nudge" data-v="-1" aria-label="شوي نحو القطب الأول">' + IC.chevR + ' شوي</button>' +
        '<button type="button" class="ng-btn ghost small wv-nudge" data-a="nudge" data-v="1" aria-label="شوي نحو القطب الثاني">شوي ' + IC.chevL + '</button>' +
        '<button type="button" class="ng-btn ghost small wv-nudge wv-nudge-b" data-a="nudge" data-v="5" aria-label="خمس درجات نحو ' + NG.esc(game.pair.b) + '">نحو «' + NG.esc(game.pair.b) + "» " + IC.chevL2 + "</button></div>") +
        (sug ? '<button type="button" class="ng-btn big wv-lock" data-a="decide" data-remote-first data-nav-first>سمعنا الكل — دور الكابتن يحسم</button></section>'
             : '<button type="button" class="ng-btn big wv-lock" data-a="lock" data-remote-first data-nav-first>' + IC.lock + " الكابتن يعتمد الإبرة</button></section>");
    } else if (game.phase === "side") {
      h += '<section class="ng-screen wv-side-screen">' + scorebar() +
        '<p class="ng-kicker">دور ' + NG.esc(other.name) + " — نقطة إضافية</p>" +
        '<p class="ng-clue wv-clue-text">«' + NG.esc(game.clue) + "»</p>" +
        dialHTML({ target: null, needle: game.needle, locked: true, pins: game.pins || [], pinsDim: true }) +
        '<p class="ng-sub wv-side-q">الهدف السري باتجاه أي قطب من الإبرة؟</p>' +
        '<div class="wv-side-row"><button type="button" class="ng-btn big wv-side-btn wv-side-a" data-a="side" data-v="-1" data-remote-first data-nav-first>باتجاه «' + NG.esc(game.pair.a) + "»</button>" +
        '<button type="button" class="ng-btn big wv-side-btn wv-side-b" data-a="side" data-v="1">باتجاه «' + NG.esc(game.pair.b) + "»</button></div></section>";
    } else if (game.phase === "reveal") {
      var pts = pointsFor(game.needle, game.target);
      var sideOk = pts < 4 && game.side != null && Math.sign(game.target - game.needle) === game.side;
      h += '<section class="ng-screen wv-reveal-screen wv-pts-' + pts + '">' + scorebar() +
        (pts === 4 ? '<div class="wv-confetti" aria-hidden="true">' +
          Array.apply(null, { length: 18 }).map(function (_, i) {
            return '<i style="--x:' + (i * 53 % 100) + '%;--d:' + (i % 6) * 90 + 'ms;--r:' + (i * 47 % 360) + 'deg"></i>';
          }).join("") + "</div>" : "") +
        '<div class="wv-reveal-head"><div class="wv-verdict-disc" aria-hidden="true">' +
        (pts === 4 ? IC.target : pts === 3 ? IC.flame : pts === 2 ? IC.check : IC.miss) + "</div>" +
        '<div class="wv-reveal-words"><p class="ng-verdict wv-verdict">' + (pts === 4 ? "على نفس الموجة تمامًا!" : pts === 3 ? "قريب مرة!" : pts === 2 ? "داخل المنطقة" : "برا الموجة هالمرة") + "</p>" +
        '<p class="ng-clue wv-clue-text">«' + NG.esc(game.clue) + "»</p></div></div>" +
        dialHTML({ target: game.target, needle: game.needle, reveal: true, pins: game.pins || [], pinsDim: true }) +
        '<div class="wv-deltas"><span class="wv-delta wv-team-' + game.turn + '">' + NG.esc(turnTeam.name) +
        " <b>+" + NG.arNum(pts) + "</b></span>" +
        '<span class="wv-delta wv-delta-side">' +
        (pts === 4 ? "ما فيه نقطة جهة مع قلب الهدف" : sideOk ? NG.esc(other.name) + " خمّن الجهة صح <b>+١</b>" : NG.esc(other.name) + " ما جاب الجهة") +
        "</span></div>" +
        '<button type="button" class="ng-btn big" data-a="next" data-remote-first data-nav-first>' + (game.over ? "النتيجة النهائية" : "الجولة الجاية") + "</button></section>";
    } else if (game.phase === "over") {
      var sorted = game.teams.slice().sort(function (a, b) { return b.score - a.score; });
      var tie = sorted[0].score === sorted[1].score;
      h += '<section class="ng-screen wv-over-screen"><div class="wv-verdict-disc wv-trophy-disc" aria-hidden="true">' + IC.trophy + "</div>" +
        '<p class="ng-verdict wv-verdict">' + (tie ? "تعادل على نفس الموجة!" : NG.esc(sorted[0].name) + " على نفس الموجة وفاز!") + "</p>" +
        NG.standingsHTML(game.teams.map(function (t) { return { name: t.name, score: t.score, badge: t.bullseyes ? "🎯 قلب هدف ×" + NG.arNum(t.bullseyes) : "" }; }), "نقطة") +
        '<div id="honor">' + (game.honorHTML || "") + "</div>" +
        '<div class="ng-row"><button type="button" class="ng-btn big" data-a="again" data-remote-first data-remote-safe data-nav-first>مباراة ثانية</button>' +
        '<button type="button" class="ng-btn ghost" data-a="home">الإعدادات</button></div></section>';
    }
    app.innerHTML = h + "</div>";
    if (game.phase === "guess") { bindDial(); startGuessTimer(); }
    if (game.phase === "clue") updateClueCount();
    NG.focusFirst(app);
    if (window.scrollTo) window.scrollTo(0, 0);
  }
  function stageSecs() { return Math.max(5, Math.ceil(matchTimer() / 2)); }
  function pinText() {
    var n = (game.pins || []).length;
    return n === 0 ? "ما فيه دبابيس بعد — أول اقتراح من عندك؟" :
      "دبابيس الاقتراح: " + NG.arNum(n) + " من ٣" + (n >= 3 ? " — كملت، دور الكابتن" : "");
  }
  function toDecide() {
    if (pinAdvanceT) { clearTimeout(pinAdvanceT); pinAdvanceT = null; }
    if (!game || game.phase !== "guess" || game.stage === "decide") return;
    game.stage = "decide";
    /* الإبرة تبدأ من وسيط اقتراحات الفريق — الكابتن يعدّل ما يبدأ من الصفر */
    if (game.pins && game.pins.length) {
      var sorted = game.pins.slice().sort(function (x, y) { return x - y; });
      game.needle = sorted[Math.floor(sorted.length / 2)];
    }
    game.deadlineAt = matchTimer() ? Date.now() + stageSecs() * 1000 : 0;
    NG.SFX.tap(); render();
  }
  function startGuessTimer() {
    if (!matchTimer()) return;
    if (!game.deadlineAt) { game.deadlineAt = Date.now() + stageSecs() * 1000; save(); }
    var secs = Math.max(1, Math.round((game.deadlineAt - Date.now()) / 1000));
    stopTimer = NG.timer(secs, function (left) {
      var el = document.getElementById("timer");
      if (el) { el.textContent = NG.arNum(left); el.classList.toggle("low", left <= 5); }
    }, function () {
      if (!game || game.phase !== "guess") return;
      if (game.stage !== "decide") toDecide(); else lockNeedle();
    });
  }
  function setNeedle(v) {
    var prev = game.needle;
    game.needle = Math.max(0, Math.min(100, v));
    if (Math.floor(prev / 5) !== Math.floor(game.needle / 5) && navigator.vibrate) navigator.vibrate(4);
    var n = document.getElementById("needle"), d = document.getElementById("dial");
    if (n) n.style.transform = "rotate(" + ((50 - game.needle) * 1.8).toFixed(2) + "deg)";
    var cur = document.getElementById("wv-cursor");
    if (cur) {
      var cp = pt(game.needle, (R + R_IN) / 2), cb = pt(game.needle, 40);
      var ln = cur.querySelector("line"), rg = cur.querySelector("circle");
      ln.setAttribute("x1", cb[0].toFixed(1)); ln.setAttribute("y1", cb[1].toFixed(1));
      ln.setAttribute("x2", cp[0].toFixed(1)); ln.setAttribute("y2", cp[1].toFixed(1));
      rg.setAttribute("cx", cp[0].toFixed(1)); rg.setAttribute("cy", cp[1].toFixed(1));
    }
    if (d) {
      d.setAttribute("aria-valuenow", Math.round(game.needle));
      d.setAttribute("aria-valuetext", needleText(game.needle));
    }
  }
  function updateClueCount() {
    var inp = document.getElementById("clue"), el = document.getElementById("clue-count");
    if (!inp || !el) return;
    var n = clueWords(inp.value).length;
    el.textContent = n === 0 ? "كلمتين أو ثلاث — لا أكثر ولا أقل" :
      n === 1 ? "كلمة واحدة — زيدوا كلمة أو كلمتين" :
      n <= 3 ? NG.arNum(n) + (n === 2 ? " كلمتين" : " كلمات") + " — تمام" :
      NG.arNum(n) + " كلمات — كثير، اختصروها لثلاث";
    el.classList.toggle("ok", n >= 2 && n <= 3);
    el.classList.toggle("bad", n > 3);
  }
  function bindDial() {
    var d = document.getElementById("dial");
    if (!d) return;
    var dragging = false;
    function valueOf(e) {
      var r = d.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width * 600, y = (e.clientY - r.top) / r.height * 330;
      /* تحت محور القرص ما فيه مقياس: لمسة هناك كانت تقفز لدبوس/إبرة عند
         قطب بعيد عن مكان الإصبع — نتجاهلها بدل تخمين قطب */
      if (y > CY + 8) return null;
      var phi = Math.atan2(CY - y, x - CX);
      if (phi < 0) phi = x < CX ? Math.PI : 0;
      return phi / Math.PI * 100;
    }
    function addPin(v) {
      game.pins = game.pins || [];
      if (game.pins.length >= 3) { NG.SFX.bad(); return; }
      game.pins.push(Math.round(v)); NG.SFX.tap(); save(); setNeedle(v);
      /* رسم فوري بلا إعادة رندر — المؤقت ما ينعاد ولا المرحلة تتعطل */
      var pp = pt(v, (R + R_IN) / 2), pr = pt(v, R - 6), g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "wv-pin wv-pin-pop");
      g.innerHTML = '<line class="wv-pin-stem" x1="' + pp[0].toFixed(0) + '" y1="' + pp[1].toFixed(0) +
        '" x2="' + pr[0].toFixed(0) + '" y2="' + pr[1].toFixed(0) + '"/>' +
        '<circle cx="' + pp[0].toFixed(0) + '" cy="' + pp[1].toFixed(0) + '" r="20"/>' +
        '<text x="' + pp[0].toFixed(0) + '" y="' + (pp[1] + 7).toFixed(0) + '" text-anchor="middle">' + NG.arNum(game.pins.length) + "</text>";
      d.appendChild(g);
      var pc = document.getElementById("pin-count"); if (pc) pc.textContent = pinText();
      if (!app.querySelector('[data-a="pin-undo"]')) {
        var ub = document.createElement("button");
        ub.type = "button"; ub.className = "ng-btn ghost small";
        ub.setAttribute("data-a", "pin-undo"); ub.textContent = "احذفوا آخر دبوس";
        var db = app.querySelector('[data-a="decide"]');
        if (db && db.parentNode) db.parentNode.insertBefore(ub, db);
      }
      /* مهلة لحذف دبوس انحط بالغلط قبل الانتقال التلقائي للحسم */
      if (game.pins.length >= 3) pinAdvanceT = setTimeout(toDecide, 1500);
    }
    d.addEventListener("pointerdown", function (e) {
      var v = valueOf(e);
      if (v == null) return;
      if (game.stage !== "decide") { addPin(v); return; }
      dragging = true;
      try { d.setPointerCapture(e.pointerId); } catch (err) {}
      setNeedle(v); /* تأرجح متحرك لمكان اللمسة بدل قفز فوري */
    });
    d.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var v = valueOf(e);
      if (v == null) return;
      d.classList.add("is-dragging"); setNeedle(v);
    });
    function endDrag() { dragging = false; d.classList.remove("is-dragging"); }
    d.addEventListener("pointerup", endDrag);
    d.addEventListener("pointercancel", endDrag);
    d.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { setNeedle(game.needle + (e.shiftKey ? 5 : 1)); e.preventDefault(); }
      if (e.key === "ArrowRight") { setNeedle(game.needle - (e.shiftKey ? 5 : 1)); e.preventDefault(); }
      if ((e.key === "Enter" || e.key === " ") && game.stage !== "decide") { addPin(game.needle); e.preventDefault(); }
    });
  }
  function lockNeedle() { NG.SFX.tap(); game.phase = "side"; render(); }
  function finishRound() {
    var pts = pointsFor(game.needle, game.target);
    var sideOk = pts < 4 && Math.sign(game.target - game.needle) === game.side && game.target !== game.needle;
    game.teams[game.turn].score += pts; if (pts === 4) game.teams[game.turn].bullseyes = (game.teams[game.turn].bullseyes || 0) + 1;
    if (sideOk) game.teams[1 - game.turn].score += 1;
    game.rounds++;
    if (pts >= 3) NG.SFX.good(); else if (pts === 0) NG.SFX.bad();
    var a = game.teams[0].score, b = game.teams[1].score;
    /* الأول للهدف يفوز بعد تساوي الأدوار؛ التعادل يمدّد جولة بجولة */
    game.over = (a >= matchGoal() || b >= matchGoal()) && game.rounds % 2 === 0 && a !== b;
    if (game.rounds >= 30) game.over = true;
    game.phase = "reveal"; render();
  }
  function endGame() {
    game.phase = "over"; NG.clearState(STATE_KEY); saved = null;
    var sorted = game.teams.slice().sort(function (x, y) { return y.score - x.score; });
    game.honorHTML = NG.record("wv", game.uid,
      game.teams.map(function (t) { return { name: t.name, score: t.score }; }),
      { team: true, winner: sorted[0].score === sorted[1].score ? null : sorted[0].name,
        /* جوائز بلا أول-بالترتيب: topAward يرجع null عند تعادل الكل */
        awards: [NG.topAward(game.teams, function (t) { return t.name; },
                    function (t) { return t.score; }, 0),
                 NG.topAward(game.teams, function (t) { return t.name; },
                    function (t) { return t.bullseyes || 0; }, 0)]
          .map(function (a, i) { return a && { icon: i ? "🎯" : "📻",
            title: i ? "قلب الهدف" : "على نفس الموجة", who: a.who,
            note: NG.arNum(a.v) + (i ? " إصابة كاملة" : " نقطة") }; })
          .filter(Boolean) });
    NG.SFX.fanfare(); render();
  }
  /* أسماء مكتوبة ولم تبدأ اللعبة بعد: أي إعادة رسم (شريحة/شرح) كانت تمسحها */
  function captureNames() {
    var inputs = app.querySelectorAll("[data-team]");
    if (inputs.length === 2)
      settings.teams = [].slice.call(inputs).map(function (i) { return i.value.slice(0, 24); });
  }
  function startGame(reuseNames) {
    captureNames();
    var names = (reuseNames || settings.teams).map(function (n) { return String(n || "").trim().slice(0, 24); });
    var e = "";
    if (names.some(function (n) { return !n; })) e = "عبّوا اسم الفريقين";
    else if (NG.norm(names[0]) === NG.norm(names[1])) e = "اسما الفريقين متطابقان — غيّروا واحدًا";
    if (e) { var el = document.getElementById("err"); if (el) el.textContent = e; var sb = app.querySelector('[data-a="start"]'); if (sb) sb.disabled = false; return; }
    settings.teams = names; saveSettings();
    game = { uid: NG.uid("wv"), goal: settings.goal, timerSecs: settings.timer, cat: settings.cat,
      deck: NG.deck("wv_used_v1", pool(settings.cat), function (x) { return x.id; }),
      teams: names.map(function (n) { return { name: n, score: 0, bullseyes: 0 }; }),
      turn: Math.random() < .5 ? 0 : 1, rounds: 0, over: false, phase: "pass" };
    newRound();
  }

  function onClick(e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a"), v = b.getAttribute("data-v");
    /* idempotent: تعطيل زر الإرسال فورًا — الضغطة المكررة على نفس الزر لا تكرر الأثر،
       وزر اللاعب التالي عنصر جديد مفعّل */
    if (["clue-ok","ans-ok","guess-ok","draw-ok","seed-ok","approve","lock","side","start","again"].indexOf(a) >= 0) {
      if (b.disabled) return;
      b.disabled = true;
    }
    if (a === "chip") {
      captureNames();
      var k = b.getAttribute("data-k");
      settings[k] = k === "cat" ? v : +v;
      if (k === "sound") NG.setSound(settings.sound);
      saveSettings(); renderHome(true); return;
    }
    if (a === "resume" && saved) {
      game = Object.assign({ stage: "suggest", pins: [], deadlineAt: 0 }, saved,
        { deck: NG.deck("wv_used_v1", pool(saved.cat), function (x) { return x.id; }) });
      /* لقطة قديمة بلا إعدادات مجمّدة: تُثبّت الحالية مرة واحدة في أول حفظ */
      if (!game.goal) game.goal = settings.goal;
      if (game.timerSecs == null) game.timerSecs = settings.timer;
      if (!game.cat) game.cat = settings.cat;
      /* الاستئناف وسط شاشة التلميح كان يكشف الهدف السري لمن يمسك الجهاز:
         نرجع لشاشة التمرير، والملمّح وحده يفتحه من جديد. والمؤقت يكمل
         من موعده المحفوظ لا يتصفّر بالاستئناف المتكرر */
      if (game.phase === "clue") game.phase = "pass";
      err = ""; render(); return;
    }
    if (a === "discard") { NG.clearState(STATE_KEY); saved = null; renderHome(); return; }
    if (a === "how") { captureNames(); return renderHow(); }
    if (a === "home") return renderHome();
    /* «مباراة ثانية» من شاشة النهاية: ما فيه حقول أسماء هناك، فكانت
       تقرأ قائمة فارغة وتقف صامتة — نعيد أسماء المباراة المنتهية */
    if (a === "again") return startGame(game ? game.teams.map(function (t) { return t.name; }) : settings.teams);
    if (a === "start") return startGame();
    if (!game) return;
    if (a === "pass-ok") { game.phase = "clue"; err = ""; render(); var c = document.getElementById("clue");
      if (c && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches) c.focus({ preventScroll: true }); }
    else if (a === "clue-ok") {
      var clue = (document.getElementById("clue") || {}).value || "";
      err = clueError(clue, game.pair);
      if (err) { game.clue = clue; render(); var c2 = document.getElementById("clue"); if (c2) c2.focus({ preventScroll: true }); return; }
      game.clue = clue.trim(); err = ""; game.phase = "guess"; game.needle = 50;
      game.stage = "suggest"; game.pins = []; game.deadlineAt = 0; NG.SFX.tap(); render();
    }
    else if (a === "swap-pair" && !game.swapped) {
      /* عدالة: تبديل الزوج لا يعيد سحب الهدف — الملمّح رآه، وإعادة السحب
         كانت تتيح صيد هدف أسهل (docs/fairness/09 §٣.٣). الهدف ثابت. */
      game.swapped = true; game.pair = game.deck.next();
      var typed = document.getElementById("clue");
      if (typed) game.clue = typed.value;
      err = ""; render();
    }
    else if (a === "nudge") setNeedle(game.needle + (+v));
    else if (a === "pin-undo" && game.phase === "guess" && game.stage !== "decide") {
      if (pinAdvanceT) { clearTimeout(pinAdvanceT); pinAdvanceT = null; }
      if (game.pins && game.pins.length) { game.pins.pop(); NG.SFX.tap(); render(); }
    }
    else if (a === "decide") toDecide();
    else if (a === "lock") lockNeedle();
    else if (a === "side") { game.side = +v; finishRound(); }
    else if (a === "next") {
      if (game.over) endGame();
      else { game.turn = 1 - game.turn; newRound(); }
    }
  }
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]");
    var adv = b && ADV.indexOf(b.getAttribute("data-a")) >= 0;
    if (adv && !guard.tryAdvance(e)) return;
    onClick(e);
    if (adv) guard.shield();
  });
  app.addEventListener("input", function (e) {
    guard.reset();
    if (e.target && e.target.id === "clue") updateClueCount();
    if (e.target && e.target.hasAttribute && e.target.hasAttribute("data-team")) {
      captureNames(); saveSettings();
    }
  });
  app.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.id === "clue") {
      e.preventDefault();
      var b = app.querySelector('[data-a="clue-ok"]'); if (b) b.click();
    }
  });
  renderHome();
  window.__wave = { pointsFor: pointsFor, clueError: clueError, game: function () { return game; } };
})();
