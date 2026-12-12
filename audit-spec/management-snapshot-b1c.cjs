'use strict';
// v59h2b1c: STANDALONE AUDIT SPECIFICATION, synthetic only.
// Used by isolated Node staging and tests only. Do not deploy.
// This models an already authenticated PRIVATE reader's contract. It does
// not authenticate sessions, verify source provenance or establish completeness.
const ids=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
const norm=s=>typeof s==='string'?s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
const str=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=200;
const finite=Number.isFinite,cell=x=>x===null||finite(x),plan=x=>x===null||finite(x)&&x>=0;
const wt=x=>x===null||finite(x)&&x>=0&&x<=1;
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const identity=s=>exact(s,['name','code','brand'])&&[s.name,s.code,s.brand].every(str)&&!s.code.startsWith('#');
const list=a=>Array.isArray(a)&&a.length>0&&a.length<=2000&&Array.from(a).every(identity)&&new Set(a.map(s=>s.code)).size===a.length&&new Set(a.map(s=>norm(s.name))).size===a.length;
const sameShop=(a,b)=>a.code===b.code&&a.name===b.name&&a.brand===b.brand;
const subset=(a,b)=>a.every(x=>b.some(y=>sameShop(x,y)));
function scopeOK(s){
 if(!exact(s,['period','actor','role','owner','ownerShops','shops'])||s.period!=='2026-12'||!str(s.actor)||!str(s.owner)||!['ТМ','РТТ','УТТ'].includes(s.role)||!list(s.ownerShops)||!list(s.shops)||!subset(s.shops,s.ownerShops))return false;
 // TM full owner territory; local managers receive only their verified subset.
 // No restriction on portfolio size here: this is not the bonus formula.
 return s.role==='ТМ'?s.actor===s.owner&&s.shops.length===s.ownerShops.length:s.actor!==s.owner;
}
function rawOK(x){return x===null||exact(x,['value','lines'])&&finite(x.value)&&Number.isSafeInteger(x.lines)&&x.lines>0;}
function bundleOK(b,scope){
 if(!exact(b,['format','period','asOf','day','revisions','calendar','shops'])||b.format!=='management-source-audit-v1'||b.period!==scope.period||
  !Number.isSafeInteger(b.day)||b.day<1||b.day>31||b.asOf!==String(b.day).padStart(2,'0')+'.12.2026'||
  !exact(b.revisions,['main','mapping'])||!str(b.revisions.main)||!str(b.revisions.mapping)||
  !exact(b.calendar,['goalsCumulative','conversionDaily'])||
  ![b.calendar.goalsCumulative,b.calendar.conversionDaily].every(a=>Array.isArray(a)&&a.length===31&&Array.from(a).every(wt))||
  !Array.isArray(b.shops)||b.shops.length!==scope.ownerShops.length)return false;
 const seen=new Set();
 for(const x of b.shops){
  if(!exact(x,['shop','directions'])||!identity(x.shop)||seen.has(x.shop.code)||!subset([x.shop],scope.ownerShops)||!exact(x.directions,ids))return false;
  seen.add(x.shop.code);
  for(const id of ids){
   const v=x.directions[id];
   if(!exact(v,['planPrimary','planGoals','raw','pivot'])||!plan(v.planPrimary)||!plan(v.planGoals)||!Array.isArray(v.raw)||!Array.isArray(v.pivot)||
    v.raw.length!==b.day||v.pivot.length!==b.day||!Array.from(v.raw).every(rawOK)||!Array.from(v.pivot).every(cell))return false;
  }
 }
 return true;
}
function projection(first,second,before,after,finalScope){
 if(![before,after,finalScope].every(scopeOK)||!eq(before,after)||!eq(before,finalScope)||
  !bundleOK(first,before)||!bundleOK(second,after)||!eq(first,second))return null;
 const shops=[];
 for(const allowed of before.shops){
  const x=first.shops.find(r=>sameShop(r.shop,allowed)),directions={};
  for(const id of ids){
   const v=x.directions[id],planState=v.planPrimary===null||v.planGoals===null?'unconfirmed':near(v.planPrimary,v.planGoals)?'matched':'conflict';
   const monthly=planState==='matched'?v.planPrimary:null;
   const days=v.raw.map((r,i)=>{
    const p=v.pivot[i],observation=r===null?'unknown':'observed_raw';
    const comparison=r===null?(p===null?'both_absent':'pivot_only'):(p===null?'raw_only':near(r.value,p)?'matched':'different');
    return {day:i+1,value:r===null?null:r.value,observation,comparison};
   });
   const known=days.filter(r=>r.value!==null),sum=known.reduce((a,r)=>a+r.value,0);
   if(!finite(sum))return null;
   directions[id]={unit:id==='sim'?'count':'rub',monthly,planState,days,observedDays:known.length,
    observedSubtotal:known.length?sum:null,fact:null,pct:null,forecast:null,complete:false};
  }
  shops.push({shop:{...allowed},directions});
 }
 // Equal paired reads are necessary, not sufficient for completeness.
 // No source identifiers, revisions, actors, raw line details or pivot amounts.
 return {format:'management-snapshot-audit-v1',period:first.period,asOf:first.asOf,day:first.day,role:before.role,
  auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,
  calendar:{goalsCumulative:first.calendar.goalsCumulative.slice(),conversionDaily:first.calendar.conversionDaily.slice()},shops};
}
function run(project=projection){
 let n=0;
 const assert=(test,msg)=>{if(!test)throw Error('assertion '+(n+1)+': '+msg);n++;};
 const clone=x=>JSON.parse(JSON.stringify(x));
 const shops=Array.from({length:11},(_,i)=>({name:'Демо '+(i+1),code:'synthetic-'+(i+1),brand:'блн'}));
 const tm={period:'2026-12',actor:'Synthetic TM',role:'ТМ',owner:'Synthetic TM',ownerShops:shops,shops};
 const local={...tm,actor:'Synthetic local',role:'РТТ',shops:shops.slice(0,2)};
 const bundle={format:'management-source-audit-v1',period:'2026-12',asOf:'10.12.2026',day:10,revisions:{main:'synthetic-main',mapping:'synthetic-mapping'},calendar:{goalsCumulative:Array.from({length:31},(_,i)=>i===30?null:(i+1)/31),conversionDaily:Array(31).fill(1/31)},shops:shops.map(shop=>({shop,directions:Object.fromEntries(ids.map(id=>[id,{planPrimary:100,planGoals:100,raw:Array.from({length:10},(_,i)=>i%2===0?{value:10,lines:1}:null),pivot:Array.from({length:10},(_,i)=>i%2===0?10:null)}]))}))};
 const build=(a=bundle,b=clone(a),s=tm,t=clone(s),u=clone(s))=>project(a,b,s,t,u);
 let out=build();assert(out?.shops.length===11,'all territory');assert(out.shops.every(s=>Object.keys(s.directions).length===5),'five directions');
 assert(out.sourceComplete===false&&out.auditOnly===true&&!out.servingReady&&!out.productionReady&&!out.payrollConfirmed,'all readiness gates');
 assert(!JSON.stringify(out).includes('synthetic-main')&&!JSON.stringify(out).includes('Synthetic TM'),'no revision or actor');
 assert(out.calendar.goalsCumulative[30]===null&&out.calendar.conversionDaily[30]!==null,'separate calendars');
 for(const s of out.shops)for(const id of ids){
  const v=s.directions[id];assert(v.observedDays===5&&v.observedSubtotal===50,'subtotal only');
  assert(v.fact===null&&v.pct===null&&v.forecast===null&&!v.complete,'no unverified total or forecast');
  assert(v.days.every((d,i)=>d.value===(i%2===0?10:null)),'unknown not zero');
  assert(v.unit===(id==='sim'?'count':'rub'),'units');
 }
 out=build(bundle,clone(bundle),local);assert(out.shops.length===2,'local subset');assert(!JSON.stringify(out).includes('synthetic-3'),'no foreign salon');
 assert(build(bundle,clone(bundle),{...local,role:'УТТ'})?.shops.length===2,'UTT subset');
 const edit=fn=>{const a=clone(bundle);fn(a);return a;};
 const first=a=>a.shops[0].directions.phones;
 const renamed=edit(a=>{a.shops[0].shop.name='Демо Другой'});
 assert(build(renamed)===null,'same first word and unchanged code do not prove identity');
 const cases=[
  [v=>{v.planPrimary=0;v.planGoals=800;},v=>v.monthly===null&&v.planState==='conflict','no substitution of goals for zero'],
  [v=>{v.planPrimary=800;v.planGoals=0;},v=>v.monthly===null&&v.planState==='conflict','no substitution of plan for zero goals'],
  [v=>{v.planPrimary=0;v.planGoals=0;},v=>v.monthly===0&&v.planState==='matched'&&v.observedSubtotal===50,'zero plan valid'],
  [v=>{v.planPrimary=null;},v=>v.monthly===null&&v.planState==='unconfirmed'&&v.observedSubtotal===50,'missing plan'],
  [v=>{v.planGoals=200;},v=>v.monthly===null&&v.planState==='conflict','plan conflict'],
  [v=>{v.raw[0]={value:0,lines:2};},v=>v.days[0].value===0&&v.days[0].observation==='observed_raw','explicit net zero'],
  [v=>{v.raw[0]={value:-10,lines:1};},v=>v.days[0].value===-10&&v.days[0].comparison==='different','returns'],
  [v=>{v.pivot[0]=null;},v=>v.days[0].comparison==='raw_only','raw only'],
  [v=>{v.raw[0]=null;},v=>v.days[0].comparison==='pivot_only'&&v.days[0].value===null,'pivot only not fact'],
  [v=>{v.raw.fill(null);},v=>v.observedDays===0&&v.observedSubtotal===null,'all missing'],
  [v=>{v.raw.fill({value:1,lines:1});},v=>v.observedDays===10&&v.observedSubtotal===10&&v.fact===null,'full cells not complete source']
 ];
 for(const [change,check,label] of cases){const a=edit(a=>change(first(a)));assert(check(build(a).shops[0].directions.phones),label);}
 for(const [label,change] of [
  ['NaN',a=>first(a).raw[0].value=NaN],['Infinity',a=>first(a).raw[0].value=Infinity],
  ['string amount',a=>first(a).raw[0].value='10'],['zero lines',a=>first(a).raw[0].lines=0],
  ['negative plan',a=>first(a).planPrimary=-1],['numeric strings',a=>first(a).planGoals='100'],
  ['extra raw field',a=>first(a).raw[0].employee='Synthetic'],['extra shop',a=>a.shops.push(a.shops[0])],
  ['missing shop',a=>a.shops.pop()],['foreign shop',a=>a.shops[0].shop.code='foreign'],
  ['wrong shop name',a=>a.shops[0].shop.name='Foreign'],['wrong brand',a=>a.shops[0].shop.brand='foreign'],
  ['wrong date',a=>a.asOf='11.12.2026'],['wrong period',a=>a.period='2026-11'],
  ['missing daily fact',a=>first(a).raw.pop()],['extra direction',a=>a.shops[0].directions.other={}],
  ['absent direction',a=>delete a.shops[0].directions.sim],['weight >1',a=>a.calendar.goalsCumulative[0]=1.01],
  ['calendar length',a=>a.calendar.conversionDaily.pop()],['invented source complete',a=>a.sourceComplete=true],
  ['empty revision',a=>a.revisions.main=''],['extra private field',a=>a.secret='synthetic']
 ])assert(build(edit(change))===null,label);
 for(const change of [a=>first(a).raw[0].value=11,a=>a.revisions.main='changed',a=>a.revisions.mapping='changed',a=>a.calendar.goalsCumulative[30]=1,a=>first(a).planPrimary=0])assert(build(bundle,edit(change))===null,'paired source mismatch');
 for(const change of [s=>s.actor='other',s=>s.role='СП',s=>s.role='НОВИЧОК',s=>s.shops.pop(),s=>s.ownerShops[0].code='other',s=>s.owner='other']){const a=clone(tm);change(a);assert(build(bundle,clone(bundle),tm,a)===null,'scope changed');assert(build(bundle,clone(bundle),tm,clone(tm),a)===null,'final scope changed');}
 const foreign=clone(local);foreign.shops=[{name:'Foreign',code:'foreign',brand:'блн'}];assert(build(bundle,clone(bundle),foreign)===null,'foreign subset');
 const duplicated=clone(local);duplicated.shops.push(duplicated.shops[0]);assert(build(bundle,clone(bundle),duplicated)===null,'duplicate scope');
 const tmShort={...tm,shops:shops.slice(0,2)};assert(build(bundle,clone(bundle),tmShort)===null,'TM incomplete territory');
 const overThree={...local,shops:shops.slice(0,4)};assert(build(bundle,clone(bundle),overThree)?.shops.length===4,'do not impose bonus portfolio cap on read permission');
 return n;
}
module.exports={projection,run};
if(require.main===module)console.log('PASS '+run()+' management snapshot audit specification assertions');
