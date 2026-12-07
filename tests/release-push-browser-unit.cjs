const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(process.argv[2]||path.resolve(__dirname,'../index.html'),'utf8');
const a=source.indexOf('const OS_APP_ID = '),b=source.indexOf('/* ---- полная анкета ВМР',a);
assert.ok(a>=0&&b>a);
const calls=[],scripts=[],listeners=new Map(),instance={
 init:async v=>{calls.push(['init',v]);},login:async k=>{calls.push(['login',k]);},
 logout:async()=>{calls.push(['logout']);},Notifications:{requestPermission:async()=>{calls.push(['permission']);}}
};
let now=50000;
const sandbox={location:{origin:'https://milllumi.github.io',pathname:'/super-prodazhnik/'},Date:{now:()=>now},URL,Promise,Error,DEMO:false,
 document:{createElement:()=>({addEventListener:(k,fn)=>listeners.set(k,fn),removeEventListener:()=>{},remove(){this.removed=true;}}),head:{appendChild:s=>scripts.push(s)}},
 window:{},setTimeout:()=>({}),clearTimeout:()=>{}};
const ctx=vm.createContext(sandbox);vm.runInContext(source.slice(a,b),ctx);
const api=s=>vm.runInContext(s,ctx);const settle=()=>new Promise(r=>setImmediate(r));
(async()=>{
 api("pushInit('old')");assert.equal(scripts.length,1);listeners.get('error')();await settle();
 api("pushInit('old')");assert.equal(scripts.length,1);assert.equal(scripts[0].removed,true);
 now+=16000;api("pushInit('old')");assert.equal(scripts.length,2);
 api("pushLogout();pushInit('seller')");await sandbox.window.OneSignalDeferred.at(-1)(instance);await settle();
 assert.deepEqual(calls.map(x=>x[0]),['init','login']);assert.equal(calls[1][1],'seller');
 assert.equal(calls[0][1].serviceWorkerPath,'/super-prodazhnik/sw.js');
 assert.equal(calls[0][1].serviceWorkerParam.scope,'/super-prodazhnik/');
 api("pushInit('seller');pushInit('seller')");await settle();assert.equal(calls.length,2);
 await api("pushAsk()");assert.deepEqual(calls.at(-1),['permission']);
 api("pushLogout()");await settle();assert.deepEqual(calls.at(-1),['logout']);
 console.log('PASS push SDK: retry, absolute worker, session rebinding and permission');
})().catch(err=>{console.error(err);process.exit(1)});
