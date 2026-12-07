/* Presentation for “Обновлённая”: values and thresholds come from actual aggregate(). */
(() => {
  'use strict';
  const ns='fc2-';
  const finite=Number.isFinite;
  const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const id=k=>ns+'dir-'+String(k).replace(/[^a-zA-Z0-9_-]/g,'-');
  function model(A,{ok,warn,average}) {
    const current=(A.today>0&&A.today<99)?A.today:0;
    const completeThrough=current?current-1:A.passed;
    const havePeriod=finite(completeThrough)&&completeThrough>0;
    const dirs=(A.dirs||[]).map(d=>{
      const fact=finite(d.fact)?d.fact:null;
      const pace=havePeriod&&finite(d.pace)?d.pace:null;
      const forecast=havePeriod&&finite(d.forecast)?d.forecast:null;
      const plan=finite(d.plan)&&d.plan>0?d.plan:null;
      const pct=plan!=null&&forecast!=null&&finite(d.fcPct)?d.fcPct:null;
      const need=plan!=null&&fact!=null&&finite(d.need)?d.need:null;
      return {...d,fact,pace,forecast,plan,pct,need,gap:plan!=null&&forecast!=null?forecast-plan:null};
    });
    const known=dirs.filter(x=>x.pct!=null);
    const risks=known.filter(x=>x.pct<ok).sort((a,b)=>a.pct-b.pct);
    const mean=known.length?average(known.map(x=>x.pct)):null;
    return {dirs,known,risks,mean,ok,warn,havePeriod};
  }
  function displayPct(n, m, fmt) {
    if(!finite(n))return '—';
    const round=Math.round(n);
    return (n<m.ok&&round===m.ok?'меньше '+m.ok:n<m.warn&&round===m.warn?'меньше '+m.warn:fmt(n))+'%';
  }
  const status=(d,m)=>d.plan==null?['unknown','Нет плана']:d.pct==null?['unknown','Нет прогноза']:d.pct<m.warn?['risk','Риск']:d.pct<m.ok?['watch','Внимание']:['ok','В плане'];
  function amount(v,unit,fmtU) {
    if (!finite(v)) return '—';
    return v>0&&Math.round(v)===0?'меньше 1 '+(unit==='шт'?'шт':'₽'):fmtU(v,unit);
  }
  function direction(d,m,fmt,fmtU,recent) {
    const [state,label]=status(d,m), name=id(d.key), max=Math.max(d.fact??0,d.plan??0,d.forecast??0,1)*1.08;
    const w=v=>Math.max(0,Math.min(100,(v??0)/max*100)).toFixed(2)+'%';
    const values=[['Факт',d.fact],['Прогноз на месяц',d.forecast],['План на месяц',d.plan]];
    const cells=[[d.gap==null?'Разница к плану':d.gap<0?'Не хватает до плана':'Запас к плану',d.gap==null?null:Math.abs(d.gap)],['Текущий темп в день',d.pace],['Нужно в день',d.need]];
    const src=d.forecast==null?'Недостаточно данных для прогноза.':('Источник прогноза: '+(d.fcSrc==='таблица'?'таблица.':'расчёт по темпу завершённых дней.'));
    return `<article id="${name}" class="fc2-dir" data-fc2-risk="${d.pct!=null&&d.pct<m.ok}" data-fc2-pct="${d.pct??''}" aria-labelledby="${name}-heading"><header><div><h3 id="${name}-heading" tabindex="-1">${esc(d.label)}</h3><span>${d.unit==='шт'?'Количество':'Выручка'}</span></div><b class="fc2-pill" data-state="${state}">${label}${d.pct==null?'':' · '+displayPct(d.pct,m,fmt)}</b></header>
      ${d.fact!=null||d.plan!=null||d.forecast!=null?`<div class="fbar fc2-chart" data-chart-pointer data-tip="${esc([d.label,...values.map(([k,v])=>k+': '+amount(v,d.unit,fmtU))].join('\n')).replace(/\n/g,'&#10;')}">${d.forecast!=null?`<i style="width:${w(d.forecast)}"></i>`:''}${d.fact!=null?`<b style="width:${w(d.fact)}"></b>`:''}${d.plan!=null?`<u style="left:${w(d.plan)}"></u>`:''}</div><div class="fc2-legend" aria-hidden="true"><span>Факт</span><span>Прогноз</span><span>План</span></div>`:''}
      ${d.plan!=null?(recent?.get(d.key)||''):''}
      <dl class="fc2-values">${values.map(([k,v])=>`<div><dt>${k}</dt><dd>${amount(v,d.unit,fmtU)}</dd></div>`).join('')}</dl>
      <dl class="fc2-kv">${cells.map(([k,v])=>`<dt>${k}</dt><dd>${amount(v,d.unit,fmtU)}</dd>`).join('')}</dl><p class="fc2-source">${src}</p>
    </article>`;
  }
  const sections=[['main','Главное'],['gaps','Где отстаём'],['reach','Достижимость'],['action','Что делать'],['days','Дни недели'],['traffic','Трафик']];
  function render(m,{fmt,fmtU,month,role,left,salons,selected,diagnostic=[],error='',recent}) {
    const existing=new Map(Array.isArray(diagnostic)?diagnostic:[]);
    const jump=[['overview','Сводка и риски'],['directions','Направления'],...sections.filter(([k])=>Boolean(existing.get(k)))];
    const riskRows=m.risks.map(d=>{
      const [state,label]=status(d,m), name=id(d.key);
      return `<a class="fc2-risk-link" href="#${name}" data-fc2-target="${name}"><span class="fc2-risk-name"><b>${esc(d.label)}</b><span class="fc2-pill" data-state="${state}">${label} · ${displayPct(d.pct,m,fmt)}</span></span><span class="fc2-risk-nums"><span><small>Не хватает</small><b>${amount(-d.gap,d.unit,fmtU)}</b></span><span><small>Нужно в день</small><b>${amount(d.need,d.unit,fmtU)}</b></span></span><span class="fc2-arrow" aria-hidden="true">→</span></a>`;
    }).join('');
    const lost=m.dirs.filter(x=>x.plan!=null&&x.pct==null).length;
    const summaryHelp='По направлениям с планом и прогнозом'+(lost?' · без прогноза: '+lost:'');
    const riskCount=m.known.length?`${m.risks.length} из ${m.known.length} ниже плана`:'Нет прогноза для сравнения';
    const riskSummary=m.known.length&&!m.risks.length?'Все направления с доступным прогнозом идут по плану':riskCount;
    const filter=salons.length>1?`<label class="fc2-salon"><span>Салон</span><select data-fc2-salon><option value="all"${selected==='all'?' selected':''}>Все доступные салоны</option>${salons.map((s,i)=>`<option value="${i}"${selected===String(i)?' selected':''}>${esc(s.name)}</option>`).join('')}</select></label>`:'';
    const diagnosticHtml=sections.map(([key,label])=>existing.get(key)?`<section class="fc2-diag" id="${ns+key}" aria-label="${label}">${existing.get(key)}</section>`:'').join('');
    // The existing cardSheets() exporter reads a table and retains the exact values & units.
    const exportTable=m.dirs.length?`<table hidden data-fc2-export><thead><tr>${['Направление','Единица','Факт','Прогноз на месяц','План на месяц','Прогноз, %','Разница к плану','Текущий темп в день','Нужно в день'].map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${m.dirs.map(d=>'<tr>'+[d.label,d.unit,d.fact,d.forecast,d.plan,d.pct,d.gap,d.pace,d.need].map(v=>'<td>'+esc(v??'')+'</td>').join('')+'</tr>').join('')}</tbody></table>`:'';
    return `<div class="fc2"><header class="fc2-title"><div><p>Аналитика продаж${role?' / '+esc(role):''}</p><h1>Прогноз</h1><span>${esc(month)}${salons.length===1?' · '+esc(salons[0].name):''}</span></div></header>
      <div class="fc2-scroll-nav">${filter}<nav aria-label="Блоки прогноза">${jump.map(([k,l],i)=>`<a href="#${ns+k}" data-fc2-target="${ns+k}"${i===0?' aria-current="location"':''}>${l}</a>`).join('')}</nav><label class="fc2-jump-select"><span>К блоку</span><select aria-label="К блоку прогноза">${jump.map(([k,l])=>`<option value="${ns+k}">${l}</option>`).join('')}</select></label></div>
      <section id="${ns}overview" class="card fc2-overview" aria-label="Сводка и риски"><div class="fc2-summary"><div class="fc2-summary-main"><div><h2 tabindex="-1">Средний прогноз</h2><p>${summaryHelp}</p></div><strong data-fc2-mean>${displayPct(m.mean,m,fmt)}</strong></div><div class="fc2-meta">${finite(left)?`<span>До конца месяца: ${fmt(left)} дн.</span>`:''}<span${m.risks.length?' data-attention':''}>${riskCount}</span></div></div>
      <div class="fc2-risk"><header><div><h2>Ниже плана</h2><p>Прогноз к концу месяца</p></div>${m.risks.length?'<span>К расчёту</span>':''}</header><div class="fc2-risk-rows">${riskRows||`<p>${riskSummary}.</p>`}</div></div></section>
      <section id="${ns}directions" class="card fc2-directions" aria-labelledby="${ns}directions-title"><header><div><h2 id="${ns}directions-title" tabindex="-1">По направлениям</h2><p data-fc2-count role="status">Все направления · ${m.dirs.length}</p></div><div class="fc2-filters" role="group" aria-label="Направления"><button type="button" data-fc2-filter="all" aria-pressed="true">Все</button><button type="button" data-fc2-filter="risk" aria-pressed="false">Ниже плана</button></div></header>
      <div class="fc2-dirs">${m.dirs.map(d=>direction(d,m,fmt,fmtU,recent)).join('')}</div>${exportTable}
      <p class="fc2-empty" data-fc2-empty${m.dirs.length?' hidden':''}>Нет направлений с прогнозом для сравнения.</p></section>
      ${diagnosticHtml||`<div class="card empty">${esc(error||'Диагностика появится, когда будут план и данные для прогноза.')}</div>`}
    </div>`;
  }
  function bind(host,onSelect) {
    const root=host.querySelector('.fc2');
    if(!root)return;
    const find=s=>root.querySelector(s), nav=find('.fc2-scroll-nav nav'), choice=find('.fc2-jump-select select');
    const top=document.querySelector('#app .top');
    if(top)root.style.setProperty('--fc2-sticky-top',Math.ceil(top.getBoundingClientRect().height+5)+'px');
    find('[data-fc2-salon]')?.addEventListener('change',e=>onSelect(e.currentTarget.value));
    const cards=[...root.querySelectorAll('.fc2-dir')], counter=find('[data-fc2-count]'), empty=find('[data-fc2-empty]');
    const cardList=find('.fc2-dirs'), orderedRisks=cards.filter(c=>c.dataset.fc2Risk==='true').sort((a,b)=>Number(a.dataset.fc2Pct)-Number(b.dataset.fc2Pct));
    const filter=kind=>{
      let shown=0;cards.forEach(card=>{card.hidden=kind==='risk'&&card.dataset.fc2Risk!=='true'; if(!card.hidden) shown++;});
      for(const row of kind==='risk'?orderedRisks:cards)cardList.append(row);
      root.querySelectorAll('[data-fc2-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.fc2Filter===kind)));
      counter.textContent=kind==='risk'?'Ниже плана: '+shown+' из '+cards.length+' направлений':'Все направления · '+cards.length;
      empty.hidden=shown>0;empty.textContent=kind==='risk'&&cards.length?'Нет направлений с прогнозом ниже плана.':'Нет направлений с прогнозом для сравнения.';
    };
    root.querySelectorAll('[data-fc2-filter]').forEach(b=>b.onclick=()=>filter(b.dataset.fc2Filter));
    const go=target=>{
      const el=document.getElementById(target);
      if(!el||!root.contains(el))return;
      if(el.hidden)filter('all');
      const hash=el.classList.contains('fc2-dir')?ns+'directions':target;
      choice.value=hash;
      nav.querySelectorAll('a').forEach(x=>{if(x.dataset.fc2Target===hash)x.setAttribute('aria-current','location');else x.removeAttribute('aria-current');});
      const heading=el.querySelector('h2,h3');
      if(heading) {heading.tabIndex=-1;heading.focus({preventScroll:true});}
      el.scrollIntoView({block:'start',behavior:'instant'});
    };
    root.querySelectorAll('[data-fc2-target]').forEach(a=>a.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button>0)return;
      e.preventDefault();go(a.dataset.fc2Target);
    });
    choice.onchange=()=>go(choice.value);
  }
  globalThis.ThemeForecast={model,render,bind};
})();
