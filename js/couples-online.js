/* ألعاب Couples — كل واحد من جهازه: غرفة برمز وQR عبر طبقة WshNet (MQTT + WebRTC + نوافذ محلية).
   المضيف (منشئ الغرفة) هو المرجع؛ الضيف يرسل أفعاله ويستقبل حالة العرض.
   الإجابات السرية لا تُرسل للطرف الآخر قبل الكشف.
   الخصوصية: الغرفة مشفّرة وموقّعة طرف-لطرف افتراضياً (AES-GCM + ECDSA لكل
   جهاز، مفتاح عشوائي وبصمة مضيف في fragment رابط الدعوة/QR فقط، لا يصلان
   الوسيط، وقناة الوسيط مشتقة من المفتاح لا من رمز الغرفة). الدخول بالرمز
   وحده بلا رابط = بلا مفتاح: لا يصل لغرفة مشفرة أصلاً، ويعمل فقط مع غرفة
   قديمة غير مشفرة ومع تحذير صريح. صدقاً: جهاز المضيف يحتفظ بحالة اللعبة
   كاملة بما فيها إجابات الضيف السرية قبل الكشف (هو المرجع) — التشفير يحمي
   من الوسيط والغرباء، لا من شريكك المضيف نفسه. والوسيط (MQTT/PeerJS)
   يرى metadata لا المحتوى: IP، قناة مشتقة من المفتاح (لا رمز الغرفة)،
   معرّف ضيف عشوائي، وتوقيت/حجم/تكرار الرسائل. رابط الدعوة = عضوية:
   الـfragment لا يُرسل لخادم، لكنه يبقى بسجل المتصفح/الحافظة/اللقطات،
   ومن يملكه يقدر يدخل أو يطلب المقعد. مقعد الضيف مقفل عند أول انضمام:
   استبداله يحتاج موافقة صريحة من المضيف على الشاشة. تفاصيل المحفوظ على
   الجهاز وزر مسحه بشاشة الدخول. */
