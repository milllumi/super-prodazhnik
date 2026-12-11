'use strict';
// Actual Apps Script grant route with synthetic physical I/O, existing writer and scoped provider.
const Provider=require('./management-provider-p3.cjs'),Writer=require('./management-grant-write-p2.cjs');
async function run(makeServer){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse('2026-12-11T12:00:00Z'),period='2026-12',token='12345678-1234-1234-1234-123456789abc',actor='демо тм',target='демо сп';
 const shop={key:'демо а',name:'Демо А',code:'001',brand:'блн'};
 function fixture(mode='normal'){
  const users=[{key:actor,name:'Демо ТМ',roleTitle:'ТМ',manager:true},{key:target,name:'Демо СП',roleTitle:'СП',manager:false}];
  const scope={role:'TM',canSystem:true,period,actor,now,targets:[{key:target,label:'Демо СП',role:'СП',salons:[shop]}]};
  let property=null,lease=null,writes=0,auth=0,locked=false,locks=0,releases=0,active=true,flag='1',revoked=false,mutations=0,nonce=0;
  const territory=[['Салон','Салон','РДО / ТМ / ВрИО ТМ / Партнер','Код ТТ','Бренд'],[shop.name,shop.name,'Демо ТМ',shop.code,'Билайн']];
  const hours=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],[shop.name,'Демо СП',10,shop.name,10]];
  const sheet={getLastRow:()=>hours.length,getRange:()=>({getValues:()=>copy(hours)})},book={getName:()=> 'KPI ОСС декабрь 26'};
  const props={getProperty:k=>k==='Q34_GUEST_ENABLED'?flag:k.startsWith('q34:grant:v1:')?property:null,setProperty:(k,v)=>{
   if(!locked)throw Error('no lock');writes++;
   if(mode==='drop')return;
   property=mode==='corrupt'?v.slice(0,-1):v;
   if(mode==='lost')throw Error('lost after write');
   if(mode==='revoke-after')revoked=true;
   if(mode==='disable-after')flag='0';
   if(mode==='scope-after')territory[1][3]='999';
  }};
  const io={Date:class extends Date{static now(){return now}},PropertiesService:{getScriptProperties:()=>props},LockService:{getScriptLock:()=>({tryLock:()=>{locks++;locked=true;return true},releaseLock:()=>{releases++;locked=false}})},
   ss_:()=>({}),sessionUser_:(_s,t,ctx)=>{auth++;if(t!==token||revoked)return null;ctx.access=copy(users);return ctx.access[0]},
   kpiSpreadsheetIdRaw_:()=> 'fixture-book',SpreadsheetApp:{openById:()=>book},readScheduleRaw_:()=>({cal:{year:2026,month:12}}),rutFreshGrid_:()=>copy(territory),sheetByName_:()=>sheet};
  const route=makeServer(io),read=r=>copy(route({...r,token})),write=async r=>{mutations++;return read(r)};
  const host={isolatedWriteTest:true,capture:()=>()=>active,readScope:async()=>copy(scope),read:async r=>read(r),write,nonce:()=> (++nonce).toString(16).padStart(32,'0'),store:{compareAndSwap:async(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(lease))return false;lease=copy(b);return true}}};
  return {route,host,read,scope,users,territory,hours,input:{action:'issue',target,until:now+86400000,sections:['dayres'],shopKeys:[shop.key]},get writes(){return writes},get mutations(){return mutations},get auth(){return auth},get locks(){return locks},get releases(){return releases},get lease(){return lease},get property(){return property},relogin:()=>{active=true;revoked=false;flag='1'}};
 }
 {cases++;const f=fixture(),w=Writer.create(Provider.create(f.host)),d=await w.prepare(f.input);eq(d.status,'confirmation_required','actual server initial read');eq(f.writes,0,'no write before confirmation');const a=await w.commit(d.token,true);eq(a,{status:'verified',revision:1},'issue persisted and verified');eq(f.writes,1,'one issue');eq(f.lease,null,'lease released');const r=await w.prepare({action:'revoke',target});eq(r.status,'confirmation_required','revoke draft');eq(await w.commit(r.token,true),{status:'verified',revision:2},'revoke persisted');eq(f.writes,2,'two writes');eq(JSON.parse(f.property).history.map(h=>h.action),['issue','revoke'],'actual server history');eq(f.read({action:'q34_grant_get',target}).grant.active,false,'revoked readback');eq(f.locks,f.releases,'lock released');}
 for(const mode of ['drop','corrupt','lost','revoke-after','disable-after','scope-after']){
  cases++;const f=fixture(mode),w=Writer.create(Provider.create(f.host)),d=await w.prepare(f.input);eq(d.status,'confirmation_required','prepared '+mode);const a=await w.commit(d.token,true);ck(['unverified','observed_unattributed'].includes(a.status),'unknown outcome '+mode);eq(f.writes,1,'one write '+mode);ck(f.lease!==null,'durable lock '+mode);eq(f.locks,f.releases,'lock released '+mode);f.relogin();const w2=Writer.create(Provider.create(f.host)),d2=await w2.prepare(f.input);if(d2.status==='confirmation_required')await w2.commit(d2.token,true);eq(f.writes,1,'no duplicate '+mode);
 }
 {cases++;const f=fixture();eq(f.route({action:'q34_grant_get',token,target,owner:'foreign'}).error,'bad_request','extra scope rejected');eq(f.auth,0,'no auth read for malformed');eq(f.route({action:'q34_grant_revoke',token,target}).error,'bad_request','missing revision');eq(f.writes,0,'no writes');}
 {cases++;const f=fixture();const req={action:'q34_grant_issue',token,target,revision:0,until:now+86400000,sections:['dayres'],shopKeys:[shop.key]};eq(f.route({...req,target:'foreign'}).error,'forbidden','foreign target');eq(f.route({...req,shopKeys:['foreign']}).error,'bad_scope','foreign shop');eq(f.route({...req,revision:1}).error,'revision_conflict','stale revision');eq(f.writes,0,'no unauthorized writes');}
 {cases++;const f=fixture('drop'),r=f.route({action:'q34_grant_issue',token,target,revision:0,until:now+86400000,sections:['dayres'],shopKeys:[shop.key]});eq(r.error,'source_unavailable','server must not acknowledge dropped persistence');eq(f.property,null,'not persisted');}
 {cases++;const f=fixture('revoke-after'),r=f.route({action:'q34_grant_issue',token,target,revision:0,until:now+86400000,sections:['dayres'],shopKeys:[shop.key]});eq(r.error,'source_unavailable','no grant details after post-write auth revocation');ck(f.property!==null,'mutation may have committed');}
 return {checks,cases};
}
function nativeServer(io){const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');const c=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),c);Object.assign(c,io);return req=>c.q34AdminRoute_(req)}
if(require.main===module)run(nativeServer).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
