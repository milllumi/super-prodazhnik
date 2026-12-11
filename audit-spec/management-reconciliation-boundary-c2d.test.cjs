'use strict';
const {readAudit}=require('./management-reconciliation-boundary-c2d.cjs'),client=require('./management-reconciliation-client-c2c.cjs');
async function run(){
 let checks=0,cases=0;const ck=(x,msg)=>{checks++;if(!x)throw Error(checks+" "+msg)},canon=x=>x===null||typeof x!=="object"?x:Array.isArray(x)?x.map(canon):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])),eq=(a,b,m)=>ck(JSON.stringify(canon(a))===JSON.stringify(canon(b)),m),clone=x=>JSON.parse(JSON.stringify(x));
 function fixture(role,canPlan,cutoff,mode,rights,nearEnabled){
  const own=role==="TM"?Array.from({length:11},(_,i)=>"S"+i):role==="RTT"?["A"]:["A","B"],near=role!=="TM"&&nearEnabled?[{code:"N",parent:own[0]}]:[],codes=[...own,...near.map(x=>x.code)];
  const scope={role,period:"2026-12",asOf:"2026-12-31",cutoff,own,near,canPlan},authority={role,period:scope.period,asOf:scope.asOf,own:own.slice().reverse(),canPlan,nearGrants:near.map(n=>({...n,relation:"same-address-other-brand",allowed:true}))};
  const clientScope={role,period:scope.period,cutoff,canPlan,own:own.map(code=>({code,label:"Demo "+code})),near:near.map(n=>({...n,label:"Demo "+n.code})),actions:{chart:rights,card:rights,text:rights,xlsx:rights}};
  const revisions={main:"private-main-rev",mapping:"private-map-rev"},context={epoch:"private-session-epoch",mappingRevision:revisions.mapping,scope,authority,clientScope};
  const source=(k,scalar=false)=>{const status=mode==="stale"&&["traffic","simOp","active","inactive"].includes(k)?k==="traffic"?"undated":"stale":"dated";
   return {status,period:status==="dated"?scope.period:status==="stale"?"2026-10":null,asOf:status==="dated"?scope.asOf:null,throughDay:status==="dated"?cutoff:0,revision:status==="dated"?revisions.main:null,rows:codes.map((code,j)=>({code,identity:"exact",values:Array.from({length:scalar?1:cutoff},(_,i)=>status!=="dated"||mode==="partial"&&(i+j)%3===1?null:scalar?10:i%3===0?0:k==="sim1c"?-2:5+j)}))};
  };
  const keys=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])],packet={period:scope.period,cutoff,sourceComplete:false,series:Object.fromEntries(keys.map(k=>[k,source(k)])),...(canPlan?{conversion:source("planConv",true)}:{})};
  const aggregates=role==="TM"?Object.fromEntries(["traffic",...(canPlan?["plan","planConv"]:[])].map(k=>[k,{state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null}])):null;
  return {context,revisions,envelope:{revisions,packet,aggregates}};
 }
 function provider(f,mutate=null){let valid=true,c=0,r=0,p=0;const trace=[],requests=[];
  const get=(kind,index,v)=>{trace.push(kind+index);const x=clone(v);return mutate?mutate(kind,index,x,()=>{valid=false}):x};
  return {capture:()=>()=>valid,readContext:async()=>get("context",++c,f.context),readRevisions:async()=>get("rev",++r,f.revisions),readPacket:async(s,rv)=>{requests.push([s,rv]);return get("packet",++p,f.envelope)},trace,requests,revoke:()=>{valid=false}};
 }
 for(const role of ["TM","RTT","UTT"])for(const plan of [true,false])for(const cutoff of [0,1,10,31])for(const mode of ["named","partial","stale"])for(const rights of [true,false])for(const near of [true,false]){
  const f=fixture(role,plan,cutoff,mode,rights,near),before=JSON.stringify(f),p=provider(f),out=await readAudit(p);cases++;
  ck(!!out,"accepted synthetic context "+[role,plan,cutoff,mode,rights,near]);eq(p.trace,["context1","rev1","packet1","context2","rev2","packet2","rev3","context3"],"paired reads");
  eq(p.requests,[[f.context.scope,f.revisions],[f.context.scope,f.revisions]],"exact provider request");
  ck(!!client.read(out.bundle,out.scope),"client validates");ck(out.bundle.projections.every(z=>z.auditOnly&&!z.sourceComplete&&!z.servingReady&&!z.productionReady&&!z.payrollConfirmed),"unconfirmed gates");
  eq(out.bundle.projections.map(x=>x.selection),["all",...f.context.scope.own,...f.context.scope.near.map(x=>x.code)],"exact selections");
  ck(!JSON.stringify(out).includes("private-"),"private metadata removed");eq(JSON.stringify(f),before,"input unchanged");
  for(const z of out.bundle.projections){ck(Object.hasOwn(z.selectedTotals,"plan")===plan,"plan scope");if(role==="TM")ck(z.ownLegacyReferences.traffic.basis==="withheld-unverified-aggregate","aggregate withheld");}
 }
 const f=fixture("RTT",true,10,"named",true,true);
 const deny=async(kind,index,edit,label)=>{const p=provider(f,(k,i,x,revoke)=>k===kind&&i===index?edit(x,revoke):x);eq(await readAudit(p),null,label);cases++;return p};
 const initial=[
  x=>{x.scope.role="SP";return x},x=>{x.scope.period="2027-01";return x},x=>{x.scope.cutoff=32;return x},
  x=>{x.scope.own.push("FOREIGN");return x},x=>{x.authority.own=["FOREIGN"];return x},
  x=>{x.authority.nearGrants[0].allowed=false;return x},x=>{x.authority.nearGrants[0].relation="similar-name";return x},
  x=>{x.clientScope.own[0].code="FOREIGN";return x},x=>{x.clientScope.canPlan=false;return x},x=>{x.clientScope.actions.text="true";return x},x=>{x.extra="secret";return x}
 ];
 for(const edit of initial){const p=await deny("context",1,edit,"initial rejected");eq(p.trace,["context1"],"no source read on denial")}
 for(const i of [2,3])for(const edit of [x=>{x.epoch="changed";return x},x=>{x.clientScope.actions.text=false;return x},x=>{x.mappingRevision="changed";return x},x=>{x.scope.near=[];return x}])await deny("context",i,edit,"context drift");
 for(const i of [1,2,3])for(const k of ["main","mapping"])await deny("rev",i,x=>{x[k]="new";return x},"revision drift");
 for(const i of [1,2])for(const edit of [x=>{x.revisions.main="different";return x},x=>{x.packet.series.sim1c.revision="old";return x},x=>{x.packet.series.sim1c.rows[0].code="FOREIGN";return x},x=>{x.packet.series.sim1c.rows[0].values[0]=NaN;return x},x=>{delete x.packet.series.sim1c.rows[0].values[0];return x},x=>{x.packet.sourceComplete=true;return x},x=>{x.packet.extra="private";return x},x=>{x.packet.series.sim1c.rows[0].values[0]=1;return x}])await deny("packet",i,edit,"bad packet");
 for(const [kind,n] of [["context",3],["rev",3],["packet",2]])for(let i=1;i<=n;i++){await deny(kind,i,(x,revoke)=>{revoke();return x},"revoked during read");await deny(kind,i,()=>{throw Error("private provider error")},"provider error");}
 const p=provider(f);p.revoke();eq(await readAudit(p),null,"initial revoked");eq(p.trace,[],"no reads after revocation");eq(await readAudit({}),null,"missing providers");
 const delayed=provider(f);let started,release;const ready=new Promise(r=>started=r),pending=new Promise(r=>release=r);delayed.readPacket=async()=>{started();await pending;return clone(f.envelope)};const work=readAudit(delayed);await ready;delayed.revoke();release();eq(await work,null,"pending source revoked");eq(delayed.trace,["context1","rev1"],"no later read");
 // Reject data that would otherwise disappear during snapshot normalization.
 const hidden=[
  x=>{Object.defineProperty(x,"hidden",{value:"private",enumerable:false});return x},
  x=>{x[Symbol("hidden")]="private";return x},
  x=>{Object.defineProperty(x.scope.own,"hidden",{value:"private",enumerable:false});return x},
  x=>{x.scope.own[Symbol("hidden")]="private";return x},
  x=>{Object.setPrototypeOf(x.scope.own,Object.create(Array.prototype));return x},
  x=>{Object.defineProperty(x.scope,"role",{value:x.scope.role,enumerable:false});return x}
 ];
 for(const edit of hidden){const p=await deny("context",1,edit,"hidden context rejected");eq(p.trace,["context1"],"no source on hidden context")}
 for(const i of [1,2])for(const edit of [x=>{Object.defineProperty(x.packet.series.sim1c.rows[0],"hidden",{value:1});return x},x=>{x.packet.series.sim1c.rows[0].values[Symbol("hidden")]=1;return x},x=>{Object.defineProperty(x.packet.series.sim1c.rows[0].values,"hidden",{value:1});return x}])await deny("packet",i,edit,"hidden packet rejected");
 const reordered=provider(f,(k,i,x)=>i===2?canon(x):x);ck(!!await readAudit(reordered),"object key order is irrelevant");
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
