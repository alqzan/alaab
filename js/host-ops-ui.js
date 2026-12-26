/* «إدارة الغرفة» — أزرار عمليات مضيف غرفة الخادم (host:close/kick/
 * rotate-secret/transfer) بواجهة موحدة لكل ألعاب الغرف المناسبة.
 *
 * مبدأ الصدق: عملية الخادم وحدها لا تنهي لعبة ولا تطرد لاعباً من
 * الوسيط الاحتياطي، فكل زر يقترن بفعل اللعبة المقابل عند المضيف:
 *   طرد    = host:kick (إلغاء مقعد الخادم ورمز استعادته) + طرد اللعبة
 *            وتدوير مفتاحها عند اللعبة.
 *   إبطال  = host:rotate-secret + تدوير مفتاح/سر دعوة اللعبة، فالرابط
 *            القديم يموت كاملاً والجالسون يستلمون الجديد تلقائياً.
 *   إغلاق  = إشعار اللعبة للكل + host:close (حذف غرفة الخادم) + إنهاء
 *            اللعبة/غرفة جديدة عند اللعبة.
 *   نقل    = host:transfer وحده: صلاحية مضيف «خادم الغرف» فقط تنتقل
 *            لجهاز اللاعب؛ تحكيم اللعبة وإدارتها يبقيان على شاشة
 *            المضيف، وبعدها هذه الشاشة لا تقدر عمليات مضيف خادم.
 * true من hostOp تعني «أُرسلت» لا «نُفذت»: التأكيد/الخطأ يصلان حدث
 * alaab:host-op من wsh-net ويُعرضان هنا كما وصلا.
 *
 * الاستعمال (شاشة المضيف فقط):
 *   ALAAB_HOST_OPS.mount({ id, getNet, players, kick, rotate, close,
 *                          beforeClose?, onTransfer? })
 * players() -> [{pid, name, note?, kick?:bool, transfer?:bool, why?}]
 * kick/rotate/close أفعال اللعبة (قد ترجع Promise أو نص نتيجة أو
 * false مع سبب في why عند اللاعب/النص المرجع). mount ثانية بنفس id
 * تستبدل المزود (غرفة جديدة) بلا زر مكرر. */
