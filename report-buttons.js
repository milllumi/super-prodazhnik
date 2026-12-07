/* Apply descriptive labels to the report's existing actions, not replacement handlers. */
(() => {
  const scope='#m-dl,#m-cards,#m-analytics,#m-reports,#m-forecast,#m-results,#m-days,#m-dayres';
  const actions={img:['Карточка','Копировать карточку целиком как изображение'],txt:['Текст','Копировать текст карточки'],xl:['Excel','Скачать таблицу в Excel']};
  function exportTools(tools){
    const card=tools.parentElement;
    if(!card?.closest(scope))return;
    if(!tools.matches('[data-rb-tools]')){
      tools.dataset.rbTools='';
      tools.classList.add('copy-card-toolbar');
      tools.setAttribute('role','group');tools.setAttribute('aria-label','Действия с карточкой');
      card.classList.add('copy-card-ready');
    }
    for(const button of tools.querySelectorAll('button[data-x]')){
      const label=actions[button.dataset.x]; if(!label||button.hasAttribute('data-rb-label'))continue;
      button.dataset.rbLabel='';
      button.classList.add('copy-card-action');
      button.title=label[1];button.setAttribute('aria-label',label[1]);
      let span=button.querySelector('.copy-card-label');
      if(!span){span=document.createElement('span');span.className='copy-card-label';span.setAttribute('aria-hidden','true');button.append(span);}
      span.textContent=label[0];
      button.querySelector('svg')?.setAttribute('aria-hidden','true');
    }
  }
  const glyphs={
    table:'M4 5h16v14H4zM4 10h16M9 10v9',
    bonus:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M10 17V7h3a2.5 2.5 0 0 1 0 5H8m0 2.5h8',
    shops:'M3 9h18l-3-5H6L3 9Zm1 0v11h16V9m-10 11v-6h4v6',
    people:'M11 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM2 19a5.5 5.5 0 0 1 11 0m3-14a3.5 3.5 0 0 1 0 7m0 3a5 5 0 0 1 5 4',
    chart:'M4 4v16h16M7 15l4-4 3 2 6-7m-4 0h4v4',
    sim:'M6 3h7l5 5v12H6zM9 11h6v5H9z'
  };
  function icon(key){
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(glyphs[key]||glyphs.table)+'"/></svg>';
  }
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
    const target=e.target.closest?.('#m-cards button[data-cpg],#m-reports button[data-rp],#m-dl button[data-dlv]:not([role="tab"])');
    if(!target||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const buttons=[...target.parentElement.querySelectorAll('button:not(:disabled)')];
    const i=buttons.indexOf(target);
    const j=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
    if(j===i||!buttons[j])return;
    e.preventDefault();
    // Cards synchronously rebuilds its group and uses current focus to restore it.
    buttons[j].focus({preventScroll:true});buttons[j].click();
  });
  globalThis.ReportButtons={exportTools,icon};
})();
