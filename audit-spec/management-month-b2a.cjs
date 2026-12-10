'use strict';
// v59h2b2a: standalone MONTH audit projection. No route, UI or payroll use.
// Takes only the private management-snapshot-audit-v1 and independently
// established expected scope. No assertion of source completeness is accepted.
const IDS=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const norm=x=>String(x??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const finite=Number.isFinite,optional=x=>x===null||finite(x),plan=x=>x===null||finite(x)&&x>=0;
const near=(a,b)=>a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const identity=x=>exact(x,['name','code','brand'])&&Object.values(x).every(text)&&!x.code.startsWith('#');
const identities=x=>Array.isArray(x)&&x.length>0&&x.length<=2000&&Array.from(x).every(identity)&&new Set(x.map(s=>s.code)).size===x.length&&new Set(x.map(s=>norm(s.name))).size===x.length;
const same=(a,b)=>a.name===b.name&&a.code===b.code&&a.brand===b.brand;
function summarize(values,days){
 const knownPlans=values.filter(x=>x.monthly!==null),knownObs=values.filter(x=>x.observedSubtotal!==null);
 const sum=(rows,key)=>rows.length?rows.reduce((s,x)=>s+x[key],0):null;
 const plannedSubtotal=sum(knownPlans,'monthly'),observedSubtotal=sum(knownObs,'observedSubtotal');
 if(!optional(plannedSubtotal)||!optional(observedSubtotal))return null;
 const planComplete=knownPlans.length===values.length;
 const observedCells=values.reduce((s,x)=>s+x.observedDays,0),expectedCells=values.length*days;
 const planStates={matched:0,unconfirmed:0,conflict:0},comparison={matched:0,different:0,raw_only:0,pivot_only:0,both_absent:0};
 for(const x of values){planStates[x.planState]++;for(const d of x.days)comparison[d.comparison]++;}
 return {monthly:planComplete?plannedSubtotal:null,plannedSubtotal,planComplete,planStates,observedSubtotal,
  observedCells,expectedCells,unknownCells:expectedCells-observedCells,observedShops:knownObs.length,expectedShops:values.length,
  comparison,fact:null,pct:null,forecast:null,complete:false};
}
function month(snapshot,scope,filter=null){
 if(!exact(scope,['period','role','shops'])||scope.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(scope.role)||!identities(scope.shops)||
    !exact(snapshot,['format','period','asOf','day','role','auditOnly','servingReady','productionReady','payrollConfirmed','sourceComplete','calendar','shops'])||
    snapshot.format!=='management-snapshot-audit-v1'||snapshot.period!==scope.period||snapshot.role!==scope.role||
    snapshot.auditOnly!==true||snapshot.servingReady!==false||snapshot.productionReady!==false||snapshot.payrollConfirmed!==false||snapshot.sourceComplete!==false||
    !Number.isSafeInteger(snapshot.day)||snapshot.day<1||snapshot.day>31||snapshot.asOf!==String(snapshot.day).padStart(2,'0')+'.12.2026'||
    !exact(snapshot.calendar,['goalsCumulative','conversionDaily'])||
    !Object.values(snapshot.calendar).every(a=>Array.isArray(a)&&a.length===31&&Array.from(a).every(x=>x===null||finite(x)&&x>=0&&x<=1))||
    !Array.isArray(snapshot.shops)||snapshot.shops.length!==scope.shops.length||
    !(filter===null||text(filter)&&scope.shops.some(s=>s.code===filter)))return null;
 const seen=new Set(),rows=[];
 for(const item of snapshot.shops){
  if(!exact(item,['shop','directions'])||!identity(item.shop)||!scope.shops.some(s=>same(s,item.shop))||seen.has(item.shop.code)||!exact(item.directions,IDS))return null;
  seen.add(item.shop.code);
  const directions={};
  for(const id of IDS){
   const v=item.directions[id];
   if(!exact(v,['unit','monthly','planState','days','observedDays','observedSubtotal','fact','pct','forecast','complete'])||
      v.unit!==(id==='sim'?'count':'rub')||!plan(v.monthly)||!['matched','unconfirmed','conflict'].includes(v.planState)||
      (v.planState==='matched')!==(v.monthly!==null)||v.fact!==null||v.pct!==null||v.forecast!==null||v.complete!==false||
      !Array.isArray(v.days)||v.days.length!==snapshot.day||!optional(v.observedSubtotal)||!Number.isSafeInteger(v.observedDays))return null;
   let count=0,sum=0;
   for(let i=0;i<v.days.length;i++){
    const d=v.days[i];if(!exact(d,['day','value','observation','comparison'])||d.day!==i+1||!optional(d.value))return null;
    const known=d.value!==null;
    if(d.observation!==(known?'observed_raw':'unknown')||!(known?['matched','different','raw_only']:['pivot_only','both_absent']).includes(d.comparison))return null;
    if(known){count++;sum+=d.value;}
   }
   if(!finite(sum)||v.observedDays!==count||!near(v.observedSubtotal,count?sum:null))return null;
   const s=summarize([v],snapshot.day);if(!s)return null;
   directions[id]={unit:v.unit,...s};
  }
  rows.push({shop:{...item.shop},directions});
 }
 const selected=filter===null?rows:rows.filter(r=>r.shop.code===filter);
 // Total only per metric and only inside the trusted role scope. Never mix RUB and SIM.
 const totals=items=>{const out={};for(const id of IDS){
  const values=items.map(r=>snapshot.shops.find(x=>x.shop.code===r.shop.code).directions[id]),s=summarize(values,snapshot.day);
  if(!s)return null;out[id]={unit:id==='sim'?'count':'rub',...s};
 }return out;};
 const scopeTotals=totals(rows),selectedTotals=totals(selected);if(!scopeTotals||!selectedTotals)return null;
 return {format:'management-month-audit-v1',period:snapshot.period,asOf:snapshot.asOf,day:snapshot.day,role:scope.role,
  auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,
  selection:filter,scopeShopCount:rows.length,selectedShopCount:selected.length,rows:selected,scopeTotals,selectedTotals};
}
function run(){
 let n=0;const ck=(x,msg)=>{if(!x)throw Error('assertion '+(n+1)+': '+msg);n++;},clone=x=>JSON.parse(JSON.stringify(x));
 const shops=Array.from({length:11},(_,i)=>({name:'Демо '+(i+1),code:'demo-'+(i+1),brand:'блн'}));
 const scope={period:'2026-12',role:'ТМ',shops};
 const snap={format:'management-snapshot-audit-v1',period:scope.period,asOf:'10.12.2026',day:10,role:'ТМ',auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:Array(31).fill(null),conversionDaily:Array(31).fill(.03)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(IDS.map(id=>[id,{unit:id==='sim'?'count':'rub',monthly:i===0?0:100,planState:'matched',days:Array.from({length:10},(_,j)=>({day:j+1,value:i===0&&j===0?0:i===1&&j===0?-5:i===2&&j===0?20:null,observation:j===0&&i<3?'observed_raw':'unknown',comparison:j===0&&i<3?'raw_only':'both_absent'})),observedDays:i<3?1:0,observedSubtotal:i===0?0:i===1?-5:i===2?20:null,fact:null,pct:null,forecast:null,complete:false}]))}))};
 const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();
 ck(o.rows.length===11,'all salons');ck(o.scopeShopCount===11&&o.selectedShopCount===11,'scope sizes');
 ck(!o.servingReady&&!o.sourceComplete&&!o.productionReady&&o.auditOnly&&!o.payrollConfirmed,'gates');
 for(const id of IDS){const t=o.scopeTotals[id];ck(t.monthly===1000&&t.plannedSubtotal===1000&&t.planComplete,'sum plan');ck(t.observedSubtotal===15,'signed subtotal');ck(t.observedCells===3&&t.expectedCells===110&&t.unknownCells===107,'coverage');ck(t.observedShops===3&&t.expectedShops===11,'shop coverage');ck(t.fact===null&&t.pct===null&&t.forecast===null&&!t.complete,'unconfirmed totals');ck(t.comparison.raw_only===3&&t.comparison.both_absent===107,'reconciliation');ck(t.unit===(id==='sim'?'count':'rub'),'units');
 for(let i=0;i<11;i++){const v=o.rows[i].directions[id];ck(v.monthly===(i===0?0:100),'zero plan survives');ck(v.observedSubtotal===(i===0?0:i===1?-5:i===2?20:null),'zero/negative/unknown');ck(v.fact===null&&v.pct===null&&v.forecast===null,'no invented KPIs');}}
 const selected=build(snap,scope,'demo-1');ck(selected.rows.length===1&&selected.selectedTotals.phones.monthly===0,'selected zero plan');ck(selected.scopeTotals.phones.monthly===1000,'territory preserved');ck(selected.selectedTotals.phones.observedSubtotal===0&&selected.selectedTotals.phones.pct===null,'zero denominator');
 ck(build(snap,scope,'foreign')===null,'foreign filter');ck(build(snap,scope,'Демо 1')===null,'names not filter ids');
 const local=clone(snap);local.role='РТТ';local.shops=local.shops.slice(0,2);const localScope={...scope,role:'РТТ',shops:shops.slice(0,2)},l=build(local,localScope);
 ck(l.rows.length===2&&l.scopeTotals.phones.monthly===100&&l.scopeTotals.phones.observedSubtotal===-5,'local totals');
 ck(!JSON.stringify(l).includes('demo-3'),'no outside identity');ck(build(snap,localScope)===null,'reject overscope');
 const edit=fn=>{const a=clone(snap);fn(a);return a;},first=a=>a.shops[0].directions.phones;
 const missing=edit(a=>{first(a).monthly=null;first(a).planState='unconfirmed';});
 const m=build(missing).scopeTotals.phones;ck(m.monthly===null&&!m.planComplete&&m.plannedSubtotal===1000&&m.planStates.unconfirmed===1,'partial plan not total');
 const conflict=edit(a=>{first(a).monthly=null;first(a).planState='conflict';});
 ck(build(conflict).scopeTotals.phones.planStates.conflict===1,'conflict tracked');
 const empty=edit(a=>{for(const r of a.shops){const v=r.directions.phones;v.days.forEach(d=>{d.value=null;d.observation='unknown';d.comparison='both_absent';});v.observedDays=0;v.observedSubtotal=null;}});
 ck(build(empty).scopeTotals.phones.observedSubtotal===null,'all absent not zero');
 const full=edit(a=>{for(const r of a.shops){const v=r.directions.phones;v.days.forEach(d=>{d.value=1;d.observation='observed_raw';d.comparison='matched';});v.observedDays=10;v.observedSubtotal=10;}});
 ck(build(full).scopeTotals.phones.observedCells===110&&build(full).scopeTotals.phones.fact===null,'numeric coverage not completeness');
 for(const [label,mut] of [
 ['serving',a=>a.servingReady=true],['complete',a=>a.sourceComplete=true],['wrong period',a=>a.period='2026-11'],['wrong role',a=>a.role='СП'],['wrong date',a=>a.asOf='09.12.2026'],
 ['foreign',a=>a.shops[0].shop.code='foreign'],['duplicate',a=>a.shops[1]=a.shops[0]],['missing',a=>a.shops.pop()],['brand mismatch',a=>a.shops[0].shop.brand='foreign'],
 ['fake fact',a=>first(a).fact=0],['fake percentage',a=>first(a).pct=100],['fake forecast',a=>first(a).forecast=5],['fake completeness',a=>first(a).complete=true],
 ['wrong unit',a=>first(a).unit='count'],['negative plan',a=>first(a).monthly=-1],['bad status',a=>first(a).planState='conflict'],['NaN',a=>first(a).days[0].value=NaN],
 ['fake count',a=>first(a).observedDays=2],['fake subtotal',a=>first(a).observedSubtotal=1],['fake observation',a=>first(a).days[1].observation='observed_raw'],
 ['wrong day',a=>first(a).days[0].day=2],['fake comparison',a=>first(a).days[0].comparison='pivot_only'],['missing day',a=>first(a).days.pop()],
 ['extra property',a=>first(a).salary=0],['missing metric',a=>delete a.shops[0].directions.sim],['bad calendar',a=>a.calendar.goalsCumulative[0]=1.01]
 ])ck(build(edit(mut))===null,label);
 return n;
}
module.exports={month,run};
if(require.main===module)console.log('PASS '+run()+' management monthly audit assertions');
