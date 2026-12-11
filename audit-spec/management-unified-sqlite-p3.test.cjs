'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Storage=require('./management-write-store-p3.cjs'),Bridge=require('./management-unified-sqlite-p3.cjs');
async function run(){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse('2026-12-11T12:00:00Z'),period='2026-12',token='12345678-1234-1234-1234-123456789abc',actor='демо тм',target='демо сп',shop={code:'001',name:'Демо А',brand:'блн'},salon={key:'демо а',...shop};
 function fixture(mode){
 let writes=0,record={ok:true,target,period,revision:0,availableSalons:[salon],grant:null,history:[],historyLimit:40};
 const scope={role:'TM',canSystem:true,period,actor,now,targets:[{key:target,label:'Демо СП',role:'СП',salons:[salon]}]};
 const transport=async r=>{switch(r.action){
 case 'q34_session_login':return {ok:true,token,role:'manager',roleTitle:'ТМ',expires:new Date(now+3600000).toISOString()};
 case 'q34_data_get':return {ok:true,format:'q34-data-v1',period,profile:{name:'Демо ТМ',role:'ТМ',manager:true},shops:[shop],incomplete:true,payrollConfirmed:false};
 case 'q34_team_get':return {ok:true,format:'q34-team-v1',period,payrollConfirmed:false,rows:[{name:'Демо СП',role:'СП',salon:shop.name,code:shop.code,hours:10,mainHours:10,salonCount:1,salesBonusEstimate:null,sourceStatus:'unconfirmed',payrollConfirmed:false}]};
 case 'q34_grant_get':return copy(record);
 case 'q34_grant_issue':case 'q34_grant_revoke':{if(r.token!==token||r.revision!==record.revision)throw Error('scope or revision');writes++;const issue=r.action==='q34_grant_issue';record.revision++;record.grant=issue?{until:r.until,sections:r.sections,shopKeys:r.shopKeys,active:true,revoked:false}:{...record.grant,active:false,revoked:true};record.history.push({revision:record.revision,action:issue?'issue':'revoke',at:now,actor,until:record.grant.until,sections:record.grant.sections,shopKeys:record.grant.shopKeys});if(mode==='lost')throw Error('lost');return copy(record)}
 default:throw Error('unexpected '+r.action)}};
 return {transport,options:{isolatedReadBridge:true,isolatedGrantWrite:true,now:()=>now,purge:()=>true,clearView:()=>true,readContext:async()=>({role:'TM',actor,period,now,access:copy(scope),system:null,summary:null,discrepancy:null}),readReport:async()=>{throw Error('not used')}},input:{action:'issue',target,until:now+86400000,sections:['dayres'],shopKeys:[salon.key]},get writes(){return writes}};
 }
 const login=async u=>eq((await u.login('Демо ТМ','1234')).state,'active','login');
 for(const mode of ['normal','lost','concurrent']){
 cases++;const directory=fs.mkdtempSync(path.join(os.tmpdir(),'super-unified-')),o={directory,isolatedWriteTest:true},f=fixture(mode);let a,b,s;
 try{Storage.provision(o);a=Bridge.open(f.transport,f.options,o);await login(a);ck(!a.store&&!a.reconcile&&!a.write,'no raw storage/write');const w=await a.open('accessWrite'),d=await w.prepare(f.input);eq(d.status,'confirmation_required','prepare');eq(f.writes,0,'no early write');
 if(mode==='concurrent'){b=Bridge.open(f.transport,f.options,o);await login(b);const w2=await b.open('accessWrite'),d2=await w2.prepare(f.input);eq(d2.status,'confirmation_required','second draft');const r=await Promise.all([w.commit(d.token,true),w2.commit(d2.token,true)]);eq(r.filter(v=>v.status==='verified').length,1,'one winner');eq(f.writes,1,'one dispatch');continue}
 eq((await w.commit(d.token,true)).status,mode==='normal'?'verified':'observed_unattributed','outcome');eq(f.writes,1,'one dispatch');a.close();ck(!a.checkSession()&&!w.capture()(),'closed session view');a=null;s=Storage.open(o);const record=s.read();if(mode==='normal')eq(record,null,'released');else ck(record&&record.lease.length===32,'durable lease');s.close();s=null;
 b=Bridge.open(f.transport,f.options,o);await login(b);const w2=await b.open('accessWrite'),d2=await w2.prepare({action:'revoke',target});eq(d2.status,'confirmation_required','new instance preflight');eq((await w2.commit(d2.token,true)).status,mode==='normal'?'verified':'unverified','new instance outcome');eq(f.writes,mode==='normal'?2:1,'no repeat');
 }finally{a?.close();b?.close();s?.close();fs.rmSync(directory,{recursive:true,force:true})}
 }
 {cases++;const f=fixture('normal'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'super-unified-')),o={directory,isolatedWriteTest:true};try{let rejected=false;try{Bridge.open(f.transport,f.options,o)}catch{rejected=true}ck(rejected,'no auto-provision');eq(fs.readdirSync(directory),[],'no file created');Storage.provision(o);for(const opts of [{...f.options,isolatedGrantWrite:false},{...f.options,grantStore:{}},{...f.options,grantNonce:()=>''}]){let denied=false;try{Bridge.open(f.transport,opts,o)}catch{denied=true}ck(denied,'explicit isolated native store only')}eq(f.writes,0,'no mutation')}finally{fs.rmSync(directory,{recursive:true,force:true})}}
 {cases++;const f=fixture('normal'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'super-unified-')),o={directory,isolatedWriteTest:true};let a;
 try{Storage.provision(o);let start,release;const begun=new Promise(r=>start=r),hold=new Promise(r=>release=r);a=Bridge.open(async req=>{if(req.action==='q34_session_login'){start();await hold}return f.transport(req)},f.options,o);const pending=a.login('Демо ТМ','1234');await begun;a.close();release();let denied=false;try{await pending}catch{denied=true}ck(denied,'late login suppressed after close');ck(!a.checkSession(),'closed instance');eq(f.writes,0,'no write after close')}finally{a?.close();fs.rmSync(directory,{recursive:true,force:true})}}
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};
