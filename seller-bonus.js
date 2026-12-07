/* Approved seller-only display. No currency marks or changes to payroll/bonus data. */
(() => {
 'use strict';
 function syncTop(){
  const root=document.querySelector('#bonusc .sellerBonus'),top=document.querySelector('#app .top');
  if(root&&top)root.style.setProperty('--sb-top',Math.ceil(top.getBoundingClientRect().height+5)+'px');
 }
 window.addEventListener('resize',syncTop,{passive:true});
 function render(host,d){
  if(!host||d.role!=='seller')return;
  const prior=host.querySelector('#sb-work')?.dataset||{};
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const b=d.bonus||{}, finite=Number.isFinite, int=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
  const percent=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
  const f=v=>finite(v)?int.format(v):'—';
  const dateFormat=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
  const dates=(Array.isArray(b.days)?b.days:[]).filter(x=>finite(x?.v)).map((x,i)=>{
    const m=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(x.d||''));
    const o=m?new Date(Date.UTC(+m[3],+m[2]-1,+m[1])):null;
    const valid=o&&o.getUTCDate()===+m[1]&&o.getUTCMonth()===+m[2]-1;
    return {n:i+1,v:x.v,short:valid?String(+m[1]):String(x.d||'—'),label:valid?dateFormat.format(o):String(x.d||'—')};
  });
  const rawGroups=(Array.isArray(b.groups)?b.groups:[]).filter(x=>finite(x?.v)&&x.v!==0).map(x=>[x.name,x.v]);
  const model={total:b.total,shifts:b.shifts,avgDaily:b.avgDaily,groupsTotal:finite(b.groupsTotal)?b.groupsTotal:rawGroups.reduce((sum,g)=>sum+g[1],0),groups:rawGroups,days:dates};
  const frame="<section id=\"sb-work\">\n<header class=\"page-head\"><div class=\"eyebrow\">Рабочий стол / Продавец</div><h1>Мой бонус</h1><p>@@MONTH@@</p></header>\n<section class=\"sb-hero card\" id=\"sb-summary\" aria-label=\"Бонус за месяц\">\n<div class=\"hero-total\"><span>Бонус за месяц</span><strong id=\"sb-monthly-total\"></strong></div>\n<dl class=\"hero-side\"><div><dt>Отработано смен</dt><dd id=\"sb-shifts\"></dd></div><div><dt>В среднем за смену</dt><dd id=\"sb-avg\"></dd></div></dl>\n</section>\n<nav class=\"jumps\" aria-label=\"Блоки бонуса\"><a id=\"sb-jump-groups\" href=\"#sb-groups\">По группам</a><a id=\"sb-jump-days\" href=\"#sb-days\">По дням</a></nav>\n<div class=\"decks\">\n<section class=\"card deck\" id=\"sb-groups\" aria-labelledby=\"sb-heading-groups\">\n<header class=\"deck-head\"><div><h2 id=\"sb-heading-groups\" tabindex=\"-1\">Бонус по группам</h2><p class=\"blurb\">Вклад групп товаров в бонус за месяц.</p></div></header>\n<div id=\"sb-group-total\" class=\"group-total\"><span>Итого по группам</span><strong></strong></div>\n<div class=\"categories\" id=\"sb-categories\"></div>\n<details class=\"source\" id=\"sb-groups-source\"><summary>Источник и округление</summary><p>Лист «Доход сотрудника». Суммы групп округляются до целых, поэтому сумма по группам может немного отличаться от общего итога.</p></details>\n</section>\n<section class=\"card deck\" id=\"sb-days\" aria-labelledby=\"sb-heading-days\">\n<header class=\"deck-head\"><div><h2 id=\"sb-heading-days\" tabindex=\"-1\">Бонус по дням</h2><p class=\"blurb\" id=\"sb-day-cue\">Выберите дату, чтобы увидеть сумму.</p></div></header>\n<div class=\"controls\">\n<div class=\"segments\" role=\"group\" aria-label=\"Вид бонуса по дням\"><button id=\"sb-mode-chart\" type=\"button\" aria-pressed=\"true\" data-mode=\"chart\">График</button><button id=\"sb-mode-list\" type=\"button\" aria-pressed=\"false\" data-mode=\"list\">Список</button></div>\n<label class=\"filter\"><input type=\"checkbox\" id=\"sb-nonzero\"> Без нулей</label>\n</div>\n<div id=\"sb-plot\" aria-label=\"График бонуса по дням\" class=\"plot\">\n<div class=\"chart-scroll\" id=\"sb-chart-scroll\" tabindex=\"0\" role=\"region\" aria-label=\"Даты в графике\"><div class=\"chart-body\" id=\"sb-chart-body\"><div class=\"gridline\"></div><div class=\"chart-days\" id=\"sb-chart-days\" role=\"group\" aria-label=\"Выберите день\"></div></div></div>\n<p class=\"chart-legend\"><span aria-hidden=\"true\"></span> Среднее за смену <b id=\"sb-legend-avg\"></b></p>\n</div>\n<div id=\"sb-list\" hidden class=\"list\" tabindex=\"0\" role=\"region\" aria-label=\"Таблица бонусов по датам\">\n<table><caption class=\"sr\">Бонус по датам</caption><thead><tr><th scope=\"col\">Дата</th><th scope=\"col\">Бонус</th></tr></thead><tbody id=\"sb-date-rows\"></tbody></table>\n</div>\n<div class=\"day-detail\" id=\"sb-day-detail\" role=\"status\" aria-atomic=\"true\"></div>\n<p id=\"sb-no-days\" class=\"empty\" hidden>Для выбранного фильтра нет дат.</p>\n<details class=\"source\"><summary>Какие даты показаны</summary><p>Показаны только даты с данными о бонусе. 0 означает нулевую сумму в отчёте, а не обязательно выходной. Фильтр «Без нулей» меняет только этот график и список, не итог месяца или число смен.</p></details>\n</section>\n</div>\n</section>";
  host.innerHTML='<div class="sellerBonus">'+frame.replace('@@MONTH@@',()=>esc(d.month||''))+'</div>';
  syncTop();
  const $=q=>host.querySelector(q), $$=q=>[...host.querySelectorAll(q)];
  const date=n=>dates.find(x=>x.n===n)?.label||'—';
  $('#sb-monthly-total').textContent=f(model.total);
$('#sb-shifts').textContent=f(model.shifts);
$('#sb-avg').textContent=f(model.avgDaily);
$('#sb-group-total strong').textContent=f(model.groupsTotal);
$('#sb-legend-avg').textContent=f(model.avgDaily);
const groups=model.groups.filter(x=>x[1]!==0).slice().sort((a,b)=>b[1]-a[1]);
const maxGroup=Math.max(1,...groups.map(g=>Math.abs(g[1])));
if(groups.length){
  $('#sb-categories').innerHTML=groups.map(([name,v])=>{
    const share=model.groupsTotal?percent.format(v/model.groupsTotal*100)+'%':'—';
    return `<div class="category" data-sign="${v<0?'negative':'positive'}"><div class="group-data"><span class="group-name">${esc(name)}</span><b class="amount">${f(v)}</b><span class="share" aria-label="Доля от итога по группам: ${share}">${share}</span></div><div class="group-bar" aria-hidden="true"><i style="width:${Math.abs(v)/maxGroup*100}%"></i></div></div>`;
  }).join('');
}else{
  $('#sb-group-total').hidden=true;
  $('#sb-groups-source').hidden=true;
  $('#sb-categories').innerHTML='<p class="empty">Разбивка по группам пока недоступна.</p>';
}
const main=$('#sb-work');
let selected=Number(prior.selected)||model.days.at(-1)?.n, mode=prior.mode==='list'?'list':'chart';
$('#sb-nonzero').checked=prior.nonzero==='yes';
const shown=()=>model.days.filter(d=>d.v!=null&&(!$('#sb-nonzero').checked||d.v!==0));
function select(n,focus=false){
  const d=shown().find(x=>x.n===n);
  if(!d)return;
  selected=n;main.dataset.selected=n;
  $$('.chart-day').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.day===n)));
  $('#sb-day-detail').innerHTML=`<span>${esc(date(n))}</span><b>${f(d.v)}</b>`;
  if(focus){
    const b=$('.chart-day[data-day="'+n+'"]');
    if(!b)return;
    b.focus({preventScroll:true});
    const box=$('#sb-chart-scroll'), a=b.getBoundingClientRect(), c=box.getBoundingClientRect();
    if(a.left<c.left)box.scrollLeft-=c.left-a.left+2;
    else if(a.right>c.right)box.scrollLeft+=a.right-c.right+2;
  }
}
function draw(){
 const avgValue=finite(model.avgDaily)?model.avgDaily:0;
 const rows=shown(), max=Math.max(1,avgValue,...rows.map(x=>x.v)), min=Math.min(0,avgValue,...rows.map(x=>x.v)), y=v=>(max-v)/(max-min)*117;
 const area=$('#sb-chart-body');
 area.style.setProperty('--avg-top',y(avgValue)+'px');
 area.style.setProperty('--days',Math.max(1,rows.length));
 area.style.setProperty('--chart-width',Math.max(0,rows.length-9)*34+(rows.length>9?225:0)+'px');
 $('.gridline').hidden=!model.avgDaily;
 $('#sb-day-cue').textContent=mode==='chart'?'Выберите дату, чтобы увидеть сумму.':'Сумма бонуса по каждой дате с данными.';
 $('#sb-plot').hidden=mode!=='chart'||!rows.length;
 $('#sb-list').hidden=mode!=='list'||!rows.length;
 $('#sb-no-days').hidden=!!rows.length;
 $('#sb-day-detail').hidden=true;
 $('#sb-chart-days').innerHTML=rows.map(d=>{
   const top=d.v>0?y(d.v):y(0), h=d.v===0?3:Math.abs(y(0)-y(d.v));
   return `<button class="chart-day" type="button" aria-pressed="false" aria-label="${esc(date(d.n))}: ${f(d.v)}" data-tip="${esc(date(d.n)+'\nБонус: '+f(d.v))}" data-chart-crosshair data-day="${d.n}" data-sign="${d.v<0?'negative':d.v===0?'zero':'positive'}" style="--bar-top:${d.v===0?top-3:top}px;--height:${h}px"><span class="chart-area" aria-hidden="true"><i></i></span><small aria-hidden="true">${esc(d.short)}</small></button>`;
 }).join('');
 $('#sb-date-rows').innerHTML=rows.map(d=>`<tr><th scope="row">${esc(date(d.n))}</th><td>${f(d.v)}</td></tr>`).join('');
 if(rows.length)select(rows.some(d=>d.n===selected)?selected:rows.at(-1).n);
}
$('#sb-chart-days').onclick=e=>{const b=e.target.closest('.chart-day');if(b)select(+b.dataset.day);};
$('#sb-chart-days').onkeydown=e=>{
  const b=e.target.closest('.chart-day');if(!b)return;
  const rows=shown(), pos=rows.findIndex(x=>x.n===+b.dataset.day);
  const target=e.key==='Home'?0:e.key==='End'?rows.length-1:e.key==='ArrowRight'?Math.min(rows.length-1,pos+1):e.key==='ArrowLeft'?Math.max(0,pos-1):-1;
  if(target<0)return;
  e.preventDefault();const choice=$('.chart-day[data-day="'+rows[target].n+'"]');if(choice)choice.focus({preventScroll:false});
};
$$('[data-mode]').forEach(b=>b.onclick=()=>{
  mode=b.dataset.mode;main.dataset.mode=mode;
  $$('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.mode===mode)));
  draw();
});
$('#sb-nonzero').onchange=()=>{main.dataset.nonzero=$('#sb-nonzero').checked?'yes':'no';draw();};
const jumpLinks=$$('.jumps a');
const smallScreen=matchMedia('(max-width:680px)');
main.dataset.mobileView=prior.mobileView==='days'?'days':'groups';main.dataset.mode=mode;main.dataset.nonzero=$('#sb-nonzero').checked?'yes':'no';
function setCurrent(id){
  jumpLinks.forEach(link=>{
    if(link.hash==='#sb-'+id)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
}
jumpLinks.forEach(link=>link.onclick=e=>{
  e.preventDefault();
  const id=link.hash.slice(4), el=host.querySelector(link.hash);
  main.dataset.mobileView=id;setCurrent(id);
  if(smallScreen.matches)scrollTo(0,0);else el.scrollIntoView({block:'start'});
  el.querySelector('h2').focus({preventScroll:true});
});
setCurrent(smallScreen.matches?main.dataset.mobileView:'');
$$('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.mode===mode)));
draw();

 }
 window.ThemeSellerBonus={render};
})();
