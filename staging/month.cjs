'use strict';
// A fictional three-shop TM territory; distinct from RTT/UTT and grant fixtures.
const Kernel=require('../audit-spec/management-month-b2a.cjs'),Client=require('../audit-spec/management-month-client-b2b.cjs'),Provider=require('../audit-spec/management-month-provider-p3.cjs'),Contract=require('../q34-client-contract.js');
const period='2026-12',ids=['phones','acc','serv','sim','ins'],actor='Демо ТМ';
const shops=[{name:'Демо ТМ А',code:'201',brand:'блн'},{name:'Демо ТМ Б',code:'202',brand:'т2'},{name:'Демо ТМ В',code:'203',brand:'мтс'}];
const permitted=role=>role==='ТМ',clone=x=>JSON.parse(JSON.stringify(x));
async function read(role,selection,metric,current){
 if(!permitted(role)||typeof current!=='function'||current()!==true||!ids.includes(metric)||!(selection===null||shops.some(z=>z.code===selection)))throw Error('forbidden');
 const scope={period,role,shops:clone(shops)};
 const snapshot={format:'management-snapshot-audit-v1',period,asOf:'04.12.2026',day:4,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:Array(31).fill(null),conversionDaily:Array(31).fill(null)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map((id,j)=>{
  const value=i===0?0:i===1?-(j+1):null,monthly=i===2?null:i===0?0:100*(j+1);
  return [id,{unit:id==='sim'?'count':'rub',monthly,planState:monthly===null?'conflict':'matched',days:Array.from({length:4},(_,d)=>({day:d+1,value:d===0?value:null,observation:d===0&&value!==null?'observed_raw':'unknown',comparison:d===0&&value!==null?'raw_only':'both_absent'})),observedDays:value===null?0:1,observedSubtotal:value,fact:null,pct:null,forecast:null,complete:false}];
 }))}))};
 const report=Kernel.month(snapshot,scope);if(!report)throw Error('fixture');
 let active=true;const live=()=>active&&current()===true;
 const session={status:()=>({state:live()?'active':'signed_out',roleTitle:role}),capture:()=>live,matchesActor:x=>x===actor,discardScope:()=>{active=false},readSystem:async(action,args)=>{
  if(!live()||Object.keys(args).length)throw Error('scope');
  if(action==='q34_data_get')return Contract.classify(action,{ok:true,format:'q34-data-v1',period,profile:{name:actor,role,manager:true},shops:clone(shops),incomplete:true,payrollConfirmed:false},{});
  if(action==='q34_management_month_get')return Contract.classify(action,{ok:true,actor,report:clone(report)},{});
  throw Error('route');
 }};
 const provider=Provider.create(session,live,period),expected=await provider.readScope(),data=await provider.readReport(),rights=await provider.readRights(),view=Client.view(data,expected,selection,metric);
 if(!live()||!view||Object.values(rights).some(Boolean))throw Error('forbidden');
 return {format:'staging-month-v1',period,asOf:view.asOf,selection,metric,unit:view.unit,filters:view.filters,directions:view.directions,rows:view.rows.map(z=>({name:z.name,code:z.code,metric:z.directions[metric]})),selectedTotal:view.selectedTotals[metric],territoryTotal:view.scopeTotals[metric],notice:'Синтетический снимок 04.12.2026 · '+view.notice,rights,auditOnly:true,productionReady:false,payrollConfirmed:false};
}
module.exports={read,permitted};
