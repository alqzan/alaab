/* «موسوعة الأسئلة» — تصفّح أسئلة حروف وألوف: بالحرف، بالموضوع، بالصعوبة، بالبحث، أو سؤال عشوائي. */
(function () {
  "use strict";
  var D = window.HU_DATA, E = window.HU_ENGINE;
  var $ = function (s) { return document.querySelector(s); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /* تطبيع البحث: فوق تطبيع المحرك نحوّل الأرقام العربية (٢٠٢٢) للاتينية عشان «2022» تلقى «٢٠٢٢» والعكس */
  function normQ(s) { return E.norm(s).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }); }
  /* بدائل تُعرض فقط إذا اختلفت فعلاً عن الجواب (إبريل/أبريل صيغ إملائية للعرض مكررة) وبدون تكرار */
  function shownAlt(q) { var seen = {}, out = []; (q.alt || []).forEach(function (a) { var n = E.norm(a); if (n && n !== E.norm(q.a) && !seen[n]) { seen[n] = 1; out.push(a); } }); return out; }
  var ALL = []; D.letters.forEach(function (L) { (D.questions[L] || []).forEach(function (q) { ALL.push({ id: q.id, L: L, l: q.l, c: q.c, q: q.q, a: q.a, alt: shownAlt(q), nq: normQ(q.q), na: normQ([q.a].concat(q.alt || []).join(" ")), nc: normQ(D.cats[q.c] || q.c) }); }); });
  var PAGE = 30, st = { L: "", c: "", l: 0, q: "", limit: PAGE, all: false, open: {} };
  try { st.all = sessionStorage.getItem("enc_all") === "1"; } catch (e) {}
  function fromHash() {
    st.L = ""; st.c = ""; st.l = 0; st.q = "";
    (location.hash || "").slice(1).split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i < 1) return; var k = kv.slice(0, i), v = kv.slice(i + 1); try { v = decodeURIComponent(v); } catch (e) {}
      if (k === "L" && D.letters.indexOf(v) >= 0) st.L = v; else if (k === "c" && D.cats[v]) st.c = v; else if (k === "l" && (v === "1" || v === "2")) st.l = +v; else if (k === "q") st.q = v; });
  }
  function toHash() { var a = []; if (st.L) a.push("L=" + encodeURIComponent(st.L)); if (st.c) a.push("c=" + encodeURIComponent(st.c)); if (st.l) a.push("l=" + st.l); if (st.q) a.push("q=" + encodeURIComponent(st.q)); try { history.replaceState(null, "", a.length ? "#" + a.join("&") : location.pathname + location.search); } catch (e) {} }
  function anyFilter() { return !!(st.L || st.c || st.l || st.q); }

  /* بحث متعدد الكلمات: كل كلمة لازم تظهر (في السؤال أو الجواب أو الموضوع أو رقم السؤال)، بأي ترتيب */
  var tokCache = { q: null, t: [] };
  function tokens() { if (tokCache.q !== st.q) tokCache = { q: st.q, t: normQ(st.q).split(" ").filter(Boolean) }; return tokCache.t; }
  function match(x, skip) {
    if (skip !== "L" && st.L && x.L !== st.L) return false;
    if (skip !== "c" && st.c && x.c !== st.c) return false;
    if (skip !== "l" && st.l && x.l !== st.l) return false;
    var t = tokens();
    for (var i = 0; i < t.length; i++) if (x.nq.indexOf(t[i]) < 0 && x.na.indexOf(t[i]) < 0 && x.nc.indexOf(t[i]) < 0 && x.id !== t[i]) return false;
    return true;
  }
  /* ترتيب نتائج البحث بالأقرب: جواب يبدأ بالعبارة، ثم جواب يحتويها، ثم سؤال يبدأ بها… */
  function score(x) {
    var t = tokens(), phrase = t.join(" "), s = 0;
    if (x.na === phrase) s += 100; else if (x.na.indexOf(phrase) === 0) s += 60; else if (x.na.indexOf(phrase) >= 0) s += 40;
    if (x.nq.indexOf(phrase) === 0) s += 25; else if (x.nq.indexOf(phrase) >= 0) s += 15;
    t.forEach(function (w) { if (x.na.indexOf(w) >= 0) s += 3; if (x.nq.indexOf(w) >= 0) s += 1; });
    return s;
  }
  function filtered() { var r = ALL.filter(function (x) { return match(x); }); if (tokens().length) r = r.map(function (x, i) { return [score(x), i, x]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).map(function (v) { return v[2]; }); return r; }
  function countBy(skip, key, val) { var n = 0; ALL.forEach(function (x) { if (match(x, skip) && x[key] === val) n++; }); return n; }

  function paintFilters() {
    var tot = ALL.filter(function (x) { return match(x, "L"); }).length;
    $("#letters").innerHTML = '<button type="button" class="lt all" data-L="" aria-pressed="' + (st.L === "") + '">الكل <small style="position:static;margin-inline-start:.3em">' + tot + "</small></button>" +
      D.letters.map(function (L) { var n = countBy("L", "L", L); return '<button type="button" class="lt" data-L="' + L + '" aria-label="حرف ' + L + '" aria-pressed="' + (st.L === L) + '"' + (n || st.L === L ? "" : " disabled") + ">" + L + "<small>" + n + "</small></button>"; }).join("");
    var totc = ALL.filter(function (x) { return match(x, "c"); }).length;
    $("#cats").innerHTML = '<button type="button" class="chip" data-c="" aria-pressed="' + (st.c === "") + '">كل المواضيع<small>' + totc + "</small></button>" +
      Object.keys(D.cats).map(function (c) { var n = countBy("c", "c", c); return '<button type="button" class="chip" data-c="' + c + '" aria-pressed="' + (st.c === c) + '"' + (n || st.c === c ? "" : " disabled") + ">" + esc(D.cats[c]) + "<small>" + n + "</small></button>"; }).join("");
    $("#lvls").innerHTML = [[0, "كل المستويات"], [1, "متوسط"], [2, "صعب"]].map(function (v) { var n = v[0] ? countBy("l", "l", v[0]) : ALL.filter(function (x) { return match(x, "l"); }).length; return '<button type="button" class="chip" data-l="' + v[0] + '" aria-pressed="' + (st.l === v[0]) + '"' + (n || st.l === v[0] ? "" : " disabled") + ">" + v[1] + "<small>" + n + "</small></button>"; }).join("");
  }
  function ansHtml(x) { return '<div class="a" tabindex="-1">' + esc(x.a) + (x.alt.length ? "<small>يُقبل أيضاً: " + x.alt.map(esc).join("، ") + "</small>" : "") + "</div>"; }
  function card(x) {
    var open = st.all || st.open[x.id];
    return '<article class="qc" data-id="' + x.id + '"><div class="lc" aria-hidden="true">' + x.L + '</div><div class="qt">' + esc(x.q) + '</div><div class="tags"><span class="tag">' + esc(D.cats[x.c] || x.c) + '</span><span class="tag' + (x.l === 2 ? " l2" : "") + '">' + (x.l === 2 ? "صعب" : "متوسط") + '</span><span class="tag num" title="رقم السؤال">#' + x.id + "</span></div>" +
      '<div class="ans">' + (open ? ansHtml(x) : '<button type="button" class="show" data-show="' + x.id + '" aria-expanded="false">اضغط لإظهار الجواب</button>') + "</div></article>";
  }
  var cur = [];
  function paintList() {
    cur = filtered(); var n = cur.length;
    $("#count").textContent = ALL.length + " سؤالاً في " + D.letters.length + " حرفاً و" + Object.keys(D.cats).length + " مواضيع";
    $("#meta").textContent = n === ALL.length ? "" : n ? "عرض " + Math.min(n, st.limit) + " من " + n + " نتيجة" : "لا نتائج مطابقة";
    $("#list").innerHTML = n ? cur.slice(0, st.limit).map(card).join("") : '<div class="empty">ما لقينا شي 🤔 جرّبوا كلمة ثانية أو شيلوا بعض الفلاتر.<br><button type="button" class="pill" data-reset="1">↺ تصفير البحث والفلاتر</button></div>';
    var more = $("#more"); more.hidden = n <= st.limit; if (!more.hidden) more.textContent = "عرض المزيد ▾ (باقي " + (n - st.limit) + ")";
    $("#clear").hidden = !st.q;
    $("#reset").hidden = !anyFilter();
    var ra = $("#revall"); ra.setAttribute("aria-pressed", String(st.all)); ra.textContent = st.all ? "🙈 إخفاء الأجوبة" : "👁 إظهار كل الأجوبة";
  }
  function paint() { paintFilters(); paintList(); toHash(); }
  /* إعادة الرسم تستبدل الأزرار فيضيع تركيز لوحة المفاتيح — نرجّعه لنفس الزر */
  function refocus(sel) { var el = document.querySelector(sel); if (el && el.focus) el.focus(); }

  var rcur = null, rshow = false;
  function paintRand() {
    var b = $("#rbox"); if (!rcur) { b.hidden = true; b.innerHTML = ""; return; }
    b.hidden = false;
    if (rcur === "empty") { b.innerHTML = '<p class="qt">لا أسئلة تطابق الفلاتر الحالية 🤔</p><div class="row"><button type="button" class="pill" data-reset="1">↺ تصفير البحث والفلاتر</button><button type="button" class="pill" id="rclose">إغلاق</button></div>'; return; }
    b.innerHTML = '<span class="tag">' + esc(D.cats[rcur.c] || rcur.c) + " · " + (rcur.l === 2 ? "صعب" : "متوسط") + " · #" + rcur.id + '</span><p class="qt"><span class="bl">' + rcur.L + "</span>" + esc(rcur.q) + "</p>" +
      (rshow ? ansHtml(rcur) : '<button type="button" class="show" id="rshow" aria-expanded="false">اضغط لإظهار الجواب</button>') +
      '<div class="row"><button type="button" class="pill gold" id="rnext">🎲 سؤال ثاني</button><button type="button" class="pill" id="rclose">إغلاق</button></div>';
  }
  function random() {
    if (!cur.length) { rcur = "empty"; paintRand(); return; }
    var n = cur[Math.floor(Math.random() * cur.length)]; if (cur.length > 1) while (n === rcur) n = cur[Math.floor(Math.random() * cur.length)];
    rcur = n; rshow = false; paintRand(); var b = $("#rbox"); if (b.scrollIntoView) b.scrollIntoView({ block: "nearest" });
  }
  function resetAll(focusSearch) { st.L = ""; st.c = ""; st.l = 0; st.q = ""; st.limit = PAGE; $("#q").value = ""; rcur = null; paintRand(); paint(); if (focusSearch) $("#q").focus(); }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t) return;
    if (t.hasAttribute("data-reset")) resetAll(true);
    else if (t.hasAttribute("data-L")) { st.L = t.getAttribute("data-L"); st.limit = PAGE; paint(); refocus('.lt[data-L="' + st.L + '"]'); }
    else if (t.hasAttribute("data-c")) { st.c = t.getAttribute("data-c"); st.limit = PAGE; paint(); refocus('.chip[data-c="' + st.c + '"]'); }
    else if (t.hasAttribute("data-l")) { st.l = +t.getAttribute("data-l"); st.limit = PAGE; paint(); refocus('.chip[data-l="' + st.l + '"]'); }
    else if (t.hasAttribute("data-show")) { var id = t.getAttribute("data-show"); st.open[id] = 1; var x = ALL.filter(function (y) { return y.id === id; })[0]; var art = t.closest(".qc"); if (x && art) { art.outerHTML = card(x); refocus('.qc[data-id="' + id + '"] .a'); } }
    else if (t.id === "more") { var before = st.limit; st.limit += PAGE; paintList(); if ($("#more").hidden) { var cards = document.querySelectorAll(".qc"); var el = cards[Math.min(before, cards.length - 1)]; if (el) { var f = el.querySelector(".show, .a"); if (f && f.focus) f.focus(); } } }
    else if (t.id === "rand" || t.id === "rnext") random();
    else if (t.id === "rshow") { rshow = true; paintRand(); refocus("#rbox .a"); }
    else if (t.id === "rclose") { rcur = null; paintRand(); refocus("#rand"); }
    else if (t.id === "revall") { st.all = !st.all; try { sessionStorage.setItem("enc_all", st.all ? "1" : "0"); } catch (er) {} paintList(); }
    else if (t.id === "clear") { st.q = ""; $("#q").value = ""; st.limit = PAGE; paint(); $("#q").focus(); }
    else if (t.id === "reset") resetAll(true);
    else if (t.id === "share") {
      var done = function () { t.textContent = "✓ نُسخ الرابط"; setTimeout(function () { t.textContent = "🔗 نسخ رابط النتائج"; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done, function () {});
      else { var ta = document.createElement("textarea"); ta.value = location.href; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (er) {} ta.remove(); }
    }
  });
  var tm = null;
  $("#q").addEventListener("input", function (e) { var v = e.target.value; clearTimeout(tm); tm = setTimeout(function () { st.q = v.trim(); st.limit = PAGE; paint(); }, 120); });
  $("#q").addEventListener("keydown", function (e) {
    if (e.key === "Escape" && st.q) { st.q = ""; e.target.value = ""; st.limit = PAGE; paint(); }
    else if (e.key === "Enter") { e.preventDefault(); var l = $("#list"); if (l.scrollIntoView) l.scrollIntoView({ block: "start" }); }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "/" && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); $("#q").focus(); } });
  window.addEventListener("hashchange", function () { fromHash(); st.limit = PAGE; $("#q").value = st.q; paint(); });
  fromHash(); $("#q").value = st.q; paint();
  window.ENC = { ALL: ALL, filtered: filtered, st: st };
})();
