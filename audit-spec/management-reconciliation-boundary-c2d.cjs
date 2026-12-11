'use strict';
// Private isolated integration contract; injected providers must be independently
// authenticated and read-only. This is not authentication or a runtime endpoint.
const {reconcile}=require('./management-reconciliation-refs-c2a.cjs');
const client=require('./management-reconciliation-client-c2c.cjs');
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==="object"&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,ks)=>plain(o)&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
const str=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const id=x=>str(x)&&!["all","__proto__","constructor","prototype"].includes(x);
const dense=a=>Array.isArray(a)&&a.length<=2000&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
function snapshot(input){
 let count=0;const seen=new Set();
 const walk=(x,depth)=>{
  if(++count>2500000||depth>32)throw Error("bounded snapshot");
  if(x===null||typeof x==="boolean"||typeof x==="string"||typeof x==="number"&&Number.isFinite(x))return x;
  if(!x||typeof x!=="object"||seen.has(x)||Object.getOwnPropertySymbols(x).length)throw Error("invalid snapshot");seen.add(x);
  let out;const read=k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d||!own(d,"value")||!d.enumerable)throw Error("property");return walk(d.value,depth+1)};
  if(Array.isArray(x)){if(Object.getPrototypeOf(x)!==Array.prototype||!dense(x)||Object.keys(x).length!==x.length||Object.getOwnPropertyNames(x).length!==x.length+1)throw Error("array");out=Array.from({length:x.length},(_,i)=>read(String(i)))}
  else{if(!plain(x)||Object.keys(x).length!==Object.getOwnPropertyNames(x).length)throw Error("object");out={};for(const k of Object.keys(x).sort()){if(["__proto__","constructor","prototype"].includes(k))throw Error("property");out[k]=read(k)}}
  seen.delete(x);return out;
 };return walk(input,0);
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b); // canonical snapshots
const revOK=r=>exact(r,["main","mapping"])&&str(r.main)&&str(r.mapping);
function contextOK(c){
 if(!exact(c,["epoch","mappingRevision","scope","authority","clientScope"])||!str(c.epoch)||!str(c.mappingRevision))return false;
 const s=c.scope,a=c.authority,e=c.clientScope;
 if(!exact(s,["role","period","asOf","cutoff","own","near","canPlan"])||!["TM","RTT","UTT"].includes(s.role)||s.period!=="2026-12"||!date(s.asOf)||!s.asOf.startsWith(s.period+"-")||!Number.isSafeInteger(s.cutoff)||s.cutoff<0||s.cutoff>31||s.cutoff>+s.asOf.slice(-2)||typeof s.canPlan!=="boolean")return false;
 if(!dense(s.own)||!s.own.length||!s.own.every(id)||new Set(s.own).size!==s.own.length||!dense(s.near)||s.own.length+s.near.length>2000||s.role==="TM"&&s.near.length)return false;
 const codes=new Set(s.own);for(const n of s.near){if(!exact(n,["code","parent"])||!id(n.code)||codes.has(n.code)||!s.own.includes(n.parent))return false;codes.add(n.code)}
 if(!exact(a,["role","period","asOf","own","canPlan","nearGrants"])||["role","period","asOf","canPlan"].some(k=>a[k]!==s[k])||!dense(a.own)||a.own.length!==s.own.length||new Set(a.own).size!==a.own.length||!a.own.every(x=>s.own.includes(x))||!dense(a.nearGrants)||a.nearGrants.length!==s.near.length)return false;
 const granted=new Set();for(const n of a.nearGrants){if(!exact(n,["code","parent","relation","allowed"])||n.allowed!==true||n.relation!=="same-address-other-brand"||granted.has(n.code)||!s.near.some(x=>x.code===n.code&&x.parent===n.parent))return false;granted.add(n.code)}
 if(!exact(e,["role","period","cutoff","canPlan","own","near","actions"])||["role","period","cutoff","canPlan"].some(k=>e[k]!==s[k])||!dense(e.own)||!dense(e.near)||!exact(e.actions,["chart","card","text","xlsx"])||!Object.values(e.actions).every(x=>typeof x==="boolean"))return false;
 return e.own.length===s.own.length&&e.near.length===s.near.length&&e.own.every((x,i)=>exact(x,["code","label"])&&x.code===s.own[i]&&str(x.label))&&e.near.every((x,i)=>exact(x,["code","parent","label"])&&x.code===s.near[i].code&&x.parent===s.near[i].parent&&str(x.label));
}
function packetOK(x,r,s){
 if(!exact(x,["revisions","packet","aggregates"])||!revOK(x.revisions)||!same(x.revisions,r))return false;
 const p=x.packet,keys=["sim1c","traffic","simOp","inactive","active",...(s.canPlan?["plan"]:[])];
 if(!exact(p,["period","cutoff","sourceComplete","series",...(s.canPlan?["conversion"]:[])])||p.period!==s.period||p.cutoff!==s.cutoff||p.sourceComplete!==false||!exact(p.series,keys))return false;
 // Candidate series originate in main book; scope is bound to mapping revision.
 return [...Object.values(p.series),...(s.canPlan?[p.conversion]:[])].every(x=>plain(x)&&(x.status!=="dated"||x.revision===r.main));
}
async function readAudit(providers){
 try{
  if(!providers||!["capture","readContext","readRevisions","readPacket"].every(k=>typeof providers[k]==="function"))return null;
  const current=providers.capture();if(typeof current!=="function")return null;
  const guard=()=>current()===true;
  const read=async(fn,...a)=>{if(!guard())throw Error("revoked");const x=snapshot(await fn(...a));if(!guard())throw Error("revoked");return x};
  const context=()=>read(providers.readContext.bind(providers)),revisions=()=>read(providers.readRevisions.bind(providers));
  const first=await context();if(!contextOK(first))return null;
  const r=await revisions();if(!revOK(r)||r.mapping!==first.mappingRevision)return null;
  const packet=()=>read(providers.readPacket.bind(providers),snapshot(first.scope),snapshot(r));
  const a=await packet();if(!packetOK(a,r,first.scope))return null;
  const middle=await context();if(!contextOK(middle)||!same(first,middle))return null;
  const between=await revisions();if(!revOK(between)||!same(r,between))return null;
  const b=await packet();if(!packetOK(b,r,first.scope)||!same(a,b))return null;
  const finalRevision=await revisions();if(!revOK(finalRevision)||!same(r,finalRevision))return null;
  const last=await context();if(!contextOK(last)||!same(first,last)||!guard())return null;
  const {scope,authority,clientScope}=first;
  const bundle={format:"reconciliation-audit-bundle-v1",projections:["all",...scope.own,...scope.near.map(x=>x.code)].map(selection=>reconcile(scope,a.packet,authority,a.aggregates,selection))};
  if(!client.read(bundle,clientScope)||!guard())return null;
  return {scope:clientScope,bundle}; // omit private epoch, revisions, raw packet, authority
 }catch{return null}
}
module.exports={readAudit};
