// 2.12 Couples قسم 9 — تشغيل: node docs/v212/09-couples.test.js
// محلي: كل نمط×مستوى (10×3) يبدأ ويُلعب جولة ويُتخطى الباقي لشاشة النهاية،
// موافقة جريء (رفض أول لا يكشف الرافض ولا يبدأ)، تخطي بلا عقوبة، غطاء
// خصوصية، نقر مزدوج حساس، ماراثون 24 بلا قصر، وذاكرة seen بلا نص.
const { chromium, ROOT, open } = require('../../jerboa/lib');
const U = x => 'file://' + ROOT + '/' + x;
let f = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) f++; console.log(c ? 'ok  ' : 'FAIL', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function click(p, sel) {
  await p.waitForSelector(sel + ':not([disabled])', { timeout: 8000 });
  await sleep(1180); // بوابة النقر: موضع الإصبع نفسه على زر جديد يُرفض حتى 1100ms عمداً
  await p.click(sel);
  await sleep(60);
}
async function startLocal(p, mode, level, len) {
  await p.goto(U('couples.html'));
  await p.fill('#cpN1', 'أ'); await p.fill('#cpN2', 'ب');
  await click(p, `[data-len="${len}"]`);
  await click(p, `[data-level="${level}"]`);
  await click(p, `[data-mode="${mode}"]`);
  if (level === 'bold') {
    await click(p, '#cpConsentReady'); await click(p, '#cpConsentYes');
    await click(p, '#cpConsentReady'); await click(p, '#cpConsentYes');
  }
}
// خطوة لعب عامة واحدة: أول زر متاح بأولوية آمنة
async function step(p) {
  await p.waitForFunction(() => ['#cpReady', '.cp-opt', '#cpVoice', '#cpDrawDone', '#cpDid', '[data-rate]', '#cpNext']
    .some(s => document.querySelector(s + ':not([disabled])')), null, { timeout: 8000 }).catch(() => {});
  const sel = await p.evaluate(() => {
    const cand = ['#cpReady', '.cp-opt', '#cpVoice', '#cpDrawDone', '#cpDid', '[data-rate]', '#cpNext'];
    for (const s of cand) { const el = document.querySelector(s + ':not([disabled])'); if (el) return s; }
    return null;
  });
  if (!sel) return false;
  await click(p, sel);
  return true;
}
const atEnd = p => p.evaluate(() => !!document.getElementById('cpAgain'));
const roundText = p => p.evaluate(() => (document.querySelector('.cp-meta') || {}).textContent || '');

(async () => {
  const browser = await chromium.launch();
  const modes = ['guess', 'either', 'more', 'talk', 'challenge', 'scenario', 'draw', 'coop', 'fast', 'mix'];
  const levels = ['light', 'romantic', 'bold'];
  // 30 تركيبة بالتوازي المحدود (5 سياقات)
  let idx = 0; const combos = [];
  for (const lv of levels) for (const m of modes) combos.push([m, lv]);
  async function worker() {
    const p = await open(browser, [420, 900]);
    while (idx < combos.length) {
      const [mode, level] = combos[idx++];
      try {
        await startLocal(p, mode, level, 6);
        ok((await roundText(p)).includes('من 6'), `${mode}/${level} بدأ 6 جولات`);
        // العب حتى تتقدم جولة أو تنتهي (حد 14 خطوة للجولة الأولى)
        let guard = 0;
        while (guard++ < 14 && !(await roundText(p)).includes('الجولة 2') && !(await atEnd(p))) {
          if (!(await step(p))) break;
        }
        ok((await roundText(p)).includes('الجولة 2') || await atEnd(p), `${mode}/${level} جولة أولى اكتملت`);
        guard = 0;
        while (guard++ < 8 && !(await atEnd(p))) await click(p, '#cpSkipRound');
        ok(await atEnd(p), `${mode}/${level} تخطي الباقي وصل النهاية بلا عقوبة/تعليق`);
      } catch (e) { ok(false, `${mode}/${level} استثناء: ${e.message.slice(0, 120)}`); }
    }
    ok(p.errs.length === 0, 'بلا أخطاء صفحة بالعامل ' + p.errs.join('; ').slice(0, 200));
    await p.context().close();
  }
  await Promise.all([worker(), worker(), worker(), worker(), worker()]);

  const p = await open(browser, [420, 900]);
  // ماراثون 24: scenario/draw/coop خفيف كانت 18 بصمت
  for (const mode of ['scenario', 'draw', 'coop', 'fast']) {
    await startLocal(p, mode, 'light', 24);
    ok((await roundText(p)).includes('من 24'), `ماراثون ${mode}/light = 24 جولة فعلاً`);
    await click(p, '#cpEndSession');
  }
  // موافقة جريء: رفض الأول ثم سؤال الثاني، ولا بدء، ورسالة محايدة
  await p.goto(U('couples.html'));
  await p.fill('#cpN1', 'أ'); await p.fill('#cpN2', 'ب');
  await click(p, '[data-level="bold"]'); await click(p, '[data-mode="guess"]');
  await click(p, '#cpConsentReady'); await click(p, '#cpConsentNo');
  ok((await p.textContent('#cpApp')).includes('مرّروا الجهاز إلى ب'), 'رفض الأول: الثاني يُسأل أيضاً (لا كشف للرافض)');
  await click(p, '#cpConsentReady'); await click(p, '#cpConsentYes');
  const homeTxt = await p.textContent('#cpApp');
  ok(homeTxt.includes('ما اكتملت موافقة الطرفين') && !(await roundText(p)), 'رفض واحد يوقف الجريء برسالة محايدة');
  // الجريء لا يُحفظ افتراضياً
  const prefs = await p.evaluate(() => JSON.parse(localStorage.getItem('couples_prefs') || '{}'));
  ok(prefs.level !== 'bold', 'تفضيل المستوى المحفوظ ليس جريئاً');
  // غطاء خصوصية: شاشة سرية + blur
  await startLocal(p, 'guess', 'light', 6);
  await click(p, '#cpReady');
  ok(await p.evaluate(() => !!document.querySelector('.cp-opt')), 'شاشة سرية ظاهرة قبل الغطاء');
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  ok(await p.evaluate(() => !!document.getElementById('cpCover')), 'blur يغطي الشاشة السرية');
  await sleep(1180); await p.click('#cpUncover'); await sleep(80);
  ok(await p.evaluate(() => !document.getElementById('cpCover')), 'الكشف بزر صاحب الدور فقط');
  // نقر مزدوج حساس: خيار سري مرتين بسرعة لا يتخطى مرحلتين
  await sleep(1180); // كشف الغطاء انتقال: النقر المزدوج بعده بموضع مختلف زمنياً عن الكشف
  const opt = await p.$('.cp-opt');
  const box = await opt.boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount: 2, delay: 60 });
  await sleep(500);
  const afterDbl = await p.textContent('#cpApp');
  ok(afterDbl.includes('مرّروا الجهاز') || afterDbl.includes('يخمّن'), 'نقر مزدوج على خيار سري: مرحلة واحدة فقط');
  ok((await roundText(p)).includes('الجولة 1'), 'النقر المزدوج لم يتخطَّ جولة');
  // seen: بصمات فقط بلا نص بطاقة
  const seenRaw = await p.evaluate(() => localStorage.getItem('couples_seen_v2') || '');
  const seenObj = JSON.parse(seenRaw || '{}');
  ok(Object.values(seenObj).flat().every(h => /^[0-9a-f]{32}$/.test(h)) && seenRaw.length > 10 && !/[\u0600-\u06FF]/.test(seenRaw),
    'seen بصمات hex فقط بلا نص بطاقات');
  // aria-pressed الابتدائي يعكس noHearts المحفوظ
  await p.evaluate(() => localStorage.setItem('couples_prefs', JSON.stringify({ len: 10, level: 'light', noHearts: true })));
  await p.goto(U('couples.html'));
  ok(await p.evaluate(() => document.getElementById('cpHeartsOff').getAttribute('aria-pressed') === 'true' &&
    document.getElementById('cpHeartsOn').getAttribute('aria-pressed') === 'false'),
    'aria-pressed بلا قلوب يعكس التفضيل المحفوظ عند الفتح');
  ok(p.errs.length === 0, 'بلا أخطاء صفحة: ' + p.errs.join('; ').slice(0, 200));
  await browser.close();
  console.log(`\n${checks - f}/${checks} ok` + (f ? ` — ${f} FAIL` : ' — ALL OK'));
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
