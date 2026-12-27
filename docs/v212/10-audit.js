// بند 10 (2.12): تدقيق عنصر-عنصر للأسعار والمعلومات والوسائط — قراءة فقط، لا نشر.
// التشغيل من جذر المشروع: node docs/v212/10-audit.js
const fs=require('fs'),vm=require('vm'),path=require('path');
const ctx={console};ctx.window=ctx;vm.createContext(ctx);
for(const f of ['js/jw-data.js','js/jw-hl-data.js','js/jw-years.js','js/fd-dishes.js','js/wh-clips.js','js/khammen-photos.js'])
  vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const W=ctx,out={};
const miss=(arr,fields,idf)=>{const r={};for(const f of fields){const m=arr.filter(x=>x[f]===undefined||x[f]===null||x[f]===''||(Array.isArray(x[f])&&!x[f].length));if(m.length)r[f]=m.map(idf)}return r};
const exists=p=>fs.existsSync(p);

// --- الأسعار: مواصفات/سوق/تاريخ/مصدر ---
const P=W.JW_PRICES;
out.prices={n:P.length,missing:miss(P,['id','n','spec','p','pk','src','url','ck','vd','exp','mg'],x=>x.id),
 kinds:{},ck:{},expMismatch:[],expired:[],badUrl:[],dupName:[],specNoMarket:[],specNoTax:[],secondarySrc:[],fromKind:[]};
