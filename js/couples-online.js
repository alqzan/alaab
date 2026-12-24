/* ألعاب Couples — كل واحد من جهازه: غرفة برمز وQR عبر طبقة WshNet (MQTT + WebRTC + نوافذ محلية).
   المضيف (منشئ الغرفة) هو المرجع؛ الضيف يرسل أفعاله ويستقبل حالة العرض.
   الإجابات السرية لا تُرسل للطرف الآخر قبل الكشف.
   الخصوصية: الغرفة مشفّرة وموقّعة طرف-لطرف افتراضياً (AES-GCM + ECDSA لكل
   جهاز، مفتاح عشوائي وبصمة مضيف في fragment رابط الدعوة/QR فقط، لا يصلان
   الوسيط، وقناة الوسيط مشتقة من المفتاح لا من رمز الغرفة). الدخول بالرمز
   وحده بلا رابط = بلا مفتاح: لا يصل لغرفة مشفرة أصلاً، ويعمل فقط مع غرفة
   قديمة غير مشفرة ومع تحذير صريح. صدقاً: جهاز المضيف يحتفظ بحالة اللعبة
   كاملة بما فيها إجابات الضيف السرية قبل الكشف (هو المرجع) — التشفير يحمي
   من الوسيط والغرباء، لا من شريكك المضيف نفسه. مقعد الضيف مقفل عند أول
   انضمام: استبداله يحتاج موافقة صريحة من المضيف على الشاشة. */