(function () {
  "use strict";
  var U = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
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
  var lastLocalTransitionAt = 0; // وقت آخر تفعيل مقبول بالبوابة (تشخيص/توافق)
  var lastActAt = [0, 0];   // عند المضيف: وقت آخر فعل مطبّق لكل لاعب
  var appliedAids = [{}, {}]; // عند المضيف: هويات أفعال مطبّقة لكل لاعب (إجراء:قيمة@جولة:مرحلة) — المكرر يُرفض دائماً
  var lastApplied = [null, null]; // عند المضيف: {aid,rid,action,at} آخر فعل مطبّق لكل لاعب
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
  /* بوابة إدخال بنيوية (2.08) — بهوية إجراء/جولة/مرحلة، لا مهلة فقط.
     نظير بوابة couples.js المحلية، مكيّفة للأونلاين:
     - كل رسم شاشة له renderSeq، وأزراره تُختم به وبمرحلته
       (phase:idx:step:settingsVer)؛ زر قديم منفصل يُرفض stale-screen.
     - هوية الإجراء من data-act+القيمة أو id أو اختيار الإعدادات أو الرابط،
       وتُسجَّل مع الموضع والمصدر ووقت الحدث نفسه (event.timeStamp).
     - النقرة الثانية من نقر مزدوج تُرفض بأي إشارة: detail>1 (سلسلة
       المتصفح)، نفس العنصر القابل للتكرار، نفس موضع الإصبع على عنصر
       جديد (≤28px أو داخل مستطيله+8) خلال 1100ms، ضغطة بدأت قبل ولادة
       الشاشة، سلسلة Enter/Space بلا تنقّل مقصود، تكرار مفتاح مضغوط —
       وفوقها درع انتقال→انتقال 300ms لأي مصدر (برمجي أيضاً).
     - اختيار إعدادات متماثل (select) لا يُسجَّل، لكنه يُحمى لو وقع تحت
       إصبع نقرة انتقالية على شاشة جديدة.
     - المرفوضة لا تستهلك الشاشة ولا تمدّد النافذة؛ مقصودة بعد النافذة
       أو بموضع مختلف فعلاً بعد 300ms أو بسهم+Enter تشتغل.
     والمضيف يفرض الهوية ثانيةً في act(): aid مطبّق مكرر يُرفض دائماً،
     وrid قديم يُرفض، وفعل لاحق مختلف من اللاعب نفسه خلال 1100ms بلا
     إثبات قصد (موضع مختلف/تنقّل) يُرفض ولا يُختم — إعادة إرسال الضيف
     المعلّقة بنفس aid بعد المهلة تطبّقه إن كان مقصوداً. */
  var renderSeq = 0, screenBornAt = 0, deliberateNav = false;
  var TRANSITION_GUARD_MS = 300, POS_GUARD_MS = 1100, CHAIN_GUARD_MS = 1150, KEY_GUARD_MS = 1000;
  var lastGateAct = null;   // آخر تفعيل مقبول {t,x,y,hasPos,el,kind,action,phase,tok,src,key}
  var lastDown = null;      // آخر pointerdown {t,x,y,tok}
  var lastKeyAct = null;    // مفتاح التفعيل الحالي {key,t,repeat,el}
  var pendingKey = null;    // مفتاح رقم يولّد نقرة برمجية الآن (ريموت/كيبورد)
  var gateMeta = null;      // هوية آخر نقرة مقبولة {aid,chain,at} يقرأها sendAct
  function phaseId() {
    var v = null;
    try { v = (me === 0 && S) ? viewFor(0) : (me === 1 ? V : null); } catch (e) {}
    if (!v) return "entry:" + (joinPhase || "home");
    return v.phase + ":" + v.idx + ":" + (v.step || "") + ":" + (v.settingsVer || 1) + ":" + (v.rid || "");
  }
  function newScreen() { renderSeq++; screenBornAt = performance.now(); deliberateNav = false; return renderSeq; }
  function stampScreen() {
    app.querySelectorAll("button, a[href]").forEach(function (el) {
      el.dataset.coTok = renderSeq; el.dataset.coPhase = phaseId();
    });
  }
  if (window.MutationObserver) new MutationObserver(stampScreen).observe(app, { childList: true, subtree: true });
  function actionOf(el) {
    if (el.closest && el.closest("#cpCover")) return { kind: "transition", name: "uncover" };
    if (el.dataset && el.dataset.act) return { kind: "transition", name: el.dataset.act + ":" + (el.dataset.v != null ? el.dataset.v : "") };
    if (el.dataset && (el.dataset.m || el.dataset.l || el.dataset.n || el.dataset.h))
      return { kind: "select", name: "select:" + (el.dataset.m || el.dataset.l || el.dataset.n || el.dataset.h) };
    if (el.id === "coRetryNow" || el.id === "coRetryJoin") return { kind: "repeat", name: el.id };
    if (el.tagName === "A") return { kind: "transition", name: "link:" + el.getAttribute("href") };
    return { kind: "transition", name: el.id || el.className || "button" };
  }
  function gateReject(e, reason, act) {
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    app.dataset.coGateReject = reason + ":" + act.name;
    app.dataset.coGateRejects = (+app.dataset.coGateRejects || 0) + 1;
    return false;
  }
  document.addEventListener("pointerdown", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("button, a[href]") : null;
    lastDown = { t: e.timeStamp, x: e.clientX, y: e.clientY,
                 tok: el && el.dataset.coTok ? +el.dataset.coTok : renderSeq };
  }, true);
  function keyFamily(k) { return (k === "Enter" || k === " ") ? "enter" : (/^[1-4١-٤]$/.test(k || "") ? "digit" : k); }
  document.addEventListener("keydown", function (e) {
    var cover = document.getElementById("cpCover");
    if (cover) { // غطاء الخصوصية يحصر كل المفاتيح في زر الكشف وحده
      var uncover = document.getElementById("cpUncover");
      if (e.key === "Tab" || /^Arrow/.test(e.key) || /^[1-4١-٤]$/.test(e.key) ||
          ((e.key === "Enter" || e.key === " ") && document.activeElement !== uncover) ||
          e.key === "Escape" || e.key === "BrowserBack" || e.key === "GoBack" || e.key === "XF86Back") {
        e.preventDefault(); e.stopPropagation();
        if (uncover) uncover.focus();
        return;
      }
    }
    if (/^Arrow/.test(e.key) || e.key === "Tab") deliberateNav = true;
    if (e.key === "Enter" || e.key === " " || /^[1-4١-٤]$/.test(e.key)) {
      lastKeyAct = { key: e.key, t: e.timeStamp, repeat: !!e.repeat,
                     el: e.target && e.target.closest ? e.target.closest("button, a[href]") : null };
      if (e.repeat && (e.key === "Enter" || e.key === " ") && lastKeyAct.el) { e.preventDefault(); e.stopPropagation(); }
    }
  }, true);
  document.addEventListener("keyup", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      lastKeyAct = { key: e.key, t: e.timeStamp, repeat: false,
                     el: e.target && e.target.closest ? e.target.closest("button, a[href]") : null };
    }
  }, true);
  document.addEventListener("click", function (e) {
    var cover = document.getElementById("cpCover");
    var el = e.target && e.target.closest ? e.target.closest("button, a[href]") : null;
    if (cover && !(e.target.closest && e.target.closest("#cpCover")))
      return gateReject(e, "cover", { name: el ? (el.id || "button") : "behind-cover" });
    if (!el) return;
    var act = actionOf(el);
    var t = e.timeStamp || performance.now();
    var hasPos = !!(e.clientX || e.clientY);
    var src = "synthetic", key = "";
    if (e.detail > 0 || hasPos) src = "pointer";
    else if (pendingKey && performance.now() - pendingKey.t < 100) { src = "key"; key = pendingKey.key; }
    else if (lastKeyAct && Math.abs(t - lastKeyAct.t) <= 2 && lastKeyAct.el === el) { src = "key"; key = lastKeyAct.key; }
    if (act.name !== "uncover" && el.dataset.coTok && +el.dataset.coTok !== renderSeq)
      return gateReject(e, "stale-screen", act);
    if (src === "key" && lastKeyAct && lastKeyAct.repeat)
      return gateReject(e, "key-repeat", act);
    var prev = lastGateAct, dt = prev ? t - prev.t : Infinity;
    var sameSelect = act.kind === "select" && prev && prev.kind === "select" && act.name === prev.name;
    if (prev && dt >= 0 && act.name !== "uncover") {
      if (e.detail > 1 && !sameSelect && dt <= CHAIN_GUARD_MS)
        return gateReject(e, "detail-chain", act);
      if (act.kind === "transition" && prev.kind === "transition" && dt < TRANSITION_GUARD_MS)
        return gateReject(e, "transition-guard", act);
      if (el === prev.el && !sameSelect && dt <= POS_GUARD_MS)
        return gateReject(e, "same-element", act);
      if (el !== prev.el && hasPos && prev.hasPos && dt <= POS_GUARD_MS) {
        var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        var r = el.getBoundingClientRect();
        var inside = prev.x >= r.left - 8 && prev.x <= r.right + 8 &&
                     prev.y >= r.top - 8 && prev.y <= r.bottom + 8;
        if (dx * dx + dy * dy <= 28 * 28 || inside)
          return gateReject(e, "same-position-new-element", act);
      }
      /* سلسلة مصدر بلا موضع (مفتاح/برمجي/تقنية مساعِدة) على شاشة وُلدت
         بعد الفعل السابق: لا موضع يقارَن ولا detail، فالهوية هي تغيّر
         الشاشة/المرحلة. المضيف يفرض chain على أفعال اللعب، وهذه تحمي
         انتقالات الواجهة غير المرسلة (جاهز→مغادرة، قبول→بدء، رجوع→إنشاء).
         تنقّل مقصود (سهم/Tab) بعد ولادة الشاشة يثبت القصد فيمرّ. */
      /* كشف الغطاء يعادل تغيّر الشاشة ولو بقي renderSeq نفسه: ما تحته لم
         يكن متاحاً قبل لحظة، فكشف Enter/برمجي ثم رقم/خيار برمجي سلسلة
         واحدة لا اختيار سرّي مقصود (نظير couples.js). */
      if (src !== "pointer" && act.kind !== "select" && prev.kind !== "select" &&
          dt <= POS_GUARD_MS && !deliberateNav &&
          (prev.tok !== renderSeq || prev.name === "uncover") &&
          el.closest && el.closest(".cp-wrap"))
        return gateReject(e, "chain-source", act);
    }
    if (src === "pointer" && lastDown && act.kind !== "select" &&
        lastDown.t < screenBornAt - 2 && lastDown.tok !== renderSeq &&
        t - lastDown.t < 3000 &&
        Math.abs(e.clientX - lastDown.x) <= 40 && Math.abs(e.clientY - lastDown.y) <= 40)
      return gateReject(e, "press-before-screen", act);
    if (act.kind !== "select") {
      /* chain = لا إثبات قصد يميّزها عن نقرة ثانية: مصدر برمجي مجهول أو
         مفتاح بلا تنقّل. مؤشر بموضع مختلف فعلاً أو سهم+Enter = قصد. */
      gateMeta = { action: act.name, phase: phaseId(), tok: renderSeq,
                   chain: src === "synthetic" ||
                     (src === "key" && !deliberateNav && keyFamily(key) !== "digit"),
                   at: performance.now() };
      lastLocalTransitionAt = Date.now();
    }
    /* اختيار الإعدادات يُسجَّل أيضاً (بلا gateMeta): نقرة ثانية بنفس الموضع
       على اختيار/زر مختلف بعد إزاحة التخطيط سلسلة لا قصد؛ المتماثل معفى،
       وسلسلة المصدر تستثني الاختيار حتى لا تنكسر إعدادات متتابعة مقصودة */
    lastGateAct = { t: t, x: e.clientX, y: e.clientY, hasPos: hasPos, el: el,
                    kind: act.kind, name: act.name, phase: phaseId(), tok: renderSeq, src: src, key: key };
  }, true);
  /* توافق مع مواضع الاستدعاء القديمة: النقرة مرّت بالبوابة للتو فلا
     درع ثانٍ فوقها؛ استدعاء بلا نقرة (برمجي) يخضع لدرع 300ms. */
  function claimLocalTransition() {
    if (gateMeta && performance.now() - gateMeta.at < 100) { gateMeta = null; return true; } // تُستهلك: استدعاء برمجي ثانٍ من نفس النقرة يخضع للدرع
    var now = Date.now();
    if (now - lastLocalTransitionAt < 300) return false;
    lastLocalTransitionAt = now;
    return true;
  }
  /* غطاء خصوصية نظير جهاز واحد: إخفاء التبويب أثناء شاشة فيها سر —
     رابط دعوة الردهة (عضوية كاملة)، موافقة/جاهزية، اختيار/كتابة سرية،
     أو رابط ملصوق بشاشة الدخول — يخفيها خلف غطاء inert حتى يكشفها
     صاحبها. الكشف انتقال عبر البوابة فالنقرة الثانية لا تقع على ما تحته،
     والمفاتيح محصورة بزر الكشف. إعادة رسم الحالة أثناء الغطاء تبقيه. */
  var coverPrevFocus = null;
  function needsCover() {
    if (me == null) {
      var link = document.getElementById("coLink");
      return !!roomKey || !!(link && link.value);
    }
    var v = me === 0 ? (S ? { phase: S.phase, step: S.step } : null) : V;
    if (!v) return false;
    if (v.phase === "lobby") return true;
    return v.phase === "play" && (v.step === "secret" || v.step === "guess" || v.step === "both");
  }
  function showCover() {
    if (document.getElementById("cpCover")) return;
    coverPrevFocus = document.activeElement;
    var wrap = document.querySelector(".cp-wrap");
    var c = document.createElement("div");
    c.id = "cpCover"; c.className = "cp-cover";
    c.setAttribute("role", "dialog"); c.setAttribute("aria-modal", "true");
    c.setAttribute("aria-label", "الشاشة مخفية للخصوصية");
    c.innerHTML = '<div><div class="big" aria-hidden="true">🔒</div><p>الشاشة مخفية للخصوصية</p>' +
      '<button type="button" class="cp-btn" id="cpUncover">أنا صاحب الجهاز، أظهرها</button></div>';
    document.body.appendChild(c);
    if (wrap) { wrap.inert = true; wrap.setAttribute("inert", ""); wrap.setAttribute("aria-hidden", "true"); }
    var uncover = document.getElementById("cpUncover");
    uncover.dataset.coTok = renderSeq; uncover.dataset.coPhase = phaseId();
    uncover.focus();
    uncover.onclick = function () {
      c.remove();
      if (wrap) { wrap.inert = false; wrap.removeAttribute("inert"); wrap.removeAttribute("aria-hidden"); }
      var back = coverPrevFocus; coverPrevFocus = null;
      if (back && document.contains(back) && !back.disabled) back.focus();
    };
  }
  /* أزرار الخيارات بالمفاتيح ١–٤ (ريموت/كيبورد) نظير جهاز واحد — مو أثناء
     الكتابة ولا خلف الغطاء ولا بتكرار مفتاح مضغوط */
  document.addEventListener("keydown", function (e) {
    if (e.repeat || document.getElementById("cpCover") ||
        /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || "")) return;
    var map = { "1": 0, "2": 1, "3": 2, "4": 3, "١": 0, "٢": 1, "٣": 2, "٤": 3 };
    if (!(e.key in map)) return;
    var opts = app.querySelectorAll('.cp-opt[data-act="pick"]:not(:disabled)');
    if (opts[map[e.key]]) {
      pendingKey = { key: e.key, t: performance.now() };
      opts[map[e.key]].click();
      pendingKey = null;
    }
  });
  var RESUME_KEY = "cp_host_resume_v1"; // لقطة استكمال المضيف (sessionStorage: تبويب واحد، لا دائمة)
  function encText() {
    if (!roomKey) return "⚠️ غير مشفرة — دخلت بالرمز فقط بلا رابط الدعوة، فالوسيط يقدر يشوف الرسائل؛ وإذا كانت غرفة شريكك مشفّرة فلن تصله رسائلك: افتح رابط الدعوة كاملاً أو امسح QR";
    if (me === 1 && !hostFp) return "🔒 مشفّرة طرف-لطرف — لكن دعوتك قديمة بلا بصمة مضيف: ثبتنا مفتاح أول مضيف يرد (TOFU)؛ اطلب QR جديداً للتحقق الكامل. الوسيط يشوف التوقيت والحجم ومعرّفاً عشوائياً، لا المحتوى؛ وجهاز المضيف عنده إجاباتك قبل الكشف";
    return "🔒 المحتوى مشفّر وموقّع طرف-لطرف — الوسيط ما يقرأ رسائلكم ولا ينتحل أحدكم، لكنه يشوف قناة مشتقة ومعرّفاً عشوائياً وتوقيت/حجم الرسائل وIP. وجهاز المضيف هو المرجع: عنده إجابات الشريك قبل الكشف";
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
    /* مؤقت تحدي جارٍ يتجمد عند عبور عتبة صمت الشريك ويستأنف برجوع نبضه:
       الانقطاع لا يأكل وقت التحدي المشترك */
    if (me === 0 && S && S.phase === "play" && S.step === "do" && S.rounds[S.idx] &&
        (S.rounds[S.idx].kind === "challenge" || S.rounds[S.idx].kind === "coop")) {
      if (partnerStale() && !S.chalPausedMs && S.chalEndsAt > Date.now())
        S.chalPausedMs = S.chalEndsAt - Date.now();
      else if (guestPresentNow() && S.chalPausedMs) {
        S.chalEndsAt = Date.now() + S.chalPausedMs; S.chalPausedMs = 0;
        sendGuest(); render(); return;
      }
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
    if (document.hidden) { if (needsCover()) showCover(); return; }
    var uncover = document.getElementById("cpUncover");
    if (uncover) uncover.focus();
    if (me === 1) { guestHello(); resendPendingAct(); }
    if (me === 0) sendGuest();
    paintConn();
  });
  window.addEventListener("pageshow", function (e) {
    if (e.persisted && needsCover()) showCover();
  });
  /* فقدان تركيز النافذة بلا إخفاء التبويب (نافذة جنب نافذة/Alt-Tab) كان
     يترك السر/رابط الدعوة مقروءاً أونلاين بينما جهاز واحد يغطيه؛ الغطاء
     يظهر ولا يُرفع تلقائياً عند عودة التركيز — صاحب الجهاز يكشفه. */
  window.addEventListener("blur", function () { if (needsCover()) showCover(); });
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

  function esc(s) { return U.esc(s); } /* ALAAB_UTIL */
  function shuffle(a) { return U.shuffle(a); } /* نسخ ثم خلط */
  function code5() { var a = window.crypto && window.crypto.getRandomValues ? window.crypto.getRandomValues(new Uint32Array(1))[0] % 900000 : Math.floor(Math.random() * 900000); return String(100000 + a); }
  function qrSvg(text) { return U.qrSvg(text, 6, 24); }

  /* تركيبة المستويات موحّدة مع couples.js حرفياً (نفس البنوك لكل نوع):
     خفيف = الأساسي فقط. رومانسي = الأساسي + الرومانسي (guess/either/challenge
     ٤٨+١٨، talk ٥٥+٢٤). جريء = الجريء + الرومانسي بلا أساسي (guess/either/
     challenge ١٨+١٨، talk ٢٤+٢٤) — فالمستوى يغيّر guess فعلاً بالنمط و«ليلة كاملة». */
  /* draw/fast جهاز واحد فقط عمداً: الرسمة لا تُرسل عبر وسيط/خادم أبداً،
     وسبع ثوانٍ عبر الشبكة ظلم بتأخر الاتصال. scenario/coop يعملان هنا. */
  var BANK_KINDS = ["guess", "either", "talk", "challenge", "scenario", "coop"];
  /* بطاقة مشوّهة الشكل (تحرير لوحة محتوى لا يعرف scenario/coop فيحوّلها
     نصاً) تُستبعد قبل اللعب بدل كسر الجولة عند الطرفين. نظير couples.js. */
  function validCard(kind, x) {
    var str = function (v) { return typeof v === "string" && !!v.trim(); };
    if (kind === "guess" || kind === "scenario")
      return Array.isArray(x) && str(x[0]) && Array.isArray(x[1]) && x[1].length === 4 &&
        x[1].every(str) && new Set(x[1]).size === 4;
    if (kind === "either")
      return Array.isArray(x) && x.length === 2 && str(x[0]) && str(x[1]) && x[0] !== x[1];
    if (kind === "talk") return Array.isArray(x) && str(x[0]) && str(x[1]);
    return Array.isArray(x) && str(x[0]) && x[1] >= 15 && x[1] <= 180; /* challenge/coop */
  }
  function banks(level) {
    var b = {};
    BANK_KINDS.forEach(function (k) {
      b[k] = (D[k] || []).slice();
      if (level === "romantic" && LV.romantic) b[k] = b[k].concat(LV.romantic[k] || []);
      else if (LV.bold && LV.romantic && level === "bold") b[k] = (LV.bold[k] || []).concat(LV.romantic[k] || []);
      b[k] = b[k].filter(function (x) { return validCard(k, x); });
    });
    return b;
  }
  /* مرجع بطاقة مضغوط للقطة الاستكمال: [فهرسها ببنك المستوى, ترتيب خياراتها]
     — اللقطة ما تحمل نص سؤال/خيارات. صدقاً: المرجع + البنك العام يحددان
     البطاقة لمن يملك اللقطة، فهو تقليل انكشاف عابر لا إخفاء تشفيري. */
  function shuffledIdx(n) {
    var a = []; for (var i = 0; i < n; i++) a.push(i);
    return shuffle(a);
  }
  function roundFromBank(kind, x, ref) {
    var order = ref && Array.isArray(ref[1]) ? ref[1] : null;
    function optsOf(list) {
      var ok = order && order.length === list.length &&
        order.every(function (i) { return Number.isInteger(i) && i >= 0 && i < list.length; }) &&
        new Set(order).size === list.length;
      return (ok ? order : list.map(function (_, i) { return i; })).map(function (i) { return list[i]; });
    }
    if (kind === "guess" || kind === "scenario") return { kind: kind, q: x[0], opts: optsOf(x[1]), ref: ref };
    if (kind === "either") return { kind: kind, opts: optsOf(x), ref: ref };
    if (kind === "talk") return { kind: kind, tag: x[0], q: x[1], ref: ref };
    return { kind: kind, q: x[0], secs: x[1], ref: ref }; // challenge/coop
  }
  /* ذاكرة «شوهدت» عند المضيف (2.12): نفس بصمات couples_seen_v2 وخوارزمية
     couples.js حرفياً، فبطاقات سهرة أونلاين لا تتكرر بالسهرة التالية ولا
     بسهرة جهاز واحد على الجهاز نفسه لين يخلص البنك. المختار فقط يُختم،
     لا البنك كله. صدقاً كجهاز واحد: بصمة تمنع قراءة عابرة، ليست تشفيراً. */
  function seenHash(kind, key) {
    var s = "alaab-couples-seen-v2\0" + kind + "\0" + String(key);
    function cyrb(seed) {
      var h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
      for (var i = 0; i < s.length; i++) {
        var ch = s.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
    }
    return cyrb(0x9e3779b9) + cyrb(0x85ebca6b);
  }
  function seenMap() {
    try {
      var m = JSON.parse(localStorage.getItem("couples_seen_v2") || "null"), out = {};
      if (!m || typeof m !== "object" || Array.isArray(m)) return out;
      Object.keys(m).forEach(function (kind) {
        if (!Array.isArray(m[kind])) return;
        var have = {}, list = [];
        m[kind].forEach(function (v) {
          if (typeof v === "string" && /^[0-9a-f]{32}$/.test(v) && !have[v]) { have[v] = 1; list.push(v); }
        });
        if (list.length) out[kind] = list;
      });
      return out;
    } catch (e) { return {}; }
  }
  function cardKey(kind, x) {
    if (kind === "talk") return x[1];
    if (kind === "either") return x.slice().sort().join("|");
    return x[0];
  }
  function buildRounds(mode, len, level) {
    var b = banks(level), seen = seenMap();
    var order = ["guess", "either", "scenario", "talk", "challenge", "coop"], counts = {}, i;
    if (mode !== "mix") counts[mode] = len;
    else for (i = 0; i < len; i++) counts[order[i % order.length]] = (counts[order[i % order.length]] || 0) + 1;
    function pool(kind) {
      // غير المشاهدة أولاً؛ إذا خلصت قبل العدد المطلوب تُصفَّر ذاكرة النوع
      // وتبدأ دورة جديدة (نظير pick في couples.js). خيارات guess/either
      // مخلوطة: ترتيب البنك ما يفضح شيئاً، والطرفان بنفس الترتيب.
      var used = {};
      (seen[kind] || []).forEach(function (h) { used[h] = 1; });
      var isSeen = function (idx) { return !!used[seenHash(kind, cardKey(kind, b[kind][idx]))]; };
      var all = shuffledIdx(b[kind].length);
      var fresh = all.filter(function (idx) { return !isSeen(idx); });
      var old = all.filter(isSeen);
      if (fresh.length < (counts[kind] || 0)) { seen[kind] = []; fresh = fresh.concat(old); }
      return fresh.map(function (i) {
        var x = b[kind][i];
        var ref = (kind === "guess" || kind === "scenario") ? [i, shuffledIdx(x[1].length)]
                : kind === "either" ? [i, shuffledIdx(x.length)] : [i];
        return roundFromBank(kind, x, ref);
      });
    }
    var pools = {}; BANK_KINDS.forEach(function (k) { pools[k] = pool(k); });
    var out;
    if (mode !== "mix") out = (pools[mode] || pools.guess).slice(0, len);
    else {
      out = []; i = 0;
      while (out.length < len && i < len * 6) { var k = order[i % order.length]; if (pools[k].length) out.push(pools[k].shift()); i++; }
    }
    out.forEach(function (r) {
      var key = r.kind === "either" ? r.opts.slice().sort().join("|") : r.q;
      var h = seenHash(r.kind, key), have = {};
      (seen[r.kind] || []).forEach(function (x) { have[x] = 1; });
      if (!have[h]) seen[r.kind] = (seen[r.kind] || []).concat(h);
      if (seen[r.kind].length > b[r.kind].length) seen[r.kind] = seen[r.kind].slice(-b[r.kind].length);
    });
    try { localStorage.setItem("couples_seen_v2", JSON.stringify(seen)); } catch (e) {}
    return out;
  }

  /* ---------- استكمال المضيف بعد تحديث الصفحة ----------
     لقطة v2 في sessionStorage فقط (تبويب المضيف، تموت بإغلاقه، وتنتهي بعد
     ٦ ساعات): رمز الغرفة ومفتاحها وسر المقعد ومعرّف الضيف والأسماء
     والإعدادات/النقاط ومراجع البطاقات — بلا نص أسئلة/خيارات، وبلا
     picks/answers إطلاقاً، فالإجابات الخاصة لا تُحفظ plaintext لا دائماً
     ولا مؤقتاً. الأسماء/المفتاح/السر/المعرّف لازمة للاستكمال نفسه فلا
     يمكن حذفها دون كسره؛ ومن يقرأ اللقطة يقدر ينتحل المضيف، فهي سرّ
     بمنزلة رابط الدعوة. لقطة v1 القديمة (نص بطاقات) تُقرأ مرة للاستكمال
     ثم تُكتب v2 بالمراجع فور عودة المضيف.
     عند الاستكمال: جولة لم تُحسم تُعاد من أولها (إدخالات جديدة)، وجولة
     محسومة (reveal/rated) تبقى محسومة بلا عرض إجاباتها — لا ازدواج نقاط. */
  /* نسخة عرض/حرفية بحقول البطاقة فقط (بلا ref): أي حقل إجابة/اختيار يلتصق
     بجولة مستقبلاً لا يصل الضيف ولا اللقطة الاحتياطية أصلاً. */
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
  function validRef(ref) {
    return Array.isArray(ref) && Number.isInteger(ref[0]) && ref[0] >= 0 &&
      (ref[1] == null || (Array.isArray(ref[1]) && ref[1].every(function (i) { return Number.isInteger(i) && i >= 0; })));
  }
  /* جولة للقطة: مرجع إن أمكن (حتى لجولة v1 حرفية تُطابَق ببنكها)، وحرفية
     منظّفة فقط إن تعذّرت المطابقة (بطاقة معدّلة/محذوفة من لوحة المحتوى) —
     الاستكمال لا ينكسر، والنص يبقى استثناءً لا القاعدة. */
  function snapshotRound(r, level) {
    if (validRef(r.ref)) return { k: r.kind, r: r.ref };
    var bank = banks(level)[r.kind] || [];
    for (var i = 0; i < bank.length; i++) {
      var x = bank[i], order = null, hit = false;
      if ((r.kind === "guess" || r.kind === "scenario") && x[0] === r.q && Array.isArray(r.opts)) {
        order = r.opts.map(function (o) { return x[1].indexOf(o); });
        hit = order.length === x[1].length && order.every(function (j) { return j >= 0; });
      } else if (r.kind === "either" && Array.isArray(r.opts)) {
        order = r.opts.map(function (o) { return x.indexOf(o); });
        hit = order.length === x.length && order.every(function (j) { return j >= 0; });
      } else if (r.kind === "talk") hit = x[0] === r.tag && x[1] === r.q;
      else if (r.kind === "challenge" || r.kind === "coop") hit = x[0] === r.q && x[1] === r.secs;
      if (hit) return { k: r.kind, r: order ? [i, order] : [i] };
    }
    return sanitizeRounds([r])[0];
  }
  function expandSnapshotRounds(list, level) {
    var b = banks(level);
    return (Array.isArray(list) ? list : []).map(function (it) {
      if (it && it.k && validRef(it.r) && b[it.k] && b[it.k].length) {
        var i = ((it.r[0] % b[it.k].length) + b[it.k].length) % b[it.k].length;
        return roundFromBank(it.k, b[it.k][i], [i, it.r[1]]);
      }
      return sanitizeRounds([it || {}])[0]; // v1 حرفية أو احتياطية بلا مرجع
    }).filter(function (r) { return r && r.kind; });
  }
  function deriveKindCount(st) {
    var counts = {}, upto = st.phase === "end" ? st.rounds.length
      : st.phase === "play" ? Math.min(st.idx + 1, st.rounds.length) : 0;
    for (var i = 0; i < upto; i++) counts[st.rounds[i].kind] = (counts[st.rounds[i].kind] || 0) + 1;
    return counts;
  }
  function persistHost() {
    if (me !== 0 || !S || !roomKey || endingRoom) return;
    try {
      var snap = { v: 2, at: Date.now(), code: S.code, key: roomKey, seat: seatToken,
        guestPid: guestPid || farewellGuestPid,
        S: { names: S.names, phase: S.phase, mode: S.mode, len: S.len, level: S.level, noHearts: !!S.noHearts,
             rounds: (S.rounds || []).map(function (r) { return snapshotRound(r, S.level); }),
             idx: S.idx, hearts: S.hearts, pts: S.pts, subject: S.subject, step: S.step,
             maxHearts: S.maxHearts || 0, chalDone: !!S.chalDone,
             settingsVer: S.settingsVer || 1, guestReadyVer: S.guestReadyVer || 0,
             gameSeq: S.gameSeq || 0, ridEpoch: S.ridEpoch || 0, seatEverFilled: !!S.seatEverFilled,
             recoveredReveal: !!S.recoveredReveal, recoveredRound: !!S.recoveredRound } };
      sessionStorage.setItem(RESUME_KEY, JSON.stringify(snap));
    } catch (e) {}
  }
  function loadResume() {
    try {
      var snap = JSON.parse(sessionStorage.getItem(RESUME_KEY) || "null");
      var age = snap ? Date.now() - (snap.at || 0) : Infinity;
      if (!snap || (snap.v !== 1 && snap.v !== 2) || !snap.S ||
          !/^\d{6}$/.test(String(snap.code || "")) || !snap.key ||
          !(age >= -5 * 60000 && age <= 6 * 3600 * 1000) ||
          (window.WshNet.validKey && !window.WshNet.validKey(snap.key))) {
        if (snap) sessionStorage.removeItem(RESUME_KEY); // منتهية/فاسدة: لا تبقى
        return null;
      }
      return snap;
    } catch (e) { return null; }
  }
  function clearResume() { try { sessionStorage.removeItem(RESUME_KEY); } catch (e) {} }
  /* أسرار مقاعد WshNet القديمة الخاصة بـCouples كانت تتراكم بـlocalStorage
     بلا استعمال (pid جديد كل تحميل) — تُمسح عند كل فتح للصفحة، والجديد لا
     يُحفظ أصلاً (seatStorage:"none" عند الانضمام). */
  try { window.WshNet.ns("couples").clearStoredSeats(); } catch (e) {}
  /* ترحيل خصوصية عند فتح الأونلاين أيضاً، لا عند فتح جهاز واحد فقط:
     - couples_seen_v1 كانت تحفظ نص البطاقات حرفياً؛ من يفتح الأونلاين أولاً
       بعد التحديث كان يبقى النص عنده حتى يفتح جهاز واحد أو يضغط المسح.
       تُرحَّل لبصمات v2 (نفس خوارزمية seenHash/cleanSeen في couples.js
       حرفياً — أي تغيير هناك يلزم هنا) ويُمسح النص فوراً.
     - مقعد قديم cp_seat_<رمز> اسمه نفسه يكشف رمز الغرفة؛ يُعاد تسميته
       لبصمة الرمز (نفس FNV في joinRoom) عند الفتح، لا عند الانضمام فقط،
       فلا يبقى رمز غرفة سابقة بمفتاح تخزين هذا التبويب. */
  (function migrateLegacyPrivacy() {
    try {
      var legacyRaw = localStorage.getItem("couples_seen_v1");
      if (legacyRaw != null) {
        var seenHash = function (kind, key) {
          var s = "alaab-couples-seen-v2\0" + kind + "\0" + String(key);
          function cyrb(seed) {
            var h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
            for (var i = 0; i < s.length; i++) {
              var ch = s.charCodeAt(i);
              h1 = Math.imul(h1 ^ ch, 2654435761);
              h2 = Math.imul(h2 ^ ch, 1597334677);
            }
            h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
            h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
            return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
          }
          return cyrb(0x9e3779b9) + cyrb(0x85ebca6b);
        };
        var cleanSeen = function (m, legacy) {
          var out = {};
          if (!m || typeof m !== "object" || Array.isArray(m)) return out;
          Object.keys(m).forEach(function (kind) {
            if (!Array.isArray(m[kind])) return;
            var seen = {}, list = [];
            m[kind].forEach(function (v) {
              if (typeof v !== "string" || !v) return;
              var h = legacy ? seenHash(kind, v) : (/^[0-9a-f]{32}$/.test(v) ? v : null);
              if (h && !seen[h]) { seen[h] = 1; list.push(h); }
            });
            if (list.length) out[kind] = list;
          });
          return out;
        };
        var cur = {};
        try { cur = cleanSeen(JSON.parse(localStorage.getItem("couples_seen_v2") || "null"), false); } catch (e) {}
        var legacy = {};
        try { legacy = cleanSeen(JSON.parse(legacyRaw), true); } catch (e) {}
        Object.keys(legacy).forEach(function (kind) {
          var have = {}; (cur[kind] || []).forEach(function (h) { have[h] = 1; });
          cur[kind] = (cur[kind] || []).concat(legacy[kind].filter(function (h) { return !have[h]; }));
        });
        localStorage.setItem("couples_seen_v2", JSON.stringify(cur));
        localStorage.removeItem("couples_seen_v1");
      }
    } catch (e) {}
    try {
      var seatKeys = [];
      for (var i = 0; i < sessionStorage.length; i++) {
        var k = sessionStorage.key(i);
        if (k && /^cp_seat_\d{6}$/.test(k)) seatKeys.push(k);
      }
      seatKeys.forEach(function (k) {
        var codeStr = "alaab-couples-seat\0" + k.slice("cp_seat_".length), seatHash = 0x811c9dc5;
        for (var ci = 0; ci < codeStr.length; ci++) seatHash = Math.imul(seatHash ^ codeStr.charCodeAt(ci), 0x01000193);
        var nk = "cp_seat_" + (seatHash >>> 0).toString(16).padStart(8, "0");
        if (!sessionStorage.getItem(nk)) sessionStorage.setItem(nk, sessionStorage.getItem(k));
        sessionStorage.removeItem(k);
      });
    } catch (e) {}
  })();
  /* مسح بيانات Couples من هذا المتصفح: دائم جهاز واحد + استكمال/مقعد هذا
     التبويب + مقاعد WshNet القديمة. لا يمس هوية «ألعاب» المشتركة
     (IndexedDB) ولا جهاز الشريك ولا سجل المتصفح ولا دعوة سبق مشاركتها. */
  function clearCouplesData() {
    try {
      ["couples_names", "couples_prefs", "couples_best", "couples_seen_v2", "couples_seen_v1"]
        .forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
    // اعتماد غرفة خادم «ألعاب» لهذه الغرفة (hostToken/سر انضمام محفوظان
    // محلياً لاستكمال QR بعد التحديث) يُنسى أيضاً — لا يبقى سر بعد المسح.
    try {
      var resume = loadResume();
      var key = roomKey || (resume && resume.key);
      if (key) window.WshNet.ns("couples").forgetServerRoom(key);
    } catch (e) {}
    clearResume();
    try { window.WshNet.ns("couples").clearStoredSeats(); } catch (e) {}
  }
  /* تنظيف جلسة هذا الجهاز: رابط بلا room/مفتاح، مقاعد محفوظة تُمسح، مؤقتات تقف */
  function cleanLocalSession() {
    joinTimers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); joinTimers = [];
    if (chalTick) { clearInterval(chalTick); chalTick = null; }
    try {
      var keys = [];
      for (var i = 0; i < sessionStorage.length; i++) { var k = sessionStorage.key(i); if (k && (k.indexOf("cp_seat_") === 0 || k.indexOf("alaab_srv_seat_") === 0)) keys.push(k); }
      keys.forEach(function (k) { sessionStorage.removeItem(k); });
    } catch (e) {}
    try { window.WshNet.ns("couples").clearStoredSeats(); } catch (e) {}
    try { history.replaceState(null, "", location.pathname); } catch (e) {}
    params = new URLSearchParams("");
    roomKey = null; hostFp = null; guestPid = null; pendingGuest = null; seatToken = null;
    S = null; V = null; me = null; joined = false; lastStateJson = ""; currentCode = "";
    guestSeenAt = 0; hostSeenAt = 0; joinPhase = ""; hostAway = false; pendingAct = null; rejectNote = ""; guestHelloFn = null; partnerLeftNote = "";
    guestSeatToken = null; farewellGuestPid = null; endingRoom = false; leavingMsg = null; lastActAt = [0, 0]; appliedAids = [{}, {}]; lastApplied = [null, null]; gateMeta = null; lastReadyNow = null;
    finishSent = false; deniedPids = {}; joinAttempts = []; // سهرة/غرفة جديدة: حدث انتهاء ورفض وحدّ انضمام من سابقتها لا يسرّب إليها
    /* lastGateAct لا يُصفَّر عمداً: نقرة مغادرة/رجوع ثانية على شاشة الدخول
       الجديدة تبقى سلسلة معروفة الهوية فلا تنشئ غرفة/وضعاً غير مقصود. */
    if (presenceCheck && presenceCheck.timer) clearTimeout(presenceCheck.timer);
    presenceCheck = null; presenceNote = ""; guestPresenceNote = ""; guestPresenceNoteAt = 0; lastPresenceNonce = "";
    scoreEl.hidden = true;
  }
  var hostOpsHandle = null;
  function destroyNet() {
    if (hostOpsHandle) { hostOpsHandle.destroy(); hostOpsHandle = null; }
    if (net) { try { net.destroy ? net.destroy() : net.close(); } catch (e) {} net = null; }
  }
  /* لوحة إدارة الغرفة (عمليات مضيف الخادم) عند المضيف فقط: الطرد
     ينهي مقعد الشريك ويدوّر المفتاح (guestLeft)، والإبطال يسلّم
     الشريك مفتاحاً جديداً بقناة مقعده، والإغلاق إنهاء للجميع. */
  function mountHostOps() {
    if (!window.ALAAB_HOST_OPS || me !== 0) return;
    hostOpsHandle = ALAAB_HOST_OPS.mount({ id: "couples",
      getNet: function () { return net; },
      players: function () {
        return guestPid ? [{ pid: guestPid, name: (S && S.names[1]) || "الشريك",
          note: guestSeenAt && Date.now() - guestSeenAt < 25000 ? "متصل" : "غير متصل الحين" }] : [];
      },
      kick: function (pid) {
        if (pid !== guestPid) return false;
        try { net.send(pid, { t: "ended" }); } catch (e) {}
        return new Promise(function (r) { setTimeout(function () { guestLeft(); r(true); }, 400); });
      },
      rotate: function () {
        var nk = window.WshNet.newKey(); if (!nk) return false;
        var pid = guestPid, epoch = hostEpoch;
        if (pid && net) { try { net.send(pid, { t: "rekey", key: nk, seat: seatToken }); } catch (e) {} }
        return new Promise(function (r) { setTimeout(function () {
          if (me !== 0 || !S || leaving || epoch !== hostEpoch) { r(false); return; }
          var keepGuest = guestPid; destroyNet(); hostRoom(S.code, nk, S, seatToken, keepGuest);
          guestPid = keepGuest; farewellGuestPid = keepGuest;
          persistHost(); render(); r(true);
        }, pid ? 500 : 0); });
      },
      beforeClose: function () {
        var pid = guestPid || farewellGuestPid;
        if (pid && net) { try { net.send(pid, { t: "ended" }); } catch (e) {} }
        return new Promise(function (r) { setTimeout(r, 400); });
      },
      close: function () { endForAll(); } });
  }

  /* ---------- شاشة الدخول ---------- */
  function home() {
    newScreen();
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
      '<input id="coName" maxlength="20" autocomplete="off" placeholder="اسمك"></div></div>' +
      '<div class="cp-row"><button type="button" class="cp-btn" id="coCreate">💗 أنشئ غرفة</button></div>' +
      '<hr style="border:none;border-top:2px solid var(--cp-line);margin:22px 0">' +
      '<h2>عندك دعوة من شريكك؟</h2>' + (roomKey
        ? '<p class="cp-sub">غرفة <b dir="ltr">' + esc(room) + '</b> من رابط الدعوة المشفّر — الرقم للتعريف فقط، والدخول بالمفتاح اللي في الرابط.</p>'
        : '<div class="cp-names" style="grid-template-columns:1fr"><div><label for="coLink">الصق رابط الدعوة كاملاً (أو امسح QR من جهاز شريكك)</label>' +
          '<input id="coLink" dir="ltr" placeholder="https://…?room=123456#k=…" autocomplete="off"></div></div>') +
      '<div class="cp-row"><button type="button" class="cp-btn gold" id="coJoin">ادخل الغرفة ←</button>' +
      '<a class="cp-btn ghost" style="text-decoration:none" href="couples.html">جهاز واحد بدلًا من ذلك</a></div>' +
      '<p class="cp-sub">' + (roomKey ? "🔒 رابط دعوة مشفّر: مفتاح الغرفة في الرابط نفسه ولا يصل أي وسيط — ومن يملك الرابط يقدر يدخل الغرفة، فلا تشاركه إلا مع شريكك. الوسيط يشوف توقيت/حجم الرسائل ومعرّفاً عشوائياً وIP، ما يقرأ محتواها." : room ? "⛔ هذا الرابط بلا مفتاح تشفير (رمز فقط): الرمز وحده ما يدخّلك غرفة مشفّرة، وبلا مفتاح ما نفتح قناة مكشوفة — اطلب رابط الدعوة كاملاً أو امسح QR من جهاز شريكك." : "🔒 الغرفة الجديدة مشفّرة طرف-لطرف افتراضياً: المفتاح في رابط الدعوة/QR فقط ولا يصل الوسيط أبداً، ومن يملك الرابط يقدر يدخل — شاركه مع شريكك بس. الوسيط يشوف توقيت/حجم الرسائل ومعرّف جهاز مؤقت، ما يقرأ المحتوى. الدخول بالرمز وحده بلا رابط ما يشتغل: بلا مفتاح ما نفتح قناة مكشوفة.") + "</p></div>" +
      '<div class="cp-card"><h2>🔒 الخصوصية بصراحة</h2>' +
      '<p class="cp-sub"><b>المضيف:</b> جهازه هو مرجع اللعبة، فإجابات الشريك السرية توصله وتقعد بذاكرة جهازه قبل الكشف (ما تظهر بواجهته قبل وقتها، لكنها عنده). التشفير يحميكم من الوسيط والغرباء، لا من الشريك المضيف نفسه.</p>' +
      '<p class="cp-sub"><b>الوسيط/الخادم:</b> رسائلكم تمر مشفّرة عبر خادم غرف «ألعاب» (Cloudflare) أولاً، وعند تعذّره عبر وسطاء MQTT عامين (HiveMQ/EMQX) وربما اتصال مباشر WebRTC (PeerJS/STUN). خادم الغرف يرى المغلفات المشفّرة وأسماء مقاعد عامة («المضيف»/«لاعب») لا أسماءكم الحقيقية، ويحذف الغرفة بعد ٦ ساعات من إنشائها أو ساعة خمول، وإحصائياته مجمعة (أعداد غرف/انضمامات) بلا أسماء ولا إجابات. ما يقدرون يقرأون المحتوى، لكنهم يشوفون عنوان IP، وقناة مشتقة من مفتاح الغرفة (مو رمزها)، ومعرّفاً عشوائياً للضيف، وتوقيت وحجم وتكرار الرسائل — يعني يقدرون يعرفون أن جلسة صارت ومتى وكم طولت، لا وش انقال فيها.</p>' +
      '<p class="cp-sub"><b>الرابط:</b> رابط الدعوة/QR هو العضوية نفسها. المفتاح في جزء الرابط اللي ما يُرسل لأي خادم، لكن الرابط يبقى بسجل المتصفح والحافظة ولقطات الشاشة؛ من يوصله يقدر يدخل أو يطلب المقعد، لكنه ما يقدر يقرأ رسائل مقعد شريكك ولا سرّ مقعده ولا إجاباته: كل مقعد له قناة مشفّرة خاصة بجهازه فوق مفتاح الغرفة، وقفل المقعد يمنع اللعب والاستبدال بلا موافقة المضيف. استبدال الشريك يدوّر مفتاح الغرفة ويسلّم الجديد للشريك الجديد بقناة مقعده الخاصة، فحامل دعوة قديمة يتنصّت لحظة التدوير لا يلتقطه؛ و«إنهاء للجميع» يبطل الدعوة والمقعد معاً.</p>' +
      '<p class="cp-sub"><b>المحفوظ على الجهاز:</b> عند المضيف لقطة استكمال بهذا التبويب فقط (sessionStorage، تنتهي بعد ٦ ساعات أو بإغلاق التبويب) فيها الأسماء ورمز الغرفة ومفتاحها وسرّ المقعد ومعرّف الضيف والإعدادات والقلوب ومراجع البطاقات — بلا إجابات/اختيارات، وبلا نص أسئلة إلا بطاقة قديمة ما عادت تطابق البنك الحالي فتبقى بنصها بهذا التبويب حتى تنتهي اللقطة أو تُمسح. وعند الضيف سرّ مقعده بهذا التبويب فقط. وبصمات رقمية للبطاقات المشاهدة تنحفظ دائماً على جهاز المضيف (مو نصها ولا إجاباتكم) حتى ما تتكرر بين السهرات، لين تمسحونها؛ ولو لعبتوا على جهاز واحد تنحفظ الاسمين والتفضيلات أيضاً. هوية جهاز «ألعاب» المشتركة لكل الألعاب (مفتاح توقيع غير قابل للاستخراج بـIndexedDB) ما يمسحها زر Couples.</p>' +
      '<div class="cp-row"><button type="button" class="cp-btn ghost sm" id="coClearData">🧹 مسح بيانات Couples من هذا الجهاز</button></div>' +
      '<p class="cp-sub">المسح يشيل بيانات Couples من هذا المتصفح واستكمال/مقعد هذا التبويب ورابط الدعوة من شريط العنوان. ما يمسح جهاز الشريك، ولا غرفة مفتوحة بتبويب ثانٍ، ولا سجل المتصفح/الحافظة/اللقطات، ولا سجلات الوسيط، ولا يبطل دعوة سبق وصلت شريكك.</p></div>';
    homeNote = "";
    var resBtn = document.getElementById("coResume");
    if (resBtn) resBtn.onclick = function () { if (me != null || !claimLocalTransition()) return; resBtn.disabled = true; resumeRoom(resume); };
    var disBtn = document.getElementById("coDiscardResume");
    if (disBtn) disBtn.onclick = function () {
      if (!confirm("إبطال دعوة الغرفة السابقة وحذف استكمالها من هذا التبويب؟ رابط الدعوة ما عاد يشتغل.")) return;
      clearResume(); homeNote = "أُبطلت دعوة الغرفة السابقة وحُذف استكمالها."; home();
    };
    var clearBtn = document.getElementById("coClearData");
    if (clearBtn) clearBtn.onclick = function () {
      if (me != null) return;
      if (!confirm("مسح بيانات Couples من هذا الجهاز؟ بينمسح الاسمين والتفضيلات وبصمات البطاقات واستكمال/مقعد هذا التبويب ورابط الدعوة من العنوان. جهاز الشريك وسجل المتصفح ما ينمسحان، والدعوة اللي وصلت شريكك ما تبطل بهذا وحده.")) return;
      if (!claimLocalTransition()) return;
      clearCouplesData(); cleanLocalSession();
      homeNote = "انمسحت بيانات Couples من هذا الجهاز. 💗";
      home();
    };
    document.getElementById("coCreate").onclick = function () {
      if (me != null || !claimLocalTransition()) return; // نقرة ثانية لا تنشئ غرفة ثانية فوق الأولى
      myName = document.getElementById("coName").value.trim() || "الأول";
      createRoom(code5());
    };
    document.getElementById("coJoin").onclick = function () {
      if (me != null || !claimLocalTransition()) return; // ولا انضمامين بمعرّفين من نقرة مزدوجة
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
    var st = snap.S;
    myName = (st.names && st.names[0]) || snap.myName || myName || "الأول"; // v2 بلا myName مكرر
    st.code = snap.code;
    st.rounds = expandSnapshotRounds(st.rounds, st.level); // مراجع v2/حرفية v1، وبلا أي إجابات مزروعة
    if (!st.kindCount) st.kindCount = deriveKindCount(st);
    st.picks = [null, null]; st.answers = [null, null]; st.chalEndsAt = 0;
    st.settingsVer = st.settingsVer || 1;
    /* الجاهزية/موافقة الجريء لا تُستعاد من لقطة: استكمال المضيف جلسة
       جديدة للموافقة، فالشريك يضغط «أوافق، جاهز» من جديد على الإعدادات
       نفسها قبل أي بدء — الموافقة لا تعيش محفوظة عبر الجلسات. */
    st.guestReadyVer = 0; st.guestDeclinedVer = 0;
    st.ridEpoch = (st.ridEpoch || 0) + 1; // أفعال ما قبل التحديث تصير بمعرّف قديم فتُرفض
    if (st.phase === "play" && st.rounds && st.rounds[st.idx]) {
      var r = st.rounds[st.idx];
      if (st.step === "reveal" || st.step === "rated") { st.recoveredReveal = true; st.recoveredRound = false; }
      else {
        st.step = r.kind === "guess" ? "secret" : (r.kind === "challenge" || r.kind === "coop") ? "do" : "both";
        st.chalDone = false; st.recoveredReveal = false; st.recoveredRound = true;
        if (r.kind === "challenge" || r.kind === "coop") st.chalEndsAt = Date.now() + r.secs * 1000;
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
          settingsVer: 1, guestReadyVer: 0, guestDeclinedVer: 0, gameSeq: 0, ridEpoch: 0, seatEverFilled: false };
    if (!S.picks) S.picks = [null, null];
    if (!S.answers) S.answers = [null, null];
    net = window.WshNet.ns("couples").host(code, {
      key: roomKey, onReject: onReject,
      onConflict: function () { rejectNote = "⚠️ نسخة ثانية من غرفتكم مفتوحة بنفس الرابط (تبويب/جهاز آخر) — أغلقوا وحدة منها حتى ما تتعارض الحالات."; paintConn(); },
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
            guestPid = pid; farewellGuestPid = pid; guestSeenAt = Date.now(); S.names[1] = nm; S.guestReadyVer = 0; S.guestDeclinedVer = 0; S.seatEverFilled = true;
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
        else if (m.t === "act" && pid === guestPid) act(1, m.act, m.v, m.rid, m.meta);
        else if (m.t === "leave" && (pid === guestPid ||
            /* مغادرة بعد استعادة المضيف قبل نبض استعادة المقعد: guestPid لسه
               فارغاً، لكن سر المقعد المرفق يثبت أن المغادر هو صاحب المقعد —
               فتُقبل مغادرته وتُبطل الدعوة بتدوير المفتاح بدل تجاهلها. */
            (S.seatEverFilled && m.seat && seatToken && window.WshNet.secretEq(String(m.seat), seatToken)))) guestLeft();
      },
      onLeave: function (pid) { if (pid === guestPid) paintConn(); }, // مؤشر الحضور يبيّن الانقطاع وآخر ظهور، بلا إعادة رسم تمسح كتابة المضيف
      onStatus: function (st) { connState = st; paintConn(); if (S && S.phase === "lobby") render(); }
    });
    mountHostOps();
    render();
  }
  /* مغادرة الضيف: المقعد يتحرّر وسرّه يُدوَّر (جلسته القديمة ما ترجع)،
     واللعبة الجارية ترجع للردهة بلا نقاط — بديل جديد يحتاج موافقة المضيف. */
  function guestLeft() {
    if (leaving || !S) return;
    cancelPresenceCheck(""); // مغادرة الشريك تلغي أي تأكيد جارٍ: رده المتأخر لا يبدأ شيئاً
    var nm = S.names[1];
    guestPid = null; farewellGuestPid = null; guestSeenAt = 0; seatToken = window.WshNet.rid();
    appliedAids[1] = {}; lastApplied[1] = null; lastActAt[1] = 0; // مقعد جديد: هويات أفعال الضيف السابق لا تحجب البديل
    S.names[1] = ""; S.guestReadyVer = 0; S.guestDeclinedVer = 0; pendingGuest = null;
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
              guestDeclined: (S.guestDeclinedVer || 0) > 0 && (S.guestDeclinedVer || 0) === (S.settingsVer || 1) && !!S.names[1], noHearts: !!S.noHearts,
              rid: currentRid(), recoveredReveal: !!S.recoveredReveal, recoveredRound: !!S.recoveredRound, idx: S.idx,
              total: S.rounds.length, maxHearts: S.maxHearts || 0, hearts: S.hearts, pts: S.pts, subject: S.subject, step: S.step,
              round: r ? sanitizeRounds([r])[0] : null, you: player, // بلا ref داخلي للضيف
              iPicked: S.picks[player] != null, otherPicked: S.picks[1 - player] != null,
              iAnswered: S.answers[player] != null, otherAnswered: S.answers[1 - player] != null };
    if ((S.step === "reveal" || S.step === "rated") && !S.recoveredReveal) { v.picks = S.picks; v.answers = S.answers; }
    if (r && (r.kind === "challenge" || r.kind === "coop")) {
      v.chalDone = !!S.chalDone;
      // المتبقي من ساعة المضيف لحظة الإرسال: الضيف يبني موعده المحلي منه فما تفرق ساعة جهازه
      if (S.step === "do" && S.chalPausedMs) v.chalRemain = S.chalPausedMs;
      else if (S.step === "do" && S.chalEndsAt) v.chalRemain = Math.max(0, S.chalEndsAt - Date.now());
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
    var check = { nonce: window.WshNet.rid(), ver: S.settingsVer || 1, mode: S.mode, len: S.len, level: S.level, noHearts: !!S.noHearts,
                  pid: guestPid, epoch: hostEpoch, at: Date.now(), timer: null };
    presenceCheck = check; presenceNote = "";
    check.timer = setTimeout(function () {
      if (presenceCheck !== check) return; // رُدّ عليه أو أُلغي: مؤقت قديم لا يمس محاولة جديدة
      presenceCheck = null;
      presenceNote = "⚠️ ما رد شريكك على تأكيد الحضور خلال ٥ ثوانٍ، فما بدأنا اللعبة وبقينا بالردهة. " +
        "يمكن أغلق الصفحة أو انقطع اتصاله بعد ما ضغط «جاهز» — تأكد إنه فاتح الغرفة الحين ومحدّث صفحته ثم اضغط «ابدأ السهرة» من جديد.";
      lastReadyNow = guestReadyNow(); render();
    }, PRESENCE_TIMEOUT_MS);
    try { net.send(guestPid, { t: "presence-check", nonce: check.nonce, settingsVer: check.ver, mode: check.mode, len: check.len, level: check.level, noHearts: check.noHearts }); }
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
    if (+m.settingsVer !== check.ver || m.mode !== check.mode || +m.len !== check.len || m.level !== check.level || !!m.noHearts !== check.noHearts ||
        (S.settingsVer || 1) !== check.ver || S.mode !== check.mode || S.len !== check.len || S.level !== check.level || !!S.noHearts !== check.noHearts) {
      cancelPresenceCheck("⚠️ رد شريكك على إعدادات مختلفة عن اللي طلبت البدء عليها، فما بدأنا اللعبة — راجعوا الإعدادات واضغطوا جاهز ثم ابدأ من جديد.");
      render(); return;
    }
    if (!guestReadyNow()) return; // جاهزية/حضور سقطا أثناء الانتظار: لا بدء
    cancelPresenceCheck(""); // استهلاك المحاولة قبل البدء: الرد المكرر بعدها لا يجد شيئاً
    startGame();
  }

  function startGame() {
    if (!S || S.phase !== "lobby" || leaving || !guestReadyNow()) return; // بدء مزدوج/بلا جاهزية حاضرة للإصدار الحالي مستحيل
    S.gameSeq = (S.gameSeq || 0) + 1; finishSent = false; // انتهاء السهرة السابقة لا يحجب حدث انتهاء هذه
    appliedAids = [{}, {}]; lastApplied = [null, null]; lastActAt = [0, 0]; // سهرة جديدة: هويات أفعالها من الصفر
    S.rounds = buildRounds(S.mode, S.len, S.level);
    S.idx = 0; S.hearts = 0; S.pts = [0, 0]; S.phase = "play"; S.kindCount = {}; S.maxHearts = S.noHearts ? 0 : S.rounds.reduce(function (a, r) { return a + roundWeight(r); }, 0);
    beginRound();
  }
  function roundWeight(r) { return r.kind === "coop" ? 0 : (r.kind === "either" || r.kind === "talk" || r.kind === "scenario") ? 2 : 1; }
  function beginRound() {
    var rk = S.rounds[S.idx].kind;
    S.kindCount = S.kindCount || {}; S.subject = (S.kindCount[rk] || 0) % 2; S.kindCount[rk] = (S.kindCount[rk] || 0) + 1; S.picks = [null, null]; S.answers = [null, null];
    var r = S.rounds[S.idx];
    S.step = r.kind === "guess" ? "secret" : (r.kind === "challenge" || r.kind === "coop") ? "do" : "both";
    S.chalDone = false; S.recoveredReveal = false; S.recoveredRound = false;
    S.chalEndsAt = (r.kind === "challenge" || r.kind === "coop") ? Date.now() + r.secs * 1000 : 0; S.chalPausedMs = 0; // مؤقت التحدي يبدأ عند المضيف ويُزامَن للضيف بالمتبقي
    sync();
  }
  /* جدول صلاحيات الإجراءات: كل فعل مربوط بنوع الجولة وخطوتها ودور فاعلها.
     أي فعل خارج الجدول يُرفض صامتاً — الضيف (أو مضيف يضغط بسرعة) لا يقدر
     يقفز خطوة، ولا يقيّم مرتين، ولا ينهي تحدياً لم يبدأ، ولا يتخطى من الكشف. */
  var PERMS = {
    ready:     { phase: "lobby", role: "guest" },
    decline:   { phase: "lobby", role: "guest" },
    pick:      { kinds: ["guess", "either", "scenario"], steps: ["secret", "guess", "both"] },
    write:     { kinds: ["talk"], steps: ["both"] },
    rate:      { kinds: ["talk"], steps: ["reveal"] },
    done:      { kinds: ["challenge", "coop"], steps: ["do"] },
    skip:      { kinds: ["challenge", "coop"], steps: ["do"] },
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
  function markApplied(player, aid, rid, a) {
    var now = Date.now();
    lastActAt[player] = now;
    lastApplied[player] = { aid: aid, rid: rid, action: a, at: now };
    if (aid) {
      appliedAids[player][aid] = now;
      var keys = Object.keys(appliedAids[player]);
      if (keys.length > 400) keys.slice(0, keys.length - 400).forEach(function (k) { delete appliedAids[player][k]; });
    }
  }
  function act(player, a, v, rid, meta) {
    if (!canAct(player, a)) return false;
    /* انقطاع الشريك يجمّد تقدم اللعب عند المضيف أيضاً، لا البدء فقط:
       فعل المضيف وحده (تخطي/التالي/سويناها/تقييم/اختيار) أثناء غياب
       الضيف عن عتبة الصمت أو قبل رجوع مقعده بعد استعادة لا يُطبَّق —
       «ما نكمل بدونه» وعد الواجهة. فعل الضيف نفسه وصوله دليل حضوره،
       والمغادرة/الإنهاء يبقيان متاحين دائماً خارج act(). */
    if (player === 0 && S.phase === "play" && S.names[1] && !guestPresentNow()) return false;
    /* هوية الفعل: إجراء:قيمة@معرّف-جولة/مرحلة. aid مطبّق سابقاً يُرفض
       دائماً ولو بعد دقائق (إعادة تشغيل/إعادة إرسال بعد ضياع حالة) —
       ونردّ بالحالة الحالية حتى يصفّي الضيف فعله المعلّق. */
    var aid = (meta && meta.aid) || (a + ":" + (v == null ? "" : (a === "write" ? "" : v)) + "@" + (rid != null ? rid : currentRid()));
    if (appliedAids[player][aid]) { if (player === 1) sendGuest(); return true; }
    if (a === "ready" || a === "decline") {
      /* الجاهزية/الرفض مربوطان بإصدار الإعدادات اللي شافها الضيف: قرار
         متأخر لإعدادات تغيّرت يُرفض ولا يفعّل البدء ولا يرفض الجديد. */
      if (+v !== (S.settingsVer || 1)) { sendGuest(); return false; }
      markApplied(player, aid, rid, a);
      if (a === "ready") { S.guestReadyVer = S.settingsVer || 1; S.guestDeclinedVer = 0; }
      else { S.guestDeclinedVer = S.settingsVer || 1; S.guestReadyVer = 0; cancelPresenceCheck(""); }
      presenceNote = ""; sync(); return true; // قرار جديد يمسح شرح فشل سابق
    }
    if (rid != null && rid !== currentRid()) return false; // فعل من شاشة/جولة سابقة (نقر مزدوج/تأخر شبكة)
    /* فعل لاحق مختلف من اللاعب نفسه: rid وحده لا يصدّ نقرة ثانية وقعت
       على زر الشاشة الجديدة بمعرّفها الجديد (done ثم next، rate ثم next،
       next ثم skip/done، pick ثم skipround). القاعدة بهوية لا بمهلة فقط:
       أرضية 300ms لأي فعل ثانٍ، وتمتد لـ1100ms إذا لم يثبت قصد يميّزه
       عن سلسلة نقر (meta.chain: مصدر برمجي/مفتاح بلا تنقّل، أو عميل قديم
       بلا meta)؛ مؤشر بموضع مختلف فعلاً أو سهم+Enter يمر بعد الأرضية.
       فعل الشريك الآخر لا يتأثر، والمرفوض لا يُختم: إعادة إرسال الضيف
       المعلّقة بنفس aid بعد ١.٥ث تطبّقه لو كان مقصوداً. */
    var nowAct = Date.now(), prevApplied = lastApplied[player];
    if (prevApplied && prevApplied.aid !== aid) {
      var dtAct = nowAct - prevApplied.at;
      if (dtAct < 300) return false;
      if (dtAct < 1100 && (!meta || meta.chain !== false)) return false;
    }
    var r = S.rounds[S.idx]; if (!r) return false;
    if (a === "skipround") { // تخطي جولة قبل حسمها يخرجها من سقف القلوب — بلا عقوبة
      markApplied(player, aid, rid, a);
      S.maxHearts = Math.max(0, (S.maxHearts || 0) - roundWeight(r)); advance(); return true;
    }
    if (a === "next") { markApplied(player, aid, rid, a); advance(); return true; }
    if (r.kind === "guess") {
      if (S.step === "secret" && a === "pick" && player === S.subject && Number.isInteger(+v) && +v >= 0 && +v < r.opts.length) { S.picks[S.subject] = +v; S.step = "guess"; }
      else if (S.step === "guess" && a === "pick" && player === 1 - S.subject && Number.isInteger(+v) && +v >= 0 && +v < r.opts.length) {
        S.picks[player] = +v;
        if (+v === S.picks[S.subject]) { S.hearts = Math.min(S.maxHearts || 0, S.hearts + 1); }
        S.step = "reveal";
      } else return false;
    } else if (r.kind === "either" || r.kind === "scenario") {
      if (S.step !== "both" || a !== "pick" || S.picks[player] != null || !Number.isInteger(+v) || !(+v >= 0 && +v < r.opts.length)) return false;
      S.picks[player] = +v;
      if (S.picks[0] != null && S.picks[1] != null) {
        if (S.picks[0] === S.picks[1]) { S.hearts = Math.min(S.maxHearts || 0, S.hearts + 2); }
        S.step = "reveal";
      }
    } else if (r.kind === "talk") {
      if (S.step === "both" && a === "write" && S.answers[player] == null) {
        S.answers[player] = String(v || "🎙️ (بيقولها بصوت)").slice(0, 400);
        if (S.answers[0] != null && S.answers[1] != null) S.step = "reveal";
      } else if (S.step === "reveal" && a === "rate") { if (!Number.isInteger(+v) || +v < 0 || +v > 2) return false; S.hearts = Math.min(S.maxHearts || 0, S.hearts + (+v)); S.step = "rated"; }
      else return false;
      if (S.step === "rated") { /* زر التالي يظهر */ }
    } else if (r.kind === "challenge" || r.kind === "coop") {
      if (a === "done" && S.step === "do") { S.chalDone = true; S.hearts = Math.min(S.maxHearts || 0, S.hearts + roundWeight(r)); S.step = "reveal"; }
      else if (a === "skip" && S.step === "do") { S.chalDone = false; S.maxHearts = Math.max(0, (S.maxHearts || 0) - roundWeight(r)); S.step = "reveal"; }
      else return false;
    }
    markApplied(player, aid, rid, a); // الختم عند التطبيق فقط: فعل مرفوض لا يقفل اللي بعده
    sync();
    return true;
  }

  /* ---------- الضيف ---------- */
  var guestHelloFn = null;
  function guestHello() { if (guestHelloFn) guestHelloFn(); }
  function resendPendingAct() {
    if (me !== 1 || !net || !pendingAct) return;
    if (Date.now() - pendingAct.at < 1500) return; // لا إغراق: إعادة بعد مهلة/رجوع اتصال فقط
    pendingAct.at = Date.now();
    net.send({ t: "act", act: pendingAct.a, v: pendingAct.v, rid: pendingAct.rid,
               meta: { aid: pendingAct.aid, chain: pendingAct.chain } });
  }
  function joinRoom(code) {
    me = 1; joined = false; hostSeenAt = 0; joinPhase = "waiting"; currentCode = code; hostAway = false; pendingAct = null;
    guestPresenceNote = ""; guestPresenceNoteAt = 0; lastPresenceNonce = "";
    /* معرّف pid جديد لكل تحميل صفحة عمداً (لا معرّف دائم يربط جلسات الضيف
       عند الوسيط): هوية توقيع الجهاز ثابتة بـIndexedDB، والرجوع للمقعد
       بسرّ cp_seat بالجلسة، وبدونه طلب استبدال يوافق عليه المضيف. */
    newScreen();
    myPid = window.WshNet.newPid("cp");
    /* مفتاح تخزين المقعد ببصمة الرمز لا الرمز نفسه (الرمز ٦ أرقام: البصمة
       تمنع القراءة العابرة فقط، وتخمينها تافه لمن يملك التخزين). مفتاح
       قديم cp_seat_<code> يُرحَّل ويُمسح أول انضمام بعد التحديث. */
    var seatHash = 0x811c9dc5, codeStr = "alaab-couples-seat\0" + code;
    for (var ci = 0; ci < codeStr.length; ci++) seatHash = Math.imul(seatHash ^ codeStr.charCodeAt(ci), 0x01000193);
    var seatKey = "cp_seat_" + (seatHash >>> 0).toString(16).padStart(8, "0");
    var mySeat = null;
    try {
      mySeat = sessionStorage.getItem(seatKey);
      var legacySeat = sessionStorage.getItem("cp_seat_" + code);
      if (legacySeat) {
        if (!mySeat) { mySeat = legacySeat; sessionStorage.setItem(seatKey, legacySeat); }
        sessionStorage.removeItem("cp_seat_" + code);
      }
    } catch (e) {}
    guestSeatToken = mySeat;
    app.innerHTML = '<div class="cp-card cp-pass"><div class="big">💗</div><h2>جاري الدخول للغرفة ' + esc(code) + "…</h2>" +
      '<p class="cp-sub">إذا طوّلت، تأكد من الرمز وإن شريكك فاتح الغرفة' + (roomKey ? "." : " — وإن غرفته مشفّرة فلازم تفتح رابط الدعوة كاملاً.") + "</p>" + connLine() + "</div>";
    net = window.WshNet.ns("couples").join(code, myPid, {
      key: roomKey, hostFp: hostFp, onReject: onReject,
      seatStorage: "none", // مقعد Couples الحقيقي cp_seat بالجلسة؛ سر WshNet الدائم كان يتراكم بلا استعمال (pid جديد كل تحميل)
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
              m.mode === V.mode && +m.len === V.len && m.level === V.level && !!m.noHearts === !!V.noHearts) {
            lastPresenceNonce = m.nonce;
            guestPresenceNote = "⏳ المضيف يتحقق من حضورك الحين قبل البدء — أكّدنا له، واللعبة تبدأ حالاً إذا وصله الرد.";
            guestPresenceNoteAt = Date.now();
            if (net) net.send({ t: "presence-ack", nonce: m.nonce, settingsVer: V.settingsVer, mode: V.mode, len: V.len, level: V.level, noHearts: !!V.noHearts });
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
    /* اقرأ هوية البوابة قبل claim: claim يستهلك gateMeta (يصفّره) حتى لا
       يُعاد استعمال نقرة واحدة لانتقالين، فقراءة chain بعده كانت تجعل
       كل فعل مؤشر مقصود «سلسلة» فيرفضه المضيف حتى ١١٠٠ms بعد فعل
       اللاعب نفسه السابق (done بعد next بنصف ثانية لا يطبَّق صامتاً). */
    var gm = gateMeta;
    if (!claimLocalTransition()) return false; // نقرة ثانية على شاشة جديدة لا تُرسل أصلاً
    var r = rid != null ? rid : (me === 0 ? currentRid() : (V ? V.rid : null));
    /* هوية قانونية: إجراء:قيمة@جولة/مرحلة (write بلا نصها في الهوية).
       chain من بوابة النقر: بلا نقرة مقبولة للتو = مصدر مجهول = سلسلة. */
    var aid = a + ":" + (v == null || a === "write" ? "" : v) + "@" + ((a === "ready" || a === "decline") ? "lobby:" + v : r);
    var chain = !(gm && performance.now() - gm.at < 100) || gm.chain;
    if (me === 0) return act(0, a, v, r, { aid: aid, chain: chain }); // مرفوض عند المضيف (انقطاع/سلسلة): الأزرار ترجع فوراً لا بعد ٣ث
    if (!net) return false;
    pendingAct = { a: a, v: v, rid: r, aid: aid, chain: chain, at: Date.now() };
    net.send({ t: "act", act: a, v: v, rid: r, meta: { aid: aid, chain: chain } });
    return true;
  }

  /* ---------- العرض (مشترك) ---------- */
  function curView() { return me === 0 ? viewFor(0) : V; }
  function renderScore(v) {
    if (!v || v.phase === "lobby") { scoreEl.hidden = true; return; }
    scoreEl.hidden = false;
    scoreEl.innerHTML = v.noHearts ? "<span>🤝 بلا قلوب — بس سوالف وقرب</span>" : "<span>💗 قلوبكم: " + v.hearts + "</span>";
  }
  function pendingHtml() {
    if (me !== 0 || !pendingGuest) return "";
    return '<div class="cp-card" role="alert"><p class="cp-q">🔒 «' + esc(pendingGuest.name) + '» يطلب يدخل بدل شريكك الحالي (' +
      esc(S.names[1] || "—") + ') — المقعد مقفل وما يتبدل إلا بموافقتك.</p>' +
      '<div class="cp-row"><button type="button" class="cp-btn" id="coAcceptGuest" data-remote-never>✅ وافق على الاستبدال</button>' +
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
      appliedAids[1] = {}; lastApplied[1] = null; lastActAt[1] = 0; // بديل مقعد: هويات سلفه لا تحجبه
      S.guestReadyVer = 0; S.guestDeclinedVer = 0; S.seatEverFilled = true; pendingGuest = null; partnerLeftNote = "";
      seatToken = window.WshNet.rid(); // سر جديد: جلسة الضيف السابق لا تستعيد المقعد
      /* الاستبدال يدوّر مفتاح الغرفة أيضاً: المستبدَل يحتفظ بالدعوة القديمة،
         فبلا تدوير يقدر يفك حالة الشريك الجديد. نسلّم الجديد المفتاح وسر
         مقعده عبر القناة القديمة ثم نعيد الغرفة بالمفتاح الجديد. حدّ صريح:
         التسليم بقناة مقعد الشريك الجديد الخاصة (ECDH في WshNet) لا
         بالمفتاح المشترك، فحامل دعوة قديمة يتنصّت لحظة التدوير لا
         يلتقط المفتاح الجديد ولا سرّ المقعد (P1-2/P1-3). */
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
      '<div class="cp-row" style="justify-content:space-between;margin-bottom:.4rem"><button type="button" class="cp-btn ghost sm" data-act="skipround" data-rid="' + esc(v.rid) + '">تخطي هالجولة ⏭️</button>' + leaveButtonsHtml() + "</div>" +
      '<div class="cp-prog"><i style="width:' + pct + '%"></i></div><div class="cp-meta"><span>💞 Couples — جهازين</span><span>الجولة ' +
      Math.min(v.idx + 1, v.total) + " من " + v.total + "</span></div>";
  }
  function render() {
    /* مسودة كتابة جارية لا تضيع بإعادة رسم سببها فعل الشريك أو عبور عتبة
       انقطاع: تُحفظ بقيمتها وموضع مؤشرها وتركيزها وتُستعاد لنفس الجولة */
    var ta0 = document.getElementById("coWrite");
    var draft = ta0 ? { v: ta0.value, rid: curRenderRid, focus: document.activeElement === ta0,
                        sel: [ta0.selectionStart, ta0.selectionEnd] } : null;
    newScreen();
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
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-rid="' + esc(v.rid) + '" data-v="' + i + '"><span class="cp-key" aria-hidden="true">' + (i + 1) + "</span>" + esc(o) + "</button>"; }).join("") + "</div>"
          : '<div class="cp-pass"><div class="big">🤫</div><h2>' + esc(v.names[v.subject]) + " يجاوب سرًّا…</h2><p class=\"cp-sub\">بعدها دورك تخمّن إجابته.</p></div>";
      } else if (v.step === "guess") {
        h += you !== v.subject
          ? '<span class="cp-tag">💘 خمّن إجابة ' + esc(v.names[v.subject]) + '</span><p class="cp-q">' + esc(r.q) + '</p><div class="cp-opts">' +
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-rid="' + esc(v.rid) + '" data-v="' + i + '"><span class="cp-key" aria-hidden="true">' + (i + 1) + "</span>" + esc(o) + "</button>"; }).join("") + "</div>"
          : '<div class="cp-pass"><div class="big">🎯</div><h2>' + esc(v.names[other]) + " يخمّن إجابتك…</h2><p class=\"cp-sub\">يعرفك زين؟ نشوف.</p></div>";
      } else if (v.recoveredReveal) {
        h += '<p class="cp-verdict">♻️ انحسمت هالجولة قبل تحديث المضيف</p><p class="cp-sub" style="text-align:center">قلوبها محسوبة، وإجاباتها ما انحفظت فما نعرضها من جديد.</p>' + nextBtn();
      } else {
        var ok = v.picks[other] === v.picks[v.subject] || v.picks[0] === v.picks[1];
        h += '<p class="cp-verdict">' + (ok ? "🎯 عرفها! قلب لكم 💗" : "🙈 ما عرفها هالمرة") + '</p><p class="cp-q" style="text-align:center">' + esc(r.q) + "</p>" +
          '<div class="cp-reveal"><div><b>' + esc(v.names[v.subject]) + " (الإجابة)</b><p>" + esc(r.opts[v.picks[v.subject]]) + "</p></div>" +
          "<div><b>" + esc(v.names[1 - v.subject]) + " (التخمين)</b><p>" + esc(r.opts[v.picks[1 - v.subject]]) + "</p></div></div>" + nextBtn();
      }
    } else if (r.kind === "either" || r.kind === "scenario") {
      if (v.step === "both") {
        h += v.iPicked
          ? '<div class="cp-pass"><div class="big">⏳</div><h2>اخترت… ننتظر ' + esc(v.names[other]) + '</h2><p class="cp-sub">أول ما يختار تنكشف النتيجة عندكم الاثنين.</p></div>'
          : '<span class="cp-tag">' + (r.kind === "scenario" ? "🎬 موقف — اختيارك سرّي" : "⚖️ اختيارك سرّي") + '</span><p class="cp-q" style="text-align:center">' + (r.kind === "scenario" ? esc(r.q) : "هذا… ولا ذاك؟") + '</p><div class="' + (r.kind === "scenario" ? "cp-opts" : "cp-big") + '">' +
            r.opts.map(function (o, i) { return '<button type="button" class="cp-opt" data-act="pick" data-rid="' + esc(v.rid) + '" data-v="' + i + '"><span class="cp-key" aria-hidden="true">' + (i + 1) + "</span>" + esc(o) + "</button>"; }).join("") + "</div>";
      } else if (v.recoveredReveal) {
        h += '<p class="cp-verdict">♻️ انحسمت هالجولة قبل تحديث المضيف</p><p class="cp-sub" style="text-align:center">قلوبها محسوبة (التطابق = قلبان +٢)، واختياراتها ما انحفظت فما نعرضها من جديد.</p>' + nextBtn();
      } else {
        var match = v.picks[0] === v.picks[1];
        h += '<p class="cp-verdict">' + (match ? (v.noHearts ? "💗 تطابقتوا!" : "💗 تطابقتوا! قلبان") : "🌗 اختلفتوا… سالفة حلوة") + '</p>' + (r.kind === "scenario" ? '<p class="cp-q" style="text-align:center">' + esc(r.q) + "</p>" : "") + '<div class="cp-reveal">' +
          "<div><b>" + esc(v.names[0]) + "</b><p>" + esc(r.opts[v.picks[0]]) + "</p></div>" +
          "<div><b>" + esc(v.names[1]) + "</b><p>" + esc(r.opts[v.picks[1]]) + "</p></div></div>" +
          (v.noHearts ? "" : '<p class="cp-sub" style="text-align:center">' + (match ? "التطابق = قلبان (+٢)." : "الاختلاف = بلا قلوب هالجولة.") + "</p>") + nextBtn();
      }
    } else if (r.kind === "talk") {
      if (v.step === "both") {
        h += '<span class="cp-tag">💬 ' + esc(r.tag) + '</span><p class="cp-q">' + esc(r.q) + "</p>" +
          (v.iAnswered
            ? '<div class="cp-pass"><div class="big">⏳</div><h2>وصلت إجابتك… ننتظر ' + esc(v.names[other]) + "</h2></div>"
            : '<textarea class="cp-write" id="coWrite" maxlength="400" autocomplete="off" spellcheck="false" placeholder="اكتب إجابتك سرًّا…"></textarea>' +
              '<div class="cp-row"><button type="button" class="cp-btn" id="coSend" data-remote-never>أرسل إجابتي</button>' +
              '<button type="button" class="cp-btn ghost" id="coVoice" data-remote-never>🎙️ بقولها بصوت</button></div>');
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
    } else if (r.kind === "challenge" || r.kind === "coop") {
      h += '<span class="cp-tag">' + (r.kind === "coop" ? "🤝 تعاون — بلا قلوب" : "🎭 تحدي الثنائي") + " — " + r.secs + ' ثانية</span><p class="cp-q">' + esc(r.q) + "</p>";
      h += v.step === "do"
        ? '<div class="cp-timer" id="coTimer">' + Math.ceil((v.chalRemain != null ? v.chalRemain : r.secs * 1000) / 1000) + '</div>' +
          '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" data-act="done" data-rid="' + esc(v.rid) + '">' + (r.kind === "coop" ? "✅ خلصنا معًا" : "✅ سويناها!") + '</button>' +
          '<button type="button" class="cp-btn ghost" data-act="skip" data-rid="' + esc(v.rid) + '">تخطي</button></div>'
        : (v.chalDone ? '<p class="cp-verdict">💗 أحسنتم</p>'
                      : '<p class="cp-verdict">⏭️ تخطيتوا التحدي — ولا يهمكم، اللي بعدها أحلى</p>') + nextBtn();
    }
    app.innerHTML = h + "</div>";
    bindActs(); bindPending(); bindLeaveButtons();
    var timerEl = document.getElementById("coTimer");
    if (timerEl && v.round && (v.round.kind === "challenge" || v.round.kind === "coop") && v.step === "do") {
      // عدّاد فعلي عند الطرفين: الموعد مبني على متبقي المضيف (chalRemain) فالعدّ متزامن
      var deadline = Date.now() + (v.chalRemain != null ? v.chalRemain : v.round.secs * 1000);
      var tick = function () {
        if (partnerStale() || (me === 1 && hostAway)) deadline += 250; // تجميد العرض أثناء الانقطاع نظير موعد المضيف
        var left = Math.ceil((deadline - Date.now()) / 1000);
        timerEl.textContent = left > 0 ? left : "⏰ خلص الوقت!";
        if (left <= 0 && chalTick) { clearInterval(chalTick); chalTick = null; }
      };
      tick(); chalTick = setInterval(tick, 250);
    }
    if (draft && draft.rid === v.rid) {
      var ta1 = document.getElementById("coWrite");
      if (ta1 && ta1.value !== draft.v) ta1.value = draft.v;
      if (ta1 && draft.focus) {
        ta1.focus();
        try { ta1.setSelectionRange(draft.sel[0], draft.sel[1]); } catch (e) {}
      }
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
      var modeNames = { mix: "🌙 ليلة كاملة", guess: "💘 من يعرف الثاني", either: "⚖️ هذا ولا ذاك", talk: "💬 ذكريات وحوار", challenge: "🎭 تحديات", scenario: "🎬 مواقف", coop: "🤝 تعاون بلا قلوب" };
      var levelNames = { light: "🌤️ خفيف", romantic: "🌹 رومانسي", bold: "🔥 جريء (للبالغين)" };
      app.innerHTML = '<div class="cp-card cp-pass"><div class="big">💗</div><h2>أنت داخل غرفة ' + esc(v.names[0]) + "</h2>" +
        '<p class="cp-q">' + esc(modeNames[v.mode] || v.mode) + " · " + esc(levelNames[v.level] || v.level) + " · " + (v.len || 10) + " جولات" + (v.noHearts ? " · 🤝 بلا قلوب" : "") + "</p>" +
        (v.mode === "either" || v.mode === "mix" ? '<p class="cp-sub">⚖️ «هذا ولا ذاك»: التطابق = قلبان (+٢) لكم معًا، والاختلاف بلا قلوب وبلا عقوبة.</p>' : "") +
        (v.guestReady
          ? '<p class="cp-sub">✅ أنت جاهز على هالإعدادات — ننتظر المضيف يبدأ. لو تغيّرت الإعدادات بنطلب جاهزيتك من جديد.</p>'
          :  (v.level === "bold" ? '<p class="cp-sub">🔥 المستوى الجريء للبالغين ويحتاج موافقة الطرفين: بضغطك الزر تحت أنت تقرّ صراحةً إنك بالغ/ة وموافق/ة على هالمستوى الليلة، وبدء المضيف إقراره وموافقته؛ وتقدر تتخطى أو توقف أي جولة.</p>' : "") +
            '<p class="cp-sub">راجع اللعبة والمستوى، وإذا مناسبك اضغط جاهز. جاهزيتك مربوطة بهالإعدادات بالذات، وتقدر تتخطى أي جولة أثناء اللعب.</p>' +
            (v.guestDeclined ? '<p class="cp-sub" role="status">قلت إنك تفضّل مستوى ثاني على هالإعدادات — ما بيبدأ شي إلا بموافقتك. ننتظر المضيف يخفّض المستوى أو يغيّر الإعدادات، وبتوصلك من جديد للمراجعة؛ وتقدر تغيّر رأيك وتضغط جاهز.</p>' : "") +
            '<div class="cp-row" style="justify-content:center"><button type="button" class="cp-btn" id="coReady">' + (v.level === "bold" ? "✅ أنا بالغ/ة وأوافق على الجريء، جاهز نبدأ" : "✅ أوافق، جاهز نبدأ") + '</button>' +
            (v.guestDeclined ? "" : '<button type="button" class="cp-btn ghost" id="coDecline">لا، أفضّل مستوى ثاني</button>') + "</div>") +
        (guestPresenceNote ? '<p class="cp-sub" id="coPresence" role="status">' + esc(guestPresenceNote) + "</p>" : "") +
        connLine() + '<div class="cp-row" style="justify-content:center">' + leaveButtonsHtml() + "</div></div>";
      var rb = document.getElementById("coReady");
      if (rb) rb.onclick = function () { if (rb.disabled) return; rb.disabled = true; if (!sendAct("ready", v.settingsVer)) rb.disabled = false; };
      var db = document.getElementById("coDecline");
      if (db) db.onclick = function () { if (db.disabled) return; db.disabled = true; if (!sendAct("decline", v.settingsVer)) db.disabled = false; };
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
      [["mix", "🌙 ليلة كاملة"], ["guess", "💘 من يعرف الثاني"], ["either", "⚖️ هذا ولا ذاك"], ["talk", "💬 ذكريات وحوار"], ["challenge", "🎭 تحديات"], ["scenario", "🎬 مواقف"], ["coop", "🤝 تعاون"]].map(function (m) {
        return '<button type="button" data-m="' + m[0] + '" aria-pressed="' + (S.mode === m[0]) + '">' + m[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="cp-len"><span>المستوى:</span>' +
      [["light", "🌤️ خفيف"], ["romantic", "🌹 رومانسي"], ["bold", "🔥 جريء (للبالغين)"]].map(function (m) {
        return '<button type="button" data-l="' + m[0] + '" aria-pressed="' + (S.level === m[0]) + '">' + m[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="cp-len"><span>الطول:</span>' +
      [6, 10, 16, 24].map(function (n) { return '<button type="button" data-n="' + n + '" aria-pressed="' + (S.len === n) + '">' + n + " جولات</button>"; }).join("") + "</div>" +
      '<div class="cp-len"><span>القلوب:</span>' +
      '<button type="button" data-h="1" aria-pressed="' + !S.noHearts + '">💗 بقلوب</button>' +
      '<button type="button" data-h="0" aria-pressed="' + !!S.noHearts + '">🤝 بلا قلوب</button></div>' +
      (S.level === "bold" ? '<p class="cp-sub">🔥 المستوى الجريء للبالغين: بضغطك «ابدأ السهرة» أنت تقرّ صراحةً إنك بالغ/ة وموافق/ة على هالمستوى الليلة' + (guestReadyNow() ? "، وشريكك أقرّ ووافق بضغطه زر الجاهزية على هالإعدادات." : "، وشريكك يقرّ ويوافق بضغطه زر الجاهزية على هالإعدادات قبل ما تقدر تبدأ.") + "</p>" : "") +
      '<div class="cp-row"><button type="button" class="cp-btn" id="coStart" ' + (guestReadyNow() && !presenceCheck ? "" : "disabled") + ">" +
        (presenceCheck ? "⏳ نتحقق من حضور شريكك…" : "▶ ابدأ السهرة") + "</button></div>" +
      (presenceCheck
        ? '<p class="cp-sub" id="coPresence" role="status">⏳ أرسلنا تأكيد حضور جديد لشريكك على هالإعدادات بالذات وننتظر رده — ما تبدأ اللعبة إلا إذا رد الحين؛ لو ما رد بنبقى بالردهة.</p>'
        : presenceNote ? '<p class="cp-sub" id="coPresence" role="alert">' + esc(presenceNote) + "</p>" : "") +
      ((S.guestDeclinedVer || 0) === (S.settingsVer || 1) && S.names[1] ? '<p class="cp-sub" role="alert">شريكك قال إنه يفضّل مستوى ثاني على هالإعدادات — خفّض المستوى أو غيّر الإعدادات، وبيحتاج يوافق من جديد قبل البدء. ما بيبدأ شي بدون موافقته.</p>' : "") +
      (S.names[1] && !guestPresentNow() ? '<p class="cp-sub">شريكك غير حاضر الآن (انقطع أو أغلق الصفحة) — البدء معطّل حتى يرجع نبضه، ولو كان ضاغط «جاهز» قبل انقطاعه.</p>' :
       S.names[1] && !guestReadyNow() ? '<p class="cp-sub">ننتظر شريكك يضغط «جاهز» على هالإعدادات بالذات بعد ما يشوف اللعبة والمستوى.</p>' : "") +
      (S.names[1] && guestReadyNow() && !presenceCheck ? '<p class="cp-sub">✅ شريكك جاهز على هالإعدادات — البدء بيتحقق من حضوره الحين قبل ما تبدأ اللعبة.</p>' : "") +
      '<div class="cp-row">' + leaveButtonsHtml() + "</div></div>";
    /* أي تغيير إعدادات يرفع إصدارها: جاهزية الشريك السابقة (أو المتأخرة بالشبكة)
       تصير لإصدار قديم فلا تفعّل البدء حتى يضغط جاهز على الجديد. */
    app.querySelectorAll("[data-m]").forEach(function (b) { b.onclick = function () { if (S.mode === b.dataset.m) return; S.mode = b.dataset.m; bumpSettings(); sync(); }; });
    app.querySelectorAll("[data-l]").forEach(function (b) { b.onclick = function () { if (S.level === b.dataset.l) return; S.level = b.dataset.l; bumpSettings(); sync(); }; });
    app.querySelectorAll("[data-n]").forEach(function (b) { b.onclick = function () { if (S.len === +b.dataset.n) return; S.len = +b.dataset.n; bumpSettings(); sync(); }; });
    app.querySelectorAll("[data-h]").forEach(function (b) { b.onclick = function () { var nh = b.dataset.h === "0"; if (!!S.noHearts === nh) return; S.noHearts = nh; bumpSettings(); sync(); }; });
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
    app.innerHTML = '<div class="cp-hero"><p class="cp-kicker">خلصت السهرة</p><h1>' +
      (v.noHearts ? "🤝 سهرة بلا قلوب — بس قرب"
                   : !v.maxHearts ? "🌙 ما انلعبت جولة محسوبة — تخطيتوا الكل، فما فيه قلوب"
                   : "💞 قلوبكم " + v.hearts + " قلب") + "</h1></div>" +
      '<div class="cp-card cp-end">' + connLine() + '<div class="cp-row" style="justify-content:center">' +
      (me === 0 ? '<button type="button" class="cp-btn" id="coAgain">🔁 سهرة ثانية</button>' : '<p class="cp-sub">المضيف يقدر يبدأ سهرة ثانية — وبيطلب جاهزيتك من جديد قبلها.</p>') +
      '<a class="cp-btn ghost" style="text-decoration:none" href="couples.html">💞 قسم Couples</a>' +
      leaveButtonsHtml() + "</div></div>";
    var ag = document.getElementById("coAgain");
    if (ag) ag.onclick = function () {
      if (ag.disabled || S.phase !== "end" || !claimLocalTransition()) return; ag.disabled = true;
      S.phase = "lobby"; S.step = ""; S.guestReadyVer = 0; S.guestDeclinedVer = 0; bumpSettings(); sync(); // سهرة ثانية = إصدار إعدادات وجاهزية جديدان
    };
    bindLeaveButtons();
  }

  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href="couples.html"]') : null;
    if (!a || me == null) return;
    e.preventDefault();
    // بوابة الهوية capture حسمت النقرة (موضع/سلسلة/مرحلة) قبل وصولها هنا
    if (confirm(me === 0 ? "مغادرة مؤقتة لقسم Couples؟ غرفتك تستكملها من هذا التبويب لاحقاً."
                         : "مغادرة الغرفة لقسم Couples؟ بننظّف رابط الدعوة ومقعدك من جهازك."))
      leaveRoom("couples.html");
  });
  home();
})();
