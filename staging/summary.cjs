'use strict';
// Private synthetic TM summary. No network, writes, real identity, plan authority or export grants.
const Hub=require('../audit-spec/management-read-hub-p3.cjs'),Reports=require('../q34-client-reports.js'),Contract=require('../q34-client-contract.js');
const period='2026-12',asOf='2026-12-04',actor='Демо ТМ свод',stamp=Date.parse('2026-12-04T12:00:00Z');
const shops=[{name:'Демо свод А',code:'401',brand:'блн'},{name:'Демо свод Б',code:'402',brand:'т2'}],ids=['sim','phones','acc','serv','ins'],labels={sim:'SIM',phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',ins:'Страховки'};
const clone=x=>JSON.parse(JSON.stringify(x)),permitted=role=>role==='ТМ';
async function read(role,selection,current){
 if(!permitted(role)||typeof current!=='function'||current()!==true||!(selection===null||shops.some(z=>z.code===selection)))throw Error('forbidden');
 const deny=()=>{throw Error('scope')},live=()=>current()===true;
 const scope={role:'TM',period,asOf,cutoff:4,shops:shops.map(z=>({code:z.code,label:z.name})),canPlan:true};
 const packet={period,cutoff:4,horizon:27,cumulative:.1,sourceComplete:false,rows:shops.map((z,i)=>({code:z.code,directions:Object.fromEntries(ids.map((k,j)=>[k,i===0?{monthly:100*(j+1),baseDay:10*(j+1),daily:[0,2,-1,3]}:{monthly:null,baseDay:null,daily:[-1,null,0,null]}]))}))};
 const hub=Hub.create({isolatedWriteTest:true,capture:()=>live,readContext:async()=>{
  if(!live())return deny();
  const r=Contract.classify('q34_data_get',{ok:true,format:'q34-data-v1',period,profile:{name:actor,role,manager:true},shops:clone(shops),incomplete:true,payrollConfirmed:false},{});
  const v=Reports.tmScope(r.data,period);
  if(!live()||!['ready','partial'].includes(r.state)||v.state!=='ready'||v.data.actor!==actor||scope.shops.length!==v.data.salons.length||!scope.shops.every(s=>v.data.salons.some(z=>z.code===s.code&&z.name===s.label)))return deny();
  return {role:'TM',actor,period,now:stamp,access:null,system:null,summary:clone(scope),discrepancy:null,tmBonus:null,reports:null};
 },read:deny,readReport:async id=>{if(!live()||id!=='summary')return deny();return clone(packet)},write:deny,nonce:deny,store:{compareAndSwap:async()=>false}});
 try{
  const v=await hub.open('summary'),data=await v.load({selection:selection??'all'});
  if(!live()||!v.capture()()||data.auditOnly!==true||data.sourceComplete!==false||data.servingReady!==false||data.productionReady!==false||data.payrollConfirmed!==false)return deny();
  const row=(name,id,z)=>{if(z.confirmedFact!==null||z.confirmedForecast!==null||z.complete!==false)return deny();return [name,labels[id],z.unit==='count'?'шт.':'₽',z.monthly,z.baseDay,z.observedSubtotal,z.observed+' / '+z.expected,z.should,z.gap,z.adjusted,z.forecast===null?null:z.forecast*100,z.confirmedFact,z.confirmedForecast]};
  const rows=[...data.rows.flatMap(s=>ids.map(id=>row(s.label,id,s.directions[id]))),...ids.map(id=>row('Итого · доступная территория',id,data.scopeTotal[id]))];
  return {tab:'summary',selection,filters:scope.shops.map(z=>({...z})),period,asOf:'04.12.2026',notice:'Синтетический снимок 04.12.2026 · Наблюдаемые продажи не являются подтверждённым фактом. Прогноз условный; полнота источника не подтверждена.',tables:[{title:'Общий свод · аудит',headers:['Салон','Направление','Единица','План месяца','Базовый план дня','Наблюдаемые продажи','Наблюдений','Цель на дату','Отставание','План с коррекцией','Условный прогноз, %','Подтверждённый факт','Подтверждённый прогноз'],rows}],actions:{text:false,xlsx:false},sourceComplete:false,payrollConfirmed:false,productionReady:false};
 }finally{hub.close()}
}
module.exports={read,permitted};
