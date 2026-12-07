const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../Code.gs'),'utf8');
const code=source.slice(source.indexOf('function reconGet_('),source.indexOf('function dateParts_('));
let user={manager:true,key:'demo',roleTitle:'ТМ'}, revision='salon-a';
const payloads=new Map(),reads=[];
const globals={
  ss_:()=>({}),sessionUser_:()=>user,readAccessRaw_:()=>[user],
  userDataKey_:(ss,u,access)=>{assert.equal(u,user);assert.deepEqual(access,[user]);return revision;},
  TTL_:10,cached_:(key,ttl,build)=>{reads.push(key);if(!payloads.has(key))payloads.set(key,build());return payloads.get(key);},
  reconBuild_:()=>({marker:revision})
};
vm.createContext(globals);vm.runInContext(code,globals);
assert.equal(globals.reconGet_({token:'demo'}).marker,'salon-a');
assert.equal(globals.reconGet_({token:'demo'}).marker,'salon-a');
revision='salon-b';
assert.equal(globals.reconGet_({token:'demo'}).marker,'salon-b');
assert.deepEqual(reads,['recon:scope:salon-a','recon:scope:salon-a','recon:scope:salon-b']);
user={...user,manager:false};
assert.equal(globals.reconGet_({token:'demo'}).error,'forbidden');
user=null;
assert.equal(globals.reconGet_({token:'demo'}).error,'auth');
assert.equal(reads.length,3);
console.log('PASS reconciliation cache changes with access signature and bypasses cache for auth/forbidden');
