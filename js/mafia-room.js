/* «المافيا» — الغرفة: الجهاز المضيف (شاشة العرض، أو جوال المضيف لما يلعبون بالجوالات فقط) هو «الخادم».
 * يشيل الحالة الكاملة، يفحص كل فعل، ويرسل لكل جوال نسخته المفلترة مشفّرة بمفتاحه.
 *
 * جوالات فقط: لو جوال المضيف طفى، اللعبة ما لازم تموت. نرسل لأقدم لاعب نسخة احتياطية مشفّرة بمفتاح K،
 * ونقسّم K تقسيماً الوارث فيه أساسي (K=A xor B): ‏A عند الوارث وحده وB
 * عند كل لاعب غيره. لا الوارث يفتحها لحاله، ولا متنصّت غير وارث يلتقط
 * النسخة من قناة الوارث يقدر يفكها ولو تواطأ كل الحاملين (P1-1)، وأي
 * حامل يرجع يكفي مع الوارث. وبعد ٣٠
 * ثانية من صمت المضيف كل جوال يتأكد بنفسه ثم يعطي حصته للوارث داخل ECDH
 * بينهما فيكمّل. تغيّر الوارث وحده
 * = K وحصص جديدة (تقلّص الحاملين لا يدوّرها، انظر backup). */
