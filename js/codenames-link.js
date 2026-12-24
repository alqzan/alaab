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
    if (!N || !N.ok || !window.WshNet) return null; if (cur && cur.id === id) { if (cb) cur.cb = cb; return cur; } close();
    var L = cur = { id: id, secret: secret, cb: cb, code: code(), k: "", ask: [], ok: {}, n: 0, born: Date.now(), tries: 0 };
    L.expired = function () { return Date.now() - L.born > 10 * 60 * 1000; };
    N.newKeys().then(function (keys) { return N.finger(keys.pub).then(function (f) {
      if (cur !== L) return; L.k = f;
      L.net = window.WshNet.ns(NS).host(L.code, { onMsg: function (pid, m) {
        if (!m || m.t !== "want" || typeof m.pub !== "string" || m.pub.length > 200 || !/^\d\d$/.test(m.no)) return;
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
      function give(pid) { N.shared(keys, L.ok[pid]).then(function (x) { return N.seal(x, { s: L.secret }, "map"); }).then(function (e) { if (L.net) L.net.send(pid, { t: "map", e: e }); }); }
      L.allow = function (pid) { var a = L.ask.filter(function (x) { return x.pid === pid; })[0]; if (!a || L.n >= 2 || L.expired() || Date.now() - a.at > 2 * 60 * 1000) return; L.n++; L.ok[pid] = a.pub; L.ask = L.ask.filter(function (x) { return x !== a; }); give(pid); L.cb(); };
      L.deny = function (pid) { L.ask = L.ask.filter(function (x) { return x.pid !== pid; }); L.net.send(pid, { t: "no" }); L.cb(); }; L.cb();
    }); }); return L;
  }
  function close() { if (cur && cur.net) cur.net.close(); cur = null; }
  function keep() { var p = new URLSearchParams(location.search); return p.get("local") ? "&local=1" : ""; } // لا نمرر mq/ps لجوالات القادة
  function url(L) { return location.href.split(/[?#]/)[0] + "?join=cap&cn=solo" + keep() + "#cap=" + L.code + "." + L.k; }
  /* الجوال: want(hash, on) — on("wait", رقم) ثم on("map", نص) أو on("no") */
  function want(hash, on) {
    var m = /^#cap=([a-z0-9]{8})\.([A-Za-z0-9]{12})$/.exec(hash); if (!m || !N || !N.ok) { on("bad"); return; }
    var pid = N.rid(12), no = String(10 + parseInt(N.rid(4), 36) % 90), host = null, done = false;
    N.newKeys().then(function (keys) { on("wait", no);
      var net = window.WshNet.ns(NS).join(m[1], pid, { onOpen: ask, onMsg: function (x) {
        if (!x || done) return; if (x.t === "no") { done = true; on("no"); return; }
        if (x.t === "key" && !host) N.finger(x.pub).then(function (f) { if (f === m[2]) host = x.pub; });
        else if (x.t === "map" && host) N.shared(keys, host).then(function (k) { return N.open(k, x.e, "map"); }).then(function (o) { if (done) return; done = true; on("map", o.s); net.close(); }).catch(function () {});
      } });
      var born = Date.now();
      function ask() { if (!done && net) net.send({ t: "want", pub: keys.pub, no: no }); }
      var iv = setInterval(function () {
        if (done) { clearInterval(iv); return; }
        if (Date.now() - born > 3 * 60 * 1000) { done = true; clearInterval(iv); try { net.close(); } catch (e) {} on("no"); return; } // طلب منتهٍ: امسح QR جديداً
        ask();
      }, 3000); ask();
    });
  }
  window.CN_LINK = { open: open, close: close, url: url, want: want };
})();
