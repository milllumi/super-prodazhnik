'use strict';
// Node-only isolated composition. Existing private SQLite file is required.
// No browser export, auto-provisioning, recovery/unlock, or production destination.
const {randomBytes}=require('node:crypto'),Storage=require('./management-write-store-p3.cjs'),Unified=require('./management-unified-reader-p3.cjs');
function open(transport,options,storageOptions){
 if(options?.isolatedReadBridge!==true||options?.isolatedGrantWrite!==true||storageOptions?.isolatedWriteTest!==true||Object.hasOwn(options,'grantStore')||Object.hasOwn(options,'grantNonce'))throw TypeError('explicit isolated SQLite assembly required');
 const db=Storage.open(storageOptions);let closed=false,u;
 try{u=Unified.create(transport,{...options,grantStore:Object.freeze({compareAndSwap:(a,b)=>{if(closed)throw Error('closed');return db.compareAndSwap(a,b)}}),grantNonce:()=>randomBytes(16).toString('hex')})}catch(e){db.close();throw e}
 const live=fn=>(...args)=>{if(closed)throw Error('closed');const result=fn(...args);return result&&typeof result.then==='function'?result.then(value=>{if(closed)throw Error('closed');return value}):result};
 return Object.freeze({status:live(u.status),menu:live(u.menu),login:live(u.login),logout:live(u.logout),revokeAll:live(u.revokeAll),load:live(u.load),open:live(u.open),mountAccessEditor:live(u.mountAccessEditor),cancel:live(u.cancel),checkSession:()=>!closed&&u.checkSession(),close(){if(closed)return;closed=true;try{u.cancel()}finally{db.close()}}});
}
module.exports={open};
