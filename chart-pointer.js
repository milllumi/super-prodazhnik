/* One transient preview and one explicit pin. Report data stays in the chart. */
(function(root){
  'use strict';
  const d=document;
  const points='[data-tip]';
  const grouped='[data-chart-pointer],svg,.bars,.rp-sal,.rp-sbars,.rp-stack,.rp-list,.an-sbs,.an-kk,.stk,.dg-wd,.dg-reach,.dg-loss,.dg-trs,.wkb,.bchart,#sb-chart-days,.at-l,.bnc-w';
  const excluded='.cc-chart,[data-cc-owned],[data-nocap],.print,.dl-export';
  const tip=d.createElement('div'),announcement=d.createElement('div'),line=d.createElement('div');
  tip.id='tip';tip.className='chart-pointer-tooltip';tip.setAttribute('data-nocap','');tip.setAttribute('aria-hidden','true');
  line.className='chart-pointer-line';line.setAttribute('data-nocap','');line.setAttribute('aria-hidden','true');
  announcement.className='chart-pointer-sr';announcement.setAttribute('role','status');announcement.setAttribute('aria-live','polite');announcement.setAttribute('data-nocap','');
  d.body.append(tip,line,announcement);
  const title=d.createElement('b'),body=d.createElement('div'),locked=d.createElement('small');
  locked.textContent='Данные закреплены';tip.append(title,body,locked);
  let hover=null,pin=null,paintFrame=0,lastText='',focused=null,scrollCheck=false;
  let contextObserver=null,contextNodes=[];
  function inView(e){return e?.isConnected&&!e.closest('[hidden],[inert]')&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';}
  function valid(item){
    return !!item&&inView(item.element)&&item.group.isConnected&&item.group.contains(item.element)&&
      (item.key!=null||groupOf(item.element)===item.group)&&!!item.value();
  }
  function watchContext(item){
    const nodes=[];
    for(let n=item?.element;n;n=n.parentElement)nodes.push(n);
    if(nodes.length===contextNodes.length&&nodes.every((n,i)=>n===contextNodes[i]))return;
    contextObserver?.disconnect();contextObserver=null;contextNodes=nodes;
    if(!nodes.length)return;
    contextObserver=new MutationObserver(schedule);
    for(const n of nodes)contextObserver.observe(n,{childList:true,attributes:true,attributeFilter:['class','style','hidden','inert','open','data-tip']});
  }
  function groupOf(el){return el?.closest(grouped)||el?.closest('.card,.rp-dir,section')||el;}
  function pointOf(target){
    const e=target?.closest?.(points);
    if(!e||e.closest(excluded))return null;
    return e;
  }
  function isChart(e){return !!e?.closest(grouped);}
  function position(r){return {x:r.left+r.width/2,y:r.top+r.height/2};}
  function marks(scope){return [...(scope.matches(points)?[scope]:[]),...scope.querySelectorAll(points)].filter(el=>pointOf(el)===el&&groupOf(el)===scope&&inView(el));}
  function datum(el){
    const group=groupOf(el),r=el.getBoundingClientRect();
    return {element:el,group,rect:()=>el.getBoundingClientRect(),value:()=>el.getAttribute('data-tip')||'',cross:el.matches('.rp-hit,[data-chart-crosshair]'),...position(r)};
  }
  function same(a,b){return !!a&&!!b&&a.element===b.element&&(a.key??null)===(b.key??null);}
  function classes(item,name,toggle){item?.element.classList.toggle(name,toggle);}
  function setHover(next){
    if(!same(hover,next))classes(hover,'act',false);
    hover=next;
    if(!pin)classes(hover,'act',true);
    schedule();
  }
  function setPin(next){
    if(pin){
      classes(pin,'chart-pointer-pinned',false);classes(pin,'act',false);pin.group.classList.remove('chart-pointer-lock');pin.notify?.(false);
    }
    classes(hover,'act',false);hover=null;
    pin=next;
    tip.scrollTop=0;
    if(next){
      classes(next,'chart-pointer-pinned',true);classes(next,'act',true);next.group.classList.add('chart-pointer-lock');next.notify?.(true);
      announcement.textContent='Закреплено. '+next.value().replace(/\n/g,'. ')+'. Escape — снять фиксацию.';
    }else announcement.textContent='Фиксация снята';
    schedule();
  }
  function mount(item){
    const parent=item?.group.closest('dialog[open]')||d.body;
    if(tip.parentElement!==parent)parent.append(tip,line);
  }
  function setContent(raw,pinned){
    const text=raw+'\n'+pinned;
    if(text===lastText)return;
    lastText=text;
    const [head,...rest]=raw.split('\n').map(s=>s.trim()).filter(Boolean);
    title.textContent=head||'';
    const rows=rest.map(value=>{const el=d.createElement('span');el.textContent=value;return el;});
    body.replaceChildren(...rows);
    locked.hidden=!pinned;
    tip.scrollTop=0;
  }
  // Long pinned detail scrolls; transient hover remains transparent to input.
  function syncScroll(enabled){
    const active=tip.hasAttribute('data-scrollable');
    if(active===enabled)return;
    if(!enabled&&tip.contains(d.activeElement))d.activeElement.blur?.();
    tip.toggleAttribute('data-scrollable',enabled);
    tip.setAttribute('aria-hidden',String(!enabled));
    if(enabled){tip.tabIndex=0;tip.setAttribute('role','region');tip.setAttribute('aria-label','Закреплённые данные графика');}
    else{tip.removeAttribute('tabindex');tip.removeAttribute('role');tip.removeAttribute('aria-label');tip.scrollTop=0;}
  }
  function hideTip(){syncScroll(false);tip.classList.remove('on');line.hidden=true;}
  function draw(){
    paintFrame=0;
    // Scroll events can arrive after pointermove (e.g. scrollIntoView or a layout shift).
    // Revalidate the actual hit instead of discarding a still-hovered chart point.
    if(scrollCheck){
      scrollCheck=false;
      if(!pin&&hover?.source==='pointer'){
        const {x,y,group}=hover;
        const el=pointOf(d.elementFromPoint(x,y));
        if(el&&groupOf(el)===group&&inView(el)){
          if(el!==hover.element){classes(hover,'act',false);hover={...datum(el),x,y,source:'pointer'};classes(hover,'act',true);}
        }else{classes(hover,'act',false);hover=null;}
      }
    }
    let item=pin||hover;
    if(item&&!valid(item)){
      if(pin)setPin(null);else setHover(null);
      item=null;
    }
    watchContext(item);
    if(!item){
      hideTip();return;
    }
    const rect=item.rect();
    if(pin&&(!rect||rect.bottom<=0||rect.top>=innerHeight||rect.right<=0||rect.left>=innerWidth)){
      hideTip();return;
    }
    mount(item);setContent(item.value(),!!pin);tip.classList.add('on');
    syncScroll(!!pin&&tip.scrollHeight>tip.clientHeight+1);
    const box=tip.getBoundingClientRect(),point=pin?position(rect):item;
    const left=Math.max(8,Math.min(innerWidth-box.width-8,point.x+14+box.width>innerWidth-8?point.x-box.width-14:point.x+14));
    // Hover follows Y continuously; only the pinned tooltip uses a point-relative
    // above/below preference. Keep both modes within viewport bounds.
    const preferredTop=pin?(point.y+14+box.height>innerHeight-8?point.y-box.height-14:point.y+14):point.y-box.height/2;
    const top=Math.max(8,Math.min(innerHeight-box.height-8,preferredTop));
    tip.style.left=left+'px';tip.style.top=top+'px';
    line.hidden=!item.cross;
    if(item.cross){
      const gr=item.group.getBoundingClientRect();
      line.style.left=position(rect).x+'px';line.style.top=Math.max(0,gr.top,rect.top)+'px';
      line.style.height=Math.max(0,Math.min(innerHeight,gr.bottom,rect.bottom)-Math.max(0,gr.top,rect.top))+'px';
      line.classList.toggle('is-pinned',!!pin);
    }
  }
  line.hidden=true;
  const schedule=()=>{if(!paintFrame)paintFrame=requestAnimationFrame(draw);};
  function eventPoint(e){
    let el=pointOf(e.target);
    if(!el)return null;
    if(!isChart(el))return e.type==='pointermove'?el:null;
    return el;
  }
  d.addEventListener('pointermove',e=>{
    if(pin||e.pointerType==='touch')return;
    const el=eventPoint(e);
    if(el){const next=hover?.element===el?hover:datum(el);next.x=e.clientX;next.y=e.clientY;next.source='pointer';setHover(next);}
    else if(hover)setHover(null);
  },{passive:true});
  // Chart.js forwards clicks from the canvas; native form controls keep their own events.
  d.addEventListener('click',e=>{
    if(e.target instanceof HTMLCanvasElement||tip.hasAttribute('data-scrollable')&&tip.contains(e.target))return;
    const el=eventPoint(e);
    if(el){
      const next=datum(el);
      setPin(same(pin,next)?null:next);
    }else if(pin&&!e.target?.closest?.('[data-chart-copy-control],.xt,[data-cp-keep]'))setPin(null);
  },true);
  d.addEventListener('pointerleave',()=>{if(!pin&&hover)setHover(null);});
  d.addEventListener('scroll',()=>{if(pin)schedule();else if(hover?.source==='pointer'){scrollCheck=true;schedule();}else if(hover)setHover(null);},true);
  root.addEventListener('resize',schedule,{passive:true});
  d.addEventListener('focusin',e=>{
    if(pin)return;
    const el=pointOf(e.target),group=e.target?.matches?.('[data-chart-pointer-keyboard]')?e.target:null;
    const first=el||(group&&marks(group)[0]);
    if(first){focused=first;const next=datum(first);setHover(next);announcement.textContent=next.value().replace(/\n/g,'. ');}
  });
  d.addEventListener('focusout',e=>{if(!pin&&focused&&!groupOf(focused)?.contains(e.relatedTarget)){focused=null;setHover(null);}});
  d.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(pin){
        e.preventDefault();
        if(tip.contains(d.activeElement)){
          const target=pin.group.matches('[data-chart-pointer-keyboard],[tabindex="0"]')?pin.group:pin.element.matches('button,a,input,select,[tabindex="0"]')?pin.element:null;
          target?.focus({preventScroll:true});
        }
        setPin(null);
      }
      else if(hover)setHover(null);
      return;
    }
    if(e.altKey||e.ctrlKey||e.metaKey||!e.target?.matches?.('[data-chart-pointer-keyboard]'))return;
    const list=marks(e.target);if(!list.length)return;
    let i=Math.max(0,list.indexOf(focused));
    const steps={ArrowLeft:Math.max(0,i-1),ArrowRight:Math.min(list.length-1,i+1),Home:0,End:list.length-1};
    if(Object.hasOwn(steps,e.key)){
      e.preventDefault();focused=list[steps[e.key]];
      if(!pin){const next=datum(focused);setHover(next);announcement.textContent=next.value().replace(/\n/g,'. ');}
    }else if(e.key==='Enter'||e.key===' '){
      e.preventDefault();const next=datum(list[i]);setPin(same(pin,next)?null:next);
    }
  });
  // Only refresh keyboard entry points on actual graph changes; excludes bespoke CardsCharts.
  function enhance(root){
    if(root.nodeType!==1||root.closest(excluded))return;
    const scopes=new Set();
    if(root.matches(points)&&pointOf(root))scopes.add(groupOf(root));
    root.querySelectorAll(points).forEach(e=>{if(pointOf(e))scopes.add(groupOf(e));});
    for(const group of scopes){
      if(!group||group.matches('[data-chart-pointer-keyboard],canvas')||!group.matches(grouped)||
         group.querySelector('button,a,input,select,[tabindex="0"]'))continue;
      group.setAttribute('data-chart-pointer-keyboard','');
      if(!group.hasAttribute('tabindex'))group.tabIndex=0;
      group.setAttribute('aria-description','Стрелки для выбора. Enter закрепляет подсказку. Escape снимает фиксацию.');
    }
  }
  const app=d.querySelector('#app');
  if(app){
    enhance(app);
    new MutationObserver(records=>{
      for(const r of records)for(const e of r.addedNodes)enhance(e);
      if(pin||hover)schedule();
    }).observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','inert','data-tab']});
  }
  function external(type,item){
    if(type==='click'){
      if(item)setPin(same(pin,item)?null:item);
      else if(pin)setPin(null);
    }else if(!pin)setHover(item);
  }
  root.ChartPointer={
    external,
    pinnedFor:el=>valid(pin)&&(pin.group===el||el.contains(pin.element)),
    linesFor:el=>valid(pin)&&(pin.group===el||el.contains(pin.element))?pin.value().split('\n').filter(Boolean):null
  };
})(globalThis);
