/* Apply descriptive labels to the report's existing actions, not replacement handlers. */
(() => {
  const actions={img:['Карточка','Копировать карточку целиком как изображение'],txt:['Текст','Копировать текст карточки'],xl:['Excel','Скачать таблицу в Excel']};
  function exportTools(tools){
    if(active&&!active.trigger.isConnected)close();
    const card=tools.parentElement;
    if(!card?.classList.contains('hx'))return;
    if(!tools.matches('[data-rb-tools]')){
      tools.dataset.rbTools='';
      tools.classList.add('copy-card-toolbar');
      tools.setAttribute('role','group');tools.setAttribute('aria-label','Действия с карточкой');
      card.classList.add('copy-card-ready');
      const heading=card.querySelector(':scope > :is(h1,h2,h3,.rp-dh,.rp-h,.rp-mh,.an4-cardhead,.eyebrow,header)');
      // Keep specialized dashboard grids untouched. Share the same compact rail everywhere.
      if(heading&&!card.closest('#m-dl')&&!card.matches('.rd-with-toolbar,.dl-prot,.tp-day-card,.an-risk,.an4-surface,.fc2-directions,.fc2-overview,.rc-panel,.rc-alert,.att-metrics')&&getComputedStyle(card).display==='block'){
        card.classList.add('rb-standard-card');heading.dataset.rbHeading='';
      }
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
    compact(tools);
  }
  const states=new WeakMap();
  let active=null, uid=0, lifecycle=null;
  const moreGlyph='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
  function close(state=active,restore=false){
    if(!state||active!==state)return;
    const {trigger,panel}=state;
    active=null;
    lifecycle?.disconnect();lifecycle=null;
    if(panel.hidePopover&&panel.matches(':popover-open'))panel.hidePopover();
    panel.hidden=true;trigger.setAttribute('aria-expanded','false');
    if(restore&&visibleControl(trigger))trigger.focus({preventScroll:true});
  }
  function visibleControl(el){
    return el.isConnected&&!el.matches(':disabled')&&!el.closest('[hidden],[inert]')&&
      !!el.getClientRects().length&&getComputedStyle(el).visibility==='visible';
  }
  function available(state){
    const {trigger,panel}=state;
    return visibleControl(trigger)&&panel.isConnected&&!panel.closest('[hidden],[inert]')&&
      (!panel.showPopover||panel.matches(':popover-open'))&&state.choices().length>0;
  }
  function watch(state){
    lifecycle?.disconnect();
    function ancestors(){
      const nodes=new Set();
      for(const start of [state.trigger,state.panel])for(let n=start;n;n=n.parentElement)nodes.add(n);
      return [...nodes];
    }
    const nodes=ancestors();
    const observer=new MutationObserver(()=>{
      if(active!==state)return;
      const current=ancestors();
      // A remount is a new menu context; don't leave a stale top-layer panel.
      if(!available(state)||current.length!==nodes.length||current.some((n,i)=>n!==nodes[i])){close(state);return;}
      position(state);
    });
    lifecycle=observer;
    for(const n of nodes)observer.observe(n,{childList:true,attributes:true,attributeFilter:['hidden','inert','disabled','class','style']});
    observer.observe(state.panel,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','disabled','inert','class','style']});
  }
  function position(state){
    const {trigger,panel}=state, viewport=window.visualViewport;
    const left=viewport?.offsetLeft||0, top=viewport?.offsetTop||0;
    const width=viewport?.width||document.documentElement.clientWidth, height=viewport?.height||innerHeight;
    const right=left+width, bottom=top+height, r=trigger.getBoundingClientRect();
    if(!available(state)||r.bottom<=top||r.top>=bottom||r.right<=left||r.left>=right){close(state);return false;}
    const pad=Math.min(8,width/4,height/4);
    const setStyle=(key,value)=>{if(panel.style[key]!==value)panel.style[key]=value;};
    setStyle('maxWidth',Math.max(0,width-2*pad)+'px');
    const below=Math.max(0,bottom-pad-r.bottom-5), above=Math.max(0,r.top-top-pad-5);
    const useTop=panel.scrollHeight>below&&above>below;
    const room=useTop?above:below;
    // At extreme zoom there may be no usable side of the anchor. Keep the
    // scrollable menu inside the visual viewport even if it overlaps the anchor.
    setStyle('maxHeight',Math.max(0,room<44?height-2*pad:room)+'px');
    setStyle('left',Math.max(left+pad,Math.min(right-panel.offsetWidth-pad,r.right-panel.offsetWidth))+'px');
    const proposed=useTop?r.top-panel.offsetHeight-5:r.bottom+5;
    setStyle('top',Math.max(top+pad,Math.min(bottom-pad-panel.offsetHeight,proposed))+'px');
    return true;
  }
  function focusChoice(state,item){
    if(!item)return;
    item.focus({preventScroll:true});
    const p=state.panel, r=p.getBoundingClientRect(), b=item.getBoundingClientRect();
    const top=r.top+p.clientTop, bottom=top+p.clientHeight;
    if(b.top<top)p.scrollTop+=b.top-top;
    else if(b.bottom>bottom)p.scrollTop+=b.bottom-bottom;
  }
  function register(trigger,panel,ready=()=>true){
    panel.classList.add('rb-overflow-panel');panel.setAttribute('popover','manual');panel.hidden=true;
    panel.setAttribute('role','group');if(!panel.hasAttribute('aria-label'))panel.setAttribute('aria-label','Дополнительные действия');
    trigger.classList.add('rb-more');
    if(!trigger.hasAttribute('aria-label'))trigger.setAttribute('aria-label','Другие действия');
    if(!trigger.title)trigger.title=trigger.getAttribute('aria-label');
    trigger.setAttribute('aria-controls',panel.id);trigger.setAttribute('aria-expanded','false');
    const state={trigger,panel}, candidates=()=>[...panel.querySelectorAll('button:not(:disabled):not([hidden])')];
    const choices=()=>candidates().filter(visibleControl);
    state.choices=choices;
    trigger.addEventListener('click',e=>{
      if(!ready()||!candidates().length)return;
      if(active===state){close(state,true);return;}
      close();active=state;panel.hidden=false;
      if(panel.showPopover){try{panel.showPopover();}catch(_){close(state);return;}}
      if(!position(state))return;
      trigger.setAttribute('aria-expanded','true');
      watch(state);
      if(e.detail===0)focusChoice(state,choices()[0]);
    });
    return state;
  }
  function prepareMenu(tools){
    let state=states.get(tools);
    if(state)return state;
    const panel=document.createElement('div'), trigger=document.createElement('button');
    panel.id='rb-overflow-'+(++uid);trigger.type='button';trigger.innerHTML=moreGlyph;
    tools.append(trigger,panel);state=register(trigger,panel);states.set(tools,state);
    return state;
  }
  function compact(tools){
    const state=states.get(tools);
    const selector=':is(button[data-x],.chart-copy-actions)';
    const actions=[...tools.children,...(state?[...state.panel.children]:[])].filter(n=>n.matches(selector));
    const ordered=actions.sort((a,b)=>rank(a)-rank(b));
    const primary=ordered.find(n=>!n.hidden);
    const menu=ordered.filter(n=>n!==primary);
    const plots=ordered.filter(n=>n.matches('.chart-copy-actions:not(.sd-copy-slot)')).length;
    for(const n of ordered){
      if(!n._chartTarget||n.matches('.sd-copy-slot'))continue;
      const label=n.querySelector('button > span');
      const caption=n===primary||plots<2?'График':n.dataset.rbChartName||'График';
      if(label&&label.textContent!==caption)label.textContent=caption;
    }
    const visibleMenu=menu.some(n=>!n.hidden);
    if(!state&&!menu.length){if(primary)primary.dataset.rbPrimary='';return;}
    const {trigger,panel}=state||prepareMenu(tools);
    if(primary&&primary.nextElementSibling!==trigger)tools.insertBefore(primary,trigger);
    for(const n of actions)n.toggleAttribute('data-rb-primary',n===primary);
    menu.forEach((n,i)=>{if(panel.children[i]!==n)panel.insertBefore(n,panel.children[i]||null);});
    trigger.hidden=!visibleMenu;
    if(active?.panel===panel&&(!visibleMenu||!trigger.getClientRects().length))close();
  }
  function rank(el){
    if(el.matches('.chart-copy-actions'))return el.matches('.sd-copy-slot')?1:0;
    return {img:2,txt:3,xl:4}[el.dataset.x]??5;
  }
  document.addEventListener('pointerdown',e=>{
    if(active&&!active.trigger.contains(e.target)&&!active.panel.contains(e.target))close();
  },true);
  document.addEventListener('click',e=>{
    if(active&&active.panel.contains(e.target)&&e.target.closest('button:not(:disabled)')){
      const state=active;queueMicrotask(()=>close(state,true));
    }
  },true);
  document.addEventListener('focusin',e=>{
    if(active&&!active.trigger.contains(e.target)&&!active.panel.contains(e.target))close();
  });
  document.addEventListener('keydown',e=>{
    if(!active)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(active,true);}
    if(active&&active.panel.contains(e.target)&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      const items=active.choices();if(!items.length)return;
      e.preventDefault();const i=items.indexOf(e.target);
      const n=e.key==='Home'?0:e.key==='End'?items.length-1:(i+items.length+(e.key==='ArrowDown'?1:-1))%items.length;
      focusChoice(active,items[n]);
    }
  },true);
  window.addEventListener('scroll',e=>{
    if(!active||(e.target instanceof Node&&active.panel.contains(e.target)))return;
    position(active);
  },true);
  const reposition=()=>{if(active)position(active);};
  window.addEventListener('resize',reposition);window.visualViewport?.addEventListener('resize',reposition);
  window.visualViewport?.addEventListener('scroll',reposition);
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
  globalThis.ReportButtons={icon,exportTools,compact,register,moreGlyph,closeOverflow:()=>close()};
})();
