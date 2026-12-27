/* «وش الصح؟» — شاشة التلفزيون: تنشئ الغرفة، تدير الجولات، تحسب النقاط، وترسل لكل جوال ما يخصّه فقط. */
(function () {
  "use strict";
  var AU = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var qs0 = new URLSearchParams(location.search);
  if (qs0.has("room") || qs0.has("join")) return; // this page is a phone
  var AV = window.WSH_AV;
  var CATS = window.WSH_CATS, LEVELS = window.WSH_LEVELS, BANK = window.WSH_QUESTIONS;
  var $ = function (s) { return document.querySelector(s); };
  var esc = AU.esc;
  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  /*RESULTS-2.05-BEGIN قواعد نتائج موحّدة (مكرك/لمّة/وش الصح/سين جيم):
     صفر الكل أو لا جولة محسوبة = لا فائز ولا ميدالية؛ تعادل إيجابي = فوز مشترك أو حسم؛
     مراكز تنافسية: المتساوون نفس المركز والميدالية والتالي يتخطى (١،١،٣ / ١،٢،٢،٤)؛
     ميدالية لمركز ≤٣ وبنقاط موجبة فقط؛ فائز كسر التعادل أول والمتعادلون معه ثانٍ. */
  function resPlaces(rows, val, winKey, key) {
    return rows.map(function (x) {
      var better = 0, xw = winKey != null && key(x) === winKey;
      rows.forEach(function (y) {
        if (y === x) return;
        var yw = winKey != null && key(y) === winKey;
        if (yw && !xw) better++;
        else if (yw === xw && val(y) > val(x)) better++;
      });
      return better + 1;
    });
  }
  function resMedal(rank, val) { return val > 0 && rank <= 3 ? ["🥇", "🥈", "🥉"][rank - 1] : ""; }
  function resKind(topVal, leaders, counted) { if (!counted || !(topVal > 0)) return "none"; return leaders > 1 ? "tie" : "win"; }
  /*RESULTS-2.05-END*/
  function countedRounds() { return (S.history || []).length; } // جولات انحسبت فعلاً (score دفعها)
  function awardTop(field) { // جائزة إحصائية: موجبة فقط، المتعادلون معاً، الكل متعادل = لا جائزة
    if (!countedRounds() || !S.players.length) return null;
    var best = Math.max.apply(null, S.players.map(function (p) { return p[field] || 0; }));
    if (!(best > 0)) return null;
    var who = S.players.filter(function (p) { return (p[field] || 0) === best; });
    if (S.players.length > 1 && who.length === S.players.length) return null;
    return { who: who.map(function (p) { return p.name; }).join(" و "), v: best, av: who[0].av, name: who[0].name };
  }
  var COLORS = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16", "#06b6d4", "#e11d48", "#a855f7", "#0ea5e9", "#22c55e", "#eab308"];
  var TEAMS = [{ name: "الصقور", color: "#ef4444", icon: "🦅" }, { name: "النخيل", color: "#10b981", icon: "🌴" }, { name: "الهيل", color: "#3b82f6", icon: "☕" }, { name: "الغزلان", color: "#f59e0b", icon: "🦌" }];
  var MODES = {
    solo: { name: "كل واحد لنفسه", icon: "🙋", hint: "كل لاعب يجمع نقاطه" },
    teams: { name: "فرق", icon: "👥", hint: "الكل يقترح كذبة، وقائد الفريق (يتبدل كل جولة) يعتمد وحدة" }
  };
  /* (1.55) «وضع العائلة» و«تحدي سريع» انشالوا من فوق: بداله خيارات سرعة بالإعدادات تضبط عدد الجولات ووقت الكتابة ووقت التصويت */
  var PACES = [{ id: "quick", name: "⚡⚡ خاطف (٣ جولات)", rounds: 3, writeSec: 45, voteSec: 20 }, { id: "fast", name: "⚡ سريع", rounds: 5, writeSec: 45, voteSec: 20 }, { id: "mid", name: "⚖️ متوسط", rounds: 8, writeSec: 60, voteSec: 30 }, { id: "fun", name: "🎉 ممتع", rounds: 12, writeSec: 90, voteSec: 45 }];
  function paceOf(st) { var r = PACES.filter(function (x) { return x.rounds === st.rounds && x.writeSec === st.writeSec && x.voteSec === st.voteSec; })[0]; return r ? r.id : ""; }

  /* ---------------- answer matching ---------------- */
  var AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  /* حدود المعنى (6.5): همزة أخيرة تُحذف من الطويل فقط (مساء=مسا، ماء≠ما)،
     «ال» لا تُنزع من الله/الآن (عبد الله=عبدالله)، بدائل لهجية (شاهي=شاي، مويه=ماء) */
  var WSH_ALIAS = { "شاهي": "شاي", "مويه": "ماء", "مويا": "ماء", "تلاجه": "ثلاجه",
    "برقر": "برجر", "بطاطا": "بطاطس", "شي": "شيء", "الام": "ام", "الاب": "اب", "الاخ": "اخ" };
  function normWords(s) {
    s = String(s || "").toLowerCase();
    s = s.replace(/[٠-٩]/g, function (d) { return String(AR_DIGITS.indexOf(d)); });
    s = s.replace(/[ً-ٰٟـ]/g, ""); // tashkeel + tatweel
    s = s.replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/[گ]/g, "ك").replace(/[ڤ]/g, "ف").replace(/[پ]/g, "ب").replace(/ی/g, "ي");
    s = s.replace(/[^ء-يa-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
    if (!s) return s;
    return s.split(" ").map(function (w) {
      if (w.length >= 4) w = w.replace(/ء/g, "");
      if (WSH_ALIAS[w]) return WSH_ALIAS[w];
      if (["الله", "الان", "التي", "الذي", "اللذين", "اللاتي", "اللواتي"].indexOf(w) >= 0) return w;
      return w.length > 3 && w.indexOf("ال") === 0 ? w.slice(2) : w;
    }).join(" ");
  }
  function norm(s) { return normWords(s).replace(/ /g, ""); }
  function lev(a, b) {
    if (a === b) return 0; var m = a.length, n = b.length; if (!m || !n) return m || n;
    var prev = [], cur = []; for (var j = 0; j <= n; j++) prev[j] = j;
    for (var i = 1; i <= m; i++) { cur = [i]; for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[n];
  }
  // is this text the true answer (or close enough to count as the truth)?
  // «جمل كبير» كذبةً والحقيقة «جمل» تُرصد بالاحتواء، لكن «مو جمل» نفيٌ لا يُرصد.
  // fuzzy: أول حرف ثابت/لهجي، وأي رقم مختلف يرفض (سيارة١≠سيارة٢)
  function numVal(s) { // قيمة عددية صريحة أو null: «13.0» و«013» و«+13» هي 13 نفسها
    var x = String(s || "").replace(/[٠-٩]/g, function (d) { return String(AR_DIGITS.indexOf(d)); })
      .replace(/[%٪\s,،]/g, "").trim();
    return /^[+-]?\d+(\.\d+)?$/.test(x) ? parseFloat(x) : null;
  }
  function isTruth(text, q) {
    var tw = normWords(text); if (!tw) return false;
    var t = tw.replace(/ /g, ""), tt = tw.split(" "), tv = numVal(text);
    var NEG = ["مو", "مش", "ليس", "لا", "ما", "غير", "بدون", "مب", "مهو", "ماهو", "موب"];
    var cands = [q.answer].concat(q.alts || []);
    for (var i = 0; i < cands.length; i++) {
      var aw = normWords(cands[i]); if (!aw) continue;
      var a = aw.replace(/ /g, ""), at = aw.split(" ");
      if (t === a) return true;
      var av = numVal(cands[i]);
      if (tv !== null && av !== null && tv === av) return true; // مكافئ عددي = الحقيقة بشكل آخر
      if (!tt.some(function (w) { return NEG.indexOf(w) >= 0 && at.indexOf(w) < 0; }) && a.length >= 3) {
        for (var k = 0; k + at.length <= tt.length; k++)
          if (tt.slice(k, k + at.length).join("") === a) return true;
      }
      if (/^\d+$/.test(a) || /^\d+$/.test(t)) continue; // numbers must match exactly
      if ((t.match(/\d+/g) || []).join() !== (a.match(/\d+/g) || []).join()) continue;
      var firstOk = t.charAt(0) === a.charAt(0) ||
        ["تث", "ثت", "دذ", "ذد", "ضظ", "ظض"].indexOf(t.charAt(0) + a.charAt(0)) >= 0;
      var tol = a.length >= 6 ? 1 : 0;
      if (firstOk && lev(t, a) <= tol) return true;
    }
    return false;
  }
  /* كذبة تحوي الحقيقة حرفياً (أو جزءاً منها) تنكشف وتُعدّ صحيحة الشكل:
     «جبل النور الكبير» و«الهندية» ليستا كذبتين عادلتين. مضللة البيت
     المطابقة حرفياً مستثناة: البنك يضمن أنها خاطئة ولو قربت من الحقيقة
     بحرف واحد مميِّز (جبل ثور/فيتامين أ) فلا تُرفض كأنها الحقيقة. */
  function truthLike(text, q) {
    var t = norm(text); if (!t) return false;
    if (q.decoys.some(function (d) { return norm(d) === t; })) return false;
    if (isTruth(text, q)) return true;
    /* الأرقام مطابقة تامة فقط: «2060» كذبة بعيدة عن 206 لا تحوي الحقيقة
       لمجرد اشتراك الأرقام (وكذلك 2-10 مقابل 2-1). */
    if (/^\d+$/.test(t)) return false;
    return [q.answer].concat(q.alts).some(function (a0) {
      var a = norm(a0); if (/^\d+$/.test(a)) return false;
      return a.length >= 3 && t.length >= 3 && (t.indexOf(a) >= 0 || a.indexOf(t) >= 0);
    });
  }
  window.WSH_MATCH = { norm: norm, isTruth: isTruth, truthLike: truthLike };

  /* ---------------- state ---------------- */
  var KEY = "wsh_host_v1";
  /* «عائلية وأطفال» (family) ما تدخل افتراضياً ولا مع «الكل»: اختيار صريح لشريحتها بس،
     لأن أسئلتها سهلة للأطفال وتخفف مستوى لعبة الكبار لو دخلت بلا قصد. */
  var defaultCats = function () { return CATS.filter(function (c) { return c.id !== "family"; }).map(function (c) { return c.id; }); };
  var defaults = { mode: "solo", cats: defaultCats(), familyExplicit: false, level: 0, rounds: 5, writeSec: 45, voteSec: 20, sv: 2, teamsN: 2, sound: true, joinBase: "", catPick: true };
  var S = Store.get(KEY, null);
  if (!S || typeof S !== "object" || !Array.isArray(S.players)) S = null;
  else {
    /* تخزين تالف: نشيل أي لاعب ناقص بدل ما تنهار الصفحة */
    S.players = S.players.filter(function (p) { return p && typeof p === "object" && typeof p.id === "string" && typeof p.name === "string"; });
    if (!Array.isArray(S.used)) S.used = []; if (!Array.isArray(S.history)) S.history = [];
  }
  function newRoomCode() { return String(10000 + Math.floor(Math.random() * 90000)); }
  if (!S) S = { code: newRoomCode(), settings: JSON.parse(JSON.stringify(defaults)), players: [], phase: "lobby", round: 0, used: [], history: [] };
  if (typeof S.code !== "string" || !/^\d{5}$/.test(S.code)) S.code = newRoomCode();
  if (typeof S.phase !== "string") S.phase = "lobby";
  var rawSv = S.settings && S.settings.sv; // قبل الدمج: defaults فيها sv=1 فتخفي غيابه بالمحفوظ القديم
  S.settings = Object.assign({}, defaults, S.settings || {});
  if (!rawSv || rawSv < 2) { // قرار عبدالرحمن: الافتراضي ٥ جولات (القديم ٣/٨ يترحّل مرة وحدة)
    if ((S.settings.rounds === 8 && S.settings.writeSec === 60 && S.settings.voteSec === 30) ||
        (S.settings.rounds === 3 && S.settings.writeSec === 45 && S.settings.voteSec === 20)) {
      S.settings.rounds = 5; S.settings.writeSec = 45; S.settings.voteSec = 20;
    }
    S.settings.sv = 2;
  }
  if (!Array.isArray(S.settings.cats)) S.settings.cats = defaultCats();
  /* ترحيل: إعداد محفوظ من قبل إضافة family كان «كل الفئات» شاملها بالافتراض لا بقصد —
     نشيلها منه. مجموعة جزئية فيها family تعني اختياراً مقصوداً فنثبّته صريحاً. */
  if (S.settings.cats.indexOf("family") >= 0 && !S.settings.familyExplicit) {
    if (S.settings.cats.length >= CATS.length) S.settings.cats = S.settings.cats.filter(function (id) { return id !== "family"; });
    else S.settings.familyExplicit = true;
  }
  if (S.settings.mode !== "teams") S.settings.mode = "solo"; // (1.55) أوضاع قديمة (عائلة/سريع) ترجع عادي
  if (!S.lead || typeof S.lead !== "object") S.lead = {}; if (!S.sug || typeof S.sug !== "object") S.sug = {};
  if (S.phase === "lobby") S.settings.mode = "solo"; // كل ما تنفتح اللعبة: الافتراضي «كل واحد لنفسه» (لعبة جارية تكمل بوضعها)
  var params = new URLSearchParams(location.search);
  if (params.get("newroom") === "1") { S.code = newRoomCode(); }
  function save() { Store.set(KEY, S); }

  var net = null, netStatus = "closed", rejectNote = "", netOpen = false; // 21b: لا غرفة/اتصال عند مجرد الفتح
  /* E2EE: مفتاح الغرفة عشوائي 256-bit، يبقى على التلفزيون (localStorage مع حالة الغرفة)
     وينتقل للجوالات في fragment رابط QR فقط. غرفة قديمة فيها لاعبون وبلا مفتاح تبقى
     غير مشفرة كما هي (مع تحذير) حتى تُنشأ غرفة جديدة، فلا ينقطع أحد بنص اللعبة. */
  function ensureRoomKey(force) {
    var TTL = window.WshNet.keyTtlMs, expired = S.roomKeyAt && Date.now() - S.roomKeyAt > TTL;
    if (!force && !expired && window.WshNet.validKey(S.roomKey)) { if (!S.roomKeyAt) S.roomKeyAt = Date.now(); return; }
    // 21b: مفتاح دائمًا عند غيابه/انتهائه — لا غرفة مكشوفة أبدًا؛
    // جوال قديم بلا مفتاح يمسح QR الحالي من جديد.
    S.roomKey = window.WshNet.newKey(); S.roomKeyAt = Date.now();
  }
  /* تدوير بعد طرد/انتهاء: مفتاح جديد يُسلَّم للباقين عبر القناة القديمة ثم
     تُعاد الغرفة به — المطرود بمفتاحه القديم (حتى بمعرّف جديد) لا يعود. */
  function rotateRoomKey() {
    if (!window.WshNet.validKey(S.roomKey) || !net) return;
    var nk = window.WshNet.newKey(); if (!nk) return;
    S.players.forEach(function (p) { try { net.send(p.id, { t: "rekey", key: nk }); } catch (e) {} });
    setTimeout(function () { S.roomKey = nk; S.roomKeyAt = Date.now(); save(); startNet(); render(); if (typeof broadcast === "function") broadcast(); }, 900);
  }
  ensureRoomKey(params.get("newroom") === "1");
  /* انتهاء المفتاح يُفحص دورياً لا عند التحميل فقط: لوبي مفتوح >6 ساعات
     يدوّر مفتاحه وQRه (الباقون يستلمون rekey)؛ أثناء اللعب يؤجَّل للوبي
     التالي حتى لا ينقطع أحد بنص الجولة. */
  setInterval(function () {
    if (S.phase !== "lobby" || !S.roomKeyAt || Date.now() - S.roomKeyAt <= window.WshNet.keyTtlMs) return;
    if (net && window.WshNet.validKey(S.roomKey)) rotateRoomKey();
    else { ensureRoomKey(false); save(); startNet(); render(); }
  }, 60000);
  if (window.WshNet.identityReady) window.WshNet.identityReady.then(function () { try { render(); } catch (e) {} }); // QR يحمل بصمة المضيف متى جهزت الهوية
  function openRoom() { // فتح صريح بنقرة المضيف فقط
    if (netOpen) { render(); return; }
    netOpen = true; ensureRoomKey(false); save(); startNet(); render();
  }
  function startNet() {
    if (!netOpen) return;
    if (!window.WshNet.localOnly && !window.WshNet.validKey(S.roomKey)) {
      if (net) net.close(); net = null; netStatus = "error";
      rejectNote = "⛔ بلا مفتاح تشفير ما نفتح قناة مكشوفة — المتصفح ما يدعم التشفير؟ جرّبوا متصفحًا حديثًا.";
      renderStatus(); return;
    }
    if (net) net.close();
    net = window.WshNet.host(S.code, { key: S.roomKey, onMsg: onMsg, onLeave: onLeave, onStatus: function (st) { netStatus = st; renderStatus(); },
      onReject: function (r) { rejectNote = r.reason === "plain" ? "⚠️ وصلت رسالة غير مشفرة وتم تجاهلها — صاحبها دخل بالرمز فقط؛ خلوه يمسح QR من جديد." : "⚠️ وصلت رسالة بمفتاح خاطئ وتم تجاهلها — صاحبها يستخدم رابط غرفة ثانية؛ خلوه يمسح QR الحالي."; renderStatus(); },
      // another TV is already using this room code: take a new one (only matters before anyone joined)
      onConflict: function () { if (S.players.length) return; S.code = newRoomCode(); ensureRoomKey(true); save(); startNet(); render(); } });
  }

  /* إخراج لاعب: مقعد الخادم يُلغى أولاً (host:kick) ما لم تكن لوحة
     إدارة الغرفة أرسلته، ثم طرد اللعبة وتدوير مفتاحها. */
  function kickPlayer(id, skipHostOp) {
    if (!skipHostOp && net && net.hostOp) net.hostOp("host:kick", id);
    var p = player(id); if (!p) return false;
    S.players = S.players.filter(function (x) { return x.id !== id; });
    S.kicked = (S.kicked || []).concat(id);
    if (S.lies) delete S.lies[id]; if (S.votes) delete S.votes[id];
    /* طرد قائد/مقترح/كاتب: لا قيادة عالقة عند مطرود، ولا اقتراحه
       يُعتمد باسمه، ولا خيار كذبة بكاتب غائب يظهر بالكشف بلا اسم. */
    Object.keys(S.sug || {}).forEach(function (k) { delete S.sug[k][id]; });
    Object.keys(S.lies || {}).forEach(function (k) { var L = S.lies[k];
      if (L.bys) L.bys = L.bys.filter(function (a) { return a !== id; });
      if (L.by === id) { L.by = (L.bys && L.bys[0]) ||
          (L.approvedBy && L.approvedBy !== id ? L.approvedBy : null);
        if (!L.by && S.phase === "write") delete S.lies[k]; }
      if (L.by && (!L.bys || !L.bys.length)) L.bys = [L.by]; });
    (S.options || []).forEach(function (o) {
      o.authors = (o.authors || []).filter(function (a) { return a !== id; });
      if (o.teams) o.teams = o.authors.map(function (a) { var ap = player(a); return ap ? ap.team : null; });
      if (o.kind === "lie" && !o.authors.length) o.kind = "house"; });
    net.send(id, { t: "kicked" }); save(); render(); afterDrop(); broadcast(); rotateRoomKey(); return true;
  }
  function mountHostOps() {
    if (!window.ALAAB_HOST_OPS) return;
    ALAAB_HOST_OPS.mount({ id: "wsh", getNet: function () { return net; },
      players: function () { return S.players.map(function (p) {
        return { pid: p.id, name: p.name, note: p.online ? "متصل" : "غير متصل" }; }); },
      kick: function (pid) { return kickPlayer(pid, true); },
      rotate: function () { rotateRoomKey(); render(); },
      beforeClose: function () {
        S.players.forEach(function (p) { try { net.send(p.id, { t: "closed" }); } catch (e) {} });
        return new Promise(function (r) { setTimeout(r, 400); });
      },
      close: function () {
        S.code = newRoomCode(); S.players = []; S.phase = "lobby"; S.timer = null;
        ensureRoomKey(true); rejectNote = ""; netOpen = true; save(); startNet(); modal = null; render();
        toast("غرفة جديدة — امسحوا الرمز من جديد");
      } });
  }
  function player(id) { for (var i = 0; i < S.players.length; i++) if (S.players[i].id === id) return S.players[i]; return null; }
  function teamMode() { return S.settings.mode === "teams"; }
  function curQ() { for (var i = 0; i < BANK.length; i++) if (BANK[i].id === S.qid) return BANK[i]; return null; }
  function onlinePlayers() { return S.players.filter(function (p) { return p.online; }); }
  function isLast() { return S.round >= S.rounds; }
  function mult() { return isLast() && S.rounds > 1 && S.players.length >= 7 ? 2 : 1; } // ×2 أخيرة عند ٧ لاعبين فأكثر فقط (قرار معتمد)
  function speed() { return 1; }

  /* ---------------- messages from phones ---------------- */
  var lastSeen = {};
  function onMsg(pid, m) {
    if (!m || typeof m !== "object") return;
    lastSeen[pid] = Date.now();
    var p = player(pid);
    if (m.t === "hello") {
      var name = String(m.name || "").replace(/\s+/g, " ").trim().slice(0, 16), av = String(m.av || "🙂"); if (!window.WSH_AVATARS[av]) av = av.slice(0, 4);
      if (!name) return;
      if (!p) {
        if (S.kicked && S.kicked.indexOf(pid) >= 0) { net.send(pid, { t: "kicked" }); return; }
        if (S.players.length >= 16) { net.send(pid, { t: "full", n: 16 }); return; } // سقف غرفة (v208): لا نمو بلا حد
        var taken = S.players.some(function (x) { return x.name === name; });
        if (taken) { var k = 2; while (S.players.some(function (x) { return x.name === name + " " + k; })) k++; name = name + " " + k; }
        /* صورة مكررة تلخبط المجلس: عند التكرار نعطي أول صورة غير مستخدمة */
        if (S.players.some(function (x) { return x.av === av; })) {
          var AVS = ["@dabb", "@jerboa", "@dove", "@dukhal", "🦊", "🐪", "🦅", "🐱", "🐼", "🦁", "🐸", "🐙", "🦄", "🐧", "🐢", "🐝", "🦉", "🐬", "🐯", "🐨", "🐵", "🦒", "🐳", "🦜"];
          for (var ai = 0; ai < AVS.length; ai++) if (!S.players.some(function (x) { return x.av === AVS[ai]; })) { av = AVS[ai]; break; }
        }
        /* (2.10 متعة) داخل بنص اللعبة (فردي): يبدأ بنقاط الأخير لا بصفر،
           فعودته ممكنة ولا يُعاقب على وصوله المتأخر. بالفرق يبقى صفرًا:
           مقام المتوسط ثابت من البدء فإضافته تضخّم فريقه. */
        var lateScore = !teamMode() && (S.history || []).length && S.players.length
          ? Math.min.apply(null, S.players.map(function (x) { return x.score || 0; })) : 0;
        p = { id: pid, name: name, av: av, color: COLORS[S.players.length % COLORS.length], score: lateScore, fooled: 0, truths: 0, online: true, team: 0 };
        if (lateScore > 0) setTimeout(function () { toast(name + " دخل بنقاط الأخير (" + lateScore + ") عشان يقدر ينافس 👋"); }, 0);
        if (teamMode()) p.team = smallestTeam();
        S.players.push(p); sfx.join(); save(); render(); broadcast();
      } else { var was = p.online; p.online = true; p.av = av || p.av;
        /* عودة لاعب بعد انقطاع القائد: القيادة قد تكون عالقة عند غائب
           (نُقلت لغير متصل لعدم وجود متصل وقتها) — نصححها عند العودة. */
        if (ensureLeads()) { save(); broadcast(); }
        if (!was) { render(); broadcast(); } }
      sendTo(p);
      return;
    }
    if (!p) { net.send(pid, { t: "who" }); return; }
    if (!p.online) { p.online = true; render(); }
    if (m.t === "ping") { sendTo(p); return; }
    if (m.t === "lie" && S.phase === "write" && !S.paused) { submitLie(p, m.text); return; }
    if (m.t === "vote" && S.phase === "vote" && !S.paused) { castVote(p, m.opt); return; }
    if (m.t === "catpick" && S.phase === "catpick" && !S.paused) { chooseCat(m.cat, p); return; }
  }
  /* بعد أي انقطاع: نقل قيادة/اختيار فئة لمتصل، وإكمال المرحلة بالمتصلين
     بدل انتظار المؤقّت كاملاً على غائب. ملاحظة: طبقة الشبكة المشتركة
     (wsh-net) لا تستدعي onLeave فعلياً؛ المسار الحي هو كشف الصمت تحت،
     وكلاهما يمر هنا حتى يتطابق السلوك أياً كان مصدر الانقطاع. */
  function afterDrop() {
    if (teamMode() && ["write", "intro", "catpick"].indexOf(S.phase) >= 0 && ensureLeads()) { save(); broadcast(); }
    if (S.phase === "catpick" && S.catPick) {
      var pk = player(S.catPick.pickerId);
      if (pk && !pk.online) { // التالي بالتناوب بعد المنقطع، لا أول متصل دائماً
        var at = S.players.indexOf(pk), nxt = null;
        for (var k = 1; k <= S.players.length; k++) { var c = S.players[(at + k) % S.players.length]; if (c.online) { nxt = c; break; } }
        if (nxt) { S.catPick.pickerId = nxt.id; setTimer(20 * speed()); save(); broadcast(); toast("انقطع " + pk.name + " — صار الاختيار عند " + nxt.name); } }
    }
    checkComplete();
  }
  function onLeave(pid) {
    var p = player(pid); if (!p) return; p.online = false;
    afterDrop();
    render();
  }
  // phones on BroadcastChannel never "close": mark them offline when they stop pinging
  setInterval(function () {
    var now = Date.now(), changed = false;
    S.players.forEach(function (p) { if (p.online && now - (lastSeen[p.id] || 0) > 15000) { p.online = false; changed = true; } });
    if (changed) { afterDrop(); render(); }
  }, 5000);

  function smallestTeam() {
    var n = S.settings.teamsN, c = []; for (var i = 0; i < n; i++) c[i] = 0;
    S.players.forEach(function (p) { if (p.team < n) c[p.team]++; });
    var best = 0; for (i = 1; i < n; i++) if (c[i] < c[best]) best = i; return best;
  }

  /* ---------------- game flow ---------------- */
  var tickT = null;
  function setTimer(sec) { S.timer = { endsAt: Date.now() + sec * 1000, total: sec * 1000, left: sec * 1000 }; }
  function timeLeft() { if (!S.timer) return 0; return S.paused ? S.timer.left : Math.max(0, S.timer.endsAt - Date.now()); }

  function pickQuestion(onlyCat) {
    var cats = onlyCat ? [onlyCat] : S.settings.cats;
    var lv = +S.settings.level;
    var src = window.MAJLIS_PASS ? MAJLIS_PASS.scoped("wsh", BANK, S.used) : BANK;
    var pool = src.filter(function (q) { return cats.indexOf(q.cat) >= 0 && (!lv || q.lvl === lv) && S.used.indexOf(q.id) < 0; });
    if (!pool.length) pool = BANK.filter(function (q) { return cats.indexOf(q.cat) >= 0 && (!lv || q.lvl === lv) && S.used.indexOf(q.id) < 0; });
    if (!pool.length) pool = BANK.filter(function (q) { return cats.indexOf(q.cat) >= 0 && S.used.indexOf(q.id) < 0; });
    // نفدت الفئات المختارة؟ نعيد تدويرها هي بس — ما نوسّع لفئات ما اختارها المضيف (family خصوصاً)
    if (!pool.length) { S.used = S.used.filter(function (id) { var q0 = BANK.filter(function (x) { return x.id === id; })[0]; return q0 && cats.indexOf(q0.cat) < 0; }); pool = BANK.filter(function (q) { return cats.indexOf(q.cat) >= 0; }); }
    if (!pool.length) pool = BANK.slice(); // cats فارغة أصلاً (إعداد تالف) — آخر ملاذ حتى ما تنهار اللعبة
    // vary categories: avoid the previous round's category when possible (not when a player chose it)
    if (!onlyCat) { var prev = S.lastCat, alt = pool.filter(function (q) { return q.cat !== prev; }); if (alt.length) pool = alt; }
    /* مجموعة الحقيقة (grp) داخل الجلسة: أخو سؤال لُعب يُسرّب إجابته، فيُستبعد
       ما دام في بديل — حتى لو غابت ذاكرة «شوهد» (فشل تحميلها لا يكسر المنع) */
    var usedGrp = {};
    BANK.forEach(function (x) { if (x.grp && S.used.indexOf(x.id) >= 0) usedGrp[x.grp] = 1; });
    var noGrp = pool.filter(function (x) { return !x.grp || !usedGrp[x.grp]; });
    if (noGrp.length) pool = noGrp;
    /* ذاكرة «شوهد» عبر البنوك والجلسات: نص/إجابة/مجموعة لم تظهر قريبًا
       (تفضيل بالأقدم عند الاستنفاد، لا منع يُفرغ القائمة) */
    if (window.ALAAB_SEEN) {
      pool = ALAAB_SEEN.preferQ(pool, function (x) { return x.text; }, 3);
      pool = ALAAB_SEEN.prefer(pool, function (x) { return x.answer; }, 3);
      pool = ALAAB_SEEN.preferGrp(pool, function (x) { return x.grp; }, 3);
    }
    var q = pool[Math.floor(Math.random() * pool.length)];
    if (window.ALAAB_SEEN) { ALAAB_SEEN.mark(q.answer); ALAAB_SEEN.markQ(q.text); ALAAB_SEEN.markGrp(q.grp); }
    S.used.push(q.id); S.lastCat = q.cat; return q;
  }

  /* ===== آلية الاقتراح والاعتماد (فرق): الكل يقترح بمرحلة أولى، ثم قائد مدوّر
     كل جولة يعتمد كذبة الفريق بمرحلة ثانية — أسرع إصبع ما يقفل الفريق. ===== */
  function teamMembers(i) { return S.players.filter(function (p) { return p.team === i; }); }
  function onlineIn(i) { return teamMembers(i).filter(function (p) { return p.online; }); }
  function nextLead(i, afterId) { // العضو المتصل التالي بعد afterId بترتيب دخول الفريق (يدور)، غير الصامت أولاً
    var ms = teamMembers(i); if (!ms.length) return null;
    var at = ms.map(function (p) { return p.id; }).indexOf(afterId), fallback = null;
    for (var k = 1; k <= ms.length; k++) { var c = ms[(at + k) % ms.length];
      if (c.online && !leadSilent(c)) return c; if (c.online && !fallback) fallback = c; }
    return fallback || ms[(at + 1) % ms.length] || ms[0];
  }
  function rotateLeads() { // كل جولة: قائد كل فريق ينتقل للعضو المتصل التالي
    if (!teamMode()) return;
    for (var i = 0; i < S.settings.teamsN; i++) { var nl = nextLead(i, S.lead[i]); if (nl) S.lead[i] = nl.id; }
  }
  function leadSilent(p) { // جوال القائد صامت >12ث (بينغ كل 3ث): منقطع فعلياً ولو لم يُكتشف بعد بفحص 15ث
    return !!(p && lastSeen[p.id] && Date.now() - lastSeen[p.id] > 12000);
  }
  function ensureLeads() { // قائد غير متصل/صامت/غير موجود ← التالي المتصل (ما يوقف الفريق)
    if (!teamMode()) return false;
    var changed = false;
    for (var i = 0; i < S.settings.teamsN; i++) {
      var lp = player(S.lead[i]);
      if (lp && lp.team === i && lp.online && !leadSilent(lp)) continue;
      if (!onlineIn(i).length) continue;
      var nl = nextLead(i, S.lead[i]);
      if (nl && nl.id !== S.lead[i] && !leadSilent(nl)) { S.lead[i] = nl.id; changed = true; }
    }
    if (changed) S.leadAt = Date.now(); // لتمديد الاعتماد لو نُقلت القيادة آخر لحظة
    return changed;
  }
  function isLead(p) { return teamMode() && S.lead[p.team] === p.id; }
  function sugList(i) { var o = S.sug["t" + i] || {}; return Object.keys(o).map(function (id) { return o[id]; }); }
  function writeSplit() { var w = S.writeSec || 45, sug = Math.max(12, Math.round(w * 0.62)); return { sug: sug, ok: Math.max(8, w - sug) }; }
  function liveTeamIdx() { return Object.keys(teamsWithOnline()).map(Number); }
  function allSuggested() { // كل متصل بكل فريق حي اقترح (أو فريقه اعتمد)
    var lt = liveTeamIdx(); if (!lt.length) return false;
    return lt.every(function (i) { if (S.lies["t" + i]) return true;
      var o = S.sug["t" + i] || {}; return onlineIn(i).every(function (p) { return !!o[p.id]; }); });
  }
  function allApproved() { var lt = liveTeamIdx(); return lt.length > 0 && lt.every(function (i) { return !!S.lies["t" + i]; }); }
  function sugAuthors(i, text) { // كل من اقترح نفس النص أو قريبه (حرف واحد) كاتب مشارك
    var nt = norm(text);
    return sugList(i).filter(function (x) { var nx = norm(x.text);
      return nx === nt || (nt.length >= 4 && nx.length >= 4 && !/^\d+$/.test(nt) && !/^\d+$/.test(nx) && lev(nt, nx) <= 1);
    }).map(function (x) { return x.by; });
  }
  function toOkStage() { // مرحلة الاعتماد: فريق بلاعب متصل واحد يعتمد اقتراحه هو تلقائياً
    S.stage = "ok"; ensureLeads();
    liveTeamIdx().forEach(function (i) {
      if (S.lies["t" + i] || onlineIn(i).length !== 1) return;
      /* اقتراحه هو فقط: لو اقترح زميله ثم انقطع وبقي هو صامتاً، القرار له
         بمرحلة الاعتماد (يعتمد اقتراح زميله أو يكتب غيره) لا اعتماد صامت. */
      var me = onlineIn(i)[0], sg = sugList(i).filter(function (x) { return x.by === me.id; })[0];
      if (sg) S.lies["t" + i] = { text: sg.text, by: sg.by, bys: sugAuthors(i, sg.text), auto: 1 };
    });
    if (allApproved()) { go("read"); return; }
    setTimer(writeSplit().ok); sfx.whoosh(); save(); render(); broadcast();
  }
  function autoApprove() { // انتهى وقت الاعتماد: اقتراح القائد، وإلا اختيار حتمي لا يعتمد على السرعة
    ensureLeads();
    liveTeamIdx().forEach(function (i) {
      if (S.lies["t" + i]) return;
      /* ترتيب حتمي بالنص المطبّع قبل التجزئة: اختيار الاعتماد التلقائي
         لا يعتمد على من اقترح أولاً (ترتيب الوصول كان يغيّر النتيجة). */
      var sg = sugList(i).sort(function (a, b) { var x = norm(a.text), y = norm(b.text);
        return x < y ? -1 : x > y ? 1 : (a.by < b.by ? -1 : 1); });
      if (!sg.length) return;
      var mine = sg.filter(function (x) { return x.by === S.lead[i]; })[0];
      if (!mine) { var h = S.round * 31 + i * 7; sg.forEach(function (x) { for (var c = 0; c < x.text.length; c++) h = (h * 33 + x.text.charCodeAt(c)) % 1000003; }); mine = sg[h % sg.length]; }
      S.lies["t" + i] = { text: mine.text, by: mine.by, bys: sugAuthors(i, mine.text), auto: 1 };
    });
  }
  function startGame() {
    /* لاعبان فعليان متصلان: اسمان بالردهة أحدهما منقطع = مشارك واحد
       يجمع نقاط الحقيقة وحده بلا منافس. */
    if (onlinePlayers().length < 2) { toast("يلزم لاعبان متصلان على الأقل — امسحوا الرمز بالجوال وتأكدوا أن الجوالات متصلة"); return; }
    var st = S.settings;
    if (teamMode()) { balanceTeams();
      /* كل فريق يحتاج متصلاً واحداً على الأقل عند البدء، وإلا فريق يلعب
         وحده ضد فراغ ويجمع نقاط الحقيقة بلا منافس. */
      for (var ti = 0; ti < st.teamsN; ti++) if (!onlineIn(ti).length) {
        toast("فريق " + TEAMS[ti].name + " ما فيه لاعب متصل — وصّلوا جوالاً منه أو قلّلوا عدد الفرق من الإعدادات"); return; } }
    S.rounds = st.rounds; S.writeSec = st.writeSec; S.voteSec = st.voteSec;
    S.players.forEach(function (p) { p.score = 0; p.fooled = 0; p.truths = 0; });
    S.round = 0; S.lead = {}; S.sug = {}; S.stage = null; S.history = []; S.paused = false; S.gameUid = Date.now(); S.tie = null; S.tbRounds = 0; S.catPick = null;
    /* بداية التناوب عشوائية: أول داخل لا يكون قائد الجولة الأولى دائماً
       (وبالتالي قائد الجولة الأخيرة ×2 بفرق الاثنين)، ولا مختار الفئة الأول. */
    S.pickIdx = Math.floor(Math.random() * S.players.length);
    if (teamMode()) for (var tj = 0; tj < st.teamsN; tj++) { var ms = teamMembers(tj);
      if (ms.length) S.lead[tj] = ms[Math.floor(Math.random() * ms.length)].id; }
    /* مقام متوسط الفريق يثبت عند البدء: طرد لاعب منخفض لا يرفع المتوسط،
       وداخل جديد بنص اللعبة لا يخفف فريقه بصفر جولات لم يكن فيها. */
    S.teamBase = []; for (var tk = 0; tk < st.teamsN; tk++) S.teamBase[tk] = Math.max(1, teamMembers(tk).length);
    nextRound();
  }
  function balanceTeams() {
    var n = S.settings.teamsN, counts = []; for (var i = 0; i < n; i++) counts[i] = 0;
    S.players.forEach(function (p) { if (!(p.team >= 0 && p.team < n)) p.team = 0; counts[p.team]++; });
    // keep the host's own arrangement unless a team is empty
    if (counts.some(function (c) { return c === 0; })) S.players.forEach(function (p, idx) { p.team = idx % n; });
  }
  function nextRound() {
    S.round++;
    S.lies = {}; S.votes = {}; S.options = null; S.roundPts = {}; S.reveal = null; S.lieErr = {}; S.sug = {}; S.stage = null; S.okExt = 0; S.leadAt = 0;
    rotateLeads(); // قائد الاعتماد يتبدل كل جولة
    S.snapshot = S.players.map(function (p) { return [p.id, p.score, p.fooled, p.truths]; });
    /* «ألعاب» — اختيار الفئة بالتناوب على طريقة كلك: لاعب يختار فئة الجولة من جواله */
    var lv2 = +S.settings.level;
    var srcCats = window.MAJLIS_PASS ? MAJLIS_PASS.scoped("wsh", BANK, S.used) : BANK;
    var cats = S.settings.cats.filter(function (id) { return srcCats.some(function (q) { return q.cat === id && (!lv2 || q.lvl === lv2) && S.used.indexOf(q.id) < 0; }); });
    if (cats.length < 2) cats = S.settings.cats.filter(function (id) { return BANK.some(function (q) { return q.cat === id && (!lv2 || q.lvl === lv2) && S.used.indexOf(q.id) < 0; }); });
    if (S.settings.catPick && S.round > 1 && cats.length >= 2 && S.players.length >= 2) { // أول جولة بلا اختيار فئة: لعب مباشر
      var picker = null;
      for (var pi = 0; pi < S.players.length; pi++) {
        var cand = S.players[((S.pickIdx || 0) + pi) % S.players.length];
        if (cand.online) { picker = cand; S.pickIdx = ((S.pickIdx || 0) + pi + 1) % S.players.length; break; }
      }
      if (!picker) { picker = S.players[(S.pickIdx || 0) % S.players.length]; S.pickIdx = ((S.pickIdx || 0) + 1) % S.players.length; }
      var opts = shuffle(cats.slice());
      if (opts.length > 3 && S.lastCat) opts = opts.filter(function (c) { return c !== S.lastCat; }).concat(opts.filter(function (c) { return c === S.lastCat; }));
      S.catPick = { pickerId: picker.id, options: opts.slice(0, Math.min(3, opts.length)) };
      S.qid = null;
      go("catpick");
      return;
    }
    S.catPick = null;
    var q = pickQuestion();
    S.qid = q.id;
    go("intro");
  }
  function chooseCat(catId, byPlayer) {
    if (S.phase !== "catpick" || !S.catPick) return;
    if (byPlayer && byPlayer.id !== S.catPick.pickerId) { sendTo(byPlayer); return; }
    if (S.catPick.options.indexOf(catId) < 0) return;
    var q = pickQuestion(catId);
    S.qid = q.id; S.catPick = null;
    sfx.pop();
    go("intro");
  }
  function redoRound() {
    if (!S.snapshot) return;
    S.snapshot.forEach(function (r) { var p = player(r[0]); if (p) { p.score = r[1]; p.fooled = r[2]; p.truths = r[3]; } });
    S.round--; S.paused = false; nextRound(); toast("أُعيدت الجولة بسؤال جديد");
  }
  function go(phase) {
    S.phase = phase; S.paused = false;
    var sp = speed();
    if (phase === "catpick") setTimer(20 * sp);
    else if (phase === "intro") setTimer(4 * sp);
    else if (phase === "write") { if (teamMode()) { S.stage = "sug"; ensureLeads(); setTimer(writeSplit().sug); } else { S.stage = null; setTimer(S.writeSec); } sfx.start(); }
    else if (phase === "read") { buildOptions(); setTimer(Math.max(5, Math.min(12, 3 + S.options.length)) * sp); sfx.whoosh(); }
    else if (phase === "vote") setTimer(S.voteSec);
    else if (phase === "reveal") { score(); S.reveal = { step: 0, steps: revealSteps() }; setTimer(stepTime()); }
    else if (phase === "scores") { setTimer(12 * sp); sfx.board(); }
    else if (phase === "final") { S.timer = null; finishGame(); }
    else S.timer = null;
    save(); render(); broadcast();
  }
  function stepTime() { return 2.2; }
  function advance(auto) { // auto: انتهى المؤقّت (لا زر «التالي» ولا إكمال بالمتصلين)
    if (S.phase === "catpick") { var o = S.catPick && S.catPick.options; chooseCat(o && o[Math.floor(Math.random() * o.length)]); }
    else if (S.phase === "intro") go("write");
    else if (S.phase === "write") { if (teamMode() && S.stage === "sug") toOkStage();
      else if (auto && teamMode() && !S.okExt && !allApproved() &&
          (liveTeamIdx().some(function (i) { return !S.lies["t" + i] && leadSilent(player(S.lead[i])) && onlineIn(i).length > 1; }) ||
           Date.now() - (S.leadAt || 0) < 10000)) {
        /* انقطع قائد بنص الاعتماد: ننقل القيادة ونمدّد مرة وحدة 10ث حتى
           القائد الجديد يعتمد بنفسه بدل اعتماد تلقائي صامت بلا وقت. */
        S.okExt = 1; liveTeamIdx().forEach(function (i) { var lp = player(S.lead[i]); if (lp && leadSilent(lp)) lp.online = false; });
        ensureLeads(); setTimer(10); toast("انقطع قائد — انتقل الاعتماد لزميله ومدّدنا الوقت شوي 👑");
        save(); render(); broadcast();
      }
      else { if (teamMode()) autoApprove(); S.stage = null; go("read"); } }
    else if (S.phase === "read") go("vote");
    else if (S.phase === "vote") go("reveal");
    else if (S.phase === "reveal") {
      if (S.reveal.step < S.reveal.steps.length - 1) { S.reveal.step++; setTimer(stepTime() + (S.reveal.steps[S.reveal.step].kind === "truth" ? 1.3 : 0)); playStep(); save(); render(); broadcast(); }
      else go("scores");
    }
    else if (S.phase === "scores") { if (isLast()) go("final"); else nextRound(); }
  }
  function tick() {
    if (S.paused || !S.timer || ["lobby", "final"].indexOf(S.phase) >= 0) return;
    var left = timeLeft();
    if (S.phase === "write" || S.phase === "vote" || S.phase === "catpick") {
      var sec = Math.ceil(left / 1000); if (sec <= 5 && sec > 0 && sec !== lastTickSec) { lastTickSec = sec; sfx.tick(); }
      var el = $("#ring"); if (el) { el.style.setProperty("--p", (left / S.timer.total).toFixed(4)); var n = $("#ring b"); if (n) n.textContent = sec; el.classList.toggle("hot", sec <= 10); }
    }
    if (left <= 0) advance(true);
  }
  var lastTickSec = -1;

  /* كلهم خلصوا: ننتقل بعد شوي. لو وقّفوا اللعبة (إيقاف أو «رجوع») ننتظر لين يكملون */
  function soon(ph, ms) { var r = S.round, st = S.stage; setTimeout(function f() { if (S.phase !== ph || S.round !== r || S.stage !== st) return; if (S.paused) { setTimeout(f, 400); return; } advance(); }, ms || 900); }
  /* إكمال مرحلة بالمتصلين بعد انقطاع آخر منتظَر (كتابة/اقتراح/اعتماد/تصويت).
     بلا أي متصل لا نتقدم مبكراً: المؤقّتات تحكم حتى يعود أحد أو يتدخل المضيف. */
  function checkComplete() {
    if (S.paused || !onlinePlayers().length) return;
    if (S.phase === "write") {
      if (teamMode()) { if (S.stage === "ok" ? allApproved() : allSuggested()) soon("write"); }
      else if (onlinePlayers().every(function (x) { return S.lies[x.id]; })) soon("write");
    } else if (S.phase === "vote" && S.options) {
      var voters = onlinePlayers().filter(function (x) { return S.options.some(function (o) { return canVote(x, o); }); });
      /* (2.11) مهلة تغيير صوت: الكل صوّت لا يقفل فورًا — ثانيتان لتدارك ضغطة غلط/رأي تغيّر بالنقاش */
      if (voters.length && voters.every(function (x) { return S.votes[x.id]; })) soon("vote", 2200);
    }
  }
  function submitLie(p, text) {
    /* تهذيب أسلوب: أرقام عربية مشرقية/تشكيل/تطويل/ترقيم صارخ/إيموجي/
       أقواس/تكرار حرف ثلاثاً تكشف الكذبة من شكلها مقابل حقيقة ومضللات
       مهذبة — نوحّد العرض. نقطة/نقطتان/شرطة بين رقمين تبقى (3.5، 12:30، 2-1). */
    text = String(text || "").replace(/[٠-٩]/g, function (d) { return String(AR_DIGITS.indexOf(d)); })
      .replace(/[ً-ٰٟـ]/g, "")
      .replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, "")
      .replace(/[/|\\]+/g, " ")
      .replace(/[؟?!،؛«»"'`~…()\[\]{}<>_*+=#@%^&]+/g, "")
      .replace(/[.:\-]/g, function (c, off, s) {
        return /\d/.test(s.charAt(off - 1)) && /\d/.test(s.charAt(off + 1)) ? c : ""; })
      .replace(/([ء-يa-zA-Z])\1{2,}/g, "$1")
      .replace(/\s+/g, " ").trim().slice(0, 40);
    var q = curQ(); if (!q || !text) return;
    if (truthLike(text, q)) { S.lieErr[p.id] = "إجابتك صحيحة أو قريبة جداً منها! 😅 اكتب إجابة مزيّفة بدلاً منها"; sendTo(p); return; }
    var af = window.WSH_FMT(q.answer);
    var why = window.WSH_FMT_WHY(af, window.WSH_FMT(text));
    if (why) { S.lieErr[p.id] = why + "، عشان ما تنكشف كذبتك 😉"; sendTo(p); return; }
    S.lieErr[p.id] = "";
    if (teamMode()) {
      var key = "t" + p.team;
      if (S.lies[key]) { sendTo(p); return; } // اعتُمدت خلاص
      if (S.stage === "ok") { // مرحلة الاعتماد: القائد المدوّر وحده يعتمد
        if (!isLead(p)) { var lp = player(S.lead[p.team]); S.lieErr[p.id] = "الاعتماد عند القائد " + (lp ? lp.name : "") + " 👑"; sendTo(p); return; }
        /* نسبة الكاتب بالمطابقة المطبّعة لا الحرفية: اعتماد «السيدني»
           لاقتراح «سيدني» يبقي الكاتب صاحب الاقتراح لا القائد،
           والقريب بحرف واحد («تورنتوو» لاقتراح «تورنتو») كذلك. */
        var src = sugList(p.team).filter(function (x) { return sugAuthors(p.team, text).indexOf(x.by) >= 0; })[0];
        S.lies[key] = { text: text, by: src ? src.by : p.id,
          bys: src ? sugAuthors(p.team, text) : [p.id], approvedBy: p.id };
        sfx.pop(); save(); render(); broadcast();
        if (allApproved()) soon("write");
        return;
      }
      // مرحلة الاقتراحات: كل واحد يقترح (ويعدّل اقتراحه) — ما شيء يقفل الفريق
      if (!S.sug[key]) S.sug[key] = {};
      S.sug[key][p.id] = { text: text, by: p.id };
      sfx.pop(); save(); render(); broadcast();
      if (allSuggested()) soon("write"); // الكل اقترح ← ننتقل للاعتماد بدري
      return;
    }
    if (S.lies[p.id]) { sendTo(p); return; } // أُرسلت خلاص: لا استبدال صامت بعد الإرسال
    S.lies[p.id] = { text: text, by: p.id };
    sfx.pop(); save(); render();
    broadcast(); // everyone's phone shows who has finished writing
    checkComplete();
  }
  function teamsWithOnline() { var t = {}; onlinePlayers().forEach(function (p) { t[p.team] = 1; }); return Object.keys(t); }

  function shuffle(a) { return AU.shuffleInPlace(a); }
  function buildOptions() {
    var q = curQ(), opts = [], seen = {};
    /* معرّفات معتمة عشوائية لكل جولة: id يصل الجوالات (تصويت/DOM) فلا يحمل
       أي دلالة على النوع — kind يبقى عند المضيف فقط ولا يُبث قبل الكشف. */
    var oid = function () { return "o" + (window.WshNet ? WshNet.rid().slice(0, 16) : Math.random().toString(36).slice(2, 14)); };
    opts.push({ id: oid(), text: q.answer, kind: "truth", authors: [] }); seen[norm(q.answer)] = opts[0];
    Object.keys(S.lies).forEach(function (k) {
      var L = S.lies[k], n = norm(L.text), bys = L.bys && L.bys.length ? L.bys : [L.by];
      /* تطابق أو تشابه قريب (حرف واحد، غير عددي، طول ≥4): خيار واحد
         بكل الكتّاب — لا تنقسم الأصوات بين صيغتين شبه متطابقتين،
         ولا يصوّت كاتب صيغة لأختها. الأرقام لا تدمج (12≠13). */
      var hit = seen[n] && seen[n].kind === "lie" ? seen[n] : null;
      if (!hit && !/^\d+$/.test(n) && n.length >= 4) {
        for (var oi = 0; oi < opts.length; oi++) {
          var on = norm(opts[oi].text);
          if (opts[oi].kind === "lie" && on.length >= 4 && !/^\d+$/.test(on) && lev(n, on) <= 1) { hit = opts[oi]; break; }
        }
      }
      if (hit) { bys.forEach(function (a) { if (hit.authors.indexOf(a) < 0) hit.authors.push(a); });
        hit.teams = hit.authors.map(function (a) { var ap = player(a); return ap ? ap.team : null; });
        return; }
      if (seen[n]) return;
      var o = { id: oid(), text: L.text, kind: "lie", authors: bys.slice(),
        teams: bys.map(function (a) { var ap = player(a); return ap ? ap.team : null; }) };
      seen[n] = o; opts.push(o);
    });
    // fill with house answers so there is always something to doubt
    var minOpts = S.players.length <= 2 ? 5 : 4;
    /* خيارات البيت: الأقرب دلالياً وشكلياً دائماً — لا خيار بعيد.
       نرتّب المضللات بقربها من الإجابة (صيغة مطابقة أولاً، ثم قرب عددي/طولي)
       ونأخذ الأقرب فقط؛ الخلط النهائي للخيارات يخفي الترتيب عن اللاعبين. */
    var tf = window.WSH_FMT(q.answer);
    var anum = tf.num ? parseFloat(String(q.answer).replace(/[^\d.\-]/g, "")) : NaN;
    var alen = String(q.answer).replace(/\s/g, "").length;
    var decoys = q.decoys.slice().sort(function (a, b) {
      var fa = window.WSH_FMT_OK(tf, window.WSH_FMT(a)) ? 0 : 1, fb = window.WSH_FMT_OK(tf, window.WSH_FMT(b)) ? 0 : 1;
      if (fa !== fb) return fa - fb;
      if (tf.num && !isNaN(anum)) {
        var da = Math.abs(parseFloat(String(a).replace(/[^\d.\-]/g, "")) - anum), db = Math.abs(parseFloat(String(b).replace(/[^\d.\-]/g, "")) - anum);
        if (da !== db) return da - db;
      }
      return Math.abs(String(a).replace(/\s/g, "").length - alen) - Math.abs(String(b).replace(/\s/g, "").length - alen);
    });
    for (var i = 0; i < decoys.length && opts.length < minOpts; i++) {
      var dn = norm(decoys[i]); if (seen[dn]) continue;
      /* مضللة بيت شبه مطابقة لكذبة لاعب (حرف واحد) تقسم الأصوات بينهما
         فيخسر الكاتب لخيار اللعبة — نتخطاها للمضللة التالية. */
      if (!/^\d+$/.test(dn) && dn.length >= 4 && opts.some(function (o) {
        var on = norm(o.text); return o.kind === "lie" && on.length >= 4 && !/^\d+$/.test(on) && lev(dn, on) <= 1; })) continue;
      /* لا توأم بيت قريب من كذبة لاعب («ملبورن» بجانب «ملبورنن»):
         تنقسم الأصوات بين صيغتين شبه متطابقتين إحداهما بلا كاتب. */
      if (dn.length >= 4 && !/^\d+$/.test(dn) && opts.some(function (o) {
        var on = norm(o.text);
        return o.kind === "lie" && on.length >= 4 && !/^\d+$/.test(on) && lev(dn, on) <= 1; })) continue;
      var d = { id: oid(), text: decoys[i], kind: "house", authors: [] }; seen[dn] = d; opts.push(d);
    }
    S.options = shuffle(opts);
  }
  function canVote(p, o) {
    if (o.authors.indexOf(p.id) >= 0) return false;
    /* كذبة مدمجة عبر فريقين: تُمنع على فريقي الكتّاب كليهما، لا فريق
       الكاتب الأول فقط (كان زملاء الكاتب الثاني يصوّتون لكذبة فريقهم). */
    if (teamMode() && o.kind === "lie" && (o.teams || [o.team]).indexOf(p.team) >= 0) return false;
    return true;
  }
  function castVote(p, optId) {
    /* (2.11) الصوت يتغيّر لين يقفل التصويت (آخر تأكيد يمشي): القفل من أول ضغطة
       كان يعاقب اللمسة الغلط ويجمّد القرار قبل ما يكتمل نقاش المجلس، والتصويت
       سري فلا قطيع يتبع — من صوّت يبان، واختياره لا يبان */
    if (S.votes[p.id] === optId) { sendTo(p); return; }
    var o = (S.options || []).filter(function (x) { return x.id === optId; })[0];
    if (!o || !canVote(p, o)) { sendTo(p); return; }
    S.votes[p.id] = o.id; sfx.vote(); save(); render(); broadcast();
    checkComplete();
  }

  function score() {
    var m = mult(), pts = {};
    S.players.forEach(function (p) { pts[p.id] = { truth: 0, fool: 0 }; });
    Object.keys(S.votes).forEach(function (vid) {
      var o = optById(S.votes[vid]); if (!o || !pts[vid]) return;
      if (o.kind === "truth") { pts[vid].truth += 2 * m; var v = player(vid); if (v) v.truths++; }
      else if (o.kind === "lie") o.authors.forEach(function (a) { if (pts[a] && a !== vid) { pts[a].fool += 1 / o.authors.length; var ap = player(a); if (ap) ap.fooled++; } });
    });
    /* سقف خداع ٣ نقاط أساسية لكل كاتب بالجولة (قبل ×2)، فلا يكبر مكسب الكذبة بلا حد مع العدد */
    S.players.forEach(function (p) { pts[p.id].fool = Math.min(3, pts[p.id].fool) * m; });
    S.players.forEach(function (p) { var r = pts[p.id]; p.score += r.truth + r.fool; });
    S.roundPts = pts;
    var bestFool = Math.max.apply(null, S.players.map(function (p) { return pts[p.id].fool; }).concat([0]));
    var bests = bestFool > 0 ? S.players.filter(function (p) { return pts[p.id].fool === bestFool; }) : [];
    /* «عدد المخدوعين» عدد مصوّتين فعلي، لا نقاط مقسومة على كتّاب مدمجين
       (كان يعرض 0.5 مخدوع). الاختيار بأعلى نقاط خداع كما هو. */
    var fooledCount = function (pid) { return Object.keys(S.votes).filter(function (vid) {
      var o = optById(S.votes[vid]); return o && o.kind === "lie" && o.authors.indexOf(pid) >= 0 && vid !== pid; }).length; };
    S.bestLiar = bests.length ? { id: bests[0].id, fooled: fooledCount(bests[0].id), names: bests.map(function (p) { return p.name; }) } : null;
    S.history.push({ q: S.qid, pts: pts });
  }
  function optById(id) { return (S.options || []).filter(function (o) { return o.id === id; })[0]; }
  function votersOf(o) { return Object.keys(S.votes).filter(function (v) { return S.votes[v] === o.id; }).map(player).filter(Boolean); }
  function revealSteps() {
    var steps = [], picked = S.options.filter(function (o) { return o.kind !== "truth" && votersOf(o).length; });
    picked.sort(function (a, b) { return votersOf(a).length - votersOf(b).length; });
    picked.forEach(function (o) { steps.push({ kind: "picked", id: o.id }); }); // خطوة وحدة: الاختيار وكاتب الكذبة معاً
    var truth = S.options.filter(function (o) { return o.kind === "truth"; })[0];
    steps.push({ kind: "truth", id: truth.id });
    var rest = S.options.filter(function (o) { return o.kind !== "truth" && !votersOf(o).length; });
    if (rest.length) steps.push({ kind: "rest" });
    if (!steps.length || steps[0].kind === "truth") steps.unshift({ kind: "intro" });
    return steps;
  }
  function playStep() {
    var st = S.reveal.steps[S.reveal.step];
    if (st.kind === "picked" || st.kind === "author") { var o = optById(st.id); if (o && o.kind === "lie") sfx.fooled(); else sfx.boing(); }
    else if (st.kind === "truth") { sfx.truth(); confetti(false); }
  }

  function finishGame() {
    var board = ranked(), L = leaders(), counted = countedRounds() > 0;
    var kind = resKind(L[0] ? L[0].score : 0, L.length, counted); // none: صفر الكل/لا جولة محسوبة — لا فائز ولا احتفال ولا سجل
    var res = { at: Date.now(), uid: S.gameUid || 0, mode: S.settings.mode, players: board.map(function (p) { return { name: p.name, av: p.av, score: p.score }; }) };
    if (counted) { var all = Store.get("wsh_results_v1", []); if (!Array.isArray(all)) all = []; if (res.uid && all[0] && all[0].uid === res.uid) all.shift(); all.unshift(res); Store.set("wsh_results_v1", all.slice(0, 10)); }
    if (kind !== "none" && window.MAJLIS_HONOR) { var liar = awardTop("fooled"), sharp = awardTop("truths");
      MAJLIS_HONOR.record({ game: "wsh", uid: "wsh" + (S.gameUid || res.at), winner: kind === "tie" && S.tie ? S.tie.winnerName : null, standings: S.players.map(function (p) { return { name: p.name, score: p.score }; }), awards: [liar && { icon: "😈", title: "ملك الخداع", who: liar.who, note: liar.v + " مخدوع" }, sharp && { icon: "🧠", title: "صقر الحقيقة", who: sharp.who, note: sharp.v + " إجابة صحيحة" }].filter(Boolean) }); }
    if (kind !== "none" && !(S.tie && S.tie.recordOnly) && !(kind === "tie" && !S.tie)) { sfx.win(); confetti(true); }
  }
  /* التعادل على المركز الأول: اللاعبين (أو الفرق) المتعادلين */
  function leaders() {
    if (teamMode()) { var tb = teamBoard(); return tb.filter(function (t) { return t.score === tb[0].score; }); }
    var b = ranked(); return b.filter(function (p) { return b[0] && p.score === b[0].score; });
  }
  function tieStat(x) { return teamMode() ? x.members.reduce(function (s, p) { return s + p.fooled; }, 0) : x.fooled; }
  function tieTruth(x) { return teamMode() ? x.members.reduce(function (s, p) { return s + p.truths; }, 0) : x.truths; }
  function ranked() {
    return S.players.slice().sort(function (a, b) { return b.score - a.score || b.fooled - a.fooled; });
  }
  function teamBoard() {
    var t = []; for (var i = 0; i < S.settings.teamsN; i++) t.push({ i: i, name: TEAMS[i].name, icon: TEAMS[i].icon, color: TEAMS[i].color, score: 0, members: [] });
    S.players.forEach(function (p) { if (t[p.team]) { t[p.team].score += p.score; t[p.team].members.push(p); } });
    /* متوسط دقيق للحسم: التقريب لعُشر كان يصنع تعادلاً كاذباً
       (3.25 مقابل 3.3 يظهران 3.3/3.3) — العرض وحده يُقرَّب. */
    t.forEach(function (x) { x.base = (S.teamBase && S.teamBase[x.i]) || x.members.length || 1;
      x.score = x.members.length ? x.score / x.base : 0; });
    return t.sort(function (a, b) { return b.score - a.score; });
  }

  /* ---------------- what each phone sees ---------------- */
  function viewFor(p) {
    var q = curQ();
    /* أثناء الكشف النقاط محسوبة داخلياً لكن لا تُبث: مجموع/ترتيب ما قبل
       الجولة فقط، وإلا عرف مصوّت الحقيقة (أو كاتب الكذبة) نتيجته قبل
       خطوة كشفها من ترويسة جواله. */
    var preScore = function (x) { var r = S.phase === "reveal" && S.roundPts && S.roundPts[x.id]; return x.score - (r ? r.truth + r.fool : 0); };
    var preFooled = function (x) { if (S.phase !== "reveal" || !S.snapshot) return x.fooled; var s = S.snapshot.filter(function (r) { return r[0] === x.id; })[0]; return s ? s[2] : x.fooled; };
    var rb = S.players.slice().sort(function (a, b) { return preScore(b) - preScore(a) || preFooled(b) - preFooled(a); });
    var rank = resPlaces(rb, preScore, null, function (x) { return x.id; })[rb.indexOf(p)] || 1;
    var v = { t: "state", phase: S.phase, code: S.code, paused: !!S.paused, round: S.round, rounds: S.rounds, mult: mult(),
      me: { name: p.name, av: p.av, color: p.color, score: preScore(p), rank: rank, team: teamMode() ? TEAMS[p.team] : null },
      players: S.players.length, left: timeLeft(), total: S.timer ? S.timer.total : 0 };
    if (["intro", "write", "read", "vote", "reveal"].indexOf(S.phase) >= 0 && q) { v.q = q.text; v.cat = catName(q.cat); }
    if (S.phase === "catpick" && S.catPick) {
      var picker = player(S.catPick.pickerId);
      v.catPick = { mine: p.id === S.catPick.pickerId, pickerName: picker ? picker.name : "",
        options: S.catPick.options.map(function (id) { var c = CATS.filter(function (x) { return x.id === id; })[0]; return { id: id, name: c ? c.name : id, icon: c ? c.icon : "" }; }) };
    }
    if (S.phase === "write") {
      var key = teamMode() ? "t" + p.team : p.id, L = S.lies[key];
      v.wrote = !!L; v.lie = L ? L.text : ""; v.err = S.lieErr[p.id] || ""; v.fmt = fmtText(q);
      if (teamMode()) {
        var lp2 = player(S.lead[p.team]);
        v.stage = S.stage || "sug"; v.lead = { mine: isLead(p), name: lp2 ? lp2.name : "" };
        // اقتراحات فريق اللاعب فقط — ما توصل للفرق الثانية أبداً
        v.sug = sugList(p.team).map(function (x) { var a = player(x.by); return { n: a ? a.name : "", text: x.text, mine: x.by === p.id }; });
        v.matesN = onlineIn(p.team).length;
        if (L && L.approvedBy && L.approvedBy !== p.id) { var ap = player(L.approvedBy); v.mateLie = ap ? ap.name : "القائد"; }
        else if (L && L.by !== p.id) { var by = player(L.by); v.mateLie = (by ? by.name : "زميلك"); }
      }
    }
    if (S.phase === "vote" || S.phase === "read") {
      v.options = S.options.map(function (o, i) { return { id: o.id, text: o.text, n: i + 1, ok: canVote(p, o) }; }).filter(function (o) { return o.ok; });
      v.voted = S.votes[p.id] || "";
    }
    if (S.phase === "scores" || S.phase === "final") {
      var r = S.roundPts && S.roundPts[p.id]; v.got = r ? r.truth + r.fool : 0; v.gotTruth = r ? r.truth : 0; v.gotFool = r ? r.fool : 0;
    }
    return v;
  }
  // the same picture the TV shows, as plain data, so every phone can show it too (nothing hidden is included)
  function screenData() {
    var who = function (p, done) { return { av: p.av, name: p.name, color: p.color, done: !!done }; };
    if (S.phase === "lobby") return { who: S.players.map(function (p) { return who(p, p.online); }) };
    if (S.phase === "catpick" && S.catPick) { var pk = player(S.catPick.pickerId); return { picker: pk ? who(pk, true) : null, cats: S.catPick.options.map(function (id) { return catName(id); }) }; }
    if (S.phase === "write") {
      if (teamMode()) return { stage: S.stage || "sug", teams: teamBoard().map(function (t) { var lp3 = player(S.lead[t.i]); return { icon: t.icon, name: t.name, color: t.color, done: !!S.lies["t" + t.i], lead: lp3 ? lp3.name : "", sug: sugList(t.i).length, of: onlineIn(t.i).length }; }) };
      return { who: S.players.map(function (p) { return who(p, S.lies[p.id]); }) };
    }
    if (S.phase === "read" || S.phase === "vote") return { opts: S.options.map(function (o, i) { return { n: i + 1, text: o.text }; }), who: S.players.map(function (p) { return who(p, S.votes[p.id]); }) };
    if (S.phase === "reveal") return revealModel();
    if (S.phase === "scores" || S.phase === "final") {
      var rows;
      if (teamMode()) { var tb2 = teamBoard(), tp = resPlaces(tb2, function (t) { return t.score; }, S.phase === "final" && S.tie ? S.tie.winKey : null, function (t) { return "t" + t.i; });
        rows = tb2.map(function (t, i) { var got = t.members.reduce(function (s2, p) { var r = S.roundPts && S.roundPts[p.id]; return s2 + (r ? r.truth + r.fool : 0); }, 0) / t.base; return { rank: tp[i], medal: resMedal(tp[i], t.score), icon: t.icon, name: t.name, color: t.color, score: Math.round(t.score * 10) / 10, plus: S.phase === "scores" ? Math.round(got * 10) / 10 : 0 }; }); }
      else { var rb2 = ranked(), rp = resPlaces(rb2, function (x) { return x.score; }, S.phase === "final" && S.tie ? S.tie.winKey : null, function (x) { return x.id; });
        rows = rb2.map(function (p, i) { var r = S.roundPts && S.roundPts[p.id]; return { rank: rp[i], medal: resMedal(rp[i], p.score), av: p.av, name: p.name, color: p.color, score: p.score, plus: S.phase === "scores" && r ? r.truth + r.fool : 0 }; }); }
      var d = { rows: rows.slice(0, 12), total: rows.length, last: isLast() };
      var best = S.bestLiar && player(S.bestLiar.id);
      if (S.phase === "scores" && best) d.best = { av: best.av, name: best.name, fooled: S.bestLiar.fooled };
      if (S.phase === "final") {
        var liar = awardTop("fooled"), sharp = awardTop("truths");
        d.awards = [];
        if (liar) d.awards.push({ icon: "😈", label: "ملك الخداع", av: liar.av, name: liar.who, val: "عدد المخدوعين: " + liar.v });
        if (sharp) d.awards.push({ icon: "🧠", label: "أكثر إجابات صحيحة", av: sharp.av, name: sharp.who, val: sharp.v + " مرات" });
      }
      return d;
    }
    return null;
  }
  function fmtText(q) { return window.WSH_FMT_TEXT(window.WSH_FMT(q.answer)); }
  function sendTo(p) { if (net && p) { var v = viewFor(p); v.screen = inBroadcast ? screenCache : screenData(); net.send(p.id, v); } }

  var screenCache = null, inBroadcast = false;
  function broadcast() { screenCache = screenData(); inBroadcast = true; try { S.players.forEach(sendTo); } finally { inBroadcast = false; } }
  setInterval(function () { if (["write", "vote", "read", "intro", "catpick"].indexOf(S.phase) >= 0) broadcast(); }, 5000);

  /* ---------------- TV rendering ---------------- */
  function catName(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i].icon + " " + CATS[i].name; return ""; }
  function joinUrl() {
    var base = window.WshNet.validJoinBase(S.settings.joinBase) || (location.origin + location.pathname);
    var local = params.get("local");
    return window.WshNet.invite(base + "?room=" + S.code + (local ? "&local=1" : ""), S.roomKey);
  }
  function qrSvg(text) { return AU.qrSvg(text, 6, 24); }
  function avatar(p, extra) {
    return '<span class="av' + (p.online ? "" : " off") + (extra || "") + '" style="--c:' + p.color + '"><i>' + AV(p.av) + "</i><b>" + esc(p.name) + "</b></span>";
  }
  function ring() { var left = timeLeft(), t = S.timer ? S.timer.total : 1; return '<div class="ring" id="ring" style="--p:' + (left / t).toFixed(4) + '"><b>' + Math.ceil(left / 1000) + "</b></div>"; }

  function topbar() {
    var q = curQ();
    return '<header class="bar"><div class="bar-r"><span class="logo-s">وش الصح؟</span>' +
      (S.phase !== "lobby" && !held ? '<span class="pill">الجولة <b>' + S.round + "</b> من " + S.rounds + "</span>" : "") +
      (q && S.phase !== "lobby" && S.phase !== "final" && !held ? '<span class="pill">' + esc(catName(q.cat)) + "</span>" : "") +
      (mult() === 2 && S.phase !== "lobby" && S.phase !== "final" && !held ? '<span class="pill hot">' + (S.tbRounds ? "⚔️ جولة الحسم · النقاط ×2" : "الجولة الأخيرة · النقاط ×2 🔥") + "</span>" : "") +
      '</div><div class="bar-l"><span class="pill code" title="رمز الغرفة">🔑 ' + S.code + "</span>" +
      '<button class="btn sm" data-a="sound" aria-label="الصوت" aria-pressed="' + (S.settings.sound ? "true" : "false") + '" title="الصوت">' + (S.settings.sound ? "🔊" : "🔇") + '</button><button class="btn sm" data-a="fs" aria-label="ملء الشاشة" title="ملء الشاشة">⛶</button></div></header>';
  }
  /* أزرار المقدّم تحت مثل باقي الألعاب، والشريط اللي فوق للمعلومات بس */
  function hostbar() {
    if (S.phase === "lobby" || S.phase === "final") return "";
    return '<footer class="hostbar">' + (netOpen ? "" : '<button class="btn sm go" data-a="openroom">📱 افتحوا غرفة الجوالات</button>') + '<button class="btn sm" data-a="pause">' + (S.paused ? "▶ استئناف" : "⏸ إيقاف") + '</button><button class="btn sm" data-a="skip">⏭ التالي</button><button class="btn sm" data-a="redo">🔁 إعادة الجولة</button><button class="btn sm" data-a="end">✕ إنهاء</button></footer>';
  }
  function statusText() {
    var t = { online: "🟢 الغرفة جاهزة", connecting: "🟡 جاري تجهيز الغرفة… (تأكد أن التلفزيون متصل بالإنترنت)", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال…", offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، جاري المحاولة", taken: "🟡 الرمز مستخدم، جاري المحاولة…", local: "🟢 وضع النوافذ المحلية", unsupported: "🔴 المتصفح لا يدعم الاتصال", error: "🔴 تعذّر تجهيز الغرفة", closed: "⚪ الغرفة مغلقة — افتحوها متى ما بغيتوا الجوالات تدخل" }[netStatus] || "";
    if (t && netOpen) t += S.roomKey ? " · 🔒 مشفّرة طرف-لطرف (الدخول بمسح QR؛ الوسيط يشوف توقيت/حجم الرسائل ومعرّفات عشوائية وIP)" : " · ⛔ بلا مفتاح تشفير ما نفتح قناة مكشوفة";
    if (rejectNote) t += " " + rejectNote;
    return t;
  }
  function renderStatus() { var el = $("#net"); if (el) el.textContent = statusText(); }

  /* (1.72) «رجوع» من نص اللعبة: توقف وتطلع الصفحة الأولى وفيها «كمّل اللعبة» */
  var held = false, sureNew = 0;
  function toHome() {
    modal = null;
    if (S.phase === "final") { S.phase = "lobby"; S.timer = null; save(); render(); broadcast(); return; }
    if (S.phase === "lobby") { render(); return; }
    held = true; if (S.timer && !S.paused) { togglePause(); return; } S.paused = true; save(); render(); broadcast();
  }
  function goOn() { if (!held) return; held = false; if (S.timer) { togglePause(); return; } S.paused = false; save(); render(); broadcast(); }

  function vLobby() {
    var st = S.settings, n = S.players.length, url = joinUrl();
    var playersHtml = n ? S.players.map(function (p) {
      return '<div class="pcard" style="--c:' + p.color + '"><span class="pav">' + AV(p.av) + '</span><b>' + esc(p.name) + "</b>" +
        (teamMode() && !held ? '<button class="tchip" data-a="team" data-id="' + esc(p.id) + '" style="--t:' + TEAMS[p.team].color + '" title="تغيير الفريق">' + TEAMS[p.team].icon + " " + TEAMS[p.team].name + "</button>" : "") +
        (p.online ? "" : '<small class="offl">غير متصل</small>') + '<button class="kick" data-a="kick" data-id="' + esc(p.id) + '" aria-label="إزالة ' + esc(p.name) + '">✕</button></div>';
    }).join("") : '<p class="empty">امسحوا الرمز بالجوال وادخلوا بأسمائكم 📱</p>';
    var cats = st.cats.length === CATS.length ? "كل الفئات + عائلية" :
      (st.cats.indexOf("family") < 0 && st.cats.length === CATS.length - 1) ? "كل الفئات (بدون عائلية)" :
      st.cats.length + " فئات" + (st.cats.indexOf("family") >= 0 ? " (فيها عائلية)" : "");
    var tip = n > 10 && st.mode !== "teams" && !held ? '<p class="tip">عددكم كبير 👏 جرّبوا <button class="link" data-a="mode" data-v="teams">نظام الفرق</button> حتى تبقى الإجابات واضحة.</p>' : "";
    return '<section class="lobby wsh-2r" data-mjhome="wsh">' +
      '<div class="join">' +
        '<h1 class="title">وش <em>الصح؟</em></h1>' +
        '<p class="sub">اكتبوا كذبة مقنعة… واكتشفوا الحقيقة بين إجابات العائلة!</p>' +
        (netOpen ? '<div class="qr">' + qrSvg(url) + "</div>" +
        '<div class="codebig">' + S.code.split("").map(function (c) { return "<i>" + c + "</i>"; }).join("") + '</div><p class="howjoin">📱 الدخول بمسح QR (فيه مفتاح التشفير) — الرقم للتعريف فقط، ما يدخّل وحده</p>' +
        '' + (held ? "" : '<button class="btn sm wsh-newroom" data-a="newcode">🔑 غرفة جديدة</button>')
        : '<p class="howjoin">الغرفة ما انفتحت بعد — ما نتصل بأي خادم قبل ما تطلبون.</p><button class="btn go big" data-a="openroom" data-nav-first>📱 افتحوا غرفة الجوالات</button>') +
        '<p class="net" id="net">' + statusText() + "</p>" +
      "</div>" +
      '<div class="side">' +
        '<div class="plist"><h2>اللاعبون <span>' + n + "</span></h2><div class=\"pgrid\">" + playersHtml + "</div>" + tip + "</div>" +
        '<div class="lfoot"><span class="summary">' + esc(MODES[st.mode].name) + (st.catPick ? " · 🎯 اختيار الفئة بالتناوب" : "") + " · " + st.rounds + " جولات · " + (st.level ? LEVELS[st.level - 1].name : "صعوبة منوّعة") + " · " + cats + " · كتابة " + st.writeSec + "ث · تصويت " + st.voteSec + "ث" + (st.mode === "teams" ? " · " + st.teamsN + " فرق" : "") + "</span>" +
        '<div class="row mj-lrow"><button class="btn mj-sec" data-a="settings"' + (!held && n < 2 ? " data-nav-first" : "") + '>⚙️ الإعدادات</button>' + MAJLIS_HOWTO.button("wsh", "sm") + '' + (held ? '<button class="btn mj-sec" data-a="start"' + (n < 2 ? " disabled" : "") + '>لعبة جديدة</button><button class="btn go big mj-cta" data-a="resume" data-nav-first>▶ كمّل اللعبة</button>' : '<button class="btn go big mj-cta" data-a="start"' + (n < 2 ? " disabled" : " data-nav-first") + ">ابدأ اللعب 🎮</button>") + "</div></div>" +
      "</div></section>";
  }
  /* «طريقة اللعب» المصوّرة (نسخة 0.92 — MAJLIS_HOWTO في majlis.js) */
  MAJLIS_HOWTO.add("wsh", {
    name: "وش الصح؟", icon: "🤥", color: "#5b3f8c", btn: "كيف نخدع ونكشف؟", peek: ["🤥", "🗳️", "🏆"], start: '[data-a="start"]',
    slides: function () {
      var h = MAJLIS_HOWTO.h;
      return [
        { t: "ادخلوا بجوالاتكم 📱", p: "كل لاعب يمسح الرمز بجواله ويكتب اسمه ويختار صورته. بدون حساب ولا تطبيق.",
          art: h.r(h.tv(h.e("🔳", "", 0) + "<b>48213</b>") + h.ph(h.e("🙋‍♀️", "sm") + "<b>سارة</b>", "", 0.8) + h.ph(h.e("🧔", "sm") + "<b>فهد</b>", "", 1.2), "nw") },
        { t: "اكتب كذبة مقنعة 🤥", p: "يطلع سؤال على التلفزيون والجوالات، وكل واحد يكتب <b>جواب مزيّف</b> يخدع فيه الباقين.",
          tip: "كتبت الجواب الصحيح بالغلط؟ اللعبة تطلب منك تكتب غيره.",
          art: h.v(h.c("🐙 كم قلب عند الأخطبوط؟", "a pop", 0) + h.r(h.ph("<b>8 قلوب</b><small>✍️ كذبة سارة</small>", "", 1) + h.ph("<b>قلبين</b><small>✍️ كذبة فهد</small>", "", 1.5), "nw")) },
        { t: "صوّت للحقيقة 🗳️", p: "الأجوبة تنعرض <b>مخلوطة بدون أسماء</b>، وكل واحد يصوّت من جواله للي يظنها صح — وما تقدر تختار كذبتك.",
          art: h.r(h.c("قلبين", "", 0) + h.c("3 قلوب", "", 0.3) + h.c("8 قلوب", "", 0.6) + h.c("قلب واحد", "", 0.9)) },
        { t: "ينكشف الكذاب! 😂", p: "ينكشف مين اختار إيش، وصاحب كل كذبة… والحقيقة.",
          art: h.v(h.r(h.c("3 قلوب ✅<small>الحقيقة</small>", "g pop", 0) + h.c("+2", "y pop", 0.6), "nw") + h.r(h.c("8 قلوب<small>كذبة سارة — انخدع فيها اثنين</small>", "w", 1.2) + h.c("+2", "y pop", 1.8), "nw")) },
        { t: "النقاط 🏆", p: "اختيار الحقيقة يكسبك، وانخداع غيرك بكذبتك يكسبك أكثر!",
          tip: "لو العدد قليل تضيف اللعبة أجوبة مضللة من عندها (اختيارها ما يعطي نقاط).",
          art: h.pts([["+2", "اخترت الحقيقة"], ["+1", "لكل مخدوع (سقف ٣)"], ["×2", "أخيرة عند ٧+ لاعبين 🔥"]], 0) },
        { t: "الأوضاع 🎮", p: "اختاروا الوضع من شاشة الانتظار قبل البدء.",
          art: h.r(Object.keys(MODES).map(function (k, i) { return h.c(MODES[k].icon + " " + MODES[k].name + "<small>" + MODES[k].hint + "</small>", i === 0 ? "a" : "", i * 0.3); }).join("")) }
      ];
    }
  });

  function vCatPick() {
    var cp = S.catPick || { options: [] }, picker = player(cp.pickerId);
    return '<section class="stage catpick"><p class="rno">الجولة ' + S.round + " من " + S.rounds + "</p>" +
      '<h2 class="catbig">🎯 ' + (picker ? esc(picker.name) : "اللاعب") + " يختار فئة الجولة</h2>" +
      '<p class="lvl">من جواله… أو اضغطوا الفئة هنا</p>' + ring() +
      '<div class="catpick-opts">' + cp.options.map(function (id) { return '<button class="btn big catpick-btn" data-a="catpick" data-v="' + esc(id) + '">' + esc(catName(id)) + "</button>"; }).join("") + "</div></section>";
  }
  function vIntro() {
    var q = curQ();
    return '<section class="stage intro"><p class="rno">الجولة ' + S.round + " من " + S.rounds + "</p><h2 class=\"catbig\">" + esc(catName(q.cat)) + "</h2>" +
      '<p class="lvl">' + LEVELS[q.lvl - 1].name + "</p>" + (mult() === 2 ? '<p class="x2">🔥 الجولة الأخيرة — النقاط مضاعفة!</p>' : "") + "</section>";
  }
  function vWrite() {
    var q = curQ(), need = teamMode() ? teamBoard() : null;
    var who = teamMode()
      ? need.map(function (t) { var done = !!S.lies["t" + t.i], lp4 = player(S.lead[t.i]);
          return '<span class="tdone' + (done ? " ok" : "") + '" style="--c:' + t.color + '">' + t.icon + " " + t.name +
            (done ? " ✓ اعتمدوا" : S.stage === "ok" ? " 👑 الاعتماد عند " + esc(lp4 ? lp4.name : "") : " 💡 اقتراحات " + sugList(t.i).length + "/" + onlineIn(t.i).length) + "</span>"; }).join("")
      : S.players.map(function (p) { return avatar(p, S.lies[p.id] ? " done" : ""); }).join("");
    var kick = teamMode() ? (S.stage === "ok" ? "② مرحلة الاعتماد 👑 قائد كل فريق يعتمد كذبة وحدة من اقتراحات فريقه" : "① مرحلة الاقتراحات 💡 كل واحد يقترح كذبة من جواله — وبعدها القائد يعتمد") : "اكتبوا في جوالاتكم إجابة مزيّفة مقنعة 🤫";
    return '<section class="stage write"><div class="qwrap"><p class="kicker">' + kick + '</p><h2 class="question">' + esc(q.text) + '</h2><p class="fmt">✍️ اكتبوا: <b>' + esc(fmtText(q)) + "</b></p></div>" + ring() +
      '<div class="who">' + who + "</div></section>";
  }
  function optCard(o, i, cls, extra) {
    return '<div class="opt ' + (cls || "") + '" style="--i:' + i + '"><span class="num">' + (i + 1) + "</span><span class=\"tx\">" + esc(o.text) + "</span>" + (extra || "") + "</div>";
  }
  function vVote() {
    var q = curQ(), reading = S.phase === "read";
    var cols = S.options.length > 8 ? 3 : 2;
    var who = S.players.map(function (p) { return avatar(p, S.votes[p.id] ? " done" : ""); }).join("");
    return '<section class="stage vote"><div class="qhead"><h2 class="question sm">' + esc(q.text) + "</h2>" + (reading ? '<div class="readme">اقرؤوا الإجابات… 👀</div>' : ring()) + "</div>" +
      '<div class="opts c' + cols + '" style="--rows:' + Math.ceil(S.options.length / cols) + '">' + S.options.map(function (o, i) { return optCard(o, i, "in"); }).join("") + "</div>" +
      '<div class="who">' + (reading ? '<p class="kicker">بعد لحظات يبدأ التصويت من الجوال</p>' : who) + "</div></section>";
  }
  // what is visible at the current reveal step: drawn by the TV and sent to the phones as data
  function revealModel() {
    var q = curQ(), st = S.reveal.steps[S.reveal.step], done = {}, m = mult();
    S.reveal.steps.slice(0, S.reveal.step).forEach(function (s2) { if (s2.id) done[s2.id] = s2.kind; });
    if (st.kind === "rest") S.options.forEach(function (o) { if (o.kind !== "truth" && !votersOf(o).length) done[o.id] = "author"; });
    var who = function (list) { return list.map(function (p) { return { av: p.av, name: p.name, color: p.color }; }); };
    var opts = S.options.map(function (o, i) {
      var voters = votersOf(o), cur = st.id === o.id;
      var shownAuthor = done[o.id] === "author" || (cur && (st.kind === "author" || st.kind === "picked")) || (done[o.id] === "picked" && !cur);
      var x = { n: i + 1, text: o.text, spot: cur, voters: (cur || done[o.id] || st.kind === "rest") ? who(voters) : [], stamp: null };
      if (o.kind === "truth" && (cur || done[o.id])) x.stamp = { k: "ok" };
      else if (o.kind !== "truth" && (shownAuthor || st.kind === "rest" && done[o.id])) x.stamp = o.kind === "house" ? { k: "house" } : { k: "lie", by: who(o.authors.map(player).filter(Boolean)) };
      return x;
    });
    var cap = "", names = function (list) { return list.map(function (p) { return p.name; }).join(" و"); };
    if (st.kind === "intro") cap = "لحظة الحقيقة… 🥁";
    else if (st.kind === "picked") { var o1 = optById(st.id), n1 = votersOf(o1).length;
      cap = "اختيار " + names(votersOf(o1)) + ": «" + o1.text + "» — " + (o1.kind === "house" ? "انخدعتوا بإجابة اللعبة! 🤖 بدون نقاط" : "😈 كذبة " + names(o1.authors.map(player).filter(Boolean)) + " · المخدوعين " + n1 + (o1.authors.length > 1 ? " (+" + (Math.min(3, n1 / o1.authors.length) * m) + " لكل كاتب)" : " (+" + Math.min(3, n1) * m + ")")); }
    else if (st.kind === "author") { var o2 = optById(st.id), n2 = votersOf(o2).length; cap = o2.kind === "house" ? "انخدعتوا بإجابة اللعبة! 🤖 بدون نقاط" : "😈 كذبة " + names(o2.authors.map(player).filter(Boolean)) + " · المخدوعين " + n2 + (o2.authors.length > 1 ? " (+" + (Math.min(3, n2 / o2.authors.length) * m) + " لكل كاتب)" : " (+" + Math.min(3, n2) * m + ")"); }
    else if (st.kind === "truth") { var w = votersOf(optById(st.id)); cap = w.length ? "عرفها: " + names(w) + " 👏 (+" + 2 * m + ")" : "ولا أحد عرف الحقيقة! 😱"; }
    else if (st.kind === "rest") cap = "وهذي إجابات ما صدّقها أحد 😅";
    var showNote = st.kind === "truth" || S.reveal.step === S.reveal.steps.length - 1;
    return { opts: opts, cap: cap, note: showNote ? q.note : "", truth: st.kind === "truth" };
  }
  function stampHtml(x) {
    if (!x.stamp) return "";
    if (x.stamp.k === "ok") return '<span class="stamp ok">الحقيقة ✓</span>';
    if (x.stamp.k === "house") return '<span class="stamp no">إجابة اللعبة 🤖</span>';
    return '<span class="stamp no">كذبة ' + x.stamp.by.map(function (p) { return AV(p.av) + " " + esc(p.name); }).join(" و") + "</span>";
  }
  function vReveal() {
    var q = curQ(), M = revealModel(), cols = S.options.length > 8 ? 3 : 2;
    var html = M.opts.map(function (x, i) {
      var cls = (x.spot ? " spot" : "") + (x.stamp ? (x.stamp.k === "ok" ? " truth" : " lie") : "");
      var extra = (x.voters.length ? '<span class="voters">' + x.voters.map(function (v) { return '<i style="--c:' + v.color + '" title="' + esc(v.name) + '">' + AV(v.av) + "</i>"; }).join("") + "</span>" : "") + stampHtml(x);
      return optCard(x, i, cls, extra);
    }).join("");
    return '<section class="stage reveal"><div class="qhead"><h2 class="question sm">' + esc(q.text) + "</h2></div>" +
      '<div class="opts c' + cols + '" style="--rows:' + Math.ceil(S.options.length / cols) + '">' + html + '</div><div class="cap">' + esc(M.cap) + "</div>" +
      (M.note ? '<p class="note">💡 ' + esc(M.note) + "</p>" : "") + "</section>";
  }
  function vScores() {
    var rows, best = S.bestLiar && player(S.bestLiar.id);
    if (teamMode()) {
      var tb = teamBoard(), top = Math.max(1, tb[0].score), tpl = resPlaces(tb, function (t) { return t.score; }, null, function (t) { return "t" + t.i; });
      rows = tb.map(function (t, i) {
        var got = Math.round(t.members.reduce(function (s, p) { var r = S.roundPts[p.id]; return s + (r ? r.truth + r.fool : 0); }, 0) / t.base * 10) / 10;
        return '<div class="srow" style="--c:' + t.color + ";--w:" + (t.score / top * 100).toFixed(1) + '%;--d:' + i * 0.12 + 's"><span class="rk">' + (resMedal(tpl[i], t.score) || tpl[i]) + '</span><span class="nm">' + t.icon + " " + t.name + '</span><span class="track"><span class="fill"></span></span><span class="sc">' + (Math.round(t.score * 10) / 10) + "</span>" + (got ? '<span class="plus">+' + got + "</span>" : "") + "</div>";
      }).join("");
    } else {
      var b = ranked(), top2 = Math.max(1, b[0] ? b[0].score : 1), shown = b.slice(0, 10), bpl = resPlaces(b, function (x) { return x.score; }, null, function (x) { return x.id; });
      rows = shown.map(function (p, i) {
        var r = S.roundPts[p.id], got = r ? r.truth + r.fool : 0;
        return '<div class="srow" style="--c:' + p.color + ";--w:" + (p.score / top2 * 100).toFixed(1) + "%;--d:" + i * 0.08 + 's"><span class="rk">' + (resMedal(bpl[i], p.score) || bpl[i]) + '</span><span class="nm">' + AV(p.av) + " " + esc(p.name) + '</span><span class="track"><span class="fill"></span></span><span class="sc">' + p.score + "</span>" + (got ? '<span class="plus">+' + got + "</span>" : "") + "</div>";
      }).join("") + (b.length > 10 ? '<p class="more">و' + (b.length - 10) + " لاعبين آخرين</p>" : "");
    }
    return '<section class="stage scores"><h2 class="stitle">الترتيب بعد الجولة ' + S.round + "</h2>" +
      (best ? '<div class="award"><span>😈</span><div><small>أكبر مخادع في الجولة</small><b>' + AV(best.av) + " " + esc((S.bestLiar.names || [best.name]).join(" و ")) + "</b><em>عدد المخدوعين: " + S.bestLiar.fooled + "</em></div></div>" : '<div class="award dim"><span>😇</span><div><small>ولا كذبة نجحت هالجولة</small><b>العائلة صاحية!</b></div></div>') +
      '<div class="board">' + rows + "</div>" + '<p class="kicker">' + (isLast() ? "النتيجة النهائية بعد لحظات…" : "الجولة التالية بعد لحظات…") + "</p></section>";
  }
  function vFinal() {
    var L = leaders(), counted = countedRounds() > 0;
    var kind = resKind(L[0] ? L[0].score : 0, L.length, counted); // none: صفر الكل/لا جولة — لا بطل ولا منصة
    var tied = kind === "tie", tie = S.tie;
    var key = function (x) { return teamMode() ? "t" + x.i : x.id; }, win = tied && tie && tie.winKey;
    var liar = awardTop("fooled"), sharp = awardTop("truths");
    var podium = [], champName = "";
    if (kind !== "none") {
      if (teamMode()) {
        var tb = teamBoard(); if (win) tb.sort(function (x, y) { return (key(y) === win) - (key(x) === win) || y.score - x.score; });
        var tpl2 = resPlaces(tb, function (t) { return t.score; }, win || null, key); champName = tb[0].name;
        podium = tb.slice(0, 3).map(function (t, i) { var k = tpl2[i]; return '<div class="pod p' + Math.min(3, k) + '" style="--c:' + t.color + '"><span class="pav">' + t.icon + "</span><b>" + t.name + "</b><em>" + (Math.round(t.score * 10) / 10) + '</em><span class="step">' + k + "</span></div>"; });
      } else { var pb = ranked(); if (win) pb.sort(function (x, y) { return (key(y) === win) - (key(x) === win) || y.score - x.score || y.fooled - x.fooled; });
        var ppl = resPlaces(pb, function (x) { return x.score; }, win || null, key); champName = pb[0] ? pb[0].name : "";
        podium = pb.slice(0, 3).map(function (p, i) { var k = ppl[i]; return '<div class="pod p' + Math.min(3, k) + '" style="--c:' + p.color + '"><span class="pav">' + AV(p.av) + "</span><b>" + esc(p.name) + "</b><em>" + p.score + '</em><span class="step">' + k + "</span></div>"; }); }
    }
    var nm = function (x) { return teamMode() ? x.icon + " " + x.name : x.name; };
    var tieHtml = !tied ? "" : !tie ? MAJLIS_TIE.panel({ names: L.map(nm), attr: "data-a", round: (S.tbRounds || 0) < 2, roundLabel: "جولة حسم", stat: "أكثر واحد خدع غيره", cls: { go: "btn go big", ghost: "btn" } }) : MAJLIS_TIE.note(tie.note);
    var order = podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium.length === 2 ? [podium[1], podium[0]] : podium;
    var title = kind === "none" ? (counted ? "🏁 لا فائز — صفر للكل" : "🏁 لا فائز — ما انحسبت جولة")
      : tied && !win ? (tie ? "🤝 فوز مشترك: " + L.map(function (x) { return x.name; }).join(" و ") : "⚔️ تعادل!")
      : "🏆 " + (teamMode() ? "الفريق الفائز: " : "البطل: ") + esc(champName);
    var pending = tied && !tie;
    return '<section class="stage final"><h2 class="stitle">' + title + "</h2>" + (pending ? "" : tieHtml) +
      '<div class="podium">' + order.join("") + "</div>" + (pending ? tieHtml : "") +
      '<div class="awards"' + (pending ? " hidden" : "") + ">" + (liar ? '<div class="award"><span>😈</span><div><small>ملك الخداع</small><b>' + AV(liar.av) + " " + esc(liar.who) + "</b><em>عدد المخدوعين: " + liar.v + "</em></div></div>" : "") +
      (sharp ? '<div class="award"><span>🧠</span><div><small>صاحب أكثر إجابات صحيحة</small><b>' + AV(sharp.av) + " " + esc(sharp.who) + "</b><em>" + sharp.v + " مرات</em></div></div>" : "") + "</div>" +
      '<div class="row"><button class="btn go big" data-a="again">🔁 لعبة جديدة بنفس اللاعبين</button><button class="btn" data-a="lobby">⚙️ الإعدادات واللاعبين</button></div></section>';
  }

  var modal = null, resetArm = 0;
  function vModal() {
    if (!modal) return "";
    var st = S.settings, inner = "";
    if (modal === "settings") {
      var chip = function (attr, val, on, label) { return '<button class="chip" data-a="' + attr + '" data-v="' + val + '" aria-pressed="' + on + '">' + label + "</button>"; };
      // تبويبات فوق (نسخة 0.89 — MAJLIS_TABS): النافذة تركب بالشاشة بدون نزول
      var TB = MAJLIS_TABS, f = function (label, body, cls) { return '<div class="field' + (cls ? " " + cls : "") + '"><span class="label">' + label + "</span>" + body + "</div>"; };
      inner = '<h2>⚙️ إعدادات اللعبة</h2>' + TB.bar("wsh", [["cats", "<i>🗂</i> الفئات"], ["time", "<i>⏱</i> الجولات<span class=\"mj-long\"> والوقت</span>"], ["room", "<i>🔗</i> الفرق<span class=\"mj-long\"> والغرفة</span>"]]) + '<div class="wsh-panes">' +
        '<div ' + TB.pane("wsh", "cats", "sgrid") + '>' +
        f("الفئات", '<div class="chips">' + CATS.map(function (c) { return chip("cat", c.id, st.cats.indexOf(c.id) >= 0, c.icon + " " + c.name + (c.id === "family" ? " (اختيار صريح)" : "")); }).join("") +
          '<button class="chip ghost" data-a="cats-all">الكل (بدون عائلية)</button><button class="chip ghost" data-a="cats-none">لا شيء</button></div>', "wide") +
        f("الصعوبة", '<div class="chips">' + chip("level", 0, !st.level, "منوّعة") + LEVELS.map(function (l) { return chip("level", l.id, st.level === l.id, l.name); }).join("") + "</div>", "wide") +
        f("اختيار فئة الجولة", '<div class="chips">' + chip("catpick-mode", "1", !!st.catPick, "🎯 لاعب بالتناوب من جواله") + chip("catpick-mode", "0", !st.catPick, "🎲 عشوائي") + "</div>", "wide") + "</div>" +
        '<div ' + TB.pane("wsh", "time", "sgrid") + '>' +
        f("السرعة", '<div class="chips">' + PACES.map(function (x) { return chip("pace", x.id, paceOf(st) === x.id, x.name); }).join("") + "</div>", "wide") +
        f("عدد الجولات", '<div class="chips">' + [3, 5, 8, 10, 12, 15].map(function (n) { return chip("rounds", n, st.rounds === n, n); }).join("") + "</div>") +
        f("وقت الكتابة", '<div class="chips">' + [30, 45, 60, 90, 120].map(function (n) { return chip("writeSec", n, st.writeSec === n, n + "ث"); }).join("") + "</div>") +
        f("وقت التصويت", '<div class="chips">' + [15, 20, 30, 45, 60].map(function (n) { return chip("voteSec", n, st.voteSec === n, n + "ث"); }).join("") + "</div>") + "</div>" +
        '<div ' + TB.pane("wsh", "room", "sgrid") + '>' +
        (held ? '<p class="hint wide">نظام اللعب والغرفة يتغيرون إذا بديتوا لعبة جديدة.</p>' : f("نظام اللعب", '<div class="chips">' + Object.keys(MODES).map(function (k) { return chip("mode", k, st.mode === k, MODES[k].icon + " " + MODES[k].name); }).join("") + "</div>") +
        f("عدد الفرق (في نظام الفرق)", '<div class="chips">' + [2, 3, 4].map(function (n) { return chip("teamsN", n, st.teamsN === n, n + " فرق"); }).join("") + "</div>") +
        f("غرفة جديدة", '<div class="chips"><button class="chip ghost" data-a="newcode">🔑 رمز جديد</button></div>')) +
        f('رابط الدخول للجوالات <small>(اتركه فارغاً للتلقائي)</small>', '<input id="join-base" dir="ltr" placeholder="' + esc(location.origin + location.pathname) + '" value="' + esc(st.joinBase) + '">', "wide") + "</div>" +
        "</div>" + (errMsg ? '<p class="error">' + esc(errMsg) + "</p>" : "") + '<div class="row"><button class="btn go" data-a="close">تم ✓</button></div>';
    } else if (modal === "end") {
      inner = '<h2>إنهاء اللعبة؟</h2><p>تنعرض النتيجة النهائية الآن.</p><div class="row"><button class="btn go" data-a="end-yes">إنهاء وعرض النتائج</button><button class="btn" data-a="close">إلغاء</button></div>';
    } else if (modal === "redo") {
      inner = '<h2>إعادة الجولة؟</h2><p>تُلغى نقاط هذه الجولة ويظهر سؤال جديد.</p><div class="row"><button class="btn go" data-a="redo-yes">إعادة</button><button class="btn" data-a="close">إلغاء</button></div>';
    }
    return '<div class="modal-back" data-a="close-back"><div class="modal' + (modal === "settings" ? " tabbed" : "") + '" role="dialog" aria-modal="true">' + inner + "</div></div>";
  }
  var errMsg = "";

  function passSync() {
    try {
      var played = BANK.filter(function (q) { return S.used.indexOf(q.id) >= 0; }).length;
      window.MAJLIS_PASS && MAJLIS_PASS.sets("wsh", BANK.length, BANK.length - played, { ids: BANK.map(function (q) { return q.id; }), used: S.used, reset: function () { S.used = []; save(); } });
    } catch (e) {}
  }
  function render() {
    passSync();
    var v = { lobby: vLobby, catpick: vCatPick, intro: vIntro, write: vWrite, read: vVote, vote: vVote, reveal: vReveal, scores: vScores, final: vFinal }[S.phase] || vLobby;
    if (S.phase === "lobby" || !S.paused) held = false; if (held) v = vLobby;
    var html;
    try { html = topbar() + '<main class="screen">' + v() + "</main>" + (held ? "" : hostbar()) + vModal() + (S.paused && !held ? '<div class="paused">⏸ متوقف مؤقتاً<button class="btn go big" data-a="pause">▶ استئناف</button></div>' : ""); }
    catch (e) { console.error(e); S.phase = "lobby"; html = topbar() + '<main class="screen">' + vLobby() + "</main>"; }
    var focusId = document.activeElement && document.activeElement.id;
    (window.MAJLIS_PAINT || function (r, h) { r.innerHTML = h; })($("#app"), html, (S.phase === "lobby" || held) && modal === "settings" ? "settings" : ""); // الإعدادات: تحديث جزئي (أخف على التلفزيون والتحديد يبقى)
    if (focusId) { var f = document.getElementById(focusId); if (f) f.focus(); }
  }

  /* ---------------- TV controls ---------------- */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.dataset.a, v = b.dataset.v, st = S.settings;
    if (a === "close-back" && e.target !== b) return;
    switch (a) {
      case "start":
        if (held && S.players.length >= 2 && Date.now() - sureNew > 4000) { sureNew = Date.now(); toast("اضغطوا مرة ثانية: اللعبة الموقّفة تنتهي وتبدأ جديدة"); break; }
        sureNew = 0; startGame(); break;
      case "tohome": toHome(); break;
      case "resume": goOn(); break;
      case "reset-used":
        if (Date.now() - resetArm < 4000) { S.used = []; resetArm = 0; save(); toast("تم التصفير — كل الأسئلة صارت جديدة"); }
        else { resetArm = Date.now(); setTimeout(function () { if (S.phase === "lobby") render(); }, 4100); }
        render(); break;
      case "pace": var pc = PACES.filter(function (x) { return x.id === v; })[0]; if (pc) { st.rounds = pc.rounds; st.writeSec = pc.writeSec; st.voteSec = pc.voteSec; save(); render(); } break;
      case "mode": st.mode = v === "teams" ? "teams" : "solo"; if (v === "teams") S.players.forEach(function (p, i) { p.team = i % st.teamsN; }); save(); render(); broadcast(); break;
      case "settings": modal = "settings"; errMsg = ""; render(); break;
      case "howto": MAJLIS_HOWTO.open("wsh"); break;
      case "close": case "close-back":
        if (modal === "settings" && !st.cats.length) { errMsg = "اختر فئة واحدة على الأقل"; render(); return; }
        modal = null; render(); break;
      case "cat": var i = st.cats.indexOf(v); if (i >= 0) st.cats.splice(i, 1); else st.cats.push(v);
        if (v === "family") st.familyExplicit = i < 0; // دخول family صريح فقط، ويثبت بعد إعادة الفتح
        save(); render(); break;
      case "catpick-mode": st.catPick = v === "1"; save(); render(); break;
      case "catpick": chooseCat(v); break;
      case "cats-all": st.cats = defaultCats(); st.familyExplicit = false; save(); render(); break; // «الكل» بلا عائلية
      case "cats-none": st.cats = []; st.familyExplicit = false; save(); render(); break;
      case "level": st.level = +v; save(); render(); break;
      case "rounds": case "writeSec": case "voteSec": st[a] = +v; save(); render(); break;
      case "teamsN": st.teamsN = +v; S.players.forEach(function (p, idx) { p.team = idx % st.teamsN; }); save(); render(); break;
      case "openroom": openRoom(); break;
      case "newcode": S.code = newRoomCode(); S.players = []; ensureRoomKey(true); rejectNote = ""; netOpen = true; save(); startNet(); modal = null; render(); toast("غرفة جديدة — امسحوا الرمز من جديد"); break;
      case "kick": kickPlayer(b.dataset.id); break;

      case "team": var tp = player(b.dataset.id); if (tp) { tp.team = (tp.team + 1) % st.teamsN; save(); render(); sendTo(tp); } break;
      case "pause": togglePause(); break;
      case "skip": advance(); break;
      case "redo": modal = "redo"; render(); break;
      case "redo-yes": modal = null; redoRound(); break;
      case "end": modal = "end"; render(); break;
      case "end-yes": modal = null; go("final"); break;
      case "again": S.used = S.used || []; startGame(); break;
      case "tie-round": if ((S.tbRounds || 0) < 2) { S.tbRounds = (S.tbRounds || 0) + 1; S.rounds++; S.tie = null; nextRound(); toast("⚔️ جولة الحسم!"); } break;
      case "tie-stat": case "tie-share": (function () {
        var L = leaders(), key = function (x) { return teamMode() ? "t" + x.i : x.id; };
        if (resKind(L[0] ? L[0].score : 0, L.length, countedRounds() > 0) !== "tie") { render(); return; } // صفر/لا جولة: لا حسم
        if (a === "tie-share") S.tie = { note: "🤝 تعادل — الفوز مشترك بين " + L.map(function (x) { return x.name; }).join(" و ") };
        else { var d = MAJLIS_TIE.decide(L, function (x) { return x.name; }, [{ label: "أكثر واحد خدع غيره", get: tieStat }, { label: "أكثر إجابات صحيحة", get: tieTruth }]);
          S.tie = { note: d.note, winKey: d.winner ? key(d.winner) : null, winnerName: d.winner && !teamMode() ? d.winner.name : null }; }
        S.tie.recordOnly = true; finishGame(); S.tie.recordOnly = false; if (S.tie.winKey) { sfx.win(); confetti(true); }
        save(); render(); broadcast(); })(); break;
      case "lobby": S.phase = "lobby"; S.timer = null; save(); render(); broadcast(); break;
      case "sound": st.sound = !st.sound; save(); render(); break;
      case "fs": try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () {}); } catch (err) {} break;
    }
  });
  document.addEventListener("change", function (e) { if (e.target.id === "join-base") { S.settings.joinBase = e.target.value.trim(); save(); } });
  document.addEventListener("keydown", function (e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === "Escape" && modal) { modal = null; render(); }
    else if (held) return;
    else if ((e.key === " " || e.key === "ArrowLeft") && e.target.closest && e.target.closest("button, a[href]")) return; // (1.72) واقف على زر: السهم للتنقل (كان ينطّ للي بعده) والمسافة تضغط الزر
    else if (e.key === " " && S.phase !== "lobby" && S.phase !== "final") { e.preventDefault(); togglePause(); }
    else if ((e.key === "n" || e.key === "N" || e.key === "ArrowLeft") && S.phase !== "lobby" && S.phase !== "final") { e.preventDefault(); advance(); }
  });
  function togglePause() {
    if (!S.timer) return;
    if (S.paused) { S.paused = false; S.timer.endsAt = Date.now() + S.timer.left; }
    else { S.timer.left = Math.max(0, S.timer.endsAt - Date.now()); S.paused = true; }
    save(); render(); broadcast();
    /* طُرد/انقطع آخر منتظَر أو اكتملت المرحلة أثناء الإيقاف: checkComplete
       كانت محجوبة بالإيقاف، فالاستئناف يعيد فحص الإكمال بدل انتظار المؤقّت. */
    if (!S.paused) checkComplete();
  }

  var toastT;
  function toast(msg) { AU.toast(msg, { selector: "#toast", ms: 3000 }); }

  /* ---------------- sound (generated, no files) ---------------- */
  var AC = null;
  function ac() { if (!S.settings.sound) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC.state === "running" ? AC : null; } catch (e) { return null; } }
  document.addEventListener("pointerdown", function () { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch (e) {} });
  function tone(f, d, at, type, vol) { if (S.settings.sound) AU.tone(f, d, type, vol || 0.15, at); }
  function slide(f1, f2, d, type, vol) { var _g = window.ALAAB_AUDIO ? ALAAB_AUDIO.gate() : 1; if (!_g) return; vol = (vol || 0.15) * _g; var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(), t = a.currentTime; o.type = type || "sine"; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.05); }
  var sfx = {
    join: function () { tone(660, 0.12, 0, "triangle"); tone(990, 0.15, 0.08, "triangle"); },
    start: function () { [523, 659, 784].forEach(function (f, i) { tone(f, 0.18, i * 0.1, "triangle", 0.18); }); },
    pop: function () { tone(880, 0.08, 0, "square", 0.06); },
    vote: function () { tone(740, 0.1, 0, "triangle", 0.12); tone(1100, 0.12, 0.06, "triangle", 0.1); },
    tick: function () { tone(1200, 0.05, 0, "square", 0.05); },
    whoosh: function () { slide(300, 1200, 0.35, "sawtooth", 0.05); },
    drum: function () { for (var i = 0; i < 10; i++) tone(110 + (i % 2) * 20, 0.08, i * 0.07, "triangle", 0.2); },
    fooled: function () { slide(500, 180, 0.5, "sawtooth", 0.09); tone(140, 0.3, 0.45, "square", 0.08); },
    boing: function () { slide(200, 600, 0.25, "sine", 0.15); },
    truth: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.3, i * 0.09, "triangle", 0.2); }); },
    board: function () { tone(392, 0.15, 0, "triangle"); tone(523, 0.2, 0.12, "triangle"); },
    win: function () { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.35, i * 0.14, "triangle", 0.2); }); }
  };

  /* ---------------- confetti ---------------- */
  function confetti(big) {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var cv = $("#confetti"), cx = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
    var cols = ["#fbbf24", "#10b981", "#ef4444", "#3b82f6", "#ffffff", "#ec4899"], P = [];
    for (var i = 0; i < (big ? 240 : 140); i++) P.push({ x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.4, y: innerHeight * 0.4, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 16 - 4, s: 6 + Math.random() * 8, r: Math.random() * 6, c: cols[i % cols.length] });
    var t0 = performance.now(), dur = big ? 4500 : 3000;
    (function f(now) { var k = (now - t0) / dur; cx.clearRect(0, 0, cv.width, cv.height); if (k >= 1) return; P.forEach(function (p) { p.vy += 0.4; p.x += p.vx; p.y += p.vy; p.r += 0.1; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.globalAlpha = 1 - k; cx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); cx.restore(); }); requestAnimationFrame(f); })(t0);
  }

  /* ---------------- start ---------------- */
  // resuming after a reload: give a running timer its remaining time back
  if (S.timer && !S.paused && S.timer.endsAt < Date.now() && ["write", "vote", "catpick"].indexOf(S.phase) >= 0) S.timer.endsAt = Date.now() + (S.phase === "catpick" ? 20000 : 10000);
  S.players.forEach(function (p) { p.online = false; });
  render(); mountHostOps();
  tickT = setInterval(tick, 250);
  window.WSH_HOST = { state: function () { return S; }, advance: advance, render: render };
})();
