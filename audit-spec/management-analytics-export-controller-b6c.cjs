'use strict';
const combined=require('./management-analytics-combined-b6c.cjs'),adapter=require('./management-analytics-export-b6c.cjs');
// Offline synchronous controller; host owns session authority and guarded delivery.
function create(provider,engine,geometry,doc,deliver){
 const sections=['daily','weekly','risk','staff','staffSalons','tariffs','tariffSalons','simKpi','barakat'],kinds=['chart','card','text','xlsx'];
 const exact=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===ks.length&&ks.every(k=>Object.prototype.hasOwnProperty.call(o,k));
 if(!provider||typeof provider.capture!=='function'||typeof provider.read!=='function'||typeof deliver!=='function')throw Error('controller dependencies');
 let current=null,dead=false,busy=false,epoch=0;
 const live=g=>{try{return !dead&&typeof g==='function'&&g()===true;}catch(_){return false;}};
 const clear=()=>{epoch++;current=null;};
 const fail=state=>({state});
 function read(section){
  const v=provider.read(section);
  if(!exact(v,['revision','data','scope','query','rights'])||typeof v.revision!=='string'||!v.revision||v.revision.length>200||!exact(v.rights,kinds)||!kinds.every(k=>typeof v.rights[k]==='boolean'))return null;
  const p=combined.compose(v.data,v.scope,v.query);if(!p)return null;
  const group=['daily','weekly'].includes(section)?'pace':section==='risk'?'risk':section.startsWith('staff')?'staff':'sim';
  if(!p.sections[group].data)return null;
  const pages=v.rights.card?adapter.pageInfo(v.data,v.scope,v.query,section,v.rights):null;
  if(v.rights.card&&!pages)return null;
  const enabled=Object.fromEntries(kinds.map(k=>[k,v.rights[k]&&(k!=='chart'||['daily','barakat'].includes(section))]));
  const chart=['daily','barakat'].includes(section)?combined.model(v.data,v.scope,v.query,section,'text',{chart:false,card:false,text:true,xlsx:false})?.m:null;
  return {v,pages,enabled,chart,asOf:p.sections[group].asOf,fingerprint:JSON.stringify(v)};
 }
 function snapshot(){
  if(!current)return fail('unavailable');
  return {state:'ready',section:current.section,asOf:current.asOf,page:current.page,pages:current.pages?{...current.pages}:null,enabled:{...current.enabled},interaction:current.interaction?{...current.interaction}:null};
 }
 function refresh(section){
  if(dead)return fail('stale');if(busy)return fail('busy');
  clear();if(!sections.includes(section))return fail('invalid_request');
  try{const g=provider.capture();if(!live(g))return fail('stale');const a=read(section);if(!a)return fail('unavailable');if(!live(g))return fail('stale');
   current={section,guard:g,asOf:a.asOf,pages:a.pages,enabled:a.enabled,fingerprint:a.fingerprint,page:a.pages?0:null,chart:a.chart,interaction:a.chart?{index:a.chart.defaultIndex,locked:false}:null};return snapshot();
  }catch(_){return fail('unavailable');}
 }
 function check(){
  if(dead||!current||!live(current.guard)){clear();return fail('stale');}
  try{const a=read(current.section);if(!a||a.fingerprint!==current.fingerprint||!live(current.guard)){clear();return fail('source_changed');}return {state:'ready',a};}
  catch(_){clear();return fail('source_changed');}
 }
 function navigate(page){
  if(busy)return fail('busy');const z=check();if(z.state!=='ready')return z;
  if(!current.pages||!Number.isSafeInteger(page)||page<0||page>=current.pages.total)return fail('invalid_request');
  if(current.page!==page){epoch++;current.page=page;}return snapshot();
 }
 function select(index,locked){
  if(busy)return fail('busy');const z=check();if(z.state!=='ready')return z;
  if(!current.chart||!Number.isSafeInteger(index)||index<0||index>=current.chart.labels.length||typeof locked!=='boolean')return fail('invalid_request');
  if(current.interaction.index!==index||current.interaction.locked!==locked){epoch++;current.interaction={index,locked};}return snapshot();
 }
 function exportAction(kind){
  if(busy)return fail('busy');const z=check();if(z.state!=='ready')return z;if(!kinds.includes(kind))return fail('invalid_request');if(!current.enabled[kind])return fail('forbidden');
  const op=epoch,selected=current,guard=()=>op===epoch&&current===selected&&live(selected.guard);
  busy=true;
  try{
   const a=z.a.v,value=adapter.exportFor(a.data,a.scope,a.query,selected.section,kind,a.rights,kind==='card'?selected.page:null,engine,geometry,doc,selected.interaction);
   if(!guard()){clear();return fail('stale');}
   const fresh=check();if(fresh.state!=='ready'||!guard())return fail('source_changed');
   if(value?.state==='size_limit')return {state:'size_limit',format:kind,suggestion:value.suggestion};
   if(kind==='text'?typeof value!=='string':value?.state!=='ready')return fail('unavailable');
   if(!guard())return fail('stale');
   // Host must enforce guard again immediately before side effect and async completion.
   const deliveryGuard=()=>{try{return guard()&&read(selected.section)?.fingerprint===selected.fingerprint&&guard();}catch(_){return false;}};
   if(!deliveryGuard()||deliver(kind,value,deliveryGuard,{section:selected.section,page:kind==='card'?selected.page:null,asOf:selected.asOf})!==true)return fail('unavailable');
   return {state:'dispatched',format:kind};
  }catch(_){return fail('unavailable');}finally{busy=false;}
 }
 function cancel(){clear();return fail('stale');}
 function destroy(){clear();dead=true;}
 return Object.freeze({refresh,navigate,select,exportAction,snapshot,cancel,destroy});
}
module.exports={create};
