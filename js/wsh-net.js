/* «ألعاب» — طبقة الاتصال بين شاشة المضيف والجوالات (كل الألعاب الشبكية).
 *
 * طرق تعمل معاً، وأي رسالة تصل من أكثر من طريق تُحسب مرة واحدة (mid):
 * 1) خادم غرف «ألعاب» نفسه (Cloudflare Workers + Durable Objects،
 *    alaab-rooms.alqzan12.workers.dev) للغرف المشفّرة بمفتاح دعوة: المضيف
 *    ينشئ غرفة خادم واعتمادها (r/j) يسافر في fragment الدعوة بجانب k/f،
 *    والمغلفات المشفّرة نفسها تسافر عبره موجّهة لمقعد بعينه (خصوصية مقعد:
 *    الخادم لا يسلّم مغلف مقعد لغيره ولا يقرأ محتواه — E2EE كما هي).
 *    النشر عبره أولاً؛ لا ack خلال ٢٫٥ ثانية أو خطأ/انقطاع = إعادة نشر عبر
 *    الوسيط العام تلقائياً (رجوع آمن، والتكرار يُصفّى عند المستقبل).
 *    غرف chan (مافيا/شفرة/قائد) مربوطة أيضاً متى طلب المضيف صراحة
 *    (h.server): محتواها مشفّر فوق هذه الطبقة بمفتاح ECDH لكل جوال،
 *    واعتمادها يسافر في fragment دعوتها الخاصة (r/j بجانب i أو cap)
 *    وداخل state المشفّرة (دخول يدوي/تدوير طرد). قنوات فحص البصمة
 *    (probe/superseded) والغرف بلا مفتاح ووضع local=1 لا تستعمله.
 *    إيقافه صراحة: noserver=1. صدقاً: الاشتراك في الوسيط العام يبقى قائماً
 *    جسراً لدعوات قديمة/جوالات لم يصلها r/j بعد، فيرى الوسيط معرّف قناة
 *    مشتقاً وتوقيت رسائل الرجوع فقط — لا محتوى ولا رسائل طريق الخادم.
 * 2) خادم وسيط عام (MQTT عبر WebSocket الآمن) على خادمين مستقلين احتياطاً لبعض.
 *    يعمل من أي شبكة (واي فاي أو بيانات الجوال) لأن كل جهاز يتصل بالخادم ولا يحتاج اتصالاً مباشراً.
 *    صدقاً: النشر QoS 0 (بلا تأكيد وصول) — رسالة أثناء انقطاع الوسيط تضيع، والتعافي
 *    يعتمد على إعادة اتصال العميل ونبضات إعادة الإرسال في كل لعبة (hello/state)، لا على الوسيط.
 * 3) اتصال مباشر WebRTC عبر PeerJS، إن نجح.
 * 4) BroadcastChannel لنوافذ المتصفح نفسه (التجربة على جهاز واحد). صدقاً: هذه القناة
 *    محلية داخل المتصفح ولا تغادر الجهاز، لكنها ليست مشفّرة بذاتها — التشفير أدناه
 *    يغطيها أيضاً متى وُجد مفتاح غرفة؛ وبلا مفتاح (وضع local=1) الرسائل صريحة بين
 *    نوافذ نفس المتصفح، وأي سكربت على نفس الأصل يقدر يقرأها. لا تستخدمها لغرفة حقيقية.
 *
 * التشفير والمصادقة طرف-لطرف (E2EE v2): إذا مُرّر h.key (مفتاح AES-GCM ‏256-bit
 * بصيغة base64url) تُشفَّر كل رسالة قبل خروجها، والوسيط لا يرى إلا ciphertext.
 * المفتاح يولّد عشوائياً عند منشئ الغرفة وينتقل فقط في fragment رابط الدعوة (#k=…)
 * داخل QR/الرابط — الـfragment لا يُرسل لأي خادم، والمفتاح لا يوضع أبداً في topic
 * الوسيط ولا في query الرابط ولا داخل أي رسالة.
 * فوق التشفير مصادقة لكل جهاز: زوج مفاتيح ECDSA P-256 يولّد على الجهاز ويُحفظ
 * في IndexedDB كمفتاح CryptoKey غير قابل للاستخراج (لا يغادر الجهاز ولا يُقرأ
 * كنص؛ مسح بيانات الموقع يدوّره)، فتحديث صفحة الجوال/التلفزيون لا يكسر المقعد
 * ولا يغيّر بصمة المضيف. إن تعذّر IndexedDB نرجع لهوية عابرة لكل تحميل، وعندها
 * سرّ مقعد 128-bit يصدره المضيف داخل التشفير ويحفظه الجوال يستعيد الربط بعد
 * التحديث ويُدوَّر عند كل استعادة — بلا سرّ لا إعادة ربط (انتحال يُرفض ويُبلَّغ).
 * والمفتاح العام يتبادل *داخل*
 * التشفير ويُربط بـpid عند أول ظهور (TOFU): رسالة لاحقة بنفس pid ومفتاح مختلف
 * تُرفض كمحاولة انتحال. بصمة مفتاح المضيف (SHA-256 مختصرة) تسافر في الدعوة
 * (#k=…&f=…) فيتحقق الجوال أن رسائل المضيف موقعة بمفتاح الدعوة نفسه، لا بمفتاح
 * أي حامل للمفتاح المشترك. داخل التشفير أيضاً seq متصاعد لكل مرسل وطابع زمني:
 * إعادة تشغيل مغلف ملتقط (حتى بمعرّف رسالة جديد) تُرفض، والرسالة خارج نافذة
 * ±١٠ دقائق من ساعة المستقبل تُرفض (ساعة الجهاز لازم تكون مضبوطة تقريباً).
 * فوق المفتاح المشترك قناة ECDH لكل مقعد (P1-2/P1-3): كل جهاز له زوج ECDH
 * ثابت، ومفتاحه العام يسافر داخل المغلف الموقّع فيرتبط بهوية الجهاز، وكل
 * رسالة لعب تُغلَّف ثانية بمفتاح AES مشتق بين المضيف وذلك المقعد وحده —
 * حامل دعوة يتنصّت على قنوات غيره يفك الغلاف المشترك فيجد غلافاً لا يفتحه:
 * لا سرّ مقعد ولا سرّ مقدّم ولا إجابة سرية ولا مفتاح rekey جديد. الطرفان
 * يحبسان رسائل اللعب حتى تتوفر قناة المقعد (الجوال يصافح __wsh_ec أولاً،
 * والمضيف لا يرسل حالة لجوّال لم يصافح بعد)؛ بلا قناة خلال المهلة تُسقط
 * الرسالة ولا تخرج بالغلاف المشترك وحده أبداً — مضيف/جوّال بتبويب قديم لا
 * يصافح لا يلعب حتى يحدّث، بدل تسريب الأسرار لحامل دعوة متنصّت. سرّ مقعد
 * الاستعادة يقدَّم داخل غلاف المقعد نفسه لا في المغلف المشترك.
 * حدّ TOFU الصريح: من يحمل رابط الدعوة ويسبق صاحب pid الحقيقي لأول رسالة يقدر
 * يحجز ذلك pid؛ معرّفات pid عشوائية قوية (crypto) فلا تُخمَّن، والحماية كاملة
 * بعد أول ظهور. رابط الدعوة سرّ: من يملكه عضو غرفة.
 * topic الوسيط ومعرّف PeerJS واسم BroadcastChannel لا يحملون رمز الغرفة المعروض
 * (٥-٦ أرقام) متى وُجد مفتاح: يُشتق معرّف قناة بـHMAC-SHA256 من المفتاح والرمز،
 * فمعرفة الرمز وحدها لا تكشف القناة ولا تسمح بالاشتراك فيها. المضيف يشترك أيضاً
 * في topic الرمز القديم للكشف فقط (عدّ محاولات الدخول بالرمز ورفضها بتحذير،
 * بلا تسليم أي رسالة منه). غرفة بلا مفتاح (قديمة/محلية) تعمل كما هي على topic
 * الرمز — وعلى الواجهة تحذير اللاعب أنها «غير مشفرة». دعوة قديمة بمفتاح بلا
 * بصمة (f=) تعمل مع تثبيت TOFU لمفتاح المضيف وتحذير legacy في حالة الاتصال.
 * غرف المافيا/الشفرة/ربط القائد (h.chan = سرّ دعوة/بصمة): لا مفتاح مشترك
 * (كل جوال له مفتاحه مع المضيف)، لكن معرّف القناة يُشتق PBKDF2 بطيء
 * (٦٠ ألف تكرار) من السرّ+الرمز وبادئة عامة «alaab/v3/» لا تسمّي اللعبة —
 * اشتراك شامل على الوسيط لا يكشف رمزاً ولا لعبة، والسرّ القصير القابل
 * للكتابة يدوياً (~٤٥ بت) لا يُكسر من معرّف القناة الملتقط إلا بكلفة
 * PBKDF2 لكل تخمين. بلا WebCrypto لا قناة (فشل مغلق، لا topic رمز مكشوف).
 * ملحوظة صدق: رسالة فحص تعارض المضيف (probe: iid+since موقّعة بهوية الجهاز وبصمتها
 * وHMAC بسرّ الغرفة، بلا بيانات لعبة، وعلى قناة مشتقة عند وجود مفتاح) ومعرّف
 * الجوال (pid) وتوقيت/حجم الرسائل وIP تبقى ظاهرة للوسيط؛ محتوى اللعبة
 * نفسه مشفّر وموقّع.
 *
 * انقطاع قصير لا يبتلع الرسالة: مغلف جاهز ولا طريق بعيد متصل (وسيط/مباشر)
 * يُحبس بطابور إرسال (سقف ١٢٨، ينتهي بعد ٣٠ ثانية) ويُرسل عند أول عودة،
 * ويُعاد نشره بحدّ ٣ محاولات عند أول نشاط من الطرف الآخر (نشر QoS0 قبل
 * عودة اشتراك الطرف الآخر يضيع عند الوسيط، والتكرار يُصفّى عند المستقبل)؛
 * BroadcastChannel المحلي يُسلَّم فوراً كالمعتاد والتكرار يُصفّى بـmid عند
 * المستقبل. وإغلاق الغرفة يعزل الاستقبال فوراً (لا onMsg بعد close ولو كان
 * الفك/الترتيب معلّقاً) لكنه يُكمل ختم ما بدأ قبل الإغلاق (رسالة مغادرة ثم
 * destroy فوراً تصل) قبل قطع النقل، بمهلة ٦٠٠ms.
 *
 * معاملات الرابط: local=1 (نوافذ محلية فقط) · nobc=1 · nopeer=1.
 * mq=…/ps=… (استبدال وسيط MQTT/PeerJS) تُتجاهل تماماً إلا بوضع مطور صريح
 * dev=1 مع تأكيد من المستخدم، ويظهر تحذير واجهة ثابت عند استعمال وسيط غير
 * افتراضي — رابط دعوة خبيث لا يقدر يحوّل لاعباً لوسيط المهاجم بصمت.
 */
