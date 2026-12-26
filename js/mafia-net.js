/* «المافيا»/«الشفرة» — تشفير فوق WshNet: الرسائل تمر على وسيط عام، والدور لازم ما يقراه إلا صاحبه.
 * كل جوال له مفتاح خاص (ECDH P-256) يبقى عنده، والمضيف له مفتاحه: يطلع لكل جوال مفتاح AES-GCM يعرفه هو والمضيف بس.
 * قناة النقل مشتقة من سرّ دعوة مستقل (WshNet h.chan = inv، ١٠ خانات من
 * أبجدية ٢٣) لا من بصمة المضيف: البصمة مشتقة من مفتاح عام يمر صريحاً في
 * رسالة key، فمن يراها على الوسيط يقدر يشتقها — أما سرّ الدعوة فلا يمر
 * إلا داخل مغلف ECDH (hello/join) وفي QR/شاشة المضيف، ويدور عند طرد
 * لاعب وبعد ٦ ساعات. بصمة المضيف (k) تبقى للتحقق من هوية المضيف.
 * هذا المسار لا يُدمج في مفتاح غرفة WshNet المشترك عمداً: المفتاح المشترك
 * يخلي أي عضو غرفة يقدر يفك رسائل غيره لو اشترك في قناته، والدور/المفتاح
 * لازم ما يقراه إلا صاحبه والمضيف. الباركود فيه بصمة مفتاح المضيف (k) فما
 * يقدر أحد ينتحل الغرفة، والدخول اليدوي يطلب البصمة نفسها. وكل الرسائل
 * محشوّة لنفس الطول، فطولها ما يفضح دور. داخل كل مغلف seq+ts: إعادة إرسال
 * مغلف ملتقط تُرفض (seq) وتنتهي صلاحيتها (±١٠ دقائق؛ النسخة الاحتياطية
 * bak ‏٦ ساعات لأنها قد تُفتح بعد صمت المضيف). */
