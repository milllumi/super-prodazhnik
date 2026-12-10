'use strict';
const assert=require('node:assert/strict'),C=require('../q34-client-coordinator.js');
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const period='2026-12',shop={name:'Демо А',code:'001',brand:'блн'},token='12345678-1234-1234-1234-123456789abc',token2='abcdefab-1234-1234-1234-123456789abc';
const status=(roleTitle)=>({state:'active',role:['ТМ','РТТ','УТТ'].includes(roleTitle)?'manager':'seller',roleTitle});
const login=(title,t=token)=>({ok:true,token:t,...status(title),expires:'2026-12-10T18:00:00.000Z'});
const tm={ok:true,format:'q34-data-v1',period,profile:{name:'Демо ТМ',role:'ТМ',manager:true},shops:[shop],incomplete:true,payrollConfirmed:false};
const scope={ok:true,scopeOnly:true,until:null,period,section:'dayres',salons:[shop]};
const daily={ok:true,status:'ok',format:'q34-results-v1',period,section:'dayres',asOf:'02.12.2026',day:2,shops:[{...shop,directions:Object.fromEntries(['phones','acc','serv','sim','ins'].map(k=>[k,{actual:[0,1]}]))}],missing:0};
const team={ok:true,format:'q34-team-v1',period,payrollConfirmed:false,rows:[]};
(async()=>{
 for(const title of ['ТМ','РТТ','УТТ','СП','ПТТ','НОВИЧОК']){
  const v=C.catalog(status(title),true),ids=v.reports.map(r=>r.id);
  eq(v.productionReady,false);eq(v.newsGate,'pending');eq(ids.includes('dayResults'),title==='ТМ');eq(ids.includes('team'),title==='ТМ');eq(ids.includes('rut'),['РТТ','УТТ'].includes(title));eq(ids.includes('personal'),['СП','ПТТ'].includes(title));eq(ids.includes('vmrManual'),title!=='НОВИЧОК');
  eq(v.pinned.some(x=>x.id==='rating'),['СП','ПТТ','НОВИЧОК'].includes(title));
 }
 eq(C.catalog({state:'active',role:'seller',roleTitle:'ТМ'}).reports,[]);
 let queue=[],calls=[],purges=[],clears=0;
 const c=C.create(async b=>{calls.push(b);if(!queue.length)throw Error('unexpected');return queue.shift();},{now:()=>Date.parse('2026-12-10T12:00:00Z'),purge:r=>purges.push(r),clearView:()=>{clears++;}});
 eq((await c.load('team',period)).state,'signed_out');queue.push(login('ТМ'));await c.login('Демо ТМ','1234');calls.length=0;
 for(const id of ['q34_team_get','__proto__','constructor','rating','unknown'])eq((await c.load(id,period)).state,'invalid_request');
 for(const [id,p] of [['team',{token}],['team',{owner:'other'}],['dayResults',{section:'dayplan'}],['eco',{kind:'op'}],['dov',{code:'',pct:0}],['vmrAnalytics',{filter:[]} ]])eq((await c.load(id,period,p)).state,'invalid_request');
 eq((await c.load('motivation',period)).state,'forbidden');eq((await c.load('team','2026-13')).state,'invalid_request');eq(calls.length,0);
 queue.push(scope,daily,scope);let r=await c.load('dayResults',period);eq(r.state,'ready');eq(r.report,'dayResults');eq(r.data.shops[0].directions.sim.actual,[0,1]);
 calls.length=0;queue.push(tm,team,tm);r=await c.load('team',period);eq(r.state,'partial');eq(r.data.rows,[]);eq(calls.map(x=>x.action),['q34_data_get','q34_team_get','q34_data_get']);eq(c.read,undefined);
 queue.push(tm,{error:'auth'});eq((await c.load('team',period)).data,null);eq(c.status().state,'signed_out');eq(purges.at(-1),'signed_out');
 let pending=[];const race=C.create(b=>new Promise(resolve=>pending.push({b,resolve})),{now:()=>Date.parse('2026-12-10T12:00:00Z'),purge:()=>{},clearView:()=>{}});
 const turn=()=>new Promise(resolve=>setImmediate(resolve));
 async function sign(t=token){const x=race.login('Демо ТМ','1234');pending.at(-1).resolve(login('ТМ',t));await x;}
 await sign();let old=race.load('dayResults',period);pending.at(-1).resolve(scope);await turn();const oldReport=pending.at(-1);eq(oldReport.b.action,'q34_daily_get');
 let next=race.load('team',period);const fresh=pending.at(-1);oldReport.resolve(daily);eq((await old).state,'stale');fresh.resolve(tm);await turn();pending.at(-1).resolve(team);await turn();pending.at(-1).resolve(tm);eq((await next).state,'partial');
 let old2=race.load('team',period);const oldScope=pending.at(-1);race.cancel();oldScope.resolve(tm);eq((await old2).state,'stale');
 let old3=race.load('team',period);const old3Scope=pending.at(-1);let out=race.logout();pending.at(-1).resolve({ok:true,allSessions:false});await out;await sign(token2);old3Scope.resolve(tm);eq((await old3).state,'stale');
 eq(clears>0,true);
 console.log('PASS '+n+' Q34 client coordinator assertions');
})().catch(e=>{console.error(e);process.exitCode=1;});
