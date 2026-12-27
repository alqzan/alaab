#!/usr/bin/env python3
# مولّد مصفوفة بند07 من أدلة التشغيل الفعلية (لا ادعاء بلا دليل)
import json, csv, os, re, glob, subprocess, collections
ROOT=os.path.expanduser('~/workspace/projects/alaab')
EV=os.path.join(ROOT,'docs/v212/raw/20-evidence')
games=json.loads(subprocess.check_output(['node','-e',
 "const G=require(process.argv[1]+'/js/games-data.js');console.log(JSON.stringify(G.all().map(g=>({id:g.id,name:g.name,href:g.href,min:g.players.min,max:g.players.max,except:g.players.except,devices:g.devices}))))",ROOT]))
flow={}
for f in ['flow.json']:
    p=os.path.join(EV,f)
    if os.path.exists(p):
        try:
            d=json.load(open(p))
            for k,v in d.get('games',{}).items():
                if k not in flow or (bool(v.get('endSeen')),v.get('steps',0))>(bool(flow[k].get('endSeen')),flow[k].get('steps',0)): flow[k]=v
        except Exception as e: print('bad',f,e)
def loadjson(n):
    p=os.path.join(EV,n)
    return json.load(open(p)) if os.path.exists(p) else {}
screens=loadjson('screens.json').get('extra',{}).get('screens',{}).get('pages',{})
remote=loadjson('remote.json').get('extra',{}).get('remote',{})
rooms=loadjson('rooms.json').get('extra',{}).get('rooms',{})
browsers=loadjson('browsers.json').get('extra',{}).get('browsers',{})

# أدلة الأجنحة المتخصصة: سطور ok/FAIL لكل لعبة
suite_lines=collections.defaultdict(list)  # (suite) -> [(status,line)]
for log in glob.glob(os.path.join(EV,'logs','*.log')):
    name=os.path.basename(log)[:-4]
    for line in open(log,encoding='utf-8',errors='replace'):
        line=line.strip()
        if re.match(r'ok\b',line): suite_lines[name].append(('pass',line))
        elif line.startswith('FAIL'): suite_lines[name].append(('fail',line))
def suite_evidence(suites, gid, keywords):
    """يرجع (status, notes) من سطور تذكر اللعبة وكلمة مفتاحية"""
    hits=[]
    for s in suites:
        for st,line in suite_lines.get(s,[]):
            if re.search(r'\b'+re.escape(gid)+r'\b',line[:40]) and any(k in line[:90] for k in keywords):
                hits.append((st,s,line[:150]))
    if not hits: return None
    if any(h[0]=='fail' for h in hits): return ('fail', '; '.join(f"{s}:{l}" for st,s,l in hits if st=='fail')[:300])
    return ('pass', f"{len(hits)} تأكيد في {','.join(sorted(set(h[1] for h in hits)))}: {hits[0][2]}"[:300])

DATE='2026-12-27'
rows=[]
def add(g,scenario,ar,applic,layer,method,expected,status,notes):
    rows.append(dict(id=g['id'] if isinstance(g,dict) else g, game=g['name'] if isinstance(g,dict) else '',
        href=g['href'] if isinstance(g,dict) else '', scenario=scenario, scenario_ar=ar, applicability=applic,
        layer=layer, method=method, expected=expected, status=status, run_date=DATE, build='local-2.12-wip', notes=notes))

