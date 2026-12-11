'use strict';
// Isolated composition root, not browser deployment or permission grant.
const Coordinator=require('../q34-client-coordinator.js'),Hub=require('./management-read-hub-p3.cjs');
function createUnified(transport,options,Coordinator,Hub){
 const deny=()=>{throw Error("isolated_scope_denied")};
 if(options?.isolatedReadBridge!==true||typeof transport!=="function"||!["purge","clearView","readContext","readReport","readGrant"].every(k=>typeof options[k]==="function"))throw TypeError("explicit isolated host required");
 let session=null,hub=null,sessionGuard=null,serial=0;
 const invalidate=()=>{serial++;hub?.close();hub=null;sessionGuard=null};
 const core=Coordinator.create(transport,{now:options.now,clearView:options.clearView,purge:reason=>{invalidate();return options.purge(reason)},isolatedReadBridge:true,bindIsolatedReadBridge:s=>{session=s}});
 const sections={auth:"auth",links:"links",access:"access",tariffs:"tariffs",summary:"pivot",discrepancy:"receiptquality"};
 const active=()=>session.status().state==="active";
 function switchView(){serial++;hub?.cancel();return serial}
 const current=seq=>seq===serial&&active()&&seq===serial;
 const wrap=(v,seq,id)=>{
  const live=()=>current(seq)&&v.capture()();
  const guarded=fn=>async(...args)=>{if(!live())return deny();const result=await fn(...args);if(!live())return deny();return result};
  // This bridge is read-only, including access. Explicit grant mutations stay in P3 isolated writer.
  if(id==="summary"||id==="discrepancy")return Object.freeze({capture:()=>live,load:guarded(v.load)});
  return Object.freeze({capture:()=>live,readScope:guarded(v.readScope),read:guarded(v.read)});
 };
 function getHub(){
  if(hub&&sessionGuard?.())return hub;
  hub?.close();sessionGuard=session.capture();const guard=sessionGuard;
  hub=Hub.create({isolatedWriteTest:true,capture:()=>guard,readContext:async()=>{
   if(!guard()||session.status().roleTitle!=="ТМ")return deny();
   const c=await options.readContext();
   if(!guard())return deny();
   if(!c||!session.matchesActor(c.actor)||c.role!=="TM"){session.discardScope();return deny()}
   return c;
  },read:async request=>{
   if(!guard())return deny();
   if(request.action==="q34_grant_get"){const r=await options.readGrant(request);if(!guard())return deny();return r}
   const {action,...params}=request,r=await session.readSystem(action,params);
   if(!guard()||!r||!["ready","partial"].includes(r.state)||!r.data)return deny();
   return r.data;
  },readReport:async id=>{if(!guard())return deny();const r=await options.readReport(id);if(!guard())return deny();return r},
  write:async()=>deny(),nonce:()=>deny(),store:{compareAndSwap:async()=>false}});
  return hub;
 }
 async function open(id,period="2026-12"){
  const seq=switchView();if(!core.cancel())return deny();
  if(!current(seq)||session.status().roleTitle!=="ТМ"||!Object.hasOwn(sections,id)||period!=="2026-12"||!core.menu().menu.some(x=>x.id===sections[id]))return deny();
  const v=await getHub().open(id);if(!current(seq)||!v.capture()())return deny();return wrap(v,seq,id);
 }
 async function load(id,period,params={}){
  const seq=switchView(),r=await core.load(id,period,params);
  if(r.data!==null&&!current(seq))return {state:"stale",report:null,data:null,productionReady:false};
  return r;
 }
 return Object.freeze({status:core.status,menu:core.menu,login:core.login,logout:core.logout,revokeAll:core.revokeAll,load,open,cancel(){switchView();return core.cancel()},checkSession:()=>active()});
}
module.exports={create:(transport,options)=>createUnified(transport,options,Coordinator,Hub)};
