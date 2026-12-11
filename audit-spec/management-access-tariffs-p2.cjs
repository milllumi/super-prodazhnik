'use strict';
// Private read-only candidates. Provider owns real auth, roster and transport.
// Grant issue/revoke and tariff editing are deliberately not wired to live writes.
const own=(o,k)=>Object.hasOwn(o,k),exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const dense=(a,n)=>Array.isArray(a)&&a.length<=n&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const str=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x),optional=x=>x===""||str(x);
const count=x=>Number.isSafeInteger(x)&&x>=0,unique=a=>new Set(a).size===a.length,finite=x=>typeof x==="number"&&Number.isFinite(x);
const time=x=>count(x)&&x<=8640000000000000;
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const table=(heads,rows)=>'<div class="dm-scroll" tabindex="0" role="region" aria-label="Данные отчёта"><table class="dm-table"><thead><tr>'+heads.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>i===0?'<th scope="row">'+esc(v)+'</th>':'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const shell=(title,body)=>'<section class="card dm-card"><header class="dy-heading"><h2>'+esc(title)+'</h2></header>'+body+'</section>';
const fmtTime=x=>new Date(x).toISOString();
const sections={dayres:"Итоги дня",dayplan:"План день"};
const statuses={observed:"Наблюдается",unassigned:"Не назначена",unknown:"Не найдена",ambiguous:"Неоднозначна",non_exact:"Нет точного совпадения",invalid_rate:"Некорректная ставка",not_set:"Не задана",invalid_name:"Нет названия",duplicate:"Дубликат",needs_review:"Требует проверки"};
function scopeOK(s){
 return exact(s,["role","canSystem","period","actor","targets","now"])&&s.role==="TM"&&s.canSystem===true&&s.period==="2026-12"&&str(s.actor)&&time(s.now)&&dense(s.targets,20000)&&unique(s.targets.map(t=>t.key))&&s.targets.every(t=>exact(t,["key","label","role","salons"])&&str(t.key)&&str(t.label)&&t.role==="СП"&&dense(t.salons,2000)&&t.salons.length>0&&unique(t.salons.map(z=>z.key))&&t.salons.every(z=>exact(z,["key","name","code","brand"])&&Object.values(z).every(str)));
}
const list=(a,allowed)=>dense(a,2000)&&a.length>0&&unique(a)&&a.every(x=>allowed?allowed.includes(x):str(x));
function access(s,x,target){
 const person=s.targets.find(t=>t.key===target);if(!person||!exact(x,["ok","target","period","revision","availableSalons","grant","history","historyLimit"])||x.ok!==true||x.target!==target||x.period!==s.period||!count(x.revision)||x.revision>40||x.historyLimit!==40||!dense(x.availableSalons,2000)||x.availableSalons.length!==person.salons.length||!x.availableSalons.every(z=>exact(z,["key","name","code","brand"])&&person.salons.some(a=>Object.keys(a).every(k=>a[k]===z[k])))||!unique(x.availableSalons.map(z=>z.key))||!dense(x.history,40))return null;
 const salons=new Map(person.salons.map(z=>[z.key,z.name])),allowed=Object.keys(sections),shape=g=>time(g.until)&&list(g.sections,allowed)&&list(g.shopKeys,null);
 const g=x.grant;if(g!==null&&(!exact(g,["until","sections","shopKeys","revoked","active"])||!shape(g)||typeof g.revoked!=="boolean"||typeof g.active!=="boolean"||g.active!==(!g.revoked&&g.until>s.now&&g.shopKeys.every(k=>salons.has(k)))))return null;
 let prev=0;for(const h of x.history){if(!exact(h,["revision","action","at","actor","until","sections","shopKeys"])||!count(h.revision)||h.revision<=prev||h.revision>x.revision||h.actor!==s.actor||!["issue","revoke"].includes(h.action)||!time(h.at)||h.at>s.now||!shape(h))return null;prev=h.revision}
 if(g!==null){const h=x.history.at(-1);if(!h||h.revision!==x.revision||h.until!==g.until||JSON.stringify(h.sections)!==JSON.stringify(g.sections)||JSON.stringify(h.shopKeys)!==JSON.stringify(g.shopKeys)||g.revoked!==(h.action==="revoke"))return null}
 if(x.revision===0&&(g!==null||x.history.length))return null;
 const names=ks=>ks.map(k=>salons.get(k)??"Салон вне текущего доступа").join(" · "),sec=ks=>ks.map(k=>sections[k]).join(" · ");
 const options=s.targets.map((t,i)=>'<option value="'+i+'"'+(t.key===target?' selected':'')+'>'+esc(t.label)+'</option>').join("");
 return {page:1,pages:1,body:'<p role="status">Только чтение · версия '+x.revision+' · история до 40 изменений. Выдача и отзыв не подключены.</p><div class="dy-controls dm-toolbar"><label>Сотрудник<select data-p2-target aria-label="Сотрудник">'+options+'</select></label></div>'+table(["Доступ","Разделы","Салоны","До UTC"],g?[[g.revoked?"Отозван":g.active?"Активен":"Не активен",sec(g.sections),names(g.shopKeys),fmtTime(g.until)]]:[["Нет доступного разрешения",null,null,null]])+table(["Доступные салоны","Код","Бренд"],person.salons.map(z=>[z.name,z.code,z.brand]))+table(["Версия","Действие","Когда UTC","Разделы","Салоны","До UTC"],x.history.map(h=>[h.revision,h.action==="issue"?"Выдан":"Отозван",fmtTime(h.at),sec(h.sections),names(h.shopKeys),fmtTime(h.until)]))};
}
function rateOK(r){
 if(r===null)return true;
 if(!exact(r,["raw","unit","value"])||!str(r.raw)||!finite(r.value)||!/^-?(?:\d+(?:[.,]\d+)?|\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?)[ ]?%?$/.test(r.raw))return false;
 const percent=r.raw.endsWith("%"),n=Number(r.raw.replace(/[\s%]/g,"").replace(",","."));
 return r.unit===(percent?"percent":"rub")&&r.value===(percent?n/100:n);
}
function tariffs(x,page,revision){
 if(!exact(x,["ok","format","period","effectiveDateVerified","payrollConfirmed","writeAllowed","sourceStatus","categories","rateGroups","seasonSource","total","issues","page","pages","rows","revision"])||x.ok!==true||x.format!=="q34-tariff-catalog-v1"||x.period!==null||x.effectiveDateVerified!==false||x.payrollConfirmed!==false||x.writeAllowed!==false||x.sourceStatus!=="observed_configuration"||!dense(x.categories,3)||x.categories.length!==3||!x.categories.every(str)||!dense(x.rateGroups,37)||!count(x.total)||x.total>10000||!count(x.issues)||x.issues>x.total||x.page!==page||x.pages!==Math.max(1,Math.ceil(x.total/50))||page<1||page>x.pages||!dense(x.rows,50)||x.rows.length!==Math.min(50,x.total-(page-1)*50)||typeof x.revision!=="string"||!/^[a-f0-9]{64}$/.test(x.revision)||revision!==null&&revision!==x.revision)return null;
 const season=x.seasonSource;if(!exact(season,["raw","applied","scope"])||!optional(season.raw)||season.applied!==false||season.scope!=="economic_only")return null;
 if(!x.rateGroups.every(g=>exact(g,["label","block","rates","valid","ambiguous"])&&str(g.label)&&["economic","operator"].includes(g.block)&&dense(g.rates,3)&&g.rates.length===3&&g.rates.every(rateOK)&&typeof g.ambiguous==="boolean"&&g.valid===(g.rates.every(Boolean)&&new Set(g.rates.filter(Boolean).map(r=>r.unit)).size===1)))return null;
 const groupStates=["observed","unassigned","unknown","ambiguous","non_exact","invalid_rate"],rowStates=["observed","invalid_name","duplicate","needs_review"];
 if(!unique(x.rows.map(r=>r.row))||!x.rows.every(r=>exact(r,["row","name","group","addon","groupState","addonState","status"])&&count(r.row)&&r.row>=2&&r.row<=10001&&[r.name,r.group,r.addon].every(optional)&&groupStates.includes(r.groupState)&&[...groupStates,"not_set"].includes(r.addonState)&&rowStates.includes(r.status)))return null;
 const rate=r=>r===null?null:r.raw+(r.unit==="rub"?" ₽":"");
 return {page,pages:x.pages,revision:x.revision,body:'<p role="status">Наблюдаемая конфигурация · дата действия не подтверждена · не начисление зарплаты · только чтение.</p><p>Тарифов: '+x.total+' · требуют проверки: '+x.issues+'</p><p>Сезонность: '+esc(season.raw||null)+' · только экономический блок · не применена</p>'+table(["Тариф","Группа","Группа для абонемента","Статус группы","Статус абонемента","Статус"],x.rows.map(r=>[r.name||null,r.group||null,r.addon||null,statuses[r.groupState],statuses[r.addonState],statuses[r.status]]))+table(["Группа ставок","Блок",...x.categories,"Статус"],x.rateGroups.map(g=>[g.label,g.block==="economic"?"Экономический":"Операторский",...g.rates.map(rate),g.ambiguous?"Неоднозначна":g.valid?"Наблюдается":"Некорректна"]))+'<nav class="dy-controls dm-toolbar" aria-label="Страницы"><button type="button" class="dy-btn" data-p2-page="prev"'+(page===1?' disabled':'')+'>Назад</button><span data-p2-focus tabindex="-1">Страница '+page+' из '+x.pages+'</span><button type="button" class="dy-btn" data-p2-page="next"'+(page===x.pages?' disabled':'')+'>Дальше</button></nav>'};
}
function validate(kind,s,x,selection,page=1,revision=null){try{if(!scopeOK(s))return null;return kind==="access"?access(s,x,selection):kind==="tariffs"?tariffs(x,page,revision):null}catch{return null}}
function mount(root,kind,providers){
 let dead=false,op=0,guard=null,scope=null,page=1,pages=1,revision=null;
 const live=()=>{try{return !dead&&typeof guard==="function"&&guard()===true}catch{return false}};
 function cancel(){dead=true;op++;root.replaceChildren();return false}
 // Scope changes invalidate the old read. The clock may advance, not go backwards.
 const stable=s=>JSON.stringify([s.role,s.canSystem,s.period,s.actor,s.targets]);
 async function load(index=0,p=1){
  if(dead)return false;const run=++op;root.innerHTML='<p role="status">Загрузка…</p>';
  try{
   if(!["access","tariffs"].includes(kind)||!count(index)||!count(p)||p<1||p>200)return cancel();
   if(!guard)guard=providers.capture();if(!live())return cancel();
   const s=await providers.readScope();if(run!==op)return false;if(!live()||!scopeOK(s)||scope&&(stable(scope)!==stable(s)||s.now<scope.now))return cancel();
   const signature=stable(s),start=s.now,person=s.targets[index];if(kind==="access"&&!person)return cancel();
   const req=kind==="access"?{action:"q34_grant_get",target:person.key}:{action:"q34_tariff_catalog_get",page:p,...(revision?{revision}:{})};
   const x=await providers.read(req);if(run!==op)return false;if(!live())return cancel();
   const last=await providers.readScope();if(run!==op)return false;if(!live()||!scopeOK(last)||stable(last)!==signature||last.now<start||stable(s)!==signature)return cancel();
   const result=validate(kind,last,x,person?.key,p,revision);if(!result)return cancel();
   scope=JSON.parse(JSON.stringify(last));page=result.page;pages=result.pages;if(kind==="tariffs")revision=result.revision;
   root.innerHTML=shell(kind==="access"?"Доступы":"Группы тарифов",result.body);return true;
  }catch{if(run===op)return cancel();return false}
 }
 const change=e=>{if(root.contains(e.target)&&e.target.matches("[data-p2-target]"))void load(Number(e.target.value)).then(ok=>{if(ok)root.querySelector?.("[data-p2-target]")?.focus({preventScroll:true})})};
 const click=e=>{const b=e.target.closest?.("[data-p2-page]");if(b&&root.contains(b)&&!b.disabled)void load(0,b.getAttribute("data-p2-page")==="next"?Math.min(page+1,pages):Math.max(1,page-1)).then(ok=>{if(ok)root.querySelector?.("[data-p2-focus]")?.focus({preventScroll:true})})};
 root.addEventListener("change",change);root.addEventListener("click",click);
 return {load,cancel,checkSession:()=>live()||cancel(),destroy(){cancel();root.removeEventListener("change",change);root.removeEventListener("click",click)}};
}
module.exports={mount,validate,scopeOK};
