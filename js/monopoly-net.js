/* «عقارات الرياض» — طبقة الغرفة: غلاف رقيق فوق بنية الغرف القائمة (WshNet).
 * المضيف (الشاشة المشتركة) هو المرجع الوحيد لحالة المحرك؛ الجوالات ترسل
 * إجراءات وتستقبل الحالة العامة (pub) فقط — لا بذرة ولا ترتيب بطاقات.
 * النقل: MQTT عبر وسيط عام + WebRTC مباشر + BroadcastChannel للنوافذ المحلية،
 * وكلها مشفّرة وموقّعة طرف-لطرف متى وُجد مفتاح غرفة (في fragment رابط
 * الدعوة/QR فقط، لا يصل الوسيط). الدخول بالرمز وحده لا يدخل غرفة مشفّرة:
 * لازم مسح QR أو فتح رابط الدعوة كاملاً أو لصقه. صدقاً: جهاز المضيف يحتفظ
 * بالحالة الكاملة (هو المرجع)؛ التشفير يحمي من الوسيط والغرباء لا من المضيف،
 * وإذا أغلق المضيف صفحته توقفت المباراة حتى يرجع (تُستأنف من حفظه المحلي).
 * وضع local=1 (نوافذ نفس المتصفح) بلا مفتاح وبلا شبكة — للتجربة فقط. */
(function () {
  "use strict";
  var Net = window.WshNet ? window.WshNet.ns("mono") : null;

  function newCode() {
    var c = "";
    for (var i = 0; i < 5; i++) c += Math.floor(Math.random() * 10);
    return c;
  }
  function qrSvg(text) {
    try {
      var q = window.qrcode(0, "M");
      q.addData(text); q.make();
      return q.createSvgTag({ cellSize: 6, margin: 24, scalable: true });
    } catch (e) { return ""; }
  }
  /* رابط دعوة الجوال: نفس الصفحة + room في query والمفتاح/البصمة في fragment */
  function inviteUrl(code, key, fp) {
    var base = location.href.split("#")[0].split("?")[0];
    var params = new URLSearchParams(location.search);
    var keep = [];
    ["local", "nobc", "nopeer", "tv", "fast"] /* لا seed/test: بذرة المضيف لا تسافر في QR */.forEach(function (k) {
      if (params.get(k)) keep.push(k + "=" + encodeURIComponent(params.get(k)));
    });
    keep.push("room=" + encodeURIComponent(code));
    var url = base + "?" + keep.join("&");
    return Net ? Net.invite(url, key, fp) : url;
  }
  function inviteUrlAsync(code, key) {
    var url = inviteUrl(code, key, null);
    if (!Net || !key) return Promise.resolve(url);
    return Net.inviteAsync(url.split("#")[0], key);
  }
  /* آخر دعوة فُكّت هنا (لصق رابط): الواجهة تنادي join بالرمز/المفتاح فقط ولا
     تمرّر بصمة المضيف، فبدون هذا الحفظ يعمل الجوال اللاصق بـTOFU ويقبل أول
     حامل للمفتاح كمضيف (ولو سبق الحقيقي، يُرفض الحقيقي بعده كمنتحل).
     نحفظ {code,key,fp} من parseInvite ونستعملها في join التالي لنفس الرمز؛
     بصمة/مفتاح الـfragment (مسح QR) لهما الأسبقية دائماً. */
  var lastInvite = null, lastJoin = null;
  function sessGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} }

  /* معرّف جوال ثابت لكل غرفة على هذا الجهاز: تحديث الصفحة يرجع لنفس المقعد */
  function phonePid(code) {
    var k = "mono_pid_" + code;
    try {
      var v = localStorage.getItem(k);
      if (v) return v;
      v = Net.newPid("m");
      localStorage.setItem(k, v);
      return v;
    } catch (e) { return Net.newPid("m"); }
  }

  window.MONO_NET = {
    available: !!Net,
    localOnly: Net ? Net.localOnly : true,
    cryptoOk: Net ? Net.cryptoOk : false,
    newCode: newCode,
    qrSvg: qrSvg,
    inviteUrl: inviteUrl,
    inviteUrlAsync: inviteUrlAsync,
    phonePid: phonePid,
    keyFromHash: function () { return Net ? Net.keyFromHash() : null; },
    fpFromHash: function () { return Net ? Net.fpFromHash() : null; },
    parseInvite: function (t) {
      var p = Net ? Net.parseInvite(t) : null;
      if (p) lastInvite = { code: String(p.code), key: p.key, fp: p.fp || null, at: Date.now() };
      return p;
    },
    normDigits: function (t) { return Net ? Net.normDigits(t) : String(t || ""); },
    storedKey: function (force) { return Net ? Net.storedKey("mono_roomkey_v1", force) : null; },
    destroyStoredKey: function () { if (Net) Net.destroyStoredKey("mono_roomkey_v1"); },
    encLabel: function (key, fp) { return Net ? Net.encLabel(key, fp) : ""; },
    validKey: function (k) { return Net ? Net.validKey(k) : false; },
    identityReady: Net ? Net.identityReady : Promise.resolve(null),
    host: function (code, key, h) {
      return Net.host(code, { key: key, onMsg: h.onMsg, onStatus: h.onStatus, onConflict: h.onConflict, onReject: h.onReject });
    },
    join: function (code, pid, key, h) {
      h = h || {};
      var hashKey = Net.keyFromHash(), hashFp = Net.fpFromHash();
      var stash = lastInvite && lastInvite.code === String(code) &&
        Date.now() - lastInvite.at < 6 * 60 * 60 * 1000 ? lastInvite : null;
      var baseKey = hashKey || (stash && stash.key) || null;
      /* مفتاح جلسة مدوَّر (mono_roomkey_<code> عند الواجهة) يتجاوز مفتاح
         الدعوة الحالية: شرعي فقط إن كان تدويراً داخل هذه الغرفة (كنا فيها
         بالمفتاح الأساسي، أو سجّلنا ربطه بالجلسة قبل تحديث الصفحة)؛ غير
         ذلك هو بقايا غرفة سابقة تكرّر رمزها، ومفتاح QR/الدعوة الحالي يفوز
         وإلا مسح اللاعب QR الصحيح ولم يدخل أبداً. */
      if (key && baseKey && key !== baseKey && Net.validKey(key)) {
        var rotated = lastJoin && lastJoin.code === String(code) && lastJoin.key === baseKey;
        var bound = sessGet("mono_rekey_bind_" + code) === baseKey;
        if (rotated || bound) sessSet("mono_rekey_bind_" + code, baseKey);
        else {
          key = baseKey;
          sessSet("mono_roomkey_" + code, null);
          sessSet("mono_rekey_bind_" + code, null);
        }
      }
      var fp = h.hostFp || hashFp || (stash && stash.fp) || null;
      if (fp && !/^[A-Za-z0-9_-]{22}$/.test(fp)) fp = null;
      lastJoin = { code: String(code), key: key };
      return Net.join(code, pid, { key: key, hostFp: fp, onMsg: h.onMsg, onStatus: h.onStatus, onOpen: h.onOpen, onReject: h.onReject });
    }
  };
})();
