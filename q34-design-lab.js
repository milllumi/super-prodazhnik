/* Isolated visual prototypes. No API, authentication, storage, network or real data. */
(function(){'use strict';
const $=s=>document.querySelector(s),el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n};
const root=$('#design-content'),nav=$('#design-nav'),themes=$('#preset'),scheme=$('#scheme');
const sections=[
 ['results','Месяц','Отчёты'],['days','По дням','Отчёты'],['cards','Карточки','Отчёты'],['analytics','Аналитика','Отчёты'],['recon','Сопоставления','Отчёты'],['receiptquality','Журнал расхождений','Отчёты'],['tmbonus','Бонус ТМ','Отчёты'],['pivot','Сводная таблица','Отчёты'],['auth','Входы','Управление'],['access','Доступы','Управление'],['links','Ссылки','Управление'],['tariffs','Группы тарифов','Управление']
];
const samples=['Демо салон 1','Демо салон 2','Демо салон 3'],directions=['Телефоны','Аксессуары','Услуги','Страховки','SIM'],money=n=>n.toLocaleString('ru-RU')+' ₽';
let active='results',scope='all',search='',metric='Телефоны';
const btn=(label,fn)=>{const n=el('button','',label);n.type='button';if(fn)n.addEventListener('click',fn);else n.disabled=true;return n};
const card=title=>{const n=el('section','card stack design-section');if(title)n.append(el('h2','',title));return n};
const select=(label,options,value,fn)=>{const l=el('label','',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o)}s.value=value;s.addEventListener('change',()=>fn(s.value));l.append(s);return l};
function listRows(){return samples.map((name,i)=>({name,i})).filter(x=>scope==='all'||String(x.i)===scope)}
function stats(items){const grid=el('div','metrics');for(const [label,value,detail] of items){const m=el('div','metric design-kpi');m.append(el('span','design-caption',label),el('strong','num',value));if(detail)m.append(el('span','design-caption',detail));grid.append(m)}return grid}
function progress(value){const wrap=el('div','design-progress'),p=el('progress');p.max=100;p.value=Math.max(0,Math.min(100,value));p.setAttribute('aria-label','Демо выполнение '+value+'%');wrap.append(p);return wrap}
function chart(values,target=70){const wrap=el('div','design-chart stack'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 360 175');svg.setAttribute('role','img');svg.setAttribute('aria-label','Демонстрационная диаграмма: '+values.join(', '));const shape=(tag,a,txt)=>{const e=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(a))e.setAttribute(k,v);if(txt)e.textContent=txt;svg.append(e)};for(const y of [20,60,100,140])shape('line',{x1:8,x2:352,y1:y,y2:y,class:'axis'});shape('path',{d:'M8 '+(140-target*1.15)+' H352',class:'target'});values.forEach((v,i)=>{const x=15+i*340/values.length,w=Math.min(32,300/values.length),y=140-v*1.15;shape('rect',{x,y,width:w,height:v*1.15,rx:4,class:'actual'});shape('text',{x:x+w/2,y:156,'text-anchor':'middle'},String(i+1).padStart(2,'0'))});wrap.append(svg,el('p','design-caption','Столбцы — пример факта, пунктир — пример плана.'));return wrap}
function table(headers,rows,numeric=[],total=false){const w=el('div','table design-table');w.tabIndex=0;w.setAttribute('role','region');w.setAttribute('aria-label','Таблица примера');const t=el('table'),thead=el('thead'),tr=el('tr');headers.forEach((h,i)=>{const th=el('th','',h);th.scope='col';if(numeric.includes(i))th.dataset.number='';tr.append(th)});thead.append(tr);t.append(thead);const body=el('tbody');rows.forEach((row,j)=>{const tr=el('tr',total&&j===rows.length-1?'row-total':'');row.forEach((v,i)=>{const td=el('td','',v);if(numeric.includes(i))td.dataset.number='';tr.append(td)});body.append(tr)});t.append(body);w.append(t);return w}
function actions(labels=['Карточка','Текст','Excel']){const a=el('div','design-actions');labels.forEach(x=>a.append(btn(x)));return a}
function entries(rows){const list=el('div','design-list');for(const [name,detail,value,pct] of rows){const n=el('div','design-item'),info=el('div','stack');info.append(el('strong','',name),el('span','muted',detail));n.append(info,el('span',typeof pct==='number'?'num':'design-tag',value));if(typeof pct==='number')n.append(progress(pct));list.append(n)}return list}
function filteredRows(rows){const q=search.trim().toLocaleLowerCase('ru');return rows.filter(r=>!q||r.join(' ').toLocaleLowerCase('ru').includes(q))}
function systemTable(headers,rows){const c=card('Реестр · демонстрационный'),l=el('label','stack','Поиск по примеру'),s=el('input','design-search');s.type='search';s.setAttribute('aria-label','Поиск по примеру');s.value=search;const host=el('div','design-registry');function update(){const r=filteredRows(rows);host.replaceChildren(r.length?table(headers,r):el('p','design-empty','Нет совпадений в примере.'))}s.addEventListener('input',()=>{search=s.value;update()});l.append(s);c.append(l,host);update();return c}
function render(){
 const title=sections.find(x=>x[0]===active)[1],head=el('section','design-intro');
 head.append(el('h1','',title),el('p','design-note','Макет · синтетические данные. Выгрузка и запись отключены.'));
 root.replaceChildren(head);
 for(const b of nav.querySelectorAll('button[data-page]')){if(b.dataset.page===active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
 if(['results','days','cards','analytics','recon','receiptquality','tmbonus','pivot'].includes(active)){
  const f=el('section','card design-filter');f.append(select('Салон',[['all','Все салоны'],...samples.map((v,i)=>[String(i),v])],scope,v=>{scope=v;render()}));
  if(['results','days','cards','analytics','pivot'].includes(active)){f.classList.add('filter-dual');f.append(select('Направление',directions.map(x=>[x,x]),metric,v=>{metric=v;render()}));}
  f.append(btn('Сбросить фильтры',()=>{scope='all';metric='Телефоны';render()}));root.append(f)
 }
 const rows=listRows(),grid=el('div','design-grid'),val=i=>[86,72,95][i],shift=directions.indexOf(metric)*3;
 if(active==='results'){
  const c=card('План и факт за месяц · '+metric),plan=rows.length*100000,fact=rows.reduce((s,r)=>s+(val(r.i)-shift)*1000,0);
  c.append(stats([['План',money(plan),'Демо месяц'],['Факт',money(fact),'10 декабря'],['Выполнение',Math.round(fact/plan*100)+'%','Пример']]),chart([34,52,48,63,76,71,82,85]),table(['Салон','План','Факт','%'],rows.map(r=>[r.name,money(100000),money((val(r.i)-shift)*1000),(val(r.i)-shift)+'%']),[1,2,3]),actions(['График','Карточка','Текст','Excel']));root.append(c)
 }else if(active==='days'){
  const c=card('Динамика по дням · '+metric);c.append(chart([36+shift,51,43,59,68,72,64,83,78,85]),table(['Дата',...rows.map(r=>r.name),'Итого'],Array.from({length:10},(_,i)=>{const vs=rows.map(r=>(r.i+1)*1000+i*300+shift*10);return [String(i+1).padStart(2,'0')+'.12',...vs.map(money),money(vs.reduce((a,b)=>a+b,0))]}),Array.from({length:rows.length+1},(_,i)=>i+1)),actions(['График','Карточка','Текст','Excel']));root.append(c)
 }else if(active==='cards'){
  for(const r of rows.slice().sort((a,b)=>val(b.i)-val(a.i))){const c=card(r.name);c.append(stats([[metric,money((val(r.i)-shift)*1000),'План '+money(100000)]]),progress(val(r.i)-shift),chart([35,45,43,59,val(r.i)-shift]),actions());grid.append(c)}root.append(grid)
 }else if(active==='analytics'){
  const c=card('Прогноз и риски · '+metric);c.append(stats([['Прогноз','92%','Сценарий'],['Риск','2 точки','Пример'],['Темп','+4 п.п.','Пример']]),chart([44,52,62,57,74,78,85,91]),entries(rows.map(r=>[r.name,'Выполнение · '+metric,(val(r.i)-shift)+'%',val(r.i)-shift])),actions(['График','Карточка','Текст','Excel']));const staff=card('Вклад сотрудников');staff.append(entries([['Демо сотрудник 1','Продажи','42%',42],['Демо сотрудник 2','Продажи','33%',33],['Демо сотрудник 3','Продажи','25%',25]]),actions());root.append(c,staff)
 }else if(active==='recon'){
  for(const [name,values] of [['1С и отчёт',[56,65,58,72]],['План и регистрация',[43,51,69,74]]]){const c=card(name);c.append(chart(values),actions(['График','Карточка','Текст','Excel']));grid.append(c)}const c=card('Сопоставление салонов');c.append(table(['Салон','1С','Отчёт','Разница'],rows.map(r=>[r.name,money(50000),money(49000-r.i*200),money(1000+r.i*200)]),[1,2,3]),actions());root.append(grid,c)
 }else if(active==='receiptquality'){
  const c=card('Контроль качества чеков');c.append(stats([['На разбор','3','Пример'],['Проверено','12','Пример'],['Расхождения','2','Пример']]),table(['Чек','Салон','Причина','Статус'],rows.map(r=>['ДЕМО-'+(r.i+1),r.name,['Не знал про акцию','Забыл про акцию','Клиент отказался'][r.i],r.i===1?'Проверено':'На разбор'])),actions(['Карточка','Текст','Excel','Решение']));root.append(c)
 }else if(active==='tmbonus'){
  const c=card('Показатели бонуса ТМ');c.append(stats([['ВМР','2 из 3','Порог ≥80%'],['Операторские','1 из 3','Прогноз ≥100%'],['Начисление','—','Нет подтверждённых данных']]),table(['Салон','ВМР','Прогноз оператора'],rows.map(r=>[r.name,[82,74,91][r.i]+'%',[102,89,95][r.i]+'%']),[1,2]),actions());root.append(c)
 }else if(active==='pivot'){
  const c=card('Сводная таблица · '+metric);const values=rows.map(r=>[r.name,String(70+r.i*4),String(60+r.i*3),r.i===1?'Нет данных':'0']);c.append(table(['Салон','План','Факт','Коррекция'],values,[1,2,3]),el('p','design-caption','Ноль и отсутствие данных отображаются по-разному.'),actions());root.append(c)
 }else if(active==='auth'){
  const c=systemTable(['Сотрудник','Роль','Время','Статус'],[['Демо сотрудник 1','СП','10.12 · 09:12','Успешно'],['Демо сотрудник 2','ПТТ','10.12 · 10:34','Демо отказ'],['Демо сотрудник 3','РТТ','10.12 · 11:15','Успешно']]);c.append(el('p','design-caption','Данные сеансов и персональные идентификаторы не показываются.'));root.append(c)
 }else if(active==='access'){
  const c=systemTable(['Получатель','Раздел','Срок','Статус'],[['Демо СП','Свой салон','До 12.12','Пример активного'],['Демо ПТТ','Рейтинг','До 11.12','Пример отозванного']]);c.append(actions(['Выдать доступ','Отозвать']));root.append(c)
 }else if(active==='links'){
  const c=card('Реестр источников');c.append(entries([['DATA','Продажи и показатели','Не подключён'],['SYSTEM','Системные данные','Не подключён'],['BONUS','Мотивация','Не подключён'],['KPI ОСС','Показатели операторов','Не подключён']]),actions(['Проверить','Изменить источник']));root.append(c)
 }else if(active==='tariffs'){
  const c=systemTable(['Группа','Бренд','Версия','Статус'],[['Демо группа 1','Т2','12.2026','Пример'],['Демо группа 2','МТС','12.2026','Пример'],['Демо группа 3','МФ','12.2026','Пример'],['Демо группа 4','БЛН','12.2026','Пример']]);c.append(actions(['Добавить','Изменить']));root.append(c)
 }
}
let group='';for(const [id,title,g] of sections){if(g!==group){nav.append(el('p','group design-nav-group',g));group=g}const b=btn(title,()=>{active=id;scope='all';search='';metric='Телефоны';render();window.scrollTo(0,0)});b.dataset.page=id;nav.append(b)}
themes.addEventListener('change',()=>{document.documentElement.dataset.pre=themes.value});scheme.addEventListener('click',()=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';scheme.textContent=dark?'Светлая':'Тёмная'});render();
})();