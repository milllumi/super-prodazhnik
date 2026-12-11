'use strict';
// Trusted isolated host boundary; no production coordinator or raw endpoint exposed.
const access=require('./management-access-tariffs-p2.cjs'),system=require('./management-quality-system-p2.cjs'),summary=require('./management-summary-p2.cjs'),journal=require('./management-discrepancy-p2.cjs'),provider=require('./management-provider-p3.cjs'),bonus=require('./management-tm-bonus-p2.cjs'),reports=require('./management-selected-reports-p3.cjs');
function createHub(host,access,system,summary,journal,provider,bonus,reports){
 const exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x)),copy=x=>JSON.parse(JSON.stringify(x));
 const same=(a,b)=>{if(a===b)return true;if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));};
 const str=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
 if(host?.isolatedWriteTest!==true||!["capture","readContext","read","readReport","write","nonce"].every(k=>typeof host[k]==="function")||typeof host?.store?.compareAndSwap!=="function")throw TypeError("isolated trusted host required");
 const guard=host.capture();let bound=null,serial=0,dead=false;
 const live=()=>{try{return !dead&&host.isolatedWriteTest===true&&typeof guard==="function"&&guard()===true}catch{return false}};
 const deny=()=>{throw Error("scope_denied")};
 const staticContext=c=>{const x=copy(c);delete x.now;if(x.access)delete x.access.now;return x};
 function valid(c){
  if(!exact(c,["role","actor","period","now","access","system","summary","discrepancy","tmBonus","reports"])||c.role!=="TM"||!str(c.actor)||c.period!=="2026-12"||!Number.isSafeInteger(c.now)||c.now<0||c.now>253402290000000)return false;
  const day=new Date(c.now+10800000).toISOString().slice(0,10);
  return (c.access===null||access.scopeOK(c.access)&&c.access.actor===c.actor&&c.access.now===c.now&&c.access.period===c.period)
   &&(c.system===null||system.scopeOK(c.system)&&c.system.period===c.period&&Date.parse(c.system.asOf)<=c.now)
   &&(c.summary===null||summary.scopeOK(c.summary)&&c.summary.period===c.period&&c.summary.asOf<=day)
   &&(c.discrepancy===null||journal.scopeOK(c.discrepancy)&&c.discrepancy.period===c.period&&c.discrepancy.asOf<=day)
   &&(c.tmBonus===null||bonus.scopeOK(c.tmBonus)&&c.tmBonus.period===c.period&&c.tmBonus.asOf<=day)
   &&(c.reports===null||reports.scopeOK(c.reports)&&c.reports.ownerTag===c.actor.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim()&&c.reports.asOf<=day);
 }
 async function context(seq){
  if(!live()||serial!==seq)return deny();
  const incoming=await host.readContext();if(!live()||serial!==seq)return deny();
  let original;try{original=reports.snapshot(incoming)}catch{dead=true;return deny()}
  const base=exact(original,["role","actor","period","now","access","system","summary","discrepancy"])?{...original,tmBonus:null}:original;
  const raw=exact(base,["role","actor","period","now","access","system","summary","discrepancy","tmBonus"])?{...base,reports:null}:base;
  if(!valid(raw)){dead=true;return deny()}
  const c=copy(raw);if(bound&&(!same(staticContext(bound),staticContext(c))||c.now<bound.now)){dead=true;return deny()}
  bound=copy(c);return c;
 }
 async function open(id){
  const seq=++serial;if(!["auth","links","access","tariffs","summary","discrepancy","tmBonus","reports"].includes(id))return deny();
  const domain=["auth","links"].includes(id)?"system":["access","tariffs"].includes(id)?"access":id;
  const current=()=>live()&&seq===serial;
  const scoped=async()=>{const c=await context(seq);if(c[domain]===null)return deny();return c[domain]};
  await scoped();
  if(domain==="access"){
   const p=provider.create({isolatedWriteTest:true,capture:()=>current,readScope:scoped,read:r=>host.read(r),write:r=>host.write(r),nonce:()=>host.nonce(),store:host.store});
   if(id==="access")return Object.freeze({...p,read:r=>{if(r?.action!=="q34_grant_get")return deny();return p.read(r)}}); // trusted internal grant UI only.
   return Object.freeze({capture:()=>current,readScope:scoped,read:r=>{if(r?.action!=="q34_tariff_catalog_get")return deny();return p.read(r)}});
  }
  let requestSerial=0;
  if(domain==="system")return Object.freeze({capture:()=>current,readScope:scoped,read:async request=>{
   const ticket=++requestSerial,s=await scoped();
   if(id==="auth"?!(exact(request,["action","page"])&&request.action==="q34_auth_activity_get"&&Number.isSafeInteger(request.page)&&request.page>=1&&request.page<=80):!(exact(request,["action"])&&request.action==="q34_source_registry_get"))return deny();
   const req=copy(request),raw=await host.read(req),last=await scoped();
   if(ticket!==requestSerial||!system.validate(id,last,raw,req.page??1)||!same(s,last))return deny();
   return copy(raw);
  }});
  if(id==='reports')return Object.freeze({capture:()=>current,load:async(params={})=>{
   const ticket=++requestSerial,s=await scoped(),q=reports.select(s,params);if(!q)return deny();
   const a=reports.snapshot(await host.readReport(q.tab)),middle=await scoped();if(!same(s,middle)||ticket!==requestSerial)return deny();
   const first=reports.project(s,a,q);if(!first)return deny();
   const b=reports.snapshot(await host.readReport(q.tab)),last=await scoped();if(!same(s,last)||!same(a,b)||ticket!==requestSerial||!current())return deny();
   const result=reports.project(last,b,q);if(!result||!same(first,result)||!current())return deny();return result;
  }});
  // Report source packets remain inside trusted host. Return only calculated projection, not raw rows.
  return Object.freeze({capture:()=>current,load:async (params={})=>{
   const ticket=++requestSerial,s=await scoped();let selection="all",filter="all",page=1,tab="all";
   if(id==="summary"){if(!exact(params,[])&&!exact(params,["selection"]))return deny();selection=params.selection??"all";if(selection!=="all"&&!s.shops.some(z=>z.code===selection))return deny()}
   else if(id==="tmBonus"){if(!exact(params,[])&&!exact(params,["tab"]))return deny();tab=params.tab??"all";if(!["all","vmr","operator"].includes(tab))return deny()}
   else{if(!exact(params,[])&&!exact(params,["filter","page"]))return deny();filter=params.filter??"all";page=params.page??1;if(!["all",...journal.reasons].includes(filter)||!Number.isSafeInteger(page)||page<1||page>1200)return deny()}
   // Capture immediately and require two identical scoped source reads, as for selected reports.
   const project=(scope,packet)=>id==="summary"?summary.build(scope,packet,selection):id==="tmBonus"?bonus.model(scope,packet,tab):journal.build(scope,packet,filter,page);
   const a=reports.snapshot(await host.readReport(id)),middle=await scoped();
   if(!same(s,middle)||ticket!==requestSerial||!current())return deny();
   const first=project(middle,a);if(!first)return deny();
   const b=reports.snapshot(await host.readReport(id)),last=await scoped();
   if(!same(s,last)||!same(a,b)||ticket!==requestSerial||!current())return deny();
   const x=project(last,b);
   if(!x||!same(first,x)||!current()||ticket!==requestSerial)return deny();return copy(id==="tmBonus"?{...x,sourceComplete:false,payrollConfirmed:false,productionReady:false}:x);
  }});
 }
 return Object.freeze({open,cancel(){serial++},close(){dead=true;serial++}});
}
module.exports={create:host=>createHub(host,access,system,summary,journal,provider,bonus,reports)};
