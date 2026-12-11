'use strict';
// Separate fictional territory. No source connections, exports or payroll confirmation.
const Shell=require('../audit-spec/management-reports-shell-p2.cjs'),Provider=require('../audit-spec/management-selected-provider-p3.cjs'),Contract=require('../q34-client-contract.js');
const period='2026-12',asOf='04.12.2026',actor='Демо ТМ отчёты',ownerTag='demo-selected';
const shops=[{name:'Демо отчёт А',code:'301',brand:'блн'},{name:'Демо отчёт Б',code:'302',brand:'т2'}];
const permitted=role=>role==='ТМ',clone=x=>JSON.parse(JSON.stringify(x));
async function read(role,tab,selection,current){
 if(!permitted(role)||!['sales','sim'].includes(tab)||!(selection===null||shops.some(z=>z.code===selection))||typeof current!=='function'||current()!==true)throw Error('forbidden');
 const rights=()=>({text:false,xlsx:false});
 // The existing provider requires the plan columns; no plan source or values are supplied.
 const scope={role:'TM',period,shops:clone(shops),canPlan:true,tabs:{sales:tab==='sales',sim:tab==='sim',recon:false},actions:{sales:rights(),sim:rights(),recon:rights()}};
 const p='Тест SIM A',q='Тест SIM B',r='Тест SIM неизвестный',b='Тест SIM 1 2 3 4 5 6 "Баракат"';
 const simRows=[{shop:'301',ownerTag,day:1,product:p,quantity:2},{shop:'301',ownerTag,day:2,product:q,quantity:3},{shop:'302',ownerTag,day:1,product:p,quantity:-1},{shop:'302',ownerTag,day:2,product:r,quantity:0},{shop:'302',ownerTag,day:3,product:b,quantity:1}];
 const exclusions=[{product:p,flag:0},{product:q,flag:1},{product:r,flag:null},{product:b,flag:1}];
 const entry=tab==='sales'?{scope:{period,role,shops:clone(shops),ownerTag,canDetails:true,canPlan:true,receiptAsOf:asOf,planAsOf:null},packet:{period,asOf,day:4,sourceComplete:false,receipts:[{shop:'301',ownerTag,day:1,group:'Телефоны и планшеты',product:'Смартфон тест',quantity:1,amount:0},{shop:'302',ownerTag,day:1,group:'Телефоны и планшеты',product:'Смартфон возврат',quantity:-1,amount:-100},...simRows.map(x=>({...x,group:'Сим-карты',amount:0}))],exclusions,plan:null}}:{scope:{period,role,shops:clone(shops),ownerTag,canSim:true},packet:{period,asOf,day:4,sourceComplete:false,rows:simRows,tariffs:[{product:p,group:'High Bundle++'},{product:q,group:'Premium'},{product:b,group:'Premium'}],exclusions}};
 let active=true;const live=()=>active&&current()===true;
 const session={status:()=>({state:live()?'active':'signed_out',roleTitle:role}),capture:()=>live,matchesActor:x=>x===actor,discardScope:()=>{active=false},readSystem:async(action,args)=>{
  if(!live())throw Error('scope');
  if(action==='q34_data_get'&&Object.keys(args).length===0)return Contract.classify(action,{ok:true,format:'q34-data-v1',period,profile:{name:actor,role,manager:true},shops:clone(shops),incomplete:true,payrollConfirmed:false},{});
  if(action==='q34_selected_report_get'&&args.tab===tab&&args.selection===selection){
   const view=Shell.report(scope,{sales:tab==='sales'?entry:null,sim:tab==='sim'?entry:null,recon:null},tab,selection);
   if(!view)throw Error('fixture');
   return Contract.classify(action,{ok:true,actor,report:{...view,sourceComplete:false,payrollConfirmed:false,productionReady:false}},args);
  }
  throw Error('route');
 }};
 const view=await Provider.create(session,live,period).load({tab,selection});
 if(!live())throw Error('forbidden');
 return {...view,notice:'Синтетический снимок 04.12.2026 · '+view.notice};
}
module.exports={read,permitted};
