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
  var deniedPids = {};      // معرّفات رفضها المضيف: نبضها التالي لا يعيدها لخانة الطلب
  var seatToken = null;     // سر مقعد الضيف: يصدره المضيف داخل التشفير، يحفظه متصفح الضيف في sessionStorage فيرجع بعد تحديث الصفحة بلا موافقة يدوية
  var joinAttempts = [];    // طوابع محاولات انضمام بمعرّفات غريبة (حدّ إغراق)
  var guestSeenAt = 0;      // آخر نبض/فعل وصل المضيف من الشريك (مؤشر الحضور)
  var hostSeenAt = 0;       // آخر رد وصل الضيف من المضيف (مؤشر الحضور عند الضيف)
  var joinPhase = "";       // waiting | pending | full | joined — لتصعيد «جاري الدخول»
  var joinTimers = [], chalTick = null;
  var currentCode = "";     // رمز الغرفة الحالية (لتنظيف المقعد/الرابط عند المغادرة)
  var hostAway = false;     // عند الضيف: المضيف غادر مؤقتاً وينتظر استكماله
  var partnerLeftNote = ""; // عند المضيف: الشريك غادر (المقعد محرَّر بموافقة للبديل)
  var pendingAct = null;    // آخر فعل للضيف لم تؤكده حالة بعد — يُعاد إرساله بنفس rid (المضيف idempotent)
  var guestSeatToken = null; // عند الضيف: سر مقعده الحالي (يُرفق بالمغادرة الصريحة ليثبتها قبل استعادة مقعده عند المضيف)
  var farewellGuestPid = null; // عند المضيف: آخر معرّف ضيف معروف لرسالة الوداع فقط — لا حضور ولا حالة قبل استعادة المقعد بسرّه
  var endingRoom = false;   // إنهاء للجميع جارٍ: لقطة الاستكمال أُبطلت فوراً ولا تُكتب من جديد أثناء الوداع
  var leavingMsg = null;    // رسالة الوداع الجارية: أي منضم أثناءها يتلقاها بدل حالة غرفة تنتهي/تُترك
  var hostEpoch = 0;        // جيل استضافة المضيف: مؤقتات جيل سابق (تدوير مفتاح) لا تمس غرفة مستعادة/جديدة
  var lastLocalTransitionAt = 0; // درع نقر مزدوج عبر الشاشات على هذا الجهاز (٣٠٠ms)
  var lastActAt = [0, 0];   // عند المضيف: آخر فعل مطبّق لكل لاعب (درع عبر الشاشات ولو تجاوز العميل درعه)
  var lastReadyNow = null;  // آخر قيمة guestReadyNow رُسمت بالردهة (لإعادة الرسم عند عبور الحضور)
  var homeNote = "";        // رسالة بعد مغادرة/إنهاء تظهر بشاشة الدخول
  /* تأكيد حضور لحظة البدء (2.06): النبض ≤١٢ث وحده لا يكفي — شريك أغلق
     تبويبه قبل ثانيتين نبضه لسه «حديث». عند طلب البدء يرسل المضيف nonce
     جديداً مربوطاً بإصدار الإعدادات واللعبة/المستوى/الطول الحالية وبمقعد
     الضيف وجيل الاستضافة، ولا انتقال للعب إلا برد مطابق خلال المهلة.
     رد قديم/مكرر/بإعدادات مختلفة يُرفض، وتغيير الإعدادات أثناء الانتظار
     يلغي التأكيد الجاري. */
  var PRESENCE_TIMEOUT_MS = 5000;
  var presenceCheck = null; // عند المضيف: {nonce,ver,mode,len,level,pid,epoch,at,timer}
  var presenceNote = "";    // عند المضيف: سبب فشل/إلغاء آخر تأكيد (يظهر بالردهة)
  var guestPresenceNote = "", guestPresenceNoteAt = 0; // عند الضيف: شرح طلب التأكيد الواصل
  var lastPresenceNonce = ""; // عند الضيف: آخر nonce رددنا عليه (لا رد مكرر لنفس الطلب)
  /* درع انتقال محلي: أول نقرة حساسة تختم وقتها، والثانية بعد ٤٠ms ولو على
     زر الشاشة الجديدة تحت الإصبع تُرفض ولا تستهلك الشاشة — المقصودة بعد
     ٣٠٠ms تشتغل. يشمل الإجابة/التخطي/الجوائز/التأكيد/الانتقال والبدء. */
  function claimLocalTransition() {
    var now = Date.now();
    if (now - lastLocalTransitionAt < 300) return false;
    lastLocalTransitionAt = now;
    return true;
  }
  var RESUME_KEY = "cp_host_resume_v1"; // لقطة استكمال المضيف (sessionStorage: تبويب واحد، لا دائمة)
  function encText() {
    if (!roomKey) return "⚠️ غير مشفرة — دخلت بالرمز فقط بلا رابط الدعوة، فالوسيط يقدر يشوف الرسائل؛ وإذا كانت غرفة شريكك مشفّرة فلن تصله رسائلك: افتح رابط الدعوة كاملاً أو امسح QR";
    if (me === 1 && !hostFp) return "🔒 مشفّرة طرف-لطرف — لكن دعوتك قديمة بلا بصمة مضيف: ثبتنا مفتاح أول مضيف يرد (TOFU)؛ اطلب QR جديداً للتحقق الكامل";
    return "🔒 مشفّرة وموقّعة طرف-لطرف — الوسيط ما يقدر يقرأ رسائلكم ولا ينتحل أحدكم";
  }
  /* حالة اتصال واحدة موحّدة (لا سطور متناقضة «متصل» + «الشريك ما يرد»):
     أولوية واحدة (2.04): تبادل بيانات فعلي حديث من الشريك (نبض/حالة/فعل
     وصل فعلاً خلال عتبة الصمت) يتقدّم على حالة النقل — لو الوسيط يقول
     «إعادة اتصال/لا إنترنت» والرسائل تصل عبر قناة أخرى (WebRTC/محلية)
     فالحالة «متصل» لا تحذير متناقض مع لعب يمشي. الاستثناء الوحيد إعلان
     المضيف مغادرته (hostaway): هو نفسه بيانات، لكن معناه الغياب.
     بعدها: مضيف غادر > لا إنترنت > إعادة اتصال > شريك صامت > جاري
     الاتصال > انتظار الشريك > متصل وحاضر. سطر التشفير وصفٌ لا حالة اتصال. */
  function partnerAgeSec() {
    var t = me === 0 ? guestSeenAt : me === 1 ? hostSeenAt : 0;
    return t ? Math.max(0, Math.floor((Date.now() - t) / 1000)) : null;
  }
  function partnerStale() {
    var age = partnerAgeSec();
    if (age == null || age <= 12) return false;
    return me === 0 ? !!(guestPid && S && S.names[1]) : joined;
  }
  function dataFresh() { /* بيانات شريك وصلت فعلاً خلال عتبة الصمت (١٢ث) */
    var age = partnerAgeSec();
    return age != null && age <= 12;
  }
  function unifiedStatus() {
    var age = partnerAgeSec(), fresh = dataFresh();
    if (me === 1 && hostAway)
      return "🟡 المضيف غادر مؤقتاً — جلستكم محفوظة عنده، ننتظر يستكمل من جهازه أو غادروا الغرفة";
    if (!fresh && (connState === "offline" || (typeof navigator !== "undefined" && navigator.onLine === false)))
      return "🔴 لا يوجد إنترنت — انقطع الاتصال، بنعيد المحاولة أول ما يرجع وجلستكم محفوظة";
    if (!fresh && connState === "reconnecting")
      return "🟡 انقطع اتصالك — جاري إعادة الاتصال تلقائياً، وجلستكم محفوظة عند " + (me === 0 ? "جهازك" : "المضيف");
    if (partnerStale())
      return "🟡 " + (me === 0 ? "الشريك" : "المضيف") + " ما يرد — آخر ظهور قبل " + age +
             " ث (يمكن انقطع أو أغلق الصفحة؛ الجلسة محفوظة وما نكمل بدونه)";
    if (!fresh && connState === "connecting") return "🟡 جاري الاتصال…";
    if (me === 0 && S && S.names[1] && !guestPid) return "🟡 متصل — ننتظر رجوع " + S.names[1] + " لغرفتكم (يرجع تلقائياً من جهازه)";
    if (me === 0 && (!guestPid || !S || !S.names[1])) return "⚪ متصل — الشريك: ما دخل الغرفة بعد";
    if (me === 1 && !joined)
      return joinPhase === "pending" ? "🟡 طلبك عند المضيف — مقعد الشريك مشغول وينتظر موافقته"
           : joinPhase === "full" ? "🔒 الغرفة ممتلئة ومقعد الشريك مقفل"
           : "🟡 جاري الدخول — ننتظر أول رد من المضيف";
    if (me === 0) return "🟢 متصل · الشريك حاضر — آخر نبض قبل " + (age || 0) + " ث";
    if (me === 1) return "🟢 متصل · المضيف حاضر — آخر نبض قبل " + (age || 0) + " ث";
    return "🟡 جاري الاتصال…";
  }
  function connText() { return unifiedStatus(); }
  function presenceText() { return unifiedStatus(); }
  function connLine() {
    return '<p class="cp-sub" id="cpConn" role="status">' + esc(unifiedStatus()) + "</p>" +
      '<p class="cp-sub">' + esc(encText()) + "</p>" +
      (rejectNote ? '<p class="cp-sub" id="cpReject">' + esc(rejectNote) + "</p>" : '<p class="cp-sub" id="cpReject" hidden></p>') +
      (partnerStale() || (me === 1 && hostAway)
        ? '<div class="cp-row" style="justify-content:center">' +
          (me === 1 ? '<button type="button" class="cp-btn ghost sm" id="coRetryNow">🔁 حاول الاتصال الحين</button>' : "") +
          '<button type="button" class="cp-btn ghost sm" id="coLeaveStale">مغادرة الغرفة</button></div>'
        : "");
  }
  function bindConnActions() {
    var r = document.getElementById("coRetryNow");
    if (r) r.onclick = function () { r.disabled = true; r.textContent = "⏳ نحاول…"; guestHello(); resendPendingAct(); setTimeout(paintConn, 4000); };
    var l = document.getElementById("coLeaveStale");
    if (l) l.onclick = function () { if (confirm(me === 0 ? "مغادرة مؤقتة؟ تستكمل غرفتك من هذا التبويب." : "مغادرة الغرفة وتنظيف رابط الدعوة من جهازك؟")) leaveRoom(); };
  }
  function paintConn() { // تحديث الحالة دون إعادة رسم (حتى لا يضيع نص يكتبه اللاعب)
    var c = document.getElementById("cpConn");
    if (c) {
      var t = unifiedStatus();
      if (c.textContent !== t) {
        c.textContent = t;
        /* أزرار الانقطاع تظهر/تختفي مع تغيّر الحالة: إعادة رسم واحدة عند
           عبور عتبة الصمت فقط، لا كل ثانية — ونحفظ نص الكتابة الجاري. */
        var stale = partnerStale() || (me === 1 && hostAway);
        var hasBtn = !!document.getElementById("coLeaveStale");
        if (stale !== hasBtn && (V || S)) {
          var ta = document.getElementById("coWrite"), draft = ta ? ta.value : null;
          render();
          if (draft != null) { var ta2 = document.getElementById("coWrite"); if (ta2) ta2.value = draft; }
          return;
        }
      }
    }
    var r = document.getElementById("cpReject");
    if (r) { r.textContent = rejectNote; r.hidden = !rejectNote; }
    /* حضور الضيف الفعلي يحكم زر البدء لحظة بلحظة: انقطاعه بعد الجاهزية
       يعطّل البدء، ورجوع نبضه يعيد تفعيله — بإعادة رسم الردهة مرة واحدة
       عند عبور العتبة فقط (لا كل ثانية). */
    if (me === 0 && S && S.phase === "lobby") {
      var readyNow = guestReadyNow();
      var stBtn = document.getElementById("coStart");
      if (stBtn) stBtn.disabled = !readyNow || !!presenceCheck; // أثناء التأكيد لا بدء ثانٍ
      var pEl = document.getElementById("coPresence");
      if (pEl && presenceCheck) { // عدّاد المهلة يمشي بلا إعادة رسم الردهة
        var left = Math.max(0, Math.ceil((presenceCheck.at + PRESENCE_TIMEOUT_MS - Date.now()) / 1000));
        pEl.textContent = "⏳ أرسلنا تأكيد حضور جديد لشريكك على هالإعدادات بالذات وننتظر رده — باقي " + left +
          " ث. ما تبدأ اللعبة إلا إذا رد الحين؛ لو ما رد بنبقى بالردهة.";
      }
      if (lastReadyNow !== null && readyNow !== lastReadyNow) { lastReadyNow = readyNow; render(); return; }
      lastReadyNow = readyNow;
    }
    if (me === 1 && guestPresenceNote && Date.now() - guestPresenceNoteAt > 7000) {
      guestPresenceNote = ""; if (V && V.phase === "lobby") render(); // شرح التأكيد لا يبقى معلقاً بعد فشله عند المضيف
    }
    bindConnActions();
  }
  setInterval(paintConn, 1000); // عدّاد «آخر ظهور» يمشي حتى لو ما وصلت رسائل
  /* انقطاع/رجوع: أول ما يرجع النت أو يظهر التبويب ننبض فوراً بدل انتظار
     المؤقت، والفعل المعلّق للضيف يُعاد بنفس معرّف الجولة فلا يتضاعف. */
  window.addEventListener("online", function () {
    if (connState === "offline") connState = "connecting";
    if (me === 1) { guestHello(); resendPendingAct(); }
    if (me === 0) sendGuest();
    paintConn();
  });
  window.addEventListener("offline", function () { connState = "offline"; paintConn(); });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return;
    if (me === 1) { guestHello(); resendPendingAct(); }
    if (me === 0) sendGuest();
    paintConn();
  });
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

  /* ---------- استكمال المضيف بعد تحديث الصفحة ----------
     لقطة في sessionStorage فقط (تبويب المضيف، تموت بإغلاقه، وتنتهي بعد ٦
     ساعات): رمز الغرفة ومفتاحها وسر المقعد وحالة اللعبة — بلا picks/answers
     إطلاقاً، فالإجابات الخاصة لا تُحفظ plaintext لا دائماً ولا مؤقتاً.
     عند الاستكمال: جولة لم تُحسم تُعاد من أولها (إدخالات جديدة)، وجولة
     محسومة (reveal/rated) تبقى محسومة بلا عرض إجاباتها — لا ازدواج نقاط. */
  /* جولات اللقطة بحقول البطاقة فقط: أي حقل إجابة/اختيار يلتصق بجولة مستقبلاً
     لا يدخل اللقطة أصلاً — الإجابات الخاصة لا تُحفظ ولو تغيّر شكل الجولة. */
  function sanitizeRounds(rounds) {
    return (rounds || []).map(function (r) {
      var out = { kind: r.kind };
      if (r.q != null) out.q = r.q;
      if (r.opts != null) out.opts = r.opts.slice();
      if (r.tag != null) out.tag = r.tag;
      if (r.secs != null) out.secs = r.secs;
      return out;
    });
  }
  function persistHost() {
    if (me !== 0 || !S || !roomKey || endingRoom) return;
    try {
      var snap = { v: 1, at: Date.now(), code: S.code, key: roomKey, seat: seatToken, guestPid: guestPid || farewellGuestPid, myName: myName,
        S: { code: S.code, names: S.names, phase: S.phase, mode: S.mode, len: S.len, level: S.level,
             rounds: sanitizeRounds(S.rounds), idx: S.idx, hearts: S.hearts, pts: S.pts, subject: S.subject, step: S.step,
             kindCount: S.kindCount || {}, maxHearts: S.maxHearts || 0, chalDone: !!S.chalDone,
             settingsVer: S.settingsVer || 1, guestReadyVer: S.guestReadyVer || 0,
             gameSeq: S.gameSeq || 0, ridEpoch: S.ridEpoch || 0, seatEverFilled: !!S.seatEverFilled,
             recoveredReveal: !!S.recoveredReveal, recoveredRound: !!S.recoveredRound } };
      sessionStorage.setItem(RESUME_KEY, JSON.stringify(snap));
    } catch (e) {}
  }
  function loadResume() {
    try {
      var snap = JSON.parse(sessionStorage.getItem(RESUME_KEY) || "null");
      if (!snap || snap.v !== 1 || !snap.S || !/^\d{6}$/.test(String(snap.code || "")) || !snap.key) return null;
      if (Date.now() - (snap.at || 0) > 6 * 3600 * 1000) { sessionStorage.removeItem(RESUME_KEY); return null; }
      if (window.WshNet.validKey && !window.WshNet.validKey(snap.key)) return null;
      return snap;
    } catch (e) { return null; }
  }
  function clearResume() { try { sessionStorage.removeItem(RESUME_KEY); } catch (e) {} }
  /* تنظيف جلسة هذا الجهاز: رابط بلا room/مفتاح، مقاعد محفوظة تُمسح، مؤقتات تقف */
  function cleanLocalSession() {
    joinTimers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); joinTimers = [];
    if (chalTick) { clearInterval(chalTick); chalTick = null; }
    try {
      var keys = [];
      for (var i = 0; i < sessionStorage.length; i++) { var k = sessionStorage.key(i); if (k && k.indexOf("cp_seat_") === 0) keys.push(k); }
      keys.forEach(function (k) { sessionStorage.removeItem(k); });
    } catch (e) {}
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    params = new URLSearchParams("");
    roomKey = null; hostFp = null; guestPid = null; pendingGuest = null; seatToken = null;
    S = null; V = null; me = null; joined = false; lastStateJson = ""; currentCode = "";
    guestSeenAt = 0; hostSeenAt = 0; joinPhase = ""; hostAway = false; pendingAct = null; rejectNote = ""; guestHelloFn = null; partnerLeftNote = "";
    guestSeatToken = null; farewellGuestPid = null; endingRoom = false; leavingMsg = null; lastActAt = [0, 0]; lastReadyNow = null;
    if (presenceCheck && presenceCheck.timer) clearTimeout(presenceCheck.timer);
    presenceCheck = null; presenceNote = ""; guestPresenceNote = ""; guestPresenceNoteAt = 0; lastPresenceNonce = "";
    scoreEl.hidden = true;
  }
  function destroyNet() {
    if (net) { try { net.destroy ? net.destroy() : net.close(); } catch (e) {} net = null; }
  }

  /* ---------- شاشة الدخول ---------- */
  function home() {
    var room = params.get("room") || "";
    var resume = me == null && !roomKey ? loadResume() : null;
    app.innerHTML =
      '<div class="cp-hero"><p class="cp-kicker">📱📱 كل واحد من جهازه</p><h1>ألعاب <span class="en">Couples</span></h1>' +
      "<p>واحد ينشئ الغرفة، والثاني يدخل برابط الدعوة أو QR. تجاوبون بنفس الوقت، وإجابتك ما تظهر لشريكك إلا وقت الكشف.</p></div>" +
      (homeNote ? '<div class="cp-card"><p class="cp-q" role="status">' + esc(homeNote) + "</p></div>" : "") +
      (resume ? '<div class="cp-card"><h2>غرفتك السابقة محفوظة بهذا التبويب</h2>' +
        '<p class="cp-sub">غرفة <b dir="ltr">' + esc(resume.code) + "</b>" +
        (resume.S.names && resume.S.names[1] ? " مع " + esc(resume.S.names[1]) : "") +
        " — الاستكمال يرجّع نفس الغرفة والدعوة والجلسة، وشريكك يرجع تلقائياً من جهازه. " +
        "الإجابات السرية ما انحفظت: أي جولة ما انحسمت تُعاد من أولها.</p>" +
        '<div class="cp-row"><button type="button" class="cp-btn" id="coResume">▶ استكمال غرفتي</button>' +
        '<button type="button" class="cp-btn ghost" id="coDiscardResume">إبطال الدعوة وحذف الاستكمال</button></div></div>' : "") +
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
    homeNote = "";
    var resBtn = document.getElementById("coResume");
    if (resBtn) resBtn.onclick = function () { if (!claimLocalTransition()) return; resBtn.disabled = true; resumeRoom(resume); };
    var disBtn = document.getElementById("coDiscardResume");
    if (disBtn) disBtn.onclick = function () {
      if (!confirm("إبطال دعوة الغرفة السابقة وحذف استكمالها من هذا التبويب؟ رابط الدعوة ما عاد يشتغل.")) return;
      clearResume(); homeNote = "أُبطلت دعوة الغرفة السابقة وحُذف استكمالها."; home();
    };
    document.getElementById("coCreate").onclick = function () {
      if (!claimLocalTransition()) return; // نقرة ثانية لا تنشئ غرفة ثانية فوق الأولى
      myName = document.getElementById("coName").value.trim() || "الأول";
      createRoom(code5());
    };
    document.getElementById("coJoin").onclick = function () {
      if (!claimLocalTransition()) return; // ولا انضمامين بمعرّفين من نقرة مزدوجة
      myName = document.getElementById("coName").value.trim() || "الثاني";
      if (roomKey) { joinRoom(params.get("room") || ""); return; }
      var inv = window.WshNet.parseInvite(document.getElementById("coLink").value);
      if (!inv) { lastLocalTransitionAt = 0; alert("الصق رابط الدعوة كاملاً مثل ما وصلك (فيه #k=…) — الرمز وحده ما يكفي لغرفة مشفّرة"); return; }
      roomKey = inv.key; hostFp = inv.fp; joinRoom(inv.code);
    };
  }

  /* ---------- المضيف ---------- */
  function guestDisplayName(nm) { // أسماء متطابقة تُميَّز عند الطرفين: الضيف يصير «الاسم ٢»
    return S && nm && nm === S.names[0] ? nm + " ٢" : nm;
  }
  function createRoom(code) {
    var key = window.WshNet.newKey();
    if (!key) { alert("متصفحك أو رابط الصفحة لا يدعم التشفير (يحتاج HTTPS أو localhost) — ما أنشأنا غرفة غير مشفرة بدون علمك."); return; }
    clearResume(); // غرفة جديدة تبطل استكمال أي غرفة سابقة بهذا التبويب
    hostRoom(code, key, null, window.WshNet.rid());
  }
  /* استكمال المضيف بعد تحديث: نفس الرمز/المفتاح/الدعوة، والضيف يرجع بسر
     مقعده بنبضه التالي. الجولة غير المحسومة تُعاد من أولها بلا إجابات
     محفوظة، والمحسومة تبقى محسومة بلا عرض إجابات (recoveredReveal). */
  function resumeRoom(snap) {
    if (!snap) return;
    myName = snap.myName || myName || "الأول";
    var st = snap.S;
    st.rounds = sanitizeRounds(st.rounds); // لقطة ملعوب بها لا تزرع إجابات بالجولات
    st.picks = [null, null]; st.answers = [null, null]; st.chalEndsAt = 0;
    st.settingsVer = st.settingsVer || 1; st.guestReadyVer = st.guestReadyVer || 0;
    st.ridEpoch = (st.ridEpoch || 0) + 1; // أفعال ما قبل التحديث تصير بمعرّف قديم فتُرفض
    if (st.phase === "play" && st.rounds && st.rounds[st.idx]) {
      var r = st.rounds[st.idx];
      if (st.step === "reveal" || st.step === "rated") { st.recoveredReveal = true; st.recoveredRound = false; }
      else {
        st.step = r.kind === "guess" ? "secret" : r.kind === "challenge" ? "do" : "both";
        st.chalDone = false; st.recoveredReveal = false; st.recoveredRound = true;
        if (r.kind === "challenge") st.chalEndsAt = Date.now() + r.secs * 1000;
      }
    }
    hostRoom(snap.code, snap.key, st, snap.seat || window.WshNet.rid(), snap.guestPid || null);
  }
  function hostRoom(code, key, restored, seat, knownGuestPid) {
    roomKey = key; currentCode = code; hostEpoch++; endingRoom = false; lastReadyNow = null; farewellGuestPid = knownGuestPid || null; // وداع ممكن قبل رجوع الضيف، بلا افتراض حضوره
    me = 0; guestSeenAt = 0; joinPhase = ""; guestPid = null; pendingGuest = null; partnerLeftNote = "";
    if (presenceCheck && presenceCheck.timer) clearTimeout(presenceCheck.timer);
    presenceCheck = null; presenceNote = ""; // تأكيد جيل استضافة سابق لا يبدأ غرفة مستعادة/مدوّرة المفتاح
    seatToken = seat;
    S = restored || { code: code, names: [myName, ""], phase: "lobby", mode: "mix", len: 10, level: "light",
          rounds: [], idx: 0, hearts: 0, pts: [0, 0], subject: 0, step: "", picks: [null, null], answers: [null, null],
          settingsVer: 1, guestReadyVer: 0, gameSeq: 0, ridEpoch: 0, seatEverFilled: false };
    if (!S.picks) S.picks = [null, null];
    if (!S.answers) S.answers = [null, null];
    net = window.WshNet.ns("couples").host(code, {
      key: roomKey, onReject: onReject,
      onMsg: function (pid, m) {
        if (!m) return;
        /* سباق مغادرة/إنهاء المضيف: من يصل أثناء نافذة الوداع (خصوصاً بعد
           استعادة المضيف وقبل أن يستعيد الضيف مقعده) لا يُقبل ولا تُكتب له
           لقطة — يتلقى رسالة الوداع نفسها فيعرف أن الدعوة انتهت/المضيف غادر. */
        if (leaving) {
          if (leavingMsg && net && (m.t === "join" || m.t === "act" || m.t === "leave")) {
            try { net.send(pid, leavingMsg); } catch (e) {}
          }
          return;
        }
        if (pid === guestPid) guestSeenAt = Date.now();
        if (m.t === "join") {
          var nm = guestDisplayName(String(m.name || "الثاني").slice(0, 20));
          if (guestPid === pid) { // نبض إعادة اتصال صاحب المقعد نفسه
            if (S.names[1] === nm) { sendGuest(); return; }
            S.names[1] = nm; sendGuest(); render(); return;
          }
          if (m.seat && seatToken && window.WshNet.secretEq(String(m.seat), seatToken) && S.seatEverFilled) {
            // صاحب المقعد نفسه بعد تحديث صفحة/معرّف جديد: سر المقعد يثبته،
            // ويُدوَّر السر فوراً حتى لا يُعاد استعمال النسخة القديمة.
            guestPid = pid; farewellGuestPid = pid; guestSeenAt = Date.now(); seatToken = window.WshNet.rid();
            if (!S.names[1]) S.names[1] = nm;
            if (pendingGuest && pendingGuest.pid === pid) pendingGuest = null;
            persistHost(); sendGuest(); render(); return;
          }
          if (!guestPid && !S.seatEverFilled) { // أول انضمام: المقعد يُقفل على هذا المعرّف/الجهاز
            guestPid = pid; farewellGuestPid = pid; guestSeenAt = Date.now(); S.names[1] = nm; S.guestReadyVer = 0; S.seatEverFilled = true;
            persistHost(); sendGuest(); render(); return;
          }
          /* مقعد سبق شغله ثم تحرّر (مغادرة/استكمال مضيف): الرجوع بسر المقعد
             فقط، وأي معرّف آخر طلب استبدال بموافقة المضيف — حتى لو المقعد فاضي. */
          /* مقعد مقفل: أي معرّف آخر (حتى في الردهة) لا يستبدل الضيف ولا يصفّر
             جاهزيته — يصير طلباً معلقاً بموافقة المضيف، وبحدّ محاولات. */
          var now = Date.now();
          if (deniedPids[pid] && now - deniedPids[pid] < 10 * 60000) { net.send(pid, { t: "full" }); return; }
          joinAttempts = joinAttempts.filter(function (t) { return now - t < 60000; });
          if (joinAttempts.length >= 5 && (!pendingGuest || pendingGuest.pid !== pid)) { net.send(pid, { t: "full" }); return; }
          /* خانة طلب واحدة لا تُخطف: أول طالب يبقى حتى يوافق المضيف أو يرفض،
             ونبضات غيره لا تستبدله (كان المرفوض/المتطفل يسرق الخانة بنبضه) */
          if (!pendingGuest) { joinAttempts.push(now); pendingGuest = { pid: pid, name: nm }; render(); }
          else if (pendingGuest.pid === pid) pendingGuest.name = nm;
          net.send(pid, { t: "pending" });
        } else if (m.t === "presence-ack") handlePresenceAck(pid, m);
        else if (m.t === "act" && pid === guestPid) act(1, m.act, m.v, m.rid);
        else if (m.t === "leave" && (pid === guestPid ||
            /* مغادرة بعد استعادة المضيف قبل نبض استعادة المقعد: guestPid لسه
               فارغاً، لكن سر المقعد المرفق يثبت أن المغادر هو صاحب المقعد —
               فتُقبل مغادرته وتُبطل الدعوة بتدوير المفتاح بدل تجاهلها. */
            (S.seatEverFilled && m.seat && seatToken && window.WshNet.secretEq(String(m.seat), seatToken)))) guestLeft();
      },
      onLeave: function (pid) { if (pid === guestPid) paintConn(); }, // مؤشر الحضور يبيّن الانقطاع وآخر ظهور، بلا إعادة رسم تمسح كتابة المضيف
      onStatus: function (st) { connState = st; paintConn(); if (S && S.phase === "lobby") render(); }
    });
    render();
  }
  /* مغادرة الضيف: المقعد يتحرّر وسرّه يُدوَّر (جلسته القديمة ما ترجع)،
     واللعبة الجارية ترجع للردهة بلا نقاط — بديل جديد يحتاج موافقة المضيف. */
  function guestLeft() {
    if (leaving || !S) return;
    cancelPresenceCheck(""); // مغادرة الشريك تلغي أي تأكيد جارٍ: رده المتأخر لا يبدأ شيئاً
    var nm = S.names[1];
    guestPid = null; farewellGuestPid = null; guestSeenAt = 0; seatToken = window.WshNet.rid();
    S.names[1] = ""; S.guestReadyVer = 0; pendingGuest = null;
    if (S.phase !== "lobby") {
      S.phase = "lobby"; S.step = ""; S.rounds = []; S.idx = 0; S.hearts = 0; S.pts = [0, 0];
      S.picks = [null, null]; S.answers = [null, null]; S.recoveredReveal = false; S.recoveredRound = false;
      S.settingsVer = (S.settingsVer || 1) + 1;
    }
    var note = "غادر " + (nm || "الشريك") + " الغرفة — أبطلنا الدعوة القديمة ودوّرنا مفتاحها، والمقعد فاضي: شارك رابط الدعوة الجديد، وأي داخل جديد يحتاج موافقتك قبل ما ياخذ المقعد.";
    /* مغادرة صريحة = إبطال دعوة: مفتاح جديد فلا يعود المغادر (ولا من وصلته
       الدعوة القديمة) حتى لطلب الاستبدال. الانقطاع الشبكي وحده لا يدوّر:
       الشريك يرجع لمقعده بسرّه. */
    var nk = window.WshNet.newKey();
    if (nk) { destroyNet(); hostRoom(S.code, nk, S, seatToken); partnerLeftNote = note; persistHost(); render(); }
    else { partnerLeftNote = note; persistHost(); render(); }
  }
  /* مغادرة ≠ إنهاء للجميع:
     - مغادرة الضيف: يطلع وحده، مقعده يتحرّر عند المضيف، رابطه ومقعده يُنظَّفان.
     - مغادرة المضيف مؤقتاً: يخبر الضيف، يبقي الاستكمال/الدعوة صالحين، ويرجع بزر الاستكمال.
     - إنهاء للجميع (المضيف): يخبر الضيف، يبطل الدعوة والمفتاح والاستكمال والمقعد. */
  var leaving = false;
  /* رسالة الوداع (مغادرة/مضيف غادر/إنهاء) تُشفَّر وتُرسل غير متزامنة:
     إتلاف الشبكة فوراً يفقدها، فننتظر مهلة قصيرة قبل التنظيف/الانتقال.
     تُعاد مرتين داخل النافذة: الطرف الآخر قد يكون لسه يفتح قناته بعد
     استعادة مضيف/تحديث صفحة، فلا تضيع مغادرة صريحة ولا إبطال دعوة.
     التكرار آمن: مغادرة مكررة بسر مقعد قديم تُرفض بعد التدوير، و«انتهت»
     مكررة تصل جهازاً نظّف جلسته أصلاً. */
  function farewell(msg, toPid, then) {
    if (leaving) return; leaving = true; leavingMsg = msg || null;
    var sent = false;
    var sendOnce = function () {
      /* مضيف بلا guestPid بعد (استعادة قبل رجوع الضيف): ما فيه مستلم حالي،
         لكن نافذة الوداع تبقى مفتوحة ومن يصل فيها يتلقى leavingMsg. */
      try { if (net && msg) { if (me === 0) { if (toPid) net.send(toPid, msg); } else net.send(msg); sent = true; } } catch (e) {}
    };
    sendOnce();
    if (msg) { setTimeout(sendOnce, 140); setTimeout(sendOnce, 280); }
    setTimeout(function () { leaving = false; leavingMsg = null; then(); }, sent ? 450 : 0);
  }
  function leaveRoom(dest) {
    if (me === 1) {
      farewell({ t: "leave", seat: guestSeatToken || undefined }, null, function () {
        destroyNet(); cleanLocalSession();
        if (dest) { location.href = dest; return; }
        homeNote = "غادرت الغرفة ونظّفنا رابط الدعوة ومقعدك من هذا الجهاز. شريكك باقٍ بغرفته.";
        home();
      });
      return;
    }
    if (me === 0) {
      cancelPresenceCheck("");
      persistHost();
      farewell({ t: "hostaway" }, guestPid || farewellGuestPid, function () {
        destroyNet(); cleanLocalSession();
        if (dest) { location.href = dest; return; }
        homeNote = "غادرت مؤقتاً — غرفتك ودعوتك محفوظتان بهذا التبويب، واستكملها متى ما رجعت.";
        home();
      });
      return;
    }
    cleanLocalSession(); if (dest) location.href = dest; else home();
  }
  function endForAll() {
    if (me !== 0) { leaveRoom(); return; }
    /* إبطال فوري لا بعد نافذة الوداع: لقطة الاستكمال تموت الآن، وأي رسم/
       انضمام أثناء النافذة لا يكتبها من جديد (endingRoom + حارس leaving). */
    endingRoom = true; clearResume(); cancelPresenceCheck("");
    farewell({ t: "ended" }, guestPid || farewellGuestPid, function () {
      destroyNet(); clearResume(); cleanLocalSession();
      homeNote = "أُنهيت الغرفة للجميع وأُبطلت الدعوة والمفتاح — الرابط القديم ما عاد يشتغل.";
      home();
    });
  }
  function viewFor(player) {
    var r = S.rounds[S.idx] || null;
    var v = { phase: S.phase, names: S.names, mode: S.mode, level: S.level, len: S.len,
              settingsVer: S.settingsVer || 1,
              guestReady: (S.guestReadyVer || 0) > 0 && (S.guestReadyVer || 0) === (S.settingsVer || 1) && !!S.names[1],
              rid: currentRid(), recoveredReveal: !!S.recoveredReveal, recoveredRound: !!S.recoveredRound, idx: S.idx,
              total: S.rounds.length, maxHearts: S.maxHearts || 0, hearts: S.hearts, pts: S.pts, subject: S.subject, step: S.step,
              round: r, you: player,
              iPicked: S.picks[player] != null, otherPicked: S.picks[1 - player] != null,
              iAnswered: S.answers[player] != null, otherAnswered: S.answers[1 - player] != null };
    if ((S.step === "reveal" || S.step === "rated") && !S.recoveredReveal) { v.picks = S.picks; v.answers = S.answers; }
    if (r && r.kind === "challenge") {
      v.chalDone = !!S.chalDone;
      // المتبقي من ساعة المضيف لحظة الإرسال: الضيف يبني موعده المحلي منه فما تفرق ساعة جهازه
      if (S.step === "do" && S.chalEndsAt) v.chalRemain = Math.max(0, S.chalEndsAt - Date.now());
    }
    return v;
  }
  function sendGuest() { if (net && guestPid) net.send(guestPid, { t: "state", v: viewFor(1), seat: seatToken }); }
  function sync() { persistHost(); sendGuest(); render(); }
  /* معرّف جولة/خطوة: كل فعل يحمل rid الشاشة اللي انضغط منها، والمضيف يرفض
     أي فعل بمعرّف قديم — نقرة مزدوجة أو فعل متأخر ما يطبق على الجولة التالية. */
  function currentRid() { return (S.gameSeq || 0) + "." + (S.ridEpoch || 0) + ":" + S.idx + ":" + S.step; }
  /* حضور فعلي لا جاهزية تاريخية: الضيف حاضر فقط إذا مقعده مربوط ووصل منه
     نبض/فعل خلال عتبة الصمت نفسها (١٢ث؛ نبضه كل ٥ث). جاهز ثم انقطع/أغلق
     الصفحة = لا بدء حتى يرجع نبضه، ولو بقيت جاهزيته مسجلة. */
  function guestPresentNow() { return !!(guestPid && guestSeenAt && Date.now() - guestSeenAt <= 12000); }
  function guestReadyNow() {
    return !!S && guestPresentNow() && !!S.names[1] &&
      (S.guestReadyVer || 0) > 0 && (S.guestReadyVer || 0) === (S.settingsVer || 1);
  }
  function bumpSettings() {
    S.settingsVer = (S.settingsVer || 1) + 1; /* الجاهزية القديمة تصير لإصدار سابق فلا تُقبل */
    /* تغيير الإعدادات أثناء تأكيد حضور يلغيه فوراً: الرد الجاري مربوط
       بالإعدادات السابقة، ولو وصل بعد التغيير يُرفض كقديم. */
    if (presenceCheck) cancelPresenceCheck("⚠️ تغيّرت الإعدادات أثناء تأكيد الحضور فألغينا البدء — خلي شريكك يراجع الإعدادات الجديدة ويضغط «جاهز»، ثم اضغط ابدأ من جديد.");
  }
  function cancelPresenceCheck(note) {
    if (presenceCheck && presenceCheck.timer) clearTimeout(presenceCheck.timer);
    presenceCheck = null;
    if (note != null) presenceNote = note;
  }
  /* طلب البدء لا يبدأ: يرسل تأكيد حضور جديداً وينتظر. النقر المزدوج (ولو
     برمجياً بعد انقضاء درع الانتقال) يجد presenceCheck قائماً فيُرفض، فلا
     يُرسل nonce ثانٍ ولا تبدأ لعبتان. */
  function requestStart() {
    if (!S || S.phase !== "lobby" || leaving || presenceCheck || !net || !guestPid || !guestReadyNow()) return;
    var check = { nonce: window.WshNet.rid(), ver: S.settingsVer || 1, mode: S.mode, len: S.len, level: S.level,
                  pid: guestPid, epoch: hostEpoch, at: Date.now(), timer: null };
    presenceCheck = check; presenceNote = "";
    check.timer = setTimeout(function () {
      if (presenceCheck !== check) return; // رُدّ عليه أو أُلغي: مؤقت قديم لا يمس محاولة جديدة
      presenceCheck = null;
      presenceNote = "⚠️ ما رد شريكك على تأكيد الحضور خلال ٥ ثوانٍ، فما بدأنا اللعبة وبقينا بالردهة. " +
        "يمكن أغلق الصفحة أو انقطع اتصاله بعد ما ضغط «جاهز» — تأكد إنه فاتح الغرفة الحين ومحدّث صفحته ثم اضغط «ابدأ السهرة» من جديد.";
      lastReadyNow = guestReadyNow(); render();
    }, PRESENCE_TIMEOUT_MS);
    try { net.send(guestPid, { t: "presence-check", nonce: check.nonce, settingsVer: check.ver, mode: check.mode, len: check.len, level: check.level }); }
    catch (e) { cancelPresenceCheck("⚠️ ما قدرنا نرسل تأكيد الحضور لشريكك، فما بدأنا اللعبة — جرّب ابدأ من جديد."); }
    render();
  }
  /* قبول الرد مشروط كله: نفس المقعد، نفس nonce المحاولة الجارية، نفس
     إصدار الإعدادات واللعبة/المستوى/الطول وقت الطلب والآن، نفس جيل
     الاستضافة، داخل المهلة، والجاهزية الحاضرة ما زالت قائمة. أي رد
     قديم/مكرر/متأخر بعد المهلة يجد nonce مختلفاً أو لا محاولة أصلاً
     فيُرفض صامتاً ولا يلغي محاولة صالحة جارية ولا يبدأ لعبة. */
  function handlePresenceAck(pid, m) {
    var check = presenceCheck;
    if (!check || !S || S.phase !== "lobby" || leaving) return;
    if (pid !== check.pid || pid !== guestPid || check.epoch !== hostEpoch) return;
    if (!m || m.nonce !== check.nonce) return; // قديم/مكرر من محاولة سابقة
    if (Date.now() - check.at > PRESENCE_TIMEOUT_MS) return; // متأخر: المؤقت بيعلن الفشل
    if (+m.settingsVer !== check.ver || m.mode !== check.mode || +m.len !== check.len || m.level !== check.level ||
        (S.settingsVer || 1) !== check.ver || S.mode !== check.mode || S.len !== check.len || S.level !== check.level) {
      cancelPresenceCheck("⚠️ رد شريكك على إعدادات مختلفة عن اللي طلبت البدء عليها، فما بدأنا اللعبة — راجعوا الإعدادات واضغطوا جاهز ثم ابدأ من جديد.");
      render(); return;
    }
    if (!guestReadyNow()) return; // جاهزية/حضور سقطا أثناء الانتظار: لا بدء
    cancelPresenceCheck(""); // استهلاك المحاولة قبل البدء: الرد المكرر بعدها لا يجد شيئاً
    startGame();
  }

  function startGame() {
    if (!S || S.phase !== "lobby" || leaving || !guestReadyNow()) return; // بدء مزدوج/بلا جاهزية حاضرة للإصدار الحالي مستحيل
    S.gameSeq = (S.gameSeq || 0) + 1;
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
    S.chalDone = false; S.recoveredReveal = false; S.recoveredRound = false;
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
  function act(player, a, v, rid) {
    if (!canAct(player, a)) return;
    if (a === "ready") {
      /* الجاهزية مربوطة بإصدار الإعدادات اللي شافها الضيف: جاهزية متأخرة
         لإعدادات تغيّرت تُرفض ولا تفعّل البدء. */
      if (+v !== (S.settingsVer || 1)) { sendGuest(); return; }
      S.guestReadyVer = S.settingsVer || 1; presenceNote = ""; sync(); return; // جاهزية جديدة تمسح شرح فشل سابق
    }
    if (rid != null && rid !== currentRid()) return; // فعل من شاشة/جولة سابقة (نقر مزدوج/تأخر شبكة)
    /* درع زمني لكل لاعب عبر الشاشات (2.05): rid وحده لا يصدّ نقرة ثانية
       وقعت على زر الشاشة الجديدة بمعرّفها الجديد (done ثم next، rate ثم
       next، next ثم skip/done). فعل ثانٍ من اللاعب نفسه خلال ٣٠٠ms من فعل
       مطبّق يُرفض؛ فعل الشريك الآخر لا يتأثر، والمقصود بعد الدرع يمر
       (وإعادة إرسال الضيف المعلّقة بعد ١.٥ث تطبّقه لو كان مقصوداً). */
    var nowAct = Date.now();
    if (nowAct - lastActAt[player] < 300) return;
    var r = S.rounds[S.idx]; if (!r) return;
    if (a === "skipround") { // تخطي جولة قبل حسمها يخرجها من مقام التوافق — ما يعاقب النسبة
      lastActAt[player] = nowAct;
      S.maxHearts = Math.max(0, (S.maxHearts || 0) - roundWeight(r)); advance(); return;
    }
    if (a === "next") { lastActAt[player] = nowAct; advance(); return; }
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
    lastActAt[player] = nowAct; // الختم عند التطبيق فقط: فعل مرفوض لا يقفل اللي بعده
    sync();
  }

  /* ---------- الضيف ---------- */
  var guestHelloFn = null;
  function guestHello() { if (guestHelloFn) guestHelloFn(); }
  function resendPendingAct() {
    if (me !== 1 || !net || !pendingAct) return;
    if (Date.now() - pendingAct.at < 1500) return; // لا إغراق: إعادة بعد مهلة/رجوع اتصال فقط
    pendingAct.at = Date.now();
    net.send({ t: "act", act: pendingAct.a, v: pendingAct.v, rid: pendingAct.rid });
  }
  function joinRoom(code) {
    me = 1; joined = false; hostSeenAt = 0; joinPhase = "waiting"; currentCode = code; hostAway = false; pendingAct = null;
    guestPresenceNote = ""; guestPresenceNoteAt = 0; lastPresenceNonce = "";
    /* معرّف جديد لكل تحميل صفحة عمداً: هوية الجهاز (ECDSA) تُولّد لكل تحميل
       ولا تُحفظ، والمضيف يربط المعرّف بأول مفتاح يظهر به — لو بقينا على معرّف
       محفوظ بعد تحديث الصفحة لرفضنا المضيف كمنتحلين للأبد. بالمعرّف الجديد
       يصير الرجوع طلب استبدال مقعد يوافق عليه المضيف، والحالة تُستعاد. */
    myPid = window.WshNet.newPid("cp");
    var seatKey = "cp_seat_" + code;
    var mySeat = null; try { mySeat = sessionStorage.getItem(seatKey); } catch (e) {} guestSeatToken = mySeat;
    app.innerHTML = '<div class="cp-card cp-pass"><div class="big">💗</div><h2>جاري الدخول للغرفة ' + esc(code) + "…</h2>" +
      '<p class="cp-sub">إذا طوّلت، تأكد من الرمز وإن شريكك فاتح الغرفة' + (roomKey ? "." : " — وإن غرفته مشفّرة فلازم تفتح رابط الدعوة كاملاً.") + "</p>" + connLine() + "</div>";
    net = window.WshNet.ns("couples").join(code, myPid, {
      key: roomKey, hostFp: hostFp, onReject: onReject,
      onMsg: function (m) {
        if (!m) return;
        if (m.t === "rekey" && window.WshNet.validKey(m.key)) {
          /* استبدال مقعد وافق عليه المضيف ودوّر المفتاح: ننتقل للمفتاح الجديد
             بسر المقعد المسلَّم، والدعوة القديمة تبطل عند الطرفين */
          roomKey = m.key;
          if (m.seat) { mySeat = m.seat; guestSeatToken = m.seat; try { sessionStorage.setItem(seatKey, m.seat); } catch (e) {} }
          joinTimers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); joinTimers = [];
          destroyNet(); joinRoom(code); return;
        }
        if (m.t === "full" || m.t === "pending") {
          hostSeenAt = Date.now(); joinPhase = m.t;
          if (!joined) app.innerHTML = '<div class="cp-card cp-pass"><div class="big">🔒</div><h2>' +
            (m.t === "full" ? "الغرفة ممتلئة ومقعد الشريك مقفل" : "طلبك عند المضيف — مقعد الشريك مشغول وينتظر موافقته") +
            '</h2><p class="cp-sub">إذا كنت الشريك فعلاً وتغيّر جهازك، اطلب من المضيف يوافق على الاستبدال من شاشته.</p>' + connLine() + "</div>";
          return;
        }
        if (m.t === "ended") { // المضيف أنهى للجميع وأبطل الدعوة: نظّف مقعدك ورابطك واطلع
          destroyNet(); cleanLocalSession();
          homeNote = "المضيف أنهى الغرفة للجميع وأبطل الدعوة — نظّفنا مقعدك ورابط الدعوة من هذا الجهاز.";
          home(); return;
        }
        if (m.t === "hostaway") { hostAway = true; hostSeenAt = Date.now(); paintConn(); if (V) render(); return; }
        if (m.t === "presence-check") {
          /* تأكيد حضور لحظة البدء: نرد فقط إذا إعدادات الطلب هي نفس اللي
             عندنا بالردهة وضغطنا جاهز عليها — طلب بإعدادات ما وصلتنا/تغيّرت
             ما نؤكده، والمضيف بيبقى بالردهة ويعلن الفشل بعد المهلة.
             نفس nonce مرتين = رد واحد. */
          hostSeenAt = Date.now();
          if (typeof m.nonce !== "string" || m.nonce.length < 16 || m.nonce === lastPresenceNonce) return;
          if (V && V.phase === "lobby" && V.guestReady && +m.settingsVer === V.settingsVer &&
              m.mode === V.mode && +m.len === V.len && m.level === V.level) {
            lastPresenceNonce = m.nonce;
            guestPresenceNote = "⏳ المضيف يتحقق من حضورك الحين قبل البدء — أكّدنا له، واللعبة تبدأ حالاً إذا وصله الرد.";
            guestPresenceNoteAt = Date.now();
            if (net) net.send({ t: "presence-ack", nonce: m.nonce, settingsVer: V.settingsVer, mode: V.mode, len: V.len, level: V.level });
          } else {
            guestPresenceNote = "⚠️ وصل طلب بدء بإعدادات مختلفة عن اللي عندك، فما أكّدنا الحضور — انتظر تحديث الإعدادات من المضيف وراجعها واضغط «جاهز» عليها.";
            guestPresenceNoteAt = Date.now();
          }
          if (V && V.phase === "lobby") render();
          return;
        }
        if (m.t === "state") {
          hostSeenAt = Date.now(); joinPhase = "joined"; hostAway = false; // نبض المضيف حتى لو الحالة ما تغيّرت
          /* فعل معلّق تأكد أو صار قديماً: حالة جديدة بمعرّف مختلف أو بإدخالي
             المسجل تعني أن المضيف طبّقه (أو تجاوزه) فلا يُعاد إرساله. */
          if (pendingAct && m.v && (m.v.rid !== pendingAct.rid || m.v.iPicked || m.v.iAnswered ||
              (pendingAct.a === "ready" && m.v.guestReady))) pendingAct = null;
          if (m.seat) { mySeat = m.seat; guestSeatToken = m.seat; try { sessionStorage.setItem(seatKey, m.seat); } catch (e) {} }
          var vj = Object.assign({}, m.v); delete vj.chalRemain; // المتبقي يتغيّر مع كل نبض: ما يعيد رسم شاشة التحدي ويمسح ضغطة
          var j = JSON.stringify(vj); if (j === lastStateJson) { joined = true; paintConn(); return; } lastStateJson = j; V = m.v; joined = true;
          if (V.phase !== "lobby") guestPresenceNote = ""; // بدأت اللعبة: شرح التأكيد انتهى
          render(); }
      },
      onStatus: function (st) { connState = st; paintConn(); }
    });
    var hello = function () { if (net) net.send({ t: "join", name: myName, seat: mySeat || undefined }); };
    guestHelloFn = hello;
    hello();
    joinTimers.push(setInterval(function () { if (!joined) hello(); }, 2500));
    /* فعل معلّق غير مؤكد يُعاد بنفس rid ولو الشريك حاضر: قد يكون رُفض بدرع
       ٣٠٠ms عند المضيف لانضغاط زمن الوصول، أو ضاع بالطريق — rid يجعل
       الإعادة آمنة (المطبّق يُرفض كقديم، وغير المطبّق يمر بعد الدرع). */
    joinTimers.push(setInterval(function () { hello(); resendPendingAct(); }, 5000)); // نبض حضور/إعادة اتصال + إعادة فعل معلّق بنفس rid
    /* تصعيد «جاري الدخول»: بعد ٢٠ ثانية بلا رد من المضيف ما نترك الشاشة معلّقة
       بصمت — رسالة واضحة بأسباب محتملة، والمحاولة تكمل بالخلفية. */
    joinTimers.push(setTimeout(function () {
      if (joined || joinPhase !== "waiting") return;
      app.innerHTML = '<div class="cp-card cp-pass"><div class="big">⏳</div><h2>طوّل الدخول للغرفة ' + esc(code) + ' — ولسه نحاول</h2>' +
        '<p class="cp-sub">ما وصلنا أي رد من المضيف من ٢٠ ثانية. تأكد من: رمز الغرفة (٦ أرقام) صحيح؟ شريكك فاتح الغرفة على جهازه الحين؟ ' +
        (roomKey ? "رابط الدعوة كامل ما انقصّ منه شي؟" : "أنت داخل بالرمز وحده بلا رابط دعوة — إذا غرفة شريكك مشفّرة (وهي الافتراضي) فلن تصله رسائلك أبداً: افتح رابط الدعوة كاملاً أو امسح QR من شاشته.") +
        '</p><p class="cp-sub">بنكمّل المحاولة تلقائياً كل كم ثانية، وأول ما يرد المضيف بتدخل على طول.</p>' + connLine() +
        '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="coRetryJoin">🔁 حاول الحين</button>' +
        '<button type="button" class="cp-btn ghost" id="coLeaveJoin">مغادرة وتنظيف الرابط</button></div></div>';
      var lb = document.getElementById("coLeaveJoin"); if (lb) lb.onclick = function () { leaveRoom(); };
      var rb = document.getElementById("coRetryJoin");
      if (rb) rb.onclick = function () { hello(); rb.textContent = "⏳ أرسلنا طلب الدخول من جديد…"; };
    }, 20000));
  }
  function sendAct(a, v, rid) {
    if (!claimLocalTransition()) return false; // نقرة ثانية على شاشة جديدة لا تُرسل أصلاً
    if (me === 0) { act(0, a, v, rid != null ? rid : currentRid()); return true; }
    if (!net) return false;
    var r = rid != null ? rid : (V ? V.rid : null);
    pendingAct = { a: a, v: v, rid: r, at: Date.now() };
    net.send({ t: "act", act: a, v: v, rid: r });
    return true;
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
      if (!pendingGuest || !claimLocalTransition()) return;
      ac.disabled = true;
      var pid = pendingGuest.pid, epoch = hostEpoch;
      cancelPresenceCheck(""); // استبدال المقعد يلغي تأكيد الشريك السابق
      guestPid = pid; farewellGuestPid = pid; guestSeenAt = Date.now(); S.names[1] = pendingGuest.name;
      S.guestReadyVer = 0; S.seatEverFilled = true; pendingGuest = null; partnerLeftNote = "";
      seatToken = window.WshNet.rid(); // سر جديد: جلسة الضيف السابق لا تستعيد المقعد
      /* الاستبدال يدوّر مفتاح الغرفة أيضاً: المستبدَل يحتفظ بالدعوة القديمة،
         فبلا تدوير يقدر يفك حالة الشريك الجديد. نسلّم الجديد المفتاح وسر
         مقعده عبر القناة القديمة ثم نعيد الغرفة بالمفتاح الجديد. */
      var nk = window.WshNet.newKey();
      if (nk && net) {
        try { net.send(pid, { t: "rekey", key: nk, seat: seatToken }); } catch (e) {}
        persistHost(); render();
        setTimeout(function () {
          /* مغادرة/استعادة خلال نصف الثانية: مؤقت جيل الاستضافة القديم لا
             يدمّر شبكة الغرفة المستعادة ولا يفرض مفتاحاً لم يعد معلناً. */
          if (me !== 0 || !S || leaving || epoch !== hostEpoch || guestPid !== pid) return;
          destroyNet(); hostRoom(S.code, nk, S, seatToken); persistHost(); render();
        }, 500);
      } else { persistHost(); sendGuest(); render(); }
    };
    if (rj) rj.onclick = function () {
      if (!claimLocalTransition()) return;
      if (pendingGuest) { deniedPids[pendingGuest.pid] = Date.now(); if (net) net.send(pendingGuest.pid, { t: "full" }); }
      pendingGuest = null; render();
    };
  }
  /* أزرار مغادرة/إنهاء منفصلة دائماً: الضيف يغادر وحده، والمضيف يغادر
     مؤقتاً (استكمال) أو ينهي للجميع ويبطل الدعوة. */
  function leaveButtonsHtml() {
    if (me === 1) return '<button type="button" class="cp-btn ghost sm" id="coLeave">مغادرة الغرفة</button>';
    if (me === 0) return '<button type="button" class="cp-btn ghost sm" id="coLeave">مغادرة مؤقتة</button>' +
      '<button type="button" class="cp-btn ghost sm" id="coEndAll">إنهاء للجميع وإبطال الدعوة</button>';
    return "";
  }
  function bindLeaveButtons() {
    var l = document.getElementById("coLeave");
    if (l) l.onclick = function () {
      if (me === 0 && !confirm("مغادرة مؤقتة؟ غرفتك ودعوتك تبقيان صالحتين وتستكملها من هذا التبويب، وشريكك بينتظرك.")) return;
      if (me === 1 && !confirm("مغادرة الغرفة؟ مقعدك بيتحرّر عند شريكك، وبننظّف رابط الدعوة من جهازك.")) return;
      l.disabled = true; leaveRoom();
    };
    var e = document.getElementById("coEndAll");
    if (e) e.onclick = function () {
      if (!confirm("إنهاء الغرفة للجميع وإبطال الدعوة والمفتاح؟ شريكك بيطلع ورابط الدعوة ما عاد يشتغل.")) return;
      e.disabled = true; endForAll();
    };
    bindConnActions();
  }
  function progress(v) {
    var pct = v.total ? Math.round(v.idx / v.total * 100) : 0;
    return connLine() + pendingHtml() +
      (v.recoveredRound ? '<p class="cp-sub" role="status">♻️ استُعيدت الجلسة بعد تحديث المضيف، وهالجولة أُعيدت من أولها — الإجابات السرية ما انحفظت أصلاً.</p>' : "") +
      '<div class="cp-row" style="justify-content:space-between;margin-bottom:.4rem"><button type="button" class="cp-btn ghost" data-act="skipround" data-rid="' + esc(v.rid) + '" style="min-height:40px;padding:.35rem 1rem">تخطي هالجولة ⏭️</button>' + leaveButtonsHtml() + "</div>" +
      '<div class="cp-prog"><i style="width:' + pct + '%"></i></div><div class="cp-meta"><span>💞 Couples — جهازين</span><span>الجولة ' +
      Math.min(v.idx + 1, v.total) + " من " + v.total + "</span></div>";
  }
  function render() {
    if (chalTick) { clearInterval(chalTick); chalTick = null; }
    var v = curView(); if (!v) return;
    if (me === 0) persistHost();
    renderScore(v);
    if (v.phase === "lobby") return renderLobby(v);
    if (v.phase === "end") return renderEnd(v);
    var r = v.round, you = v.you, other = 1 - you;
    curRenderRid = v.rid;
    var h = progress(v) + '<div class="cp-card">';
    if (r.kind === "guess") {
      if (v.step === "secret") {
        h += you === v.subject
          ? '<span class="cp-tag">💘 سرّي — إجابتك أنت</span><p class="cp-q">' + esc(r.q) + '</p><div class="cp-opts">' +
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-rid="' + esc(v.rid) + '" data-v="' + i + '">' + esc(o) + "</button>"; }).join("") + "</div>"
          : '<div class="cp-pass"><div class="big">🤫</div><h2>' + esc(v.names[v.subject]) + " يجاوب سرًّا…</h2><p class=\"cp-sub\">بعدها دورك تخمّن إجابته.</p></div>";
      } else if (v.step === "guess") {
        h += you !== v.subject
          ? '<span class="cp-tag">💘 خمّن إجابة ' + esc(v.names[v.subject]) + '</span><p class="cp-q">' + esc(r.q) + '</p><div class="cp-opts">' +
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-rid="' + esc(v.rid) + '" data-v="' + i + '">' + esc(o) + "</button>"; }).join("") + "</div>"
          : '<div class="cp-pass"><div class="big">🎯</div><h2>' + esc(v.names[other]) + " يخمّن إجابتك…</h2><p class=\"cp-sub\">يعرفك زين؟ نشوف.</p></div>";
      } else if (v.recoveredReveal) {
        h += '<p class="cp-verdict">♻️ انحسمت هالجولة قبل تحديث المضيف</p><p class="cp-sub" style="text-align:center">نقاطها محسوبة، وإجاباتها ما انحفظت فما نعرضها من جديد.</p>' + nextBtn();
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
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-rid="' + esc(v.rid) + '" data-v="' + i + '">' + esc(o) + "</button>"; }).join("") + "</div>";
      } else if (v.recoveredReveal) {
        h += '<p class="cp-verdict">♻️ انحسمت هالجولة قبل تحديث المضيف</p><p class="cp-sub" style="text-align:center">قلوبها محسوبة (التطابق = قلبان +٢)، واختياراتها ما انحفظت فما نعرضها من جديد.</p>' + nextBtn();
      } else {
        var match = v.picks[0] === v.picks[1];
        h += '<p class="cp-verdict">' + (match ? "💗 تطابقتوا! +٢ توافق" : "🌗 اختلفتوا… سالفة حلوة") + '</p><div class="cp-reveal">' +
          "<div><b>" + esc(v.names[0]) + "</b><p>" + esc(r.opts[v.picks[0]]) + "</p></div>" +
          "<div><b>" + esc(v.names[1]) + "</b><p>" + esc(r.opts[v.picks[1]]) + "</p></div></div>" +
          '<p class="cp-sub" style="text-align:center">' + (match ? "التطابق = قلبا توافق (+٢) ونقطة لكل واحد." : "الاختلاف = بلا قلوب هالجولة.") + "</p>" + nextBtn();
      }
    } else if (r.kind === "talk") {
      if (v.step === "both") {
        h += '<span class="cp-tag">💬 ' + esc(r.tag) + '</span><p class="cp-q">' + esc(r.q) + "</p>" +
          (v.iAnswered
            ? '<div class="cp-pass"><div class="big">⏳</div><h2>وصلت إجابتك… ننتظر ' + esc(v.names[other]) + "</h2></div>"
            : '<textarea class="cp-write" id="coWrite" maxlength="400" placeholder="اكتب إجابتك سرًّا…"></textarea>' +
              '<div class="cp-row"><button type="button" class="cp-btn" id="coSend">أرسل إجابتي</button>' +
              '<button type="button" class="cp-btn ghost" id="coVoice">🎙️ بقولها بصوت</button></div>');
      } else if (v.recoveredReveal) {
        h += '<span class="cp-tag">💬 ' + esc(r.tag) + '</span><p class="cp-q">' + esc(r.q) + "</p>" +
          '<p class="cp-verdict">♻️ انحسمت هالجولة قبل تحديث المضيف</p><p class="cp-sub" style="text-align:center">إجاباتها ما انحفظت فما نعرضها من جديد' +
          (v.step === "reveal" ? " — قيّموا قربها من ذاكرتكم:" : "، وتقييمها محسوب.") + "</p>";
        h += v.step === "reveal"
          ? '<div class="cp-row"><button type="button" class="cp-btn" data-act="rate" data-rid="' + esc(v.rid) + '" data-v="2">💗 نفس الفكرة (+٢)</button>' +
            '<button type="button" class="cp-btn gold" data-act="rate" data-rid="' + esc(v.rid) + '" data-v="1">🌤️ قريبين (+١)</button>' +
            '<button type="button" class="cp-btn ghost" data-act="rate" data-rid="' + esc(v.rid) + '" data-v="0">🌗 مختلفين</button></div>'
          : nextBtn();
      } else {
        h += '<span class="cp-tag">💬 ' + esc(r.tag) + '</span><p class="cp-q">' + esc(r.q) + '</p><div class="cp-reveal">' +
          "<div><b>" + esc(v.names[0]) + "</b><p>" + esc(v.answers[0]) + "</p></div>" +
          "<div><b>" + esc(v.names[1]) + "</b><p>" + esc(v.answers[1]) + "</p></div></div>";
        h += v.step === "reveal"
          ? '<p class="cp-sub" style="margin-top:14px">قيّموا قرب إجاباتكم (أول تقييم يُحسب):</p><div class="cp-row">' +
            '<button type="button" class="cp-btn" data-act="rate" data-rid="' + esc(v.rid) + '" data-v="2">💗 نفس الفكرة (+٢)</button>' +
            '<button type="button" class="cp-btn gold" data-act="rate" data-rid="' + esc(v.rid) + '" data-v="1">🌤️ قريبين (+١)</button>' +
            '<button type="button" class="cp-btn ghost" data-act="rate" data-rid="' + esc(v.rid) + '" data-v="0">🌗 مختلفين</button></div>'
          : nextBtn();
      }
    } else if (r.kind === "challenge") {
      h += '<span class="cp-tag">🎭 تحدي الثنائي — ' + r.secs + ' ثانية</span><p class="cp-q">' + esc(r.q) + "</p>";
      h += v.step === "do"
        ? '<div class="cp-timer" id="coTimer">' + Math.ceil((v.chalRemain != null ? v.chalRemain : r.secs * 1000) / 1000) + '</div>' +
          '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" data-act="done" data-rid="' + esc(v.rid) + '">✅ سويناها!</button>' +
          '<button type="button" class="cp-btn ghost" data-act="skip" data-rid="' + esc(v.rid) + '">تخطي</button></div>'
        : (v.chalDone ? '<p class="cp-verdict">💗 أحسنتم</p>'
                      : '<p class="cp-verdict">⏭️ تخطيتوا التحدي — ولا يهمكم، اللي بعدها أحلى</p>') + nextBtn();
    }
    app.innerHTML = h + "</div>";
    bindActs(); bindPending(); bindLeaveButtons();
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
    if (send) send.onclick = function () {
      if (send.disabled) return; send.disabled = true;
      if (!sendAct("write", document.getElementById("coWrite").value.trim(), v.rid)) { send.disabled = false; return; }
      setTimeout(function () { if (document.contains(send)) send.disabled = false; }, 3000);
    };
    var voice = document.getElementById("coVoice");
    if (voice) voice.onclick = function () {
      if (voice.disabled) return; voice.disabled = true;
      if (!sendAct("write", "🎙️ (بيقولها بصوت)", v.rid)) { voice.disabled = false; return; }
      setTimeout(function () { if (document.contains(voice)) voice.disabled = false; }, 3000);
    };
  }
  var curRenderRid = "";
  function nextBtn() {
    return '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" data-act="next" data-rid="' + esc(curRenderRid) + '">الجولة اللي بعدها ←</button></div>';
  }
  function bindActs() {
    app.querySelectorAll("[data-act]").forEach(function (b) {
      var rid = b.dataset.rid; // معرّف شاشة الرسم: نقرة على زر قديم تحمل rid قديماً فيرفضها المضيف
      b.onclick = function () {
        if (b.disabled) return;
        app.querySelectorAll("[data-act]").forEach(function (x) { x.disabled = true; });
        if (!sendAct(b.dataset.act, b.dataset.v != null ? +b.dataset.v : null, rid)) {
          app.querySelectorAll("[data-act]").forEach(function (x) { x.disabled = false; }); return;
        }
        /* لو ما وصلت حالة جديدة (انقطاع) ترجع الأزرار بعد مهلة للمحاولة —
           وإعادة الإرسال بنفس rid آمنة لأن المضيف يرفض القديم/المكرر. */
        setTimeout(function () {
          if (document.contains(b)) app.querySelectorAll("[data-act]").forEach(function (x) { x.disabled = false; });
        }, 3000);
      };
    });
  }
  function renderLobby(v) {
    if (me === 1) {
      var modeNames = { mix: "🌙 ليلة كاملة", guess: "💘 من يعرف الثاني", either: "⚖️ هذا ولا ذاك", talk: "💬 ذكريات وحوار", challenge: "🎭 تحديات" };
      var levelNames = { light: "🌤️ خفيف", romantic: "🌹 رومانسي", bold: "🔥 جريء (للبالغين)" };
      app.innerHTML = '<div class="cp-card cp-pass"><div class="big">💗</div><h2>أنت داخل غرفة ' + esc(v.names[0]) + "</h2>" +
        '<p class="cp-q">' + esc(modeNames[v.mode] || v.mode) + " · " + esc(levelNames[v.level] || v.level) + " · " + (v.len || 10) + " جولات</p>" +
        (v.mode === "either" || v.mode === "mix" ? '<p class="cp-sub">⚖️ «هذا ولا ذاك»: التطابق = قلبا توافق (+٢) ونقطة لكل واحد، والاختلاف بلا قلوب.</p>' : "") +
        (v.guestReady
          ? '<p class="cp-sub">✅ أنت جاهز على هالإعدادات — ننتظر المضيف يبدأ. لو تغيّرت الإعدادات بنطلب جاهزيتك من جديد.</p>'
          :  (v.level === "bold" ? '<p class="cp-sub">🔥 المستوى الجريء يحتاج موافقة الطرفين: ضغطك «أوافق» موافقة صريحة منك، وبدء المضيف موافقته؛ وتقدر تتخطى أو توقف أي جولة.</p>' : "") +
            '<p class="cp-sub">راجع اللعبة والمستوى، وإذا مناسبك اضغط جاهز. جاهزيتك مربوطة بهالإعدادات بالذات، وتقدر تتخطى أي جولة أثناء اللعب.</p>' +
            '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="coReady">✅ أوافق، جاهز نبدأ</button></div>') +
        (guestPresenceNote ? '<p class="cp-sub" id="coPresence" role="status">' + esc(guestPresenceNote) + "</p>" : "") +
        connLine() + '<div class="cp-row" style="justify-content:center">' + leaveButtonsHtml() + "</div></div>";
      var rb = document.getElementById("coReady");
      if (rb) rb.onclick = function () { if (rb.disabled) return; rb.disabled = true; if (!sendAct("ready", v.settingsVer)) rb.disabled = false; };
      bindLeaveButtons();
      return;
    }
    var link = window.WshNet.invite(location.origin.replace(/^null$/, "file://") + location.pathname + "?room=" + S.code, roomKey, myFp);
    app.innerHTML =
      '<div class="cp-hero"><p class="cp-kicker">غرفتك جاهزة</p><h1 style="font-size:clamp(38px,8vw,64px)">غرفتكم <span class="en">' + S.code + "</span></h1>" +
      "<p>شريكك يدخل من جهازه بمسح QR أو فتح رابط الدعوة كاملاً (فيه مفتاح التشفير) — الرمز وحده ما يكفي، ولا تشارك الرابط إلا معه.</p></div>" +
      '<div class="cp-card"><div style="text-align:center;max-width:240px;margin:0 auto;background:#fff;padding:10px;border-radius:16px">' + qrSvg(link) + "</div>" + connLine() +
      '<p class="cp-sub" style="text-align:center;word-break:break-all">' + esc(link) + "</p>" + pendingHtml() +
      (partnerLeftNote ? '<p class="cp-sub" role="status">' + esc(partnerLeftNote) + "</p>" : "") +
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
      '<div class="cp-row"><button type="button" class="cp-btn" id="coStart" ' + (guestReadyNow() && !presenceCheck ? "" : "disabled") + ">" +
        (presenceCheck ? "⏳ نتحقق من حضور شريكك…" : "▶ ابدأ السهرة") + "</button></div>" +
      (presenceCheck
        ? '<p class="cp-sub" id="coPresence" role="status">⏳ أرسلنا تأكيد حضور جديد لشريكك على هالإعدادات بالذات وننتظر رده — ما تبدأ اللعبة إلا إذا رد الحين؛ لو ما رد بنبقى بالردهة.</p>'
        : presenceNote ? '<p class="cp-sub" id="coPresence" role="alert">' + esc(presenceNote) + "</p>" : "") +
      (S.names[1] && !guestPresentNow() ? '<p class="cp-sub">شريكك غير حاضر الآن (انقطع أو أغلق الصفحة) — البدء معطّل حتى يرجع نبضه، ولو كان ضاغط «جاهز» قبل انقطاعه.</p>' :
       S.names[1] && !guestReadyNow() ? '<p class="cp-sub">ننتظر شريكك يضغط «جاهز» على هالإعدادات بالذات بعد ما يشوف اللعبة والمستوى.</p>' : "") +
      (S.names[1] && guestReadyNow() && !presenceCheck ? '<p class="cp-sub">✅ شريكك جاهز على هالإعدادات — البدء بيتحقق من حضوره الحين قبل ما تبدأ اللعبة.</p>' : "") +
      '<div class="cp-row">' + leaveButtonsHtml() + "</div></div>";
    /* أي تغيير إعدادات يرفع إصدارها: جاهزية الشريك السابقة (أو المتأخرة بالشبكة)
       تصير لإصدار قديم فلا تفعّل البدء حتى يضغط جاهز على الجديد. */
    app.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { if (S.mode === b.dataset.m) return; S.mode = b.dataset.m; bumpSettings(); sync(); }; });
    app.querySelectorAll("[data-l]").forEach(function (b) { b.onclick = function () { if (S.level === b.dataset.l) return; S.level = b.dataset.l; bumpSettings(); sync(); }; });
    app.querySelectorAll("[data-n]").forEach(function (b) { b.onclick = function () { if (S.len === +b.dataset.n) return; S.len = +b.dataset.n; bumpSettings(); sync(); }; });
    var st = document.getElementById("coStart");
    if (st) st.onclick = function () { if (st.disabled || !claimLocalTransition()) return; st.disabled = true; requestStart(); }; // طلب بدء = تأكيد حضور جديد أولاً، لا انتقال مباشر
    bindPending(); bindLeaveButtons();
  }
  var finishSent = false;
  function renderEnd(v) {
    /* حدث انتهاء فعلي لمنظّم الجلسة (2.04): مرة واحدة عند شاشة النهاية،
       لا عند الخروج المبكر. renderEnd قد تُرسم مراراً مع كل نبض. */
    if (!finishSent) { finishSent = true;
      try { if (window.parent !== window) window.parent.postMessage({ majlis: { alaabFinish: { v: 1, game: "cp", at: Date.now() } } }, "*"); } catch (e) {}
      if (window.ALAAB_AUDIO) ALAAB_AUDIO.play("finish", { source: "couples-online" }); }
    var pct = v.maxHearts ? Math.round(v.hearts / v.maxHearts * 100) : null; // كل الجولات اتخطّت: ما فيه نسبة
    app.innerHTML = '<div class="cp-hero"><p class="cp-kicker">خلصت السهرة</p><h1>' +
      (pct == null ? "🌙 ما انلعبت جولة محسوبة — تخطيتوا الكل، فما فيه قلوب ولا نسبة توافق"
                   : "💞 توافقكم " + v.hearts + " قلب (" + pct + "٪)") + "</h1></div>" +
      '<div class="cp-card cp-end">' + connLine() + '<div class="cp-stats"><span>' + esc(v.names[0]) + ": " + v.pts[0] + "</span><span>" +
      esc(v.names[1]) + ": " + v.pts[1] + '</span></div><div class="cp-row" style="justify-content:center">' +
      (me === 0 ? '<button type="button" class="cp-btn" id="coAgain">🔁 سهرة ثانية</button>' : '<p class="cp-sub">المضيف يقدر يبدأ سهرة ثانية — وبيطلب جاهزيتك من جديد قبلها.</p>') +
      '<a class="cp-btn ghost" style="text-decoration:none" href="couples.html">💞 قسم Couples</a>' +
      leaveButtonsHtml() + "</div></div>";
    var ag = document.getElementById("coAgain");
    if (ag) ag.onclick = function () {
      if (ag.disabled || S.phase !== "end" || !claimLocalTransition()) return; ag.disabled = true;
      S.phase = "lobby"; S.step = ""; S.guestReadyVer = 0; bumpSettings(); sync(); // سهرة ثانية = إصدار إعدادات وجاهزية جديدان
    };
    bindLeaveButtons();
  }

  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href="couples.html"]') : null;
    if (!a || me == null) return;
    e.preventDefault();
    if (Date.now() - lastLocalTransitionAt < 300) return; // نقرة ثانية من مزدوجة لا تفتح مغادرة
    if (confirm(me === 0 ? "مغادرة مؤقتة لقسم Couples؟ غرفتك تستكملها من هذا التبويب لاحقاً."
                         : "مغادرة الغرفة لقسم Couples؟ بننظّف رابط الدعوة ومقعدك من جهازك."))
      leaveRoom("couples.html");
  });
  home();
})();
