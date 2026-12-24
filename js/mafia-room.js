/* «المافيا» — الغرفة: الجهاز المضيف (شاشة العرض، أو جوال المضيف لما يلعبون بالجوالات فقط) هو «الخادم».
 * يشيل الحالة الكاملة، يفحص كل فعل، ويرسل لكل جوال نسخته المفلترة مشفّرة بمفتاحه.
 *
 * جوالات فقط: لو جوال المضيف طفى، اللعبة ما لازم تموت. نرسل لأقدم لاعب نسخة احتياطية مشفّرة بمفتاح K،
 * ونعطي K لبقية اللاعبين (مو له). لا الوارث يقدر يفتحها لحاله، ولا البقية عندهم النسخة. وبعد ٣٠ ثانية من صمت المضيف
 * كل جوال يتأكد بنفسه ثم يعطي K للوارث، فيكمّل اللعبة من مكانها. ولو تغيّر الوارث يتغيّر K. */
(function () {
  "use strict";
  var E = window.MAFIA, N = window.MAFIA_NET, KEY = "maf_host_v1", ABC = "ACDEFHJKMNPQRTUVWXY3479", OFF_MS = 10000;
  function get() { try { var r = JSON.parse(localStorage.getItem(KEY) || "null"); return r && r.S && Array.isArray(r.S.players) && r.keys && r.seats && r.code ? r : null; } catch (e) { return null; } }
  function put(r) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {} }
  function drop() { try { localStorage.removeItem(KEY); } catch (e) {} }
  function newCode() { var s = ""; while (s.length < 4) s += ABC[E.rand(ABC.length)]; return s; }

  /* mode: "tv" أو "phone" — cb: onChange(event) · onLocal(msg) · onStatus(s) · onReplaced() */
  function make(R, cb) {
    var S = R.S, net = null, closed = false, sess = {}, seen = {}, seq = Date.now(), lastTick = Date.now(), lastSend = 0, dirty = 0, status = "connecting", K = null, Kheir = null, bakAt = 0, print = "", hold = false, holdAt = 0, dead = false;
    function seatOf(id) { for (var p in R.seats) if (R.seats[p].id === id) return p; return null; }
    function save() { R.at = Date.now(); put(R); }
    function keyFor(pid, pub) { return sess[pid] && sess[pid].pub === pub ? sess[pid].key : (sess[pid] = { pub: pub, key: N.shared(R.keys, pub), track: N.tracker() }).key; }
    if (!R.sq || typeof R.sq !== "object") R.sq = {};
    function sendTo(pid, o) {
      var m = {}, k; for (k in o) m[k] = o[k]; m.hs = ++seq; // ختم تسلسل لكل رسالة مضيف: إعادة kicked/closed/part/bak القديمة تنرفض عند الجوال
      if (pid === R.local) { cb.onLocal && cb.onLocal(m); return; }
      if (!sess[pid] && R.seats[pid]) keyFor(pid, R.seats[pid].pub);
      if (sess[pid]) sess[pid].key.then(function (key) { return N.seal(key, m, "h"); }).then(function (e) { if (!dead && net) net.send(pid, { e: e }); }).catch(function () {});
    }
    function stateFor(pid) {
      var v = E.view(S, R.seats[pid].id, Date.now()); if (!v) return null;
      v.t = "state"; v.seq = ++seq; v.code = R.code; v.mode = R.mode; v.k = print; return v;
    }
    function push(pid) { var v = R.seats[pid] && stateFor(pid); if (v) sendTo(pid, v); }
    function broadcast() { lastSend = Date.now(); Object.keys(R.seats).forEach(push); }
    function changed(prev) { save(); broadcast(); dirty = 1; cb.onChange && cb.onChange(prev); }

    function onMsg(pid, m) {
      if (closed || hold || !m || pid === R.local) return;
      if (m.t === "hi" && typeof m.pub === "string" && m.pub.length < 200) {
        if (R.seats[pid] && R.seats[pid].pub !== m.pub) return; // أحد ينتحل مكان لاعب
        if (!sess[pid] && Object.keys(sess).length > 80) return;
        keyFor(pid, m.pub); net.send(pid, { t: "key", pub: R.keys.pub, gen: R.gen });
        /* إثبات استلام مصادَق: مختوم بمفتاح ECDH بين المضيف الحالي والسائل
           (nonce من السائل) — رسالة key الصريحة وحدها لا تقتل غرفة أحد. */
        if (typeof m.probe === "string" && m.probe.length >= 8 && m.probe.length < 64) {
          sess[pid].key.then(function (kk) { return N.seal(kk, { t: "superseded", gen: R.gen, probe: m.probe }, "sup"); })
            .then(function (e) { if (!dead && net) net.send(pid, { t: "sup", e: e }); }).catch(function () {});
        }
        return;
      }
      if (!m.e) return;
      if (!sess[pid]) { if (R.seats[pid]) keyFor(pid, R.seats[pid].pub); else { net.send(pid, { t: "rekey" }); return; } }
      sess[pid].key.then(function (k) { return N.open(k, m.e, "p", sess[pid].track); }).then(function (o) { if (!closed) handle(pid, o, sess[pid].pub); }).catch(function () {});
    }
    function handle(pid, o, pub) {
      var now = Date.now(), seat = R.seats[pid];
      /* ضد إعادة التشغيل داخل المرحلة نفسها: pn وحده ما يكفي. كل رسالة مقعد بتسلسل رتيب داخل التشفير،
         والمكرر/الأقدم ينرفض قبل ما يعلّم اللاعب متصل أو ينفّذ فعل. ts قديم جداً = مغلف ملتقط ومحبوس. */
      if (!o || typeof o !== "object" || !Number.isSafeInteger(o.sq) || o.sq <= (R.sq[pid] || 0)) return;
      if (typeof o.ts === "number" && o.ts < now - 30 * 60 * 1000) return;
      R.sq[pid] = o.sq;
      var sqIds = Object.keys(R.sq); if (sqIds.length > 256) sqIds.forEach(function (x) { if (!R.seats[x] && Object.keys(R.sq).length > 192) delete R.sq[x]; });
      if (seat) { seen[pid] = now; if (E.setOnline(S, seat.id, true, now)) { changed(S.phase); } }
      if (o.t === "join") {
        if (seat) { push(pid); return; }
        var r = E.join(S, o.name, o.av, now);
        if (r.err) { sendTo(pid, { t: "err", m: r.err }); return; }
        R.seats[pid] = { id: r.id, pub: pub }; seen[pid] = now; changed(S.phase);
      } else if (o.t === "hello") { if (seat) push(pid); else sendTo(pid, { t: "nojoin", names: S.players.concat(S.wait).length, playing: S.phase !== "LOBBY" }); }
      else if (o.t === "act" && seat) act(seat.id, o.m, pid);
      else if (o.t === "ping" && !seat) sendTo(pid, { t: "nojoin", playing: S.phase !== "LOBBY" });
    }
    function act(who, m, pid) {
      var prev = S.phase, victim = m && m.a === "kick" ? seatOf(m.id) : null, start = m && m.a === "start" && S.players.length < E.MIN;
      if (start) { if (pid) sendTo(pid, { t: "err", m: "تحتاجون " + E.MIN + " لاعبين على الأقل" }); return false; }
      if (!E.act(S, who, m, Date.now())) { if (pid) push(pid); return false; }
      if (victim && !E.anyBy(S, m.id)) { sendTo(victim, { t: "kicked" }); delete R.seats[victim]; delete seen[victim]; }
      if (m.a === "set" || m.a === "preset") keepSet(S);
      changed(prev); return true;
    }

    /* ---- النسخة الاحتياطية (جوالات فقط) ---- */
    function backup() {
      if (R.mode !== "phone" || Date.now() - bakAt < 1500) return;
      var on = S.players.filter(function (p) { return p.on; }).map(function (p) { return seatOf(p.id); }).filter(function (p) { return p && p !== R.local; }), heir = on[0];
      if (on.length < 2) return;
      bakAt = Date.now(); dirty = 0;
      if (heir !== Kheir) { K = N.rawKey(); Kheir = heir; }
      var part = { t: "part", k: K, pub: R.seats[heir].pub }, snap = { code: R.code, gen: R.gen, keys: R.keys, seats: R.seats, sq: R.sq, S: S };
      on.slice(1).forEach(function (p) { sendTo(p, part); });
      N.importRaw(K).then(function (k) { return N.seal(k, snap, "bak"); }).then(function (e) { sendTo(heir, { t: "bak", e: e }); });
    }

    function loop() {
      if (closed || hold) return;
      var now = Date.now(), gap = now - lastTick, prev = S.phase; lastTick = now;
      if (gap > 5000) { E.shift(S, gap); for (var g in seen) seen[g] += gap; cb.onWake && cb.onWake(gap); if (hold) return; }
      var ch = false;
      Object.keys(R.seats).forEach(function (pid) { if (pid === R.local) { if (E.setOnline(S, R.seats[pid].id, true, now)) ch = true; } else if (now - (seen[pid] || R.up) > OFF_MS && E.setOnline(S, R.seats[pid].id, false, seen[pid] || R.up)) ch = true; });
      if (E.tick(S, now)) ch = true;
      if (ch) changed(prev); else if (now - lastSend > 4000) broadcast();
      if (dirty || now - bakAt > 6000) backup();
    }
    function connect() {
      if (net) net.close();
      net = window.WshNet.ns("maf").host(R.code, { onMsg: onMsg, onStatus: function (s) { status = s; cb.onStatus && cb.onStatus(s); },
        onConflict: function () { if (S.players.length) return; R.code = newCode(); save(); connect(); cb.onChange && cb.onChange(S.phase); } });
    }
    R.up = Date.now();
    N.finger(R.keys.pub).then(function (f) { print = f; connect(); cb.onChange && cb.onChange(S.phase); });
    save();
    var iv = setInterval(loop, 250);
    return {
      code: function () { return R.code; }, mode: R.mode, state: function () { return S; }, print: function () { return print; }, status: function () { return status; },
      pub: function () { return E.pub(S, Date.now()); },
      act: function (m) { return act("@tv", m); },
      local: function (o) {
        var seat = R.seats[R.local]; if (hold) return;
        if (o.t === "join" && !seat) {
          var r = E.join(S, o.name, o.av, Date.now()); if (r.err) { cb.onLocal({ t: "err", m: r.err }); return; }
          R.seats[R.local] = { id: r.id, pub: o.pub }; S.host = r.id; changed(S.phase);
        } else if (!seat) cb.onLocal({ t: "nojoin" }); else if (o.t === "act") act(seat.id, o.m, R.local); else push(R.local);
      },
      setHold: function (v) { if (v === hold) return; hold = v; var n = Date.now(); if (v) holdAt = n; else { E.shift(S, n - holdAt); lastTick = n; for (var p in seen) seen[p] = n; } },
      close: function (forget) {
        closed = true; clearInterval(iv);
        if (forget) { Object.keys(R.seats).forEach(function (p) { if (p !== R.local) sendTo(p, { t: "closed" }); }); drop(); }
        setTimeout(function () { dead = true; if (net) net.close(); }, forget ? 700 : 0);
      }
    };
  }

  /* الإعدادات تنحفظ: غرفة جديدة تبدأ بآخر إعدادات */
  var SET = "maf_set_v1";
  function fresh() { var S = E.create(Date.now()); try { E.useSet(S, JSON.parse(localStorage.getItem(SET) || "null")); } catch (e) {} return S; }
  function keepSet(S) { try { localStorage.setItem(SET, JSON.stringify(S.set)); } catch (e) {} }
  function create(mode) { return N.newKeys().then(function (k) { return { v: 1, code: newCode(), gen: 1, mode: mode, keys: k, seats: {}, sq: {}, local: null, S: fresh(), at: Date.now() }; }); }
  /* رجوع بعد تحديث الصفحة: الوقت اللي راح ما ينحسب على اللاعبين */
  function resume(R) { var gap = Date.now() - (R.at || Date.now()); if (gap > 0) E.shift(R.S, gap); return R; }

  /* ---- جوال الوارث: يستلم اللعبة ---- */
  function takeover(code, me, bak, done) { // me: {pid, priv, pub} — done(R)
    var got = false, asked = {}, h = window.WshNet.ns("maf").host(code, { onMsg: function (pid, m) {
      if (got || !m) return;
      if (m.t === "part" && m.e && m.pub) N.shared(me, m.pub).then(function (k) { return N.open(k, m.e, "part"); }).then(function (o) { return N.importRaw(o.k); }).then(function (k) { return N.open(k, bak, "bak"); }).then(function (R) {
        if (got || !R.seats[me.pid]) return; got = true; h.close();
        R.v = 1; R.gen++; R.mode = "phone"; R.local = me.pid; R.S.host = R.seats[me.pid].id; R.at = Date.now();
        E.setOnline(R.S, R.S.host, true, Date.now()); put(R); done(R);
      }).catch(function () {});
      else if (pid !== me.pid && Date.now() - (asked[pid] || 0) > 2500) { asked[pid] = Date.now(); h.send(pid, { t: "need", pub: me.pub }); }
    } });
    return { close: function () { if (!got) h.close(); } };
  }
  /* هل استلم أحد الغرفة عني؟ لا نصدّق إلا إثباتاً مختوماً بمفتاح ECDH
     بيني وبين مفتاح المضيف الأصلي (الوارث يرث نفس المفاتيح) يحمل nonce
     أرسلته أنا وgen أعلى — رسالة {t:"key",gen:999} صريحة من أي عارف
     بالرمز لا تقتل الغرفة بعد اليوم. بلا hostPub/priv لا حكم بالقتل. */
  function superseded(code, me, gen, hostPub) {
    return new Promise(function (ok) {
      if (!me || !me.priv || !hostPub) { ok(false); return; }
      var end = false, probe = N.rid(20);
      var c = window.WshNet.ns("maf").join(code, me.pid, { quiet: true, onMsg: function (m) {
        if (!m || m.t !== "sup" || !m.e) return;
        N.shared(me, hostPub).then(function (k) { return N.open(k, m.e, "sup"); }).then(function (o) {
          if (o && o.t === "superseded" && o.probe === probe && (o.gen || 0) > gen) fin(true);
        }).catch(function () {});
      }, onOpen: ask });
      function ask() { if (c && !end) c.send({ t: "hi", pub: me.pub, probe: probe }); }
      function fin(v) { if (end) return; end = true; clearInterval(iv); c.close(); ok(v); }
      var iv = setInterval(ask, 800); ask(); setTimeout(function () { fin(false); }, 4500);
    });
  }
  window.MAFIA_ROOM = { KEY: KEY, load: get, save: put, drop: drop, create: create, fresh: fresh, keepSet: keepSet, resume: resume, make: make, takeover: takeover, superseded: superseded };
})();
