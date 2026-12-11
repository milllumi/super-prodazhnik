'use strict';
// Process-local synthetic staging only. No real grant, durable store, Sheets or production API.
const Provider=require('../audit-spec/management-provider-p3.cjs'),Writer=require('../audit-spec/management-grant-write-p2.cjs'),{validate}=require('../audit-spec/management-access-tariffs-p2.cjs');
const clone=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===k.length&&k.every(z=>Object.hasOwn(x,z));
const target='fixture-sp',period='2026-12',actor='fixture-tm';
const salons=[{key:'fixture-a',name:'Тестовый салон А',code:'101',brand:'Т2'},{key:'fixture-b',name:'Тестовый салон Б',code:'102',brand:'МТС'}];
const permitted=role=>role==='ТМ';
function create({now,nonce}){
 if(typeof now!=='function'||typeof nonce!=='function')throw Error('explicit synthetic clock and nonce required');
 let lane=null,record={ok:true,target,period,revision:0,availableSalons:clone(salons),grant:null,history:[],historyLimit:40};
 const drafts=new Map();
 const scope=()=>({role:'TM',canSystem:true,period,actor,targets:[{key:target,label:'Тестовый сотрудник СП',role:'СП',salons:clone(salons)}],now:now()});
 function snapshot(){const x=clone(record);if(x.grant)x.grant.active=!x.grant.revoked&&x.grant.until>now();if(!validate('access',scope(),x,target))throw Error('invalid fixture');return x}
 const store={compareAndSwap:async(expected,next)=>{if(!same(lane,expected))return false;lane=clone(next);return true}};
 const allowed=(role,live)=>permitted(role)&&typeof live==='function'&&live()===true;
 function dispose(key){const d=drafts.get(key);if(d){drafts.delete(key);d.writer.cancel()}}
 async function read(role,live){if(!allowed(role,live))throw Error('forbidden');return {format:'staging-access-v1',target,label:'Тестовый сотрудник СП',availableSalons:clone(salons),revision:record.revision,grant:snapshot().grant,history:snapshot().history,synthetic:true,productionReady:false,affectsPermissions:false}}
 async function prepare(key,role,input,live){
  if(!allowed(role,live)||typeof key!=='string'||!key||!(exact(input,['action','target'])&&input.action==='revoke'||exact(input,['action','target','until','sections','shopKeys'])&&input.action==='issue')||input.target!==target)return {status:'denied'};
  if(drafts.get(key)?.committing)return {status:'unavailable'};
  dispose(key);
  const own=()=>allowed(role,live)&&drafts.get(key)===d;
  const provider=Provider.create({isolatedWriteTest:true,capture:()=>own,readScope:async()=>scope(),read:async req=>{if(req.action!=='q34_grant_get'||req.target!==target)throw Error('denied');return snapshot()},write:async req=>{
    if(!own()||req.target!==target||req.revision!==record.revision)throw Error('conflict');
    const issue=req.action==='q34_grant_issue';if(!issue&&(req.action!=='q34_grant_revoke'||!record.grant||record.grant.revoked))throw Error('denied');
    const g=issue?{until:req.until,sections:clone(req.sections),shopKeys:clone(req.shopKeys),revoked:false,active:true}:{...clone(record.grant),revoked:true,active:false};
    const revision=record.revision+1;const next={...clone(record),revision,grant:g,history:[...record.history,{revision,action:issue?'issue':'revoke',at:now(),actor,until:g.until,sections:clone(g.sections),shopKeys:clone(g.shopKeys)}]};
    if(!validate('access',scope(),next,target))throw Error('invalid mutation');
    record=next;return snapshot();
  },nonce,store});
  const writer=Writer.create(provider),d={writer,internal:null,id:null,committing:false};drafts.set(key,d);
  const prepared=await writer.prepare(input);
  if(!own()){writer.cancel();return {status:'denied'}}
  if(prepared.status!=='confirmation_required'){dispose(key);return {status:prepared.status}}
  const id=nonce();if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id)){dispose(key);return {status:'denied'}}
  d.internal=prepared.token;d.id=id;
  return {status:prepared.status,confirmation:id,summary:prepared.summary};
 }
 async function commit(key,role,id,confirm,live){
  if(!allowed(role,live))return {status:'denied'};
  const d=drafts.get(key);if(!d||d.id!==id||!d.internal||confirm!==true)return {status:'confirmation_required'};
  if(d.committing)return {status:'unavailable'};
  d.committing=true;
  const result=await d.writer.commit(d.internal,true);
  // No replay or automatic retry; any uncertain lane stays locked for process lifetime.
  if(drafts.get(key)===d)dispose(key);
  if(!allowed(role,live))return {status:'unverified'};
  return result.status==='verified'?{status:'verified',revision:result.revision}:{status:result.status};
 }
 function cancel(key){if(drafts.get(key)?.committing)return {status:'unavailable'};dispose(key);return {status:'cancelled'}}
 return Object.freeze({read,prepare,commit,dispose,cancel});
}
module.exports={create,permitted};
