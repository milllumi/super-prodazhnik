'use strict';
// Isolated read-only host. No runtime import, network, token handling or grants.
// Independently authenticated providers must supply a current scope and revoke guard.
const journal=require('./management-discrepancy-p2.cjs');
const reasons={shop_missing:"Нет салона",shop_unbound:"Нет однозначной привязки салона",employee_missing:"Не указан продавец",employee_unbound:"Продавец не сопоставлен",employee_conflict:"Несколько продавцов в чеке",check_missing:"Нет номера чека",date_invalid:"Не распознана дата",line_incomplete:"Неполная позиция"};
const guidance={shop_missing:"Сверьте торговую точку в выгрузке.",shop_unbound:"Сверьте закрепление в KPI ОСС.",employee_missing:"Проверьте продавца в 1С.",employee_unbound:"Сверьте ФИО и доступ; не назначайте по фамилии.",employee_conflict:"Сверьте строки чека; не назначайте автоматически.",check_missing:"Не объединяйте строки без полного ключа.",date_invalid:"Сверьте дату чека.",line_incomplete:"Сверьте номенклатуру, количество и сумму."};
const states={complete:"Все порции получены",partial:"Выгрузка не завершена",rejected:"Выгрузка отклонена",legacy:"Старая отметка выгрузки",unknown:"Полнота неизвестна"};
const own=(o,k)=>Object.hasOwn(o,k),exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const dense=(a,n)=>Array.isArray(a)&&a.length<=n&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const str=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const stamp=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const table=(heads,rows)=>'<div class="dm-scroll" tabindex="0" role="region" aria-label="Данные отчёта"><table class="dm-table"><thead><tr>'+heads.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>i===0?'<th scope="row">'+esc(v)+'</th>':'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const pageBar=(page,pages)=>'<nav class="dy-controls dm-toolbar" aria-label="Страницы"><button type="button" class="dy-btn" data-p2-page="prev"'+(page<=1?' disabled':'')+'>Назад</button><span data-p2-page-label tabindex="-1">Страница '+page+' из '+pages+'</span><button type="button" class="dy-btn" data-p2-page="next"'+(page>=pages?' disabled':'')+'>Дальше</button></nav>';
const shell=(title,body)=>'<section class="card dm-card"><header class="dy-heading"><h2>'+esc(title)+'</h2></header>'+body+'</section>';
const issueLabel=(k)=>reasons[k];
function journalMarkup(x){
 const imports=[...(x.importStatus?[x.importStatus]:[]),...x.history];
 const scoped=x.scopePolicy==="matched-territory-period-only";
 const h=scoped?'<p>История общей выгрузки не подтверждена для этой территории.</p>':imports.length?table(["Событие","Время UTC","Строк записано","Строк ожидается","Прежний объём"],imports.map(v=>[states[v.status],v.at,v.seen,v.total,v.oldRows])):'<p>Нет отметки выгрузки.</p>';
 const opts=["all",...journal.reasons.filter(k=>k!=="shop_unbound"||x.bindings)].map(k=>'<option value="'+k+'"'+(x.filter===k?' selected':'')+'>'+esc(k==="all"?"Все причины":issueLabel(k)+" · "+x.counts[k].receipts+" чек., "+x.counts[k].lines+" стр.")+'</option>').join("");
 const rows=x.rows.map(r=>[r.check||"Строка "+r.row,r.salon,r.date,r.row,r.lineCount,r.receipt?"Чек":"Неполный ключ",r.employeeLabels.join(", ")||null,r.reason.map(k=>issueLabel(k)+": "+guidance[k]).join(" · ")]);
 return shell("Журнал расхождений",'<p class="dy-note" role="status">Аудит · снимок '+esc(x.at)+' · период '+esc(x.period)+'. Полнота выгрузки не подтверждена.</p>'+(scoped?'<p class="dy-note">Только строки с сопоставленными салоном, ТМ и датой текущего периода. Записи без подтверждённой принадлежности или даты не включены; отсутствие записей не означает отсутствие расхождений.</p>':'')+'<p>Строк: '+x.rawCount+' · чеков с ключом: '+x.receiptCount+' · даты '+esc(x.first)+' — '+esc(x.last)+'</p><p>Чеков с расхождениями: '+x.knownIssues+' · строк без полного ключа: '+x.unknownIssues+'</p>'+(x.truncated?'<p>Источник ограничен первыми 60 000 строками.</p>':'')+(!x.bindings?'<p>Справочник закреплений недоступен.</p>':'')+'<details><summary>История выгрузок</summary>'+h+'</details><div class="dy-controls dm-toolbar"><label>Причина<select aria-label="Причина" data-p2-reason>'+opts+'</select></label></div>'+(rows.length?table(["Чек / строка","Салон","Дата","Строка","Позиций","Тип","Продавцы","Причины и действия"],rows):'<p>По выбранной причине нет записей. Это не подтверждение полноты источника.</p>')+'<p>Найдено: '+x.matched+'</p>'+pageBar(x.page,x.pages));
}
function mountJournal(root,scope,packet,guard){
 let closed=false,filter="all",page=1,current=null;
 const live=()=>{try{return !closed&&typeof guard==="function"&&guard()===true}catch{return false}};
 function cancel(){closed=true;current=null;root.replaceChildren();return false}
 function paint(f,p){if(!live())return cancel();const x=journal.build(scope,packet,f,p);if(!x)return cancel();current=x;filter=f;page=x.page;root.innerHTML=journalMarkup(x);return true}
 const focus=s=>root.querySelector?.(s)?.focus({preventScroll:true});
 const change=e=>{if(root.contains(e.target)&&e.target.matches("[data-p2-reason]")&&paint(e.target.value,1))focus("[data-p2-reason]")};
 const click=e=>{const b=e.target.closest?.("[data-p2-page]");if(b&&root.contains(b)&&!b.disabled&&current&&paint(filter,b.getAttribute("data-p2-page")==="next"?Math.min(page+1,current.pages):Math.max(1,page-1)))focus("[data-p2-page-label]")};
 root.addEventListener("change",change);root.addEventListener("click",click);paint(filter,page);
 return {checkSession:()=>live()||cancel(),cancel,destroy(){cancel();root.removeEventListener("change",change);root.removeEventListener("click",click)}};
}
// Validate only the existing safe projections, never the legacy auth_log/links_get.
function scopeOK(s){try{return exact(s,["role","canSystem","period","asOf","people"])&&s.role==="TM"&&s.canSystem===true&&s.period==="2026-12"&&stamp(s.asOf)&&dense(s.people,20000)&&s.people.every(p=>exact(p,["name","role"])&&str(p.name)&&str(p.role))&&new Set(s.people.map(p=>p.name)).size===s.people.length}catch{return false}}
function validate(kind,s,x,page){
 if(!scopeOK(s))return null;
 if(kind==="auth"){
  if(!exact(x,["ok","format","period","scope","historicalMembershipVerified","incomplete","sourceIssues","sourceWindowTruncated","total","page","pages","rows"])||x.ok!==true||x.format!=="q34-auth-activity-v1"||x.period!==s.period||x.scope!=="current_team_only"||x.historicalMembershipVerified!==false||x.incomplete!==true||typeof x.sourceIssues!=="boolean"||typeof x.sourceWindowTruncated!=="boolean"||!count(x.total)||x.total>4000||x.page!==page||x.pages!==Math.max(1,Math.ceil(x.total/50))||page<1||page>x.pages||!dense(x.rows,50)||x.rows.length!==Math.min(50,x.total-(page-1)*50))return null;
  if(!x.rows.every(r=>exact(r,["at","name","role","event"])&&stamp(r.at)&&r.at<=s.asOf&&new Date(Date.parse(r.at)+10800000).toISOString().slice(0,7)===s.period&&s.people.some(p=>p.name===r.name&&p.role===r.role)&&["login","visit"].includes(r.event)))return null;
  return {title:"Входы",page:x.page,pages:x.pages,body:'<p role="status">Текущий состав команды. Историческая принадлежность не подтверждена. Источник неполный.</p><p>Наблюдаемых событий: '+x.total+'</p>'+(x.sourceIssues?'<p>Есть ошибки исходных дат.</p>':'')+(x.sourceWindowTruncated?'<p>Окно источника ограничено.</p>':'')+table(["Время UTC","Сотрудник","Роль","Событие"],x.rows.map(r=>[r.at,r.name,r.role,r.event==="login"?"Вход":"Визит"]))+pageBar(x.page,x.pages)};
 }
 if(kind==="links"){
  if(!exact(x,["ok","format","state","environment","period","slots","legacyKpi","activeSourceChanged","globalWriteAllowed"])||x.ok!==true||x.format!=="q34-source-registry-v1"||!["configured_candidate","unconfigured","invalid"].includes(x.state)||x.activeSourceChanged!==false||x.globalWriteAllowed!==false||!dense(x.slots,4)||x.slots.length!==4)return null;
  const configured=x.state==="configured_candidate";if(x.environment!==(configured?"audit":null)||x.period!==(configured?s.period:null))return null;
  if(!x.slots.every((z,i)=>exact(z,["name","configured","connectionVerified","writeAllowed","period"])&&z.name===["DATA","SYSTEM","BONUS","KPI"][i]&&z.configured===configured&&z.connectionVerified===false&&z.writeAllowed===false&&z.period===(z.name==="SYSTEM"?null:x.period)))return null;
  const k=x.legacyKpi;if(!exact(k,["current","previous","distinct","matchesCandidate"])||![k.current,k.previous].every(v=>["valid_unique_link","invalid_or_missing"].includes(v))||![k.distinct,k.matchesCandidate].every(v=>v===null||typeof v==="boolean")||((k.current==="valid_unique_link"&&k.previous==="valid_unique_link")!==(typeof k.distinct==="boolean"))||((configured&&k.current==="valid_unique_link")!==(typeof k.matchesCandidate==="boolean")))return null;
  const tri=x=>x===null?"Не подтверждено":x?"Да":"Нет",link=x=>x==="valid_unique_link"?"Однозначная ссылка":"Нет / неоднозначно";
  return {title:"Ссылки",page:1,pages:1,body:'<p role="status">Только чтение. Активный источник не изменён. Подключение и право записи не подтверждены.</p><p>'+esc(({configured_candidate:"Настроен audit-кандидат",unconfigured:"Не настроено",invalid:"Некорректная конфигурация"})[x.state])+'</p>'+table(["Источник","Конфигурация","Подключение","Запись","Период"],x.slots.map(z=>[z.name,z.configured?"Задана":"Нет","Не подтверждено","Запрещена",z.period]))+table(["KPI ОСС","Состояние"],[["Текущий",link(k.current)],["Предыдущий",link(k.previous)],["Разные книги",tri(k.distinct)],["Совпадает с кандидатом",tri(k.matchesCandidate)]])};
 }
 return null;
}
function mountSystem(root,kind,providers){
 let dead=false,op=0,guard=null,page=1,pages=1,scope=null;
 function cancel(){dead=true;op++;root.replaceChildren();return false}
 const live=()=>{try{return !dead&&typeof guard==="function"&&guard()===true}catch{return false}};
 async function load(p=1){
  if(dead)return false;const run=++op;root.innerHTML='<p role="status">Загрузка…</p>';
  try{
   if(!["auth","links"].includes(kind)||!count(p)||p<1||p>80||kind==="links"&&p!==1)return cancel();
   if(!guard)guard=providers.capture();if(!live())return cancel();
   const s=await providers.readScope();if(run!==op)return false;if(!live())return cancel();
   // Denial before invoking the read provider. ReadScope is independently authorized.
   if(!scopeOK(s)||scope&&JSON.stringify(scope)!==JSON.stringify(s))return cancel();
   const saved=JSON.stringify(s);
   const request=kind==="auth"?{action:"q34_auth_activity_get",page:p}:{action:"q34_source_registry_get"};
   const raw=await providers.read(request);if(run!==op)return false;if(!live())return cancel();
   const last=await providers.readScope();if(run!==op)return false;if(!live()||JSON.stringify(last)!==saved||JSON.stringify(s)!==saved)return cancel();
   const result=validate(kind,s,raw,p);if(!result)return cancel();
   scope=JSON.parse(saved);page=result.page;pages=result.pages;root.innerHTML=shell(result.title,result.body);return true;
  }catch{if(run===op)return cancel();return false}
 }
 const click=e=>{const b=e.target.closest?.("[data-p2-page]");if(b&&root.contains(b)&&!b.disabled)void load(b.getAttribute("data-p2-page")==="next"?Math.min(page+1,pages):Math.max(1,page-1)).then(ok=>{if(ok)root.querySelector?.("[data-p2-page-label]")?.focus({preventScroll:true})})};
 root.addEventListener("click",click);
 return {load,cancel,checkSession:()=>live()||cancel(),destroy(){cancel();root.removeEventListener("click",click)}};
}
module.exports={mountJournal,mountSystem,validate,journalMarkup,scopeOK};
