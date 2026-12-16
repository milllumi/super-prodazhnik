/* Shared daily chart layout for Cards and Sales Details. Each report supplies authorized source rows and units. */
(function(root){
  'use strict';
  const finite=Number.isFinite;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const attr=s=>esc(s).replace(/\n/g,'&#10;');
  const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const short=new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1});
  const date=d=>{const m=/^(\d{1,2})\.(\d{2})/.exec(String(d||''));return m?m[1].padStart(2,'0')+'.'+m[2]:String(d||'');};
  const value=(n,unit)=>!finite(n)?'—':fmt.format(n)+(unit?(unit==='%'?'':'\u00a0')+unit:'');
  function unit(card){
    if(card.pct||/^(%|percent|pct)$/i.test(card.unit||''))return '%';
    if(/^(₽|rub|руб\.?)$/i.test(card.unit||''))return '₽';
    if(/^(чел\.?|person|people)$/i.test(card.unit||''))return 'чел.';
    if(/^(ч\.?|hours?)$/i.test(card.unit||''))return 'ч';
    return 'шт'; // cardsModel_ reports the extra product/service categories in pieces
  }
  function extent(actual,plan){
    const vals=actual.concat(plan||[]).filter(finite);
    const lo=Math.min(0,...vals),hi=Math.max(0,...vals);
    const raw=(hi-lo||1)/4, magnitude=10**Math.floor(Math.log10(raw)), relative=raw/magnitude;
    // Keep piece counts legible without fractional ticks for small integer series.
    const distinct=[1,2,2.5,5,10].find(n=>n>=relative)||10;
    const step=vals.every(Number.isInteger)?Math.max(1,distinct*magnitude):distinct*magnitude;
    const bottom=Math.floor(lo/step)*step,top=Math.max(bottom+step,Math.ceil(hi/step)*step);
    const ticks=Array.from({length:Math.round((top-bottom)/step)+1},(_,i)=>+((bottom+i*step).toPrecision(8)));
    return {bottom,top,ticks};
  }
  // At least two consecutive known days; average only up to the last 3 actuals.
  // A missing/future day ends the segment. An explicit zero remains a sample.
  function trend(actual){
    const runs=[];let run=[];
    actual.forEach((v,i)=>{
      if(!finite(v)){if(run.length>1)runs.push(run);run=[];return;}
      const contiguous=run.slice(-2).map(p=>actual[p.i]).concat(v);
      run.push({i,v:contiguous.reduce((a,b)=>a+b,0)/contiguous.length});
    });
    if(run.length>1)runs.push(run);
    return runs;
  }
  function render({title,labels,actual,plan,unit,tip,id,outletActual,showTrend=true,closure=null,superCard=false}){
    if(!labels.length)return '';
    const recent=labels.findLastIndex((d,i)=>!!d&&finite(actual[i]));
    const havePlan=Array.isArray(plan)&&plan.some(finite);
    const design={title,labels:labels.map(date),actual,plan:havePlan?plan:null,unit,recent,outletActual,showTrend,closure};
    if(superCard)design.superCard=true;
    const payload=esc(JSON.stringify(design)), haveTrend=showTrend&&trend(actual).length>0;
    const trendLabel=superCard?'Тренд':'Тренд · до 3 дней';
    return `<section class="cc-chart" data-cards-chart="${payload}" aria-label="График: ${esc(title)}">
      <div class="cc-frame">
        <svg class="cc-plot rp-svg" data-card-chart-copy role="img" aria-label="${esc(title)}" aria-describedby="${esc(id)}-chart-help" aria-keyshortcuts="ArrowLeft ArrowRight Home End Enter Space Escape" viewBox="0 0 640 230"></svg>
        <div class="cc-tip" data-cc-tooltip data-nocap hidden aria-hidden="true"></div>
      </div>
      <div class="cc-legend"><span class="cc-key">Факт</span>${superCard?'<span class="cc-key cc-key-latest">Последний день</span>':''}${havePlan?'<span class="cc-key cc-key-plan">План</span>':''}${haveTrend?`<span class="cc-key cc-key-trend" title="Скользящее среднее по последним трём дням с фактом; линия прерывается там, где нет данных.">${trendLabel}</span>`:''}${superCard?'':'<span class="cc-legend-help">Нажмите на столбец, чтобы закрепить день</span>'}</div>
      <span class="cc-sr" id="${esc(id)}-chart-help">Просмотрите дни стрелками, клавишами Home и End. Закрепите день клавишей Enter или Пробел; Escape отменяет закрепление.${haveTrend?' Тренд — скользящее среднее не более чем по трём последовательным известным дням.':''}</span>
      <span class="cc-sr" data-cc-status role="status"></span>
      <template data-cc-export>${design.labels.map((_,k)=>`<desc data-tip="${attr(tip(k))}"></desc>`).join('')}</template>
    </section>`;
  }
  const charts=new WeakMap();
  const tickLabel=v=>Math.abs(v)>=1000?short.format(v):fmt.format(v);
  function geometry(w,h,d){
    const {bottom,top,ticks}=extent(d.actual,d.plan),l=Math.max(32,...ticks.map(v=>Math.ceil(tickLabel(v).length*6.5)+9)),r=12,t=12,b=25;
    const dx=(w-l-r)/d.labels.length,x=i=>l+dx*(i+.5),y=v=>h-b-(h-b-t)*(v-bottom)/(top-bottom);
    return {w,h,l,r,t,b,x,y,dx,ticks};
  }
  function ticksFor(length,step,minSpacing){
    if(length<=1)return new Set([0]);
    const gap=Math.max(1,Math.ceil(minSpacing/step)), keep=new Set([0,length-1]);
    for(let i=gap;i<length-1;i+=gap)if(length-1-i>=gap)keep.add(i);
    return keep;
  }
  const n=v=>+v.toFixed(2);
  function paint(state){
    const {d,svg,host}=state;
    const width=Math.round(svg.getBoundingClientRect().width);
    if(width<60)return;
    const layout=host.closest('.cc-layout'), shops=layout?.querySelector('.cc-shops');
    const paired=shops && Math.abs(shops.getBoundingClientRect().top-host.getBoundingClientRect().top)<8;
    const overhead=(host.querySelector('.cc-legend')?.offsetHeight||0)+13;
    const base=d.superCard?(width<420?164:217):(width<420?218:240);
    // The full salon list stays visible/exportable. Size the plot to the adjacent content, not the viewport.
    const height=!d.superCard&&paired?Math.max(base,Math.min(470,Math.round(shops.getBoundingClientRect().height-overhead))):base;
    if(state.w===width&&state.h===height)return;
    state.w=width;state.h=height;
    host.querySelector('[data-cc-tooltip]').hidden=true;
    const {w,h,l,r,t,b,x,y,dx,ticks}=geometry(width,height,d);state.geo={x,y,dx,l,t,b,w,h};
    svg.style.height=height+'px';
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    if(d.superCard)svg.setAttribute('preserveAspectRatio','xMidYMid meet');
    const labels=ticksFor(d.labels.length,dx,d.superCard?46:41);
    const curves=d.plan?root.DailyChart?.curve(d.plan,x,y):null;
    const trendValues=Array(d.actual.length).fill(null);
    if(d.showTrend)for(const run of trend(d.actual))for(const point of run)trendValues[point.i]=point.v;
    // The shared monotone spline stays between consecutive samples, even at reversals.
    const trendPath=d.showTrend?root.DailyChart?.curve(trendValues,x,y).d:null;
    const trendLine=trendPath?`<path class="cc-trend-line" d="${trendPath}" aria-hidden="true"/>`:'';
    const grid=ticks.map(v=>`<line class="cc-grid${v===0?' cc-zero':''}" x1="${l}" y1="${n(y(v))}" x2="${w-r}" y2="${n(y(v))}"/><text class="cc-axis" x="${l-5}" y="${n(y(v)+3)}" text-anchor="end">${esc(tickLabel(v))}</text>`).join('');
    const facts=d.labels.map((_,i)=>{const a=d.actual[i];if(!finite(a))return '';const bw=Math.min(64,Math.max(2,dx*.56));const z=y(0),ya=y(a);return `<rect class="cc-bar${d.superCard&&i===d.recent?' cc-latest':''}" data-cc-bar="${i}" x="${n(x(i)-bw/2)}" y="${n(Math.min(z,ya)-(a===0?1:0))}" width="${n(bw)}" height="${n(Math.max(2,Math.abs(z-ya)))}" rx="${Math.min(3,bw/3)}"/>`;}).join('');
    const plan=curves?(curves.d?`<path class="cc-plan-line chart-plan-curve" d="${curves.d}"/>`:'')+curves.dots.map(([px,py])=>`<circle class="cc-plan-dot" cx="${n(px)}" cy="${n(py)}" r="2.1"/>`).join(''):'';
    const dates=d.labels.map((v,i)=>labels.has(i)?`<text class="cc-axis cc-x" data-cc-axis="${i}" x="${n(x(i))}" y="${h-7}" text-anchor="${i===0&&dx<36?'start':i===d.labels.length-1&&dx<36?'end':'middle'}" dx="${i===0&&dx<36?-dx/2+2:i===d.labels.length-1&&dx<36?dx/2-2:0}">${esc(v)}</text>`:'').join('');
    svg.innerHTML=`${grid}<rect class="cc-selected-band" aria-hidden="true" x="0" y="${t}" width="${n(dx)}" height="${h-b-t}"/>${facts}${plan}${trendLine}<line class="cc-crosshair" data-cc-crosshair data-nocap aria-hidden="true" visibility="hidden" y1="${t}" y2="${h-b}"/>${dates}<g data-cc-export-geometry class="cc-sr" aria-hidden="true"></g>`;

    // Preserve the workbook's chart sheet without legacy floating tooltips.
    svg.querySelector('[data-cc-export-geometry]').append(host.querySelector('[data-cc-export]').content.cloneNode(true));
    select(state,state.i);
    if(d.superCard){
      fitDateLabels(state);
      // Font loading can change glyph advances without resizing the plot.
      if(document.fonts?.status==='loading')document.fonts.ready.then(()=>{
        if(svg.isConnected&&charts.get(host)===state)fitDateLabels(state);
      });
    }
    if(state.pinned)showTip(state,state.i,null,true);
  }
  function fitDateLabels({svg}){
    const dates=[...svg.querySelectorAll('.cc-x')];
    if(dates.length<3)return;
    // Measure CSS pixel bounds (including theme fonts and SVG scaling), not SVG user units.
    const first=dates[0].getBoundingClientRect(),last=dates.at(-1).getBoundingClientRect();
    let right=first.right;
    for(const tick of dates.slice(1,-1)){
      const b=tick.getBoundingClientRect();
      if(b.left<right+10||b.right>last.left-10)tick.remove();
      else right=b.right;
    }
  }
  function select(s,i){
    const {d,host,svg}=s;
    i=Math.max(0,Math.min(d.labels.length-1,i));s.i=i;
    const fact=value(d.actual[i],d.unit),plan=d.plan?value(d.plan[i],d.unit):null;
    svg.dataset.ccDate=d.labels[i];
    svg.dataset.ccFact=fact;
    if(plan!==null)svg.dataset.ccPlan=plan;
    if(Array.isArray(d.outletActual)){
      const shops=host.parentElement?.querySelector('.cc-shops');
      const date=shops?.querySelector('[data-cc-shop-date]');
      if(date)date.textContent=d.labels[i];
      shops?.querySelectorAll('[data-cc-shop-day]').forEach((el,j)=>{
        const v=value(d.outletActual[i]?.[j],d.unit);
        el.textContent=v;
        el.setAttribute('aria-label','Факт '+d.labels[i]+': '+v);
      });
    }
    svg.querySelector('.cc-current')?.classList.remove('cc-current');
    svg.querySelector('.cc-axis-current')?.classList.remove('cc-axis-current');
    svg.querySelector('[data-cc-bar="'+i+'"]')?.classList.add('cc-current');
    svg.querySelector('[data-cc-axis="'+i+'"]')?.classList.add('cc-axis-current');
    const band=svg.querySelector('.cc-selected-band');if(band&&s.geo)band.setAttribute('x',n(s.geo.l+s.geo.dx*i));
    if(d.superCard)fitDateLabels(s);
  }
  function info({d},i){
    const fact=value(d.actual[i],d.unit),plan=d.plan?value(d.plan[i],d.unit):null;
    const closure=d.closure?.some(finite)?value(d.closure[i],'%'):null;
    return {fact,plan,closure,text:d.labels[i]+'. Факт: '+fact+(plan===null?'':'. План: '+plan)+(closure===null?'':'. Выполнение: '+closure)};
  }
  const announce=(s,text)=>{s.host.querySelector('[data-cc-status]').textContent=text;};
  function showTip(s,i,event,pinned=false){
    const {d,host,svg,geo}=s;
    if(!geo)return;
    const tip=host.querySelector('[data-cc-tooltip]'),guide=svg.querySelector('[data-cc-crosshair]');
    if(tip.dataset.ccIndex!==String(i)||tip.dataset.ccPinned!==String(pinned)){
      const {fact,plan,closure}=info(s,i);
      tip.dataset.ccIndex=String(i);tip.dataset.ccPinned=String(pinned);
      tip.innerHTML=`<b>${esc(d.labels[i])}</b><span>Факт: ${esc(fact)}</span>${plan===null?'':`<span>План: ${esc(plan)}</span>`}${closure===null?'':`<span>${d.superCard?'':'Выполнение: '}${esc(closure)}</span>`}${pinned?'<small>День закреплён</small>':''}`;
    }
    guide.setAttribute('x1',n(geo.x(i)));guide.setAttribute('x2',n(geo.x(i)));
    tip.hidden=false;
    guide.setAttribute('visibility','visible');
    guide.classList.toggle('cc-crosshair-pinned',pinned);
    const frame=tip.parentElement,box=frame.getBoundingClientRect();
    const plot=svg.getBoundingClientRect();
    // Position in CSS coordinates even if the responsive SVG viewBox differs from pixels.
    const vx=(plot.width/geo.w)*geo.x(i)+plot.left-box.left;
    const vy=(plot.height/geo.h)*geo.y(d.actual[i]??d.plan?.[i]??0)+plot.top-box.top;
    const cx=event?event.clientX-box.left:vx,cy=event?event.clientY-box.top:vy;
    const pad=4, gap=12, w=tip.offsetWidth,h=tip.offsetHeight;
    const clamp=(v,max)=>Math.max(pad,Math.min(v,max-pad));
    const preferRight=cx+gap+w<=frame.clientWidth-pad;
    const preferBelow=cy+gap+h<=frame.clientHeight-pad;
    tip.style.left=clamp(preferRight?cx+gap:cx-gap-w,frame.clientWidth-w)+'px';
    if(d.superCard&&event&&!pinned){
      // Map the pointer's full vertical travel to the available tooltip travel.
      // This stays monotone at both edges, unlike switching above/below the pointer.
      const travel=Math.max(0,frame.clientHeight-h-2*pad);
      const ratio=Math.max(0,Math.min(1,cy/Math.max(1,frame.clientHeight)));
      tip.style.setProperty('top',(pad+ratio*travel)+'px','important');
    }else{
      tip.style.removeProperty('top');
      tip.style.top=clamp(preferBelow?cy+gap:cy-gap-h,frame.clientHeight-h)+'px';
    }
  }
  function hideTip(s){
    s.host.querySelector('[data-cc-tooltip]').hidden=true;
    s.svg.querySelector('[data-cc-crosshair]')?.setAttribute('visibility','hidden');
  }
  function clearPin(s){
    const wasPinned=s.pinned;
    s.pinned=false;s.focusI=null;s.host.removeAttribute('data-cc-pinned');
    if(wasPinned)select(s,Math.max(0,s.d.recent));
    hideTip(s);
    if(wasPinned)announce(s,'Закрепление снято. '+info(s,s.i).text);
  }
  function pin(s,i){
    if(s.pinned&&s.i===i){clearPin(s);return;}
    s.pinned=true;s.focusI=null;s.host.setAttribute('data-cc-pinned','');
    select(s,i);showTip(s,i,null,true);
    announce(s,'День закреплён. '+info(s,i).text);
  }
  function cellOf(s,e){
    const matrix=s.svg.getScreenCTM();if(!s.geo||!matrix)return -1;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()),i=Math.floor((p.x-s.geo.l)/s.geo.dx);
    return i>=0&&i<s.d.labels.length?i:-1;
  }
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
    for(const entry of entries){
      const host=entry.target;
      if(!host.isConnected){ro.unobserve(host);continue;}
      const s=charts.get(host)||charts.get(host.querySelector?.('[data-cards-chart]'));if(s)paint(s);
    }
  }):null;
  function bind(report){
    if(report?.id!=='m-cards'&&!(report?.id==='rpBody'&&report.closest('#m-reports'))&&!(report?.id==='anPace'&&report.closest('#m-analytics')))return;
    if(ro)for(const host of report._cardsCharts||[]){ro.unobserve(host);if(host.parentElement)ro.unobserve(host.parentElement);}
    const hosts=Array.from(report.querySelectorAll('[data-cards-chart]'));report._cardsCharts=hosts;
    for(const host of hosts){
      const d=JSON.parse(host.dataset.cardsChart),svg=host.querySelector('.cc-plot');
      // Legacy Details still needs its original chart binding; modern skin stays explicitly scoped.
      if(d.superCard&&!host.closest('#m-cards,#m-analytics #anPace,#m-reports #rpBody[data-super-card-view]'))continue;
      const s={d,host,svg,i:Math.max(0,d.recent),pinned:false,focusI:null};
      charts.set(host,s);paint(s);ro?.observe(host);if(host.parentElement)ro?.observe(host.parentElement);
      svg.addEventListener('click',e=>{const i=cellOf(s,e);if(i>=0){svg.focus({preventScroll:true});pin(s,i);}});
      svg.addEventListener('pointermove',e=>{
        if(e.pointerType==='touch'||s.pinned)return;
        s.focusI=null;
        const i=cellOf(s,e);if(i>=0)showTip(s,i,e);else hideTip(s);
      });
      const rest=()=>{s.focusI=null;if(s.pinned)showTip(s,s.i,null,true);else hideTip(s);};
      svg.addEventListener('pointerleave',rest);
      svg.setAttribute('tabindex','0');
      svg.addEventListener('blur',rest);
      svg.addEventListener('keydown',e=>{
        if(e.key==='Escape'){clearPin(s);return;}
        if(e.key==='Enter'||e.key===' '){e.preventDefault();pin(s,s.focusI??s.i);return;}
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();
        const i=e.key==='Home'?0:e.key==='End'?d.labels.length-1:(s.focusI??s.i)+(e.key==='ArrowRight'?1:-1);
        s.focusI=Math.max(0,Math.min(d.labels.length-1,i));
        showTip(s,s.focusI);announce(s,info(s,s.focusI).text);
      });
    }
  }
  root.CardsCharts={render,bind,unit,value,trend};
})(globalThis);
