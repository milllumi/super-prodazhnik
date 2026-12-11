'use strict';
const {adapt}=require('./management-reconciliation-source-c2d.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs'),{readAudit}=require('./management-reconciliation-boundary-c2d.cjs');
async function run(){
 let checks=0,cases=0;const ck=(v,m)=>{checks++;if(!v)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),clone=x=>JSON.parse(JSON.stringify(x));
 function fixture(role,plan,cutoff,mode){
  const own=role==="TM"?Array.from({length:11},(_,i)=>"S"+i):role==="RTT"?["A"]:["A","B"],near=role==="TM"?[]:[{code:"N",parent:own[0]}],codes=[...own,...near.map(x=>x.code)],scope={role,period:"2026-12",asOf:"2026-12-31",cutoff,own,near,canPlan:plan},authority={role,period:scope.period,asOf:scope.asOf,own:own.slice(),canPlan:plan,nearGrants:near.map(n=>({...n,relation:"same-address-other-brand",allowed:true}))},revisions={main:"main-r1",mapping:"map-r1"};
  const fields=["sim1c","traffic","simOp","inactive","active",...(plan?["plan","planConv"]:[])],sources={};
  for(const k of fields){const n=k==="planConv"?1:cutoff,rows=codes.map((code,j)=>({code,mappingRevision:revisions.mapping,identityVerified:true,values:Array.from({length:n},(_,i)=>i%3===0?0:k==="sim1c"?-2:10+j)}));
   if(mode==="identity"){rows[0].identityVerified=false;if(rows.length>1)rows.push(clone(rows[1]));}
   if(mode==="missing")rows.pop();
   sources[k]={period:mode==="stale"?"2026-10":scope.period,asOf:scope.asOf,throughDay:cutoff,revision:mode==="revision"?"other":revisions.main,dateVerified:mode!=="undated",rows};
  }
  const agg=Object.fromEntries(["traffic",...(plan?["plan","planConv"]:[])].map(k=>[k,{state:"verified",period:scope.period,asOf:scope.asOf,revision:revisions.main,coveredCodes:mode==="partial-aggregate"?own.slice(0,k==="traffic"?7:9):own.slice(),populationVerified:mode!=="unverified",values:Array(k==="planConv"?1:cutoff).fill(10)}]));
  return {scope,authority,revisions,evidence:{mappingRevision:revisions.mapping,sources,aggregates:role==="TM"?agg:null}};
 }
 for(const role of ["TM","RTT","UTT"])for(const plan of [true,false])for(const cutoff of [0,1,10,31])for(const mode of ["full","stale","revision","undated","identity","missing","partial-aggregate","unverified"]){
  const f=fixture(role,plan,cutoff,mode),before=JSON.stringify(f),a=adapt(f.scope,f.authority,f.revisions,f.evidence);cases++;ck(!!a,"valid "+[role,plan,cutoff,mode]);const expected=mode==="stale"?"stale":mode==="revision"?"ambiguous":mode==="undated"?"undated":"dated";
  for(const [k,s] of Object.entries({...a.packet.series,...(plan?{planConv:a.packet.conversion}:{})})){
   eq(s.status,expected,"status");eq(s.rows.map(r=>r.code),[...f.scope.own,...f.scope.near.map(x=>x.code)],"scope");
   for(const [j,row] of s.rows.entries()){const id=mode==="identity"&&j<2?"ambiguous":mode==="missing"&&j===s.rows.length-1?"missing":"exact";eq(row.identity,id,"identity");eq(row.values,Array.from({length:k==="planConv"?1:cutoff},(_,i)=>expected!=="dated"||id!=="exact"?null:i%3===0?0:k==="sim1c"?-2:10+j),"values");}
  }
  if(role==="TM")for(const [k,r] of Object.entries(a.aggregates)){const valid=expected==="dated"&&!["partial-aggregate","unverified"].includes(mode);eq(r.state,valid?"verified":"unverified","population");if(!valid)eq(r.values,null,"withhold all");}
  const out=reconcile(f.scope,a.packet,f.authority,a.aggregates);ck(!out.sourceComplete&&!out.servingReady&&!out.payrollConfirmed,"no certification");eq(JSON.stringify(f),before,"immutable");
  const e={role,period:f.scope.period,cutoff,canPlan:plan,own:f.scope.own.map(code=>({code,label:"Demo "+code})),near:f.scope.near.map(n=>({...n,label:"Demo "+n.code})),actions:{chart:true,card:true,text:true,xlsx:true}};
  const ctx={epoch:"private-epoch",mappingRevision:f.revisions.mapping,scope:f.scope,authority:f.authority,clientScope:e};
  const integrated=await readAudit({capture:()=>()=>true,readContext:async()=>ctx,readRevisions:async()=>f.revisions,readPacket:async()=>adapt(f.scope,f.authority,f.revisions,f.evidence)});ck(!!integrated,"actual boundary");ck(!JSON.stringify(integrated).includes("private-epoch"),"redaction");
 }
 const f=fixture("TM",true,10,"full");for(const edit of [x=>x.evidence.mappingRevision="old",x=>x.evidence.sources.sim1c.rows[0].code="FOREIGN",x=>x.evidence.sources.sim1c.rows[0].values[0]="0",x=>delete x.evidence.sources.sim1c.rows[0].values[0],x=>x.evidence.sources.plan.rows[0].values[0]=-1,x=>x.evidence.sources.planConv.rows[0].values[0]=101,x=>x.evidence.aggregates.plan.coveredCodes.push("FOREIGN"),x=>x.authority.own.pop(),x=>x.evidence.sources.extra={},x=>x.evidence.sources.sim1c.extra="private"]){const a=clone(f);edit(a);eq(adapt(a.scope,a.authority,a.revisions,a.evidence),null,"malformed");}
 const a=clone(f);a.evidence.sources.sim1c.throughDay=3;const v=adapt(a.scope,a.authority,a.revisions,a.evidence);ck(v.packet.series.sim1c.rows.every(r=>r.values.slice(3).every(x=>x===null)),"future withheld");
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
