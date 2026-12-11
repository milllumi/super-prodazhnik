'use strict';
// Node-only, isolated audit storage. Never include in a browser bundle or Apps Script.
const fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const exact=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const leaseOK=x=>exact(x,['version','lease'])&&x.version===1&&typeof x.lease==='string'&&/^[a-f0-9]{32}$/.test(x.lease);
const ddl='CREATE TABLE write_lane (id INTEGER PRIMARY KEY CHECK(id=1), lease TEXT CHECK(lease IS NULL OR (length(lease)=32 AND lease NOT GLOB \'*[^0-9a-f]*\'))) STRICT';
function location(options){
 if(options?.isolatedWriteTest!==true||typeof options.directory!=='string'||!path.isAbsolute(options.directory))throw Error('isolated directory required');
 const d=path.resolve(options.directory),st=fs.lstatSync(d);
 if(!st.isDirectory()||fs.realpathSync(d)!==d||(st.mode&0o077)!==0)throw Error('private directory required');
 return path.join(d,'write-lane.sqlite');
}
function configure(db){db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;');}
function provision(options){
 const file=location(options),fd=fs.openSync(file,'wx',0o600);fs.closeSync(fd);
 const db=new DatabaseSync(file);try{configure(db);db.exec('BEGIN IMMEDIATE; '+ddl+'; INSERT INTO write_lane VALUES(1,NULL); PRAGMA user_version=1; COMMIT;');}finally{db.close()}
 const dir=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}
}
function open(options){
 const file=location(options),st=fs.lstatSync(file);
 if(!st.isFile()||st.nlink!==1||(st.mode&0o077)!==0)throw Error('private existing database required');
 const db=new DatabaseSync(file);let closed=false;
 function read(){
  if(closed)throw Error('closed');
  const rows=db.prepare('SELECT id,lease FROM write_lane').all();
  if(rows.length!==1||rows[0].id!==1)throw Error('invalid lane');
  const value=rows[0].lease===null?null:{version:1,lease:rows[0].lease};
  if(value!==null&&!leaseOK(value))throw Error('invalid lease');return value;
 }
 try{configure(db);if(db.prepare('PRAGMA user_version').get().user_version!==1||db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='write_lane'").get()?.sql!==ddl)throw Error('invalid schema');read()}catch(e){db.close();throw e}
 function compareAndSwap(expected,next){
  if(closed||!((expected===null&&leaseOK(next))||(leaseOK(expected)&&next===null)))throw Error('invalid transition');
  db.exec('BEGIN IMMEDIATE');
  try{const actual=read();if((actual?.lease??null)!==(expected?.lease??null)){db.exec('ROLLBACK');return false}
   if(db.prepare('UPDATE write_lane SET lease=? WHERE id=1').run(next?.lease??null).changes!==1)throw Error('lane missing');
   db.exec('COMMIT');return true;
  }catch(e){try{db.exec('ROLLBACK')}catch{}throw e}
 }
 return Object.freeze({read,compareAndSwap,close(){if(!closed){closed=true;db.close()}}});
}
// Offline test recovery only. Host must independently establish stopped writers and correlated evidence.
// A caller assertion or matching readback alone is insufficient. No UI/API unlock or retry.
async function reconcile(store,expected,confirmed,review){
 if(confirmed!==true||!leaseOK(expected)||typeof review!=='function')return false;
 try{if(store.read()?.lease!==expected.lease)return false;
  const proof=await review(Object.freeze({...expected}));
  if(!exact(proof,['lease','writersQuiescent','independent','outcome'])||proof.lease!==expected.lease||proof.writersQuiescent!==true||proof.independent!==true||!['applied_verified','not_applied_verified'].includes(proof.outcome))return false;
  return store.compareAndSwap(expected,null)===true;
 }catch{return false}
}
module.exports={provision,open,reconcile};
