'use strict';
// Separate audit-only journal. Trusted provider must establish partition ownership,
// including orphan rows, and normalize source identities before invoking this function.
const reasons=["shop_missing","shop_unbound","employee_missing","employee_unbound","employee_conflict","check_missing","date_invalid","line_incomplete"];
const exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const str=x=>typeof x==="string"&&x.length>0&&x.length<=180&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const count=x=>Number.isSafeInteger(x)&&x>=0;
const dense=(a,n)=>Array.isArray(a)&&a.length<=n&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean);
const stamp=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().replace(".000","")===x;
function scopeOK(scope){try{return exact(scope,["role","period","asOf","canQuality","partition","shops","people"])&&scope.role==="TM"&&scope.period==="2026-12"&&date(scope.asOf)&&scope.asOf.startsWith(scope.period+"-")&&scope.canQuality===true&&str(scope.partition)&&dense(scope.shops,2000)&&scope.shops.length>0&&scope.shops.every(str)&&new Set(scope.shops).size===scope.shops.length&&dense(scope.people,20000)&&scope.people.every(str)&&new Set(scope.people).size===scope.people.length}catch{return false}}
function build(scope,packet,filter="all",page=1){
 try{
  if(!scopeOK(scope))return null;
  if(!exact(packet,["period","partition","at","bindings","truncated","sourceComplete","rows","importStatus","history"])||packet.period!==scope.period||packet.partition!==scope.partition||!stamp(packet.at)||packet.at.slice(0,10)>scope.asOf||typeof packet.bindings!=="boolean"||typeof packet.truncated!=="boolean"||packet.sourceComplete!==false||!dense(packet.rows,60000)||!dense(packet.history,8)||!(filter==="all"||reasons.includes(filter))||filter==="shop_unbound"&&!packet.bindings||!count(page)||page<1)return null;
  const importOK=x=>exact(x,["status","at","total","seen","oldRows"])&&["complete","partial","rejected","legacy","unknown"].includes(x.status)&&stamp(x.at)&&x.at<=packet.at&&count(x.total)&&(x.seen===null||count(x.seen)&&x.seen<=x.total)&&(x.oldRows===null||count(x.oldRows))&&(x.status!=="complete"||x.seen===x.total);
  if(packet.importStatus!==null&&!importOK(packet.importStatus)||!packet.history.every(importOK))return null;
  const groups=new Map(),unkeyed=[],seen=new Set(),dates=[],shops=new Set(scope.shops),people=new Set(scope.people);
  for(const r of packet.rows){
   if(!exact(r,["row","partition","check","shop","shopCode","date","employee","employeeId","item","qty","amount"])||!count(r.row)||r.row<2||seen.has(r.row)||r.partition!==scope.partition||![r.check,r.shop,r.shopCode,r.employee,r.employeeId,r.item].every(x=>x===null||str(x))||!(r.date===null||date(r.date)&&r.date.startsWith(scope.period+"-")&&r.date<=scope.asOf)||![r.qty,r.amount].every(x=>x===null||typeof x==="number"&&Number.isFinite(x))||r.shopCode!==null&&!shops.has(r.shopCode)||r.employeeId!==null&&!people.has(r.employeeId)||r.shopCode!==null&&r.shop===null||r.employeeId!==null&&r.employee===null)return null;
   seen.add(r.row);if(r.date)dates.push(r.date);
   const key=r.check&&r.shop&&r.date?JSON.stringify([r.check,r.shopCode,r.shop,r.date]):null;
   let g=key?groups.get(key):null;if(!g){g={check:r.check,salon:r.shop,date:r.date,row:r.row,lineCount:0,employeeLabels:new Set(),ids:new Set(),reason:new Set(),receipt:!!key};if(key)groups.set(key,g);else unkeyed.push(g)}
   g.row=Math.min(g.row,r.row);g.lineCount++;
   if(!r.shop)g.reason.add("shop_missing");else if(packet.bindings&&!r.shopCode)g.reason.add("shop_unbound");
   if(!r.employee)g.reason.add("employee_missing");else{g.employeeLabels.add(r.employee);if(!r.employeeId)g.reason.add("employee_unbound");else g.ids.add(r.employeeId)}
   if(!r.check)g.reason.add("check_missing");if(!r.date)g.reason.add("date_invalid");
   if(!r.item||r.qty===null||r.amount===null)g.reason.add("line_incomplete");
  }
  const counts=Object.fromEntries(reasons.map(k=>[k,{receipts:0,lines:0}])),details=[];
  for(const g of [...groups.values(),...unkeyed]){
   if(g.ids.size>1)g.reason.add("employee_conflict");
   if(!g.reason.size)continue;
   const reason=reasons.filter(k=>g.reason.has(k));for(const k of reason)counts[k][g.receipt?"receipts":"lines"]++;
   details.push({check:g.check,salon:g.salon,date:g.date,row:g.row,lineCount:g.lineCount,employeeLabels:[...g.employeeLabels].sort(),reason,receipt:g.receipt});
  }
  details.sort((a,b)=>(b.date||"").localeCompare(a.date||"")||b.row-a.row);
  dates.sort();const matched=filter==="all"?details:details.filter(x=>x.reason.includes(filter)),pages=Math.max(1,Math.ceil(matched.length/50)),p=Math.min(page,pages);
  return {format:"discrepancy-audit-v1",period:scope.period,at:packet.at,bindings:packet.bindings,truncated:packet.truncated,rawCount:packet.rows.length,receiptCount:groups.size,first:dates[0]??null,last:dates.at(-1)??null,knownIssues:details.filter(x=>x.receipt).length,unknownIssues:details.filter(x=>!x.receipt).length,counts,filter,page:p,pages,matched:matched.length,rows:matched.slice((p-1)*50,p*50),importStatus:packet.importStatus===null?null:{...packet.importStatus},history:packet.history.map(x=>({...x})),auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false};
 }catch{return null}
}
module.exports={build,reasons,scopeOK};
