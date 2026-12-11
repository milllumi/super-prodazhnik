'use strict';
// Isolated client contract: not a live authorization or rendering path. Expected scope is trusted independent input.
function buildClient(){
const base=["sim1c","traffic","simOp","inactive","active"],statuses=["dated","stale","undated","missing","ambiguous"];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const dense=a=>Array.isArray(a)&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const text=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const code=x=>text(x)&&!["all","__proto__","constructor","prototype"].includes(x);
const number=x=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER;
const val=(x,k)=>x===null||number(x)&&(k==="sim1c"||x>=0)&&(k!=="planConv"||x<=100);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const eq=(a,b)=>a===b||number(a)&&number(b)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
const same=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>same(x,b[i]))||plain(a)&&plain(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>own(b,k)&&same(a[k],b[k]));
const copy=x=>JSON.parse(JSON.stringify(x));
const sum=a=>{const b=a.filter(x=>x!==null);if(!b.length)return null;const t=b.reduce((s,x)=>s+x,0);if(!number(t))throw Error("overflow");return t};
const ratio=(a,b,scale=100)=>{if(a===null||b===null||b<=0)return null;const v=a/b*scale;if(!number(v))throw Error("overflow");return v};
const fields=e=>[...base,...(e.canPlan?["plan"]:[])],refs=e=>["traffic",...(e.canPlan?["plan","planConv"]:[])];
function monthDays(period){
 if(typeof period!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))return 0;
 const year=Number(period.slice(0,4)),month=Number(period.slice(5));
 return [31,year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
}
function scope(e){
 if(!exact(e,["role","period","cutoff","canPlan","own","near","actions"])||!["TM","RTT","UTT"].includes(e.role)||!monthDays(e.period)||!count(e.cutoff)||e.cutoff>monthDays(e.period)||typeof e.canPlan!=="boolean"||
 !dense(e.own)||!e.own.length||e.own.length>2000||!dense(e.near)||e.near.length>2000||e.role==="TM"&&e.near.length||!exact(e.actions,["chart","card","text","xlsx"])||!Object.values(e.actions).every(x=>typeof x==="boolean"))return false;
 if(e.own.some(x=>!exact(x,["code","label"])||!code(x.code)||!text(x.label))||e.near.some(x=>!exact(x,["code","label","parent"])||!code(x.code)||!text(x.label)||!e.own.some(y=>y.code===x.parent)))return false;
 const all=[...e.own,...e.near];return new Set(all.map(x=>x.code)).size===all.length;
}
function metric(m,k,n,e){
 if(k==="planConv")return exact(m,["sourceStatus","observedWeightedReference","eligible","unknown","confirmed"])&&statuses.includes(m.sourceStatus)&&val(m.observedWeightedReference,k)&&count(m.eligible)&&count(m.unknown)&&m.eligible+m.unknown===n&&(m.eligible===0)===(m.observedWeightedReference===null)&&m.confirmed===null&&(m.sourceStatus==="dated"||m.eligible===0);
 return exact(m,["sourceStatus","days"])&&statuses.includes(m.sourceStatus)&&dense(m.days)&&m.days.length===e.cutoff&&m.days.every(d=>exact(d,["observedSubtotal","observed","unknown","confirmed"])&&val(d.observedSubtotal,k)&&count(d.observed)&&count(d.unknown)&&d.observed+d.unknown===n&&(d.observed===0)===(d.observedSubtotal===null)&&d.confirmed===null&&(m.sourceStatus==="dated"||d.observed===0));
}
function reference(r,k,m,isTotal,e){
 if(!exact(r,["basis","value","confirmed"])||r.confirmed!==null)return false;
 const scalar=k==="planConv",a=scalar?[r.value]:r.value;
 if(!dense(a)||a.length!==(scalar?1:e.cutoff)||!a.every(x=>val(x,k)))return false;
 if(r.basis==="withheld-unverified-aggregate")return isTotal&&e.role==="TM"&&a.every(x=>x===null);
 if(r.basis==="verified-manager-row")return isTotal&&e.role==="TM"&&m.sourceStatus==="dated"&&(!scalar||r.value!==null);
 if(r.basis==="individual-conversion-row")return !isTotal&&scalar&&(m.sourceStatus==="dated"||r.value===null);
 if(!isTotal&&scalar)return false;
 const basis=scalar?"weighted-observed-traffic":"sum-observed-shops";
 return r.basis===basis&&same(r.value,scalar?m.observedWeightedReference:m.days.map(x=>x.observedSubtotal));
}
function readUnsafe(bundle,e){
 if(!scope(e)||!exact(bundle,["format","projections"])||bundle.format!=="reconciliation-audit-bundle-v1"||!dense(bundle.projections))return null;
 const keys=["all",...e.own.map(x=>x.code),...e.near.map(x=>x.code)],f=[...fields(e),...(e.canPlan?["planConv"]:[])],rf=refs(e),map=new Map();
 if(bundle.projections.length!==keys.length)return null;
 for(const p of bundle.projections){
  if(!exact(p,["period","cutoff","auditOnly","sourceComplete","servingReady","productionReady","payrollConfirmed","ownCodes","nearOptions","selection","selectionKind","ownTotals","selectedTotals","ownLegacyReferences","selectedLegacyReferences"])||p.period!==e.period||p.cutoff!==e.cutoff||p.auditOnly!==true||p.sourceComplete!==false||p.servingReady!==false||p.productionReady!==false||p.payrollConfirmed!==false||
   !dense(p.ownCodes)||!same(p.ownCodes,e.own.map(x=>x.code))||!dense(p.nearOptions)||!same(p.nearOptions,e.near.map(x=>({code:x.code,parent:x.parent})))||!keys.includes(p.selection)||map.has(p.selection))return null;
  const all=p.selection==="all",n=all?e.own.length:1;
  if(p.selectionKind!==(all?"own-total":e.own.some(x=>x.code===p.selection)?"own-shop":"near-shop"))return null;
  for(const [ms,rs,size,total] of [[p.ownTotals,p.ownLegacyReferences,e.own.length,true],[p.selectedTotals,p.selectedLegacyReferences,n,all]]){
   if(!exact(ms,f)||!exact(rs,rf)||!f.every(k=>metric(ms[k],k,size,e))||!rf.every(k=>reference(rs[k],k,ms[k],total,e)))return null;
  }
  map.set(p.selection,p);
 }
 const total=map.get("all"),rows=e.own.map(x=>map.get(x.code));
 if(!same(total.ownTotals,total.selectedTotals)||!same(total.ownLegacyReferences,total.selectedLegacyReferences))return null;
 for(const p of map.values()){
  if(!same(p.ownTotals,total.ownTotals)||!same(p.ownLegacyReferences,total.ownLegacyReferences))return null;
  for(const k of f)if(p.selectedTotals[k].sourceStatus!==total.ownTotals[k].sourceStatus)return null;
 }
 for(const k of fields(e))for(let i=0;i<e.cutoff;i++){
  const a=rows.map(p=>p.selectedTotals[k].days[i]),t=total.ownTotals[k].days[i];
  if(t.observed!==a.reduce((s,x)=>s+x.observed,0)||!eq(t.observedSubtotal,sum(a.map(x=>x.observedSubtotal))))return null;
 }
 if(e.canPlan){
  let weight=0,weighted=0,eligible=0;
  for(const p of map.values())if(p.selection!=="all"){
   const c=p.selectedLegacyReferences.planConv.value,t=sum(p.selectedTotals.traffic.days.map(d=>d.observedSubtotal)),m=p.selectedTotals.planConv;
   const ok=c!==null&&t!==null&&t>0;
   if(m.eligible!==Number(ok)||!eq(m.observedWeightedReference,ok?c:null))return null;
   if(ok&&e.own.some(x=>x.code===p.selection)){weight+=t;weighted+=t*c;eligible++;}
  }
  if(!number(weight)||!Number.isFinite(weighted)||total.ownTotals.planConv.eligible!==eligible||!eq(total.ownTotals.planConv.observedWeightedReference,weight>0?weighted/weight:null))return null;
 }
 return map;
}
function read(bundle,e){try{return readUnsafe(bundle,e)}catch{return null}}
const labels={sim1c:"SIM 1С",traffic:"Трафик",plan:"План SIM",planConv:"План конверсии, %",simOp:"Регистрации оператора",inactive:"Не актив",active:"Актив",conversion:"Конверсия, %",trafficPlan:"План трафика",trafficPct:"Трафик к плану, %",trafficDev:"Трафик к плану, чел.",convPct:"Конверсия к плану, %",operatorTotal:"Всего у оператора",operatorPct:"У оператора от 1С, %"};
function viewUnsafe(bundle,e,selection="all"){
 const map=read(bundle,e);if(!map||!map.has(selection))return null;
 const p=map.get(selection),m=p.selectedTotals,r=p.selectedLegacyReferences,n=selection==="all"?e.own.length:1,days=Array.from({length:e.cutoff},(_,i)=>String(i+1).padStart(2,"0")+"."+e.period.slice(5)+"."+e.period.slice(0,4));
 const series={};
 for(const k of fields(e))series[k]=m[k].days.map((d,i)=>({value:r[k]?r[k].value[i]:d.observedSubtotal,observedSubtotal:d.observedSubtotal,observed:d.observed,unknown:d.unknown,sourceStatus:m[k].sourceStatus,basis:r[k]?.basis||"sum-observed-shops",confirmed:null}));
 const daily=(k,i)=>series[k][i].value;
 const complete=(k,i)=>series[k][i].unknown===0&&daily(k,i)!==null&&series[k][i].basis!=="withheld-unverified-aggregate";
 // No ratios on unpaired/partial source cells. Historical formula is preserved when coverage permits.
 const conversion=days.map((_,i)=>complete("sim1c",i)&&complete("traffic",i)?ratio(daily("sim1c",i),daily("traffic",i)):null);
 const operatorTotal=days.map((_,i)=>{const a=daily("active",i),b=daily("inactive",i);return a!==null||b!==null?sum([a,b]):daily("simOp",i)});
 const operatorCoverage=days.map((_,i)=>daily("active",i)!==null||daily("inactive",i)!==null?complete("active",i)&&complete("inactive",i):complete("simOp",i));
 const totals=Object.fromEntries(fields(e).map(k=>[k,sum(series[k].map(d=>d.value))]));
 const full=k=>e.cutoff>0&&series[k].every((_,i)=>complete(k,i));
 const month={...totals,conversion:full("sim1c")&&full("traffic")?ratio(totals.sim1c,totals.traffic):null,operatorTotal:sum(operatorTotal),operatorPct:e.cutoff>0&&operatorCoverage.every(Boolean)&&full("sim1c")?ratio(sum(operatorTotal),totals.sim1c):null};
 const derived={conversion,operatorTotal,operatorCoverage};
 if(e.canPlan){
  const pc=r.planConv.value,planTraffic=days.map((_,i)=>complete("plan",i)&&pc!==null&&pc>0?ratio(daily("plan",i),pc):null);
  const pairs=days.map((_,i)=>complete("traffic",i)&&planTraffic[i]!==null?i:-1).filter(i=>i>=0);
  const pt=sum(pairs.map(i=>planTraffic[i])),fact=sum(pairs.map(i=>daily("traffic",i)));
  Object.assign(month,{planConv:pc,trafficPlan:pt,trafficPct:ratio(fact,pt),trafficDev:pt!==null&&pt>0&&fact!==null?fact-pt:null,convPct:ratio(month.conversion,pc),trafficPairedDays:pairs.length});
  Object.assign(derived,{planConv:days.map(()=>pc),trafficPlan:planTraffic,trafficPct:days.map((_,i)=>complete("traffic",i)?ratio(daily("traffic",i),planTraffic[i]):null)});
 }
 const hits=[];let unknown=0,assessed=0;
 for(const x of e.own){
  const z=map.get(x.code).selectedTotals,tr=z.traffic.days.map(d=>d.observedSubtotal),sm=z.sim1c.days.map(d=>d.observedSubtotal),positive=tr.filter(v=>v!==null&&v>0),threshold=Math.max(5,positive.length?sum(positive)/positive.length*0.5:0);
  for(let i=Math.max(0,e.cutoff-7);i<e.cutoff;i++){
   if(tr[i]===null||sm[i]===null||tr.some(v=>v===null)){unknown++;continue;}
   assessed++;if(tr[i]>=threshold&&sm[i]===0)hits.push({code:x.code,label:x.label,date:days[i],traffic:tr[i]});
  }
 }
 const filters=[{code:"all",label:"Всего по закреплённым салонам",group:"own"},...e.own.map(x=>({...x,group:"own"})),...e.near.map(x=>({...x,group:"near"}))];
 return {format:"reconciliation-view-audit-v1",period:e.period,role:e.role,selection,selectionLabel:filters.find(x=>x.code===selection).label,selectionKind:p.selectionKind,filters,days,series,derived,month,ownTotals:copy(p.ownTotals),ownLegacyReferences:copy(p.ownLegacyReferences),selectedLegacyReferences:copy(r),actions:copy(e.actions),alert:{state:hits.length?"observed-hits":unknown||!assessed?"unknown":"no-observed-hits",hits,unknown,assessed},auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,notice:"Аудит · наблюдаемые данные, полнота не подтверждена · не для начисления зарплаты"};
}
function view(b,e,s="all"){try{return viewUnsafe(b,e,s)}catch{return null}}
function exportModel(b,e,s,panel,kind){
 try{
 const v=view(b,e,s);if(!v||!["main","operator","alert"].includes(panel)||!own(v.actions,kind)||!v.actions[kind]||panel==="alert"&&kind==="chart")return null;
 const keys=panel==="main"?["sim1c","traffic","conversion",...(e.canPlan?["plan","planConv","trafficPlan","trafficPct"]:[])]:["active","inactive","simOp","operatorTotal","sim1c"];
 const context=[v.notice,"Период: "+v.period,"Роль: "+v.role,"Выбор: "+(panel==="alert"?"Все закреплённые салоны":v.selectionLabel),"Область: "+(panel==="alert"?"own-total":v.selectionKind)];
 const chart=panel==="alert"?null:{title:panel==="main"?"SIM 1С, трафик и конверсия":"SIM у оператора",headers:["Дата",...keys.map(k=>labels[k])],rows:v.days.map((d,i)=>[d,...keys.map(k=>v.series[k]?v.series[k][i].value:v.derived[k][i])])};
 const table=panel==="alert"?{title:"Трафик есть — продаж нет",headers:["Салон","Дата","Трафик"],rows:v.alert.hits.map(h=>[h.label,h.date,h.traffic])}:{title:"Наблюдения, источники и покрытие",headers:["Дата","Показатель","Значение","Наблюдаемая сумма","Наблюдений","Нет данных","Статус источника","Основание","Подтверждённое значение"],rows:v.days.flatMap((d,i)=>keys.map(k=>{const x=v.series[k]?.[i];return [d,labels[k],x?x.value:v.derived[k][i],x?x.observedSubtotal:null,x?x.observed:null,x?x.unknown:null,x?x.sourceStatus:null,x?x.basis:k==="operatorTotal"?(v.derived.operatorCoverage[i]?"legacy-active-inactive-or-registration":"partial-or-unknown-operator"):"derived-observed",null]}))};
 const summary=panel==="alert"?{title:"Покрытие предупреждения",headers:["Статус","Проверено","Неизвестно"],rows:[[v.alert.state,v.alert.assessed,v.alert.unknown]]}:{title:"Итоги выбранного объекта",headers:["Показатель","Наблюдаемое значение"],rows:Object.entries(v.month).filter(([k])=>panel==="main"?["sim1c","traffic","conversion","plan","planConv","trafficPlan","trafficPct","trafficDev","convPct","trafficPairedDays"].includes(k):["active","inactive","simOp","operatorTotal","sim1c","operatorPct"].includes(k)).map(([k,x])=>[labels[k]||"Дней сравнения трафика",x])};
 return {title:"SUPER PROдажник · Сопоставления · аудит",context,chart,table,summary,selected:null,m:null};
 }catch{return null}
}
function exportText(b,e,s,panel){
 const x=exportModel(b,e,s,panel,"text");if(!x)return null;
 const safe=v=>v===null?"—":typeof v==="number"?String(v):(/^[=+\-@\t\r]/.test(String(v).trimStart())?"'":"")+String(v).replace(/[\t\r\n]/g," ");
 return [...x.context.map(safe),...[x.chart,x.table,x.summary].filter(Boolean).flatMap(t=>[safe(t.title),t.headers.map(safe).join("\t"),...t.rows.map(r=>r.map(safe).join("\t"))])].join("\n");
}
return {read,view,exportModel,exportText};
}
module.exports=buildClient();
