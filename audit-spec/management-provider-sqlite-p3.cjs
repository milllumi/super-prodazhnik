'use strict';
// Trusted Node host only; never export the raw store or recovery endpoint to UI.
const {randomBytes}=require('node:crypto'),storage=require('./management-write-store-p3.cjs'),{create}=require('./management-provider-p3.cjs');
function open(host,options){
 if(host?.isolatedWriteTest!==true||options?.isolatedWriteTest!==true||typeof host.capture!=='function')throw Error('isolated host required');
 const store=storage.open(options);let closed=false;
 try{
  const provider=create({isolatedWriteTest:true,capture:()=>{const guard=host.capture();return ()=>!closed&&host.isolatedWriteTest===true&&typeof guard==='function'&&guard()===true},readScope:()=>host.readScope(),read:req=>host.read(req),write:req=>host.write(req),nonce:()=>randomBytes(16).toString('hex'),store});
  return Object.freeze({provider,close(){if(!closed){closed=true;store.close()}}});
 }catch(e){store.close();throw e}
}
module.exports={open};
