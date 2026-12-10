'use strict';
// b5c-b: isolated cards DOM from independently checked, redacted DTO.
// No raw receipts, source transport, role grants or production imports.
const client=require('./management-cards-client-b5c.cjs');
const kinds={chart:'График',card:'Карточка',text:'Текст',xlsx:'Excel'};
const fmt=x=>x===null?'—':Number.isFinite(x)?x.toLocaleString('ru-RU',{maximumFractionDigits:2}):'—';
const origin=r=>r.daySource==='scoped_receipt_days'?'Дни с чеками (резерв)':'Смены по графику до даты источника';
const exactRights=r=>r&&Object.getPrototypeOf(r)===Object.prototype&&Object.keys(r).length===4&&Object.keys(kinds).every(k=>Object.prototype.hasOwnProperty.call(r,k)&&typeof r[k]==='boolean');
function mount(root,d,scope,q,rights,charts,callbacks){
 if(!root?.ownerDocument||!exactRights(rights)||typeof charts?.geometry!=='function'||!callbacks||!['load','select','exportAction'].every(k=>typeof callbacks[k]==='function'))return null;
 const checked=client.read(d,scope,q);if(!checked)return null;
 const doc=root.ownerDocument,el=(tag,cls='',text)=>{const a=doc.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
 const sv=(tag,attrs)=>{const a=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,String(v));return a;};
 let dead=false,busy=false;
 const page=el('section','stack cards-audit');page.setAttribute('data-cards-audit','');page.setAttribute('data-by',q.by);
 const nav=el('div','report-controls cards-audit-filters'),notice=el('p','muted',checked.notice);notice.setAttribute('role','status');
 const button=(parent,label,fn,key,val)=>{const b=el('button','',label);b.type='button';if(key)b.setAttribute(key,val);b.addEventListener('click',()=>{if(!dead&&!busy)fn();});parent.append(b);return b;};
 for(const [by,label,allowed] of [['salons','Салоны',true],['emp','Сотрудники',scope.canStaff]]){
  if(!allowed)continue;
  const b=button(nav,label,()=>{if(by!==q.by)callbacks.load({...q,by});},'data-cards-by',by);b.setAttribute('aria-pressed',String(by===q.by));
 }
 const lab=el('label','chart-filter','Салон'),filter=el('select');filter.setAttribute('aria-label','Салон');filter.setAttribute('data-cards-salon','');
 for(const [value,name] of [[null,'Все доступные салоны'],...checked.filters.map(s=>[s.code,s.name])]){const o=el('option','',name);o.value=value??'';filter.append(o);}filter.value=q.selection??'';
 filter.addEventListener('change',()=>{if(!dead&&!busy)callbacks.load({...q,selection:filter.value||null});});lab.append(filter);nav.append(lab);
 page.append(el('h2','','Карточки'),notice,nav);
 if(q.by==='emp')page.append(el('p','muted cards-shift-notice','Аудиторская сортировка: знаменатель предварительный; действующая формула не изменена.'));
 const grid=el('div','cards-audit-grid'),views=new Map();
 for(const def of checked.cards){
  const v=client.state(checked,scope,q,def.id);if(!v)return null;
  const c=v.card,card=el('article','card stack rp-dir cards-audit-card');card.setAttribute('data-card-id',c.id);
  const body=el('div','cards-audit-body stack'),head=el('div','rp-dh cards-audit-head'),name=el('div',''),tot=el('div','rp-big num',fmt(c.selectedSubtotal));
  name.append(el('div','eyebrow',c.dir),el('h3','',c.title));tot.append(el('small','muted','Наблюдаемый итог'));head.append(name,tot);body.append(head);
  body.append(el('p','muted cards-mechanic',c.mechanic==='quantity'?'Количество товара с учётом знака':'Количество подходящих строк чека'));
  let current=v.selected,locked=false,plot=null,detail=null,dayHead=null,selectedCells=[],cursor=null,highlight=null,g=null;
  const apply=(i,lock)=>{
   if(!v.chart||!Number.isSafeInteger(i)||i<0||i>=v.chart.labels.length||typeof lock!=='boolean')return false;
   current=i;locked=lock;const x=g.left+g.step*(i+.5);
   highlight.setAttribute('x',g.left+g.step*i);cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);
   detail.textContent=v.chart.labels[i]+' · '+fmt(c.daily[i])+(lock?' · День зафиксирован':'');
   dayHead.textContent=v.chart.labels[i];plot.dataset.selected=String(i+1);plot.dataset.locked=String(lock);plot.setAttribute('aria-valuenow',String(i+1));plot.setAttribute('aria-valuetext',detail.textContent);
   selectedCells.forEach((cell,j)=>{cell.textContent=fmt(c.rows[j].values[i]);});return true;
  };
  if(v.chart){
   g=charts.geometry(v.chart);if(!g)return null;
   const chart=el('div','chart cards-audit-chart'),legend=el('p','muted','Наблюдения из чеков (не факт)'),axis=el('div','chart-axis');
   plot=el('div','chart-plot');plot.tabIndex=0;plot.setAttribute('role','slider');plot.setAttribute('aria-label','Выбор дня · '+c.title);plot.setAttribute('aria-valuemin','1');plot.setAttribute('aria-valuemax',String(v.chart.labels.length));
   const svg=sv('svg',{viewBox:'0 0 640 220',preserveAspectRatio:'none','aria-hidden':'true'});
   for(let j=0;j<5;j++){const y=g.top+(g.bottom-g.top)*j/4;svg.append(sv('line',{x1:g.left,x2:g.right,y1:y,y2:y,class:'chart-grid'}));}
   svg.append(sv('line',{x1:g.left,x2:g.right,y1:g.zero,y2:g.zero,class:'chart-zero'}));
   highlight=sv('rect',{x:g.left,y:g.top,width:g.step,height:g.bottom-g.top,rx:4,class:'chart-highlight'});svg.append(highlight);
   for(const s of g.series){for(const path of s.paths.filter(x=>x.includes(' C')))svg.append(sv('path',{d:path,class:'chart-line estimate dotted','stroke-dasharray':'3 5'}));for(const p of s.points.filter(Boolean))svg.append(sv('circle',{cx:p.x,cy:p.y,r:3.5,class:'chart-point estimate','data-index':p.index}));}
   cursor=sv('line',{x1:0,x2:0,y1:g.top,y2:g.bottom,class:'chart-cursor'});svg.append(cursor);plot.append(svg);
   const max=v.chart.labels.length-1,clamp=i=>Math.max(0,Math.min(max,i)),at=e=>{const r=svg.getBoundingClientRect();return Number.isFinite(e.clientX)&&r.width>0?clamp(Math.floor(((e.clientX-r.left)*640/r.width-g.left)/g.step)):null;};
   const choose=(i,lock)=>{if(!dead&&!busy)callbacks.select(c.id,clamp(i),lock);};
   plot.addEventListener('pointermove',e=>{const i=at(e);if(!locked&&e.pointerType!=='touch'&&i!==null&&i!==current)choose(i,false);});
   plot.addEventListener('pointerleave',()=>{if(!locked)choose(max,false);});
   plot.addEventListener('click',e=>{const i=at(e);if(i!==null)choose(i,true);});
   plot.addEventListener('keydown',e=>{let i=current;if(['ArrowRight','ArrowUp'].includes(e.key))i++;else if(['ArrowLeft','ArrowDown'].includes(e.key))i--;else if(e.key==='Home')i=0;else if(e.key==='End')i=max;else if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(i,true);return;}else if(e.key==='Escape'){e.preventDefault();choose(max,false);return;}else return;e.preventDefault();choose(i,locked);});
   axis.append(el('span','',v.chart.labels[0]),el('span','',v.chart.labels.at(-1)));detail=el('output','chart-detail');
   const controls=el('div','report-controls chart-controls');
   button(controls,'‹ День',()=>choose(current-1,true));button(controls,'День ›',()=>choose(current+1,true));button(controls,'Снять фиксацию',()=>choose(max,false));
   chart.append(legend,plot,axis,detail,controls);if(!g.hasData)chart.append(el('p','muted','Нет наблюдаемых значений'));
   body.append(chart,el('p','muted','Покрытие: '+c.knownCells+' из '+c.expectedCells));
  }else body.append(el('p','muted','Не распределено по сотрудникам: '+fmt(c.unattributedSubtotal)));
  const scroll=el('div','table cards-audit-table');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Показатели · '+c.title);
  const table=el('table'),thead=el('thead'),tr=el('tr'),tbody=el('tbody');
  const headers=q.by==='salons'?['Салон','Итог месяца','Выбранный день','Покрытие',...(c.id==='screen'?['Дней без продаж']:[])]:['Сотрудник','Дни (предв.)','Продажи','За смену (предв.)','Источник дней'];
  headers.forEach((h,i)=>{const th=el('th','',h);th.setAttribute('scope','col');if(q.by==='salons'&&i===2)dayHead=th;tr.append(th);});thead.append(tr);
  for(const r of c.rows){
   const row=el('tr'),th=el('th','',q.by==='salons'?r.shop.name:r.employee.name);th.setAttribute('scope','row');row.append(th);
   if(q.by==='salons'){
    row.append(el('td','num',fmt(r.observedSubtotal)));const selected=el('td','num',fmt(r.selectedValue));selectedCells.push(selected);row.append(selected,el('td','num',r.knownDays+' / '+r.expectedDays));if(c.id==='screen')row.append(el('td','muted','Не подтверждено'));
   }else{
    row.append(el('td','num',fmt(r.days)),el('td','num',fmt(r.observedSubtotal)),el('td','num',fmt(r.perShift)),el('td','muted',origin(r)+' · чеки '+r.receiptDays+' / график '+fmt(r.scheduleShifts)));
   }
   tbody.append(row);
  }
  table.append(thead,tbody);scroll.append(table);body.append(scroll);
  if(!c.rows.length)body.append(el('p','muted','Нет наблюдений по сотрудникам'));
  const rail=el('div','report-controls export-controls cards-audit-actions');rail.setAttribute('role','group');rail.setAttribute('aria-label','Действия · '+c.title);
  for(const k of Object.keys(kinds))if(rights[k]&&(k!=='chart'||v.chart))button(rail,kinds[k],()=>callbacks.exportAction(c.id,k,current),'data-cards-export',k);
  card.append(body,rail);grid.append(card);
  if(v.chart&&!apply(current,false))return null;
  views.set(c.id,{apply,plot});
 }
 page.append(grid);root.replaceChildren(page);
 function select(id,i,lock){return !dead&&!busy&&views.get(id)?.apply(i,lock)===true;}
 function setBusy(b){busy=!!b;page.setAttribute('aria-busy',String(busy));for(const e of page.querySelectorAll('button,select'))e.disabled=busy;for(const x of views.values())if(x.plot)x.plot.setAttribute('aria-disabled',String(busy));}
 function destroy(){if(dead)return;dead=true;root.replaceChildren();}
 return Object.freeze({select,setBusy,destroy});
}
module.exports={mount};
