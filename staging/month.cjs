'use strict';
// Server-selected synthetic TM territories; distinct from RTT/UTT and grant fixtures.
const sources=require('./month-source.cjs');
const Kernel=require('../audit-spec/management-month-b2a.cjs'),Client=require('../audit-spec/management-month-client-b2b.cjs'),Provider=require('../audit-spec/management-month-provider-p3.cjs'),Contract=require('../q34-client-contract.js');
const ids=['phones','acc','serv','sim','ins'];
const permitted=role=>role==='ТМ',clone=x=>JSON.parse(JSON.stringify(x));
function reader({actor,period,territory,scope:readScope,source,project}){
  const shops=territory();
  return async function read(role,selection,metric,current){
   if(!permitted(role)||typeof current!=='function'||current()!==true||!ids.includes(metric)||!(selection===null||shops.some(z=>z.code===selection)))throw Error('forbidden');
   const scope={period,role,shops:clone(shops)};
   const capture=()=>current()===true?readScope():null;
   const before=capture();
   if(!before)throw Error('forbidden');
   const first=source(),after=capture();
   if(!after)throw Error('forbidden');
   const second=source(),finalScope=capture();
   if(!finalScope)throw Error('forbidden');
   const snapshot=project(first,second,before,after,finalScope);
   if(!snapshot)throw Error('fixture');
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
   return {format:'staging-month-v1',period,asOf:view.asOf,selection,metric,unit:view.unit,filters:view.filters,directions:view.directions,rows:view.rows.map(z=>({name:z.name,code:z.code,metric:z.directions[metric]})),selectedTotal:view.selectedTotals[metric],territoryTotal:view.scopeTotals[metric],notice:'Синтетический снимок '+view.asOf+' · '+view.notice,rights,auditOnly:true,productionReady:false,payrollConfirmed:false};
  };
}
module.exports={read:reader(sources),readEleven:reader(sources.eleven),permitted};
