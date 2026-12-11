'use strict';
// Private Node-only synthetic fixture storage. No production configuration or credentials.
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const ddl="CREATE TABLE fixture (id INTEGER PRIMARY KEY CHECK(id=1), lease TEXT, revision INTEGER NOT NULL CHECK(revision BETWEEN 0 AND 40), record TEXT NOT NULL) STRICT";
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===k.length&&k.every(z=>Object.hasOwn(x,z));
const leaseOK=x=>exact(x,['version','lease'])&&x.version===1&&typeof x.lease==='string'&&/^[a-f0-9]{32}$/.test(x.lease);
const encode=x=>JSON.stringify(x),decode=x=>JSON.parse(x);
function location(o){
 if(o?.isolatedWriteTest!==true||typeof o.directory!=='string'||!path.isAbsolute(o.directory))throw Error('explicit isolated directory required');
 const d=path.resolve(o.directory),s=fs.lstatSync(d);
 if(!s.isDirectory()||fs.realpathSync(d)!==d||(s.mode&0o077)!==0)throw Error('private directory required');
 return path.join(d,'staging-access.sqlite');
}
function configure(db){db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;');}
function provision(o,initial,valid){
 if(typeof valid!=='function'||!valid(initial)||initial.revision!==0)throw Error('invalid initial fixture');
 const file=location(o),fd=fs.openSync(file,'wx',0o600);fs.closeSync(fd);
 const db=new DatabaseSync(file);try{configure(db);db.exec('BEGIN IMMEDIATE; '+ddl+'; PRAGMA user_version=1;');db.prepare('INSERT INTO fixture VALUES(1,NULL,0,?)').run(encode(initial));db.exec('COMMIT');}finally{db.close()}
 const dir=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}
}
function open(o,valid){
 if(typeof valid!=='function')throw Error('validator required');
 const file=location(o),s=fs.lstatSync(file);
 if(!s.isFile()||s.nlink!==1||(s.mode&0o077)!==0)throw Error('private existing fixture required');
 const db=new DatabaseSync(file);let closed=false;
 function read(){
  if(closed)throw Error('closed');const rows=db.prepare('SELECT id,lease,revision,record FROM fixture').all(),r=rows[0];
  if(rows.length!==1||r.id!==1||typeof r.record!=='string'||r.record.length>65536)throw Error('invalid fixture row');
  const record=decode(r.record),lease=r.lease===null?null:{version:1,lease:r.lease};
  if((lease!==null&&!leaseOK(lease))||!valid(record)||record.revision!==r.revision)throw Error('invalid fixture record');
  return {record,lease};
 }
 try{configure(db);if(db.prepare('PRAGMA user_version').get().user_version!==1||db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='fixture'").get()?.sql!==ddl)throw Error('invalid schema');read()}catch(e){db.close();throw e}
 function transaction(fn){if(closed)throw Error('closed');db.exec('BEGIN IMMEDIATE');try{const ok=fn(read());db.exec(ok?'COMMIT':'ROLLBACK');return ok}catch(e){try{db.exec('ROLLBACK')}catch{}throw e}}
 function compareAndSwap(expected,next){
  if(!((expected===null&&leaseOK(next))||(leaseOK(expected)&&next===null)))throw Error('invalid transition');
  return transaction(r=>{if(encode(r.lease)!==encode(expected))return false;return db.prepare('UPDATE fixture SET lease=? WHERE id=1').run(next?.lease??null).changes===1});
 }
 // Revision and lane are checked under the same BEGIN IMMEDIATE transaction.
 // A stale request must never acquire a fresh lease after another write committed.
 function claim(revision,next){
  if(!Number.isSafeInteger(revision)||revision<0||revision>40||!leaseOK(next))throw Error('invalid claim');
  return transaction(r=>{if(r.lease!==null||r.record.revision!==revision)return false;return db.prepare('UPDATE fixture SET lease=? WHERE id=1').run(next.lease).changes===1});
 }
 function replace(expected,next,lease){
  if(!leaseOK(lease)||!valid(expected)||!valid(next)||next.revision!==expected.revision+1)throw Error('invalid write');
  return transaction(r=>{if(encode(r.lease)!==encode(lease)||encode(r.record)!==encode(expected))return false;return db.prepare('UPDATE fixture SET revision=?,record=? WHERE id=1').run(next.revision,encode(next)).changes===1});
 }
 return Object.freeze({read,compareAndSwap,claim,replace,close(){if(!closed){closed=true;db.close()}}});
}
module.exports={provision,open};
