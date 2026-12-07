/* Scoped chart layout for the Cards report. Data remains in the existing report renderer. */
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
  function render({title,labels,actual,plan,unit,tip,id,outletActual}){
    if(!labels.length)return '';
    const recent=labels.findLastIndex((d,i)=>!!d&&finite(actual[i]));
    const i=recent<0?0:recent, havePlan=Array.isArray(plan)&&plan.some(finite);
    const design={title,labels:labels.map(date),actual,plan:havePlan?plan:null,unit,recent,outletActual};
    const options=design.labels.map((d,k)=>`<option value="${k}"${k===i?' selected':''}>${esc(d)}</option>`).join('');
    const payload=esc(JSON.stringify(design));
    return `<section class="cc-chart" data-cards-chart="${payload}" aria-label="График: ${esc(title)}">
      <div class="cc-readout${havePlan?'':' cc-readout-solo'}" data-chart-last>
        <div class="cc-date chart-last-date"><label for="${esc(id)}-day" data-cc-caption>Дата</label><b class="cc-sr" data-cc-date>${esc(design.labels[i])}</b>
          <select id="${esc(id)}-day" data-cc-select aria-label="Дата графика: ${esc(title)}">${options}</select></div>
        <dl><div class="chart-last-pair"><dt class="chart-last-sr">Значения дня</dt>
          <dd class="cc-fact chart-last-fact"><span>Факт</span><b data-cc-fact>${esc(value(actual[i],unit))}</b></dd>
          ${havePlan?`<dd class="cc-plan chart-last-plan"><span>План</span><b data-cc-plan>${esc(value(plan[i],unit))}</b></dd>`:''}</div></dl>
      </div>
      <svg class="cc-plot rp-svg" data-card-chart-copy role="img" aria-label="${esc(title)}" viewBox="0 0 640 204"></svg>
      <div class="cc-legend"><span class="cc-key">Факт</span>${havePlan?'<span class="cc-key cc-key-plan">План</span>':''}<span class="cc-legend-help">Выберите день</span></div>
      <span class="cc-sr" data-cc-status role="status"></span>
      <template data-cc-export>${design.labels.map((_,k)=>`<desc data-tip="${attr(tip(k))}"></desc>`).join('')}</template>
    </section>`;
  }
  const charts=new WeakMap();
  function geometry(w,h,d){
    const {bottom,top,ticks}=extent(d.actual,d.plan),l=ticks.some(v=>Math.abs(v)>=1000)?39:32,r=12,t=12,b=25;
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
    const overhead=(host.querySelector('.cc-readout')?.offsetHeight||0)+(host.querySelector('.cc-legend')?.offsetHeight||0)+13;
    const base=width<420?168:203;
    // The full salon list stays visible/exportable. Size the plot to the adjacent content, not the viewport.
    const height=paired?Math.max(base,Math.min(430,Math.round(shops.getBoundingClientRect().height-overhead))):base;
    if(state.w===width&&state.h===height)return;
    state.w=width;state.h=height;
    const {w,h,l,r,t,b,x,y,dx,ticks}=geometry(width,height,d);state.geo={x,dx,l};
    svg.style.height=height+'px';
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    const labels=ticksFor(d.labels.length,dx,41);
    const curves=d.plan?root.DailyChart.curve(d.plan,x,y):null;
    const grid=ticks.map(v=>`<line class="cc-grid${v===0?' cc-zero':''}" x1="${l}" y1="${n(y(v))}" x2="${w-r}" y2="${n(y(v))}"/><text class="cc-axis" x="${l-5}" y="${n(y(v)+3)}" text-anchor="end">${esc(Math.abs(v)>=1000?short.format(v):fmt.format(v))}</text>`).join('');
    const facts=d.labels.map((_,i)=>{const a=d.actual[i];if(!finite(a))return '';const bw=Math.min(64,Math.max(2,dx*.56));const z=y(0),ya=y(a);return `<rect class="cc-bar" data-cc-bar="${i}" x="${n(x(i)-bw/2)}" y="${n(Math.min(z,ya)-(a===0?1:0))}" width="${n(bw)}" height="${n(Math.max(2,Math.abs(z-ya)))}" rx="${Math.min(3,bw/3)}"/>`;}).join('');
    const plan=curves?(curves.d?`<path class="cc-plan-line chart-plan-curve" d="${curves.d}"/>`:'')+curves.dots.map(([px,py])=>`<circle class="cc-plan-dot" cx="${n(px)}" cy="${n(py)}" r="2.1"/>`).join(''):'';
    const dates=d.labels.map((v,i)=>labels.has(i)?`<text class="cc-axis cc-x" data-cc-axis="${i}" x="${n(x(i))}" y="${h-7}" text-anchor="${i===0&&dx<36?'start':i===d.labels.length-1&&dx<36?'end':'middle'}" dx="${i===0&&dx<36?-dx/2+2:i===d.labels.length-1&&dx<36?dx/2-2:0}">${esc(v)}</text>`:'').join('');
    svg.innerHTML=`${grid}<rect class="cc-selected-band" aria-hidden="true" x="0" y="${t}" width="${n(dx)}" height="${h-b-t}"/>${facts}${plan}${dates}<g data-cc-export-geometry class="cc-sr" aria-hidden="true"></g>`;
    // Preserve the workbook's chart sheet without legacy floating tooltips.
    svg.querySelector('[data-cc-export-geometry]').append(host.querySelector('[data-cc-export]').content.cloneNode(true));
    update(state,state.i,false);
  }
  function update(s,i,announce){
    const {d,host,svg,select}=s;
    i=Math.max(0,Math.min(d.labels.length-1,i));s.i=i;
    const fact=value(d.actual[i],d.unit),plan=d.plan?value(d.plan[i],d.unit):null;
    host.querySelector('[data-cc-caption]').textContent=i===d.recent?'Дата':d.recent<0?'Дата · нет факта':'Выбранный день';
    host.querySelector('[data-cc-date]').textContent=d.labels[i];
    host.querySelector('[data-cc-fact]').textContent=fact;
    const planNode=host.querySelector('[data-cc-plan]');if(planNode)planNode.textContent=plan;
    select.value=String(i);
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
    if(announce)host.querySelector('[data-cc-status]').textContent=d.labels[i]+'. Факт: '+fact+(d.plan?'. План: '+plan:'');
  }
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
    for(const entry of entries){
      const host=entry.target;
      if(!host.isConnected){ro.unobserve(host);continue;}
      const s=charts.get(host)||charts.get(host.querySelector?.('[data-cards-chart]'));if(s)paint(s);
    }
  }):null;
  function bind(report){
    if(report?.id!=='m-cards')return;
    if(ro)for(const host of report._cardsCharts||[]){ro.unobserve(host);if(host.parentElement)ro.unobserve(host.parentElement);}
    const hosts=Array.from(report.querySelectorAll('[data-cards-chart]'));report._cardsCharts=hosts;
    for(const host of hosts){
      const d=JSON.parse(host.dataset.cardsChart),svg=host.querySelector('.cc-plot'),select=host.querySelector('[data-cc-select]');
      const s={d,host,svg,select,i:Math.max(0,d.recent)};
      charts.set(host,s);paint(s);ro?.observe(host);if(host.parentElement)ro?.observe(host.parentElement);
      select.addEventListener('change',()=>update(s,+select.value,true));
      svg.addEventListener('click',e=>{
        if(!s.geo)return;
        const matrix=svg.getScreenCTM();if(!matrix)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()),i=Math.floor((p.x-s.geo.l)/s.geo.dx);
        if(i>=0&&i<d.labels.length)update(s,i,true);
      });
      // Graph focus is optional. The native date selector covers all dates at any viewport width.
      svg.setAttribute('tabindex','0');
      svg.addEventListener('keydown',e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
        e.preventDefault();update(s,e.key==='Home'?0:e.key==='End'?d.labels.length-1:s.i+(e.key==='ArrowRight'?1:-1),true);
      });
    }
  }
  root.CardsCharts={render,bind,unit,value};
})(globalThis);
