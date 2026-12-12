'use strict';
// Synthetic staging only. Optional private durable fixture, no real grant, Sheets or production API.
const Provider=require('../audit-spec/management-provider-p3.cjs'),Writer=require('../audit-spec/management-grant-write-p2.cjs'),{validate}=require('../audit-spec/management-access-tariffs-p2.cjs');
const clone=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===k.length&&k.every(z=>Object.hasOwn(x,z));
const target='fixture-sp',period='2026-12',actor='fixture-tm';
const salons=[{key:'fixture-a',name:'Тестовый салон А',code:'101',brand:'Т2'},{key:'fixture-b',name:'Тестовый салон Б',code:'102',brand:'МТС'}];
const permitted=role=>role==='ТМ';
const initial=()=>({ok:true,target,period,revision:0,availableSalons:clone(salons),grant:null,history:[],historyLimit:40});
const scopeAt=now=>({role:'TM',canSystem:true,period,actor,targets:[{key:target,label:'Тестовый сотрудник СП',role:'СП',salons:clone(salons)}],now});
function normalized(raw,now){const x=clone(raw);if(x.grant)x.grant.active=!x.grant.revoked&&x.grant.until>now;return x}
function validRecord(raw,now){
 try{return (!raw.grant||typeof raw.grant.active==='boolean')&&raw.history.length===raw.revision&&raw.history.every((h,i)=>h.revision===i+1&&h.shopKeys.every(k=>salons.some(z=>z.key===k)))&&(!raw.grant||raw.grant.shopKeys.every(k=>salons.some(z=>z.key===k)))&&(raw.revision===0)===(raw.grant===null)&&!!validate('access',scopeAt(now),normalized(raw,now),target)}catch{return false}
}
function options(directory){
 const path=require('node:path'),fs=require('node:fs'),repo=fs.realpathSync(path.join(__dirname,'..'));
 if(typeof directory!=='string'||!path.isAbsolute(directory))throw Error('explicit directory required');
 const relative=path.relative(repo,fs.realpathSync(directory));
 if(relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative)))throw Error('storage must be outside repository');
 return {directory,isolatedWriteTest:true};
}
function provision(directory){require('./access-store.cjs').provision(options(directory),initial(),x=>validRecord(x,Date.now()))}
function memory(){
 let record=initial(),lane=null,closed=false;
 return {read(){if(closed)throw Error('closed');return {record:clone(record),lease:clone(lane)}},compareAndSwap(expected,next){if(closed)throw Error('closed');if(!same(lane,expected))return false;lane=clone(next);return true},claim(revision,next){if(closed)throw Error('closed');if(lane!==null||record.revision!==revision)return false;lane=clone(next);return true},replace(expected,next,lease){if(closed)throw Error('closed');if(!same(lane,lease)||!same(record,expected))return false;record=clone(next);return true},close(){closed=true}};
}
function create({now,nonce,directory}={}){
 if(typeof now!=='function'||typeof nonce!=='function')throw Error('explicit synthetic clock and nonce required');
 const backend=directory===undefined?memory():require('./access-store.cjs').open(options(directory),x=>validRecord(x,now()));
 const drafts=new Map();
 const scope=()=>scopeAt(now());
 function snapshot(){const raw=backend.read().record,t=now();if(!validRecord(raw,t))throw Error('invalid fixture');return normalized(raw,t)}
 const allowed=(role,live)=>permitted(role)&&typeof live==='function'&&live()===true;
 function dispose(key){const d=drafts.get(key);if(d){drafts.delete(key);d.writer.cancel()}}
 async function read(role,live){if(!allowed(role,live))throw Error('forbidden');const record=snapshot();if(!allowed(role,live))throw Error('forbidden');return {format:'staging-access-v1',target,label:'Тестовый сотрудник СП',availableSalons:clone(salons),revision:record.revision,grant:record.grant,history:record.history,synthetic:true,productionReady:false,affectsPermissions:false}}
 async function prepare(key,role,input,live,viewRevision){
  if(!allowed(role,live)||typeof key!=='string'||!key||!(exact(input,['action','target'])&&input.action==='revoke'||exact(input,['action','target','until','sections','shopKeys'])&&input.action==='issue')||input.target!==target)return {status:'denied'};
  if(drafts.get(key)?.committing)return {status:'unavailable'};
  dispose(key);
  const own=()=>allowed(role,live)&&drafts.get(key)===d;
  let lease=null;
  const store={compareAndSwap:async(expected,next)=>{
   if(!own())return false;
   if(expected===null&&next!==null&&lease===null){if(backend.claim(d.revision,next)!==true)return false;lease=clone(next);return true;}
   if(next===null&&lease!==null&&same(lease,expected)){if(backend.compareAndSwap(expected,null)!==true)return false;lease=null;return true;}
   return false;
  }};
  const provider=Provider.create({isolatedWriteTest:true,capture:()=>own,readScope:async()=>scope(),read:async req=>{if(req.action!=='q34_grant_get'||req.target!==target)throw Error('denied');return snapshot()},write:async req=>{
    const raw=backend.read().record,record=normalized(raw,now());
    if(!own()||!lease||!validRecord(raw,now())||req.target!==target||req.revision!==record.revision)throw Error('conflict');
    const issue=req.action==='q34_grant_issue';if(!issue&&(req.action!=='q34_grant_revoke'||!record.grant||record.grant.revoked))throw Error('denied');
    const g=issue?{until:req.until,sections:clone(req.sections),shopKeys:clone(req.shopKeys),revoked:false,active:true}:{...clone(record.grant),revoked:true,active:false};
    const revision=record.revision+1;const next={...clone(record),revision,grant:g,history:[...record.history,{revision,action:issue?'issue':'revoke',at:now(),actor,until:g.until,sections:clone(g.sections),shopKeys:clone(g.shopKeys)}]};
    if(!validate('access',scope(),next,target))throw Error('invalid mutation');
    if(!own()||backend.replace(raw,next,lease)!==true)throw Error('conflict');return snapshot();
  },nonce,store});
  const writer=Writer.create(provider),d={writer,internal:null,id:null,revision:null,committing:false};drafts.set(key,d);
  const prepared=await writer.prepare(input);
  if(!own()){writer.cancel();return {status:'denied'}}
  if(prepared.status!=='confirmation_required'){dispose(key);return {status:prepared.status}}
  // Bind the draft to the record last shown in this session. A newer
  // snapshot must be read explicitly before issuing a confirmation.
  if(viewRevision!==undefined&&prepared.summary.revision!==viewRevision){
   dispose(key);return {status:'conflict'};
  }
  const id=nonce();if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id)){dispose(key);return {status:'denied'}}
  d.internal=prepared.token;d.id=id;d.revision=prepared.summary.revision;
  return {status:prepared.status,confirmation:id,summary:prepared.summary};
 }
 async function commit(key,role,id,confirm,live){
  if(!allowed(role,live))return {status:'denied'};
  const d=drafts.get(key);if(!d||d.id!==id||!d.internal||confirm!==true)return {status:'confirmation_required'};
  if(d.committing)return {status:'unavailable'};
  d.committing=true;
  const result=await d.writer.commit(d.internal,true);
  // No replay or automatic retry; an uncertain durable lane remains locked after restart.
  if(drafts.get(key)===d)dispose(key);
  if(!allowed(role,live))return {status:'unverified'};
  return result.status==='verified'?{status:'verified',revision:result.revision}:{status:result.status};
 }
 function cancel(key){if(drafts.get(key)?.committing)return {status:'unavailable'};dispose(key);return {status:'cancelled'}}
 return Object.freeze({read,prepare,commit,dispose,cancel,close(){for(const key of drafts.keys())dispose(key);backend.close()}});
}
if(require.main===module){if(process.argv.length!==4||process.argv[2]!=='--provision')throw Error('explicit --provision directory required');provision(process.argv[3]);console.log('Private synthetic fixture provisioned');}
module.exports={create,permitted,provision};
