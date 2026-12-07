/* Разбор ВМР: пояснение агрегата и задания по критериям. */
(function (root) {
  'use strict';
  const date = raw => {
    const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw||'');
    return m ? m[3]+'.'+m[2]+'.'+m[1] : 'Дата неизвестна';
  };
  const displayRead = raw => {
    const t = raw && new Date(raw);
    return t && Number.isFinite(+t) ? new Intl.DateTimeFormat('ru-RU', {
      dateStyle:'short', timeStyle:'short', timeZone:'Europe/Moscow'
    }).format(t)+' МСК' : 'время чтения неизвестно';
  };
  const pct = raw => {
    if (!Number.isFinite(raw)) return 'нет оценки';
    const f = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
    const label = f.format(raw);
    return raw < 80 && label === f.format(80) ? '&lt;80%' : label+'%';
  };
  const source = key => key==='manual' ? 'Ручные замеры' : 'ММБ';
  const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function explain(rows, criteria, period, meta) {
    const dates=[], counts={official:0,manual:0};
    for (const row of rows) {
      if (Object.hasOwn(counts,row.source)) counts[row.source]++;
      if (row.dt instanceof Date && Number.isFinite(+row.dt)) dates.push(row.dt.toISOString().slice(0,10));
    }
    dates.sort();
    const missed = criteria.filter(([key])=>key!=='12'&&key!=='6.3').map(([key,label])=>{
      let n=0, failed=0;
      for (const r of rows) { const a=(r.cr||{})[key]; if(a===0||a===1){ n++; if(a===0) failed++; } }
      return {label,n,failed};
    }).filter(x=>x.failed>0).sort((a,b)=>b.failed-a.failed || b.failed/b.n-a.failed/a.n);
    function summary(key) {
      const m = (meta||{})[key]||{};
      return source(key)+': '+(m.loaded ? (counts[key]+' из выборки; '+(m.at?'снимок прочитан '+displayRead(m.at):'время чтения неизвестно')+(m.truncated?' (неполная выгрузка)':'')) : 'источник недоступен');
    }
    return `<details class="vmr-explain"><summary>Из чего сложилась оценка?</summary>
      <p>Период: <strong>${escape(period)}</strong>${dates.length ? ' · Даты проверок: '+date(dates[0])+(dates[0]===dates.at(-1)?'':' – '+date(dates.at(-1))) : ''}.</p>
      ${rows.length ? '<p>Среднее по '+rows.length+' оценкам в текущей выборке.'+(rows.length>dates.length?' Без даты: '+(rows.length-dates.length)+'.':'')+'</p>' : '<p>Нет оценок для выбранных фильтров. Это не 0%.</p>'}
      <ul><li>${summary('official')}</li><li>${summary('manual')}</li></ul>
      <p class="sub">Время чтения снимка не означает время последнего изменения исходной таблицы.</p>
      <p><strong>Где чаще не выполнялись критерии</strong></p>
      ${missed.length ? '<ul>'+missed.slice(0,3).map(x=>'<li>'+escape(x.label)+': не выполнено в '+x.failed+' из '+x.n+' проверок с ответом</li>').join('')+'</ul>' : '<p>Нет отмеченных потерь по основным критериям.</p>'}
      <p class="sub">Пропуски не считаются потерей. Это частота невыполнения, а не вес критерия в формуле.</p></details>`;
  }
  function article(item, labels) {
    const a=escape(labels[item.criterion]||item.criterion);
    let next = '<p>Повторный замер пока не найден.</p>';
    if (item.next?.ambiguous) next='<p>На '+date(item.next.date)+' найдено несколько подходящих замеров; однозначного сравнения нет.</p>';
    else if (item.next) {
      const diff = (item.next.score-item.score).toFixed(2);
      const exact = item.next.score-item.score;
      const n = Number(diff)===0&&exact!==0 ? (exact>0?'+':'−')+'&lt;0,01' : new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2,signDisplay:'exceptZero'}).format(Number(diff));
      next=`<p>Следующий замер: <strong>${pct(item.next.score)}</strong> (${n} п.п.) · ${date(item.next.date)} · ${source(item.next.source)}.<br>
        Критерий: ${item.next.criterionAnswer===1?'выполнен':item.next.criterionAnswer===0?'снова не выполнен':'нет ответа'}.</p>`+
        (item.source!==item.next.source?'<p class="sub">Источники разные: способы расчёта ВМР могут отличаться.</p>':'');
    }
    return `<article class="vmr-action-item"><strong>${a}</strong><p>${escape(item.text)}</p>
      <p class="sub">${escape(item.person)} · ${escape(item.tt)}<br>Исходный замер: ${pct(item.score)} · ${date(item.baseDate)} · ${source(item.source)}</p>${next}</article>`;
  }
  function errorMessage(code) {
    return ({
      auth:'Сессия истекла. Войдите снова.',
      forbidden:'Этот замер недоступен для назначения.',
      already_assigned:'По этому критерию уже назначено действие. Закройте и откройте раздел снова.',
      bad_review:'Не удалось однозначно определить сотрудника или замер.',
      bad_criterion:'Действие можно назначить только по невыполненному критерию проверки ниже 80%.',
      bad_text:'Опишите действие (5–600 символов).',
      bad_request:'Сервер пока не поддерживает разбор ВМР.'
    })[code] || 'Не удалось загрузить данные. Попробуйте ещё раз.';
  }
  function mount(container, options) {
    if (!container) return;
    const review = options.review, title=review?'Действия по этому замеру':'Действия по ВМР';
    const panel=document.createElement('details');
    panel.className='vmr-explain vmr-actions'; panel.innerHTML=`<summary>${title}</summary><div data-workflow role="region" aria-label="${title}"></div>`;
    container.appendChild(panel);
    const body=panel.querySelector('[data-workflow]');
    let n=0;
    async function request(extra) {
      try { return await options.request(extra); } catch { return {error:'network'}; }
    }
    async function refresh() {
      const turn=++n;
      body.innerHTML=globalThis.SiteBootLoader?.wait?.('vmraction','Загружаем действия…')||'<p role="status">Загружаем действия…</p>';
      const state=await request({action:'vmr_coach_get',...(review?{review}:{})});
      if(!panel.isConnected||turn!==n||!options.valid()) return;
      if(state?.error || !Array.isArray(state?.items)){
        body.innerHTML='<p role="status">'+errorMessage(state?.error)+'</p><button type="button" class="chipb">Повторить</button>';
        body.querySelector('button').onclick=refresh; return;
      }
      const labels=options.labels;
      body.innerHTML=(state.items.length?state.items.map(i=>article(i,labels)).join(''):'<p>Назначенных действий пока нет.</p>')+
        (state.truncated?'<p class="sub">Показаны 100 последних действий.</p>':'')+
        (state.items.length?'<p class="sub">Сравнение с первым однозначным замером сотрудника в том же салоне после назначения. Для ММБ видна только дата, поэтому замеры за день назначения не сравниваются.</p>':'');
      const available=state.canAssign&&(state.criteria||[]).filter(k=>!state.items.some(i=>i.criterion===k));
      if(!available?.length){
        if(review&&options.manager&&!state.items.length) body.insertAdjacentHTML('beforeend','<p class="sub">Назначение доступно по невыполненному основному критерию замера ниже 80%, если сотрудник найден однозначно и салон в вашей зоне доступа.</p>');
        return;
      }
      const form=document.createElement('form'); form.className='vmr-action-form';
      form.innerHTML=`<label>Невыполненный критерий <select name="criterion">${available.map(k=>`<option value="${escape(k)}">${escape(labels[k]||k)}</option>`).join('')}</select></label>
        <label>Что сделать <textarea name="instruction" minlength="5" maxlength="600" rows="3" required placeholder="Например: отработать два возражения на планёрке"></textarea></label>
        <button type="submit" class="btn">Назначить действие</button><p role="status"></p>`;
      body.appendChild(form);
      form.onsubmit=async e=>{
        e.preventDefault();
        const note=form.querySelector('[role=status]'), submit=form.querySelector('button');
        const text=form.elements.instruction.value.trim();
        if(text.length<5){note.textContent=errorMessage('bad_text');return;}
        submit.disabled=true; note.textContent='Сохраняем…';
        const result=await request({action:'vmr_coach_assign',review,criterion:form.elements.criterion.value,text});
        if(!form.isConnected||turn!==n||!options.valid())return;
        if(!result?.ok){ note.textContent=errorMessage(result?.error); submit.disabled=false; return; }
        await refresh(); if(panel.isConnected&&options.valid()){ panel.querySelector('summary').focus(); body.insertAdjacentHTML('afterbegin','<p role="status">Действие назначено.</p>'); }
      };
    }
    panel.addEventListener('toggle',()=>{if(panel.open) refresh();});
  }
  const demo = new Map();
  function demoQuery(body, scope, possible, canAssign, base) {
    const ref = body.review ? JSON.stringify(body.review) : '';
    if (!demo.has(scope)) demo.set(scope,[]);
    const rows = demo.get(scope);
    if(body.action==='vmr_coach_get') return {items:ref?rows.filter(x=>x.ref===ref):rows.slice().reverse(),canAssign:canAssign&&possible.length>0,criteria:possible};
    if(!canAssign) return {error:'forbidden'};
    if(!possible.includes(body.criterion)) return {error:'bad_criterion'};
    const text=String(body.text||'').trim();
    if(text.length<5||text.length>600) return {error:'bad_text'};
    const existing = rows.find(x=>x.ref===ref&&x.criterion===body.criterion);
    if(existing) return existing.text===text?{ok:true,item:existing}:{error:'already_assigned'};
    const item={id:'demo-'+rows.length,ref,criterion:body.criterion,text,person:base.person,baseDate:base.date,source:base.source,tt:base.tt,score:base.score};
    rows.push(item); return {ok:true,item};
  }
  root.VMRWorkflow={explain,mount,demoQuery};
})(globalThis);