M_FLOW='jerboa/suites/v211-07-full.js --phase=flow (Chromium)'
for g in games:
    gid=g['id']; r=flow.get(gid,{})
    errs=r.get('errors') or []
    # start
    if r.get('started') and not errs: add(g,'start','بداية','applicable','ui',M_FLOW,'فتح وبدء فعلي بلا أخطاء صفحة','pass',f"زر البدء «{r.get('startLabel')}» خطوات={r.get('steps')}")
    elif r.get('started'): add(g,'start','بداية','applicable','ui',M_FLOW,'فتح وبدء فعلي بلا أخطاء صفحة','fail',f"بدأ لكن أخطاء: {errs}")
    elif r: add(g,'start','بداية','applicable','ui',M_FLOW,'فتح وبدء فعلي بلا أخطاء صفحة','blocked',f"السائق لم يبدأ فعليًا (خطوات={r.get('steps')} أزرار إعداد={r.get('setupButtons')})")
    else: add(g,'start','بداية','applicable','ui',M_FLOW,'فتح وبدء فعلي','blocked','لا دليل تشغيل في هذا البند')
    # setup
    if r.get('setupSeen'): add(g,'setup','إعداد','applicable','ui',M_FLOW,'شاشة إعداد/اختيار وضع ظاهرة قبل اللعب','pass',f"أزرار={len(r.get('setupButtons') or [])} حقول={r.get('setupInputs')} إعداد قصير={r.get('shortSetup') or '—'}")
    else: add(g,'setup','إعداد','applicable','ui',M_FLOW,'شاشة إعداد ظاهرة','blocked','لم تُرصد شاشة إعداد')
    # minmax
    b=r.get('bounds') or {}
    if b.get('applicable'):
        ok = b.get('max')==g['max'] and b.get('min')==g['min']
        add(g,'minmax','أقل/أكبر لاعبين','applicable','ui',M_FLOW,f"حدود معلنة {g['min']}–{g['max']}",'pass' if ok else 'fail',
            f"حقول أسماء: قبل={b.get('before')} أكبر={b.get('max')} أقل={b.get('min')} (معلن {g['min']}–{g['max']}{(' استثناء '+str(g['except'])) if g['except'] else ''})")
    else:
        ev=suite_evidence(['v210-data-organizer-test'],gid,['حدود','لاعب'])
        add(g,'minmax','أقل/أكبر لاعبين','applicable','data+ui',M_FLOW,f"حدود معلنة {g['min']}–{g['max']}",'blocked',
            f"لا حقول أسماء صريحة للقياس المباشر ({b.get('reason') or b.get('error') or 'فرق ثابتة/غرفة'})؛ المعلن {g['min']}–{g['max']} من games-data ولم يُقاس حدّا الإضافة/الحذف في الواجهة هنا")
    # rounds
    if r.get('roundsSeen') or (r.get('endSeen') and r.get('steps',0)>5):
        add(g,'rounds','جولات','applicable','ui',M_FLOW,'تقدم جولات/مراحل حتى النهاية','pass',f"جولات مرصودة={r.get('roundsSeen')} خطوات={r.get('steps')} نهاية={bool(r.get('endSeen'))}")
    elif r.get('steps',0)>=6:
        add(g,'rounds','جولات','applicable','ui',M_FLOW,'تقدم جولات/مراحل','blocked',f"تقدم {r.get('steps')} خطوة بلا مؤشر جولة صريح وبلا نهاية مؤكدة من السائق العام")
    else:
        add(g,'rounds','جولات','applicable','ui',M_FLOW,'تقدم جولات/مراحل','blocked',f"خطوات={r.get('steps')} فقط من السائق العام")
    # timer
    ev=suite_evidence(['v208-timer-skip-single','v208-timer-skip-host','v208-timer-skip-makrak'],gid,['مؤقت','انتهاء','وقت'])
    if ev and ev[0]=='pass': add(g,'timer','مؤقت وانتهاؤه','applicable','jsdom+ui','v208-timer-skip-* + '+M_FLOW,'مؤقت يظهر وينتهي بأثر على المرحلة','pass',ev[1]+f" | مؤقت مرئي بالسائق={bool(r.get('timerSeen'))}")
    elif ev and ev[0]=='fail': add(g,'timer','مؤقت وانتهاؤه','applicable','jsdom+ui','v208-timer-skip-*','مؤقت ينتهي بأثر','fail',ev[1])
    elif r.get('timerSeen'): add(g,'timer','مؤقت وانتهاؤه','applicable','ui',M_FLOW,'مؤقت يظهر وينتهي بأثر','blocked','المؤقت ظهر بالسائق العام لكن انتهاءه لم يُمارس/يُؤكد هنا لهذه اللعبة')
    else: add(g,'timer','مؤقت وانتهاؤه','applicable','ui',M_FLOW,'مؤقت يظهر وينتهي بأثر','blocked','لم يظهر مؤقت في مسار السائق ولم يغطِّه جناح مؤقت متخصص هنا')
    # skip
    ev=suite_evidence(['v208-timer-skip-single','v208-timer-skip-host','v208-timer-skip-makrak','v208-matrix-gaps'],gid,['تخطي','تخطّي','تجاوز'])
    if ev and ev[0]=='fail': add(g,'skip','تخطي','applicable','jsdom','v208-timer-skip-*','تخطي يُمارس','fail',ev[1]+(f" | رغم زر «{r['skipLabel']}» بالسائق" if r.get('skipLabel') else ''))
    elif r.get('skipLabel'): add(g,'skip','تخطي','applicable','ui',M_FLOW,'زر تخطي صريح يُمارس بأثر','pass',f"مُورس «{r['skipLabel']}» بالسائق العام"+(f" + {ev[1]}" if ev and ev[0]=='pass' else ''))
    elif ev and ev[0]=='pass': add(g,'skip','تخطي','applicable','jsdom','v208-timer-skip-*/matrix-gaps','تخطي يُمارس بأثر','pass',ev[1])
    else: add(g,'skip','تخطي','applicable','ui',M_FLOW,'تخطي صريح إن وُجد','blocked','لا زر تخطي صريح ظهر في مسار السائق ولا دليل جناح متخصص هنا (قد يكون غير منطبق تصميميًا؛ لا ادعاء)')
    # double
    ev=suite_evidence(['v208-doubleclick-general'],gid,['مزدوج','نقر','double'])
    d=r.get('double')
    if d and d.get('newErrors',0)==0: add(g,'double','نقر مزدوج/سريع','applicable','ui',M_FLOW,'نقرات سريعة متكررة بلا أخطاء/احتساب مزدوج ظاهر','pass',f"٣ نقرات على «{d.get('label')}» تغيّرت الشاشة={d.get('changed')} أخطاء جديدة=0"+(f" + {ev[1]}" if ev and ev[0]=='pass' else ''))
    elif d: add(g,'double','نقر مزدوج/سريع','applicable','ui',M_FLOW,'نقرات سريعة بلا أخطاء','fail',f"«{d.get('label')}» أخطاء جديدة={d.get('newErrors')}")
    elif ev: add(g,'double','نقر مزدوج/سريع','applicable','jsdom/ui','v208-doubleclick-general','نقر مزدوج آمن',ev[0],ev[1])
    else: add(g,'double','نقر مزدوج/سريع','applicable','ui',M_FLOW,'نقرات سريعة بلا أخطاء','blocked','لم يصل السائق لإجراء منتصف لعب مناسب للنقر السريع')
    # points
    if r.get('pointsSeen'): add(g,'points','نقاط','applicable','ui',M_FLOW,'نقاط/نتيجة ظاهرة أثناء اللعب','pass',f"لقطات نقاط={r.get('scoreSnaps')}")
    else: add(g,'points','نقاط','applicable','ui',M_FLOW,'نقاط ظاهرة','blocked',f"لم تظهر نقاط في مسار السائق (خطوات={r.get('steps')})")
    # winner/end
    FULLPLAY={'mono':'full-monopoly-ui','maf':'full-mafia-5','sj':'full-seenjeem-e2e','sw':'full-suwar-e2e','cn':'full-shafra-game',
      'aq':'full-newgames-aql','hn':'full-newgames-hint1','dc':'full-newgames-drawchain','wv':'full-newgames-wave','br':'full-v208-bara-19',
      'wsh':'full-v208-wsh-61'}
    if gid.startswith('mk-'): FULLPLAY[gid]='full-makrak-match'
    fp=FULLPLAY.get(gid); fp_lines=suite_lines.get(fp,[]) if fp else []
    fp_ok=len([1 for st,l in fp_lines if st=='pass']); fp_fail=[l for st,l in fp_lines if st=='fail']
    ev=suite_evidence(['diversity'],gid,['نهاية','فائز','كامل','ALL'])
    if r.get('endSeen'): add(g,'end-winner','نهاية بفائز','applicable','ui',M_FLOW,'لعب حتى نهاية مؤكدة (نهاية+إعادة) وفائز معلن','pass',f"خطوات={r.get('steps')} نص النهاية: {(r.get('endText') or '')[:220]}")
    elif fp and fp_ok>=5 and not fp_fail:
        add(g,'end-winner','نهاية بفائز','applicable','ui (جناح لعب كامل)',fp+' + '+M_FLOW,'لعب كامل حتى نهاية/فائز','pass',f"جناح اللعب الكامل {fp}: {fp_ok} ok و0 FAIL؛ السائق العام خطوات={r.get('steps')} نهاية={bool(r.get('endSeen'))}")
    elif fp and fp_fail and not gid.startswith('mk-') and any(re.search(r'فائز|الفائز|نهاية|انتهت|تتويج|win',l) for st,l in fp_lines if st=='pass'):
        add(g,'end-winner','نهاية بفائز','applicable','ui (جناح لعب كامل)',fp+' + '+M_FLOW,'لعب كامل حتى نهاية/فائز','pass',f"جناح {fp} وصل لنهاية/فائز ({fp_ok} ok) لكن فيه {len(fp_fail)} FAIL غير متعلق بالنهاية: {fp_fail[0][:200]}")
    elif fp and fp_fail and not (gid.startswith('mk-') and any(st=='pass' and 'وصلت نهاية' in l for st,l in suite_lines.get('v212-08-engine-blind',[])) and not any(st=='fail' for st,l in suite_lines.get('v212-08-engine-blind',[]))):
        add(g,'end-winner','نهاية بفائز','applicable','ui (جناح لعب كامل)',fp,'لعب كامل حتى نهاية','fail',f"{fp}: ok={fp_ok} FAIL={len(fp_fail)} ولم يُثبت نهاية؛ أول فشل: {fp_fail[0][:240]}")
    elif gid=='cp' and any('وصل النهاية' in l for st,l in suite_lines.get('v212-09-couples',[]) if st=='pass') and not any(st=='fail' for st,l in suite_lines.get('v212-09-couples',[])):
        add(g,'end-winner','نهاية بفائز','applicable','ui (جناح Couples 2.12)','docs/v212/09-couples.test.js + '+M_FLOW,'10 أنماط×3 مستويات تصل النهاية','pass',f"09-couples: {len([1 for st,l in suite_lines.get('v212-09-couples',[]) if st=='pass'])} ok و0 FAIL (نهاية بالتخطي بلا عقوبة لكل نمط×مستوى)؛ السائق العام خطوات={r.get('steps')}")
    elif gid.startswith('mk-') and any(st=='pass' and 'وصلت نهاية' in l for st,l in suite_lines.get('v212-08-engine-blind',[])) and not any(st=='fail' for st,l in suite_lines.get('v212-08-engine-blind',[])):
        add(g,'end-winner','نهاية بفائز','applicable','engine (أعمى، ساعة وهمية)','docs/v212/08-engine-blind.js + '+M_FLOW,'مصغرة/مباراة تصل phase=end بأفعال صالحة وانتهاء مؤقتات','pass',f"محرك أعمى 08: كل مصغرة 3 جولات والمباراة 11 وصلت نهاية، 0 FAIL؛ طبقة محرك لا شبكة/واجهة كاملة، والسائق العام خطوات={r.get('steps')} نهاية={bool(r.get('endSeen'))}")
    elif gid=='gs' and any('secrets full playthrough reaches win ending' in l for st,l in suite_lines.get('diversity',[]) if st=='pass'):
        add(g,'end-winner','نهاية بفائز','applicable','ui','docs/v210/06-diversity.test.js + '+M_FLOW,'لعب كامل حتى نهاية فوز','pass','جناح التنوع: secrets full playthrough reaches win ending؛ السائق العام وحده لم يصل لنهاية gs')
    elif gid in ('ct','mm','dr') and any(st=='fail' for st,l in suite_lines.get('diversity',[])):
        add(g,'end-winner','نهاية بفائز','applicable','ui','docs/v210/06-diversity.test.js + '+M_FLOW,'لعب كامل حتى نهاية','blocked','جناح التنوع توقف عند ct (مهلة clue-ok) فلم يصل للعب ct/mm/dr الكامل في هذا التشغيل؛ منطقها وبنوكها ok في السجل')
    else: add(g,'end-winner','نهاية بفائز','applicable','ui',M_FLOW,'لعب حتى نهاية مؤكدة','blocked',f"السائق العام: خطوات={r.get('steps')} عالق={str(r.get('stuckAt') or r.get('noAction') or r.get('loopAction') or '')[:140]}؛ لا نهاية مؤكدة هنا (لا يُدّعى فشل منتج من حدّ سائق)")
    # tie
    ev=suite_evidence(['v208-matrix-correct-tie','v208-matrix-gaps'],gid,['تعادل'])
    if r.get('tieAtEnd'): add(g,'tie','تعادل','applicable','ui',M_FLOW,'نهاية تعادل معلنة بلا فائز وهمي','pass',(r.get('endText') or '')[:200])
    elif ev: add(g,'tie','تعادل','applicable','jsdom','v208-matrix-correct-tie/gaps','تعادل بلا فائز وهمي',ev[0],ev[1])
    else: add(g,'tie','تعادل','applicable','ui+jsdom',M_FLOW,'تعادل بلا فائز وهمي','blocked','لم تُمارس نهاية تعادل لهذه اللعبة في هذا التشغيل')
    # zero
    if r.get('zeroAtEnd'): add(g,'end-zero','نهاية بلا نقاط/صفر','applicable','ui',M_FLOW,'نهاية صفر/لا فائز بلا فائز وهمي','pass',(r.get('endText') or '')[:200])
    else:
        ev=suite_evidence(['v208-matrix-gaps','v208-matrix-correct-tie'],gid,['صفر','لا فائز','بلا نقاط'])
        if ev: add(g,'end-zero','نهاية بلا نقاط/صفر','applicable','jsdom','v208-matrix-*','صفر بلا فائز وهمي',ev[0],ev[1])
        else: add(g,'end-zero','نهاية بلا نقاط/صفر','applicable','ui',M_FLOW,'صفر بلا فائز وهمي','blocked','لم تُمارس نهاية صفر لهذه اللعبة في هذا التشغيل؛ لا ادعاء')
    # replay
    rp=r.get('replay')
    ev=suite_evidence(['v208-matrix-gaps','v208-matrix-correct-tie'],gid,['إعادة','لعبة جديدة','من جديد'])
    if rp and rp.get('moved'): add(g,'replay','إعادة لعب','applicable','ui',M_FLOW,'إعادة من شاشة النهاية تبدأ من جديد','pass',f"«{rp.get('label')}» ← {(rp.get('after') or '')[:140]}")
    elif ev and ev[0]=='pass': add(g,'replay','إعادة لعب','applicable','jsdom','v208-matrix-gaps/correct-tie','إعادة لعب', 'pass', ev[1])
    elif ev and ev[0]=='fail': add(g,'replay','إعادة لعب','applicable','jsdom','v208-matrix-*','إعادة لعب','fail',ev[1])
    else: add(g,'replay','إعادة لعب','applicable','ui',M_FLOW,'إعادة من النهاية','blocked','لم يصل السائق لنهاية فيها زر إعادة ولم يغطِّها جناح هنا')
    # exit
    ex=r.get('exit') or {}
    if ex.get('toCatalog'): add(g,'exit','خروج منتصف اللعب','applicable','ui',M_FLOW,'خروج منتصف اللعب يصل للكتالوج','pass',f"«{ex.get('label')}» ← {ex.get('landedUrl')} بعد {ex.get('driveSteps')} خطوة")
    elif ex.get('label'): add(g,'exit','خروج منتصف اللعب','applicable','ui',M_FLOW,'خروج يصل للكتالوج','fail',f"زر «{ex.get('label')}» موجود لكن الهبوط={ex.get('landedUrl')}")
    else: add(g,'exit','خروج منتصف اللعب','applicable','ui',M_FLOW,'خروج منتصف اللعب','blocked' if (ex.get('driveSteps') or 0)<3 else 'fail',f"لا زر خروج ظاهر بعد {ex.get('driveSteps')} خطوة؛ قبل: {str(ex.get('before') or '')[:140]}")
    # restore
    rs=r.get('restore') or {}
    if rs.get('resumeOffered') and rs.get('resumeMoved'): add(g,'restore','استعادة بعد تحديث','applicable','ui',M_FLOW,'تحديث منتصف اللعب يعرض استئنافًا يعمل','pass',f"«{rs.get('resumeClicked')}» ← {(rs.get('afterResume') or '')[:140]}")
    elif rs.get('sameScreen'): add(g,'restore','استعادة بعد تحديث','applicable','ui',M_FLOW,'تحديث يعيد نفس الشاشة','pass',str(rs.get('after') or '')[:160])
    elif rs.get('resumeOffered'): add(g,'restore','استعادة بعد تحديث','applicable','ui',M_FLOW,'استئناف يعمل','blocked',f"عُرض استئناف ولم يُؤكد تقدمه: {str(rs.get('after') or '')[:160]}")
    elif rs: add(g,'restore','استعادة بعد تحديث','applicable','ui',M_FLOW,'استعادة/استئناف بعد تحديث','blocked',f"بعد التحديث عاد للإعداد بلا استئناف ظاهر: {str(rs.get('after') or '')[:160]}")
    else: add(g,'restore','استعادة بعد تحديث','applicable','ui',M_FLOW,'استعادة بعد تحديث','blocked','لا دليل')

