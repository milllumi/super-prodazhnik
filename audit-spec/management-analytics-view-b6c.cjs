'use strict';
const combined=require('./management-analytics-combined-b6c.cjs'),adapter=require('./management-analytics-export-b6c.cjs');
// Isolated DOM view: existing card/table/control classes, interactive chart geometry, separate display and export permissions.
function mount(root,d,s,q,section,rights,charts,callbacks){
 const kinds={chart:'График',card:'Карточка',text:'Текст',xlsx:'Excel'},defs=[['daily','Динамика','pace'],['weekly','По неделям','pace'],['risk','Риски','risk'],['staff','Вклад сотрудников','staff'],['staffSalons','Вклад салонов','staff'],['tariffs','Тарифные группы','sim'],['tariffSalons','Тарифы по салонам','sim'],['simKpi','KPI SIM','sim'],['barakat','Баракат','sim']];
 const fail=()=>{root?.replaceChildren?.();return null;};
 try{
 if(!root?.ownerDocument||!rights||Object.getPrototypeOf(rights)!==Object.prototype||Object.keys(rights).length!==4||!Object.keys(kinds).every(k=>Object.prototype.hasOwnProperty.call(rights,k)&&typeof rights[k]==='boolean')||typeof charts?.geometry!=='function'||!callbacks||!['load','section','page','exportAction'].every(k=>typeof callbacks[k]==='function'))return fail();
 const v=combined.compose(d,s,q);if(!v)return fail();const chosen=defs.find(x=>x[0]===section);if(!chosen||v.sections[chosen[2]].state==='denied')return fail();
 const doc=root.ownerDocument,el=(tag,cls='',text)=>{const a=doc.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=String(text);return a;},sv=(tag,attrs)=>{const a=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,val] of Object.entries(attrs))a.setAttribute(k,String(val));return a;};
 const fmt=x=>x===null?'—':typeof x==='number'?String(x):String(x),controls=[];
 let dead=false,busy=false,tablePage=0,exportPage=0,tableCount=0,exportInfo=null,tableBody=null,tableStatus=null,exportStatus=null,tablePrev=null,tableNext=null,exportPrev=null,exportNext=null,chartApply=null,chartPlot=null;
 const page=el('section','stack analytics-audit');page.setAttribute('data-analytics-audit','');page.setAttribute('data-section',section);
 const blocked=()=>dead||busy,button=(parent,label,fn,attr,val,off=()=>false)=>{const b=el('button','',label);b.type='button';if(attr)b.setAttribute(attr,val);b.addEventListener('click',()=>{if(!blocked()&&!off())fn();});parent.append(b);controls.push({b,off});return b;};
 const selector=(parent,label,attr,options,value,fn)=>{const l=el('label','chart-filter',label),a=el('select');a.setAttribute('aria-label',label);a.setAttribute(attr,'');for(const [k,n] of options){const o=el('option','',n);o.value=k;a.append(o);}a.value=value;a.addEventListener('change',()=>{if(!blocked()&&options.some(([k])=>k===a.value))fn(a.value);});l.append(a);parent.append(l);controls.push({b:a,off:()=>false});return a;};
 page.append(el('h2','','Аналитика'),el('p','muted','Аудит данных · наблюдения не являются подтверждённым фактом'));
 const filters=el('div','report-controls analytics-audit-filters');
 selector(filters,'Салон','data-analytics-salon',[['','Все доступные салоны'],...v.filters.map(x=>[x.code,x.name])],q.selection??'',x=>callbacks.load({...q,selection:x||null}));
 if(chosen[2]==='pace'){selector(filters,'Направление','data-analytics-metric',[['turn','Денежные направления'],['phones','Телефоны'],['acc','Аксессуары'],['serv','Услуги'],['sim','SIM'],['ins','Страховки']],q.metric,x=>callbacks.load({...q,metric:x}));}
 if(section==='weekly')selector(filters,'Неделя','data-analytics-week',[['','На дату источника'],...v.sections.pace.data.pace.weeks.map(x=>[String(x.index),x.start+'–'+x.end])],q.week===null?'':String(q.week),x=>callbacks.load({...q,week:x===''?null:Number(x)}));
 if(section==='risk')selector(filters,'Статус','data-analytics-risk',[['all','Все'],['none','Не подтверждено'],['below','Ниже плана'],['ok','Выполнено']],q.riskState,x=>callbacks.load({...q,riskState:x}));
 page.append(filters);const nav=el('div','report-controls analytics-audit-tabs');nav.setAttribute('role','group');nav.setAttribute('aria-label','Разделы аналитики');
 for(const [id,title,group] of defs){if(v.sections[group].state==='denied')continue;const b=button(nav,title,()=>{if(id!==section)callbacks.section(id);},'data-analytics-section',id);b.setAttribute('aria-pressed',String(id===section));}page.append(nav);
 const state=v.sections[chosen[2]],card=el('article','card stack rp-dir analytics-audit-card'),body=el('div','stack analytics-audit-body'),rail=el('div','report-controls export-controls analytics-audit-actions');card.setAttribute('data-analytics-card',section);rail.setAttribute('role','group');rail.setAttribute('aria-label','Действия · '+chosen[1]);body.append(el('h3','',chosen[1]));
 if(!state.data){const msg=el('p','muted','Источник раздела недоступен. Данные не подтверждены.');msg.setAttribute('role','status');body.append(msg);card.append(body,rail);page.append(card);root.replaceChildren(page);}
 else{
 // Display permission comes from compose, not from export rights. Internal model
 // projection is never exposed as an export capability.
 const m=combined.model(d,s,q,section,'text',{chart:false,card:false,text:true,xlsx:false});if(!m)return fail();
 body.append(el('p','muted','Дата источника раздела: '+state.asOf));
 for(const c of m.context.slice(3))body.append(el('p','muted',c));
 if(m.m){
 const g=charts.geometry(m.m);if(!g)return fail();const chart=el('div','chart analytics-audit-chart'),plot=el('div','chart-plot'),svg=sv('svg',{viewBox:'0 0 640 220',preserveAspectRatio:'none','role':'img','aria-label':m.chart.title}),axis=el('div','chart-axis'),detail=el('output','chart-detail');
 for(let i=0;i<5;i++){const y=g.top+(g.bottom-g.top)*i/4;svg.append(sv('line',{x1:g.left,x2:g.right,y1:y,y2:y,class:'chart-grid'}));}
 svg.append(sv('line',{x1:g.left,x2:g.right,y1:g.zero,y2:g.zero,class:'chart-zero'}));
 const highlight=sv('rect',{x:g.left,y:g.top,width:g.step,height:g.bottom-g.top,rx:4,class:'chart-highlight'});svg.append(highlight);
 for(const series of g.series){for(const path of series.paths.filter(x=>x.includes(' C')))svg.append(sv('path',{d:path,class:'chart-line estimate dotted','stroke-dasharray':'3 5'}));for(const point of series.points.filter(Boolean))svg.append(sv('circle',{cx:point.x,cy:point.y,r:3.5,class:'chart-point estimate','data-index':point.index}));}
 const cursor=sv('line',{x1:0,x2:0,y1:g.top,y2:g.bottom,class:'chart-cursor'});svg.append(cursor);plot.append(svg);axis.append(el('span','',m.m.labels[0]),el('span','',m.m.labels.at(-1)));
 let index=m.selected,locked=false;const max=m.m.labels.length-1,clamp=i=>Math.max(0,Math.min(max,i));
 chartApply=(i,l)=>{if(!Number.isSafeInteger(i)||i<0||i>max||typeof l!=='boolean')return false;index=i;locked=l;const x=g.left+g.step*(i+.5);highlight.setAttribute('x',g.left+g.step*i);cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);detail.textContent=m.m.labels[i]+' · '+fmt(m.m.series[0].values[i])+(l?' · День зафиксирован':'');plot.dataset.selected=String(i+1);plot.dataset.locked=String(l);plot.setAttribute('aria-valuenow',String(i+1));plot.setAttribute('aria-valuetext',detail.textContent);return true;};
 chart.append(el('p','muted',m.m.series[0].label+' · '+m.m.unit),plot,axis,detail);
 if(typeof callbacks.select==='function'){
 chartPlot=plot;plot.tabIndex=0;plot.setAttribute('role','slider');plot.setAttribute('aria-label','Выбор дня');plot.setAttribute('aria-valuemin','1');plot.setAttribute('aria-valuemax',String(max+1));svg.setAttribute('aria-hidden','true');
 const choose=(i,l)=>{if(!blocked())callbacks.select(clamp(i),l);},at=e=>{const r=svg.getBoundingClientRect?.();return r&&r.width>0&&Number.isFinite(e.clientX)?clamp(Math.floor(((e.clientX-r.left)*640/r.width-g.left)/g.step)):null;};
 plot.addEventListener('pointermove',e=>{const i=at(e);if(!locked&&e.pointerType!=='touch'&&i!==null&&i!==index)choose(i,false);});plot.addEventListener('pointerleave',()=>{if(!locked)choose(m.m.defaultIndex,false);});plot.addEventListener('click',e=>{const i=at(e);if(i!==null)choose(i,true);});
 plot.addEventListener('keydown',e=>{let i=index,l=locked;if(['ArrowRight','ArrowUp'].includes(e.key))i++;else if(['ArrowLeft','ArrowDown'].includes(e.key))i--;else if(e.key==='Home')i=0;else if(e.key==='End')i=max;else if(e.key==='Enter'||e.key===' ')l=true;else if(e.key==='Escape'){i=m.m.defaultIndex;l=false;}else return;e.preventDefault();choose(i,l);});
 const cn=el('div','report-controls chart-controls');button(cn,'‹ День',()=>choose(index-1,true));button(cn,'День ›',()=>choose(index+1,true));button(cn,'Снять фиксацию',()=>choose(m.m.defaultIndex,false));chart.append(cn);
 }
 chartApply(index,false);if(!g.hasData)chart.append(el('p','muted','Нет наблюдаемых значений'));body.append(chart);
 }
 const scroll=el('div','table analytics-audit-table');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',m.table.title);
 const table=el('table'),thead=el('thead'),tr=el('tr');tableBody=el('tbody');for(const h of m.table.headers){const th=el('th','',h);th.setAttribute('scope','col');tr.append(th);}thead.append(tr);table.append(thead,tableBody);scroll.append(table);body.append(scroll);
 const dataRows=m.table.rows,limit=50;tableCount=Math.max(1,Math.ceil(dataRows.length/limit));tableStatus=el('p','muted');tableStatus.setAttribute('role','status');
 const draw=()=>{const start=tablePage*limit,end=Math.min(start+limit,dataRows.length);tableBody.replaceChildren();for(const r of dataRows.slice(start,end)){const row=el('tr');r.forEach((value,i)=>{const cell=el(i===0?'th':'td',typeof value==='number'?'num':value===null?'muted':'',fmt(value));if(i===0)cell.setAttribute('scope','row');row.append(cell);});tableBody.append(row);}tableStatus.textContent='Строки '+(dataRows.length?start+1:0)+'–'+end+' из '+dataRows.length+' · страница '+(tablePage+1)+' / '+tableCount;};
 const moveTable=delta=>{if(typeof callbacks.checkCurrent==='function'&&callbacks.checkCurrent()!==true)return;const next=tablePage+delta;if(dead||busy||next<0||next>=tableCount)return;tablePage=next;draw();sync();};
 const tableNav=el('div','report-controls analytics-audit-table-pages');tablePrev=button(tableNav,'‹ Строки',()=>moveTable(-1),'data-analytics-table-page','prev',()=>tablePage===0);tableNext=button(tableNav,'Строки ›',()=>moveTable(1),'data-analytics-table-page','next',()=>tablePage>=tableCount-1);body.append(tableStatus,tableNav);draw();
 if(!dataRows.length)body.append(el('p','muted','Нет наблюдений по выбранному фильтру'));
 if(rights.card){exportInfo=adapter.pageInfo(d,s,q,section,rights);if(!exportInfo)return fail();exportStatus=el('p','muted');exportStatus.setAttribute('role','status');const pn=el('div','report-controls analytics-audit-export-pages');exportPrev=button(pn,'‹ Карточка',()=>callbacks.page(exportPage-1),'data-analytics-export-page','prev',()=>exportPage===0);exportNext=button(pn,'Карточка ›',()=>callbacks.page(exportPage+1),'data-analytics-export-page','next',()=>exportPage>=exportInfo.total-1);rail.append(exportStatus,pn);}
 for(const k of Object.keys(kinds))if(rights[k]&&(k!=='chart'||m.chart))button(rail,kinds[k],()=>callbacks.exportAction(k),'data-analytics-export',k);
 card.append(body,rail);page.append(card);root.replaceChildren(page);
 }
 function sync(){for(const {b,off} of controls)b.disabled=busy||off();page.setAttribute('aria-busy',String(busy));if(chartPlot)chartPlot.setAttribute('aria-disabled',String(busy));if(exportStatus)exportStatus.textContent='Карточка '+(exportPage+1)+' из '+exportInfo.total+' · полный Excel и текст не ограничены страницей';}
 function setPage(i){if(blocked()||!exportInfo||!Number.isSafeInteger(i)||i<0||i>=exportInfo.total)return false;exportPage=i;sync();return true;}
 function select(i,l){return !blocked()&&chartPlot!==null&&chartApply?.(i,l)===true;}
 function setBusy(b){if(dead)return;busy=b===true;sync();}
 function destroy(){if(dead)return;dead=true;root.replaceChildren();}
 sync();return Object.freeze({setPage,select,setBusy,destroy});
 }catch(_){return fail();}
}
module.exports={mount};
