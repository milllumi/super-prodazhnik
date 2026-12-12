'use strict';
// Offline recovery rehearsal ONLY. No caller-supplied path, HTTP unlock or service hook.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {DatabaseSync} = require('node:sqlite');
const Access = require('./access.cjs');
const role = 'ТМ', live = () => true;
const issue = {action:'issue',target:'fixture-sp',until:86401000,sections:['dayres'],shopKeys:['fixture-a']};
const revoke = {action:'revoke',target:issue.target};
const open = directory => Access.create({directory,now:()=>1000,nonce:()=>randomBytes(16).toString('hex')});
let checks=0;
function eq(actual,expected){assert.deepStrictEqual(actual,expected);checks++}

async function submit(client,input) {
  const d=await client.prepare('fixture',role,input,live);
  eq(d.status,'confirmation_required');
  return client.commit('fixture',role,d.confirmation,true,live);
}

// The child dies after the real SQLite commit, before control returns to the writer.
async function interrupt(directory,method,action) {
  const store=require('./access-store.cjs'), original=store.open;
  store.open=(...args)=>{
    const db=original(...args);
    return {...db,[method](...values){
      const ok=db[method](...values);
      if(ok)process.kill(process.pid,'SIGKILL');
      return ok;
    }};
  };
  await submit(open(directory),action==='issue'?issue:revoke);
  throw Error('fault injection missed');
}

function offlineFixture() {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sp-offline-rehearsal-'));
  const file=path.join(dir,'staging-access.sqlite');
  const read=db=>db.prepare('SELECT revision,lease,record FROM fixture WHERE id=1').get();
  const inspect=()=>{
    const db=new DatabaseSync(file,{readOnly:true});
    try{return read(db)}finally{db.close()}
  };
  // Only the parent knows the fresh disposable fixture. Never use a snapshot from
  // the failed writer as the expected outcome. Verify exact bytes under write lock.
  // The competing process must reach the database while the verifier holds
  // its transaction. A generic child failure is not proof of lock contention.
  function attemptConcurrentClaim() {
    const competing=spawnSync(process.execPath,['-e',`
      const {DatabaseSync}=require('node:sqlite');
      const db=new DatabaseSync(process.argv[1]);
      db.exec('PRAGMA busy_timeout=0');
      try {
        db.prepare('UPDATE fixture SET lease=? WHERE id=1').run(process.argv[2]);
        process.stdout.write('changed');
      } catch(e) {
        if(e.errcode!==5)throw e;
        process.stdout.write('SQLITE_BUSY');
      } finally {db.close()}
    `,file,randomBytes(16).toString('hex')],{encoding:'utf8',timeout:5000});
    assert.ifError(competing.error);
    eq(competing.status,0);
    eq(competing.stdout,'SQLITE_BUSY');
  }
  function reconcile(expected,lease,confirmed,compete=false) {
    if(confirmed!==true||typeof lease!=='string'||!/^[a-f0-9]{32}$/.test(lease))return false;
    const db=new DatabaseSync(file);
    try {
      db.exec('BEGIN IMMEDIATE');
      const r=read(db);
      if(r.lease!==lease||r.revision!==expected.revision||r.record!==JSON.stringify(expected))return false;
      if(compete){
        attemptConcurrentClaim();
        eq(read(db),r);
      }
      const change=db.prepare('UPDATE fixture SET lease=NULL WHERE id=1 AND lease=? AND revision=? AND record=?')
        .run(lease,r.revision,r.record);
      if(change.changes!==1)return false;
      db.exec('COMMIT');
      return true;
    } finally {db.close()} // rollback on refusal
  }
  return {dir,file,inspect,reconcile};
}

async function scenario(method,action) {
  const {dir,file,inspect,reconcile}=offlineFixture();
  try {
    Access.provision(dir);
    if(action==='revoke'){
      const seed=open(dir);
      try{eq((await submit(seed,issue)).status,'verified')}finally{seed.close()}
    }
    const before=JSON.parse(inspect().record);
    const revision=before.revision+1;
    const {until,sections,shopKeys}=issue;
    const grant={until,sections,shopKeys,revoked:action==='revoke',active:action==='issue'};
    const after={...before,revision,grant,history:[...before.history,
      {revision,action,at:1000,actor:'fixture-tm',until,sections,shopKeys}]};
    const expected=method==='claim'?before:after;
    const child=spawnSync(process.execPath,['-e',
      "require('./access-recovery.test.cjs').interrupt(...process.argv.slice(1))",
      dir,method,action],{cwd:__dirname,timeout:10000});
    assert.ifError(child.error);
    eq(child.signal,'SIGKILL');
    const locked=inspect();
    eq(/^[a-f0-9]{32}$/.test(locked.lease),true);
    eq(JSON.parse(locked.record),expected);
    const next=expected.grant?.active?revoke:issue;
    const blocked=open(dir);
    try{eq((await submit(blocked,next)).status,'unverified')}finally{blocked.close()}
    eq(inspect(),locked);
    eq(reconcile(expected,locked.lease,false),false);
    eq(reconcile(expected,randomBytes(16).toString('hex'),true),false);
    eq(reconcile(method==='claim'?after:before,locked.lease,true),false);
    eq(reconcile({...expected,target:'other'},locked.lease,true),false);
    eq(inspect(),locked);
    eq(reconcile(expected,locked.lease,true,true),true);
    eq(reconcile(expected,locked.lease,true),false);
    eq(inspect().lease,null);
    eq(inspect().record,locked.record);
    // A prior decision cannot clear a new lock even on the same revision.
    const replacement=randomBytes(16).toString('hex');
    const other=new DatabaseSync(file);
    try {
      eq(other.prepare('UPDATE fixture SET lease=? WHERE id=1 AND lease IS NULL AND revision=?')
        .run(replacement,expected.revision).changes,1);
    } finally {other.close()}
    eq(reconcile(expected,locked.lease,true),false);
    eq(inspect().lease,replacement);
    eq(inspect().record,locked.record);
    eq(reconcile(expected,replacement,false),false);
    eq(reconcile(expected,replacement,true),true);
    const fresh=open(dir);
    try {
      const current=await fresh.read(role,live);
      eq(current.history,expected.history);
      eq(current.grant,expected.grant);
      eq(current.affectsPermissions,false);
      eq((await submit(fresh,next)).status,'verified');
    } finally {fresh.close()}
    const final=JSON.parse(inspect().record);
    eq(final.revision,expected.revision+1);
    eq(final.history.slice(0,-1),expected.history);
    eq(final.history.at(-1).action,next.action);
    eq(inspect().lease,null);
  } finally {fs.rmSync(dir,{recursive:true,force:true})}
}
async function run(){
  for(const action of ['issue','revoke'])for(const method of ['claim','replace'])await scenario(method,action);
  console.log('PASS '+checks+' offline recovery assertions in 4 process crash scenarios');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
module.exports={interrupt,offlineFixture};
