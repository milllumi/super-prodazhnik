'use strict';
// b6a: isolated management pace and monthly risk projection.
// The validated audit snapshot cannot establish source completeness.
// No final fact, forecast, employee rating, or performance recommendation.
const {month}=require('./management-month-b2a.cjs');
const ids=['phones','acc','serv','sim','ins'],rub=['phones','acc','serv','ins'];
const labels={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки',turn:'Сумма четырёх денежных направлений'};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const finite=Number.isFinite;
const sum=a=>{if(!a.length)return null;const n=a.reduce((s,x)=>s+x,0);if(!finite(n))throw Error('overflow');return n;};
const stamp=i=>String(i).padStart(2,'0')+'.12.2026';
function weeks(dim){
 const w=[];for(let a=1;a<=dim;a+=7)w.push([a,Math.min(dim,a+6)]);
 if(w.length>1&&w.at(-1)[1]-w.at(-1)[0]<2){const l=w.pop();w.at(-1)[1]=l[1];}
 return w;
}
function project(snapshot,scope,q){
 if(!exact(scope,['period','role','shops','canPace','canRisk','canPlan','canStaff','canSim'])||['canPace','canRisk','canPlan','canStaff','canSim'].some(k=>typeof scope[k]!=='boolean')||scope.canPace!==true||
 !exact(q,['selection','metric','week','riskState'])||!['turn',...ids].includes(q.metric)||!(q.week===null||Number.isSafeInteger(q.week)&&q.week>=0&&q.week<weeks(31).length)||!['all','none','below','ok'].includes(q.riskState))return null;
 const checked=month(snapshot,{period:scope.period,role:scope.role,shops:scope.shops},q.selection);if(!checked)return null;
 const chosen=snapshot.shops.filter(s=>q.selection===null||s.shop.code===q.selection),keys=q.metric==='turn'?rub:[q.metric],day=snapshot.day;
 const unit=q.metric==='sim'?'count':'rub',metrics=chosen.flatMap(s=>keys.map(k=>s.directions[k]));
 const monthly=scope.canPlan&&metrics.every(x=>x.monthly!==null)?sum(metrics.map(x=>x.monthly)):null;
 // Legacy anPace uses linear calendar days. Weighted KPI target is separate;
 // do not substitute the adaptive daily plan or fabricate a weighted forecast.
 const fraction=scope.canPlan?snapshot.calendar.goalsCumulative[day-1]:null;
 const linear=d=>monthly===null?null:monthly*(d/31);
 const daily=Array.from({length:31},(_,i)=>{
  const past=i<day,vals=past?metrics.map(x=>x.days[i].value).filter(finite):[];
  return {date:stamp(i+1),historical:past,observed:sum(vals),known:past?vals.length:null,expected:past?metrics.length:null,
   unknown:past?metrics.length-vals.length:null,calendarReference:linear(i+1),fact:null,complete:false};
 });
 const subtotal=sum(daily.map(x=>x.observed).filter(finite)),known=daily.slice(0,day).reduce((s,x)=>s+x.known,0),expected=metrics.length*day;
 const rows=weeks(31).map(([a,b],i)=>{
  const end=Math.min(b,day),started=a<=day,finished=b<=day,part=started?daily.slice(a-1,end):[],cum=started?daily.slice(0,end):[];
  const coverage=x=>x.reduce((s,d)=>s+d.known,0);
  return {index:i,start:a,end:b,observedThrough:started?end:null,started,finished,
   observed:sum(part.map(x=>x.observed).filter(finite)),observedCumulative:sum(cum.map(x=>x.observed).filter(finite)),
   known:started?coverage(part):null,expected:started?part.length*metrics.length:null,
   cumulativeKnown:started?coverage(cum):null,cumulativeExpected:started?cum.length*metrics.length:null,
   periodReference:monthly===null?null:monthly*((b-a+1)/31),endReference:linear(b),
   elapsedReference:started?linear(end):null,fact:null,pct:null,forecast:null,complete:false};
 });
 const selectedWeek=q.week??rows.findIndex(x=>x.start<=day&&day<=x.end);
 // The entire snapshot is audit-only. Even a numerically full grid is not proof
 // that ingestion was complete. Only diagnostic coverage/source issues are allowed.
 const risks=scope.canRisk?chosen.flatMap(s=>ids.map(id=>{
  const v=s.directions[id],comparison={matched:0,different:0,raw_only:0,pivot_only:0,both_absent:0};
  for(const d of v.days)comparison[d.comparison]++;
  const issues=['source_incomplete'];
  if(v.observedDays<day)issues.push('missing_observations');
  if(comparison.different)issues.push('source_disagreement');
  if(comparison.raw_only||comparison.pivot_only)issues.push('unpaired_source');
  if(scope.canPlan&&v.planState!=='matched')issues.push('plan_unconfirmed');
  if(scope.canPlan&&v.monthly===0)issues.push('zero_plan');
  if(scope.canPlan&&fraction===null)issues.push('weight_missing');
  if(scope.canPlan&&fraction===0)issues.push('weight_zero');
  return {shop:{...s.shop},metric:id,label:labels[id],unit:v.unit,observedSubtotal:v.observedSubtotal,known:v.observedDays,expected:day,unknown:day-v.observedDays,
   comparison,monthly:scope.canPlan?v.monthly:null,planState:scope.canPlan?v.planState:null,issues,state:'none',
   fact:null,pct:null,forecast:null,gap:null,pace:null,need:null,recommendation:'verify_source',complete:false};
 })):null;
 const selectedRisks=risks===null?null:risks.filter(r=>q.riskState==='all'||r.state===q.riskState);
 const weightedReference=monthly!==null&&fraction!==null?monthly*fraction:null;
 return {format:'management-analytics-audit-v1',period:snapshot.period,asOf:snapshot.asOf,role:scope.role,selection:q.selection,metric:q.metric,label:labels[q.metric],unit,
 auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,
 filters:scope.shops.map(s=>({...s})),notice:'Аудит данных · наблюдения не являются подтверждённым фактом',
 pace:{monthly,linearReference:linear(day),weightedFraction:fraction,weightedReference,observedSubtotal:subtotal,known,expected,unknown:expected-known,
  daily,weeks:rows,selectedWeek,fact:null,pct:null,forecast:null,weightedForecast:null,complete:false},
 risk:risks===null?null:{filter:q.riskState,rows:selectedRisks,counts:{below:0,ok:0,none:risks.length},selectedCount:selectedRisks.length,
  notice:'Оценка риска недоступна до подтверждения полноты источника'},
 // These sections require their own independently scoped source packets.
 staff:scope.canStaff?{state:'source_unverified',rows:[],total:null}:null,
 sim:scope.canSim?{state:'source_unverified',rows:[],total:null}:null};
}
function analytics(snapshot,scope,q){try{return project(snapshot,scope,q);}catch(_){return null;}}
module.exports={analytics,weeks};
