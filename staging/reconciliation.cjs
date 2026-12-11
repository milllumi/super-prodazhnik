'use strict';
// Deliberately synthetic, disjoint territories. No file, network or live source access.
const P=require('../audit-spec/management-local-server-provider-p3.cjs');
const C=require('../q34-client-contract.js');
const roles=Object.freeze({
 'РТТ':Object.freeze([{code:'001',name:'Демо А',brand:'блн'}]),
 'УТТ':Object.freeze([{code:'002',name:'Демо Б',brand:'т2'},{code:'003',name:'Демо В',brand:'мтс'}])
});
const period='2026-12',fixtureClock=Date.parse('2026-12-11T12:00:00Z');
const permitted=role=>Object.hasOwn(roles,role);
const clone=x=>JSON.parse(JSON.stringify(x));
async function read(role,selection,isCurrent){
 if(!permitted(role)||typeof selection!=='string'||typeof isCurrent!=='function'||isCurrent()!==true)throw Error('forbidden');
 const shops=clone(roles[role]),actor='Демо '+role;
 if(selection!=='all'&&!shops.some(s=>s.code===selection))throw Error('forbidden');
 let valid=true;const live=()=>valid&&isCurrent()===true;
 const personal={ok:true,format:'q34-personal-v1',period,profile:{name:actor,role,manager:true},shops,work:null,salesBonusEstimate:null,sourceStatus:'unconfirmed',incomplete:true,payrollConfirmed:false};
 const report={format:'q34-local-reconciliation-v2',period,role,asOf:'2026-12-04',cutoff:4,shops:shops.map(s=>({...s,values:s.code==='001'?[0,null,3,null]:s.code==='002'?[2,null,4,null]:[1,null,null,null]})),traffic:{asOf:'2026-12-03',throughDay:3,rows:shops.map(s=>({code:s.code,values:s.code==='001'?[10,12,15,null]:s.code==='002'?[null,null,20,null]:[6,8,null,null]}))},withheld:['simOp','inactive','active'],canPlan:false,near:[],actions:{chart:false,card:false,text:false,xlsx:false},auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false};
 const session={status:()=>({state:live()?'active':'signed_out',roleTitle:role}),capture:()=>live,matchesActor:x=>x===actor,discardScope:()=>{valid=false},readLocalScope:async()=>({state:'partial',data:clone(personal)}),readLocalReconciliation:async()=>C.classify('q34_reconciliation_get',{ok:true,actor,report:clone(report)},{})};
 const v=await P.open(session,live,period,()=>fixtureClock).load({selection});
 if(!live()||!v||v.auditOnly!==true||v.productionReady!==false||v.payrollConfirmed!==false||Object.values(v.actions).some(Boolean))throw Error('forbidden');
 // Allowlist public projection; never return raw inputs, tokens or private internal references.
 return {format:'staging-reconciliation-v1',period:v.period,selection:v.selection,selectionLabel:v.selectionLabel,filters:v.filters,days:v.days,series:v.series,derived:v.derived,month:v.month,alert:v.alert,notice:'Синтетический снимок 04.12.2026 · '+v.notice,actions:v.actions,auditOnly:true,productionReady:false,payrollConfirmed:false};
}
module.exports={read,permitted};
