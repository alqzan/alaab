/* «كود نيمز» (النسخة الحالية) — جوال القائد. قبل كان باركود التلفزيون فيه المفتاح كامل بالرابط، فأي لاعب يصوّره يشوف الخريطة.
 * الحين الباركود ما فيه إلا رمز ربط: الجوال يطلب، والتلفزيون يعرض رقمه، وما ينرسل المفتاح إلا بعد الموافقة ومشفّر لذاك الجوال بس.
 * حدود: رابط الربط ينتهي بعد ١٠ دقائق، وطلب الجوال ينتهي بعد دقيقتين بلا موافقة،
 * وسقف ١٢ طلباً مميزاً لكل رابط و٦ طلبات معلقة — تصوير QR لا يفتح باباً دائماً. */
(function () {
  "use strict";
  var N = window.MAFIA_NET, NS = "cnk", cur = null;
  function code() { return N.rid(8); }
  /* التلفزيون: open(id, secret, cb) — id الجولة، secret نص الخريطة، cb يعيد الرسم */
  function open(id, secret, cb) {
    if (!N || !N.ok || !window.WshNet) return null;
    if (cur && cur.id === id && !cur.expired()) { if (cb) cur.cb = cb; return cur; }
    close(); // رابط منتهٍ لنفس الجولة يُجدَّد برمز جديد بدل QR ميت يُرفض دائماً
    var L = cur = { id: id, secret: secret, cb: cb, code: code(), k: "", ask: [], ok: {}, n: 0, born: Date.now(), tries: 0 };
    L.expired = function () { return Date.now() - L.born > 10 * 60 * 1000; };
    N.newKeys().then(function (keys) { return N.finger(keys.pub).then(function (f) {
      if (cur !== L) return; L.k = f;
      L.net = window.WshNet.ns(NS).host(L.code, { chan: f, server: true, onMsg: function (pid, m) {
        if (!m || m.t !== "want" || typeof m.pub !== "string" || !/^[A-Za-z0-9+/]{87}=$/.test(m.pub) || !/^\d\d$/.test(m.no)) return; // مفتاح عام P-256 خام فقط: فاسد لا يحجز مقعد موافقة
        var now = Date.now();
        L.ask = L.ask.filter(function (a) { return now - a.at < 2 * 60 * 1000; }); // طلبات منتهية تُنسى
        if (L.expired()) { L.net.send(pid, { t: "no" }); return; }
        L.net.send(pid, { t: "key", pub: keys.pub });
        if (L.ok[pid]) { give(pid); return; }
        if (L.ask.some(function (a) { return a.pid === pid; })) return;
        if (L.ask.length >= 6 || L.tries >= 12) { L.net.send(pid, { t: "no" }); return; }
        L.tries++;
        L.ask.push({ pid: pid, pub: m.pub, no: m.no, at: now }); L.cb();
      } });
      function give(pid) { N.shared(keys, L.ok[pid]).then(function (x) { return N.seal(x, { s: L.secret }, "map"); })
        .then(function (e) { if (cur === L && L.net) L.net.send(pid, { t: "map", e: e }); })
        .catch(function () { delete L.ok[pid]; if (L.n > 0) L.n--; if (cur === L) L.cb(); }); } // فشل ختم لا يبتلع مقعد القائد بصمت
      L.allow = function (pid) { var a = L.ask.filter(function (x) { return x.pid === pid; })[0]; if (!a || L.n >= 2 || L.expired() || Date.now() - a.at > 2 * 60 * 1000) return; L.n++; L.ok[pid] = a.pub; L.ask = L.ask.filter(function (x) { return x !== a; }); give(pid); L.cb(); };
      L.deny = function (pid) { L.ask = L.ask.filter(function (x) { return x.pid !== pid; }); if (L.net) L.net.send(pid, { t: "no" }); L.cb(); }; L.cb();
      /* اعتماد خادم الغرفة يجهز بعد أول رسم QR: إعادة رسم ليحمله r/j */
      if (window.WshNet) WshNet.ns(NS).prepareChanServer(L.code, f).then(function (c) { if (c && cur === L) L.cb(); });
    }); }); return L;
  }
  function close() { if (cur && cur.net) cur.net.close(); cur = null; }
  function keep() { var p = new URLSearchParams(location.search); return p.get("local") ? "&local=1" : ""; } // لا نمرر mq/ps لجوالات القادة
  function url(L) { return location.href.split(/[?#]/)[0] + "?join=cap&cn=solo" + keep() + "#cap=" + L.code + "." + L.k +
    (window.WshNet ? WshNet.ns(NS).chanServerPart(L.code, L.k) : ""); } // r/j اعتماد الخادم في الـfragment متى جهز
  /* الجوال: want(hash, on) — on("wait", رقم) ثم on("map", نص) أو on("no") */
  function want(hash, on) {
    var m = /^#cap=([a-z0-9]{8})\.([A-Za-z0-9]{12})(?:&r=[A-Za-z0-9_-]{8,64}&j=[A-Za-z0-9_-]{16,64})?$/.exec(hash); if (!m || !N || !N.ok) { on("bad"); return; }
    var pid = N.rid(12), no = String(10 + parseInt(N.rid(4), 36) % 90), host = null, done = false, net = null, iv = null;
    function finish(state, arg) { // إنهاء واحد يغلق النقل والمؤقّت دائماً (رفض كان يترك اشتراكاً حياً)
      if (done) return; done = true;
      if (iv) clearInterval(iv);
      if (net) { try { net.close(); } catch (e) {} net = null; }
      on(state, arg);
    }
    N.newKeys().then(function (keys) { if (done) return; on("wait", no);
      net = window.WshNet.ns(NS).join(m[1], pid, { chan: m[2], onOpen: ask, onMsg: function (x) {
        if (!x || done) return; if (x.t === "no") { finish("no"); return; }
        if (x.t === "key" && !host) N.finger(x.pub).then(function (f) { if (!done && f === m[2]) host = x.pub; });
        else if (x.t === "map" && host) N.shared(keys, host).then(function (k) { return N.open(k, x.e, "map"); }).then(function (o) { finish("map", o.s); }).catch(function () {});
      } });
      var born = Date.now();
      function ask() { if (!done && net) net.send({ t: "want", pub: keys.pub, no: no }); }
      iv = setInterval(function () {
        if (done) { clearInterval(iv); return; }
        if (Date.now() - born > 3 * 60 * 1000) { finish("no"); return; } // طلب منتهٍ: امسح QR جديداً
        ask();
      }, 3000); ask();
    });
  }
  window.CN_LINK = { open: open, close: close, url: url, want: want };
})();
