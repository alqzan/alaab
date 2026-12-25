/* «مونوبولي الرياض» — طبقة الغرفة: غلاف رقيق فوق بنية الغرف القائمة (WshNet).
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
      return q.createSvgTag({ cellSize: 6, margin: 4, scalable: true });
    } catch (e) { return ""; }
  }
  /* رابط دعوة الجوال: نفس الصفحة + room في query والمفتاح/البصمة في fragment */
  function inviteUrl(code, key, fp) {
    var base = location.href.split("#")[0].split("?")[0];
    var params = new URLSearchParams(location.search);
    var keep = [];
    ["local", "nobc", "nopeer", "tv", "fast", "test", "seed"].forEach(function (k) {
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
    parseInvite: function (t) { return Net ? Net.parseInvite(t) : null; },
    normDigits: function (t) { return Net ? Net.normDigits(t) : String(t || ""); },
    storedKey: function (force) { return Net ? Net.storedKey("mono_roomkey_v1", force) : null; },
    destroyStoredKey: function () { if (Net) Net.destroyStoredKey("mono_roomkey_v1"); },
    encLabel: function (key, fp) { return Net ? Net.encLabel(key, fp) : ""; },
    identityReady: Net ? Net.identityReady : Promise.resolve(null),
    host: function (code, key, h) {
      return Net.host(code, { key: key, onMsg: h.onMsg, onStatus: h.onStatus, onConflict: h.onConflict, onReject: h.onReject });
    },
    join: function (code, pid, key, h) {
      return Net.join(code, pid, { key: key, onMsg: h.onMsg, onStatus: h.onStatus, onOpen: h.onOpen, onReject: h.onReject });
    }
  };
})();
