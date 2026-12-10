'use strict';
// v59h2b4c-b: isolated DOM renderer. Existing chart geometry and theme classes.
// The view receives only a checked projection; callbacks do not grant rights.
const metrics={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки'},kinds={chart:'График',card:'Карточка',text:'Текст',xlsx:'Excel'};
const fmt=(x,u='')=>x===null?'—':Number.isFinite(x)?x.toLocaleString('ru-RU',{maximumFractionDigits:2})+(u?' '+u:''):'—';
function mount(root,v,rights,charts,callbacks){
 if(!root?.ownerDocument||!v||!rights||!charts||typeof charts.geometry!=='function'||!callbacks||!['load','interact','exportAction'].every(k=>typeof callbacks[k]==='function'))return null;
 const g=charts.geometry(v.chart);if(!g||v.points.length!==31)return null;
 const doc=root.ownerDocument,el=(tag,cls='',text)=>{const a=doc.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
 const sv=(tag,attrs)=>{const a=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,x] of Object.entries(attrs))a.setAttribute(k,String(x));return a;};
 let dead=false,busy=false,current=v.interaction,point=v.selectedPoint;
 const card=el('section','card stack');card.setAttribute('data-trend-audit','');
 const title=el('h2','','По дням'),notice=el('p','muted',v.notice);notice.setAttribute('role','status');
 const filters=el('div','report-controls trend-filters'),query={selection:v.selection,metric:v.metric,mode:v.mode};
 function filter(name,key,items,value){
  const label=el('label','chart-filter',name),s=el('select');s.setAttribute('aria-label',name);
  for(const [x,t] of items){const o=el('option','',t);o.value=x??'';s.append(o);}s.value=value??'';
  s.addEventListener('change',()=>{if(dead||busy)return;callbacks.load({...query,[key]:key==='selection'?(s.value||null):s.value});});
  label.append(s);filters.append(label);
 }
 filter('Салон','selection',v.filters.map(x=>[x.code,x.label]),v.selection);
 filter('Направление','metric',Object.entries(metrics),v.metric);
 filter('Режим','mode',[['daily','За день'],['cumulative','Накопление']],v.mode);
 const wrapper=el('section','chart stack'),heading=el('h3','','График · '+v.chart.subject),legend=el('div','chart-legend');
 for(const s of v.chart.series){const label=el('span','chart-key');label.append(el('span','chart-swatch '+s.id),el('span','',s.label));legend.append(label);}
 const plot=el('div','chart-plot'),svg=sv('svg',{viewBox:'0 0 640 220',preserveAspectRatio:'none','aria-hidden':'true'});
 plot.tabIndex=0;plot.setAttribute('role','slider');plot.setAttribute('aria-label','Выбор дня графика');plot.setAttribute('aria-valuemin','1');plot.setAttribute('aria-valuemax','31');
 for(let i=0;i<5;i++){const y=g.top+(g.bottom-g.top)*i/4;svg.append(sv('line',{x1:g.left,x2:g.right,y1:y,y2:y,class:'chart-grid'}));}
 svg.append(sv('line',{x1:g.left,x2:g.right,y1:g.zero,y2:g.zero,class:'chart-zero'}));
 const highlight=sv('rect',{x:g.left,y:g.top,width:g.step,height:g.bottom-g.top,rx:4,class:'chart-highlight'});svg.append(highlight);
 for(const s of g.series){
  for(const r of s.rects){if(r.height===0)svg.append(sv('line',{x1:r.x,x2:r.x+r.width,y1:g.zero,y2:g.zero,class:'chart-mark '+s.id,'data-index':r.index}));else svg.append(sv('rect',{x:r.x,y:r.y,width:r.width,height:r.height,rx:Math.min(4,r.height/2),class:'chart-bar '+s.id,'data-index':r.index}));}
  if(s.style!=='bar')for(const path of s.paths.filter(p=>p.includes(' C')))svg.append(sv('path',{d:path,class:'chart-line '+s.id}));
  if(s.style!=='bar')for(const q of s.points.filter(Boolean))svg.append(sv('circle',{cx:q.x,cy:q.y,r:3.5,class:'chart-point '+s.id,'data-index':q.index}));
 }
 const cursor=sv('line',{x1:0,x2:0,y1:g.top,y2:g.bottom,class:'chart-cursor'});svg.append(cursor);plot.append(svg);
 const axis=el('div','chart-axis');axis.append(el('span','',v.chart.labels[0]),el('span','',v.chart.labels.at(-1)));
 const detail=el('output','chart-detail'),coverage=el('p','muted trend-coverage'),summary=el('p','muted chart-endpoint'),controls=el('div','report-controls chart-controls');
 const act=e=>{if(!dead&&!busy)callbacks.interact(e);};
 const clamp=i=>Math.max(0,Math.min(30,i));
 const at=e=>{const r=svg.getBoundingClientRect();return Number.isFinite(e.clientX)&&r.width>0?clamp(Math.floor(((e.clientX-r.left)*640/r.width-g.left)/g.step)):null;};
 plot.addEventListener('pointermove',e=>{const i=at(e);if(!current.locked&&e.pointerType!=='touch'&&i!==null&&i!==current.index)act({type:'hover',index:i});});
 plot.addEventListener('pointerleave',()=>act({type:'leave'}));
 plot.addEventListener('click',e=>{const i=at(e);if(i!==null)act({type:'lock',index:i});});
 plot.addEventListener('keydown',e=>{let i=current.index;if(['ArrowRight','ArrowUp'].includes(e.key))i++;else if(['ArrowLeft','ArrowDown'].includes(e.key))i--;else if(e.key==='Home')i=0;else if(e.key==='End')i=30;else if(e.key==='Enter'||e.key===' '){e.preventDefault();act({type:'lock',index:i});return;}else if(e.key==='Escape'){e.preventDefault();act({type:'unlock'});return;}else return;e.preventDefault();act({type:'keyboard',index:clamp(i)});});
 function button(parent,label,fn,key){const b=el('button','',label);b.type='button';if(key)b.setAttribute('data-trend-export',key);b.addEventListener('click',()=>{if(!dead&&!busy)fn();});parent.append(b);}
 button(controls,'Предыдущий день',()=>act({type:'lock',index:clamp(current.index-1)}));
 button(controls,'Следующий день',()=>act({type:'lock',index:clamp(current.index+1)}));
 button(controls,'Снять фиксацию',()=>act({type:'unlock'}));
 const valueText=i=>v.chart.series.map(s=>s.label+': '+fmt(s.values[i],v.unit)).join(' · ');
 summary.textContent='На дату источника '+v.asOf+': '+valueText(v.chart.defaultIndex)+(v.chart.series.some(s=>s.id==='plan')?' · Ориентир на конец месяца: '+fmt(v.chart.series.find(s=>s.id==='plan').values[30],v.unit):'');
 wrapper.append(heading,legend,plot,axis,detail,coverage,summary,controls,el('p','muted chart-hint','Курсор или стрелки — выбор даты. Нажатие — фиксация. Escape — снять фиксацию.'));
 if(v.chart.series.at(-1).values.every(x=>x===null))wrapper.append(el('p','muted','Нет наблюдаемых значений для графика.'));
 const scroll=el('div','table');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Данные по дням');
 const table=el('table'),thead=el('thead'),head=el('tr'),tbody=el('tbody'),rows=[];
 const plan=v.planReferenceAllowed===true;
 for(const h of ['Дата','Наблюдения','Накоплено','Покрытие дня','Покрытие накопления',...(plan?['Ориентир']:[]),'Статус']){const th=el('th','',h);th.setAttribute('scope','col');head.append(th);}
 thead.append(head);
 for(const p of v.points){const tr=el('tr'),th=el('th','',p.date);th.setAttribute('scope','row');tr.append(th);
  for(const x of [fmt(p.observedDaily,v.unit),fmt(p.observedCumulative,v.unit),p.historical?p.known+' / '+p.expected:'—',p.historical?p.cumulativeKnown+' / '+p.cumulativeExpected:'—',...(plan?[fmt(p.calendarTarget,v.unit)]:[])])tr.append(el('td','num',x));
  tr.append(el('td','muted',!p.historical?'Будущая дата':p.known===0?'Нет наблюдений за день':p.unknown?'Неполные наблюдения':'Наблюдения · факт не подтверждён'));
  tbody.append(tr);rows.push(tr);
 }
 table.append(thead,tbody);scroll.append(table);
 const rail=el('div','report-controls export-controls');rail.setAttribute('role','group');rail.setAttribute('aria-label','Действия с отчётом');
 for(const k of Object.keys(kinds))if(rights[k]===true)button(rail,kinds[k],()=>callbacks.exportAction(k),k);
 card.append(title,notice,filters,wrapper,scroll,rail);root.replaceChildren(card);
 function select(i,p){
  if(dead||!i||!Number.isSafeInteger(i.index)||i.index<0||i.index>30||typeof i.locked!=='boolean'||p.date!==v.points[i.index].date)return false;
  current={...i};point=p;const x=g.left+g.step*(i.index+.5);
  highlight.setAttribute('x',String(g.left+g.step*i.index));cursor.setAttribute('x1',String(x));cursor.setAttribute('x2',String(x));
  detail.textContent=p.date+' · '+valueText(i.index)+(i.locked?' · День зафиксирован':'');
  coverage.textContent=p.historical?'Наблюдений: '+p.known+' из '+p.expected+' · накоплено '+p.cumulativeKnown+' из '+p.cumulativeExpected:'Будущая дата · наблюдений нет';
  plot.dataset.selected=String(i.index+1);plot.dataset.locked=String(i.locked);plot.setAttribute('aria-valuenow',String(i.index+1));plot.setAttribute('aria-valuetext',detail.textContent);
  for(let j=0;j<rows.length;j++)rows[j].setAttribute('aria-selected',String(j===i.index));
  return true;
 }
 function setBusy(b){busy=!!b;card.setAttribute('aria-busy',String(busy));plot.setAttribute('aria-disabled',String(busy));for(const e of card.querySelectorAll('button,select'))e.disabled=busy;}
 function destroy(){if(dead)return;dead=true;root.replaceChildren();}
 if(!select(current,point)){destroy();return null;}
 return Object.freeze({select,setBusy,destroy});
}
module.exports={mount};
