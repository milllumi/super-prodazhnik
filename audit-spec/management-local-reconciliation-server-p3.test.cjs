'use strict';
async function run(make){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const period='2026-12',today='2026-12-11',token='fixture-session',shops=[{name:'Демо А',code:'001',brand:'блн'},{name:'Чужой Б',code:'002',brand:'т2'}];
 function fixture(role='РТТ',mode='normal'){
  let contexts=0,reads=0,auth=0,flag='1',writes=0,trafficReads=0;
  const user={key:'демо',name:'Демо',roleTitle:role,manager:!['СП','ПТТ'].includes(role)},scope={period,actor:user.key,owner:'owner',role,ownerShops:shops,shops:shops.slice(0,1)};
  const direction={planPrimary:10,planGoals:10,raw:[{value:0,lines:1},{value:5,lines:1},{value:7,lines:1},null],pivot:[0,6,null,8]};
  const bundle={format:'management-source-audit-v1',period,asOf:'04.12.2026',day:4,revisions:{main:'private-main',mapping:'private-map'},calendar:{goalsCumulative:Array(31).fill(null),conversionDaily:Array(31).fill(null)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(['phones','acc','serv','sim','ins'].map(k=>[k,i?{...copy(direction),raw:[{value:99,lines:1},null,null,null],pivot:[99,null,null,null]}:copy(direction)]))}))};
  const io={ss_:()=>({}),PropertiesService:{getScriptProperties:()=>({getProperty:()=>flag,setProperty:()=>writes++})},q34SessionEnabled_:()=>true,Utilities:{formatDate:()=>today},q34SystemActor_:(_s,t)=>{auth++;return t!==token||mode==='logout'&&auth===2?{error:'auth'}:{user:copy(user)}},q34SystemActorFingerprint_:x=>JSON.stringify(x.user),
   q34ManagementContext_:()=>{contexts++;const s=copy(scope);if(mode==='scope'&&contexts===2)s.shops=shops.slice(1);return {scope:s,mainId:'private-main',bookId:'private-map'}},
   q34ManagementPacket_:()=>{reads++;if(mode==='disable'&&reads===2)flag='0';return {packet:{stamp:mode==='drift'&&reads===2?2:1}}},
   q34ManagementBuildPair_:()=>copy(bundle),
   q34ReconciliationTrafficRead_:()=>{trafficReads++;if(!['traffic','traffic-drift'].includes(mode))return null;const row=(...v)=>Array.from({length:33},(_,i)=>v[i]??'');return {sid:123,last:7,grid:[row(),row(),row(),row(),row('','Магазин','01.12.2026','02.12.2026','03.12.2026'),row('owner','Демо А',10,mode==='traffic-drift'&&trafficReads===2?13:12,15),row('owner','Чужой Б',999,999,999)]}}};
  if(mode==='future'){bundle.day=31;bundle.asOf='31.12.2026'}
  const api=make(io);return {api,scope,bundle,request:{action:'q34_reconciliation_get',token},disable:()=>flag='0',get reads(){return reads},get contexts(){return contexts},get auth(){return auth},get writes(){return writes}};
 }
 for(const role of ['РТТ','УТТ']){cases++;const f=fixture(role),x=f.api.route(f.request);eq(x.ok,true,'route');eq(x.actor,'Демо','actor');eq(x.report.shops,[{code:'001',name:'Демо А',brand:'блн',values:[0,null,null,null]}],'only matched SIM including zero');eq(x.report.withheld,['traffic','simOp','inactive','active'],'explicit withheld');eq(x.report.near,[],'no neighbor');eq(x.report.canPlan,false,'no plan');ck(Object.values(x.report.actions).every(v=>v===false),'no export grants');ck(!JSON.stringify(x).includes('private-')&&!JSON.stringify(x).includes('Чужой')&&!JSON.stringify(x).includes('99'),'no foreign data or internals');eq(f.contexts,3,'scope bracket');eq(f.reads,2,'paired read');eq(f.writes,0,'read only');}
 for(const role of ['ТМ','СП','ПТТ']){cases++;const f=fixture(role);eq(f.api.route(f.request).error,'forbidden','role denied');eq(f.reads,0,'no source read')}
 for(const [mode,error] of [['scope','scope_changed'],['drift','source_changed'],['logout','auth'],['disable','feature_disabled'],['future','source_unavailable']]){cases++;const f=fixture('РТТ',mode);eq(f.api.route(f.request).error,error,'fail closed '+mode);eq(f.writes,0,'read only')}
 {cases++;const f=fixture();f.disable();eq(f.api.route(f.request).error,'feature_disabled','off by default');eq(f.auth,0,'no auth');eq(f.reads,0,'no source')}
 {cases++;const f=fixture();eq(f.api.route({...f.request,selection:'002'}).error,'bad_request','no arbitrary selection');eq(f.reads,0,'no source')}
 {cases++;const f=fixture('РТТ','traffic'),x=f.api.route(f.request);eq(x.report.format,'q34-local-reconciliation-v2','traffic route version');eq(x.report.traffic,{asOf:'2026-12-03',throughDay:3,rows:[{code:'001',values:[10,12,15,null]}]},'only own dated traffic');eq(x.report.withheld,['simOp','inactive','active'],'operator withheld');ck(!JSON.stringify(x).includes('999'),'no foreign data');eq(f.reads,2,'paired read');}
 {cases++;const f=fixture('РТТ','traffic-drift');eq(f.api.route(f.request).error,'source_changed','raw traffic drift rejects entire packet')}
 return {checks,cases};
}
function native(io){
 // Keep synthetic packets and the server's strict Object.prototype checks in the same realm.
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','Code.gs'),'utf8');
 return new Function('io',src+'\n'+Object.keys(io).map(k=>k+'=io.'+k+';').join('')+'return {route:q34ReconciliationRoute_}')(io);
}
if(require.main===module)run(native).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
