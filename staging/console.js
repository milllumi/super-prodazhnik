'use strict';
(()=>{const $=id=>document.getElementById(id);let token=null,serial=0,role=null,expiry=null,accessView=null,draft=null,accessBusy=false,monthBusy=false,monthReady=false,selectedBusy=false,selectedReady=false,reconBusy=false,reconReady=false,sessionBusy=false;
const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=String(txt);return n};
function busy(){return accessBusy||monthBusy||selectedBusy||reconBusy||sessionBusy;}
function clear(){ reconReady=false; $('report').replaceChildren();$('reportSalon').replaceChildren(new Option('Все закреплённые','all'));$('reportSalon').disabled=true; }
// Match the staging writer: the last history slot is reserved for revocation.
const historyLimit=40;
function accessControls(){
 const permitted=!!token&&role==='ТМ',ready=permitted&&!busy()&&!!accessView&&!draft;
 const canIssue=ready&&accessView.revision<historyLimit-1;
 $('accessRead').disabled=!permitted||busy()||!!draft;
 $('accessSection').disabled=!canIssue;
 $('accessShop').disabled=!canIssue;
 $('accessIssue').disabled=!canIssue;
 $('accessRevoke').disabled=!ready||accessView.revision>=historyLimit||!accessView.grant||accessView.grant.revoked;
 $('accessConfirm').disabled=!permitted||busy()||!draft;
 $('accessCancel').disabled=!permitted||busy()||!draft;
}
function clearAccess(){accessView=null;draft=null;accessBusy=false;$('accessData').replaceChildren();$('accessShop').replaceChildren();$('accessSummary').textContent='';accessControls();monthControls()}
function monthControls(){const permitted=!!token&&role==='ТМ'&&!busy()&&!draft;$('monthLoad').disabled=!permitted;$('monthShop').disabled=!permitted||!monthReady;$('monthMetric').disabled=!permitted||!monthReady;}
function clearMonth(){monthBusy=false;monthReady=false;$('monthReport').replaceChildren();$('monthShop').replaceChildren(new Option('Все доступные',''));$('monthMetric').value='phones';monthControls()}
function controls(){const permitted=!!token&&['РТТ','УТТ'].includes(role)&&!busy();$('reportLoad').disabled=!permitted;$('reportSalon').disabled=!permitted||!reconReady;$('check').disabled=!token||busy();accessControls();monthControls();selectedControls(); }
async function post(payload){const r=await fetch('/api/staging',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',keepalive:payload.action==='logout'});return {r,v:await r.json()}}
function reset(){clearTimeout(expiry);expiry=null;token=null;role=null;reconBusy=false;sessionBusy=false;clear();clearAccess();clearMonth();clearSelected();controls()}
function scheduleExpiration(at){clearTimeout(expiry);if(!Number.isSafeInteger(at)||at<=Date.now()){serial++;reset();$('status').textContent='Тестовая сессия истекла';return false;}const t=token;expiry=setTimeout(()=>{if(token===t){serial++;reset();$('status').textContent='Тестовая сессия истекла'}},Math.min(at-Date.now(),2147483647));return true;}
function render(v){
 if(v?.format!=='staging-reconciliation-v1'||v.auditOnly!==true||v.productionReady!==false||v.payrollConfirmed!==false||!v.filters?.length||!Array.isArray(v.days)||Object.values(v.actions??{}).some(Boolean))throw Error('bad fixture');
 const select=$('reportSalon');select.replaceChildren(...v.filters.map(s=>new Option(s.label,s.code)));select.value=v.selection;
 const notice=el('p',v.notice),table=el('table'),head=el('thead'),row=el('tr');
 for(const s of ['Дата','SIM 1С','Трафик','Конверсия, %','Регистрации оператора','Актив','Не актив'])row.append(el('th',s));head.append(row);table.append(head);const body=el('tbody');
 const val=x=>x==null?'—':String(x);
 v.days.forEach((day,i)=>{const tr=el('tr');for(const z of [day,v.series.sim1c[i].value,v.series.traffic[i].value,v.derived.conversion[i],v.series.simOp[i].value,v.series.active[i].value,v.series.inactive[i].value])tr.append(el('td',val(z)));body.append(tr)});table.append(body);$('report').replaceChildren(notice,el('h3',v.selectionLabel),table);reconReady=true;
}
async function load(selection='all'){
 if(!token||!['РТТ','УТТ'].includes(role)||busy())return;const seq=++serial,current=token;clear();reconBusy=true;$('report').append(el('p','Загружаем…'));controls();
 try{const {r,v}=await post({action:'reconciliation',token:current,selection});if(seq!==serial||current!==token)return;reconBusy=false;if(!r.ok||v.synthetic!==true){if(r.status===401)resetAfterFailure(r,v);else clear();controls();$('status').textContent='Отчёт недоступен';return}render(v.report);controls();$('status').textContent='Синтетический отчёт загружен';}catch{if(seq===serial){reconBusy=false;clear();controls();$('status').textContent='Отчёт недоступен'}}
}
// Keep a failed logout in memory solely for retry, never for reading data.
let pendingLogout=null,retirement=null,departed=null;
const exitKey='staging.pendingExit';
function savedExit(){
 try{return sessionStorage.getItem(exitKey)}catch{return null}
}
async function finishExit(){
 const marker=savedExit();
 if(!marker)return true;
 const {r,v}=await post({action:'logout',retirement:marker});
 if(!r.ok||v?.synthetic!==true||v.ok!==true)return false;
 if(savedExit()===marker)sessionStorage.removeItem(exitKey);
 return !savedExit();
}
function closedSession(r,v){
 return (r.ok&&v?.ok===true&&v.synthetic===true)||
   (r.status===401&&v?.error==='invalid_session');
}
function resetAfterFailure(response,body){
 if(token&&!(response?.status===401&&body?.error==='invalid_session'))pendingLogout=token;
 reset();
}
async function request(action){if(action==='session'&&(!token||busy()))return;const seq=++serial,prior=token||pendingLogout;const payload=action==='login'?{action,login:$('account').value,pin:$('pin').value}:{action,token};$('pin').value='';if(action==='login'||action==='logout')reset();else {sessionBusy=true;controls();}$('status').textContent='Проверяем…';
 try{
 if((action==='login'||action==='logout')&&savedExit()){
   const done=await finishExit();
   if(seq!==serial)return;
   if(!done){$('status').textContent='Выход не подтверждён. Повторите попытку.';return}
 }
 if((action==='login'||action==='logout')&&prior){
   pendingLogout=prior;
   const {r,v}=await post({action:'logout',token:prior});
   if(seq!==serial)return;
   if(!closedSession(r,v)){$('status').textContent='Выход не подтверждён. Повторите попытку.';return}
   pendingLogout=null;retirement=null;departed=null;
   if(action==='logout'){$('status').textContent='Тестовая сессия завершена';return}
 }
 if(action==='logout'){$('status').textContent='Тестовая сессия завершена';return}
 const {r,v}=await post(payload);if(seq!==serial){if(action==='login'&&r.ok&&typeof v.token==='string')void post({action:'logout',token:v.token}).catch(()=>{});return;}
 if(!r.ok||v.synthetic!==true){resetAfterFailure(r,v);$('status').textContent='Тестовая сессия недоступна';return}
 if(action==='login'){token=v.token;retirement=v.retirement;role=v.role;if(!scheduleExpiration(v.expires))return;}else if(action==='session'){if(v.role!==role){resetAfterFailure(r,v);$('status').textContent='Тестовая сессия недоступна';return;}if(!scheduleExpiration(v.expires))return;}sessionBusy=false;controls();$('status').textContent='Тестовая роль: '+v.role;
 }catch{if(seq===serial){resetAfterFailure();$('status').textContent='Локальный API недоступен'}}}
for(const [id,action] of [['login','login'],['check','session'],['logout','logout']])$(id).addEventListener('click',()=>void request(action));

function showAccess(v){
 if(v?.format!=='staging-access-v1'||v.synthetic!==true||v.productionReady!==false||v.affectsPermissions!==false||v.target!=='fixture-sp'||!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>historyLimit||!Array.isArray(v.availableSalons)||!Array.isArray(v.history))throw Error('invalid access projection');
 accessView=v;draft=null;const lines=[el('p',v.label+' · версия '+v.revision),el('p',!v.grant?'Нет тестового разрешения':v.grant.revoked?'Отозвано':v.grant.active?'Активно в тестовой записи':'Истекло')];
 if(v.grant)lines.push(el('p','Разделы: '+v.grant.sections.join(', ')+' · до '+new Date(v.grant.until).toISOString()));
 const history=el('ul');for(const h of v.history)history.append(el('li','Версия '+h.revision+' · '+(h.action==='issue'?'Выдано':'Отозвано')));lines.push(history);
 if(v.revision===historyLimit)lines.push(el('p','История заполнена. Доступен только просмотр.'));
 else if(v.revision===historyLimit-1)lines.push(el('p','Последняя запись в истории зарезервирована для отзыва. Новая выдача недоступна.'));
 $('accessData').replaceChildren(...lines);
 $('accessShop').replaceChildren(...v.availableSalons.map(z=>new Option(z.name,z.key)),new Option('Все тестовые салоны','all'));$('accessShop').value=v.availableSalons[0]?.key??'';$('accessSummary').textContent='';controls();
}
async function accessAction(action,extra={}){
 if(!token||role!=='ТМ'||busy()||action==='access_read'&&draft)return;
 const seq=++serial,current=token;
 // Clear stale contents during reads and require new readback after every mutation.
 if(action==='access_read'||action==='access_commit'){clearAccess();$('accessData').append(el('p','Проверяем…'))}
 else {draft=null;$('accessSummary').textContent='Проверяем…'}
 accessBusy=true;controls();
 try{
 const {r,v}=await post({action,token:current,...extra});if(seq!==serial||current!==token)return;
 accessBusy=false;controls();
 if(!r.ok||v.synthetic!==true){if(r.status===401)resetAfterFailure(r,v);else clearAccess();$('status').textContent='Тестовый доступ недоступен';return}
 if(action==='access_read'){showAccess(v.data);$('status').textContent='Доступ проверен. Версия '+v.data.revision;return}
 if(action==='access_prepare'&&v.data?.status==='confirmation_required'&&typeof v.data.confirmation==='string'&&/^[a-f0-9]{32}$/.test(v.data.confirmation)&&v.data.summary){
  const summary=v.data.summary;draft=v.data.confirmation;
  $('accessSummary').textContent=(summary.action==='issue'?'Выдать':'Отозвать')+' · '+summary.employee+' · '+summary.sections.join(', ')+' · '+summary.salons.join(', ')+' · до '+new Date(summary.until).toISOString();controls();return
 }
 const result=v.data?.status;
 clearAccess();$('status').textContent=result==='verified'?'Тестовая запись подтверждена сервером':result==='cancelled'?'Подготовка отменена':result==='conflict'?'Запись изменилась. Загрузите текущую версию и проверьте данные заново.':'Изменение не подтверждено: '+String(result??'unknown');
 // Never automatically retry a write; a fresh read is allowed only on user action.
 }catch{if(seq===serial){clearAccess();$('status').textContent='Результат недоступен. Не повторяйте запись без проверки.'}}
}
$('accessRead').addEventListener('click',()=>void accessAction('access_read'));
$('accessIssue').addEventListener('click',()=>{if(!accessView||draft||$('accessIssue').disabled)return;const section=$('accessSection').value,shop=$('accessShop').value,sections=section==='both'?['dayres','dayplan']:[section],shopKeys=shop==='all'?accessView.availableSalons.map(z=>z.key):[shop];void accessAction('access_prepare',{input:{action:'issue',target:accessView.target,until:Date.now()+86400000,sections,shopKeys}})});
$('accessRevoke').addEventListener('click',()=>{if(accessView&&!draft&&!$('accessRevoke').disabled)void accessAction('access_prepare',{input:{action:'revoke',target:accessView.target}})});
$('accessConfirm').addEventListener('click',()=>{if(draft)void accessAction('access_commit',{confirmation:draft,confirm:true})});
$('accessCancel').addEventListener('click',()=>{if(draft)void accessAction('access_cancel')});


function showMonth(v){
 if(v?.format!=='staging-month-v1'||v.auditOnly!==true||v.productionReady!==false||v.payrollConfirmed!==false||!Array.isArray(v.filters)||!Array.isArray(v.rows)||!['phones','acc','serv','sim','ins'].includes(v.metric)||Object.values(v.rights??{}).some(Boolean))throw Error('invalid report');
 $('monthShop').replaceChildren(...v.filters.map(z=>new Option(z.label,z.code??'')));$('monthShop').value=v.selection??'';$('monthMetric').value=v.metric;
 const table=el('table'),head=el('thead'),header=el('tr'),body=el('tbody');for(const h of ['Салон','План','Частичный план','Наблюдения, '+v.unit,'Покрытие','Подтверждённый факт','%','Прогноз'])header.append(el('th',h));head.append(header);table.append(head);
 for(const [name,z] of [...v.rows.map(r=>[r.name,r.metric]),['Итого по выбору',v.selectedTotal],...(v.selection!==null?[['Итого территория',v.territoryTotal]]:[])]){
  if(!z||z.fact!==null||z.pct!==null||z.forecast!==null)throw Error('invalid confirmed values');const tr=el('tr');for(const value of [name,z.monthly,z.planComplete?null:z.plannedSubtotal,z.observedSubtotal,z.observedCells+'/'+z.expectedCells,z.fact,z.pct,z.forecast])tr.append(el('td',value??'—'));body.append(tr)
 }
 table.append(body);$('monthReport').replaceChildren(el('p',v.notice),table);monthReady=true;controls();
}
async function loadMonth(selection=null,metric='phones'){
 if(!token||role!=='ТМ'||busy()||draft)return;
 const seq=++serial,current=token;monthBusy=true;monthReady=false;$('monthReport').replaceChildren(el('p','Загружаем…'));controls();
 try{const {r,v}=await post({action:'month',token:current,selection,metric});if(seq!==serial||current!==token)return;monthBusy=false;
 if(!r.ok||v.synthetic!==true){if(r.status===401)resetAfterFailure(r,v);else clearMonth();controls();$('status').textContent='Отчёт за месяц недоступен';return}
 showMonth(v.report);
 }catch{if(seq===serial){clearMonth();controls();$('status').textContent='Отчёт за месяц недоступен'}}
}
$('monthLoad').addEventListener('click',()=>void loadMonth());
$('monthShop').addEventListener('change',()=>void loadMonth($('monthShop').value||null,$('monthMetric').value));
$('monthMetric').addEventListener('change',()=>void loadMonth($('monthShop').value||null,$('monthMetric').value));

function selectedControls(){const permitted=!!token&&role==='ТМ'&&!busy()&&!draft;$('selectedLoad').disabled=!permitted;$('selectedTab').disabled=!permitted||!selectedReady;$('selectedShop').disabled=!permitted||!selectedReady;}
function clearSelected(){selectedBusy=false;selectedReady=false;$('selectedReport').replaceChildren();$('selectedShop').replaceChildren(new Option('Все доступные',''));$('selectedTab').value='sales';selectedControls();}
function showSelected(v,tab,selection){
 if(!v||v.tab!==tab||v.selection!==selection||v.sourceComplete!==false||v.productionReady!==false||v.payrollConfirmed!==false||v.actions?.text!==false||v.actions?.xlsx!==false||!Array.isArray(v.filters)||!Array.isArray(v.tables)||!Object.hasOwn({sales:11,sim:5,summary:1},tab)||v.tables.length!==({sales:11,sim:5,summary:1})[tab])throw Error('invalid selected report');
 const nodes=[el('p',v.notice)];for(const t of v.tables){if(!Array.isArray(t.headers)||!Array.isArray(t.rows))throw Error('invalid table');const table=el('table'),head=el('thead'),header=el('tr'),body=el('tbody');for(const h of t.headers)header.append(el('th',h));head.append(header);table.append(head);for(const row of t.rows){if(!Array.isArray(row)||row.length!==t.headers.length)throw Error('invalid row');const tr=el('tr');for(const value of row){if(value!==null&&typeof value!=='string'&&!Number.isFinite(value))throw Error('invalid cell');tr.append(el('td',value??'—'));}body.append(tr);}table.append(body);nodes.push(el('h3',t.title),table)}
 $('selectedTab').value=tab;$('selectedShop').replaceChildren(new Option('Все доступные',''),...v.filters.map(z=>new Option(z.label,z.code)));$('selectedShop').value=selection??'';$('selectedReport').replaceChildren(...nodes);selectedReady=true;controls();
}
async function loadSelected(tab='sales',selection=null){
 if(!token||role!=='ТМ'||busy()||draft)return;
 const seq=++serial,current=token;selectedBusy=true;selectedReady=false;$('selectedReport').replaceChildren(el('p','Загружаем…'));controls();
 try{const {r,v}=await post({action:'selected',token:current,tab,selection});if(seq!==serial||current!==token)return;selectedBusy=false;if(!r.ok||v.synthetic!==true){if(r.status===401)resetAfterFailure(r,v);else clearSelected();controls();$('status').textContent='Отчёт недоступен';return;}showSelected(v.report,tab,selection);}
 catch{if(seq===serial){clearSelected();controls();$('status').textContent='Отчёт недоступен';}}
}
$('selectedLoad').addEventListener('click',()=>void loadSelected());$('selectedTab').addEventListener('change',()=>void loadSelected($('selectedTab').value,null));$('selectedShop').addEventListener('change',()=>void loadSelected($('selectedTab').value,$('selectedShop').value||null));
$('reportLoad').addEventListener('click',()=>void load());$('reportSalon').addEventListener('change',()=>void load($('reportSalon').value));
controls();
addEventListener('pagehide',()=>{
 const prior=token||pendingLogout;
 serial++;reset();$('pin').value='';
 $('status').textContent='Для продолжения войдите заново';
 if(!prior)return;
 pendingLogout=prior;departed=prior;
 // Allow logout to finish after navigation. A restored document retries
 // unconfirmed logout before another login, without restoring the old role.
 // Store only the random logout receipt, never the session token or PIN.
 if(typeof retirement==='string'&&/^[a-f0-9]{48}$/.test(retirement)){
   try{sessionStorage.setItem(exitKey,retirement)}catch{}
 }
 const message={action:'logout',token:prior};
 void post(message).then(({r,v})=>{
   if(pendingLogout===prior&&closedSession(r,v)){pendingLogout=null;departed=null;}
 }).catch(()=>{});
});
// Retry only a departed document's session. A second tab and any later
// login have distinct sessions. Never replay a grant or reopen a report.
async function resumeExit(){
 if(token)return;
 const prior=departed,marker=savedExit();
 if(marker){
   if(!await finishExit()||marker!==retirement)return;
 }else if(prior&&prior===pendingLogout){
   const {r,v}=await post({action:'logout',token:prior});
   if(!closedSession(r,v))return;
 }else return;
 if(!token&&prior&&prior===departed&&prior===pendingLogout){
   pendingLogout=null;departed=null;retirement=null;
 }
}
addEventListener('online',()=>void resumeExit().catch(()=>{}));
addEventListener('pageshow',event=>{
 if(event.persisted){$('pin').value='';controls()}
 void resumeExit().catch(()=>{});
});
})();
