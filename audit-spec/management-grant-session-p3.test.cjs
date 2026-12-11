'use strict';
const Unified=require('./management-unified-reader-p3.cjs');
async function run(){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse('2026-12-11T12:00:00Z'),period='2026-12',token='12345678-1234-1234-1234-123456789abc',actor='демо тм',target='демо сп',shop={code:'001',name:'Демо А',brand:'блн'},salon={key:'демо а',name:shop.name,code:shop.code,brand:shop.brand};
 const reject=async f=>{let denied=false;try{await f()}catch{denied=true}ck(denied,'denied')};
 function fixture(mode='normal',title='ТМ',enabled=true){
  let lease=null,nonce=0,writes=0,clock=now,record={ok:true,target,period,revision:0,availableSalons:[salon],grant:null,history:[],historyLimit:40},pending=null,revoked=false;
  const calls=[],scope={role:'TM',canSystem:true,period,actor,now,targets:[{key:target,label:'Демо СП',role:'СП',salons:[salon]}]},context={role:'TM',actor,period,now,access:scope,system:null,summary:null,discrepancy:null};
  const store={compareAndSwap:async(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(lease))return false;lease=copy(b);return true}};
  const transport=async r=>{calls.push(copy(r));switch(r.action){
   case 'q34_session_login':return {ok:true,token,role:['СП','ПТТ','НОВИЧОК'].includes(title)?'seller':'manager',roleTitle:title,expires:new Date(clock+3600000).toISOString()};
   case 'q34_session_logout':return {ok:true,allSessions:false};
   case 'q34_data_get':return {ok:true,format:'q34-data-v1',period,profile:{name:'Демо ТМ',role:'ТМ',manager:true},shops:[shop],incomplete:true,payrollConfirmed:false};
   case 'q34_team_get':return {ok:true,format:'q34-team-v1',period,payrollConfirmed:false,rows:[{name:'Демо СП',role:'СП',salon:shop.name,code:shop.code,hours:10,mainHours:10,salonCount:1,salesBonusEstimate:null,sourceStatus:'unconfirmed',payrollConfirmed:false}]};
   case 'q34_grant_get':return revoked?{error:'auth'}:copy(record);
   case 'q34_grant_issue':case 'q34_grant_revoke':{
    if(r.token!==token||r.target!==target||r.revision!==record.revision)throw Error('wrong scope');
    writes++;const issue=r.action==='q34_grant_issue';record.revision++;record.grant=issue?{until:r.until,sections:r.sections,shopKeys:r.shopKeys,revoked:false,active:true}:{...record.grant,revoked:true,active:false};
    record.history.push({revision:record.revision,action:issue?'issue':'revoke',at:clock,actor,until:record.grant.until,sections:record.grant.sections,shopKeys:record.grant.shopKeys});
    if(pending)await pending();
    if(mode==='lost')throw Error('lost');
    if(mode==='auth'){revoked=true;return {error:'auth'}}
    return copy(record);
   }
   default:throw Error('unexpected '+r.action);
  }};
  const options={isolatedReadBridge:true,now:()=>clock,purge:()=>true,clearView:()=>true,readContext:async()=>({...copy(context),now:clock,access:{...copy(scope),now:clock}}),readReport:async()=>{throw Error('no report')},...(enabled?{isolatedGrantWrite:true,grantStore:store,grantNonce:()=> (++nonce).toString(16).padStart(32,'0')}:{})};
  const u=Unified.create(transport,options);return {u,scope,context,calls,store,input:{action:'issue',target,until:now+86400000,sections:['dayres'],shopKeys:[salon.key]},get writes(){return writes},get lease(){return lease},set pending(v){pending=v},advance:n=>clock+=n};
 }
 const login=async f=>eq((await f.u.login('Демо ТМ','1234')).state,'active','login');
 {cases++;const f=fixture();await login(f);const ro=await f.u.open('access');ck(!ro.write&&!ro.commit,'normal access read only');const w=await f.u.open('accessWrite');ck(!w.write&&!w.journal&&!w.readScope&&!f.u.write,'no raw capability');ck(!ro.capture()(),'old view invalid');const d=await w.prepare(f.input);eq(d.status,'confirmation_required','draft');eq(f.writes,0,'no write before confirmation');eq((await w.commit(d.token,false)).status,'confirmation_required','explicit confirmation');eq(f.writes,0,'still no write');eq(await w.commit(d.token,true),{status:'verified',revision:1},'issue verified');eq(f.lease,null,'lease released');const r=await w.prepare({action:'revoke',target});eq(await w.commit(r.token,true),{status:'verified',revision:2},'revoke verified');eq(f.writes,2,'two dispatches');ck(f.calls.filter(x=>x.action.startsWith('q34_grant_')).every(x=>x.token===token),'same session token');ck(f.calls.filter(x=>['q34_grant_issue','q34_grant_revoke'].includes(x.action)).every(x=>!Object.hasOwn(x,'owner')),'no injected owner');}
 {cases++;const f=fixture('normal','ТМ',false);await login(f);await reject(()=>f.u.open('accessWrite'));eq(f.writes,0,'disabled by default')}
 for(const role of ['СП','ПТТ','РТТ','УТТ','НОВИЧОК']){cases++;const f=fixture('normal',role);await login(f);await reject(()=>f.u.open('accessWrite'));eq(f.writes,0,'role denied')}
 {cases++;const f=fixture();await reject(()=>f.u.open('accessWrite'));eq(f.calls.length,0,'signed out no dispatch')}
 {cases++;const f=fixture();await login(f);const w=await f.u.open('accessWrite');const d=await w.prepare({...f.input,target:'foreign'});ck(d.status!=='confirmation_required','foreign target');eq(f.writes,0,'foreign no dispatch')}
 {cases++;const f=fixture();await login(f);const w=await f.u.open('accessWrite'),d=await w.prepare(f.input);await f.u.open('access');ck(!w.capture()(),'switch revokes');ck((await w.commit(d.token,true)).status!=='verified','stale confirmation');eq(f.writes,0,'stale no dispatch')}
 for(const mode of ['lost','auth']){cases++;const f=fixture(mode);await login(f);const w=await f.u.open('accessWrite'),d=await w.prepare(f.input),r=await w.commit(d.token,true);ck(['unverified','observed_unattributed'].includes(r.status),'unknown outcome');ck(f.lease!==null,'lease retained');eq(f.writes,1,'one dispatch');if(mode==='auth')eq(f.u.status().state,'signed_out','session discarded');else{const again=await f.u.open('accessWrite'),d2=await again.prepare(f.input);eq(d2.status,'confirmation_required','new draft');eq((await again.commit(d2.token,true)).status,'unverified','retained lane');eq(f.writes,1,'no repeat')}}
 {cases++;const f=fixture();await login(f);const w=await f.u.open('accessWrite'),d=await w.prepare(f.input);let start,release;const begun=new Promise(r=>start=r),hold=new Promise(r=>release=r);f.pending=async()=>{start();await hold};const op=w.commit(d.token,true);await begun;await f.u.logout();release();ck((await op).status!=='verified','logout in flight');ck(f.lease!==null,'uncertain lane retained');eq(f.writes,1,'no duplicate');}
 function dom(){const events={},focus=[],root={innerHTML:'',contains:()=>true,replaceChildren(){this.innerHTML=''},addEventListener:(k,f)=>events[k]=f,removeEventListener:k=>delete events[k],querySelector:q=>({focus:()=>focus.push(q)})};
 const change=(k,value,checked)=>events.change({target:{value,checked,matches:q=>q==='['+k+']',getAttribute:()=>value}});
 const click=async a=>{events.click?.({target:{closest:()=>({getAttribute:()=>a,disabled:false})}});for(let i=0;i<2000;i++)await Promise.resolve()};
 return {root,events,focus,change,click,fill(){change('data-grant-section','dayres',true);change('data-grant-shop','0',true);change('data-grant-days','2')}}}
 {cases++;const f=fixture(),v=dom();await login(f);const m=await f.u.mountAccessEditor(v.root);ck(m.checkSession(),'mounted same session');ck(!m.commit&&!m.prepare,'no raw UI write');v.fill();await v.click('issue');ck(v.root.innerHTML.includes('Подтвердите выдачу'),'visible confirmation');eq(f.writes,0,'no early write');await v.click('confirm');eq(f.writes,1,'UI issue');ck(v.root.innerHTML.includes('подтверждена контрольным чтением'),'UI verified');await v.click('revoke');await v.click('confirm');eq(f.writes,2,'UI revoke');eq(f.lease,null,'UI lease released');ck(f.calls.filter(x=>x.action.startsWith('q34_grant_')).every(x=>x.token===token),'same session UI');await f.u.open('access');eq(v.root.innerHTML,'','view switch cleared');eq(Object.keys(v.events),[],'listeners removed');ck(!m.checkSession(),'old editor invalid')}
 {cases++;const f=fixture('lost'),v=dom();await login(f);await f.u.mountAccessEditor(v.root);v.fill();await v.click('issue');await v.click('confirm');eq(f.writes,1,'lost UI dispatch');ck(v.root.innerHTML.includes('Повторная запись заблокирована'),'UI unknown lock');ck(f.lease!==null,'persistent lane retained');await v.click('issue');eq(f.writes,1,'no repeat');await f.u.logout();eq(v.root.innerHTML,'','logout cleared');eq(Object.keys(v.events),[],'logout listeners removed')}
 {cases++;const f=fixture(),v=dom();await login(f);await f.u.mountAccessEditor(v.root);v.fill();await v.click('issue');await f.u.logout();await v.click('confirm');eq(f.writes,0,'logout before confirmation');eq(v.root.innerHTML,'','no stale screen')}
 {cases++;const f=fixture('normal','ТМ',false);await login(f);eq(f.u.mountAccessEditor,undefined,'UI mutation disabled by default')}
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
