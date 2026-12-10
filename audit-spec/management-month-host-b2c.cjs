'use strict';
// v59h2b2c-c2a: isolated DOM adapter. No site import, server route or grant.
// Trusted host must supply independent scope/report/rights and session epoch.
const controller=require('./management-month-controller-b2c.cjs');
const messages={ready:'',signed_out:'Войдите в систему',stale:'Сеанс изменился',scope_changed:'Доступные салоны изменились',source_changed:'Данные изменились. Обновите отчёт',forbidden:'Доступ запрещён',invalid_response:'Данные не прошли проверку',invalid_request:'Недопустимый выбор',unavailable:'Отчёт или экспорт недоступен',cleanup_failed:'Не удалось очистить отчёт',busy:'Подготовка…',dispatched:'Экспорт запущен'};
function mount(root,providers,engine){
 if(!root||!root.ownerDocument||!providers||!['capture','readScope','readReport','readRights'].every(k=>typeof providers[k]==='function'))throw Error('host');
 const doc=root.ownerDocument,win=doc.defaultView;if(!win)throw Error('window');
 const content=doc.createElement('div'),status=doc.createElement('p');status.setAttribute('role','status');status.className='dy-note export-status';
 root.replaceChildren(content,status);
 let dead=false,epoch=0,operation=0,currentGuard=null,busy=false,pending=null;
 const live=guard=>{try{return !dead&&typeof guard==='function'&&guard()===true;}catch(_){return false;}};
 const say=(s,op)=>{if(!dead&&op===operation)status.textContent=s;};
 function capture(){const local=epoch,g=providers.capture();return ()=>!dead&&local===epoch&&typeof g==='function'&&g()===true;}
 function lock(value){busy=value;for(const b of content.querySelectorAll('button,select'))b.disabled=value;content.setAttribute('aria-busy',String(value));}
 function clear(){pending=null;currentGuard=null;content.replaceChildren();status.textContent='';lock(false);return true;}
 function paint(v){if(dead)return false;content.innerHTML=v.content;lock(busy);return true;}
 function deliver(kind,value,guard){
  if(!live(guard))return false;
  const op=operation;
  try{
   if(kind==='xlsx'){
    if(!(value instanceof Uint8Array)||!value.length)return false;
    const url=win.URL.createObjectURL(new win.Blob([value],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=doc.createElement('a');a.href=url;a.download='SUPER-month-audit.xlsx';
    try{if(!live(guard))return false;doc.body.append(a);a.click();}
    finally{a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);}
    say('Excel подготовлен к скачиванию',op);return true;
   }
   let promise;
   if(kind==='text'){
    if(typeof value!=='string'||!win.navigator?.clipboard?.writeText)return false;
    promise=win.navigator.clipboard.writeText(value);
   }else if(kind==='png'){
    if(!value||typeof value.toBlob!=='function'||!win.ClipboardItem||!win.navigator?.clipboard?.write)return false;
    const blob=new Promise((resolve,reject)=>value.toBlob(b=>{if(b&&op===operation&&live(guard))resolve(b);else reject(Error('PNG unavailable or stale'));},'image/png'));
    // Initiate clipboard write synchronously at the checked dispatch boundary.
    // Browser user activation can expire during authorization awaits; failure is explicit.
    blob.catch(()=>{});promise=win.navigator.clipboard.write([new win.ClipboardItem({'image/png':blob})]);
   }else return false;
   pending=op;Promise.resolve(promise).then(()=>{if(live(guard))say(kind==='text'?'Текст скопирован':'Изображение скопировано',op);},()=>{if(live(guard))say('Экспорт не выполнен. Проверьте разрешения браузера.',op);}).finally(()=>{if(pending===op&&op===operation){pending=null;lock(false);}});
   return true;
  }catch(_){return false;}
 }
 const c=controller.create({capture:()=>{currentGuard=capture();return currentGuard;},readScope:()=>providers.readScope(),readReport:()=>providers.readReport(),readRights:()=>providers.readRights(),clear,paint,deliver,engine,doc});
 async function load(){
  if(dead)return {state:'stale'};
  const op=++operation;epoch++;const p=c.load();say('Загрузка отчёта…',op);
  const out=await p;if(op===operation){if(out.state!=='ready')say(messages[out.state]||messages.unavailable,op);else say('',op);}return out;
 }
 function change(key,value){
  if(dead||busy)return {state:dead?'stale':'busy'};
  const op=++operation,out=c.change(key,value);say(messages[out.state]||'',op);return out;
 }
 async function exportAction(kind){
  if(dead||busy)return {state:dead?'stale':'busy'};
  const op=++operation;lock(true);say('Подготовка…',op);
  const out=await c.exportAction(kind);
  if(!dead&&op===operation){if(pending!==op)lock(false);if(out.state!=='dispatched')say(messages[out.state]||messages.unavailable,op);}
  return out;
 }
 function onChange(e){const t=e.target;if(!t||!content.contains(t)||busy)return;
  if(t.matches('[data-month-salon]'))change('selection',t.value||null);
  else if(t.matches('[data-month-metric]'))change('metric',t.value);
 }
 function onClick(e){const t=e.target?.closest?.('button');if(!t||!content.contains(t)||t.disabled||busy)return;
  if(t.matches('[data-month-full]'))change('full',t.getAttribute('aria-pressed')!=='true');
  else if(t.matches('[data-month-export]'))void exportAction(t.getAttribute('data-month-export'));
 }
 content.addEventListener('change',onChange);content.addEventListener('click',onClick);
 function cancel(){epoch++;operation++;return c.cancel();}
 function destroy(){if(dead)return;cancel();dead=true;content.removeEventListener('change',onChange);content.removeEventListener('click',onClick);root.replaceChildren();}
 // Host MUST call cancel on logout/navigation/session transition; guard
 // prevents late responses but cannot retract data already delivered.
 function checkSession(){if(currentGuard&&!live(currentGuard)){cancel();return false;}return !dead;}
 return Object.freeze({load,change,exportAction,cancel,destroy,checkSession});
}
module.exports={mount};
