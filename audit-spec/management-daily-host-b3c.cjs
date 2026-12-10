'use strict';
// v59h2b3c-d: isolated daily DOM adapter. No site import, server route or grant.
// Trusted host must supply independent scope/report/rights and session epoch.
const controller=require('./management-daily-controller-b3c.cjs');
const messages={ready:'',signed_out:'Войдите в систему',stale:'Сеанс изменился',scope_changed:'Доступ или дата источника изменились',scope_unavailable:'Доступные салоны не подтверждены',source_changed:'Данные изменились. Обновите отчёт',forbidden:'Доступ запрещён',invalid_response:'Данные не прошли проверку',invalid_request:'Недопустимый выбор',unavailable:'Отчёт или экспорт недоступен',cleanup_failed:'Не удалось очистить отчёт',busy:'Подготовка…',dispatched:'Экспорт запущен'};
function mount(root,providers,engine){
 if(!root||!root.ownerDocument||!providers||!['capture','readContext','readReport','readRights'].every(k=>typeof providers[k]==='function'))throw Error('host');
 const doc=root.ownerDocument,win=doc.defaultView;if(!win)throw Error('window');
 const navigation=doc.createElement('div'),content=doc.createElement('div'),status=doc.createElement('p');navigation.className='report-controls daily-audit-navigation';navigation.setAttribute('role','group');navigation.setAttribute('aria-label','Раздел и дата');status.setAttribute('role','status');status.className='dy-note export-status';
 root.replaceChildren(navigation,content,status);
 let dead=false,epoch=0,operation=0,currentGuard=null,busy=false,pending=null,navState=null;
 const live=guard=>{try{return !dead&&typeof guard==='function'&&guard()===true;}catch(_){return false;}};
 const say=(s,op)=>{if(!dead&&op===operation)status.textContent=s;};
 function capture(){const local=epoch,g=providers.capture();return ()=>!dead&&local===epoch&&typeof g==='function'&&g()===true;}
 function lock(value){busy=value;for(const b of [...content.querySelectorAll('button,select'),...navigation.querySelectorAll('button,select')])b.disabled=value;content.setAttribute('aria-busy',String(value));}
 function clear(){pending=null;currentGuard=null;navState=null;navigation.replaceChildren();content.replaceChildren();status.textContent='';lock(false);return true;}
 function paint(v,meta){
  if(dead||!meta||!['dayres','dayplan'].includes(meta.mode))return false;
  navState={...meta};
  const items=[];
  for(const [mode,label,allowed] of [['dayres','За день',meta.canResults],['dayplan','План день',meta.canPlan]]){
   if(!allowed)continue;
   const b=doc.createElement('button');b.type='button';b.textContent=label;b.setAttribute('data-daily-mode',mode);b.setAttribute('aria-pressed',String(mode===meta.mode));items.push(b);
  }
  const label=doc.createElement('label');label.textContent='Дата';
  const select=doc.createElement('select');select.setAttribute('aria-label','Дата');select.setAttribute('data-daily-date','');
  const limit=meta.mode==='dayres'?Number(meta.asOf.slice(0,2)):31;
  for(let day=limit;day>=1;day--){
   const d=String(day).padStart(2,'0')+'.12.2026',opt=doc.createElement('option');opt.value=d;opt.textContent=d;select.append(opt);
  }
  select.value=meta.date;label.append(select);items.push(label);
  navigation.replaceChildren(...items);content.innerHTML=v.content;lock(busy);return true;
 }
 function deliver(kind,value,guard,request){
  if(!live(guard))return false;
  const op=operation;
  try{
   if(kind==='xlsx'){
    if(!(value instanceof Uint8Array)||!value.length)return false;
    const url=win.URL.createObjectURL(new win.Blob([value],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=doc.createElement('a');a.href=url;a.download='SUPER-'+(request.mode==='dayplan'?'dayplan':'dayres')+'-'+request.date.replace(/\./g,'-')+'-audit.xlsx';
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
 const c=controller.create({capture:()=>{currentGuard=capture();return currentGuard;},readContext:()=>providers.readContext(),readReport:r=>providers.readReport(r),readRights:r=>providers.readRights(r),clear,paint,deliver,engine,doc});
 async function load(query){
  if(dead)return {state:'stale'};
  const op=++operation;epoch++;const p=c.load(query);say('Загрузка отчёта…',op);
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
  if(t.matches('[data-daily-salon]'))change('selection',t.value||null);
  else if(t.matches('[data-daily-metric]'))change('metric',t.value);
 }
 function onClick(e){const t=e.target?.closest?.('button');if(!t||!content.contains(t)||t.disabled||busy)return;
  if(t.matches('[data-daily-full]'))change('full',t.getAttribute('aria-pressed')!=='true');
  else if(t.matches('[data-daily-export]'))void exportAction(t.getAttribute('data-daily-export'));
 }
 function onNavClick(e){
  const t=e.target?.closest?.('button'),n=navState;
  if(!n||!t||!navigation.contains(t)||t.disabled||busy)return;
  const mode=t.getAttribute('data-daily-mode');
  if(mode===n.mode||!(mode==='dayres'&&n.canResults||mode==='dayplan'&&n.canPlan))return;
  // Preserve the chosen date if available; a future plan date is clamped
  // to the independently verified source cutoff when switching to results.
  void load({mode,date:mode==='dayres'&&n.date>n.asOf?n.asOf:n.date});
 }
 function onNavChange(e){
  const t=e.target,n=navState;if(!n||!t||!navigation.contains(t)||busy||!t.matches('[data-daily-date]'))return;
  const date=t.value;if(!/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(date)||n.mode==='dayres'&&date>n.asOf||date===n.date)return;
  void load({mode:n.mode,date});
 }
 content.addEventListener('change',onChange);content.addEventListener('click',onClick);
 navigation.addEventListener('change',onNavChange);navigation.addEventListener('click',onNavClick);
 function cancel(){epoch++;operation++;return c.cancel();}
 function destroy(){if(dead)return;cancel();dead=true;content.removeEventListener('change',onChange);content.removeEventListener('click',onClick);navigation.removeEventListener('change',onNavChange);navigation.removeEventListener('click',onNavClick);root.replaceChildren();}
 // Host MUST call cancel on logout/navigation/session transition; guard
 // prevents late responses but cannot retract data already delivered.
 function checkSession(){if(currentGuard&&!live(currentGuard)){cancel();return false;}return !dead;}
 return Object.freeze({load,change,exportAction,cancel,destroy,checkSession});
}
module.exports={mount};
