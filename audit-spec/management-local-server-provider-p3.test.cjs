'use strict';
const P=require('./management-local-server-provider-p3.cjs'),C=require('../q34-client-contract.js');
async function run(create){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const period='2026-12',now=Date.parse('2026-12-11T12:00:00Z'),actor='Демо',token='12345678-1234-1234-1234-123456789abc';
 const reject=async f=>{let denied=false;try{await f()}catch{denied=true}ck(denied,'denied')};
 function fixture(title='РТТ'){
  let active=true,view=true,purges=0,reads=0,scopeReads=0;const shops=[{code:'001',name:'Демо А',brand:'блн'},...(title==='УТТ'?[{code:'002',name:'Демо Б',brand:'т2'}]:[])];
  const raw={ok:true,format:'q34-personal-v1',period,profile:{name:actor,role:title,manager:true},shops,work:null,salesBonusEstimate:null,sourceStatus:'unconfirmed',incomplete:true,payrollConfirmed:false};
  const data={ok:true,actor,report:{format:'q34-local-reconciliation-v1',period,role:title,asOf:'2026-12-04',cutoff:4,shops:shops.map((s,i)=>({...s,values:i?[2,null,4,null]:[0,null,3,null]})),withheld:['traffic','simOp','inactive','active'],canPlan:false,near:[],actions:{chart:false,card:false,text:false,xlsx:false},auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false}};
  const session={status:()=>({state:active?'active':'signed_out',roleTitle:title}),capture:()=>()=>active,matchesActor:x=>x===actor,discardScope:()=>{purges++;active=false},readLocalScope:async()=>{scopeReads++;return {state:'partial',data:copy(raw)}},readLocalReconciliation:async()=>{reads++;return C.classify('q34_reconciliation_get',copy(data),{})}};
  return {session,raw,data,current:()=>view,revoke:()=>active=false,cancel:()=>view=false,get reads(){return reads},get scopeReads(){return scopeReads},get purges(){return purges}};
 }
 const open=f=>P.open(f.session,f.current,period,()=>now);
 for(const role of ['РТТ','УТТ']){cases++;const f=fixture(role),v=open(f),x=await v.load();eq(x.selection,'all','all own');eq(x.filters.map(z=>z.code),['all',...f.raw.shops.map(z=>z.code)],'exact own');eq(x.series.sim1c[0].value,role==='РТТ'?0:2,'observed zero preserved');eq(x.series.sim1c[1].value,null,'unknown not zero');eq(x.series.traffic[0].sourceStatus,'ambiguous','traffic withheld');eq(x.month.conversion,null,'no fabricated conversion');eq(x.month.operatorTotal,null,'operator withheld');eq(x.alert.state,'unknown','no false alert');ck(Object.values(x.actions).every(z=>z===false),'no export');eq(f.scopeReads,2,'scope bracket');eq(f.reads,1,'server route');eq((await v.load({selection:'001'})).series.sim1c[0].value,0,'selection');const count=f.reads;await reject(()=>v.load({selection:'foreign'}));eq(f.reads,count,'no foreign dispatch');f.cancel();await reject(()=>v.load());}
 for(const mutate of [f=>f.data.actor='Чужой',f=>f.data.report.shops[0].code='foreign',f=>f.data.report.shops[0].brand='мтс',f=>f.data.report.canPlan=true,f=>f.data.report.actions.xlsx=true,f=>f.data.report.withheld=[],f=>{f.data.report.asOf='2026-12-31';f.data.report.cutoff=31},f=>f.data.report.shops[0].values[1]='0']){cases++;const f=fixture();mutate(f);await reject(()=>open(f).load());eq(f.purges,1,'scope/data invalidated')}
 {cases++;const f=fixture('УТТ'),v=open(f);await v.load();f.raw.shops.pop();await reject(()=>v.load());eq(f.purges,1,'territory drift');eq(f.reads,1,'no drift data')}
 {cases++;const f=fixture(),v=open(f);let start,release;const begun=new Promise(r=>start=r),hold=new Promise(r=>release=r);f.session.readLocalReconciliation=async()=>{start();await hold;return C.classify('q34_reconciliation_get',f.data,{})};const pending=v.load();await begun;f.revoke();release();await reject(()=>pending);}
 {cases++;const f=fixture(),calls=[],c=C.create(async r=>{calls.push(copy(r));return f.data});c.start(token);eq((await c.read('q34_reconciliation_get',{})).state,'ready','contract route');eq(calls[0],{action:'q34_reconciliation_get',token},'exact token');eq((await c.read('q34_reconciliation_get',{selection:'001'})).state,'invalid_request','no arbitrary scope');eq(calls.length,1,'no foreign dispatch');}
 if(create)for(const role of ['РТТ','УТТ','СП','ТМ']){
  cases++;const f=fixture(role),calls=[];
  const u=create(async r=>{calls.push(copy(r));switch(r.action){case 'q34_session_login':return {ok:true,token,role:role==='СП'?'seller':'manager',roleTitle:role,expires:new Date(now+3600000).toISOString()};case 'q34_personal_get':return copy(f.raw);case 'q34_reconciliation_get':return copy(f.data);case 'q34_session_logout':return {ok:true,allSessions:false};default:throw Error('unexpected')}},{isolatedReadBridge:true,isolatedServerReconciliation:true,now:()=>now,purge:()=>true,clearView:()=>true,readContext:async()=>{throw Error('wrong context')},readReport:async()=>{throw Error('wrong report')}});
  eq((await u.login(actor,'1234')).state,'active','shared login');
  if(['СП','ТМ'].includes(role)){await reject(()=>u.open('reconciliation'));eq(calls.length,1,'no protected transport');continue}
  const v=await u.open('reconciliation'),x=await v.load();eq(x.series.sim1c[0].value,role==='РТТ'?0:2,'same-session projection');eq(calls.filter(r=>r.action==='q34_reconciliation_get'),[{action:'q34_reconciliation_get',token}],'same token');eq(calls.filter(r=>r.action==='q34_personal_get').length,2,'paired own scope');await u.logout();await reject(()=>v.load());ck(!v.capture()(),'logout guard');
 }
 return {checks,cases};
}
if(require.main===module)run(require('./management-unified-reader-p3.cjs').create).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
