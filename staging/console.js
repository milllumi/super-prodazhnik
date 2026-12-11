'use strict';
(()=>{const $=id=>document.getElementById(id);let token=null,serial=0,role=null,expiry=null;
const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=String(txt);return n};
function clear(){ $('report').replaceChildren();$('reportSalon').replaceChildren(new Option('Все закреплённые','all'));$('reportSalon').disabled=true; }
function controls(){ $('reportLoad').disabled=!token||!['РТТ','УТТ'].includes(role); }
async function post(payload){const r=await fetch('/api/staging',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});return {r,v:await r.json()}}
function reset(){clearTimeout(expiry);expiry=null;token=null;role=null;clear();controls()}
function scheduleExpiration(at){clearTimeout(expiry);if(!Number.isSafeInteger(at)||at<=Date.now()){serial++;reset();$('status').textContent='Тестовая сессия истекла';return false;}const t=token;expiry=setTimeout(()=>{if(token===t){serial++;reset();$('status').textContent='Тестовая сессия истекла'}},Math.min(at-Date.now(),2147483647));return true;}
function render(v){
 if(v?.format!=='staging-reconciliation-v1'||v.auditOnly!==true||v.productionReady!==false||v.payrollConfirmed!==false||!v.filters?.length||!Array.isArray(v.days)||Object.values(v.actions??{}).some(Boolean))throw Error('bad fixture');
 const select=$('reportSalon');select.replaceChildren(...v.filters.map(s=>new Option(s.label,s.code)));select.value=v.selection;select.disabled=false;
 const notice=el('p',v.notice),table=el('table'),head=el('thead'),row=el('tr');
 for(const s of ['Дата','SIM 1С','Трафик','Конверсия, %','Регистрации оператора','Актив','Не актив'])row.append(el('th',s));head.append(row);table.append(head);const body=el('tbody');
 const val=x=>x==null?'—':String(x);
 v.days.forEach((day,i)=>{const tr=el('tr');for(const z of [day,v.series.sim1c[i].value,v.series.traffic[i].value,v.derived.conversion[i],v.series.simOp[i].value,v.series.active[i].value,v.series.inactive[i].value])tr.append(el('td',val(z)));body.append(tr)});table.append(body);$('report').replaceChildren(notice,el('h3',v.selectionLabel),table);
}
async function load(selection='all'){
 if(!token||!['РТТ','УТТ'].includes(role))return;const seq=++serial,current=token;clear();$('report').append(el('p','Загружаем…'));
 try{const {r,v}=await post({action:'reconciliation',token:current,selection});if(seq!==serial||current!==token)return;if(!r.ok||v.synthetic!==true){if(r.status===401)reset();else clear();$('status').textContent='Отчёт недоступен';return}render(v.report);$('status').textContent='Синтетический отчёт загружен';}catch{if(seq===serial){clear();$('status').textContent='Отчёт недоступен'}}
}
async function request(action){const seq=++serial,prior=token;const payload=action==='login'?{action,login:$('account').value,pin:$('pin').value}:{action,token};$('pin').value='';if(action==='login'||action==='logout')reset();$('status').textContent='Проверяем…';
 try{
 if(action==='login'&&prior){try{await post({action:'logout',token:prior})}catch{}if(seq!==serial)return;}
 const {r,v}=await post(payload);if(seq!==serial){if(action==='login'&&r.ok&&typeof v.token==='string')void post({action:'logout',token:v.token}).catch(()=>{});return;}
 if(!r.ok||v.synthetic!==true){reset();$('status').textContent='Тестовая сессия недоступна';return}
 if(action==='login'){token=v.token;role=v.role;if(!scheduleExpiration(v.expires))return;}else if(action==='session'&&!scheduleExpiration(v.expires))return;controls();$('status').textContent=action==='logout'?'Тестовая сессия завершена':'Тестовая роль: '+v.role;
 }catch{if(seq===serial){reset();$('status').textContent='Локальный API недоступен'}}}
for(const [id,action] of [['login','login'],['check','session'],['logout','logout']])$(id).addEventListener('click',()=>void request(action));
$('reportLoad').addEventListener('click',()=>void load());$('reportSalon').addEventListener('change',()=>void load($('reportSalon').value));addEventListener('pagehide',()=>{serial++;reset()});
})();
