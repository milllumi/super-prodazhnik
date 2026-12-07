/* Presentation only; attView/attPane remain the only analytics source. */
(() => {
  'use strict';
  const icon = {
    filter:'<path d="M4 6h16M7 12h10m-7 6h4"/>',
    box:'<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M4 10h16m-10 4h4"/>',
    check:'<path d="M6 4h12v16l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6"/>',
    jump:'<path d="M12 4v15m-5-5 5 5 5-5"/>'
  };
  const svg=k=>`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${icon[k]}</svg>`;
  const escape=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function title({scope='', filter='', summary='', selected=[]}={}){
    const labels={me:'Мои продажи',tt:'Мои салоны',all:'Все доступные салоны'};
    const count=selected.length;
    return `<header class="att-title"><div><p class="att-eyebrow">Рабочий стол${Object.hasOwn(labels,scope)?' / '+labels[scope]:''}</p><h1>Аттачмент</h1><p class="att-subtitle">Допродажи в чеках со смартфоном</p></div>
      ${filter?`<button type="button" class="att-control" data-att-filter-open aria-haspopup="dialog">${svg('filter')}Фильтры${count?`<b aria-label="Активных фильтров: ${count}">${count}</b>`:''}</button>`:''}</header>
      ${summary||count?`<p class="att-snapshot" role="status">${count?selected.map(escape).join(' · ')+' · ':''}${escape(summary)}</p>`:''}
      ${filter?`<dialog class="att-filter-dialog" data-att-filter-dialog aria-label="Фильтры аттачмента"><form><header><h2>Фильтры аттачмента</h2><button class="att-control" data-att-filter-close type="button" aria-label="Закрыть фильтры">×</button></header>${filter}<footer><button type="button" class="att-control" data-att-filter-clear>Сбросить</button><button type="submit" class="att-action">Применить</button></footer></form></dialog>`:''}`;
  }
  function metrics(m){
    const card=(key,label,value,unit,note)=>`<article class="att-metric" data-att-metric="${key}"><div><i>${svg(key==='pieces'?'box':'check')}</i><h2>${label}</h2></div><strong>${value}${unit?`<small>${unit}</small>`:''}</strong><p>${note}</p></article>`;
    return `<div class="card att-metrics" aria-label="Ключевые показатели">${card('pieces','Допы на телефон',m.per,m.per==='—'?'':'шт.',m.perNote)}${card('share','Доля чеков без допов',m.none,'',m.noneNote)}</div>`;
  }
  function layout({metricsHtml,list,groups,additional=[],detail,receipts}){
    return metricsHtml+
      (receipts?`<div class="att-next"><div><b>Перейти от цифр к чекам</b><p>Посмотрите состав и откуда взялась доля.</p></div><button type="button" class="att-action" data-att-jump>${svg('jump')}К чекам</button></div>`:'')+
      `<div class="att-workspace${receipts?'':' att-summary-only'}">${list}<div class="att-sidebar">${groups}${detail||''}</div></div><div class="att-extra">${additional.join('')}</div>`;
  }
  function bind(host,callbacks) {
    const report=host.querySelector('.att-renewed');
    if (!report || document.documentElement.dataset.design!=='renewed') return;
    const find=s=>report.querySelector(s), dialog=find('[data-att-filter-dialog]'), open=find('[data-att-filter-open]');
    if (dialog&&open) {
      const fields=['atWk','atPer','atSalon'].map(id=>dialog.querySelector('#'+id)).filter(Boolean);
      open.onclick=()=>{fields.forEach(s=>s.value=s.dataset.initialValue);dialog.showModal();};
      fields.forEach(s=>s.dataset.initialValue=s.value);
      dialog.querySelector('[data-att-filter-close]').onclick=()=>dialog.close();
      dialog.querySelector('[data-att-filter-clear]').onclick=()=>{fields.forEach(s=>s.value='');fields[0]?.focus();};
      dialog.querySelector('form').onsubmit=e=>{
        e.preventDefault();
        const values=Object.fromEntries(fields.map(s=>[s.id,s.value]));
        dialog.close();
        callbacks.apply(values);
        host.querySelector('[data-att-filter-open]')?.focus({preventScroll:true});
      };
    }
    const jump=find('[data-att-jump]'), receipts=find('[data-att-receipts]');
    if (jump&&receipts) jump.onclick=()=>{
      receipts.focus({preventScroll:true});
      receipts.scrollIntoView({block:'start',behavior:'instant'});
    };
    find('[data-att-tasks]')?.addEventListener('click',callbacks.tasks);
    const more=find('[data-att-more]');
    if (more) {
      const rows=Array.from(report.querySelectorAll('.at-cl .at-ck'));
      let limit=5;
      const paint=()=>{
        rows.forEach((element,i)=>element.hidden=i>=limit);
        more.hidden=rows.length<=limit;
        more.textContent='Показать ещё · '+Math.min(10,rows.length-limit);
      };
      more.onclick=()=>{
        const first=rows[limit];
        limit+=10;paint();
        if(first) first.querySelector('summary')?.focus({preventScroll:true});
      };
      paint();
    }
    report.querySelectorAll('[data-att-table]').forEach(frame=>{
      const table=frame.querySelector('table');
      const header=Array.from(table?.tHead?.rows[0]?.cells||[]);
      if (header.length<4) return;
      const selector=document.createElement('label');
      selector.className='att-mobile-select';
      const text=document.createElement('span');text.textContent='Показатель';
      const select=document.createElement('select');
      for (let i=2;i<header.length;i++){
        const option=document.createElement('option');
        option.value=String(i);option.textContent=header[i].textContent;select.append(option);
      }
      const show=()=>{
        const index=Number(select.value);
        Array.from(table.rows).forEach(row=>Array.from(row.cells).forEach((cell,i)=>{
          cell.classList.toggle('att-mobile-column-muted',i>1&&i!==index);
        }));
      };
      select.value=String(header.length-2);show();select.onchange=show;
      selector.append(text,select);frame.prepend(selector);
    });
  }
  globalThis.ThemeAttach={title,metrics,layout,bind};
})();
