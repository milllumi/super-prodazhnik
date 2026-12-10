'use strict';
const client=require('./management-analytics-secondary-b6c.cjs'),staff=require('./management-staff-contribution-b6b.cjs'),sim=require('./management-sim-kpi-b6b.cjs');
function run(client,staff,sim){
 let checks=0,cases=0;const ck=(ok,msg)=>{checks++;if(!ok)throw Error(checks+' '+msg);},clone=x=>JSON.parse(JSON.stringify(x));
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const day of [1,10,31])for(let seed=0;seed<6;seed++){
 const shops=Array.from({length:n},(_,i)=>({name:'Демо '+i,code:'S'+i,brand:'т2'})),asOf=String(day).padStart(2,'0')+'.12.2026',base={period:'2026-12',role,shops},source={period:base.period,day,asOf,sourceComplete:false},roster=shops.flatMap(x=>['Демо Один','Демо Два'].map(name=>({name,shop:x.code}))),products=['A','B','C','D','E','F','X 1 2 3 4 5 6 7 "БАРАКАТ"','Y 1 2 3 4 5 6 7 "БАРАКАТ"'],tariffs=products.slice(0,6).map((product,i)=>({product,group:['High Bundle ++ ТП','Premium','High Bundle + ТП','Премиум','Premium','Other'][i]}));tariffs.push({product:'E',group:'Other'});
 const exclusions=[{product:'B',flag:1},{product:'D',flag:null},{product:products[7],flag:1},{product:'F',flag:0},{product:'F',flag:1}];
 const sr=shops.flatMap((x,i)=>['Демо Один','Демо Два','Не найден'].flatMap((name,j)=>['phones','acc','serv','sim','ins'].filter((_,k)=>(i+j+k+seed)%5!==0).map((metric,k)=>({name,shop:x.code,ownerTag:'owner',day,metric,value:seed-i-j-k}))));
 const rr=shops.flatMap((x,i)=>products.flatMap((product,j)=>[1,day].map((d,k)=>({shop:x.code,ownerTag:'owner',day:d,product,quantity:[0,-2,3,1][(i+j+k+seed)%4]}))));
 for(const selection of [null,...shops.map(x=>x.code)]){
 const q={selection},ss={...base,asOf,canStaff:true,staff:roster.filter(x=>selection===null||x.shop===selection)},ts={...base,asOf,canSim:true};
 const v=staff.staffContribution({...source,roster,rows:sr},{...base,ownerTag:'owner',canStaff:true},q),w=sim.tariffKpi({...source,rows:rr,tariffs,exclusions},{...base,ownerTag:'owner',canSim:true},q);cases++;
 ck(!!v&&!!w,'producer');const a=client.readStaff(v,ss,q),b=client.readSim(w,ts,q);ck(!!a,'staff accepted');ck(!!b,'sim accepted');ck(JSON.stringify(a)===JSON.stringify(v)&&a!==v,'staff copy');ck(JSON.stringify(b)===JSON.stringify(w)&&b!==w,'sim copy');
 for(const mutate of [x=>x.rows[0].name='Чужой',x=>x.rows[0].shop='X',x=>x.rows.push(x.rows[0]),x=>x.rows[0].fact=0,x=>x.rows[0].shares={},x=>x.rows[0].observed.phones=99999,x=>x.salons[0].observed.sim=99999,x=>x.legacyComparison.state='confirmed',x=>x.rawRows=[],x=>x.asOf='02.12.2026',x=>delete x.rows[0]]){const z=clone(v);mutate(z);ck(client.readStaff(z,ss,q)===null,'staff tamper');}
 for(const mutate of [x=>x.groups[0].daily[0]=99999,x=>x.groups[0].share=1,x=>x.rows[0].cells[0].observed=99999,x=>x.kpi.overall.highBundlePlusPlus.observed=99999,x=>x.kpi.overall.premium.mappedGroups=99999,x=>x.kpi.shareConfirmed=true,x=>x.barakat.daily[0]=99999,x=>x.barakat.rows[0].shop.code='X',x=>x.population.conflict=99999,x=>x.diagnostics.exclusionConflict=99999,x=>x.groups.push(x.groups[0]),x=>x.rows[0].rawRows=[],x=>x.observedSubtotal=99999,x=>delete x.groups[0]]){const z=clone(w);mutate(z);ck(client.readSim(z,ts,q)===null,'sim tamper');}
 ck(client.readStaff(v,{...ss,canStaff:false},q)===null,'staff rights');ck(client.readSim(w,{...ts,canSim:false},q)===null,'sim rights');ck(client.readStaff(v,{...ss,staff:[]},q)===null,'staff scope');ck(client.readStaff(v,{...ss,asOf:'02.12.2026'},q)===null,'staff stale');ck(client.readSim(w,{...ts,asOf:'02.12.2026'},q)===null,'sim stale');ck(client.readSim(w,ts,{selection:'X'})===null,'sim foreign');
 const empty=sim.tariffKpi({...source,rows:[],tariffs,exclusions},{...base,ownerTag:'owner',canSim:true},q);ck(client.readSim(empty,ts,q)?.observedSubtotal===null,'empty sim');const e=staff.staffContribution({...source,roster,rows:[]},{...base,ownerTag:'owner',canStaff:true},q);ck(client.readStaff(e,ss,q)?.rows.length===0,'empty staff');
 }
 }
 return {checks,cases};
}
console.log(run(client,staff,sim));
