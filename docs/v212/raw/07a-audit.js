/* 2.12 مسار 07a — فحص برمجي 100% لبنوك: وش الصح/سين جيم/حروف وألوف/رتّبها
   تشغيل: node docs/v212/raw/07a-audit.js  → يطبع JSON ملخص + يكتب 07a-flags.txt */
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'../../..');
global.window={};
for(const f of ['js/wsh-data.js','js/seenjeem-data.js','js/hurouf-data.js','js/rattebha-data.js'])
  eval(fs.readFileSync(path.join(ROOT,f),'utf8'));
const W=window.WSH_QUESTIONS.map(q=>({...q,q:q.text,a:q.answer,fakes:q.decoys})), SJ=window.SJ_DATA.questions||window.SJ_DATA.qs||[];
const HU=[]; for(const L of window.HU_DATA.letters) for(const q of window.HU_DATA.questions[L]) HU.push({...q,letter:L});
const RT=window.RT_QUESTIONS||window.RT_Q||[];
const norm=s=>String(s||'').replace(/[ً-ٰٟـ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/[؟?.,،؛:«»"()\-–—/]/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
const words=s=>norm(s).split(' ').filter(Boolean);
const STOP=new Set('ما من في على الى عن كم متى اين كيف هل هو هي الذي التي بين بعد قبل عند لدى ذو ذات يسمى اسم يلقب كان كانت يكون اول اكبر'.split(' '));
const content=s=>new Set(words(s).filter(w=>w.length>2&&!STOP.has(w)));
function jac(a,b){let i=0;for(const x of a)if(b.has(x))i++;return i/(a.size+b.size-i||1)}
function nearDups(items,getQ,th){const sets=items.map(x=>content(getQ(x)));const out=[];
  const inv={};sets.forEach((s,i)=>s.forEach(w=>{(inv[w]=inv[w]||[]).push(i)}));
  const seen=new Set();
  for(const w in inv){const idx=inv[w];if(idx.length>60)continue;
    for(let a=0;a<idx.length;a++)for(let b=a+1;b<idx.length;b++){const k=idx[a]+'-'+idx[b];if(seen.has(k))continue;seen.add(k);
      const j=jac(sets[idx[a]],sets[idx[b]]);if(j>=th)out.push({a:items[idx[a]].id,b:items[idx[b]].id,j:+j.toFixed(2)});}}
  return out.sort((x,y)=>y.j-x.j);}
function dupCount(items,key){const m={};let d=0;const ex=[];for(const x of items){const k=key(x);if(m[k]){d++;if(ex.length<15)ex.push([m[k],x.id,k.slice(0,60)])}else m[k]=x.id}return{dups:d,ex}}
function dist(items,key){const m={};for(const x of items)m[key(x)]=(m[key(x)]||0)+1;return m}
const SUPER=/(أكبر|أصغر|أطول|أقصر|أسرع|أبطأ|أثقل|أخف|أعلى|أدنى|أقدم|أحدث|أول|آخر|أكثر|أقل|أقوى|أغلى|أرخص|الأكبر|الأصغر|الأطول|الأول)/;
const TIME=/(حاليًا|حاليا|اليوم|الآن|حتى الآن|آخر تحديث|الجديد|الحالي|الحالية|مؤخرًا|مؤخرا|هذا العام|هذه السنة)/;
const numOf=s=>{const m=String(s).replace(/[٬,]/g,'').replace(/(\d)\s(\d{3}\b)/g,'$1$2').match(/-?\d+(?:\.\d+)?/);return m?parseFloat(m[0]):null};
const R={counts:{wsh:W.length,seen:SJ.length,hurouf:HU.length,rattebha:RT.length},flags:{}};
const F=R.flags;
// ---------- وش الصح ----------
F.wsh={};
F.wsh.cats=dist(W,q=>q.cat);F.wsh.levels=dist(W,q=>q.lvl);
F.wsh.dupQ=dupCount(W,q=>norm(q.q));F.wsh.dupA=dupCount(W,q=>norm(q.a));
F.wsh.badStruct=W.filter(q=>!q.q||!q.a||!Array.isArray(q.fakes)||q.fakes.length!==4||!q.note||q.note.length<25).map(q=>q.id);
F.wsh.fakeEqAns=W.filter(q=>q.fakes.some(f=>norm(f)===norm(q.a)||(q.alts||[]).some(a=>norm(f)===norm(a)))).map(q=>q.id);
F.wsh.fakeDup=W.filter(q=>new Set(q.fakes.map(norm)).size!==4).map(q=>q.id);
F.wsh.ansInQ=W.filter(q=>norm(q.a).length>3&&norm(q.q).includes(norm(q.a))).map(q=>q.id);
F.wsh.noAlts=W.filter(q=>!q.alts||!q.alts.length).length;
F.wsh.grp=W.filter(q=>q.grp).length;
// تسريب طول
let longest=0,shortest=0,longestW=0,ratios=[],uniquePattern={al:0,digit:0,unit:0,paren:0},patternTotal={al:0,digit:0,unit:0,paren:0};
const lenOutliers=[];
for(const q of W){const opts=[q.a,...q.fakes];const L=opts.map(o=>o.length);
  if(L[0]===Math.max(...L)&&L.filter(x=>x===L[0]).length===1)longest++;
  if(L[0]===Math.min(...L)&&L.filter(x=>x===L[0]).length===1)shortest++;
  const wc=opts.map(o=>words(o).length);if(wc[0]>Math.max(...wc.slice(1)))longestW++;
  const avgFake=L.slice(1).reduce((a,b)=>a+b,0)/4;ratios.push(L[0]/avgFake);
  if(L[0]/avgFake>1.8||L[0]/avgFake<0.45)lenOutliers.push({id:q.id,r:+(L[0]/avgFake).toFixed(2),a:q.a,f:q.fakes});
  const pats={al:o=>/^ال/.test(norm(o)),digit:o=>/\d/.test(o),unit:o=>/(كم|متر|كيلو|سنة|عام|يوم|دولار|ريال|%|٪|مليون|مليار|ألف)/.test(o),paren:o=>/[()]/.test(o)};
  for(const k in pats){const v=opts.map(pats[k]);const t=v.filter(Boolean).length;
    if(t===1){patternTotal[k]++;if(v[0])uniquePattern[k]++}
    if(t===4){patternTotal[k]++;if(!v[0])uniquePattern[k]++}}}
ratios.sort((a,b)=>a-b);
F.wsh.lengthLeak={longestPct:+(100*longest/W.length).toFixed(1),shortestPct:+(100*shortest/W.length).toFixed(1),
  longestWords:longestW,medianRatio:+ratios[ratios.length>>1].toFixed(2),
  p10:+ratios[Math.floor(ratios.length*.1)].toFixed(2),p90:+ratios[Math.floor(ratios.length*.9)].toFixed(2),
  outliers:lenOutliers,uniquePatternAns:uniquePattern,uniquePatternTotal:patternTotal};
// تسريب موقع رقمي: رتبة الحقيقة بين 5، وحصار أقرب مضلتين
let numQ=0,bracket=0,belowBoth=0,aboveBoth=0,rankDist=[0,0,0,0,0];const numList=[];
for(const q of W){const a=numOf(q.a);if(a===null)continue;const fs2=q.fakes.map(numOf);if(fs2.some(x=>x===null))continue;
  if(!/^\D*-?[\d]/.test(q.a))continue;numQ++;
  const sorted=[a,...fs2].sort((x,y)=>x-y);rankDist[sorted.indexOf(a)]++;
  const near=fs2.slice().sort((x,y)=>Math.abs(x-a)-Math.abs(y-a)).slice(0,2);
  if((near[0]-a)*(near[1]-a)<0)bracket++;else if(near[0]<a&&near[1]<a)belowBoth++;else aboveBoth++;
  numList.push(q.id);}
F.wsh.numeric={n:numQ,rankDist,bracketPct:+(100*bracket/numQ).toFixed(1),belowBoth,aboveBoth,ids:numList};
F.wsh.superlative=W.filter(q=>SUPER.test(q.q)).map(q=>q.id);
F.wsh.timeSensitive=W.filter(q=>TIME.test(q.q+' '+q.note)).map(q=>({id:q.id,q:q.q}));
F.wsh.nearDup=nearDups(W,q=>q.q,0.62).slice(0,40);
// ---------- سين جيم ----------
F.seen={};
F.seen.cats=dist(SJ,q=>q.c);F.seen.points=dist(SJ,q=>q.p);F.seen.subdiff=dist(SJ,q=>q.d);
F.seen.catPoints={};for(const q of SJ){F.seen.catPoints[q.c]=F.seen.catPoints[q.c]||{};F.seen.catPoints[q.c][q.p]=(F.seen.catPoints[q.c][q.p]||0)+1}
F.seen.dupQ=dupCount(SJ,q=>norm(q.q));F.seen.dupA=dupCount(SJ,q=>norm(q.a));
F.seen.badStruct=SJ.filter(q=>!q.q||!q.a||![200,400,600].includes(q.p)||![1,2,3].includes(q.d)).map(q=>q.id);
F.seen.ansInQ=SJ.filter(q=>norm(q.a).length>3&&norm(q.q).includes(norm(q.a))).map(q=>({id:q.id,q:q.q,a:q.a}));
F.seen.slashAns=SJ.filter(q=>q.a.includes('/')).map(q=>({id:q.id,a:q.a}));
F.seen.longQ=SJ.filter(q=>q.q.length>95).map(q=>({id:q.id,len:q.q.length,q:q.q}));
F.seen.superlative=SJ.filter(q=>SUPER.test(q.q)).length;
F.seen.timeSensitive=SJ.filter(q=>TIME.test(q.q)).map(q=>({id:q.id,p:q.p,q:q.q,a:q.a}));
F.seen.nearDup=nearDups(SJ,q=>q.q,0.62).slice(0,40);
// صعوبة/نقاط: طول السؤال/الإجابة وندرة الإجابة كمؤشرات فرز
for(const p of [200,400,600]){const s=SJ.filter(q=>q.p===p);
  F.seen['p'+p]={n:s.length,avgQLen:+(s.reduce((a,q)=>a+q.q.length,0)/s.length).toFixed(1),
    avgALen:+(s.reduce((a,q)=>a+q.a.length,0)/s.length).toFixed(1),
    numericAns:s.filter(q=>numOf(q.a)!==null).length};}
// ---------- حروف ----------
F.hurouf={};
F.hurouf.perLetter=dist(HU,q=>q.letter);F.hurouf.levels=dist(HU,q=>q.l);F.hurouf.cats=dist(HU,q=>q.c);
F.hurouf.letterLevel={};for(const q of HU){F.hurouf.letterLevel[q.letter]=F.hurouf.letterLevel[q.letter]||{};F.hurouf.letterLevel[q.letter][q.l]=(F.hurouf.letterLevel[q.letter][q.l]||0)+1}
F.hurouf.dupQ=dupCount(HU,q=>norm(q.q));F.hurouf.dupA=dupCount(HU,q=>norm(q.a));
const firsts=a=>{const t=norm(a);const s=new Set([t[0]]);const u=t.replace(/^ال(?=\S)/,'');if(u)s.add(u[0]);return s};
F.hurouf.badLetter=HU.filter(q=>!firsts(q.a).has(norm(q.letter))).map(q=>({id:q.id,L:q.letter,a:q.a}));
F.hurouf.ansInQ=HU.filter(q=>norm(q.a).length>3&&norm(q.q).includes(norm(q.a))).map(q=>({id:q.id,q:q.q,a:q.a}));
F.hurouf.noAlt=HU.filter(q=>!q.alt||!q.alt.length).length;
F.hurouf.altEqAns=HU.filter(q=>q.alt.some(a=>norm(a)===norm(q.a))).map(q=>q.id);
F.hurouf.superlative=HU.filter(q=>SUPER.test(q.q)).length;
F.hurouf.timeSensitive=HU.filter(q=>TIME.test(q.q)).map(q=>({id:q.id,q:q.q,a:q.a}));
F.hurouf.nearDup=nearDups(HU,q=>q.q,0.62).slice(0,40);
for(const l of [1,2,3]){const s=HU.filter(q=>q.l===l);
  F.hurouf['l'+l]={n:s.length,avgQLen:+(s.reduce((a,q)=>a+q.q.length,0)/s.length).toFixed(1),avgALen:+(s.reduce((a,q)=>a+q.a.length,0)/s.length).toFixed(1)};}
// ---------- رتّبها ----------
F.rattebha={};
F.rattebha.cats=dist(RT,q=>q.cat);F.rattebha.levels=dist(RT,q=>q.lvl);
F.rattebha.itemsDist=dist(RT,q=>q.items.length);
F.rattebha.lvlItems={};for(const q of RT){const k=q.lvl+'x'+q.items.length;F.rattebha.lvlItems[k]=(F.rattebha.lvlItems[k]||0)+1}
F.rattebha.dupTitle=dupCount(RT,q=>norm(q.title));
F.rattebha.badStruct=RT.filter(q=>!q.title||!q.rule||!q.top||!q.bottom||q.items.length<4||q.items.length>7||!q.ex||q.ex.length<25).map(q=>q.id);
F.rattebha.dupItemInQ=RT.filter(q=>new Set(q.items.map(i=>norm(i[0]))).size!==q.items.length).map(q=>q.id);
F.rattebha.shortEx=RT.filter(q=>q.ex.length<45).map(q=>({id:q.id,len:q.ex.length,ex:q.ex}));
F.rattebha.approx=RT.filter(q=>q.items.some(i=>/نحو|تقريب|حوالي|~/.test(i[1]))).length;
// فحص رتيب عددي + فجوات متجاورة ضيقة
let monoChecked=0,monoBad=[],tightGap=[],equalVals=[];
for(const q of RT){const vals=q.items.map(i=>numOf(i[1]));
  if(vals.some(v=>v===null))continue;
  // وحدات مختلفة (يوم/سنة) تُفسد المقارنة — اشترط نفس ذيل الوحدة تقريبًا
  const units=q.items.map(i=>norm(i[1]).replace(/[\d.,\s]/g,'').slice(0,12));
  if(new Set(units).size>2)continue;
  monoChecked++;
  const asc=vals.every((v,i)=>i===0||v>=vals[i-1]),desc=vals.every((v,i)=>i===0||v<=vals[i-1]);
  if(!asc&&!desc)monoBad.push({id:q.id,title:q.title,vals,items:q.items});
  for(let i=1;i<vals.length;i++){const a=vals[i-1],b=vals[i];
    if(a===b)equalVals.push({id:q.id,v:a});
    else if(Math.max(a,b)>0&&Math.abs(a-b)/Math.max(Math.abs(a),Math.abs(b))<0.03)
      tightGap.push({id:q.id,title:q.title,a,b,items:[q.items[i-1],q.items[i]]});}}
F.rattebha.numericMono={checked:monoChecked,bad:monoBad,tightGap,equalVals};
F.rattebha.timeSensitive=RT.filter(q=>TIME.test(q.title+' '+q.rule+' '+q.ex)).map(q=>({id:q.id,title:q.title}));
F.rattebha.nearDupItems=(()=>{const sets=RT.map(q=>new Set(q.items.map(i=>norm(i[0]))));const out=[];
  for(let i=0;i<RT.length;i++)for(let j=i+1;j<RT.length;j++){const s=sets[i],t=sets[j];let inter=0;for(const x of s)if(t.has(x))inter++;
    const jj=inter/(s.size+t.size-inter);if(jj>=0.5)out.push({a:RT[i].id,b:RT[j].id,j:+jj.toFixed(2),ta:RT[i].title,tb:RT[j].title});}
  return out.sort((x,y)=>y.j-x.j).slice(0,40)})();
// ---------- تقاطع بين البنوك ----------
const cross=(A,B)=>{const m=new Map(B.map(q=>[norm(q.q),q.id]));return A.filter(q=>m.has(norm(q.q))).map(q=>[q.id,m.get(norm(q.q))])};
F.cross={wsh_seen:cross(W,SJ),wsh_hu:cross(W,HU),seen_hu:cross(SJ,HU)};
fs.writeFileSync(path.join(__dirname,'07a-audit.json'),JSON.stringify(R,null,1));
console.log(JSON.stringify(R,null,1).slice(0,12000));