(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  var DEFAULT_BROKERS = ["wss://broker.hivemq.com:8884/mqtt", "wss://broker.emqx.io:8084/mqtt"];
  var BROKERS = DEFAULT_BROKERS.slice(), peerOverride = null, brokerWarn = "", ignoredParams = [];
  (function brokerGate() {
    var mq = params.get("mq"), ps = params.get("ps");
    var wantMq = mq ? (mq === "none" ? [] : mq.split(",").filter(Boolean)) : null;
    var mqIsDefault = !wantMq || (wantMq.length > 0 && wantMq.every(function (u) { return DEFAULT_BROKERS.indexOf(u) >= 0; }));
    if (mqIsDefault && !ps) { if (wantMq) BROKERS = wantMq; return; }
    var dev = params.get("dev") === "1";
    var confirmed = false;
    if (dev && typeof window.confirm === "function") {
      try { confirmed = window.confirm("وضع مطور: هذا الرابط يطلب وسيط اتصال غير افتراضي" +
        (wantMq ? "\nMQTT: " + (wantMq.join(", ") || "بدون وسيط") : "") + (ps ? "\nPeerJS: " + ps : "") +
        "\nالوسيط يقدر يشوف توقيت الرسائل ومعرّفات الأجهزة — والمحتوى نفسه إن كانت الغرفة بلا مفتاح دعوة (بمفتاح يبقى مشفّراً). أكمل؟"); } catch (e) {}
    }
    if (!dev || !confirmed) {
      if (mq && !mqIsDefault) ignoredParams.push("mq");
      if (ps) ignoredParams.push("ps");
      if (ignoredParams.length && window.console) console.warn("[wsh-net] تجاهلنا معاملات وسيط غير افتراضي (" + ignoredParams.join(",") + ") — تحتاج dev=1 وتأكيداً");
      return;
    }
    if (wantMq) BROKERS = wantMq;
    if (ps) peerOverride = ps;
    brokerWarn = "⚠️ وضع مطور: وسيط اتصال غير افتراضي قيد الاستعمال" +
      (wantMq ? " · MQTT: " + (BROKERS.join(", ") || "بدون") : "") + (ps ? " · PeerJS: " + ps : "");
    function banner() {
      if (!document.body || document.getElementById("wsh-broker-warn")) return;
      var d = document.createElement("div");
      d.id = "wsh-broker-warn"; d.setAttribute("role", "alert");
      d.style.cssText = "position:fixed;inset-inline:0;top:0;z-index:2147483000;background:#b91c1c;color:#fff;" +
        "font:900 14px/1.5 Thmanyah Sans,Tahoma,sans-serif;text-align:center;padding:6px 10px;direction:rtl";
      d.textContent = brokerWarn;
      document.body.appendChild(d);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", banner); else banner();
  })();
  var localOnly = params.get("local") === "1";
  var useBC = params.get("nobc") !== "1";
  /* v208 أداء: مكتبتا الشبكة (MQTT ‏333KB + PeerJS ‏85KB) لا تُحمَّلان مع الصفحة؛
     تُجلبان كسولًا عند أول host/join فعلي فقط، فاللعب المحلي/الفردي لا يدفع
     ثمنهما تحميلًا ولا تحليلًا ولا ذاكرة. صفحات ما زالت تحمل الوسوم (Couples/
     Monopoly) تعمل كما هي: الحضور يُكتشف فلا حقن. BroadcastChannel يبدأ فورًا
     دون انتظار، وhello يُعاد عند onOpen بعد اتصال MQTT كالمعتاد. */
  var wantMQ = !localOnly && BROKERS.length > 0;
  var wantPeer = !localOnly && params.get("nopeer") !== "1";
  var useMQ = wantMQ && typeof window.mqtt === "object";
  var usePeer = wantPeer && typeof window.Peer === "function";
  var vendorState = (!wantMQ || useMQ) && (!wantPeer || usePeer) ? "ready" : null, vendorQueue = [];
  function ensureVendor(cb) {
    if (vendorState === "ready") { cb(); return; }
    vendorQueue.push(cb);
    if (vendorState === "loading") return;
    vendorState = "loading";
    var pending = 0, done = false;
    function fin() {
      if (done) return; done = true;
      useMQ = wantMQ && typeof window.mqtt === "object";
      usePeer = wantPeer && typeof window.Peer === "function";
      vendorState = "ready";
      var q = vendorQueue; vendorQueue = [];
      q.forEach(function (f) { try { f(); } catch (e) {} });
    }
    function load(src, needed) {
      if (!needed) return;
      if (typeof document.createElement !== "function") return; // محاكاة Node/بيئة بلا DOM كامل: نكمل بلا vendor
      pending++;
      var sc = document.createElement("script"); sc.src = src;
      sc.onload = sc.onerror = function () { if (--pending <= 0) fin(); };
      (document.head || document.documentElement).appendChild(sc);
    }
    load("js/vendor/mqtt.min.js", wantMQ && typeof window.mqtt !== "object");
    load("js/vendor/peerjs.min.js", wantPeer && typeof window.Peer !== "function");
    if (!pending) fin(); else setTimeout(fin, 10000); /* علق التحميل: نكمل بـBC بدل تعليق الغرفة */
  }

  /* معرّفات عشوائية قوية (mid/pid/iid): crypto دائماً متى توفر؛ Math.random
     احتياط أخير لسياق غير آمن بلا WebCrypto أصلاً (لا تشفير هناك أصلاً). */
  function rid() {
    if (window.crypto && window.crypto.getRandomValues) {
      var a = window.crypto.getRandomValues(new Uint8Array(16)), s = "";
      for (var i = 0; i < a.length; i++) s += ("0" + a[i].toString(16)).slice(-2);
      return s;
    }
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }
  function newPid(prefix) { return (prefix || "p") + rid().slice(0, 24); }

  /* ---------------- E2EE: AES-GCM 256 + توقيع ECDSA P-256 لكل جهاز ---------------- */
  var subtle = window.crypto && window.crypto.subtle && window.TextEncoder && window.TextDecoder ? window.crypto.subtle : null;
  var tEnc = subtle ? new TextEncoder() : null, tDec = subtle ? new TextDecoder() : null;
  function b64u(buf) {
    var a = new Uint8Array(buf), s = "";
    for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64u(s) {
    s = String(s).replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var t = atob(s), a = new Uint8Array(t.length);
    for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i);
    return a;
  }
  function validKey(k) {
    if (typeof k !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(k)) return false;
    try { return unb64u(k).length === 32; } catch (e) { return false; }
  }
  /* مفتاح غرفة جديد: 256-bit عشوائي من مولّد المتصفح الآمن. null إن غاب (لا نرجع لضعيف) */
  function newKey() {
    if (!subtle || !window.crypto.getRandomValues) return null;
    return b64u(window.crypto.getRandomValues(new Uint8Array(32)));
  }
  /* المفتاح وبصمة المضيف من fragment الرابط الحالي أو من نص fragment معطى (#k=…&f=…) */
  function keyFromHash(hash) {
    var m = /[#&]k=([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(hash == null ? (location.hash || "") : String(hash));
    return m && validKey(m[1]) ? m[1] : null;
  }
  function fpFromHash(hash) {
    var m = /[#&]f=([A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/.exec(hash == null ? (location.hash || "") : String(hash));
    return m ? m[1] : null;
  }

  /* هوية الجهاز: زوج ECDSA P-256 ثابت للجهاز/الأصل، محفوظ في IndexedDB
     كمفتاح غير قابل للاستخراج — تحديث الصفحة (جوال أو تلفزيون) يبقي نفس
     الهوية فلا ينكسر مقعد ولا تتغير بصمة المضيف في QR. العام يُتبادل داخل
     التشفير فقط. البصمة = أول ١٦ بايت من SHA-256 للمفتاح العام الخام
     (128-bit) بصيغة base64url — تسافر في دعوة المضيف. تعذّر IndexedDB
     (وضع خاص/متصفح قديم/مهلة) = هوية عابرة كما قبل، وسرّ المقعد أدناه
     يغطي استعادة الجوال عندها. حدّ صريح: تبويبات/ألعاب نفس الأصل على نفس
     الجهاز تشترك الهوية (المفتاح العام لا يظهر إلا داخل غرفة مشفّرة). */
  var identityP = null, identityFp = null;
  function idbIdentity() {
    return new Promise(function (resolve) {
      var done = false, fin = function (v) { if (!done) { done = true; resolve(v); } };
      /* مهلة سخية (v208): الهوية العابرة عند مهلة قصيرة تغيّر بصمة المضيف
         بعد التحديث فيرفضه الجوالات كمنتحل — ثبات الهوية أهم من QR أسرع
         بثوانٍ؛ الألعاب ترسم QR عند identityReady وتنبض hello متكرراً. */
      setTimeout(function () { fin(null); }, 6000);
      try {
        if (!window.indexedDB) return fin(null);
        var req = window.indexedDB.open("alaab-identity-v1", 1);
        req.onupgradeneeded = function () { try { req.result.createObjectStore("keys"); } catch (e) {} };
        req.onerror = function () { fin(null); };
        req.onsuccess = function () {
          var db = req.result;
          try {
            var store = db.transaction("keys", "readonly").objectStore("keys");
            var got = {}, left = 2;
            ["ecdsa", "ecdh"].forEach(function (name) {
              var get = store.get(name);
              get.onerror = function () { if (--left === 0) build(got); };
              get.onsuccess = function () { got[name] = get.result; if (--left === 0) build(got); };
            });
            function build(g) {
              var jobs = [];
              if (!(g.ecdsa && g.ecdsa.privateKey)) jobs.push(subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]).then(function (k) { g.ecdsa = k; save("ecdsa", k); }));
              if (!(g.ecdh && g.ecdh.privateKey)) jobs.push(subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]).then(function (k) { g.ecdh = k; save("ecdh", k); }));
              Promise.all(jobs).then(function () { fin(g); }).catch(function () { fin(null); });
            }
            function save(name, k) { try { db.transaction("keys", "readwrite").objectStore("keys").put(k, name); } catch (e) {} }
          } catch (e) { fin(null); }
        };
      } catch (e) { fin(null); }
    });
  }
  function identity() {
    if (!subtle) return Promise.resolve(null);
    if (!identityP) {
      var load = function () { return idbIdentity(); };
      /* تبويبان ينشئان الهوية معاً أول مرة: بلا قفل يفوز آخر put وتختلف
         بصمة أحدهما عن المحفوظة. Web Locks يسلسل الإنشاء متى توفر. */
      var idbP = (navigator.locks && navigator.locks.request)
        ? navigator.locks.request("alaab-identity-v1", load).catch(load)
        : load();
      identityP = idbP.then(function (g) {
        if (g && g.ecdsa && g.ecdh) return g;
        return Promise.all([
          subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]),
          subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"])
        ]).then(function (r) { return { ecdsa: r[0], ecdh: r[1] }; });
      }).then(function (g) {
        return Promise.all([subtle.exportKey("raw", g.ecdsa.publicKey), subtle.exportKey("raw", g.ecdh.publicKey)])
          .then(function (r) {
            return subtle.digest("SHA-256", r[0]).then(function (h) {
              identityFp = b64u(new Uint8Array(h).slice(0, 16));
              return { priv: g.ecdsa.privateKey, pub: b64u(r[0]), fp: identityFp,
                ecPriv: g.ecdh.privateKey, ecPub: b64u(r[1]) };
            });
          });
      }).catch(function () { return null; });
    }
    return identityP;
  }
  if (subtle) identity(); // تبدأ مبكراً حتى تكون البصمة جاهزة عند رسم QR
  var identityReady = identity().then(function (id) { return id ? id.fp : null; });
  function fingerprintOf(pubB64u) {
    return subtle.digest("SHA-256", unb64u(pubB64u)).then(function (h) { return b64u(new Uint8Array(h).slice(0, 16)); });
  }

  /* مفتاح غرفة محفوظ على جهاز المضيف فقط (localStorage) حتى يبقى QR صالحاً بعد
     تحديث الشاشة — بانتهاء صريح (٦ ساعات) ثم يُدوَّر تلقائياً؛ الصيغة القديمة
     بلا انتهاء تُعامل منتهية وتُستبدل. وضع local=1 بلا مفتاح عمداً (لا شبكة).
     force=غرفة جديدة → مفتاح جديد. الإتلاف: destroyStoredKey(name). */
  var KEY_TTL_MS = 6 * 60 * 60 * 1000;
  function storedKey(name, force) {
    if (localOnly) return null;
    try {
      var raw = localStorage.getItem(name);
      if (!force && raw) {
        try {
          var o = JSON.parse(raw);
          if (o && validKey(o.k) && o.exp > Date.now()) return o.k;
        } catch (e) { /* صيغة قديمة بلا انتهاء: تُدوَّر */ }
      }
      var k = newKey();
      if (k) localStorage.setItem(name, JSON.stringify({ k: k, exp: Date.now() + KEY_TTL_MS }));
      else localStorage.removeItem(name);
      return k;
    } catch (e) { return newKey(); }
  }
  function destroyStoredKey(name) { try { localStorage.removeItem(name); } catch (e) {} }
  /* fp: بصمة مضيف مؤكدة · null صريح: دعوة واردة بلا بصمة · undefined: لا معلومة
     (غرفة جديدة قبل جهوز الهوية أو صفحة ضيف) فالنص محايد بلا ادعاء «دعوة قديمة».
     host=true من صفحة المضيف: بصمة هذا الجهاز هي بصمة المضيف متى جهزت. */
  function encLabel(key, fp, host) {
    if (!validKey(key)) return localOnly ? "🟢 وضع محلي (نوافذ نفس الجهاز) — ما فيه اتصال خارجي" : "⛔ بلا مفتاح تشفير ما نفتح قناة مكشوفة — امسحوا QR أو رابط الدعوة كاملًا";
    var f = fp || (host ? identityFp : null);
    if (f) return "🔒 مشفّرة وموقّعة طرف-لطرف بقناة خاصة لكل مقعد (الدخول بمسح QR الحالي — يتجدد دورياً وQR القديم ينتهي) · خادم الغرف/الوسيط الاحتياطي وحامل دعوة متنصّت يشوفان توقيت/حجم الرسائل ومعرّفات عشوائية وIP، ما يقرآن محتوى مقعد غيرهما";
    if (fp === null) return "🔒 مشفّرة طرف-لطرف — دعوة قديمة بلا بصمة مضيف، امسحوا QR الجديد للتحقق الكامل · خادم الغرف/الوسيط يشوف توقيت/حجم الرسائل ومعرّفات عشوائية وIP";
    return host ? "🔒 جاري تجهيز تشفير الغرفة وبصمة المضيف…"
      : "🔒 مشفّرة طرف-لطرف بقناة خاصة لكل مقعد · خادم الغرف/الوسيط يشوف توقيت/حجم الرسائل ومعرّفات عشوائية وIP";
  }
  /* رابط دعوة: المفتاح والبصمة واعتماد غرفة الخادم (r/j متى جهز) في
     الـfragment فقط (لا query) — أي fragment قديم يُستبدل. fp إن لم تُمرَّر
     تُؤخذ من هوية هذا الجهاز متى جهزت (صفحة المضيف). QR يُرسم قبل جهوز
     اعتماد الخادم يحمل دعوة وسيط صالحة، والرسم التالي يحمل r/j. */
  function invite(url, key, fp) {
    var base = String(url).split("#")[0];
    if (!validKey(key)) return base;
    var f = fp || identityFp;
    var s = srvRegistry[key];
    var srvPart = (s && s.roomId && s.joinSecret && s.exp > Date.now() && !localOnly && !serverOff)
      ? "&r=" + s.roomId + "&j=" + s.joinSecret : "";
    return base + "#k=" + key + (f ? "&f=" + f : "") + srvPart;
  }
  function inviteAsync(url, key) {
    var pend = validKey(key) && srvRegistry[key] && srvRegistry[key].pending;
    var wait = pend ? Promise.race([pend, new Promise(function (r) { setTimeout(r, 3500); })])
      : Promise.resolve();
    return Promise.all([identityReady, wait]).then(function (r) { return invite(url, key, r[0]); });
  }
  /* سر المقدم/المتحكم: دور يرى الإجابات لا يُدّعى ذاتياً — سر عشوائي 128-bit
     في fragment رابط/QR خاص بالمقدم فقط، يُحفظ عند المضيف بانتهاء ٦ ساعات
     ويُدوَّر عند طرد المقدم (force). الجوال يثبته في hello داخل التشفير. */
  function presenterSecret(name, force) {
    try {
      var raw = localStorage.getItem(name);
      if (!force && raw) { var o = JSON.parse(raw); if (o && /^[0-9a-f]{32}$/.test(o.s || "") && o.exp > Date.now()) return o.s; }
      var sec = rid();
      localStorage.setItem(name, JSON.stringify({ s: sec, exp: Date.now() + KEY_TTL_MS }));
      return sec;
    } catch (e) { return rid(); }
  }
  function hsFromHash(hash) {
    var m = /[#&]hs=([0-9a-f]{32})(?![0-9a-f])/.exec(hash == null ? (location.hash || "") : String(hash));
    return m ? m[1] : null;
  }
  function withHs(url, secret) {
    if (!secret) return url;
    return url + (url.indexOf("#") >= 0 ? "&hs=" : "#hs=") + secret;
  }
  /* رابط دخول يدوي (joinBase): scheme آمن فقط، بلا بيانات اعتماد، وبلا
     fragment/query ملتبس — قيمة خبيثة/خاطئة ترجع null فيستعمل المضيف عنوانه. */
  function validJoinBase(v) {
    v = String(v || "").trim();
    if (!v) return null;
    try {
      var u = new URL(v);
      if (["https:", "http:", "file:"].indexOf(u.protocol) < 0) return null;
      if (u.username || u.password) return null;
      u.search = ""; u.hash = "";
      return u.toString().replace(/\?$/, "");
    } catch (e) { return null; }
  }
  function secretEq(a, b) { // مقارنة ثابتة الزمن تقريباً
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }
  /* إدخال يدوي صادق للمسار المشفّر: لصق رابط الدعوة كاملاً (فيه المفتاح
     والبصمة بالـfragment) — الرمز الرقمي وحده لا يحمل مفتاحاً ولا يمكن أن
     يدخل غرفة مشفّرة دون تسليم المفتاح لأي مخمّن/ماسح للوسيط. يرجع
     {code,key,fp} أو null. الأرقام العربية المشرقية تُطبَّع في رمز الغرفة. */
  function normDigits(s) {
    return String(s == null ? "" : s).replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x660); })
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x6f0); });
  }
  function parseInvite(text) {
    var t = normDigits(text).trim();
    if (!t) return null;
    var key = keyFromHash(t.indexOf("#") >= 0 ? t.slice(t.indexOf("#")) : "#" + t);
    var code = (t.match(/[?&]room=([A-Za-z0-9]{4,8})/) || [])[1] || "";
    if (!key || !code) return null;
    var frag = t.indexOf("#") >= 0 ? t.slice(t.indexOf("#")) : "#" + t;
    var srv = srvFromHash(frag);
    if (srv) srvStash(key, srv); // صفحات اللصق تعيد بناء الرابط بلا r/j: join يلتقطه من هنا
    return { code: code, key: key, fp: fpFromHash(frag), hs: hsFromHash(frag), srv: srv };
  }
  /* شريط تشخيص موحّد للجوال: كود خاطئ/رابط قديم/رفض مقعد لا يترك اللاعب
     ينتظر للأبد بمؤشر أخضر — رسالة عربية صريحة قابلة للإغلاق. */
  function phoneBanner(text, owner) {
    try {
      if (!document.body) return;
      var d = document.getElementById("wsh-phone-note");
      if (!d) {
        d = document.createElement("div"); d.id = "wsh-phone-note"; d.setAttribute("role", "alert");
        d.style.cssText = "position:fixed;inset-inline:10px;bottom:10px;z-index:2147483000;background:#7f1d1d;color:#fff;" +
          "font:700 15px/1.6 Thmanyah Sans,Tahoma,sans-serif;text-align:center;padding:10px 36px;border-radius:14px;direction:rtl;box-shadow:0 8px 30px rgba(0,0,0,.4)";
        var x = document.createElement("button"); x.type = "button"; x.textContent = "✕"; x.setAttribute("aria-label", "إغلاق التنبيه");
        x.style.cssText = "position:absolute;inset-inline-end:8px;top:6px;background:none;border:0;color:#fff;font-size:18px;cursor:pointer";
        x.onclick = function () { d.remove(); };
        var s = document.createElement("span"); s.id = "wsh-phone-note-t";
        d.appendChild(s); d.appendChild(x); document.body.appendChild(d);
      }
      d.__owner = owner || null;
      document.getElementById("wsh-phone-note-t").textContent = text;
    } catch (e) {}
  }
  function phoneBannerOff(owner) { try { var d = document.getElementById("wsh-phone-note");
    if (d && (!owner || d.__owner === owner)) d.remove(); } catch (e) {} } // إغلاق غرفة لا يمسح تنبيه غرفة أخرى بنفس الصفحة

  /* ---------------- خادم غرف «ألعاب» (Cloudflare) ----------------
     اعتماد غرفة الخادم مربوط بمفتاح الدعوة نفسه: المضيف ينشئها مرة لكل
     مفتاح ويحفظها محلياً (نفس ثقة مفتاح الغرفة المحفوظ عنده) حتى يبقى QR
     صالحاً بعد تحديث الشاشة، بانتهاء قبل TTL الخادم (٦ ساعات). الجوال
     يأخذ r/j من fragment دعوته أو من لصقها أو من rekey المشفّر.
     لا عنوان خادم بديل من الرابط إطلاقاً (دعوة خبيثة لا تحوّل لاعباً
     لخادم مهاجم)؛ noserver=1 إيقاف فقط. سر الانضمام يسافر للخادم في
     query اتصال wss المشفّر (تصميم الخادم المنشور) ولا يظهر في رابط
     الصفحة إلا بالـfragment. أسماء المقاعد عند الخادم عامة («المضيف»/
     «لاعب») — الاسم الحقيقي داخل المغلف المشفّر فقط. */
  var SERVER_BASE = "https://alaab-rooms.alqzan12.workers.dev";
  var serverOff = params.get("noserver") === "1";
  var srvRegistry = {}; // id -> {roomId, joinSecret, hostToken, exp, reused, pending}
  /* معرّف اعتماد الخادم: مفتاح الدعوة نفسه لغرف المفتاح، أو
     "c|TOPIC+code|chan" لغرف chan — الاعتماد مربوط بسرّ القناة ذاته
     فيدور معه عند الطرد ولا يصلح لقناة أخرى. */
  function srvEligible(id) {
    return !localOnly && !serverOff && typeof id === "string" && id.length >= 8 &&
      typeof fetch === "function" && typeof WebSocket === "function";
  }
  function srvSlot(id) {
    return validKey(id) ? "alaab_srv_k_" + id.slice(0, 24)
      : "alaab_srv_x_" + String(id).replace(/[^A-Za-z0-9_-]/g, "_");
  }
  function srvLoad(key) {
    try {
      var o = JSON.parse(localStorage.getItem(srvSlot(key)) || "null");
      if (o && o.k === key && o.roomId && o.joinSecret && o.hostToken && o.exp > Date.now()) return o;
    } catch (e) {}
    return null;
  }
  function srvSave(key, c) {
    /* transferred: نقلنا مضيف الخادم لغيرنا — hostToken المحفوظ ميت،
       والعلم يمنع واجهة عمليات المضيف من ادعاء صلاحية بعد التحديث. */
    try { localStorage.setItem(srvSlot(key), JSON.stringify({ k: key, roomId: c.roomId,
      joinSecret: c.joinSecret, hostToken: c.hostToken, exp: c.exp,
      transferred: !!c.transferred })); } catch (e) {}
  }
  function srvForget(key) {
    var cur = srvRegistry[key] || srvLoad(key);
    delete srvRegistry[key];
    try { localStorage.removeItem(srvSlot(key)); } catch (e) {}
    try { sessionStorage.removeItem(srvStashSlot(key)); } catch (e) {}
    if (cur && cur.roomId) {
      try { sessionStorage.removeItem("alaab_srv_seat_" + cur.roomId); } catch (e) {}
    }
  }
  function srvFromHash(hash) {
    var h = hash == null ? (location.hash || "") : String(hash);
    var r = /[#&]r=([A-Za-z0-9_-]{8,64})(?![A-Za-z0-9_-])/.exec(h);
    var j = /[#&]j=([A-Za-z0-9_-]{16,64})(?![A-Za-z0-9_-])/.exec(h);
    return r && j ? { roomId: r[1], joinSecret: j[1] } : null;
  }
  function srvStashSlot(id) {
    return validKey(id) ? "alaab_srv_inv_" + id.slice(0, 24)
      : "alaab_srv_inv_x_" + String(id).replace(/[^A-Za-z0-9_-]/g, "_");
  }
  function srvStash(id, srv) {
    if (typeof id !== "string" || id.length < 8 || !srv ||
        !/^[A-Za-z0-9_-]{8,64}$/.test(srv.roomId || "") ||
        !/^[A-Za-z0-9_-]{16,64}$/.test(srv.joinSecret || "")) return;
    /* hostToken وصلنا بنقل مضيف: إعادة حفظ دعوة بلا رمز لنفس الغرفة
       لا تمسحه (نفس ثقة seatToken بذاكرة التبويب، وينتهي معها). */
    var keep = srv.hostToken || null;
    if (!keep) { var old = srvStashed(id);
      if (old && old.roomId === srv.roomId) keep = old.hostToken; }
    try { sessionStorage.setItem(srvStashSlot(id),
      JSON.stringify({ roomId: srv.roomId, joinSecret: srv.joinSecret,
        hostToken: keep, exp: Date.now() + KEY_TTL_MS })); } catch (e) {}
  }
  function srvStashed(id) {
    if (typeof id !== "string" || id.length < 8) return null;
    try {
      var o = JSON.parse(sessionStorage.getItem(srvStashSlot(id)) || "null");
      if (o && o.roomId && o.joinSecret && o.exp > Date.now())
        return { roomId: o.roomId, joinSecret: o.joinSecret, hostToken: o.hostToken || null };
    } catch (e) {}
    return null;
  }
  /* يجهّز غرفة خادم لمعرّف اعتماد (مضيف فقط): محفوظة صالحة تُستعمل فوراً
     (invite التالي يحمل r/j بلا انتظار)، وإلا إنشاء POST بمهلة ٦ ثوانٍ.
     أي فشل = null والوسيط العام يحمل الغرفة كما قبل — لا كسر ولا تعليق. */
  function ensureServerRoom(key, game) {
    if (!srvEligible(key)) return Promise.resolve(null);
    var cur = srvRegistry[key];
    if (cur && cur.pending) return cur.pending;
    if (cur && cur.roomId && cur.exp > Date.now()) return Promise.resolve(cur);
    var loaded = srvLoad(key);
    if (loaded) {
      loaded.reused = true;
      srvRegistry[key] = loaded;
      return Promise.resolve(loaded);
    }
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var to = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 6000) : null;
    var pend = fetch(SERVER_BASE + "/rooms", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hostName: "المضيف", game: game || "alaab" }),
      signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r && r.ok ? r.json() : null; })
      .then(function (d) {
        if (to) clearTimeout(to);
        if (!d || !/^[A-Za-z0-9_-]{8,64}$/.test(d.roomId || "") ||
            !/^[A-Za-z0-9_-]{16,64}$/.test(d.joinSecret || "") || !d.hostToken) {
          delete srvRegistry[key]; return null;
        }
        var creds = { roomId: d.roomId, joinSecret: d.joinSecret, hostToken: d.hostToken,
          exp: Date.now() + KEY_TTL_MS - 30 * 60 * 1000, reused: false };
        srvRegistry[key] = creds;
        srvSave(key, creds);
        try { if (document.dispatchEvent && typeof CustomEvent === "function")
          document.dispatchEvent(new CustomEvent("alaab:server-room")); } catch (e) {}
        return creds;
      })
      .catch(function () { if (to) clearTimeout(to); delete srvRegistry[key]; return null; });
    srvRegistry[key] = { pending: pend, exp: 0 };
    return pend;
  }
  /* وصلة WebSocket واحدة لغرفة خادم: إعادة اتصال بتراجع، نبض ping/pong
     لكشف نصف-المفتوح، إعادة تشغيل أحداث welcome منذ آخر seq (الخادم
     يصفّيها لمقعدنا)، وack لكل مغلف — غيابه ٢٫٥ ثانية أو خطأ خادم
     (معدل/حجم) يستدعي fallback الوسيط لنفس المغلف. أربع محاولات بلا
     welcome قط = اعتماد ميت/خادم محجوب: onGiveUp والوسيط يحمل الجلسة. */
  function serverLink(creds, isHost, hooks) {
    var ws = null, up = false, closed = false, welcomed = false, attempts = 0;
    var lastSeq = 0, seatId = null, pending = {}, reconnectT = null, lastRx = Date.now();
    /* استعادة مقعد الخادم بعد تحديث/انقطاع: seatId+seatToken بذاكرة
       التبويب فقط (sessionStorage) مربوطة بغرفة الخادم، فلا مقعد شبح
       مكرر ولا امتلاء غرفة من تحديثات الصفحة. */
    var seatSlot = "alaab_srv_seat_" + creds.roomId;
    var mySeat = null;
    try { mySeat = JSON.parse(sessionStorage.getItem(seatSlot) || "null"); } catch (e) {}
    function url() {
      var q = new URLSearchParams({ secret: creds.joinSecret, name: isHost ? "المضيف" : "لاعب" });
      /* بعد نقل المضيف رمزنا ميت: لا نرسله (كان يصنع مقعد ضيف جديداً كل
         إعادة اتصال) — نستعيد مقعدنا القديم برمز المقعد كأي لاعب. */
      if (isHost && creds.hostToken && !creds.transferred) q.set("hostToken", creds.hostToken);
      else if (mySeat && mySeat.seatId && mySeat.seatToken) {
        q.set("seat", mySeat.seatId); q.set("seatToken", mySeat.seatToken);
      }
      if (lastSeq) q.set("since", String(lastSeq));
      return SERVER_BASE.replace(/^http/, "ws") + "/rooms/" + creds.roomId + "/ws?" + q;
    }
    function failPending(id) {
      var p = pending[id];
      if (p) { clearTimeout(p.timer); delete pending[id]; try { p.fallback(); } catch (e) {} }
    }
    function schedule() {
      if (closed) return;
      if (!welcomed && attempts >= 4) {
        closed = true;
        if (hooks.onGiveUp) hooks.onGiveUp("unreachable");
        return;
      }
      var d = Math.min(15000, 1000 * Math.pow(2, Math.min(attempts, 4)));
      clearTimeout(reconnectT);
      reconnectT = setTimeout(connect, d);
    }
    function connect() {
      if (closed) return;
      attempts++;
      var s;
      try { s = new WebSocket(url()); } catch (e) { schedule(); return; }
      ws = s;
      s.onmessage = function (ev) {
        lastRx = Date.now();
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.type === "welcome") {
          up = true; welcomed = true; attempts = 0; seatId = m.seatId;
          if (m.seatToken) {
            mySeat = { seatId: m.seatId, seatToken: m.seatToken };
            try { sessionStorage.setItem(seatSlot, JSON.stringify(mySeat)); } catch (e) {}
          }
          if (typeof m.seq === "number" && m.seq > lastSeq) lastSeq = m.seq;
          (m.events || []).forEach(function (e) {
            if (e && e.seq > lastSeq) lastSeq = e.seq;
            if (hooks.onEvent) hooks.onEvent(e);
          });
          if (m.presence && hooks.onPresence) hooks.onPresence(m.presence);
          if (hooks.onUp) hooks.onUp();
        } else if (m.type === "event" && m.event) {
          if (m.event.seq > lastSeq) lastSeq = m.event.seq;
          if (hooks.onEvent) hooks.onEvent(m.event);
        } else if (m.type === "presence") {
          if (hooks.onPresence) hooks.onPresence(m.presence);
        } else if (m.type === "ack") {
          var p = pending[m.actionId];
          if (p) { clearTimeout(p.timer); delete pending[m.actionId]; }
          /* تأكيد عملية مضيف (طرد/نقل): ack بلا مغلف معلّق */
          if (m.transferred) { isHost = false; creds.transferred = true; }
          if ((m.kicked || m.transferred) && hooks.onHostOp)
            hooks.onHostOp({ type: m.kicked ? "host:kick" : "host:transfer",
              ok: true, seat: m.kicked || m.transferred });
        } else if (m.type === "error" && m.actionId) {
          failPending(m.actionId); // معدل/حجم/صلاحية: الوسيط يحمل هذا المغلف
        } else if (m.type === "error") {
          /* خطأ عملية مضيف (host_only/مقعد وهمي): لا actionId له */
          if (hooks.onHostOp) hooks.onHostOp({ type: "host:op", ok: false,
            error: String(m.error || "error") });
        } else if (m.type === "room_expired" || m.type === "room_closed" || m.type === "kicked") {
          // نهائي: لا إعادة اتصال لغرفة أُغلقت/طُردنا منها/انتهت
          closed = true; up = false;
          try { sessionStorage.removeItem(seatSlot); } catch (e) {}
          if (m.type === "room_closed" && hooks.onHostOp)
            hooks.onHostOp({ type: "host:close", ok: true });
          if (hooks.onGiveUp) hooks.onGiveUp(m.type === "kicked" ? "kicked"
            : m.type === "room_closed" ? "closed" : "expired");
        } else if (m.type === "secret_rotated" && m.joinSecret) {
          creds.joinSecret = m.joinSecret;
          if (hooks.onSecretRotated) hooks.onSecretRotated(creds);
          if (hooks.onHostOp) hooks.onHostOp({ type: "host:rotate-secret", ok: true });
        } else if (m.type === "host_token" && m.hostToken) {
          creds.hostToken = m.hostToken; isHost = true;
          if (hooks.onHostToken) hooks.onHostToken(creds);
        }
      };
      s.onclose = function () {
        if (ws === s) ws = null;
        up = false;
        if (closed) return;
        if (hooks.onDown) hooks.onDown();
        schedule();
      };
      s.onerror = function () { try { s.close(); } catch (e) {} };
    }
    var pingIv = setInterval(function () {
      if (closed || !ws) return;
      if (Date.now() - lastRx > 40000) { try { ws.close(); } catch (e) {} return; } // نصف مفتوح: أعد الاتصال
      if (up) { try { ws.send(JSON.stringify({ type: "ping" })); } catch (e) {} }
    }, 15000);
    connect();
    return {
      up: function () { return up; },
      roomId: function () { return creds.roomId; },
      seatId: function () { return seatId; },
      /* true = الخادم قبل المغلف للنشر (ack أو fallback لاحقاً)؛
         false = انشر بالوسيط الآن. فوق حد الخادم (64KB) وسيط مباشرة. */
      send: function (env, to, fallback) {
        if (closed || !up || !ws || ws.readyState !== 1 || !env || !env.mid) return false;
        var body;
        try { body = JSON.stringify({ type: "env", payload: env, to: to || null, actionId: env.mid }); }
        catch (e) { return false; }
        if (body.length > 60000) return false;
        try { ws.send(body); } catch (e) { return false; }
        var ks = Object.keys(pending);
        if (ks.length > 256) { clearTimeout(pending[ks[0]].timer); delete pending[ks[0]]; }
        pending[env.mid] = { fallback: fallback || function () {},
          timer: setTimeout(function () { failPending(env.mid); }, 2500) };
        return true;
      },
      /* عمليات مضيف على خادم الغرف (إغلاق/طرد مقعد/إبطال دعوة/نقل
         مضيف): تُرسل فقط إن كنا مضيف الخادم والمقعد معروفًا. */
      hostOp: function (type, seat) {
        if (closed || !up || !ws || ws.readyState !== 1 || !isHost) return false;
        if (["host:close", "host:kick", "host:rotate-secret", "host:transfer"]
            .indexOf(type) < 0) return false;
        if ((type === "host:kick" || type === "host:transfer") && !seat) return false;
        try { ws.send(JSON.stringify({ type: type, seatId: seat || null })); return true; }
        catch (e) { return false; }
      },
      isHost: function () { return isHost; },
      kick: function () {
        if (closed) return;
        attempts = 0;
        if (ws) { try { ws.close(); } catch (e) {} }
        else { clearTimeout(reconnectT); connect(); }
      },
      close: function () {
        closed = true; up = false;
        clearTimeout(reconnectT); clearInterval(pingIv);
        Object.keys(pending).forEach(function (k) { clearTimeout(pending[k].timer); });
        pending = {};
        if (ws) { try { ws.close(); } catch (e) {} ws = null; }
      }
    };
  }

  function peerConfig() {
    var cfg = { debug: 0, config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:global.stun.twilio.com:3478" }] } };
    if (peerOverride) { var m = /^([^:\/]+)(?::(\d+))?$/.exec(peerOverride); if (m) { cfg.host = m[1]; cfg.port = +(m[2] || 443); cfg.path = "/"; cfg.secure = cfg.port === 443; } }
    return cfg;
  }
  // remember recently seen message ids so a message that arrives twice is handled once
  function deduper() {
    var seen = {}, order = [];
    return function (mid) {
      if (!mid) return true;
      if (seen[mid]) return false;
      seen[mid] = 1; order.push(mid); if (order.length > 600) delete seen[order.shift()];
      return true;
    };
  }
  function mqClients(onConnect, onMessage, onStatus) {
    var list = [];
    if (!useMQ) return list;
    BROKERS.forEach(function (url) {
      var c;
      try { c = window.mqtt.connect(url, { clientId: "wsh-" + rid(), keepalive: 25, reconnectPeriod: 2500, connectTimeout: 9000, clean: true, protocolVersion: 4 }); }
      catch (e) { return; }
      var item = { url: url, c: c, up: false };
      c.on("connect", function () { item.up = true; onConnect(item); onStatus(); });
      c.on("close", function () { if (item.up) { item.up = false; onStatus(); } });
      c.on("offline", function () { item.up = false; onStatus(); });
      c.on("error", function () {});
      c.on("message", function (topic, payload) { var d; try { d = JSON.parse(payload.toString()); } catch (e) { return; } onMessage(topic, d); });
      list.push(item);
    });
    return list;
  }
  function pub(list, topic, obj) {
    var s = JSON.stringify(obj);
    list.forEach(function (it) { if (it.up) { try { it.c.publish(topic, s, { qos: 0 }); } catch (e) {} } });
  }

  /* (1.12) نفس الطبقة لأكثر من لعبة: كل لعبة لها قناتها (WshNet.ns("jw") لـ«جولات») — «وش الصح» على قناتها القديمة */
  function make(PREFIX, TOPIC, BCP) {

  /* معرّف القناة: بمفتاح → HMAC-SHA256(المفتاح, TOPIC+code) مختصراً (لا رمز معروض
     على السلك)؛ بلا مفتاح → الرمز نفسه (توافق الغرف القديمة/المحلية). */
  function chanOf(h) {
    var c = h && typeof h.chan === "string" ? h.chan : "";
    return /^[A-Za-z0-9_-]{8,64}$/.test(c) ? c : null;
  }
  function channelTag(code, keyStr, chan) {
    if (chan) {
      if (!subtle) return Promise.resolve(null); // فشل مغلق: أبداً topic الرمز المكشوف
      return subtle.importKey("raw", tEnc.encode(chan), "PBKDF2", false, ["deriveBits"])
        .then(function (k) {
          return subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 60000,
            salt: tEnc.encode("alaab-chan-v3|" + TOPIC + code) }, k, 144);
        })
        .then(function (h) { return b64u(new Uint8Array(h)); })
        .catch(function () { return null; });
    }
    if (!keyStr || !subtle) return Promise.resolve(String(code));
    return subtle.importKey("raw", unb64u(keyStr), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]).then(function (k) {
      return subtle.sign("HMAC", k, tEnc.encode("alaab-chan-v2|" + TOPIC + code));
    }).then(function (sig) { return b64u(new Uint8Array(sig).slice(0, 18)); })
      .catch(function () { return null; }); // فشل مغلق: أبداً لا رجوع صامت لtopic الرمز المكشوف
  }

  /* طرف مشفّر/غير مشفّر واحد: seal للإرسال وopen للاستقبال، مع تسلسل (ترتيب الرسائل محفوظ)
     ورفض صريح بدل كسر اللعبة. dir: "h" رسائل للمضيف · "p" رسائل للاعب.
     المغلف v2: {mid,[pid],e:{v:2,iv,c}} والنص الأصلي {d,s} حيث d نص JSON
     {pid,msg,seq,ts,pub} وs توقيع ECDSA على d حرفياً — ربط pid والتسلسل والوقت
     والمفتاح العام كلها داخل التشفير وموقعة. الاستقبال: فك → pid → نافذة وقت →
     توقيع → ربط TOFU/بصمة دعوة → seq ضد إعادة التشغيل. */
  var TS_WINDOW_MS = 10 * 60 * 1000, SEQ_WINDOW = 1024;
  /* (v208) تسلسل مرتب لكل مستلم: seq = قاعدة زمنية×4096 + عدّاد +1 لكل pid
     (المضيف يرسل لعدة جوالات؛ عدّاد مشترك يصنع فجوات وهمية عند كل جوال).
     القاعدة الضخمة تميّز المرسل الجديد عن القديم (seq≈Date.now): القديم
     يُسلَّم بلا ترتيب كما قبل حتى لا تتأخر كل رسائله بمهلة فجوة أثناء
     اختلاط النسخ. الاستقبال يحبس ما سبق أخته حتى تصل أو تنقضي مهلة
     الفجوة (فقد QoS0) ثم يسلّم مرتباً؛ والمتأخر بعد تجاوز فجوته يُسقَط
     حتى لا تُطبق حالة/فعل قديم فوق الأحدث. */
  var SEQ_BASE = Date.now() * 4096, ORDER_GAP_MS = 900;
  function endpoint(code, h) {
    var keyStr = h && validKey(h.key) ? h.key : null;
    var hostFp = h && typeof h.hostFp === "string" ? h.hostFp : null; // بصمة مضيف الدعوة (جهة الجوال)
    var keyP = null, sendChain = Promise.resolve(), recvChain = Promise.resolve(), rejected = 0, recvPending = 0;
    var seqByPid = {}, bound = {}, seqState = {}, verifyKeys = {}, peerEc = {}, pairP = {}, ecQueue = [], pinState = hostFp ? "invite" : (keyStr ? "tofu-pending" : "none");
    var orderState = {}; // bindKey -> {next, buf:{seq:{pid,msg}}, timer}
    /* (P2-1) ذاكرة seq تنجو تحديث المضيف/الجوال: hi+نافذة seen تُحفظ محلياً
       بمفتاح (قناة+مقعد+مفتاح المرسل) وانتهاء بعد نافذة ts بقليل، فمغلف ملتقط
       يُعاد بعد إعادة التحميل داخل ±١٠ دقائق يُرفض replay كما داخل الجلسة.
       هوية جديدة بمفتاح مختلف لها سجلها الخاص فلا تُحجب باستعادة شرعية. */
    var seqLoaded = {};
    function seqStoreKey(bindKey, pub) { return "wsh_seq_" + TOPIC + tag + "_" + bindKey + "_" + String(pub).slice(0, 16); }
    function loadSeq(bindKey, pub) {
      var k = bindKey + "|" + pub;
      if (seqLoaded[k] || tag == null) return; seqLoaded[k] = 1;
      try {
        var o = JSON.parse(localStorage.getItem(seqStoreKey(bindKey, pub)) || "null");
        if (o && o.exp > Date.now() && typeof o.hi === "number") {
          var st = seqState[bindKey] || (seqState[bindKey] = { hi: 0, seen: {} });
          if (o.hi > st.hi) st.hi = o.hi;
          (Array.isArray(o.seen) ? o.seen : []).forEach(function (q) { if (typeof q === "number") st.seen[q] = 1; });
        } else if (o) localStorage.removeItem(seqStoreKey(bindKey, pub));
      } catch (e) {}
    }
    function saveSeq(bindKey, pub) {
      try {
        var st = seqState[bindKey]; if (!st || tag == null) return;
        localStorage.setItem(seqStoreKey(bindKey, pub), JSON.stringify({ hi: st.hi,
          seen: Object.keys(st.seen).map(Number).filter(function (q) { return q > st.hi - SEQ_WINDOW; }).slice(-SEQ_WINDOW),
          exp: Date.now() + TS_WINDOW_MS + 60000 }));
      } catch (e) {}
    }
    var epClosed = false; // إغلاق الغرفة: لا استقبال ولا ختم جديد بعده (المعلّق قبل الإغلاق يكمل)
    function nextSeq(pid) { var k = String(pid); seqByPid[k] = (seqByPid[k] || SEQ_BASE) + 1; return seqByPid[k]; }
    function deliverOrdered(bindKey, pid, msg, seq, cb) {
      if (epClosed) return; // محبوس ترتيب لغرفة أُغلقت/دُوّرت: لا يصل كود اللعبة
      if (typeof seq !== "number" || seq < 1e15) { cb(pid, msg); return; } // مرسل قديم/بلا تسلسل
      var st = orderState[bindKey] || (orderState[bindKey] = { next: null, buf: {}, timer: null });
      if (st.next != null && seq < st.next) return; // متأخر بعد تجاوز فجوته: قديم لا يُطبق
      if (st.next == null || seq === st.next) {
        st.next = seq + 1; cb(pid, msg);
        while (st.buf[st.next]) { var it = st.buf[st.next]; delete st.buf[st.next]; st.next++; cb(it.pid, it.msg); }
        if (!Object.keys(st.buf).length && st.timer) { clearTimeout(st.timer); st.timer = null; }
        return;
      }
      st.buf[seq] = { pid: pid, msg: msg };
      if (Object.keys(st.buf).length >= 64) flushOrder(bindKey, cb);
      else if (!st.timer) st.timer = setTimeout(function () { flushOrder(bindKey, cb); }, ORDER_GAP_MS);
    }
    function flushOrder(bindKey, cb) {
      var st = orderState[bindKey]; if (!st || epClosed) return;
      if (st.timer) { clearTimeout(st.timer); st.timer = null; }
      Object.keys(st.buf).map(Number).sort(function (a, b) { return a - b; }).forEach(function (q) {
        var it = st.buf[q]; delete st.buf[q]; st.next = q + 1; cb(it.pid, it.msg);
      });
    }
    var freshMid = deduper(), lastRejectAt = {}, seatSecrets = {}, seatDeniedAt = {};
    var tagP = channelTag(code, keyStr, chanOf(h)), tag = null;
    tagP.then(function (t) { tag = t; });
    /* سرّ مقعد الجوال: يصدره المضيف داخل التشفير عند أول ربط، يحفظه الجوال
       مربوطاً بمعرّف القناة المشتق وpid، ويقدّمه داخل المغلف الموقّع. هوية
       جديدة (تحديث بلا IndexedDB/مسح تخزين) + سرّ صحيح = إعادة ربط وسرّ
       جديد مدوَّر. بلا سرّ = انتحال مرفوض مع إبلاغ الجوال.
       h.seatStorage: "local" افتراضياً (ألعاب مقعدها يستكمل بعد إغلاق
       التبويب)، "session" لتبويب واحد، "none" لا حفظ إطلاقاً — Couples
       تستعمل none: pid جديد كل تحميل أصلاً فسرّ WshNet المحفوظ لا يُستعمل
       أبداً وكان يتراكم دائماً بلا فائدة؛ مقعدها الحقيقي cp_seat بالجلسة. */
    var seatMode = h && (h.seatStorage === "none" || h.seatStorage === "session") ? h.seatStorage : "local";
    function seatStore() {
      if (seatMode === "none") return null;
      try { return seatMode === "session" ? sessionStorage : localStorage; } catch (e) { return null; }
    }
    function seatStoreKey(pid) { return "wsh_seat_" + TOPIC + tag + "_" + pid; }
    function storedSeat(pid) {
      var st = seatStore(); if (!st || tag == null) return null;
      try {
        var raw = st.getItem(seatStoreKey(pid));
        if (!raw) return null;
        var o = JSON.parse(raw);
        if (o && typeof o.s === "string" && o.exp > Date.now()) return o.s;
        st.removeItem(seatStoreKey(pid)); // منتهٍ أو صيغة قديمة بلا انتهاء: لا بقاء دائم بعد الجلسة
        return null;
      } catch (e) { return null; }
    }
    function clearStoredSeat(pid) {
      ["local", "session"].forEach(function (mode) {
        try {
          var st = mode === "session" ? sessionStorage : localStorage;
          if (tag != null) st.removeItem(seatStoreKey(pid));
        } catch (e) {}
      });
    }
    function reject(reason, pid) {
      rejected++;
      if (epClosed) return; // رفض معلّق بعد إغلاق الغرفة لا يعرض تنبيهاً لغرفة ميتة
      if (Object.keys(lastRejectAt).length > 512) lastRejectAt = {}; // سقف ذاكرة ضد إغراق pidات
      var k = reason + "|" + (pid || ""), now = Date.now();
      if (lastRejectAt[k] && now - lastRejectAt[k] < 3000) return; // لا إغراق واجهة بمحاولات متكررة
      lastRejectAt[k] = now;
      try { h && h.onReject && h.onReject({ reason: reason, pid: pid || null, count: rejected }); } catch (e) {}
    }
    function cryptoKey() {
      if (!keyP) keyP = subtle.importKey("raw", unb64u(keyStr), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
      return keyP;
    }
    function aad(dir) { return tEnc.encode(TOPIC + tag + "/" + dir); }
    function tagReady() { return tagP.then(function (t) { if (t == null) throw new Error("channel-tag"); return t; }); }
    /* قناة مقعد ECDH: مفتاح AES لكل (مضيف↔مقعد) يشتق من هوية ECDH الثابتة
       ومفتاح الطرف الآخر العام الموقّع داخل المغلف المشترك. */
    function recipKey(dir, pid) { return dir === "p" ? String(pid) : "__host__"; }
    function deriveEc(ecPub) {
      return identity().then(function (id) {
        if (!id || !id.ecPriv) return null;
        return subtle.importKey("raw", unb64u(ecPub), { name: "ECDH", namedCurve: "P-256" }, false, [])
          .then(function (pub) { return subtle.deriveKey({ name: "ECDH", public: pub }, id.ecPriv,
            { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); });
      }).catch(function () { return null; });
    }
    function pairKey(bindKey) {
      if (!peerEc[bindKey]) return Promise.resolve(null);
      if (!pairP[bindKey]) pairP[bindKey] = deriveEc(peerEc[bindKey]);
      return pairP[bindKey];
    }
    function e2eAad(dir, pid) { return tEnc.encode("alaab-e2e-v1|" + TOPIC + tag + "|" + dir + "|" + pid); }
    function flushEc(bindKey) {
      var keep = [];
      ecQueue.forEach(function (q) {
        if (q.bindKey === bindKey) { clearTimeout(q.timer); q.done(seal(q.mid, q.pid, q.msg, q.dir, q.emit, true)); }
        else keep.push(q);
      });
      ecQueue = keep;
    }
    /* يبني مغلفاً جاهزاً للنشر ثم ينادي emit(env). بلا مفتاح: المغلف القديم حرفياً.
       بمفتاح: لا msg ولا مفتاح ولا مفتاح عام على السلك. فشل التشفير/التوقيع = إسقاط، أبداً لا نص صريح. */
    function seal(mid, pid, msg, dir, emit, ecFlushed, wrapEcPub) {
      if (epClosed) return Promise.resolve();
      if (!keyStr) { var env0 = { mid: mid, msg: msg, seq: nextSeq(pid) }; if (dir === "h") env0.pid = pid; emit(env0); return Promise.resolve(); }
      if (!subtle) { reject("nocrypto", pid); return Promise.resolve(); }
      /* حبس كل رسائل اللعب (الاتجاهان) حتى مصافحة ECDH: حالة مضيف لجوّال
         لم يصافح بعد قد تحمل إجابة سرية/سرّ مقعد (Couples)، وhello جوّال
         قد يحمل سرّ مقدّم/مقعد — لا شيء منها يخرج بالغلاف المشترك وحده.
         بلا قناة خلال المهلة تُسقط الرسالة (نبضات الألعاب تعيد الإرسال)
         ولا رجوع صريحاً لتبويب قديم. حالة محبوسة تُستبدل بالأحدث لنفس
         المقعد حتى لا يفيض الطابور بنسخ قديمة ولا تصل حالة بائتة بعدها. */
      var bk = recipKey(dir, pid), internal = msg && (msg.t === "__wsh_ec" || msg.t === "__wsh_ec_ack");
      /* wrapEcPub: ختم لجهاز بعينه قدّم مفتاح ECDH بنفسه (رفض استعادة
         مقعد لجهاز بهوية جديدة) — قناة المقعد المربوطة تخص الجهاز
         الأصلي، فالختم لها يجعل الرفض غير قابل للفك عند المرفوض
         (صمت) وقابلًا له عند الأصلي (تنبيه كاذب). */
      var wrapEc = typeof wrapEcPub === "string" && /^[A-Za-z0-9_-]{87}$/.test(wrapEcPub) ? wrapEcPub : null;
      if (!internal && !ecFlushed && !peerEc[bk] && !wrapEc) {
        return new Promise(function (done) {
          if (msg && msg.t === "state") {
            ecQueue = ecQueue.filter(function (x) {
              if (x.bindKey === bk && x.msg && x.msg.t === "state") { clearTimeout(x.timer); x.done(); return false; }
              return true;
            });
          }
          var q = { mid: mid, pid: pid, msg: msg, dir: dir, emit: emit, bindKey: bk, done: done };
          q.timer = setTimeout(function () {
            ecQueue = ecQueue.filter(function (x) { return x !== q; });
            reject("e2e-unavailable", pid); done(); // إسقاط بدل تسريب لحامل دعوة
          }, 15000);
          ecQueue.push(q);
          if (ecQueue.length > 256) { var old = ecQueue.shift(); clearTimeout(old.timer); old.done(); }
        });
      }
      sendChain = sendChain.then(function () {
        return Promise.all([identity(), tagReady(), cryptoKey()]).then(function (r) {
          var id = r[0];
          if (!id) { reject("nocrypto", pid); return null; }
          /* سرّ مقعد الاستعادة داخل غلاف المقعد لا المغلف المشترك: حامل
             دعوة يفك المشترك كان يقرأه وينتحل المقعد بإعادة ربط. */
          var payload = msg;
          if (!internal && dir === "h") { var st0 = storedSeat(pid); if (st0) payload = { __seat: st0, m: msg }; }
          var wrapP = internal ? Promise.resolve(msg) : (wrapEc ? deriveEc(wrapEc) : pairKey(bk)).then(function (pk) {
            if (!pk) throw new Error("e2e-unavailable"); // لا خروج بلا قناة مقعد
            var iv2 = window.crypto.getRandomValues(new Uint8Array(12));
            return subtle.encrypt({ name: "AES-GCM", iv: iv2, additionalData: e2eAad(dir, pid) }, pk,
              tEnc.encode(JSON.stringify(payload))).then(function (c2) { return { __e2e: { iv: b64u(iv2), c: b64u(c2) } }; });
          });
          return wrapP.then(function (wmsg) {
          var innerObj = { pid: pid, msg: wmsg, seq: nextSeq(pid), ts: Date.now(), pub: id.pub, ecpub: id.ecPub };
          var inner = JSON.stringify(innerObj);
          return subtle.sign({ name: "ECDSA", hash: "SHA-256" }, id.priv, tEnc.encode(inner)).then(function (sig) {
            var iv = window.crypto.getRandomValues(new Uint8Array(12));
            return subtle.encrypt({ name: "AES-GCM", iv: iv, additionalData: aad(dir) }, r[2],
              tEnc.encode(JSON.stringify({ d: inner, s: b64u(sig) }))).then(function (c) {
              var env = { mid: mid, e: { v: 2, iv: b64u(iv), c: b64u(c) } };
              if (dir === "h") env.pid = pid;
              emit(env);
            });
          });
          });
        });
      }).catch(function () { reject("seal-failed", pid); });
      return sendChain; // المضيف/الجوال ينتظرانه عند إغلاق رشيق (مغادرة قبل destroy)
    }
    function verifyKey(pub) {
      if (!verifyKeys[pub] && Object.keys(verifyKeys).length > 512) verifyKeys = {}; // إغراق مفاتيح عامة لا ينمّي الذاكرة بلا حد
      if (!verifyKeys[pub]) {
        verifyKeys[pub] = subtle.importKey("raw", unb64u(pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      }
      return verifyKeys[pub];
    }
    /* يفك مغلفاً وارداً وينادي cb(pid,msg) عند النجاح فقط.
       غرفة مشفّرة + رسالة صريحة/مفتاح خاطئ/غير موقعة/منتحلة/معادة = رفض (onReject).
       غرفة قديمة + رسالة مشفّرة = رفض أيضاً (لا مفتاح عندنا) دون كسر شيء. */
    function open(env, pid, dir, cb) {
      if (epClosed || !env || typeof env !== "object") return;
      if (env.e && typeof env.e.c === "string" && env.e.c.length > 2000000) { reject("oversize", pid); return; } // مغلف عملاق لا يخنق سلسلة الفك
      var hasE = !!(env.e && typeof env.e === "object" && (env.e.v === 1 || env.e.v === 2) && typeof env.e.iv === "string" && typeof env.e.c === "string");
      if (!keyStr) {
        if (hasE) { reject("nokey", pid); return; }
        if (env.msg != null && freshMid(env.mid)) deliverOrdered(dir === "p" ? "__host__" : String(pid), pid, env.msg, env.seq, cb);
        return;
      }
      if (!hasE) { reject("plain", pid); return; }
      if (!subtle) { reject("nocrypto", pid); return; }
      /* سقف سلسلة الفك: عضو يغرق topic جوال ضحية (pid ظاهر على السلك)
         بمغلفات قمامة كان ينمّي recvChain بلا حد فيحجب رسائل المضيف
         الشرعية خلف آلاف محاولات فك ويستهلك ذاكرة. فوق السقف يُسقَط
         الوارد؛ نبض/حالة الألعاب المتكررة تعوّض الشرعي المسقَط. */
      if (recvPending >= 256) { reject("ratelimit", pid); return; }
      recvPending++;
      recvChain = recvChain.then(function () {
        return tagReady().then(function () { return cryptoKey(); }).then(function (k) {
          return subtle.decrypt({ name: "AES-GCM", iv: unb64u(env.e.iv), additionalData: aad(dir) }, k, unb64u(env.e.c));
        }).then(function (buf) {
          var outer = JSON.parse(tDec.decode(buf));
          if (!outer || typeof outer.d !== "string" || typeof outer.s !== "string") { reject("unsigned", pid); return null; }
          var o = JSON.parse(outer.d);
          if (!o || String(o.pid) !== String(pid) || o.msg == null) { reject("badkey", pid); return null; }
          if (typeof o.ts !== "number" || Math.abs(Date.now() - o.ts) > TS_WINDOW_MS) { reject("stale", pid); return null; }
          if (typeof o.pub !== "string" || !/^[A-Za-z0-9_-]{87}$/.test(o.pub) || unb64u(o.pub)[0] !== 4) { reject("unsigned", pid); return null; }
          return verifyKey(o.pub).then(function (vk) {
            return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vk, unb64u(outer.s), tEnc.encode(outer.d));
          }).then(function (sigOk) {
            if (!sigOk) { reject("badsig", pid); return null; }
            /* ربط الهوية: للمضيف كل pid يُربط بأول مفتاح عام يظهر به (TOFU)؛
               للجوال المضيف يُربط ببصمة الدعوة إن وُجدت وإلا TOFU مع تحذير.
               استثناء وحيد: جوال بهوية جديدة وسرّ مقعد صحيح (استعادة بعد
               تحديث) يُعاد ربطه ويُدوَّر سره. السرّ يقدَّم داخل غلاف المقعد
               (لا المغلف المشترك)، ففكّ الغلاف يسبق حكم إعادة الربط: عند
               اختلاف الهوية يُشتق مفتاح الفك من ecpub المقدَّم نفسه (موقّع
               بالهوية الجديدة، ولا يختم به إلا صاحب مفتاحه الخاص)، ثم
               يُفحص السرّ وseq ضد إعادة تشغيل مغلف ملتقط. */
            var bindKey = dir === "p" ? "__host__" : String(pid);
            loadSeq(bindKey, o.pub); // قبل أي فحص seq: سجل ما قبل التحديث يحكم
            var seqFresh = function () {
              var st = seqState[bindKey];
              return typeof o.seq === "number" && (!st || (o.seq > st.hi - SEQ_WINDOW && !st.seen[o.seq]));
            };
            var mismatch = !!(bound[bindKey] && bound[bindKey] !== o.pub);
            var ecOk = typeof o.ecpub === "string" && /^[A-Za-z0-9_-]{87}$/.test(o.ecpub) && unb64u(o.ecpub)[0] === 4;
            var deny = function () {
              reject(dir === "p" ? "host-impersonation" : "impersonation", pid);
              if (dir === "h" && h && h.onSeatDenied && Date.now() - (seatDeniedAt[pid] || 0) > 5000) {
                if (Object.keys(seatDeniedAt).length > 512) seatDeniedAt = {};
                seatDeniedAt[pid] = Date.now();
                try { h.onSeatDenied(pid, ecOk ? o.ecpub : null); } catch (e) {}
              }
              return null;
            };
            var proceed = function () {
              var unwrapP;
              if (o.msg && o.msg.__e2e && typeof o.msg.__e2e.c === "string") {
                if (!ecOk && !peerEc[bindKey]) { reject("e2e-unavailable", pid); return null; }
                /* هوية مطابقة/أولى: ecpub الموقّع هو قناة المقعد. هوية
                   مختلفة: الفك بمفتاحها المقدَّم لقراءة سرّ الاستعادة فقط،
                   ولا يُسجَّل إلا بعد صحة السرّ. */
                unwrapP = (ecOk && peerEc[bindKey] !== o.ecpub ? deriveEc(o.ecpub) : pairKey(bindKey)).then(function (pk) {
                  if (!pk) throw new Error("e2e-unavailable");
                  return subtle.decrypt({ name: "AES-GCM", iv: unb64u(o.msg.__e2e.iv),
                    additionalData: e2eAad(dir, pid) }, pk, unb64u(o.msg.__e2e.c));
                }).then(function (buf) { return JSON.parse(tDec.decode(buf)); });
              } else unwrapP = Promise.resolve(o.msg); // رسالة داخلية/تبويب قديم: لا سرّ مقعد فيها يُقبل
              return unwrapP.then(function (payload) {
                var seatPresented = null, msg = payload;
                if (payload && typeof payload === "object" && typeof payload.__seat === "string" && payload.m != null) {
                  seatPresented = payload.__seat; msg = payload.m;
                }
                if (mismatch && dir === "h" && msg && msg.t === "__wsh_ec") {
                  /* مصافحة هوية جديدة قبل إعادة الربط: ردّ ack وحده (يحمل
                     ecpub المضيف في مغلفه) حتى يختم الجوال hello بسرّ مقعده
                     داخل غلاف المقعد. لا تسجيل هوية ولا قناة ولا seq هنا —
                     منتحل بلا سرّ لا يحجز شيئاً بهذه الرسالة. */
                  if (freshMid(env.mid)) deliverOrdered(bindKey, pid, msg, 0, cb);
                  return null;
                }
                if (mismatch) {
                  var canRebind = dir === "h" && seatSecrets[pid] && seatPresented &&
                    secretEq(seatPresented, seatSecrets[pid]) && seqFresh();
                  if (!canRebind) return deny();
                  bound[bindKey] = o.pub;
                  delete peerEc[bindKey]; delete pairP[bindKey]; // قناة مقعد الهوية القديمة ميتة
                  seqState[bindKey] = { hi: 0, seen: {} }; // هوية جديدة: تسلسلها يبدأ من جديد
                  if (orderState[bindKey] && orderState[bindKey].timer) clearTimeout(orderState[bindKey].timer);
                  delete orderState[bindKey];
                  delete seatSecrets[pid]; // يُصدَر سرّ مدوَّر أدناه
                }
                /* mid يُستهلك بعد صحة التوقيع والفك فقط: نسخة مزورة بنفس
                   mid تسبق الأصلية لا تحرقها. */
                if (!freshMid(env.mid)) return null; // نسخة الطريق الثاني: صامتة
                if (!bound[bindKey] && Object.keys(bound).length >= 256) { reject("ratelimit", pid); return null; }
                bound[bindKey] = o.pub;
                var st = seqState[bindKey] || (seqState[bindKey] = { hi: 0, seen: {} });
                if (!seqFresh()) { reject("replay", pid); return null; }
                st.seen[o.seq] = 1;
                if (o.seq > st.hi) {
                  st.hi = o.seq;
                  if (Object.keys(st.seen).length > SEQ_WINDOW * 2) {
                    for (var q in st.seen) if (+q <= st.hi - SEQ_WINDOW) delete st.seen[q];
                  }
                }
                saveSeq(bindKey, o.pub);
                /* إصدار/تدوير سرّ المقعد لمرسل مصادَق: أول ربط، أو استعادة،
                   أو جوال فقد السرّ المحفوظ وبقيت هويته (نفس المفتاح = هو). */
                if (dir === "h" && h && h.onSeat && (!seatSecrets[pid] || seatPresented !== seatSecrets[pid])) {
                  seatSecrets[pid] = rid();
                  try { h.onSeat(pid, seatSecrets[pid]); } catch (e) {}
                }
                /* مفتاح ECDH العام موقّع داخل المغلف ومرتبط بهوية هذا pid:
                   تسجيله يفتح قناة المقعد ويحرّر المحبوس بانتظار المصافحة. */
                if (ecOk && peerEc[bindKey] !== o.ecpub) {
                  peerEc[bindKey] = o.ecpub; delete pairP[bindKey];
                  flushEc(bindKey);
                }
                deliverOrdered(bindKey, pid, msg, o.seq, cb);
                return null;
              }).catch(function () { reject("e2e-badkey", pid); return null; });
            };
            if (mismatch && dir === "p") return deny();
            if (!bound[bindKey] && dir === "p" && hostFp) {
              return fingerprintOf(o.pub).then(function (fp) {
                if (fp !== hostFp) { reject("host-impersonation", pid); return null; }
                pinState = "invite-verified";
                return proceed();
              });
            }
            if (!bound[bindKey] && dir === "p") pinState = "tofu";
            return proceed();
          });
        });
      }).catch(function () { reject("badkey", pid); }).then(function () { recvPending--; });
    }
    return {
      seal: seal, open: open, encrypted: !!keyStr, tagP: tagP,
      pairReady: function () { return !!peerEc.__host__; },
      isBound: function (pid) { return !!bound[String(pid)]; },
      rejected: function () { return rejected; },
      pinState: function () { return pinState; },
      storeSeat: function (pid, s) {
        var st = seatStore(); if (!st || tag == null) return;
        try {
          /* انتهاء صريح ٦ ساعات كالمفتاح/سر المقدم، وكنس المنتهي/القديم
             من أسرار مقاعد هذه القناة حتى لا تتراكم بيانات حساسة بعد الجلسة */
          var dead = [];
          for (var i = 0; i < st.length; i++) {
            var k = st.key(i);
            if (!k || k.indexOf("wsh_seat_" + TOPIC) !== 0) continue;
            try { var o = JSON.parse(st.getItem(k)); if (!o || !(o.exp > Date.now())) dead.push(k); }
            catch (e2) { dead.push(k); }
          }
          dead.forEach(function (k) { st.removeItem(k); });
          st.setItem(seatStoreKey(pid), JSON.stringify({ s: s, exp: Date.now() + KEY_TTL_MS }));
        } catch (e) {}
      },
      clearSeat: clearStoredSeat,
      close: function () { epClosed = true;
        ecQueue.forEach(function (q) { clearTimeout(q.timer); q.done(); }); ecQueue = [];
        Object.keys(orderState).forEach(function (k) { if (orderState[k].timer) clearTimeout(orderState[k].timer); }); orderState = {}; },
      destroy: function () { epClosed = true; keyStr = null; keyP = null; bound = {}; seqState = {}; verifyKeys = {}; seatSecrets = {};
        Object.keys(orderState).forEach(function (k) { if (orderState[k].timer) clearTimeout(orderState[k].timer); }); orderState = {}; }
    };
  }

  /* حد محاولات الانضمام عند المضيف: معرّفات pid جديدة كثيرة بسرعة = مسح/إغراق.
     لا يمس لاعباً معروفاً (TOFU مربوط) ولا رسائل لاعب قائم إلا بسقف سخي ضد الإغراق. */
  function joinLimiter() {
    /* معروفون يبقون معروفين عبر نوافذ الدقيقة: تصفير firstSeen كل دقيقة
       كان يخلي إغراق ٤٠ pid جديداً بأول النافذة يقفل لاعبين قائمين حتى
       الدقيقة التالية. السقف على الجدد بالنافذة فقط، والمعروفون بسقف
       ذاكرة ٥١٢ مع حذف الأقدم صمتاً عند الامتلاء. */
    var known = {}, msgCount = {}, windowStart = Date.now(), newInWindow = 0;
    function prune(now) {
      var ks = Object.keys(known);
      if (ks.length < 512) return;
      ks.sort(function (a, b) { return known[a] - known[b]; });
      for (var i = 0; i < ks.length - 384; i++) delete known[ks[i]]; // الأقدم صمتاً أولاً
    }
    return function (pid) {
      var now = Date.now();
      if (now - windowStart > 60000) { windowStart = now; msgCount = {}; newInWindow = 0; }
      msgCount[pid] = (msgCount[pid] || 0) + 1;
      if (msgCount[pid] > 900) return false;
      if (!known[pid]) {
        if (newInWindow >= 40) return false;
        prune(now);
        if (Object.keys(known).length >= 512) return false;
        known[pid] = now; newInWindow++;
      } else known[pid] = now;
      return true;
    };
  }

  /* ---------------- host (TV) ---------------- */
  function host(code, h) {
    var TPC = chanOf(h) ? "alaab/v3/" : TOPIC, PFX = chanOf(h) ? "alaab-v3-" : PREFIX,
        BCC = chanOf(h) ? "alaab-v3-" : BCP;
    var closed = false, conns = {}, bc = null, peer = null, retryT = null;
    var iid = rid(), since = Date.now(), peerUp = false, wasUp = false;
    var tag = null, mq_ = [], outbox = [], allowJoin = joinLimiter(), allowDetect = joinLimiter(), freshDetect = deduper(), detectSeen = {};
    var joinSeen = {}, sendQueue = [], pendingSeals = [], tornDown = false, destroyWanted = false;
    var srv = null, srvSeatByPid = {}, srvSeatUp = {}, srvRetryT = null, srvTriedReuse = false, srvContested = {};
    var srvClosedIntent = false, srvTransferred = false, srvCreds = null;
    var srvId = chanOf(h) ? (h.server === true ? "c|" + TOPIC + code + "|" + chanOf(h) : null)
      : (validKey(h && h.key) ? h.key : null);
    function remoteUp(pid) {
      var c = conns[pid];
      var seat = srvSeatByPid[pid];
      return mq_.some(function (x) { return x.up; }) ||
        !!(srv && srv.up() && seat && srvSeatUp[seat] !== false) ||
        !!(c && c.kind === "peer" && c.conn && c.conn.open);
    }
    function publishEnv(pid, env) {
      var c = conns[pid];
      if (c && c.kind === "peer" && c.conn && c.conn.open) { try { c.conn.send(env); } catch (e) {} }
      /* خادم أولاً لمقعد معروف متصل (المغلف لا يسلَّم لغير مقعده)؛ مقعد
         غير معروف/منقطع أو لا ack = الوسيط العام كما قبل. */
      var seat = srvSeatByPid[pid];
      var viaSrv = !!(srv && seat && srvSeatUp[seat] !== false &&
        srv.send(env, seat, function () { pub(mq_, TPC + tag + "/p/" + pid, env); }));
      /* مقعد متنازع (pid ظهر من مقعد خادم ثانٍ والمربوط متصل): ننشر
         بالوسيط أيضاً حتى لا يخطف منتحل توجيه الردود — التكرار يُصفّى
         بـmid والمحتوى مشفّر للمقعد أصلاً. */
      if (!viaSrv || srvContested[pid]) pub(mq_, TPC + tag + "/p/" + pid, env);
    }
    /* غرفة خادم لهذا المفتاح: إنشاء/استعمال محفوظ ثم وصلة مضيف. فشل
       الإنشاء يُعاد بعد ٢٠ ثانية والوسيط يحمل الغرفة بينهما؛ اعتماد
       محفوظ ميت (انتهت غرفته) يُنسى ويُنشأ جديد مرة، ودعوة QR التالية
       تحمل الاعتماد الجديد. chan يدخل بطلب صريح h.server فقط (قناة
       فحص البصمة بلا طلب فتبقى على الوسيط)، وبلا مفتاح/سرّ لا يدخل. */
    function startServer() {
      if (closed || srv || !srvId) return;
      ensureServerRoom(srvId, BCP.replace(/-$/, "")).then(function (creds) {
        if (closed || srv) return;
        if (!creds) { clearTimeout(srvRetryT); srvRetryT = setTimeout(startServer, 20000); return; }
        var reused = !!creds.reused;
        srvCreds = creds;
        if (creds.transferred) srvTransferred = true;
        srv = serverLink(creds, true, {
          onEvent: function (ev) {
            if (ev && ev.payload && ev.payload.pid) deliver(ev.payload.pid, ev.payload.mid, ev.payload, "srv", null, ev.seatId);
          },
          onPresence: function (list) {
            (list || []).forEach(function (p) { srvSeatUp[p.seatId] = !!p.connected; });
          },
          onUp: function () { status(); flushSendQueue(); },
          onDown: function () { status(); },
          /* تدوير سر الدعوة: السر الجديد يُحفظ فوراً (QR التالي يحمله،
             والتحديث لا يرجع لسر ميت) وتُعاد رسم الدعوة عند اللعبة. */
          onSecretRotated: function (c) {
            if (srvId) srvSave(srvId, c);
            try { document.dispatchEvent(new CustomEvent("alaab:server-room")); } catch (e) {}
          },
          onHostOp: function (r) {
            if (r.ok && r.type === "host:transfer") {
              srvTransferred = true;
              if (srvCreds) { srvCreds.transferred = true; if (srvId) srvSave(srvId, srvCreds); }
            }
            if (r.ok && r.type === "host:kick" && r.seat) {
              Object.keys(srvSeatByPid).forEach(function (p) {
                if (srvSeatByPid[p] === r.seat) delete srvSeatByPid[p]; });
              delete srvSeatUp[r.seat];
            }
            try { document.dispatchEvent(new CustomEvent("alaab:host-op", { detail: r })); } catch (e) {}
            if (h.onHostOp) { try { h.onHostOp(r); } catch (e) {} }
          },
          onGiveUp: function (reason) {
            srv = null;
            /* إغلاق مقصود (host:close): لا إحياء لغرفة أغلقها المضيف —
               الاعتماد يُنسى والدعوة التالية بلا r/j حتى غرفة جديدة. */
            if (srvClosedIntent || reason === "closed") {
              srvClosedIntent = false; srvCreds = null;
              if (srvId) srvForget(srvId);
              status(); return;
            }
            if (reused && !srvTriedReuse) { srvTriedReuse = true; srvForget(srvId); startServer(); }
            else { clearTimeout(srvRetryT); srvRetryT = setTimeout(startServer, 30000); }
            status();
          }
        });
      });
    }
    /* لا طريق بعيد متصل الآن: المغلف يُحبس (٣٠ ثانية/١٢٨) ويُرسل عند عودة
       وسيط أو مباشر بدل ضياعه QoS0. BC المحلي يُسلَّم فوراً، وتكراره عند
       التفريغ يُصفّى بـmid/seq عند الجوال. */
    function emitEnv(pid, env) {
      publishEnv(pid, env);
      if (bc) { var b = { to: pid, mid: env.mid, seq: env.seq }; if (env.e) b.e = env.e; else b.msg = env.msg; try { bc.postMessage(b); } catch (e) {} }
      if (!closed && !localOnly && !remoteUp(pid)) {
        sendQueue.push({ pid: pid, env: env, at: Date.now(), sent: 0, tries: 0 });
        if (sendQueue.length > 128) sendQueue.splice(0, sendQueue.length - 128);
      }
    }
    /* peerPid: نشاط وارد من هذا الجوال = اشتراكه عاد فعلاً، فأعد نشر
       المحبوس له ولو نُشر قبل قليل (نشرنا الأول قد سبق اشتراكه فضاع).
       بلا peerPid: عودة نقل عندنا، بتهدئة ثانيتين بين المحاولات.
       سقف ٣ محاولات ثم يُنسى؛ التكرار يُصفّى بـmid/seq عند الجوال. */
    function flushSendQueue(peerPid) {
      if (closed || tag == null || !sendQueue.length) return;
      var now = Date.now(), keep = [];
      sendQueue.forEach(function (q) {
        if (now - q.at > 30000) return; // انتهت: حالة/فعل قديم لا يُبعث
        var due = remoteUp(q.pid) && (peerPid ? q.pid === peerPid && q.tries > 0
          : !q.sent || now - q.sent > 2000);
        if (due) { publishEnv(q.pid, q.env); q.sent = now; q.tries++; }
        if (q.tries < 3) keep.push(q);
      });
      sendQueue = keep;
    }
    function sendToPhone(pid, msg, wrapEcPub) {
      if (closed) return;
      /* rekey (طرد/تدوير): غرفة خادم المفتاح الجديد تُجهَّز أولاً واعتمادها
         يسافر داخل رسالة rekey نفسها بقناة المقعد المشفّرة — الباقي ينتقل
         لخادم الغرفة الجديدة، والمطرود لا يرى الاعتماد الجديد أصلاً.
         تعذّر/تأخّر الخادم ٢٫٥ ثانية = rekey بلا اعتماد والوسيط يحمل. */
      if (msg && msg.t === "rekey" && validKey(msg.key) && !chanOf(h)) {
        var sent = false;
        var go = function (creds) {
          if (sent || closed) return; sent = true;
          var m2 = Object.assign({}, msg);
          if (creds) m2.srv = { r: creds.roomId, j: creds.joinSecret };
          sealToPhone(pid, m2);
        };
        ensureServerRoom(msg.key, BCP.replace(/-$/, "")).then(go, function () { go(null); });
        setTimeout(function () { go(null); }, 2500);
        return;
      }
      sealToPhone(pid, msg, wrapEcPub);
    }
    function sealToPhone(pid, msg, wrapEcPub) {
      if (closed) return;
      var emit = function () {
        var pr = ep.seal(rid(), pid, msg, "p", function (env) { emitEnv(pid, env); }, false, wrapEcPub);
        if (pr && pr.then) { pendingSeals.push(pr);
          pr.then(function () { pendingSeals = pendingSeals.filter(function (x) { return x !== pr; }); }); }
      };
      if (tag == null) outbox.push(emit); else emit();
    }
    /* رسائل داخلية للطبقة (سرّ مقعد/رفض استعادة) لا تصل كود اللعبة */
    var ep = endpoint(code, Object.assign({}, h, {
      onSeat: function (pid, s) { sendToPhone(pid, { t: "__wsh_seat", s: s }); },
      onSeatDenied: function (pid, ecPub) { sendToPhone(pid, { t: "__wsh_denied" }, ecPub); }
    }));
    var flood = { n: 0, at: Date.now(), per: {} }, lastConflictAt = 0, lastProbeReplyAt = 0;
    function deliver(pid, mid, env, kind, conn, seatId) {
      if (closed || !pid || !env) return; // غرفة مغلقة/مدوّرة لا تستقبل شيئاً
      pid = String(pid).slice(0, 40);
      /* (P2-3) إغراق قبل المصادقة: دلو لكل pid قبل فك التشفير + أولوية
         للمربوطين (TOFU) — قمامة بمعرّفات جديدة لا تستهلك حصة اللاعبين
         القائمين، وقمامة بمعرّف ضحية منتحل تسقط عند سقف pid نفسه (١٢٠/دقيقة
         لغير المربوط، وهي فوق حاجة hello/نبض شرعي بكثير) ولا تقفل الضحية
         المربوطة أصلاً لأن سقفها قبل الفك ٣٠٠٠ (وبعده حد الانضمام ٩٠٠). سقف عام لغير المربوطين فقط. */
      var now = Date.now();
      if (now - flood.at > 60000) flood = { n: 0, at: now, per: {} };
      if (Object.keys(flood.per).length > 1024) flood.per = {};
      var boundPid = ep.isBound(pid);
      flood.per[pid] = (flood.per[pid] || 0) + 1;
      if (flood.per[pid] > (boundPid ? 3000 : 120)) return;
      if (!boundPid && ++flood.n > 600) return;
      ep.open(env, pid, "h", function (p, msg) {
        if (closed) return; // فكّ اكتمل بعد الإغلاق: عزل كامل عن الغرفة التالية
        /* ربط pid بمقعد الخادم: لغرف المفتاح بعد مصادقة المغلف فقط فلا
           يسمّم مقعدٌ توجيه غيره. لغرف chan المغلف صريح الشكل (المصادقة
           داخل ECDH عند اللعبة) فالربط الأول يثبت ما دام مقعده متصلاً:
           ظهور pid نفسه من مقعد ثانٍ = تنازع (نشر مزدوج وسيط+خادم) لا
           خطف، ولا يُعاد الربط إلا بعد انقطاع المقعد المربوط. */
        if (kind === "srv" && seatId) {
          var boundSeat = srvSeatByPid[p];
          if (!boundSeat || boundSeat === seatId || srvSeatUp[boundSeat] === false) {
            srvSeatByPid[p] = seatId; delete srvContested[p];
          } else srvContested[p] = Date.now();
          srvSeatUp[seatId] = true;
        }
        if (msg && msg.t === "__wsh_ec") { sendToPhone(p, { t: "__wsh_ec_ack" }); return; }
        if (msg && msg.t === "__wsh_ec_ack") return;
        if (!allowJoin(p)) { try { h.onReject && h.onReject({ reason: "ratelimit", pid: p, count: ep.rejected() }); } catch (e) {} return; }
        if (kind === "peer") conns[p] = { kind: "peer", conn: conn, at: Date.now() };
        else if (!conns[p] || conns[p].kind !== "peer") conns[p] = { kind: kind, at: Date.now() };
        else conns[p].at = Date.now();
        flushSendQueue(p); // نشاط الجوال: أعد نشر محبوسه إن سبق اشتراكه
        h.onMsg(p, msg);
        /* صوت انضمام موحّد: أول hello/join من لاعب (أو عودة بعد غياب) */
        if (msg && (msg.t === "join" || msg.t === "hello")) {
          var seenAt = joinSeen[p] || 0; // لكل غرفة وحدها: لا تسرّب/خلط بين غرف الصفحة
          joinSeen[p] = Date.now();
          if (Date.now() - seenAt > 20000) {
            var joinAt = Date.now();
            setTimeout(function () { /* لا ازدواج: ألعاب عندها صوت انضمامها */
              if (window.ALAAB_AUDIO && ALAAB_AUDIO.state().lastAnyAt >= joinAt) return;
              try { document.dispatchEvent(new CustomEvent("alaab:join")); } catch (e) {}
            }, 300);
          }
        }
      });
    }
    /* (P2-2) probe تعارض مضيف مربوط ببصمة الجهاز وبسرّ الغرفة معاً:
       توقيع بهوية الجهاز الثابتة (بصمتها fp داخل الرسالة) + HMAC بمفتاح
       الغرفة/سرّ قناتها. من يعرف tag وحده (ملتقط من الوسيط) لا يقدر يولّد
       probe صالحاً فيدوّر غرفة فارغة أو يزعج ممتلئة؛ حامل دعوة يقدر نظرياً
       لأنه عضو يملك المفتاح — حدّ معلن. غرفة بلا مفتاح/سرّ (محلية قديمة):
       توقيع الهوية وحده كما قبل. */
    var probeSecret = validKey(h && h.key) ? unb64u(h.key) : (chanOf(h) ? tEnc.encode(chanOf(h)) : null);
    function probeMac(body) {
      if (!probeSecret || !subtle) return Promise.resolve(null);
      return subtle.importKey("raw", probeSecret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
        .then(function (k) { return subtle.sign("HMAC", k, tEnc.encode("alaab-probe-v2|" + body)); })
        .then(function (m) { return b64u(new Uint8Array(m)); }).catch(function () { return null; });
    }
    function probeMsg() {
      var body = "probe|" + TOPIC + tag + "|" + iid + "|" + since;
      return Promise.all([identity(), probeMac(body)]).then(function (r) {
        var id = r[0], out = { iid: iid, since: since };
        if (r[1]) out.mac = r[1];
        if (!id) return out;
        out.pub = id.pub; out.fp = id.fp;
        return subtle.sign({ name: "ECDSA", hash: "SHA-256" }, id.priv, tEnc.encode(body))
          .then(function (sig) { out.sig = b64u(sig); return out; });
      }).catch(function () { return { iid: iid, since: since }; });
    }
    function verifyProbe(d) {
      if (!d || typeof d.pub !== "string" || typeof d.sig !== "string" || !/^[A-Za-z0-9_-]{87}$/.test(d.pub)) return Promise.resolve(false);
      if (typeof d.since !== "number" || d.since > Date.now() + 60000 || d.since < Date.now() - 6 * 3600e3) return Promise.resolve(false);
      if (probeSecret && typeof d.mac !== "string") return Promise.resolve(false); // بلا سرّ غرفة = مرفوض
      var body = "probe|" + TOPIC + tag + "|" + d.iid + "|" + d.since;
      return Promise.all([
        subtle.importKey("raw", unb64u(d.pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"])
          .then(function (vk) { return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vk, unb64u(d.sig), tEnc.encode(body)); }),
        fingerprintOf(d.pub),
        probeSecret ? probeMac(body) : Promise.resolve(null)
      ]).then(function (r) {
        if (!r[0] || r[1] !== d.fp) return false; // البصمة المعلنة = بصمة المفتاح الموقّع فعلاً
        if (probeSecret) { var a = String(d.mac), b = String(r[2] || ""), diff = a.length ^ b.length;
          for (var i = 0; i < Math.min(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
          if (diff) return false; }
        return true;
      }).catch(function () { return false; });
    }
    function status() {
      if (closed) return;
      var mq = mq_.filter(function (x) { return x.up; }).length;
      var srvUp = !!(srv && srv.up());
      var up = !!(mq || peerUp || srvUp);
      if (up) wasUp = true;
      h.onStatus && h.onStatus(up ? "online" : localOnly ? "local" : wasUp ? "reconnecting" : "connecting",
        { relays: mq, direct: peerUp, server: srvUp, encrypted: ep.encrypted, pin: ep.pinState(), brokerWarn: brokerWarn, ignoredParams: ignoredParams.slice() });
    }
    function startTransports() {
      if (closed || tag == null) return;
      if (useBC) try {
        bc = new BroadcastChannel(BCC + tag);
        bc.onmessage = function (e) { var d = e.data; if (d && d.from) deliver(d.from, d.mid, d, "bc"); };
      } catch (e) {}
      ensureVendor(function () {
      if (closed) return;
      mq_ = mqClients(function (it) {
        var topics = [TPC + tag + "/h", TPC + tag + "/probe"];
        /* قناة مشتقة: اشتراك كشف فقط على topic الرمز القديم — محاولة دخول بالرمز
           وحده تُعدّ وتُرفض بتحذير، ولا تُسلَّم للعبة أبداً. */
        if (ep.encrypted && tag !== String(code)) topics.push(TOPIC + code + "/h");
        it.c.subscribe(topics, { qos: 0 });
        // make sure no other TV is using this room right now (signed probe: iid+since+pub+sig, no game data)
        probeMsg().then(function (pm) { pub([it], TPC + tag + "/probe", pm); });
        flushSendQueue(); // عودة وسيط: ما حُبس أثناء القطع يخرج الآن
      }, function (topic, d) {
        if (closed) return; // نقل يُقطع بعد ختم معلّق: لا probe ولا رسائل لغرفة ميتة
        if (topic === TPC + tag + "/probe") {
          if (!d || d.iid === iid) return;
          verifyProbe(d).then(function (ok) {
            if (!ok || closed) return; // probe غير موقّع/مزور: يُتجاهل، لا تدوير غرفة
            if (d.since < since) {
              if (Date.now() - lastConflictAt < 30000) return;
              lastConflictAt = Date.now();
              h.onConflict && h.onConflict();
            } else if (Date.now() - lastProbeReplyAt > 3000) {
              lastProbeReplyAt = Date.now();
              probeMsg().then(function (pm) { pub(mq_, TPC + tag + "/probe", pm); });
            }
          });
          return;
        }
        if (ep.encrypted && topic === TOPIC + code + "/h") {
          var dpid = d && d.pid ? String(d.pid).slice(0, 40) : null;
          if (dpid && freshDetect(d.mid) && !(detectSeen[dpid] && Date.now() - detectSeen[dpid] < 10000) && allowDetect(dpid)) { // عدّاد منفصل: إغراق topic الرمز لا يقفل اللاعبين الشرعيين
            if (Object.keys(detectSeen).length > 512) detectSeen = {};
            detectSeen[dpid] = Date.now();
            try { h.onReject && h.onReject({ reason: "plain", pid: dpid, count: ep.rejected() }); } catch (e) {}
          }
          return;
        }
        if (d && d.pid) deliver(d.pid, d.mid, d, "mq");
      }, status);
      startPeer();
      var q = outbox; outbox = [];
      q.forEach(function (f) { f(); });
      status();
      });
      status();
    }
    function startPeer() {
      if (!usePeer || closed || tag == null) return;
      try { peer = new window.Peer(PFX + tag, peerConfig()); } catch (e) { return; }
      peer.on("open", function () { peerUp = true; status(); });
      peer.on("connection", function (conn) {
        var pid = null;
        conn.on("open", function () { flushSendQueue(); });
        conn.on("data", function (d) { if (!d || typeof d !== "object" || !d.pid) return; pid = String(d.pid).slice(0, 40); deliver(pid, d.mid, d, "peer", conn); });
        conn.on("close", function () { if (pid && conns[pid] && conns[pid].conn === conn) delete conns[pid]; });
        conn.on("error", function () {});
      });
      peer.on("disconnected", function () { peerUp = false; status(); if (!closed) { try { peer.reconnect(); } catch (e) {} } });
      peer.on("error", function (err) {
        var t = err && err.type;
        if (t === "unavailable-id" || t === "network" || t === "server-error" || t === "socket-error" || t === "socket-closed") {
          peerUp = false; status(); try { peer.destroy(); } catch (e) {} clearTimeout(retryT); retryT = setTimeout(startPeer, 6000);
        }
      });
    }
    ep.tagP.then(function (t) {
      if (closed) return;
      tag = t;
      if (tag == null) { try { h.onReject && h.onReject({ reason: "nocrypto", pid: null, count: ep.rejected() }); } catch (e) {} status(); return; }
      startTransports();
    });
    startServer(); // بالتوازي مع الوسيط: أيهما وصل أولاً يحمل، والثاني جسر/رجوع
    status();

    function teardown() {
      if (tornDown) return; tornDown = true;
      outbox = []; sendQueue = [];
      clearTimeout(srvRetryT); if (srv) { srv.close(); srv = null; }
      try { bc && bc.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {}
      mq_.forEach(function (it) { try { it.c.end(true); } catch (e) {} });
      if (destroyWanted) { ep.destroy(); conns = {}; }
    }
    /* إغلاق رشيق: الاستقبال يعزل فوراً، لكن ختماً بدأ قبل الإغلاق يكمل
       ويخرج على النقل القائم (مغادرة/إنهاء ثم destroy فوراً) قبل القطع. */
    function closeAll(destroy) {
      if (destroy) destroyWanted = true;
      if (closed) { if (tornDown && destroyWanted) { ep.destroy(); conns = {}; } return; }
      closed = true; ep.close(); clearTimeout(retryT); sendQueue = [];
      var pending = pendingSeals.slice();
      if (!pending.length) { teardown(); return; }
      var done = false, fin = function () { if (!done) { done = true; teardown(); } };
      setTimeout(fin, 600);
      Promise.all(pending).then(fin, fin);
    }
    return {
      encrypted: ep.encrypted,
      rejected: ep.rejected,
      pinState: ep.pinState,
      fingerprint: function () { return identityReady; },
      send: sendToPhone,
      /* شوهد خلال ٢٥ ثانية (نبض الجوالات كل ~٣ ثوانٍ): صمت أطول = منقطع،
         لا true للأبد بعد أول رسالة. */
      online: function (pid) { var c = conns[pid]; return !closed && !!c && Date.now() - (c.at || 0) < 25000; },
      serverUp: function () { return !!(srv && srv.up()); },
      /* مقعد خادم هذا اللاعب إن وصل عبر الخادم وعُرف ربطه بعد مصادقة
         مغلفه؛ لاعب الوسيط وحده بلا مقعد معروف فطرده/نقله خادمياً متعذر
         (طرد اللعبة وتدوير مفتاحها يبقيان الحماية الفعلية). */
      serverSeat: function (pid) { return srvSeatByPid[pid] || null; },
      hostOpReady: function () {
        return !closed && !srvTransferred && !srvClosedIntent && !!(srv && srv.up());
      },
      /* عملية مضيف غرفة الخادم: true = أُرسلت (التأكيد/الخطأ يصلان حدث
         alaab:host-op وh.onHostOp)، false = تعذّر الإرسال أصلاً (لا خادم/
         نقلنا الصلاحية/مقعد اللاعب غير معروف) فعلى اللعبة إخبار المضيف
         بصدق ولا ادعاء تنفيذ. pid للطرد/النقل، وبلا pid للإغلاق/الإبطال. */
      hostOp: function (type, pid) {
        if (closed || srvTransferred || !srv || !srv.up()) return false;
        var seat = null;
        if (type === "host:kick" || type === "host:transfer") {
          seat = srvSeatByPid[pid] || null;
          if (!seat || seat === "host") return false;
        }
        if (type === "host:close") srvClosedIntent = true;
        var sent = srv.hostOp(type, seat);
        if (!sent && type === "host:close") srvClosedIntent = false;
        return sent;
      },
      close: function () { closeAll(false); },
      destroy: function () { closeAll(true); }
    };
  }

  /* ---------------- player (phone) ---------------- */
  function join(code, pid, h) {
    var TPC = chanOf(h) ? "alaab/v3/" : TOPIC, PFX = chanOf(h) ? "alaab-v3-" : PREFIX,
        BCC = chanOf(h) ? "alaab-v3-" : BCP;
    var closed = false, bc = null, peer = null, conn = null, retryT = null, lastHostMsg = 0, wasUp = false;
    /* بصمة مضيف الدعوة من الـfragment تلقائياً إن لم تمررها اللعبة صراحة */
    if (h && h.key && !h.hostFp) { var f = fpFromHash(); if (f) h = Object.assign({}, h, { hostFp: f }); }
    var noteShown = false, bannerOwner = {}; // تنبيه هذه الغرفة وحدها بصفحة قد تحمل أكثر من اتصال
    var gameReject = h && h.onReject;
    h = Object.assign({}, h, { onReject: function (r) {
      /* تشخيص مرئي بدل انتظار صامت: رابط قديم/مفتاح غلط/ساعة منحرفة */
      if (!h.quiet && !lastHostMsg) {
        var why = { badkey: "وصل رد ما قدرنا نفكّه — غالباً رابط دعوة قديم أو لغرفة ثانية؛ امسح QR الحالي من الشاشة",
          "host-impersonation": "ردّ جهاز ما يطابق بصمة مضيف الدعوة وتم تجاهله؛ تأكد أنك مسحت QR الشاشة الحالية",
          stale: "رسائل المضيف خارج نافذة الوقت — اضبط ساعة جوالك على التلقائي وحاول ثانية",
          plain: "وصل رد غير مشفّر وتم تجاهله؛ امسح QR من الشاشة",
          "e2e-unavailable": "ما قدرنا نفتح قناة المقعد المشفّرة مع المضيف — غالباً صفحة المضيف قديمة؛ حدّثوها على الشاشة وامسح QR من جديد",
          nokey: "الغرفة مشفّرة والدخول بالرمز وحده ما يكفي؛ امسح QR أو افتح رابط الدعوة كاملاً" }[r.reason];
        if (why) { noteShown = true; phoneBanner("⚠️ " + why + " (لسه نحاول بالخلفية)", bannerOwner); }
      }
      if (gameReject) gameReject(r);
    } });
    var ep = endpoint(code, h), tag = null, mq_ = [], outbox = [];
    var sendQueue = [], pendingSeals = [], tornDown = false, destroyWanted = false, noroomT = null;
    var srv = null, srvKickAt = 0, srvDead = {};
    var srvId = chanOf(h) ? "c|" + TOPIC + code + "|" + chanOf(h)
      : (validKey(h && h.key) ? h.key : null);
    function remoteUp() {
      return mq_.some(function (x) { return x.up; }) || !!(conn && conn.open) || !!(srv && srv.up());
    }
    function publishEnv(env) {
      if (conn && conn.open) { try { conn.send(env); } catch (e) {} }
      /* خادم أولاً موجّهاً لمقعد المضيف وحده (جوالات الغرفة لا تستلم
         مغلفاتنا أصلاً)؛ لا ack/خطأ/انقطاع = الوسيط العام كما قبل. */
      var viaSrv = !!(srv && srv.send(env, "host", function () { pub(mq_, TPC + tag + "/h", env); }));
      if (!viaSrv) pub(mq_, TPC + tag + "/h", env);
    }
    /* اعتماد الخادم: صريح من اللعبة، أو fragment الدعوة متى طابق هذا
       الانضمام (مفتاحه هو مفتاح الانضمام، أو i/cap هو سرّ قناته — بعد
       rekey/تدوير الـfragment قديم فيُتجاهل)، أو محفوظ جلسة من لصق
       دعوة/rekey/state مشفّرة. بلا اعتماد = وسيط فقط حتى يصل اعتماد
       داخل state فيبدّل setServer. */
    function fragCreds() {
      if (chanOf(h)) {
        var hash = location.hash || "";
        var iM = /[#&]i=([A-Za-z0-9_-]{8,64})(?![A-Za-z0-9_-])/.exec(hash);
        var capM = /[#&]cap=[A-Za-z0-9_-]+\.([A-Za-z0-9_-]{8,64})(?![A-Za-z0-9_-])/.exec(hash);
        return (iM && iM[1] === chanOf(h)) || (capM && capM[1] === chanOf(h)) ? srvFromHash() : null;
      }
      return validKey(h && h.key) && keyFromHash() === h.key ? srvFromHash() : null;
    }
    function startServerJoin(creds) {
      if (closed || srv || !srvId || localOnly || serverOff) return;
      creds = creds || (h.server && h.server.roomId && h.server.joinSecret ? h.server : null)
        || fragCreds() || srvStashed(srvId);
      if (!creds || srvDead[creds.roomId]) return;
      srvStash(srvId, creds); // إعادة رسم QR من هذا الجوال تحمل r/j
      var roomId = creds.roomId;
      /* hostToken محفوظ بذاكرة التبويب = نُقلت لنا صلاحية مضيف الخادم
         قبل تحديث: ندخل بها لمقعدنا نفسه بدور المضيف. */
      srv = serverLink(creds, !!creds.hostToken, {
        onEvent: function (ev) {
          if (ev && ev.seatId === "host" && ev.payload) got(ev.payload.mid, ev.payload);
        },
        onUp: function () { status(); ecProbe(); flushSendQueue(); if (!closed) h.onOpen && h.onOpen(); },
        onDown: function () { status(); },
        onHostToken: function (c) {
          srvStash(srvId, c);
          try { document.dispatchEvent(new CustomEvent("alaab:host-op",
            { detail: { type: "host:transfer", ok: true, mine: true } })); } catch (e) {}
          if (h.onHostToken) { try { h.onHostToken(); } catch (e) {} }
        },
        onGiveUp: function (reason) { srv = null; srvDead[roomId] = 1; status();
          if (h.onServerGone) { try { h.onServerGone(reason); } catch (e) {} } } // اعتماد ميت/طرد/إغلاق: الوسيط يحمل، ولا إعادة محاولته من state قديمة
      });
    }
    /* اعتماد وصل داخل قناة مشفّرة (state مافيا/شفرة): بدّل لغرفة الخادم
       هذه إن لم نكن عليها. اعتماد ميت سبق فشله يُتجاهل حتى يأتي غيره. */
    function setServer(creds) {
      if (closed || !srvId || localOnly || serverOff || !creds) return;
      var c = { roomId: creds.roomId || creds.r, joinSecret: creds.joinSecret || creds.j };
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(c.roomId || "") ||
          !/^[A-Za-z0-9_-]{16,64}$/.test(c.joinSecret || "") || srvDead[c.roomId]) return;
      srvStash(srvId, c);
      if (srv && srv.roomId && srv.roomId() === c.roomId) return;
      if (srv) { srv.close(); srv = null; }
      startServerJoin(c);
    }
    function emitEnv(env) {
      publishEnv(env);
      if (bc) { var b = { from: pid, mid: env.mid, seq: env.seq }; if (env.e) b.e = env.e; else b.msg = env.msg; try { bc.postMessage(b); } catch (e) {} }
      if (!closed && !localOnly && !remoteUp()) {
        sendQueue.push({ env: env, at: Date.now(), sent: 0, tries: 0 }); // تصويت أثناء قطع قصير لا يضيع
        if (sendQueue.length > 128) sendQueue.splice(0, sendQueue.length - 128);
      }
    }
    function flushSendQueue(peerActivity) { // كالمضيف: إعادة نشر محدودة عند نشاط الطرف الآخر
      if (closed || tag == null || !sendQueue.length) return;
      var now = Date.now(), keep = [];
      sendQueue.forEach(function (q) {
        if (now - q.at > 30000) return;
        var due = remoteUp() && (peerActivity ? q.tries > 0 : !q.sent || now - q.sent > 2000);
        if (due) { publishEnv(q.env); q.sent = now; q.tries++; }
        if (q.tries < 3) keep.push(q);
      });
      sendQueue = keep;
    }
    var ecIv = null;
    function ecProbe() {
      if (closed || !ep.encrypted || ep.pairReady() || tag == null) return;
      var pr = ep.seal(rid(), pid, { t: "__wsh_ec" }, "h", function (env) { emitEnv(env); });
      if (pr && pr.then) { pendingSeals.push(pr); pr.then(function () { pendingSeals = pendingSeals.filter(function (x) { return x !== pr; }); }); }
    }
    function got(mid, env) {
      if (closed || !env) return; // غرفة مغلقة/مدوّرة لا تستقبل شيئاً
      ep.open(env, pid, "p", function (p, msg) {
        if (closed) return; // فكّ اكتمل بعد الإغلاق: لا حالة غرفة قديمة فوق الجديدة
        lastHostMsg = Date.now();
        flushSendQueue(true); // المضيف حي ومشترك: أعد نشر ما سبق اشتراكه
        if (noteShown) { noteShown = false; phoneBannerOff(bannerOwner); status(); } // عودة المضيف تُنهي noroom صراحة
        if (msg && msg.t === "__wsh_ec_ack") return; // مصافحة قناة مقعد: المحبوس تحرّر داخل الطبقة
        if (msg && msg.t === "__wsh_seat") { if (typeof msg.s === "string") ep.storeSeat(pid, msg.s); return; }
        if (msg && msg.t === "rekey" && validKey(msg.key) && msg.srv && msg.srv.r && msg.srv.j) {
          srvStash(msg.key, { roomId: msg.srv.r, joinSecret: msg.srv.j }); // انضمام المفتاح الجديد يلتقطه
        }
        if (msg && msg.t === "__wsh_denied") {
          if (!h.quiet) { noteShown = true; phoneBanner("⚠️ المضيف رفض استعادة مقعدك بهذا الجهاز — غالباً تغيّر المتصفح أو انمسح التخزين. امسح QR من جديد أو اطلب من المضيف يدخّلك من جديد.", bannerOwner); }
          if (gameReject) gameReject({ reason: "impersonation", pid: pid, count: ep.rejected() });
          return;
        }
        h.onMsg(msg);
      });
    }
    /* مهلة كود خاطئ/غرفة غائبة: ١٠ ثوانٍ بلا أي رد من مضيف = رسالة صريحة
       (المحاولة تستمر؛ أول رد يخفيها). h.quiet للفحوص القصيرة الداخلية. */
    if (!h.quiet) noroomT = setTimeout(function () {
      if (closed || lastHostMsg) return;
      noteShown = true;
      phoneBanner("🔴 ما وصل أي رد من المضيف — تأكد أن رمز الغرفة صحيح وأن اللعبة مفتوحة على الشاشة الحين، وامسح QR الحالي (الرمز وحده ما يدخل غرفة مشفّرة). لسه نحاول بالخلفية.", bannerOwner);
      try { h.onStatus && h.onStatus("noroom", { relays: 0, encrypted: ep.encrypted, pin: ep.pinState() }); } catch (e) {}
    }, 10000);
    /* صمت المضيف بعد حضوره: الوسيط قد يبقى «متصلاً» والمضيف مغلق — بلا
       هذا يظن الجوال نفسه أونلاين واللعبة مجمدة. كل الألعاب تنبض/ترد على
       ping خلال ثوانٍ، فصمت ٢٥ ثانية يعني مضيفاً غائباً فعلاً. */
    var silenceIv = null;
    ecIv = setInterval(function () { if (ep.pairReady()) { clearInterval(ecIv); ecIv = null; } else ecProbe(); }, 1500);
    if (!h.quiet) silenceIv = setInterval(function () {
      if (closed || !lastHostMsg) return;
      /* صمت مضيف ١٢ ثانية والخادم «متصل»: مقعدنا عند المضيف قد يكون
         ميتاً نصف-مفتوح وردوده تذهب لمقعد قديم — إعادة اتصال بمقعد جديد
         وhello تحدّث توجيهه. مرة كل ٣٠ ثانية كحد أقصى، ولا ضرر إن كان
         المضيف خاملاً فعلاً (hello يطلب الحالة من جديد). */
      if (srv && srv.up() && Date.now() - lastHostMsg > 12000 && Date.now() - srvKickAt > 30000) {
        srvKickAt = Date.now(); srv.kick();
      }
      if (noteShown) return;
      if (Date.now() - lastHostMsg > 25000) {
        noteShown = true;
        phoneBanner("🟡 انقطع المضيف من أكثر من ٢٥ ثانية — تأكد أن اللعبة مفتوحة على الشاشة، ومقعدك محفوظ وترجع تلقائياً أول ما يرجع.", bannerOwner);
        try { h.onStatus && h.onStatus("noroom", { relays: 0, encrypted: ep.encrypted, pin: ep.pinState() }); } catch (e) {}
      }
    }, 5000);
    function status() {
      if (closed) return;
      var mq = mq_.filter(function (x) { return x.up; }).length;
      var srvUp = !!(srv && srv.up());
      var up = !!(mq || (conn && conn.open) || srvUp || localOnly || useBC && !wantMQ && !wantPeer);
      if (up) wasUp = true;
      h.onStatus && h.onStatus(up ? "online" : navigator.onLine === false ? "offline" : wasUp ? "reconnecting" : "connecting",
        { relays: mq, server: srvUp, encrypted: ep.encrypted, pin: ep.pinState(), legacy: ep.encrypted && ep.pinState() !== "invite" && ep.pinState() !== "invite-verified", brokerWarn: brokerWarn, ignoredParams: ignoredParams.slice() });
    }
    function startTransports() {
      if (closed || tag == null) return;
      if (useBC) try { bc = new BroadcastChannel(BCC + tag); bc.onmessage = function (e) { var d = e.data; if (d && d.to === pid) got(d.mid, d); }; } catch (e) {}
      ensureVendor(function () {
      if (closed) return;
      mq_ = mqClients(function (it) {
        it.c.subscribe(TPC + tag + "/p/" + pid, { qos: 0 });
        ecProbe(); // مصافحة قناة المقعد قبل أي رسالة لعب محبوسة
        flushSendQueue(); // المحبوس أثناء القطع يخرج قبل hello العودة (تسلسله أقدم)
        if (!closed) h.onOpen && h.onOpen();
      }, function (topic, d) { if (d && !closed) got(d.mid, d); }, status);
      connectPeer();
      var q = outbox; outbox = [];
      q.forEach(function (f) { f(); });
      status();
      });
      status();
    }
    function connectPeer() {
      if (closed || !usePeer || tag == null) return;
      try { if (!peer || peer.destroyed) peer = new window.Peer(peerConfig()); } catch (e) { retry(); return; }
      var go = function () {
        try { conn = peer.connect(PFX + tag, { reliable: true }); } catch (e) { retry(); return; }
        conn.on("open", function () { status(); ecProbe(); flushSendQueue(); if (!closed) h.onOpen && h.onOpen(); });
        conn.on("data", function (d) { if (d && typeof d === "object") got(d.mid, d); });
        conn.on("close", function () { status(); if (!closed) retry(); });
        conn.on("error", function () { retry(); });
      };
      if (peer.open) go(); else if (!peer.__alaabOpenWait) { peer.__alaabOpenWait = true; peer.once("open", function () { peer.__alaabOpenWait = false; if (!closed) go(); }); }
      /* v208: مستمع error واحد لكل Peer — قبل كان كل retry يضيف مستمعًا جديدًا
         على نفس الـPeer فيتراكم بلا حد مع طول الجلسة/تقطّع الشبكة. */
      if (!peer.__alaabErrWired) { peer.__alaabErrWired = true; peer.on("error", function (err) { if (err && err.type !== "unavailable-id") retry(8000); }); }
    }
    function retry(ms) {
      clearTimeout(retryT);
      retryT = setTimeout(function () {
        if (closed) return;
        try { conn && conn.close(); } catch (e) {}
        if (peer && (peer.destroyed || peer.disconnected)) { try { peer.destroy(); } catch (e) {} peer = null; }
        connectPeer();
      }, ms || 4000);
    }
    ep.tagP.then(function (t) {
      if (closed) return;
      tag = t;
      if (tag == null) { try { h.onReject && h.onReject({ reason: "nocrypto", pid: null, count: ep.rejected() }); } catch (e) {} status(); return; }
      startTransports();
    });
    startServerJoin(); // بالتوازي مع الوسيط: أيهما وصل أولاً يحمل، والثاني جسر/رجوع
    status();

    function onVis() {
      if (closed || document.hidden) return;
      mq_.forEach(function (it) { if (!it.up) { try { it.c.reconnect(); } catch (e) {} } });
      if (usePeer && (!conn || !conn.open)) retry(100);
    }
    function onOnline() { if (closed) return; status(); if (usePeer) retry(100); }
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", status);

    function teardown() {
      if (tornDown) return; tornDown = true;
      outbox = []; sendQueue = [];
      if (srv) { srv.close(); srv = null; }
      try { bc && bc.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {}
      mq_.forEach(function (it) { try { it.c.end(true); } catch (e) {} });
      if (destroyWanted) ep.destroy();
    }
    /* إغلاق رشيق كالمضيف: عزل استقبال فوري + إكمال ختم بدأ قبل الإغلاق
       (مغادرة ثم destroy) قبل قطع النقل، بمهلة ٦٠٠ms. */
    function closeAll(destroy) {
      if (destroy) destroyWanted = true;
      if (closed) { if (tornDown && destroyWanted) ep.destroy(); return; }
      closed = true; ep.close(); clearTimeout(retryT); if (noroomT) clearTimeout(noroomT); if (ecIv) clearInterval(ecIv);
      sendQueue = []; if (silenceIv) clearInterval(silenceIv);
      try { document.removeEventListener("visibilitychange", onVis); } catch (e) {}
      try { window.removeEventListener("online", onOnline); window.removeEventListener("offline", status); } catch (e) {}
      if (noteShown) phoneBannerOff(bannerOwner);
      var pending = pendingSeals.slice();
      if (!pending.length) { teardown(); return; }
      var done = false, fin = function () { if (!done) { done = true; teardown(); } };
      setTimeout(fin, 600);
      Promise.all(pending).then(fin, fin);
    }
    return {
      encrypted: ep.encrypted,
      rejected: ep.rejected,
      pinState: ep.pinState,
      send: function (msg) {
        if (closed) return;
        var emit = function () {
          var pr = ep.seal(rid(), pid, msg, "h", function (env) { emitEnv(env); });
          if (pr && pr.then) { pendingSeals.push(pr);
            pr.then(function () { pendingSeals = pendingSeals.filter(function (x) { return x !== pr; }); }); }
        };
        if (tag == null) outbox.push(emit); else emit();
      },
      clearSeat: function () { ep.clearSeat(pid); },
      lastHostMsg: function () { return lastHostMsg; },
      serverUp: function () { return !!(srv && srv.up()); },
      /* نُقلت لنا صلاحية مضيف خادم الغرف: إغلاق/إبطال دعوة من هذا
         الجهاز (طرد/نقل لاعب يحتاج خريطة مقاعد عند شاشة المضيف). */
      serverHost: function () { return !!(srv && srv.isHost()); },
      hostOp: function (type) {
        if (type !== "host:close" && type !== "host:rotate-secret") return false;
        return !!(srv && srv.hostOp(type, null));
      },
      setServer: setServer,
      kick: function () { if (closed) return; if (srv) srv.kick(); var c = conn; if (!usePeer) return; conn = null; try { c && c.close(); } catch (e) {} retry(100); }, // المضيف انطفى فجأة: القناة المباشرة/مقعد الخادم قد يبقيان «مفتوحين» وهما ميتان، نتصل من جديد
      close: function () { closeAll(false); },
      destroy: function () { closeAll(true); }
    };
  }

  /* مسح كل أسرار مقاعد هذه القناة من هذا المتصفح (local+session) — لزر
     «مسح بيانات اللعبة» ولتنظيف تراكم قديم. لا يمس هوية الجهاز المشتركة. */
  function clearStoredSeats() {
    ["local", "session"].forEach(function (mode) {
      try {
        var st = mode === "session" ? sessionStorage : localStorage;
        var dead = [];
        for (var i = 0; i < st.length; i++) {
          var k = st.key(i);
          if (k && k.indexOf("wsh_seat_" + TOPIC) === 0) dead.push(k);
        }
        dead.forEach(function (k) { st.removeItem(k); });
      } catch (e) {}
    });
  }
  /* غرف chan: تجهيز اعتماد خادمها قبل التدوير (حتى يسافر داخل state
     المشفّرة على القناة القديمة)، وجزء r/j لدعوتها الخاصة، وحفظ
     اعتماد وصل داخل state لقناة قادمة (طرد) قبل إعادة الانضمام لها. */
  function chanSrvId(code, chan) {
    return /^[A-Za-z0-9_-]{8,64}$/.test(String(chan || "")) ? "c|" + TOPIC + code + "|" + chan : null;
  }
  function prepareChanServer(code, chan) {
    var id = chanSrvId(code, chan);
    return id ? ensureServerRoom(id, BCP.replace(/-$/, "")) : Promise.resolve(null);
  }
  function chanServerCreds(code, chan) {
    var id = chanSrvId(code, chan); if (!id || localOnly || serverOff) return null;
    var s = srvRegistry[id];
    if (s && s.roomId && s.joinSecret && s.exp > Date.now()) return { r: s.roomId, j: s.joinSecret };
    var st = srvStashed(id);
    return st ? { r: st.roomId, j: st.joinSecret } : null;
  }
  function chanServerPart(code, chan) {
    var c = chanServerCreds(code, chan);
    return c ? "&r=" + c.r + "&j=" + c.j : "";
  }
  function stashChanServer(code, chan, srv) {
    var id = chanSrvId(code, chan);
    if (id && srv) srvStash(id, { roomId: srv.roomId || srv.r, joinSecret: srv.joinSecret || srv.j });
  }
  return {
    host: host, join: join, clearStoredSeats: clearStoredSeats, forgetServerRoom: srvForget,
    prepareChanServer: prepareChanServer, chanServerCreds: chanServerCreds,
    chanServerPart: chanServerPart, stashChanServer: stashChanServer,
    newKey: newKey, keyFromHash: keyFromHash, fpFromHash: fpFromHash,
    invite: invite, inviteAsync: inviteAsync, validKey: validKey, storedKey: storedKey,
    destroyStoredKey: destroyStoredKey, keyTtlMs: KEY_TTL_MS, encLabel: encLabel,
    presenterSecret: presenterSecret, hsFromHash: hsFromHash, withHs: withHs, secretEq: secretEq, validJoinBase: validJoinBase,
    parseInvite: parseInvite, normDigits: normDigits,
    rid: rid, newPid: newPid, identityReady: identityReady,
    brokerWarn: brokerWarn, ignoredParams: ignoredParams.slice(),
    serverBase: SERVER_BASE, serverOff: serverOff,
    cryptoOk: !!subtle, localOnly: localOnly
  };
  }
  window.WshNet = make("wshalsah-v1-", "majlis-wsh/v1/", "wsh-");
  window.WshNet.ns = function (n) { n = String(n).replace(/[^a-z0-9]/g, "") || "x"; return make("majlis-" + n + "-v1-", "majlis-" + n + "/v1/", n + "-"); };
})();
