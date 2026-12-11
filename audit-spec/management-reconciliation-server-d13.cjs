'use strict';
// Audit orchestration only. Providers are trusted server-side adapters, not request payloads.
// Paired reads detect observed changes; they do not prove an atomic multi-book snapshot.
const auth=require('./management-reconciliation-authority-d12.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs'),client=require('./management-reconciliation-client-c2c.cjs');
const exact=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const id=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
function copy(x,depth=0,seen=new Set()){
 if(depth>64)throw Error("depth");
 if(x===null||typeof x==="boolean"||typeof x==="string"||typeof x==="number"&&Number.isFinite(x))return x;
 if(!x||typeof x!=="object"||seen.has(x))throw Error("not JSON");
 seen.add(x);try{
  const keys=Reflect.ownKeys(x),read=k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!Object.hasOwn(d,"value"))throw Error("property");return copy(d.value,depth+1,seen)};
  if(Array.isArray(x)){if(Object.getPrototypeOf(x)!==Array.prototype||keys.length!==x.length+1)throw Error("array");return Array.from({length:x.length},(_,i)=>read(String(i)))}
  if(Object.getPrototypeOf(x)!==Object.prototype||keys.some(k=>typeof k!=="string"))throw Error("object");
  return Object.fromEntries(keys.sort().map(k=>[k,read(k)]));
 }finally{seen.delete(x)}
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function read(request,providers){
 const fail=error=>({error});
 try{
  const req=copy(request);
  if(!exact(req,["selection"])||!(req.selection==="all"||id(req.selection)))return fail("invalid_request");
  if(!providers||!["readContext","readSource","now","current"].every(k=>typeof providers[k]==="function"))return fail("source_unavailable");
  const alive=()=>providers.current()===true;
  async function context(){
   if(!alive())return null;
   const c=copy(await providers.readContext());if(!alive()||!exact(c,["session","assignment","rights","calendar","sourceRevision"])||!id(c.sourceRevision))return null;
   const r=auth.resolve(req,c.session,c.assignment,c.rights,c.calendar,providers.now());
   return r?{c,r}:null;
  }
  const first=await context();if(!first)return fail("forbidden");
  const snapshot=()=>copy({book:first.c.calendar.book,revision:first.c.sourceRevision,scope:first.r.scope});
  const validSource=p=>exact(p,["book","revision","packet","aggregates"])&&p.book===first.c.calendar.book&&p.revision===first.c.sourceRevision;
  if(!alive())return fail("scope_changed");
  const a=copy(await providers.readSource(snapshot()));if(!alive())return fail("scope_changed");if(!validSource(a))return fail("source_unavailable");
  const middle=await context();if(!middle||!same(middle.c,first.c))return fail("scope_changed");
  if(!alive())return fail("scope_changed");
  const b=copy(await providers.readSource(snapshot()));if(!alive())return fail("scope_changed");if(!validSource(b)||!same(a,b))return fail("source_changed");
  const {scope,authority,expected,selection}=first.r;
  const codes=["all",...scope.own,...scope.near.map(n=>n.code)];
  const bundle={format:"reconciliation-audit-bundle-v1",projections:codes.map(s=>reconcile(scope,a.packet,authority,a.aggregates,s))};
  if(!client.read(bundle,expected)||!codes.every(s=>client.view(bundle,expected,s)))return fail("invalid_response");
  const last=await context();if(!last||!same(last.c,first.c)||!alive())return fail("scope_changed");
  // No raw source, actor, internal source revision, grant or book ID in the response.
  return {state:"ready",scope:expected,bundle,selection};
 }catch{return fail("source_unavailable")}
}
module.exports={read};
