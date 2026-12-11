'use strict';
const client=require('./management-reconciliation-client-c2c.cjs');
const {reconcile}=require('./management-reconciliation-refs-c2a.cjs');
function test(client,reconcile){
 let checks=0;const eq=(a,b)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error("check "+checks+" "+JSON.stringify([a,b]).slice(0,250));},clone=x=>JSON.parse(JSON.stringify(x));
 function fixture(role,canPlan,cutoff,mode,seed,actions={chart:true,card:true,text:true,xlsx:true}){
  const own=[{code:"A",label:"Тест А"},{code:"B",label:"Тест Б"}],near=role==="TM"?[]:[{code:"C",label:"Тест В",parent:"A"}];
  const e={role,period:"2026-12",cutoff,canPlan,own,near,actions};
  const s={role,period:e.period,asOf:"2026-12-11",cutoff,canPlan,own:own.map(x=>x.code),near:near.map(({code,parent})=>({code,parent}))};
  const auth={role,period:s.period,asOf:s.asOf,own:s.own,canPlan,nearGrants:s.near.map(x=>({...x,relation:"same-address-other-brand",allowed:true}))};
  const codes=[...s.own,...s.near.map(x=>x.code)];
  const source=(k,scalar=false)=>{const status=mode==="stale"&&["traffic","simOp","inactive","active","planConv"].includes(k)?k==="traffic"||scalar?"undated":"stale":"dated";return {status,period:status==="dated"?s.period:status==="stale"?"2026-10":null,asOf:status==="dated"?s.asOf:null,throughDay:status==="dated"?cutoff:0,revision:"private-test-revision",rows:codes.map((code,j)=>({code,identity:"exact",values:Array.from({length:scalar?1:cutoff},(_,i)=>status!=="dated"?null:mode==="partial"&&(i+j+seed)%4===0?null:scalar?seed%2===0?0:10: k==="traffic"?10+j: k==="sim1c"?(i+seed)%3===0?0:2+j:k==="plan"?4+j:k==="active"?3:k==="inactive"?0:5)}))}};
  const fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])],packet={period:s.period,cutoff,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,source(k)])),...(canPlan?{conversion:source("planConv",true)}:{})};
  const agg=k=>mode==="stale"||mode==="partial"?{state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null}:{state:mode==="named"?"verified":"absent",period:s.period,asOf:s.asOf,revision:"private-test-revision",coveredCodes:s.own,values:mode==="named"?Array.from({length:k==="planConv"?1:cutoff},(_,i)=>k==="planConv"?5:k==="traffic"?21:i===0?null:11):null};
  const a=role==="TM"?Object.fromEntries(["traffic",...(canPlan?["plan","planConv"]:[])].map(k=>[k,agg(k)])):null;
  const bundle={format:"reconciliation-audit-bundle-v1",projections:["all",...codes].map(k=>reconcile(s,packet,auth,a,k))};
  return {e,bundle};
 }
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,7,10,11])for(const mode of ["named","absent","partial","stale"])for(let seed=0;seed<4;seed++){
  const {e,bundle}=fixture(role,canPlan,cutoff,mode,seed),before=JSON.stringify([e,bundle]);
  eq(!!client.read(bundle,e),true);
  for(const p of bundle.projections){
   const v=client.view(bundle,e,p.selection);eq(!!v,true);eq(v.selection,p.selection);eq(v.days.length,cutoff);eq(v.actions,e.actions);eq(v.sourceComplete,false);eq(v.payrollConfirmed,false);eq(v.ownTotals,p.ownTotals);eq(v.ownLegacyReferences,p.ownLegacyReferences);eq(v.filters.length,bundle.projections.length);eq(JSON.stringify(v).includes("private-test-revision"),false);
   eq(Object.hasOwn(v.series,"plan"),canPlan);eq(Object.hasOwn(v.month,"planConv"),canPlan);
   for(const k of Object.keys(v.series))for(let i=0;i<cutoff;i++){const m=p.selectedTotals[k].days[i];eq(v.series[k][i].observedSubtotal,m.observedSubtotal);eq(v.series[k][i].unknown,m.unknown);eq(v.series[k][i].confirmed,null);eq(v.series[k][i].value,p.selectedLegacyReferences[k]?p.selectedLegacyReferences[k].value[i]:m.observedSubtotal);}
   for(let i=0;i<cutoff;i++){
    const a=v.series.sim1c[i],t=v.series.traffic[i];eq(v.derived.conversion[i],a.unknown===0&&t.unknown===0&&a.value!==null&&t.value>0?a.value/t.value*100:null);
    const ac=v.series.active[i].value,ina=v.series.inactive[i].value;eq(v.derived.operatorTotal[i],ac!==null||ina!==null?(ac??0)+(ina??0):v.series.simOp[i].value);
    if(canPlan){const plan=v.series.plan[i],pc=v.month.planConv;eq(v.derived.trafficPlan[i],plan.unknown===0&&plan.value!==null&&pc>0?plan.value/pc*100:null);}
   }
   if(mode==="stale"){eq(v.alert.hits.length,0);eq(v.alert.state,"unknown");eq(v.month.conversion,null);eq(v.month.operatorTotal,null);}
   eq(v.alert.hits.some(h=>e.near.some(x=>x.code===h.code)),false);
   for(const panel of ["main","operator","alert"]){
    const m=client.exportModel(bundle,e,p.selection,panel,"xlsx"),txt=client.exportText(bundle,e,p.selection,panel);eq(!!m,true);eq(typeof txt,"string");eq(txt.includes("private-test-revision"),false);eq(m.table.rows.every(r=>r.length===m.table.headers.length),true);eq(m.summary.rows.every(r=>r.length===m.summary.headers.length),true);
    if(panel!=="alert"){eq(m.chart.rows.length,cutoff);eq(m.chart.rows.every(r=>r.length===m.chart.headers.length),true);for(let i=0;i<cutoff;i++){eq(m.chart.rows[i][0],v.days[i]);eq(m.table.rows.filter(r=>r[0]===v.days[i]).map(r=>r[2]),m.chart.rows[i].slice(1));}}
    if(!canPlan){eq(txt.includes("План SIM"),false);eq(txt.includes("План конверсии"),false);}
    if(panel==="alert"){eq(m.table.rows.length,v.alert.hits.length);eq(m.context.includes("Область: own-total"),true);eq(client.exportModel(bundle,e,p.selection,panel,"chart"),null);}
   }
  }
  eq(JSON.stringify([e,bundle]),before);
 }
 const t=fixture("TM",true,10,"named",1),l=fixture("UTT",true,10,"absent",1);
 const reject=(base,mut)=>{const {bundle,e}=clone(base);mut(bundle,e);eq(client.view(bundle,e),null);eq(client.exportText(bundle,e,"all","main"),null);};
 reject(t,(b)=>b.projections.pop());reject(t,b=>b.projections.push(b.projections[0]));reject(t,b=>b.projections[1].selection="foreign");reject(t,b=>b.projections[0].ownCodes.reverse());
 reject(t,b=>b.projections[0].servingReady=true);reject(t,b=>b.projections[1].sourceComplete=true);reject(t,b=>b.projections[0].extra="secret");
 reject(t,b=>b.projections[1].selectedTotals.sim1c.days[0].confirmed=0);reject(t,b=>b.projections[1].selectedTotals.sim1c.days[0].observed=2);
 reject(t,b=>b.projections[0].ownTotals.sim1c.days[0].observedSubtotal=987);
 reject(t,b=>delete b.projections[0].selectedTotals.sim1c.days[0]);reject(t,b=>b.projections[1].selectedLegacyReferences.planConv.basis="weighted-observed-traffic");
 reject(t,(b,e)=>e.canPlan=false);reject(t,(b,e)=>e.own.push({code:"X",label:"X"}));reject(l,(b,e)=>e.near=[]);reject(l,(b,e)=>e.near[0].parent="B");
 reject(l,b=>b.projections[3].selectionKind="own-shop");reject(l,b=>b.projections[3].selectedTotals.traffic.sourceStatus="stale");
 reject(t,b=>b.projections[0].ownLegacyReferences.traffic.basis="withheld-unverified-aggregate");
 const denied=fixture("RTT",true,10,"absent",1,{chart:false,card:false,text:false,xlsx:false});
 for(const k of ["chart","card","text","xlsx"])eq(client.exportModel(denied.bundle,denied.e,"all","main",k),null);
 eq(client.view(t.bundle,t.e,"X"),null);eq(client.exportModel(t.bundle,t.e,"all","bad","text"),null);
 const injected=fixture("RTT",true,10,"absent",0);injected.e.own[0].label="=TEST()";const txt=client.exportText(injected.bundle,injected.e,"A","alert");eq(txt.includes("'=TEST()"),true);
 return checks;
}
console.log('PASS '+test(client,reconcile)+' assertions');
