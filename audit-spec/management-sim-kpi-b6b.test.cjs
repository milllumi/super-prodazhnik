'use strict';
const {tariffKpi}=require('./management-sim-kpi-b6b.cjs');
const {simTariffs}=require('./management-sim-tariffs-b6b.cjs');
const sum=a=>a.length?a.reduce((s,x)=>s+x,0):null;
function run(legacy){
 let assertions=0,cases=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(assertions+1)+': '+label);assertions++;};
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const shops=Array.from({length:n},(_,i)=>({name:'Демо '+i,code:'S'+i,brand:'т2'})),scope={period:'2026-12',role,shops,ownerTag:legacy.ownerTag,canSim:true};
 const products=['A','B','C','D','E','F','X 1 2 3 4 5 6 7 "БАРАКАТ"','Y 1 2 3 4 5 6 7 "БАРАКАТ"','Z 1 2 3 4 5 6 7 баракат'];
 const tariffs=products.slice(0,6).map((product,i)=>({product,group:['High Bundle ++ ТП','Premium','High Bundle + ТП','Премиум','Premium','Other'][i]}));tariffs.push({product:'E',group:'Other'});
 const exclusions=[{product:'B',flag:1},{product:'D',flag:null},{product:products[7],flag:1}];
 const rows=shops.flatMap((s,i)=>products.flatMap((product,j)=>[1,2,4,10].map((day,k)=>({shop:s.code,ownerTag:legacy.ownerTag,day,product,quantity:[0,-2,3,1][(i+j+k)%4]}))));
 const p={period:scope.period,day:10,asOf:'10.12.2026',sourceComplete:false,rows,tariffs,exclusions};
 for(const selection of [null,...shops.map(s=>s.code)]){
 const q={selection},v=tariffKpi(p,scope,q),base=simTariffs(p,scope,q),rr=rows.filter(r=>selection===null||r.shop===selection);cases++;
 ck(v&&v.kpi.denominator===base.observedSubtotal&&!v.kpi.shareConfirmed,'same denominator');
 ck(v.kpi.overall.highBundlePlusPlus.observed===sum(rr.filter(r=>r.product==='A').map(r=>r.quantity)),'exact HB++ not HB+');
 ck(v.kpi.overall.premium.observed===null&&v.kpi.overall.premium.mappedGroups===2,'excluded/blank/conflict not eligible');
 ck(Object.values(v.kpi.overall).every(x=>x.share===null&&x.fact===null),'no share');
 const bar=rr.filter(r=>legacy.flags({n:r.product,tm:r.ownerTag,g:'Сим-карты'},{}).barakat);
 ck(v.barakat.observed===sum(bar.map(r=>r.quantity)),'actual legacy Barakat predicate');
 for(let i=1;i<=10;i++)ck(v.barakat.daily[i-1]===sum(bar.filter(r=>r.day===i).map(r=>r.quantity)),'daily Barakat');
 for(const sh of v.barakat.rows)ck(sh.observed===sum(bar.filter(r=>r.shop===sh.shop.code).map(r=>r.quantity))&&sh.fact===null,'scoped Barakat');
 for(const sh of v.kpi.bySalon)ck(sh.kpi.highBundlePlusPlus.observed===sum(rr.filter(r=>r.shop===sh.shop.code&&r.product==='A').map(r=>r.quantity))&&sh.kpi.premium.share===null,'salon KPI');
 }
 ck(tariffKpi(p,{...scope,canSim:false},{selection:null})===null,'denied');
 const absent=tariffKpi({...p,rows:rows.filter(r=>r.product==='A')},scope,{selection:null});
 ck(absent.kpi.overall.premium.mappedGroups===0&&absent.kpi.overall.premium.observed===null&&absent.barakat.observed===null,'absent not zero');
 }
 return {assertions,cases};
}
module.exports={run};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const legacy=Function(fs.readFileSync(path.resolve(__dirname,'../Code.gs'),'utf8')+'\nreturn {ownerTag:RAW_.TM,flags:saleFlags_};')();
 console.log(run(legacy));
}
