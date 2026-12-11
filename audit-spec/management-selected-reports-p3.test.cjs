'use strict';
const Reports=require('./management-selected-reports-p3.cjs'),Hub=require('./management-read-hub-p3.cjs');
async function run(){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const reject=async(f,m)=>{let denied=false;try{await f()}catch{denied=true}ck(denied,m)};
 const period='2026-12',asOf='2026-12-10',day=10,stamp='10.12.2026',now=Date.parse(asOf+'T12:00:00Z'),ownerTag='демо тм';
 function fixture(plan=true){
  const shops=[{code:'A',name:'Демо А',brand:'блн'},{code:'B',name:'Демо Б',brand:'т2'}],scope={role:'TM',period,shops,canPlan:plan,tabs:{sales:true,sim:true,recon:true},actions:Object.fromEntries(['sales','sim','recon'].map(k=>[k,{text:true,xlsx:false}]))},s={scope,ownerTag,asOf};
  const sales={scope:{period,role:'ТМ',shops,ownerTag,canDetails:true,canPlan:plan,receiptAsOf:stamp,planAsOf:plan?stamp:null},packet:{period,asOf:stamp,day,sourceComplete:false,receipts:shops.map((z,i)=>({shop:z.code,ownerTag,day,group:'Телефоны и планшеты',product:'private-product',quantity:i,amount:i?10:0})),exclusions:[],plan:plan?{asOf:stamp,basisDay:day,weights:Array(31).fill(.03),cumulative:Array(31).fill(.4),shops:shops.map(z=>({shop:z.code,directions:Object.fromEntries(['phones','acc','serv','sim','ins'].map(k=>[k,{monthly:100,state:'matched'}]))}))}:null}};
  const sim={scope:{period,role:'ТМ',shops,ownerTag,canSim:true},packet:{period,asOf:stamp,day,sourceComplete:false,rows:shops.map((z,i)=>({shop:z.code,ownerTag,day,product:'private-product',quantity:i?-2:0})),tariffs:[{product:'private-product',group:'Premium'}],exclusions:[{product:'private-product',flag:0}]}};
  const own=shops.map(z=>z.code),rs={role:'TM',period,asOf,cutoff:day,own,near:[],canPlan:plan},authority={role:'TM',period,asOf,own,canPlan:plan,nearGrants:[]},revisions={main:'private-main',mapping:'private-map'};
  const fields=['sim1c','traffic','simOp','inactive','active',...(plan?['plan','planConv']:[])],sources=Object.fromEntries(fields.map(k=>[k,{period,asOf,throughDay:day,revision:revisions.main,dateVerified:true,rows:own.map(code=>({code,mappingRevision:revisions.mapping,identityVerified:true,values:Array(k==='planConv'?1:day).fill(k==='sim1c'?0:10)}))}]));
  const aggregates=Object.fromEntries(['traffic',...(plan?['plan','planConv']:[])].map(k=>[k,{state:'verified',period,asOf,revision:revisions.main,coveredCodes:['A'],populationVerified:false,values:Array(k==='planConv'?1:day).fill(100)}]));
  const packets={sales,sim,recon:{scope:rs,authority,revisions,evidence:{mappingRevision:revisions.mapping,sources,aggregates}}};
  let active=true;const trace=[],context={role:'TM',actor:ownerTag,period,now,access:null,system:null,summary:null,discrepancy:null,tmBonus:null,reports:s};
  const host={isolatedWriteTest:true,capture:()=>()=>active,readContext:async()=>copy(context),read:async()=>{throw Error('wrong route')},readReport:async id=>{trace.push(id);return copy(packets[id])},write:async()=>{throw Error('no write')},nonce:()=>{throw Error('no nonce')},store:{compareAndSwap:async()=>false}};
  return {s,packets,host,trace,context,revoke:()=>active=false};
 }
 for(const plan of [true,false]){
  cases++;const f=fixture(plan),h=Hub.create(f.host),v=await h.open('reports');
  for(const tab of ['sales','sim','recon'])for(const selection of [null,'A','B']){
   const q={tab,selection},x=await v.load(q),expected=Reports.project(f.s,f.packets[tab],q);eq(x,expected,'existing formula selected');eq(x.filters.length,2,'territory');eq(x.actions,{text:true,xlsx:false},'export rights');ck(x.sourceComplete===false&&x.payrollConfirmed===false&&x.productionReady===false,'gates');
   ck(!JSON.stringify(x).includes('private-product')&&!JSON.stringify(x).includes('private-main')&&!JSON.stringify(x).includes(ownerTag),'no raw packet');
   if(tab==='sales')eq(x.tables[0].headers.includes('План месяца'),plan,'plan rights');
   if(tab==='recon'&&selection===null){const traffic=x.tables[1].rows.filter(r=>r[1]==='traffic');ck(traffic.length===day&&traffic.every(r=>r[2]===null),'partial aggregate withheld')}
  }
  eq(f.trace,['sales','sales','sales','sales','sales','sales','sim','sim','sim','sim','sim','sim','recon','recon','recon','recon','recon','recon'],'only selected paired reads');
  f.revoke();await reject(()=>v.load(),'revoked');ck(!v.capture()(),'guard revoked');
 }
 {cases++;const f=fixture(),v=await Hub.create(f.host).open('reports');for(const q of [{tab:'bad'},{tab:'sales',selection:'FOREIGN'},{tab:'sim',token:'fake'},{tab:'sales',selection:undefined}])await reject(()=>v.load(q),'bad selector');eq(f.trace,[],'no source read');}
 {cases++;const f=fixture();f.s.scope.tabs.sim=false;const v=await Hub.create(f.host).open('reports');await reject(()=>v.load({tab:'sim'}),'disabled');eq(f.trace,[],'no disabled read');}
 {cases++;const f=fixture();f.s.ownerTag='чужой';await reject(()=>Hub.create(f.host).open('reports'),'wrong owner');eq(f.trace,[],'no source');}
 for(const [tab,edit] of [['sales',p=>p.scope.ownerTag='чужой'],['sales',p=>p.packet.receipts[0].shop='X'],['sim',p=>p.packet.rows[0].ownerTag='чужой'],['recon',p=>p.scope.near=[{code:'X',parent:'A'}]],['recon',p=>p.scope.own=['A','X']],['recon',p=>p.evidence.mappingRevision='wrong'],['recon',p=>p.evidence.sources.sim1c.rows[0].code='X']]){
  cases++;const f=fixture();edit(f.packets[tab]);const v=await Hub.create(f.host).open('reports');await reject(()=>v.load({tab}),'bad source '+tab);eq(f.trace,[tab],'stop after invalid first packet');
 }
 {cases++;const f=fixture();let reads=0;f.host.readReport=async()=>{if(++reads===2)f.packets.sales.packet.receipts[0].amount=123;return f.packets.sales};const v=await Hub.create(f.host).open('reports');await reject(()=>v.load({tab:'sales'}),'mutable alias/source drift');eq(reads,2,'two reads')}
 {cases++;const f=fixture();f.packets.recon.evidence.sources.sim1c.dateVerified=false;const v=await Hub.create(f.host).open('reports'),x=await v.load({tab:'recon',selection:'A'});ck(x.tables[1].rows.filter(r=>r[1]==='sim1c').every(r=>r[2]===null),'undated withheld');}
 {cases++;const f=fixture();f.packets.sales.packet.receipts[0].quantity=NaN;const v=await Hub.create(f.host).open('reports');await reject(()=>v.load({tab:'sales'}),'nonfinite rejected');}
 {cases++;const f=fixture(),h=Hub.create(f.host),v=await h.open('reports');let start,release;const begun=new Promise(r=>start=r),hold=new Promise(r=>release=r);f.host.readReport=async id=>{start();await hold;return f.packets[id]};const p=v.load({tab:'sales'});await begun;h.cancel();release();await reject(()=>p,'cancel in flight');}
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
