const fs=require('node:fs');const path=require('node:path');const {reconcile}=require('./management-reconciliation-refs-c2a.cjs');
function testReferences(run,legacy){
  let count=0;const eq=(a,b)=>{count++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error("assert "+count+" "+JSON.stringify([a,b]));};const rejects=f=>{count++;let rejected=false;try{f()}catch{rejected=true}if(!rejected)throw Error("expected rejection "+count);};
  const clone=x=>JSON.parse(JSON.stringify(x));
  const make=(role,canPlan,cutoff,mode,seed)=>{
    const scope={role,period:"2026-12",asOf:"2026-12-11",cutoff,own:["A","B"],near:role==="TM"?[]:[{code:"C",parent:"A"}],canPlan};
    const authority={role,period:scope.period,asOf:scope.asOf,own:["B","A"],canPlan,nearGrants:scope.near.map(x=>({...x,relation:"same-address-other-brand",allowed:true}))};
    const codes=[...scope.own,...scope.near.map(n=>n.code)],fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])];
    const source=(scalar=false)=>({period:scope.period,asOf:scope.asOf,throughDay:cutoff,revision:"fixture-private",status:"dated",rows:codes.map((code,j)=>({code,identity:"exact",values:Array.from({length:scalar?1:cutoff},(_,i)=>(i+j+seed)%4===0?null:(i+j+seed)%4===1?0:(j+1)*5+i)}))});
    const packet={period:scope.period,cutoff,sourceComplete:false,series:Object.fromEntries(fields.map(f=>[f,source()])),...(canPlan?{conversion:source(true)}:{})};
    const aggregate=(scalar=false)=>mode==="unverified"?{state:mode,period:null,asOf:null,revision:null,coveredCodes:null,values:null}:{state:mode,period:scope.period,asOf:scope.asOf,revision:"fixture-private",coveredCodes:["B","A"],values:mode==="absent"?null:Array.from({length:scalar?1:cutoff},(_,i)=>(i+seed)%3===0?null:(i+seed)%3===1?0:42)};
    const aggregates=role==="TM"?{traffic:aggregate(),...(canPlan?{plan:aggregate(),planConv:aggregate(true)}:{})}:null;
    return {scope,packet,authority,aggregates};
  };
  for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,3,10,11])for(const mode of role==="TM"?["verified","absent","unverified"]:["absent"])for(let seed=0;seed<8;seed++){
    const {scope,packet,authority,aggregates}=make(role,canPlan,cutoff,mode,seed),before=JSON.stringify([scope,packet,authority,aggregates]);
    const old=mode==="unverified"?null:legacy(scope,packet,aggregates);
    const fields=["traffic",...(canPlan?["plan","planConv"]:[])];
    for(const selection of ["all",...scope.own,...scope.near.map(x=>x.code)]){
      const p=run(scope,packet,authority,aggregates,selection);
      eq(p.servingReady,false);eq(p.productionReady,false);eq(p.sourceComplete,false);eq(p.payrollConfirmed,false);
      eq(Object.keys(p.ownLegacyReferences),fields);eq(Object.keys(p.selectedLegacyReferences),fields);
      eq(JSON.stringify(p).includes("fixture-private"),false);
      for(const f of fields){
        eq(p.ownLegacyReferences[f].confirmed,null);eq(p.selectedLegacyReferences[f].confirmed,null);
        if(old){const option=old.options.find(x=>x.key===selection);const all=old.options[0];eq(p.ownLegacyReferences[f].value,all.series[f]);eq(p.selectedLegacyReferences[f].value,option.series[f]);}
        else {eq(p.ownLegacyReferences[f].basis,"withheld-unverified-aggregate");eq(p.ownLegacyReferences[f].value,f==="planConv"?null:Array(cutoff).fill(null));}
      }
    }
    eq(JSON.stringify([scope,packet,authority,aggregates]),before);
  }
  const tm=make("TM",true,10,"verified",2),local=make("UTT",true,10,"absent",2);
  const mutate=(base,fn)=>{const a=clone(base);fn(a);rejects(()=>run(a.scope,a.packet,a.authority,a.aggregates));};
  mutate(tm,x=>x.aggregates.traffic.coveredCodes=["A","X"]);
  mutate(tm,x=>x.aggregates.traffic.coveredCodes=["A","A"]);
  mutate(tm,x=>x.aggregates.traffic.revision="other");
  mutate(tm,x=>x.aggregates.traffic.period="2026-10");
  mutate(tm,x=>x.aggregates.traffic.asOf="2026-12-10");
  mutate(tm,x=>x.aggregates.traffic.values[0]=-1);
  mutate(tm,x=>x.aggregates.planConv.values[0]=101);
  mutate(tm,x=>delete x.aggregates.traffic.values[0]);
  mutate(tm,x=>x.aggregates.traffic.state="absent");
  mutate(tm,x=>x.aggregates.traffic.state="unverified");
  mutate(tm,x=>x.authority.own=["A","X"]);
  mutate(tm,x=>x.authority.canPlan=false);
  mutate(local,x=>x.authority.nearGrants=[]);
  mutate(local,x=>x.authority.nearGrants[0].allowed=false);
  mutate(local,x=>x.authority.nearGrants[0].relation="nearby-address");
  mutate(local,x=>x.authority.nearGrants[0].parent="B");
  mutate(local,x=>x.authority.nearGrants[0].code="X");
  mutate(local,x=>x.aggregates={traffic:null});
  mutate(local,x=>delete x.packet.series.traffic.rows[0].values[0]);
  mutate(local,x=>delete x.packet.series.traffic.rows[0]);
  rejects(()=>run(local.scope,local.packet,local.authority,null,"X"));
  return count;
}
function legacyHarness(recon,scope,packet,aggregates){
  const k="manager",names=scope.own,all=[...names,...scope.near.map(n=>n.code)],map=f=>Object.fromEntries(packet.series[f]?.rows.map(r=>[r.code,r.values])||[]);
  const traffic=map("traffic"),plan=map("plan"),conv=Object.fromEntries(packet.conversion?.rows.map(r=>[r.code,r.values[0]])||[]);
  if(aggregates?.traffic.state==="verified")traffic[k]=aggregates.traffic.values;
  if(aggregates?.plan?.state==="verified")plan[k]=aggregates.plan.values;
  if(aggregates?.planConv?.state==="verified")conv[k]=aggregates.planConv.values[0];
  const salons=Object.fromEntries(all.map(c=>[c,{sim:{days:map("sim1c")[c].map((v,i)=>({d:(i+1)+".12.2026",v}))}}]));
  const env={kpiShops_:()=>({k:names}),readAccess_:()=>[],readSchedule_:()=>({cal:{dim:31,today:scope.cutoff+1,month:12,year:2026}}),readSalonSheet_:()=>({salons}),readTrafficByName_:()=>traffic,readGoals_:()=>({plan,conv}),readOperator_:()=>({simOp:map("simOp"),inactive:map("inactive"),active:map("active"),any:true,stale:false}),norm_:x=>String(x),dateParts_:x=>({d:Number(x.split(".")[0])}),nearSalons_:()=>({groups:scope.near.map(n=>({salon:n.parent,near:[{name:n.code}]}))})};
  return recon(env,{key:"k",name:"manager",roleTitle:scope.role==="TM"?"ТМ":scope.role});
}
const src=fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8');const start=src.indexOf('function reconBuild_('),end=src.indexOf('\n/* ----------',start);if(start<0||end<0)throw Error('legacy function boundary');const createLegacy=code=>new Function("env","u",`const {kpiShops_,readAccess_,readSchedule_,readSalonSheet_,readTrafficByName_,readGoals_,readOperator_,norm_,dateParts_,nearSalons_}=env;${code};return reconBuild_({},u);`);
console.log('PASS '+testReferences(reconcile,(...a)=>legacyHarness(createLegacy(src.slice(start,end)),...a))+' assertions');