const seen={};
for(const x of P){out.prices.kinds[x.pk]=(out.prices.kinds[x.pk]||0)+1;out.prices.ck[x.ck]=(out.prices.ck[x.ck]||0)+1;
 const exp=new Date(Date.parse(x.ck)+x.vd*864e5).toISOString().slice(0,10);
 if(exp!==x.exp)out.prices.expMismatch.push(x.id+':'+x.exp+'!='+exp);
 if(x.exp<'2026-12-27')out.prices.expired.push(x.id);
 if(!/^https:\/\//.test(x.url))out.prices.badUrl.push(x.id);
 if(seen[x.n])out.prices.dupName.push(x.id);seen[x.n]=1;
 if(!/سعود|الرياض|المملكة|محلي/.test(x.n+' '+x.spec+' '+x.src))out.prices.specNoMarket.push(x.id+' '+x.n);
 if(!/ضريب|شامل|رسم|تعرفة|لتر|شهري|سنوي|تذكرة|باقة|اشتراك/.test(x.spec))out.prices.specNoTax.push(x.id+' '+x.n+' | '+x.spec);
 if(/ثانوي|نقلًا|نقلا|فحص أسعار/.test(x.src))out.prices.secondarySrc.push(x.id+' '+x.n);
 if(x.pk==='from')out.prices.fromKind.push(x.id+' '+x.n+' mg='+x.mg);}

// --- معلومات أعلى/أدنى ---
const H=W.HL_DATA;let hlItems=0;const hl={metrics:Object.keys(H.items).length,src:H.src.length,missingDate:[],badSrcIdx:[],dupInMetric:[],negVal:[],srcMissing:[],srcUnused:[],srcDupUrl:[]};
const usedSrc=new Set();
for(const[m,arr]of Object.entries(H.items)){hlItems+=arr.length;const names=new Set();
 for(const it of arr){const[code,name,val,emo,si,date]=it;usedSrc.add(si);
  if(!date)hl.missingDate.push(m+':'+name);
  if(!(si>=0&&si<H.src.length))hl.badSrcIdx.push(m+':'+name);
  if(names.has(name))hl.dupInMetric.push(m+':'+name);names.add(name);
  if(typeof val!=='number'||!isFinite(val))hl.negVal.push(m+':'+name+'='+val);}}
hl.items=hlItems;
const urlSeen={};
H.src.forEach((s,i)=>{if(!s[0]||!/^https:\/\//.test(s[1]||'')||!/^\d{4}-\d{2}-\d{2}$/.test(s[2]||''))hl.srcMissing.push(i+':'+JSON.stringify(s));
 if(!usedSrc.has(i))hl.srcUnused.push(i+':'+s[0]+' '+s[1]);
 if(urlSeen[s[1]]!==undefined)hl.srcDupUrl.push(i+'='+urlSeen[s[1]]+' '+s[1]);else urlSeen[s[1]]=i;});
hl.metricNoUnit=Object.entries(H.m).filter(([k,v])=>!v.u||!v.q||!v.n).map(([k])=>k);
out.hl=hl;

// --- وسائط/معلومات: سنوات، أطباق، وين حنا، خمّن ---
const Y=W.JW_YEARS;
out.years={n:Y.length,missing:miss(Y,['id','img','y','t','place','src','url','lic','fact','alt'],x=>x.id),
 imgMissing:Y.filter(x=>!exists(x.img)).map(x=>x.id),
 lic:{},noAuthorField:Y.filter(x=>!x.by&&!x.author).length,
 vagueLic:Y.filter(x=>/لا قيود معروفة/.test(x.lic)).map(x=>x.id)};
Y.forEach(x=>out.years.lic[x.lic]=(out.years.lic[x.lic]||0)+1);

const D=W.FD_DISHES;
out.dishes={n:D.length,missing:miss(D,['id','ar','c','ing','desc','hist','fact','img','src','lic','by','page'],x=>x.id),
 imgMissing:D.filter(x=>!exists(x.img)).map(x=>x.id),lic:{},
 histShort:D.filter(x=>x.hist.length<30).map(x=>x.id+':'+x.hist),
 srcNotWiki:D.filter(x=>!/wikipedia\.org/.test(x.src)).map(x=>x.id+' '+x.src)};
D.forEach(x=>out.dishes.lic[x.lic]=(out.dishes.lic[x.lic]||0)+1);

const C=W.WH_CLIPS;
out.where={n:C.length,missing:miss(C,['id','name','country','src','lic','by','page','desc'],x=>x.id),
 countryPrecNoCoords:C.filter(x=>x.prec==='country'&&x.lat===undefined).map(x=>x.id),
 secondImages:C.filter(x=>x.img2).length,
 secondMissing:C.filter(x=>x.img2&&(!exists(x.img2)||!x.by2||!x.lic2||!x.page2)).map(x=>x.id),
 primaryImgMissing:C.filter(x=>!exists('img/wh/'+x.id+'.jpg')).map(x=>x.id),
 vidMissing:C.filter(x=>!x.photo&&!exists('vid/wh/'+x.id+'.mp4')).map(x=>x.id),
 lic:{},prec:{},landmarkNull:C.filter(x=>!x.landmark).length};
C.forEach(x=>{out.where.lic[x.lic]=(out.where.lic[x.lic]||0)+1;out.where.prec[x.prec]=(out.where.prec[x.prec]||0)+1});

const K=Object.entries(W.KH_PHOTOS).map(([k,v])=>({k,...v}));
out.khammen={n:K.length,missing:miss(K,['src','title','author','license','page'],x=>x.k),
 imgMissing:K.filter(x=>!exists(x.src)).map(x=>x.k),lic:{}};
K.forEach(x=>out.khammen.lic[x.license]=(out.khammen.lic[x.license]||0)+1);

// ملفات على القرص بلا سجل / سجلات بلا ملف
function dirFiles(d){return fs.readdirSync(d).filter(f=>!f.startsWith('.'))}
const referenced=new Set([...D.map(x=>path.basename(x.img)),...Y.map(x=>path.basename(x.img)),...K.map(x=>path.basename(x.src))]);
out.disk={};
for(const d of ['img/fd','img/yr','img/kh','img/wh','img/covers','img/av','vid/wh']){
 const files=dirFiles(d);out.disk[d]={files:files.length,
  unreferencedByName:(d==='img/fd'||d==='img/yr'||d==='img/kh')?files.filter(f=>!referenced.has(f)):undefined};}

// credits.html: كل صفحة مصدر حاضرة؟
const credits=fs.readFileSync('credits.html','utf8');
const pages=[...D.map(x=>x.page),...C.map(x=>x.page),...K.map(x=>x.page),...Y.map(x=>x.url)];
out.credits={totalPages:pages.length,uniquePages:new Set(pages).size,
 missingInCredits:[...new Set(pages)].filter(p=>!credits.includes(p)&&!credits.includes(p.replace(/&/g,'&amp;')))};
console.log(JSON.stringify(out,null,1));
