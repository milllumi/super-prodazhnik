/* The TM presentation uses the existing aggregate, day score and forecast.
   It never fetches data or changes a role, source, table calculation or filter. */
(() => {
  'use strict';
  const esc = x => String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const tipAttr = lines => lines.map(esc).join('&#10;');
  const fmt = (v, d=0) => Number.isFinite(v) ? new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(v) : '—';
  const percent = v => Number.isFinite(v) ? fmt(v)+'%' : '—';
  const pos = n => Number.isFinite(n) ? Math.min(100,Math.max(0,n)) : 0;
  const mean = values => { const xs=values.filter(Number.isFinite); return xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null; };
  const cell = (x,k)=>k ? fmt(x,k==='шт'?1:0)+' '+k : fmt(x);
  const markClass = v => !Number.isFinite(v)?'none':v>=100?'ok':'low';
  const header = (name, note='')=>`<header class="tp-head"><h2>${esc(name)}</h2>${note?`<p>${esc(note)}</p>`:''}</header>`;
  const legend = (forecast=false)=>`<div class="tp-legend"><span><i></i>Факт</span>${forecast?'<span class="tp-proj"><i></i>Прогноз до конца месяца</span>':''}<span class="tp-goal"><i></i>${forecast?'Цель 100%':'План дня'}</span></div>`;
  const stat = (title,n,note)=>`<div class="card tp-stat"><span>${esc(title)}</span><b class="num">${esc(n)}</b><small>${esc(note)}</small></div>`;
  let metricKey=null, dateKey=null, span=0, pendingDay=null;

  function ring(v) {
    const radius=50, C=2*Math.PI*radius;
    return `<svg class="tp-ring" viewBox="0 0 132 132" width="132" height="132" role="img" tabindex="0" data-tip="${tipAttr(['Выполнение плана месяца','Факт: '+percent(v),'Цель: 100%'])}" aria-label="Выполнение плана месяца: ${esc(percent(v))}; цель: 100%"><circle class="tp-ring-bg" cx="66" cy="66" r="${radius}"/>${v>0?`<circle class="tp-ring-fact" cx="66" cy="66" r="${radius}" stroke-dasharray="${C*pos(v)/100} ${C}" transform="rotate(-90 66 66)"/>`:''}<text x="66" y="71">${percent(v)}</text><text class="tp-ring-note" x="66" y="89">от плана</text></svg>`;
  }
  function bullet(row, max, attr, id, selected) {
    const p = Number.isFinite(row.pct), f = Number.isFinite(row.fcPct);
    return `<button type="button" class="tp-bullet" ${attr}="${esc(id)}" data-tip="${tipAttr([row.label,'Факт: '+percent(row.pct),'Прогноз: '+percent(row.fcPct),'Цель: 100%'])}" aria-pressed="${selected}" aria-label="${esc(row.label)}, факт ${percent(row.pct)}, прогноз ${percent(row.fcPct)}"><span class="tp-label">${esc(row.label)}</span><span class="tp-track" style="--target:${10000/max}%"><i class="tp-forecast" style="width:${f?pos(row.fcPct/max*100):0}%"></i><i style="width:${p?pos(row.pct/max*100):0}%"></i><u aria-hidden="true"></u></span><b class="num" data-state="${markClass(row.fcPct)}">${percent(row.fcPct)}</b></button>`;
  }
  function month(d,A,total,totalFc,risk,warnings,near,salons,active) {
    if (!A.dirs.some(x=>x.plan>0)) return null;
    const planned=A.dirs.filter(x=>x.plan>0);
    const details=A.dirs.find(x=>x.key===metricKey) || planned[0];
    const m=Math.max(120,...A.dirs.concat(salons).flatMap(x=>[x.pct,x.fcPct]).filter(Number.isFinite));
    const max=Math.ceil(m/20)*20;
    const period=esc(d.month);
    return `<div class="tp-month" data-copy-chart-period="${period}">${warnings}
      <div class="tp-grid tp-month-top">
        <section class="card tp-surface tp-month-ring">${header('План месяца','День '+A.passed+' из '+A.dim)}
          <div class="tp-ring-area" data-chart-pointer>${ring(total)}<dl><div><dt>Прогноз на месяц</dt><dd class="num">${percent(totalFc)}</dd></div><div><dt>Направления в плане</dt><dd class="num">${planned.filter(x=>x.pct>=100).length} из ${planned.length}</dd></div></dl></div>
          <div class="tp-elapsed"><span>До конца месяца</span><strong class="num">${A.left} дн.</strong><div><i style="width:${pos(A.dim>0?A.passed/A.dim*100:0)}%"></i></div></div>
        </section>
        <section class="card tp-surface">${header('Выполнение по направлениям','Справа — прогноз в процентах от плана месяца')}
          <div class="tp-bullets" data-chart-pointer data-copy-chart-graphic="Выполнение плана и прогноз по направлениям">${A.dirs.map(x=>bullet({...x,pct:x.plan>0?x.pct:null},max,'data-tp-metric',x.key,x===details)).join('')}${legend(true)}</div>
          <div class="tp-readout" data-tp-month-value aria-live="polite">${readMetric(details)}</div>
        </section>
      </div>
      <div class="tp-grid tp-month-bottom">
        ${risk || `<section class="card tp-surface">${header('Проверки на разбор','Анкеты ММБ и ручные замеры')}<button class="tp-action" type="button" data-home-task-open="rev">К разбору</button></section>`}
        <section class="card tp-surface">${header('Прогноз по салонам','Выберите салон, чтобы посмотреть его показатели')}
          <div class="tp-bullets" data-chart-pointer data-copy-chart-graphic="Выполнение плана и прогноз по салонам">${salons.map(x=>bullet(x,max,'data-tp-salon',x.index,String(x.index)===active)).join('')}${legend(true)}</div>
        </section>
      </div>
      <section class="card tp-surface tp-month-data"><details><summary>Детали плана по направлениям</summary>
      <div class="tbl mtable" tabindex="0" role="region" aria-label="Детали плана по направлениям"><table><thead><tr><th>Направление</th><th>Факт</th><th>План месяца</th><th>План на день</th><th>Осталось</th><th>Нужно в день</th><th>К плану</th><th>Прогноз</th></tr></thead><tbody>${A.dirs.map(x=>`<tr><th scope="row">${esc(x.label)}</th><td>${esc(cell(x.fact,x.unit))}</td><td>${esc(cell(x.plan,x.unit))}</td><td>${esc(cell(x.planDay,x.unit))}</td><td>${esc(cell(x.rest,x.unit))}</td><td>${esc(cell(x.need,x.unit))}</td><td>${x.plan>0?percent(x.pct):'—'}</td><td>${percent(x.fcPct)}</td></tr>`).join('')}</tbody></table></div></details>
      <button class="tp-action" type="button" data-tp-days-nav>Перейти к продажам по дням</button></section>${near}
    </div>`;
  }
  function readMetric(x) {
    return `<b>${esc(x.label)}</b> · ${esc(cell(x.fact,x.unit))} из ${esc(cell(x.plan,x.unit))}${x.plan>0?' · '+percent(x.pct)+' плана':''}`;
  }
  function bindMonth(root,A,chooseSalon,goDays) {
    if(!root.querySelector('.tp-month')) return;
    root.querySelectorAll('[data-tp-metric]').forEach(btn=>btn.onclick=()=>{
      const x=A.dirs.find(x=>x.key===btn.dataset.tpMetric); if(!x)return;
      metricKey=x.key;
      root.querySelectorAll('[data-tp-metric]').forEach(n=>n.setAttribute('aria-pressed',String(n===btn)));
      root.querySelector('[data-tp-month-value]').innerHTML=readMetric(x);
    });
    root.querySelectorAll('[data-tp-salon]').forEach(n=>n.onclick=()=>chooseSalon(n.dataset.tpSalon));
    root.querySelector('[data-tp-days-nav]').onclick=goDays;
  }

  function expandDays(points,dim){
    const sample=points.find(p=>/^\d\d\.\d\d\.\d{4}$/.test(p.date));
    const m = sample?.date.match(/^\d\d\.(\d\d)\.(\d{4})$/);
    if (!m || dim<28 || dim>31 || points.some(p=>!p.date.endsWith('.'+m[1]+'.'+m[2]))) return points;
    const by=new Map(points.map(p=>[p.date,p]));
    return Array.from({length:dim},(_,i)=>{
      const date=String(i+1).padStart(2,'0')+'.'+m[1]+'.'+m[2];
      return by.get(date)||{date, value:null};
    });
  }
  function calendar(points,plan,streak) {
    const d=points[0]?.date?.match(/^\d\d\.(\d\d)\.(\d{4})$/), wd=d?((new Date(+d[2],+d[1]-1,1).getDay()+6)%7):0;
    return `<aside class="card tp-surface tp-calendar">${header('Календарь выполнения','По данным выбранного направления и салона')}
      <div class="tp-week" aria-label="Календарь выполнения плана">
      ${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>`<span aria-hidden="true">${x}</span>`).join('')}
      ${'<span aria-hidden="true"></span>'.repeat(wd)}
      ${points.map(x=>{const state=plan>0&&Number.isFinite(x.value)?markClass(x.value/plan*100):'none';return `<span data-state="${state}" aria-label="${esc(x.date.slice(0,5))}: ${({ok:'план выполнен',low:'ниже плана',none:'нет данных для сравнения'})[state]}">${esc(x.date.slice(0,2))}<sup aria-hidden="true">${state==='ok'?'✓':state==='low'?'↓':'·'}</sup></span>`;}).join('')}</div>
      <p class="tp-key">✓ План выполнен · ↓ Ниже плана · · Нет данных для сравнения</p>
      ${streak!=null?`<div class="tp-streak"><b>Серия ниже плана</b><strong class="num" data-state="${streak?'low':'ok'}">${streak} дн.</strong></div>`:''}</aside>`;
  }
  function daily(model) {
    pendingDay=model;
    const title=model.all?'Выполнение плана по дням':'Продажи по дням';
    const name=model.all?'Все направления · к плану дня':model.name;
    // Keep the existing last fact/date metadata for both PNG export modes.
    // It is not a second numeric summary in the live chart.
    const recent=String(model.recent||'').replace(/^<div(?=\s)/,'<div data-tp-export-summary aria-hidden="true"');
    return `<div class="tp-days">${model.stats?.length?`<div class="tp-statgrid">${model.stats.map(s=>stat(...s)).join('')}</div>`:''}
      <div class="tp-grid tp-daygrid"><section class="card tp-surface tp-day-card" data-copy-chart-period="${esc(model.period)}">${header(title,name)}${recent}
        <div class="tp-chart-host"></div>
        <div class="tp-chart-footer"><span>${model.all?'Среднее выполнение плана дня по направлениям.':'Продажи выбранного направления за день.'}</span><div class="tp-seg" role="group" aria-label="Период диаграммы">
          <button type="button" data-tp-period="7">7 дней</button><button type="button" data-tp-period="0">Месяц</button></div></div>
      </section>${calendar(expandDays(model.points,model.dim),model.plan,model.streak)}</div></div>`;
  }
  function bindDay(root) {
    const model=pendingDay;
    if (!model || !root.querySelector('.tp-days')) return;
    const {plan,f}=model, points=expandDays(model.points,model.dim);
    const last=points.filter(p=>Number.isFinite(p.value)).at(-1)?.date;
    const lastAt=points.findIndex(p=>p.date===last);
    const host=root.querySelector('.tp-chart-host');
    const switches=[...root.querySelectorAll('[data-tp-period]')];
    const summary=p=>p&&Number.isFinite(p.value)?f(p.value):'—';
    const P=Number.isFinite(plan)&&plan>0?f(plan):'—';
    const originalDates=new Set(model.points.map(p=>p.date));
    const labels=p=>[p.date,'Факт: '+summary(p),'План: '+P];
    let visible=[];
    function render() {
      const end=lastAt>=0?lastAt+1:points.length;
      visible=span===7?points.slice(Math.max(0,end-7),end):points;
      switches.forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.tpPeriod===span)));
      if(!visible.length){host.innerHTML='<div class="tp-empty">Нет данных для диаграммы</div>';return;}
      if(!visible.some(p=>p.date===dateKey))dateKey=visible.some(p=>p.date===last)?last:visible.at(-1).date;
      const values=visible.map(p=>Number.isFinite(p.value)?p.value:0);
      const high=Math.max(1,plan||0,...values), low=Math.min(0,...values);
      const n=(high-low)/4, step0=10**Math.floor(Math.log10(n)), step=(n/step0<=1?1:n/step0<=2?2:n/step0<=2.5?2.5:n/step0<=5?5:10)*step0;
      const base=Math.floor(low/step)*step, max=Math.ceil(high/step)*step;
      const ticks=Math.round((max-base)/step), y=v=>pos((v-base)/(max-base)*100||0);
      const axis=v=>model.all?fmt(v,1)+'%':Math.abs(v)>=1000?fmt(v/1000,1)+'к':fmt(v,2);
      // Reserve space for the displayed tick text without changing tick values or chart data.
      const axisLabels=Array.from({length:ticks+1},(_,i)=>axis(base+i*step));
      const axisSpace=Math.max(39,10+7*Math.max(0,...axisLabels.map(label=>label.length)));
      host.innerHTML=`<div class="tp-figure" data-copy-chart-graphic="${esc(model.all?'Выполнение плана по дням':'Продажи по дням · '+model.name)}">
        <div class="tp-plot" data-chart-pointer style="--tp-axis-space:${axisSpace}px"><div class="tp-lanes" aria-hidden="true">${axisLabels.map((label,i)=>`<div class="tp-gridline" style="bottom:${y(base+i*step)}%"><span>${label}</span></div>`).join('')}
        ${plan>0?`<div class="tp-plan" style="bottom:${y(plan)}%"></div>`:''}</div>
        <div class="tp-points" role="group" aria-label="Выбор дня на диаграмме" style="grid-template-columns:repeat(${visible.length},minmax(0,1fr))">${visible.map((p,i)=>{
          const on=p.date===dateKey, has=Number.isFinite(p.value);
          const lines=labels(p), tip=originalDates.has(p.date)?` data-tip="${tipAttr(lines)}"`:'';
          return `<button type="button" class="tp-point" data-tp-day="${i}"${tip} aria-label="${esc(lines.join(' · '))}" aria-pressed="${on}" tabindex="${on?0:-1}"><i class="${has?'':'tp-no-fact'}" style="bottom:${has?Math.min(y(0),y(p.value)):y(0)}%;height:${has?Math.abs(y(p.value)-y(0))+'%':'0'}"></i></button>`;
        }).join('')}</div>
        <div class="tp-dates" aria-hidden="true">${visible.map((p,i)=>visible.length<=7||i===0||i===visible.length-1||(i+1)%5===0?`<span style="left:${(i+.5)*100/visible.length}%">${esc(p.date.slice(0,5))}</span>`:'').join('')}</div></div>
        ${legend(false)}</div>`;
      select(visible.findIndex(p=>p.date===dateKey),false);
    }
    function select(i,focus){
      const p=visible[i]; if(!p)return;
      dateKey=p.date;
      host.querySelectorAll('[data-tp-day]').forEach((b,j)=>{
        b.setAttribute('aria-pressed',String(i===j));b.tabIndex=i===j?0:-1;
        if(i===j&&focus)b.focus({preventScroll:true});
      });
    }
    host.onclick=e=>{const b=e.target.closest('[data-tp-day]');if(b)select(+b.dataset.tpDay,false);};
    host.onkeydown=e=>{
      const b=e.target.closest('[data-tp-day]'); if(!b)return;
      const i=+b.dataset.tpDay, j=e.key==='ArrowLeft'?i-1:e.key==='ArrowRight'?i+1:e.key==='Home'?0:e.key==='End'?visible.length-1:null;
      if(j==null)return;
      e.preventDefault();select(Math.min(visible.length-1,Math.max(0,j)),true);
    };
    switches.forEach(b=>b.onclick=()=>{span=+b.dataset.tpPeriod;render();});
    render();
  }
  window.TMPeriod=Object.freeze({month,bindMonth,daily,bindDay});
})();