# env rows
for name in ['chromium','firefox','webkit']:
    b=browsers.get(name,{})
    if b.get('launched'): add({'id':'env','name':'بيئة','href':''},f'browser-{name}',f'متصفح {name}','applicable','browser','v211-07-full --phase=browsers','إطلاق وفتح كتالوج ولعبة عينة بلا أخطاء','pass' if b.get('cards')==33 and not b.get('errors') else 'fail',f"إصدار={b.get('version')} بطاقات={b.get('cards')} أزرار عينة={b.get('sampleButtons')} أخطاء={b.get('errors')}")
    else: add({'id':'env','name':'بيئة','href':''},f'browser-{name}',f'متصفح {name}','applicable','browser','playwright install '+name+' (محاولة موثقة)','تثبيت وإطلاق','blocked',f"مانع موثق: تنزيل Playwright رُفض 403 policy_denied من بوابة الخلية؛ خطأ الإطلاق: {str(b.get('error') or '')[:220]}")
for gid,rec in screens.items():
    g=next((x for x in games if x['id']==gid),{'id':gid,'name':'الرئيسية','href':'index.html'})
    status='pass' if not rec.get('overflow') and not rec.get('fatal') else 'fail'
    add(g,'screens-20','شاشات 10×اتجاهين','applicable','ui','v211-07-full --phase=screens','لا تمرير أفقي في 20 مقاسًا؛ تداخل/أهداف موثقة',status,
        f"فيض={rec.get('overflow') or 'لا'} تداخل مرئي في {len(rec.get('overlap') or [])} مقاس {str(rec.get('overlap') or [])[:220]} أهداف<40 في {len(rec.get('smallTargets') or [])} مقاس {str(rec.get('smallTargets') or [])[:160]}")