(function () {
  "use strict";
  var D = window.COUPLES_DATA, LV = window.COUPLES_LEVELS || {};
  var app = document.getElementById("cpApp"), scoreEl = document.getElementById("cpScore");
  var params = new URLSearchParams(location.search);
  var me = null;          // 0 مضيف، 1 ضيف
  var net = null, guestPid = null, myPid = null;
  var S = null;           // حالة المضيف الكاملة
  var V = null;           // حالة العرض عند الضيف
  var myName = "", joined = false, connState = "connecting", lastStateJson = "";
  var roomKey = window.WshNet.keyFromHash(); // مفتاح الدعوة من #k=… إن فُتح الرابط كاملاً
  var hostFp = window.WshNet.fpFromHash();   // بصمة مفتاح المضيف من الدعوة (#f=…) عند الضيف
  var myFp = null;                            // بصمة هذا الجهاز حين يكون مضيفاً
  if (window.WshNet.identityReady) window.WshNet.identityReady.then(function (fp) { myFp = fp; if (me === 0 && S && S.phase === "lobby") render(); });
  var rejectNote = "";
  var pendingGuest = null;  // طلب استبدال مقعد الضيف بانتظار موافقة المضيف {pid,name}
  var seatToken = null;     // سر مقعد الضيف: يصدره المضيف داخل التشفير، يحفظه متصفح الضيف في sessionStorage فيرجع بعد تحديث الصفحة بلا موافقة يدوية
  var joinAttempts = [];    // طوابع محاولات انضمام بمعرّفات غريبة (حدّ إغراق)
  var guestSeenAt = 0;      // آخر نبض/فعل وصل المضيف من الشريك (مؤشر الحضور)
  var hostSeenAt = 0;       // آخر رد وصل الضيف من المضيف (مؤشر الحضور عند الضيف)
  var joinPhase = "";       // waiting | pending | full | joined — لتصعيد «جاري الدخول»
  var joinTimers = [], chalTick = null;
  function encText() {
    if (!roomKey) return "⚠️ غير مشفرة — دخلت بالرمز فقط بلا رابط الدعوة، فالوسيط يقدر يشوف الرسائل؛ وإذا كانت غرفة شريكك مشفّرة فلن تصله رسائلك: افتح رابط الدعوة كاملاً أو امسح QR";
    if (me === 1 && !hostFp) return "🔒 مشفّرة طرف-لطرف — لكن دعوتك قديمة بلا بصمة مضيف: ثبتنا مفتاح أول مضيف يرد (TOFU)؛ اطلب QR جديداً للتحقق الكامل";
    return "🔒 مشفّرة وموقّعة طرف-لطرف — الوسيط ما يقدر يقرأ رسائلكم ولا ينتحل أحدكم";
  }
  function connText() {
    var t = { online: "🟢 متصل", connecting: "🟡 جاري الاتصال…", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال تلقائياً…", offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، بنعيد المحاولة أول ما يرجع", local: "🟢 متصل (نوافذ محلية)" }[connState] || "🟡 جاري الاتصال…";
    return t + " · " + encText();
  }
  /* مؤشر حضور الشريك: نبض الضيف كل ٥ ثوانٍ يرد عليه المضيف بالحالة، فكل طرف
     يعرف آخر ظهور للثاني. أكثر من ١٢ ثانية بلا نبض = غالباً انقطع/أغلق الصفحة. */
  function presenceText() {
    var now = Date.now();
    if (me === 0) {
      if (!guestPid || !S || !S.names[1]) return "⚪ الشريك: ما دخل الغرفة بعد";
      var age = guestSeenAt ? Math.max(0, Math.floor((now - guestSeenAt) / 1000)) : 0;
      return age <= 12 ? "🟢 الشريك حاضر — آخر نبض قبل " + age + " ث"
                       : "🟡 الشريك ما يرد — آخر ظهور قبل " + age + " ث (يمكن انقطع أو أغلق الصفحة؛ ننتظره وما نكمل بدونه)";
    }
    if (me === 1) {
      if (!hostSeenAt) return "⚪ المضيف: ننتظر أول رد منه";
      var age2 = Math.max(0, Math.floor((now - hostSeenAt) / 1000));
      return age2 <= 12 ? "🟢 المضيف حاضر — آخر نبض قبل " + age2 + " ث"
                        : "🟡 المضيف ما يرد — آخر ظهور قبل " + age2 + " ث (يمكن انقطع أو أغلق الصفحة)";
    }
    return "";
  }
  function connLine() { return '<p class="cp-sub" id="cpConn">' + connText() + '</p><p class="cp-sub" id="cpPresence">' + esc(presenceText()) + '</p><p class="cp-sub" id="cpReject">' + esc(rejectNote) + "</p>"; }
  function paintConn() { // تحديث الحالة دون إعادة رسم (حتى لا يضيع نص يكتبه اللاعب)
    var c = document.getElementById("cpConn"); if (c) c.textContent = connText();
    var pr = document.getElementById("cpPresence"); if (pr) pr.textContent = presenceText();
    var r = document.getElementById("cpReject"); if (r) r.textContent = rejectNote;
  }
  setInterval(paintConn, 1000); // عدّاد «آخر ظهور» يمشي حتى لو ما وصلت رسائل
  function onReject(r) {
    var why = {
      plain: "وصلت محاولة دخول غير مشفرة (بالرمز وحده) وتم تجاهلها — شريكك لازم يفتح رابط الدعوة كاملاً أو يمسح QR.",
      impersonation: "وصلت رسالة منتحلة لمعرّف شريكك بمفتاح جهاز مختلف وتم تجاهلها.",
      "host-impersonation": "وصلت رسالة تنتحل المضيف بمفتاح لا يطابق بصمة الدعوة وتم تجاهلها.",
      replay: "وصلت رسالة معادة التشغيل وتم تجاهلها.",
      stale: "وصلت رسالة بطابع زمني قديم/منحرف وتم تجاهلها — تأكد أن ساعة الجهازين مضبوطة.",
      unsigned: "وصلت رسالة غير موقعة (نسخة قديمة؟) وتم تجاهلها — حدّثوا الصفحة عند الطرفين.",
      ratelimit: "محاولات انضمام كثيرة بسرعة — أوقفناها مؤقتاً."
    }[r && r.reason];
    rejectNote = "⚠️ " + (why || "وصلت رسالة بمفتاح خاطئ وتم تجاهلها — تأكد أن شريكك يستخدم رابط الدعوة نفسه.");
    paintConn();
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function code5() { var a = window.crypto && window.crypto.getRandomValues ? window.crypto.getRandomValues(new Uint32Array(1))[0] % 900000 : Math.floor(Math.random() * 900000); return String(100000 + a); }
  function qrSvg(text) { try { var q = window.qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 4, scalable: true }); } catch (e) { return ""; } }

  /* تركيبة المستويات موحّدة مع couples.js حرفياً (نفس البنوك لكل نوع):
     خفيف = الأساسي فقط. رومانسي = الأساسي + الرومانسي (guess/either/challenge
     ٤٨+١٨، talk ٥٥+٢٤). جريء = الجريء + الرومانسي بلا أساسي (guess/either/
     challenge ١٨+١٨، talk ٢٤+٢٤) — فالمستوى يغيّر guess فعلاً بالنمط و«ليلة كاملة». */
  function banks(level) {
    var b = { guess: D.guess.slice(), either: D.either.slice(), talk: D.talk.slice(), challenge: D.challenge.slice() };
    if ((level === "romantic" || level === "bold") && LV.romantic) {
      if (level === "romantic") {
        b.guess = b.guess.concat(LV.romantic.guess); b.either = b.either.concat(LV.romantic.either);
        b.talk = b.talk.concat(LV.romantic.talk); b.challenge = b.challenge.concat(LV.romantic.challenge);
      } else if (LV.bold) {
        b.guess = LV.bold.guess.concat(LV.romantic.guess); b.either = LV.bold.either.concat(LV.romantic.either);
        b.talk = LV.bold.talk.concat(LV.romantic.talk); b.challenge = LV.bold.challenge.concat(LV.romantic.challenge);
      }
    }
    return b;
  }
  function buildRounds(mode, len, level) {
    var b = banks(level);
    var pools = {
      // خيارات guess/either مخلوطة مثل جهاز واحد: ترتيب البنك ما يفضح شيئاً،
      // والطرفان يشوفان نفس الترتيب المخلوط، والإجابة السرية ما تُرسل قبل الكشف.
      guess: shuffle(b.guess).map(function (x) { return { kind: "guess", q: x[0], opts: shuffle(x[1]) }; }),
      either: shuffle(b.either).map(function (x) { return { kind: "either", opts: shuffle(x) }; }),
      talk: shuffle(b.talk).map(function (x) { return { kind: "talk", tag: x[0], q: x[1] }; }),
      challenge: shuffle(b.challenge).map(function (x) { return { kind: "challenge", q: x[0], secs: x[1] }; })
    };
    if (mode !== "mix") return pools[mode].slice(0, len);
    var order = ["guess", "either", "talk", "challenge"], out = [], i = 0;
    while (out.length < len && i < len * 6) { var k = order[i % 4]; if (pools[k].length) out.push(pools[k].shift()); i++; }
    return out;
  }

  /* ---------- شاشة الدخول ---------- */
  function home() {
    var room = params.get("room") || "";
    app.innerHTML =
      '<div class="cp-hero"><p class="cp-kicker">📱📱 كل واحد من جهازه</p><h1>ألعاب <span class="en">Couples</span></h1>' +
      "<p>واحد ينشئ الغرفة، والثاني يدخل برابط الدعوة أو QR. تجاوبون بنفس الوقت، وإجابتك ما تظهر لشريكك إلا وقت الكشف.</p></div>" +
      '<div class="cp-card"><h2>اسمك</h2>' +
      '<div class="cp-names" style="grid-template-columns:1fr"><div><label for="coName">الاسم</label>' +
      '<input id="coName" maxlength="20" placeholder="اسمك"></div></div>' +
      '<div class="cp-row"><button type="button" class="cp-btn" id="coCreate">💗 أنشئ غرفة</button></div>' +
      '<hr style="border:none;border-top:2px solid var(--cp-line);margin:22px 0">' +
      '<h2>عندك دعوة من شريكك؟</h2>' + (roomKey
        ? '<p class="cp-sub">غرفة <b dir="ltr">' + esc(room) + '</b> من رابط الدعوة المشفّر — الرقم للتعريف فقط، والدخول بالمفتاح اللي في الرابط.</p>'
        : '<div class="cp-names" style="grid-template-columns:1fr"><div><label for="coLink">الصق رابط الدعوة كاملاً (أو امسح QR من جهاز شريكك)</label>' +
          '<input id="coLink" dir="ltr" placeholder="https://…?room=123456#k=…" autocomplete="off"></div></div>') +
      '<div class="cp-row"><button type="button" class="cp-btn gold" id="coJoin">ادخل الغرفة ←</button>' +
      '<a class="cp-btn ghost" style="text-decoration:none" href="couples.html">جهاز واحد بدلًا من ذلك</a></div>' +
      '<p class="cp-sub">' + (roomKey ? "🔒 رابط دعوة مشفّر: مفتاح الغرفة في الرابط نفسه ولا يصل أي وسيط — لا تشاركه إلا مع شريكك." : room ? "⚠️ هذا الرابط بلا مفتاح تشفير (رمز فقط): الغرفة بتكون غير مشفرة، وإذا أنشأ شريكك غرفة مشفّرة فلن تصله رسائلك — اطلب رابط الدعوة كاملاً أو QR." : "🔒 الغرفة الجديدة مشفّرة طرف-لطرف افتراضياً: المفتاح في رابط الدعوة/QR فقط ولا يصل الوسيط أبداً. الدخول بالرمز وحده بلا رابط يعني غرفة غير مشفرة (للغرف القديمة فقط).") + "</p></div>";
    document.getElementById("coCreate").onclick = function () {
      myName = document.getElementById("coName").value.trim() || "الأول";
      createRoom(code5());
    };
    document.getElementById("coJoin").onclick = function () {
      myName = document.getElementById("coName").value.trim() || "الثاني";
      if (roomKey) { joinRoom(params.get("room") || ""); return; }
      var inv = window.WshNet.parseInvite(document.getElementById("coLink").value);
      if (!inv) { alert("الصق رابط الدعوة كاملاً مثل ما وصلك (فيه #k=…) — الرمز وحده ما يكفي لغرفة مشفّرة"); return; }
      roomKey = inv.key; hostFp = inv.fp; joinRoom(inv.code);
    };
  }

  /* ---------- المضيف ---------- */
  function guestDisplayName(nm) { // أسماء متطابقة تُميَّز عند الطرفين: الضيف يصير «الاسم ٢»
    return S && nm && nm === S.names[0] ? nm + " ٢" : nm;
  }
  function createRoom(code) {
    roomKey = window.WshNet.newKey();
    if (!roomKey) { alert("متصفحك أو رابط الصفحة لا يدعم التشفير (يحتاج HTTPS أو localhost) — ما أنشأنا غرفة غير مشفرة بدون علمك."); return; }
    me = 0; guestSeenAt = 0; joinPhase = "";
    seatToken = window.WshNet.rid();
    S = { code: code, names: [myName, ""], phase: "lobby", mode: "mix", len: 10, level: "light",
          rounds: [], idx: 0, hearts: 0, pts: [0, 0], subject: 0, step: "", picks: [null, null], answers: [null, null] };
    net = window.WshNet.ns("couples").host(code, {
      key: roomKey, onReject: onReject,
      onMsg: function (pid, m) {
        if (!m) return;
        if (pid === guestPid) guestSeenAt = Date.now();
        if (m.t === "join") {
          var nm = guestDisplayName(String(m.name || "الثاني").slice(0, 20));
          if (guestPid === pid) { // نبض إعادة اتصال صاحب المقعد نفسه
            if (S.names[1] === nm) { sendGuest(); return; }
            S.names[1] = nm; sendGuest(); render(); return;
          }
          if (guestPid && m.seat && seatToken && window.WshNet.secretEq(String(m.seat), seatToken)) {
            // صاحب المقعد نفسه بعد تحديث صفحة/معرّف جديد: سر المقعد يثبته،
            // ويُدوَّر السر فوراً حتى لا يُعاد استعمال النسخة القديمة.
            guestPid = pid; guestSeenAt = Date.now(); seatToken = window.WshNet.rid();
            if (pendingGuest && pendingGuest.pid === pid) pendingGuest = null;
            sendGuest(); render(); return;
          }
          if (!guestPid) { // أول انضمام: المقعد يُقفل على هذا المعرّف/الجهاز
            guestPid = pid; guestSeenAt = Date.now(); S.names[1] = nm; S.guestReady = false;
            sendGuest(); render(); return;
          }
          /* مقعد مقفل: أي معرّف آخر (حتى في الردهة) لا يستبدل الضيف ولا يصفّر
             جاهزيته — يصير طلباً معلقاً بموافقة المضيف، وبحدّ محاولات. */
          var now = Date.now();
          joinAttempts = joinAttempts.filter(function (t) { return now - t < 60000; });
          if (joinAttempts.length >= 5) { net.send(pid, { t: "full" }); return; }
          if (!pendingGuest || pendingGuest.pid !== pid) { joinAttempts.push(now); pendingGuest = { pid: pid, name: nm }; render(); }
          net.send(pid, { t: "pending" });
        } else if (m.t === "act" && pid === guestPid) act(1, m.act, m.v);
      },
      onLeave: function (pid) { if (pid === guestPid) paintConn(); }, // مؤشر الحضور يبيّن الانقطاع وآخر ظهور، بلا إعادة رسم تمسح كتابة المضيف
      onStatus: function (st) { connState = st; paintConn(); if (S && S.phase === "lobby") render(); }
    });
    render();
  }
  function viewFor(player) {
    var r = S.rounds[S.idx] || null;
    var v = { phase: S.phase, names: S.names, mode: S.mode, level: S.level, len: S.len, guestReady: !!S.guestReady, idx: S.idx,
              total: S.rounds.length, maxHearts: S.maxHearts || 0, hearts: S.hearts, pts: S.pts, subject: S.subject, step: S.step,
              round: r, you: player,
              iPicked: S.picks[player] != null, otherPicked: S.picks[1 - player] != null,
              iAnswered: S.answers[player] != null, otherAnswered: S.answers[1 - player] != null };
    if (S.step === "reveal" || S.step === "rated") { v.picks = S.picks; v.answers = S.answers; }
    if (r && r.kind === "challenge") {
      v.chalDone = !!S.chalDone;
      // المتبقي من ساعة المضيف لحظة الإرسال: الضيف يبني موعده المحلي منه فما تفرق ساعة جهازه
      if (S.step === "do" && S.chalEndsAt) v.chalRemain = Math.max(0, S.chalEndsAt - Date.now());
    }
    return v;
  }
  function sendGuest() { if (net && guestPid) net.send(guestPid, { t: "state", v: viewFor(1), seat: seatToken }); }
  function sync() { sendGuest(); render(); }

  function startGame() {
    S.rounds = buildRounds(S.mode, S.len, S.level);
    S.idx = 0; S.hearts = 0; S.pts = [0, 0]; S.phase = "play"; S.kindCount = {}; S.maxHearts = S.rounds.reduce(function (a, r) { return a + roundWeight(r); }, 0);
    beginRound();
  }
  function roundWeight(r) { return (r.kind === "either" || r.kind === "talk") ? 2 : 1; }
  function beginRound() {
    var rk = S.rounds[S.idx].kind;
    S.kindCount = S.kindCount || {}; S.subject = (S.kindCount[rk] || 0) % 2; S.kindCount[rk] = (S.kindCount[rk] || 0) + 1; S.picks = [null, null]; S.answers = [null, null];
    var r = S.rounds[S.idx];
    S.step = r.kind === "guess" ? "secret" : r.kind === "challenge" ? "do" : "both";
    S.chalDone = false;
    S.chalEndsAt = r.kind === "challenge" ? Date.now() + r.secs * 1000 : 0; // مؤقت التحدي يبدأ عند المضيف ويُزامَن للضيف بالمتبقي
    sync();
  }
  /* جدول صلاحيات الإجراءات: كل فعل مربوط بنوع الجولة وخطوتها ودور فاعلها.
     أي فعل خارج الجدول يُرفض صامتاً — الضيف (أو مضيف يضغط بسرعة) لا يقدر
     يقفز خطوة، ولا يقيّم مرتين، ولا ينهي تحدياً لم يبدأ، ولا يتخطى من الكشف. */
  var PERMS = {
    ready:     { phase: "lobby", role: "guest" },
    pick:      { kinds: ["guess", "either"], steps: ["secret", "guess", "both"] },
    write:     { kinds: ["talk"], steps: ["both"] },
    rate:      { kinds: ["talk"], steps: ["reveal"] },
    done:      { kinds: ["challenge"], steps: ["do"] },
    skip:      { kinds: ["challenge"], steps: ["do"] },
    skipround: { steps: ["secret", "guess", "both", "do"] },
    next:      { steps: ["reveal", "rated"] }
  };
  function canAct(player, a) {
    var p = PERMS[a]; if (!p || !S) return false;
    if (p.phase) return S.phase === p.phase && (p.role !== "guest" || player === 1);
    if (S.phase !== "play") return false;
    var r = S.rounds[S.idx]; if (!r) return false;
    if (p.kinds && p.kinds.indexOf(r.kind) < 0) return false;
    if (p.steps && p.steps.indexOf(S.step) < 0) return false;
    if (a === "pick" && r.kind === "guess") {
      if (S.step === "secret" && player !== S.subject) return false;
      if (S.step === "guess" && player === S.subject) return false;
    }
    return true;
  }
  function advance() { // حارس تقدم: مؤشر الجولة لا يرجع ولا يقفز أكثر من خطوة
    S.lastAdvance = Date.now();
    S.idx = Math.min(S.idx + 1, S.rounds.length);
    if (S.idx >= S.rounds.length) { S.phase = "end"; sync(); } else beginRound();
  }
  function act(player, a, v) {
    if (!canAct(player, a)) return;
    if (a === "ready") { S.guestReady = true; sync(); return; }
    if ((a === "skipround" || a === "next") && Date.now() - (S.lastAdvance || 0) < 900) return;
    var r = S.rounds[S.idx]; if (!r) return;
    if (a === "skipround") { // تخطي جولة قبل حسمها يخرجها من مقام التوافق — ما يعاقب النسبة
      S.maxHearts = Math.max(0, (S.maxHearts || 0) - roundWeight(r)); advance(); return;
    }
    if (a === "next") { advance(); return; }
    if (r.kind === "guess") {
      if (S.step === "secret" && a === "pick" && player === S.subject && Number.isInteger(+v) && +v >= 0 && +v < r.opts.length) { S.picks[S.subject] = +v; S.step = "guess"; }
      else if (S.step === "guess" && a === "pick" && player === 1 - S.subject && Number.isInteger(+v) && +v >= 0 && +v < r.opts.length) {
        S.picks[player] = +v;
        if (+v === S.picks[S.subject]) { S.pts[player] += 2; S.hearts += 1; }
        S.step = "reveal";
      } else return;
    } else if (r.kind === "either") {
      if (S.step !== "both" || a !== "pick" || S.picks[player] != null || !Number.isInteger(+v) || !(+v >= 0 && +v < r.opts.length)) return;
      S.picks[player] = +v;
      if (S.picks[0] != null && S.picks[1] != null) {
        if (S.picks[0] === S.picks[1]) { S.hearts += 2; S.pts[0]++; S.pts[1]++; }
        S.step = "reveal";
      }
    } else if (r.kind === "talk") {
      if (S.step === "both" && a === "write" && S.answers[player] == null) {
        S.answers[player] = String(v || "🎙️ (بيقولها بصوت)").slice(0, 400);
        if (S.answers[0] != null && S.answers[1] != null) S.step = "reveal";
      } else if (S.step === "reveal" && a === "rate") { if (!Number.isInteger(+v) || +v < 0 || +v > 2) return; S.hearts += +v; S.step = "rated"; }
      else return;
      if (S.step === "rated") { /* زر التالي يظهر */ }
    } else if (r.kind === "challenge") {
      if (a === "done" && S.step === "do") { S.chalDone = true; S.hearts += 1; S.pts[0]++; S.pts[1]++; S.step = "reveal"; }
      else if (a === "skip" && S.step === "do") { S.chalDone = false; S.maxHearts = Math.max(0, (S.maxHearts || 0) - 1); S.step = "reveal"; }
      else return;
    }
    sync();
  }

  /* ---------- الضيف ---------- */
  function joinRoom(code) {
    me = 1; joined = false; hostSeenAt = 0; joinPhase = "waiting";
    /* معرّف جديد لكل تحميل صفحة عمداً: هوية الجهاز (ECDSA) تُولّد لكل تحميل
       ولا تُحفظ، والمضيف يربط المعرّف بأول مفتاح يظهر به — لو بقينا على معرّف
       محفوظ بعد تحديث الصفحة لرفضنا المضيف كمنتحلين للأبد. بالمعرّف الجديد
       يصير الرجوع طلب استبدال مقعد يوافق عليه المضيف، والحالة تُستعاد. */
    myPid = window.WshNet.newPid("cp");
    var seatKey = "cp_seat_" + code;
    var mySeat = null; try { mySeat = sessionStorage.getItem(seatKey); } catch (e) {}
    app.innerHTML = '<div class="cp-card cp-pass"><div class="big">💗</div><h2>جاري الدخول للغرفة ' + esc(code) + "…</h2>" +
      '<p class="cp-sub">إذا طوّلت، تأكد من الرمز وإن شريكك فاتح الغرفة' + (roomKey ? "." : " — وإن غرفته مشفّرة فلازم تفتح رابط الدعوة كاملاً.") + "</p>" + connLine() + "</div>";
    net = window.WshNet.ns("couples").join(code, myPid, {
      key: roomKey, hostFp: hostFp, onReject: onReject,
      onMsg: function (m) {
        if (!m) return;
        if (m.t === "full" || m.t === "pending") {
          hostSeenAt = Date.now(); joinPhase = m.t;
          if (!joined) app.innerHTML = '<div class="cp-card cp-pass"><div class="big">🔒</div><h2>' +
            (m.t === "full" ? "الغرفة ممتلئة ومقعد الشريك مقفل" : "طلبك عند المضيف — مقعد الشريك مشغول وينتظر موافقته") +
            '</h2><p class="cp-sub">إذا كنت الشريك فعلاً وتغيّر جهازك، اطلب من المضيف يوافق على الاستبدال من شاشته.</p>' + connLine() + "</div>";
          return;
        }
        if (m.t === "state") {
          hostSeenAt = Date.now(); joinPhase = "joined"; // نبض المضيف حتى لو الحالة ما تغيّرت
          if (m.seat) { mySeat = m.seat; try { sessionStorage.setItem(seatKey, m.seat); } catch (e) {} }
          var vj = Object.assign({}, m.v); delete vj.chalRemain; // المتبقي يتغيّر مع كل نبض: ما يعيد رسم شاشة التحدي ويمسح ضغطة
          var j = JSON.stringify(vj); if (j === lastStateJson) { joined = true; paintConn(); return; } lastStateJson = j; V = m.v; joined = true; render(); }
      },
      onStatus: function (st) { connState = st; paintConn(); }
    });
    var hello = function () { if (net) net.send({ t: "join", name: myName, seat: mySeat || undefined }); };
    hello();
    joinTimers.push(setInterval(function () { if (!joined) hello(); }, 2500));
    joinTimers.push(setInterval(hello, 5000)); // نبض حضور/إعادة اتصال: المضيف يرد بالحالة فيعرف الطرفان آخر ظهور
    /* تصعيد «جاري الدخول»: بعد ٢٠ ثانية بلا رد من المضيف ما نترك الشاشة معلّقة
       بصمت — رسالة واضحة بأسباب محتملة، والمحاولة تكمل بالخلفية. */
    joinTimers.push(setTimeout(function () {
      if (joined || joinPhase !== "waiting") return;
      app.innerHTML = '<div class="cp-card cp-pass"><div class="big">⏳</div><h2>طوّل الدخول للغرفة ' + esc(code) + ' — ولسه نحاول</h2>' +
        '<p class="cp-sub">ما وصلنا أي رد من المضيف من ٢٠ ثانية. تأكد من: رمز الغرفة (٦ أرقام) صحيح؟ شريكك فاتح الغرفة على جهازه الحين؟ ' +
        (roomKey ? "رابط الدعوة كامل ما انقصّ منه شي؟" : "أنت داخل بالرمز وحده بلا رابط دعوة — إذا غرفة شريكك مشفّرة (وهي الافتراضي) فلن تصله رسائلك أبداً: افتح رابط الدعوة كاملاً أو امسح QR من شاشته.") +
        '</p><p class="cp-sub">بنكمّل المحاولة تلقائياً كل كم ثانية، وأول ما يرد المضيف بتدخل على طول.</p>' + connLine() +
        '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="coRetryJoin">🔁 حاول الحين</button>' +
        '<a class="cp-btn ghost" style="text-decoration:none" href="couples.html">جهاز واحد بدلًا من ذلك</a></div></div>';
      var rb = document.getElementById("coRetryJoin");
      if (rb) rb.onclick = function () { hello(); rb.textContent = "⏳ أرسلنا طلب الدخول من جديد…"; };
    }, 20000));
  }
  function sendAct(a, v) {
    if (me === 0) act(0, a, v);
    else if (net) net.send({ t: "act", act: a, v: v });
  }

  /* ---------- العرض (مشترك) ---------- */
  function curView() { return me === 0 ? viewFor(0) : V; }
  function renderScore(v) {
    if (!v || v.phase === "lobby") { scoreEl.hidden = true; return; }
    scoreEl.hidden = false;
    scoreEl.innerHTML = "<span>💗 توافق: " + v.hearts + "</span><span>" + esc(v.names[0]) + ": " + v.pts[0] +
      "</span><span>" + esc(v.names[1]) + ": " + v.pts[1] + "</span>";
  }
  function pendingHtml() {
    if (me !== 0 || !pendingGuest) return "";
    return '<div class="cp-card" role="alert"><p class="cp-q">🔒 «' + esc(pendingGuest.name) + '» يطلب يدخل بدل شريكك الحالي (' +
      esc(S.names[1] || "—") + ') — المقعد مقفل وما يتبدل إلا بموافقتك.</p>' +
      '<div class="cp-row"><button type="button" class="cp-btn" id="coAcceptGuest">✅ وافق على الاستبدال</button>' +
      '<button type="button" class="cp-btn ghost" id="coRejectGuest">رفض</button></div></div>';
  }
  function bindPending() {
    var ac = document.getElementById("coAcceptGuest"), rj = document.getElementById("coRejectGuest");
    if (ac) ac.onclick = function () {
      if (!pendingGuest) return;
      guestPid = pendingGuest.pid; S.names[1] = pendingGuest.name; S.guestReady = false; pendingGuest = null;
      seatToken = window.WshNet.rid(); // سر جديد: جلسة الضيف السابق لا تستعيد المقعد
      sendGuest(); render();
    };
    if (rj) rj.onclick = function () {
      if (pendingGuest && net) net.send(pendingGuest.pid, { t: "full" });
      pendingGuest = null; render();
    };
  }
  function endRoom() { // إنهاء صريح: إغلاق القنوات وإتلاف مفتاح الغرفة من الذاكرة
    if (net) { try { net.destroy ? net.destroy() : net.close(); } catch (e) {} net = null; }
    joinTimers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); joinTimers = [];
    if (chalTick) { clearInterval(chalTick); chalTick = null; }
    roomKey = null; hostFp = null; guestPid = null; pendingGuest = null; seatToken = null; S = null; V = null; me = null; joined = false; lastStateJson = "";
    guestSeenAt = 0; hostSeenAt = 0; joinPhase = "";
    scoreEl.hidden = true;
    home();
  }
  function progress(v) {
    var pct = v.total ? Math.round(v.idx / v.total * 100) : 0;
    return connLine() + pendingHtml() + '<div class="cp-row" style="justify-content:space-between;margin-bottom:.4rem"><button type="button" class="cp-btn ghost" data-act="skipround" style="min-height:40px;padding:.35rem 1rem">تخطي هالجولة ⏭️</button></div>' +
      '<div class="cp-prog"><i style="width:' + pct + '%"></i></div><div class="cp-meta"><span>💞 Couples — جهازين</span><span>الجولة ' +
      Math.min(v.idx + 1, v.total) + " من " + v.total + "</span></div>";
  }
  function render() {
    if (chalTick) { clearInterval(chalTick); chalTick = null; }
    var v = curView(); if (!v) return;
    renderScore(v);
    if (v.phase === "lobby") return renderLobby(v);
    if (v.phase === "end") return renderEnd(v);
    var r = v.round, you = v.you, other = 1 - you;
    var h = progress(v) + '<div class="cp-card">';
    if (r.kind === "guess") {
      if (v.step === "secret") {
        h += you === v.subject
          ? '<span class="cp-tag">💘 سرّي — إجابتك أنت</span><p class="cp-q">' + esc(r.q) + '</p><div class="cp-opts">' +
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-v="' + i + '">' + esc(o) + "</button>"; }).join("") + "</div>"
          : '<div class="cp-pass"><div class="big">🤫</div><h2>' + esc(v.names[v.subject]) + " يجاوب سرًّا…</h2><p class=\"cp-sub\">بعدها دورك تخمّن إجابته.</p></div>";
      } else if (v.step === "guess") {
        h += you !== v.subject
          ? '<span class="cp-tag">💘 خمّن إجابة ' + esc(v.names[v.subject]) + '</span><p class="cp-q">' + esc(r.q) + '</p><div class="cp-opts">' +
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-v="' + i + '">' + esc(o) + "</button>"; }).join("") + "</div>"
          : '<div class="cp-pass"><div class="big">🎯</div><h2>' + esc(v.names[other]) + " يخمّن إجابتك…</h2><p class=\"cp-sub\">يعرفك زين؟ نشوف.</p></div>";
      } else {
        var ok = v.picks[other] === v.picks[v.subject] || v.picks[0] === v.picks[1];
        h += '<p class="cp-verdict">' + (ok ? "🎯 عرفها! قلب توافق 💗" : "🙈 ما عرفها هالمرة") + '</p><p class="cp-q" style="text-align:center">' + esc(r.q) + "</p>" +
          '<div class="cp-reveal"><div><b>' + esc(v.names[v.subject]) + " (الإجابة)</b><p>" + esc(r.opts[v.picks[v.subject]]) + "</p></div>" +
          "<div><b>" + esc(v.names[1 - v.subject]) + " (التخمين)</b><p>" + esc(r.opts[v.picks[1 - v.subject]]) + "</p></div></div>" + nextBtn();
      }
    } else if (r.kind === "either") {
      if (v.step === "both") {
        h += v.iPicked
          ? '<div class="cp-pass"><div class="big">⏳</div><h2>اخترت… ننتظر ' + esc(v.names[other]) + '</h2><p class="cp-sub">أول ما يختار تنكشف النتيجة عندكم الاثنين.</p></div>'
          : '<span class="cp-tag">⚖️ اختيارك سرّي</span><p class="cp-q" style="text-align:center">هذا… ولا ذاك؟</p><div class="cp-big">' +
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-v="' + i + '">' + esc(o) + "</button>"; }).join("") + "</div>";
      } else {
        var match = v.picks[0] === v.picks[1];
        h += '<p class="cp-verdict">' + (match ? "💗 تطابقتوا! +٢ توافق" : "🌗 اختلفتوا… سالفة حلوة") + '</p><div class="cp-reveal">' +
          "<div><b>" + esc(v.names[0]) + "</b><p>" + esc(r.opts[v.picks[0]]) + "</p></div>" +
          "<div><b>" + esc(v.names[1]) + "</b><p>" + esc(r.opts[v.picks[1]]) + "</p></div></div>" + nextBtn();
      }
    } else if (r.kind === "talk") {
      if (v.step === "both") {
        h += '<span class="cp-tag">💬 ' + esc(r.tag) + '</span><p class="cp-q">' + esc(r.q) + "</p>" +
          (v.iAnswered
            ? '<div class="cp-pass"><div class="big">⏳</div><h2>وصلت إجابتك… ننتظر ' + esc(v.names[other]) + "</h2></div>"
            : '<textarea class="cp-write" id="coWrite" maxlength="400" placeholder="اكتب إجابتك سرًّا…"></textarea>' +
              '<div class="cp-row"><button type="button" class="cp-btn" id="coSend">أرسل إجابتي</button>' +
              '<button type="button" class="cp-btn ghost" id="coVoice">🎙️ بقولها بصوت</button></div>');
      } else {
        h += '<span class="cp-tag">💬 ' + esc(r.tag) + '</span><p class="cp-q">' + esc(r.q) + '</p><div class="cp-reveal">' +
          "<div><b>" + esc(v.names[0]) + "</b><p>" + esc(v.answers[0]) + "</p></div>" +
          "<div><b>" + esc(v.names[1]) + "</b><p>" + esc(v.answers[1]) + "</p></div></div>";
        h += v.step === "reveal"
          ? '<p class="cp-sub" style="margin-top:14px">قيّموا قرب إجاباتكم (أول تقييم يُحسب):</p><div class="cp-row">' +
            '<button type="button" class="cp-btn" data-act="rate" data-v="2">💗 نفس الفكرة (+٢)</button>' +
            '<button type="button" class="cp-btn gold" data-act="rate" data-v="1">🌤️ قريبين (+١)</button>' +
            '<button type="button" class="cp-btn ghost" data-act="rate" data-v="0">🌗 مختلفين</button></div>'
          : nextBtn();
      }
    } else if (r.kind === "challenge") {
      h += '<span class="cp-tag">🎭 تحدي الثنائي — ' + r.secs + ' ثانية</span><p class="cp-q">' + esc(r.q) + "</p>";
      h += v.step === "do"
        ? '<div class="cp-timer" id="coTimer">' + Math.ceil((v.chalRemain != null ? v.chalRemain : r.secs * 1000) / 1000) + '</div>' +
          '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" data-act="done">✅ سويناها!</button>' +
          '<button type="button" class="cp-btn ghost" data-act="skip">تخطي</button></div>'
        : (v.chalDone ? '<p class="cp-verdict">💗 أحسنتم</p>'
                      : '<p class="cp-verdict">⏭️ تخطيتوا التحدي — ولا يهمكم، اللي بعدها أحلى</p>') + nextBtn();
    }
    app.innerHTML = h + "</div>";
    bindActs(); bindPending();
    var timerEl = document.getElementById("coTimer");
    if (timerEl && v.round && v.round.kind === "challenge" && v.step === "do") {
      // عدّاد فعلي عند الطرفين: الموعد مبني على متبقي المضيف (chalRemain) فالعدّ متزامن
      var deadline = Date.now() + (v.chalRemain != null ? v.chalRemain : v.round.secs * 1000);
      var tick = function () {
        var left = Math.ceil((deadline - Date.now()) / 1000);
        timerEl.textContent = left > 0 ? left : "⏰ خلص الوقت!";
        if (left <= 0 && chalTick) { clearInterval(chalTick); chalTick = null; }
      };
      tick(); chalTick = setInterval(tick, 250);
    }
    var send = document.getElementById("coSend");
    if (send) send.onclick = function () { sendAct("write", document.getElementById("coWrite").value.trim()); };
    var voice = document.getElementById("coVoice");
    if (voice) voice.onclick = function () { sendAct("write", "🎙️ (بيقولها بصوت)"); };
  }
  function nextBtn() {
    return '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" data-act="next">الجولة اللي بعدها ←</button></div>';
  }
  function bindActs() {
    app.querySelectorAll("[data-act]").forEach(function (b) {
      b.onclick = function () { sendAct(b.dataset.act, b.dataset.v != null ? +b.dataset.v : null); };
    });
  }
  function renderLobby(v) {
    if (me === 1) {
      var modeNames = { mix: "🌙 ليلة كاملة", guess: "💘 من يعرف الثاني", either: "⚖️ هذا ولا ذاك", talk: "💬 ذكريات وحوار", challenge: "🎭 تحديات" };
      var levelNames = { light: "🌤️ خفيف", romantic: "🌹 رومانسي", bold: "🔥 جريء (للبالغين)" };
      app.innerHTML = '<div class="cp-card cp-pass"><div class="big">💗</div><h2>أنت داخل غرفة ' + esc(v.names[0]) + "</h2>" +
        '<p class="cp-q">' + esc(modeNames[v.mode] || v.mode) + " · " + esc(levelNames[v.level] || v.level) + " · " + (v.len || 10) + " جولات</p>" +
        (v.guestReady
          ? '<p class="cp-sub">✅ أنت جاهز — ننتظر المضيف يبدأ. لو تغيّرت الإعدادات بنطلب جاهزيتك من جديد.</p>'
          : '<p class="cp-sub">راجع اللعبة والمستوى، وإذا مناسبك اضغط جاهز. تقدر تتخطى أي جولة أثناء اللعب.</p>' +
            '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="coReady">✅ جاهز، نبدأ</button></div>') +
        connLine() + "</div>";
      var rb = document.getElementById("coReady");
      if (rb) rb.onclick = function () { sendAct("ready"); };
      return;
    }
    var link = window.WshNet.invite(location.origin.replace(/^null$/, "file://") + location.pathname + "?room=" + S.code, roomKey, myFp);
    app.innerHTML =
      '<div class="cp-hero"><p class="cp-kicker">غرفتك جاهزة</p><h1 style="font-size:clamp(38px,8vw,64px)">غرفتكم <span class="en">' + S.code + "</span></h1>" +
      "<p>شريكك يدخل من جهازه بمسح QR أو فتح رابط الدعوة كاملاً (فيه مفتاح التشفير) — الرمز وحده ما يكفي، ولا تشارك الرابط إلا معه.</p></div>" +
      '<div class="cp-card"><div style="text-align:center;max-width:240px;margin:0 auto;background:#fff;padding:10px;border-radius:16px">' + qrSvg(link) + "</div>" + connLine() +
      '<p class="cp-sub" style="text-align:center;word-break:break-all">' + esc(link) + "</p>" + pendingHtml() +
      '<p class="cp-q" style="text-align:center">' + (S.names[1] ? "💗 " + esc(S.names[1]) + " دخل الغرفة!" : "⏳ ننتظر شريكك يدخل…") + "</p>" +
      '<div class="cp-len"><span>اللعبة:</span>' +
      [["mix", "🌙 ليلة كاملة"], ["guess", "💘 من يعرف الثاني"], ["either", "⚖️ هذا ولا ذاك"], ["talk", "💬 ذكريات وحوار"], ["challenge", "🎭 تحديات"]].map(function (m) {
        return '<button type="button" data-m="' + m[0] + '" aria-pressed="' + (S.mode === m[0]) + '">' + m[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="cp-len"><span>المستوى:</span>' +
      [["light", "🌤️ خفيف"], ["romantic", "🌹 رومانسي"], ["bold", "🔥 جريء"]].map(function (m) {
        return '<button type="button" data-l="' + m[0] + '" aria-pressed="' + (S.level === m[0]) + '">' + m[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="cp-len"><span>الطول:</span>' +
      [6, 10, 16].map(function (n) { return '<button type="button" data-n="' + n + '" aria-pressed="' + (S.len === n) + '">' + n + " جولات</button>"; }).join("") + "</div>" +
      '<div class="cp-row"><button type="button" class="cp-btn" id="coStart" ' + (S.names[1] && S.guestReady ? "" : "disabled") + ">▶ ابدأ السهرة</button></div>" +
      (S.names[1] && !S.guestReady ? '<p class="cp-sub">ننتظر شريكك يضغط «جاهز» بعد ما يشوف اللعبة والمستوى.</p>' : "") +
      '<div class="cp-row"><button type="button" class="cp-btn ghost" id="coEndRoom">🗑️ إنهاء الغرفة وإتلاف المفتاح</button></div></div>';
    app.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { S.mode = b.dataset.m; S.guestReady = false; sync(); }; });
    app.querySelectorAll("[data-l]").forEach(function (b) { b.onclick = function () { S.level = b.dataset.l; S.guestReady = false; sync(); }; });
    app.querySelectorAll("[data-n]").forEach(function (b) { b.onclick = function () { S.len = +b.dataset.n; S.guestReady = false; sync(); }; });
    var st = document.getElementById("coStart");
    if (st) st.onclick = function () { if (S.names[1] && S.guestReady) startGame(); };
    bindPending();
    var er = document.getElementById("coEndRoom");
    if (er) er.onclick = function () { if (confirm("إنهاء الغرفة وإتلاف مفتاحها؟ رابط الدعوة الحالي ما عاد يشتغل.")) endRoom(); };
  }
  function renderEnd(v) {
    var pct = v.maxHearts ? Math.round(v.hearts / v.maxHearts * 100) : null; // كل الجولات اتخطّت: ما فيه نسبة
    app.innerHTML = '<div class="cp-hero"><p class="cp-kicker">خلصت السهرة</p><h1>💞 توافقكم ' + v.hearts + " قلب" + (pct == null ? " (ما انلعبت جولة محسوبة)" : " (" + pct + "٪)") + "</h1></div>" +
      '<div class="cp-card cp-end">' + connLine() + '<div class="cp-stats"><span>' + esc(v.names[0]) + ": " + v.pts[0] + "</span><span>" +
      esc(v.names[1]) + ": " + v.pts[1] + '</span></div><div class="cp-row" style="justify-content:center">' +
      (me === 0 ? '<button type="button" class="cp-btn" id="coAgain">🔁 سهرة ثانية</button>' : '<p class="cp-sub">المضيف يقدر يبدأ سهرة ثانية — وبيطلب جاهزيتك من جديد قبلها.</p>') +
      '<a class="cp-btn ghost" style="text-decoration:none" href="couples.html">💞 قسم Couples</a>' +
      '<button type="button" class="cp-btn ghost" id="coEndRoom">🗑️ إنهاء وإتلاف المفتاح</button></div></div>';
    var ag = document.getElementById("coAgain");
    if (ag) ag.onclick = function () { S.phase = "lobby"; S.guestReady = false; S.step = ""; sync(); }; // سهرة ثانية = جاهزية جديدة من الشريك
    var er2 = document.getElementById("coEndRoom");
    if (er2) er2.onclick = function () { if (confirm("إنهاء الغرفة وإتلاف مفتاحها؟")) endRoom(); };
  }

  home();
})();
