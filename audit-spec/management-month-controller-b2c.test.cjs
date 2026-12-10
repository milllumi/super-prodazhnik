'use strict';
const fs=require('node:fs'),path=require('node:path');
const a=fs.readFileSync(path.join(__dirname,'management-month-b2a.cjs'),'utf8');
const {create}=require('./management-month-controller-b2c.cjs'),engine=require('../q34-preview-export.js');
const fixture=a.slice(0,a.indexOf('function run('))+a.slice(a.indexOf('function run('),a.indexOf('module.exports=')).replace('const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();','return {snap,scope,month};\n const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();')+'\nreturn run();';
async function run(){
 const {snap,scope,month}=new Function(fixture)(),d=month(snap,scope);
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;},clone=x=>JSON.parse(JSON.stringify(x));
 const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
 function scenario(){
  let epoch=0,valid=true,scopeReads=0,dataReads=0,rightsReads=0,clearReads=0;
  let cfg={scope:clone(scope),data:clone(d),rights:{text:true,xlsx:true,png:false}},paints=[],deliveries=[];
  const h={capture:()=>{const e=epoch;return ()=>valid&&e===epoch;},readScope:()=>{scopeReads++;return cfg.onScope?cfg.onScope(scopeReads):clone(cfg.scope);},
   readReport:()=>{dataReads++;return cfg.onData?cfg.onData(dataReads):clone(cfg.data);},
   readRights:()=>{rightsReads++;return cfg.onRights?cfg.onRights(rightsReads):clone(cfg.rights);},
   clear:()=>{clearReads++;paints.length=0;return cfg.clearResult===undefined?true:cfg.clearResult;},
   paint:v=>{paints.push(v);return cfg.paintResult===undefined?true:cfg.paintResult;},
   deliver:(kind,value,guard)=>{if(!guard())throw Error('stale');deliveries.push({kind,value});return cfg.deliverResult===undefined?true:cfg.deliverResult;},engine};
  const c=create(h);
  return {c,cfg,paints,deliveries,logout:()=>{epoch++;valid=false;},swap:()=>{epoch++;valid=true;},counts:()=>({scopeReads,dataReads,rightsReads,clearReads})};
 }
 let s=scenario();ck((await s.c.load()).state==='ready','load');ck(s.counts().scopeReads===2&&s.counts().dataReads===1&&s.counts().rightsReads===1,'independent scope');
 ck(s.paints.at(-1).actions.join()==='text,xlsx','actions');ck(s.c.change('selection','demo-1').state==='ready','select');
 ck(s.c.change('metric','sim').state==='ready','metric');ck(s.c.change('full',true).state==='ready','full');
 ck(s.c.change('selection','foreign').state==='invalid_request','foreign');ck(s.c.change('metric','other').state==='invalid_request','metric invalid');
 ck(s.c.change('full',1).state==='invalid_request','bad full');ck(s.c.change('role','ТМ').state==='invalid_request','unknown key');
 ck((await s.c.exportAction('png')).state==='forbidden','png denied');ck(s.deliveries.length===0,'no denied delivery');
 ck((await s.c.exportAction('text')).state==='dispatched','text dispatch');ck(s.deliveries[0].value.includes('Демо 1')&&!s.deliveries[0].value.includes('Демо 2'),'selection kept');
 ck(s.counts().scopeReads===4&&s.counts().dataReads===2&&s.counts().rightsReads===3,'export rechecks');
 ck((await s.c.exportAction('xlsx')).state==='dispatched','xlsx dispatch');ck(s.deliveries[1].value instanceof Uint8Array,'xlsx bytes');
 ck(s.c.cancel()&&s.paints.length===0,'cancel clears');ck((await s.c.exportAction('text')).state==='stale','cancel no export');
 for(const [label,mut,expected] of [
  ['scope drift',s=>s.cfg.onScope=i=>i===2?{...scope,shops:scope.shops.slice(0,1)}:scope,'scope_changed'],
  ['bad report',s=>s.cfg.data={...d,servingReady:true},'invalid_response'],
  ['bad rights',s=>s.cfg.rights={text:true},'forbidden'],
  ['read error',s=>s.cfg.onData=()=>{throw Error('read');},'unavailable'],
  ['clear failure',s=>s.cfg.clearResult=false,'cleanup_failed'],
  ['paint failure',s=>s.cfg.paintResult=false,'cleanup_failed'],
  ['signed out',s=>s.logout(),'signed_out']
 ]){s=scenario();mut(s);ck((await s.c.load()).state===expected,label);ck(s.paints.length===0&&s.deliveries.length===0,'no stale output '+label);}
 for(const [label,mut,expected] of [
  ['scope changed',s=>s.cfg.onScope=i=>({...scope,shops:scope.shops.slice(0,1)}),'scope_changed'],
  ['final scope changed',s=>s.cfg.onScope=i=>i===4?{...scope,shops:scope.shops.slice(0,1)}:scope,'scope_changed'],
  ['rights revoked',s=>s.cfg.rights.text=false,'forbidden'],
  ['final rights revoked',s=>s.cfg.onRights=i=>({text:i!==3,xlsx:true,png:false}),'forbidden'],
  ['source changed',s=>{const x=clone(snap);x.shops[0].directions.phones.monthly=1;s.cfg.data=month(x,scope);},'source_changed'],
  ['report malformed',s=>s.cfg.data={...d,period:'2026-11'},'source_changed'],
  ['delivery false',s=>s.cfg.deliverResult=false,'unavailable'],
  ['logout',s=>s.logout(),'stale']
 ]){s=scenario();await s.c.load();mut(s);ck((await s.c.exportAction('text')).state===expected,label);if(label!=='delivery false')ck(s.deliveries.length===0,'no delivery '+label);}
 s=scenario();let gate=defer();s.cfg.onData=()=>gate.promise;let p=s.c.load();await Promise.resolve();await Promise.resolve();s.logout();s.c.cancel();gate.resolve(d);ck((await p).state==='stale'&&s.paints.length===0,'logout during load');
 s=scenario();gate=defer();s.cfg.onData=i=>i===1?gate.promise:d;p=s.c.load();await Promise.resolve();await Promise.resolve();s.swap();const newer=await s.c.load();gate.resolve(d);ck(newer.state==='ready'&&(await p).state==='stale'&&s.paints.length===1,'old load cannot clear new view');
 s=scenario();await s.c.load();gate=defer();s.cfg.onRights=i=>i===2?gate.promise:s.cfg.rights;p=s.c.exportAction('text');await Promise.resolve();await Promise.resolve();ck((await s.c.exportAction('xlsx')).state==='busy','duplicate blocked');ck(s.c.change('metric','sim').state==='busy','filter locked');s.logout();s.c.cancel();gate.resolve(s.cfg.rights);ck((await p).state==='stale'&&s.deliveries.length===0,'revoked during export');
 console.log('PASS '+n+' management month controller assertions');return n;
}
module.exports={run};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
