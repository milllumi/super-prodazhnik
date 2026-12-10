'use strict';
const exportController=require('./management-analytics-export-controller-b6c.cjs'),analyticsView=require('./management-analytics-view-b6c.cjs'),combined=require('./management-analytics-combined-b6c.cjs');
// Isolated host. current() is a synchronous authoritative redacted packet provider; no live grants or network here.
function mount(root,providers,engine,charts){
 const exact=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===ks.length&&ks.every(k=>Object.prototype.hasOwnProperty.call(o,k));
 const sections=['daily','weekly','risk','staff','staffSalons','tariffs','tariffSalons','simKpi','barakat'],kinds=['chart','card','text','xlsx'];
 const rightsOK=r=>exact(r,kinds)&&kinds.every(k=>typeof r[k]==='boolean'),queryOK=q=>exact(q,['selection','metric','week','riskState'])&&(q.selection===null||typeof q.selection==='string')&&['turn','phones','acc','serv','sim','ins'].includes(q.metric)&&(q.week===null||Number.isSafeInteger(q.week)&&q.week>=0&&q.week<5)&&['all','none','below','ok'].includes(q.riskState);
 const copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=state=>({state});
 if(!root?.ownerDocument||!providers||!['capture','readContext','readReport','readRights','current'].every(k=>typeof providers[k]==='function')||typeof charts?.geometry!=='function')throw Error('host');
 const doc=root.ownerDocument,win=doc.defaultView;if(!win)throw Error('window');
 const content=doc.createElement('div'),status=doc.createElement('p'),retryButton=doc.createElement('button');status.className='muted export-status';status.setAttribute('role','status');retryButton.type='button';retryButton.textContent='Повторить';retryButton.hidden=true;root.replaceChildren(content,status,retryButton);
 let dead=false,epoch=0,operation=0,active=null,session=null,view=null,busy=false,pending=null,retrySpec=null;
 const live=g=>{try{return !dead&&typeof g==='function'&&g()===true;}catch(_){return false;}};
 const say=(text,op=operation)=>{if(!dead&&op===operation)status.textContent=text;};
 function lock(b){busy=b;view?.setBusy(b);content.setAttribute('aria-busy',String(b));retryButton.disabled=b;}
 function clear(){epoch++;operation++;controller.cancel();active=null;session=null;pending=null;view?.destroy();view=null;content.replaceChildren();lock(false);say('');retryButton.hidden=true;}
 function authoritative(){if(!active||!live(session))return null;const p=providers.current(copy(active.query),active.section);return same(p,active.packet)?copy(p):null;}
 function isCurrent(){try{return authoritative()!==null;}catch(_){return false;}}
 function stop(state,op,gen){if(dead||gen!==epoch||op!==operation)return fail('stale');const spec=retrySpec;clear();retrySpec=state==='signed_out'||state==='stale'?null:spec;say(({signed_out:'Войдите в систему',stale:'Сеанс изменился',scope_changed:'Доступ или данные изменились',forbidden:'Доступ запрещён',invalid_response:'Данные не прошли проверку',invalid_request:'Недопустимый выбор',unavailable:'Отчёт недоступен. Повторите загрузку.'})[state]||'Отчёт недоступен');retryButton.hidden=!retrySpec;return fail(state);}
 function deliver(kind,value,guard,meta){
  const op=operation,still=()=>op===operation&&live(guard)&&isCurrent();
  if(!still())return false;
  try{
   if(kind==='xlsx'){
    if(!(value.bytes instanceof Uint8Array)||!value.bytes.length)return false;
    const url=win.URL.createObjectURL(new win.Blob([value.bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));let a;
    try{a=doc.createElement('a');a.href=url;a.download='SUPER-analytics-'+meta.section+'-'+meta.asOf.replace(/\./g,'-')+'-audit.xlsx';if(!still())return false;doc.body.append(a);if(!still())return false;a.click();}
    finally{a?.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);}
    say('Excel подготовлен к скачиванию',op);return true;
   }
   let p;
   if(kind==='text'){if(typeof value!=='string'||!win.navigator?.clipboard?.writeText||!still())return false;p=win.navigator.clipboard.writeText(value);}
   else if(kind==='chart'||kind==='card'){
    if(typeof value.canvas?.toBlob!=='function'||!win.ClipboardItem||!win.navigator?.clipboard?.write||!still())return false;
    const blob=new Promise((resolve,reject)=>value.canvas.toBlob(b=>{if(b&&still())resolve(b);else reject(Error('PNG stale or unavailable'));},'image/png'));blob.catch(()=>{});
    if(!still())return false;p=win.navigator.clipboard.write([new win.ClipboardItem({'image/png':blob})]);
   }else return false;
   pending=op;Promise.resolve(p).then(()=>{if(still())say(kind==='text'?'Текст скопирован':'Изображение скопировано',op);},()=>{if(still())say('Экспорт не выполнен. Проверьте разрешения браузера.',op);}).finally(()=>{if(pending===op&&op===operation){pending=null;if(!isCurrent()){clear();retrySpec=null;say('Доступ или данные изменились');}else lock(false);}});
   return true;
  }catch(_){return false;}
 }
 const controller=exportController.create({capture:()=>{const gen=epoch,g=session;return ()=>gen===epoch&&live(g);},read:()=>authoritative()},engine,charts.geometry,doc,deliver);
 async function load(q,section='daily'){
  if(dead)return fail('stale');clear();const gen=epoch,op=operation;
  if(!queryOK(q)||!sections.includes(section)){retrySpec=null;return stop('invalid_request',op,gen);}
  q=copy(q);retrySpec={query:q,section};let g;
  const valid=()=>gen===epoch&&op===operation&&live(g);
  try{
   g=providers.capture();session=g;if(!valid())return stop('signed_out',op,gen);
   lock(true);say('Загрузка отчёта…',op);
   const scope=copy(await providers.readContext(copy(q)));if(!valid())return stop('stale',op,gen);
   if(!scope||scope.canPace!==true||!Array.isArray(scope.shops)||q.selection!==null&&!scope.shops.some(sh=>sh.code===q.selection)||section==='risk'&&!scope.canRisk||section.startsWith('staff')&&!scope.canStaff||['tariffs','tariffSalons','simKpi','barakat'].includes(section)&&!scope.canSim)return stop('forbidden',op,gen);
   const report=copy(await providers.readReport(copy(q)));if(!valid())return stop('stale',op,gen);
   if(!exact(report,['revision','data'])||typeof report.revision!=='string'||!report.revision||report.revision.length>200||!combined.compose(report.data,scope,q))return stop('invalid_response',op,gen);
   const rights=copy(await providers.readRights(copy(q),section));if(!valid())return stop('stale',op,gen);if(!rightsOK(rights))return stop('forbidden',op,gen);
   const checked=copy(await providers.readContext(copy(q)));if(!valid())return stop('stale',op,gen);if(!same(scope,checked))return stop('scope_changed',op,gen);
   const packet={revision:report.revision,data:report.data,scope,query:q,rights};active={packet,query:q,section};
   if(!valid()||!isCurrent())return stop('scope_changed',op,gen);
   const projected=combined.compose(packet.data,scope,q),group=['daily','weekly'].includes(section)?'pace':section==='risk'?'risk':section.startsWith('staff')?'staff':'sim',available=!!projected.sections[group].data;
   const state=controller.refresh(section);if(available&&state.state!=='ready')return stop('invalid_response',op,gen);
   view=analyticsView.mount(content,packet.data,scope,q,section,rights,charts,{load:x=>void load(x,section),section:x=>void load(q,x),page:navigate,select,exportAction});
   if(!view||!valid()||!isCurrent())return stop('scope_changed',op,gen);
   lock(false);say('',op);retryButton.hidden=true;return fail(available?'ready':'source_unavailable');
  }catch(_){return stop('unavailable',op,gen);}
 }
 function checkSession(){if(dead)return false;if(session&&!live(session)||active&&!isCurrent()){clear();retrySpec=null;say('Доступ или данные изменились');return false;}return true;}
 function action(fn){if(dead)return fail('stale');if(busy)return fail('busy');if(!active||!checkSession())return fail('stale');const r=fn();if(['source_changed','stale'].includes(r.state)){clear();retrySpec=null;say('Доступ или данные изменились');}return r;}
 function navigate(i){return action(()=>{const r=controller.navigate(i);if(r.state==='ready'&&!view?.setPage(r.page))return fail('unavailable');return r;});}
 function select(i,l){return action(()=>{const r=controller.select(i,l);if(r.state==='ready'&&!view?.select(r.interaction.index,r.interaction.locked))return fail('unavailable');return r;});}
 function exportAction(k){return action(()=>{const op=++operation;lock(true);say('Подготовка…',op);const r=controller.exportAction(k);if(op===operation){if(pending!==op)lock(false);if(r.state!=='dispatched')say(r.suggestion||({forbidden:'Доступ запрещён',unavailable:'Экспорт недоступен',invalid_request:'Недопустимый выбор'})[r.state]||'Доступ или данные изменились',op);}return r;});}
 function retry(){if(dead||busy||!retrySpec)return Promise.resolve(fail(dead?'stale':busy?'busy':'unavailable'));return load(retrySpec.query,retrySpec.section);}
 retryButton.addEventListener('click',()=>{if(!busy&&!dead&&!retryButton.hidden)void retry();});
 function cancel(){clear();retrySpec=null;return fail('stale');}
 function destroy(){if(dead)return;cancel();controller.destroy();dead=true;root.replaceChildren();}
 return Object.freeze({load,retry,navigate,select,exportAction,checkSession,cancel,destroy});
}
module.exports={mount};
