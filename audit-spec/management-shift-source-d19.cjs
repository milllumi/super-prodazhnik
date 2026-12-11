'use strict';
// Candidate adapter, not connected to production. Provenance flags must come from an independent trusted reader.
// No line ID from receipt number, row position, name or content hash. No personnel ID inferred from a name.
const {diagnose}=require('./management-shift-attribution-d18.cjs');
const exact=(o,k)=>o!==null&&typeof o==="object"&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===k.length&&k.every(x=>{const d=Object.getOwnPropertyDescriptor(o,x);return d&&d.enumerable&&Object.hasOwn(d,"value")});
const dense=a=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(a,String(i));return d&&d.enumerable&&Object.hasOwn(d,"value")}).every(Boolean);
const text=x=>typeof x==="string"&&x.length>0&&x.length<=400&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const id=x=>text(x)&&x.length<=200&&!["all","__proto__","constructor","prototype"].includes(x);
const norm=x=>x.toLowerCase().replace(/ё/g,"е");
const limit=BigInt(Number.MAX_SAFE_INTEGER);
// Exact decimal lexemes, not parseFloat or binary multiplication. No excess nonzero precision.
// Grouped digits must follow a valid thousands grouping. Numeric input is diagnostic only,
// rejected above a conservative scale-dependent bound where the original decimal cannot be assured.
function units(raw,scale){
 try{
  if(![0,2].includes(scale)||!["string","number"].includes(typeof raw))return null;
  if(typeof raw==="number"&&(!Number.isFinite(raw)||Math.abs(raw)>2**45/10**scale))return null;
  const x=String(raw).trim();if(x.length>80)return null;
  const m=/^([+-]?)(\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,](\d+))?$/.exec(x);if(!m)return null;
  const f=m[3]??"";if(/[1-9]/.test(f.slice(scale)))return null;
  const n=BigInt(m[2].replace(/[ \u00a0\u202f]/g,""))*10n**BigInt(scale)+BigInt(f.slice(0,scale).padEnd(scale,"0")||"0");
  if(n>limit)return null;return Number(m[1]==="-"?-n:n);
 }catch{return null}
}
function read(scope,packet,request){
 try{
  if(!exact(packet,["period","asOf","receiptCutoff","scheduleBeforeDay","sourceComplete","provenance","shifts","primaryHours","receipts","exclusions"])||!exact(packet.provenance,["period","revision","lineIdentity","employeeIdentity","amountEncoding","scopeVerified"])||packet.period!==packet.provenance.period||!id(packet.provenance.revision)||packet.provenance.lineIdentity!=="verified_upstream_line_id"||packet.provenance.employeeIdentity!=="verified_upstream_employee_id"||packet.provenance.amountEncoding!=="exact_decimal_lexeme"||packet.provenance.scopeVerified!==true||packet.sourceComplete!==false||!dense(packet.receipts)||packet.receipts.length>200000||!dense(packet.exclusions)||packet.exclusions.length>10000)return null;
  const excluded=new Map();
  for(const x of packet.exclusions){if(!exact(x,["product","flag"])||!text(x.product)||![0,1,null].includes(x.flag))return null;const k=norm(x.product);if(excluded.has(k)&&excluded.get(k)!==x.flag)return null;excluded.set(k,x.flag)}
  const seen=new Set(),observations=[];
  // Validate source population even for lines with no relevant metric.
  if(!exact(scope,["period","role","own","staff","canDiagnose"])||scope.canDiagnose!==true||!dense(scope.own)||!dense(scope.staff)||!scope.staff.every(x=>exact(x,["id","shops"])&&id(x.id)))return null;
  const staff=new Set(scope.staff.map(x=>x.id)),own=new Set(scope.own);
  for(const r of packet.receipts){
   if(!exact(r,["lineId","employee","shop","day","group","product","quantity","amount"])||!id(r.lineId)||seen.has(r.lineId)||!(r.employee===null||staff.has(r.employee))||!own.has(r.shop)||!Number.isSafeInteger(r.day)||r.day<1||r.day>packet.receiptCutoff||!(r.group===""||text(r.group))||!text(r.product)||typeof r.amount!=="string"||typeof r.quantity!=="string")return null;
   seen.add(r.lineId);const amount=units(r.amount,2),qty=units(r.quantity,0);if(amount===null||qty===null)return null;
   const second=norm(r.product.split(" ").filter(Boolean)[1]??"");
   const add=(metric,value)=>observations.push({lineId:r.lineId,employee:r.employee,shop:r.shop,day:r.day,metric,value});
   if(r.group===""||r.group==="Телефоны и планшеты"||r.group==="нет"&&/^(смартфон|мобильный телефон|планшет)\s/i.test(r.product))add("phones",amount);
   if(r.group==="Аксессуары")add("acc",amount);
   if(r.group==="Услуги"&&second!=="цуп")add("serv",amount);
   if(r.group==="Сим-карты"&&excluded.get(norm(r.product))!==1)add("sim",qty);
   if(r.group==="Страхование и защита")add("ins",amount);
  }
  return diagnose(scope,{period:packet.period,asOf:packet.asOf,receiptCutoff:packet.receiptCutoff,scheduleBeforeDay:packet.scheduleBeforeDay,sourceComplete:false,shifts:packet.shifts,primaryHours:packet.primaryHours,observations},request);
 }catch{return null}
}
module.exports={units,read};
