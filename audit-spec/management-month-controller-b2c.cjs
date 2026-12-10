'use strict';
// v59h2b2c-b: standalone interaction controller; no live route, token,
// DOM attachment, persistence or authority grant. Trusted host supplies
// session guard, independently read scope and rights, and atomic dispatch.
const ui=require('./management-month-view-b2c.cjs');
const client=require('./management-month-client-b2b.cjs');
const ids=['phones','acc','serv','sim','ins'],kinds=['text','xlsx','png'];
const clone=x=>JSON.parse(JSON.stringify(x));
const rightsOK=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===3&&kinds.every(k=>Object.prototype.hasOwnProperty.call(x,k)&&typeof x[k]==='boolean');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function create(host){
 if(!host||!['capture','readScope','readReport','readRights','paint','clear','deliver'].every(k=>typeof host[k]==='function'))throw Error('host');
 let generation=0,active=null,busy=false,failed=false;
 function clear(){
  generation++;active=null;busy=false;
  try{const r=host.clear();failed=r===false||!!(r&&typeof r.then==='function');}catch(_){failed=true;}
  return !failed;
 }
 const fail=state=>({state,data:null});
 function live(g,guard){try{return g===generation&&!failed&&typeof guard==='function'&&guard()===true;}catch(_){return false;}}
 function stop(g,state){if(g===generation&&!clear())return fail('cleanup_failed');return fail(state);}
 function paint(g,a){
  if(!live(g,a.guard))return stop(g,'stale');
  const v=ui.render(a.data,a.scope,a.selection,a.metric,a.full,a.rights);
  if(!v)return stop(g,'invalid_response');
  try{const r=host.paint(v);if(r===false||r&&typeof r.then==='function')return stop(g,'cleanup_failed');}catch(_){return stop(g,'cleanup_failed');}
  if(!live(g,a.guard))return stop(g,'stale');
  return {state:'ready'};
 }
 async function load(){
  if(!clear())return fail('cleanup_failed');
  const g=generation;let guard;
  try{
   guard=host.capture();if(!live(g,guard))return stop(g,'signed_out');
   const scope=clone(await host.readScope());if(!live(g,guard))return stop(g,'stale');
   const data=clone(await host.readReport());if(!live(g,guard))return stop(g,'stale');
   if(!client.read(data,scope))return stop(g,'invalid_response');
   const verified=clone(await host.readScope());if(!live(g,guard))return stop(g,'stale');
   if(!same(scope,verified))return stop(g,'scope_changed');
   const rights=clone(await host.readRights());if(!live(g,guard))return stop(g,'stale');
   if(!rightsOK(rights))return stop(g,'forbidden');
   active={guard,scope,data,rights,selection:null,metric:'phones',full:false};
   return paint(g,active);
  }catch(_){return stop(g,'unavailable');}
 }
 function change(key,value){
  const g=generation,a=active;if(!a||!live(g,a.guard))return stop(g,'stale');
  if(busy)return fail('busy');
  if(key==='selection'){
   if(!(value===null||typeof value==='string'&&a.scope.shops.some(s=>s.code===value)))return fail('invalid_request');
  }else if(key==='metric'){if(!ids.includes(value))return fail('invalid_request');}
  else if(key==='full'){if(typeof value!=='boolean')return fail('invalid_request');}
  else return fail('invalid_request');
  active={...a,[key]:value};return paint(g,active);
 }
 async function exportAction(kind){
  const a=active,g=generation;if(!a||!live(g,a.guard))return stop(g,'stale');
  if(!kinds.includes(kind))return fail('invalid_request');
  if(busy)return fail('busy');
  if(a.rights[kind]!==true)return fail('forbidden');
  busy=true;
  try{
   const scope=clone(await host.readScope());if(!live(g,a.guard))return stop(g,'stale');
   if(!same(scope,a.scope))return stop(g,'scope_changed');
   const rights=clone(await host.readRights());if(!live(g,a.guard))return stop(g,'stale');
   if(!rightsOK(rights)||!rights[kind])return stop(g,'forbidden');
   // Re-read data: never export a cached snapshot if the source changed.
   const fresh=clone(await host.readReport());if(!live(g,a.guard))return stop(g,'stale');
   if(!client.read(fresh,scope)||!same(fresh,a.data))return stop(g,'source_changed');
   const finalScope=clone(await host.readScope());if(!live(g,a.guard))return stop(g,'stale');
   if(!same(finalScope,scope))return stop(g,'scope_changed');
   const finalRights=clone(await host.readRights());if(!live(g,a.guard))return stop(g,'stale');
   if(!rightsOK(finalRights)||!finalRights[kind])return stop(g,'forbidden');
   const value=ui.exportFor(fresh,scope,a.selection,a.metric,a.full,kind,finalRights,host.engine,host.doc);
   if(value===null)return fail('unavailable');
   if(!live(g,a.guard))return stop(g,'stale');
   // Host must synchronously initiate export from this checked state.
   // Native clipboard activation and asynchronous PNG encoding need
   // separate browser verification; never claim completion here.
   const result=host.deliver(kind,value,()=>live(g,a.guard));
   if(!live(g,a.guard))return stop(g,'stale');
   if(result!==true)return fail('unavailable');
   return {state:'dispatched'};
  }catch(_){return stop(g,'unavailable');}
  finally{if(g===generation)busy=false;}
 }
 return Object.freeze({load,change,exportAction,cancel:()=>clear()});
}
module.exports={create};
