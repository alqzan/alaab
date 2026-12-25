/* «مونوبولي الرياض» — الواجهة الكاملة.
 * أوضاع: جهاز واحد يتنقّل بين اللاعبين · شاشة مشتركة (مضيف مرجع) وكل لاعب
 * من جواله برمز/QR عبر WshNet المشفّر · دخول بجوال. حتى ٨ بشر/كمبيوتر
 * (الكمبيوتر بأعلى صعوبة فقط، من المحرك). اللوحة CSS 3D بمنظور وميلان
 * قابلين للتدوير بالسحب والمنزلقات، وبديل 2D مسطح للإتاحة.
 * كل النصوص والقطع SVG أصلية؛ لا أصول من أي لعبة تجارية. */
(function () {
  "use strict";
  var D = window.MONOPOLY_DATA, M = window.MONOPOLY, NET = window.MONO_NET;
  var app = document.getElementById("app");
  var params = new URLSearchParams(location.search);
  var FAST = params.get("fast") === "1";
  var REDUCED = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (params.get("tv") === "1" || (window.innerWidth >= 1600 && params.get("tv") !== "0"))
    document.body.setAttribute("data-tv", "1");

  /* ---------- أدوات ---------- */
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString("en-US"); }
  function money(n) { return fmt(n) + " ريال"; }
  function arNum(n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 4200);
  }
  function snd(name) {
    try { if (window.ALAAB_AUDIO && ALAAB_AUDIO.play) ALAAB_AUDIO.play(name); } catch (e) {}
  }
  function uid() { return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
  function cleanName(s, fb) { s = String(s || "").replace(/\s+/g, " ").trim().slice(0, 24); return s || fb; }

  var PLAYER_COLORS = ["#c22e1c", "#1d4ed8", "#15803d", "#9333ea", "#c2410c", "#0b6e63", "#b83a5c", "#92400e"];

  /* ---------- قطع SVG أصلية مرسومة من الصفر ---------- */
  var TOKEN_ART = {
    dallah: '<path d="M25 4l3 6c7 2 11 7 12 14 1 8-3 15-9 18H19c-6-3-10-10-9-18 1-6 4-10 9-13-6-1-12 1-16 5C5 11 12 6 20 7l2-3z" fill="currentColor"/><path d="M39 15c6-1 9 3 8 8-1 4-4 7-8 8 3-5 3-11 0-16z" fill="currentColor" opacity=".72"/><rect x="16" y="42" width="18" height="3.4" rx="1.7" fill="currentColor"/><circle cx="25" cy="4" r="2.6" fill="currentColor"/>',
    camel: '<path d="M6 30c0-6 4-9 9-10l4-8c1-3 5-4 7-2l3 4c4-3 10-3 13 1l2 6c3 1 4 4 3 7l-3 2-1 12h-5l1-10H24l-1 10h-5l1-11c-4 1-8 0-10-3l-1 8H3l2-6z" fill="currentColor"/><circle cx="24" cy="9" r="1.6" fill="#fff6e9"/>',
    falcon: '<path d="M24 5c3 6 9 8 15 8-4 4-6 8-6 13 0 8-4 14-9 17-5-3-9-9-9-17 0-5-2-9-6-13 6 0 12-2 15-8z" fill="currentColor"/><path d="M24 16l4 6-4 3-4-3z" fill="#fff6e9"/><path d="M14 38l10 6 10-6-3 7H17z" fill="currentColor" opacity=".72"/>',
    tower: '<path d="M18 45V14c0-6 3-9 6-9s6 3 6 9v31h-5V30c0-4-2-6-1-6s-1 2-1 6v15z" fill="currentColor"/><path d="M10 45h28v3H10zM14 20h4v25h-4zM30 20h4v25h-4z" fill="currentColor" opacity=".72"/><circle cx="24" cy="12" r="2" fill="#fff6e9"/>',
    dhow: '<path d="M24 4v26M24 6c8 4 13 12 14 22H24z" fill="currentColor"/><path d="M22 12C16 16 12 22 11 28h11z" fill="currentColor" opacity=".72"/><path d="M5 33h38l-6 9H13z" fill="currentColor"/><rect x="23" y="3" width="2" height="30" fill="currentColor"/>',
    car: '<path d="M6 32l4-13c1-3 3-4 6-4h14c3 0 5 1 7 4l5 13z" fill="currentColor"/><path d="M13 19h9v7h-11zM25 19h7l4 7H25z" fill="#fff6e9"/><rect x="4" y="31" width="40" height="7" rx="3" fill="currentColor"/><circle cx="14" cy="39" r="5" fill="currentColor"/><circle cx="34" cy="39" r="5" fill="currentColor"/><circle cx="14" cy="39" r="2" fill="#fff6e9"/><circle cx="34" cy="39" r="2" fill="#fff6e9"/>',
    palm: '<path d="M22 46c0-12 1-22 3-30l4 1c-2 8-3 18-2 29z" fill="currentColor"/><path d="M27 16C20 8 11 6 4 10c7 1 13 4 18 9M27 16c-3-9-10-14-18-15 6 4 11 9 14 16M27 16c1-10 7-16 15-18-5 5-9 11-11 18M27 16c7-7 16-8 22-3-7 0-13 3-18 8" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="22" cy="21" r="3" fill="currentColor"/><circle cx="30" cy="22" r="3" fill="currentColor"/>',
    mabkhara: '<path d="M18 10c0-4 4-4 4-8M27 10c0-4 4-4 4-8" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/><path d="M10 16h28l-4 14H14z" fill="currentColor"/><path d="M16 30h16l3 13H13z" fill="currentColor" opacity=".78"/><rect x="8" y="13" width="32" height="4" rx="2" fill="currentColor"/><circle cx="24" cy="23" r="3" fill="#fff6e9"/>'
  };
  function tokenSvg(id, color) {
    return '<svg viewBox="0 0 48 48" style="color:' + (color || "#17323a") + '" aria-hidden="true">' +
      (TOKEN_ART[id] || TOKEN_ART.dallah) + "</svg>";
  }
  function tokenName(id) {
    var t = D.TOKENS.filter(function (x) { return x.id === id; })[0];
    return t ? t.name : id;
  }
  var TILE_ICON = {
    go: '<path d="M8 42V20l16-12 16 12v22h-10V28H18v14z" fill="currentColor"/>',
    jail: '<rect x="10" y="8" width="28" height="32" rx="3" fill="none" stroke="currentColor" stroke-width="4"/><path d="M19 8v32M29 8v32" stroke="currentColor" stroke-width="4"/>',
    parking: '<path d="M8 34c8-10 24-10 32 0-8 3-24 3-32 0zM24 30V12M24 12c-6-6-14-7-19-3 6 1 11 4 15 8M24 12c2-8 8-12 15-12-4 4-7 9-9 15" stroke="currentColor" stroke-width="3.6" fill="none" stroke-linecap="round"/>',
    gotojail: '<path d="M10 24h24M26 12l12 12-12 12" stroke="currentColor" stroke-width="5" fill="none" stroke-linecap="round"/>',
    chance: '<path d="M24 5l4 13 14 1-11 9 4 14-11-8-11 8 4-14L6 19l14-1z" fill="currentColor"/>',
    community: '<path d="M8 22c10-8 22-8 32 0v18H8z" fill="currentColor"/><path d="M14 22v-4a10 8 0 0 1 20 0v4" stroke="currentColor" stroke-width="4" fill="none"/>',
    tax: '<path d="M12 6h24v36l-6-4-6 4-6-4-6 4z" fill="currentColor"/><path d="M18 16h12M18 24h12" stroke="#fff6e9" stroke-width="3.4" stroke-linecap="round"/>',
    rail: '<rect x="12" y="6" width="24" height="26" rx="6" fill="currentColor"/><rect x="17" y="12" width="14" height="9" rx="2" fill="#fff6e9"/><circle cx="18" cy="27" r="2.6" fill="#fff6e9"/><circle cx="30" cy="27" r="2.6" fill="#fff6e9"/><path d="M16 36l-5 8M32 36l5 8M14 40h20" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>',
    util: '<path d="M27 4L12 28h10l-3 16 17-26H25z" fill="currentColor"/>'
  };
  function tileIcon(type) {
    return '<svg class="tic" viewBox="0 0 48 48" aria-hidden="true">' + (TILE_ICON[type] || "") + "</svg>";
  }
  function houseSvg(hotel) {
    return hotel
      ? '<svg class="hotel" viewBox="0 0 48 48" aria-hidden="true"><path d="M10 44V14h28v30H28V32h-8v12z" fill="#c22e1c"/><path d="M6 14l18-9 18 9z" fill="#92400e"/><rect x="16" y="19" width="5" height="5" fill="#fff6e9"/><rect x="27" y="19" width="5" height="5" fill="#fff6e9"/></svg>'
      : '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 26L24 10l16 16v16H29V30H19v12H8z" fill="#0b6e63"/></svg>';
  }

  /* ---------- حالة الواجهة ---------- */
  var screen = "home";           /* home|local|hostLobby|join|phoneLobby|game */
  var role = null;               /* local|host|phone */
  var S = null;                  /* حالة المحرك الكاملة (جهاز واحد/مضيف فقط) */
  var V = null;                  /* الحالة العامة المعروضة (pub) */
  var seats = [];                /* مقاعد الغرفة: {kind:phone|local|ai,pid,name,token,present,lastSeen,converted} */
  var mySeat = -1;               /* مقعد هذا الجوال */
  var roomCode = "", roomKey = null, roomFp = null, net = null, connState = "", invite = "";
  var settings = { endMode: "timer", minutes: 45, loans: true };
  var localSeats = [
    { name: "لاعب ١", kind: "human", token: "dallah" },
    { name: "لاعب ٢", kind: "human", token: "camel" },
    { name: D.AI_NAMES[0], kind: "ai", token: "falcon" },
    { name: D.AI_NAMES[1], kind: "ai", token: "tower" }
  ];
  var joinForm = { code: "", invite: "", name: "", token: "dallah" };
  try {
    var meSaved = JSON.parse(localStorage.getItem("mono_me") || "null");
    if (meSaved) { joinForm.name = meSaved.name || ""; joinForm.token = meSaved.token || "dallah"; }
  } catch (e) {}
  var ui = {
    tab: "props", inspect: null, cardSeq: 0, cardShown: null, confirm: null,
    bidAmt: null, bidBy: null, loanAmt: 500, repayAmt: 500,
    trade: null, tilt: 34, rot: 0, flat: false, lastActor: null, err: ""
  };
  var lastSeq = 0, displayPos = {}, animating = false, diceSpin = 0;
  var aiTimer = null, tickTimer = null, helloTimer = null, deadline = null;
  var pendingAck = null;

  function playerById(id) { return V ? V.players.filter(function (p) { return p.id === id; })[0] : null; }
  function seatOfPlayer(id) {
    var i = V ? V.players.findIndex(function (p) { return p.id === id; }) : -1;
    return i >= 0 ? seats[i] : null;
  }
  function controllable(id) {
    if (!V) return false;
    var p = playerById(id);
    if (!p || p.kind !== "human") return false;
    if (role === "local") return true;
    var i = V.players.indexOf(p), st = seats[i];
    if (role === "host") return !!st && st.kind === "local";
    if (role === "phone") return i === mySeat;
    return false;
  }
  function legal(id) { try { return M.legalActions(V, id); } catch (e) { return []; } }
  function hasLegal(id, type, tile) {
    return legal(id).some(function (a) { return a.type === type && (tile == null || a.tile === tile); });
  }
  /* صاحب القرار الحالي (للعرض والتمرير) */
  function decision() {
    if (!V || V.phase === "gameover") return { kind: "over", ids: [] };
    var pend = V.pending;
    if (pend && pend.type === "trade") return { kind: "trade", ids: [pend.to, pend.from] };
    if (pend && pend.type === "auction")
      return { kind: "auction", ids: pend.participants.filter(function (id) { return !pend.passed[id] && pend.high !== id; }) };
    if (pend && pend.type === "debt") return { kind: "debt", ids: [pend.queue[0].from] };
    if (pend && pend.type === "buy") return { kind: "buy", ids: [pend.pid] };
    return { kind: V.stage === "awaitRoll" ? "roll" : "end", ids: [V.players[V.current].id] };
  }
  function manageActor() {
    if (!V || V.phase === "gameover") return null;
    var cands = V.players.filter(function (p) { return controllable(p.id) && hasLegal(p.id, "tradeOffer"); });
    return cands.length ? cands[0].id : null;
  }

  /* ---------- الصوت والأحداث ---------- */
  var EV_SOUND = { roll: "pop", buy: "score", auctionWin: "score", rentDue: "message", card: "reveal",
    jail: "wrong", build: "select", mortgage: "tap", unmortgage: "tap", loan: "message",
    bankrupt: "lose", gameover: "win", salary: "score", bid: "tap", trade: "correct", tax: "tap" };
  function handleEvents(events) {
    (events || []).forEach(function (e) {
      if (EV_SOUND[e.type]) snd(EV_SOUND[e.type]);
      if (e.type === "card") {
        var card = D.CHANCE.concat(D.COMMUNITY).filter(function (c) { return c.id === e.card; })[0];
        if (card) { ui.cardShown = { deck: e.deck, text: card.text, actor: e.actor, seq: e.seq }; }
      }
      if (e.type === "roll") diceSpin = Date.now();
    });
  }
  function newEventsSince() {
    if (!V) return [];
    var evs = V.log.filter(function (e) { return e.seq > lastSeq; });
    if (V.log.length) lastSeq = Math.max(lastSeq, V.log[V.log.length - 1].seq);
    return evs;
  }
  /* تحريك القطعة خانة خانة عند وصول حالة جديدة */
  function animateMoves(evs, done) {
    var moves = evs.filter(function (e) { return e.type === "move" && e.from != null && e.to != null; });
    if (!moves.length || REDUCED || FAST) { displayPos = {}; if (done) done(); return; }
    animating = true;
    var queue = [];
    moves.forEach(function (e) {
      var steps = (e.to - e.from + 40) % 40;
      for (var i = 1; i <= steps; i++) queue.push({ pid: e.actor, pos: (e.from + i) % 40 });
    });
    var idx = 0;
    (function step() {
      if (idx >= queue.length) { animating = false; displayPos = {}; render(); if (done) done(); return; }
      displayPos[queue[idx].pid] = queue[idx].pos; idx++;
      snd("tick"); render();
      setTimeout(step, 210);
    })();
  }

  /* ---------- الرسم العام ---------- */
  function render() {
    if (screen === "home") renderHome();
    else if (screen === "local") renderLocal();
    else if (screen === "hostLobby") renderHostLobby();
    else if (screen === "join") renderJoin();
    else if (screen === "phoneLobby") renderPhoneLobby();
    else if (screen === "game") renderGame();
  }
  function settingsHtml(prefix) {
    var ends = [["majlis", "مجلس: ثاني إفلاس"], ["last", "آخر باقٍ"], ["timer30", "مؤقّت ٣٠ د"], ["timer45", "مؤقّت ٤٥ د"], ["timer60", "مؤقّت ٦٠ د"]];
    var cur = settings.endMode === "timer" ? "timer" + settings.minutes : settings.endMode;
    return '<h3>نهاية المباراة</h3><div class="row" role="group" aria-label="نهاية المباراة">' +
      ends.map(function (e) {
        return '<button type="button" class="chip-btn dark" data-a="set-end" data-v="' + e[0] +
          '" aria-pressed="' + (cur === e[0]) + '">' + e[1] + "</button>";
      }).join("") + "</div>" +
      '<p class="note dark">مجلس: بعد ثاني إفلاس تُكمل الجولة ويفوز أعلى صافي ثروة (الأقصر للمجلس). المؤقّت كذلك بعد وقته. آخر باقٍ: حتى يفلس الجميع إلا واحداً (قد تطول مع ٧–٨).</p>' +
      '<h3>قرض البنك</h3><div class="row"><button type="button" class="chip-btn dark" data-a="set-loans" aria-pressed="' +
      settings.loans + '">' + (settings.loans ? "القروض مفعّلة" : "القروض معطّلة") + "</button></div>" +
      '<p class="note dark">قرض واحد بمضاعفات ٥٠٠: حدّه ٥٠٪ من الأحياء غير المرهونة + ٢٥٪ من المباني بسقف ٥٠٠٠ (أرضية إنقاذ ١٠٠٠)، فائدة بسيطة ٨٪ لكل لفة بسقف ٢٥٪، مهلة لفتين + سماح لفة برسم تأخر ٥٪، وفاصل لفة بعد السداد. لا قرض في أول لفة، وقروض الاستثمار قرضان كحد أقصى.</p>';
  }
  function tokenPicker(current, taken, dataAttrs) {
    return '<div class="token-pick" role="group" aria-label="اختر قطعتك">' + D.TOKENS.map(function (t, i) {
      var dis = taken.indexOf(t.id) >= 0 && t.id !== current;
      return '<button type="button" ' + dataAttrs + ' data-token="' + t.id + '" aria-pressed="' + (t.id === current) +
        '" aria-label="قطعة ' + t.name + (dis ? " (مأخوذة)" : "") + '" title="' + t.name + '"' + (dis ? " disabled" : "") +
        ">" + tokenSvg(t.id, PLAYER_COLORS[i]) + "</button>";
    }).join("") + "</div>";
  }
  function savedLocal() {
    try { var s = JSON.parse(localStorage.getItem("mono_local_v1") || "null"); return s && s.state ? s : null; }
    catch (e) { return null; }
  }
  function savedHost() {
    try { var s = JSON.parse(localStorage.getItem("mono_host_v1") || "null"); return s && s.code ? s : null; }
    catch (e) { return null; }
  }


  /* شرح أولي مطوّل مصوّر بأيقونات SVG أصلية (لا صور خارجية) */
  function guideHtml() {
    var steps = [
      ["car", "#ff6b4a", "١ · تحرّك واشترِ", "ارمِ النرد وامشِ على لوحة من ٤٠ خانة فيها ٢٢ حيًا من أحياء الرياض ونطاقها: تبدأ بالرين (٦٠٠ ريال) وتنتهي بالقيروان (٤٢٠٠)، وبينهما المزاحمية وشبرا والسويدي والعريجا الغربي ولبن وعرقة وحطين والملقا وغيرها. كلما مررت بباب الرياض قبضت ٢٠٠٠ ريال. وقفت على حي بلا مالك؟ اشترِه بسعره أو ارفضه فيُطرح فورًا في مزاد يشارك فيه الجميع — حتى أنت."],
      ["tower", "#f2b33d", "٢ · أكمل مجموعة وابنِ", "الأحياء موزعة على ٨ مجموعات لونية. إذا ملكت كل أحياء لون واحد تضاعف إيجارها الأساسي، وفتح لك البناء: بيوت بالتساوي على أحياء المجموعة، ثم فندق. كلما زادت المباني قفز الإيجار — فندق القيروان وحده ٢٠٠٠٠ ريال. مخزون البنك محدود (٣٢ بيتًا و١٢ فندقًا) فلا تتأخر. اضغط أي خانة في اللوحة لترى سعرها وجدول إيجاراتها كاملًا."],
      ["falcon", "#7ec8e3", "٣ · خذ الإيجار وتاجِر", "من يقف على حيك يدفع لك، ومن يقف على محطات المترو الأربع أو مرفقي المياه والكهرباء يدفع بحسب ما تملك منها. المتاجرة مفتوحة طوال اللعبة: نقد وأحياء وبطاقات خروج، بعروض يقبلها الطرف الآخر أو يرفضها. أكمل مجموعتك بالمساومة، ولا تترك لخصمك القطعة التي تكمل مجموعته بسعر رخيص."],
      ["dallah", "#a7e8d8", "٤ · بطاقات وموقف وقروض", "بطاقتا «فرصة الطريق» و«المجلس» (١٦+١٦) تحركانك وتكسبانك وتخسرانك، وقد ترسلانك إلى الموقف. الخروج منه ببطاقة خروج أو غرامة ٥٠٠ أو رمي دبل خلال ثلاث محاولات، واقتصادك يعمل وأنت فيه. وإذا ضاقت سيولتك: ارهن حيًا بنصف سعره (فكّه +١٠٪)، أو خذ قرض بنك بعد أول لفة: حدّه نصف قيمة أحيائك غير المرهونة وربع مبانيك بسقف ٥٠٠٠، فائدته بسيطة ٨٪ لكل لفة بسقف ٢٥٪، مهلته لفتان ثم سماح لفة برسم تأخر ٥٪ ثم استحقاق إجباري، وبعد سداده فاصل لفة قبل قرض جديد."],
      ["palm", "#ff6b4a", "٥ · كيف تفوز؟", "ثلاث نهايات تختارها قبل البدء: «مجلس» بعد ثاني إفلاس تُكمل الجولة ويفوز أعلى صافي ثروة، أو «آخر باقٍ» حتى يفلس الجميع إلا واحدًا، أو مؤقّت (٣٠/٤٥/٦٠ دقيقة) تُكمل بعده الجولة الحالية ويفوز أعلى صافي ثروة: النقد + أسعار الأحياء (المرهون بنصفه) + كلفة المباني − القرض. من ٢ إلى ٨ لاعبين، بشرًا وكمبيوتر بأعلى صعوبة فقط، والمقاعد المتأخرة تأخذ تعويض ترتيب نقديًا معلنًا يعادل أفضلية من يبدأ، على جهاز واحد يتنقّل أو شاشة مشتركة وكل لاعب من جواله بمسح QR. الأسعار درجات لعب للتوازن لا تقييم لأي حي، والمؤثرات الصوتية فقط بلا موسيقى ولا تعليق — والكتم والمستوى من زر الصوت."]
    ];
    return '<section class="guide" aria-label="شرح مونوبولي الرياض">' +
      '<h2>كيف تُلعب مونوبولي الرياض؟</h2>' +
      '<p class="guide-lead">لعبة عقارات المجلس على خريطة الرياض: اشترِ الأحياء، أكمل المجموعات، ابنِ البيوت والفنادق، وخذ الإيجار ممن يقف عندك — حتى يبقى واحد أو تنتهي الجولة بالمؤقّت.</p>' +
      '<div class="guide-grid">' + steps.map(function (x) {
        return '<article class="guide-card"><div class="guide-ic">' + tokenSvg(x[0], x[1]) +
          '</div><h3>' + x[2] + '</h3><p>' + x[3] + '</p></article>';
      }).join("") + "</div></section>";
  }

  function renderHome() {
    var sl = savedLocal(), sh = savedHost();
    app.innerHTML =
      '<div class="hero"><div class="kicker">لعبة عقارات المجلس</div><h1>مونوبولي الرياض</h1>' +
      "<p>٢٢ حيًا من الرين إلى القيروان: ارموا النرد، اشتروا وزايدوا وابنوا وارهنوا وتاجروا واقترضوا — حتى ٨ لاعبين، بشراً وكمبيوتر بأعلى صعوبة فقط.</p></div>" +
      '<div class="mode-grid">' +
      '<section class="mode-card"><div class="ic">' + tokenSvg("dallah", "#f2b33d") + "</div><h2>جهاز واحد يتنقّل</h2>" +
      "<p>كل اللاعبين على هذا الجهاز: مرّروه لصاحب الدور. أسماء وقطع لكل لاعب، وبشر أو كمبيوتر بأي خلطة.</p>" +
      '<button type="button" class="btn" data-a="go-local" data-remote-first>إعداد اللاعبين</button>' +
      (sl ? ' <button type="button" class="btn gold" data-a="resume-local">استئناف مباراة محفوظة</button>' : "") + "</section>" +
      '<section class="mode-card"><div class="ic">' + tokenSvg("tower", "#f2b33d") + "</div><h2>شاشة مشتركة + جوالات</h2>" +
      "<p>هذه الشاشة هي اللوحة والمضيف المرجع، وكل لاعب يدخل من جواله بمسح QR أو رابط الدعوة المشفّر. تقدرون تضيفون لاعباً من هذه الشاشة وكمبيوتر.</p>" +
      '<button type="button" class="btn teal" data-a="go-host">إنشاء غرفة</button>' +
      (sh ? ' <button type="button" class="btn gold" data-a="resume-host">استئناف غرفة ' + esc(sh.code) + "</button>" : "") + "</section>" +
      '<section class="mode-card"><div class="ic">' + tokenSvg("falcon", "#f2b33d") + "</div><h2>دخول بجوالك</h2>" +
      "<p>امسح QR من الشاشة المشتركة، أو الصق رابط الدعوة كاملاً هنا. الرمز وحده لا يدخل غرفة مشفّرة.</p>" +
      '<button type="button" class="btn gold" data-a="go-join">دخول غرفة</button></section>' +
      "</div>" +
      guideHtml() +
      '<p class="kbd-hint">الكيبورد والريموت: الأسهم للتنقّل، Enter للتأكيد، R للرمي، E لإنهاء الدور. <a href="index.html" style="color:var(--gold)">رجوع لكل الألعاب</a></p>';
  }

  function renderLocal() {
    var taken = localSeats.map(function (s) { return s.token; });
    app.innerHTML = '<section class="panel"><h2>جهاز واحد يتنقّل — اللاعبون</h2>' +
      '<p class="note dark">من ٢ إلى ٨ لاعبين. الكمبيوتر بأعلى صعوبة فقط. نقد البداية: ٢–٤ لاعبين ١٥٠٠٠، ٥–٦: ١٣٠٠٠، ٧–٨: ١١٠٠٠ ريال، مع تعويض ترتيب معلن للمقاعد المتأخرة (+٥٠٠ لكل مقعد بعد الأول عند ٤–٨) لمعادلة أفضلية من يبدأ.</p>' +
      localSeats.map(function (s, i) {
        return '<div class="seat-row"><span style="width:44px;height:44px">' + tokenSvg(s.token, PLAYER_COLORS[i]) + "</span>" +
          '<input type="text" data-local-name="' + i + '" value="' + esc(s.name) + '" maxlength="24" aria-label="اسم اللاعب ' + (i + 1) + '">' +
          '<select data-local-kind="' + i + '" aria-label="نوع اللاعب ' + (i + 1) + '">' +
          '<option value="human"' + (s.kind === "human" ? " selected" : "") + ">بشر</option>" +
          '<option value="ai"' + (s.kind === "ai" ? " selected" : "") + ">كمبيوتر (أعلى صعوبة)</option></select>" +
          tokenPicker(s.token, taken, 'data-a="local-token" data-i="' + i + '"') +
          (localSeats.length > 2 ? '<button type="button" class="mini-btn danger" data-a="local-del" data-i="' + i + '">حذف</button>' : "") +
          "</div>";
      }).join("") +
      '<div class="row">' + (localSeats.length < 8
        ? '<button type="button" class="btn ghost dark small" data-a="local-add-human">+ لاعب بشر</button>' +
          '<button type="button" class="btn ghost dark small" data-a="local-add-ai">+ كمبيوتر</button>' : "") + "</div>" +
      settingsHtml() +
      (ui.err ? '<p class="err" role="alert">' + esc(ui.err) + "</p>" : "") +
      '<div class="row" style="margin-top:18px"><button type="button" class="btn" data-a="local-start">ابدأ المباراة</button>' +
      '<button type="button" class="btn ghost dark" data-a="go-home">رجوع</button></div></section>';
  }

  function engineSettings() {
    return { endMode: settings.endMode, timeLimitMs: settings.minutes * 60000, loansEnabled: settings.loans };
  }
  function startLocalGame(specs, restored) {
    role = "local"; seats = specs.map(function (s) {
      return { kind: s.kind === "ai" ? "ai" : "local", name: s.name, token: s.token, present: true };
    });
    S = restored || M.createGame({ seed: seedParam(), now: Date.now(), settings: engineSettings(),
      players: specs.map(function (s) { return { name: s.name, kind: s.kind, token: s.token }; }) });
    afterStart();
  }
  function seedParam() {
    var s = params.get("seed");
    return s != null && s !== "" ? (parseInt(s, 10) >>> 0) : undefined;
  }
  function afterStart() {
    V = M.pub(S); lastSeq = 0; ui.cardShown = null; ui.confirm = null; ui.trade = null;
    screen = "game"; snd("start"); render(); persist(); scheduleAi(); startTick();
  }
  function persist() {
    try {
      if (role === "local" && S) {
        if (S.phase === "gameover") localStorage.removeItem("mono_local_v1");
        else localStorage.setItem("mono_local_v1", JSON.stringify({ state: M.serialize(S), seats: seats, at: Date.now() }));
      }
      if (role === "host" && roomCode) {
        localStorage.setItem("mono_host_v1", JSON.stringify({ code: roomCode, seats: seats.map(stripSeat),
          settings: settings, state: S ? M.serialize(S) : null, at: Date.now() }));
      }
    } catch (e) {}
  }
  function stripSeat(s) {
    return { kind: s.kind, pid: s.pid || null, name: s.name, token: s.token, converted: !!s.converted };
  }

  /* ---------- الغرفة: المضيف ---------- */
  function publicSeats() {
    return seats.map(function (s) {
      return { kind: s.kind, name: s.name, token: s.token, present: !!s.present, converted: !!s.converted };
    });
  }
  function createRoom(restored) {
    role = "host"; S = null; V = null;
    roomCode = restored ? restored.code : NET.newCode();
    roomKey = NET.storedKey(!restored);
    seats = restored ? restored.seats.map(function (s) {
      return { kind: s.kind, pid: s.pid, name: s.name, token: s.token, converted: !!s.converted, present: s.kind !== "phone", lastSeen: 0 };
    }) : [];
    if (restored && restored.settings) settings = restored.settings;
    if (restored && restored.state) {
      try { S = M.deserialize(restored.state); } catch (e) { S = null; }
    }
    startHostNet();
    NET.inviteUrlAsync(roomCode, roomKey).then(function (u) {
      invite = u;
      var parsed = NET.parseInvite(u); roomFp = parsed ? parsed.fp : null;
      if (screen === "hostLobby" || screen === "game") render();
    });
    if (S) { V = M.pub(S); lastSeq = V.log.length ? V.log[V.log.length - 1].seq : 0; screen = "game"; render(); scheduleAi(); startTick(); }
    else { screen = "hostLobby"; render(); }
    persist();
  }
  function startHostNet() {
    if (net) { try { net.destroy(); } catch (e) {} }
    net = NET.host(roomCode, roomKey, {
      onMsg: hostOnMsg,
      onStatus: function (st) { connState = st; if (screen === "hostLobby") render(); },
      onReject: function (r) {
        if (r.reason === "plain") toast("محاولة دخول بالرمز وحده لغرفة مشفّرة — لازم مسح QR أو رابط الدعوة");
      },
      onConflict: function () {
        if (S) { toast("تنبيه: شاشة ثانية تستعمل نفس الغرفة — تأكدوا أن المضيف واحد"); return; }
        toast("تعارض غرفة: جدّدنا الرمز وQR — امسحوا الرمز الجديد");
        roomCode = NET.newCode(); roomKey = NET.storedKey(true);
        seats = seats.filter(function (s) { return s.kind !== "phone"; });
        startHostNet();
        NET.inviteUrlAsync(roomCode, roomKey).then(function (u) {
          invite = u; var parsed = NET.parseInvite(u); roomFp = parsed ? parsed.fp : null; render();
        });
        render(); persist();
      }
    });
  }
  function seatByPid(pid) { return seats.filter(function (s) { return s.pid === pid; })[0] || null; }
  function freeToken() {
    var taken = seats.map(function (s) { return s.token; });
    var t = D.TOKENS.filter(function (x) { return taken.indexOf(x.id) < 0; })[0];
    return t ? t.id : null;
  }
  function hostSend(pid, msg) { if (net) { try { net.send(pid, msg); } catch (e) {} } }
  function hostBroadcast() {
    seats.forEach(function (s, i) {
      if (s.kind !== "phone" || !s.pid) return;
      if (S) hostSend(s.pid, { t: "state", v: V, seats: publicSeats(), settings: settings, yourSeat: i, code: roomCode });
      else hostSend(s.pid, { t: "lobby", seats: publicSeats(), settings: settings, yourSeat: i, code: roomCode });
    });
  }
  function hostOnMsg(pid, m) {
    if (!m || typeof m.t !== "string") return;
    var seat = seatByPid(pid);
    if (m.t === "hello" || m.t === "join") {
      if (!seat) {
        if (S) { hostSend(pid, { t: "full", msg: "المباراة بدأت والمقاعد مقفلة — اطلب من المضيف إضافتك في مباراة جديدة" }); return; }
        if (seats.length >= 8) { hostSend(pid, { t: "full", msg: "الغرفة ممتلئة (٨ لاعبين)" }); return; }
        var want = D.TOKENS.some(function (t) { return t.id === m.token; }) ? m.token : null;
        var token = want && seats.every(function (s) { return s.token !== want; }) ? want : freeToken();
        seat = { kind: "phone", pid: pid, name: cleanName(m.name, "لاعب"), token: token, present: true, lastSeen: Date.now() };
        seats.push(seat); snd("join");
        if (screen === "hostLobby") render();
        persist();
      } else {
        var wasAbsent = !seat.present;
        seat.present = true; seat.lastSeen = Date.now();
        if (wasAbsent && screen === "game") render();
      }
      hostBroadcast();
      return;
    }
    if (!seat) return;
    seat.present = true; seat.lastSeen = Date.now();
    if (m.t === "lobbySet" && !S) {
      seat.name = cleanName(m.name, seat.name);
      if (m.token && seats.every(function (s) { return s === seat || s.token !== m.token; })) seat.token = m.token;
      else if (m.token && m.token !== seat.token) hostSend(pid, { t: "note", msg: "هذه القطعة مأخوذة من لاعب آخر" });
      hostBroadcast(); if (screen === "hostLobby") render(); persist();
    } else if (m.t === "act" && S) {
      var idx = seats.indexOf(seat), p = S.players[idx];
      if (!p) return;
      if (p.kind !== "human") { hostSend(pid, { t: "ack", id: m.action && m.action.id, ok: false, msg: "مقعدك محوّل للكمبيوتر حالياً" }); return; }
      var a = sanitizeAction(m.action);
      if (!a) { hostSend(pid, { t: "ack", id: m.action && m.action.id, ok: false, msg: "إجراء غير صالح" }); return; }
      var res = applyAs(p.id, a);
      hostSend(pid, { t: "ack", id: a.id, ok: res.ok, msg: res.ok ? "" : res.msg });
    } else if (m.t === "leave") {
      if (!S) { seats = seats.filter(function (s) { return s !== seat; }); hostBroadcast(); render(); persist(); }
      else { seat.present = false; render(); }
    }
  }
  var ACTION_TYPES = { roll: 1, buy: 1, decline: 1, bid: 1, passAuction: 1, build: 1, sellBuilding: 1,
    mortgage: 1, unmortgage: 1, tradeOffer: 1, tradeAccept: 1, tradeReject: 1, tradeCancel: 1,
    payJail: 1, useJailCard: 1, takeLoan: 1, repayLoan: 1, payDebt: 1, bankrupt: 1, resign: 1, endTurn: 1 };
  function sanitizeBundle(b) {
    if (!b || typeof b !== "object") return null;
    function int(x) { return typeof x === "number" && isFinite(x) ? Math.floor(x) : NaN; }
    var cash = int(b.cash), cards = int(b.jailCards);
    if (!(cash >= 0 && cash <= 100000) || !(cards >= 0 && cards <= 2)) return null;
    if (!Array.isArray(b.tiles) || b.tiles.length > 28) return null;
    var tiles = b.tiles.map(int);
    if (tiles.some(function (t) { return !(t >= 0 && t < 40); })) return null;
    return { cash: cash, jailCards: cards, tiles: tiles };
  }
  function sanitizeAction(a) {
    if (!a || !ACTION_TYPES[a.type] || typeof a.id !== "string" || !a.id || a.id.length > 80) return null;
    var out = { id: a.id, type: a.type };
    if (a.tile != null) { if (!(typeof a.tile === "number" && a.tile >= 0 && a.tile < 40)) return null; out.tile = Math.floor(a.tile); }
    if (a.amount != null) { if (!(typeof a.amount === "number" && isFinite(a.amount) && a.amount >= 0 && a.amount <= 100000)) return null; out.amount = Math.floor(a.amount); }
    if (a.type === "tradeOffer") {
      if (typeof a.to !== "string" || !/^p[1-8]$/.test(a.to)) return null;
      out.to = a.to; out.give = sanitizeBundle(a.give); out.get = sanitizeBundle(a.get);
      if (!out.give || !out.get) return null;
    }
    return out;
  }
  function renderHostLobby() {
    var humans = seats.filter(function (s) { return s.kind !== "ai"; }).length;
    var canStart = seats.length >= 2 && seats.length <= 8 && humans >= 1;
    app.innerHTML = '<section class="panel" style="text-align:center"><h2>غرفة الشاشة المشتركة</h2>' +
      '<p class="note dark">كل لاعب يمسح QR بجواله ويدخل باسمه وقطعته. رمز الغرفة:</p>' +
      '<div class="room-code" aria-label="رمز الغرفة ' + roomCode.split("").join(" ") + '">' + roomCode + "</div>" +
      (invite ? '<div class="qr-box">' + NET.qrSvg(invite) + "</div>" : '<p class="note dark">جاري تجهيز QR…</p>') +
      '<p class="note dark">' + esc(NET.encLabel(roomKey, roomFp)) + "</p>" +
      '<p class="note dark">حالة الاتصال: ' + esc(connText()) + " · الرمز وحده لا يدخل غرفة مشفّرة — لازم QR أو رابط الدعوة كاملاً.</p>" +
      '<div class="row" style="justify-content:center"><button type="button" class="btn ghost dark small" data-a="copy-invite">نسخ رابط الدعوة</button></div>' +
      '<h3 style="text-align:start">المقاعد (' + arNum(seats.length) + " من ٨)</h3>" +
      (seats.length ? '<div class="lobby-seats">' + seats.map(function (s, i) {
        return '<div class="lobby-seat"><span class="tk">' + tokenSvg(s.token, PLAYER_COLORS[i]) + "</span><span class=\"grow\"><b>" +
          esc(s.name) + '</b><small><span class="dot' + (s.present ? " on" : "") + '"></span> ' +
          (s.kind === "phone" ? "جوال" : s.kind === "local" ? "من هذه الشاشة" : "كمبيوتر (أعلى صعوبة)") +
          " · قطعة " + tokenName(s.token) + '</small></span>' +
          '<button type="button" class="mini-btn danger" data-a="host-kick" data-i="' + i + '">إزالة</button></div>';
      }).join("") + "</div>" : '<p class="note dark">لسا ما دخل أحد — امسحوا QR أو أضيفوا لاعباً من هذه الشاشة/كمبيوتر.</p>') +
      '<div class="row" style="justify-content:center">' +
      (seats.length < 8 ? '<button type="button" class="btn ghost dark small" data-a="host-add-local">+ لاعب من هذه الشاشة</button>' +
        '<button type="button" class="btn ghost dark small" data-a="host-add-ai">+ كمبيوتر</button>' : "") + "</div>" +
      '<div style="text-align:start">' + settingsHtml() + "</div>" +
      (ui.err ? '<p class="err" role="alert">' + esc(ui.err) + "</p>" : "") +
      '<div class="row" style="justify-content:center;margin-top:16px">' +
      '<button type="button" class="btn" data-a="host-start"' + (canStart ? "" : " disabled") + ">ابدأ المباراة</button>" +
      '<button type="button" class="btn ghost dark" data-a="host-leave">إغلاق الغرفة</button></div>' +
      (canStart ? "" : '<p class="note dark">يلزم لاعبان على الأقل وبينهم بشر واحد.</p>') + "</section>";
  }
  function connText() {
    return { online: "متصل", local: "محلي (نوافذ نفس المتصفح)", connecting: "جاري الاتصال…",
      reconnecting: "إعادة اتصال…", offline: "لا إنترنت", noroom: "لا رد من المضيف" }[connState] || connState || "…";
  }

  /* ---------- الغرفة: الجوال ---------- */
  function renderJoin() {
    app.innerHTML = '<section class="panel"><h2>دخول بجوالك</h2>' +
      '<p class="note dark">الأسهل: امسح QR من الشاشة المشتركة. أو الصق رابط الدعوة كاملاً هنا (فيه مفتاح الغرفة المشفّرة). إدخال الرمز وحده يعمل فقط مع غرفة محلية/غير مشفّرة.</p>' +
      '<label class="f" for="joinName">اسمك</label><input type="text" id="joinName" maxlength="24" value="' + esc(joinForm.name) + '" autocomplete="name">' +
      '<label class="f">قطعتك</label>' + tokenPicker(joinForm.token, [], 'data-a="join-token"') +
      '<label class="f" for="joinInvite">رابط الدعوة الكامل</label><input type="text" id="joinInvite" dir="ltr" placeholder="https://…/monopoly.html?room=12345#k=…" value="' + esc(joinForm.invite) + '">' +
      '<label class="f" for="joinCode">أو رمز الغرفة (٥ أرقام)</label><input type="text" id="joinCode" inputmode="numeric" dir="ltr" maxlength="8" value="' + esc(joinForm.code) + '">' +
      (ui.err ? '<p class="err" role="alert">' + esc(ui.err) + "</p>" : "") +
      '<div class="row" style="margin-top:16px"><button type="button" class="btn" data-a="join-go" data-remote-first>دخول الغرفة</button>' +
      '<button type="button" class="btn ghost dark" data-a="go-home">رجوع</button></div></section>';
  }
  function joinRoom(code, key) {
    role = "phone"; roomCode = code; roomKey = key; S = null; V = null; seats = []; mySeat = -1;
    var pid = NET.phonePid(code);
    if (net) { try { net.destroy(); } catch (e) {} }
    net = NET.join(code, pid, key, {
      onMsg: phoneOnMsg,
      onOpen: function () { phoneHello(); },
      onStatus: function (st) { connState = st; if (screen === "phoneLobby") render(); },
      onReject: function () {}
    });
    screen = "phoneLobby"; render();
    clearInterval(helloTimer);
    helloTimer = setInterval(phoneHello, 4000);
    phoneHello();
  }
  function phoneHello() {
    if (net && role === "phone") {
      try { net.send({ t: "hello", name: cleanName(joinForm.name, "لاعب"), token: joinForm.token }); } catch (e) {}
    }
  }
  function phoneOnMsg(m) {
    if (!m) return;
    if (m.t === "lobby") {
      seats = m.seats; settings = m.settings || settings; mySeat = m.yourSeat;
      if (screen !== "phoneLobby") { screen = "phoneLobby"; }
      render();
    } else if (m.t === "state") {
      var first = !V;
      seats = m.seats; settings = m.settings || settings; mySeat = m.yourSeat;
      V = m.v; screen = "game";
      var evs = newEventsSince();
      if (first) { lastSeq = V.log.length ? V.log[V.log.length - 1].seq : 0; evs = []; }
      handleEvents(evs);
      render();
      animateMoves(evs);
      if (pendingAck) { /* الحالة وصلت = تأكيد ضمني */ pendingAck = null; }
    } else if (m.t === "ack") {
      if (pendingAck && pendingAck.id === m.id) pendingAck = null;
      if (!m.ok && m.msg) toast(m.msg);
    } else if (m.t === "note") toast(m.msg);
    else if (m.t === "full") { ui.err = m.msg; screen = "join"; render(); }
    else if (m.t === "ended") { toast("المضيف أنهى الغرفة"); leaveToHome(); }
  }
  function renderPhoneLobby() {
    var me = seats[mySeat];
    var taken = seats.map(function (s) { return s.token; });
    app.innerHTML = '<section class="panel"><h2>غرفة ' + esc(roomCode) + "</h2>" +
      '<p class="note dark">حالة الاتصال: ' + esc(connText()) + " · " +
      esc(roomKey ? "🔒 مشفّرة وموقّعة طرف-لطرف" : "⚠️ غير مشفّرة (رمز فقط/محلي)") + "</p>" +
      (me ? '<p class="note dark">أنت في المقعد ' + arNum(mySeat + 1) + " بقطعة " + tokenName(me.token) +
        ". تقدر تغيّر اسمك وقطعتك قبل البدء:</p>" +
        '<label class="f" for="lobbyName">اسمك</label><input type="text" id="lobbyName" maxlength="24" value="' + esc(me.name) + '">' +
        '<label class="f">قطعتك</label>' + tokenPicker(me.token, taken, 'data-a="lobby-token"') +
        '<div class="row" style="margin-top:10px"><button type="button" class="btn teal small" data-a="lobby-save">حفظ الاسم</button></div>'
        : '<p class="note dark">جاري الدخول… تأكد أن اللعبة مفتوحة على الشاشة المشتركة وأنك مسحت QR الحالي.</p>') +
      '<h3>اللاعبون (' + arNum(seats.length) + " من ٨)</h3>" +
      (seats.length ? '<div class="lobby-seats">' + seats.map(function (s, i) {
        return '<div class="lobby-seat"><span class="tk">' + tokenSvg(s.token, PLAYER_COLORS[i]) + '</span><span class="grow"><b>' +
          esc(s.name) + (i === mySeat ? " (أنت)" : "") + '</b><small><span class="dot' + (s.present ? " on" : "") + '"></span> ' +
          (s.kind === "phone" ? "جوال" : s.kind === "local" ? "الشاشة المشتركة" : "كمبيوتر") + " · " + tokenName(s.token) +
          "</small></span></div>";
      }).join("") + "</div>" : "") +
      '<p class="note dark">ننتظر المضيف يبدأ المباراة من الشاشة المشتركة…</p>' +
      '<div class="row"><button type="button" class="btn ghost dark" data-a="phone-leave">مغادرة الغرفة</button></div></section>';
  }
  function leaveToHome() {
    clearInterval(helloTimer); clearTimeout(aiTimer); clearInterval(tickTimer);
    if (net) { try { net.destroy(); } catch (e) {} net = null; }
    role = null; S = null; V = null; seats = []; mySeat = -1; screen = "home"; ui.err = ""; render();
  }

  /* ---------- تطبيق الإجراءات (مضيف/جهاز واحد) ---------- */
  function applyAs(pid, action) {
    if (!S) return { ok: false, msg: "لا مباراة جارية" };
    if (!action.id) action.id = uid();
    var res = M.applyAction(S, pid, action, Date.now());
    if (!res.ok) return res;
    V = M.pub(S);
    var evs = newEventsSince();
    handleEvents(evs);
    ui.bidAmt = null;
    if (role === "host") hostBroadcast();
    persist();
    render();
    animateMoves(evs, scheduleAi);
    if (!animating) scheduleAi();
    armDeadlines();
    return res;
  }
  function sendAction(pid, action) {
    if (role === "phone") {
      action.id = action.id || uid();
      pendingAck = { id: action.id, at: Date.now(), action: action };
      try { net.send({ t: "act", action: action }); } catch (e) {}
      setTimeout(function () {
        if (pendingAck && pendingAck.id === action.id) {
          try { net.send({ t: "act", action: action }); } catch (e) {} /* نفس المعرّف: التكرار مرفوض بأمان */
          setTimeout(function () {
            if (pendingAck && pendingAck.id === action.id) { pendingAck = null; toast("ما وصل تأكيد من المضيف — تحقق من الاتصال وحاول ثانية"); phoneHello(); }
          }, 3500);
        }
      }, 3000);
      return { ok: true };
    }
    var res = applyAs(pid, action);
    if (!res.ok) toast(res.msg || "إجراء غير مسموح الآن");
    return res;
  }
  function scheduleAi() {
    if (role === "phone" || !S || S.phase === "gameover") return;
    clearTimeout(aiTimer);
    aiTimer = setTimeout(function () {
      if (!S || S.phase === "gameover") return;
      var step = M.aiStep(S, Date.now());
      if (!step) return;
      if (!step.ok) { toast("تعثّر الكمبيوتر: " + (step.msg || step.error)); return; }
      V = M.pub(S);
      var evs = newEventsSince();
      handleEvents(evs);
      if (role === "host") hostBroadcast();
      persist(); render();
      animateMoves(evs, scheduleAi);
      if (!animating) scheduleAi();
      armDeadlines();
    }, FAST ? 70 : 780);
  }
  function startTick() {
    clearInterval(tickTimer);
    tickTimer = setInterval(function () {
      if (!V || screen !== "game") return;
      var el = document.getElementById("timerPill");
      if (el) el.textContent = timerText();
      if (role !== "phone" && S && S.settings.endMode === "timer" && S.phase !== "gameover") {
        var res = M.applyAction(S, "@system", { id: uid(), type: "tick" }, Date.now());
        if (res.ok && S.phase === "gameover") {
          V = M.pub(S); handleEvents(newEventsSince());
          if (role === "host") hostBroadcast();
          persist(); render();
        } else if (res.ok && S.timeUp && !startTick._noted) {
          startTick._noted = true; V = M.pub(S);
          if (role === "host") hostBroadcast();
          render();
        }
      }
      if (role === "host") {
        var changed = false;
        seats.forEach(function (s) {
          if (s.kind === "phone" && s.present && Date.now() - (s.lastSeen || 0) > 14000) { s.present = false; changed = true; }
        });
        if (changed) { hostBroadcast(); render(); }
      }
    }, 1000);
  }
  function timerText() {
    if (!V || V.settings.endMode !== "timer") return "آخر باقٍ";
    if (V.phase === "gameover") return "انتهت المباراة";
    var left = Math.max(0, V.deadline - Date.now());
    if (V.timeUp) return "⏰ انتهى الوقت — نكمل الجولة";
    var s = Math.floor(left / 1000);
    return "⏱ " + Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
  }
  /* مهلات قرار في الغرفة: مزاد ٤٥ث (تتجدد مع كل مزايدة) وتداول ٦٠ث */
  function armDeadlines() {
    if (role !== "host" || !S || S.phase === "gameover") { deadline = null; return; }
    var pend = S.pending, key = null, ms = 0;
    if (pend && pend.type === "auction") { key = "a" + pend.tile + ":" + pend.bid + ":" + (pend.high || ""); ms = 45000; }
    if (pend && pend.type === "trade") { key = "t" + pend.from + pend.to + S.seq; ms = 60000; }
    if (!key) { deadline = null; return; }
    if (deadline && deadline.key === key) return;
    deadline = { key: key, at: Date.now() + ms };
    setTimeout(function () {
      if (!deadline || deadline.key !== key || !S || S.phase === "gameover") return;
      var p = S.pending;
      if (p && p.type === "auction") {
        p.participants.filter(function (id) { return !p.passed[id] && p.high !== id; })
          .forEach(function (id) { if (S.pending && S.pending.type === "auction") applyAs(id, { type: "passAuction" }); });
        toast("انتهت مهلة المزاد — انسحب من لم يزايد");
      } else if (p && p.type === "trade") {
        applyAs(p.to, { type: "tradeReject" });
        toast("انتهت مهلة التداول — رُفض العرض تلقائياً");
      }
    }, FAST ? ms : ms);
  }

  /* ---------- اللوحة ---------- */
  function tilePos(i) {
    if (i <= 10) return { r: 11, c: 11 - i };
    if (i <= 19) return { r: 11 - (i - 10), c: 1 };
    if (i <= 30) return { r: 1, c: i - 19 };
    return { r: i - 29, c: 11 };
  }
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  var DIE_ROT = { 1: "rotateX(0deg) rotateY(0deg)", 2: "rotateX(-90deg) rotateY(0deg)",
    3: "rotateX(0deg) rotateY(-90deg)", 4: "rotateX(0deg) rotateY(90deg)",
    5: "rotateX(90deg) rotateY(0deg)", 6: "rotateX(0deg) rotateY(180deg)" };
  function dieHtml(v, spin) {
    var faces = [1, 6, 3, 4, 2, 5].map(function (f) {
      var cells = "";
      for (var i = 0; i < 9; i++) cells += '<span class="pip' + (PIPS[f].indexOf(i) >= 0 ? " on" : "") + '"></span>';
      return '<span class="face f' + f + '">' + cells + "</span>";
    }).join("");
    var rot = spin ? "rotateX(" + (720 + Math.floor(Math.random() * 360)) + "deg) rotateY(" + (720 + Math.floor(Math.random() * 360)) + "deg)"
      : "rotateX(-16deg) rotateY(20deg) " + DIE_ROT[v || 1];
    return '<div class="die" style="transform:' + rot + '" role="img" aria-label="نرد ' + (v || "؟") + '">' + faces + "</div>";
  }
  function boardHtml() {
    var dec = decision();
    var curId = V.players[V.current].id;
    var tiles = D.TILES.map(function (t) {
      var pos = tilePos(t.i), pr = V.props[t.i];
      var owner = pr && pr.owner ? playerById(pr.owner) : null;
      var ownerIdx = owner ? V.players.indexOf(owner) : -1;
      var here = V.players.filter(function (p) {
        return p.alive && (displayPos[p.id] != null ? displayPos[p.id] : p.pos) === t.i;
      });
      var corner = ["go", "jail", "parking", "gotojail"].indexOf(t.type) >= 0;
      var houses = "";
      if (pr && pr.houses === 5) houses = '<span class="houses">' + houseSvg(true) + "</span>";
      else if (pr && pr.houses > 0) {
        houses = '<span class="houses">';
        for (var h = 0; h < pr.houses; h++) houses += houseSvg(false);
        houses += "</span>";
      }
      return '<div class="tile ' + t.type + (corner ? " corner" : "") + (ui.inspect === t.i ? " hl" : "") +
        '" style="grid-row:' + pos.r + ";grid-column:" + pos.c + '" data-tile="' + t.i +
        '" tabindex="0" role="button" aria-label="' + esc(t.name) + (owner ? "، مالكها " + esc(owner.name) : "") +
        (pr && pr.mortgaged ? "، مرهونة" : "") + '">' +
        (t.group ? '<span class="band" style="background:' + D.GROUPS[t.group].color + '"></span>' : tileIcon(t.type)) +
        '<span class="tname">' + esc(t.name) + "</span>" + houses +
        (t.price ? '<span class="tprice">' + fmt(t.price) + "</span>" : "") +
        (corner && t.note ? '<span class="tprice">' + esc(t.type === "go" ? "+٢٠٠٠" : t.type === "jail" ? "زيارة/موقف" : "") + "</span>" : "") +
        (pr && pr.mortgaged ? '<span class="mort">مرهونة</span>' : "") +
        (owner ? '<span class="owner" style="background:' + PLAYER_COLORS[ownerIdx] + '"></span>' : "") +
        (here.length ? '<span class="tokens">' + here.map(function (p) {
          var i = V.players.indexOf(p);
          return '<span class="token' + (p.id === curId ? " cur" : "") + '" title="' + esc(p.name) + '">' +
            tokenSvg(p.token, PLAYER_COLORS[i]) + "</span>";
        }).join("") + "</span>" : "") +
        "</div>";
    }).join("");
    var cur = V.players[V.current];
    var lastEv = V.log.length ? V.log[V.log.length - 1].msg : "";
    var spin = Date.now() - diceSpin < 650 && !REDUCED && !FAST;
    var center = '<div class="board-center"><h2>مونوبولي الرياض</h2>' +
      '<div class="turn-line">' + (V.phase === "gameover" ? "انتهت المباراة" :
        "الدور: " + esc(cur.name) + (cur.inJail ? " (في الموقف)" : "")) + "</div>" +
      '<div class="dice-row">' + dieHtml(V.dice ? V.dice[0] : 1, spin) + dieHtml(V.dice ? V.dice[1] : 1, spin) + "</div>" +
      '<div class="decks"><span class="deck ch">فرصة الطريق · ' + arNum(V.decks.chance) + '</span>' +
      '<span class="deck co">بطاقة المجلس · ' + arNum(V.decks.community) + "</span></div>" +
      '<div class="last-ev" role="status">' + esc(lastEv) + "</div></div>";
    return '<div class="board-tools" role="group" aria-label="عرض اللوحة">' +
      '<button type="button" class="chip-btn" data-a="view-flat" aria-pressed="' + ui.flat + '">' +
      (ui.flat ? "عرض ثلاثي الأبعاد" : "عرض مسطح 2D") + "</button>" +
      '<span class="lbl">ميلان</span><input type="range" min="0" max="55" value="' + ui.tilt + '" data-view="tilt" aria-label="ميلان اللوحة">' +
      '<span class="lbl">تدوير</span><input type="range" min="-40" max="40" value="' + ui.rot + '" data-view="rot" aria-label="تدوير اللوحة">' +
      '<button type="button" class="chip-btn" data-a="view-reset">إعادة العرض</button></div>' +
      '<div class="board-stage"><div class="board3d' + (ui.flat ? " flat" : "") + '" id="board3d" style="--tilt:' +
      ui.tilt + "deg;--rot:" + ui.rot + 'deg"><div class="board-face">' + tiles + center + "</div></div></div>" +
      '<p class="kbd-hint">اسحب اللوحة لتدويرها · اضغط أي خانة لتفاصيلها وإيجارها</p>';
  }

  /* ---------- بطاقة عقار ---------- */
  function propCardHtml(i) {
    var t = D.TILES[i], pr = V.props[i];
    var owner = pr && pr.owner ? playerById(pr.owner) : null;
    var rows = "";
    if (t.type === "street") {
      var labels = ["إيجار أساسي", "بيت واحد", "بيتان", "٣ بيوت", "٤ بيوت", "فندق"];
      rows = labels.map(function (l, k) {
        return "<tr><td>" + l + (k === 0 ? " (الضعف عند اكتمال المجموعة)" : "") + "</td><td>" + money(t.rent[k]) + "</td></tr>";
      }).join("") + "<tr><td>كلفة البيت/خطوة الفندق</td><td>" + money(D.GROUPS[t.group].houseCost) + "</td></tr>";
    } else if (t.type === "rail") {
      rows = [1, 2, 3, 4].map(function (n) {
        return "<tr><td>إيجار عند امتلاك " + arNum(n) + " محطة</td><td>" + money(D.RAIL_RENT[n]) + "</td></tr>";
      }).join("");
    } else if (t.type === "util") {
      rows = "<tr><td>مرفق واحد</td><td>٤٠ × مجموع النرد</td></tr><tr><td>المرفقان</td><td>١٠٠ × مجموع النرد</td></tr>";
    }
    if (t.price) rows += "<tr><td>قيمة الرهن / فكّه</td><td>" + money(M.mortgageValue(i)) + " / " + money(M.unmortgageCost(i)) + "</td></tr>";
    return '<div class="prop-card">' +
      (t.group ? '<div class="band" style="background:' + D.GROUPS[t.group].color + '"></div>' : "") +
      '<div class="in"><b style="font-size:20px">' + esc(t.name) + "</b>" +
      (t.group ? ' <span class="badge">مجموعة ' + D.GROUPS[t.group].name + "</span>" : "") +
      (t.note ? '<div class="note dark">' + esc(t.note) + "</div>" : "") +
      (t.price ? '<div>السعر: <b>' + money(t.price) + "</b>" +
        (owner ? " · المالك: <b>" + esc(owner.name) + "</b>" : " · للبنك") +
        (pr && pr.houses ? " · " + (pr.houses === 5 ? "فندق" : arNum(pr.houses) + " بيت") : "") +
        (pr && pr.mortgaged ? ' · <b>مرهونة (لا إيجار)</b>' : "") + "</div>" : "") +
      (rows ? '<table class="rent-table">' + rows + "</table>" : "") + "</div></div>";
  }

  /* ---------- اللاعبون ---------- */
  function playersHtml() {
    var curId = V.players[V.current].id;
    return '<section class="card"><h2>اللاعبون · الجولة ' + arNum(V.round) + '</h2><div class="players">' +
      V.players.map(function (p, i) {
        var st = seats[i], props = M.ownedTiles(V, p.id).length;
        var absent = role !== "local" && st && st.kind === "phone" && !st.present;
        return '<div class="player' + (p.id === curId && V.phase !== "gameover" ? " cur" : "") +
          (controllable(p.id) || (role === "phone" && i === mySeat) ? " me" : "") + (p.alive ? "" : " dead") + '">' +
          '<div class="ph"><span class="tk">' + tokenSvg(p.token, PLAYER_COLORS[i]) + "</span><b>" + esc(p.name) +
          (role === "phone" && i === mySeat ? " (أنت)" : "") + "</b></div>" +
          '<div class="cash">' + money(p.cash) + "</div>" +
          "<small>صافي الثروة " + money(p.netWorth) + " · أراضٍ " + arNum(props) + " · " + esc(D.TILES[p.pos].name) + "</small>" +
          (p.kind === "ai" ? '<span class="badge ai">كمبيوتر</span>' : "") +
          (p.inJail ? '<span class="badge jail">في الموقف</span>' : "") +
          (p.jailCards ? '<span class="badge">بطاقة خروج ×' + arNum(p.jailCards) + "</span>" : "") +
          (p.loan ? '<span class="badge loan">قرض ' + money(p.loan.balance) + "</span>" : "") +
          (!p.alive ? '<span class="badge absent">مفلس</span>' : "") +
          (absent && p.alive ? '<span class="badge absent">غير متصل</span>' : "") +
          (role === "host" && st && st.kind === "phone" && p.alive
            ? '<div style="margin-top:6px"><button type="button" class="mini-btn warn" data-a="host-convert" data-i="' + i + '">' +
              (p.kind === "ai" ? "رجّع المقعد للجوال" : "حوّل للكمبيوتر مؤقتاً") + "</button></div>" : "") +
          "</div>";
      }).join("") + "</div></section>";
  }

  /* ---------- لوحة الإجراء ---------- */
  function bundleHtml(b, who) {
    var parts = [];
    if (b.cash) parts.push(money(b.cash));
    b.tiles.forEach(function (i) { parts.push(D.TILES[i].name + (V.props[i].mortgaged ? " (مرهونة)" : "")); });
    if (b.jailCards) parts.push("بطاقة خروج ×" + arNum(b.jailCards));
    return parts.length ? parts.join(" + ") : "لا شيء";
  }
  function actionHtml() {
    if (V.phase === "gameover") return "";
    var dec = decision(), pend = V.pending, cur = V.players[V.current];
    var mine = dec.ids.filter(controllable);
    var html = '<section class="card" id="actionCard">';
    if (dec.kind === "roll" || dec.kind === "end") {
      var p = cur, can = controllable(p.id);
      html += '<div class="act-title">' + (can ? "دورك يا " + esc(p.name) : "الدور عند " + esc(p.name) + (p.kind === "ai" ? " (كمبيوتر)" : "")) + "</div>";
      if (p.inJail && dec.kind === "roll") {
        html += '<p class="act-sub">أنت في الموقف (محاولة ' + arNum(p.jailTurns + 1) + ' من ٣): ادفع الغرامة، أو استخدم بطاقة خروج، أو ارمِ واطلب دبلاً. أثناء الموقف تقبض الإيجار وتدير وتتاجر.</p>';
      } else if (dec.kind === "roll") {
        html += '<p class="act-sub">قبل الرمي تقدر تبني وترهن وتقترض وتتاجر من لوحة الإدارة تحت. الدبل يعطيك رمية إضافية، وثلاثة دبلات متتالية للموقف.</p>';
      }
      if (can) {
        html += '<div class="big-actions">';
        if (dec.kind === "roll") {
          if (p.inJail && hasLegal(p.id, "payJail"))
            html += '<button type="button" class="btn gold" data-a="act" data-type="payJail" data-pid="' + p.id + '">ادفع غرامة ' + money(V.settings.jailFee) + " واخرج</button>";
          if (p.inJail && hasLegal(p.id, "useJailCard"))
            html += '<button type="button" class="btn teal" data-a="act" data-type="useJailCard" data-pid="' + p.id + '">استخدم بطاقة الخروج</button>';
          html += '<button type="button" class="btn" data-a="act" data-type="roll" data-pid="' + p.id + '">🎲 ارمِ النرد</button>';
        } else {
          html += '<button type="button" class="btn" data-a="act" data-type="endTurn" data-pid="' + p.id + '">إنهاء الدور</button>';
        }
        html += "</div>";
        if (hasLegal(p.id, "resign"))
          html += '<div style="margin-top:10px"><button type="button" class="mini-btn danger" data-a="confirm" data-v="resign:' + p.id + '">انسحاب (إفلاس للبنك ومزاد على أراضيك)</button></div>';
      } else html += '<p class="act-sub">ننتظر ' + esc(p.name) + "…</p>";
    }
    else if (dec.kind === "buy") {
      var bp = playerById(pend.pid), t = D.TILES[pend.tile];
      html += '<div class="act-title">' + esc(bp.name) + " وقف على " + esc(t.name) + "</div>" + propCardHtml(pend.tile);
      if (controllable(bp.id)) {
        var canPay = bp.cash >= t.price;
        html += '<p class="act-sub">نقدك ' + money(bp.cash) + (canPay ? "" : " — لا يكفي: ارهن أو اقترض من الإدارة، أو ارفض وادخل المزاد") +
          ". الرفض يفتح مزاداً فورياً يشارك فيه الجميع.</p>" +
          '<div class="big-actions"><button type="button" class="btn" data-a="act" data-type="buy" data-pid="' + bp.id + '"' +
          (canPay ? "" : " disabled") + ">اشترِ بـ" + money(t.price) + "</button>" +
          '<button type="button" class="btn ghost dark" data-a="act" data-type="decline" data-pid="' + bp.id + '">رفض — إلى المزاد</button></div>';
      } else html += '<p class="act-sub">ننتظر قرار الشراء من ' + esc(bp.name) + "…</p>";
    }
    else if (dec.kind === "auction") {
      var at = D.TILES[pend.tile], min = pend.bid === 0 ? 100 : pend.bid + 50;
      html += '<div class="act-title">🔨 مزاد ' + esc(at.name) + " (سعرها " + money(at.price) + ")</div>" +
        '<p class="act-sub">يبدأ من ١٠٠ وبزيادات ٥٠ على الأقل، والمزايدة لا تتجاوز نقدك. من انسحب لا يعود، وصاحب أعلى مزايدة لا ينسحب.' +
        (role === "host" ? " مهلة ٤٥ ثانية تتجدد مع كل مزايدة." : "") + "</p>" +
        '<div class="auction-list">' + pend.participants.map(function (id) {
          var pp = playerById(id);
          return '<div class="auction-row' + (pend.high === id ? " high" : "") + (pend.passed[id] ? " passed" : "") +
            '"><span>' + esc(pp.name) + (pp.kind === "ai" ? " (كمبيوتر)" : "") + "</span><span>" +
            (pend.passed[id] ? "انسحب" : pend.high === id ? "الأعلى: " + money(pend.bid) : "نقده " + money(pp.cash)) + "</span></div>";
        }).join("") + "</div>";
      if (mine.length) {
        if (!ui.bidBy || mine.indexOf(ui.bidBy) < 0) ui.bidBy = mine[0];
        var bidder = playerById(ui.bidBy);
        if (mine.length > 1)
          html += '<div class="row" role="group" aria-label="من يزايد الآن">' + mine.map(function (id) {
            return '<button type="button" class="chip-btn dark" data-a="bid-by" data-v="' + id + '" aria-pressed="' +
              (ui.bidBy === id) + '">' + esc(playerById(id).name) + "</button>";
          }).join("") + "</div>";
        var amt = ui.bidAmt != null ? ui.bidAmt : min;
        html += '<label class="f">مزايدة ' + esc(bidder.name) + " (الأقل " + money(min) + "، نقده " + money(bidder.cash) + ')</label>' +
          '<div class="stepper"><button type="button" data-a="bid-step" data-v="-50" aria-label="إنقاص المزايدة">−</button>' +
          '<input type="number" id="bidAmt" value="' + amt + '" min="' + min + '" step="50" inputmode="numeric" aria-label="مبلغ المزايدة">' +
          '<button type="button" data-a="bid-step" data-v="50" aria-label="زيادة المزايدة">+</button></div>' +
          '<div class="big-actions" style="margin-top:10px">' +
          '<button type="button" class="btn" data-a="bid" data-remote-first' + (bidder.cash < min ? " disabled" : "") + ">زايد</button>" +
          '<button type="button" class="btn ghost dark" data-a="act" data-type="passAuction" data-pid="' + bidder.id + '">انسحاب من المزاد</button></div>';
      } else html += '<p class="act-sub">المزاد جارٍ بين بقية اللاعبين…</p>';
    }
    else if (dec.kind === "debt") {
      var q = pend.queue[0], dp = playerById(q.from);
      var toTxt = q.to ? playerById(q.to).name : "البنك";
      html += '<div class="act-title">💸 دين على ' + esc(dp.name) + ": " + money(q.amount) + " لـ" + esc(toTxt) + "</div>" +
        '<p class="act-sub">نقده ' + money(dp.cash) + ". اجمع المال ببيع المباني أو الرهن أو القرض أو المتاجرة من لوحة الإدارة، ثم ادفع — أو أعلن الإفلاس." +
        (pend.queue.length > 1 ? " وبعده " + arNum(pend.queue.length - 1) + " دفعة أخرى بالترتيب." : "") + "</p>";
      if (controllable(dp.id)) {
        html += '<div class="big-actions"><button type="button" class="btn" data-a="act" data-type="payDebt" data-pid="' + dp.id + '"' + (dp.cash >= q.amount ? "" : " disabled") + ">ادفع " + money(q.amount) + "</button>" +
          '<button type="button" class="btn danger" data-a="confirm" data-v="bankrupt:' + dp.id + '">إعلان الإفلاس</button></div>';
      } else html += '<p class="act-sub">ننتظر ' + esc(dp.name) + " يجمع المال أو يفلس…</p>";
    }
    else if (dec.kind === "trade") {
      var from = playerById(pend.from), to = playerById(pend.to);
      html += '<div class="act-title">🤝 عرض تداول من ' + esc(from.name) + " إلى " + esc(to.name) + "</div>" +
        '<div class="trade-cols"><div class="trade-col"><h4>' + esc(from.name) + " يعطي</h4><p>" + esc(bundleHtml(pend.give)) +
        '</p></div><div class="trade-col"><h4>' + esc(to.name) + " يعطي بالمقابل</h4><p>" + esc(bundleHtml(pend.get)) + "</p></div></div>" +
        '<p class="act-sub">الأراضي المرهونة تبقى مرهونة ويدفع مستلمها رسم نقل ١٠٪ من قيمة رهنها للبنك.' +
        (role === "host" ? " مهلة الرد ٦٠ ثانية." : "") + "</p>";
      if (controllable(to.id))
        html += '<div class="big-actions"><button type="button" class="btn" data-a="act" data-type="tradeAccept" data-pid="' + to.id + '">قبول التداول</button><button type="button" class="btn ghost dark" data-a="act" data-type="tradeReject" data-pid="' +
          to.id + '">رفض</button></div>';
      else if (controllable(from.id))
        html += '<div class="big-actions"><button type="button" class="btn ghost dark" data-a="act" data-type="tradeCancel" data-pid="' +
          from.id + '">إلغاء عرضي</button></div><p class="act-sub">ننتظر رد ' + esc(to.name) + "…</p>";
      else html += '<p class="act-sub">ننتظر رد ' + esc(to.name) + "…</p>";
    }
    if (ui.confirm) html += confirmHtml();
    return html + "</section>";
  }
  function confirmHtml() {
    var parts = ui.confirm.split(":"), kind = parts[0], pid = parts[1];
    var p = pid ? playerById(pid) : null;
    var txt = kind === "resign" ? "انسحاب " + (p ? p.name : "") + "؟ يفلس للبنك وتُطرح أراضيه في مزادات متتابعة."
      : kind === "bankrupt" ? "إعلان إفلاس " + (p ? p.name : "") + "؟ تنتقل أصوله للدائن أو تُطرح للبنك، ويخرج من المباراة."
      : kind === "leave" ? "مغادرة هذه المباراة؟" : "متأكد؟";
    return '<div class="err" role="alertdialog" aria-label="تأكيد"><p style="margin:0 0 10px">' + esc(txt) + "</p>" +
      '<div class="row"><button type="button" class="btn danger small" data-a="confirm-yes">نعم، متأكد</button>' +
      '<button type="button" class="btn ghost small" data-a="confirm-no">تراجع</button></div></div>';
  }

  /* ---------- لوحة الإدارة: بناء/رهن/قرض/متاجرة ---------- */
  function manageHtml() {
    var pid = manageActor();
    if (!pid) return "";
    var p = playerById(pid), acts = legal(pid);
    function actFor(type, tile) {
      return acts.filter(function (a) { return a.type === type && a.tile === tile; })[0];
    }
    var tabs = [["props", "عقاراتي"], ["loan", "القرض"], ["trade", "متاجرة"]];
    var html = '<section class="card"><h2>إدارة ' + esc(p.name) + " · نقده " + money(p.cash) + "</h2>" +
      '<div class="tabs" role="group" aria-label="أقسام الإدارة">' + tabs.map(function (t) {
        return '<button type="button" data-a="tab" data-v="' + t[0] + '" aria-pressed="' + (ui.tab === t[0]) + '">' + t[1] + "</button>";
      }).join("") + "</div>";
    if (ui.tab === "props") {
      var owned = M.ownedTiles(V, pid);
      if (!owned.length) html += '<p class="act-sub">لسا ما عندك أراضٍ — اشترِ أو زايد أولاً.</p>';
      html += owned.map(function (i) {
        var t = D.TILES[i], pr = V.props[i];
        var rent = M.rentFor(V, i, V.dice ? V.dice[0] + V.dice[1] : 7, 1);
        var btns = "";
        var b = actFor("build", i);
        if (b) btns += '<button type="button" class="mini-btn" data-a="act" data-type="build" data-pid="' + pid + '" data-tile="' + i + '">' +
          (pr.houses === 4 ? "ابنِ فندقاً" : "ابنِ بيتاً") + " (" + money(b.cost) + ")</button>";
        if (actFor("sellBuilding", i))
          btns += '<button type="button" class="mini-btn warn" data-a="act" data-type="sellBuilding" data-pid="' + pid + '" data-tile="' + i + '">بِع مبنى</button>';
        var mg = actFor("mortgage", i);
        if (mg) btns += '<button type="button" class="mini-btn warn" data-a="act" data-type="mortgage" data-pid="' + pid + '" data-tile="' + i + '">رهن (+' + money(mg.amount) + ")</button>";
        var um = actFor("unmortgage", i);
        if (um) btns += '<button type="button" class="mini-btn" data-a="act" data-type="unmortgage" data-pid="' + pid + '" data-tile="' + i + '"' +
          (um.canPay ? "" : " disabled") + ">فكّ الرهن (" + money(um.cost) + ")</button>";
        return '<div class="own-row"><span class="sw" style="background:' + (t.group ? D.GROUPS[t.group].color : "#177e89") + '"></span>' +
          '<span class="inf"><b>' + esc(t.name) + "</b><small>" +
          (pr.mortgaged ? "مرهونة — لا إيجار" : "الإيجار الآن " + money(rent)) +
          (pr.houses ? " · " + (pr.houses === 5 ? "فندق" : arNum(pr.houses) + " بيت") : "") +
          (t.group ? " · مجموعة " + D.GROUPS[t.group].name + (M.ownsGroup(V, pid, t.group) ? " (كاملة ✓)" : "") : "") +
          "</small></span>" + btns + "</div>";
      }).join("");
      html += '<p class="note dark">البناء يحتاج مجموعة لون كاملة غير مرهونة ويكون متوازناً (٤ بيوت ثم فندق). مخزون البنك: ' +
        arNum(V.housesLeft) + " بيت و" + arNum(V.hotelsLeft) + " فندق. الرهن بنصف السعر بعد بيع مباني المجموعة، وفكّه بالقيمة +١٠٪.</p>";
    }
    else if (ui.tab === "loan") {
      if (!V.settings.loansEnabled) html += '<p class="act-sub">القروض معطّلة في هذه المباراة.</p>';
      else if (p.loan) {
        html += '<p class="act-sub">عليك قرض رصيده <b>' + money(p.loan.balance) + "</b> (أصله " + money(p.loan.principal) +
          ")، مررت بباب الرياض " + arNum(p.loan.passes) + " مرة منذ أخذه. فائدة بسيطة ٨٪ لكل لفة بسقف ٢٥٪ من الأصل، مهلة لفتين ثم سماح لفة برسم تأخر ٥٪ ثم استحقاق إجباري. السداد المبكر بفائدة اللفات المنقضية فقط، وبعده فاصل لفة.</p>" +
          '<div class="stepper"><button type="button" data-a="repay-step" data-v="-500" aria-label="إنقاص السداد">−</button>' +
          '<input type="number" id="repayAmt" value="' + Math.min(ui.repayAmt, p.loan.balance) + '" step="100" min="1" inputmode="numeric" aria-label="مبلغ السداد">' +
          '<button type="button" data-a="repay-step" data-v="500" aria-label="زيادة السداد">+</button></div>' +
          '<div class="big-actions" style="margin-top:10px"><button type="button" class="btn teal" data-a="repay" data-pid="' + pid + '">سداد</button>' +
          '<button type="button" class="btn gold" data-a="repay-all" data-pid="' + pid + '"' +
          (p.cash >= p.loan.balance ? "" : " disabled") + ">سداد كامل " + money(p.loan.balance) + "</button></div>";
      } else {
        var lim = M.loanLimit(V, pid);
        if (p.laps < 1) html += '<p class="act-sub">لا قرض في أول لفة — أكمل لفة ومرّ بباب الرياض أولاً.</p>';
        else if (lim < 500) html += '<p class="act-sub">حدّ قرضك الآن أقل من ٥٠٠ ريال — الحد ٥٠٪ من غير المرهون + ٢٥٪ من المباني بسقف ٥٠٠٠، أو أنك في فاصل لفة بعد سداد سابق.</p>';
        else {
          if (ui.loanAmt > lim) ui.loanAmt = lim;
          html += '<p class="act-sub">حدّ قرضك الآن <b>' + money(lim) + "</b> بمضاعفات ٥٠٠. فائدة بسيطة ٨٪ لكل لفة بسقف ٢٥٪، مهلة لفتين + سماح لفة برسم تأخر ٥٪ ثم استحقاق إجباري. القرض يُخصم كاملاً من صافي ثروتك.</p>" +
            '<div class="stepper"><button type="button" data-a="loan-step" data-v="-500" aria-label="إنقاص القرض">−</button>' +
            '<input type="number" id="loanAmt" value="' + ui.loanAmt + '" step="500" min="500" max="' + lim + '" inputmode="numeric" aria-label="مبلغ القرض">' +
            '<button type="button" data-a="loan-step" data-v="500" aria-label="زيادة القرض">+</button></div>' +
            '<div class="big-actions" style="margin-top:10px"><button type="button" class="btn gold" data-a="take-loan" data-pid="' + pid + '">خذ القرض</button></div>';
        }
      }
    }
    else if (ui.tab === "trade") {
      var others = V.players.filter(function (x) { return x.alive && x.id !== pid; });
      if (!ui.trade || ui.trade.from !== pid || !others.some(function (x) { return x.id === ui.trade.to; }))
        ui.trade = { from: pid, to: others.length ? others[0].id : null, giveCash: 0, getCash: 0,
          giveTiles: {}, getTiles: {}, giveCards: 0, getCards: 0 };
      var tr = ui.trade, partner = playerById(tr.to);
      if (!partner) html += '<p class="act-sub">لا شريك متاجرة متاح.</p>';
      else {
        function tileChecks(ownerId, sel, side) {
          var tiles = M.ownedTiles(V, ownerId);
          if (!tiles.length) return '<p class="note dark">لا أراضٍ</p>';
          return tiles.map(function (i) {
            var t = D.TILES[i];
            var built = t.type === "street" && D.TILES.some(function (x) {
              return x.group === t.group && V.props[x.i].houses > 0; });
            return '<label class="check-row"><input type="checkbox" data-trade-tile="' + side + '" value="' + i + '"' +
              (sel[i] ? " checked" : "") + (built ? " disabled" : "") + "><span>" + esc(t.name) +
              (V.props[i].mortgaged ? " (مرهونة)" : "") + (built ? " — مجموعة مبنية، بِع المباني أولاً" : "") + "</span></label>";
          }).join("");
        }
        html += '<label class="f" for="tradeTo">تتاجر مع</label><select id="tradeTo">' +
          others.map(function (x) {
            return '<option value="' + x.id + '"' + (x.id === tr.to ? " selected" : "") + ">" + esc(x.name) +
              (x.kind === "ai" ? " (كمبيوتر)" : "") + " — نقده " + money(x.cash) + "</option>";
          }).join("") + "</select>" +
          '<div class="trade-cols" style="margin-top:12px">' +
          '<div class="trade-col"><h4>أنت تعطي</h4>' +
          '<label class="f" for="giveCash">نقد (عندك ' + money(p.cash) + ')</label><input type="number" id="giveCash" value="' + tr.giveCash + '" min="0" step="50" inputmode="numeric">' +
          tileChecks(pid, tr.giveTiles, "give") +
          (p.jailCards ? '<label class="check-row"><input type="checkbox" id="giveCards"' + (tr.giveCards ? " checked" : "") + "><span>بطاقة خروج من الموقف</span></label>" : "") +
          '</div><div class="trade-col"><h4>' + esc(partner.name) + " يعطيك</h4>" +
          '<label class="f" for="getCash">نقد (عنده ' + money(partner.cash) + ')</label><input type="number" id="getCash" value="' + tr.getCash + '" min="0" step="50" inputmode="numeric">' +
          tileChecks(partner.id, tr.getTiles, "get") +
          (partner.jailCards ? '<label class="check-row"><input type="checkbox" id="getCards"' + (tr.getCards ? " checked" : "") + "><span>بطاقة خروج من الموقف</span></label>" : "") +
          "</div></div>" +
          '<p class="note dark">العرض يجب أن يعطي ويأخذ شيئاً. الأرض المرهونة تبقى مرهونة ويدفع مستلمها رسم نقل ١٠٪ من قيمة رهنها.</p>' +
          '<div class="big-actions"><button type="button" class="btn teal" data-a="trade-send" data-pid="' + pid + '">إرسال العرض إلى ' + esc(partner.name) + "</button></div>";
      }
    }
    return html + "</section>";
  }

  function logHtml() {
    var items = V.log.slice(-40).reverse();
    return '<section class="card"><h2>سجل المباراة</h2><div class="log-list">' + items.map(function (e) {
      var hot = ["jail", "bankrupt", "debt", "rentDue"].indexOf(e.type) >= 0;
      var good = ["buy", "auctionWin", "salary", "build", "gameover"].indexOf(e.type) >= 0;
      return '<div class="log-item' + (hot ? " hot" : good ? " good" : "") + '">' + esc(e.msg) + "</div>";
    }).join("") + "</div></section>";
  }
  function gameOverHtml() {
    if (V.phase !== "gameover") return "";
    var winners = (V.winners || []).map(function (id) { return playerById(id).name; }).join(" و");
    return '<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-label="نتيجة المباراة">' +
      "<h2>🏆 " + esc(winners) + (V.winners && V.winners.length > 1 ? " — فوز مشترك!" : " يفوز!") + "</h2>" +
      '<p class="note dark">' + esc(V.endReason === "timer" ? "انتهى المؤقّت وحُسمت بصافي الثروة." :
        V.endReason === "rounds" ? "انتهت الجولات وحُسمت بصافي الثروة." : "آخر باقٍ غير مفلس.") + "</p>" +
      (V.standings || []).map(function (s, i) {
        var p = playerById(s.id), idx = V.players.indexOf(p);
        return '<div class="stand-row' + (V.winners.indexOf(s.id) >= 0 ? " win" : "") + '">' +
          '<span class="tk">' + tokenSvg(p.token, PLAYER_COLORS[idx]) + '</span><span class="inf"><b>' +
          arNum(i + 1) + ". " + esc(p.name) + "</b><br><small>صافي الثروة " + money(s.netWorth) + " · نقد " + money(s.cash) +
          " · أراضٍ " + arNum(s.tiles) + " · مجموعات كاملة " + arNum(s.groups) + "</small></span></div>";
      }).join("") +
      '<div class="row" style="margin-top:16px">' +
      (role !== "phone" ? '<button type="button" class="btn" data-a="play-again" data-remote-first>مباراة جديدة</button>' : "") +
      '<a class="btn ghost dark" href="index.html" style="text-decoration:none">كل الألعاب</a>' +
      '<button type="button" class="btn ghost dark" data-a="go-home">شاشة اللعبة الرئيسية</button></div></div></div>';
  }
  function renderGame() {
    if (!V) { app.innerHTML = '<p class="note" style="text-align:center;padding:40px">جاري تحميل المباراة…</p>'; return; }
    var dec = decision();
    var actorId = dec.ids.filter(controllable)[0];
    var passBanner = "";
    if (role === "local" && V.phase !== "gameover" && actorId && ui.lastActor !== actorId) {
      passBanner = '<div class="pass-banner">📱 سلّموا الجهاز إلى ' + esc(playerById(actorId).name) + "</div>";
    }
    if (actorId) ui.lastActor = actorId;
    var head = '<div class="game-head"><h1>مونوبولي الرياض</h1>' +
      '<span class="head-pill" id="timerPill">' + esc(timerText()) + "</span>" +
      (role === "host" ? '<span class="head-pill">غرفة ' + roomCode + " · " + esc(connText()) + "</span>" : "") +
      (role === "phone" ? '<span class="head-pill">غرفة ' + esc(roomCode) + " · " + esc(connText()) + "</span>" : "") +
      (V.settings.loansEnabled ? "" : '<span class="head-pill warn">القروض معطّلة</span>') +
      '<span class="grow"></span>' +
      (role === "host" ? '<button type="button" class="chip-btn" data-a="show-qr">QR الدعوة</button>' : "") +
      '<button type="button" class="chip-btn" data-a="confirm" data-v="leave">مغادرة</button></div>';
    var qrModal = ui.confirm === "qr"
      ? '<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-label="دعوة الغرفة" style="text-align:center">' +
        "<h2>غرفة " + roomCode + "</h2>" + (invite ? '<div class="qr-box">' + NET.qrSvg(invite) + "</div>" : "") +
        '<p class="note dark">' + esc(NET.encLabel(roomKey, roomFp)) + "</p>" +
        '<div class="row" style="justify-content:center"><button type="button" class="btn ghost dark" data-a="copy-invite">نسخ رابط الدعوة</button>' +
        '<button type="button" class="btn" data-a="confirm-no">إغلاق</button></div></div></div>' : "";
    var inspectModal = ui.inspect != null && ui.inspectModal
      ? '<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-label="تفاصيل خانة">' +
        propCardHtml(ui.inspect) +
        '<div class="row"><button type="button" class="btn" data-a="inspect-close" data-remote-first>إغلاق</button></div></div></div>' : "";
    var cardHtml = ui.cardShown
      ? '<div class="card-reveal ' + ui.cardShown.deck + '" role="alertdialog" aria-label="بطاقة مسحوبة"><h3>' +
        (ui.cardShown.deck === "chance" ? "⭐ فرصة الطريق" : "🏛 بطاقة المجلس") + " — " +
        esc(playerById(ui.cardShown.actor) ? playerById(ui.cardShown.actor).name : "") + "</h3><p>" +
        esc(ui.cardShown.text) + '</p><button type="button" class="btn small" data-a="card-close">تمام</button></div>' : "";
    app.innerHTML = head + passBanner +
      '<div class="game-grid"><section>' + boardHtml() + '</section><aside class="side">' +
      playersHtml() + actionHtml() + manageHtml() + logHtml() + "</aside></div>" +
      cardHtml + inspectModal + qrModal + gameOverHtml();
    bindBoardDrag();
  }
  function bindBoardDrag() {
    var el = document.getElementById("board3d");
    if (!el) return;
    var start = null, moved = false;
    el.addEventListener("pointerdown", function (e) {
      start = { x: e.clientX, y: e.clientY, tilt: ui.tilt, rot: ui.rot }; moved = false;
    });
    el.addEventListener("pointermove", function (e) {
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 8) moved = true;
      if (!moved) return;
      ui.flat = false;
      ui.rot = Math.max(-40, Math.min(40, start.rot + dx / 6));
      ui.tilt = Math.max(0, Math.min(55, start.tilt + dy / 6));
      el.classList.add("dragging"); el.classList.remove("flat");
      el.style.setProperty("--tilt", ui.tilt + "deg");
      el.style.setProperty("--rot", ui.rot + "deg");
    });
    el.addEventListener("pointerup", function () {
      if (moved) { el.dataset.dragged = "1"; setTimeout(function () { delete el.dataset.dragged; }, 60); }
      start = null; el.classList.remove("dragging");
    });
    el.addEventListener("pointercancel", function () { start = null; });
  }

  /* ---------- الأحداث ---------- */
  function freeLocalToken() {
    var taken = localSeats.map(function (s) { return s.token; });
    var t = D.TOKENS.filter(function (x) { return taken.indexOf(x.id) < 0; })[0];
    return t ? t.id : D.TOKENS[localSeats.length % 8].id;
  }
  function numInput(id, fb) {
    var el = document.getElementById(id);
    var v = el ? parseInt(el.value, 10) : NaN;
    return isFinite(v) ? v : fb;
  }
  document.addEventListener("click", function (e) {
    var tileEl = e.target.closest ? e.target.closest("[data-tile]") : null;
    var btn = e.target.closest ? e.target.closest("[data-a]") : null;
    if (tileEl && !btn) {
      var board = document.getElementById("board3d");
      if (board && board.dataset.dragged) return;
      ui.inspect = +tileEl.getAttribute("data-tile"); ui.inspectModal = true; snd("tap"); render();
      return;
    }
    if (!btn) return;
    var a = btn.getAttribute("data-a"), v = btn.getAttribute("data-v"), i = +btn.getAttribute("data-i");
    snd("tap");
    switch (a) {
      case "go-home": leaveToHome(); break;
      case "go-local": screen = "local"; ui.err = ""; render(); break;
      case "go-host": createRoom(null); break;
      case "go-join": screen = "join"; ui.err = ""; render(); break;
      case "resume-local": {
        var sl = savedLocal();
        if (sl) {
          try {
            var st = M.deserialize(sl.state);
            startLocalGame(st.players.map(function (p) { return { name: p.name, kind: p.kind, token: p.token }; }), st);
          } catch (err) { toast("الحفظ المحلي تالف — ابدأ مباراة جديدة"); localStorage.removeItem("mono_local_v1"); render(); }
        }
        break;
      }
      case "resume-host": { var sh = savedHost(); if (sh) createRoom(sh); break; }
      case "set-end":
        if (v === "last" || v === "majlis") settings.endMode = v;
        else { settings.endMode = "timer"; settings.minutes = +v.replace("timer", ""); }
        render(); if (role === "host") { hostBroadcast(); persist(); }
        break;
      case "set-loans":
        settings.loans = !settings.loans; render();
        if (role === "host") { hostBroadcast(); persist(); }
        break;
      case "local-token": localSeats[i].token = btn.getAttribute("data-token"); render(); break;
      case "local-del": localSeats.splice(i, 1); render(); break;
      case "local-add-human":
        localSeats.push({ name: "لاعب " + arNum(localSeats.length + 1), kind: "human", token: freeLocalToken() }); render(); break;
      case "local-add-ai": {
        var usedNames = localSeats.map(function (s) { return s.name; });
        var nm = D.AI_NAMES.filter(function (n) { return usedNames.indexOf(n) < 0; })[0] || "الكمبيوتر";
        localSeats.push({ name: nm, kind: "ai", token: freeLocalToken() }); render(); break;
      }
      case "local-start": {
        var names = localSeats.map(function (s) { return s.name.trim(); });
        if (names.some(function (n) { return !n; })) { ui.err = "كل لاعب يحتاج اسماً"; render(); break; }
        if (new Set(names).size !== names.length) { ui.err = "الأسماء مكررة — غيّروا واحداً منها"; render(); break; }
        if (!localSeats.some(function (s) { return s.kind === "human"; })) { ui.err = "يلزم بشر واحد على الأقل"; render(); break; }
        ui.err = ""; startLocalGame(localSeats.slice());
        break;
      }
      case "host-add-local": {
        var tk = freeToken();
        if (tk) seats.push({ kind: "local", name: "لاعب الشاشة", token: tk, present: true });
        hostBroadcast(); render(); persist(); break;
      }
      case "host-add-ai": {
        var tk2 = freeToken();
        var used2 = seats.map(function (s) { return s.name; });
        var nm2 = D.AI_NAMES.filter(function (n) { return used2.indexOf(n) < 0; })[0] || "الكمبيوتر";
        if (tk2) seats.push({ kind: "ai", name: nm2, token: tk2, present: true });
        hostBroadcast(); render(); persist(); break;
      }
      case "host-kick": {
        var kicked = seats[i];
        seats.splice(i, 1);
        if (kicked && kicked.kind === "phone" && kicked.pid) hostSend(kicked.pid, { t: "full", msg: "المضيف أزال مقعدك من الغرفة" });
        hostBroadcast(); render(); persist(); break;
      }
      case "host-start": {
        if (seats.length < 2) break;
        S = M.createGame({ seed: seedParam(), now: Date.now(), settings: engineSettings(),
          players: seats.map(function (s) {
            return { name: s.name, kind: s.kind === "ai" ? "ai" : "human", token: s.token };
          }) });
        afterStart(); hostBroadcast();
        break;
      }
      case "host-leave":
        seats.forEach(function (s) { if (s.kind === "phone" && s.pid) hostSend(s.pid, { t: "ended" }); });
        NET.destroyStoredKey();
        try { localStorage.removeItem("mono_host_v1"); } catch (e) {}
        leaveToHome(); break;
      case "host-convert": {
        if (!S) break;
        var p = S.players[i];
        p.kind = p.kind === "ai" ? "human" : "ai";
        seats[i].converted = p.kind === "ai";
        V = M.pub(S); hostBroadcast(); persist(); render(); scheduleAi();
        toast(p.kind === "ai" ? p.name + " صار كمبيوتر مؤقتاً" : "رجع مقعد " + p.name + " لجواله");
        break;
      }
      case "copy-invite":
        if (invite && navigator.clipboard) navigator.clipboard.writeText(invite).then(function () { toast("نُسخ رابط الدعوة"); });
        else toast(invite || "الرابط غير جاهز بعد");
        break;
      case "show-qr": ui.confirm = "qr"; render(); break;
      case "join-token": joinForm.token = btn.getAttribute("data-token"); render(); break;
      case "join-go": {
        joinForm.name = cleanName(($("#joinName") || {}).value, "لاعب");
        joinForm.invite = (($("#joinInvite") || {}).value || "").trim();
        joinForm.code = NET.normDigits((($("#joinCode") || {}).value || "").trim());
        try { localStorage.setItem("mono_me", JSON.stringify({ name: joinForm.name, token: joinForm.token })); } catch (e) {}
        var parsed = joinForm.invite ? NET.parseInvite(joinForm.invite) : null;
        if (joinForm.invite && !parsed) { ui.err = "رابط الدعوة غير مكتمل — الصقه كاملاً كما وصلك (فيه #k=…)"; render(); break; }
        if (parsed) { ui.err = ""; joinRoom(parsed.code, parsed.key); }
        else if (/^\d{4,8}$/.test(joinForm.code)) { ui.err = ""; joinRoom(joinForm.code, NET.keyFromHash()); }
        else { ui.err = "الصق رابط الدعوة كاملاً أو أدخل رمز الغرفة"; render(); }
        break;
      }
      case "lobby-token":
        if (net) net.send({ t: "lobbySet", name: seats[mySeat] ? seats[mySeat].name : joinForm.name, token: btn.getAttribute("data-token") });
        break;
      case "lobby-save": {
        var nm3 = cleanName(($("#lobbyName") || {}).value, joinForm.name);
        joinForm.name = nm3;
        try { localStorage.setItem("mono_me", JSON.stringify({ name: nm3, token: joinForm.token })); } catch (e) {}
        if (net) net.send({ t: "lobbySet", name: nm3, token: seats[mySeat] ? seats[mySeat].token : joinForm.token });
        break;
      }
      case "phone-leave":
        if (net) { try { net.send({ t: "leave" }); } catch (e) {} }
        leaveToHome(); break;
      case "act": {
        var action = { type: btn.getAttribute("data-type") };
        if (btn.getAttribute("data-tile") != null) action.tile = +btn.getAttribute("data-tile");
        sendAction(btn.getAttribute("data-pid"), action);
        break;
      }
      case "bid-by": ui.bidBy = v; ui.bidAmt = null; render(); break;
      case "bid-step": {
        var curAmt = numInput("bidAmt", 100);
        ui.bidAmt = Math.max(0, curAmt + (+v)); render(); break;
      }
      case "bid": {
        var amt = numInput("bidAmt", 0);
        sendAction(ui.bidBy, { type: "bid", amount: amt });
        break;
      }
      case "tab": ui.tab = v; render(); break;
      case "loan-step": ui.loanAmt = Math.max(500, numInput("loanAmt", 500) + (+v)); render(); break;
      case "take-loan": sendAction(btn.getAttribute("data-pid"), { type: "takeLoan", amount: numInput("loanAmt", ui.loanAmt) }); break;
      case "repay-step": ui.repayAmt = Math.max(1, numInput("repayAmt", 500) + (+v)); render(); break;
      case "repay": sendAction(btn.getAttribute("data-pid"), { type: "repayLoan", amount: numInput("repayAmt", ui.repayAmt) }); break;
      case "repay-all": {
        var rp = playerById(btn.getAttribute("data-pid"));
        if (rp && rp.loan) sendAction(rp.id, { type: "repayLoan", amount: rp.loan.balance });
        break;
      }
      case "trade-send": {
        var tr = ui.trade;
        if (!tr) break;
        var give = { cash: Math.max(0, numInput("giveCash", 0)),
          tiles: Object.keys(tr.giveTiles).filter(function (k) { return tr.giveTiles[k]; }).map(Number),
          jailCards: tr.giveCards ? 1 : 0 };
        var get = { cash: Math.max(0, numInput("getCash", 0)),
          tiles: Object.keys(tr.getTiles).filter(function (k) { return tr.getTiles[k]; }).map(Number),
          jailCards: tr.getCards ? 1 : 0 };
        var res = sendAction(btn.getAttribute("data-pid"), { type: "tradeOffer", to: tr.to, give: give, get: get });
        if (res.ok && role !== "phone") ui.trade = null;
        break;
      }
      case "confirm": ui.confirm = v; render(); break;
      case "confirm-no": ui.confirm = null; render(); break;
      case "confirm-yes": {
        var parts = (ui.confirm || "").split(":"), kind = parts[0], pid = parts[1];
        ui.confirm = null;
        if (kind === "resign") sendAction(pid, { type: "resign" });
        else if (kind === "bankrupt") sendAction(pid, { type: "bankrupt" });
        else if (kind === "leave") {
          if (role === "host") {
            seats.forEach(function (s) { if (s.kind === "phone" && s.pid) hostSend(s.pid, { t: "ended" }); });
            try { localStorage.removeItem("mono_host_v1"); } catch (e) {}
          }
          if (role === "phone" && net) { try { net.send({ t: "leave" }); } catch (e) {} }
          leaveToHome();
        } else render();
        break;
      }
      case "card-close": ui.cardShown = null; render(); break;
      case "inspect-close": ui.inspectModal = false; render(); break;
      case "view-flat": ui.flat = !ui.flat; render(); break;
      case "view-reset": ui.tilt = 34; ui.rot = 0; ui.flat = false; render(); break;
      case "play-again":
        if (role === "host") {
          S = null; V = null; screen = "hostLobby";
          seats.forEach(function (s) { s.converted = false; });
          hostBroadcast(); render(); persist();
        } else if (role === "local") { screen = "local"; render(); }
        break;
    }
  });
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (el.hasAttribute && el.hasAttribute("data-local-name")) {
      localSeats[+el.getAttribute("data-local-name")].name = el.value;
    } else if (el.hasAttribute && el.hasAttribute("data-local-kind")) {
      var idx = +el.getAttribute("data-local-kind");
      localSeats[idx].kind = el.value;
      if (el.value === "ai" && /^لاعب/.test(localSeats[idx].name)) {
        var used = localSeats.map(function (s) { return s.name; });
        localSeats[idx].name = D.AI_NAMES.filter(function (n) { return used.indexOf(n) < 0; })[0] || "الكمبيوتر";
      }
      render();
    } else if (el.id === "tradeTo" && ui.trade) {
      ui.trade.to = el.value; ui.trade.getTiles = {}; ui.trade.getCash = 0; ui.trade.getCards = 0; render();
    } else if (el.hasAttribute && el.hasAttribute("data-trade-tile") && ui.trade) {
      var side = el.getAttribute("data-trade-tile");
      ui.trade[side === "give" ? "giveTiles" : "getTiles"][el.value] = el.checked;
    } else if (el.id === "giveCards" && ui.trade) ui.trade.giveCards = el.checked ? 1 : 0;
    else if (el.id === "getCards" && ui.trade) ui.trade.getCards = el.checked ? 1 : 0;
  });
  document.addEventListener("input", function (e) {
    var el = e.target;
    if (el.hasAttribute && el.hasAttribute("data-view")) {
      var k = el.getAttribute("data-view");
      ui[k] = +el.value; ui.flat = false;
      var board = document.getElementById("board3d");
      if (board) {
        board.classList.remove("flat");
        board.style.setProperty("--tilt", ui.tilt + "deg");
        board.style.setProperty("--rot", ui.rot + "deg");
      }
    } else if (el.hasAttribute && el.hasAttribute("data-local-name")) {
      localSeats[+el.getAttribute("data-local-name")].name = el.value;
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (screen !== "game" || !V) return;
    var k = e.key.toLowerCase();
    if (k === "escape") { ui.inspectModal = false; ui.cardShown = null; ui.confirm = null; render(); return; }
    var dec = decision(), mine = dec.ids.filter(controllable);
    if (!mine.length) return;
    if (k === "r" && dec.kind === "roll") sendAction(mine[0], { type: "roll" });
    else if (k === "e" && dec.kind === "end") sendAction(mine[0], { type: "endTurn" });
    else if (k === "b" && dec.kind === "buy") sendAction(mine[0], { type: "buy" });
  });

  /* ---------- تهيئة من الرابط ---------- */
  (function init() {
    var room = params.get("room");
    if (room) {
      joinForm.code = NET.normDigits(room);
      screen = "join";
      /* مسح QR يفتح الرابط كاملاً: ندخل مباشرة بعد تأكيد الاسم إن كان محفوظاً،
         وإلا نعرض نموذج الاسم/القطعة والرمز معبّأ */
      if (joinForm.name) { joinRoom(joinForm.code, NET.keyFromHash()); return; }
    }
    render();
  })();

  /* خطاف اختبار (يعمل فقط مع ?test=1): حقن حالة محرك جاهزة لسيناريوهات الواجهة */
  if (params.get("test") === "1") {
    window.MONO_TEST = {
      state: function () { return V; },
      fullState: function () { return S; },
      role: function () { return role; },
      screen: function () { return screen; },
      seats: function () { return seats; },
      code: function () { return roomCode; },
      invite: function () { return invite; },
      mySeat: function () { return mySeat; },
      loadLocal: function (stateJson, seatSpecs) {
        var st = M.deserialize(stateJson);
        startLocalGame(seatSpecs || st.players.map(function (p) {
          return { name: p.name, kind: p.kind, token: p.token };
        }), st);
      },
      act: function (pid, action) { return sendAction(pid, action); }
    };
  }
})();
