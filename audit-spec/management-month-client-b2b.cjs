'use strict';
// v59h2b2b: audit-only client contract and neutral export projection.
// Standalone specification: not loaded by the current site or transport.
// Expected scope must come from an independent trusted authorization response.
const IDS=['phones','acc','serv','sim','ins'];
const LABELS={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки'};
const PS=['matched','unconfirmed','conflict'],CS=['matched','different','raw_only','pivot_only','both_absent'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const norm=x=>String(x??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const finite=Number.isFinite,optional=x=>x===null||finite(x),plan=x=>x===null||finite(x)&&x>=0;
const count=x=>Number.isSafeInteger(x)&&x>=0;
const near=(a,b)=>a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const identity=x=>exact(x,['name','code','brand'])&&Object.values(x).every(text)&&!x.code.startsWith('#');
const identities=x=>Array.isArray(x)&&x.length>0&&x.length<=2000&&Array.from(x).every(identity)&&new Set(x.map(s=>s.code)).size===x.length&&new Set(x.map(s=>norm(s.name))).size===x.length;
const same=(a,b)=>a.name===b.name&&a.code===b.code&&a.brand===b.brand;
const zero=keys=>Object.fromEntries(keys.map(k=>[k,0]));
const tally=(v,keys,total)=>exact(v,keys)&&Object.values(v).every(count)&&Object.values(v).reduce((a,b)=>a+b,0)===total;
const sum=(values,key)=>{const a=values.map(x=>x[key]).filter(x=>x!==null);return a.length?a.reduce((s,x)=>s+x,0):null;};
const metricKeys=['unit','monthly','plannedSubtotal','planComplete','planStates','observedSubtotal','observedCells','expectedCells','unknownCells','observedShops','expectedShops','comparison','fact','pct','forecast','complete'];
function metric(v,id,days,shops){
 if(!exact(v,metricKeys)||v.unit!==(id==='sim'?'count':'rub')||!plan(v.monthly)||!plan(v.plannedSubtotal)||!optional(v.observedSubtotal)||
    v.fact!==null||v.pct!==null||v.forecast!==null||v.complete!==false||typeof v.planComplete!=='boolean'||
    !['observedCells','expectedCells','unknownCells','observedShops','expectedShops'].every(k=>count(v[k]))||
    v.expectedShops!==shops||v.expectedCells!==shops*days||v.unknownCells!==v.expectedCells-v.observedCells||
    v.observedShops>shops||v.observedShops>v.observedCells||v.observedCells>v.observedShops*days||
    (v.observedCells===0)!==(v.observedSubtotal===null)||
    !tally(v.planStates,PS,shops)||!tally(v.comparison,CS,shops*days)||
    v.comparison.matched+v.comparison.different+v.comparison.raw_only!==v.observedCells||
    v.comparison.pivot_only+v.comparison.both_absent!==v.unknownCells||
    v.planComplete!==(v.planStates.matched===shops)||
    (v.planStates.matched===0)!==(v.plannedSubtotal===null)||
    (v.planComplete?!near(v.monthly,v.plannedSubtotal):v.monthly!==null))return false;
 return true;
}
function total(values,id,days){
 const shops=values.length,planStates=zero(PS),comparison=zero(CS);
 let observedCells=0,observedShops=0;
 for(const v of values){observedCells+=v.observedCells;observedShops+=v.observedShops;
  for(const k of PS)planStates[k]+=v.planStates[k];for(const k of CS)comparison[k]+=v.comparison[k];}
 const plannedSubtotal=sum(values,'plannedSubtotal'),observedSubtotal=sum(values,'observedSubtotal'),planComplete=planStates.matched===shops;
 const out={unit:id==='sim'?'count':'rub',monthly:planComplete?plannedSubtotal:null,plannedSubtotal,planComplete,planStates,observedSubtotal,observedCells,expectedCells:shops*days,unknownCells:shops*days-observedCells,observedShops,expectedShops:shops,comparison,fact:null,pct:null,forecast:null,complete:false};
 return metric(out,id,days,shops)?out:null;
}
function sameMetric(a,b){return !!b&&metricKeys.every(k=>k==='planStates'?PS.every(z=>a[k][z]===b[k][z]):k==='comparison'?CS.every(z=>a[k][z]===b[k][z]):['monthly','plannedSubtotal','observedSubtotal'].includes(k)?near(a[k],b[k]):a[k]===b[k]);}
function readUnsafe(d,expected){
 if(!exact(expected,['period','role','shops'])||expected.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(expected.role)||!identities(expected.shops)||
 !exact(d,['format','period','asOf','day','role','auditOnly','servingReady','productionReady','payrollConfirmed','sourceComplete','selection','scopeShopCount','selectedShopCount','rows','scopeTotals','selectedTotals'])||
 d.format!=='management-month-audit-v1'||d.period!==expected.period||d.role!==expected.role||d.auditOnly!==true||d.servingReady!==false||d.productionReady!==false||d.payrollConfirmed!==false||d.sourceComplete!==false||
 !Number.isSafeInteger(d.day)||d.day<1||d.day>31||d.asOf!==String(d.day).padStart(2,'0')+'.12.2026'||
 // Require the complete scope response; filtering is local and never trusts a separate server aggregate.
 d.selection!==null||d.scopeShopCount!==expected.shops.length||d.selectedShopCount!==expected.shops.length||
 !Array.isArray(d.rows)||d.rows.length!==expected.shops.length||!exact(d.scopeTotals,IDS)||!exact(d.selectedTotals,IDS))return null;
 const seen=new Set(),rows=[];
 for(const r of d.rows){if(!exact(r,['shop','directions'])||!identity(r.shop)||seen.has(r.shop.code)||!expected.shops.some(s=>same(s,r.shop))||!exact(r.directions,IDS))return null;
  seen.add(r.shop.code);for(const id of IDS)if(!metric(r.directions[id],id,d.day,1))return null;
  rows.push({shop:{...r.shop},directions:JSON.parse(JSON.stringify(r.directions))});}
 for(const id of IDS){const t=total(rows.map(r=>r.directions[id]),id,d.day);
  if(!metric(d.scopeTotals[id],id,d.day,rows.length)||!metric(d.selectedTotals[id],id,d.day,rows.length)||!sameMetric(d.scopeTotals[id],t)||!sameMetric(d.selectedTotals[id],t))return null;}
 return {period:d.period,asOf:d.asOf,day:d.day,role:d.role,rows};
}
function read(d,e){try{return readUnsafe(d,e);}catch(_){return null;}}
function view(d,expected,selection=null,id='phones'){
 const x=read(d,expected);if(!x||!IDS.includes(id)||!(selection===null||text(selection)&&x.rows.some(r=>r.shop.code===selection)))return null;
 const selected=selection===null?x.rows:x.rows.filter(r=>r.shop.code===selection);
 const totals=rows=>Object.fromEntries(IDS.map(k=>[k,total(rows.map(r=>r.directions[k]),k,x.day)]));
 return {format:'management-month-view-audit-v1',period:x.period,asOf:x.asOf,role:x.role,auditOnly:true,servingReady:false,sourceComplete:false,
  notice:'Аудит данных · полнота выгрузки не подтверждена · не для начисления зарплаты',
  selection,metric:id,unit:id==='sim'?'шт.':'₽',filters:[{code:null,label:'Все доступные салоны'},...x.rows.map(r=>({code:r.shop.code,label:r.shop.name}))],
  directions:IDS.map(k=>({key:k,label:LABELS[k]})),rows:selected.map(r=>({name:r.shop.name,code:r.shop.code,directions:r.directions})),scopeTotals:totals(x.rows),selectedTotals:totals(selected),
  // Only an explicit complete source may support plan grades; none here.
  underperforming:null,underFilterEnabled:false,chart:null};
}
const format=(v,unit)=>v===null?'—':new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(v)+' '+unit;
function cells(v,id){
 const unit=id==='sim'?'шт.':'₽';
 return {plan:format(v.monthly,unit),planState:v.planComplete?(v.monthly===0?'Нулевой план':'План подтверждён'):'План не подтверждён',
  partialPlan:v.planComplete?null:format(v.plannedSubtotal,unit),observed:format(v.observedSubtotal,unit),
  observationState:v.observedCells===0?'Нет наблюдений':'Наблюдаемые продажи · полнота не подтверждена',
  coverage:v.observedCells+' из '+v.expectedCells,unknown:v.unknownCells,fact:'—',pct:'—',forecast:'—',grade:'Не подтверждено'};
}
function exportModel(d,e,selection=null,id='phones',full=false){
 const v=view(d,e,selection,id);if(!v||typeof full!=='boolean')return null;
 const rows=[],keys=full?IDS:[id],headers=['Объект','Направление','Ед.','План','Частичный план','Наблюдаемые продажи (не факт)','Наблюдений','Ожидалось','Нет наблюдений','Подтверждённый факт','% выполнения','Прогноз','Статус'];
 const add=(name,key,z)=>rows.push([name,LABELS[key],key==='sim'?'шт.':'₽',z.monthly,z.planComplete?null:z.plannedSubtotal,z.observedSubtotal,z.observedCells,z.expectedCells,z.unknownCells,null,null,null,cells(z,key).observationState]);
 for(const r of v.rows)for(const k of keys)add(r.name,k,r.directions[k]);
 for(const k of keys)add('Итого · выбранные салоны',k,v.selectedTotals[k]);
 if(selection!==null)for(const k of keys)add('Итого · доступная территория',k,v.scopeTotals[k]);
 const context=[v.notice,'Период: '+v.period,'Дата источника: '+v.asOf,'Роль: '+v.role,'Выбор: '+(selection===null?'Все доступные салоны':v.rows[0].name)];
 return {title:'SUPER PROдажник · За месяц · аудит',context,chart:null,table:{title:'За месяц',headers,rows},selected:null,m:null};
}
function exportText(d,e,s=null,id='phones',full=false){
 const x=exportModel(d,e,s,id,full);if(!x)return null;
 // Protect spreadsheet paste from formulas; numeric negative amounts remain numbers.
 const safe=v=>v===null?'—':typeof v==='number'?String(v):(/^[=+\-@\t\r]/.test(String(v).trimStart())?"'":"")+String(v).replace(/[\t\r\n]/g,' ');
 return [...x.context.map(safe),x.table.headers.map(safe).join('\t'),...x.table.rows.map(r=>r.map(safe).join('\t'))].join('\n');
}
module.exports={read,view,cells,exportModel,exportText};
