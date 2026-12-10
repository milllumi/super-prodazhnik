'use strict';
// b5c-c1: redacted report provider only. Scope and rights are independent.
const ui=require('./management-cards-client-b5c.cjs');
const kinds=['chart','card','text','xlsx'],ids=['screen','pzu','watch','head','bp','clean','pack'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const rightsOK=r=>exact(r,kinds)&&kinds.every(k=>typeof r[k]==='boolean');
const queryOK=q=>exact(q,['by','selection'])&&['salons','emp'].includes(q.by)&&(q.selection===null||typeof q.selection==='string');
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const unique=a=>new Set(a).size===a.length;
const contextOK=c=>{
 if(!exact(c,['scope','asOf'])||typeof c.asOf!=='string'||!/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(c.asOf))return false;
 const s=c.scope;return exact(s,['period','role','shops','staff','canCards','canStaff'])&&s.period==='2026-12'&&['ТМ','РТТ','УТТ'].includes(s.role)&&
 typeof s.canCards==='boolean'&&typeof s.canStaff==='boolean'&&Array.isArray(s.shops)&&s.shops.length>0&&s.shops.length<=2000&&s.shops.every(x=>exact(x,['name','code','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#'))&&unique(s.shops.map(x=>x.code))&&unique(s.shops.map(x=>norm(x.name)))&&
 Array.isArray(s.staff)&&s.staff.length<=10000&&(s.canStaff||s.staff.length===0)&&s.staff.every(e=>exact(e,['id','name','shops'])&&str(e.id)&&str(e.name)&&Array.isArray(e.shops)&&e.shops.length&&unique(e.shops)&&e.shops.every(k=>s.shops.some(x=>x.code===k)))&&unique(s.staff.map(e=>e.id));
};
function copy(x){
 if(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return x;
 if(Array.isArray(x))return Array.from(x,copy);
 if(!plain(x))throw Error('non-json');
 return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,copy(v)]));
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function create(host){
 if(!host||!['capture','readContext','readReport','readRights','paint','select','clear','deliver'].every(k=>typeof host[k]==='function'))throw Error('host');
 let generation=0,active=null,busy=false,failed=false;
 const fail=state=>({state,data:null});
 const live=(g,guard)=>{try{return g===generation&&!failed&&typeof guard==='function'&&guard()===true;}catch(_){return false;}};
 function clear(){generation++;active=null;busy=false;try{const r=host.clear();failed=r===false||!!(r&&typeof r.then==='function');}catch(_){failed=true;}return !failed;}
 function stop(g,state){if(g===generation&&!clear())return fail('cleanup_failed');return fail(state);}
 function output(g,a){if(!live(g,a.guard))return stop(g,'stale');try{const r=host.paint(copy(a.data),copy(a.context.scope),copy(a.query),copy(a.rights));if(r===false||r&&typeof r.then==='function')return stop(g,'cleanup_failed');}catch(_){return stop(g,'cleanup_failed');}return live(g,a.guard)?{state:'ready'}:stop(g,'stale');}
 async function load(query){
  if(!clear())return fail('cleanup_failed');const g=generation;if(!queryOK(query))return fail('invalid_request');
  const q=copy(query);let guard;
  try{
   guard=host.capture();if(!live(g,guard))return stop(g,'signed_out');
   const c=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');
   if(!contextOK(c))return stop(g,'scope_unavailable');
   if(!c.scope.canCards||q.by==='emp'&&!c.scope.canStaff||q.selection!==null&&!c.scope.shops.some(s=>s.code===q.selection))return stop(g,'forbidden');
   const data=copy(await host.readReport(copy(q)));if(!live(g,guard))return stop(g,'stale');
   if(!ui.read(data,c.scope,q)||data.asOf!==c.asOf)return stop(g,'invalid_response');
   const verified=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');if(!same(c,verified))return stop(g,'scope_changed');
   const rights=copy(await host.readRights(copy(q)));if(!live(g,guard))return stop(g,'stale');if(!rightsOK(rights))return stop(g,'forbidden');
   const last=copy(await host.readContext());if(!live(g,guard))return stop(g,'stale');if(!same(c,last))return stop(g,'scope_changed');
   const dates=Object.fromEntries(ids.map(id=>[id,{index:q.by==='salons'?+c.asOf.slice(0,2)-1:null,locked:false}]));
   active={guard,context:c,query:q,data,rights,dates};return output(g,active);
  }catch(_){return stop(g,'unavailable');}
 }
 function select(id,index,locked){
  const g=generation,a=active;if(!a||!live(g,a.guard))return stop(g,'stale');if(busy)return fail('busy');
  if(a.query.by!=='salons'||!ids.includes(id)||!Number.isSafeInteger(index)||index<0||index>=+a.context.asOf.slice(0,2)||typeof locked!=='boolean')return fail('invalid_request');
  try{const r=host.select(id,index,locked);if(r!==true)return stop(g,'cleanup_failed');}catch(_){return stop(g,'cleanup_failed');}
  if(!live(g,a.guard))return stop(g,'stale');active={...a,dates:{...a.dates,[id]:{index,locked}}};return {state:'ready'};
 }
 async function exportAction(id,kind,claimedIndex){
  const a=active,g=generation;if(!a||!live(g,a.guard))return stop(g,'stale');if(busy)return fail('busy');
  if(!ids.includes(id)||!kinds.includes(kind)||claimedIndex!==undefined&&claimedIndex!==a.dates[id].index)return fail('invalid_request');
  if(!a.rights[kind]||a.query.by==='emp'&&kind==='chart')return fail('forbidden');
  const index=a.dates[id].index;busy=true;
  try{
   const c=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');if(!same(c,a.context))return stop(g,'scope_changed');
   const rights=copy(await host.readRights(copy(a.query)));if(!live(g,a.guard))return stop(g,'stale');if(!rightsOK(rights)||!rights[kind])return stop(g,'forbidden');
   const fresh=copy(await host.readReport(copy(a.query)));if(!live(g,a.guard))return stop(g,'stale');if(!same(fresh,a.data)||!ui.read(fresh,c.scope,a.query))return stop(g,'source_changed');
   const final=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');if(!same(c,final))return stop(g,'scope_changed');
   const finalRights=copy(await host.readRights(copy(a.query)));if(!live(g,a.guard))return stop(g,'stale');if(!rightsOK(finalRights)||!finalRights[kind])return stop(g,'forbidden');
   const last=copy(await host.readContext());if(!live(g,a.guard))return stop(g,'stale');if(!same(c,last))return stop(g,'scope_changed');
   const value=ui.exportFor(fresh,c.scope,a.query,id,index,kind,finalRights,host.engine,host.doc,host.geometry);
   if(value===null)return fail('unavailable');if(!live(g,a.guard))return stop(g,'stale');
   const delivered=host.deliver(kind,value,()=>live(g,a.guard),copy(a.query),{id,index,asOf:c.asOf});
   if(!live(g,a.guard))return stop(g,'stale');return delivered===true?{state:'dispatched'}:fail('unavailable');
  }catch(_){return stop(g,'unavailable');}finally{if(g===generation)busy=false;}
 }
 return Object.freeze({load,select,exportAction,cancel:()=>clear()});
}
module.exports={create};
