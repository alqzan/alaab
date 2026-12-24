/* «شفرة ألعاب» — الغرفة. الجهاز المضيف (شاشة أو جوال) هو «الخادم»: يشيل الدور والمرحلة والوقت ويفحص كل فعل،
 * لكنه **ما يعرف المفتاح**. المفتاح ينولد بجوال كابتن، ويوصل للكابتن الثاني مشفّر بمفتاحه هو (المضيف ينقله وما يقدر يقراه).
 * عند المضيف بصمة لكل كلمة بس: لما ينطلب كشف كلمة، يسأل جوال كابتن عن لونها ويتأكد من البصمة قبل ما يعلنه.
 * النقل: WshNet (بدون تعديل) + أدوات التشفير الجاهزة بـmafia-net.js (بدون تعديل). */
(function () {
  "use strict";
  var E = window.SHAFRA, N = window.MAFIA_NET, W = window.SHAFRA_WORDS, NS = "shf", KEY = "shf_host_v1", SET = "shf_set_v1", ABC = "ACDEFHJKMNPQRTUVWXY3479";
  var T = { kick: 12000, off: 10000, take: 30000, quiet: 20000, ask: 1200, redeal: 12000 };
  var sub = window.crypto && window.crypto.subtle;
  function get() { try { var r = JSON.parse(localStorage.getItem(KEY) || "null"); return r && r.S && Array.isArray(r.S.players) && r.keys && r.seats && r.code ? r : null; } catch (e) { return null; } }
  function put(r) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {} }
  function drop() { try { localStorage.removeItem(KEY); } catch (e) {} }
  function newCode() { var s = ""; while (s.length < 4) s += ABC[E.rand(ABC.length)]; return s; }
  function hash(s) { return sub.digest("SHA-256", new TextEncoder().encode(s)).then(function (h) { var a = new Uint8Array(h), o = ""; for (var i = 0; i < a.length; i++) o += String.fromCharCode(a[i]); return btoa(o); }); }
  function print(round, g, i, c, n) { return hash([NS, round, g, i, c, n].join("|")); }

  /* ---------------- حلقة المفاتيح: على جوال الكابتن (أو طرف الثنائي) بس ---------------- */
  function secret(key) { var n = []; for (var i = 0; i < 25; i++) n.push(N.rid(22)); return { key: key, non: n }; }
  function prints(round, g, s) { return Promise.all(s.non.map(function (n, i) { return print(round, g, i, s.key.charAt(i), n); })); }
  function valid(round, g, s, com, mode, start) {
    if (!s || !Array.isArray(s.non) || s.non.length !== 25 || !com || !E.keyOk(s.key, mode, start)) return Promise.resolve(false);
    return prints(round, g, s).then(function (p) { return p.every(function (x, i) { return x === com[i]; }); });
  }
  function ring(code, seat, send) { // send: للمضيف · state(v): كل نسخة توصل · msg(m): رسائل المفتاح
    var LS = "shf_key_v1_" + code, K = null, V = null, asked = 0, finAt = 0, cb = null;
    try { K = JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) {}
    function keep(k) { K = k; try { if (k) localStorage.setItem(LS, JSON.stringify(k)); else localStorage.removeItem(LS); } catch (e) {} if (cb) cb(); }
    function grp() { return V.set.mode === "duo" ? V.me.team : "k"; }
    function good() { return !!(K && V && K.r === V.round && V.me.holds && V.com && V.com[K.g] && V.com[K.g][0] === K.c0 && K.g === grp()); }
    function boxFor(pub) { return N.shared(seat, pub).then(function (k) { return N.seal(k, { r: K.r, g: K.g, s: K.s }, "key"); }); }
    return {
      onChange: function (f) { cb = f; },
      key: function () { return good() ? K.s.key : ""; },
      state: function (v) {
        V = v; if (K && (K.r !== v.round || v.phase === "LOBBY" || !v.me.holds) && !K.fresh) keep(null);
        if (K && K.fresh && v.phase !== "DEAL") { if (K.r === v.round && v.com) { K.fresh = false; keep(K); } else if (v.phase !== "DEAL") keep(null); }
        if (v.me.holds && v.me.key && v.com && !good() && Date.now() - asked > 1500) { asked = Date.now(); send({ t: "lost", r: v.round }); }
        if (good() && v.set.mode === "duo" && !v.fin[K.g] && Date.now() - finAt > 1000) { // كملت كلماتي الخضراء؟
          var o = []; K.s.key.split("").forEach(function (c, i) { if (c === "g" && v.open[i] === "g") o.push([i, K.s.non[i]]); }); if (o.length === 9) { finAt = Date.now(); send({ t: "fin", r: K.r, g: K.g, o: o }); }
        }
      },
      msg: function (m) {
        if (!V) return false;
        if (m.t === "deal") {
          if (!V.me.cap || V.set.mode !== "team") return true;
          if (K && K.fresh && K.r === m.r && K.d === m.d) { send(K.sent); return true; }
          var s = secret(E.teamKey(m.start)); prints(m.r, "k", s).then(function (p) { var out = { t: "dealt", r: m.r, d: m.d, com: { k: p } }; keep({ r: m.r, d: m.d, g: "k", s: s, c0: p[0], fresh: true, sent: out }); send(out); });
        } else if (m.t === "share") { if (good() && K.r === m.r && K.g === m.g) boxFor(m.pub).then(function (e) { send({ t: "box", r: m.r, to: m.to, e: e }); }).catch(function () {}); }
        else if (m.t === "box") {
          if (!V.me.holds || !V.com) return true;
          N.shared(seat, m.pub).then(function (k) { return N.open(k, m.e, "key"); }).then(function (o) { var g = grp(); if (o.r !== V.round || o.g !== g) return; return valid(o.r, g, o.s, V.com[g], V.set.mode, V.start).then(function (y) { if (!y) return; keep({ r: o.r, g: g, s: o.s, c0: V.com[g][0] }); send({ t: "have", r: o.r }); }); }).catch(function () {});
        } else if (m.t === "ask") { if (good() && K.r === m.r && K.g === m.g) send({ t: "open", r: m.r, i: m.i, g: m.g, c: K.s.key.charAt(m.i), n: K.s.non[m.i] }); }
        else if (m.t === "full") { if (good() && V.phase === "OVER") send({ t: "full", r: K.r, g: K.g, s: K.s }); }
        else return false;
        return true;
      }
    };
  }

  /* ---------------- الغرفة ---------------- mode: "tv" أو "phone" — cb: onChange · onLocal(msg) · onStatus · onWake */
  function make(R, cb) {
    var S = R.S, net = null, closed = false, sess = {}, seen = {}, seq = Date.now(), lastTick = Date.now(), lastSend = 0, status = "connecting", bakAt = 0, bakK = null, bakHeir = null, finger = "", hold = false, holdAt = 0, dead = false, askAt = 0, keyless = 0, busy = "", duo = null;
    R.screens = {};
    function pidOf(id) { for (var p in R.seats) if (R.seats[p].id === id) return p; return null; }
    function save() { R.at = Date.now(); put(R); }
    function keyFor(pid, pub) { return sess[pid] && sess[pid].pub === pub ? sess[pid].key : (sess[pid] = { pub: pub, key: N.shared(R.keys, pub), track: N.tracker() }).key; }
    function sendTo(pid, o) {
      if (pid === R.local) { setTimeout(function () { if (!dead && cb.onLocal) cb.onLocal(JSON.parse(JSON.stringify(o))); }, 0); return; }
      if (!sess[pid] && R.seats[pid]) keyFor(pid, R.seats[pid].pub);
      if (sess[pid]) sess[pid].key.then(function (k) { return N.seal(k, o, "h"); }).then(function (e) { if (!dead && net) net.send(pid, { e: e }); }).catch(function () {});
    }
    function toPlayer(p, o) { var x = pidOf(p.id); if (x) sendTo(x, o); }
    function dress(v) { v.t = "state"; v.seq = ++seq; v.code = R.code; v.mode = R.mode; v.k = finger; return v; }
    function push(pid) { var v = R.seats[pid] ? E.view(S, R.seats[pid].id, Date.now()) : R.screens[pid] ? E.pub(S, Date.now()) : null; if (v) { if (!v.me) delete v.asks; sendTo(pid, dress(v)); } }
    function broadcast() { lastSend = Date.now(); Object.keys(R.seats).forEach(push); Object.keys(R.screens).forEach(push); }
    function changed(prev) { save(); broadcast(); if (cb.onChange) cb.onChange(prev); service(); }

    /* ---- رسائل الأجهزة ---- */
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
      sess[pid].key.then(function (k) { return N.open(k, m.e, "p", sess[pid].track); }).then(function (o) { if (!closed && !hold) handle(pid, o, sess[pid].pub); }).catch(function () {});
    }
    function handle(pid, o, pub) {
      var now = Date.now(), seat = R.seats[pid], p = seat && E.by(S, seat.id);
      if (seat) { seen[pid] = now; if (E.setOnline(S, seat.id, true, now)) changed(S.phase); }
      switch (o.t) {
        case "watch": if (!seat && (R.screens[pid] || Object.keys(R.screens).length < 4)) { var nw = !R.screens[pid]; R.screens[pid] = { at: now }; if (nw) push(pid); } return;
        case "join":
          if (seat) { push(pid); return; }
          var r = E.join(S, o.name, o.av, now); if (r.err) { sendTo(pid, { t: "err", m: r.err }); return; }
          R.seats[pid] = { id: r.id, pub: pub }; seen[pid] = now; if (pid === R.local) S.host = r.id; changed(S.phase); return;
        case "hello": case "ping": if (seat) { if (o.t === "hello") push(pid); } else if (!R.screens[pid]) sendTo(pid, { t: "nojoin", playing: E.live(S) }); return;
        case "act": if (seat) act(seat.id, o.m, pid); return;
      }
      if (!p || o.r !== S.round) return;
      if (o.t === "dealt") { if (S.phase === "DEAL" && S.set.mode === "team" && p.cap && o.com && okCom(o.com.k)) { E.saw(S, p.id); E.dealt(S, { k: o.com.k }, now); p.key = true; changed("DEAL"); } }
      else if (o.t === "have") { if (E.holds(S, p) && !p.key) { p.key = true; if (duo && duo.r === S.round && ["r", "b"].every(function (t) { return E.side(S, t).some(function (q) { return q.key; }); })) duo = null; changed(S.phase); } }
      else if (o.t === "lost") { if (p.key) { p.key = false; changed(S.phase); } }
      else if (o.t === "box") { var to = E.by(S, o.to); if (to && p.key && E.holds(S, p) && E.holds(S, to) && !to.key && o.e && (S.set.mode === "team" || to.team === p.team)) { E.saw(S, to.id); toPlayer(to, { t: "box", pub: pub, e: o.e }); } }
      else if (o.t === "open") opened(p, o);
      else if (o.t === "fin") finished(p, o);
      else if (o.t === "full") fullKey(p, o);
    }
    function okCom(a) { return Array.isArray(a) && a.length === 25 && a.every(function (x) { return typeof x === "string" && x.length === 44; }); }
    function grpOf(p) { return S.set.mode === "duo" ? p.team : "k"; }
    function opened(p, o) {
      var P = S.pend; if (!P || P.i !== o.i || P.k !== o.g || grpOf(p) !== o.g || !E.holds(S, p) || typeof o.c !== "string" || o.c.length !== 1) return;
      print(S.round, o.g, o.i, o.c, o.n).then(function (h) { if (S.pend !== P || h !== S.com[o.g][o.i]) return; var prev = S.phase; if (!E.resolve(S, o.i, o.c, Date.now()) && P.pen) toPlayer(E.by(S, P.by), { t: "err", m: "مو من كلمات فريقك" }); changed(prev); });
    }
    function finished(p, o) {
      if (S.set.mode !== "duo" || p.team !== o.g || S.fin[o.g] || !Array.isArray(o.o) || o.o.length !== 9) return; var u = {};
      if (!o.o.every(function (x) { var y = Array.isArray(x) && S.open[x[0]] === "g" && !u[x[0]]; if (y) u[x[0]] = 1; return y; })) return;
      Promise.all(o.o.map(function (x) { return print(S.round, o.g, x[0], "g", x[1]); })).then(function (hs) { if (hs.every(function (h, k) { return h === S.com[o.g][o.o[k][0]]; }) && E.finSide(S, o.g, Date.now())) changed(S.phase); });
    }
    function fullKey(p, o) {
      if (S.phase !== "OVER" || grpOf(p) !== o.g || S.full && S.full[o.g]) return;
      valid(S.round, o.g, o.s, S.com[o.g], S.set.mode, S.start).then(function (y) { if (!y || S.phase !== "OVER") return; S.full = S.full || {}; S.full[o.g] = o.s.key; changed("OVER"); });
    }

    /* ---- شغل المفتاح: كل شي مبني على الحالة ويعيد المحاولة، فالانقطاع ما يعلّقه ---- */
    function service() {
      if (closed || hold || !E.live(S) && S.phase !== "OVER") return; var now = Date.now();
      if (S.phase === "DEAL") {
        if (S.set.mode === "duo") { dealDuo(); return; }
        var c = E.cap(S, S.turn), o = E.cap(S, E.other(S.turn)), d = c && c.on ? c : o && o.on ? o : null, tag = S.round + ":" + S.pn;
        if (d && (now - askAt > T.ask || busy !== tag)) { askAt = now; busy = tag; E.saw(S, d.id); toPlayer(d, { t: "deal", r: S.round, d: S.pn, start: S.start }); } return;
      }
      if (now - askAt < T.ask && busy === S.phase + S.pn + (S.pend ? S.pend.i : "")) return; askAt = now; busy = S.phase + S.pn + (S.pend ? S.pend.i : "");
      var hs = S.players.filter(function (p) { return p.on && p.key && E.holds(S, p); });
      if (S.phase === "OVER") { hs.forEach(function (p) { if (!S.full || !S.full[grpOf(p)]) toPlayer(p, { t: "full", r: S.round }); }); return; }
      if (S.pend) hs.forEach(function (p) { if (grpOf(p) === S.pend.k) toPlayer(p, { t: "ask", r: S.round, i: S.pend.i, g: S.pend.k }); });
      var miss = false; S.players.forEach(function (p) {
        if (!p.on || p.key || !E.holds(S, p)) return; var src = hs.filter(function (h) { return grpOf(h) === grpOf(p); })[0];
        if (duo && duo.r === S.round) duoBox(p); else if (src) toPlayer(src, { t: "share", r: S.round, g: grpOf(p), to: p.id, pub: R.seats[pidOf(p.id)].pub }); else miss = true;
      });
      if (!miss) keyless = 0; else if (!keyless) keyless = now; else if (now - keyless > T.redeal) { keyless = 0; if (E.redeal(S, now)) changed("CLUE"); }
    }
    /* الثنائي: الجدول المتقاطع يحتاج موزّع واحد. ينولد بالذاكرة، ينرسل لكل طرف مفتاحه بس بمفتاح مؤقت، وينمسح أول ما يوصل */
    function dealDuo() {
      if (busy === "duo" + S.pn) return; busy = "duo" + S.pn; var k = E.duoKeys(), a = secret(k.r), b = secret(k.b), r = S.round, pn = S.pn;
      Promise.all([prints(r, "r", a), prints(r, "b", b), N.newKeys()]).then(function (x) { if (S.round !== r || S.pn !== pn) return; duo = { r: r, s: { r: a, b: b }, eph: x[2] }; E.dealt(S, { r: x[0], b: x[1] }, Date.now()); changed("DEAL"); });
    }
    function duoBox(p) { var d = duo, sec = d.s[p.team], pid = pidOf(p.id); E.saw(S, p.id); N.shared(d.eph, R.seats[pid].pub).then(function (k) { return N.seal(k, { r: d.r, g: p.team, s: sec }, "key"); }).then(function (e) { sendTo(pid, { t: "box", pub: d.eph.pub, e: e }); }).catch(function () {}); }

    var env = { syn: W.syn, pool: function (s) { return W.pool(s.set.packs); } };
    function act(who, m, pid) {
      var prev = S.phase, victim = m && m.a === "kick" ? pidOf(m.id) : null;
      var e = who === "@tv" && m.a === "verdict" ? E.tvVerdict(S, m.bad, Date.now()) : E.act(S, who, m, Date.now(), env);
      if (e) { if (pid) { sendTo(pid, { t: "err", m: e }); push(pid); } else if (cb.onErr) cb.onErr(e); if (m && m.k === "custom") changed(prev); return false; }
      if (victim && !E.by(S, m.id)) { sendTo(victim, { t: "kicked" }); delete R.seats[victim]; delete seen[victim]; }
      if (m.a === "set") keepSet(S);
      changed(prev); return true;
    }

    /* ---- نسخة احتياطية مقسومة (نمط المافيا): الوارث يستلم snapshot مختوماً
       بمفتاح عشوائي لا يملكه، ومفتاح الفك عند بقية اللاعبين ولا يسلَّم إلا
       بعد صمت المضيف عندهم — فلا أحد يقدر يفك مفتاح المضيف الخاص فوراً.
       تحتاج لاعبين متصلين على الأقل غير المضيف؛ بلاعب واحد لا نسخة. ---- */
    function backup() {
      var now = Date.now(); if (now - bakAt < 3000) return;
      var on = S.players.filter(function (p) { return p.on && pidOf(p.id) && pidOf(p.id) !== R.local; });
      if (on.length < 2) return;
      bakAt = now;
      var heir = on[0], heirPid = pidOf(heir.id);
      if (heirPid !== bakHeir) { bakK = N.rawKey(); bakHeir = heirPid; }
      var part = { t: "part", k: bakK, pub: R.seats[heirPid].pub };
      var snap = { code: R.code, gen: R.gen, keys: R.keys, seats: R.seats, S: S };
      on.slice(1).forEach(function (p) { toPlayer(p, part); });
      N.importRaw(bakK).then(function (k) { return N.seal(k, snap, "bak"); })
        .then(function (e) { toPlayer(heir, { t: "bak", e: e }); }).catch(function () {});
    }
    function loop() {
      if (closed || hold) return;
      var now = Date.now(), gap = now - lastTick, prev = S.phase, ch = false; lastTick = now;
      if (gap > 5000) { E.shift(S, gap); for (var g in seen) seen[g] += gap; if (cb.onWake) cb.onWake(gap); if (hold) return; }
      Object.keys(R.seats).forEach(function (pid) { var id = R.seats[pid].id; if (pid === R.local) { if (E.setOnline(S, id, true, now)) ch = true; } else if (now - (seen[pid] || R.up) > T.off && E.setOnline(S, id, false, seen[pid] || R.up)) ch = true; });
      Object.keys(R.screens).forEach(function (pid) { if (now - R.screens[pid].at > 20000) delete R.screens[pid]; });
      if (E.tick(S, now)) ch = true;
      if (ch) changed(prev); else { if (now - lastSend > 4000) broadcast(); service(); }
      backup();
    }
    function connect() {
      if (net) net.close();
      net = window.WshNet.ns(NS).host(R.code, { onMsg: onMsg, onStatus: function (s) { status = s; if (cb.onStatus) cb.onStatus(s); },
        onConflict: function () { if (S.players.length) return; R.code = newCode(); save(); connect(); if (cb.onChange) cb.onChange(S.phase); } });
    }
    S.pin = R.mode === "phone"; R.up = Date.now();
    N.finger(R.keys.pub).then(function (f) { finger = f; connect(); if (cb.onChange) cb.onChange(S.phase); });
    save(); var iv = setInterval(loop, 250);
    return {
      code: function () { return R.code; }, mode: R.mode, state: function () { return S; }, print: function () { return finger; }, status: function () { return status; },
      pub: function () { var v = E.pub(S, Date.now()); v.code = R.code; v.mode = R.mode; v.k = finger; v.custom = S.custom; return v; },
      act: function (m) { return act("@tv", m); },
      local: function (o) { if (!hold) handle(R.local, JSON.parse(JSON.stringify(o)), o.pub || (R.seats[R.local] || {}).pub); },
      setHold: function (v) { if (v === hold) return; hold = v; var n = Date.now(); if (v) holdAt = n; else { E.shift(S, n - holdAt); lastTick = n; for (var p in seen) seen[p] = n; } },
      close: function (forget) { closed = true; clearInterval(iv); if (forget) { Object.keys(R.seats).concat(Object.keys(R.screens)).forEach(function (p) { if (p !== R.local) sendTo(p, { t: "closed" }); }); drop(); } setTimeout(function () { dead = true; if (net) net.close(); }, forget ? 700 : 0); }
    };
  }
  function fresh() { var S = E.create(Date.now()); try { var s = JSON.parse(localStorage.getItem(SET) || "null"); if (s && s.set) { if (Array.isArray(s.custom)) S.custom = E.cleanCustom(s.custom); ["tc", "tg", "turns", "major"].forEach(function (k) { E.act(S, "@tv", { a: "set", k: k, v: s.set[k] }, 0); }); if (Array.isArray(s.set.packs)) { var p = s.set.packs.filter(function (x) { return W.has(x) || x === "custom" && S.custom.length >= 25; }); if (p.length) S.set.packs = p; } } } catch (e) {} return S; }
  function keepSet(S) { try { localStorage.setItem(SET, JSON.stringify({ set: S.set, custom: S.custom })); } catch (e) {} }
  function create(mode) { return N.newKeys().then(function (k) { return { v: 1, code: newCode(), gen: 1, mode: mode, keys: k, seats: {}, local: null, S: fresh(), at: Date.now() }; }); }
  function resume(R) { var gap = Date.now() - (R.at || Date.now()); if (gap > 0) E.shift(R.S, gap); return R; }

  /* ---------------- جوال اللاعب أو شاشة عرض ---------------- */
  function client(code, seat, k, h) {
    var key = null, hostPub = null, closed = false, good = 0, asked = {}, kicked = 0, hostTrack = N.tracker();
    var net = window.WshNet.ns(NS).join(code, seat.pid, { onMsg: got, onOpen: hi, onStatus: function (s) { if (h.onStatus) h.onStatus(s); } });
    function hi() { if (net && !closed) net.send({ t: "hi", pub: seat.pub }); }
    function got(m) {
      if (closed || !m) return;
      if (m.t === "key" && m.pub) {
        if (m.pub === hostPub && key) return; if (good) return;
        N.finger(m.pub).then(function (f) { if (k && f !== k) { if (h.onStatus) h.onStatus("badkey"); return null; } return N.shared(seat, m.pub).then(function (x) { key = x; hostPub = m.pub; send(h.hello || { t: "hello" }); }); }).catch(function () {});
      } else if (m.t === "rekey") hi();
      else if (m.t === "need" && m.pub) { // الوارث يطلب جزء مفتاح النسخة: القرار عند الهاتف (صمت المضيف عنده)
        if (Date.now() - (asked[m.pub] || 0) < 1500) return; asked[m.pub] = Date.now();
        if (h.onNeed) h.onNeed(m.pub, function (o) { net.send(o); });
      } else if (m.e && key) N.open(key, m.e, "h", hostTrack).then(function (o) { good = Date.now(); h.onMsg(o); }).catch(function () {});
    }
    function send(o) { if (key && !closed) return N.seal(key, o, "p").then(function (e) { if (!closed) net.send({ e: e }); }); hi(); }
    var iv = setInterval(function () { var n = Date.now(); if (good && n - good > T.kick && n - kicked > T.kick) { kicked = n; if (net.kick) net.kick(); } if (key) send(h.hello || { t: "ping" }); else hi(); }, 3000); hi();
    return { send: send, last: function () { return good; }, close: function () { closed = true; clearInterval(iv); net.close(); } };
  }
  /* جوال الوارث يستلم الغرفة: snapshot مختوم عنده، ومفتاح فكّه يصله من لاعب
     آخر بعد صمت المضيف عند ذلك اللاعب (تقسيم النسخة — لا فك فوري منفرد) */
  function takeover(code, me, bak, done) {
    var got = false, asked = {}, h = window.WshNet.ns(NS).host(code, { onMsg: function (pid, m) {
      if (got || !m) return;
      if (m.t === "part" && m.e && m.pub) N.shared(me, m.pub).then(function (k) { return N.open(k, m.e, "part"); })
        .then(function (o) { return N.importRaw(o.k); }).then(function (k) { return N.open(k, bak, "bak"); })
        .then(function (snap) {
          if (got || !snap.seats[me.pid]) return; got = true; h.close();
          var R = { v: 1, code: snap.code, gen: snap.gen + 1, mode: "phone", keys: snap.keys, seats: snap.seats, local: me.pid, S: snap.S, at: Date.now() };
          R.S.host = R.seats[me.pid].id; E.setOnline(R.S, R.S.host, true, Date.now()); put(R); done(R);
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
      var c = window.WshNet.ns(NS).join(code, me.pid, { quiet: true, onMsg: function (m) {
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
  window.SHAFRA_ROOM = { T: T, load: get, save: put, drop: drop, create: create, fresh: fresh, keepSet: keepSet, resume: resume, make: make, client: client, ring: ring, takeover: takeover, superseded: superseded };
})();
