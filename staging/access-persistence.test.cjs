'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Access=require('./access.cjs'),Store=require('./access-store.cjs'),{create}=require('./server.cjs');
async function run(){let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sp-persist-')),password='fixture-private-gate-not-production-123456',authorization='Basic '+Buffer.from('staging:'+password).toString('base64');let now=1000,app,origin,token;
 const start=async()=>{app=create({password,now:()=>now,accessDirectory:dir});origin=await app.listen()};
 const post=async p=>{const r=await fetch(origin+'/api/staging',{method:'POST',headers:{authorization,origin,'content-type':'application/json'},body:JSON.stringify(p)});return {status:r.status,...await r.json()}};
 const login=async()=>{const v=await post({action:'login',login:'demo-tm',pin:'0000'});eq(v.status,200);token=v.token;return token};
 const call=async(action,extra={})=>{const v=await post({action,token,...extra});eq(v.status,200);return v.data};
 const issue=()=>({action:'issue',target:'fixture-sp',until:now+86400000,sections:['dayres'],shopKeys:['fixture-a']});
 const restart=async()=>{await app.close();app=null;await start()};
 try{
  assert.throws(()=>create({password,accessDirectory:dir}));n++;Access.provision(dir);await start();await login();eq((await call('access_read')).revision,0);
  let d=await call('access_prepare',{input:issue()});eq(d.status,'confirmation_required');eq((await call('access_commit',{confirmation:d.confirmation,confirm:true})).status,'verified');
  const before=await call('access_read');eq(before.revision,1);eq(before.affectsPermissions,false);d=await call('access_prepare',{input:{action:'revoke',target:'fixture-sp'}});eq(d.status,'confirmation_required');const prior=token;
  await restart();eq((await post({action:'access_read',token:prior})).status,401);await login();eq(await call('access_read'),before);eq((await call('access_commit',{confirmation:d.confirmation,confirm:true})).status,'confirmation_required');
  d=await call('access_prepare',{input:{action:'revoke',target:'fixture-sp'}});eq((await call('access_commit',{confirmation:d.confirmation,confirm:true})).status,'verified');
  await restart();await login();let record=await call('access_read');eq(record.revision,2);eq(record.grant.revoked,true);eq(record.history.map(h=>h.action),['issue','revoke']);
  // The token is still active just before expiry. A newly prepared confirmation
  // must be unusable at the exact boundary, even under a fresh TM session.
  const expiring=token;
  now+=1799999;
  eq((await post({action:'session',token:expiring})).status,200);
  const pending=await call('access_prepare',{input:issue()});
  eq(pending.status,'confirmation_required');
  now++;
  const attempt={action:'access_commit',token:expiring,confirmation:pending.confirmation,confirm:true};
  eq((await post(attempt)).status,401);
  eq((await post({action:'session',token:expiring})).status,401);
  await login();
  eq((await call('access_commit',{confirmation:pending.confirmation,confirm:true})).status,'confirmation_required');
  eq(await call('access_read'),record);
  await restart();await login();eq(await call('access_read'),record);
  await app.close();app=null;const raw=Store.open({directory:dir,isolatedWriteTest:true},x=>x?.target==='fixture-sp');try{eq(raw.compareAndSwap(null,{version:1,lease:'c'.repeat(32)}),true)}finally{raw.close()}
  await start();await login();d=await call('access_prepare',{input:issue()});eq(d.status,'confirmation_required');eq((await call('access_commit',{confirmation:d.confirmation,confirm:true})).status,'unverified');eq(await call('access_read'),record);eq((await post({action:'access_unlock',token})).status,400);
  await restart();await login();d=await call('access_prepare',{input:issue()});eq((await call('access_commit',{confirmation:d.confirmation,confirm:true})).status,'unverified');eq((await call('access_read')).revision,2);return n;
 }finally{if(app)await app.close();fs.rmSync(dir,{recursive:true,force:true})}
}
if(require.main===module)run().then(n=>console.log('PASS '+n+' native persistent HTTP assertions')).catch(e=>{console.error(e);process.exitCode=1});module.exports={run};
