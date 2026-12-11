'use strict';
const {create}=require('./management-grant-write-p2.cjs'),{validate,scopeOK}=require('./management-access-tariffs-p2.cjs');
function mount(root,providers,create,validate,scopeOK,confirmedWriter=null){
 const clone=x=>JSON.parse(JSON.stringify(x)),sig=s=>JSON.stringify([s.role,s.canSystem,s.period,s.actor,s.targets]),esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),labels={dayres:"Итоги дня",dayplan:"План день"};
 let guard=null,busy=false,closed=false,locked=false,scope=null,record=null,index=0,draft=null,status="",days="",sections=[],shops=[],writer=null,reviewBase=null;
 const live=()=>{try{return !closed&&typeof guard==="function"&&guard()===true}catch{return false}};
 const focus=selector=>root.querySelector?.(selector)?.focus({preventScroll:true});
 const clear=()=>{if(closed)return false;closed=true;draft=null;writer?.cancel();root.replaceChildren();return false};
 const reset=()=>{draft=null;reviewBase=null;days="";sections=[];shops=[]};
 const compare=x=>{const y=clone(x);if(y.grant)delete y.grant.active;return JSON.stringify(y)};
 const attr=x=>x?" checked":"",disabled=x=>x?" disabled":"";
 function render(focusTo){
  if(!live())return clear();
  if(!scope||!record)return false;
  const view=validate("access",scope,record,record.target);if(!view)return clear();
  const person=scope.targets[index],block=busy||locked||!!draft;
  let body=view.body.replace("Только чтение · версия ","Изолированный тестовый контур · версия ").replace("Выдача и отзыв не подключены.","Реальные записи отключены.");
  // Disable selection while confirming or awaiting a result. Read-only data remains visible.
  if(block)body=body.replace("<select data-p2-target","<select disabled data-p2-target");
  const button=(action,label,off=false)=>'<button class="dy-btn" type="button" data-grant-action="'+action+'"'+disabled(off)+'>'+label+'</button>';
  body+='<div class="dy-controls dm-toolbar"><p role="status" tabindex="-1" data-grant-status>'+esc(status||"Выберите параметры нового разрешения.")+'</p></div>';
  if(draft){
   const s=draft.summary;
   body+='<section aria-label="Подтверждение операции"><h3 tabindex="-1" data-grant-confirm-title>Подтвердите '+(s.action==="issue"?"выдачу":"отзыв")+' доступа</h3><p>Сотрудник: '+esc(s.employee)+'</p><p>Разделы: '+esc(s.sections.map(k=>labels[k]).join(" · "))+'</p><p>Салоны: '+esc(s.salons.join(" · "))+'</p><p>До (UTC): '+esc(new Date(s.until).toISOString())+' · Версия '+s.revision+'</p><div class="dy-controls dm-toolbar">'+button("confirm","Подтвердить",busy)+button("cancel","Отмена",busy)+'</div></section>';
  }else if(!locked){
   body+='<section aria-label="Управление гостевым доступом"><fieldset'+disabled(busy)+'><legend>Разделы</legend>'+Object.keys(labels).map(k=>'<label><input type="checkbox" data-grant-section="'+k+'"'+attr(sections.includes(k))+'>'+labels[k]+'</label>').join("")+'</fieldset><fieldset'+disabled(busy)+'><legend>Салоны</legend>'+person.salons.map((s,i)=>'<label><input type="checkbox" data-grant-shop="'+i+'"'+attr(shops.includes(i))+'>'+esc(s.name)+'</label>').join("")+'</fieldset><div class="dy-controls dm-toolbar"><label>Срок (дней, 1–60)<input type="number" min="1" max="60" step="1" data-grant-days value="'+esc(days)+'"'+disabled(busy)+'></label>'+button("issue","Выдать доступ",busy||record.revision>=39)+button("revoke","Отозвать доступ",busy||!record.grant||record.grant.revoked||record.revision>=40)+'</div></section>';
  }
  root.innerHTML='<section class="card dm-card"><header class="dy-heading"><h2>Доступы</h2></header>'+body+'</section>';if(focusTo)focus(focusTo);return true;
 }
 async function refresh(next){
  if(!live())return clear();
  const a=clone(await providers.readScope());if(!live()||!scopeOK(a)||!a.targets[next]||scope&&(sig(scope)!==sig(a)||a.now<scope.now))return clear();
  const target=a.targets[next].key,x=clone(await providers.read({action:"q34_grant_get",target}));if(!live())return clear();
  const b=clone(await providers.readScope());if(!live()||!scopeOK(b)||sig(a)!==sig(b)||b.now<a.now||!validate("access",b,x,target))return clear();
  scope=b;record=x;index=next;return true;
 }
 async function load(next=0){
  if(closed||busy||locked||draft||!Number.isSafeInteger(next)||next<0)return false;busy=true;
  try{
   if(providers.isolatedWriteTest!==true)return clear();
   if(!guard)guard=providers.capture();
   if(!live())return clear();
   if(!writer)writer=confirmedWriter??create({isolatedWriteTest:true,capture:()=>live,...(providers.journal?{journal:providers.journal}:{}),readScope:async()=>{const s=clone(await providers.readScope());if(!live()||!scope||sig(s)!==sig(scope)||s.now<scope.now)throw Error("scope");return s},read:async req=>{const x=clone(await providers.read(req));if(reviewBase!==null&&compare(x)!==reviewBase)throw Error("view changed");return x},write:async req=>{if(!live()||providers.isolatedWriteTest!==true)throw Error("disabled");return providers.write(req)}});
   reset();status="";if(!await refresh(next))return false;
   busy=false;return render("[data-p2-target]");
  }catch{return clear()}finally{busy=false}
 }
 async function prepare(action){
  if(!live())return clear();if(busy||locked||draft||!record)return false;
  const day=Number(days),person=scope.targets[index],input=action==="revoke"?{action,target:record.target}:{action,target:record.target,until:scope.now+day*86400000,sections:sections.slice(),shopKeys:shops.map(i=>person.salons[i].key)};
  if(action==="issue"&&(!/^[1-9]\d*$/.test(days)||!Number.isSafeInteger(day)||day>60||!sections.length||!shops.length)){status="Выберите разделы, салоны и срок от 1 до 60 дней.";return render("[data-grant-status]")}
  busy=true;status="Проверка прав и версии…";render();reviewBase=compare(record);
  try{
   const p=await writer.prepare(input,confirmedWriter?{scope:clone(scope),record:clone(record)}:null);
   if(!live())return clear();
   if(p.status!=="confirmation_required"||p.summary.revision!==record.revision){status="Данные или права изменились. Обновите список перед операцией.";reset();if(!await refresh(index))return false;busy=false;return render("[data-grant-status]")}
   draft=p;status="Запись ещё не выполнена.";busy=false;return render("[data-grant-confirm-title]");
  }catch{return clear()}finally{reviewBase=null;busy=false}
 }
 async function finish(){
  if(!live())return clear();if(busy||locked||!draft)return false;
  busy=true;status="Проверка и сохранение…";render();const d=draft;draft=null;
  try{
   const r=await writer.commit(d.token,true);
   if(!live())return clear();
   if(r.status==="verified"){
    reset();if(!await refresh(index))return false;
    if(record.revision!==r.revision){locked=true;status="Версия изменилась после сохранения. Требуется сверка.";busy=false;return render("[data-grant-status]")}
    status="Операция подтверждена контрольным чтением в тестовом контуре.";
   }else if(["unverified","observed_unattributed"].includes(r.status)||writer.state().uncertain){
    // Do not display stale state as current or allow further mutations after ambiguous dispatch.
    locked=true;reset();root.innerHTML='<section class="card dm-card"><p role="alert" tabindex="-1" data-grant-status>Результат операции не подтверждён. Повторная запись заблокирована; необходима независимая сверка.</p></section>';focus("[data-grant-status]");return false;
   }else{reset();if(!await refresh(index))return false;status="Операция не выполнена. Данные обновлены."}
   busy=false;return render("[data-grant-status]");
  }catch{return clear()}finally{busy=false}
 }
 const toggle=(a,k,on)=>on?[...new Set([...a,k])]:a.filter(x=>x!==k);
 const change=e=>{
  if(!root.contains(e.target))return;if(!live()){clear();return}if(busy||locked||draft)return;
  const t=e.target;if(t.matches("[data-p2-target]")){void load(Number(t.value));return}
  if(t.matches("[data-grant-section]")){const k=t.getAttribute("data-grant-section");if(Object.hasOwn(labels,k))sections=toggle(sections,k,t.checked===true)}
  if(t.matches("[data-grant-shop]")){const raw=t.getAttribute("data-grant-shop"),i=Number(raw);if(/^\d+$/.test(raw)&&scope?.targets[index]?.salons[i])shops=toggle(shops,i,t.checked===true)}
  if(t.matches("[data-grant-days]"))days=String(t.value).slice(0,8);
 };
 const click=e=>{const t=e.target.closest?.("[data-grant-action]");if(!t||!root.contains(t)||t.disabled)return;if(!live()){clear();return}if(busy||locked)return;
  const a=t.getAttribute("data-grant-action");if(a==="confirm")void finish();else if(a==="cancel"&&draft){draft=null;writer.discard?.();status="Операция отменена. Запись не выполнялась.";render("[data-grant-action=issue]")}else if(!draft&&["issue","revoke"].includes(a))void prepare(a)
 };
 root.addEventListener("change",change);root.addEventListener("click",click);
 return {load,checkSession:()=>live()||clear(),destroy(){clear();root.removeEventListener("change",change);root.removeEventListener("click",click)}};
}
module.exports={mount:(root,providers)=>mount(root,providers,create,validate,scopeOK),mountConfirmed:(root,providers,writer)=>{
 if(providers?.isolatedWriteTest!==true||!['capture','readScope','read'].every(k=>typeof providers[k]==='function')||!['prepare','commit','discard','cancel','state'].every(k=>typeof writer?.[k]==='function')||providers.write||providers.journal)throw TypeError('isolated confirmed grant editor required');
 return mount(root,providers,create,validate,scopeOK,writer);
}};
