/* خطة تسطيح رتبة الحقيقة الرقمية في وش الصح: طباعة فقط للمراجعة التحريرية */
const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'../../..');
global.window={};eval(fs.readFileSync(path.join(ROOT,'js/wsh-data.js'),'utf8'));
const numOf=s=>{const m=String(s).replace(/[٬,]/g,'').match(/-?\d+(?:\.\d+)?/);return m?parseFloat(m[0]):null};
const fmt=(v,ref)=>{ // نفس صيغة المرجع: فواصل آلاف/عشري
  const dec=(String(ref).match(/\.(\d+)/)||[])[1];
  let s=dec?v.toFixed(dec.length):String(Math.round(v));
  if(/,/.test(ref))s=Number(s).toLocaleString('en-US');
  return s;};
let seed=21212;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const items=[];
for(const q of window.WSH_QUESTIONS){const a=numOf(q.answer);if(a===null||!/^\D*-?[\d]/.test(q.answer))continue;
  const ds=q.decoys.map(numOf);if(ds.some(x=>x===null))continue;
  const rank=ds.filter(x=>x<a).length;items.push({q,a,ds,rank});}
console.log('numeric',items.length,'rankDist',[0,1,2,3,4].map(r=>items.filter(x=>x.rank===r).length));
// الهدف ~21 لكل رتبة: انقل من رتبة2 إلى 0/4 و1/3 بقلب مضللة واحدة عبر الحقيقة
const target=[17,23,24,23,18];const cur=[0,1,2,3,4].map(r=>items.filter(x=>x.rank===r).length);
const plan=[];
for(const it of items.slice().sort(()=>rnd()-0.5)){
  if(cur[it.rank]<=target[it.rank])continue;
  // اختر رتبة هدف ناقصة يمكن الوصول لها بقلب k مضللات
  for(const tr of [0,4,1,3,2].sort((x,y)=>(target[y]-cur[y])-(target[x]-cur[x]))){
    if(cur[tr]>=target[tr]||tr===it.rank)continue;
    const need=tr-it.rank; // موجب: اقلب مضللات فوق إلى تحت
    const candIdx=it.ds.map((d,i)=>[d,i]).filter(([d])=>need>0?d>it.a:d<it.a).sort((x,y)=>Math.abs(x[0]-it.a)-Math.abs(y[0]-it.a));
    if(candIdx.length<Math.abs(need))continue;
    const newDecoys=it.q.decoys.slice();let ok=true;const changes=[];
    for(let k=0;k<Math.abs(need);k++){const[d,i]=candIdx[k];const delta=Math.abs(d-it.a);
      // قيمة جديدة بالجهة الأخرى بمسافة مشابهة ×(1.15..1.6) حتى لا تصير الأقرب دائمًا
      let nv=need>0?it.a-delta*(1.15+rnd()*0.45):it.a+delta*(1.15+rnd()*0.45);
      // حدود معقولية: لا سالب لعدد/سنة، لا % فوق 100، سنة لا تتجاوز 2026 إن كانت سنة
      const isYear=it.a>=1000&&it.a<=2026&&Number.isInteger(it.a);
      if(it.a>=0&&nv<0)ok=false;
      if(/%|٪/.test(it.q.answer)&&nv>100)ok=false;
      if(isYear&&(nv>2026||nv<1000))ok=false;
      if(Math.abs(nv-it.a)<Math.max(1,Math.abs(it.a)*0.005))nv=it.a+(need>0?-1:1)*Math.max(1,Math.round(Math.abs(it.a)*0.01));
      const oldS=it.q.decoys[i];const gran=/0{3,}$/.test(oldS.replace(/,/g,''))?1000:/00$/.test(oldS)?100:/0$/.test(oldS)?10:1;
      if(gran>1&&!isYear)nv=Math.round(nv/gran)*gran;
      if(it.a>0&&(nv<it.a*0.35||nv>it.a*2.4))ok=false;
      const suf=(oldS.match(/[%٪]/)||[''])[0];
      const s=fmt(nv,oldS)+suf;
      if(newDecoys.includes(s)||numOf(s)===it.a)ok=false;
      changes.push([it.q.decoys[i],s]);newDecoys[i]=s;}
    if(!ok)continue;
    cur[it.rank]--;cur[tr]++;plan.push({id:it.q.id,text:it.q.text,a:it.q.answer,from:it.rank,to:tr,changes,decoys:newDecoys});
    break;}}
console.log('plan changes',plan.length,'projected rankDist',cur);
for(const p of plan)console.log(p.id,'rank',p.from,'→',p.to,'|',p.text,'| جواب',p.a,'|',p.changes.map(c=>c.join('←')).join(' ، '));
fs.writeFileSync(path.join(__dirname,'07a-numeric-plan.json'),JSON.stringify(plan,null,1));