(function () {
  "use strict";
  var sub = window.crypto && window.crypto.subtle, EC = { name: "ECDH", namedCurve: "P-256" }, PAD = 3072;
  var enc = window.TextEncoder ? new TextEncoder() : null, dec = window.TextDecoder ? new TextDecoder() : null;
  function b64(buf) { var a = new Uint8Array(buf), s = ""; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function un64(s) { var t = atob(String(s)), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }
  function rid(n) { var a = new Uint8Array(n || 12); window.crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return (x % 36).toString(36); }).join(""); }
  function newKeys() { // {priv: JWK, pub: base64}
    return sub.generateKey(EC, true, ["deriveKey"]).then(function (k) { return Promise.all([sub.exportKey("jwk", k.privateKey), sub.exportKey("raw", k.publicKey)]); })
      .then(function (r) { return { priv: r[0], pub: b64(r[1]) }; });
  }
  function shared(keys, otherPub) {
    return Promise.all([sub.importKey("jwk", keys.priv, EC, false, ["deriveKey"]), sub.importKey("raw", un64(otherPub), EC, false, [])])
      .then(function (k) { return sub.deriveKey({ name: "ECDH", public: k[1] }, k[0], { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); });
  }
  var lastSeq = 0;
  function seal(key, obj, dir) {
    lastSeq = Math.max(Date.now(), lastSeq + 1);
    var j = enc.encode(JSON.stringify({ v: 2, o: obj, seq: lastSeq, ts: Date.now() })),
      n = Math.ceil((j.length + 1) / PAD) * PAD, buf = new Uint8Array(n), iv = window.crypto.getRandomValues(new Uint8Array(12));
    buf.fill(32); buf.set(j); // مسافات بالآخر: JSON يتجاهلها
    return sub.encrypt({ name: "AES-GCM", iv: iv, additionalData: enc.encode(dir) }, key, buf).then(function (c) { return { iv: b64(iv), c: b64(c) }; });
  }
  /* track اختياري {hi,seen:{}} لكل مرسل/اتجاه: seq مكرر أو أقدم من النافذة
     = إعادة تشغيل مرفوضة. بلا track يبقى انتهاء ts وحده. مغلف بلا غلاف
     v2 (نسخة قديمة) مرفوض: الطرفان على نفس الموقع ويتحدثان معاً. */
  function open(key, e, dir, track) {
    return sub.decrypt({ name: "AES-GCM", iv: un64(e.iv), additionalData: enc.encode(dir) }, key, un64(e.c)).then(function (b) {
      var w = JSON.parse(dec.decode(b));
      if (!w || w.v !== 2 || w.o == null || typeof w.seq !== "number" || typeof w.ts !== "number") throw new Error("envelope");
      var win = dir === "bak" ? 6 * 3600e3 : 10 * 60e3;
      if (Math.abs(Date.now() - w.ts) > win) throw new Error("stale");
      if (track) {
        if (w.seq <= track.hi - 1024 || track.seen[w.seq]) throw new Error("replay");
        track.seen[w.seq] = 1;
        if (w.seq > track.hi) {
          track.hi = w.seq;
          if (Object.keys(track.seen).length > 2048) for (var q in track.seen) if (+q <= track.hi - 1024) delete track.seen[q];
        }
      }
      return w.o;
    });
  }
  function tracker() { return { hi: 0, seen: {} }; }
  function rawKey() { return b64(window.crypto.getRandomValues(new Uint8Array(32))); }
  /* تقسيم مفتاح النسخة الاحتياطية (P1-1) — الوارث أساسي لا مجرد حصة:
     K = A xor B؛ ‏A عند الوارث وحده وB عند كل حامل غيره. متنصّت غير وارث
     يلتقط النسخة المشفّرة من قناة الوارث وبيده B وحده لا يفك شيئاً، ولو
     تواطأ كل الحاملين معاً (كلهم B نفسه) بلا A لا فك، والوارث بـA وحده
     لا فك. الفك الوحيد: الوارث + أي حامل واحد يسلّم B بعد صمت المضيف
     عند الحامل، داخل ECDH بينهما. (Shamir بعتبة ٢ كان يسمح لحاملين
     متواطئين بلا الوارث؛ هذا التقسيم يغلق ذلك بنيوياً.) */
  function splitHeir(kB64) { // -> {heir:{x:0,y}, holder:{x:1,y}}
    var secret = un64(kB64), a = window.crypto.getRandomValues(new Uint8Array(secret.length)), b = new Uint8Array(secret.length);
    for (var i = 0; i < secret.length; i++) b[i] = secret[i] ^ a[i];
    return { heir: { x: 0, y: b64(a) }, holder: { x: 1, y: b64(b) } };
  }
  function combineHeir(heirShare, holderShare) {
    var a = un64(heirShare && heirShare.y), b = un64(holderShare && holderShare.y);
    if (!a.length || a.length !== b.length) throw new Error("share-len");
    var out = new Uint8Array(a.length);
    for (var i = 0; i < a.length; i++) out[i] = a[i] ^ b[i];
    return b64(out);
  }
  function importRaw(k) { return sub.importKey("raw", un64(k), "AES-GCM", false, ["encrypt", "decrypt"]); }
  function finger(pub) { return sub.digest("SHA-256", un64(pub)).then(function (h) { return b64(h).replace(/[^A-Za-z0-9]/g, "").slice(0, 12); }); }

  /* ---------------- جوال اللاعب ----------------
     h: onMsg(رسالة مفكوكة) · onStatus(s) · onNeed(pub) لما الجوال الوارث يطلب جزء المفتاح */
  function client(code, pid, keys, k, h) {
    var key = null, hostPub = null, closed = false, good = 0, gen = 0, hostTrack = tracker(), seq = (h && h.seq0) || 0, chain = Promise.resolve(), rchain = Promise.resolve();
    var net = window.WshNet.ns("maf").join(code, pid, { chan: (h && h.inv) || k, onMsg: got, onOpen: hi, onStatus: function (s) { h.onStatus && h.onStatus(s); } });
    function hi() { if (net && !closed) net.send({ t: "hi", pub: keys.pub }); }
    function got(m) {
      if (closed || !m) return;
      if (m.t === "key" && m.pub) {
        if (m.pub === hostPub && key) { gen = m.gen || 0; return; }
        if (good) return; // عندنا مضيف نفهمه: ما نبدّله برسالة غير مشفّرة
        finger(m.pub).then(function (f) {
          if (closed) return null; // أُغلق العميل أثناء التحقق: لا مفتاح ولا hello لغرفة ميتة
          if (k && f !== k) { h.onStatus && h.onStatus("badkey"); return null; }
          return shared(keys, m.pub).then(function (x) { if (closed) return; key = x; hostPub = m.pub; gen = m.gen || 0; send({ t: "hello", inv: h.inv }); });
        }).catch(function () {});
      } else if (m.t === "rekey") hi();
      else if (m.t === "need" && m.pub) h.onNeed && h.onNeed(m.pub, function (o) { if (!closed) net.send(o); });
      else if (m.e && key) { var kk = key; rchain = rchain.then(function () { return open(kk, m.e, "h", hostTrack); }).then(function (o) { if (closed) return; good = Date.now();
        /* اعتماد خادم داخل state المشفّرة: لقناتنا الحالية بدّل فوراً،
           ولقناة قادمة (تدوير طرد) احفظه لانضمامها التالي. */
        if (o && o.srv && o.i && window.WshNet) { WshNet.ns("maf").stashChanServer(code, o.i, o.srv);
          if (o.i === ((h && h.inv) || k) && net.setServer) net.setServer(o.srv); }
        h.onMsg(o); }).catch(function () {}); } // فكّ اكتمل بعد الإغلاق: لا دور يُسلَّم لغرفة ميتة
    }
    /* تسلسل رتيب لكل مقعد داخل النص المشفّر: إعادة تشغيل مغلف ملتقط (اختيار/صوت/فعل مضيف)
       تنرفض عند المضيف لأن تسلسلها أقدم من آخر مقبول. الإرسال متسلسل عشان ما تسبق رسالة أختها بالختم. */
    function send(o) {
      if (closed) return chain;
      seq = Math.max(Date.now(), seq + 1); o.sq = seq; o.ts = Date.now(); if (h.onSeq) h.onSeq(seq);
      if (!key || closed) { hi(); return chain; }
      chain = chain.then(function () { return seal(key, o, "p"); }).then(function (e) { if (!closed) net.send({ e: e }); }).catch(function () {});
      return chain;
    }
    var iv = setInterval(function () { if (key) send({ t: "ping" }); else hi(); }, 3000);
    hi();
    return { send: send, last: function () { return good; }, ready: function () { return !!key; }, close: function () { closed = true; clearInterval(iv); net.close(); } };
  }
  window.MAFIA_NET = { ok: !!(sub && enc && window.Promise), newKeys: newKeys, shared: shared, seal: seal, open: open, finger: finger, rawKey: rawKey, importRaw: importRaw, splitHeir: splitHeir, combineHeir: combineHeir, rid: rid, client: client, tracker: tracker };
})();
