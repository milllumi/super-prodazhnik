'use strict';
const M=require('./month.cjs'),Kernel=require('../audit-spec/management-month-b2a.cjs');
async function run(){
 let n=0,cases=0;const eq=(a,b)=>{n++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('assert '+n+' '+JSON.stringify([a,b]))};
 const rejects=async fn=>{let b=false;try{await fn()}catch{b=true}eq(b,true)},live=()=>true;
 for(const [j,id] of ['phones','acc','serv','sim','ins'].entries()){
  cases++;const v=await M.read('ТМ',null,id,live);eq(v.filters.map(z=>z.code),[null,'201','202','203']);eq(v.rows.map(z=>z.metric.observedSubtotal),[0,-(j+1),null]);eq(v.territoryTotal.monthly,null);eq(v.territoryTotal.plannedSubtotal,100*(j+1));eq(v.territoryTotal.observedSubtotal,-(j+1));eq(v.territoryTotal.unknownCells,10);eq(v.territoryTotal.fact,null);eq(v.territoryTotal.pct,null);eq(v.territoryTotal.forecast,null);eq(v.unit,id==='sim'?'шт.':'₽');eq(v.rights,{text:false,xlsx:false,png:false});eq(v.productionReady,false);eq(v.payrollConfirmed,false);
  eq(v.rows.map(r=>r.metric.monthly),[0,100*(j+1),null]);
  eq(v.rows.map(r=>r.metric.planStates.conflict),[0,0,1]);
  eq(v.rows[0].metric.planComplete,true);eq(v.rows[2].metric.planComplete,false);
  eq(JSON.stringify(v).includes('fixture-main'),false);
  eq(JSON.stringify(v).includes('fixture-mapping'),false);
  for(const [i,code] of ['201','202','203'].entries()){const x=await M.read('ТМ',code,id,live);eq(x.rows.map(z=>z.code),[code]);eq(x.selectedTotal.observedSubtotal,[0,-(j+1),null][i]);eq(x.territoryTotal,v.territoryTotal)}
 }
 for(const role of ['РТТ','УТТ','СП','ПТТ','НОВИЧОК']){cases++;await rejects(()=>M.read(role,null,'phones',live))}
 for(const [selection,metric] of [['001','phones'],['fixture-a','phones'],['Демо ТМ А','phones'],[null,'other'],[{},'phones']]){cases++;await rejects(()=>M.read('ТМ',selection,metric,live))}
 cases++;await rejects(()=>M.read('ТМ',null,'phones',()=>false));let calls=0;await rejects(()=>M.read('ТМ',null,'phones',()=>++calls<8));
 for(const cutoff of [2,3,4]){
   cases++;let reads=0;
   await rejects(()=>M.read('ТМ',null,'phones',()=>++reads!==cutoff));
   eq(reads,cutoff);
 }
 return {checks:n,cases,kernel:Kernel.run()};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1});
module.exports={run};
