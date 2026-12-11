'use strict';
const {create}=require('./management-provider-p3.cjs'),{create:writer}=require('./management-grant-write-p2.cjs');
async function runTests(createProvider,writer,scopeOK,validate){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x)),now=Date.parse("2026-12-11T12:00:00Z");
 let nonce=0;const next=()=> (++nonce).toString(16).padStart(32,"0");
 const fixture=(mode="normal")=>{
  let active=true,reads=0,writes=0,record=null,cas=0;const scope={role:"TM",canSystem:true,period:"2026-12",actor:"private-owner",now,targets:[{key:"private-seller",label:"Продавец",role:"СП",salons:[{key:"private-shop",name:"Салон",code:"001",brand:"Т2"}]}]};
  let x={ok:true,target:"private-seller",period:scope.period,revision:0,availableSalons:copy(scope.targets[0].salons),grant:null,history:[],historyLimit:40};
  const store={compareAndSwap:async(a,b)=>{cas++;if(mode==="storage_down")throw Error("disk");if(JSON.stringify(a)!==JSON.stringify(record))return false;if(mode==="release_fail"&&b===null)return false;record=copy(b);if(mode==="claim_unknown"&&b!==null)throw Error("lost");return true}};
  const host={isolatedWriteTest:true,store,nonce:next,capture:()=>()=>active,readScope:async()=>({...copy(scope),role:mode==="role"?"RTT":"TM"}),read:async()=>{reads++;const a=copy(x);if(mode==="forged_read")a.target="foreign";return a},write:async r=>{writes++;const issue=r.action==="q34_grant_issue";x.revision++;x.grant=issue?{until:r.until,sections:r.sections,shopKeys:r.shopKeys,revoked:false,active:true}:{...x.grant,revoked:true,active:false};x.history.push({revision:x.revision,action:issue?"issue":"revoke",at:now,actor:scope.actor,until:x.grant.until,sections:x.grant.sections,shopKeys:x.grant.shopKeys});if(mode==="lost")throw Error("transport");if(mode==="session")active=false;return copy(x)}};
  return {host,input:{action:"issue",target:"private-seller",until:now+86400000,sections:["dayres"],shopKeys:["private-shop"]},get reads(){return reads},get writes(){return writes},get record(){return record},get cas(){return cas},relogin:()=>{active=true}};
 };
 for(const mode of ["normal","lost","session","release_fail","claim_unknown","storage_down","role","forged_read"]){
  cases++;const f=fixture(mode),p=createProvider(f.host,scopeOK,validate),w=writer(p),d=await w.prepare(f.input);eq(f.writes,0,"no write before confirmation");
  if(["role","forged_read"].includes(mode)){ck(d.status!=="confirmation_required","deny");if(mode==="role")eq(f.reads,0,"no unauthorized read");continue}
  eq(d.status,"confirmation_required","draft");eq(f.cas,0,"no reserve before confirmation");
  const result=await w.commit(d.token,true);
  eq(result.status,mode==="normal"?"verified":mode==="lost"?"observed_unattributed":"unverified",mode);
  eq(f.writes,["claim_unknown","storage_down"].includes(mode)?0:1,"dispatch");
  if(mode==="normal"){eq(f.record,null,"released on verified");const d2=await w.prepare({action:"revoke",target:f.input.target});eq((await w.commit(d2.token,true)).status,"verified","second verified mutation");eq(f.writes,2,"two confirmed writes");eq(f.record,null,"released again")}
  else{if(mode!=="storage_down")ck(f.record&&Object.keys(f.record).sort().join(",")==="lease,version"&&!JSON.stringify(f.record).includes("private"),"durable redacted lock");f.relogin();const w2=writer(createProvider(f.host,scopeOK,validate)),d2=await w2.prepare(f.input);eq(d2.status,"confirmation_required","new session read allowed");const before=f.writes;eq((await w2.commit(d2.token,true)).status,"unverified","new session blocked");eq(f.writes,before,"no duplicate")}
 }
 {cases++;const f=fixture(),a=writer(createProvider(f.host,scopeOK,validate)),b=writer(createProvider(f.host,scopeOK,validate)),[x,y]=await Promise.all([a.prepare(f.input),b.prepare(f.input)]);const r=await Promise.all([a.commit(x.token,true),b.commit(y.token,true)]);eq(r.filter(v=>v.status==="verified").length,1,"one winner");eq(f.writes,1,"atomic claim")}
 {cases++;const f=fixture(),p=createProvider(f.host,scopeOK,validate);for(const r of [{action:"q34_grant_get",target:"foreign"},{action:"q34_grant_get",target:f.input.target,token:"forged"},{action:"legacy"},{action:"q34_tariff_catalog_get",page:0}]){let denied=false;try{await p.read(r)}catch{denied=true}ck(denied,"reject route")}eq(f.reads,0,"no transport");let denied=false;try{await p.write({action:"q34_grant_revoke",target:f.input.target,revision:1})}catch{denied=true}ck(denied,"write without reservation");eq(f.writes,0,"no dispatch")}
 {cases++;const f=fixture(),tariff={ok:true,format:"q34-tariff-catalog-v1",period:null,effectiveDateVerified:false,payrollConfirmed:false,writeAllowed:false,sourceStatus:"observed_configuration",categories:["Стандарт","Дота1","Дота2"],rateGroups:[],seasonSource:{raw:"",applied:false,scope:"economic_only"},total:0,issues:0,page:1,pages:1,rows:[],revision:"a".repeat(64)};let sent=[];const p=createProvider({...f.host,read:async r=>{sent.push(copy(r));return copy(tariff)}},scopeOK,validate);
 eq(await p.read({action:"q34_tariff_catalog_get",page:1}),tariff,"valid tariff");
 eq(await p.read({action:"q34_tariff_catalog_get",page:1,revision:tariff.revision}),tariff,"pinned tariff");
 let denied=false;try{await p.read({action:"q34_tariff_catalog_get",page:1,revision:"b".repeat(64)})}catch{denied=true}ck(denied,"reject changed revision");eq(sent.length,3,"three scoped reads");
 let deniedWrite=false;try{await p.write({action:"q34_tariff_catalog_set",page:1})}catch{deniedWrite=true}ck(deniedWrite,"no tariff write");eq(f.writes,0,"no mutation");
 }
 return {checks,cases};
}
const run=()=>runTests(create,writer);
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
