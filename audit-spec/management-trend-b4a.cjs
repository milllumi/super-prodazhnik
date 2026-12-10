'use strict';
// v59h2b4a: offline daily trend. No serving or payroll authority.
// Reuse the full strict monthly snapshot validator. Calendar target is
// the legacy cumulative target term only, NOT the adaptive daily plan.
const {month}=require('./management-month-b2a.cjs');
const ids=['phones','acc','serv','sim','ins'],labels={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки'};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const finite=Number.isFinite,stamp=i=>String(i).padStart(2,'0')+'.12.2026';
const sum=a=>a.length?a.reduce((n,x)=>n+x,0):null;
function project(snapshot,scope,request){
 if(!exact(scope,['period','role','shops','canResults','canPlan'])||scope.canResults!==true||typeof scope.canPlan!=='boolean'||
 !exact(request,['selection','metric','mode'])||!ids.includes(request.metric)||!['daily','cumulative'].includes(request.mode))return null;
 const checked=month(snapshot,{period:scope.period,role:scope.role,shops:scope.shops},request.selection);
 if(!checked)return null;
 const k=request.metric,selected=snapshot.shops.filter(s=>request.selection===null||s.shop.code===request.selection),unit=k==='sim'?'шт.':'₽';
 const values=selected.map(s=>s.directions[k]),expected=values.length;
 const monthly=scope.canPlan?checked.selectedTotals[k].monthly:null;
 let running=0,knownRunning=0;const points=[];
 for(let i=0;i<31;i++){
  const historical=i<snapshot.day,ds=historical?values.map(v=>v.days[i]):[],observed=ds.filter(d=>d.value!==null),known=observed.length;
  const daily=sum(observed.map(d=>d.value));
  if(daily!==null){if(!finite(daily))return null;running+=daily;knownRunning+=known;if(!finite(running))return null;}
  const weight=snapshot.calendar.goalsCumulative[i];
  // Round each salon separately for SIM (same accumulatedTarget term as approved calculator).
  const target=scope.canPlan&&monthly!==null&&weight!==null?sum(values.map(v=>k==='sim'?Math.ceil(v.monthly*weight):v.monthly*weight)):null;
  if(target!==null&&!finite(target))return null;
  const comparison={matched:0,different:0,raw_only:0,pivot_only:0,both_absent:0};
  for(const d of ds)comparison[d.comparison]++;
  points.push({date:stamp(i+1),historical,observedDaily:daily,observedCumulative:historical&&knownRunning?running:null,
   // A date with no new observation is a gap on the curve, not a flat point.
   plottedCumulative:historical&&known?running:null,known:historical?known:null,expected:historical?expected:null,
   unknown:historical?expected-known:null,cumulativeKnown:historical?knownRunning:null,cumulativeExpected:historical?expected*(i+1):null,
   comparison:historical?comparison:null,calendarTarget:target,fact:null,pct:null,forecast:null,complete:false});
 }
 const series=[{id:'estimate',label:request.mode==='daily'?'Наблюдения за день (не факт)':'Накоплено наблюдений (не факт)',style:request.mode==='daily'?'bar':'line',
  values:points.map(p=>request.mode==='daily'?p.observedDaily:p.plottedCumulative)}];
 // Daily target is not an adaptive daily plan. Do not invent it by subtraction.
 if(scope.canPlan&&request.mode==='cumulative')series.unshift({id:'plan',label:'Календарный ориентир (не подтверждённый план)',style:'line',values:points.map(p=>p.calendarTarget)});
 const subject=request.selection===null?'Все доступные салоны':selected[0].shop.name;
 return {format:'management-trend-audit-v1',period:snapshot.period,asOf:snapshot.asOf,role:scope.role,selection:request.selection,metric:k,mode:request.mode,unit,planReferenceAllowed:scope.canPlan,
 auditOnly:true,servingReady:false,sourceComplete:false,productionReady:false,payrollConfirmed:false,
 notice:'Аудит данных · наблюдения не являются подтверждённым фактом · полнота не подтверждена',
 filters:[{code:null,label:'Все доступные салоны'},...scope.shops.map(r=>({code:r.code,label:r.name}))],
 points,scopeObservedSubtotal:checked.scopeTotals[k].observedSubtotal,selectedObservedSubtotal:checked.selectedTotals[k].observedSubtotal,
 chart:{labels:points.map(p=>p.date),series,unit,defaultIndex:snapshot.day-1,asOf:snapshot.asOf,kind:'audit',subject:subject+' · '+labels[k]}};
}
function trend(snapshot,scope,request){try{return project(snapshot,scope,request);}catch(_){return null;}}
module.exports={trend};
