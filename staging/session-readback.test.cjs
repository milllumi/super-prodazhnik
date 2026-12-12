'use strict';
// Advance the synthetic session clock at real SQLite boundaries in this process only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const os=require('node:os'),crypto=require('node:crypto');
const Access=require('./access.cjs'),Store=require('./access-store.cjs'),{create}=require('./server.cjs');
const {DatabaseSync}=require('node:sqlite');
const password='private-synthetic-readback-test-only',authorization='Basic '+Buffer.from('staging:'+password).toString('base64');
const issue={action:'issue',target:'fixture-sp',until:86401000,sections:['dayres'],shopKeys:['fixture-a']};
const revoke={action:'revoke',target:issue.target};
let n=0;
function eq(x,y){assert.deepStrictEqual(x,y);n++}
async function scenario(stage,action){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sp-session-'));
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
    const confirmation=await draft(token,action==='issue'?issue:revoke);
    armed=true;
    const result=await commit(token,confirmation);
    eq(fired,1);eq(reads,stage==='ack'?1:2);
    eq(result,{status:401,error:'invalid_session'});
    eq((await post({action:'access_read',token})).status,401);
    await app.close();app=null;
    Store.open=original;
    const db=new DatabaseSync(path.join(dir,'staging-access.sqlite'),{readOnly:true});
    try{
      const row=db.prepare('SELECT revision,lease FROM fixture').get();
      eq(row.revision,action==='issue'?1:2);
      eq(/^[a-f0-9]{32}$/.test(row.lease),true);
    }finally{db.close()}
    await start();
    const fresh=await login();
    eq((await commit(fresh,confirmation)).data.status,'confirmation_required');
    const read=async()=>(await post({action:'access_read',token:fresh})).data;
    const after=await read();
    eq(after.history.at(-1).action,action);eq(after.grant.revoked,action==='revoke');
    eq(after.affectsPermissions,false);
    eq((await commit(fresh,await draft(fresh,action==='issue'?revoke:issue))).data.status,'unverified');
    eq(await read(),after);
  }finally{Store.open=original;if(app)await app.close();fs.rmSync(dir,{recursive:true,force:true})}
}
async function run(){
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
