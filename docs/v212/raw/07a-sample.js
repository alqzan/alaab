/* عيّنة أعمى موسعة ببذرة 21207: وش60 سين60 حروف56 رتّب45 = 221
   يكتب 07a-blind.txt (أسئلة فقط) و07a-blind-key.json (مفتاح منفصل لا يُقرأ قبل الإجابة) */
const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'../../..');
global.window={};
for(const f of['js/wsh-data.js','js/seenjeem-data.js','js/hurouf-data.js','js/rattebha-data.js'])eval(fs.readFileSync(path.join(ROOT,f),'utf8'));
let seed=21207;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const sh=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const W=window.WSH_QUESTIONS,SJ=window.SJ_DATA.questions,RT=window.RT_QUESTIONS;
const HU=[];for(const L of window.HU_DATA.letters)for(const q of window.HU_DATA.questions[L])HU.push({...q,letter:L});
let out=[],key={};
// وش: 4 لكل فئة (15×4=60)
for(const c of window.WSH_CATS)for(const q of sh(W.filter(x=>x.cat===c.id)).slice(0,4)){
  const opts=sh([q.answer,...q.decoys]);out.push(`[WSH ${q.id} L${q.lvl} ${c.id}] ${q.text}\n  خيارات: ${opts.join(' | ')}`);key[q.id]=q.answer;}
// سين: 20 لكل قيمة
for(const p of[200,400,600])for(const q of sh(SJ.filter(x=>x.p===p)).slice(0,20)){
  out.push(`[SEEN ${q.id} ${p} d${q.d} ${q.c}] ${q.q}`);key[q.id]=q.a;}
// حروف: 2 لكل حرف
for(const L of window.HU_DATA.letters)for(const q of sh(HU.filter(x=>x.letter===L)).slice(0,2)){
  out.push(`[HU ${q.id} حرف${L} L${q.l} ${q.c}] ${q.q}`);key[q.id]=q.a+(q.alt.length?' (بدائل: '+q.alt.join('؛ ')+')':'');}
// رتّبها: 15 لكل مستوى، عناصر مخلوطة
for(const l of[1,2,3])for(const q of sh(RT.filter(x=>x.lvl===l)).slice(0,15)){
  out.push(`[RT ${q.id} L${l} ${q.cat}] ${q.title} — ${q.rule} (${q.top} ← ${q.bottom})\n  عناصر: ${sh(q.items.map(i=>i[0])).join(' | ')}`);
  key[q.id]=q.items.map(i=>i[0]+'='+i[1]).join(' ← ');}
fs.writeFileSync(path.join(__dirname,'07a-blind.txt'),out.join('\n')+'\n');
fs.writeFileSync(path.join(__dirname,'07a-blind-key.json'),JSON.stringify(key,null,1));
console.log('blind items',out.length);
// خلط سين جيم: محاكاة Fisher-Yates المحرك + تكرار اختيار اللوحة
const eng=require(path.join(ROOT,'js/seenjeem-engine.js'));
let s2=21208;const rnd2=()=>{s2|=0;s2=s2+0x6D2B79F5|0;let t=Math.imul(s2^s2>>>15,1|s2);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const pos=Array.from({length:6},()=>Array(6).fill(0));
for(let n=0;n<60000;n++){const p=eng.shuffle([0,1,2,3,4,5],rnd2);p.forEach((v,i)=>pos[v][i]++)}
const exp=10000;let chi=0;pos.flat().forEach(v=>chi+=(v-exp)**2/exp);
console.log('shuffle 6! مواضع: chi2(25df)=',chi.toFixed(1),'مدى الخلايا',Math.min(...pos.flat()),Math.max(...pos.flat()));
// اختيار اللوحة mix: تكرار كل سؤال في فئة واحدة عبر 3000 لوحة
const cats=window.SJ_DATA.cats.slice(0,6).map(c=>c.id);
const freq={};let boards=3000;
for(let n=0;n<boards;n++){const cells=eng.buildBoard(window.SJ_DATA,cats,'mix',{},[],rnd2);cells.forEach(c=>freq[c.id]=(freq[c.id]||0)+1)}
const pool=SJ.filter(q=>cats.includes(q.c));const vals=pool.map(q=>freq[q.id]||0);
console.log('board mix: أسئلة الفئات الست',pool.length,'تكرار/3000 لوحة min',Math.min(...vals),'max',Math.max(...vals),
 'متوقع لكل سؤال حسب حجم بركته ~',pool.slice(0,3).map(q=>(3000*2/pool.filter(x=>x.c===q.c&&x.p===q.p).length).toFixed(0)).join('/'));
// easy/hard حتمية؟
const e1=eng.buildBoard(window.SJ_DATA,cats,'easy',{},[],rnd2).map(c=>c.id).join(',');
const e2=eng.buildBoard(window.SJ_DATA,cats,'easy',{},[],rnd2).map(c=>c.id).join(',');
const h1=eng.buildBoard(window.SJ_DATA,cats,'hard',{},[],rnd2).map(c=>c.id).join(',');
const h2=eng.buildBoard(window.SJ_DATA,cats,'hard',{},[],rnd2).map(c=>c.id).join(',');
console.log('easy نفس المجموعة؟',e1.split(',').sort().join()===e2.split(',').sort().join(),' hard؟',h1.split(',').sort().join()===h2.split(',').sort().join());
const dOf=id=>SJ.find(q=>q.id===id).d;
console.log('easy d:',e1.split(',').map(dOf).join(''),' hard d:',h1.split(',').map(dOf).join(''));
