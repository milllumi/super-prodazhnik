'use strict';
// Pure audit boundary. Inputs other than request must come from independently verified server adapters.
// This is NOT a live session validator, a source registry, or a permission grant.
const plain=o=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,keys)=>plain(o)&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&d.enumerable&&Object.hasOwn(d,"value")});
const dense=a=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(a,String(i));return d&&d.enumerable&&Object.hasOwn(d,"value")}).every(Boolean);
const text=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const id=x=>text(x)&&!["all","__proto__","prototype","constructor"].includes(x);
const norm=x=>x.normalize("NFC").toLowerCase().replace(/\s+/g," ").trim();
const date=x=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const d=new Date(x+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===x};
const period=x=>typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
const roles=["TM","RTT","UTT"],kinds=["chart","card","text","xlsx"];
const unique=(a,f)=>new Set(a.map(f)).size===a.length;
const live=(until,now)=>Number.isSafeInteger(until)&&until>now;
// No fuzzy matching, no surname-only fallback, no inferred ID. Unknown or duplicate identity stays unknown.
function resolveIdentity(rows,query){
 try{
  if(!dense(rows)||!exact(query,["id","name"])||!id(query.id)||!text(query.name)||!rows.every(r=>exact(r,["id","name"])&&id(r.id)&&text(r.name)))return null;
  const byId=rows.filter(r=>r.id===query.id),byName=rows.filter(r=>norm(r.name)===norm(query.name));
  return byId.length===1&&byName.length===1&&byId[0]===byName[0]?{id:byId[0].id,name:byId[0].name}:null;
 }catch{return null}
}
function resolve(request,session,assignment,rights,calendar,now){
 try{
  if(!exact(request,["selection"])||!(request.selection==="all"||id(request.selection))||!Number.isSafeInteger(now))return null;
  if(!exact(session,["actor","role","active","revision","expiresAt"])||!id(session.actor)||!roles.includes(session.role)||session.active!==true||!id(session.revision)||!live(session.expiresAt,now))return null;
  if(!exact(calendar,["book","period","asOf","cutoff"])||!id(calendar.book)||!period(calendar.period)||!date(calendar.asOf)||!calendar.asOf.startsWith(calendar.period+"-")||!Number.isSafeInteger(calendar.cutoff)||calendar.cutoff<0||calendar.cutoff>Number(calendar.asOf.slice(-2)))return null;
  if(!exact(assignment,["actor","role","revision","book","period","shops"])||assignment.actor!==session.actor||assignment.role!==session.role||!id(assignment.revision)||assignment.book!==calendar.book||assignment.period!==calendar.period||!dense(assignment.shops)||!assignment.shops.length||assignment.shops.length>2000)return null;
  if(!assignment.shops.every(s=>exact(s,["code","label","brand","owner"])&&id(s.code)&&text(s.label)&&id(s.brand)&&id(s.owner)&&(session.role!=="TM"||s.owner===session.actor))||!unique(assignment.shops,s=>s.code)||!unique(assignment.shops,s=>norm(s.label)))return null;
  if(!exact(rights,["actor","role","sessionRevision","assignmentRevision","book","period","expiresAt","canPlan","actions","near"])||rights.actor!==session.actor||rights.role!==session.role||rights.sessionRevision!==session.revision||rights.assignmentRevision!==assignment.revision||rights.book!==calendar.book||rights.period!==calendar.period||!live(rights.expiresAt,now)||typeof rights.canPlan!=="boolean"||!exact(rights.actions,kinds)||!kinds.every(k=>typeof rights.actions[k]==="boolean")||!dense(rights.near)||rights.near.length>2000||session.role==="TM"&&rights.near.length)return null;
  const own=assignment.shops,near=rights.near;
  if(!near.every(n=>exact(n,["code","label","brand","parent","relation","allowed"])&&id(n.code)&&text(n.label)&&id(n.brand)&&id(n.parent)&&n.relation==="same-address-other-brand"&&n.allowed===true&&own.some(s=>s.code===n.parent&&norm(s.brand)!==norm(n.brand)))||!unique([...own,...near],s=>s.code)||!unique([...own,...near],s=>norm(s.label)))return null;
  if(request.selection!=="all"&&![...own,...near].some(s=>s.code===request.selection))return null;
  const base={role:session.role,period:calendar.period,cutoff:calendar.cutoff,canPlan:rights.canPlan};
  const scope={...base,asOf:calendar.asOf,own:own.map(s=>s.code),near:near.map(n=>({code:n.code,parent:n.parent}))};
  const authority={role:base.role,period:base.period,asOf:calendar.asOf,own:scope.own.slice(),canPlan:base.canPlan,nearGrants:near.map(n=>({code:n.code,parent:n.parent,relation:n.relation,allowed:true}))};
  const expected={...base,own:own.map(s=>({code:s.code,label:s.label})),near:near.map(n=>({code:n.code,label:n.label,parent:n.parent})),actions:Object.fromEntries(kinds.map(k=>[k,rights.actions[k]]))};
  return {scope,authority,expected,selection:request.selection};
 }catch{return null}
}
module.exports={resolve,resolveIdentity};
