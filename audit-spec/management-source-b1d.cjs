'use strict';
// v59h2b1d: private synthetic source-builder specification, NOT a runtime reader.
// Caller must supply independently read, trusted, bounded full source grids,
// verified revisions, and the authorized owner scope. No provenance attestation
// or source completeness is inferred from this pure builder.
const ids=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const norm=x=>String(x??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const finite=Number.isFinite,blank=x=>x===null||x===undefined||x==='';
const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const sh=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
const ph=['Регион','ТМ','Бренд','Зона','Салон','SIM-карты итого за вычетом некорр ПД','SIM-карты 1 декада','SIM-карты 2 декада','Телефоны','Аксесс','Защита экрана шт','Носим электроника руб','Услуги','Страховки'];
const specs={phones:[1,8,0,'телефоны'],acc:[4,9,36,'аксессуары'],serv:[7,12,72,'услуги'],sim:[13,5,108,'сим'],ins:[10,13,144,'страховки']};
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const grid=(a,w,max)=>Array.isArray(a)&&a.length<=max&&Array.from(a).every(r=>Array.isArray(r)&&r.length<=w&&Array.from(r).every(v=>blank(v)||typeof v==='string'||finite(v)));
const head=(a,b)=>b.every((v,i)=>a?.[i]===v);
const serial=x=>{if(!finite(x)||x<1||x>100000)return null;return new Date(Date.UTC(1899,11,30)+Math.floor(x)*864e5).toISOString().slice(0,10)};
const date=x=>{if(finite(x))return serial(x);if(typeof x!=='string'||!/^\d{2}\.\d{2}\.\d{4}$/.test(x))return null;const iso=x.split('.').reverse().join('-'),t=Date.parse(iso+'T00:00:00Z');return finite(t)&&new Date(t).toISOString().slice(0,10)===iso?iso:null};
const dec=x=>{const d=date(x);return d?.startsWith('2026-12-')?+d.slice(8):null;};
const opt=(x,min,max)=>blank(x)?null:finite(x)&&x>=min&&x<=max?x:undefined;
// The original contract still requires all eleven goal rows.
function build(p,scope,core){return buildRows(p,scope,core,11)}
function buildThreeShopFixture(p,scope,core){
 if(scope?.ownerShops?.length!==3||!Array.isArray(p?.goals)||
    !p.goals.slice(7,15).every(row=>Array.isArray(row)&&row.every(blank)))return null;
 return buildRows(p,scope,core,3);
}
function buildRows(p,scope,core,goalCount){
 if(!exact(p,['period','revisions','sales','sim','goals','plan','pivot','conversion'])||p.period!=='2026-12'||scope?.period!==p.period||
  !exact(p.revisions,['main','mapping'])||Object.values(p.revisions).some(x=>typeof x!=='string'||!x.trim())||
  !Array.isArray(scope.ownerShops)||!scope.ownerShops.length||scope.ownerShops.length>2000||
  !scope.ownerShops.every(s=>exact(s,['name','code','brand'])&&Object.values(s).every(x=>typeof x==='string'&&x.trim()===x&&x.length))||
  new Set(scope.ownerShops.map(s=>s.code)).size!==scope.ownerShops.length||new Set(scope.ownerShops.map(s=>norm(s.name))).size!==scope.ownerShops.length||
  !['salesAgg_','saleFlags_','isPhoneRow_','q34RatingExclusionsSchema_'].every(k=>typeof core?.[k]==='function')||
  !grid(p.sales,11,60001)||!grid(p.sim,2,60000)||!grid(p.goals,19,61)||!grid(p.plan,14,1000)||!grid(p.pivot,14,179)||!grid(p.conversion,2,32)||
  !head(p.sales[0],sh)||!head(p.plan[0],ph)||!head(p.sim[0],['Исключение'])||!blank(p.sim[0][1])||!head(p.conversion[0],['Дата','%']))return null;
 const day=dec(p.goals[0]?.[0]);if(!day||p.goals.length<61||p.conversion.length!==32)return null;
 const gh=p.goals[2];if(!Object.values(specs).every(([i,, ,label])=>norm(gh?.[i])===label&&norm(gh?.[i+1])==='план на день')||norm(p.goals[29]?.[0])!=='дата'||norm(p.goals[29]?.[1])!=='сим')return null;
 const scopeMap=new Map(scope.ownerShops.map(s=>[norm(s.name),s])),goalRows=p.goals.slice(4,4+goalCount),targets=new Map(),plans=new Map();
 for(const r of goalRows){const key=norm(r[0]);if(!scopeMap.has(key)||targets.has(key))return null;targets.set(key,r);}
 if(targets.size!==scopeMap.size)return null;
 for(const r of p.plan.slice(1)){const k=norm(r[4]);if(!scopeMap.has(k))continue;if(plans.has(k))return null;plans.set(k,r);}
 const calendar={goalsCumulative:Array(31).fill(null),conversionDaily:Array(31).fill(null)};
 for(const [rows,out,col,strict] of [[p.goals.slice(30,61),calendar.goalsCumulative,2,false],[p.conversion.slice(1),calendar.conversionDaily,1,true]]){
  const seen=new Set();for(const r of rows){if(blank(r[0])&&blank(r[col]))continue;const d=dec(r[0]),v=opt(r[col],0,1);if(!d||seen.has(d)||v===undefined)return null;seen.add(d);out[d-1]=v;}
  if(strict&&(seen.size!==31||out.some(v=>v===null)))return null;
 }
 const sim=p.sim.map(r=>Array.from({length:2},(_,i)=>blank(r[i])?'':r[i]));
 const exclusions=core.q34RatingExclusionsSchema_(sim,'legacy-exclusion-a1-v1');if(!exclusions)return null;
 const excl=Object.assign({},exclusions),rows=[],counts=new Map();
 const rawKey=(id,key,d)=>JSON.stringify([id,key,d]);
 for(const r of p.sales.slice(1)){
  if(r.every(blank))continue;
  const dt=date(r[7]),d=dec(r[7]),key=norm(r[4]);if(!dt||!d||d>day||!scopeMap.has(key)||!finite(r[9])||!finite(r[10])||typeof r[1]!=='string'||!r[1].trim()||typeof r[3]!=='string')return null;
  const item={g:String(r[0]??'').trim(),n:r[1].trim(),tm:r[3].trim(),s:scopeMap.get(key).name,e:'',d:dt.split('-').reverse().join('.'),q:r[9],k:r[10],c:''};
  const f=core.saleFlags_(item,excl);
  if(!f.tm)return null;
  rows.push(item);
  const hits=[core.isPhoneRow_(item)&&f.tm&&'phones',item.g==='Аксессуары'&&'acc',item.g==='Услуги'&&f.serv&&'serv',item.g==='Сим-карты'&&f.simOk&&'sim',item.g==='Страхование и защита'&&'ins'].filter(Boolean);
  for(const id of hits){const k=rawKey(id,key,d);counts.set(k,(counts.get(k)||0)+1);}
 }
 const agg=core.salesAgg_({rows,excl}),shops=[];
 for(const [key,shop] of scopeMap){
  const directions={};
  for(const id of ids){
   const [gi,pi,start,label]=specs[id],pv=opt(plans.get(key)?.[pi],0,Number.MAX_VALUE),gv=opt(targets.get(key)?.[gi],0,Number.MAX_VALUE);
   if(pv===undefined||gv===undefined||norm(p.pivot[start]?.[2])!==label)return null;
   const h=p.pivot[start+3]||[];if(norm(h[2])!=='дата')return null;
   const cols=h.slice(3).map((v,i)=>[norm(v),i+3]).filter(([v])=>v&&!['итого','всего','закрытие'].includes(v));
   if(cols.some(([v])=>!scopeMap.has(v))||new Set(cols.map(x=>x[0])).size!==cols.length)return null;
   const ci=cols.find(x=>x[0]===key)?.[1],pivot=Array(day).fill(null),seen=new Set();
   for(const r of p.pivot.slice(start+4,start+35)){
    const d=dec(r[2]);if(!d){if(blank(r[2])||norm(r[2])==='итого')continue;return null;}
    if(seen.has(d)||d>day)return null;seen.add(d);
    if(ci!==undefined){const v=r[ci];if(!blank(v)&&!finite(v))return null;pivot[d-1]=blank(v)?null:v;}
   }
   const raw=Array.from({length:day},(_,i)=>{
    const n=counts.get(rawKey(id,key,i+1)),v=agg.cards[id]?.[shop.name]?.[i+1];
    if(n===undefined&&v===undefined)return null;
    if(!Number.isSafeInteger(n)||n<=0||!finite(v))return undefined;
    return {value:v,lines:n};
   });
   if(raw.includes(undefined))return null;
   directions[id]={planPrimary:pv,planGoals:gv,raw,pivot};
  }
  shops.push({shop:{...shop},directions});
 }
 return {format:'management-source-audit-v1',period:p.period,asOf:String(day).padStart(2,'0')+'.12.2026',day,revisions:{...p.revisions},calendar,shops};
}
function pair(a,b,scope,core){
 // Validate raw packets before comparison; never compare only aggregates.
 const x=build(a,scope,core),y=build(b,scope,core);
 return x&&y&&JSON.stringify(a)===JSON.stringify(b)&&JSON.stringify(x)===JSON.stringify(y)?x:null;
}
function test(core,projection){
 let n=0;const ck=(x,msg)=>{if(!x)throw Error('assert '+(n+1)+': '+msg);n++;},clone=x=>JSON.parse(JSON.stringify(x));
 const shops=Array.from({length:11},(_,i)=>({name:'Демо '+(i+1),code:'demo-'+(i+1),brand:'блн'}));
 const scope={period:'2026-12',role:'ТМ',actor:'Synthetic TM',owner:'Synthetic TM',ownerShops:shops,shops};
 const goals=Array.from({length:61},()=>Array(19).fill('')),pivot=Array.from({length:179},()=>Array(14).fill(''));
 goals[0][0]='10.12.2026';goals[29][0]='Дата';goals[29][1]='Сим';
 for(const [id,[gi,pi,start,label]] of Object.entries(specs)){goals[2][gi]=label;goals[2][gi+1]='План на день';pivot[start][2]=label;pivot[start+3][2]='Дата';shops.forEach((s,i)=>{pivot[start+3][i+3]=s.name;goals[i+4][0]=s.name;goals[i+4][gi]=100;});pivot[start+4][2]='01.12.2026';}
 for(let i=0;i<30;i++){goals[i+30][0]=String(i+1).padStart(2,'0')+'.12.2026';goals[i+30][2]=(i+1)/31;}
 const plan=[ph,...shops.map(s=>{const r=Array(14).fill('');r[4]=s.name;for(const spec of Object.values(specs))r[spec[1]]=100;return r;})];
 const row=(g,name,q,k,shop=shops[0].name)=>[g,name,'','Миллер',shop,'Synthetic','synthetic','01.12.2026','',q,k];
 const sales=[sh,row('Телефоны и планшеты','Смартфон Демо',1,100),row('нет','Смартфон Демо',1,20),row('Аксессуары','Аксессуар Демо',1,10),row('Аксессуары','Аксессуар Демо',-1,-10),row('Услуги','Услуга Демо',1,7),row('Услуги','Услуга ЦУП',1,99),row('Сим-карты','SIM Демо',2,0),row('Сим-карты','SIM Исключение',1,0),row('Страхование и защита','Защита Демо',1,-5)];
 const p={period:scope.period,revisions:{main:'synthetic-main',mapping:'synthetic-map'},sales,sim:[['Исключение',''],['SIM Исключение',1]],goals,plan,pivot,conversion:[['Дата','%'],...Array.from({length:31},(_,i)=>[String(i+1).padStart(2,'0')+'.12.2026',1/31])]};
 pivot[4][3]=100;pivot[40][3]=0;
 goals[60][3]='unrelated total'; // unrelated columns do not manufacture a calendar date
 const b=pair(p,clone(p),scope,core);ck(!!b,'paired build');
 const s=b.shops[0].directions;
 for(const [id,val,lines] of [['phones',120,2],['acc',0,2],['serv',7,1],['sim',2,1],['ins',-5,1]]){ck(s[id].raw[0]?.value===val&&s[id].raw[0]?.lines===lines,id+' actual aggregation');ck(s[id].raw.slice(1).every(v=>v===null),'unknown dates');}
 ck(b.calendar.goalsCumulative[30]===null&&b.calendar.conversionDaily[30]!==null,'separate calendars');
 ck(b.shops.slice(1).every(x=>ids.every(id=>x.directions[id].raw.every(v=>v===null))),'all 11 including empty');
 const out=projection(b,clone(b),scope,clone(scope),clone(scope));ck(out?.shops.length===11&&!out.servingReady,'b1c compatible');
 ck(out.shops[0].directions.phones.days[0].comparison==='different','filter delta');
 ck(out.shops[0].directions.acc.days[0].value===0,'observed net zero');
 ck(!JSON.stringify(b).includes('Synthetic')&&!JSON.stringify(b).includes('synthetic","01'),'no receipt/employee data');
 const edit=fn=>{const x=clone(p);fn(x);return x;};
 const zero=edit(x=>{x.plan[1][8]=0;x.goals[4][1]=0;});ck(build(zero,scope,core).shops[0].directions.phones.planPrimary===0,'zero plan');
 for(const [label,mut] of [
 ['header',x=>x.sales[0][0]='bad'],['foreign shop',x=>x.sales[1][4]='foreign'],['foreign TM',x=>x.sales[1][3]='foreign'],['bad date',x=>x.sales[1][7]='31.02.2026'],['future date',x=>x.sales[1][7]='11.12.2026'],
 ['string fact',x=>x.sales[1][10]='100'],['NaN',x=>x.sales[1][10]=NaN],['blank product',x=>x.sales[1][1]=''],['SIM conflict',x=>x.sim.push(['SIM Исключение',0])],
 ['duplicate goal',x=>x.goals[5][0]=x.goals[4][0]],['duplicate plan',x=>x.plan.push(x.plan[1])],['negative plan',x=>x.plan[1][8]=-1],
 ['foreign pivot',x=>x.pivot[3][3]='foreign'],['duplicate header',x=>x.pivot[3][4]=x.pivot[3][3]],['duplicate date',x=>x.pivot[5][2]='01.12.2026'],
 ['bad pivot',x=>x.pivot[4][3]='100'],['wrong pivot label',x=>x.pivot[0][2]='wrong'],['bad goals header',x=>x.goals[2][1]='wrong'],
 ['missing daily calendar',x=>x.conversion.pop()],['duplicate cumulative date',x=>x.goals[31][0]=x.goals[30][0]],['bad weight',x=>x.conversion[1][1]=2],['orphan calendar weight',x=>x.goals[60][2]=.5]
 ])ck(build(edit(mut),scope,core)===null,label);
 for(const mut of [x=>x.sales[1][6]='changed receipt',x=>x.revisions.mapping='changed',x=>x.plan[1][8]=101,x=>x.pivot[4][3]=101,x=>x.conversion[1][1]=.01])ck(pair(p,edit(mut),scope,core)===null,'pair source change');
 return n;
}
module.exports={build,pair,test,buildThreeShopFixture,
  headers:()=>({sales:sh.slice(),plan:ph.slice()})};