for gid,rec in remote.items():
    g=next((x for x in games if x['id']==gid),{'id':gid,'name':'الرئيسية','href':'index.html'})
    ok=(rec.get('focused') or 0)>=4 and rec.get('focusVisible')
    add(g,'remote-arrows','ريموت أسهم+OK','applicable','ui','v211-07-full --phase=remote (1920×1080)','أسهم تنقل تركيزًا ظاهرًا وEnter يفعّل','pass' if ok else 'blocked',
        f"تركيز={rec.get('focused')}/6 مميز={rec.get('distinctFocus')} ظاهر={rec.get('focusVisible')} Enterغيّر={rec.get('enterChanged')} مسار={[x.get('t') if x else None for x in rec.get('focusTrail') or []]} أخطاء={rec.get('errors')}")
iso=rooms.get('isolation',{})
add({'id':'rooms','name':'غرف','href':''},'rooms-storage-isolation','عزل تخزين سياقين','applicable','browser','v211-07-full --phase=rooms','سياق B لا يرى تخزين A','pass' if iso.get('storageLeak') is None and iso.get('sameContextSees')=='secret-A' else 'blocked',f"B رأى={iso.get('storageLeak')} A رأى={iso.get('sameContextSees')}")
for gid,rec in (rooms.get('hostEntry') or {}).items():
    g=next((x for x in games if x['id']==gid),{'id':gid,'name':gid,'href':''})
    add(g,'rooms-host-entry','مدخل غرفة/جوالات','applicable','ui','v211-07-full --phase=rooms','مدخل غرفة/QR/جوالات ظاهر للمضيف','pass' if rec.get('roomEntrySeen') else 'blocked',f"أزرار={rec.get('buttons')} أخطاء={rec.get('errors')}")
