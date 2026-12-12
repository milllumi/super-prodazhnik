'use strict';
// Advance the synthetic session clock at real SQLite boundaries in this process only.
const assert=require('node:assert/strict'),fs=require('node:fs');
const crypto=require('node:crypto');
const Access=require('./access.cjs'),Store=require('./access-store.cjs'),{create}=require('./server.cjs');
const {offlineFixture}=require('./access-recovery.test.cjs');
const password='private-synthetic-readback-test-only',authorization='Basic '+Buffer.from('staging:'+password).toString('base64');
const issue={action:'issue',target:'fixture-sp',until:86401000,sections:['dayres'],shopKeys:['fixture-a']};
const revoke={action:'revoke',target:issue.target};
let n=0;
function eq(x,y){assert.deepStrictEqual(x,y);n++}
async function scenario(stage,action){
  const {dir,inspect,reconcile}=offlineFixture();
  let time=1000,armed=false,written=false,reads=0,fired=0,app,origin;
  const original=Store.open;
  const expire=()=>{time+=1800000;fired++;armed=false};
  Store.open=(...args)=>{
    const db=original(...args);
    return {...db,
      replace(...values){
        const ok=db.replace(...values);
        if(armed&&ok)written=true;
        return ok;
      },
      read(){
        const result=db.read();
        if(armed&&written)reads++;
        if(armed&&((stage==='ack'&&reads===1)||(stage==='readback'&&reads===2)))expire();
        return result;
      }
    };
  };
  const start=async()=>{
    app=create({password,accessDirectory:dir,now:()=>time});origin=await app.listen();
  };
  const post=async p=>{
    const r=await fetch(origin+'/api/staging',{method:'POST',headers:{authorization,origin,'content-type':'application/json'},body:JSON.stringify(p)});
    return {status:r.status,...await r.json()};
  };
  const login=async()=>{const r=await post({action:'login',login:'demo-tm',pin:'0000'});eq(r.status,200);return r.token};
  const draft=async(token,input)=>{
    const r=await post({action:'access_prepare',token,input});
    eq(r.data.status,'confirmation_required');return r.data.confirmation;
  };
  const commit=(token,confirmation)=>post({action:'access_commit',token,confirmation,confirm:true});
  try{
    Access.provision(dir);await start();
    const token=await login();
    if(action==='revoke')eq((await commit(token,await draft(token,issue))).data.status,'verified');
    // Derive the expected bytes before the fault, independently of the failed response.
    const before=JSON.parse(inspect().record);
    const revision=before.revision+1,{until,sections,shopKeys}=issue;
    const expected={...before,revision,
      grant:{until,sections,shopKeys,revoked:action==='revoke',active:action==='issue'},
      history:[...before.history,{revision,action,at:time,actor:'fixture-tm',until,sections,shopKeys}]};
    const confirmation=await draft(token,action==='issue'?issue:revoke);
    armed=true;
    const result=await commit(token,confirmation);
    eq(fired,1);eq(reads,stage==='ack'?1:2);
    eq(result,{status:401,error:'invalid_session'});
    eq((await post({action:'access_read',token})).status,401);
    await app.close();app=null;
    Store.open=original;
    const locked=inspect();
    eq(locked.revision,action==='issue'?1:2);
    eq(/^[a-f0-9]{32}$/.test(locked.lease),true);
    eq(JSON.parse(locked.record),expected);
    await start();
    const fresh=await login();
    eq((await commit(fresh,confirmation)).data.status,'confirmation_required');
    const read=async()=>(await post({action:'access_read',token:fresh})).data;
    const after=await read();
    eq(after.history.at(-1).action,action);eq(after.grant.revoked,action==='revoke');
    eq(after.affectsPermissions,false);
    eq((await commit(fresh,await draft(fresh,action==='issue'?revoke:issue))).data.status,'unverified');
    eq(await read(),after);
    await app.close();app=null;
    eq(inspect(),locked);
    eq(reconcile(expected,locked.lease,false),false);
    eq(reconcile(before,locked.lease,true),false);
    eq(reconcile({...expected,history:[]},locked.lease,true),false);
    eq(reconcile(expected,'invalid',true),false);
    eq(inspect(),locked);
    eq(reconcile(expected,locked.lease,true),true);
    eq(reconcile(expected,locked.lease,true),false);
    eq({...inspect()},{...locked,lease:null});
    await start();
    const resumed=await login();
    eq((await commit(resumed,confirmation)).data.status,'confirmation_required');
    eq((await post({action:'access_read',token:resumed})).data,after);
    const next=action==='issue'?revoke:issue;
    const approved=await draft(resumed,next);
    eq((await commit(resumed,approved)).data.status,'verified');
    eq((await commit(resumed,approved)).data.status,'confirmation_required');
    const final=inspect(),record=JSON.parse(final.record);
    eq(final.lease,null);eq(final.revision,revision+1);
    eq(record.history.slice(0,-1),expected.history);
    eq(record.history.at(-1).action,next.action);
    eq(record.history.at(-1).at,time);
  }finally{Store.open=original;if(app)await app.close();fs.rmSync(dir,{recursive:true,force:true})}
}
async function boundaries(){
  const {dir,inspect}=offlineFixture();
  let time=1000,app;
  try{
    Access.provision(dir);
    app=create({password,accessDirectory:dir,now:()=>time});
    const origin=await app.listen();
    const post=async body=>{
      const r=await fetch(origin+'/api/staging',{method:'POST',
        headers:{authorization,origin,'content-type':'application/json'},body:JSON.stringify(body)});
      return {status:r.status,...await r.json()};
    };
    const login=async login=>(await post({action:'login',login,pin:'0000'})).token;
    const prepare=async(token,until)=>{
      const r=await post({action:'access_prepare',token,input:{...issue,until}});
      eq(r.data.status,'confirmation_required');return r.data.confirmation;
    };
    const commit=(token,confirmation)=>post({action:'access_commit',token,confirmation,confirm:true});
    const read=async token=>(await post({action:'access_read',token})).data;
    const original=await login('demo-tm'),draft=await prepare(original,5000);
    eq((await post({action:'logout',token:original})).status,200);
    eq((await commit(original,draft)).status,401);
    const local=await login('demo-utt');
    eq((await commit(local,draft)).status,403);
    const fresh=await login('demo-tm');
    eq((await commit(fresh,draft)).data.status,'confirmation_required');
    eq(inspect().revision,0);eq(inspect().lease,null);
    eq((await commit(fresh,await prepare(fresh,5000))).data.status,'verified');
    const saved=inspect();
    for(const now of [4999,5000,5001]){
      time=now;const v=await read(fresh);
      eq(v.grant.active,now<5000);eq(v.grant.revoked,false);
      eq(v.revision,1);eq(v.affectsPermissions,false);eq(inspect(),saved);
    }
    const expired=await prepare(fresh,6000);
    time=6000;
    const result=await commit(fresh,expired);
    eq(result.data.status==='verified',false);eq(inspect(),saved);
    eq((await commit(fresh,await prepare(fresh,9000))).data.status,'verified');
    const renewed=await read(fresh);
    eq(renewed.history.map(x=>[x.action,x.at,x.until]),[['issue',1000,5000],['issue',6000,9000]]);
    eq(renewed.grant.active,true);eq(inspect().lease,null);
    time=9000;eq((await read(fresh)).grant.active,false);
    time=1800999;eq((await read(fresh)).revision,2);
    time=1801000;eq((await post({action:'access_read',token:fresh})).status,401);
    eq((await read(await login('demo-tm'))).revision,2);
  }finally{if(app)await app.close();fs.rmSync(dir,{recursive:true,force:true})}
}
async function run(){
  await boundaries();
  for(const stage of ['ack','readback'])for(const action of ['issue','revoke'])await scenario(stage,action);
  // A direct reader must check authorization again after the snapshot.
  let active=true;
  const client=Access.create({now:()=>{active=false;return 1000},nonce:()=>crypto.randomBytes(16).toString('hex')});
  try{
    await assert.rejects(client.read('ТМ',()=>active),/forbidden/);n++;
  }finally{client.close()}
  console.log('PASS '+n+' session expiry and durable readback assertions');
}
run().catch(e=>{console.error(e);process.exitCode=1});
