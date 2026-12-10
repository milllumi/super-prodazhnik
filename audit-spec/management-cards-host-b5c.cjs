'use strict';
// v59h2b5c-c2: isolated cards host. Redacted report provider only.
const controller=require('./management-cards-controller-b5c.cjs'),view=require('./management-cards-view-b5c.cjs');
const messages={signed_out:'Войдите в систему',stale:'Сеанс изменился',scope_changed:'Доступ или дата источника изменились',scope_unavailable:'Доступ не подтверждён',source_changed:'Данные изменились. Обновите отчёт',forbidden:'Доступ запрещён',invalid_response:'Данные не прошли проверку',invalid_request:'Недопустимый выбор',unavailable:'Отчёт или экспорт недоступен',cleanup_failed:'Не удалось очистить отчёт'};
function mount(root,providers,engine,charts){
 if(!root?.ownerDocument||!providers||!['capture','readContext','readReport','readRights'].every(k=>typeof providers[k]==='function')||typeof charts?.geometry!=='function')throw Error('host');
 const doc=root.ownerDocument,win=doc.defaultView;if(!win)throw Error('window');
 const content=doc.createElement('div'),status=doc.createElement('p');status.className='muted export-status';status.setAttribute('role','status');root.replaceChildren(content,status);
 let dead=false,epoch=0,operation=0,currentGuard=null,busy=false,pending=null,mounted=null;
 const live=g=>{try{return !dead&&typeof g==='function'&&g()===true;}catch(_){return false;}};
 const say=(s,op)=>{if(!dead&&op===operation)status.textContent=s;};
 function lock(b){busy=b;mounted?.setBusy(b);}
 function clear(){pending=null;currentGuard=null;mounted?.destroy();mounted=null;content.replaceChildren();status.textContent='';busy=false;return true;}
 function capture(){const n=epoch,g=providers.capture();return ()=>!dead&&n===epoch&&typeof g==='function'&&g()===true;}
 function paint(d,s,q,r){if(dead)return false;mounted?.destroy();mounted=view.mount(content,d,s,q,r,charts,{load:q=>void load(q),select,exportAction:(id,k,i)=>void exportAction(id,k,i)});if(!mounted)return false;mounted.setBusy(busy);return true;}
 function paintSelection(id,i,l){return mounted?.select(id,i,l)===true;}
 function deliver(kind,value,guard,query,selection){
  if(!live(guard))return false;
  const op=operation,still=()=>op===operation&&live(guard);
  try{
   if(kind==='xlsx'){
    if(!(value instanceof Uint8Array)||!value.length)return false;
    const url=win.URL.createObjectURL(new win.Blob([value],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=doc.createElement('a');a.href=url;a.download='SUPER-cards-'+selection.id+'-'+query.by+'-'+(selection.index===null?selection.asOf.replace(/\./g,'-'):String(selection.index+1).padStart(2,'0')+'-12-2026')+'-audit.xlsx';
    try{if(!still())return false;doc.body.append(a);a.click();}
    finally{a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);}
    say('Excel подготовлен к скачиванию',op);return true;
   }
   let p;
   if(kind==='text'){if(typeof value!=='string'||!win.navigator?.clipboard?.writeText)return false;p=win.navigator.clipboard.writeText(value);}
   else if(kind==='chart'||kind==='card'){
    if(!value||typeof value.toBlob!=='function'||!win.ClipboardItem||!win.navigator?.clipboard?.write)return false;
    const blob=new Promise((resolve,reject)=>value.toBlob(b=>{if(b&&still())resolve(b);else reject(Error('PNG unavailable or stale'));},'image/png'));
    blob.catch(()=>{});p=win.navigator.clipboard.write([new win.ClipboardItem({'image/png':blob})]);
   }else return false;
   pending=op;Promise.resolve(p).then(()=>{if(still())say(kind==='text'?'Текст скопирован':'Изображение скопировано',op);},()=>{if(still())say('Экспорт не выполнен. Проверьте разрешения браузера.',op);}).finally(()=>{if(pending===op&&op===operation){pending=null;lock(false);}});
   return true;
  }catch(_){return false;}
 }
 const c=controller.create({capture:()=>{currentGuard=capture();return currentGuard;},readContext:()=>providers.readContext(),readReport:q=>providers.readReport(q),readRights:q=>providers.readRights(q),paint,select:paintSelection,clear,deliver,engine,doc,geometry:charts.geometry});
 async function load(q){if(dead)return {state:'stale'};const op=++operation;epoch++;const p=c.load(q);say('Загрузка отчёта…',op);const out=await p;if(op===operation)say(out.state==='ready'?'':messages[out.state]||messages.unavailable,op);return out;}
 function select(id,i,l){if(dead||busy)return {state:dead?'stale':'busy'};const out=c.select(id,i,l);if(out.state!=='ready')say(messages[out.state]||messages.unavailable,operation);return out;}
 async function exportAction(id,k,i){if(dead||busy)return {state:dead?'stale':'busy'};const op=++operation;lock(true);say('Подготовка…',op);const out=await c.exportAction(id,k,i);if(!dead&&op===operation){if(pending!==op)lock(false);if(out.state!=='dispatched')say(messages[out.state]||messages.unavailable,op);}return out;}
 function cancel(){epoch++;operation++;return c.cancel();}
 function destroy(){if(dead)return;cancel();dead=true;root.replaceChildren();}
 function checkSession(){if(currentGuard&&!live(currentGuard)){cancel();return false;}return !dead;}
 return Object.freeze({load,select,exportAction,cancel,destroy,checkSession});
}
module.exports={mount};
