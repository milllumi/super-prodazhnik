'use strict';
const B=require('./reconciliation.cjs');
async function run(){
 let checks=0;const eq=(a,b)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('check '+checks+' '+JSON.stringify([a,b]))};
 const rejects=async fn=>{let denied=false;try{await fn()}catch{denied=true}eq(denied,true)};
 for(const role of ['РТТ','УТТ']){
 const all=await B.read(role,'all',()=>true),codes=role==='РТТ'?['001']:['002','003'];
 eq(all.format,'staging-reconciliation-v1');eq(all.filters.map(s=>s.code),['all',...codes]);eq(all.days.length,4);eq(all.series.sim1c[1].value,null);eq(all.series.traffic[3].value,null);eq(all.month.operatorTotal,null);eq(all.month.conversion,null);eq(all.auditOnly,true);eq(all.productionReady,false);eq(all.payrollConfirmed,false);eq(Object.values(all.actions).every(x=>x===false),true);eq(Object.hasOwn(all,'ownLegacyReferences'),false);eq(Object.hasOwn(all,'token'),false);eq(all.notice.includes('Синтетический'),true);
 for(const code of codes){const v=await B.read(role,code,()=>true);eq(v.selection,code);eq(v.filters.map(s=>s.code),['all',...codes]);eq(v.series.sim1c[0].value,code==='001'?0:code==='002'?2:1)}
 await rejects(()=>B.read(role,role==='РТТ'?'002':'001',()=>true));await rejects(()=>B.read(role,'all',()=>false));let calls=0;await rejects(()=>B.read(role,'all',()=>++calls<6));await rejects(()=>B.read(role,{code:'001'},()=>true));
 }
 for(const role of ['СП','ПТТ','ТМ','НОВИЧОК','__proto__','']){eq(B.permitted(role),false);await rejects(()=>B.read(role,'all',()=>true))}
 const v=await B.read('РТТ','001',()=>true);eq(v.derived.conversion,[0,null,20,null]);eq(v.series.sim1c[0].value,0);eq(v.series.sim1c[1].value,null);
 return checks;
}
if(require.main===module)run().then(n=>console.log('PASS '+n+' staging reconciliation assertions')).catch(e=>{console.error(e);process.exitCode=1});
module.exports={run};
