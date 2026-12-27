/* 2.12 مسار 07b — فحص برمجي 100% لبنوك: النصف الآخر106/تلميح804/برا772/موجة243/عقلية322/رسمة351
   تشغيل: node docs/v212/raw/07b-audit.js → JSON ملخص + 07b-flags.txt */
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'../../..');
global.window={};
for(const f of ['js/nisf-data.js','js/hint1-data.js','js/bara-data.js','js/wave-data.js','js/aql-data.js','js/drawchain-data.js'])
  eval(fs.readFileSync(path.join(ROOT,f),'utf8'));
const NH=window.NISF_BANK,HN=window.HINT1_BANK,BR=window.BR_BANK,WV=window.WAVE_BANK,AQ=window.AQL_BANK,DC=window.DRAWCHAIN_BANK;
const norm=s=>String(s||'').replace(/[ً-ٰٟـ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/[؟?.,،؛:«»"()\-–—/!]/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
const stripAl=s=>norm(s).replace(/^ال(?=\S)/,'');
const words=s=>norm(s).split(' ').filter(Boolean);
const STOP=new Set('ما من في على الى عن كم متى اين كيف هل هو هي الذي التي بين بعد قبل عند لدى مع او ولا اول اكبر شيء شي'.split(' '));
const content=s=>new Set(words(s).filter(w=>w.length>2&&!STOP.has(w)));
function jac(a,b){let i=0;for(const x of a)if(b.has(x))i++;return i/(a.size+b.size-i||1)}
function nearDups(items,getQ,th){const sets=items.map(x=>content(getQ(x)));const out=[];
  const inv={};sets.forEach((s,i)=>s.forEach(w=>{(inv[w]=inv[w]||[]).push(i)}));
  const seen=new Set();
  for(const w in inv){const idx=inv[w];if(idx.length>80)continue;
    for(let a=0;a<idx.length;a++)for(let b=a+1;b<idx.length;b++){const k=idx[a]+'-'+idx[b];if(seen.has(k))continue;seen.add(k);
      const j=jac(sets[idx[a]],sets[idx[b]]);if(j>=th)out.push({a:items[idx[a]].id,b:items[idx[b]].id,j:+j.toFixed(2),qa:getQ(items[idx[a]]),qb:getQ(items[idx[b]])});}}
  return out.sort((x,y)=>y.j-x.j);}
function dupGroups(items,key){const m={};for(const x of items){const k=key(x);(m[k]=m[k]||[]).push(x.id)}
  return Object.entries(m).filter(([,v])=>v.length>1).map(([k,v])=>({k,ids:v}));}
function dist(items,key){const m={};for(const x of items)m[key(x)]=(m[key(x)]||0)+1;return m}
const R={counts:{nh:NH.length,hn:HN.length,br:BR.length,wv:WV.length,aq:AQ.length,dc:DC.length},flags:{}};
const F=R.flags;
// ---------- النصف الآخر ----------
F.nh={};F.nh.cats=dist(NH,x=>x.cat);F.nh.linksDist=dist(NH,x=>x.links.length);
F.nh.dupPair=dupGroups(NH,x=>[norm(x.a),norm(x.b)].sort().join('|'));
F.nh.wordReuse=dupGroups(NH.flatMap(x=>[{id:x.id,w:x.a},{id:x.id,w:x.b}]),x=>norm(x.w)).filter(g=>new Set(g.ids).size>1);
F.nh.linkEqPole=NH.filter(x=>x.links.some(l=>[norm(x.a),norm(x.b)].includes(norm(l)))).map(x=>x.id);
F.nh.linkDupIn=NH.filter(x=>new Set(x.links.map(norm)).size!==x.links.length).map(x=>x.id);
F.nh.hintLeak=NH.filter(x=>{const h=norm(x.hint);return [x.a,x.b,...x.links].some(w=>norm(w).length>2&&h.includes(norm(w)))}).map(x=>({id:x.id,a:x.a,b:x.b,links:x.links,hint:x.hint}));
F.nh.multiWordLink=NH.filter(x=>x.links.some(l=>words(l).length>1)).map(x=>({id:x.id,links:x.links.filter(l=>words(l).length>1)}));
F.nh.longPole=NH.filter(x=>words(x.a).length>1||words(x.b).length>1).map(x=>({id:x.id,a:x.a,b:x.b}));
F.nh.linkReuse=dupGroups(NH.flatMap(x=>x.links.map(l=>({id:x.id,l}))),x=>norm(x.l)).sort((a,b)=>b.ids.length-a.ids.length).slice(0,15);
// ---------- تلميح ----------
F.hn={};F.hn.levels=dist(HN,x=>x.level);F.hn.cats=dist(HN,x=>x.level+'/'+x.cat);
F.hn.dupNorm=dupGroups(HN,x=>norm(x.w));F.hn.dupStripAl=dupGroups(HN,x=>stripAl(x.w));
F.hn.multiWord=HN.filter(x=>words(x.w).length>1).map(x=>x.id+':'+x.w);
F.hn.startsAl=HN.filter(x=>/^ال/.test(x.w)).map(x=>x.id+':'+x.w);
F.hn.short=HN.filter(x=>norm(x.w).length<=2).map(x=>x.id+':'+x.w+'/'+x.level);
F.hn.long=HN.filter(x=>norm(x.w).length>=10).map(x=>x.id+':'+x.w+'/'+x.level);
F.hn.latinDigit=HN.filter(x=>/[A-Za-z0-9]/.test(x.w)).map(x=>x.id+':'+x.w);
// ---------- برا السالفة ----------
F.br={};F.br.cats=dist(BR,x=>x.cat);
F.br.dupNorm=dupGroups(BR,x=>norm(x.w));F.br.dupStripAl=dupGroups(BR,x=>stripAl(x.w));
F.br.multiWordN=BR.filter(x=>words(x.w).length>1).length;
F.br.multiWordByCat=dist(BR.filter(x=>words(x.w).length>1),x=>x.cat);
F.br.longPhrase=BR.filter(x=>words(x.w).length>=3).map(x=>x.id+':'+x.w+'/'+x.cat);
F.br.catMismatchHint=null; // يدوي
// كلمات برا الموجودة أيضًا ككلمة تلميح (لا عيب بحد ذاته) + تداخل فئات
// ---------- موجة ----------
F.wv={};F.wv.cats=dist(WV,x=>x.cat);
F.wv.dupPair=dupGroups(WV,x=>[norm(x.a),norm(x.b)].sort().join('|'));
F.wv.poleReuse=dupGroups(WV.flatMap(x=>[{id:x.id,w:x.a},{id:x.id,w:x.b}]),x=>norm(x.w)).filter(g=>new Set(g.ids).size>1).sort((a,b)=>b.ids.length-a.ids.length);
F.wv.samePole=WV.filter(x=>norm(x.a)===norm(x.b)).map(x=>x.id);
F.wv.longPole=WV.filter(x=>words(x.a).length>=4||words(x.b).length>=4).map(x=>({id:x.id,a:x.a,b:x.b}));
F.wv.nearDup=nearDups(WV,x=>x.a+' '+x.b,0.5).slice(0,30);
// ---------- عقلية ----------
F.aq={};F.aq.cats=dist(AQ,x=>x.cat);
F.aq.dupQ=dupGroups(AQ,x=>norm(x.q));
F.aq.nearDup=nearDups(AQ,x=>x.q,0.55).slice(0,40);
F.aq.noQmark=AQ.filter(x=>!/؟\s*$/.test(x.q)).map(x=>x.id+':'+x.q);
F.aq.yesNo=AQ.filter(x=>/^هل\b/.test(x.q.trim())).map(x=>x.id+':'+x.q);
F.aq.eitherOr=AQ.filter(x=>/(^|\s)(ولا|أو|او)(\s|$)/.test(x.q)).map(x=>x.id+':'+x.q);
F.aq.longQ=AQ.filter(x=>x.q.length>55).map(x=>({id:x.id,len:x.q.length,q:x.q}));
F.aq.superlative=AQ.filter(x=>/(أفضل|أحلى|أجمل|ألذ|أشهر|أكثر|أول)/.test(x.q)).length;
// ---------- رسمة ----------
F.dc={};
F.dc.dupText=dupGroups(DC,x=>norm(x.text));
F.dc.nearDup=nearDups(DC,x=>x.text,0.55).slice(0,40);
F.dc.wordLen=dist(DC,x=>words(x.text).length);
F.dc.longText=DC.filter(x=>words(x.text).length>=6).map(x=>x.id+':'+x.text);
F.dc.shortText=DC.filter(x=>words(x.text).length<=2).map(x=>x.id+':'+x.text);
F.dc.firstWord=Object.entries(dist(DC,x=>words(x.text)[0])).sort((a,b)=>b[1]-a[1]).slice(0,20);
F.dc.verbSecond=Object.entries(dist(DC,x=>words(x.text)[1]||'')).sort((a,b)=>b[1]-a[1]).slice(0,20);
F.dc.abstract=DC.filter(x=>/(يحلم|يفكر|يتذكر|ينسى|يحب|يكره|يخاف|يضحك|يبكي|زعلان|فرحان|متحمس|ملان|نعسان|جوعان|عطشان)/.test(x.text)).map(x=>x.id+':'+x.text);
fs.writeFileSync(path.join(__dirname,'07b-flags.json'),JSON.stringify(R,null,1));
console.log(JSON.stringify(R,null,1));
