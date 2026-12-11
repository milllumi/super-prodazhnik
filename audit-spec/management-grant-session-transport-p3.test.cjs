'use strict';
const Session=require('../q34-client-session.js');
async function run(){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse('2026-12-11T12:00:00Z'),token='12345678-1234-1234-1234-123456789abc',target='демо сп';
 const issue={action:'q34_grant_issue',target,revision:0,until:now+86400000,sections:['dayres'],shopKeys:['демо а']};
 function fixture(role='ТМ',enabled=true){let dispatch,calls=[],clock=now,pending=null,response={ok:true},purges=[];
 const s=Session.create(async r=>{calls.push(copy(r));if(r.action==='q34_session_login')return {ok:true,token,role:['СП','ПТТ','НОВИЧОК'].includes(role)?'seller':'manager',roleTitle:role,expires:new Date(clock+3600000).toISOString()};if(r.action==='q34_session_logout')return {ok:true,allSessions:false};if(pending)await pending(r);return response},{now:()=>clock,purge:r=>{purges.push(r);return true},...(enabled?{isolatedGrantWrite:true,bindIsolatedGrantDispatch:d=>{dispatch=d}}:{})});
 return {s,get dispatch(){return dispatch},calls,purges,advance:n=>clock+=n,set pending(v){pending=v},set response(v){response=v}}}
 const login=async f=>eq((await f.s.login('Демо ТМ','1234')).state,'active','login');
 {cases++;const f=fixture();ck(typeof f.dispatch==='function','private isolated capability');eq(await f.dispatch(issue),null,'signed out');eq(f.calls.length,0,'no signed out call');await login(f);const g=f.s.capture();eq(await f.dispatch(issue),{ok:true},'issue');eq(f.calls.at(-1),{...issue,token},'same session token');ck(g(),'same generation for readback');eq(await f.dispatch({action:'q34_grant_revoke',target,revision:1}),{ok:true},'revoke');ck(!f.s.grantDispatch&&!f.s.token,'no public raw capability');}
 {cases++;const f=fixture('ТМ',false);await login(f);eq(f.dispatch,undefined,'disabled by default');ck(!f.s.grantDispatch,'no public grant');}
 for(const role of ['СП','ПТТ','РТТ','УТТ','НОВИЧОК']){cases++;const f=fixture(role);await login(f);eq(await f.dispatch(issue),null,'role denied');eq(f.calls.length,1,'no protected call');}
 {cases++;const f=fixture();await login(f);for(const r of [{...issue,token},{...issue,owner:'foreign'},{...issue,target:'Демо СП'},{...issue,revision:39},{...issue,until:now},{...issue,sections:['bonus']},{...issue,shopKeys:['демо а','демо а']},{...issue,action:'q34_avatar_set'},{action:'q34_grant_revoke',target,revision:0},Object.defineProperty({...issue},'hidden',{value:1}),{...issue,sections:Object.assign(['dayres'],{hidden:1})}])eq(await f.dispatch(r),null,'invalid request denied');eq(f.calls.length,1,'no malformed dispatch');}
 {cases++;const f=fixture();await login(f);f.response={error:'auth'};eq(await f.dispatch(issue),null,'auth error withheld');eq(f.s.status().state,'signed_out','auth invalidated');}
 {cases++;const f=fixture();await login(f);let start,release;const begun=new Promise(r=>start=r),hold=new Promise(r=>release=r);f.pending=async()=>{start();await hold};const op=f.dispatch(issue);await begun;eq(await f.dispatch(issue),null,'concurrent write denied');eq((await f.s.read('q34_grant_get',{target})).state,'busy','read paused');await f.s.logout();release();eq(await op,null,'old response withheld');eq(f.s.status().state,'signed_out','logout');eq(f.calls.filter(r=>r.action==='q34_grant_issue').length,1,'no duplicate');}
 {cases++;const f=fixture();await login(f);f.advance(3600001);eq(await f.dispatch(issue),null,'expired');eq(f.calls.length,1,'no expired dispatch');}
 {cases++;let thrown=false;try{Session.create(async()=>null,{purge:()=>true,bindIsolatedGrantDispatch:()=>{}})}catch{thrown=true}ck(thrown,'explicit isolation required')}
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
