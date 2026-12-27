/* واجهة وضع المباراة الكاملة: شاشة مضيف/حكم + جوالات اللاعبين + جهاز واحد احتياطي.
 * الحالة والمحرك عند المضيف (js/makrak-match.js)، والجوالات ترسل أفعالاً وتستقبل
 * عرضاً محجوب الأسرار عبر WshNet المشفّرة طرف-لطرف (المفتاح في fragment رابط الدعوة). */
(function () {
  "use strict";
  var U = window.ALAAB_UTIL; /* esc/shuffle/qr/toast/tone المشتركة */
  var app = document.getElementById("mkApp");
  var params = new URLSearchParams(location.search);
  var roomKey = window.WshNet ? window.WshNet.keyFromHash() : null;
  var inviteFp = window.WshNet ? window.WshNet.fpFromHash() : null;

  /* دمج المحتوى: بيانات المباراة + تفضيلات MK_PERSONAL + كلمات «برا السالفة» للشفرة */
  var DATA = Object.assign({}, window.MK_MATCH);
  DATA.prefs = (window.MK_PERSONAL || []).concat(DATA.prefs || []);
  if (window.BR_BANK) DATA.codeWords = DATA.codeWords.concat(window.BR_BANK.map(function (x) { return x.w; }).filter(function (w) { return w.indexOf(" ") < 0; }));
  /* توحيد خانات الشفرة مع بنك الجوالات (shafra-words: ١٦٠٥ كلمات في ٥ حزم) بدل الاقتصار على ٢٤٠ */
  if (window.SHAFRA_WORDS && window.SHAFRA_WORDS.packs) DATA.codeWords = DATA.codeWords.concat(window.SHAFRA_WORDS.pool(Object.keys(window.SHAFRA_WORDS.packs)));
  /* مجموعات قرب المعنى للمحرك: لا شمس+قمر بلوحة وحدة ولا مرادف تلميحاً لهدفه */
  if (window.SHAFRA_WORDS && window.SHAFRA_WORDS.syn) DATA.codeSyn = window.SHAFRA_WORDS.syn;
  /* إزالة تكرار كلمات الشفرة عند بناء القائمة (حرفياً وبصيغة «ال»/ة/ى) حتى لا تظهر كلمة بخانتين */
  if (window.MakrakMatch && window.MakrakMatch.dedupeWords) DATA.codeWords = window.MakrakMatch.dedupeWords(DATA.codeWords);

  var mode = "home"; // home | host | phone | solo
  var engine = null, net = null, code = "", myPid = null, myName = "";
  var view = null, viewAt = 0, lastSig = "", connState = "connecting", rejectNote = "";
  /* لحظة وصول العرض بساعة هذا الجهاز: المؤقت يُحسب من leftMs المضيف ناقص
     ما مرّ منذ الوصول، لا من deadline المضيف ناقص ساعة الجوال (انحراف ساعة) */
  function setView(v) { view = v; viewAt = Date.now(); }
  var ackNote = "", pendingAck = null, joinAt = 0; // تنبيه رفض/غياب تأكيد يظهر للاعب ولا يضيع مع إعادة الرسم
  var distDraft = null, clueDraft = null, inputDrafts = {}; // مسودات حقول بمفتاح الفاعل: لا تضيع بالتبديل ولا تتسرب لغيره // حالة عدّادات التوزيع واختيار كلمة الشفرة عبر إعادة الرسم
  var actingAs = "host", soloCover = null; // solo: من يمسك الجهاز الآن + غطاء تمرير قبل كشف شاشة أي فاعل
  /* لعبة منفردة من الكتالوج: makrak.html?game=who&rounds=3 — نفس المحرك بجولات من لعبة وحدة */
  var ONLY = (window.MakrakMatch ? window.MakrakMatch.GAMES : []).filter(function (g) { return g.id === params.get("game"); })[0] || null;
  var ROUNDS = Math.max(1, Math.min(9, parseInt(params.get("rounds"), 10) || 3));
  function teamNames() { // بطولة ألعاب/«مين بيلعب؟» بفريقين: نفس الأسماء حتى تنتقل النتيجة
    var ft = window.MAJLIS_FAM_TEAMS && MAJLIS_FAM_TEAMS();
    var who = !ft && window.MAJLIS_WHO && MAJLIS_WHO();
    var names = ft || (who && who.kind === "teams" ? who.names : null);
    return names && names.length === 2 ? names.slice() : null;
  }
  function engineOpts() { var o = ONLY ? { only: ONLY.id, rounds: ROUNDS } : {}; var tn = teamNames(); if (tn) o.teamNames = tn; return o; } // rounds = جولات داخلية بلعبة واحدة
  var matchUid = Date.now();
  if (ONLY) document.title = ONLY.name;
  var BADGAME = params.get("game") && !ONLY ? params.get("game") : null; // معرّف خاطئ: تنبيه لا فتح صامت للمباراة الكاملة
  var soloNames = ["لاعب ١", "لاعب ٢", "لاعبة ٣", "لاعبة ٤"];

  function esc(s) { return U.esc(s); } /* ALAAB_UTIL */
  var AR_N = function (n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); };
  function howText(meta) { // الشرح يوافق عدد الجولات الفعلي: منفردة من الكتالوج غير كاملة ١١
    if (!ONLY || !meta) return meta ? meta.how : "";
    var r = AR_N(ROUNDS), need = AR_N(Math.floor(ROUNDS / 2) + 1), h = meta.how;
    return h.replace("٤ مواضيع", r + " مواضيع").replace("٥ جولات ثقة", r + " جولات ثقة")
      .replace("٤ أسئلة", r + " أسئلة").replace("٣ ألغاز", r + " ألغاز")
      .replace("٣ جولات بكشف", r + " جولات بكشف")
      .replace("أول فريق يكسب جولتين", "أول فريق يكسب " + need + " جولات")
      .replace("نحو الهدف (٣)", "نحو الهدف (" + r + ")")
      .replace("كل فريق له ٩٠ ثانية", ROUNDS + " جولات، وكل فريق له ٩٠ ثانية بالدور")
      .replace("٧٥ ثانية لكل فريق", r + " جولات و٧٥ ثانية لكل فريق بالدور")
      .replace("الجولة الأخيرة ×٢", ROUNDS === 1 ? "الجولة الوحيدة بلا مضاعفة" : "الجولة الأخيرة ×٢")
      .replace("الحكم يقبل أو يرفض التخمين.", "الحكم يقبل أو يرفض التخمين. الفرق لازم تكون متوازنة (فرق لاعب واحد بالكثير) لأن الجرس لأي عضو.")
      .replace("أو الأكثر عند انتهاء الوقت.", "أو الأكثر عند انتهاء الوقت. هنا " + r + " جولات لوحات (١٥٠ ثانية للوحة) يحسمها مجموع الجولات، وحسم مبكر إذا صار اللحاق مستحيلاً.");
  }
  /*RESULTS-2.05-BEGIN قواعد نتائج موحّدة (مكرك/لمّة/وش الصح/سين جيم):
     صفر الكل أو لا جولة محسوبة = لا فائز ولا ميدالية؛ تعادل إيجابي = فوز مشترك أو حسم؛
     مراكز تنافسية: المتساوون نفس المركز والميدالية والتالي يتخطى (١،١،٣ / ١،٢،٢،٤)؛
     ميدالية لمركز ≤٣ وبنقاط موجبة فقط؛ فائز كسر التعادل أول والمتعادلون معه ثانٍ. */
  function resPlaces(rows, val, winKey, key) {
    return rows.map(function (x) {
      var better = 0, xw = winKey != null && key(x) === winKey;
      rows.forEach(function (y) {
        if (y === x) return;
        var yw = winKey != null && key(y) === winKey;
        if (yw && !xw) better++;
        else if (yw === xw && val(y) > val(x)) better++;
      });
      return better + 1;
    });
  }
  function resMedal(rank, val) { return val > 0 && rank <= 3 ? ["🥇", "🥈", "🥉"][rank - 1] : ""; }
  function resKind(topVal, leaders, counted) { if (!counted || !(topVal > 0)) return "none"; return leaders > 1 ? "tie" : "win"; }
  /*RESULTS-2.05-END*/
  var adjUiSeq = 0, adjClickAt = {}; // معرّف لكل زر تعديل + حارس نقر مزدوج بالواجهة (المحرك يحرس أيضاً)
  if (window.WshNet && window.WshNet.identityReady) window.WshNet.identityReady.then(function () { if (mode === "host" && view) render(view, true); }); // QR يحمل بصمة المضيف متى جهزت الهوية
  function qrSvg(text) { return U.qrSvg(text, 6, 24); }
  function pname(v, pid) {
    for (var t = 0; t < 2; t++) { var p = v.teams[t].players.filter(function (x) { return x.pid === pid; })[0]; if (p) return p.name; }
    return "لاعب";
  }
  function canRole(v, designated, pid) { // صاحب الدور المعلن، أو زميله إذا انقطع (نفس قاعدة المحرك)
    if (!designated || pid === designated) return true;
    var d = null; v.teams.forEach(function (tm) { tm.players.forEach(function (x) { if (x.pid === designated) d = x; }); });
    return !d || d.online === false;
  }
  function btn(label, act, cls) {
    return '<button type="button" class="mk-btn ' + (cls || "") + '" data-act="' + esc(JSON.stringify(act)) + '">' + label + "</button>";
  }
  function inputBtn(label, act, inputId, cls) {
    return '<button type="button" class="mk-btn ' + (cls || "") + '" data-act="' + esc(JSON.stringify(act)) + '" data-input="' + inputId + '">' + label + "</button>";
  }
  function textForm(id, placeholder, label, act) {
    return '<div class="mk-row"><input class="mk-in" id="' + id + '" maxlength="80" placeholder="' + esc(placeholder) + '" style="flex:1;min-width:180px">' +
      inputBtn(label, act, id) + "</div>";
  }

  /* ---------- إرسال الأفعال ---------- */
  function send(act) {
    if (act && act.t === "rematch") { matchUid = Date.now(); distDraft = null; clueDraft = null; inputDrafts = {}; }
    if (mode === "host") {
      var rh = engine.act({ role: "host" }, act);
      if (!rh.ok) flash(rh.err || "رفض المحرك هذا الفعل"); else ackNote = "";
      syncHost();
    } else if (mode === "solo") {
      var actor = actingAs === "host" ? { role: "host" } : { role: "player", pid: actingAs };
      var r = engine.act(actor, act);
      if (!r.ok) flash(r.err || "رفض المحرك هذا الفعل"); else ackNote = "";
      renderSolo();
    } else if (net) { pendingAck = { t: act.t, at: Date.now() }; net.send({ t: "act", act: act }); }
  }
  function flash(m) {
    ackNote = m;
    var el = document.getElementById("mkAlert");
    if (el) { el.textContent = "⚠️ " + m; el.style.display = ""; }
    var f = document.getElementById("mkFlash"); if (f) f.textContent = "⚠️ " + m;
  }
  function ackBanner() {
    return '<p class="mk-alert" id="mkAlert" role="alert"' + (ackNote ? "" : ' style="display:none"') + ">" +
      (ackNote ? "⚠️ " + esc(ackNote) : "") + "</p>";
  }
  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]"); if (!b) return;
    var act; try { act = JSON.parse(b.dataset.act); } catch (err) { return; }
    if (b.dataset.input) { var inp = document.getElementById(b.dataset.input); act.text = inp ? inp.value.trim() : ""; if (!act.text) { flash("اكتب شيئاً أولاً"); return; } delete inputDrafts[actingAs + ":" + b.dataset.input]; }
    if (act.t === "_distSubmit") { // توزيع/توقع: قراءة العدّادات مع تحقق قبل الإرسال
      var vals = [0, 1, 2].map(function (i) { var el = document.getElementById("dist" + i); return el ? +(el.dataset.val != null ? el.dataset.val : el.textContent) : 0; });
      var lo = act.kind === "distribute" ? 1 : 0, hi = act.kind === "distribute" ? 6 : 10;
      if (vals.some(function (x) { return x < lo || x > hi; })) {
        flash(act.kind === "distribute" ? "كل صندوق في التوزيع من ١ إلى ٦ — عدّل العدّادات" : "كل صندوق في التوقع من ٠ إلى ١٠");
        return;
      }
      var sum = vals.reduce(function (s, x) { return s + x; }, 0);
      if (sum !== 10) { flash("المجموع " + sum + " — لازم يكون ١٠ بالضبط"); return; }
      ackNote = ""; send({ t: act.kind, values: vals }); return;
    }
    if (act.t === "_step") { // عدّادات «وزّع» فقط: قيمة + توكنات مرئية + مجموع حيّ
      var mn = act.min != null ? act.min : 0, mx = act.max != null ? act.max : 10;
      var arN = function (n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); };
      var cur = [0, 1, 2].map(function (i) { var x = document.getElementById("dist" + i); return x ? +(x.dataset.val != null ? x.dataset.val : x.textContent) : 0; });
      cur[act.i] = Math.max(mn, Math.min(mx, cur[act.i] + act.d)); // الموزّع لا يصل ٠ ولا ٧ أصلاً
      var el2 = document.getElementById("dist" + act.i);
      if (el2) { el2.dataset.val = cur[act.i]; el2.textContent = arN(cur[act.i]); }
      var pipsEl = document.getElementById("distPips" + act.i);
      if (pipsEl) { var ph = ""; for (var pi = 0; pi < mx; pi++) ph += '<i class="' + (pi < cur[act.i] ? "" : "off") + '"></i>'; pipsEl.innerHTML = ph; }
      app.querySelectorAll("[data-stepbtn]").forEach(function (b) {
        var bi = +b.dataset.stepbtn, bd = +b.dataset.stepd;
        b.disabled = bd < 0 ? cur[bi] <= mn : cur[bi] >= mx;
      });
      distDraft = { key: act.key, vals: cur }; // تُحفظ عبر إعادة الرسم
      var s2 = cur.reduce(function (s, x) { return s + x; }, 0);
      var sumEl = document.getElementById("distSum");
      if (sumEl) {
        sumEl.className = "mkd-sum " + (s2 === 10 ? "ok" : "bad");
        sumEl.innerHTML = '<span class="pill">' + (s2 === 10 ? "✅ المجموع ١٠ — جاهز للقفل" :
          s2 < 10 ? "باقي " + arN(10 - s2) + " توكنات توزّعها (المجموع " + arN(s2) + " / ١٠)" :
          "زايد " + arN(s2 - 10) + " — نقصّها (المجموع " + arN(s2) + " / ١٠)") + "</span>";
      }
      var lockBtn = document.getElementById("distLock"); if (lockBtn) lockBtn.disabled = s2 !== 10;
      return;
    }
    if (act.t === "_actingBack") { soloCover = null; if (engine) engine.act({ role: "host" }, { t: "coverRelease" }); renderSolo(); return; }
    if (act.t === "_acting") { if (act.pid !== actingAs) { captureDrafts(); soloCover = act.pid; if (engine) engine.act({ role: "host" }, { t: "coverHold" }); renderSolo(); } return; }
    if (act.t === "_actingGo") { actingAs = soloCover || actingAs; soloCover = null; if (engine) engine.act({ role: "host" }, { t: "coverRelease" }); lastSig = ""; renderSolo(); return; }
    if (act.t === "_hostJudge" && mode === "solo") { var rj2 = engine.act({ role: "host" }, { t: "judge", accept: act.accept }); if (!rj2.ok) flash(rj2.err || "رفض المحرك هذا الفعل"); else ackNote = ""; renderSolo(); return; }
    if (act.t === "_hostAct" && mode === "solo") { var ra2 = engine.act({ role: "host" }, act.inner); if (!ra2.ok) flash(ra2.err || "رفض المحرك هذا الفعل"); else ackNote = ""; renderSolo(); return; }
    if (act.t === "_clueWord") { // اختيار كلمة الشفرة قبل كتابة التلميح (يُحفظ عبر إعادة الرسم)
      clueDraft = { key: act.key, word: act.word };
      app.querySelectorAll("[data-clueword]").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
      b.setAttribute("aria-pressed", "true"); b.dataset.clueword = act.word;
      var sendBtn = document.getElementById("clueSend");
      if (sendBtn) sendBtn.dataset.act = JSON.stringify({ t: "clue", word: act.word });
      return;
    }
    if (act.t === "adjust" || act.t === "adjustUndo") { // نقر مزدوج: الثانية تُبتلع هنا قبل ما توصل المحرك
      var gk = act.t === "adjust" ? "a" + act.team + ":" + act.delta : "u" + (act.adjId || "");
      var gnow = Date.now();
      if (adjClickAt[gk] && gnow - adjClickAt[gk] < 700) { flash("انحسبت مرة وحدة — النقر المزدوج ما يكرّرها"); return; }
      adjClickAt[gk] = gnow;
    }
    send(act);
  });
  app.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.classList && e.target.classList.contains("mk-in")) {
      var b = e.target.parentElement && e.target.parentElement.querySelector("[data-input]");
      if (b) b.click();
    }
  });

  /* ---------- الرئيسية ---------- */
  function home() {
    mode = "home";
    var room = params.get("room") || "";
    app.innerHTML =
      (BADGAME ? '<p class="mk-alert" role="alert">⚠️ ما لقينا لعبة بهذا الرابط («' + esc(BADGAME) + '») — اختاروا من الكتالوج، أو العبوا المباراة الكاملة تحت.</p>' : "") +
      '<p class="mk-kicker">' + (ONLY ? "🏟️ مباراة قصيرة " + ROUNDS + " جولات · حكم وجوالات أو جهاز واحد" : "🏟️ مباراة فرق · ١١ لعبة · حكم وجوالات") + '</p>' +
      '<h1 class="mk-title"><span>' + (ONLY ? ONLY.icon + " " + esc(ONLY.name) : "مباراة كاملة") + '</span></h1>' +
      '<p class="mk-sub mk-big">' + (ONLY ? esc(howText(ONLY)) + " هذي محطة وحدة من طريق «مباراة كاملة» (١١ لعبة): هنا تلعبونها وحدها " + ROUNDS + " جولات داخلية بين فريقين (٢ ضد ٢) والفائز بها يفوز بالمباراة القصيرة، أما بالمباراة الكاملة فالفائز بها ياخذ نقطة وحدة (آخر لعبتين بنقطتين) وتكملون للمحطة اللي بعدها." : "فريقان (٢ ضد ٢) يمشيان طريق ١١ لعبة مصغرة: جرس ومزايدات وشفرة وتمثيل صامت وتخاطر ومعضلة ثقة. نقطة لكل لعبة وآخر لعبتين بنقطتين، والتعادل نصف قيمة اللعبة لكل فريق، والأكثر بعد ١١ يفوز. وكل مصغرة منها تنلعب وحدها من الكتالوج كمباراة قصيرة ٣ جولات.") + '</p>' +
      '<div class="mk-home-grid"><div class="mk-card"><h2>🎙️ أنا المضيف/الحكم</h2>' +
      '<p class="mk-sub">شاشة كبيرة للعرض والتحكيم، واللاعبون يدخلون من جوالاتهم بـQR. الغرفة مشفّرة طرف-لطرف: المفتاح في رابط الدعوة فقط، ومن يملك الرابط يقدر يدخل. الوسيط يشوف توقيت/حجم الرسائل ومعرّفات عشوائية وIP، ما يقرأ محتواها.</p>' +
      '<div class="mk-row">' + '<button type="button" class="mk-btn coral" id="mkCreate">أنشئ مباراة</button>' +
      '<button type="button" class="mk-btn ghost" id="mkSolo">📱 جهاز واحد (بدون جوالات)</button></div></div>' +
      '<div class="mk-card"><h2>📱 أنا لاعب</h2>' +
      '<label class="mk-lab" for="mkName">اسمك</label><input class="mk-in" id="mkName" maxlength="24" placeholder="اسمك في المباراة">' +
      (roomKey ? '<p class="mk-sub">غرفة <b dir="ltr">' + esc(room) + '</b> من رابط الدعوة المشفّر — الرقم للتعريف فقط، والدخول بالمفتاح اللي في الرابط.</p>'
        : '<label class="mk-lab" for="mkLink">الصق رابط الدعوة كاملاً (أو امسح QR من شاشة المضيف)</label><input class="mk-in" id="mkLink" dir="ltr" placeholder="https://…?room=123456#k=…" autocomplete="off">') +
      '<div class="mk-row"><button type="button" class="mk-btn teal" id="mkJoin">ادخل المباراة ←</button></div>' +
      '<p class="mk-sub">' + (roomKey ? "🔒 رابط دعوة مشفّر: مفتاح الغرفة في الرابط نفسه ولا يصل أي وسيط." : (room ? "⛔ وصلنا رمز الغرفة " + esc(room) + " وحده، وهو ما يدخّلك غرفة مشفّرة (ما يحمل مفتاحاً) وبلا مفتاح ما نفتح قناة مكشوفة — الصق رابط الدعوة كاملاً هنا أو امسح QR من شاشة المضيف." : "الرمز الرقمي وحده ما يدخّلك غرفة مشفّرة أبداً (ما يحمل مفتاحاً) — الدخول اليدوي بلصق رابط الدعوة كاملاً هنا، أو مسح QR.")) + "</p></div></div>" +
      '<p class="mk-sub"><a class="mk-home" href="index.html">← رجوع لألعاب</a></p>';
    var savedResume = loadResume();
    if (savedResume && savedResume.snap && savedResume.snap.state && savedResume.snap.state.phase !== "end")
      app.insertAdjacentHTML("afterbegin", '<div class="mk-card mk-center"><p class="mk-big">⏸️ عندكم مباراة ما خلصت قبل التحديث</p>' +
        '<div class="mk-row" style="justify-content:center"><button type="button" class="mk-btn coral" id="mkResume">استئناف المباراة</button>' +
        '<button type="button" class="mk-btn ghost" id="mkDiscard">تجاهلها وابدأ من جديد</button></div></div>');
    var rb = document.getElementById("mkResume"); if (rb) rb.onclick = function () { resumeSaved(savedResume); };
    var db = document.getElementById("mkDiscard"); if (db) db.onclick = function () { clearResume(); home(); };
    document.getElementById("mkCreate").onclick = createHost;
    document.getElementById("mkSolo").onclick = startSolo;
    document.getElementById("mkJoin").onclick = function () {
      myName = document.getElementById("mkName").value.trim() || "لاعب";
      if (roomKey) { joinPhone(params.get("room") || ""); return; }
      var inv = window.WshNet.parseInvite(document.getElementById("mkLink").value);
      if (!inv) { alert("الصق رابط الدعوة كاملاً مثل ما وصلك (فيه #k=…) — الرمز وحده ما يكفي لغرفة مشفّرة"); return; }
      roomKey = inv.key; inviteFp = inv.fp; joinPhone(inv.code);
    };
  }

  /* استئناف بعد تحديث الصفحة: لقطة المحرك في sessionStorage (نفس التبويب)،
     تُمسح عند إنهاء الغرفة/العودة للرئيسية. بلا لقطة كان التحديث يمسح المباراة. */
  var SAVE_KEY = "makrak_resume_" + (ONLY ? ONLY.id + "_" + ROUNDS : "full");
  function saveResume() {
    try {
      if ((mode === "solo" || mode === "host") && engine && engine.state.phase !== "lobby")
        sessionStorage.setItem(SAVE_KEY, JSON.stringify({ mode: mode, code: code, key: roomKey, actingAs: actingAs, snap: engine.snapshot() }));
      else if (mode === "solo" || mode === "host") sessionStorage.removeItem(SAVE_KEY);
    } catch (e) {}
  }
  function loadResume() { try { return JSON.parse(sessionStorage.getItem(SAVE_KEY) || "null"); } catch (e) { return null; } }
  function clearResume() { try { sessionStorage.removeItem(SAVE_KEY); } catch (e) {} }

  /* ---------- المضيف ---------- */
  function resumeSaved(saved) {
    engine = window.MakrakMatch.create(DATA, Object.assign(engineOpts(), { restore: saved.snap }));
    distDraft = null; clueDraft = null; inputDrafts = {};
    if (saved.mode === "solo") {
      mode = "solo"; actingAs = saved.actingAs || "host"; soloCover = actingAs; // غطاء: الأسرار ما تنكشف فور التحديث
      engine.act({ role: "host" }, { t: "coverHold" }); // والمؤقت ما يمشي أثناء غطاء الاستئناف
      setInterval(function () { if (mode === "solo" && engine.tick()) renderSolo(); else if (mode === "solo") paintTimer(); }, 250);
      renderSolo(); return;
    }
    mode = "host"; code = saved.code; roomKey = saved.key;
    hostNet(); syncHost();
  }
  function createHost() {
    roomKey = window.WshNet.newKey();
    if (!roomKey) { alert("متصفحك أو رابط الصفحة لا يدعم التشفير (يحتاج HTTPS أو localhost) — ما أنشأنا غرفة غير مشفرة بدون علمك."); return; }
    mode = "host";
    code = String(100000 + (window.crypto && window.crypto.getRandomValues ? window.crypto.getRandomValues(new Uint32Array(1))[0] % 900000 : Math.floor(Math.random() * 900000)));
    engine = window.MakrakMatch.create(DATA, engineOpts());
    hostNet();
    syncHost();
  }
  function hostNet() {
    net = window.WshNet.ns("makrak").host(code, {
      key: roomKey,
      onReject: function () { rejectNote = "⚠️ وصلت رسالة غير مشفرة/بمفتاح خاطئ وتم تجاهلها — اللاعب لازم يفتح رابط الدعوة كاملاً أو يمسح QR."; paintConn(); },
      onConflict: function () { rejectNote = "⚠️ شاشة مضيف ثانية تستعمل نفس الغرفة — أغلقوا وحدة منها حتى ما تتعارض الحالات."; paintConn(); },
      onMsg: function (pid, m) {
        if (!m) return;
        if (m.t === "join") {
          var rj = engine.act({ role: "player", pid: pid }, { t: "join", name: m.name });
          if (!rj.ok) net.send(pid, { t: "ack", ok: false, err: rj.err || "تعذّر الدخول", act: "join" });
          syncHost();
        }
        else if (m.t === "ping") { engine.act({ role: "player", pid: pid }, { t: "ping" }); }
        else if (m.t === "act") {
          var ra = engine.act({ role: "player", pid: pid }, m.act);
          net.send(pid, { t: "ack", ok: !!ra.ok, err: ra.ok ? null : (ra.err || "رفض المحرك هذا الفعل"), act: m.act && m.act.t });
          syncHost();
        }
      },
      onStatus: function (st) { connState = st; paintConn(); }
    });
    setInterval(function () {
      if (mode !== "host") return;
      var changed = engine.tick();
      if (changed) syncHost(); else { paintTimer(); if (Date.now() % 4000 < 300) broadcast(); }
    }, 250);
  }
  function broadcast() {
    if (!net || !engine) return;
    engine.state.teams.forEach(function (tm) {
      tm.players.forEach(function (p) { net.send(p.pid, { t: "state", v: engine.viewFor({ role: "player", pid: p.pid }) }); });
    });
  }
  function syncHost() { saveResume(); broadcast(); setView(engine.viewFor({ role: "host" })); render(view, true); }

  /* ---------- الجوال ---------- */
  function joinPhone(c) {
    mode = "phone"; code = c; joinAt = Date.now(); setView(null); ackNote = "";
    try { myPid = sessionStorage.getItem("makrak_pid") || null; } catch (e) {}
    if (!myPid) { myPid = window.WshNet.newPid("mk"); try { sessionStorage.setItem("makrak_pid", myPid); } catch (e) {} }
    app.innerHTML = '<div class="mk-card mk-center"><p class="mk-big">📱 جاري الدخول لغرفة ' + esc(c) + "…</p>" +
      '<p class="mk-sub">إذا طوّلت، تأكد من الرمز وإن المضيف فاتح الغرفة' + (roomKey ? "." : " — وإن غرفته مشفّرة فلازم تفتح رابط الدعوة كاملاً.") + "</p>" + connLine() + "</div>";
    net = window.WshNet.ns("makrak").join(c, myPid, {
      key: roomKey, hostFp: inviteFp,
      onReject: function () { rejectNote = "⚠️ رسائل بمفتاح خاطئ تُتجاهل — افتح رابط الدعوة نفسه الذي عند المضيف."; paintConn(); },
      onMsg: function (m) {
        if (!m) return;
        if (m.t === "ended") {
          try { net.destroy ? net.destroy() : net.close(); } catch (e) {}
          net = null; setView(null); mode = "home"; roomKey = null;
          try { sessionStorage.removeItem("makrak_pid"); history.replaceState(null, "", location.pathname + (ONLY ? "?game=" + ONLY.id + "&rounds=" + ROUNDS : "")); } catch (e) {}
          home(); flash("المضيف أنهى الغرفة وأبطل الدعوة — نظّفنا مقعدك ورابط الدعوة من هذا الجهاز.");
          var al = document.getElementById("mkAlert"); if (!al) app.insertAdjacentHTML("afterbegin", ackBanner());
          return;
        }
        if (m.t === "state") { setView(m.v); render(view, false); }
        else if (m.t === "ack") {
          pendingAck = null;
          if (!m.ok) { flash(m.err || "رفض المحرك هذا الفعل"); if (view) { lastSig = ""; render(view, false); } }
          else if (ackNote) { ackNote = ""; if (view) { lastSig = ""; render(view, false); } }
        }
      },
      onStatus: function (st) { connState = st; paintConn(); }
    });
    var hello = function () { if (net && mode === "phone") net.send({ t: "join", name: myName }); };
    hello(); setInterval(hello, 8000); // نبض إعادة اتصال: نفس pid يرجع لمقعده
    setInterval(function () {
      if (mode !== "phone" || !net) return;
      net.send({ t: "ping" }); paintTimer();
      if (!view && Date.now() - joinAt > 6000 && !ackNote) {
        flash("ما وصلك تأكيد دخول من المضيف — تأكد من الرمز ورابط الدعوة وإن المضيف فاتح الغرفة، أو أعد فتح الرابط");
        var r = document.getElementById("mkReject"); if (r) r.textContent = "⚠️ " + ackNote;
      }
      if (pendingAck && Date.now() - pendingAck.at > 5000) {
        pendingAck = null; flash("ما وصل تأكيد من المضيف لآخر فعل — تحقق من الاتصال وحاول مرة ثانية");
        if (view) { lastSig = ""; render(view, false); }
      }
    }, 1000);
  }

  /* ---------- جهاز واحد ---------- */
  function startSolo() {
    mode = "solo"; actingAs = "host"; soloCover = "host"; distDraft = null; // غطاء من أول لحظة: سر الحكم ما ينكشف لمن ضغط ابدأ clueDraft = null; inputDrafts = {}; clearResume();
    engine = window.MakrakMatch.create(DATA, engineOpts());
    [["solo-a1", 0], ["solo-b1", 1], ["solo-a2", 0], ["solo-b2", 1]].forEach(function (x, i) {
      engine.act({ role: "player", pid: x[0] }, { t: "join", name: soloNames[i], team: x[1] });
    });
    setInterval(function () { if (mode === "solo" && engine.tick()) renderSolo(); else if (mode === "solo") paintTimer(); }, 250);
    renderSolo();
  }
  function captureDrafts() {
    app.querySelectorAll("input.mk-in").forEach(function (i) { if (i.value && i.id !== "warretItem") inputDrafts[actingAs + ":" + i.id] = i.value; });
  }
  function renderSolo() {
    saveResume();
    var hostView = engine.viewFor({ role: "host" });
    if (soloCover) { // غطاء تمرير: شاشة الفاعل السابق (و سرّ الحكم) ما تبان للي يستلم الجهاز
      var nm = soloCover === "host" ? "الحكم" : ((hostView.teams[0].players.concat(hostView.teams[1].players).filter(function (p) { return p.pid === soloCover; })[0] || {}).name || "اللاعب");
      app.innerHTML = '<div class="mk-card mk-center mk-cover"><p class="mk-kicker">📱 جهاز واحد</p><h1 class="mk-title">مرّروا الجهاز إلى ' + esc(nm) + '</h1>' +
        '<p class="mk-sub mk-big">الباقين لا يطالعون الشاشة 🤫</p>' +
        '<div class="mk-row" style="justify-content:center"><button type="button" class="mk-btn coral" data-act="' + esc(JSON.stringify({ t: "_actingGo" })) + '">أنا ' + esc(nm) + ' — اعرض شاشتي</button>' +
        '<button type="button" class="mk-btn ghost" data-act="' + esc(JSON.stringify({ t: "_actingBack" })) + '">↩️ اخترت بالغلط — رجوع بلا كشف</button></div></div>';
      return;
    }
    var sel = '<div class="mk-card"><h3 style="margin:.2em 0">📱 جهاز واحد — من يمسك الجهاز الآن؟</h3><div class="mk-row">' +
      '<button type="button" class="mk-btn small ' + (actingAs === "host" ? "" : "ghost") + '" data-act="' + esc(JSON.stringify({ t: "_acting", pid: "host" })) + '">🎙️ الحكم</button>' +
      hostView.teams.map(function (tm, t) {
        return tm.players.map(function (p) {
          return '<button type="button" class="mk-btn small ' + (actingAs === p.pid ? "" : "ghost") + '" data-act="' + esc(JSON.stringify({ t: "_acting", pid: p.pid })) + '">' +
            (t === 0 ? "🟠 " : "🔵 ") + esc(p.name) + "</button>";
        }).join("");
      }).join("") + '</div><p class="mk-sub">مرّروا الجهاز لصاحب الدور، ولا تنظروا لشاشة غيركم وقت الإدخال السري 🤫</p></div>';
    if (actingAs === "host") { setView(hostView); render(view, true, sel); }
    else { setView(engine.viewFor({ role: "player", pid: actingAs })); render(view, false, sel); } // لا أزرار حكم على شاشة لاعب: الحكم يبدّل عبر الغطاء
  }

  /* ---------- أجزاء مشتركة ---------- */
  function connText() {
    if (mode === "solo") return "📱 جهاز واحد · بدون اتصال";
    var t = { online: "🟢 متصل", connecting: "🟡 جاري الاتصال…", reconnecting: "🟡 انقطع — إعادة اتصال تلقائية…", offline: "🔴 لا إنترنت", local: "🟢 محلي" }[connState] || "🟡…";
    return t + (mode === "solo" ? " · جهاز واحد" : roomKey ? " · 🔒 مشفّرة طرف-لطرف (الوسيط يشوف التوقيت/الحجم ومعرّفات عشوائية وIP)" : " · ⚠️ غير مشفرة (رمز فقط)");
  }
  function connLine() {
    return '<p class="mk-conn" id="mkConn">' + connText() + '</p><p class="mk-conn" id="mkReject">' + esc(rejectNote) + "</p>" +
      (mode === "host" ? '<p class="mk-conn"><button type="button" class="mk-btn small ghost" id="mkEndRoom">إنهاء الغرفة وإبطال الدعوة</button></p>' : "");
  }
  /* إنهاء المضيف: يبلّغ اللاعبين، يدمّر الشبكة والمفتاح، والدعوة القديمة تموت */
  function endRoom() {
    if (mode !== "host" || !confirm("إنهاء الغرفة للجميع وإبطال الدعوة؟ رابط الدعوة ما عاد يشتغل.")) return;
    try { engine.state.teams.forEach(function (tm) { tm.players.forEach(function (p) { net.send(p.pid, { t: "ended" }); }); }); } catch (e) {}
    setTimeout(function () {
      try { net.destroy ? net.destroy() : net.close(); } catch (e) {}
      net = null; engine = null; roomKey = null; code = ""; setView(null); lastSig = ""; clearResume();
      try { history.replaceState(null, "", location.pathname + (ONLY ? "?game=" + ONLY.id + "&rounds=" + ROUNDS : "")); } catch (e) {}
      home();
    }, 450);
  }
  document.addEventListener("click", function (e) { if (e.target && e.target.id === "mkEndRoom") endRoom(); });
  function paintConn() {
    var c = document.getElementById("mkConn"); if (c) c.textContent = connText();
    var r = document.getElementById("mkReject"); if (r) r.textContent = rejectNote;
  }
  function paintTimer() {
    if (!view) return;
    var left = view.leftMs == null ? null : view.deadline ? Math.max(0, view.leftMs - (Date.now() - viewAt)) : view.leftMs;
    document.querySelectorAll("[data-timer]").forEach(function (el) {
      el.textContent = left == null ? "" : Math.ceil(left / 1000);
    });
    document.querySelectorAll("[data-count]").forEach(function (el) {
      el.textContent = left == null ? "" : Math.max(1, Math.ceil(left / 1000));
    });
    var bar = document.getElementById("mkTimerBar");
    if (bar && view.timerTotal && left != null) bar.style.width = Math.max(0, Math.min(100, left / view.timerTotal * 100)) + "%";
  }
  function turnTeam(v) {
    var g = v.g; if (!g) return -1;
    if (g.id === "warret" && g.step === "auction") return g.turn;
    if (g.id === "warret" && g.step === "naming") return g.bidder;
    if ((g.id === "oskari" || g.id === "silent")) return g.turnTeam;
    if (g.id === "reveal" && (g.step === "answer" || g.step === "answer2")) return g.winTeam;
    if (g.id === "who" && g.locked) return g.locked.team;
    return -1;
  }
  function header(v) {
    var tt = turnTeam(v);
    var road = '<div class="mk-road" role="list" aria-label="طريق المباراة">' + v.road.map(function (r, i) {
      var cls = r.result ? (r.result.winner === "tie" || r.result.winner === "none" ? "tie" : "w" + r.result.winner) : (i === v.gi && v.phase !== "lobby" && v.phase !== "end" ? "now" : "");
      return '<div class="cell ' + cls + '" role="listitem"' + (cls === "now" ? ' aria-current="step"' : "") + '><b>' + (i + 1) + " " + r.icon + "</b>" + esc(r.name) +
        (r.result ? "<br>" + (r.result.winner === "none" ? "صفر لصفر — لا نقطة" : r.result.winner === "tie" ? "تعادل 🤝" : "🏆 " + esc(v.teams[r.result.winner].name)) : "") + "</div>";
    }).join("") + "</div>";
    var score = '<div class="mk-score">' + [0, 1].map(function (t) {
      return '<div class="mk-team t' + t + '"><div class="nm">' + (t === 0 ? "🟠 " : "🔵 ") + esc(v.teams[t].name) + "</div>" +
        '<div class="pts">' + v.teams[t].pts + "</div>" +
        '<div class="mk-sub">' + v.teams[t].players.map(function (p) { return esc(p.name); }).join(" · ") + "</div>" +
        (tt === t ? '<span class="turn">⭐ دوره</span>' : "") + "</div>" + (t === 0 ? '<div class="mk-vs">ضد</div>' : "");
    }).join("") + "</div>";
    var tot = v.total || 11;
    var prog = '<div class="mk-prog" role="progressbar" aria-label="تقدم المباراة" aria-valuemin="0" aria-valuemax="' + tot +
      '" aria-valuenow="' + (v.phase === "end" ? tot : v.gi) + '" aria-valuetext="' +
      (v.phase === "end" ? "اكتملت المباراة" : "اللعبة " + (v.gi + 1) + " من " + tot) +
      '"><i style="width:' + Math.round((v.phase === "end" ? tot : v.gi) / tot * 100) + '%"></i></div>';
    var timer = v.timerTotal ? '<div class="mk-timer"><span data-timer>' + Math.ceil((v.leftMs || 0) / 1000) + "</span><small>" + esc(v.timerLabel) + (v.paused ? " · ⏸️ موقوف" : "") + '</small></div><div class="mk-prog"><i id="mkTimerBar" style="width:100%"></i></div>' : "";
    return road + score + prog + (v.msg ? '<div class="mk-msg">' + esc(v.msg) + "</div>" : "") +
      '<p class="mk-conn" id="mkFlash"></p>' + timer;
  }
  function subBars(v, max) {
    return [0, 1].map(function (t) {
      return '<div class="mk-row"><span style="min-width:110px;font-weight:900">' + esc(v.teams[t].name) + ": " + v.g.sub[t] + '</span>' +
        '<div class="mk-bar"><i style="width:' + Math.min(100, v.g.sub[t] / max * 100) + '%"></i></div></div>';
    }).join("");
  }
  function referee(v) {
    var g = v.g, h = '<div class="mk-card mk-ref"><h3>🎙️ لوحة الحكم</h3><div class="mk-row">';
    h += v.paused ? btn("▶️ استئناف", { t: "resume" }, "small") : btn("⏸️ إيقاف مؤقت", { t: "pause" }, "small ghost");
    var live = v.phase === "play" || v.phase === "sudden";
    if (live && g && g.pending) h += btn("✅ قبول الإجابة", { t: "judge", accept: true }, "small teal") + btn("❌ رفضها", { t: "judge", accept: false }, "small coral");
    else if (live && g && ((g.id === "who" && g.step === "guess") || ((g.id === "oskari" || g.id === "silent") && g.step === "mime" && !g.violation)))
      h += btn("✅ صح (قالها بصوت)", { t: "judge", accept: true }, "small teal") + btn("❌ غلط", { t: "judge", accept: false }, "small coral");
    if (live && g && g.step === "roundEnd") h += btn("الجولة التالية ←", { t: "nextRound" }, "small");
    h += "</div><div class=\"mk-row\">";
    if (v.phase !== "end" && v.phase !== "sudden") [0, 1].forEach(function (t) {
      h += '<span class="mk-sub">' + esc(v.teams[t].name) + ":</span>" +
        btn("+١", { t: "adjust", team: t, delta: 1, adjId: "ui" + (++adjUiSeq) }, "small ghost") +
        btn("−١", { t: "adjust", team: t, delta: -1, adjId: "ui" + (++adjUiSeq) }, "small ghost");
    });
    var adjLog = v.adjustLog || [], adjLive = adjLog.filter(function (x) { return !x.undone; });
    if (adjLog.length) {
      h += '</div><div class="mk-sub" aria-label="سجل تعديلات الحكم">🧾 آخر تعديلات الحكم: ' + adjLog.slice(-5).map(function (x) {
        return (x.undone ? "<s>" : "") + (x.delta > 0 ? "+١" : "−١") + " " + esc(v.teams[x.team].name) + " (" + x.before + "←" + x.after + ")" + (x.undone ? "</s>" : "");
      }).join(" · ") + "</div>";
      if (adjLive.length && v.phase !== "end" && v.phase !== "sudden")
        h += '<div class="mk-row">' + btn("↩️ تراجع عن آخر تعديل", { t: "adjustUndo", adjId: adjLive[adjLive.length - 1].id }, "small ghost") + "</div>";
      h += '<div class="mk-row">';
    }
    if (v.phase === "countdown") // تخطي قبل البدء بقرار صريح، لا تعادل تلقائي
      h += btn("⏭️ تخطي: نقطة لـ" + esc(v.teams[0].name), { t: "skipGame", winner: 0 }, "small coral") +
           btn("⏭️ تخطي: تعادل بقراري", { t: "skipGame", winner: "tie" }, "small ghost") +
           btn("⏭️ تخطي: نقطة لـ" + esc(v.teams[1].name), { t: "skipGame", winner: 1 }, "small coral");
    else if (v.phase === "play") h += btn("⏭️ إنهاء اللعبة الآن بنتيجتها", { t: "skipGame" }, "small coral");
    return h + "</div></div>";
  }

  /* ---------- العرض الرئيسي ---------- */
  var mkPrevSfx = null;
  function mkSfx(v) { /* أصوات مباشرة من تغيّر الحالة (اللعبة كانت بلا صوت) */
    if (!window.ALAAB_AUDIO) return;
    var cur = { phase: v.phase, pts: [v.teams[0].pts, v.teams[1].pts], turn: turnTeam(v),
      players: v.teams[0].players.length + v.teams[1].players.length, msg: v.msg || "" };
    var p = mkPrevSfx; mkPrevSfx = cur;
    if (!p) return;
    if (cur.phase !== p.phase) {
      if (cur.phase === "countdown") ALAAB_AUDIO.play("start", { source: "makrak" });
      else if (cur.phase === "result") ALAAB_AUDIO.play("score", { source: "makrak" });
      else if (cur.phase === "end") ALAAB_AUDIO.play(cur.pts[0] === cur.pts[1] ? "draw" : "win", { source: "makrak" });
      return;
    }
    if (cur.players > p.players) { ALAAB_AUDIO.play("join", { source: "makrak" }); return; }
    if (cur.pts[0] > p.pts[0] || cur.pts[1] > p.pts[1]) { ALAAB_AUDIO.play("score", { source: "makrak" }); return; }
    if (cur.turn !== p.turn && cur.turn >= 0 && (cur.phase === "play" || cur.phase === "sudden")) { ALAAB_AUDIO.play("turn", { source: "makrak" }); return; }
    if (cur.msg && cur.msg !== p.msg) ALAAB_AUDIO.play("message", { source: "makrak" });
  }
  function render(v, isHost, prefix) {
    if (!v) return;
    var sig = JSON.stringify(v, function (k, val) { return k === "leftMs" || k === "lastSeen" ? undefined : val; }) + mode + actingAs;
    if (sig === lastSig && !prefix) { paintTimer(); return; }
    mkSfx(v);
    // حفظ ما يكتبه اللاعب حتى لا يضيع مع تحديث الحالة
    var saved = {}, focusId = null;
    /* المسودة مفتاحها الفاعل+الحقل: بجهاز واحد تنتقل الشاشة بين اللاعبين،
       وحفظها بالحقل وحده كان يسرّب كلمة سرّية (تخاطر/مستحيل) للفاعل التالي.
       وحقل تسمية ورّط لا يُستعاد: بعد «أضف» لازم يفرغ وإلا تكرر العنصر. */
    captureDrafts();
    app.querySelectorAll("input.mk-in").forEach(function (i) { if (document.activeElement === i) focusId = i.id; });
    saved = inputDrafts;
    lastSig = sig;
    var h = (prefix || "") + connLine() + ackBanner();
    if (v.phase === "lobby") h += isHost ? lobbyHost(v) : lobbyPhone(v);
    else if (v.phase === "countdown") h += header(v) + '<div class="mk-card mk-center"><p class="mk-kicker">' + (v.only ? "مباراة قصيرة · " + (v.roundsTarget || ROUNDS) + " جولات داخلية" : "اللعبة " + (v.gi + 1) + " من " + (v.total || 11)) + "</p>" +
      '<h1 class="mk-title">' + v.gameMeta.icon + " " + esc(v.gameMeta.name) + '</h1><p class="mk-sub mk-big">' + esc(howText(v.gameMeta)) + '</p>' +
      '<div class="mk-count" data-count>3</div></div>' + (isHost ? referee(v) : "");
    else if (v.phase === "result") {
      var r = v.results[v.gi];
      h += header(v) + '<div class="mk-card mk-center"><p class="mk-big">' + v.gameMeta.icon + " " + esc(v.gameMeta.name) + " — " +
        (r.winner === "none" ? "صفر لصفر — لا فائز ولا نقطة لأحد" : r.winner === "tie" ? "تعادل، تقاسما نقاط اللعبة 🤝" : "فاز «" + esc(v.teams[r.winner].name) + "» 🏆") + "</p>" +
        '<p class="mk-sub">' + esc(r.detail || "") + " · النتيجة داخل اللعبة: " + r.sub[0] + " — " + r.sub[1] + "</p>" +
        (isHost ? btn(v.gi + 1 >= (v.total || 11) ? "النتيجة النهائية ←" : "اللعبة التالية: " + esc(v.road[v.gi + 1].name) + " ←", { t: "nextGame" }, "coral")
                : '<p class="mk-wait">⏳ تتقدم تلقائياً بعد ثوانٍ…</p>') + '<p class="mk-sub">تتقدم تلقائياً بعد ٩ ثوانٍ — الحكم يقدر يضغط الحين أو يوقف مؤقتاً</p></div>' + (isHost ? referee(v) : "");
    }
    else if (v.phase === "end") {
      var topPts = Math.max(v.teams[0].pts, v.teams[1].pts);
      var countedGames = v.results.filter(Boolean).length;
      var kind = resKind(topPts, v.teams[0].pts === v.teams[1].pts ? 2 : 1, countedGames > 0);
      var w = kind === "win" ? (v.teams[0].pts > v.teams[1].pts ? 0 : 1) : null;
      var places = resPlaces(v.teams, function (t) { return t.pts; }, null, function (t) { return t.name; });
      if (isHost && kind !== "none" && window.MAJLIS_HONOR) MAJLIS_HONOR.record({ game: "mak", uid: "mk" + matchUid, team: true,
        winner: w == null ? null : v.teams[w].name,
        standings: v.teams.map(function (t) { return { name: t.name, score: t.pts }; }) });
      var gw = [0, 0], gt = 0;
      v.results.forEach(function (r) { if (!r) return; if (r.winner === "tie") gt++; else if (r.winner === 0 || r.winner === 1) gw[r.winner]++; });
      var adjN = v.adjustCount || 0;
      h += header(v) + '<div class="mk-card mk-center"><p class="mk-kicker">🏁 انتهت المباراة</p>' +
        '<h1 class="mk-title">' + (kind === "none" ? (countedGames ? "لا فائز — صفر للكل" : "لا فائز — ما انحسبت لعبة")
          : kind === "tie" ? "🤝 فوز مشترك: " + esc(v.teams[0].name) + " و" + esc(v.teams[1].name)
          : "🏆 " + esc(v.teams[w].name)) + "</h1>" +
        /* منفردة: المجموع داخل اللعبة هو النتيجة اللي لعبوها (١٣—٨)، ونقطة
           المباراة القصيرة (١—٠) ثانوية — كانت وحدها بالكبير فتبان النتيجة غلط */
        (v.only && v.results[0] && v.results[0].sub
          ? '<p class="mk-big">' + v.results[0].sub[0] + " — " + v.results[0].sub[1] + "</p>" +
            '<p class="mk-sub">داخل اللعبة · نقطة المباراة القصيرة: ' + v.teams[0].pts + " — " + v.teams[1].pts + "</p>"
          : '<p class="mk-big">' + v.teams[0].pts + " — " + v.teams[1].pts + "</p>") +
        '<p class="mk-sub">' + [0, 1].map(function (t) {
          var m = kind === "none" ? "" : resMedal(places[t], v.teams[t].pts);
          return (m ? m + " " : "") + esc(v.teams[t].name) + ": فاز بـ" + gw[t] + " لعبة";
        }).join(" · ") + (gt ? " · تعادل " + gt : "") + (adjN ? " · تعديلات حكم " + adjN : "") + "</p>" +
        (isHost ? btn(v.only ? "🔁 العبوها مرة ثانية بنفس الفرق" : "🔁 مباراة جديدة بنفس الفرق", { t: "rematch" }, "coral") : '<p class="mk-wait">شكراً للعب! 🎉</p>') + "</div>";
    }
    else h += header(v) + gamePanel(v, isHost) + (isHost ? referee(v) : "");
    app.innerHTML = h;
    Object.keys(saved).forEach(function (k) { var id = k.slice(k.indexOf(":") + 1); var i = document.getElementById(id); if (i && !i.value && saved[actingAs + ":" + id]) i.value = saved[actingAs + ":" + id]; });
    if (focusId) { var f = document.getElementById(focusId); if (f) f.focus(); }
    if (v.paused && (v.phase === "play" || v.phase === "sudden"))
      app.querySelectorAll("[data-act]").forEach(function (b) {
        try { var a2 = JSON.parse(b.dataset.act);
          if (!(a2.t === "resume" || a2.t === "_acting" || a2.t === "_actingGo" || a2.t === "_actingBack" ||
                (a2.t === "_hostAct" && a2.inner && a2.inner.t === "resume") || a2.t === "adjust" || a2.t === "adjustUndo"))
            b.disabled = true;
        } catch (e) {}
      });
    paintTimer(); paintConn();
  }

  function lobbyHost(v) {
    var link = window.WshNet.invite(location.origin.replace(/^null$/, "file://") + location.pathname + "?room=" + code, roomKey);
    var pairGame = ["telepathy", "izhalni", "shafra", "oskari", "silent", "warret", "distribute"].indexOf(v.only) >= 0;
    var whoUnbalanced = v.only === "who" && Math.abs(v.teams[0].players.length - v.teams[1].players.length) > 1;
    /* مباراة كاملة ١ ضد ٢+: التخاطر وازهلني مستحيلتان على الوحيد — المحرك يرفض البدء */
    var loneVsMany = !v.only && Math.min(v.teams[0].players.length, v.teams[1].players.length) < 2 &&
      v.teams[0].players.length !== v.teams[1].players.length &&
      v.teams[0].players.length > 0 && v.teams[1].players.length > 0;
    var ready = pairGame ? v.teams[0].players.length >= 2 && v.teams[1].players.length >= 2
      : v.teams[0].players.length > 0 && v.teams[1].players.length > 0 && !loneVsMany && !whoUnbalanced;
    var ideal = v.teams[0].players.length === 2 && v.teams[1].players.length === 2;
    return '<p class="mk-kicker">🏟️ غرفة المباراة</p><h1 class="mk-title">غرفة المباراة <span>' + (mode === "solo" ? "جهاز واحد" : code) + "</span></h1>" +
      (mode === "solo" ? '<p class="mk-sub">وضع الجهاز الواحد: الحكم يدير ويسجّل، والجهاز يمرّ بين اللاعبين وقت الإدخال السري.</p>'
        : '<div class="mk-card"><div class="mk-qr">' + qrSvg(link) + '</div>' +
          '<p class="mk-sub mk-center">اللاعبون يمسحون QR أو يفتحون رابط الدعوة كاملاً (فيه مفتاح التشفير) — الرمز وحده لا يكفي، ولا تشارك الرابط إلا مع لاعبيك.</p>' +
          '<p class="mk-sub" style="word-break:break-all;text-align:center">' + esc(link) + "</p></div>") +
      '<div class="mk-players">' + [0, 1].map(function (t) {
        return '<div class="mk-card"><h2>' + (t === 0 ? "🟠" : "🔵") + " " + esc(v.teams[t].name) + " (" + v.teams[t].players.length + ')</h2>' +
          (v.teams[t].players.length ? v.teams[t].players.map(function (p) {
            return '<p><span class="mk-dot' + (p.online || mode === "solo" ? "" : " off") + '"></span>' + esc(p.name) + " " +
              btn("↔️ نقل لـ«" + esc(v.teams[1 - t].name) + "»", { t: "movePlayer", pid: p.pid }, "small ghost") + "</p>";
          }).join("") : '<p class="mk-sub">⏳ بانتظار لاعبين…</p>') + "</div>";
      }).join("") + "</div>" +
      '<div class="mk-card"><div class="mk-row">' +
      btn(v.only ? "▶️ ابدأوا «" + esc(v.gameMeta.name) + "» (" + (v.roundsTarget || ROUNDS) + " جولات داخلية)" : "▶️ ابدأ المباراة (١١ لعبة)", { t: "startMatch" }, "coral") + "</div>" +
      '<p class="mk-sub">' + (ideal ? "✅ ٢ ضد ٢ — التشكيلة المثالية!" : ready ? "تقدر تبدأ، والمثالي ٢ ضد ٢ (يقبل المحرك ١–٤ لكل فريق)." : pairGame ? "هذي اللعبة تحتاج لاعبين بكل فريق (٢ ضد ٢) — الأدوار السرية ما تنلعب بلاعب وحده." : whoUnbalanced ? "«مين ذا؟» تحتاج فرقاً متوازنة (فرق لاعب واحد بالكثير) — الجرس لأي عضو، فالأكثر عدداً أسرع بنيوياً. انقلوا لاعباً بالزر فوق." : loneVsMany ? "فريق بلاعب واحد ضد فريق أكبر ما يقدر يلعب التخاطر وازهلني — وازِنوا الفرق (٢ ضد ٢ مثالي، أو ١ ضد ١)." : "يحتاج كل فريق لاعباً واحداً على الأقل للبدء.") + "</p></div>";
  }
  function lobbyPhone(v) {
    var t = v.you.team;
    return '<div class="mk-card mk-center"><p class="mk-big">✅ أنت داخل المباراة' + (t >= 0 ? " مع «" + esc(v.teams[t].name) + "» " + (t === 0 ? "🟠" : "🔵") : "") + "</p>" +
      '<p class="mk-sub">زملاؤك: ' + (t >= 0 ? v.teams[t].players.map(function (p) { return esc(p.name); }).join(" · ") : "") + "</p>" +
      '<p class="mk-wait">⏳ بانتظار الحكم يبدأ المباراة…<br>خلك جاهز: جرسك ومزايداتك وإجاباتك السرية من هذا الجوال 📱</p></div>' + header(v);
  }

  /* ---------- لوحات الألعاب ---------- */
  function gamePanel(v, isHost) {
    var g = v.g, me = v.you, pid = me.pid, myTeam = me.team;
    var h = '<div class="mk-card"><p class="mk-kicker">' + (v.phase === "sudden" ? "⚡ بطاقة الحسم" : v.only ? "مباراة قصيرة · " + (v.roundsTarget || ROUNDS) + " جولات" : "اللعبة " + (v.gi + 1) + "/" + (v.total || 11)) + " · " + v.gameMeta.icon + " " + esc(v.gameMeta.name) + "</p>" +
      '<details><summary class="mk-sub" style="cursor:pointer">📜 القواعد</summary><p class="mk-sub">' + esc(howText(v.gameMeta)) + "</p></details>";
    var wait = function (m) { return '<p class="mk-wait">' + m + "</p>"; };

    if (g.id === "who") {
      h += '<p class="mk-big mk-center">الفئة: ' + esc(g.cat) + "</p>" + subBars(v, g.target);
      if (isHost) h += '<div class="mk-secret">🔒 للحكم: الاسم هو <b>' + esc(g.queue[g.idx]) + "</b> (" + (g.idx + 1) + "/" + g.queue.length + ")</div>";
      if (g.lastWrong) h += '<p class="mk-sub mk-center">آخر تخمين غلط مكشوف: «' + esc(g.lastWrong.text) + "» — لا تكرّرونه</p>";
      if (g.step === "buzz") {
        if (!isHost && (g.onlyTeam === null || g.onlyTeam === myTeam))
          h += '<button type="button" class="mk-buzz" aria-label="جرس: أنا أعرفه" data-act="' + esc(JSON.stringify({ t: "buzz" })) + '">🔔<br>أنا أعرفه!</button>';
        else if (isHost) {
          /* صراخ بالمجلس/جهاز واحد: الحكم يقفل للفريق الأسرع بدل تمرير الجهاز */
          h += wait(g.onlyTeam === null ? "🔔 أسرع جرس يخمّن — أو اقفل أنت جرس من صرخ أولاً:" : "الفرصة لـ«" + esc(v.teams[g.onlyTeam].name) + "» وحدهم — اقفل جرسهم إذا صرخوا:");
          h += '<div class="mk-row" style="justify-content:center">' + [0, 1].filter(function (t) {
            return g.onlyTeam === null || g.onlyTeam === t;
          }).map(function (t) {
            return btn("🔔 جرس «" + esc(v.teams[t].name) + "»", { t: "buzzAs", team: t }, "coral");
          }).join("") + "</div>";
        }
        else h += wait(g.onlyTeam === null ? "🔔 أسرع جرس يخمّن!" : "الفرصة لـ«" + esc(v.teams[g.onlyTeam].name) + "» وحدهم");
      } else if (g.step === "guess") {
        h += '<p class="mk-big mk-center">🔔 ' + esc(pname(v, g.locked.pid)) + " يخمّن…</p>";
        if (!isHost && g.locked.pid === pid && !g.pending) h += textForm("whoGuess", "اكتب الاسم… أو قله بصوت والحكم يحكّم", "خمّن واقفل", { t: "guess" });
        if (g.pending) h += '<p class="mk-big mk-center">التخمين المقفل: «' + esc(g.pending.text || "سرّي") + "» — الحكم يقرر، ما يتبدّل</p>";
      }
    }
    else if (g.id === "reveal") {
      h += subBars(v, 2) + '<p class="mk-sub">الجولة ' + (g.round + 1) + " من " + (v.only ? (v.roundsTarget || ROUNDS) : 3) + "</p>";
      if (isHost) h += '<div class="mk-secret">🔒 للحكم: المخفي <b>' + esc(g.item.a) + "</b><br>" + g.item.c.map(function (c, i) { return (i + 1) + ". " + esc(c); }).join("<br>") + "</div>";
      if (g.step === "bid") {
        h += '<p class="mk-big">مزايدة سرية ٢٥ ثانية: كم تلميحاً تحتاجون؟ (الأقل يبدأ، السقف ' + g.cap + " — اللي ما يزايد ينحسب له السقف)</p>" +
          (g.bidders ? '<p class="mk-sub mk-center">المزايدان المعلنان هذي الجولة (يتبدّلان كل جولة): ' + g.bidders.map(function (b, t) { return esc(v.teams[t].name) + ": " + esc(pname(v, b)); }).join(" · ") + "</p>" : "");
        if (!isHost && myTeam >= 0 && !canRole(v, g.bidders && g.bidders[myTeam], pid)) h += wait("تشاوروا بصوت — مزايد فريقكم «" + esc(pname(v, g.bidders[myTeam])) + "» يقفل المزايدة من جواله");
        else if (!isHost) {
          h += '<div class="mk-opts">' + Array.from({ length: g.cap }, function (_, i) {
            return '<button type="button" class="mk-opt" aria-pressed="' + (g.bids[myTeam] === i + 1) + '" data-act="' + esc(JSON.stringify({ t: "bid", value: i + 1 })) + '">' + (i + 1) + " تلميح" + (g.bids[myTeam] === i + 1 ? " 🔒" : "") + "</button>";
          }).join("") + "</div>" + (g.bids[myTeam] != null && g.bids[myTeam] !== "locked" ? '<p class="mk-sub">مزايدتكم: ' + g.bids[myTeam] + " — تقدرون تغيّرونها قبل ما يقفل الخصم</p>" : "");
        } else h += '<p class="mk-sub">المزايدات: ' + g.bids.map(function (b, t) { return esc(v.teams[t].name) + ": " + (b == null ? "⏳" : b); }).join(" · ") + "</p>";
      } else {
        if (!isHost && g.item.c && g.item.c.length)
          h += '<div class="mk-secret">🔎 تلميحاتكم (' + g.cluesShown + " من " + (g.clueTotal || g.cluesShown) + " — تنكشف واحداً واحداً):<br>" + g.item.c.map(function (c, i) { return (i + 1) + ". " + esc(c); }).join("<br>") + "</div>";
        else if (!isHost) h += wait("الخصم يرى تلميحاته ويجيب… إذا غلط، التلميحات كلها لكم!");
        var canAnswer = !isHost && (g.step === "race" || myTeam === g.winTeam);
        if (canAnswer) h += textForm("revealAns", "وش المخفي؟", "أجب", { t: "answer" });
        if (g.pending) h += '<p class="mk-big">الإجابة: «' + esc(g.pending.text || "سرّية") + "» — الحكم يقرر</p>";
        if (g.step === "roundEnd") h += '<p class="mk-big mk-center">المخفي كان: «' + esc(g.item.a) + "»</p>";
      }
    }
    else if (g.id === "warret") {
      h += subBars(v, 2) + '<p class="mk-sub">الجولة ' + (g.round + 1) + " من " + (v.only ? (v.roundsTarget || ROUNDS) : 3) + '</p><p class="mk-big mk-center">القائمة: ' + esc(g.list.q) + "</p>";
      if (isHost && g.list.ex) h += '<div class="mk-secret">🔒 أمثلة للحكم: ' + esc(g.list.ex) + "</div>";
      if (g.step === "auction") {
        h += '<p class="mk-big mk-center">المزايدة الحالية: <b>' + g.bid + "</b>" + (g.bidder != null ? " على «" + esc(v.teams[g.bidder].name) + "»" : " — افتحوا المزايدة من ٣") +
          "<br>الدور: «" + esc(v.teams[g.turn].name) + "» ⭐ · " + (g.turnSecs || 15) + " ثانية للدور (تقصر كل ما طالت المزايدة، وانتهاؤها = تمرير، والمرّر ما يرجع)</p>" +
          (g.namers ? '<p class="mk-sub mk-center">المسمّيان المعلنان (يتبدّلان كل جولة): ' + g.namers.map(function (n, t) { return esc(v.teams[t].name) + ": " + esc(pname(v, n)) + " يسمّي"; }).join(" · ") + " — زايدوا وأنتم عارفين مين بيتحمّلها</p>" : "");
        if (!isHost && myTeam === g.turn && !canRole(v, g.auctioneers && g.auctioneers[myTeam], pid))
          h += wait("تشاوروا بصوت — مزايد فريقكم «" + esc(pname(v, g.auctioneers[myTeam])) + "» يزايد من جواله");
        else if (!isHost && myTeam === g.turn) {
          h += '<div class="mk-opts">' + [1, 2, 3].map(function (d) {
            var val = Math.max(3, g.bid + d); if (val > ((g.list && g.list.cap) || 15)) return ""; // سقف القائمة (عدالة)
            return '<button type="button" class="mk-opt" data-act="' + esc(JSON.stringify({ t: "raise", value: val })) + '">أزايد ' + val + "</button>";
          }).join("") + "</div>" + '<div class="mk-row">' + btn("✋ أمرّر", { t: "pass" }, "ghost") + "</div>";
        }
      } else if (g.step === "naming" || g.step === "roundEnd") {
        var valid = g.items.filter(function (x) { return x.valid; }).length;
        h += '<p class="mk-big">' + esc(pname(v, g.namer)) + " يسمّي: " + valid + " مسجّلة غير مشطوبة من " + g.bid + '</p>' +
          '<div class="mk-prog"><i style="width:' + Math.min(100, valid / g.bid * 100) + '%"></i></div>' +
          '<ul class="mk-items">' + g.items.map(function (x, i) {
            return '<li class="' + (x.valid ? "" : "struck") + '">' +
              (isHost && g.step === "naming" ? '<button type="button" title="شطب/إرجاع" aria-pressed="' + (!x.valid) + '" aria-label="' + esc(x.text) + (x.valid ? " — مسجّل، اضغط للشطب" : " — مشطوب، اضغط للإرجاع") + '" data-act="' + esc(JSON.stringify({ t: "strike", i: i })) + '">' + esc(x.text) + (x.valid ? " ✓" : " ✗") + "</button>" : esc(x.text)) + "</li>";
          }).join("") + "</ul>";
        if (g.step === "naming" && !isHost && pid === g.namer) h += textForm("warretItem", "عنصر واحد كل مرة…", "أضف", { t: "item" });
        if (g.step === "naming" && isHost) h += '<p class="mk-sub">المسمّي يكتب بقناة وحدة — العنصر «مسجّل» لا «صحيح» حتى يشطب الحكم الخاطئ بضغطه.</p>' +
          '<div class="mk-row">' + btn("⏹️ إنهاء التسمية واحتسابها", { t: "endNaming" }, "coral") + "</div>";
      }
    }
    else if (g.id === "shafra") {
      var shRounds = g.totalRounds || 1;
      if (shRounds > 1) {
        h += '<p class="mk-sub mk-center">الجولة ' + (g.round + 1) + " من " + shRounds +
          " · مجموع الجولات: " + (g.roundWins || [0, 0])[0] + " — " + (g.roundWins || [0, 0])[1] + "</p>";
        h += [0, 1].map(function (t) {
          var rw = (g.roundWins || [0, 0])[t];
          return '<div class="mk-row"><span style="min-width:110px;font-weight:900">' + esc(v.teams[t].name) + ": " + rw + '</span>' +
            '<div class="mk-bar"><i style="width:' + Math.min(100, rw / shRounds * 100) + '%"></i></div></div>';
        }).join("");
      } else h += subBars(v, 4);
      [0, 1].forEach(function (t) {
        var tm = g.teams[t];
        h += '<p class="mk-sub"><b>' + esc(v.teams[t].name) + "</b>: " + tm.solved.filter(Boolean).length + "/٥ كلمات باللوحة · التلميح: " +
          esc(pname(v, tm.giver)) + " ← التخمين: " + esc(pname(v, tm.guesser)) + " (الأدوار تدور مع كل كلمة)</p>";
      });
      h += '<div class="mk-slots">' + g.words.map(function (w, i) {
        var solved = myTeam >= 0 ? g.teams[myTeam].solved[i] : (g.teams[0].solved[i] || g.teams[1].solved[i]);
        return '<span class="mk-slot' + (solved ? " solved" : "") + '">' + (solved ? "✓ " : "") + esc(w) + "</span>";
      }).join("") + "</div>";
      if (g.step === "roundEnd") h += wait("🏁 انتهت اللوحة — الجولة التالية بعد ثوانٍ" + (isHost ? "، أو اضغط «الجولة التالية» بلوحة الحكم" : ""));
      else if (isHost) {
        h += '<div class="mk-secret">🔒 للحكم: الكلمات: <b>' + g.words.map(esc).join(" · ") + "</b></div>";
        g.teams.forEach(function (tm, t) {
          if (tm.clue && tm.clue.status === "review")
            h += '<p class="mk-big">' + esc(v.teams[t].name) + " يلمّح لـ«" + esc(g.words[tm.clue.word]) + "» بـ: «" + esc(tm.clue.text) + "»</p>" +
              '<p class="mk-sub">ارفض المشتق والمرادف القريب وكلمة من اللوحة — المؤقت واقف ولا لعب أثناء المراجعة.</p>' +
              '<div class="mk-row">' + btn("✅ قبول التلميح", { t: "clueJudge", team: t, accept: true }, "teal") +
              btn("❌ رفضه", { t: "clueJudge", team: t, accept: false }, "coral") + "</div>";
          if (tm.lastGuess)
            h += '<p class="mk-sub">آخر تخمين خاطئ آلياً من ' + esc(v.teams[t].name) + ": «" + esc(tm.lastGuess.text) + "» (الكلمة: " + esc(g.words[tm.lastGuess.word]) + ")</p>" +
              '<div class="mk-row">' + btn("✅ احتسابه صح (صيغة مقبولة)", { t: "acceptGuess", team: t }, "small teal") + "</div>";
          if (tm.log && tm.log.length)
            h += '<p class="mk-sub">' + esc(v.teams[t].name) + ": " + tm.log.slice(-4).map(esc).join(" · ") + "</p>";
        });
      } else if (myTeam >= 0) {
        var mine = g.teams[myTeam];
        var anyReview = g.teams.some(function (tm) { return tm.clue && tm.clue.status === "review"; });
        var passBtn = mine.clue && mine.clue.status === "approved" && !anyReview && (mine.passes || 0) < 2
          ? '<div class="mk-row" style="justify-content:center">' + btn("⏭️ تخطي التلميح (باقي " + (2 - (mine.passes || 0)) + ")", { t: "passClue" }, "ghost") + "</div>" : "";
        if (pid === mine.guesser && mine.clue && mine.clue.status === "approved" && !anyReview) {
          h += '<p class="mk-big mk-center">التلميح: «' + esc(mine.clue.text) + '» — وش الكلمة؟</p>' +
            '<p class="mk-sub mk-center">باقي ' + (3 - ((mine.clue.wrongs || []).length)) + " محاولات على هذا التلميح" +
            ((mine.clue.wrongs || []).length ? " · جرّبت: " + mine.clue.wrongs.map(esc).join("، ") : "") + "</p>" +
            textForm("shafraGuess", "الكلمة…", "خمّن", { t: "guessWord", word: mine.clue.word }) + passBtn;
        } else if (pid === mine.giver && !mine.clue) {
          var clueKey = v.gi + ":" + g.round + ":" + pid;
          var selWord = (clueDraft && clueDraft.key === clueKey && !mine.solved[clueDraft.word]) ? clueDraft.word
            : mine.solved.findIndex(function (x) { return !x; });
          h += '<p class="mk-big">اختر كلمة واكتب تلميحاً عربياً من كلمة واحدة (مو مشتقاً ولا مرادفاً ولا كلمة من اللوحة):</p><div class="mk-opts">' +
            g.words.map(function (w, i) {
              return mine.solved[i] ? "" : '<button type="button" class="mk-opt" data-clueword="' + i + '" aria-pressed="' + (i === selWord) + '" data-act="' + esc(JSON.stringify({ t: "_clueWord", word: i, key: clueKey })) + '">' + esc(w) + "</button>";
            }).join("") + '</div><div class="mk-row"><input class="mk-in" id="clueText" maxlength="30" placeholder="تلميح واحد…" style="flex:1;min-width:160px">' +
            '<button type="button" class="mk-btn" id="clueSend" data-input="clueText" data-act="' + esc(JSON.stringify({ t: "clue", word: selWord })) + '">أرسل للحكم</button></div>';
        } else if (pid === mine.giver && mine.clue)
          h += wait(mine.clue.status === "review" ? "⏸️ تلميحك عند الحكم والمؤقت واقف…" :
            anyReview ? "⏸️ تلميح الخصم عند الحكم والمؤقت واقف — لا لعب أثناء المراجعة" :
            "✅ تلميحك «" + esc(mine.clue.text) + "» وصل زميلك — يخمّن الآن") + passBtn;
        else if (pid === mine.guesser)
          h += wait(anyReview ? "⏸️ تلميح عند الحكم والمؤقت واقف — لا تخمين أثناء المراجعة" : "⏳ زميلك يجهّز تلميحاً يراجعه الحكم…");
        else h += wait("⏳ دورك يجي بتدوير الأدوار مع الكلمة أو الجولة التالية — التلميح ما يوصلك الحين حتى لا تهمس للمخمّن");
        if ((pid === mine.giver || pid === mine.guesser) && mine.log && mine.log.length)
          h += '<p class="mk-sub">سجل فريقكم: ' + mine.log.slice(-4).map(esc).join(" · ") + "</p>";
      }
    }
    else if (g.id === "oskari" || g.id === "silent") {
      h += '<p class="mk-big mk-center">دور «' + esc(v.teams[g.turnTeam].name) + "» ⭐</p>" +
        '<div class="mk-mime-score" aria-label="بطاقات الفريقين">' + [0, 1].map(function (t) {
          return '<span class="mk-mime-team t' + t + (g.turnTeam === t ? " now" : "") + '">' + (t === 0 ? "🟠 " : "🔵 ") +
            esc(v.teams[t].name) + " · 🎴 " + g.got[t] + "</span>";
        }).join("") + "</div>" +
        '<p class="mk-big mk-center">الممثل: ' + esc(pname(v, g.actor)) + " 🎭 · المخمّن: " + esc(pname(v, g.guesser)) + "</p>";
      if (isHost) h += '<div class="mk-secret">🔒 للحكم: البطاقة <b>' + esc(g.cards[g.cardIdx]) + "</b></div>";
      if (!isHost && pid === g.actor) h += '<div class="mk-secret mk-center"><span class="mk-big">🎭 مثّل: ' + esc(g.card || "") + "</span><br>بلا كلام ولا إشارة حروف!</div>" +
        (v.phase === "sudden" ? "" : '<div class="mk-row" style="justify-content:center">' + btn("⏭️ تخطي البطاقة (باقي " + Math.max(0, (g.skipMax || 3) - (g.skips || 0)) + ")", { t: "skipCard" }, "ghost") + "</div>");
      if (!isHost && pid === g.guesser && !g.violation) h += textForm("mimeGuess", "وش يمثّل؟ اكتب أو قل بصوت", "خمّن", { t: "guess" });
      if (g.pending) h += '<p class="mk-big mk-center">التخمين: «' + esc(g.pending.text || "سرّي") + "»</p>";
      if (g.violation) {
        h += '<p class="mk-big mk-center">🚨 مخالفة مرصودة! المؤقت واقف والحكم يقرر</p>';
        if (isHost) h += '<div class="mk-row" style="justify-content:center">' +
          btn("🚨 مخالفة ثابتة — تُلغى البطاقة", { t: "ruleViolation", upheld: true }, "coral") +
          btn("✅ لا مخالفة — كمّلوا", { t: "ruleViolation", upheld: false }, "teal") + "</div>";
      } else if (!isHost && myTeam >= 0 && myTeam !== g.turnTeam)
        h += '<div class="mk-row" style="justify-content:center"><button type="button" class="mk-btn coral" ' +
          (g.challenges[myTeam] > 0 ? "" : "disabled") + ' data-act="' + esc(JSON.stringify({ t: "violation" })) + '">🚨 مخالفة! (باقي ' + g.challenges[myTeam] + ")</button></div>";
      if (isHost && !g.violation && v.phase !== "sudden") h += '<div class="mk-row">' + btn("⏭️ تخطي البطاقة (باقي " + Math.max(0, (g.skipMax || 3) - (g.skips || 0)) + ")", { t: "skipCard" }, "small ghost") + "</div>";
    }
    else if (g.id === "impossible") {
      h += subBars(v, v.only ? (v.roundsTarget || ROUNDS) : 3) + '<p class="mk-big mk-center">' + esc(g.riddle.q) + "</p>";
      /* شاشة الحكم شاشة عرض للكل: الجواب ما يظهر عليها قبل الكشف،
         وإلا قرأه الفريقان أثناء القفل. عند الكشف يظهر للجميع أصلًا تحت */
      if (isHost && (g.step === "reveal" || g.step === "roundEnd")) h += '<div class="mk-secret">🔒 للحكم: الجواب <b>' + esc(g.riddle.a) + "</b> — " + esc(g.riddle.why) +
        ((g.riddle.accept && g.riddle.accept.length) ? "<br>✅ تنقبل أيضًا: " + g.riddle.accept.map(esc).join("، ") : "") + "</div>";
      else if (isHost) h += '<div class="mk-secret">🔒 الجواب محجوب عن شاشة العرض حتى الكشف — ما أحد يقرأه قبل القفل</div>';
      if (g.step === "lock") {
        if (!isHost && myTeam >= 0 && g.answers[myTeam] == null && canRole(v, g.answerers && g.answerers[myTeam], pid))
          h += (g.answerers ? '<p class="mk-sub mk-center">أنت مجيب فريقكم المعلن هذي الجولة (يتبدّل كل جولة) — تشاوروا بصوت واقفلها أنت</p>' : "") + textForm("impAns", "إجابتكم السرية…", "اقفل الإجابة 🔒", { t: "answer" });
        else if (!isHost && myTeam >= 0 && g.answers[myTeam] == null && g.answerers)
          h += wait("تشاوروا بصوت — مجيب فريقكم «" + esc(pname(v, g.answerers[myTeam])) + "» يقفل الإجابة من جواله");
        else h += wait(g.answers.map(function (a, t) { return esc(v.teams[t].name) + ": " + (a == null ? "⏳ يكتب" : "🔒 قفل"); }).join(" · "));
      } else if (g.step === "countReveal") {
        h += '<div class="mk-count" data-count>3</div><p class="mk-big mk-center">انقفلت الإجابات… الكشف 🧩</p>';
      } else {
        h += [0, 1].map(function (t) {
          return '<div class="mk-secret' + (g.judged[t] == null ? "" : g.judged[t] ? " mk-ok" : " mk-bad") + '"><b>' + esc(v.teams[t].name) + ":</b> «" + esc(g.answers[t] || "—") + "» " +
            (g.judged[t] == null ? (isHost ? btn("✅ صح", { t: "judgeTeam", team: t, accept: true }, "small teal") + " " + btn("❌ غلط", { t: "judgeTeam", team: t, accept: false }, "small coral") : "⏳ الحكم يحكّم")
              : g.judged[t] ? "✅" : "❌") + "</div>";
        }).join("") + '<p class="mk-big mk-center">الجواب: «' + esc(g.riddle.a) + "» — " + esc(g.riddle.why) +
          ((g.riddle.accept && g.riddle.accept.length) ? "<br>✅ تنقبل أيضًا: " + g.riddle.accept.map(esc).join("، ") : "") + "</p>";
      }
    }
    else if (g.id === "telepathy") {
      h += subBars(v, v.only ? (v.roundsTarget || ROUNDS) : 4) + '<p class="mk-big mk-center">الموضوع: ' + esc(g.prompt) + "</p>";
      if (g.step === "write") {
        var inPair = myTeam >= 0 && g.pairs[myTeam].indexOf(pid) >= 0;
        if (!isHost && inPair && g.inputs[pid] == null) h += textForm("teleWord", "كلمة واحدة سرّية…", "أرسل سرًّا 🧠", { t: "write" });
        else h += wait("الزميلان يكتبان بنفس الوقت… " + g.pairs.map(function (pr, t) {
          return esc(v.teams[t].name) + ": " + pr.map(function (x) { return g.inputs[x] == null ? "⏳" : "🔒"; }).join(" ");
        }).join(" · "));
      } else {
        h += [0, 1].map(function (t) {
          return '<div class="mk-secret ' + (g.matched[t] ? "mk-ok" : "mk-bad") + '"><b>' + esc(v.teams[t].name) + ":</b> " +
            g.pairs[t].map(function (x) { return esc(pname(v, x)) + ": «" + esc(g.inputs[x] || "—") + "»"; }).join(" · ") +
            (g.matched[t] ? " 🧠 تطابق!" : " 🌗 لا تطابق") +
            (isHost && g.step === "reveal" && !g.autoTele && g.inputs[g.pairs[t][0]] && g.inputs[g.pairs[t][1]] &&
             window.MakrakMatch.norm(g.inputs[g.pairs[t][0]]) !== window.MakrakMatch.norm(g.inputs[g.pairs[t][1]])
              ? ' <span class="mk-row">' + btn(g.matched[t] ? "إلغاء الاحتساب" : "احتسابها قريبة ✅", { t: "toggleMatch", team: t }, "small ghost") + "</span>" : "") + "</div>";
        }).join("");
        if (g.autoTele) h += wait("✅ التطابق الحرفي انحسب تلقائياً — الجولة التالية بعد ثوانٍ");
        else if (isHost && g.step === "reveal") h += '<div class="mk-row">' + btn("تأكيد والجولة التالية ←", { t: "confirmTele" }, "coral") + "</div>";
      }
    }
    else if (g.id === "distribute") {
      var dRounds = v.only ? (v.roundsTarget || ROUNDS) : 3;
      var arD = function (n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); };
      var pipsD = function (val, max) {
        var s = ""; for (var i = 0; i < max; i++) s += '<i class="' + (i < val ? "" : "off") + '"></i>'; return s;
      };
      var payD = '<details class="mkd-pay"><summary>🪙 كيف تُحسب النقاط؟</summary>' +
        '<p>نقاطك = مجموع الأصغر في كل صندوق بين توقّعك وتوزيع الخصم: خصمك وزّع ٦-٣-١ وتوقّعت ٥-٣-٢؟ نقاطك ٥+٣+١ = ٩ من ١٠. ' +
        'توزيعك أنت لا يجيب نقاطاً؛ وظيفته يصعّب توقّع الخصم — والمتوازن ٤-٣-٣ أسهل ما يُقرأ، فاستقطب أو خادع بعكس مكانة الصناديق.</p></details>';
      h += subBars(v, dRounds * 10) +
        '<div class="mkd-head"><span class="mkd-round">الجولة ' + arD(g.round + 1) + ' من ' + arD(dRounds) + '</span>' +
        '<p class="mkd-theme">' + esc(g.theme.q) + "</p></div>";
      if (g.step === "input") {
        /* ١ضد١: الموزّع هو المتوقّع نفسه — يعرض التوزيع أولاً ثم التوقّع،
           وإلا ما وصل للتوقّع أبدًا وانتظر الجميع ٩٠ث كل جولة */
        var bothRoles = myTeam >= 0 && g.roles[myTeam].distributor === pid && g.roles[myTeam].predictor === pid;
        var role = myTeam >= 0 ? (bothRoles ? (!g.dist[myTeam] ? "distribute" : !g.pred[myTeam] ? "predict" : null)
          : g.roles[myTeam].distributor === pid ? "distribute" : g.roles[myTeam].predictor === pid ? "predict" : null) : null;
        var mineDone = myTeam >= 0 && (bothRoles ? (g.dist[myTeam] && g.pred[myTeam])
          : ((role === "distribute" && g.dist[myTeam]) || (role === "predict" && g.pred[myTeam])));
        h += '<div class="mkd-status">' + [0, 1].map(function (t) {
          return '<span class="mkd-chip' + (g.dist[t] ? " done" : "") + '">' + (t === 0 ? "🟠 " : "🔵 ") + esc(v.teams[t].name) +
            " · موزّع " + esc(pname(v, g.roles[t].distributor)) + (g.dist[t] ? " 🔒" : " ⏳") + "</span>" +
            '<span class="mkd-chip' + (g.pred[t] ? " done" : "") + '">' + (t === 0 ? "🟠 " : "🔵 ") + esc(v.teams[t].name) +
            " · متوقّع " + esc(pname(v, g.roles[t].predictor)) + (g.pred[t] ? " 🔒" : " ⏳") + "</span>";
        }).join("") + "</div>";
        if (!isHost && role && !mineDone) {
          var distKey = matchUid + ":" + v.gi + ":" + g.round + ":" + role + ":" + pid; // matchUid: مسودة مباراة سابقة ما تتسرب للإعادة
          /* مسودة متوازنة مدوّرة حسب الجولة: لا ترسيخ دائم على الصندوق الأول */
          var draftVals = (distDraft && distDraft.key === distKey) ? distDraft.vals : [[4, 3, 3], [3, 4, 3], [3, 3, 4]][g.round % 3];
          var cMin = role === "distribute" ? 1 : 0, cMax = role === "distribute" ? 6 : 10;
          var draftSum = draftVals.reduce(function (s, x) { return s + x; }, 0);
          h += '<div class="mkd-role' + (role === "predict" ? " pred" : "") + '">' +
            (role === "distribute"
              ? "🪙 أنت الموزّع — اخفِ ١٠ توكنات على الصناديق الثلاثة (١–٦ لكل صندوق)" +
                "<small>زميلك يتوقّع توزيع الخصم بنفس الوقت، ومتوقّع الخصم يحاول يقرأ توزيعك أنت — لا تخليه سهلاً.</small>"
              : "🔮 أنت المتوقّع — اقرأ «" + esc(v.teams[1 - myTeam].name) + "» وتوقّع كيف وزّعوا توكناتهم" +
                "<small>وزّع ١٠ توقّعاً على صناديقهم؛ كل توكن في مكانه نقطة. التوقّع المتوازن آمن، والقراءة الجريئة تكسب أكثر.</small>") +
            "</div>" +
            '<div class="mkd-boxes">' + g.theme.boxes.map(function (b, i) {
              return '<div class="mkd-box"><div class="bn">' + esc(b) + '</div>' +
                '<div class="mkd-pips" id="distPips' + i + '" aria-hidden="true">' + pipsD(draftVals[i], cMax) + "</div>" +
                '<div class="mkd-ctl">' +
                '<button type="button" data-stepbtn="' + i + '" data-stepd="-1" aria-label="نقّص توكن من ' + esc(b) + '"' +
                  (draftVals[i] <= cMin ? " disabled" : "") +
                  ' data-act="' + esc(JSON.stringify({ t: "_step", i: i, d: -1, min: cMin, max: cMax, key: distKey })) + '">−</button>' +
                '<span class="val" id="dist' + i + '" data-val="' + draftVals[i] + '" role="status" aria-label="' + esc(b) + ': ' + arD(draftVals[i]) + ' توكنات">' + arD(draftVals[i]) + "</span>" +
                '<button type="button" data-stepbtn="' + i + '" data-stepd="1" aria-label="زوّد توكن في ' + esc(b) + '"' +
                  (draftVals[i] >= cMax ? " disabled" : "") +
                  ' data-act="' + esc(JSON.stringify({ t: "_step", i: i, d: 1, min: cMin, max: cMax, key: distKey })) + '">+</button>' +
                "</div></div>";
            }).join("") + "</div>" +
            '<p class="mkd-sum ' + (draftSum === 10 ? "ok" : "bad") + '" id="distSum" aria-live="polite"><span class="pill">' +
              (draftSum === 10 ? "✅ المجموع ١٠ — جاهز للقفل" : "المجموع " + arD(draftSum) + " / ١٠") + "</span></p>" +
            '<div class="mkd-lock"><button type="button" class="mk-btn coral" id="distLock"' + (draftSum !== 10 ? " disabled" : "") +
              ' data-act="' + esc(JSON.stringify({ t: "_distSubmit", kind: role })) + '">اقفل سرًّا 🔒</button></div>';
        } else if (!isHost) h += wait(mineDone ? "🔒 انقفل إدخالك — ننتظر الباقين للكشف" : "زميلك يوزّع/يتوقّع الآن…");
        else h += wait("الموزّعون والمتوقّعون يقفلون سرًّا من جوالاتهم… 🪙");
        h += payD;
      } else if (g.step === "countReveal") {
        h += '<div class="mk-count" data-count>3</div><p class="mk-big mk-center">انقفلت التوزيعات… الكشف 🪙</p>' +
          '<div class="mkd-status">' + g.theme.boxes.map(function (b) { return '<span class="mkd-chip">' + esc(b) + "</span>"; }).join("") + "</div>";
      } else {
        /* الكشف: كل كتلة تقارن توقّع فريق بتوزيع خصمه صندوقاً صندوقاً، والأصغر مبرز */
        h += [0, 1].map(function (t) {
          var opp = 1 - t;
          return '<div class="mkd-reveal"><h3>🔮 توقّع «' + esc(v.teams[t].name) + '» × توزيع «' + esc(v.teams[opp].name) +
            '» = <span class="gain">+' + arD(g.gained[t]) + '</span> من ١٠</h3>' +
            '<div class="mkd-rrow head"><span class="bn">الصندوق</span><span>توقّعهم</span><span>توزيع الخصم</span><span>أصبت</span></div>' +
            g.theme.boxes.map(function (b, i) {
              var hit = Math.min(g.pred[t][i], g.dist[opp][i]);
              return '<div class="mkd-rrow"><span class="bn">' + esc(b) + '</span>' +
                '<span class="num">' + arD(g.pred[t][i]) + '</span><span class="num">' + arD(g.dist[opp][i]) + "</span>" +
                '<span class="hit">+' + arD(hit) + "</span></div>";
            }).join("") + "</div>";
        }).join("") + payD;
      }
    }
    else if (g.id === "trust") {
      var trustMult = (g.totalRounds || 5) > 1 && g.round === (g.totalRounds || 5) - 1 ? 2 : 1;
      var pay = function (a, b) { return AR_N(a * trustMult) + " / " + AR_N(b * trustMult); };
      h += subBars(v, 22) + '<p class="mk-big mk-center">' + esc(g.scene) + "</p>" +
        '<table class="mk-table"><caption class="mk-sub">العوائد: نقاطك / نقاط الخصم حسب قراري الفريقين</caption>' +
        '<tr><th scope="col"></th><th scope="col">الخصم: عون 🤝</th><th scope="col">الخصم: تخريب 😈</th></tr>' +
        '<tr><th scope="row">أنت: عون 🤝</th><td>' + pay(3, 3) + "</td><td>" + pay(0, 5) + "</td></tr>" +
        '<tr><th scope="row">أنت: تخريب 😈</th><td>' + pay(5, 0) + "</td><td>" + pay(1, 1) + "</td></tr></table>" +
        '<p class="mk-sub mk-center">الجولة ' + (g.round + 1) + "/" + (g.totalRounds || 5) + (trustMult === 2 ? " · الأخيرة ×٢!" : "") + " · قائدا حسم التعادل: " +
        g.captains.map(function (c, t) { return esc(v.teams[t].name) + ": " + esc(pname(v, c)); }).join(" · ") + "</p>";
      var myVote = (!isHost && g.votes) ? g.votes[pid] : null;
      var votedN = [0, 1].map(function (t) {
        return v.teams[t].players.filter(function (p) { return g.votes && g.votes[p.pid]; }).length;
      });
      if (g.step === "discuss") {
        h += wait("🗣️ وقت النقاش: تقنعون الخصم بالعون… وتصدّقونه؟ بعدها كل لاعب يصوّت سرًّا والأغلبية تحسم.");
        if (isHost) h += '<div class="mk-row" style="justify-content:center">' + btn("إنهاء النقاش والتصويت ←", { t: "endDiscuss" }, "coral") + "</div>";
      } else if (g.step === "lock") {
        if (!isHost && myTeam >= 0)
          h += '<p class="mk-sub mk-center">' + (myVote ? "صوتك محفوظ — تقدر تغيّره لين يصوّت الكل." : "صوّت سرًّا: أغلبية فريقك تحسم، والقائد يحسم التعادل بس.") + '</p><div class="mk-opts">' +
            '<button type="button" class="mk-opt" aria-pressed="' + (myVote === "help") + '" data-act="' + esc(JSON.stringify({ t: "choose", choice: "help" })) + '">🤝 عون</button>' +
            '<button type="button" class="mk-opt" aria-pressed="' + (myVote === "sabotage") + '" data-act="' + esc(JSON.stringify({ t: "choose", choice: "sabotage" })) + '">😈 تخريب</button></div>' +
            wait([0, 1].map(function (t) { return esc(v.teams[t].name) + ": صوّت " + votedN[t] + " من " + v.teams[t].players.length; }).join(" · "));
        else h += wait([0, 1].map(function (t) { return esc(v.teams[t].name) + ": صوّت " + votedN[t] + " من " + v.teams[t].players.length + " 🔒"; }).join(" · "));
      } else if (g.step === "countReveal") {
        h += '<div class="mk-count" data-count>3</div><p class="mk-big mk-center">انقفلت الأصوات… الكشف 🤝</p>';
      } else if (g.gained) {
        h += '<p class="mk-big mk-center">' + [0, 1].map(function (t) {
          var tal = g.tally && g.tally[t] ? " (عون " + g.tally[t][0] + " · تخريب " + g.tally[t][1] + ")" : "";
          return esc(v.teams[t].name) + ": " + (g.choices[t] === "help" ? "عون 🤝" : "تخريب 😈") + tal + " (+" + g.gained[t] + ")";
        }).join(" · ") + "</p>";
      }
    }
    else if (g.id === "izhalni") {
      var izhTotal = v.only ? (v.roundsTarget || ROUNDS) : 4;
      var izhLock = function (x) { return x != null ? "🔒" : "⏳"; }; // حالة قفل فقط، بلا كشف قيمة (عرض اللاعب يحجبها أصلًا)
      var izhLone = [0, 1].some(function (t) { return g.roles[t].subject === g.roles[t].predictor; });
      h += subBars(v, izhTotal) +
        '<p class="mk-sub mk-center mki-round">الجولة ' + (g.round + 1) + " من " + izhTotal + " · التطابقات " + g.sub[0] + " — " + g.sub[1] + "</p>" +
        '<p class="mk-big mk-center mki-q">' + esc(g.item.q) + "</p>" +
        '<p class="mk-sub mk-center">' + [0, 1].map(function (t) {
          return esc(v.teams[t].name) + ": " + esc(pname(v, g.roles[t].subject)) + " يجاوب عن نفسه " + izhLock(g.self[t]) +
            "، و" + esc(pname(v, g.roles[t].predictor)) + " يتوقّع " + izhLock(g.pred[t]);
        }).join("<br>") + "</p>";
      if (izhLone) h += '<p class="mk-alert" role="alert">⚠️ فريق بلاعب واحد ما يقدر يطابق نفسه في «ازهلني» — نقاطه مستحيلة هذي اللعبة. الحكم يقدر ينهيها من لوحته بدل انتظار المهلة كل جولة، أو يكملها للوناسة بلا نقطة للفريق الناقص.</p>';
      if (g.step === "input") {
        var myRole = myTeam >= 0 ? (g.roles[myTeam].subject === pid ? "self" : g.roles[myTeam].predictor === pid ? "predict" : null) : null;
        var myVal = myTeam >= 0 && myRole ? (myRole === "self" ? g.self[myTeam] : g.pred[myTeam]) : null;
        var doneMe = typeof myVal === "number";
        if (!isHost && myRole)
          h += '<p class="mk-big">' + (myRole === "self"
              ? "جاوب عن نفسك سرًّا يا " + esc(pname(v, pid)) + ":"
              : "توقّع إجابة «" + esc(pname(v, g.roles[myTeam].subject)) + "» سرًّا:") + "</p>" +
            '<p class="mk-sub">' + (myRole === "self"
              ? "جاوب بذوقك الحقيقي، مو بما تتوقّع شريكك يختاره — هو يحاول يازهلك."
              : "اختر اللي تعرفه عنه فعلًا، مو اللي تتمنى يجاوبه.") +
            (doneMe ? " اختيارك انقفل وما يتغيّر هذي الجولة." : " انتبه: أول نقرة تنقفل وما تتغيّر.") + '</p><div class="mk-opts mki-opts">' +
            g.item.o.map(function (o, i) {
              return '<button type="button" class="mk-opt" aria-pressed="' + (myVal === i ? "true" : "false") + '"' + (doneMe ? " disabled" : "") + ' data-act="' + esc(JSON.stringify({ t: myRole, value: i })) + '">' + esc(o) + (doneMe && myVal === i ? " 🔒" : "") + "</button>";
            }).join("") + "</div>" + (doneMe ? wait("🔒 اختيارك محفوظ سرًّا — ننتظر الباقين") : "");
        else h += wait("الإجابات السرية تنقفل… 🔒 = قفل، ⏳ = لسه");
      } else {
        h += [0, 1].map(function (t) {
          var samePerson = g.roles[t].subject === g.roles[t].predictor;
          var complete = g.self[t] != null && g.pred[t] != null;
          var match = complete && !samePerson && g.self[t] === g.pred[t];
          return '<div class="mk-secret ' + (match ? "mki-match" : "mki-miss") + '"><b>' + esc(v.teams[t].name) + ":</b> " + esc(pname(v, g.roles[t].subject)) +
            " قال «" + esc(g.self[t] != null ? g.item.o[g.self[t]] : "—") + "» · التوقّع «" + esc(g.pred[t] != null ? g.item.o[g.pred[t]] : "—") + "» " +
            (match ? "💘 تطابق! +١" : samePerson && complete ? "👤 نفس اللاعب — ما تنحسب" : complete ? "🌗 ما تطابقت" : "⏳ ما اكتملت الإجابتان") + "</div>";
        }).join("");
      }
    }
    return h + "</div>";
  }

  home();
})();
