'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process');
const store=require('./management-write-store-p3.cjs');
const lease=n=>({version:1,lease:n.toString(16).padStart(32,'0')});
const options=directory=>({directory,isolatedWriteTest:true});
if(process.argv[2]==='worker'){
 const s=store.open(options(process.argv[3]));const won=s.compareAndSwap(null,lease(Number(process.argv[4])));if(process.argv[5]==='crash')process.exit(won?0:3);s.close();process.stdout.write(won?'won':'blocked');
}else if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1});
async function run(){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),throws=(f,m)=>{let yes=false;try{f()}catch{yes=true}ck(yes,m)};
 const dirs=[],fresh=()=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'super-p3b-'));dirs.push(d);return options(d)};
 const child=(o,n)=>new Promise((resolve,reject)=>{const p=spawn(process.execPath,[__filename,'worker',o.directory,String(n)],{stdio:['ignore','pipe','pipe']});let out='',err='';p.stdout.on('data',v=>out+=v);p.stderr.on('data',v=>err+=v);p.on('error',reject);p.on('exit',c=>c===0?resolve(out):reject(Error(err||String(c))))});
 try{
  {cases++;const o=fresh();throws(()=>store.open(o),'missing not created');throws(()=>store.provision({...o,isolatedWriteTest:false}),'no opt-in');store.provision(o);throws(()=>store.provision(o),'no overwrite');let s=store.open(o);eq(s.read(),null,'initial');ck(s.compareAndSwap(null,lease(1)),'claim');s.close();s=store.open(o);eq(s.read(),lease(1),'reopen');ck(!s.compareAndSwap(null,lease(2)),'blocked');ck(!s.compareAndSwap(lease(2),null),'wrong owner');throws(()=>s.compareAndSwap(null,null),'invalid transition');ck(s.compareAndSwap(lease(1),null),'release');eq(s.read(),null,'clear');s.close();throws(()=>s.read(),'closed')}
  {cases++;const o=fresh();store.provision(o);const results=await Promise.all(Array.from({length:8},(_,i)=>child(o,i+10)));eq(results.filter(x=>x==='won').length,1,'one process winner');eq(results.filter(x=>x==='blocked').length,7,'seven denied');const s=store.open(o);ck(s.read()?.lease.length===32,'durable winner');s.close()}
  {cases++;const o=fresh();store.provision(o);const p=spawnSync(process.execPath,[__filename,'worker',o.directory,'30','crash']);eq(p.status,0,'exit without close');let s=store.open(o);eq(s.read(),lease(30),'survived exit');ck(!s.compareAndSwap(null,lease(31)),'blocked after process exit');const proof={lease:lease(30).lease,writersQuiescent:true,independent:true,outcome:'applied_verified'};for(const [yes,pr] of [[false,proof],[true,{...proof,writersQuiescent:false}],[true,{...proof,independent:false}],[true,{...proof,outcome:'unknown'}],[true,{...proof,lease:lease(31).lease}]]){ck(!await store.reconcile(s,lease(30),yes,async()=>pr),'deny recovery');eq(s.read(),lease(30),'lock retained')}ck(!await store.reconcile(s,lease(31),true,async()=>proof),'wrong lease');ck(await store.reconcile(s,lease(30),true,async()=>proof),'reviewed test recovery');s.close();s=store.open(o);eq(s.read(),null,'recovery persisted');s.close()}
  {cases++;const o=fresh(),f=path.join(o.directory,'write-lane.sqlite');fs.writeFileSync(f,'corrupt',{mode:0o600});throws(()=>store.open(o),'corrupt deny');eq(fs.readFileSync(f,'utf8'),'corrupt','no replacement');throws(()=>store.provision(o),'corrupt no recreate')}
  {cases++;const o=fresh(),other=fresh();store.provision(other);fs.symlinkSync(path.join(other.directory,'write-lane.sqlite'),path.join(o.directory,'write-lane.sqlite'));throws(()=>store.open(o),'symlink deny');fs.chmodSync(other.directory,0o755);throws(()=>store.open(other),'public directory deny');fs.chmodSync(other.directory,0o700)}
  return {checks,cases};
 }finally{for(const d of dirs)fs.rmSync(d,{recursive:true,force:true})}
}
module.exports={run};
