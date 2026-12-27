#!/usr/bin/env python3
# يولّد GAMES-33.md وGAMES-SCORES.md من games-data + MATRIX.csv (2.12)
import csv, json, subprocess, collections, os
ROOT=os.path.expanduser('~/workspace/projects/alaab')
games=json.loads(subprocess.check_output(['node','-e',
 "const G=require(process.argv[1]+'/js/games-data.js');console.log(JSON.stringify(G.all().map(g=>({id:g.id,name:g.name,href:g.href,min:g.players.min,max:g.players.max,except:g.players.except,devices:g.devices,minutes:g.minutes}))))",ROOT]))
rows=list(csv.DictReader(open(os.path.join(ROOT,'docs/v212/MATRIX.csv'))))
cnt=collections.defaultdict(collections.Counter)
for r in rows: cnt[r['id']][r['status']]+=1
total=collections.Counter(r['status'] for r in rows)
IMP={
 'mono':'مجمّدة؛ محتواها 52 لم يُراجع (لم تتحقق)؛ فشل مؤقت/تخطي أُصلح بسيناريو قرعة — 20',
 'mak':'مراجعة كاملة 528: PASS 509 / صياغة 19 — review-rest',
 'kh':'مراجعة كاملة 1,484: PASS 1,455 / صياغة 1 / استبدال 28 — review-rest',
 'hf':'مراجعة كاملة 1,291: PASS 1,283 / استبدال 8 — review-rest',
 'hu':'مراجعة كاملة 1,905: PASS 1,245 / صياغة 8 / استبدال 652؛ فشل مؤقت/تعادل/صفر أُصلح (نافذة جرس 120ms) — review-huruf-rattebha',
 'sw':'285 لغزًا؛ مراجعة كاملة 285: PASS 283 / صياغة 2 — review-rest',
 'sj':'مراجعة كاملة 1,095: PASS 913 / صياغة 3 / استبدال 179 — review-wsh-sj',
 'cn':'مراجعة كاملة 3,407: PASS 3,391 / صياغة 1 / استبدال 15 (عناقيد مشتقة 587←586) — review-rest',
 'wsh':'مراجعة كاملة 826: PASS 743 / صياغة/معايرة 50 / استبدال 33 — review-wsh-sj',
 'br':'مراجعة كاملة 772: يبقى 688 / استبدال 84 — review-social',
 'jw':'مراجعة كاملة 3,603: PASS 3,403 / صياغة 33 / استبدال 167 (order مشتقة 448←446) — review-lamma-match',
 'maf':'مراجعة 118/122: PASS 113 / صياغة 5؛ 4 عتبات لم تتحقق — review-rest',
 'mk-reveal':'مراجعة كاملة 106: PASS 104 / صياغة 2 — review-lamma+rest',
 'mk-warret':'مراجعة كاملة 63: PASS 60 / صياغة 3 — review-lamma+rest',
 'mk-impossible':'مراجعة كاملة 95: PASS 89 / صياغة 3 / استبدال 3 — review-lamma+rest',
 'mk-telepathy':'مراجعة كاملة 72: PASS 72 — review-lamma+rest',
 'mk-distribute':'مراجعة كاملة 85: PASS 85 — review-lamma+rest',
 'mk-trust':'مراجعة كاملة 77: PASS 77؛ فشل مؤقت أُصلح (تصويت الكل) — review-lamma+rest',
 'mk-izhalni':'مراجعة كاملة 155: PASS 154 / صياغة 1 — review-lamma+rest',
 'mk-silent':'مراجعة كاملة 201: PASS 200 / استبدال 1 (+أوسكاري)؛ فشل مؤقت/تخطي أُصلح — review-lamma+rest',
 'mk-full':'مراجعة كاملة 267: PASS 258 / صياغة 8 / استبدال 1 (محطات/مين ذا/كلمات)؛ فشل عبور مؤقتات أُصلح — review-lamma+rest',
 'cp':'907 بطاقات؛ مراجعة كاملة 907: إبقاء 761 / استبدال 146 — review-couples',
 'rt':'مراجعة كاملة 457: PASS 359 / صياغة 1 / استبدال 97 — review-huruf-rattebha',
 'wv':'مراجعة كاملة 243: يبقى 204 / استبدال 39 — review-social',
 'aq':'مراجعة كاملة 322: يبقى 273 / استبدال 49 — review-social',
 'hn':'مراجعة كاملة 804: يبقى 746 / استبدال 58 — review-social',
 'dc':'مراجعة كاملة 351: يبقى 255 / استبدال 96 — review-social',
 'bm':'مراجعة كاملة 52: PASS 52 — review-rest',
 'nh':'مراجعة كاملة 106: يبقى 74 / استبدال 32 — review-social',
 'gs':'مراجعة كاملة 12: PASS 12 — review-rest',
 'ct':'مراجعة كاملة 20: PASS 19 / صياغة 1 — review-rest',
 'mm':'مراجعة كاملة 42: PASS 41 / صياغة 1 — review-rest',
 'dr':'مراجعة كاملة 24: PASS 23 / صياغة 1 — review-rest',
}
DEV={'s':'📺 شاشة وحدة','b':'📺+📱 شاشة وجوالات','p':'📱 جهاز واحد','t':'جهازان','bp':'📺+📱/جهاز واحد','sb':'📺 شاشة وحدة','sbp':'📺📱 أي جهاز','bs':'📺+📱 شاشة وجوالات','bsp':'📺+📱 جوالات أو شاشة','pt':'📱 جهاز/جهازان'}
def dev(d): return DEV.get(d,d)
out=[]
out.append('# ألعاب 2.12 — جدول الألعاب الـ33 (GAMES-33)\n')
out.append(f"> مصدر الأسماء/الحدود/الأجهزة/المدد: `js/games-data.js` برمجيًا "
 f"(version 2.12، 33 لعبة). مصدر العدّ: `MATRIX.csv` "
 f"({len(rows)} صفًا: {total['pass']} pass / {total['fail']} fail / "
 f"{total['blocked']} blocked). «تحسين/حكم 2.12» من سجلات review-*.csv وتقارير الأجنحة، "
 "لا إعادة تحقق مستقلة في التكامل عدا ما في `20-integration.md`. "
 "لا لعبة حُذفت.\n")
