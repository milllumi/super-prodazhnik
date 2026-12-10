'use strict';
const assert=require('node:assert/strict');
const S=require('../q34-client-session.js'),C=require('../q34-client-contract.js'),R=require('../q34-client-report-reader.js');
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const period='2026-12',shop={name:'Демо А',code:'001',brand:'блн'},other={name:'Демо Б',code:'002',brand:'т2'},token='12345678-1234-1234-1234-123456789abc',secondToken='abcdefab-1234-1234-1234-123456789abc';
let clock=Date.parse('2026-12-10T12:00:00Z');
const login=(role='manager',roleTitle='ТМ',t=token)=>({ok:true,token:t,role,roleTitle,expires:new Date(clock+21600000).toISOString()});
const scope=(section='dayres',salons=[shop,other])=>({ok:true,section,period,until:null,salons,scopeOnly:true});
const directions=Object.fromEntries(['phones','acc','serv','sim','ins'].map(k=>[k,{actual:[0,1.25]}]));
const daily={ok:true,status:'ok',format:'q34-results-v1',section:'dayres',period,asOf:'02.12.2026',day:2,shops:[{...shop,directions},{...other,directions}],missing:0};
const plan={...daily,format:'q34-plan-v1',section:'dayplan',weights:Array(31).fill(0.5),divisor:4,shops:[shop,other].map(x=>({...x,directions:Object.fromEntries(Object.keys(directions).map(k=>[k,[100,5,[0,1.25],0]]))}))};
const tm=(shops=[shop,other],name='Демо ТМ')=>({ok:true,format:'q34-data-v1',period,profile:{name,role:'ТМ',manager:true},shops,incomplete:true,payrollConfirmed:false});
const metrics=Object.fromEntries(['sim1','sim2','simT','mnp','shpd'].map(k=>[k,{plan:0,fact:1.25,unit:'count',sourceStatus:'observed'}]));
const kpi={ok:true,format:'q34-kpi-v1',period,kind:'op',asOf:'02.12.2026',shops:[{...shop,metrics},{...other,metrics}],unavailable:[],payrollConfirmed:false};
(async()=>{
 for(const section of ['dayres','dayplan']){
  eq(C.classify('q34_scope_get',scope(section),{section}).state,'ready');
  eq(C.classify('q34_daily_get',section==='dayres'?daily:plan,{section}).state,'ready');
  for(const a of ['q34_scope_get','q34_daily_get']){
   eq(C.classify(a,{error:'auth'},{section}).state,'signed_out');
   eq(C.classify(a,{ok:true,section,format:'legacy'},{section}).state,'invalid_response');
   eq(C.classify(a,scope(section),{section:'other'}).state,'invalid_response');
  }
 }
 eq(C.classify('q34_scope_get',{...scope(),format:'q34-scope-v1'},{section:'dayres'}).state,'invalid_response');
 let calls=[],queue=[],purges=[],clears=0;
 const transport=async b=>{calls.push(b);if(!queue.length)throw Error('unexpected');const next=queue.shift();if(next instanceof Error)throw next;return next;};
 const s=S.create(transport,{now:()=>clock,purge:r=>{purges.push(r);}});
 const reader=R.create(s,()=>{clears++;});
 async function sign(role='manager',title='ТМ',t=token){queue.push(login(role,title,t));eq((await s.login('Демо ТМ','1234')).state,'active');calls.length=0;}
 async function out(){queue.push({ok:true,allSessions:false});await s.logout();}
 eq((await reader.daily(period,'dayres')).state,'signed_out');
 for(const [role,title] of [['seller','СП'],['seller','ПТТ'],['seller','НОВИЧОК'],['manager','РТТ'],['manager','УТТ']]){
  await sign(role,title);eq((await reader.daily(period,'dayres')).state,'forbidden');eq((await reader.kpi(period,'op')).state,'forbidden');eq(calls.length,0);await out();
 }
 await sign();
 for(const a of ['q34_scope_get','q34_daily_get'])for(const params of [{},{section:'other'},{section:'dayres',owner:'foreign'},{section:'dayres',token:secondToken},{section:'dayres',fresh:true},{section:'dayres',salons:[shop]}])eq((await s.read(a,params)).state,'invalid_request');
 eq(calls.length,0);
 for(const bad of ['2026-13','12.2026',null,'2026-00','2026-1'])eq((await reader.daily(bad,'dayres')).state,'invalid_request');
 eq((await reader.kpi(period,'other')).state,'invalid_request');eq(calls.length,0);
 queue.push(scope(),daily,scope('dayres',[other,shop]));let r=await reader.daily(period,'dayres');eq(r.state,'ready');eq(r.data.shops[0].directions.phones.actual,[0,1.25]);
 eq(calls.map(x=>x.action),['q34_scope_get','q34_daily_get','q34_scope_get']);eq(calls.every(x=>x.token===token&&x.section==='dayres'),true);
 calls.length=0;queue.push(scope('dayplan'),plan,scope('dayplan'));r=await reader.daily(period,'dayplan');eq(r.state,'ready');eq(r.data.shops[0].directions.sim[1].value,0);
 calls.length=0;queue.push(tm(),kpi,tm([other,shop]));r=await reader.kpi(period,'op');eq(r.state,'partial');eq(r.data.shops[0].metrics.sim1.plan,0);eq(r.data.payrollConfirmed,false);
 eq(calls.map(x=>x.action),['q34_data_get','q34_kpi_get','q34_data_get']);eq(calls[1].kind,'op');
 for(const bad of [{...scope(),until:'2026-12-11T00:00:00.000Z'},{...scope(),period:'2026-11'},{...scope(),salons:[shop,shop]}]){
  calls.length=0;queue.push(bad);eq((await reader.daily(period,'dayres')).data,null);eq(calls.length,1);
 }
 for(const changed of [scope('dayres',[shop]),scope('dayres',[{...shop,brand:'wrong'},other]),scope('dayres',[{...shop,name:'wrong'},other])]){
  calls.length=0;queue.push(scope(),daily,changed);r=await reader.daily(period,'dayres');eq(r.state,'scope_changed');eq(r.data,null);eq(s.status().state,'signed_out');eq(purges.at(-1),'scope_changed');await sign();
 }
 calls.length=0;queue.push(tm([shop,other],'Другой ТМ'));eq((await reader.kpi(period,'op')).state,'scope_changed');eq(calls.length,1);eq(s.status().state,'signed_out');await sign();
 calls.length=0;queue.push(tm(),kpi,tm([shop,other],'Другой ТМ'));eq((await reader.kpi(period,'op')).state,'scope_changed');eq(s.status().state,'signed_out');await sign();
 for(const [stage,error] of [[0,'source_unavailable'],[1,'feature_disabled'],[2,'source_changed']]){
  calls.length=0;const seq=[scope(),daily,scope()];queue.push(...seq.slice(0,stage),{error,private:'secret'});r=await reader.daily(period,'dayres');eq(r.data,null);eq(JSON.stringify(r).includes('secret'),false);eq(calls.length,stage+1);
 }
 calls.length=0;queue.push(scope(),{...daily,shops:[{...daily.shops[0],code:'999'},daily.shops[1]]},scope());eq((await reader.daily(period,'dayres')).state,'invalid_response');eq(calls.length,3);
 queue.push(scope(),daily,{error:'forbidden'});r=await reader.daily(period,'dayres');eq(r.state,'forbidden');eq(r.data,null);eq(s.status().state,'active');eq(purges.at(-1),'forbidden');
 queue.push(scope(),new Error('secret'));r=await reader.daily(period,'dayres');eq(r.state,'unavailable');eq(JSON.stringify(r).includes('secret'),false);
 eq((await R.create(s,()=>false).daily(period,'dayres')).state,'cleanup_failed');eq((await R.create(s,()=>Promise.resolve()).daily(period,'dayres')).state,'cleanup_failed');
 assert.throws(()=>R.create(s));n++;
 await out();
 // Real session and contract with controllable transport: no old report may cross a login boundary.
 let pending=[];
 const race=S.create(b=>new Promise(resolve=>pending.push({b,resolve})),{now:()=>clock,purge:()=>{}});
 const rr=R.create(race,()=>{});
 const turn=()=>new Promise(resolve=>setImmediate(resolve));
 async function raceSign(t=token){let l=race.login('Демо','1234');pending.at(-1).resolve(login('manager','ТМ',t));eq((await l).state,'active');}
 async function raceOut(){let l=race.logout();pending.at(-1).resolve({ok:true,allSessions:false});await l;}
 await raceSign();
 let old=rr.daily(period,'dayres');pending.at(-1).resolve(scope());await turn();let oldReport=pending.at(-1);eq(oldReport.b.action,'q34_daily_get');
 await raceOut();await raceSign(secondToken);oldReport.resolve(daily);eq((await old).state,'stale');
 let first=rr.daily(period,'dayres');const firstScope=pending.at(-1);
 let second=rr.daily(period,'dayres');const secondScope=pending.at(-1);firstScope.resolve(scope());eq((await first).state,'stale');
 secondScope.resolve(scope());await turn();pending.at(-1).resolve(daily);await turn();pending.at(-1).resolve(scope());eq((await second).state,'ready');
 let cancelled=rr.daily(period,'dayres');const cancelledScope=pending.at(-1);rr.cancel();cancelledScope.resolve(scope());eq((await cancelled).state,'stale');
 let expiring=rr.daily(period,'dayres');const expiredScope=pending.at(-1);clock+=21600000;expiredScope.resolve(scope());eq((await expiring).state,'stale');eq(race.status().state,'signed_out');
 eq(clears>0,true);
 console.log('PASS '+n+' Q34 client report reader assertions');
})().catch(e=>{console.error(e);process.exitCode=1;});
