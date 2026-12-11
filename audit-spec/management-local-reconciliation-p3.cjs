'use strict';
// Candidate local-manager reconciliation. No new grants: neighbor/plan rights need
// independent server evidence and are intentionally unavailable in this isolated path.
const Personal=require('../q34-client-personal.js'),{readAudit}=require('./management-reconciliation-boundary-c2d.cjs'),{adapt}=require('./management-reconciliation-source-c2d.cjs'),Client=require('./management-reconciliation-client-c2c.cjs'),{snapshot}=require('./management-selected-reports-p3.cjs');
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===k.length&&k.every(z=>Object.hasOwn(x,z));
// Compare detached raw evidence before normalization can discard unverified values.
// Object member order is immaterial; array order and every scalar remain significant.
const same=(a,b)=>{if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(z=>Object.hasOwn(b,z)&&same(a[z],b[z]));};
const roleMap={'РТТ':'RTT','УТТ':'UTT'};
const deny=()=>{throw Error('isolated_local_scope_denied')};
async function open(session,host,current,period){
 if(!host||!['readLocalContext','readLocalRevisions','readLocalEvidence'].every(k=>typeof host[k]==='function')||period!=='2026-12')return deny();
 const guard=session.capture(),title=session.status().roleTitle,role=roleMap[title];
 if(!role)return deny();
 const live=()=>current()&&guard()&&session.status().roleTitle===title;
 let territory=null,serial=0;
 const read=async fn=>{if(!live())return deny();const x=await fn();if(!live())return deny();return snapshot(x)};
 async function context(valid=live){
  if(!valid())return deny();
  const raw=await read(()=>session.readLocalScope());
  if(!valid())return deny();
  if(!['ready','partial'].includes(raw.state)||!raw.data)return deny();
  const p=Personal.personal(raw.data,period,title,session.matchesActor);
  if(p.state!=='partial'||!p.data){session.discardScope();return deny()}
  const list=p.data.shops,signature=JSON.stringify(list.map(z=>[z.code,z.name,z.brand]).sort((a,b)=>a[0].localeCompare(b[0])));
  if(territory!==null&&territory!==signature){session.discardScope();return deny()}
  const x=await read(()=>host.readLocalContext());
  if(!valid())return deny();
  if(!exact(x,['actor','boundary'])||!session.matchesActor(x.actor)){session.discardScope();return deny()}
  const b=x.boundary,s=b?.scope,e=b?.clientScope,a=b?.authority;
  const codeList=list.map(z=>z.code),sameCodes=y=>Array.isArray(y)&&y.length===codeList.length&&new Set(y).size===codeList.length&&y.every(k=>codeList.includes(k));
  if(!s||!a||!e||s.role!==role||s.period!==period||a.role!==role||e.role!==role||!sameCodes(s.own)||!sameCodes(a.own)||!sameCodes(e.own?.map(z=>z?.code))||!e.own.every(z=>list.some(k=>k.code===z.code&&k.name===z.label))||
   s.canPlan!==false||a.canPlan!==false||e.canPlan!==false||!Array.isArray(s.near)||s.near.length||!Array.isArray(a.nearGrants)||a.nearGrants.length||!Array.isArray(e.near)||e.near.length){session.discardScope();return deny()}
  // The trusted source cutoff must not be in the future (Moscow report calendar).
  const now=typeof host.now==='function'?host.now():Date.now();
  if(!Number.isSafeInteger(now)||typeof s.asOf!=='string'||s.asOf>new Date(now+10800000).toISOString().slice(0,10))return deny();
  territory=signature;return b;
 }
 await context();
 return Object.freeze({capture:()=>live,load:async(params={})=>{
  const ticket=++serial;if(!live()||!(exact(params,[])||exact(params,['selection'])))return deny();
  const selection=Object.hasOwn(params,'selection')?params.selection:'all';
  const ok=()=>live()&&ticket===serial;
  const first=await context(ok);if(!ok()||!(selection==='all'||first.scope.own.includes(selection)))return deny();
  const stable=async()=>{const x=await context(ok);if(!same(first,x))return deny();return x};
  let rawFirst;
  const result=await readAudit({capture:()=>ok,readContext:stable,readRevisions:()=>read(()=>host.readLocalRevisions()),readPacket:async(s,r)=>{
   const evidence=await read(()=>host.readLocalEvidence(s,r));
   if(!ok())return deny();
   if(rawFirst===undefined)rawFirst=evidence;else if(!same(rawFirst,evidence))return deny();
   return adapt(s,first.authority,r,evidence);
  }});
  if(!ok()||!result)return deny();
  const v=Client.view(result.bundle,result.scope,selection);
  if(!v||!ok())return deny();
  return snapshot(v);
 }});
}
module.exports={open};
