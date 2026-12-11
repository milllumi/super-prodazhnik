'use strict';
const {create}=require('./management-grant-write-p2.cjs');
async function runTests(create,validate){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),clone=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse("2026-12-11T12:00:00Z");
 const fixture=(mode="normal",existing=false)=>{
  let active=true,scopes=0,reads=0,writes=0,trace=[],currentNow=now;
  let scope={role:"TM",canSystem:true,period:"2026-12",actor:"owner-demo",now,targets:[{key:"seller-demo",label:"Продавец",role:"СП",salons:[{key:"shop-a",name:"Салон А",code:"001",brand:"Т2"},{key:"shop-b",name:"Салон Б",code:"002",brand:"МТС"}]}]};
  let x={ok:true,target:"seller-demo",period:"2026-12",revision:0,availableSalons:clone(scope.targets[0].salons),grant:null,history:[],historyLimit:40};
  function apply(req){const issue=req.action==="q34_grant_issue",g=issue?{until:req.until,sections:req.sections,shopKeys:req.shopKeys,revoked:false,active:true}:{...x.grant,revoked:true,active:false};x.revision++;x.grant=g;x.history.push({revision:x.revision,action:issue?"issue":"revoke",at:currentNow,actor:scope.actor,until:g.until,sections:g.sections,shopKeys:g.shopKeys});return clone(x)}
  const input={action:"issue",target:"seller-demo",until:now+86400000,sections:["dayplan","dayres"],shopKeys:["shop-b","shop-a"]};
  if(existing)apply({action:"q34_grant_issue",until:input.until,sections:["dayres"],shopKeys:["shop-a"]});
  const p={isolatedWriteTest:mode!=="disabled",capture:()=>()=>active,readScope:async()=>{scopes++;const s=clone(scope);s.now=currentNow;if(mode==="role")s.role="RTT";if(mode==="drift"&&scopes>=3)s.targets[0].salons.pop();return s},read:async req=>{reads++;trace.push(clone(req));if(mode==="stale"&&reads===2)apply({action:"q34_grant_issue",until:input.until,sections:["dayres"],shopKeys:["shop-a"]});return clone(x)},write:async req=>{writes++;trace.push(clone(req));if(mode==="no-effect")return clone(x);const a=apply(req);if(mode==="lost")throw Error("transport");if(mode==="revoked")active=false;if(mode==="forged")a.target="foreign";return a}};
  return {p,input,get writes(){return writes},get trace(){return trace},get x(){return x},advance:n=>{currentNow+=n},revoke:()=>{active=false}};
 };
 for(const action of ["issue","revoke"])for(const mode of ["normal","disabled","role","drift","stale","no-effect","lost","revoked","forged"]){
   cases++;const f=fixture(mode,action==="revoke"),w=create(f.p,validate),input=action==="issue"?f.input:{action,target:"seller-demo"},p=await w.prepare(input);
   if(["disabled","role"].includes(mode)){ck(p.status!=="confirmation_required","deny prepare");eq(f.writes,0,"no writes");continue}
   eq(p.status,"confirmation_required","draft");eq(f.writes,0,"prepare read only");ck(!JSON.stringify(p.summary).includes("seller-demo")&&!JSON.stringify(p.summary).includes("shop-a"),"private IDs");
   eq((await w.commit({},true)).status,"confirmation_required","forged token");eq((await w.commit(p.token,false)).status,"confirmation_required","explicit confirm");eq(f.writes,0,"no preconfirm");
   const result=await w.commit(p.token,true),expected=mode==="normal"?"verified":["drift","stale"].includes(mode)?"conflict":["lost","forged"].includes(mode)?"observed_unattributed":"unverified";eq(result.status,expected,mode);
   eq(f.writes,["drift","stale"].includes(mode)?0:1,"one dispatch");const after=f.writes;await w.commit(p.token,true);eq(f.writes,after,"no replay");
   if(mode==="normal"){eq(f.x.grant.revoked,action==="revoke","actual result");eq(f.trace.filter(r=>r.action!=="q34_grant_get").length,1,"only one mutation");}
   if(["no-effect","lost","revoked","forged"].includes(mode)){ck(w.state().uncertain,"uncertain locked");eq((await w.prepare(input)).status,"unavailable","no retry");}
 }
 for(const edit of [x=>x.sections.push("rank"),x=>x.sections.push("dayres"),x=>x.shopKeys.push("foreign"),x=>x.shopKeys.push("shop-a"),x=>x.until=now,x=>x.until=now+61*86400000,x=>x.extra="secret",x=>x.target="foreign",x=>x.until=NaN,x=>x.sections=[]]){
  cases++;const f=fixture(),w=create(f.p,validate);edit(f.input);eq((await w.prepare(f.input)).status,"denied","bad input");eq(f.writes,0,"no bad write");
 }
 for(const mode of ["expired","cancel","session","replace","double"]){
   cases++;const f=fixture(),w=create(f.p,validate),p=await w.prepare(f.input);
   if(mode==="expired")f.advance(86400001);
   if(mode==="cancel")w.cancel();
   if(mode==="session")f.revoke();
   if(mode==="replace")await w.prepare(f.input);
   if(mode==="double"){const [a,b]=await Promise.all([w.commit(p.token,true),w.commit(p.token,true)]);eq(a.status,"verified","first");eq(b.status,"unavailable","concurrent blocked");eq(f.writes,1,"once");}
   else{ck((await w.commit(p.token,true)).status!=="verified",mode);eq(f.writes,0,"no invalid dispatch")}
 }
 return {checks,cases};
}
const run=()=>runTests((p)=>create(p));
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
