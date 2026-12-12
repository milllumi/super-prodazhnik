'use strict';
// Actual independent Node processes share only a private synthetic SQLite fixture.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),Access=require('./access.cjs');
async function run(){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'sp-cross-process-')),password='cross-process-fixture-gate-not-production-0123456',authorization='Basic '+Buffer.from('staging:'+password).toString('base64'),children=new Set();let n=0;
 const eq=(a,b)=>{assert.deepEqual(a,b);n++};
 async function start(){
  const child=spawn(process.execPath,['-e',"const {create}=require(process.argv[1]);const app=create({password:process.env.STAGING_GATE_PASSWORD,accessDirectory:process.env.STAGING_ACCESS_DIRECTORY,now:()=>1000});app.listen().then(x=>console.log(x)).catch(e=>{console.error(e);process.exit(1)});",require.resolve('./server.cjs')],{env:{...process.env,STAGING_GATE_PASSWORD:password,STAGING_ACCESS_DIRECTORY:directory},stdio:['ignore','pipe','pipe']});
  children.add(child);let errors='',buffer='';child.stderr.on('data',x=>{errors+=x});
  const origin=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('fixture startup timeout')),5000);const finish=(fn,v)=>{clearTimeout(timer);fn(v)};child.once('error',e=>finish(reject,e));child.once('exit',code=>finish(reject,Error('fixture exited '+code+' '+errors)));child.stdout.on('data',x=>{buffer+=x;const line=buffer.split('\n')[0];if(/^http:\/\/127\.0\.0\.1:\d+$/.test(line))finish(resolve,line)})});
  return {child,origin};
 }
 async function stop(a){if(a.child.exitCode===null&&a.child.signalCode===null){const exited=once(a.child,'exit');a.child.kill('SIGKILL');await exited}children.delete(a.child)}
 async function post(a,p){const r=await fetch(a.origin+'/api/staging',{method:'POST',headers:{authorization,origin:a.origin,'content-type':'application/json'},body:JSON.stringify(p),signal:AbortSignal.timeout(5000)});return {status:r.status,...await r.json()}}
 async function login(a){const r=await post(a,{action:'login',login:'demo-tm',pin:'0000'});eq(r.status,200);return r.token}
 async function read(a,token){const r=await post(a,{action:'access_read',token});eq(r.status,200);return r.data}
 async function prepare(a,token,input){const r=await post(a,{action:'access_prepare',token,input});eq(r.status,200);eq(r.data.status,'confirmation_required');return r.data.confirmation}
 async function commit(a,token,confirmation){const r=await post(a,{action:'access_commit',token,confirmation,confirm:true});eq(r.status,200);return r.data}
 try{
  Access.provision(directory);let a=await start(),b=await start();const ta=await login(a),tb=await login(b);
  const ia={action:'issue',target:'fixture-sp',until:86401000,sections:['dayres'],shopKeys:['fixture-a']},ib={...ia,sections:['dayplan'],shopKeys:['fixture-b']};
  const [ca,cb]=await Promise.all([prepare(a,ta,ia),prepare(b,tb,ib)]);
  const results=await Promise.all([commit(a,ta,ca),commit(b,tb,cb)]);eq(results.filter(z=>z.status==='verified').length,1);eq(results.filter(z=>['conflict','unverified'].includes(z.status)).length,1);
  const record=await read(a,ta);eq(await read(b,tb),record);eq(record.revision,1);eq(record.history.length,1);eq(record.grant.sections,results[0].status==='verified'?ia.sections:ib.sections);eq(record.grant.shopKeys,results[0].status==='verified'?ia.shopKeys:ib.shopKeys);eq(record.affectsPermissions,false);
  // Kill both processes without graceful close; committed record survives, sessions do not.
  await Promise.all([stop(a),stop(b)]);a=await start();eq((await post(a,{action:'access_read',token:ta})).status,401);eq((await post(a,{action:'access_read',token:tb})).status,401);const fresh=await login(a);eq(await read(a,fresh),record);eq((await commit(a,fresh,ca)).status,'confirmation_required');eq((await commit(a,fresh,cb)).status,'confirmation_required');
  const revoke=await prepare(a,fresh,{action:'revoke',target:'fixture-sp'});eq((await commit(a,fresh,revoke)).status,'verified');const final=await read(a,fresh);eq(final.revision,2);eq(final.history.map(h=>h.action),['issue','revoke']);eq(final.grant.revoked,true);
  await stop(a);a=await start();const last=await login(a);eq(await read(a,last),final);
  // A logout after prepare must not let a stale request race a valid writer.
  b=await start();
  for(const action of ['issue','revoke']){
    const stale=await login(a),peer=await login(b);
    const input=action==='issue'?ib:{action:'revoke',target:'fixture-sp'};
    const base=await read(a,last);
    const staleId=await prepare(a,stale,input),peerId=await prepare(b,peer,input);
    eq((await post(a,{action:'logout',token:stale})).status,200);
    eq((await post(a,{action:'access_read',token:stale})).status,401);
    eq((await commit(a,last,staleId)).status,'confirmation_required');
    eq((await post(b,{action:'session',token:stale})).status,401);
    const [denied,valid]=await Promise.all([
      post(a,{action:'access_commit',token:stale,confirmation:staleId,confirm:true}),
      commit(b,peer,peerId)
    ]);
    eq(denied.status,401);eq(denied.data,undefined);eq(valid.status,'verified');
    const changed=await read(a,last);
    eq(changed.revision,base.revision+1);eq(changed.history.length,base.history.length+1);
    eq(changed.history.slice(0,-1),base.history);eq(changed.history.at(-1).action,action);
    eq(changed.grant.revoked,action==='revoke');eq(changed.grant.sections,ib.sections);
    eq(changed.grant.shopKeys,ib.shopKeys);
    eq((await commit(b,peer,peerId)).status,'confirmation_required');
    eq(await read(b,peer),changed);
  }
  await stop(a);await stop(b);a=await start();
  const restored=await read(a,await login(a));
  eq(restored.history.map(h=>h.action),['issue','revoke','issue','revoke']);
  eq(restored.revision,4);eq(restored.grant.revoked,true);
  // Read in process B before A advances the shared record. B must reread
  // before preparing either action, including after process A restarts.
  b=await start();
  const writer=await login(a),reader=await login(b);
  eq(await read(b,reader),restored);
  const write=async(proc,token,input)=>{
    const confirmation=await prepare(proc,token,input);
    const result=await commit(proc,token,confirmation);
    eq(result.status,'verified');return result.revision;
  };
  const reject=async(proc,token,input,status)=>{
    const result=await post(proc,{action:'access_prepare',token,input});
    eq(result.status,200);eq(result.data,{status});
  };
  const remove={action:'revoke',target:'fixture-sp'};
  eq(await write(a,writer,ia),5);
  await reject(b,reader,ib,'conflict');await reject(b,reader,remove,'conflict');
  await stop(a);a=await start();
  await reject(b,reader,ib,'conflict');
  const current=await read(b,reader);
  eq(current.revision,5);eq(current.history.slice(0,4),restored.history);
  const pending=await prepare(b,reader,remove);
  await stop(b);b=await start();
  const freshB=await login(b),freshA=await login(a);
  eq(await read(b,freshB),current);eq(await read(a,freshA),current);
  eq((await commit(b,freshB,pending)).status,'confirmation_required');
  for(let revision=6;revision<=38;revision++){
    eq(await write(a,freshA,revision%2?ia:remove),revision);
  }
  const v38=await read(b,freshB);eq(v38.revision,38);eq(v38.history.slice(0,5),current.history);
  const competing=await prepare(b,freshB,ia);
  eq(await write(a,freshA,ib),39);
  eq((await commit(b,freshB,competing)).status,'conflict');
  eq((await commit(b,freshB,competing)).status,'confirmation_required');
  const v39=await read(b,freshB);
  eq(v39.revision,39);eq(v39.grant.active,true);eq(v39.history.slice(0,38),v38.history);
  await reject(b,freshB,ia,'denied');
  eq(await write(b,freshB,remove),40);
  const capped=await read(a,freshA);
  eq(capped.revision,40);eq(capped.grant.revoked,true);eq(capped.history.length,40);
  eq(capped.history.slice(0,39),v39.history);
  for(const input of [ia,remove])await reject(a,freshA,input,'denied');
  await Promise.all([stop(a),stop(b)]);a=await start();
  const afterRestart=await login(a);
  eq(await read(a,afterRestart),capped);
  await reject(a,afterRestart,ib,'denied');eq(await read(a,afterRestart),capped);
  return n;
 }finally{for(const child of children){if(child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill('SIGKILL');await exited}}await fs.rm(directory,{recursive:true,force:true})}
}
if(require.main===module)run().then(n=>console.log('PASS '+n+' native independent-process HTTP assertions')).catch(e=>{console.error(e);process.exitCode=1});module.exports={run};