(function () {
  "use strict";
  var E = window.MAFIA, N = window.MAFIA_NET, KEY = "maf_host_v1", ABC = "ACDEFHJKMNPQRTUVWXY3479", OFF_MS = 10000;
  /* (P2-4) TTL ٦ ساعات لحالة المضيف الحساسة (حالة كاملة + مفتاح خاص + inv):
     كل حفظ يجدّد الانتهاء، والقراءة بعد الانتهاء تمسح ولا تستأنف. سجل قديم
     بلا exp يُحكم بآخر حفظ (at) — أقدم من ٦ ساعات يُمسح أيضاً. */
  function get() { try { var r = JSON.parse(localStorage.getItem(KEY) || "null"); if (!r || !r.S || !Array.isArray(r.S.players) || !r.keys || !r.seats || !r.code) return null; var exp = r.exp || ((r.at || 0) + 6 * 36e5); if (!(exp > Date.now())) { localStorage.removeItem(KEY); return null; } return r; } catch (e) { return null; } }
  function put(r) { try { r.exp = Date.now() + 6 * 36e5; localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {} }
  function drop() { try { localStorage.removeItem(KEY); } catch (e) {} }
  function newCode() { var s = ""; while (s.length < 4) s += ABC[E.rand(ABC.length)]; return s; }
  /* سرّ دعوة مستقل عن بصمة المضيف: البصمة تُشتق من مفتاح عام يمر صريحاً
     على الوسيط، فلا تصلح إذن دخول. السرّ ١٠ خانات من أبجدية ٢٣ (~٤٥ بت)
     لا يمر إلا داخل مغلف ECDH وفي QR/شاشة المضيف؛ قناة النقل مشتقة منه،
     ويدور عند طرد لاعب وبعد ٦ ساعات فتنتهي الدعوات القديمة فعلاً. */
  function newInv() { /* رفض ما فوق المضاعف: بلا انحياز modulo على أبجدية ٢٣ */ var s = "", a = new Uint8Array(16), lim = Math.floor(256 / ABC.length) * ABC.length; while (s.length < 10) { window.crypto.getRandomValues(a); for (var i = 0; i < a.length && s.length < 10; i++) if (a[i] < lim) s += ABC[a[i] % ABC.length]; } return s; }
  function invOk(R, v) { if (typeof v !== "string" || v.length !== R.inv.length) return false; var d = 0; for (var i = 0; i < v.length; i++) d |= v.charCodeAt(i) ^ R.inv.charCodeAt(i); return d === 0; }
  function ensureInv(R) { if (!/^[A-Z0-9]{10}$/.test(R.inv || "") || Date.now() - (R.invAt || 0) > 6 * 36e5) { R.inv = newInv(); R.invAt = Date.now(); } }


  /* mode: "tv" أو "phone" — cb: onChange(event) · onLocal(msg) · onStatus(s) · onReplaced() */
  function make(R, cb) {
    ensureInv(R);
    var S = R.S, net = null, closed = false, hostOpSkip = null, sess = {}, seen = {}, seq = Date.now(), invT = null, probeNet = null, probeAt = {}, lastTick = Date.now(), lastSend = 0, dirty = 0, status = "connecting", K = null, Kheir = null, Kset = "", Ksplit = null, Kkid = "", bakAt = 0, print = "", hold = false, holdAt = 0, dead = false;
    function seatOf(id) { for (var p in R.seats) if (R.seats[p].id === id) return p; return null; }
    function save() { R.at = Date.now(); put(R); }
    function keyFor(pid, pub) { return sess[pid] && sess[pid].pub === pub ? sess[pid].key : (sess[pid] = { pub: pub, key: N.shared(R.keys, pub), track: N.tracker(), at: Date.now() }).key; }
    if (!R.sq || typeof R.sq !== "object") R.sq = {};
    function sendTo(pid, o) {
      var m = {}, k; for (k in o) m[k] = o[k]; m.hs = ++seq; // ختم تسلسل لكل رسالة مضيف: إعادة kicked/closed/part/bak القديمة تنرفض عند الجوال
      if (pid === R.local) { cb.onLocal && cb.onLocal(m); return; }
      if (!sess[pid] && R.seats[pid]) keyFor(pid, R.seats[pid].pub);
      /* إرسال مرتب لكل مقعد: ختم الرسائل غير المتزامن لا يسبق بعضه، فلا
         تصل state جديدة قبل kicked/part أقدم منها ثم تُسقط الأخيرة بـhs. */
      if (sess[pid]) { var ss = sess[pid]; ss.chain = (ss.chain || Promise.resolve()).then(function () { return ss.key; }).then(function (key) { return N.seal(key, m, "h"); }).then(function (e) { if (!dead && net) net.send(pid, { e: e }); }).catch(function () {}); }
    }
    function stateFor(pid) {
      var v = E.view(S, R.seats[pid].id, Date.now()); if (!v) return null;
      v.t = "state"; v.seq = ++seq; v.code = R.code; v.mode = R.mode; v.k = print; v.i = R.inv;
      /* اعتماد خادم الغرفة داخل state المشفّرة لكل مقعد: دخول يدوي بلا
         r/j يبدّل للخادم، وبعد تدوير الطرد الاعتماد الجديد يصل الباقين
         على القناة القديمة قبل التبديل — المطرود لا يراه أصلاً. */
      var sc = window.WshNet && WshNet.ns("maf").chanServerCreds(R.code, R.inv); if (sc) v.srv = sc;
      return v;
    }
    function push(pid) { var v = R.seats[pid] && stateFor(pid); if (v) sendTo(pid, v); }
    function broadcast() { lastSend = Date.now(); Object.keys(R.seats).forEach(push); }
    /* only: مقاعد محددة بس. الأفعال السرية (اختيار ليل/عرفت دوري/توقع شبح)
       ما تبثّ للكل لحظة الضغط: وصول حالة لكل جوال بنفس لحظة ضغطة واحد
       بالمجلس قناة توقيت تفضح مين تحرك ومتى، ولو المحتوى متطابق. صاحب
       الفعل ياخذ تأكيده فوراً، والباقون على نبض البثّ المنتظم (٤ ثوانٍ). */
    function changed(prev, only) { save(); if (only) only.forEach(push); else broadcast(); dirty = 1; cb.onChange && cb.onChange(prev); }

    function onMsg(pid, m) {
      if (closed || hold || !m || pid === R.local) return;
      if (m.t === "hi" && typeof m.pub === "string" && m.pub.length < 200) {
        if (R.seats[pid] && R.seats[pid].pub !== m.pub) return; // أحد ينتحل مكان لاعب
        if (!sess[pid] && Object.keys(sess).length > 80) {
          /* إغراق بمعرّفات جديدة لا يقفل الغرفة: نطرد أقدم جلسة بلا مقعد
             بدل رفض القادم الشرعي (من يعرف البصمة يقدر يغرق، لا يحجب). */
          var old = Object.keys(sess).filter(function (x) { return !R.seats[x]; })
            .sort(function (a, b) { return (sess[a].at || 0) - (sess[b].at || 0); })[0];
          if (!old) return; delete sess[old];
        }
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
      var ss = sess[pid]; ss.rchain = (ss.rchain || Promise.resolve()).then(function () { return ss.key; }).then(function (k) { return N.open(k, m.e, "p", ss.track); }).then(function (o) { if (!closed) handle(pid, o, ss.pub); }).catch(function () {});
    }
    function handle(pid, o, pub) {
      var now = Date.now(), seat = R.seats[pid];
      /* ضد إعادة التشغيل داخل المرحلة نفسها: pn وحده ما يكفي. كل رسالة مقعد بتسلسل رتيب داخل التشفير،
         والمكرر/الأقدم ينرفض قبل ما يعلّم اللاعب متصل أو ينفّذ فعل. ts قديم جداً = مغلف ملتقط ومحبوس. */
      if (!o || typeof o !== "object" || !Number.isSafeInteger(o.sq) || o.sq <= (R.sq[pid] || 0)) return;
      if (typeof o.ts === "number" && o.ts < now - 30 * 60 * 1000) return;
      R.sq[pid] = o.sq;
      var sqIds = Object.keys(R.sq); if (sqIds.length > 256) sqIds.forEach(function (x) { if (!R.seats[x] && Object.keys(R.sq).length > 192) delete R.sq[x]; });
      if (seat) { seen[pid] = now; if (E.setOnline(S, seat.id, true, now)) { changed(S.phase, S.phase === "NIGHT" ? [pid] : null); } } // رجوع بالليل: لا بثّ يعلن توقيته
      if (o.t === "join") {
        if (seat) { push(pid); return; }
        if (!invOk(R, o.inv)) { sendTo(pid, { t: "badinv" }); return; }
        var r = E.join(S, o.name, o.av, now);
        if (r.err) { sendTo(pid, { t: "err", m: r.err }); return; }
        R.seats[pid] = { id: r.id, pub: pub }; seen[pid] = now; changed(S.phase);
      } else if (o.t === "hello") { if (seat) push(pid); else if (!invOk(R, o.inv)) sendTo(pid, { t: "badinv" }); else sendTo(pid, { t: "nojoin", names: S.players.concat(S.wait).length, playing: S.phase !== "LOBBY" }); }
      else if (o.t === "act" && seat) act(seat.id, o.m, pid);
      else if (o.t === "ping" && !seat) { if (invOk(R, o.inv)) sendTo(pid, { t: "nojoin", playing: S.phase !== "LOBBY" }); }
    }
    function act(who, m, pid) {
      var prev = S.phase, victim = m && m.a === "kick" ? seatOf(m.id) : null, start = m && m.a === "start" && S.players.length < E.MIN;
      if (start) { if (pid) sendTo(pid, { t: "err", m: "تحتاجون " + E.MIN + " لاعبين على الأقل" }); return false; }
      var actor = E.by(S, who), wasMayor = !!(actor && actor.openMayor);
      if (!E.act(S, who, m, Date.now())) { if (pid) push(pid); return false; }
      if (victim && !E.anyBy(S, m.id)) { if (hostOpSkip !== victim && net && net.hostOp) net.hostOp("host:kick", victim); hostOpSkip = null; sendTo(victim, { t: "kicked" }); delete R.seats[victim]; delete seen[victim]; delete sess[victim]; rotateInv(); }
      if (m.a === "set" || m.a === "preset") keepSet(S);
      /* أفعال سرية: التأكيد لصاحبها بس — واختيار قتل ناجح لشركاء المافيا
         الأحياء بعد (يشوفون اختيار بعض بالتصميم)، إلا بالليلة الهادية
         واختيار خاطئ (ملاحظة لصاحبه) فلا شريك يُنبَّه بتوقيته. كشف العمدة
         العلني وحده من هذي يبثّ للكل. */
      var only = null;
      if (pid && (m.a === "knew" || m.a === "ghostDay" || (m.a === "mayor" && !(actor && actor.openMayor && !wasMayor)))) only = [pid];
      else if (pid && m.a === "pick") {
        only = [pid];
        if (actor && actor.alive && E.team(actor) === "mafia" && !S.notes[who] && !(S.set.quiet && S.night === 1))
          S.players.forEach(function (p) { if (p.alive && p.id !== who && E.team(p) === "mafia") { var sp = seatOf(p.id); if (sp && only.indexOf(sp) < 0) only.push(sp); } });
      }
      changed(prev, only); return true;
    }

    /* ---- النسخة الاحتياطية (جوالات فقط) ---- */
    function backup() {
      if (R.mode !== "phone" || Date.now() - bakAt < 1500) return;
      var on = S.players.filter(function (p) { return p.on; }).map(function (p) { return seatOf(p.id); }).filter(function (p) { return p && p !== R.local; }), heir = on[0];
      if (on.length < 2) return;
      bakAt = Date.now(); dirty = 0;
      var holders = on.slice(1);
      /* التقسيم يُحسب مرة لكل K ويُعاد إرساله كما هو، وK لا يدور إلا إذا
         تغيّر الوارث نفسه: تدويره عند تقلّص الحاملين (انقطاعهم واحدًا واحدًا)
         كان يرسل bak بـkid جديد للوارث وpart بـkid جديد لحاملين مقطوعين لا
         يصلهم، فإذا رجع حامل بقيت حصته القديمة لا تطابق bak أبدًا واستحال
         الاستلام (مؤكد بمصفوفة v209). حصة B وحدها لا تفك شيئًا بلا A عند
         الوارث، فثباتها مع ثبات الوارث لا يضعف النموذج، والنسخة نفسها
         تتجدد كل مرة. kid يربط الحصص بنسختها فلا تُقبل حصة K سابق. */
      if (heir !== Kheir) { K = N.rawKey(); Kheir = heir; Kset = heir; Ksplit = N.splitHeir(K); Kkid = N.rid(12); }
      var snap = { code: R.code, gen: R.gen, keys: R.keys, seats: R.seats, sq: R.sq, inv: R.inv, invAt: R.invAt, S: S };
      holders.forEach(function (p) { sendTo(p, { t: "part", share: Ksplit.holder, kid: Kkid, pub: R.seats[heir].pub }); });
      N.importRaw(K).then(function (k) { return N.seal(k, snap, "bak"); }).then(function (e) { sendTo(heir, { t: "bak", e: e, share: Ksplit.heir, kid: Kkid }); });
    }

    function loop() {
      if (closed || hold) return;
      var now = Date.now(), gap = now - lastTick, prev = S.phase; lastTick = now;
      if (gap > 5000) { E.shift(S, gap); for (var g in seen) seen[g] += gap; cb.onWake && cb.onWake(gap); if (hold) return; }
      var ch = false;
      Object.keys(R.seats).forEach(function (pid) { if (pid === R.local) { if (E.setOnline(S, R.seats[pid].id, true, now)) ch = true; } else if (now - (seen[pid] || R.up) > OFF_MS && E.setOnline(S, R.seats[pid].id, false, seen[pid] || R.up)) ch = true; });
      if (E.tick(S, now)) ch = true;
      /* انقطاع يُكتشف بالليل ما يبثّ لحظتها (توقيته إعلان) — إلا لو تغيّرت
         المرحلة أو صار كل الأحياء غائبين (شريط الانتظار لازم يوصل). */
      var waiting = S.phase === "NIGHT" && !S.players.some(function (p) { return p.alive && p.on; });
      if (ch && S.phase === "NIGHT" && prev === "NIGHT" && !waiting) changed(prev, []);
      else if (ch) changed(prev); else if (now - lastSend > 4000) broadcast();
      if (dirty || now - bakAt > 6000) backup();
    }
    /* تدوير سرّ الدعوة (طرد): الباقون يستلمون السرّ الجديد في state على
       القناة القديمة ثم نبدّل القناة؛ المطرود بسرّه القديم لا يصل أصلاً. */
    function rotateInv() { R.inv = newInv(); R.invAt = Date.now();
      /* غرفة خادم السرّ الجديد تُجهَّز الآن: اعتمادها يسافر في state
         التدوير على القناة القديمة (بثّ عند جهوزه قبل التبديل) فينتقل
         الباقون للخادم الجديد مباشرة ولو الوسيط ساقطاً. فشلها = وسيط. */
      if (window.WshNet) WshNet.ns("maf").prepareChanServer(R.code, R.inv).then(function (c) {
        if (c && !closed) { broadcast(); cb.onChange && cb.onChange(S.phase); } });
      clearTimeout(invT); invT = setTimeout(function () { if (!closed) { connect(); broadcast(); } }, 1500); }
    function connect() {
      if (net) net.close();
      net = window.WshNet.ns("maf").host(R.code, { chan: R.inv, server: true, onMsg: onMsg, onStatus: function (s) { status = s; cb.onStatus && cb.onStatus(s); },
        onConflict: function () { if (S.players.length) return; R.code = newCode(); save(); connect(); cb.onChange && cb.onChange(S.phase); } });
      /* اعتماد الخادم يجهز بعد أول رسم QR غالباً: إعادة رسم ليحمل r/j */
      if (window.WshNet) WshNet.ns("maf").prepareChanServer(R.code, R.inv).then(function (c) {
        if (c && !closed) cb.onChange && cb.onChange(S.phase); });
      /* قناة بصمة للفحص فقط: سرّ الدعوة يدور عند الطرد، فالمضيف القديم
         العائد لا يعرف القناة الجديدة؛ فحص superseded يبقى على قناة
         البصمة الثابتة ولا يقبل منها انضمام ولا أفعال — إثبات sup مختوم بس. */
      if (!probeNet && print) probeNet = window.WshNet.ns("maf").host(R.code, { chan: print, /* بلا server: فحص بصمة على الوسيط فقط */ onStatus: function () {}, onMsg: function (pid, m) {
        if (closed || hold || !m || m.t !== "hi" || typeof m.pub !== "string" || m.pub.length >= 200 || typeof m.probe !== "string" || m.probe.length < 8 || m.probe.length >= 64) return;
        if (Date.now() - (probeAt[pid] || 0) < 2500) return; probeAt[pid] = Date.now();
        N.shared(R.keys, m.pub).then(function (kk) { return N.seal(kk, { t: "superseded", gen: R.gen, probe: m.probe }, "sup"); })
          .then(function (e) { if (!dead && probeNet) probeNet.send(pid, { t: "sup", e: e }); }).catch(function () {});
      } });
    }
    R.up = Date.now();
    N.finger(R.keys.pub).then(function (f) { print = f; connect(); cb.onChange && cb.onChange(S.phase); });
    save();
    var iv = setInterval(loop, 250);
    return {
      code: function () { return R.code; }, mode: R.mode, state: function () { return S; }, print: function () { return print; }, status: function () { return status; },
      invite: function () { return R.inv; },
      pub: function () { var v = E.pub(S, Date.now()); v.k = print; v.i = R.inv; v.code = R.code; return v; },
      act: function (m) { return act("@tv", m); },
      local: function (o) {
        var seat = R.seats[R.local]; if (hold) return;
        if (o.t === "join" && !seat) {
          var r = E.join(S, o.name, o.av, Date.now()); if (r.err) { cb.onLocal({ t: "err", m: r.err }); return; }
          R.seats[R.local] = { id: r.id, pub: o.pub }; S.host = r.id; changed(S.phase);
        } else if (!seat) cb.onLocal({ t: "nojoin" }); else if (o.t === "act") act(seat.id, o.m, R.local); else push(R.local);
      },
      setHold: function (v) { if (v === hold) return; hold = v; var n = Date.now(); if (v) holdAt = n; else { E.shift(S, n - holdAt); lastTick = n; for (var p in seen) seen[p] = n; } },
      /* عمليات مضيف خادم الغرف للوحة إدارة الغرفة: net الحالي دائماً
         (يتبدل عند تدوير الدعوة) فلا مقعد/وصلة قديمة تُستعمل. */
      hostOp: function (type, pid) { return !!(net && net.hostOp && net.hostOp(type, pid)); },
      hostOpReady: function () { return !!(net && net.hostOpReady && net.hostOpReady()); },
      serverSeat: function (pid) { return net && net.serverSeat ? net.serverSeat(pid) : null; },
      seatsList: function () {
        return Object.keys(R.seats).map(function (pid) {
          var id = R.seats[pid].id;
          var pl = S.players.filter(function (x) { return x.id === id; })[0] ||
            (S.wait || []).filter(function (x) { return x.id === id; })[0];
          /* مافيا: الإخراج من غرفة الانتظار/قائمة المنتظرين بس — لاعب
             بنص اللعبة ما ينطرد، فالزر معطّل قبل أي host:kick. */
          var inWait = (S.wait || []).some(function (x) { return x.id === id; });
          var canKick = pid !== R.local && (!S.wait || S.phase === "LOBBY" || inWait);
          return { pid: pid, id: id, name: pl ? pl.name : "لاعب",
            note: pid === R.local ? "أنت المضيف" : !canKick ? "بنص اللعبة — الإخراج بين الجولات"
              : pl && pl.on ? "متصل" : "غير متصل",
            kick: canKick, transfer: pid !== R.local };
        });
      },
      kickPlayer: function (pid) {
        var seat = R.seats[pid]; if (!seat || pid === R.local) return false;
        hostOpSkip = pid; /* اللوحة أرسلت host:kick قبل فعل اللعبة */
        var ok = act("@tv", { a: "kick", id: seat.id });
        hostOpSkip = null;
        return ok;
      },
      rotateInvite: function () { rotateInv(); broadcast(); cb.onChange && cb.onChange(S.phase); },
      notifyClosed: function () {
        Object.keys(R.seats).forEach(function (pid) { if (pid !== R.local) sendTo(pid, { t: "closed" }); });
        return new Promise(function (r) { setTimeout(r, 400); });
      },
      close: function (forget) {
        closed = true; clearInterval(iv);
        if (forget) { Object.keys(R.seats).forEach(function (p) { if (p !== R.local) sendTo(p, { t: "closed" }); }); drop(); }
        clearTimeout(invT); setTimeout(function () { dead = true; if (net) net.close(); if (probeNet) probeNet.close(); }, forget ? 700 : 0);
      }
    };
  }

  /* الإعدادات تنحفظ: غرفة جديدة تبدأ بآخر إعدادات */
  var SET = "maf_set_v1";
  function fresh() { var S = E.create(Date.now()); try { E.useSet(S, JSON.parse(localStorage.getItem(SET) || "null")); } catch (e) {} return S; }
  function keepSet(S) { try { localStorage.setItem(SET, JSON.stringify(S.set)); } catch (e) {} }
  function create(mode) { return N.newKeys().then(function (k) { return { v: 1, code: newCode(), gen: 1, mode: mode, keys: k, seats: {}, sq: {}, inv: newInv(), invAt: Date.now(), local: null, S: fresh(), at: Date.now() }; }); }
  /* رجوع بعد تحديث الصفحة: الوقت اللي راح ما ينحسب على اللاعبين */
  function resume(R) { var gap = Date.now() - (R.at || Date.now()); if (gap > 0) E.shift(R.S, gap); return R; }

  /* ---- جوال الوارث: يستلم اللعبة ---- */
  function takeover(code, me, bak, done, inv) { // me: {pid, priv, pub} · inv سرّ دعوة الغرفة لقناة النقل — done(R)
    var bakE = bak && bak.e ? bak.e : bak;
    var got = false, asked = {}, h = window.WshNet.ns("maf").host(code, { chan: inv, server: true, onMsg: function (pid, m) {
      if (got || !m) return;
      if (m.t === "part" && m.e && m.pub) N.shared(me, m.pub).then(function (k) { return N.open(k, m.e, "part"); }).then(function (o) {
        /* حصة حامل من نفس K فقط (kid) + حصة الوارث الأساسية: بلا أيٍّ منهما لا فك */
        if (!bak || !bak.share || !o.share || o.share.x !== 1 || !bak.kid || o.kid !== bak.kid) throw new Error("share");
        return N.importRaw(N.combineHeir(bak.share, o.share));
      }).then(function (k) { return N.open(k, bakE, "bak"); }).then(function (R) {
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
      var end = false, probe = N.rid(20), c = null;
      N.finger(hostPub).then(function (fp) { if (!end) start(fp); }).catch(function () { fin(false); });
      function start(fp) { c = window.WshNet.ns("maf").join(code, me.pid, { chan: fp, quiet: true, onMsg: function (m) {
        if (!m || m.t !== "sup" || !m.e) return;
        N.shared(me, hostPub).then(function (k) { return N.open(k, m.e, "sup"); }).then(function (o) {
          if (o && o.t === "superseded" && o.probe === probe && (o.gen || 0) > gen) fin(true);
        }).catch(function () {});
      }, onOpen: ask }); }
      function ask() { if (c && !end) c.send({ t: "hi", pub: me.pub, probe: probe }); }
      function fin(v) { if (end) return; end = true; clearInterval(iv); if (c) c.close(); ok(v); }
      var iv = setInterval(ask, 800); ask(); setTimeout(function () { fin(false); }, 4500);
    });
  }
  window.MAFIA_ROOM = { KEY: KEY, load: get, save: put, drop: drop, create: create, fresh: fresh, keepSet: keepSet, resume: resume, make: make, takeover: takeover, superseded: superseded };
})();