out.append('| # | اللعبة (id) | الصفحة | لاعبون | جهاز | ~دقيقة | تحسين/حكم 2.12 | مصفوفة pass/fail/blocked |')
out.append('|---|---|---|---|---|---|---|---|')
for i,g in enumerate(games,1):
    c=cnt[g['id']]
    players=f"{g['min']}–{g['max']}"+(f" (عدا {g['except'][0]})" if g['except'] else '')
    out.append(f"| {i} | {g['name']} (`{g['id']}`) | `{g['href']}` | {players} | {dev(g['devices'])} | {g['minutes']} | {IMP[g['id']]} | {c['pass']}/{c['fail']}/{c['blocked']} |")
out.append("\nصفوف غير لعبية في المصفوفة (بيئة/غرف/رئيسية) لا تدخل عدّ الـ33؛ "
 "تفصيلها في `MATRIX.csv` و`20-integration.md`. الدرجات في `GAMES-SCORES.md`.")
open(os.path.join(ROOT,'docs/v212/GAMES-33.md'),'w').write('\n'.join(out)+'\n')

# درجات: معيار معلن مربوط بالمصفوفة فقط، لا ذوق
# score = pass/(pass+fail+blocked) *10 مع خصم fail إضافي؟ لا: نسبة صريحة + تنبيه blocked ليس فشل منتج
s=[]
s.append('# ألعاب 2.12 — درجات الألعاب (GAMES-SCORES)\n')
s.append("> **ليست درجة جودة/متعة.** درجة تغطية أدلة فقط من `MATRIX.csv`: "
 "`pass ÷ كل صفوف اللعبة × 10`، و`blocked` = لم يُمارس/لم يُثبت في "
 "هذا التشغيل (حدّ سائق/بيئة غالبًا) لا فشل منتج، و`fail` وحده عيب "
 "أو انكسار جناح يحتاج مالكًا. لعبة بدرجة منخفضة قد تكون سليمة "
 "لكن غير مثبتة هنا؛ اقرأ `notes` في المصفوفة قبل أي حكم. "
 "لا درجة إجمالية للمنصة تُحسب من هذا.\n")
s.append('| اللعبة (id) | pass | fail | blocked | درجة تغطية /10 |')
s.append('|---|---:|---:|---:|---:|')
scored=[]
for g in games:
    c=cnt[g['id']]; n=c['pass']+c['fail']+c['blocked']
    scored.append((c['pass']/n*10,g,c))
for score,g,c in sorted(scored,key=lambda x:-x[0]):
    s.append(f"| {g['name']} (`{g['id']}`) | {c['pass']} | {c['fail']} | {c['blocked']} | {score:.1f} |")
s.append(f"\nالمصفوفة كلها: {len(rows)} صفًا = {total['pass']} pass / {total['fail']} fail / "
 f"{total['blocked']} blocked / {total.get('na',0)} na. مقارنة 2.11: 373/23/165 من 561 "
 "(نفس بنية الصفوف؛ اختلاف الطبقات/الأجنحة موثق في `20-integration.md`، "
 "فالمقارنة وصفية لا حكم تحسّن وحده).")
open(os.path.join(ROOT,'docs/v212/GAMES-SCORES.md'),'w').write('\n'.join(s)+'\n')
print('games',len(games),'rows',len(rows),dict(total))
