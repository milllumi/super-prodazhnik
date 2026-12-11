'use strict';
const Local=require('./management-local-reconciliation-p3.cjs');
async function run(create){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const reject=async(f,m)=>{let denied=false;try{await f()}catch{denied=true}ck(denied,m)};
 const period='2026-12',asOf='2026-12-10',now=Date.parse(asOf+'T12:00:00Z'),actor='Демо';
 function fixture(title){
  const role=title==='РТТ'?'RTT':'UTT',shops=[{code:'A',name:'Демо А',brand:'блн'},...(title==='УТТ'?[{code:'B',name:'Демо Б',brand:'т2'}]:[])],own=shops.map(z=>z.code);
  const scope={role,period,asOf,cutoff:2,own,near:[],canPlan:false},authority={role,period,asOf,own:own.slice(),canPlan:false,nearGrants:[]},clientScope={role,period,cutoff:2,canPlan:false,own:shops.map(z=>({code:z.code,label:z.name})),near:[],actions:{chart:true,card:true,text:true,xlsx:false}};
  const ctx={actor,boundary:{epoch:'private-epoch',mappingRevision:'private-map',scope,authority,clientScope}},revs={main:'private-main',mapping:'private-map'};
  const evidence={mappingRevision:revs.mapping,sources:Object.fromEntries(['sim1c','traffic','simOp','inactive','active'].map(k=>[k,{period,asOf,throughDay:2,revision:revs.main,dateVerified:true,rows:own.map(code=>({code,mappingRevision:revs.mapping,identityVerified:true,values:k==='sim1c'?[0,1]:[10,20]}))}])),aggregates:null};
  const raw={ok:true,format:'q34-personal-v1',period,profile:{name:actor,role:title,manager:true},shops,work:null,salesBonusEstimate:null,sourceStatus:'unconfirmed',incomplete:true,payrollConfirmed:false};
  let active=true,view=true,purges=0;const trace=[];
  const session={status:()=>({state:active?'active':'signed_out',roleTitle:title}),capture:()=>()=>active,matchesActor:x=>x===actor,discardScope:()=>{purges++;active=false},readLocalScope:async()=>{trace.push('scope');return {state:'partial',data:copy(raw)}}};
  const host={now:()=>now,readLocalContext:async()=>{trace.push('context');return copy(ctx)},readLocalRevisions:async()=>{trace.push('revision');return copy(revs)},readLocalEvidence:async()=>{trace.push('evidence');return copy(evidence)}};
  return {ctx,revs,evidence,raw,session,host,trace,current:()=>view,revoke:()=>active=false,cancel:()=>view=false,get purges(){return purges}};
 }
 const open=f=>Local.open(f.session,f.host,f.current,period);
 for(const title of ['РТТ','УТТ']){
  cases++;const f=fixture(title),v=await open(f),x=await v.load();eq(x.selection,'all','all own');eq(x.filters.map(z=>z.code),['all',...f.raw.shops.map(z=>z.code)],'exact own');eq(x.series.sim1c[0].value,0,'zero');ck(!x.productionReady&&!x.payrollConfirmed&&!x.sourceComplete,'no certification');ck(!JSON.stringify(x).includes('private-'),'redaction');eq(f.trace.filter(x=>x==='evidence').length,2,'paired evidence');eq(f.trace.filter(x=>x==='revision').length,3,'revision bracket');
  const y=await v.load({selection:'A'});eq(y.selection,'A','selected');const before=f.trace.filter(x=>x==='evidence').length;await reject(()=>v.load({selection:'FOREIGN'}),'foreign');eq(f.trace.filter(x=>x==='evidence').length,before,'no foreign data');f.cancel();await reject(()=>v.load(),'view changed');ck(!v.capture()(),'guard');
 }
 for(const change of [f=>f.ctx.actor='Чужой',f=>f.ctx.boundary.scope.own=['FOREIGN'],f=>f.ctx.boundary.clientScope.own[0].label='Чужой',f=>f.ctx.boundary.scope.canPlan=true,f=>f.ctx.boundary.scope.near=[{code:'N',parent:'A'}],f=>f.ctx.boundary.authority.nearGrants=[{code:'N'}],f=>f.raw.profile.name='Чужой']){
  cases++;const f=fixture('РТТ');change(f);await reject(()=>open(f),'scope denied');eq(f.purges,1,'purged');ck(!f.trace.includes('evidence'),'no source');
 }
 {cases++;const f=fixture('УТТ'),v=await open(f);f.raw.shops.pop();await reject(()=>v.load(),'territory drift');eq(f.purges,1,'drift purge');ck(!f.trace.includes('evidence'),'no source')}
 {cases++;const f=fixture('РТТ'),v=await open(f);let i=0;f.host.readLocalRevisions=async()=>({...f.revs,main:++i===1?f.revs.main:'other'});await reject(()=>v.load(),'revision drift')}
 {cases++;const f=fixture('РТТ'),v=await open(f);let i=0;f.host.readLocalEvidence=async()=>{const x=copy(f.evidence);if(++i===2)x.sources.sim1c.rows[0].values[0]=10;return x};await reject(()=>v.load(),'packet drift')}
 {cases++;const f=fixture('РТТ'),v=await open(f);f.evidence.sources.sim1c.dateVerified=false;const x=await v.load();eq(x.series.sim1c[0].value,null,'undated withheld')}
 {cases++;const f=fixture('РТТ'),v=await open(f);let start,release;const begun=new Promise(r=>start=r),hold=new Promise(r=>release=r);f.host.readLocalEvidence=async()=>{start();await hold;return copy(f.evidence)};const p=v.load();await begun;f.revoke();release();await reject(()=>p,'revoked in flight')}
 // Normalization must not hide a changed raw snapshot, even for an undated source.
 {cases++;const f=fixture('РТТ'),v=await open(f);f.evidence.sources.sim1c.dateVerified=false;let i=0;f.host.readLocalEvidence=async()=>{const x=copy(f.evidence);if(++i===2)x.sources.sim1c.rows[0].values[0]=10;return x};await reject(()=>v.load(),'raw drift masked by normalization');eq(i,2,'two evidence reads')}
 // Object key insertion order is not data drift.
 {cases++;const f=fixture('РТТ'),v=await open(f);let i=0;const reorder=x=>Array.isArray(x)?x.map(reorder):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).reverse().map(([k,y])=>[k,reorder(y)])):x;f.host.readLocalContext=async()=>++i%2?copy(f.ctx):reorder(f.ctx);const x=await v.load();eq(x.selection,'all','context key order')}
 {cases++;const f=fixture('РТТ'),v=await open(f);let i=0;const reorder=x=>Object.fromEntries(Object.entries(x).reverse());f.host.readLocalEvidence=async()=>++i%2?copy(f.evidence):reorder(copy(f.evidence));const x=await v.load();eq(x.selection,'all','evidence key order')}
 if(create)for(const title of ['РТТ','УТТ']){
  cases++;const f=fixture(title),calls=[],token='12345678-1234-1234-1234-123456789abc';
  const u=create(async r=>{calls.push(copy(r));if(r.action==='q34_session_login')return {ok:true,token,role:'manager',roleTitle:title,expires:new Date(now+3600000).toISOString()};if(r.action==='q34_personal_get')return copy(f.raw);if(r.action==='q34_session_logout')return {ok:true,allSessions:false};throw Error('unexpected route')},{...f.host,isolatedReadBridge:true,purge:()=>true,clearView:()=>true,readContext:async()=>{throw Error('wrong context')},readReport:async()=>{throw Error('wrong report')}});
  eq((await u.login(actor,'1234')).state,'active','shared login');const v=await u.open('reconciliation'),x=await v.load();eq(x.selection,'all','integrated own');ck(calls.filter(r=>r.action==='q34_personal_get').length>0,'real scope route');ck(calls.filter(r=>r.action==='q34_personal_get').every(r=>r.token===token),'same session token');await reject(()=>u.open('auth'),'local system deny');ck(!v.capture()(),'switch invalidates');const w=await u.open('reconciliation');await u.logout();await reject(()=>w.load(),'logout invalidates');
 }
 return {checks,cases};
}
if(require.main===module)run(require('./management-unified-reader-p3.cjs').create).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
