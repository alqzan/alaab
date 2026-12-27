/* 2.12/14 إعادة إنتاج الأعطال التقنية الستة (قبل الإصلاح يطبع العطل،
   بعده يطبع غيابه). تشغيل: node docs/v212/14-tech-repro.js */
const { chromium, open, url } = require('../../jerboa/lib.js');
(async () => {
  const browser = await chromium.launch();
  // 1) صوت فوق «المزيد» بالكتالوج + تكرار تحكم الصوت
  for (const [w, h] of [[390, 844], [390, 667], [360, 640]]) {
    const p = await open(browser, [w, h]);
    await p.goto(url('index.html')); await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const ui = document.getElementById('alaab-audio-ui');
      const more = [...document.querySelectorAll('summary,button')].find(e => /المزيد/.test(e.textContent));
      const ur = ui && ui.getBoundingClientRect(), mr = more && more.getBoundingClientRect();
      let ov = null, blockedPts = 0, pts = 0;
      if (ur && mr) {
        ov = [Math.max(0, Math.min(mr.right, ur.right) - Math.max(mr.left, ur.left)),
              Math.max(0, Math.min(mr.bottom, ur.bottom) - Math.max(mr.top, ur.top))].map(Math.round);
        for (let fx = 0.1; fx < 1; fx += 0.2) for (let fy = 0.2; fy < 1; fy += 0.3) {
          pts++; const t = document.elementFromPoint(mr.left + mr.width * fx, mr.top + mr.height * fy);
          if (t && ui.contains(t)) blockedPts++;
        }
      }
      return { dock: window.ALAAB_AUDIO._dock(), ur: ur && [ur.left, ur.top, ur.width, ur.height].map(Math.round),
        mr: mr && [mr.left, mr.top, mr.width, mr.height].map(Math.round), ov, blockedPts, pts,
        muteControls: document.querySelectorAll('#alaab-audio-quick-mute,#alaab-audio-mute,[data-a="sound"]').length };
    });
    console.log(`index ${w}x${h}`, JSON.stringify(r));
    await p.close();
  }
  // 2) إدارة غرفة فوق «اكشف» + تكرار بمعرفين + إبطال سريع same-pos
  const p = await open(browser, [390, 844]);
  await p.goto(url('index.html')); await p.waitForTimeout(600);
  await p.addScriptTag({ path: require('path').join(__dirname, '..', '..', 'js', 'majlis.js') });
  await p.addScriptTag({ path: require('path').join(__dirname, '..', '..', 'js', 'host-ops-ui.js') });
  await p.evaluate(() => {
    document.body.innerHTML = '<button id="reveal" style="position:fixed;left:0;bottom:60px;width:220px;height:64px">اكشف</button>';
    window.__rot = 0; window.__rev = 0;
    const mk = (id) => ALAAB_HOST_OPS.mount({ id, getNet: () => null,
      players: () => [{ pid: 'a', name: 'أحمد' }], kick: () => {}, rotate: () => { window.__rot++; },
      close: () => {} });
    mk('g1'); mk('g2');
    document.getElementById('reveal').addEventListener('click', () => window.__rev++);
  });
  await p.waitForTimeout(400);
  const host = await p.evaluate(() => {
    const btns = [...document.querySelectorAll('.ahop-btn')];
    const rev = document.getElementById('reveal'), rr = rev.getBoundingClientRect();
    const top = document.elementFromPoint(rr.left + rr.width / 2, rr.top + rr.height / 2);
    return { ahopBtns: btns.length, rects: btns.map(b => { const r = b.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map(Math.round); }),
      revealCenterTop: top && (top.id || top.className || top.tagName),
      dock: window.ALAAB_AUDIO && ALAAB_AUDIO._dock() };
  });
  console.log('host-ops', JSON.stringify(host));
  // إبطال سريع: افتح اللوحة، انقر «إبطال» ثم «نعم» بنفس الموضع فورًا
  const bb = await p.evaluate(() => { const r = document.querySelector('.ahop-btn').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2]; });
  await p.mouse.click(bb[0], bb[1]); await p.waitForTimeout(250);
  const rb = await p.evaluate(() => { const r = document.querySelector('[data-ahop="rotate"]').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2]; });
  await p.mouse.click(rb[0], rb[1]); await p.waitForTimeout(120);
  const yes = await p.evaluate(() => { const y = document.getElementById('ahop-yes');
    if (!y) return null; const r = y.getBoundingClientRect();
    return { rect: [r.left, r.top, r.width, r.height].map(Math.round) }; });
  console.log('rotate->yes rect', JSON.stringify(yes), 'rotateClickAt', rb.map(Math.round));
  await p.mouse.click(rb[0], rb[1]); await p.waitForTimeout(400); // نفس موضع الإصبع
  console.log('after same-pos yes click: rot=', await p.evaluate(() => window.__rot),
    'gateReject=', await p.evaluate(() => document.documentElement.dataset.mjGateReject || null),
    'state=', JSON.stringify(await p.evaluate(() => ALAAB_HOST_OPS._state())));
  await p.close();
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
