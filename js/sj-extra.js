/* «سين جيم» الجديدة — اللي حول اللعب: إدارة الأسئلة والمشاركة، البلاغات، وغرفة جوال المقدم. يستدعيه js/sj-ui.js.
   الأسئلة المضافة تنحفظ بنفس مفتاح النسخة الحالية (sj_custom_v1) وبنفس الدرجات 200/400/600، فتشتغل بالنسختين. */
(function () {
  "use strict";
  window.SJ_EXTRA = function (X) { // X: {esc,get,put,K,D,C,custom(),setCustom(),cats(),cat(),paint(),toast(),modal(),state(),cmd(),key()}
    var esc = X.esc, C = X.C, PTS = [200, 400, 600], REP = "sj2_reports_v1", WHY = { a: "الإجابة غلط", q: "السؤال مو واضح", d: "مكرر", o: "شي ثاني" };
    var ed = { f: "mine", id: null, msg: "", arm: "", pack: "", packMsg: "" }, armT = 0;
    function $(id) { return document.getElementById(id); }
    function allQ() { return X.D.questions.concat(X.custom().q); }
    function gname(p) { return C.NAME[C.grade({ p: p })] || "؟"; }
    function lack(c) { return PTS.map(function (p) { var n = allQ().filter(function (q) { return q.c === c && +q.p === p; }).length; return n < 1 ? gname(p) : ""; }).filter(Boolean); }

    /* ---------- البلاغات (على هذا الجهاز بس، ما ترسل شي) ---------- */
    function reports() { var r = X.get(REP, []); return Array.isArray(r) ? r : []; }
    function report(q, why) { var r = reports().filter(function (x) { return x.id !== q.id; }); r.push({ id: q.id, c: q.c, q: q.q, a: q.a, why: WHY[why] || WHY.o, at: Date.now() }); X.put(REP, r.slice(-300)); }
    function reported(id) { return reports().some(function (x) { return x.id === id; }); }

    /* ---------- إدارة الأسئلة ---------- */
    function editor() {
      var cu = X.custom(), cats = X.cats(), mine = {}, one = null, list, rv = C.needsReview(allQ()), rp = reports();
      cu.q.forEach(function (q) { mine[q.id] = 1; if (q.id === ed.id) one = q; });
      if (ed.f === "review" && !rv.length) ed.f = "mine";
      list = ed.f === "mine" ? cu.q : ed.f === "rep" ? rp : ed.f === "review" ? rv : allQ().filter(function (q) { return q.c === ed.f; });
      var opt = function (v, t, on) { return '<option value="' + esc(v) + '"' + (on ? " selected" : "") + ">" + esc(t) + "</option>"; };
      var rows = list.map(function (q) {
        var g = C.grade(q);
        return '<div class="s2-row"><p><small>' + esc(X.cat(q.c).name) + (q.why ? " · 🚩 " + esc(q.why) : g ? " · " + g + " " + C.NAME[g] : " · ناقصه مستوى") + "</small>" + esc(q.q) + "<b>" + esc(q.a) + "</b></p>" +
          (ed.f === "rep" ? '<button type="button" class="s2-s" data-a="unrep" data-v="' + esc(q.id) + '">✔ انحل</button>' : mine[q.id] ? '<button type="button" class="s2-s" data-a="edit" data-v="' + esc(q.id) + '">✏️ عدّل</button><button type="button" class="s2-s bad" data-a="delq" data-v="' + esc(q.id) + '">' + (ed.arm === q.id ? "تأكيد الحذف" : "احذف") + "</button>" : "") + "</div>";
      }).join("");
      return '<div class="s2-sheet"><h2>إدارة الأسئلة</h2>' + (ed.msg ? '<p class="s2-msg" role="status">' + esc(ed.msg) + "</p>" : "") +
        '<div class="s2-form"><label>الفئة<select id="ed-c">' + cats.map(function (c) { return opt(c.id, c.name, one ? one.c === c.id : ed.f === c.id); }).join("") + '</select></label><label>الدرجة<select id="ed-p">' + PTS.map(function (p) { return opt(p, C.grade({ p: p }) + " " + gname(p), one && +one.p === p); }).join("") + "</select></label>" +
        '<label class="w">السؤال<input type="text" id="ed-q" maxlength="200" value="' + esc(one ? one.q : "") + '"></label><label class="w">الجواب<input type="text" id="ed-a" maxlength="80" value="' + esc(one ? one.a : "") + '"></label>' +
        '<button type="button" class="s2-cta sm" data-a="saveq">' + (one ? "احفظ التعديل" : "أضف السؤال") + "</button>" + (one ? '<button type="button" class="s2-s" data-a="edit" data-v="">إلغاء</button>' : "") + "</div>" +
        '<div class="s2-form"><label class="w">فئة جديدة<input type="text" id="nc-n" maxlength="26" placeholder="اسم الفئة"></label><label>الرمز<input type="text" id="nc-i" maxlength="4" value="📚"></label><button type="button" class="s2-s" data-a="addcat">＋ أضف الفئة</button></div>' +
        '<div class="s2-more"><button type="button" class="s2-s" data-a="share"' + (cu.q.length || cu.cats.length ? "" : " disabled") + '>📤 شارك أسئلتكم</button><button type="button" class="s2-s" data-a="import">📥 أضف حزمة</button><button type="button" class="s2-s" data-a="resetused">' + (ed.arm === "used" ? "اضغط مرة ثانية للتأكيد" : "♻️ صفّر سجل الأسئلة الملعوبة") + "</button></div>" +
        '<label class="s2-show">اعرض <select id="ed-f">' + opt("mine", "أسئلتكم (" + cu.q.length + ")", ed.f === "mine") + opt("rep", "البلاغات (" + rp.length + ")", ed.f === "rep") + (rv.length ? opt("review", "تحتاج مراجعة (" + rv.length + ")", ed.f === "review") : "") + cats.map(function (c) { return opt(c.id, c.name, ed.f === c.id); }).join("") + "</select></label>" +
        (ed.f === "rep" && rp.length ? '<button type="button" class="s2-s" data-a="copyrep">📋 انسخ البلاغات</button>' : "") + '<div class="s2-rows">' + (rows || "<p>" + (ed.f === "rep" ? "ما فيه بلاغات." : "ما أضفتوا أسئلة للحين.") + "</p>") + "</div></div>";
    }
    function arm(k, t) { ed.arm = k; clearTimeout(armT); armT = setTimeout(function () { ed.arm = ""; if (X.view() === "editor") keep(); }, t); }
    /* رسم بدون ما يضيع اللي مكتوب بالخانات */
    function keep() { var v = {}; ["ed-c", "ed-p", "ed-q", "ed-a", "nc-n", "nc-i"].forEach(function (k) { if ($(k)) v[k] = $(k).value; }); X.paint(); Object.keys(v).forEach(function (k) { if ($(k)) $(k).value = v[k]; }); }
    function saveQ() {
      var cu = X.custom(), c = $("ed-c").value, p = +$("ed-p").value, q = $("ed-q").value.trim(), a = $("ed-a").value.trim(), miss;
      if (!q || !a) { ed.msg = "اكتبوا السؤال والجواب."; keep(); return; }
      if (allQ().some(function (x) { return x.id !== ed.id && C.norm(x.q) === C.norm(q) && x.c === c; })) { ed.msg = "هذا السؤال موجود."; keep(); return; }
      if (ed.id) cu.q.forEach(function (x) { if (x.id === ed.id) { x.c = c; x.p = p; x.q = q; x.a = a; } }); else cu.q.push({ id: "u" + Date.now().toString(36) + Math.floor(Math.random() * 99), c: c, p: p, q: q, a: a });
      ed.id = null; ed.f = "mine"; X.setCustom(cu); miss = lack(c); ed.msg = "انحفظ." + (miss.length ? " باقي على الفئة أسئلة: " + miss.join("، ") + "." : ""); X.paint();
    }
    function addCat() {
      var cu = X.custom(), n = $("nc-n").value.trim(), i = $("nc-i").value.trim() || "📚";
      if (!n) ed.msg = "اكتبوا اسم الفئة."; else if (X.cats().some(function (c) { return c.name === n; })) ed.msg = "اسم الفئة موجود.";
      else { cu.cats.push({ id: "c" + Date.now().toString(36), name: n, icon: i.slice(0, 4) }); X.setCustom(cu); ed.msg = "انضافت الفئة. تحتاج سؤال سهل ومتوسط وصعب للعبة السريعة، وسؤالين من كل درجة للكاملة."; }
      keep();
    }

    /* ---------- حزم الأسئلة: نفس صيغة النسخة الحالية (#pack=) ---------- */
    function packLink() {
      var cu = X.custom(), j = JSON.stringify({ v: 1, cats: cu.cats.map(function (c) { return { id: c.id, name: c.name, icon: c.icon }; }), q: cu.q.map(function (x) { return { c: x.c, p: x.p, q: x.q, a: x.a }; }) });
      return location.href.split("#")[0].split("?")[0] + "#pack=" + btoa(unescape(encodeURIComponent(j))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    function importPack(txt) {
      var o, s = String(txt || "").trim(), m = s.match(/#pack=([A-Za-z0-9_-]+)/); if (m) s = m[1];
      try { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; o = JSON.parse(decodeURIComponent(escape(atob(s)))); if (!o || !Array.isArray(o.q)) throw 0; } catch (e) { ed.packMsg = "الرابط ناقص أو غلط. انسخوه كامل."; return false; }
      var cu = X.custom(), known = {}, have = {}, nc = 0, nq = 0; X.cats().forEach(function (c) { known[c.id] = 1; }); allQ().forEach(function (q) { have[q.q.trim()] = 1; });
      (Array.isArray(o.cats) ? o.cats : []).forEach(function (c) { if (c && typeof c.id === "string" && typeof c.name === "string" && !known[c.id]) { cu.cats.push({ id: c.id.slice(0, 30), name: c.name.slice(0, 26), icon: String(c.icon || "📚").slice(0, 4) }); known[c.id.slice(0, 30)] = 1; nc++; } });
      o.q.forEach(function (x) { if (!x || typeof x.q !== "string" || typeof x.a !== "string" || !known[x.c] || PTS.indexOf(+x.p) < 0) return; var q = x.q.trim().slice(0, 200), a = x.a.trim().slice(0, 80); if (!q || !a || have[q]) return; cu.q.push({ id: "u" + Date.now().toString(36) + Math.floor(Math.random() * 1e6), c: x.c, p: +x.p, q: q, a: a }); have[q] = 1; nq++; });
      X.setCustom(cu); ed.f = "mine"; ed.packMsg = ""; ed.msg = "انضاف " + nq + " سؤال" + (nc ? " و" + nc + " فئة" : "") + "."; return true;
    }
    function copy(txt, el) { try { if (el) el.select(); document.execCommand("copy"); } catch (e) {} if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(function () {}); X.toast("انتسخ"); }

    /* ---------- غرفة جوال المقدم: جوال واحد يتحكم، والإجابة ما تنرسل له إلا بعد الكشف ---------- */
    var Net = window.WshNet, room = null, net = null, st = "connecting", roster = {}, blocked = {}, showPres = false;
    function newCode() { return "9" + String(10000 + Math.floor(Math.random() * 90000)); }
    function count() { return Object.keys(roster).length; }
    var roomKey = null, rejectNote = "";
    function netText() { return ({ online: "🟢 الغرفة جاهزة", connecting: "🟡 نجهّز الغرفة… تأكدوا من النت", reconnecting: "🟡 انقطع الاتصال — جاري إعادة الاتصال…", offline: "🔴 لا يوجد إنترنت — انقطع الاتصال، جاري المحاولة", local: "🔵 وضع محلي" }[st] || "🟡 …") + " · " + Net.encLabel(roomKey) + (count() ? " · الجوال متصل" : "") + (rejectNote ? " " + rejectNote : ""); }
    function netPaint() { var el = $("s2-net"); if (el) el.textContent = netText(); }
    function startNet() {
      if (net || !Net) return; if (!room) { room = X.get(X.K.room, null) || newCode(); X.put(X.K.room, room); }
      if (!roomKey) roomKey = Net.storedKey("sj_roomkey_v1"); // E2EE: مشترك مع النسخة القديمة، في fragment QR فقط
      net = Net.host(room, { key: roomKey, onMsg: onPhone, onStatus: function (s) { st = s; netPaint(); },
        onReject: function (r) { rejectNote = r.reason === "plain" ? "⚠️ رسالة غير مشفرة انرفضت — صاحبها دخل بالرمز فقط؛ يمسح QR." : "⚠️ رسالة بمفتاح خاطئ انرفضت — يمسح QR الحالي."; netPaint(); },
        onConflict: function () { if (Object.keys(roster).length) return; room = newCode(); X.put(X.K.room, room); roomKey = Net.storedKey("sj_roomkey_v1", true); roster = {}; try { net.close(); } catch (e) {} net = null; startNet(); if (X.modal() === "qr") X.modal("qr"); } });
    }
    function url() {
      var q = new URLSearchParams(location.search), b = location.origin && location.origin !== "null" ? location.origin + location.pathname : location.href.split("?")[0].split("#")[0];
      return Net.withHs(Net.invite(b + "?room=" + room + "&v=2" + (q.get("local") ? "&local=1" : ""), roomKey), Net.presenterSecret("sj_presenter_v1"));
    }
    if (Net && Net.identityReady) Net.identityReady.then(function () { if (X.modal() === "qr") X.modal("qr"); }); // QR يحمل بصمة المضيف متى جهزت الهوية
    function qr(t) { try { var q = window.qrcode(0, "M"); q.addData(t); q.make(); return q.createSvgTag({ cellSize: 6, margin: 24, scalable: true }); } catch (e) { return ""; } }
    function send(pid, m) { try { net.send(pid, m); } catch (e) {} }
    function push() { if (net && count()) { var v = X.state(); Object.keys(roster).forEach(function (p) { send(p, v); }); } }
    function onPhone(pid, m) {
      if (!m || !m.t) return; var now = Date.now(); Object.keys(roster).forEach(function (k) { if (now - roster[k] > 15000) delete roster[k]; });
      if (m.t === "hello" || m.t === "ping") {
        if (!Net.secretEq(String(m.hs || ""), Net.presenterSecret("sj_presenter_v1"))) { send(pid, { t: "taken", kicked: false, secret: true }); return; }
        if (blocked[pid] || Object.keys(roster).some(function (k) { return k !== pid; })) { send(pid, { t: "taken", kicked: !!blocked[pid] }); return; }
        roster[pid] = now; send(pid, X.state()); netPaint(); return;
      }
      if (!roster[pid]) { send(pid, { t: "who" }); return; }
      if (m.t === "cmd" && m.k === X.key()) X.cmd(m); // k = الشاشة اللي ضغط عليها؛ ضغطة متأخرة أو مكررة ما تنحسب
    }

    function modal(k) {
      if (k === "qr") { startNet(); var u = url(); return '<h2>📱 جوال المقدم</h2>' +
        (showPres ? '<div class="s2-qr">' + qr(u) + '</div><p>⚠️ هذا الرمز فيه سرّ المقدم: أي من يصوّره أو يمسحه يصير مقدماً ويشوف الإجابات. أظهره لحظة المسح بس، واخفه فوراً.</p><div class="s2-more"><button type="button" class="s2-s" data-a="hidepres">🙈 اخفِ الرمز</button></div>'
          : '<p>رمز المقدم مخفي: فيه سرّ دوره، وأي من يصوّره من الشاشة يقدر يتحكم. أظهره لحظة مسح جوال المقدم بس.</p><div class="s2-more"><button type="button" class="s2-cta sm" data-a="showpres">👁 أظهر رمز المقدم للمسح</button></div>') +
        '<p id="s2-net">' + netText() + '</p><p>اختياري. جوال واحد يختار الأسئلة ويحسب النقاط، والإجابة تطلع له بعد الكشف مثل الشاشة.</p><div class="s2-more"><button type="button" class="s2-cta sm" data-a="close" data-f>تم</button>' + (count() ? '<button type="button" class="s2-s" data-a="kick">🔌 افصل الجوال</button>' : "") + "</div>"; }
      if (k === "share") return '<h2>📤 شارك أسئلتكم</h2><p>أرسلوا الرابط، واللي يفتحه تنضاف أسئلتكم عنده.</p><textarea id="pk-out" readonly rows="4">' + esc(packLink()) + '</textarea><div class="s2-more"><button type="button" class="s2-cta sm" data-a="copypack" data-f>انسخ الرابط</button><button type="button" class="s2-s" data-a="close">إغلاق</button></div>';
      if (k === "import") return '<h2>📥 أضف حزمة أسئلة</h2><p>الصقوا الرابط اللي وصلكم.</p><textarea id="pk-in" rows="4">' + esc(ed.pack) + "</textarea>" + (ed.packMsg ? '<p class="s2-msg" role="alert">' + esc(ed.packMsg) + "</p>" : "") + '<div class="s2-more"><button type="button" class="s2-cta sm" data-a="dopack" data-f>أضف</button><button type="button" class="s2-s" data-a="close">إلغاء</button></div>';
      if (k === "report") return '<h2>🚩 وش المشكلة بالسؤال؟</h2><div class="s2-more">' + Object.keys(WHY).map(function (w, i) { return '<button type="button" class="s2-s" data-a="report" data-v="' + w + '"' + (i ? "" : " data-f") + ">" + WHY[w] + "</button>"; }).join("") + '</div><p>ينحفظ على هذا الجهاز، وتلقونه في «إدارة الأسئلة».</p><button type="button" class="s2-s" data-a="close">إلغاء</button>';
      return "";
    }
    function act(a, v) {
      switch (a) {
        case "saveq": saveQ(); return true;
        case "edit": ed.id = v || null; ed.msg = ""; X.paint(); var i = $("ed-q"); if (v && i) i.focus(); return true;
        case "delq": if (ed.arm === v) { var cu = X.custom(); cu.q = cu.q.filter(function (x) { return x.id !== v; }); ed.arm = ""; if (ed.id === v) ed.id = null; X.setCustom(cu); ed.msg = "انحذف السؤال."; } else arm(v, 3000); keep(); return true;
        case "addcat": addCat(); return true;
        case "resetused": if (ed.arm === "used") { X.put(X.K.used, {}); ed.arm = ""; ed.msg = "تصفّر السجل، وكل الأسئلة رجعت جديدة."; } else arm("used", 4000); keep(); return true;
        case "unrep": X.put(REP, reports().filter(function (x) { return x.id !== v; })); keep(); return true;
        case "copyrep": copy(reports().map(function (r) { return [r.id, X.cat(r.c).name, r.why, r.q, r.a].join(" | "); }).join("\n")); return true;
        case "showpres": showPres = true; X.modal("qr"); return true;
        case "hidepres": showPres = false; X.modal("qr"); return true;
        case "share": case "import": case "qr": ed.packMsg = ""; if (a === "qr") showPres = false; X.modal(a); return true;
        case "copypack": copy($("pk-out").value, $("pk-out")); return true;
        case "dopack": ed.pack = $("pk-in").value; if (importPack(ed.pack)) { ed.pack = ""; X.modal(""); X.paint(); } else X.modal("import"); return true;
        case "kick": Net.presenterSecret("sj_presenter_v1", true); Object.keys(roster).forEach(function (k) { blocked[k] = 1; send(k, { t: "taken", kicked: true }); delete roster[k]; }); X.modal("qr"); return true;
      }
      return false;
    }
    document.addEventListener("change", function (e) { if (e.target.id === "ed-f") { ed.f = e.target.value; ed.msg = ""; X.paint(); var s = $("ed-f"); if (s) s.focus(); } });
    var api = { editor: editor, modal: modal, act: act, push: push, startNet: startNet, report: report, reported: reported, open: function () { ed.msg = ""; ed.id = null; }, pack: function (h) { ed.pack = h; }, roster: function () { return count(); } };
    try { if (X.get(X.K.room, null) && Net) startNet(); } catch (e) {} // نفس القديمة: لو انربط جوال قبل، الغرفة ترجع بعد التحديث
    return api;
  };
})();