(function () {
  "use strict";
  var mounts = {}, openId = null, confirmState = null, resultMsg = "", busy = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function style() {
    if (document.getElementById("alaab-hostops-css")) return;
    var st = document.createElement("style"); st.id = "alaab-hostops-css";
    st.textContent =
      ".ahop-btn{position:fixed;inset-inline-end:10px;bottom:76px;z-index:2147482000;" +
      "font:800 15px/1.4 Thmanyah Sans,Tahoma,sans-serif;padding:10px 16px;border-radius:999px;" +
      "border:2px solid #17323a;background:#fff6e9;color:#17323a;cursor:pointer;" +
      "box-shadow:0 6px 24px rgba(0,0,0,.35)}" +
      ".ahop-btn:focus-visible,.ahop-panel button:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}" +
      ".ahop-back{position:fixed;inset:0;z-index:2147482100;background:rgba(10,18,24,.72);" +
      "display:flex;align-items:center;justify-content:center;padding:14px;direction:rtl}" +
      ".ahop-panel{background:#fffdf7;color:#17323a;border-radius:20px;max-width:560px;width:100%;" +
      "max-height:88vh;overflow:auto;padding:20px;font:400 16px/1.7 Thmanyah Sans,Tahoma,sans-serif;" +
      "box-shadow:0 18px 60px rgba(0,0,0,.5)}" +
      ".ahop-panel h2{margin:0 0 6px;font-size:22px}" +
      ".ahop-status{margin:0 0 12px;padding:10px 12px;border-radius:12px;background:#eef6f1}" +
      ".ahop-status.off{background:#fdf0ec}" +
      ".ahop-row{display:flex;align-items:center;gap:8px;padding:9px 0;border-top:1px solid #e5ddcb;flex-wrap:wrap}" +
      ".ahop-row b{flex:1 1 140px}.ahop-row small{display:block;color:#5b6b72;font-weight:400}" +
      ".ahop-panel button{font:800 14px/1.4 Thmanyah Sans,Tahoma,sans-serif;padding:9px 14px;" +
      "border-radius:12px;border:2px solid #17323a;background:#fff;color:#17323a;cursor:pointer}" +
      ".ahop-panel button:disabled{opacity:.45;cursor:not-allowed}" +
      ".ahop-panel button.danger{background:#b42318;border-color:#b42318;color:#fff}" +
      ".ahop-panel button.go{background:#177245;border-color:#177245;color:#fff}" +
      ".ahop-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}" +
      ".ahop-result{margin:12px 0 0;padding:10px 12px;border-radius:12px;background:#fff3d6}" +
      ".ahop-panel ul{margin:8px 0;padding-inline-start:22px}";
    document.head.appendChild(st);
  }
  function netOf(m) { try { return m.getNet && m.getNet(); } catch (e) { return null; } }
  function ready(m) { var n = netOf(m); return !!(n && n.hostOpReady && n.hostOpReady()); }
  function seatOf(m, pid) { var n = netOf(m); return n && n.serverSeat ? n.serverSeat(pid) : null; }

  function ensureButton(m) {
    var b = document.getElementById("ahop-btn-" + m.id);
    if (b) return b;
    b = document.createElement("button");
    b.type = "button"; b.id = "ahop-btn-" + m.id; b.className = "ahop-btn";
    b.textContent = "🛡️ إدارة الغرفة";
    b.setAttribute("aria-haspopup", "dialog");
    b.onclick = function () { open(m.id); };
    document.body.appendChild(b);
    return b;
  }
  function open(id) {
    openId = id; confirmState = null; resultMsg = "";
    render();
  }
  function closePanel() {
    var was = openId;
    openId = null; confirmState = null;
    var back = document.getElementById("ahop-back");
    if (back) back.remove();
    var b = was && document.getElementById("ahop-btn-" + was);
    if (b) b.focus();
  }
  function playersOf(m) {
    try { return (m.players && m.players()) || []; } catch (e) { return []; }
  }
  function render() {
    var m = mounts[openId]; if (!m) return;
    style();
    var back = document.getElementById("ahop-back");
    if (!back) {
      back = document.createElement("div");
      back.id = "ahop-back"; back.className = "ahop-back";
      back.addEventListener("click", function (e) { if (e.target === back && !busy) closePanel(); });
      document.body.appendChild(back);
    }
    var isReady = ready(m), ps = playersOf(m);
    var html = '<div class="ahop-panel" role="dialog" aria-modal="true" aria-labelledby="ahop-h">';
    if (confirmState) {
      var c = confirmState;
      html += '<h2 id="ahop-h">' + esc(c.title) + "</h2><ul>" +
        c.points.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul>" +
        '<div class="ahop-actions"><button type="button" class="danger" id="ahop-yes"' +
        (busy ? " disabled" : "") + ">" + esc(c.yes) + '</button>' +
        '<button type="button" id="ahop-no"' + (busy ? " disabled" : "") + ">إلغاء، ما صار شيء</button></div>";
    } else {
      html += '<h2 id="ahop-h">🛡️ إدارة الغرفة</h2>' +
        '<p class="ahop-status' + (isReady ? "" : " off") + '" role="status">' +
        (isReady
          ? "🟢 خادم الغرف متصل وأنت مضيفه: العمليات تحت تنفذ على الخادم وعلى اللعبة معاً."
          : "🟡 خادم الغرف غير متصل الآن (الوسيط الاحتياطي شايل اللعبة، أو نقلت صلاحية المضيف): الطرد والإبطال والإغلاق تنفذ على اللعبة، وجزء الخادم يُتخطى ويُقال لك. النقل يحتاج الخادم.") +
        "</p>";
      if (!ps.length) html += "<p>ما فيه لاعبون بالغرفة بعد.</p>";
      ps.forEach(function (p, i) {
        var seat = seatOf(m, p.pid);
        html += '<div class="ahop-row"><b>' + esc(p.name) + "<small>" +
          esc(p.note || "") + (p.note ? " · " : "") +
          (seat ? "مقعد خادم معروف ✓" : "بلا مقعد خادم معروف (دخل بالوسيط أو ما وصلت رسائله عبر الخادم)") +
          "</small></b>" +
          '<button type="button" data-ahop="kick" data-i="' + i + '"' +
          (p.kick === false || busy ? " disabled" : "") + ">إخراج</button>" +
          '<button type="button" data-ahop="transfer" data-i="' + i + '"' +
          (!isReady || !seat || p.transfer === false || busy ? " disabled" : "") +
          ' title="' + (!seat ? "يحتاج مقعد خادم معروفاً" : "نقل صلاحية مضيف خادم الغرف") +
          '">نقل مضيف الخادم</button></div>';
      });
      html += '<div class="ahop-actions">' +
        '<button type="button" data-ahop="rotate"' + (busy ? " disabled" : "") +
        ">🔑 إبطال الدعوة الحالية</button>" +
        '<button type="button" class="danger" data-ahop="close"' + (busy ? " disabled" : "") +
        ">🚪 إغلاق الغرفة للكل</button>" +
        '<button type="button" id="ahop-x">رجوع للعبة</button></div>';
    }
    if (resultMsg) html += '<p class="ahop-result" role="status">' + esc(resultMsg) + "</p>";
    html += "</div>";
    back.innerHTML = html;
    var x = document.getElementById("ahop-x");
    if (x) x.onclick = closePanel;
    var no = document.getElementById("ahop-no");
    if (no) { no.onclick = function () { confirmState = null; render(); }; no.focus(); }
    var yes = document.getElementById("ahop-yes");
    if (yes) yes.onclick = function () { run(confirmState); };
    Array.prototype.forEach.call(back.querySelectorAll("[data-ahop]"), function (btn) {
      btn.onclick = function () { ask(m, btn.getAttribute("data-ahop"), ps[+btn.getAttribute("data-i")]); };
    });
  }
  function ask(m, op, p) {
    var isReady = ready(m), seat = p ? seatOf(m, p.pid) : null;
    var srvNote = isReady ? "ينفذ على خادم الغرف وعلى اللعبة معاً."
      : "خادم الغرف غير متصل: ينفذ على اللعبة فقط، وجزء الخادم يُتخطى.";
    var C = {
      kick: p && { op: op, pid: p.pid, title: "إخراج «" + p.name + "» من الغرفة؟",
        yes: "نعم، أخرجه",
        points: [
          seat ? "يُلغى مقعده عند خادم الغرف ورمز استعادته، فيطلع من وصلة الخادم فوراً."
               : "ما له مقعد خادم معروف، فما فيه إلغاء خادمي له؛ الإخراج من اللعبة وتدوير مفتاحها هو الحماية.",
          "يُخرج من اللعبة نفسها ويُدوَّر مفتاح/سر الدعوة، فالرابط القديم ما يرجّعه.",
          "باقي اللاعبين يبقون ويستلمون الدعوة الجديدة تلقائياً؛ أي QR جديد للانضمام من الشاشة.",
          srvNote] },
      transfer: p && { op: op, pid: p.pid, title: "نقل مضيف خادم الغرف إلى «" + p.name + "»؟",
        yes: "نعم، انقل الصلاحية",
        points: [
          "تنتقل صلاحية مضيف «خادم الغرف» فقط لجهازه: يقدر بعدها يغلق غرفة الخادم أو يبطل دعوتها.",
          "تحكيم اللعبة وإدارتها (بدء، نقاط، إخراج من اللعبة) تبقى على هذه الشاشة كما هي — النقل ما ينقل اللعبة.",
          "بعد النقل هذه الشاشة ما تقدر عمليات مضيف خادم (إخراج/إبطال/إغلاق خادمي)؛ أزرار اللعبة نفسها تبقى شغالة.",
          "ما فيه تراجع من هنا: الرجوع يحتاج نقلاً جديداً من جهازه."] },
      rotate: { op: op, title: "إبطال الدعوة الحالية؟", yes: "نعم، أبطلها وجدّدها",
        points: [
          "يُبطل سر دعوة خادم الغرف الحالي ويُدوَّر مفتاح/سر دعوة اللعبة.",
          "رابط وQR القديم يموتان كاملاً: من وصله الرابط قبل ما عاد يقدر يدخل به.",
          "الجالسون الحين يبقون باللعبة ويستلمون الدعوة الجديدة تلقائياً؛ المنضم الجديد يمسح QR الشاشة الحالي.",
          srvNote] },
      close: { op: op, title: "إغلاق الغرفة للكل؟", yes: "نعم، أغلقها للكل",
        points: [
          "تنتهي الجلسة الحالية عند كل اللاعبين وتوصلهم رسالة إغلاق.",
          "تُحذف غرفة خادم الغرف وبياناتها، وتُبطل الدعوة والمفتاح الحاليان.",
          "تبدأ غرفة جديدة برمز وQR جديدين على هذه الشاشة (أو تنتهي الغرفة حسب اللعبة).",
          srvNote] }
    }[op];
    if (!C) return;
    confirmState = C; resultMsg = ""; render();
  }
  function run(c) {
    var m = mounts[openId]; if (!m || !c || busy) return;
    busy = true; render();
    var n = netOf(m), sent = false, type = { kick: "host:kick", transfer: "host:transfer",
      rotate: "host:rotate-secret", close: "host:close" }[c.op];
    var gameAct = function () {
      if (c.op === "kick") return m.kick && m.kick(c.pid);
      if (c.op === "rotate") return m.rotate && m.rotate();
      if (c.op === "close") return m.close && m.close();
      if (c.op === "transfer") return m.onTransfer && m.onTransfer(c.pid);
      return null;
    };
    var finish = function (gameRes) {
      busy = false; confirmState = null;
      var base = { kick: "أُخرج من اللعبة ودُوّرت الدعوة.",
        rotate: "أُبطلت الدعوة القديمة ودُوّرت؛ QR الشاشة الحالي هو الصالح.",
        close: "أُغلقت الجلسة عند الكل.",
        transfer: "أُرسل نقل صلاحية مضيف الخادم." }[c.op];
      if (typeof gameRes === "string" && gameRes) base = gameRes;
      if (gameRes === false) base = "اللعبة رفضت العملية (شوف سببها على الشاشة) وما تغيّر شيء عندها.";
      resultMsg = base + (sent
        ? " عملية الخادم أُرسلت — تأكيدها يظهر هنا متى وصل."
        : " عملية الخادم ما أُرسلت (غير متصل/لا مقعد معروف/الصلاحية منقولة) — هذا معلن، مو تنفيذ صامت.");
      if (c.op === "close") { render(); setTimeout(closePanel, 2600); return; }
      render();
    };
    var fail = function (e) {
      busy = false; confirmState = null;
      resultMsg = "تعذّرت العملية: " + (e && e.message ? e.message : "خطأ غير متوقع") +
        (sent ? " (عملية الخادم كانت أُرسلت قبل التعذر)" : "");
      render();
    };
    /* الإغلاق: إشعار اللعبة للكل أولاً (قبل حذف غرفة الخادم)، ثم
       host:close، ثم إنهاء اللعبة. الباقي: الخادم أولاً ثم اللعبة
       (الطرد يدوّر المفتاح فيبدّل غرفة الخادم أصلاً). */
    Promise.resolve()
      .then(function () { return c.op === "close" && m.beforeClose ? m.beforeClose() : null; })
      .then(function () { sent = !!(n && n.hostOp && n.hostOp(type, c.pid)); })
      .then(gameAct)
      .then(finish, fail);
  }
  document.addEventListener("alaab:host-op", function (e) {
    var d = e && e.detail; if (!d || !openId) return;
    var label = { "host:kick": "إلغاء مقعد الخادم", "host:transfer": "نقل مضيف الخادم",
      "host:rotate-secret": "إبطال سر دعوة الخادم", "host:close": "إغلاق غرفة الخادم",
      "host:op": "عملية مضيف الخادم" }[d.type] || "عملية الخادم";
    resultMsg = (resultMsg ? resultMsg + " " : "") +
      (d.ok ? "✅ الخادم أكّد: " + label + " تم."
            : "⚠️ الخادم رفض: " + label + " (" + (d.error || "خطأ") + ") — فعل اللعبة وحده هو اللي صار.");
    render();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && openId && !busy) {
      if (confirmState) { confirmState = null; render(); } else closePanel();
    }
  });

  window.ALAAB_HOST_OPS = {
    mount: function (opts) {
      if (!opts || !opts.id) return null;
      style();
      mounts[opts.id] = opts;
      ensureButton(opts);
      if (openId === opts.id) render();
      return { refresh: function () { if (openId === opts.id) render(); },
        destroy: function () {
          delete mounts[opts.id];
          var b = document.getElementById("ahop-btn-" + opts.id);
          if (b) b.remove();
          if (openId === opts.id) closePanel();
        } };
    },
    /* غرف مافيا/شفرة: كائن الغرفة نفسه يعرّض hostOp/hostOpReady/
       serverSeat/seatsList/kickPlayer/rotateInvite/notifyClosed.
       closeFn فعل الإنهاء عند الشاشة (مغادرة/رجوع للرئيسية). */
    mountRoom: function (id, getRoom, closeFn) {
      return this.mount({ id: id,
        getNet: function () { return getRoom(); },
        players: function () { var r = getRoom(); return r && r.seatsList ? r.seatsList() : []; },
        kick: function (pid) { var r = getRoom(); return r && r.kickPlayer(pid); },
        rotate: function () { var r = getRoom(); if (r) r.rotateInvite(); },
        beforeClose: function () { var r = getRoom(); return r && r.notifyClosed(); },
        close: function () { if (closeFn) closeFn(); } });
    },
    /* للاختبارات/التشخيص: هل اللوحة مفتوحة وما آخر نتيجة معروضة */
    _state: function () { return { open: openId, busy: busy, result: resultMsg,
      confirming: confirmState && confirmState.op }; }
  };
})();
