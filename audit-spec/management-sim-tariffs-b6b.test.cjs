'use strict';
const {simTariffs}=require('./management-sim-tariffs-b6b.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(role,n){
 const shops=Array.from({length:n},(_,i)=>({name:'Демо '+i,code:'S'+i,brand:'т2'})),scope={period:'2026-12',role,shops,ownerTag:'DEMO',canSim:true};
 const tariffs=[{product:'A',group:'Premium'},{product:'B',group:'High Bundle++'},{product:'C',group:'Premium'},{product:'C',group:'Other'},{product:'D',group:null},{product:'E',group:'Other'},{product:'E',group:'Other'},{product:'F',group:'Other'}],exclusions=[{product:'B',flag:1},{product:'E',flag:null},{product:'F',flag:0},{product:'F',flag:1}];
 const rows=shops.flatMap((s,i)=>['A','B','C','D','E','F','G'].flatMap((product,j)=>[1,2,4,10].map((day,k)=>({shop:s.code,ownerTag:'DEMO',day,product,quantity:[0,-2,3,1][(i+j+k)%4]}))));
 return {scope,p:{period:scope.period,day:10,asOf:'10.12.2026',sourceComplete:false,rows,tariffs,exclusions}};
}
function run(){
 let assertions=0,cases=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(assertions+1)+': '+label);assertions++;},sum=a=>a.length?a.reduce((s,x)=>s+x,0):null;
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,n);
 for(const selection of [null,...f.scope.shops.map(x=>x.code)]){
 const v=simTariffs(f.p,f.scope,{selection}),rows=f.p.rows.filter(r=>selection===null||r.shop===selection);cases++;
 ck(v&&v.groups.length===5&&v.rows.length===(selection===null?n:1),'groups and salons');
 ck(v.filters.length===n&&!v.sourceComplete&&!v.servingReady&&!v.productionReady&&!v.payrollConfirmed,'scope gates');
 const pop={eligible:['A','C','D','G'],excluded:['B'],blank:['E'],conflict:['F']};
 for(const [k,keys] of Object.entries(pop))ck(v.population[k]===rows.filter(r=>keys.includes(r.product)).length,'population '+k);
 ck(v.diagnostics.tariffConflict===rows.filter(r=>r.product==='C').length&&v.diagnostics.unmapped===rows.filter(r=>['D','G'].includes(r.product)).length,'mapping diagnostics');
 ck(v.diagnostics.exclusionConflict===v.population.conflict,'exclusion diagnostic');
 const products=g=>g.state==='conflict'?['C']:g.state==='unmapped'?['D','G']:g.label==='Premium'?['A']:g.label==='High Bundle++'?['B']:['E','F'];
 const eligible=r=>pop.eligible.includes(r.product),daily=r=>eligible(r)||pop.excluded.includes(r.product);
 for(const g of v.groups){
 const rr=rows.filter(r=>products(g).includes(r.product));
 ck(g.observed===sum(rr.filter(eligible).map(r=>r.quantity))&&g.dailySubtotal===sum(rr.filter(daily).map(r=>r.quantity)),'distinct totals');
 ck(g.share===null&&g.fact===null,'no false share');
 for(let i=0;i<10;i++)ck(g.daily[i]===sum(rr.filter(r=>daily(r)&&r.day===i+1).map(r=>r.quantity)),'daily signed cells');
 for(const sh of v.rows){const cell=sh.cells.find(x=>x.id===g.id);ck(cell.observed===sum(rr.filter(r=>eligible(r)&&r.shop===sh.shop.code).map(r=>r.quantity))&&cell.share===null,'salon cell');}
 }
 ck(v.observedSubtotal===sum(rows.filter(eligible).map(r=>r.quantity))&&v.dailySubtotal===sum(rows.filter(daily).map(r=>r.quantity)),'totals');
 }
 ck(simTariffs(f.p,{...f.scope,canSim:false},{selection:null})===null,'denied');
 ck(simTariffs(f.p,f.scope,{selection:'foreign'})===null,'foreign filter');
 }
 const f=fixture('ТМ',11),q={selection:null};
 for(const mutate of [x=>x.sourceComplete=true,x=>x.rows[0].ownerTag='foreign',x=>x.rows[0].shop='foreign',x=>x.rows[0].day=11,x=>x.rows[0].quantity=NaN,x=>x.exclusions[0].flag=2,x=>delete x.tariffs[0],x=>x.tariffs[0].group='']){
 const x=clone(f.p);mutate(x);ck(simTariffs(x,f.scope,q)===null,'invalid packet');
 }
 const z=simTariffs({...f.p,rows:[]},f.scope,q);ck(z.rows.length===11&&z.groups.length===0&&z.observedSubtotal===null&&z.dailySubtotal===null,'empty not zero');
 return {assertions,cases};
}
module.exports={run};
if(require.main===module)console.log(run());
