'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),storage=require('./management-write-store-p3.cjs'),bridge=require('./management-provider-sqlite-p3.cjs'),{create:writer}=require('./management-grant-write-p2.cjs');
async function run(){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse('2026-12-11T12:00:00Z');
 function fixture(mode){
  let writes=0,active=true;const scope={role:'TM',canSystem:true,period:'2026-12',actor:'fixture-owner',now,targets:[{key:'fixture-sp',label:'Демо',role:'СП',salons:[{key:'fixture-shop',name:'Демо салон',code:'001',brand:'Т2'}]}]};
  let x={ok:true,target:'fixture-sp',period:scope.period,revision:0,availableSalons:copy(scope.targets[0].salons),grant:null,history:[],historyLimit:40};
  const host={isolatedWriteTest:true,capture:()=>()=>active,readScope:async()=>copy(scope),read:async()=>copy(x),write:async r=>{writes++;const issue=r.action==='q34_grant_issue';x.revision++;x.grant=issue?{until:r.until,sections:r.sections,shopKeys:r.shopKeys,revoked:false,active:true}:{...x.grant,revoked:true,active:false};x.history.push({revision:x.revision,action:issue?'issue':'revoke',at:now,actor:scope.actor,until:x.grant.until,sections:x.grant.sections,shopKeys:x.grant.shopKeys});if(mode==='lost')throw Error('lost');return copy(x)}};
  return {host,input:{action:'issue',target:'fixture-sp',until:now+86400000,sections:['dayres'],shopKeys:['fixture-shop']},get writes(){return writes},revoke:()=>active=false};
 }
 for(const mode of ['normal','lost','concurrent']){
  cases++;const directory=fs.mkdtempSync(path.join(os.tmpdir(),'super-provider-')),o={directory,isolatedWriteTest:true},f=fixture(mode);let a,b,s;
  try{storage.provision(o);a=bridge.open(f.host,o);const w=writer(a.provider),p=await w.prepare(f.input);eq(p.status,'confirmation_required','prepare');eq(f.writes,0,'no write');
   if(mode==='concurrent'){b=bridge.open(f.host,o);const w2=writer(b.provider),q=await w2.prepare(f.input);const r=await Promise.all([w.commit(p.token,true),w2.commit(q.token,true)]);eq(r.filter(v=>v.status==='verified').length,1,'one winner');eq(f.writes,1,'one mutation');continue}
   eq((await w.commit(p.token,true)).status,mode==='normal'?'verified':'observed_unattributed','outcome');eq(f.writes,1,'one mutation');a.close();a=null;s=storage.open(o);const record=s.read();if(mode==='normal')eq(record,null,'released');else ck(record&&record.lease.length===32,'persistent lock');s.close();s=null;
   b=bridge.open(f.host,o);const w2=writer(b.provider),q=await w2.prepare({action:'revoke',target:f.input.target});eq(q.status,'confirmation_required','fresh session read');eq((await w2.commit(q.token,true)).status,mode==='normal'?'verified':'unverified','new instance');eq(f.writes,mode==='normal'?2:1,'no retry');b.close();ck(!b.provider.capture()(),'closed guard');
  }finally{a?.close();b?.close();s?.close();fs.rmSync(directory,{recursive:true,force:true})}
 }
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1});
module.exports={run};
