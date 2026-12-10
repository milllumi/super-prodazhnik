/* RUT-7b: existing SUPER PROдажник card/field design. No persistent client data. */
(function(root){
'use strict';
let active=null;
const money=v=>Number.isFinite(v)?v.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽':'—';
const pct=v=>Number.isFinite(v)?v.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%':'—';
const coef=v=>Number.isFinite(v)?'×'+v.toLocaleString('ru-RU',{maximumFractionDigits:3}):'—';
const text=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const list=v=>Array.isArray(v)?v:[];
const sources={manual_scenario:'Ручной сценарий',manual:'Ручной ввод',snapshot:'KPI ОСС'};
const empty=(v)=>v===''||v==null?null:Number(v);
const opts=(values,selected)=>values.map(([value,label])=>'<option value="'+text(value)+'"'+(String(value)===String(selected??'')?' selected':'')+'>'+text(label)+'</option>').join('');
const field=(label,key,value,kind='number',options=[])=>'<label class="rut-field"><span>'+text(label)+'</span>'+(kind==='select'?'<select data-rut-field="'+key+'">'+opts(options,value)+'</select>':'<input data-rut-field="'+key+'" type="number" inputmode="decimal" min="0" step="any" value="'+text(value??'')+'" placeholder="Не заполнено">')+'</label>';
function getForm(form,date){
 const values={date,admin:{}};
 form.querySelectorAll('[data-rut-field]').forEach(e=>{
   const k=e.dataset.rutField,v=e.value;
   values[k]=k==='intensiveApplicable'?v===''?null:v==='true':k==='grade'||k==='category'?v||null:empty(v);
 });
 form.querySelectorAll('[data-rut-admin]').forEach(e=>{if(!e.disabled&&e.value!=='')values.admin[e.dataset.rutAdmin]=Number(e.value);});
 return values;
}
function status(s){return s===true?'Подтверждён':s===false?'Не выполнен':'Нет данных';}
function row(label,value,source){return '<div class="rut-line"><div><b>'+text(label)+'</b>'+(source?'<small>'+text(source)+'</small>':'')+'</div><strong class="num">'+text(value)+'</strong></div>';}
function summary(r){
 const complete=r.scenarioComplete===true&&Number.isFinite(r.scenarioTotal);
 return '<section class="card hero rut-hero"><div><div class="eyebrow">Предварительный сценарий · '+text(r.date)+'</div><div class="hero-big num">'+text(complete?money(r.scenarioTotal):'—')+'</div><p class="note-s">'+(complete?'Сценарий, не начисление':'Итог пока не определён — заполните ручные поля и проверьте источники')+'</p></div><div class="rut-coefs">'+row('Чёрный список',Number.isFinite(r.totals?.chs)?coef(r.totals.chs):Number.isFinite(r.blacklist?.low)&&Number.isFinite(r.blacklist?.high)?coef(r.blacklist.low)+' – '+coef(r.blacklist.high):'—')+row('Интенсив',coef(r.totals?.intensive))+row('Бонус после коэффициентов',money(r.totals?.bonusAfterModifiers))+'</div></section><section class="card"><h2>Состав дохода</h2>'+list(r.blocks).map(b=>row(b.label,money(b.amount),sources[b.source]||'')).join('')+'</section>';
}
function breakdown(r){
 return '<section class="card"><h2>Экономический блок</h2>'+list(r.economic?.rows).map(b=>row(b.label,money(b.earned),'Выполнение: '+pct(b.pct)+' · коэффициент: '+coef(b.factor))).join('')+'<p class="note-s">Бюджеты предварительные, до сверки мотивации.</p></section>'+
 '<section class="card"><h2>Операторский блок</h2><p class="note-s">'+(Number.isFinite(r.operator?.unknown)?r.operator.unknown+' KPI без подтверждения':'Нет данных')+'</p>'+list(r.operator?.rows).map(b=>row(b.label,pct(b.pct),b.salon+' · '+status(b.closed))).join('')+'</section>'+
 '<section class="card"><h2>Чёрный список</h2>'+list(r.blacklist?.rows).map(b=>row(b.label,Number.isFinite(b.delta)?(b.delta*100).toLocaleString('ru-RU',{maximumFractionDigits:3})+' п.п.':'—')).join('')+'</section>'+
 '<section class="card"><h2>Что требует проверки</h2>'+(list(r.issues).length?'<ul class="rut-issues">'+list(r.issues).map(i=>'<li>'+text(i)+'</li>').join('')+'</ul>':'<p class="note-s">Сценарий заполнен. Правила начисления ещё не утверждены.</p>')+'</section>';
}
function adminFields(schema,manual,grade){
 return list(schema).map(b=>{
  const training=b.id.startsWith('common:')&&b.id.endsWith(':training');
  return '<label class="rut-field rut-admin-field"'+(training&&grade!=='Ф+'?' hidden':'')+' data-rut-training="'+(training?'1':'0')+'"><span>'+text(b.label)+(b.salon?'<small>'+text(b.salon)+'</small>':'')+'</span><select data-rut-admin="'+text(b.id)+'">'+opts([['','Не заполнено'],...list(b.allowed).map(v=>[v,money(v)])],manual?.[b.id])+'</select></label>';
 }).join('');
}
function formHTML(r,m,schema){
 return '<section class="card"><h2>Ввод данных</h2><p class="note-s">Дата фиксируется сервером. Поля не сохраняются в браузере.</p><div class="rut-fields">'+
 field('Грейд','grade',m.grade,'select',[['','Не выбран'],['3','Грейд 3'],['2','Грейд 2'],['1','Грейд 1'],['Ф','Флагман'],['Ф+','Флагман +']])+
 row('Лимит личных продаж',money(r.base?.cap),r.workedCategory?r.workedCategory.salon+' · '+r.workedCategory.category+' · '+r.workedCategory.hours+' ч по месячной выгрузке':'Категория по часам не определена')+
 field('Отработано часов','hours',m.hours)+field('Норма часов','normHours',m.normHours)+field('Личные продажи, ₽ (общая сумма)','salesGross',m.salesGross)+
 field('Интенсив применяется','intensiveApplicable',m.intensiveApplicable,'select',[['','Не подтверждено'],['true','Да'],['false','Нет']])+field('Результат интенсива, %','intensivePct',m.intensivePct)+
 '</div></section><section class="card"><h2>Административный блок</h2><p class="note-s">Укажите результат по каждому салону. Пустое поле оставляет итог неподтверждённым.</p><div class="rut-admin">'+adminFields(schema,m.admin,m.grade)+'</div></section>';
}
function unmount(){
 const a=active;active=null;
 if(a){a.controller?.abort();a.host.replaceChildren();a.host.hidden=true;}
}
function mount(host,options){
 if(!host||typeof options?.api!=='function'||typeof options?.isLive!=='function')return;
 if(active?.host===host&&active.identity===options.identity&&options.isLive()){host.hidden=false;return;}
 unmount();
 const a={host,identity:options.identity,controller:null,date:null,scope:null,schema:[],manual:{admin:{}},seq:0};active=a;host.hidden=false;
 const live=()=>active===a&&host.isConnected&&options.isLive();
 const wait=()=>options.wait?options.wait('rut-calc','Загружаем расчёт…'):'<p role="status">Загружаем расчёт…</p>';
 function error(message){
  if(!live())return;
  host.innerHTML='<section class="card"><h2>Калькулятор РТТ/УТТ</h2><p role="status">'+text(message)+'</p><button class="chipb" type="button" data-rut-retry>Повторить</button></section>';
  host.querySelector('[data-rut-retry]').onclick=()=>load(true);
 }
 function render(r){
  if(!live())return;
  a.date=r.date;a.scope=r.scope;
  if(Array.isArray(r.adminSchema))a.schema=r.adminSchema;
  if(!a.schema.length)a.schema=list(r.administrative?.rows);
  host.innerHTML='<header class="rut-head"><div><div class="eyebrow">Мотивация · РТТ/УТТ</div><h1>Калькулятор бонуса</h1><p class="note-s">'+text(r.date)+' · '+text(list(r.salons).map(s=>s.name).join(' · '))+'</p></div><div class="rut-actions"><button type="button" class="chipb" data-rut-reload>Обновить</button></div></header><div class="rut-layout"><div class="rut-summary">'+summary(r)+'</div><form class="rut-form">'+formHTML(r,a.manual,a.schema)+'<div class="rut-actions"><button type="submit" class="chipb rut-primary">Рассчитать сценарий</button></div><div role="status" data-rut-status></div></form><div class="rut-breakdown">'+breakdown(r)+'</div></div>';
  const form=host.querySelector('form');
  form.querySelector('[data-rut-field="grade"]').onchange=e=>{
   form.querySelectorAll('[data-rut-training="1"]').forEach(label=>{label.hidden=e.target.value!=='Ф+';const input=label.querySelector('select');input.disabled=label.hidden;if(label.hidden)input.value='';});
  };
  form.querySelector('[data-rut-field="grade"]').dispatchEvent(new Event('change'));
  const intensity=form.querySelector('[data-rut-field="intensiveApplicable"]'),intensityPct=form.querySelector('[data-rut-field="intensivePct"]');intensityPct.max='100';const syncIntensity=()=>{intensityPct.disabled=intensity.value!=='true';if(intensityPct.disabled)intensityPct.value='';};intensity.onchange=syncIntensity;syncIntensity();
  const stale=()=>{host.querySelector('.rut-summary').hidden=true;host.querySelector('.rut-breakdown').hidden=true;host.querySelector('[data-rut-status]').textContent='Параметры изменены. Рассчитайте сценарий заново.';};form.addEventListener('input',stale);form.addEventListener('change',stale);
  host.querySelector('[data-rut-reload]').onclick=()=>{a.manual={admin:{}};load(true);};
  form.onsubmit=e=>{e.preventDefault();a.manual=getForm(form,a.date);load(false);};
 }
 async function load(bootstrap){
  if(!live())return;
  a.controller?.abort();const controller=new AbortController();a.controller=controller;const seq=++a.seq;
  if(bootstrap){a.manual={admin:{}};a.schema=[];a.date=null;a.scope=null;host.innerHTML='<section class="card">'+wait()+'</section>';}
  else{const form=host.querySelector('form');form?.querySelectorAll('input,select,button').forEach(e=>e.disabled=true);host.querySelector('.rut-summary').hidden=true;host.querySelector('.rut-breakdown').hidden=true;const status=host.querySelector('[data-rut-status]');if(status)status.innerHTML=wait();}
  let timedOut=false,timer,abortHandler;
  try{
   const cancelled=new Promise((_,reject)=>{
    abortHandler=()=>reject(new Error('aborted'));
    controller.signal.addEventListener('abort',abortHandler,{once:true});
    timer=setTimeout(()=>{timedOut=true;controller.abort();},60000);
   });
   const r=await Promise.race([cancelled,options.api(bootstrap?{action:'rut_calculator_get'}:{action:'rut_calculator_scenario',scope:a.scope,scenario:a.manual},{signal:controller.signal})]);
   if(!live()||seq!==a.seq)return;
   if(r?.error||r?.valid!==true){error(r?.error==='auth'||r?.error==='forbidden'?'Доступ не подтверждён. Войдите заново.':r?.error==='scope_changed'?'Закрепления изменились. Обновите данные.':r?.error==='feature_disabled'?'Калькулятор пока не включён в этом окружении.':list(r?.issues)[0]||'Данные недоступны. Проверьте источник.');return;}
   if(typeof r.scope!=='string'||(!bootstrap&&(r.date!==a.date||r.scope!==a.scope))){a.manual={admin:{}};error('Дата источника или закрепления изменились. Обновите данные.');return;}
   render(r);
  }catch(e){if(live()&&seq===a.seq&&(timedOut||!controller.signal.aborted))error(timedOut?'Сервер не ответил вовремя. Повторите запрос.':'Не удалось получить расчёт.');}
  finally{clearTimeout(timer);if(abortHandler)controller.signal.removeEventListener('abort',abortHandler);}
 }
 load(true);
}
root.RutCalculator={mount,unmount,money,pct,coef};
})(globalThis);
