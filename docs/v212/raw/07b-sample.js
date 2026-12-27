/* عيّنة أعمى 07b ببذرة 21208: نصف30 تلميح40 برا40 موجة30 عقلية40 رسمة30 = 210
   + فحص تغطية مجموعات NEAR في برا (كل كلمة مرة واحدة، لا معرفات ميتة، حجم ≥9) */
const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'../../..');
global.window={};global.localStorage={getItem:()=>null,setItem:()=>{}};
global.document={getElementById:()=>null};
for(const f of['js/nisf-data.js','js/hint1-data.js','js/bara-data.js','js/wave-data.js','js/aql-data.js','js/drawchain-data.js'])
  eval(fs.readFileSync(path.join(ROOT,f),'utf8'));
// NEAR من bara.js: استخراج الكتلة نصيًا دون تشغيل اللعبة
const src=fs.readFileSync(path.join(ROOT,'js/bara.js'),'utf8');
const nearBlock=src.slice(src.indexOf('var NEAR = {'),src.indexOf('};',src.indexOf('var NEAR = {')));
const NEAR={};for(const m of nearBlock.matchAll(/(\w+): \[([\s\S]*?)\]/g))
  NEAR[m[1]]=[...m[2].matchAll(/"([^"]+)"/g)].map(x=>x[1].split(' '));
const BR=window.BR_BANK,byId={};BR.forEach(w=>byId[w.id]=w);
const seen={},dead=[],wrongCat=[],sizes=[];
for(const cat in NEAR)for(const g of NEAR[cat]){sizes.push(g.length);
  for(const id of g){(seen[id]=seen[id]||[]).push(cat);
    if(!byId[id])dead.push(id);else if(byId[id].cat!==cat)wrongCat.push(id+':'+byId[id].cat+'≠'+cat);}}
const missing=BR.filter(w=>!seen[w.id]).map(w=>w.id+':'+w.w+'/'+w.cat);
const multi=Object.entries(seen).filter(([,v])=>v.length>1).map(([k,v])=>k+'x'+v.length);
console.log('NEAR groups',sizes.length,'size min/max',Math.min(...sizes),Math.max(...sizes));
console.log('missing',missing.length,missing.slice(0,20));
console.log('dead',dead,'wrongCat',wrongCat,'multi',multi);
// محاكاة خيارات برا: هل تكتمل ٨ من المجموعة بلا تصادم احتواء؟
const normW=s=>String(s).replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/\s+/g,' ').trim()
  .split(' ').map(w=>w.length>3&&w.startsWith('ال')?w.slice(2):w).join(' ');
const NW={};BR.forEach(w=>NW[w.id]=normW(w.w));
const clashId=(a,b)=>{const x=NW[a],y=NW[b];return x===y||x.includes(y)||y.includes(x)};
let shortOpt=[];
for(const w of BR){const g=(NEAR[w.cat]||[]).find(g=>g.includes(w.id))||[];
  const pool=g.filter(id=>id!==w.id&&byId[id]&&!clashId(w.id,id));
  let best=0;for(let t=0;t<40;t++){const sh=pool.slice().sort(()=>Math.random()-.5);const ch=[];
    for(const id of sh)if(!ch.some(c=>clashId(c,id)))ch.push(id);best=Math.max(best,ch.length);}
  if(best<7)shortOpt.push(w.id+':'+w.w+' pool='+pool.length+' best='+best);}
console.log('options<8 possible:',shortOpt.length,shortOpt.slice(0,20));
// ---------- العينة الأعمى ----------
let seed=21208;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const sh=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
let out=[],key={};
for(const x of sh(window.NISF_BANK).slice(0,30)){out.push(`[NH ${x.id}] ${x.a} × ${x.b} — اكتب كلمة الرابط`);key[x.id]=x.links.join('، ');}
for(const lv of['easy','hard'])for(const x of sh(window.HINT1_BANK.filter(w=>w.level===lv)).slice(0,20))
  out.push(`[HN ${x.id} ${lv}/${x.cat}] ${x.w} — ٣ تلميحات كلمة واحدة + حكم التباس`);
for(const x of sh(BR).slice(0,40)){out.push(`[BR ${x.id} ${x.cat}] ${x.w} — هل يبلّف البرّا؟ هل تتميز عن بدائلها؟`);
  const g=(NEAR[x.cat]||[]).find(g=>g.includes(x.id))||[];key[x.id]=g.map(id=>byId[id]?byId[id].w:id).join('، ');}
for(const x of sh(window.WAVE_BANK).slice(0,30))out.push(`[WV ${x.id} ${x.cat}] ${x.a} ↔ ${x.b} — تلميح لطرف وتلميح لوسط`);
for(const x of sh(window.AQL_BANK).slice(0,40))out.push(`[AQ ${x.id} ${x.cat}] ${x.q} — إجابة الأغلبية المتوقعة + ثقة`);
for(const x of sh(window.DRAWCHAIN_BANK).slice(0,30))out.push(`[DC ${x.id}] ${x.text} — قابلية رسم/تخمين والتحوّل المتوقع`);
fs.writeFileSync(path.join(__dirname,'07b-blind.txt'),out.join('\n')+'\n');
fs.writeFileSync(path.join(__dirname,'07b-blind-key.json'),JSON.stringify(key,null,1));
console.log('blind items',out.length);