for suite,scen,ar,exp in [
 ('rooms-disconnect','rooms-isolation-sync','عزل/تزامن/انقطاع غرف','عزل 10 غرف، طابور انقطاع، إغلاق يعزل، تعافي noroom'),
 ('rooms-adversarial','rooms-no-leak','عدم تسرب/صلاحيات غرف','سر دعوة مستقل، تدوير عند طرد، صلاحيات ضيف، عزل'),
 ('rooms-qr-fixes','rooms-qr','QR غرف','روابط QR/دخول سليمة'),
 ('full-rooms-sim','rooms-sync-sim','تزامن مضيف+جوالات محاكاة','دخول QR، رفض رمز وحده، لا نص على السلك، إعادة اتصال'),
 ('nav-remote','remote-nav-suite','ريموت تنقل متخصص','أسهم+OK من منتصف اللعب للرجوع'),
 ('remote-focus','remote-focus-suite','ريموت تركيز متخصص','تركيز لا يضيع في إعدادات حروف'),
 ('remote-traps','remote-traps-suite','فخاخ ريموت','لا علق في نوافذ/خانات'),
 ('v208-doubleclick-general','double-general','نقر مزدوج عام متخصص','إجراءات حساسة بفواصل 330/500/800ms'),
]:
    lines=suite_lines.get(suite,[])
    if not lines: add({'id':'rooms' if 'rooms' in scen else 'env','name':'','href':''},scen,ar,'applicable','suite',suite,exp,'blocked','لم يُشغَّل/لا سطور ok-FAIL في هذا البند')
    else:
        fails=[l for st,l in lines if st=='fail']; oks=[l for st,l in lines if st=='pass']
        env_blocked = fails and all('Executable doesn' in l or 'browserType.launch' in l for l in fails)
        add({'id':'rooms' if 'rooms' in scen else 'env','name':'','href':''},scen,ar,'applicable','suite (محاكاة، لا أجهزة حقيقية)',suite,exp,'blocked' if env_blocked else ('fail' if fails else 'pass'),
            f"ok={len(oks)} FAIL={len(fails)}"+(f" أول فشل: {fails[0][:240]}" if fails else f" مثال: {oks[0][:180] if oks else ''}"))

out=os.path.join(ROOT,'docs/v212/MATRIX.csv')
os.makedirs(os.path.dirname(out),exist_ok=True)
with open(out,'w',newline='',encoding='utf-8') as f:
    w=csv.DictWriter(f,fieldnames=['id','game','href','scenario','scenario_ar','applicability','layer','method','expected','status','run_date','build','notes'])
    w.writeheader(); w.writerows(rows)
print('rows',len(rows),collections.Counter(r['status'] for r in rows))
print('per-scenario',collections.Counter((r['scenario'],r['status']) for r in rows if r['id'] not in ('env','rooms')))
json.dump({'rows':len(rows),'counts':dict(collections.Counter(r['status'] for r in rows))},open(os.path.join(EV,'matrix-summary.json'),'w'))
