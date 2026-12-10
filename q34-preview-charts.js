/* v59g3a: shared chart projection and renderer, no calculation or network. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.Q34PreviewCharts=factory();})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const finite=Number.isFinite,keys=['phones','acc','serv','sim','ins'],cell=v=>finite(v)?v:null;
 const units={rub:'₽',count:'шт.',percent:'%'};
 const series=(id,label,style,values)=>({id,label,style,values});
 const month=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p)?new Date(Date.UTC(+p.slice(0,4),+p.slice(5),0)).getUTCDate():0;
 function daily(d,code,k){
  if(!d||!keys.includes(k)||!['dayres','dayplan'].includes(d.section)||!Array.isArray(d.shops)||!month(d.period)||!Number.isInteger(d.day)||d.day<1||d.day>month(d.period))return null;
  const shop=d.shops.find(s=>s.code===code);if(!shop)return null;
  const v=shop.directions[k],plan=d.section==='dayplan',n=plan?month(d.period):d.day;
  const labels=Array.from({length:n},(_,i)=>String(i+1).padStart(2,'0')+'.'+d.period.slice(5));
  const values=Array.from({length:n},(_,i)=>plan?v?.[i]:v?.actual?.[i]);
  const ss=plan?[series('plan','План','line',values.map(x=>x?.verified===true?cell(x.value):null)),series('estimate','Оценка','dashed',values.map(x=>x?.verified===false?cell(x.estimate):null))]:[series('fact','Факт','bar',values.map(cell))];
  return {labels,series:ss,unit:k==='sim'?'шт.':'₽',defaultIndex:d.day-1,asOf:d.asOf,kind:plan?'plan':'fact',subject:shop.name};
 }
 function kpi(d,code,k){
  if(!d||!Array.isArray(d.shops))return null;
  const shop=d.shops.find(s=>s.code===code),v=shop?.metrics?.[k];
  if(!v||!Object.prototype.hasOwnProperty.call(units,v.unit))return null;
  return {labels:[shop.name],series:[series('plan','План','bar',[cell(v.plan)]),series('fact','Факт','bar',[cell(v.fact)])],unit:units[v.unit],defaultIndex:0,asOf:d.asOf,kind:'comparison',subject:shop.name};
 }
 // Smooth monotone segment: control points are inside each adjacent pair's rectangle.
 // Never bridge a missing point or interpolate an observation for a date without data.
 function geometry(m){
  if(!m||!Array.isArray(m.labels)||m.labels.length<1||m.labels.length>31||!Array.isArray(m.series)||!m.series.length||m.series.some(s=>!Array.isArray(s.values)||s.values.length!==m.labels.length||s.values.some(v=>v!==null&&!finite(v))))return null;
  const left=20,right=620,top=16,bottom=204,n=m.labels.length,step=(right-left)/n,x=i=>left+step*(i+.5);
  const known=m.series.flatMap(s=>s.values.filter(finite)),scale=known.reduce((a,v)=>Math.max(a,Math.abs(v)),1),lo=Math.min(0,...known.map(v=>v/scale)),hi=Math.max(0,...known.map(v=>v/scale));
  const min=lo===hi?0:lo,max=lo===hi?1:hi,y=v=>bottom-(v/scale-min)/(max-min)*(bottom-top),zero=y(0);
  const bars=m.series.filter(s=>s.style==='bar'),barW=Math.min(100,step*.68/Math.max(1,bars.length));
  const result=m.series.map(s=>{
   const points=s.values.map((v,i)=>v===null?null:{x:x(i),y:y(v),index:i,value:v});
   const paths=[];let p=null,path='';
   for(const q of points){if(!q){if(path)paths.push(path);path='';p=null;continue;}if(!p)path='M'+q.x+' '+q.y;else{const mid=(p.x+q.x)/2;path+=' C'+mid+' '+p.y+' '+mid+' '+q.y+' '+q.x+' '+q.y;}p=q;}
   if(path)paths.push(path);
   const j=bars.indexOf(s),rects=j<0?[]:points.filter(Boolean).map(q=>({index:q.index,x:q.x+(j-(bars.length-1)/2)*barW-barW/2,y:Math.min(q.y,zero),width:barW*.9,height:Math.abs(q.y-zero),value:q.value}));
   return {id:s.id,style:s.style,points,paths,rects};
  });
  return {left,right,top,bottom,step,zero,hasData:known.length>0,series:result};
 }
 const fmt=(v,u)=>v===null?'Нет данных':v.toLocaleString('ru-RU',{maximumFractionDigits:2})+(u?' '+u:'');
 function mount(host,m,onDay=()=>{}){
  const g=geometry(m);if(!g)return false;
  const doc=host.ownerDocument,el=(tag,cls,text)=>{const a=doc.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
  const svgEl=(tag,attrs={})=>{const a=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,String(v));return a;};
  const wrapper=el('section','chart stack'),heading=el('h3','','График · '+m.subject),legend=el('div','chart-legend');
  for(const s of m.series){const label=el('span','chart-key');label.append(el('span','chart-swatch '+s.id),el('span','',s.label));legend.append(label);}
  const plot=el('div','chart-plot'),svg=svgEl('svg',{viewBox:'0 0 640 220',preserveAspectRatio:'none','aria-hidden':'true'});
  for(let i=0;i<5;i++){const y=g.top+(g.bottom-g.top)*i/4;svg.append(svgEl('line',{x1:g.left,x2:g.right,y1:y,y2:y,class:'chart-grid'}));}
  svg.append(svgEl('line',{x1:g.left,x2:g.right,y1:g.zero,y2:g.zero,class:'chart-zero'}));
  const highlight=svgEl('rect',{x:g.left,y:g.top,width:g.step,height:g.bottom-g.top,rx:4,class:'chart-highlight'});svg.append(highlight);
  for(const s of g.series){
   for(const r of s.rects){if(r.height===0)svg.append(svgEl('line',{x1:r.x,x2:r.x+r.width,y1:g.zero,y2:g.zero,class:'chart-mark '+s.id,'data-index':r.index}));else svg.append(svgEl('rect',{x:r.x,y:r.y,width:r.width,height:r.height,rx:Math.min(4,r.height/2),class:'chart-bar '+s.id,'data-index':r.index}));}
   // Dotted fact trend uses the same observed points, not another calculation.
   if(s.style!=='bar'||m.kind==='fact')for(const path of s.paths.filter(p=>p.includes(' C')))svg.append(svgEl('path',{d:path,class:'chart-line '+s.id+(s.style==='dashed'||m.kind==='fact'?' dotted':'')}));
   if(s.style!=='bar'||m.kind==='fact')for(const q of s.points.filter(Boolean))svg.append(svgEl('circle',{cx:q.x,cy:q.y,r:3.5,class:'chart-point '+s.id,'data-index':q.index}));
  }
  const cursor=svgEl('line',{x1:0,x2:0,y1:g.top,y2:g.bottom,class:'chart-cursor'});svg.append(cursor);plot.append(svg);
  const axis=el('div','chart-axis'),summary=el('p','muted chart-endpoint'),detail=el('output','chart-detail'),hint=el('p','muted chart-hint');
  const interactive=m.labels.length>1;
  if(interactive){axis.append(el('span','',m.labels[0]),el('span','',m.labels.at(-1)));plot.tabIndex=0;plot.setAttribute('role','slider');plot.setAttribute('aria-label','Выбор дня графика');plot.setAttribute('aria-valuemin','1');plot.setAttribute('aria-valuemax',String(m.labels.length));hint.textContent='Наведите курсор или используйте стрелки. Нажмите для фиксации дня; Escape — снять фиксацию.';}
  else{plot.setAttribute('role','img');plot.setAttribute('aria-label','Сравнение плана и факта');}
  const valueText=i=>m.series.map(s=>s.label+': '+fmt(s.values[i],m.unit)).join(' · ');
  summary.textContent='На дату отчёта '+m.asOf+': '+valueText(m.defaultIndex)+(m.kind==='plan'&&m.defaultIndex!==m.labels.length-1?' · Конец месяца ('+m.labels.at(-1)+'): '+valueText(m.labels.length-1):'');
  let selected=m.defaultIndex,locked=false;
  function show(i){selected=Math.max(0,Math.min(m.labels.length-1,i));const x=g.left+g.step*(selected+.5);highlight.setAttribute('x',String(g.left+g.step*selected));cursor.setAttribute('x1',String(x));cursor.setAttribute('x2',String(x));detail.textContent=m.labels[selected]+' · '+valueText(selected)+(locked?' · День зафиксирован':'');plot.dataset.selected=String(selected+1);plot.dataset.locked=String(locked);if(interactive){plot.setAttribute('aria-valuenow',String(selected+1));plot.setAttribute('aria-valuetext',detail.textContent);}else plot.setAttribute('aria-label',detail.textContent);}
  const atPointer=e=>{const r=svg.getBoundingClientRect();return Math.floor(((e.clientX-r.left)*640/r.width-g.left)/g.step);};
  function choose(i){locked=true;show(i);onDay(selected);}
  function unlock(){locked=false;show(m.defaultIndex);onDay(selected);}
  if(interactive){
   plot.addEventListener('pointermove',e=>{if(!locked&&e.pointerType!=='touch')show(atPointer(e));});
   plot.addEventListener('pointerleave',()=>{if(!locked)show(m.defaultIndex);});
   plot.addEventListener('click',e=>choose(atPointer(e)));
   plot.addEventListener('keydown',e=>{let i=selected;if(e.key==='ArrowRight'||e.key==='ArrowUp')i++;else if(e.key==='ArrowLeft'||e.key==='ArrowDown')i--;else if(e.key==='Home')i=0;else if(e.key==='End')i=m.labels.length-1;else if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(i);return;}else if(e.key==='Escape'){e.preventDefault();unlock();return;}else return;e.preventDefault();show(i);if(locked)onDay(selected);});
  }
  show(selected);
  wrapper.append(heading,legend,plot,axis,detail,summary);
  if(!g.hasData)wrapper.append(el('p','muted','Нет наблюдаемых значений для графика.'));
  if(interactive){const controls=el('div','report-controls chart-controls');for(const [label,fn] of [['Предыдущий день',()=>choose(selected-1)],['Следующий день',()=>choose(selected+1)],['Снять фиксацию',unlock]]){const b=el('button','',label);b.type='button';b.addEventListener('click',fn);controls.append(b);}wrapper.append(controls,hint);}
  host.replaceChildren(wrapper);return true;
 }
 return Object.freeze({daily,kpi,geometry,mount});
});
