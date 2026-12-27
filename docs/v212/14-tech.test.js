/* 2.12/14 أعطال تقنية: حجب elementFromPoint + نقر مزدوج حساس.
   تشغيل: node docs/v212/14-tech.test.js */
const { chromium, open, url } = require('../../jerboa/lib.js');
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); c ? pass++ : fail++; };
const center = async (p, sel) => p.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}, sel);

(async () => {
  const browser = await chromium.launch();
  /* ١) صوت فوق «المزيد» + لا تقاطع مع أي تفاعلي بالكتالوج */
  for (const [w, h] of [[390, 844], [390, 667]]) {
    const p = await open(browser, [w, h]);
    await p.goto(url('index.html')); await p.waitForTimeout(1000);
    const r = await p.evaluate(() => {
      const ui = document.getElementById('alaab-audio-ui'), ur = ui.getBoundingClientRect();
      const ovs = [], blocked = [];
      document.querySelectorAll('button,a[href],input,select,summary,[data-a]').forEach((el) => {
        if (ui.contains(el) || el.disabled) return;
        const e = el.getBoundingClientRect();
        if (!e.width || e.bottom < 0 || e.top > innerHeight || e.right < 0 || e.left > innerWidth) return;
        const ix = Math.min(e.right, ur.right) - Math.max(e.left, ur.left);
        const iy = Math.min(e.bottom, ur.bottom) - Math.max(e.top, ur.top);
        if (ix > 1 && iy > 1) ovs.push((el.textContent || '').trim().slice(0, 16) + ' ' + Math.round(ix) + 'x' + Math.round(iy));
        const t = document.elementFromPoint(e.left + e.width / 2, e.top + e.height / 2);
        if (t && ui.contains(t)) blocked.push((el.textContent || '').trim().slice(0, 16));
      });
      const more = [...document.querySelectorAll('summary')].find(e => /المزيد/.test(e.textContent));
      const mr = more.getBoundingClientRect(); let pts = 0;
      for (let fx = 0.05; fx < 1; fx += 0.1) for (let fy = 0.1; fy < 1; fy += 0.2) {
        const t = document.elementFromPoint(mr.left + mr.width * fx, mr.top + mr.height * fy);
        if (t && ui.contains(t)) pts++;
      }
      return { dock: ALAAB_AUDIO._dock(), ovs: ovs.slice(0, 5), blocked, morePts: pts };
    });
    ok(r.ovs.length === 0 && r.blocked.length === 0 && r.morePts === 0,
      `كتالوج ${w}x${h}: رصيف بلا تقاطع/حجب مركز/نقاط «المزيد» ${JSON.stringify(r)}`);
    await p.close();
  }

  /* ٢) إدارة غرفة فوق «اكشف» + تكرار تركيب + إبطال سريع + يد قديمة */
  {
    const p = await open(browser, [390, 844]);
    await p.goto(url('docs/v212/14-tech-harness.html')); await p.waitForTimeout(700);
    await p.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend',
        '<button id="reveal-btn" style="position:fixed;left:0;bottom:60px;width:220px;height:64px">اكشف</button>');
      window.__rot = 0;
      const mk = (id) => ALAAB_HOST_OPS.mount({ id, getNet: () => null,
        players: () => [{ pid: 'a', name: 'أحمد' }], kick: () => {},
        rotate: () => { window.__rot++; }, close: () => {} });
      window.__h1 = mk('g1'); mk('g2'); window.__h1b = mk('g1');
    });
    await p.waitForTimeout(600);
    const host = await p.evaluate(() => {
      const btns = [...document.querySelectorAll('.ahop-btn')].map(b => b.getBoundingClientRect());
      const rev = document.getElementById('reveal-btn'), rr = rev.getBoundingClientRect();
      const top = document.elementFromPoint(rr.left + rr.width / 2, rr.top + rr.height / 2);
      const overlap = btns.length === 2 &&
        Math.min(btns[0].right, btns[1].right) > Math.max(btns[0].left, btns[1].left) &&
        Math.min(btns[0].bottom, btns[1].bottom) > Math.max(btns[0].top, btns[1].top);
      return { n: btns.length, overlap, topIsReveal: top === rev };
    });
    ok(host.n === 2 && !host.overlap && host.topIsReveal,
      `إدارة غرفة: زران بلا تكدّس ومركز «اكشف» حر ${JSON.stringify(host)}`);
    await p.evaluate(() => window.__h1.destroy()); /* يد قديمة بعد إبدال g1 */
    ok(await p.evaluate(() => document.querySelectorAll('.ahop-btn').length) === 2,
      'destroy بيد قديمة لا يقتل التركيب الأحدث');
    const bb = await center(p, '#ahop-btn-g1');
    await p.mouse.click(bb[0], bb[1]); await p.waitForTimeout(300);
    const rb = await center(p, '[data-ahop="rotate"]');
    await p.mouse.click(rb[0], rb[1]); await p.waitForTimeout(130);
    const atPoint = await p.evaluate(([x, y]) => { const t = document.elementFromPoint(x, y);
      return t && (t.id || t.className || t.tagName); }, rb);
    console.log('  نقطة الإصبع فوق:', atPoint, 'عند', rb.map(Math.round), JSON.stringify(await p.evaluate(() => ALAAB_HOST_OPS._state())));
    await p.mouse.click(rb[0], rb[1]); /* «نعم» بنفس الموضع فورًا */
    await p.waitForTimeout(150);
    await p.mouse.click(rb[0], rb[1]); /* نقرة زائدة: لا إبطال ثانٍ */
    await p.waitForTimeout(400);
    const rot = await p.evaluate(() => window.__rot);
    ok(rot === 1, `إبطال سريع same-pos ينفذ مرة واحدة (rot=${rot})`);
    await p.close();
  }

  /* ٣) نقرات same-pos: ارتداد محجوب، قصد مختلف يمر، خصوصية ونقاط محمية */
  {
    const p = await open(browser, [390, 844]);
    await p.goto(url('docs/v212/14-tech-harness.html')); await p.waitForTimeout(600);
    const c = await center(p, '#a');
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(150); /* submit -> next */
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(200); /* ارتداد same-pos */
    let hits = await p.evaluate(() => window.__hits);
    ok(hits.submit === 1 && !hits.next, `ارتداد submit→next 150ms محجوب ${JSON.stringify(hits)} (ربط مكرر لم يضاعف submit)`);
    await p.waitForTimeout(900);
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(250); /* قصد بعد نافذة 1100ms (تكامل 20: حماية same-pos كاملة) */
    hits = await p.evaluate(() => window.__hits);
    ok(hits.next === 1, `قصد next same-pos بعد نافذة الحماية يمر ${JSON.stringify(hits)}`);
    await p.evaluate(() => __show('pass')); await p.waitForTimeout(1200);
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(720); /* pass-ok -> reveal */
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(250);
    hits = await p.evaluate(() => window.__hits);
    ok(hits['pass-ok'] === 1 && !hits.reveal, `خصوصية pass-ok→reveal same-pos 720ms محجوبة ${JSON.stringify(hits)}`);
    await p.evaluate(() => __show('score')); await p.waitForTimeout(1200);
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(140);
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(250);
    hits = await p.evaluate(() => window.__hits);
    ok(hits.award === 1, `نقر مزدوج نقاط same-el مرة واحدة ${JSON.stringify(hits)}`);
    await p.evaluate(() => __show('how')); await p.waitForTimeout(1200);
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(140);
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(250);
    hits = await p.evaluate(() => window.__hits);
    ok(hits.how === 1 && hits.home === 1, `how→home same-pos سريع يمر ${JSON.stringify(hits)}`);
    /* تكرار تحكم صوت: زر خاص بالصفحة يخفي الكتم السريع، mountControl ينقل الوحيد */
    await p.evaluate(() => __show('own')); await p.waitForTimeout(700);
    const own = await p.evaluate(() => ({
      quick: getComputedStyle(document.getElementById('alaab-audio-quick-mute')).display,
      uis: document.querySelectorAll('#alaab-audio-ui').length }));
    ok(own.quick === 'none' && own.uis === 1, `زر صوت الصفحة يخفي الكتم السريع المكرر ${JSON.stringify(own)}`);
    const moved = await p.evaluate(() => {
      const box = document.createElement('div'); box.id = 'slot'; document.body.appendChild(box);
      ALAAB_AUDIO.mountControl(box);
      return { inSlot: box.querySelectorAll('#alaab-audio-ui').length,
        total: document.querySelectorAll('#alaab-audio-ui').length };
    });
    ok(moved.inSlot === 1 && moved.total === 1, `mountControl ينقل التحكم الوحيد ${JSON.stringify(moved)}`);
    ok(p.errs.length === 0, `بلا أخطاء صفحة ${p.errs.join(';')}`);
    await p.close();
  }
  await browser.close();
  console.log(`\n14-tech: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
