'use strict';
const {scopeOK,validate}=require('./management-access-tariffs-p2.cjs');
function createProvider(host,scopeOK,validate){
 const exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x)),copy=x=>JSON.parse(JSON.stringify(x)),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sig=s=>JSON.stringify([s.role,s.canSystem,s.period,s.actor,s.targets]);
 const fail=()=>{throw Error("provider_denied")};
 if(host?.isolatedWriteTest!==true||!["capture","readScope","read","write","nonce"].every(k=>typeof host[k]==="function")||typeof host?.store?.compareAndSwap!=="function")throw TypeError("isolated trusted host and atomic store required");
 const guard=host.capture();let bound=null,dead=false,slot=null,claiming=false;
 const live=()=>{try{return !dead&&host.isolatedWriteTest===true&&typeof guard==="function"&&guard()===true}catch{return false}};
 async function readScope(){
  if(!live())return fail();
  const s=copy(await host.readScope());if(!live()||!scopeOK(s)||bound&&(sig(s)!==sig(bound)||s.now<bound.now)){dead=true;return fail()}
  bound=copy(s);return s;
 }
 const person=(s,t)=>s.targets.find(x=>x.key===t);
 function readOK(r,s){
  if(exact(r,["action","target"])&&r.action==="q34_grant_get")return !!person(s,r.target);
  return (exact(r,["action","page"])||exact(r,["action","page","revision"]))&&r.action==="q34_tariff_catalog_get"&&Number.isSafeInteger(r.page)&&r.page>=1&&r.page<=200&&(!Object.hasOwn(r,"revision")||typeof r.revision==="string"&&/^[a-f0-9]{64}$/.test(r.revision));
 }
 function writeOK(r,s){
  if(!r||!person(s,r.target)||!Number.isSafeInteger(r.revision)||r.revision<0)return false;
  if(r.action==="q34_grant_revoke")return exact(r,["action","target","revision"])&&r.revision>0&&r.revision<40;
  const list=a=>Array.isArray(a)&&a.length>0&&a.length<=2000&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean)&&new Set(a).size===a.length;
  return r.action==="q34_grant_issue"&&exact(r,["action","target","revision","until","sections","shopKeys"])&&r.revision<39&&Number.isSafeInteger(r.until)&&r.until>s.now&&r.until<=s.now+60*86400000&&list(r.sections)&&r.sections.every(k=>["dayres","dayplan"].includes(k))&&list(r.shopKeys)&&r.shopKeys.every(k=>person(s,r.target).salons.some(z=>z.key===k));
 }
 async function read(request){
  const r=copy(request),s=await readScope();if(!readOK(r,s)||!live())return fail();
  const x=copy(await host.read(copy(r))),last=await readScope();
  if(!validate(r.action==="q34_grant_get"?"access":"tariffs",last,x,r.target,r.page,r.revision??null))return fail();
  return x;
 }
 // One fixed deployment-wide lane, supplied by trusted host. No user/target/credential data in store.
 // CAS must be atomic, durable, compare exact value, and return true only on confirmed commit.
 // Never expire, clear on login, or retry after unknown CAS. Administrative reconciliation is external.
 async function reserve(request){
  if(!live()||slot||claiming)return null;claiming=true;
  try{
   const r=copy(request),s=await readScope();if(!writeOK(r,s))return null;
   const nonce=host.nonce();if(typeof nonce!=="string"||!/^[a-f0-9]{32}$/.test(nonce))return null;
   const record={version:1,lease:nonce};if(!live())return null;
   if(await host.store.compareAndSwap(null,copy(record))!==true)return null;
   // If invalidated during CAS, leave the durable lock intact.
   if(!live())return null;
   const own={record,request:r,dispatched:false};slot=own;
   return Object.freeze({verified:async()=>{
    if(!live()||slot!==own||!own.dispatched)return false;
    try{if(await host.store.compareAndSwap(copy(record),null)!==true)return false;slot=null;return live()}catch{return false}
   }});
  }catch{return null}finally{claiming=false}
 }
 async function write(request){
  const r=copy(request),s=await readScope(),own=slot;if(!own||own.dispatched||!eq(own.request,r)||!writeOK(r,s)||!live())return fail();
  own.dispatched=true;
  return copy(await host.write(copy(r)));
 }
 return Object.freeze({isolatedWriteTest:true,capture:()=>live,readScope,read,write,journal:Object.freeze({reserve})});
}
module.exports={create:host=>createProvider(host,scopeOK,validate)};
