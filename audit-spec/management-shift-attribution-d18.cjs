'use strict';
// Audit only. Trusted adapters supply independently resolved employee IDs and unique source-line IDs.
// Amounts are exact integer minor units (SIM quantity: integer units); never convert or round here.
// No employee-level results, ranking, payroll, shares or actual attendance claims.
const exact=(o,k)=>o!==null&&typeof o==="object"&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===k.length&&k.every(x=>{const d=Object.getOwnPropertyDescriptor(o,x);return d&&d.enumerable&&Object.hasOwn(d,"value")});
const dense=a=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(a,String(i));return d&&d.enumerable&&Object.hasOwn(d,"value")}).every(Boolean);
const id=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x)&&!["all","__proto__","constructor","prototype"].includes(x);
const date=x=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const d=new Date(x+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===x};
const count=x=>Number.isSafeInteger(x)&&x>=0;
const unique=a=>new Set(a).size===a.length;
const dirs=["phones","acc","serv","sim","ins"],states=["same","moved","missing_identity","unverified_roster","missing_primary","ambiguous_primary","outside_selection"];
const key=(...x)=>JSON.stringify(x);
function diagnose(scope,packet,request){
 try{
  if(!exact(scope,["period","role","own","staff","canDiagnose"])||!["TM","RTT","UTT"].includes(scope.role)||scope.canDiagnose!==true||typeof scope.period!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(scope.period)||!dense(scope.own)||!scope.own.length||scope.own.length>2000||!scope.own.every(id)||!unique(scope.own)||!dense(scope.staff)||scope.staff.length>10000)return null;
  const owned=new Set(scope.own),staff=new Map();
  for(const s of scope.staff){if(!exact(s,["id","shops"])||!id(s.id)||staff.has(s.id)||!dense(s.shops)||!s.shops.length||!unique(s.shops)||!s.shops.every(c=>owned.has(c)))return null;staff.set(s.id,new Set(s.shops))}
  if(!exact(request,["selection"])||!(request.selection==="all"||owned.has(request.selection)))return null;
  if(!exact(packet,["period","asOf","receiptCutoff","scheduleBeforeDay","sourceComplete","shifts","primaryHours","observations"])||packet.period!==scope.period||!date(packet.asOf)||!packet.asOf.startsWith(scope.period+"-")||!count(packet.receiptCutoff)||packet.receiptCutoff>Number(packet.asOf.slice(-2))||!count(packet.scheduleBeforeDay)||packet.scheduleBeforeDay<1||packet.scheduleBeforeDay>Number(packet.asOf.slice(-2))||packet.sourceComplete!==false)return null;
  const monthEnd=new Date(Date.parse(scope.period+"-01T00:00:00Z")+32*86400000);monthEnd.setUTCDate(0);const dim=monthEnd.getUTCDate();
  if(!dense(packet.shifts)||packet.shifts.length>310000||!dense(packet.primaryHours)||packet.primaryHours.length>20000||!dense(packet.observations)||packet.observations.length>200000)return null;
  const selected=new Set(request.selection==="all"?scope.own:[request.selection]);
  const seenShift=new Set(),seenHour=new Set(),seenObs=new Set(),lineIdentity=new Map(),shiftBy=new Map(),hours=new Map(),local=new Map(),allocated=new Map(),unresolved=new Map(),stateCounts=new Map(),stateValues=new Map(),directionCounts=new Map();
  // Exact integer accumulators, including signed returns; fail closed if final output cannot be represented.
  const add=(m,k,v)=>m.set(k,(m.get(k)??0n)+BigInt(v));
  const val=(m,k)=>{if(!m.has(k))return null;const n=m.get(k);if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<BigInt(-Number.MAX_SAFE_INTEGER))throw Error("overflow");return Number(n)};
  for(const r of packet.shifts){
   if(!exact(r,["employee","shop","day"])||!staff.get(r.employee)?.has(r.shop)||!count(r.day)||r.day<1||r.day>dim)return null;
   const k=key(r.employee,r.shop,r.day);if(seenShift.has(k))return null;seenShift.add(k);
   if(!selected.has(r.shop))continue;
   const p=shiftBy.get(r.employee)??{entries:0,pastEntries:0,days:new Set(),pastDays:new Set()};
   p.entries++;p.days.add(r.day);if(r.day<packet.scheduleBeforeDay){p.pastEntries++;p.pastDays.add(r.day)}shiftBy.set(r.employee,p);
  }
  for(const r of packet.primaryHours){
   if(!exact(r,["employee","shop","minutes"])||!staff.has(r.employee)||!owned.has(r.shop)||!count(r.minutes))return null;
   const k=key(r.employee,r.shop);if(seenHour.has(k))return null;seenHour.add(k);
   if(r.minutes===0)continue;const h=hours.get(r.employee)??[];h.push(r);hours.set(r.employee,h);
  }
  const shift={employeesWithSchedule:shiftBy.size,plannedEntries:0,plannedDates:0,pastEntries:0,pastDates:0,duplicatePastDateEmployees:0,comparableFactors:0,differentFactors:0,confirmedWorkedShifts:null};
  for(const p of shiftBy.values()){shift.plannedEntries+=p.entries;shift.plannedDates+=p.days.size;shift.pastEntries+=p.pastEntries;shift.pastDates+=p.pastDays.size;if(p.pastEntries!==p.pastDays.size)shift.duplicatePastDateEmployees++;if(p.pastEntries&&p.pastDays.size){shift.comparableFactors++;if(p.entries*p.pastDays.size!==p.days.size*p.pastEntries)shift.differentFactors++}}
  for(const r of packet.observations){
   if(!exact(r,["lineId","employee","shop","day","metric","value"])||!id(r.lineId)||!(r.employee===null||staff.has(r.employee))||!owned.has(r.shop)||!count(r.day)||r.day<1||r.day>packet.receiptCutoff||!dirs.includes(r.metric)||!Number.isSafeInteger(r.value))return null;
   const k=key(r.lineId,r.metric);if(seenObs.has(k))return null;seenObs.add(k);
   const identity=key(r.employee,r.shop,r.day);if(lineIdentity.has(r.lineId)&&lineIdentity.get(r.lineId)!==identity)return null;lineIdentity.set(r.lineId,identity);
   if(!selected.has(r.shop))continue;
   let state,dest=null;
   if(r.employee===null)state="missing_identity";
   else if(!staff.get(r.employee).has(r.shop))state="unverified_roster";
   else{const h=hours.get(r.employee);if(!h)state="missing_primary";
    else{const max=Math.max(...h.map(x=>x.minutes)),w=h.filter(x=>x.minutes===max);
     if(w.length!==1)state="ambiguous_primary";
     else if(!staff.get(r.employee).has(w[0].shop))state="unverified_roster";
     else if(!selected.has(w[0].shop))state="outside_selection";
     else{dest=w[0].shop;state=dest===r.shop?"same":"moved"}
    }
   }
   add(local,key(r.shop,r.metric),r.value);add(stateValues,key(r.shop,r.metric,state),r.value);add(stateCounts,key(r.shop,r.metric,state),1);add(directionCounts,r.metric,1);
   if(dest===null)add(unresolved,key(r.shop,r.metric),r.value);else add(allocated,key(dest,r.metric),r.value);
  }
  const cells=[...selected].map(shop=>({shop,metrics:dirs.map(metric=>({metric,receiptLocal:val(local,key(shop,metric)),primaryWithinSelection:val(allocated,key(shop,metric)),unresolved:val(unresolved,key(shop,metric)),states:states.map(state=>({state,count:val(stateCounts,key(shop,metric,state))??0,value:val(stateValues,key(shop,metric,state))}))}))}));
  const total=(m,d)=>{let n=0n,known=false;for(const c of selected){const k=key(c,d);if(m.has(k)){known=true;n+=m.get(k)}}if(!known)return null;if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<BigInt(-Number.MAX_SAFE_INTEGER))throw Error("overflow");return Number(n)};
  const totals=dirs.map(metric=>{const a=total(local,metric),b=total(allocated,metric),c=total(unresolved,metric);if(BigInt(a??0)!==BigInt(b??0)+BigInt(c??0))throw Error("conservation");return {metric,receiptLocal:a,primaryWithinSelection:b,unresolved:c,observations:val(directionCounts,metric)??0}});
  return {format:"shift-attribution-diagnostic-d18",period:scope.period,asOf:packet.asOf,receiptCutoff:packet.receiptCutoff,scheduleBeforeDay:packet.scheduleBeforeDay,selection:request.selection,auditOnly:true,sourceComplete:false,productionReady:false,payrollConfirmed:false,shift,cells,totals};
 }catch{return null}
}
module.exports={diagnose};
