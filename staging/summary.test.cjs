'use strict';
const S=require('./summary.cjs');
async function run(){
 let n=0;const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('summary '+(n+1)+' '+JSON.stringify([a,b]));n++};
 const deny=async(...args)=>{let b=false;try{await S.read(...args)}catch{b=true}eq(b,true)};
 for(const role of ['СП','ПТТ','РТТ','УТТ','НОВИЧОК','TM','__proto__'])await deny(role,null,()=>true);
 await deny('ТМ','301',()=>true);await deny('ТМ','all',()=>true);await deny('ТМ',null,()=>false);
 const a=await S.read('ТМ',null,()=>true),r=a.tables[0].rows;eq(a.tab,'summary');eq(a.filters.map(x=>x.code),['401','402']);eq(r.length,15);eq(a.actions,{text:false,xlsx:false});eq([a.sourceComplete,a.payrollConfirmed,a.productionReady],[false,false,false]);
 eq(r[0].slice(2,9),['шт.',100,10,4,'4 / 4',10,6]);eq(r[0][9],10+6/27);eq(r[0][10],40);eq(r[5].slice(2,11),['шт.',null,null,-1,'2 / 4',null,null,null,null]);eq(r[10].slice(2,11),['шт.',null,null,3,'6 / 8',null,null,null,null]);eq(r.every(x=>x[11]===null&&x[12]===null),true);
 const one=await S.read('ТМ','402',()=>true);eq(one.tables[0].rows.length,10);eq(one.tables[0].rows.slice(0,5),r.slice(5,10));eq(one.tables[0].rows.slice(5),r.slice(10));eq(one.selection,'402');
 let calls=0;await deny('ТМ',null,()=>++calls<6);
 return n;
}
if(require.main===module)run().then(n=>console.log('PASS '+n+' synthetic summary assertions')).catch(e=>{console.error(e);process.exitCode=1});module.exports={run};
