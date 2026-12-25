/* «ألعاب» — طبقة الاتصال بين شاشة المضيف والجوالات (كل الألعاب الشبكية).
 *
 * ثلاث طرق تعمل معاً، وأي رسالة تصل من أكثر من طريق تُحسب مرة واحدة:
 * 1) خادم وسيط عام (MQTT عبر WebSocket الآمن) على خادمين مستقلين احتياطاً لبعض.
 *    يعمل من أي شبكة (واي فاي أو بيانات الجوال) لأن كل جهاز يتصل بالخادم ولا يحتاج اتصالاً مباشراً.
 *    صدقاً: النشر QoS 0 (بلا تأكيد وصول) — رسالة أثناء انقطاع الوسيط تضيع، والتعافي
 *    يعتمد على إعادة اتصال العميل ونبضات إعادة الإرسال في كل لعبة (hello/state)، لا على الوسيط.
 * 2) اتصال مباشر WebRTC عبر PeerJS، إن نجح.
 * 3) BroadcastChannel لنوافذ المتصفح نفسه (التجربة على جهاز واحد). صدقاً: هذه القناة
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
 * ملحوظة صدق: رسالة فحص تعارض المضيف (probe: iid+since فقط، بلا بيانات لعبة،
 * وعلى قناة مشتقة عند وجود مفتاح) ومعرّف الجوال (pid) وتوقيت/حجم الرسائل تبقى
 * ظاهرة للوسيط؛ محتوى اللعبة نفسه مشفّر وموقّع.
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
        "\nالوسيط يقدر يشوف توقيت الرسائل ومعرّفات الأجهزة (المحتوى مشفّر). أكمل؟"); } catch (e) {}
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
  var useMQ = !localOnly && typeof window.mqtt === "object" && BROKERS.length > 0;
  var usePeer = !localOnly && typeof window.Peer === "function" && params.get("nopeer") !== "1";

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
      setTimeout(function () { fin(null); }, 1500); // لا نعلّق QR/الدخول على تخزين بطيء
      try {
        if (!window.indexedDB) return fin(null);
        var req = window.indexedDB.open("alaab-identity-v1", 1);
        req.onupgradeneeded = function () { try { req.result.createObjectStore("keys"); } catch (e) {} };
        req.onerror = function () { fin(null); };
        req.onsuccess = function () {
          var db = req.result;
          try {
            var get = db.transaction("keys", "readonly").objectStore("keys").get("ecdsa");
            get.onerror = function () { fin(null); };
            get.onsuccess = function () {
              var kp = get.result;
              if (kp && kp.privateKey && kp.publicKey) return fin(kp);
              subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]).then(function (nk) {
                try {
                  var put = db.transaction("keys", "readwrite").objectStore("keys").put(nk, "ecdsa");
                  put.onsuccess = function () { fin(nk); };
                  put.onerror = function () { fin(nk); }; // عابرة هالمرة، تنحفظ بالمحاولة الجاية
                } catch (e) { fin(nk); }
              }).catch(function () { fin(null); });
            };
          } catch (e) { fin(null); }
        };
      } catch (e) { fin(null); }
    });
  }
  function identity() {
    if (!subtle) return Promise.resolve(null);
    if (!identityP) {
      identityP = idbIdentity().then(function (kp) {
        return kp || subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
      }).then(function (kp) {
        return subtle.exportKey("raw", kp.publicKey).then(function (raw) {
          return subtle.digest("SHA-256", raw).then(function (h) {
            identityFp = b64u(new Uint8Array(h).slice(0, 16));
            return { priv: kp.privateKey, pub: b64u(raw), fp: identityFp };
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
  function encLabel(key, fp) {
    if (!validKey(key)) return "⚠️ غير مشفرة — الدخول بالرمز فقط، والوسيط يقدر يشوف الرسائل؛ امسحوا QR للغرفة المشفّرة";
    return fp ? "🔒 مشفّرة وموقّعة طرف-لطرف (الدخول بمسح QR الحالي — يتجدد دورياً وQR القديم ينتهي)"
      : "🔒 مشفّرة طرف-لطرف — دعوة قديمة بلا بصمة مضيف، امسحوا QR الجديد للتحقق الكامل";
  }
  /* رابط دعوة: المفتاح والبصمة في الـfragment فقط (لا query) — أي fragment قديم يُستبدل.
     fp إن لم تُمرَّر تُؤخذ من هوية هذا الجهاز متى جهزت (صفحة المضيف). */
  function invite(url, key, fp) {
    var base = String(url).split("#")[0];
    if (!validKey(key)) return base;
    var f = fp || identityFp;
    return base + "#k=" + key + (f ? "&f=" + f : "");
  }
  function inviteAsync(url, key) {
    return identityReady.then(function (fp) { return invite(url, key, fp); });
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
    return { code: code, key: key, fp: fpFromHash(frag), hs: hsFromHash(frag) };
  }
  /* شريط تشخيص موحّد للجوال: كود خاطئ/رابط قديم/رفض مقعد لا يترك اللاعب
     ينتظر للأبد بمؤشر أخضر — رسالة عربية صريحة قابلة للإغلاق. */
  function phoneBanner(text) {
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
      document.getElementById("wsh-phone-note-t").textContent = text;
    } catch (e) {}
  }
  function phoneBannerOff() { try { var d = document.getElementById("wsh-phone-note"); if (d) d.remove(); } catch (e) {} }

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
  function channelTag(code, keyStr) {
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
  function endpoint(code, h) {
    var keyStr = h && validKey(h.key) ? h.key : null;
    var hostFp = h && typeof h.hostFp === "string" ? h.hostFp : null; // بصمة مضيف الدعوة (جهة الجوال)
    var keyP = null, sendChain = Promise.resolve(), recvChain = Promise.resolve(), rejected = 0;
    var lastSeq = 0, bound = {}, seqState = {}, verifyKeys = {}, pinState = hostFp ? "invite" : (keyStr ? "tofu-pending" : "none");
    var freshMid = deduper(), lastRejectAt = {}, seatSecrets = {}, seatDeniedAt = {};
    var tagP = channelTag(code, keyStr), tag = null;
    tagP.then(function (t) { tag = t; });
    /* سرّ مقعد الجوال: يصدره المضيف داخل التشفير عند أول ربط، يحفظه الجوال
       في localStorage مربوطاً بمعرّف القناة المشتق وpid، ويقدّمه داخل المغلف
       الموقّع. هوية جديدة (تحديث بلا IndexedDB/مسح تخزين) + سرّ صحيح =
       إعادة ربط وسرّ جديد مدوَّر. بلا سرّ = انتحال مرفوض مع إبلاغ الجوال. */
    function seatStoreKey(pid) { return "wsh_seat_" + TOPIC + tag + "_" + pid; }
    function storedSeat(pid) { try { return localStorage.getItem(seatStoreKey(pid)) || null; } catch (e) { return null; } }
    function reject(reason, pid) {
      rejected++;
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
    /* يبني مغلفاً جاهزاً للنشر ثم ينادي emit(env). بلا مفتاح: المغلف القديم حرفياً.
       بمفتاح: لا msg ولا مفتاح ولا مفتاح عام على السلك. فشل التشفير/التوقيع = إسقاط، أبداً لا نص صريح. */
    function seal(mid, pid, msg, dir, emit) {
      if (!keyStr) { var env0 = { mid: mid, msg: msg }; if (dir === "h") env0.pid = pid; emit(env0); return; }
      if (!subtle) { reject("nocrypto", pid); return; }
      sendChain = sendChain.then(function () {
        return Promise.all([identity(), tagReady(), cryptoKey()]).then(function (r) {
          var id = r[0];
          if (!id) { reject("nocrypto", pid); return null; }
          lastSeq = Math.max(Date.now(), lastSeq + 1);
          var innerObj = { pid: pid, msg: msg, seq: lastSeq, ts: Date.now(), pub: id.pub };
          if (dir === "h") { var st0 = storedSeat(pid); if (st0) innerObj.seat = st0; }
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
      }).catch(function () { reject("seal-failed", pid); });
    }
    function verifyKey(pub) {
      if (!verifyKeys[pub]) {
        verifyKeys[pub] = subtle.importKey("raw", unb64u(pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      }
      return verifyKeys[pub];
    }
    /* يفك مغلفاً وارداً وينادي cb(pid,msg) عند النجاح فقط.
       غرفة مشفّرة + رسالة صريحة/مفتاح خاطئ/غير موقعة/منتحلة/معادة = رفض (onReject).
       غرفة قديمة + رسالة مشفّرة = رفض أيضاً (لا مفتاح عندنا) دون كسر شيء. */
    function open(env, pid, dir, cb) {
      if (!env || typeof env !== "object") return;
      var hasE = !!(env.e && typeof env.e === "object" && (env.e.v === 1 || env.e.v === 2) && typeof env.e.iv === "string" && typeof env.e.c === "string");
      if (!keyStr) {
        if (hasE) { reject("nokey", pid); return; }
        if (env.msg != null && freshMid(env.mid)) cb(pid, env.msg);
        return;
      }
      if (!hasE) { reject("plain", pid); return; }
      if (!subtle) { reject("nocrypto", pid); return; }
      recvChain = recvChain.then(function () {
        return tagReady().then(function () { return cryptoKey(); }).then(function (k) {
          return subtle.decrypt({ name: "AES-GCM", iv: unb64u(env.e.iv), additionalData: aad(dir) }, k, unb64u(env.e.c));
        }).then(function (buf) {
          var outer = JSON.parse(tDec.decode(buf));
          if (!outer || typeof outer.d !== "string" || typeof outer.s !== "string") { reject("unsigned", pid); return null; }
          var o = JSON.parse(outer.d);
          if (!o || String(o.pid) !== String(pid) || o.msg == null) { reject("badkey", pid); return null; }
          if (!freshMid(env.mid)) return null; // نسخة الطريق الثاني: صامتة، ليست هجوماً
          if (typeof o.ts !== "number" || Math.abs(Date.now() - o.ts) > TS_WINDOW_MS) { reject("stale", pid); return null; }
          if (typeof o.pub !== "string" || !/^[A-Za-z0-9_-]{87}$/.test(o.pub) || unb64u(o.pub)[0] !== 4) { reject("unsigned", pid); return null; }
          return verifyKey(o.pub).then(function (vk) {
            return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vk, unb64u(outer.s), tEnc.encode(outer.d));
          }).then(function (sigOk) {
            if (!sigOk) { reject("badsig", pid); return null; }
            /* ربط الهوية: للمضيف كل pid يُربط بأول مفتاح عام يظهر به (TOFU)؛
               للجوال المضيف يُربط ببصمة الدعوة إن وُجدت وإلا TOFU مع تحذير.
               استثناء وحيد: جوال بهوية جديدة وسرّ مقعد صحيح (استعادة بعد
               تحديث) يُعاد ربطه ويُدوَّر سره — بعد فحص seq ضد إعادة تشغيل
               مغلف ملتقط يحمل السرّ القديم. */
            var bindKey = dir === "p" ? "__host__" : String(pid);
            var seqFresh = function () {
              var st = seqState[bindKey];
              return typeof o.seq === "number" && (!st || (o.seq > st.hi - SEQ_WINDOW && !st.seen[o.seq]));
            };
            if (bound[bindKey] && bound[bindKey] !== o.pub) {
              var canRebind = dir === "h" && seatSecrets[pid] && typeof o.seat === "string" &&
                secretEq(o.seat, seatSecrets[pid]) && seqFresh();
              if (!canRebind) {
                reject(dir === "p" ? "host-impersonation" : "impersonation", pid);
                if (dir === "h" && h && h.onSeatDenied && Date.now() - (seatDeniedAt[pid] || 0) > 5000) {
                  seatDeniedAt[pid] = Date.now();
                  try { h.onSeatDenied(pid); } catch (e) {}
                }
                return null;
              }
              bound[bindKey] = o.pub;
              seqState[bindKey] = { hi: 0, seen: {} }; // هوية جديدة: تسلسلها يبدأ من جديد
              delete seatSecrets[pid]; // يُصدَر سرّ مدوَّر في bind أدناه
            }
            var bind = function () {
              bound[bindKey] = o.pub;
              /* seq ضد إعادة التشغيل: نافذة منزلقة لكل مرسل */
              var st = seqState[bindKey] || (seqState[bindKey] = { hi: 0, seen: {} });
              if (!seqFresh()) { reject("replay", pid); return; }
              st.seen[o.seq] = 1;
              if (o.seq > st.hi) {
                st.hi = o.seq;
                if (Object.keys(st.seen).length > SEQ_WINDOW * 2) {
                  for (var q in st.seen) if (+q <= st.hi - SEQ_WINDOW) delete st.seen[q];
                }
              }
              /* إصدار/تدوير سرّ المقعد لمرسل مصادَق: أول ربط، أو استعادة،
                 أو جوال فقد السرّ المحفوظ وبقيت هويته (نفس المفتاح = هو). */
              if (dir === "h" && h && h.onSeat && (!seatSecrets[pid] || o.seat !== seatSecrets[pid])) {
                seatSecrets[pid] = rid();
                try { h.onSeat(pid, seatSecrets[pid]); } catch (e) {}
              }
              cb(pid, o.msg);
            };
            if (!bound[bindKey] && dir === "p" && hostFp) {
              return fingerprintOf(o.pub).then(function (fp) {
                if (fp !== hostFp) { reject("host-impersonation", pid); return; }
                pinState = "invite-verified";
                bind();
              });
            }
            if (!bound[bindKey] && dir === "p") pinState = "tofu";
            bind();
            return null;
          });
        });
      }).catch(function () { reject("badkey", pid); });
    }
    return {
      seal: seal, open: open, encrypted: !!keyStr, tagP: tagP,
      rejected: function () { return rejected; },
      pinState: function () { return pinState; },
      storeSeat: function (pid, s) { try { localStorage.setItem(seatStoreKey(pid), s); } catch (e) {} },
      destroy: function () { keyStr = null; keyP = null; bound = {}; seqState = {}; verifyKeys = {}; seatSecrets = {}; }
    };
  }

  /* حد محاولات الانضمام عند المضيف: معرّفات pid جديدة كثيرة بسرعة = مسح/إغراق.
     لا يمس لاعباً معروفاً (TOFU مربوط) ولا رسائل لاعب قائم إلا بسقف سخي ضد الإغراق. */
  function joinLimiter() {
    var firstSeen = {}, msgCount = {}, windowStart = Date.now();
    return function (pid) {
      var now = Date.now();
      if (now - windowStart > 60000) { windowStart = now; msgCount = {}; firstSeen = {}; }
      msgCount[pid] = (msgCount[pid] || 0) + 1;
      if (msgCount[pid] > 900) return false;
      if (!firstSeen[pid]) {
        if (Object.keys(firstSeen).length >= 40) return false;
        firstSeen[pid] = now;
      }
      return true;
    };
  }

  /* ---------------- host (TV) ---------------- */
  function host(code, h) {
    var closed = false, conns = {}, bc = null, peer = null, retryT = null;
    var iid = rid(), since = Date.now(), peerUp = false, wasUp = false;
    var tag = null, mq_ = [], outbox = [], allowJoin = joinLimiter(), allowDetect = joinLimiter(), freshDetect = deduper(), detectSeen = {};
    function sendToPhone(pid, msg) {
      var emit = function () {
        var c = conns[pid];
        ep.seal(rid(), pid, msg, "p", function (env) {
          if (closed) return;
          if (c && c.kind === "peer") { try { c.conn.send(env); } catch (e) {} }
          pub(mq_, TOPIC + tag + "/p/" + pid, env);
          if (bc) { var b = { to: pid, mid: env.mid }; if (env.e) b.e = env.e; else b.msg = env.msg; try { bc.postMessage(b); } catch (e) {} }
        });
      };
      if (tag == null) outbox.push(emit); else emit();
    }
    /* رسائل داخلية للطبقة (سرّ مقعد/رفض استعادة) لا تصل كود اللعبة */
    var ep = endpoint(code, Object.assign({}, h, {
      onSeat: function (pid, s) { sendToPhone(pid, { t: "__wsh_seat", s: s }); },
      onSeatDenied: function (pid) { sendToPhone(pid, { t: "__wsh_denied" }); }
    }));
    var decryptBucket = { n: 0, at: Date.now() }, lastConflictAt = 0, lastProbeReplyAt = 0;
    function deliver(pid, mid, env, kind, conn) {
      if (!pid || !env) return;
      pid = String(pid).slice(0, 40);
      /* سقف عام رخيص قبل فك التشفير ضد الإغراق، وحدّ الانضمام لكل pid بعد
         التحقق من التوقيع فقط — إغراق بمعرّف ضحية منتحل لا يقفل الضحية. */
      var now = Date.now();
      if (now - decryptBucket.at > 60000) decryptBucket = { n: 0, at: now };
      if (++decryptBucket.n > 1200) return;
      ep.open(env, pid, "h", function (p, msg) {
        if (!allowJoin(p)) { try { h.onReject && h.onReject({ reason: "ratelimit", pid: p, count: ep.rejected() }); } catch (e) {} return; }
        if (kind === "peer") conns[p] = { kind: "peer", conn: conn }; else if (!conns[p] || conns[p].kind !== "peer") conns[p] = { kind: kind };
        h.onMsg(p, msg);
        /* صوت انضمام موحّد: أول hello/join من لاعب (أو عودة بعد غياب) */
        if (msg && (msg.t === "join" || msg.t === "hello")) {
          var seenAt = (host._joinSeen = host._joinSeen || {})[p] || 0;
          host._joinSeen[p] = Date.now();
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
    /* probe موقّع بهوية المضيف: تعارض غرفة لا يُقبل من رسالة مجهولة، ولا
       أكثر من مرة كل ٣٠ ثانية — تدوير الغرفة ليس زر DoS بيد أي عابر. */
    function probeMsg() {
      return identity().then(function (id) {
        if (!id) return { iid: iid, since: since };
        var body = "probe|" + TOPIC + tag + "|" + iid + "|" + since;
        return subtle.sign({ name: "ECDSA", hash: "SHA-256" }, id.priv, tEnc.encode(body))
          .then(function (sig) { return { iid: iid, since: since, pub: id.pub, sig: b64u(sig) }; });
      }).catch(function () { return { iid: iid, since: since }; });
    }
    function verifyProbe(d) {
      if (!d || typeof d.pub !== "string" || typeof d.sig !== "string" || !/^[A-Za-z0-9_-]{87}$/.test(d.pub)) return Promise.resolve(false);
      if (typeof d.since !== "number" || d.since > Date.now() + 60000 || d.since < Date.now() - 6 * 3600e3) return Promise.resolve(false);
      var body = "probe|" + TOPIC + tag + "|" + d.iid + "|" + d.since;
      return subtle.importKey("raw", unb64u(d.pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"])
        .then(function (vk) { return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vk, unb64u(d.sig), tEnc.encode(body)); })
        .catch(function () { return false; });
    }
    function status() {
      var mq = mq_.filter(function (x) { return x.up; }).length;
      var up = !!(mq || peerUp);
      if (up) wasUp = true;
      h.onStatus && h.onStatus(up ? "online" : localOnly ? "local" : wasUp ? "reconnecting" : "connecting",
        { relays: mq, direct: peerUp, encrypted: ep.encrypted, pin: ep.pinState(), brokerWarn: brokerWarn, ignoredParams: ignoredParams.slice() });
    }
    function startTransports() {
      if (closed || tag == null) return;
      if (useBC) try {
        bc = new BroadcastChannel(BCP + tag);
        bc.onmessage = function (e) { var d = e.data; if (d && d.from) deliver(d.from, d.mid, d, "bc"); };
      } catch (e) {}
      mq_ = mqClients(function (it) {
        var topics = [TOPIC + tag + "/h", TOPIC + tag + "/probe"];
        /* قناة مشتقة: اشتراك كشف فقط على topic الرمز القديم — محاولة دخول بالرمز
           وحده تُعدّ وتُرفض بتحذير، ولا تُسلَّم للعبة أبداً. */
        if (ep.encrypted && tag !== String(code)) topics.push(TOPIC + code + "/h");
        it.c.subscribe(topics, { qos: 0 });
        // make sure no other TV is using this room right now (signed probe: iid+since+pub+sig, no game data)
        probeMsg().then(function (pm) { pub([it], TOPIC + tag + "/probe", pm); });
      }, function (topic, d) {
        if (topic === TOPIC + tag + "/probe") {
          if (!d || d.iid === iid) return;
          verifyProbe(d).then(function (ok) {
            if (!ok || closed) return; // probe غير موقّع/مزور: يُتجاهل، لا تدوير غرفة
            if (d.since < since) {
              if (Date.now() - lastConflictAt < 30000) return;
              lastConflictAt = Date.now();
              h.onConflict && h.onConflict();
            } else if (Date.now() - lastProbeReplyAt > 3000) {
              lastProbeReplyAt = Date.now();
              probeMsg().then(function (pm) { pub(mq_, TOPIC + tag + "/probe", pm); });
            }
          });
          return;
        }
        if (ep.encrypted && topic === TOPIC + code + "/h") {
          var dpid = d && d.pid ? String(d.pid).slice(0, 40) : null;
          if (dpid && freshDetect(d.mid) && !(detectSeen[dpid] && Date.now() - detectSeen[dpid] < 10000) && allowDetect(dpid)) { // عدّاد منفصل: إغراق topic الرمز لا يقفل اللاعبين الشرعيين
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
    }
    function startPeer() {
      if (!usePeer || closed || tag == null) return;
      try { peer = new window.Peer(PREFIX + tag, peerConfig()); } catch (e) { return; }
      peer.on("open", function () { peerUp = true; status(); });
      peer.on("connection", function (conn) {
        var pid = null;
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
      tag = t;
      if (tag == null) { try { h.onReject && h.onReject({ reason: "nocrypto", pid: null, count: ep.rejected() }); } catch (e) {} status(); return; }
      startTransports();
    });
    status();

    function closeAll() {
      closed = true; clearTimeout(retryT);
      try { bc && bc.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {}
      mq_.forEach(function (it) { try { it.c.end(true); } catch (e) {} });
    }
    return {
      encrypted: ep.encrypted,
      rejected: ep.rejected,
      pinState: ep.pinState,
      fingerprint: function () { return identityReady; },
      send: sendToPhone,
      online: function (pid) { return !!conns[pid]; },
      close: closeAll,
      destroy: function () { closeAll(); ep.destroy(); conns = {}; }
    };
  }

  /* ---------------- player (phone) ---------------- */
  function join(code, pid, h) {
    var closed = false, bc = null, peer = null, conn = null, retryT = null, lastHostMsg = 0, wasUp = false;
    /* بصمة مضيف الدعوة من الـfragment تلقائياً إن لم تمررها اللعبة صراحة */
    if (h && h.key && !h.hostFp) { var f = fpFromHash(); if (f) h = Object.assign({}, h, { hostFp: f }); }
    var noteShown = false;
    var gameReject = h && h.onReject;
    h = Object.assign({}, h, { onReject: function (r) {
      /* تشخيص مرئي بدل انتظار صامت: رابط قديم/مفتاح غلط/ساعة منحرفة */
      if (!h.quiet && !lastHostMsg) {
        var why = { badkey: "وصل رد ما قدرنا نفكّه — غالباً رابط دعوة قديم أو لغرفة ثانية؛ امسح QR الحالي من الشاشة",
          "host-impersonation": "ردّ جهاز ما يطابق بصمة مضيف الدعوة وتم تجاهله؛ تأكد أنك مسحت QR الشاشة الحالية",
          stale: "رسائل المضيف خارج نافذة الوقت — اضبط ساعة جوالك على التلقائي وحاول ثانية",
          plain: "وصل رد غير مشفّر وتم تجاهله؛ امسح QR من الشاشة",
          nokey: "الغرفة مشفّرة والدخول بالرمز وحده ما يكفي؛ امسح QR أو افتح رابط الدعوة كاملاً" }[r.reason];
        if (why) { noteShown = true; phoneBanner("⚠️ " + why + " (لسه نحاول بالخلفية)"); }
      }
      if (gameReject) gameReject(r);
    } });
    var ep = endpoint(code, h), tag = null, mq_ = [], outbox = [];
    function got(mid, env) {
      if (!env) return;
      ep.open(env, pid, "p", function (p, msg) {
        lastHostMsg = Date.now();
        if (noteShown) { noteShown = false; phoneBannerOff(); }
        if (msg && msg.t === "__wsh_seat") { if (typeof msg.s === "string") ep.storeSeat(pid, msg.s); return; }
        if (msg && msg.t === "__wsh_denied") {
          if (!h.quiet) { noteShown = true; phoneBanner("⚠️ المضيف رفض استعادة مقعدك بهذا الجهاز — غالباً تغيّر المتصفح أو انمسح التخزين. امسح QR من جديد أو اطلب من المضيف يدخّلك من جديد."); }
          if (gameReject) gameReject({ reason: "impersonation", pid: pid, count: ep.rejected() });
          return;
        }
        h.onMsg(msg);
      });
    }
    /* مهلة كود خاطئ/غرفة غائبة: ١٠ ثوانٍ بلا أي رد من مضيف = رسالة صريحة
       (المحاولة تستمر؛ أول رد يخفيها). h.quiet للفحوص القصيرة الداخلية. */
    if (!h.quiet) setTimeout(function () {
      if (closed || lastHostMsg) return;
      noteShown = true;
      phoneBanner("🔴 ما وصل أي رد من المضيف — تأكد أن رمز الغرفة صحيح وأن اللعبة مفتوحة على الشاشة الحين، وامسح QR الحالي (الرمز وحده ما يدخل غرفة مشفّرة). لسه نحاول بالخلفية.");
      try { h.onStatus && h.onStatus("noroom", { relays: 0, encrypted: ep.encrypted, pin: ep.pinState() }); } catch (e) {}
    }, 10000);
    function status() {
      var mq = mq_.filter(function (x) { return x.up; }).length;
      var up = !!(mq || (conn && conn.open) || localOnly || useBC && !useMQ && !usePeer);
      if (up) wasUp = true;
      h.onStatus && h.onStatus(up ? "online" : navigator.onLine === false ? "offline" : wasUp ? "reconnecting" : "connecting",
        { relays: mq, encrypted: ep.encrypted, pin: ep.pinState(), legacy: ep.encrypted && ep.pinState() !== "invite" && ep.pinState() !== "invite-verified", brokerWarn: brokerWarn, ignoredParams: ignoredParams.slice() });
    }
    function startTransports() {
      if (closed || tag == null) return;
      if (useBC) try { bc = new BroadcastChannel(BCP + tag); bc.onmessage = function (e) { var d = e.data; if (d && d.to === pid) got(d.mid, d); }; } catch (e) {}
      mq_ = mqClients(function (it) {
        it.c.subscribe(TOPIC + tag + "/p/" + pid, { qos: 0 });
        h.onOpen && h.onOpen();
      }, function (topic, d) { if (d) got(d.mid, d); }, status);
      connectPeer();
      var q = outbox; outbox = [];
      q.forEach(function (f) { f(); });
      status();
    }
    function connectPeer() {
      if (closed || !usePeer || tag == null) return;
      try { if (!peer || peer.destroyed) peer = new window.Peer(peerConfig()); } catch (e) { retry(); return; }
      var go = function () {
        try { conn = peer.connect(PREFIX + tag, { reliable: true }); } catch (e) { retry(); return; }
        conn.on("open", function () { status(); h.onOpen && h.onOpen(); });
        conn.on("data", function (d) { if (d && typeof d === "object") got(d.mid, d); });
        conn.on("close", function () { status(); if (!closed) retry(); });
        conn.on("error", function () { retry(); });
      };
      if (peer.open) go(); else peer.once("open", go);
      peer.on("error", function (err) { if (err && err.type !== "unavailable-id") retry(8000); });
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
      tag = t;
      if (tag == null) { try { h.onReject && h.onReject({ reason: "nocrypto", pid: null, count: ep.rejected() }); } catch (e) {} status(); return; }
      startTransports();
    });
    status();

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) return;
      mq_.forEach(function (it) { if (!it.up) { try { it.c.reconnect(); } catch (e) {} } });
      if (usePeer && (!conn || !conn.open)) retry(100);
    });
    window.addEventListener("online", function () { status(); if (usePeer) retry(100); });
    window.addEventListener("offline", status);

    function closeAll() {
      closed = true; clearTimeout(retryT); if (noteShown) phoneBannerOff();
      try { bc && bc.close(); } catch (e) {} try { peer && peer.destroy(); } catch (e) {}
      mq_.forEach(function (it) { try { it.c.end(true); } catch (e) {} });
    }
    return {
      encrypted: ep.encrypted,
      rejected: ep.rejected,
      pinState: ep.pinState,
      send: function (msg) {
        var emit = function () {
          ep.seal(rid(), pid, msg, "h", function (env) {
            if (closed) return;
            if (conn && conn.open) { try { conn.send(env); } catch (e) {} }
            pub(mq_, TOPIC + tag + "/h", env);
            if (bc) { var b = { from: pid, mid: env.mid }; if (env.e) b.e = env.e; else b.msg = env.msg; try { bc.postMessage(b); } catch (e) {} }
          });
        };
        if (tag == null) outbox.push(emit); else emit();
      },
      lastHostMsg: function () { return lastHostMsg; },
      kick: function () { var c = conn; if (closed || !usePeer) return; conn = null; try { c && c.close(); } catch (e) {} retry(100); }, // المضيف انطفى فجأة: القناة المباشرة تبقى «مفتوحة» وهي ميتة، نتصل من جديد
      close: closeAll,
      destroy: function () { closeAll(); ep.destroy(); }
    };
  }

  return {
    host: host, join: join, newKey: newKey, keyFromHash: keyFromHash, fpFromHash: fpFromHash,
    invite: invite, inviteAsync: inviteAsync, validKey: validKey, storedKey: storedKey,
    destroyStoredKey: destroyStoredKey, keyTtlMs: KEY_TTL_MS, encLabel: encLabel,
    presenterSecret: presenterSecret, hsFromHash: hsFromHash, withHs: withHs, secretEq: secretEq, validJoinBase: validJoinBase,
    parseInvite: parseInvite, normDigits: normDigits,
    rid: rid, newPid: newPid, identityReady: identityReady,
    brokerWarn: brokerWarn, ignoredParams: ignoredParams.slice(),
    cryptoOk: !!subtle, localOnly: localOnly
  };
  }
  window.WshNet = make("wshalsah-v1-", "majlis-wsh/v1/", "wsh-");
  window.WshNet.ns = function (n) { n = String(n).replace(/[^a-z0-9]/g, "") || "x"; return make("majlis-" + n + "-v1-", "majlis-" + n + "/v1/", n + "-"); };
})();
