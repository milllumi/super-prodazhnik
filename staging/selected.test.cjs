'use strict';
const Selected=require('./selected.cjs');
async function run(){
 let n=0;const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('selected '+(n+1)+' '+JSON.stringify([a,b]));n++};
 const deny=async (...args)=>{let denied=false;try{await Selected.read(...args)}catch{denied=true}eq(denied,true)};
 for(const role of ['СП','ПТТ','РТТ','УТТ','НОВИЧОК']){await deny(role,'sales',null,()=>true);await deny(role,'sim',null,()=>true)}
 const s=await Selected.read('ТМ','sales',null,()=>true);eq(s.tables.length,11);eq(s.filters.map(x=>x.code),['301','302']);eq(s.tables[0].rows.map(x=>x[1]),[0,-100,-100]);eq(s.tables[0].rows.every(x=>x[4]===null&&x[5]===null&&x[6]===null),true);eq(s.tables[1].rows[1][1],null);eq(s.actions,{text:false,xlsx:false});eq(s.payrollConfirmed,false);
 const single=await Selected.read('ТМ','sales','301',()=>true);eq(single.tables[0].rows.map(x=>x[1]),[0,0]);eq(single.selection,'301');
 const sim=await Selected.read('ТМ','sim',null,()=>true);eq(sim.tables.length,5);eq(sim.tables[0].rows.map(x=>x.at(-2)),[2,-1]);eq(sim.tables[3].rows.at(-1)[1],1);eq(sim.tables[2].rows.every(x=>x[4]===null&&x[5]===null),true);eq(sim.tables[4].rows.find(x=>x[0]==='excluded')[1],2);eq(sim.tables[4].rows.find(x=>x[0]==='blank')[1],1);
 const simOne=await Selected.read('ТМ','sim','302',()=>true);eq(simOne.tables[0].rows.length,1);eq(simOne.tables[0].rows[0][0],'Демо отчёт Б');eq(simOne.actions,{text:false,xlsx:false});
 await deny('ТМ','recon',null,()=>true);await deny('ТМ','sales','201',()=>true);await deny('ТМ','sim','001',()=>true);await deny('ТМ','sales',null,()=>false);
 let calls=0;await deny('ТМ','sales',null,()=>++calls<7);
 return n;
}
if(require.main===module)run().then(n=>console.log('PASS '+n+' selected report staging assertions')).catch(e=>{console.error(e);process.exitCode=1});
module.exports={run};
