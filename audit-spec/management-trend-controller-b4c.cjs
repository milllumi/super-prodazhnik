'use strict';
// v59h2b4c-a: isolated lifecycle, no transport, route, or grants.
// Snapshot provider is an offline trusted test boundary only; do not send
// raw snapshots to an untrusted browser, especially when plan is denied.
const ui=require('./management-trend-client-b4b.cjs');
const kinds=['chart','card','text','xlsx'],ids=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const rightsOK=r=>exact(r,kinds)&&kinds.every(k=>typeof r[k]==='boolean');
const queryOK=q=>exact(q,['selection','metric','mode'])&&(q.selection===null||typeof q.selection==='string')&&ids.includes(q.metric)&&['daily','cumulative'].includes(q.mode);
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const contextOK=c=>{
 if(!exact(c,['scope','asOf'])||typeof c.asOf!=='string'||!/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(c.asOf))return false;
 const s=c.scope;return exact(s,['period','role','shops','canResults','canPlan'])&&s.period==='2026-12'&&['ТМ','РТТ','УТТ'].includes(s.role)&&
 typeof s.canPlan==='boolean'&&typeof s.canResults==='boolean'&&Array.isArray(s.shops)&&s.shops.length>0&&s.shops.length<=2000&&
 s.shops.every(x=>exact(x,['name','code','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#'))&&new Set(s.shops.map(x=>x.code)).size===s.shops.length&&new Set(s.shops.map(x=>norm(x.name))).size===s.shops.length;
};
function copy(x){
 if(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return x;
 if(Array.isArray(x))return Array.from(x,copy);
 if(!plain(x))throw Error('non-json');
 return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,copy(v)]));
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function create(host){
 if(!host||!['capture','readContext','readSnapshot','readRights','paint','select','clear','deliver'].every(k=>typeof host[k]==='function'))throw Error('host');
 let generation=0,active=null,busy=false,failed=false;
 const fail=state=>({state,data:null});
 const live=(g,guard)=>{try{return g===generation&&!failed&&typeof guard==='function'&&guard()===true;}catch(_){return false;}};
 function clear(){generation++;active=null;busy=false;try{const r=host.clear();failed=r===false||!!(r&&typeof r.then==='function');}catch(_){failed=true;}return !failed;}
 function stop(g,state){if(g===generation&&!clear())return fail('cleanup_failed');return fail(state);}
 function output(g,a,selectionOnly=false){
  if(!live(g,a.guard))return stop(g,'stale');
  const v=ui.state(a.data,a.context.scope,a.query,a.interaction);
  if(!v)return stop(g,'invalid_response');
  // Pass only the redacted projection, never the source object.
  try{const r=selectionOnly?host.select(copy(v.interaction),copy(v.selectedPoint)):host.paint(copy(v),copy(a.rights));if(r===false||r&&typeof r.then==='function')return stop(g,'cleanup_failed');}catch(_){return stop(g,'cleanup_failed');}
  return live(g,a.guard)?{state:'ready'}:stop(g,'stale');
 }
 async function load(query){
  if(!clear())return fail('cleanup_failed');
  const g=generation;if(!queryOK(query))return fail('invalid_request');
  const q=copy(query);let guard;
  try{
   guard=host.capture();if(!live(g,guard))return stop(g,'signed_out');
   const c=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');
   if(!contextOK(c))return stop(g,'scope_unavailable');
   if(!c.scope.canResults||q.selection!==null&&!c.scope.shops.some(s=>s.code===q.selection))return stop(g,'forbidden');
   const data=copy(await host.readSnapshot());if(!live(g,guard))return stop(g,'stale');
   const v=ui.state(data,c.scope,q);if(!v||v.asOf!==c.asOf)return stop(g,'invalid_response');
   const verified=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');
   if(!same(c,verified))return stop(g,'scope_changed');
   const rights=copy(await host.readRights(copy(q)));if(!live(g,guard))return stop(g,'stale');
   if(!rightsOK(rights))return stop(g,'forbidden');
   const last=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');
   if(!same(c,last))return stop(g,'scope_changed');
   active={guard,context:c,query:q,data,rights,interaction:v.interaction};
   return output(g,active);
  }catch(_){return stop(g,'unavailable');}
 }
 function interact(event){
  const g=generation,a=active;if(!a||!live(g,a.guard))return stop(g,'stale');
  if(busy)return fail('busy');
  const next=ui.transition(a.data,a.context.scope,a.query,a.interaction,event);
  if(!next)return fail('invalid_request');
  active={...a,interaction:next};return output(g,active,true);
 }
 async function exportAction(kind){
  const a=active,g=generation;if(!a||!live(g,a.guard))return stop(g,'stale');
  if(!kinds.includes(kind))return fail('invalid_request');
  if(busy)return fail('busy');
  if(!a.rights[kind])return fail('forbidden');
  busy=true;
  try{
   const c=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');
   if(!same(c,a.context))return stop(g,'scope_changed');
   const rights=copy(await host.readRights(copy(a.query)));if(!live(g,a.guard))return stop(g,'stale');
   if(!rightsOK(rights)||!rights[kind])return stop(g,'forbidden');
   const fresh=copy(await host.readSnapshot());if(!live(g,a.guard))return stop(g,'stale');
   if(!same(fresh,a.data)||!ui.state(fresh,c.scope,a.query,a.interaction))return stop(g,'source_changed');
   const final=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');
   if(!same(c,final))return stop(g,'scope_changed');
   const finalRights=copy(await host.readRights(copy(a.query)));if(!live(g,a.guard))return stop(g,'stale');
   if(!rightsOK(finalRights)||!finalRights[kind])return stop(g,'forbidden');
   const last=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');
   if(!same(c,last))return stop(g,'scope_changed');
   const value=ui.exportFor(fresh,c.scope,a.query,a.interaction,kind,finalRights,host.engine,host.doc,host.geometry);
   if(value===null)return fail('unavailable');
   if(!live(g,a.guard))return stop(g,'stale');
   const delivered=host.deliver(kind,value,()=>live(g,a.guard),copy(a.query),copy(a.interaction));
   if(!live(g,a.guard))return stop(g,'stale');
   return delivered===true?{state:'dispatched'}:fail('unavailable');
  }catch(_){return stop(g,'unavailable');}
  finally{if(g===generation)busy=false;}
 }
 return Object.freeze({load,interact,exportAction,cancel:()=>clear()});
}
module.exports={create};
