'use strict';
// Candidate for historical "Общий свод", Code.gs summaryRows_/summaryGrid_.
// Input is a trusted audit provider's independently scoped snapshot, not live authorization.
const dirs=["sim","phones","acc","serv","ins"],units={sim:"count",phones:"rub",acc:"rub",serv:"rub",ins:"rub"};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const text=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const code=x=>text(x)&&!["all","__proto__","constructor","prototype"].includes(x);
const num=x=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER;
const plan=x=>x===null||num(x)&&x>=0;
const dense=a=>Array.isArray(a)&&a.length<=2000&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
function scopeOK(s){
 return exact(s,["role","period","asOf","cutoff","shops","canPlan"])&&s.role==="TM"&&s.period==="2026-12"&&date(s.asOf)&&s.asOf.startsWith(s.period+"-")&&Number.isSafeInteger(s.cutoff)&&s.cutoff>=0&&s.cutoff<=+s.asOf.slice(-2)&&s.canPlan===true&&dense(s.shops)&&s.shops.length>0&&s.shops.every(x=>exact(x,["code","label"])&&code(x.code)&&text(x.label))&&new Set(s.shops.map(x=>x.code)).size===s.shops.length&&new Set(s.shops.map(x=>x.label)).size===s.shops.length;
}
function build(scope,packet,selection="all"){
 try{
  if(!scopeOK(scope)||!exact(packet,["period","cutoff","horizon","cumulative","rows","sourceComplete"])||packet.period!==scope.period||packet.cutoff!==scope.cutoff||packet.sourceComplete!==false||!(packet.horizon===null||Number.isSafeInteger(packet.horizon)&&packet.horizon>0&&packet.horizon<=31)||!(packet.cumulative===null||num(packet.cumulative)&&packet.cumulative>=0&&packet.cumulative<=1)||!dense(packet.rows)||packet.rows.length!==scope.shops.length)return null;
  const rows=new Map();
  for(const r of packet.rows){
   if(!exact(r,["code","directions"])||!scope.shops.some(s=>s.code===r.code)||rows.has(r.code)||!exact(r.directions,dirs))return null;
   for(const k of dirs){const v=r.directions[k];if(!exact(v,["monthly","baseDay","daily"])||!plan(v.monthly)||!plan(v.baseDay)||!dense(v.daily)||v.daily.length!==scope.cutoff||!v.daily.every(x=>x===null||num(x)))return null}
   rows.set(r.code,r.directions);
  }
  if(selection!=="all"&&!rows.has(selection))return null;
  const sum=a=>{const x=a.reduce((s,v)=>s+v,0);if(!num(x))throw Error("overflow");return x};
  const aggregate=(ss,k)=>{
   const vs=ss.map(s=>rows.get(s.code)[k]),cells=vs.flatMap(v=>v.daily),observed=cells.filter(x=>x!==null),expected=ss.length*scope.cutoff;
   const subtotal=observed.length?sum(observed):null,allObserved=expected>0&&observed.length===expected;
   const monthly=vs.every(v=>v.monthly!==null)?sum(vs.map(v=>v.monthly)):null,baseDay=vs.every(v=>v.baseDay!==null)?sum(vs.map(v=>v.baseDay)):null;
   const should=monthly===null||packet.cumulative===null?null:k==="sim"?Math.ceil(monthly*packet.cumulative-1e-9):Math.round(monthly*packet.cumulative);
   // No gap or forecast is derived from a partial observed subtotal. Complete cells
   // permit a conditional diagnostic, never a certified fact or payroll number.
   const gap=allObserved&&should!==null?should-subtotal:null;
   const adjusted=baseDay!==null&&gap!==null&&packet.horizon!==null?baseDay+Math.max(0,gap)/packet.horizon:null;
   const denominator=monthly===null||packet.cumulative===null?null:monthly*packet.cumulative;
   const forecast=allObserved&&denominator>0?subtotal/denominator:null;
   if([should,gap,adjusted,forecast].some(x=>x!==null&&!num(x)))throw Error("overflow");
   return {unit:units[k],monthly,baseDay,observedSubtotal:subtotal,observed:observed.length,expected,should,gap,adjusted,forecast,confirmedFact:null,confirmedForecast:null,complete:false};
  };
  const make=ss=>Object.fromEntries(dirs.map(k=>[k,aggregate(ss,k)]));
  const selected=selection==="all"?scope.shops:scope.shops.filter(s=>s.code===selection);
  return {format:"management-summary-audit-v1",period:scope.period,cutoff:scope.cutoff,selection,horizon:packet.horizon,cumulative:packet.cumulative,rows:selected.map(s=>({code:s.code,label:s.label,directions:make([s])})),scopeTotal:make(scope.shops),auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false};
 }catch{return null}
}
module.exports={build,scopeOK};
