'use strict';
// v59h2b3c-c: isolated daily controller, no live route, grant or DOM.
// Host provides a fresh independent context (scope + source cutoff),
// per-section export rights and a session guard. Never trust a DTO for rights.
const ui=require('./management-daily-view-b3c.cjs'),client=require('./management-daily-client-b3c.cjs');
const kinds=['text','xlsx','png'],ids=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const date=x=>typeof x==='string'&&/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(x);
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const rightsOK=x=>exact(x,kinds)&&kinds.every(k=>typeof x[k]==='boolean');
const queryOK=q=>exact(q,['mode','date'])&&['dayres','dayplan'].includes(q.mode)&&date(q.date);
function contextOK(c){
 if(!exact(c,['scope','asOf'])||!date(c.asOf))return false;
 const s=c.scope;
 return exact(s,['period','role','shops','canResults','canPlan'])&&s.period==='2026-12'&&['ТМ','РТТ','УТТ'].includes(s.role)&&
 typeof s.canResults==='boolean'&&typeof s.canPlan==='boolean'&&Array.isArray(s.shops)&&s.shops.length>0&&s.shops.length<=2000&&
 Array.from(s.shops).every(z=>exact(z,['name','code','brand'])&&Object.values(z).every(str)&&!z.code.startsWith('#'))&&
 new Set(s.shops.map(z=>z.code)).size===s.shops.length&&new Set(s.shops.map(z=>norm(z.name))).size===s.shops.length;
}
// Reject non-JSON values rather than converting NaN to null or stripping fields.
function copy(x){
 if(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return x;
 if(Array.isArray(x))return Array.from(x,copy);
 if(!plain(x))throw Error('non-json');
 return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,copy(v)]));
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const permitted=(c,q)=>q.mode==='dayplan'?c.scope.canPlan:c.scope.canResults&&q.date<=c.asOf;
const request=(c,q)=>({mode:q.mode,date:q.date,asOf:c.asOf});
function create(host){
 if(!host||!['capture','readContext','readReport','readRights','paint','clear','deliver'].every(k=>typeof host[k]==='function'))throw Error('host');
 let generation=0,active=null,busy=false,failed=false;
 const fail=state=>({state,data:null});
 const live=(g,guard)=>{try{return g===generation&&!failed&&typeof guard==='function'&&guard()===true;}catch(_){return false;}};
 function clear(){generation++;active=null;busy=false;try{const r=host.clear();failed=r===false||!!(r&&typeof r.then==='function');}catch(_){failed=true;}return !failed;}
 function stop(g,state){if(g===generation&&!clear())return fail('cleanup_failed');return fail(state);}
 function paint(g,a){
  if(!live(g,a.guard))return stop(g,'stale');
  const v=ui.render(a.data,a.context.scope,a.request,a.selection,a.metric,a.full,a.rights);
  if(!v)return stop(g,'invalid_response');
  try{const r=host.paint(v,{mode:a.request.mode,date:a.request.date,asOf:a.request.asOf,canResults:a.context.scope.canResults,canPlan:a.context.scope.canPlan});if(r===false||r&&typeof r.then==='function')return stop(g,'cleanup_failed');}catch(_){return stop(g,'cleanup_failed');}
  return live(g,a.guard)?{state:'ready'}:stop(g,'stale');
 }
 async function load(query){
  if(!clear())return fail('cleanup_failed');
  const g=generation;
  if(!queryOK(query))return fail('invalid_request');
  const q=copy(query);let guard;
  try{
   guard=host.capture();if(!live(g,guard))return stop(g,'signed_out');
   const c=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');
   if(!contextOK(c))return stop(g,'scope_unavailable');
   if(!permitted(c,q))return stop(g,'forbidden');
   const r=request(c,q),data=copy(await host.readReport(copy(r)));if(!live(g,guard))return stop(g,'stale');
   if(!client.read(data,c.scope,r))return stop(g,'invalid_response');
   const verified=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');
   if(!contextOK(verified)||!same(c,verified))return stop(g,'scope_changed');
   const rights=copy(await host.readRights(copy(r)));if(!live(g,guard))return stop(g,'stale');
   if(!rightsOK(rights))return stop(g,'forbidden');
   // Check context again after asynchronous rights retrieval.
   const last=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');
   if(!contextOK(last)||!same(c,last))return stop(g,'scope_changed');
   active={guard,context:c,request:r,data,rights,selection:null,metric:'phones',full:true};
   return paint(g,active);
  }catch(_){return stop(g,'unavailable');}
 }
 function change(key,value){
  const g=generation,a=active;if(!a||!live(g,a.guard))return stop(g,'stale');
  if(busy)return fail('busy');
  if(key==='selection'){if(!(value===null||typeof value==='string'&&a.context.scope.shops.some(s=>s.code===value)))return fail('invalid_request');}
  else if(key==='metric'){if(!ids.includes(value))return fail('invalid_request');}
  else if(key==='full'){if(typeof value!=='boolean')return fail('invalid_request');}
  else return fail('invalid_request'); // Date/mode switches require a fresh load.
  active={...a,[key]:value};return paint(g,active);
 }
 async function exportAction(kind){
  const a=active,g=generation;if(!a||!live(g,a.guard))return stop(g,'stale');
  if(!kinds.includes(kind))return fail('invalid_request');
  if(busy)return fail('busy');
  if(a.rights[kind]!==true)return fail('forbidden');
  busy=true;
  try{
   const c=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');
   if(!contextOK(c)||!same(c,a.context))return stop(g,'scope_changed');
   const rights=copy(await host.readRights(copy(a.request)));if(!live(g,a.guard))return stop(g,'stale');
   if(!rightsOK(rights)||!rights[kind])return stop(g,'forbidden');
   const fresh=copy(await host.readReport(copy(a.request)));if(!live(g,a.guard))return stop(g,'stale');
   if(!client.read(fresh,c.scope,a.request)||!same(fresh,a.data))return stop(g,'source_changed');
   const final=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');
   if(!contextOK(final)||!same(final,c))return stop(g,'scope_changed');
   const finalRights=copy(await host.readRights(copy(a.request)));if(!live(g,a.guard))return stop(g,'stale');
   if(!rightsOK(finalRights)||!finalRights[kind])return stop(g,'forbidden');
   const last=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');
   if(!contextOK(last)||!same(last,c))return stop(g,'scope_changed');
   const value=ui.exportFor(fresh,c.scope,a.request,a.selection,a.metric,a.full,kind,finalRights,host.engine,host.doc);
   if(value===null)return fail('unavailable');
   if(!live(g,a.guard))return stop(g,'stale');
   // Initiation only. Host owns clipboard/download settlement and locking.
   const delivered=host.deliver(kind,value,()=>live(g,a.guard),copy(a.request));
   if(!live(g,a.guard))return stop(g,'stale');
   return delivered===true?{state:'dispatched'}:fail('unavailable');
  }catch(_){return stop(g,'unavailable');}
  finally{if(g===generation)busy=false;}
 }
 return Object.freeze({load,change,exportAction,cancel:()=>clear()});
}
module.exports={create};
