'use strict';
// Isolated controller: synchronous current() and delivery guard are injected; no actual network or browser delivery in this module.
const client=require('./management-reconciliation-client-c2c.cjs'),view=require('./management-reconciliation-view-c2c.cjs'),adapter=require('./management-reconciliation-combined-export-c2c.cjs');
function makeHost(client,view,adapter){
 const exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(o,x));
 function copy(x,depth=0,seen=new Set()){
  if(depth>64)throw Error("depth");if(x===null||typeof x==="string"||typeof x==="boolean"||typeof x==="number"&&Number.isFinite(x))return x;
  if(!x||typeof x!=="object"||seen.has(x))throw Error("not JSON");
  seen.add(x);try{const keys=Reflect.ownKeys(x),read=k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d?.enumerable||!Object.hasOwn(d,"value"))throw Error("accessor");return copy(d.value,depth+1,seen)};
  if(Array.isArray(x)){if(Object.getPrototypeOf(x)!==Array.prototype||keys.length!==x.length+1)throw Error("array");return Array.from({length:x.length},(_,i)=>read(String(i)))}
  if(Object.getPrototypeOf(x)!==Object.prototype||keys.some(k=>typeof k!=="string"))throw Error("object");return Object.fromEntries(keys.map(k=>[k,read(k)]));
  }finally{seen.delete(x)}
 }
 const same=(a,b)=>a===b||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>same(x,b[i]))||a!==null&&b!==null&&typeof a==="object"&&typeof b==="object"&&!Array.isArray(a)&&!Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k])),state=x=>({state:x}),kinds=["chart","card","text","xlsx"],panels=["alert","main","operator"];
 function mount(root,providers,engine,geometry,deliver,loader=null){
  if(!root?.ownerDocument||!providers||!["capture","readScope","readReport","current"].every(k=>typeof providers[k]==="function")||typeof deliver!=="function"||typeof geometry!=="function")throw Error("host");
  const doc=root.ownerDocument,content=doc.createElement("div"),status=doc.createElement("p"),retry=doc.createElement("button");
  status.className="muted export-status";status.setAttribute("role","status");retry.type="button";retry.textContent="Повторить";retry.hidden=true;root.replaceChildren(content,status,retry);
  let generation=0,dead=false,busy=false,active=null,ui=null,guard=null,lease=null,last=null;
  const live=g=>{try{return !dead&&typeof g==="function"&&g()===true}catch{return false}};
  function lock(b){busy=b;ui?.setBusy(b);content.setAttribute("aria-busy",String(b));retry.disabled=b}
  function release(){const l=lease;lease=null;if(l)try{l.end()}catch{}}
  function clear(){generation++;active=null;guard=null;release();ui?.destroy();ui=null;content.replaceChildren();lock(false);status.textContent="";retry.hidden=true}
  function stop(s,gen){if(dead||generation!==gen)return state("stale");const spec=last;clear();last=["signed_out","scope_changed","stale"].includes(s)?null:spec;status.textContent=({signed_out:"Войдите в систему",scope_changed:"Доступ или данные изменились",invalid_response:"Данные не прошли проверку",invalid_request:"Недопустимый выбор",unavailable:"Отчёт недоступен. Повторите загрузку."})[s]||"Отчёт недоступен";retry.hidden=last===null;return state(s)}
  function current(){try{return active!==null&&live(guard)&&same(copy(providers.current()),active.packet)}catch{return false}}
  function check(){if(dead)return false;if(!active||!current()){if(active){clear();last=null;status.textContent="Доступ или данные изменились"}return false}return true}
  function render(selection,restore=false){
   if(!active||!current())return false;
   ui?.destroy();ui=null;
   const packet=active.packet,gen=generation;
   const next=view.mount(content,packet.bundle,packet.scope,selection,{select:s=>select(s,true),exportAction:(...args)=>void exportAction(...args),checkCurrent:()=>generation===gen&&check()});
   if(!next||!current()){next?.destroy();return false}
   ui=next;active.selection=selection;
   if(restore)content.querySelector?.("[data-recon-salon]")?.focus({preventScroll:true});
   return true
  }
  async function load(selection="all"){
   if(dead)return state("stale");clear();last=typeof selection==="string"?selection:null;const gen=generation;
   if(last===null)return stop("invalid_request",gen);
   const valid=()=>generation===gen&&live(guard);
   try{
    guard=providers.capture();if(!valid())return stop("signed_out",gen);lock(true);status.textContent="Загружаем сопоставления…";
    if(loader){lease=loader.start();if(!lease||typeof lease.paint!=="function"||typeof lease.end!=="function")throw Error("lease");await lease.paint();if(!valid())return stop("stale",gen)}
    const scope=copy(await providers.readScope());if(!valid())return stop("stale",gen);
    const r=copy(await providers.readReport());if(!valid())return stop("stale",gen);
    if(!exact(r,["revision","bundle"])||typeof r.revision!=="string"||!r.revision||r.revision.length>200||!client.read(r.bundle,scope))return stop("invalid_response",gen);
    const checked=copy(await providers.readScope());if(!valid())return stop("stale",gen);if(!same(scope,checked))return stop("scope_changed",gen);
    const packet={revision:r.revision,bundle:r.bundle,scope};active={packet,selection};
    if(!current())return stop("scope_changed",gen);
    if(!client.view(packet.bundle,scope,selection))return stop("invalid_request",gen);
    if(!render(selection))return stop("scope_changed",gen);
    release();lock(false);status.textContent="";return state("ready");
   }catch{return stop("unavailable",gen)}
  }
  function select(selection,restore=false){
   if(busy)return state("busy");if(!check())return state("stale");if(typeof selection!=="string"||!client.view(active.packet.bundle,active.packet.scope,selection))return state("invalid_request");
   if(selection===active.selection)return state("ready");if(!render(selection,restore)){clear();last=null;return state("scope_changed")}last=selection;return state("ready")
  }
  async function exportAction(panel,kind,page){
   if(busy)return state("busy");if(!check())return state("stale");
   if(!panels.includes(panel)||!kinds.includes(kind))return state("invalid_request");
   const gen=generation,a=active,{bundle,scope}=a.packet,s=a.selection,still=()=>!dead&&generation===gen&&active===a&&current();
   if(!scope.actions[kind]||panel==="alert"&&kind==="chart")return state("forbidden");
   const pages=["chart","card"].includes(kind)?adapter.pageInfo(bundle,scope,s,panel,kind):null;
   if(pages?!Number.isSafeInteger(page)||page<0||page>=pages.total:page!==null)return state("invalid_request");
   const interaction=ui?.state()?.[panel]?.chart??null;
   lock(true);status.textContent="Подготовка…";
   try{
    const out=adapter.exportFor(bundle,scope,s,panel,kind,page,engine,geometry,doc,interaction);
    if(!still())return stop("scope_changed",gen);
    if(kind==="text"?typeof out!=="string":out?.state!=="ready"){const code=out?.state||"unavailable";status.textContent=code==="size_limit"?"Размер превышен. Доступны Excel и текст.":"Экспорт недоступен";return state(code)}
    // The host transport must recheck still immediately before the side effect and delayed PNG completion.
    const result=await deliver(kind,out,still,{panel,selection:s,page,period:scope.period});
    if(!still())return stop("scope_changed",gen);
    status.textContent=result===true?(kind==="xlsx"?"Excel подготовлен к скачиванию":kind==="text"?"Текст скопирован":"Изображение скопировано"):"Экспорт не выполнен";
    return state(result===true?"delivered":"unavailable");
   }catch{if(!still())return stop("scope_changed",gen);status.textContent="Экспорт не выполнен";return state("unavailable")}
   finally{if(!dead&&generation===gen)lock(false)}
  }
  function cancel(){clear();last=null;return state("stale")}
  function destroy(){if(dead)return;cancel();dead=true;root.replaceChildren()}
  retry.addEventListener("click",()=>{if(!busy&&!dead&&last!==null)void load(last)});
  return Object.freeze({load,select,exportAction,check,cancel,destroy,snapshot:()=>active&&current()?{selection:active.selection,busy,view:ui?.state()??null}:null});
 }
 return {mount};
}
module.exports=makeHost(client,view,adapter);
