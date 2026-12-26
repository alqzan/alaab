/* «فوق ولا تحت؟» (1.73) — محرّك مستقل عن الواجهة: اختيار الأسئلة والنقاط وعرض الأرقام. يشتغل بـNode للاختبار.
   ما فيه أرقام هنا: الأرقام بـjs/jw-hl-data.js وتتحمّل بجهاز المضيف بس، والجوال ياخذ من هالملف العرض وقراءة الرقم.
   البند: {id, mt قياس, n اسم, v قيمة, e إيموجي, s رابط المصدر, sn اسمه, d التاريخ} */
(function (root) {
  "use strict";
  var LIM = { ratio: [0, 2, 1.3, 1.1], year: [0, 15, 5, 2] }; // أقل نسبة/فرق لكل صعوبة: سهل · متوسط · صعب — وتحت الصعب ممنوع
  function byGap(mt) { return mt.L || (mt.y ? LIM.year : null); } // السنوات وترتيب السور والحرارة: بالفرق مو بالنسبة
  /* صعوبة المقارنة: ١ سهل · ٢ متوسط · ٣ صعب · ٠ ممنوعة (متساوية أو متقاربة) */
  function levelOf(mt, a, b) {
    var L = byGap(mt), d = L ? Math.abs(a - b) : a > 0 && b > 0 ? Math.max(a, b) / Math.min(a, b) : 0, e = 1e-9; L = L || LIM.ratio;
    return d >= L[1] - e ? 1 : d >= L[2] - e ? 2 : d >= L[3] - e ? 3 : 0;
  }
  function far(mt, a, b) { var L = byGap(mt); return L ? Math.abs(a - b) > L[1] * 3 : Math.max(a, b) / Math.min(a, b) > 8; } // سهل زيادة: نفضّل الأقرب لو فيه

  /* ---------- اختيار الجولة ----------
   * o = {items, m: القياسات, cats: فئات المضيف (فاضي = الكل), lvl, n: عدد المقارنات, close: 1/0, used: {id:1} باللعبة, seen: {id: رقم الترتيب} من ألعاب قبل, pastM/pastC: {قياس/فئة: كم مرة باللعبة}, rnd}
   * الاتجاه ينختار بالقرعة أول، ثم بند يناسبه ويناسب الصعوبة. ما لقينا؟ سلسلة جديدة ببطاقتين — ما نقلب الاتجاه أبداً. */
  function build(o) {
    var R = o.rnd || Math.random, M = o.m, used = o.used || {}, seen = o.seen || {}, pm = o.pastM || {}, pc = o.pastC || {}, by = {};
    var ri = function (n) { return Math.floor(R() * n); };
    o.items.forEach(function (x) { var mt = M[x.mt]; if (!mt || !(x.v > 0) || (o.cats && o.cats.length && o.cats.indexOf(mt.c) < 0)) return; (by[x.mt] = by[x.mt] || []).push(x); });
    var mix = function (a) { for (var i = a.length - 1; i > 0; i--) { var j = ri(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    /* الجديد أول؛ ولو كلهم انشافوا قبل: من الأقدم */
    var pick = function (a) {
      var f = a.filter(function (x) { return !seen[x.id]; }); if (f.length) return f[ri(f.length)];
      var s = a.slice().sort(function (x, y) { return seen[x.id] - seen[y.id]; }); return s[ri(Math.max(1, Math.ceil(s.length / 3)))];
    };
    function chain(k, lvl) {
      var mt = M[k], pool = by[k].filter(function (x) { return !used[x.id]; }), out = [], mine = {}, cur = null;
      var free = function () { return pool.filter(function (x) { return !mine[x.id]; }); };
      var fit = function (a, dir) {
        var c = free().filter(function (b) { return b !== a && (dir > 0 ? b.v > a.v : b.v < a.v) && levelOf(mt, a.v, b.v) === lvl; });
        if (lvl === 1) { var nr = c.filter(function (b) { return !far(mt, a.v, b.v); }); if (nr.length) c = nr; }
        return c;
      };
      for (var i = 0; i < o.n; i++) {
        var dir = R() < 0.5 ? 1 : -1, c = cur ? fit(cur, dir) : [], fresh = 0;
        if (!c.length) { // سلسلة جديدة
          fresh = 1; cur = null; var as = mix(free()); as.sort(function (x, y) { return (seen[x.id] ? 1 : 0) - (seen[y.id] ? 1 : 0); });
          for (var j = 0; j < as.length && !c.length; j++) { c = fit(as[j], dir); if (c.length) cur = as[j]; }
          if (!c.length) return null;
          mine[cur.id] = 1;
        }
        var b = pick(c); mine[b.id] = 1; out.push({ t: "cmp", a: cur, b: b, dir: dir, fresh: fresh }); cur = b;
      }
      if (o.close) { var cl = free().filter(function (x) { return byGap(mt) || x.v >= (mt.u === "كيلو" ? 20 : 2); }); if (!cl.length) return null; out.push({ t: "close", b: pick(cl) }); }
      return { m: k, c: mt.c, lvl: lvl, st: out };
    }
    var ks = Object.keys(by), tryLv = [o.lvl]; [3, 2, 1].forEach(function (l) { if (l < o.lvl) tryLv.push(l); }); [1, 2, 3].forEach(function (l) { if (tryLv.indexOf(l) < 0) tryLv.push(l); });
    for (var t = 0; t < tryLv.length; t++) {
      var lvl = tryLv[t], rank = {}, cr = {}, less = {}; // less: فئة عليها w (الكورة) تنتظر آخر الصف بـ٦ من ١٠ جولات
      ks.forEach(function (k) { var c = M[k].c, L = by[k]; if (cr[c] == null) { cr[c] = R(); less[c] = M[k].w && R() < 0.6 ? 1000 : 0; } rank[k] = less[c] + (pm[k] || 0) * 40 + (pc[c] || 0) * 10 + cr[c] * 5 + L.filter(function (x) { return seen[x.id]; }).length / L.length * 2 + R(); });
      var ord = ks.filter(function (k) { return lvl <= (M[k].m || 3); }).sort(function (a, b) { return rank[a] - rank[b]; });
      for (var q = 0; q < ord.length; q++) for (var z = 0; z < 4; z++) { var r = chain(ord[q], lvl); if (r) return r; }
    }
    return null;
  }

  /* ---------- النقاط ---------- */
  var P = { ok: 10, sure: 10, close: [30, 20, 10] };
  function bonus(run) { return run >= 6 ? 10 : run >= 3 ? 5 : 0; }
  /* «قرّبها»: الأقرب ٣٠/٢٠/١٠، المتساوين نفس النقاط، ولو اللعبة لاعبين بس: الأول بس */
  function closeRank(vals, truth, players) {
    var L = Object.keys(vals).map(function (id) { return { id: id, d: Math.abs(vals[id] - truth) }; }).sort(function (a, b) { return a.d - b.d; }), out = {}, rk = 0;
    L.forEach(function (x, i) { if (!i || x.d > L[i - 1].d) rk = i; out[x.id] = { d: x.d, rk: rk + 1, pts: rk > 2 || (players <= 2 && rk > 0) ? 0 : P.close[rk] }; });
    return out;
  }
  /* نتيجة لاعب بالجولة: st المراحل، ans[i] = {v: 1/-1, sure} أو {x} أو فاضي، run سلسلته من الجولة اللي قبل، cr = closeRank حقه، upto آخر مرحلة تنحسب، bal رصيده باللعبة قبل الجولة */
  function tally(st, ans, run, cr, upto, bal) {
    var o = { st: [], run: run || 0, best: run || 0, total: bal || 0, add: 0, ok: 0, n: 0, sure: 0, lost: 0 }, last = upto == null ? st.length - 1 : upto;
    for (var i = 0; i <= last; i++) {
      var s = st[i], a = ans[i], r;
      if (s.t === "close") { r = { x: a ? a.x : null, pts: cr ? cr.pts : 0, d: cr ? cr.d : null, rk: cr ? cr.rk : 0, e: cr && s.b ? cr.d / s.b.v : null }; }
      else {
        var hit = !!a && a.v === s.dir; o.n++;
        o.run = hit ? o.run + 1 : 0; if (o.run > o.best) o.best = o.run;
        var bn = hit ? bonus(o.run) : 0, pt = hit ? P.ok + bn : 0;
        if (hit) o.ok++;
        if (a && a.sure) { o.sure++; if (hit) pt += P.sure; else { pt -= P.sure; o.lost += P.sure; } }
        r = { v: a ? a.v : 0, ok: hit ? 1 : 0, sure: a && a.sure ? 1 : 0, bn: bn, run: o.run, pts: pt };
      }
      var before = o.total; o.total = Math.max(0, before + r.pts); r.add = o.total - before; o.st.push(r); // الرصيد ما ينزل تحت الصفر
    }
    o.add = o.total - (bal || 0); return o;
  }
  /* ألقاب النهاية. rounds = [{st: [{t, q, ok, n}], p: {id: tally}}]، nameOf(id) الاسم أو فاضي */
  function titles(rounds, nameOf) {
    var by = {}, hard = null, max = 0;
    rounds.forEach(function (r) {
      Object.keys(r.p).forEach(function (id) {
        var n = nameOf(id); if (!n) return; var b = by[n] || (by[n] = { n: 0, ok: 0, best: 0, lost: 0, cp: 0, e: Infinity }), t = r.p[id];
        b.n += t.n; b.ok += t.ok; b.best = Math.max(b.best, t.best); b.lost += t.lost; max = Math.max(max, b.n);
        t.st.forEach(function (x) { if (x.d != null) { b.cp += x.pts; b.e = Math.min(b.e, x.e == null ? Infinity : x.e); } });
      });
      (r.st || []).forEach(function (s) { if (s.t === "cmp" && s.n > 0 && (!hard || s.ok / s.n < hard.ok / hard.n || (s.ok / s.n === hard.ok / hard.n && s.n > hard.n))) hard = s; });
    });
    var top = function (f, g) { var b = null; Object.keys(by).forEach(function (n) { var v = f(by[n]); if (!(v > 0)) return; var w = g ? g(by[n]) : 0; if (!b || v > b.v || (v === b.v && w > b.w)) b = { n: n, v: v, w: w, o: by[n] }; }); return b; };
    var a = top(function (b) { return b.n >= Math.max(3, max / 2) ? b.ok / b.n : 0; }, function (b) { return b.ok; }), f = top(function (b) { return b.best >= 3 ? b.best : 0; }), l = top(function (b) { return b.lost; }), c = top(function (b) { return b.cp; }, function (b) { return -b.e; }), out = [];
    if (a) out.push(["📚", "الموسوعة", a.n, Math.round(a.v * 100) + "٪ صح (" + a.o.ok + " من " + a.o.n + ")"]);
    if (f) out.push(["🔥", "نار", f.n, "سلسلة " + f.v + " صح"]);
    if (l) out.push(["😅", "واثق زيادة", l.n, "−" + l.v + " بـ«واثق»"]);
    if (c) out.push(["⚖️", "عينه ميزان", c.n, "الأقرب بـ«قرّبها»"]);
    if (hard && hard.ok < hard.n) out.push(["🧠", "أصعب سؤال", hard.q, hard.ok ? "جابها " + hard.ok + " من " + hard.n : "محد جابها"]);
    return out;
  }

  /* ---------- الأرقام: عرض وقراءة ---------- */
  var FEW = { "لقب": ["لقب واحد", "لقبين", "ألقاب"], "هدف": ["هدف واحد", "هدفين", "أهداف"], "سنة": ["سنة وحدة", "سنتين", "سنوات"], "كيلو": ["كيلو", "كيلوين", "كيلو"],
    "آية": ["آية وحدة", "آيتين", "آيات"], "مرة": ["مرة وحدة", "مرتين", "مرات"], "مشاركة": ["مشاركة وحدة", "مشاركتين", "مشاركات"], "سعرة": ["سعرة وحدة", "سعرتين", "سعرات"], "غرام": ["غرام", "غرامين", "غرام"], "يوم": ["يوم واحد", "يومين", "أيام"], "ساعة": ["ساعة", "ساعتين", "ساعات"], "دولة": ["دولة وحدة", "دولتين", "دول"], "لغة": ["لغة وحدة", "لغتين", "لغات"] };
  function comma(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function cut(v, d) { var p = Math.pow(10, d); return String(Math.round(v * p) / p); }
  function short(v) { return v >= 1e12 ? [cut(v / 1e12, 2), "تريليون"] : v >= 999.5e6 ? [cut(v / 1e9, 2), "مليار"] : v >= 999.5e3 ? [cut(v / 1e6, v < 1e8 ? 1 : 0), "مليون"] : v >= 1e4 ? [cut(v / 1e3, v < 1e5 ? 1 : 0), "ألف"] : null; }
  function big(u) { return /^(نسمة|كم²|دولار|نسخة|شخص|مشترك)$/.test(u || ""); } // أرقام كبيرة: تنعرض مختصرة، وبـ«قرّبها» تطلع أزرار ألف/مليون/مليار
  function fmt(v, mt) {
    mt = mt || {}; v = +v; if (!isFinite(v)) return "—"; if (mt.y) return String(Math.round(v));
    var u = mt.u || "", s; if (u === "#") return "رقم " + Math.round(v); if (u === "درجة") return cut(v, 1) + " درجة";
    if (u === "كيلو") { if (v >= 1000) return (v >= 1e4 ? comma(Math.round(v / 1000)) : cut(v / 1000, 1)) + " طن"; if (v < 1) return Math.round(v * 1000) + " غرام"; if (v < 10) return cut(v, 1) + " كيلو"; }
    if (big(u) && (s = short(v))) return s[0] + " " + s[1] + " " + u;
    var n = Math.round(v); if (FEW[u]) { if (n === 1 || n === 2) return FEW[u][n - 1]; if (n >= 3 && n <= 10) return n + " " + FEW[u][2]; }
    return comma(n) + (u ? " " + u : "");
  }
  /* نص اللاعب → رقم: ٠١٢ أو 012، فواصل، وكلمة ألف/مليون/مليار لو كتبها أو ضغط زرها */
  function parse(s, mult) {
    s = String(s == null ? "" : s).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }).replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); }).replace(/٫/g, ".").replace(/[٬,\s]/g, "");
    var m = s.match(/^(\d+(?:\.\d+)?|\.\d+)(ألف|الف|آلاف|مليون|ملايين|مليار|b|m|k)?$/i); if (!m) return NaN;
    var w = { "ألف": 1e3, "الف": 1e3, "آلاف": 1e3, k: 1e3, "مليون": 1e6, "ملايين": 1e6, m: 1e6, "مليار": 1e9, b: 1e9 }[(m[2] || "").toLowerCase()] || +mult || 1, v = parseFloat(m[1]) * w;
    return v >= 0 && v <= 1e15 ? Math.round(v * 1000) / 1000 : NaN;
  }
  /* «34000000 = 34 مليون نسمة» — يشوفها قبل ما يرسل */
  function read(v, mt) { mt = mt || {}; if (!isFinite(v)) return ""; if (mt.y) return "سنة " + Math.round(v); if (mt.u === "#") return fmt(v, mt); var s = v >= 1e4 && short(v); return (s ? s[0] + " " + s[1] : comma(v)) + (mt.u ? " " + mt.u : ""); }

  /* ---------- المحتوى: بنك بنود من الملف المولّد ---------- */
  /* (P2-16) انتهاء المقاييس المتقلبة: بند «حتى 2026» يصير قديماً بصمت.
     المتقلب يُستبعد من البنك بعد سنتين من سنة تاريخه (مشتركو يوتيوب سنة)،
     لين يُحدَّث من مصدره — الثابت (مساحة/آيات/سنة نزول/أعلى حرارة مسجلة — تاريخها سنة الرقم لا سنة القياس) لا ينتهي. */
  var VOLATILE = { pop: 2, goal: 2, wcg: 2, wca: 2, wcf: 2, ucl: 2, gross: 2, sale: 2, lang: 2, yt: 1, tong: 3, bord: 3 };
  function hlExpired(mt, d, year) {
    var ttl = VOLATILE[mt]; if (!ttl) return false;
    var y = parseInt(String(d || "").slice(0, 4), 10);
    return !y || (year || new Date().getFullYear()) > y + ttl;
  }
  function bankOf(D, year) {
    var out = []; if (!D || !D.items) return out;
    Object.keys(D.items).forEach(function (k) { D.items[k].forEach(function (x) { if (hlExpired(k, x[5], year)) return; var s = D.src[x[4]] || []; out.push({ id: k + ":" + x[0], mt: k, n: x[1], v: x[2], e: x[3], s: s[1] || "", sn: s[0] || "", d: String(x[5] || "") }); }); });
    return out;
  }
  /* بند يدوي/مستورد: يا كامل يا سبب الرفض */
  function check(x, M) {
    if (!x || !M[x.mt]) return "القياس غير معروف"; if (!String(x.n || "").trim()) return "الاسم ناقص";
    if (!(+x.v > 0)) return "الرقم لازم يكون أكبر من صفر"; if (M[x.mt].y && !(+x.v >= 1000 && +x.v <= 2100 && +x.v % 1 === 0)) return "السنة غير صحيحة";
    if (!/^https?:\/\/[^\s.]+\.\S+$/.test(String(x.s || ""))) return "رابط المصدر ناقص"; if (!/^\d{4}(-\d{1,2}){0,2}$/.test(String(x.d || "").trim())) return "تاريخ الرقم ناقص (مثل 2024)";
    return "";
  }
  /* CSV: القياس، الاسم، الرقم، التاريخ، رابط المصدر، إيموجي — أول سطر عناوين (عربي أو إنجليزي) */
  function csv(text) {
    var rows = [], row = [], c = "", q = false, i, ch; text = String(text || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
    var sep = (text.split("\n")[0].match(/;/g) || []).length > (text.split("\n")[0].match(/,/g) || []).length ? ";" : text.split("\n")[0].indexOf("\t") >= 0 ? "\t" : ",";
    for (i = 0; i < text.length; i++) { ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
      else if (ch === '"') q = true; else if (ch === sep) { row.push(c); c = ""; } else if (ch === "\n") { row.push(c); rows.push(row); row = []; c = ""; } else c += ch; }
    if (c || row.length) { row.push(c); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim(); }); });
  }
  var HEAD = { mt: ["القياس", "metric"], n: ["الاسم", "name"], v: ["الرقم", "القيمة", "value"], d: ["التاريخ", "asof", "date"], s: ["المصدر", "رابط المصدر", "sourceurl", "source"], e: ["إيموجي", "ايموجي", "emoji", "icon"] };
  function fromCsv(text, M) {
    var rows = csv(text), ok = [], bad = []; if (!rows.length) return { ok: ok, bad: [{ i: 1, why: "الملف فاضي" }] };
    var h = rows[0].map(function (x) { return x.trim().toLowerCase(); }), at = {}; Object.keys(HEAD).forEach(function (k) { HEAD[k].forEach(function (w) { var i = h.indexOf(w); if (i >= 0 && at[k] == null) at[k] = i; }); });
    var miss = ["mt", "n", "v", "d", "s"].filter(function (k) { return at[k] == null; }); if (miss.length) return { ok: ok, bad: [{ i: 1, why: "أعمدة ناقصة: " + miss.map(function (k) { return HEAD[k][0]; }).join("، ") }] };
    rows.slice(1).forEach(function (r, i) {
      var g = function (k) { return at[k] == null ? "" : String(r[at[k]] || "").trim(); }, mk = g("mt"), key = M[mk] ? mk : Object.keys(M).filter(function (k) { return M[k].n === mk || M[k].n.replace(/\s*\([^)]*\)\s*$/, "") === mk; })[0];
      var x = { mt: key, n: g("n").slice(0, 60), v: parse(g("v")), d: g("d"), s: g("s"), e: g("e").slice(0, 8) }, why = check(x, M);
      if (why) bad.push({ i: i + 2, n: x.n, why: why }); else ok.push(x);
    });
    return { ok: ok, bad: bad };
  }

  var HL = { LIM: LIM, P: P, levelOf: levelOf, build: build, bonus: bonus, closeRank: closeRank, tally: tally, titles: titles, big: big, fmt: fmt, parse: parse, read: read, bankOf: bankOf, hlExpired: hlExpired, VOLATILE: VOLATILE, check: check, csv: csv, fromCsv: fromCsv };
  root.JW_HL = HL; if (typeof module === "object" && module.exports) module.exports = HL;
})(typeof window !== "undefined" ? window : globalThis);
