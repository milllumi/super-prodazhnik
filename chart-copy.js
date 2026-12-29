/* Chart-only PNG sharing. This never serializes a report card or reads a data endpoint. */
(function(){
  'use strict';
  const ns='http://www.w3.org/2000/svg';
  const plots=[
    ['#sb-chart-body','Бонус по дням'],
    ['#m-analytics .an-sals','Вклад сотрудников'],
    ['#m-analytics .an-sims','Динамика групп SIM'],
    ['#m-analytics .an-sbs','Структура продаж SIM по салонам'],
    ['#m-analytics .an-kpis','High Bundle++ и Premium по салонам'],
    ['.fbar','План, факт и прогноз'],
    ['.rp-sbars','Структура по дням'],
    ['#m-reports .rp-sal,#m-cards .rp-sal','Вклад салонов'],
    ['.rp-stack','Состав показателя'],
    ['.dy-spark','Выполнение плана по дням'],
    ['.dg-wd','Результаты по дням недели'],
    ['.dg-reach','Достижимость плана'],
    ['.dg-loss','Потери по направлениям'],
    ['.dg-trs','Трафик и конверсия'],
    ['#m-attach .at-l,#attc .at-l','Аттачмент'],
    ['.bars','Динамика по дням'],
    ['[data-copy-chart-graphic]','Диаграмма']
  ];
  const vectors='svg[role="img"][viewBox],svg.rp-svg[viewBox],svg.an-svg[viewBox],svg.vm-svg[viewBox],svg.vm-donut[viewBox],canvas[role="img"]';
  const selectors=plots.map(row=>row[0]).concat(vectors).join(',');
  const mutationScope=selectors+',.hx,.card,.rp-mc,.fc2-dir,.xt,[data-copy-chart-period],[data-chart-copy-control],style,script';
  const buttons=new WeakMap();
  let controlId=0;
  const maxArea=10000000,maxSide=8192;
  const ignored='[data-chart-copy-control],[data-nocap],.rp-hit,.rp-tip,.chart-tooltip,script,style';
  const normalText=s=>String(s||'').replace(/\s+/gu,' ').trim();
  const isolated=el=>el instanceof HTMLCanvasElement||el instanceof SVGSVGElement;
  const seen=el=>el.isConnected&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0&&!el.closest('[hidden]');
  function label(el){
    const direct=normalText(el.getAttribute('aria-label')||el.dataset.copyChartGraphic||el.querySelector(':scope > title')?.textContent);
    return direct||plots.find(([selector])=>el.matches(selector))?.[1]||normalText(el.closest('section,.card,.rp-mc')?.querySelector('h2,h3,.rp-mh')?.textContent)||'Диаграмма';
  }
  const toolLabels={img:['Карточка','Копировать карточку целиком как картинку'],txt:['Текст','Копировать текст карточки'],xl:['Excel','Скачать таблицу в Excel']};
  function styleCardTools(el){
    const card=el.closest('.hx');
    const tools=card?.querySelector(':scope > .xt');
    if(!tools)return;
    card.classList.add('copy-card-ready');
    tools.classList.add('copy-card-toolbar');
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label','Действия с карточкой');
    [...tools.querySelectorAll('button[data-x]')].forEach(button=>{
      const text=toolLabels[button.dataset.x]; if(!text)return;
      if(!button.classList.contains('copy-card-action')){
        button.classList.add('copy-card-action');
        button.title=text[1];button.setAttribute('aria-label',text[1]);
        const caption=document.createElement('span');
        caption.className='copy-card-label';caption.textContent=text[0];caption.setAttribute('aria-hidden','true');
        button.append(caption);
        button.querySelector('svg')?.setAttribute('aria-hidden','true');
      }
    });
  }
  function anchor(el){
    // Chart.js resizes against its canvas parent; the copy control must not enter that parent.
    return el instanceof HTMLCanvasElement&&el.parentElement.classList.contains('cv')?el.parentElement:el;
  }
  // DL and standalone charts keep their own controls. Reparent only the
  // report families that present chart and card exports together.
  function actionRail(el){
    if(el.matches('#m-reports .sd-card[data-super-card] .cc-outlet-scroll'))return null;
    if(!el.closest('#m-cards,#m-reports,#m-analytics,#m-results,#m-days,#m-attach'))return null;
    return el.closest('.hx')?.querySelector(':scope > .xt[data-rb-tools]')||null;
  }
  function mount(){
    document.querySelectorAll('#app :is('+selectors+')').forEach(el=>{
      if(!seen(el)||el.closest('.print,.dl-export,[data-nocap]')||el.matches('#m-cards .cc-card .rp-sal'))return;
      if(el.parentElement.closest(plots.map(row=>row[0]).join(',')))return;
      if(!isolated(el)&&!el.querySelector('i,svg,canvas,.fb-fact,[data-day]'))return;
      styleCardTools(el);
      const prev=buttons.get(el);
      if(prev?.bar.isConnected){
        const rail=actionRail(el);
        if(rail&&!rail.contains(prev.bar)){
          prev.bar._chartTarget=el;prev.bar.dataset.rbChartName=label(el);
          if(!prev.bar.matches('.sd-copy-slot'))prev.bar.classList.add('cc-copy-slot');
          rail.prepend(prev.bar);globalThis.ReportButtons?.compact(rail);
        }
        return;
      }
      const bar=document.createElement('div'),button=document.createElement('button');
      bar.className='chart-copy-actions';bar.dataset.chartCopyId=String(++controlId);bar.setAttribute('data-chart-copy-control','');bar.setAttribute('data-nocap','');
      button.type='button';button.className='chart-copy-btn';button.setAttribute('aria-label','Скопировать диаграмму как PNG: '+label(el));
      button.title='Скопировать график, не всю карточку';
      button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="13" height="13" rx="2"/><path d="M10 15l2-3 2 2 4-4M4 16V5a1 1 0 0 1 1-1h11"/></svg><span>График</span>';
      button.addEventListener('click',event=>share(el,button,event));bar.append(button);
      const paired=actionRail(el);
      const salesOutlets=el.matches('#m-reports .sd-card .rp-sal')?el.closest('.cc-shops')?.querySelector('.sd-shops-head'):null;
      if(salesOutlets){
        button.querySelector('span').textContent='Салоны';
        button.title='Скопировать только разбивку по салонам';
        button.setAttribute('aria-label','Скопировать только разбивку по салонам как PNG');
        bar.classList.add('sd-copy-slot');bar._chartTarget=el;(paired||salesOutlets).append(bar);
      }
      else if(paired){
        bar.classList.add('cc-copy-slot');bar._chartTarget=el;bar.dataset.rbChartName=label(el);
        paired.prepend(bar);
      }
      else anchor(el).before(bar);
      buttons.set(el,{bar,button});
      controlVisibility(el,bar);
      if(paired)globalThis.ReportButtons?.compact(paired);
    });
    document.querySelectorAll('[data-chart-copy-control]').forEach(bar=>{
      const anchor=bar.nextElementSibling;
      const target=bar._chartTarget||(anchor?.matches(selectors)?anchor:anchor?.querySelector('canvas[role="img"]'));
      const rail=bar.closest('.xt[data-rb-tools]');
      if(!target?.isConnected||buttons.get(target)?.bar!==bar)bar.remove();
      else controlVisibility(target,bar);
      if(rail)globalThis.ReportButtons?.compact(rail);
    });
  }
  function controlVisibility(el,bar){
    const hidden=!seen(el)||getComputedStyle(el).visibility==='hidden';
    if(bar.hidden!==hidden)bar.hidden=hidden;
  }
  let pending=false,routeVersion=0;
  function refresh(){
    if(pending)return;
    pending=true;requestAnimationFrame(()=>{pending=false;mount();});
  }
  function relevantMutation(record){
    // Only skip text-child changes outside plot/card/rail/control context.
    // Structural and visibility changes remain the original full pass: even a
    // seemingly unrelated element can be a new chart, ancestor or action rail.
    if(record.type!=='childList')return true;
    const target=record.target;
    if(!(target instanceof Element)||!target.isConnected)return true;
    if([...record.addedNodes,...record.removedNodes].some(node=>node.nodeType!==Node.TEXT_NODE))return true;
    return !!(target.closest(mutationScope)||target.querySelector(mutationScope));
  }
  function observeChanges(records){
    // Do not restore an async keyboard action across route/session visibility changes,
    // even if the user/navigator returns to the same route before the copy completes.
    if(records.some(record=>record.type==='attributes'&&(
      record.attributeName==='data-tab'||record.attributeName==='hidden'&&record.target.id==='app')))routeVersion++;
    if(records.some(relevantMutation))refresh();
  }

  const svgStyles=['color','fill','fill-opacity','fill-rule','stroke','stroke-width','stroke-opacity','stroke-linecap','stroke-linejoin','stroke-dasharray',
    'stroke-dashoffset','stroke-miterlimit','opacity','stop-color','stop-opacity','font-family','font-size','font-weight','font-style',
    'letter-spacing','word-spacing','text-anchor','dominant-baseline','alignment-baseline','paint-order','visibility','display','vector-effect',
    'shape-rendering','clip-path','clip-rule','mask','filter','marker-start','marker-mid','marker-end','rx','ry'];
  function localUrl(value){
    return value.replace(/url\(["']?([^)"']+)["']?\)/gi,(_,ref)=>{
      const hash=ref.lastIndexOf('#'),base=hash>=0?ref.slice(0,hash):'';
      return hash>=0&&(!base||base===location.href.split('#')[0])?'url('+ref.slice(hash)+')':'none';
    });
  }
  function vectorClone(source,width,height){
    const clone=source.cloneNode(true),orig=[source,...source.querySelectorAll('*')],copies=[clone,...clone.querySelectorAll('*')];
    for(let i=0;i<orig.length;i++){
      const elem=orig[i],copy=copies[i];
      if(elem.matches(ignored)||elem.localName==='foreignObject'||elem.localName==='image'){
        copy.remove();continue;
      }
      for(const attr of [...copy.attributes]){
        if(/^on/i.test(attr.name))copy.removeAttribute(attr.name);
        if(/^(?:xlink:)?href$/i.test(attr.name)&&!/^#/.test(attr.value))copy.removeAttribute(attr.name);
      }
      const css=getComputedStyle(elem);
      copy.removeAttribute('style');
      svgStyles.forEach(key=>{
        const value=css.getPropertyValue(key);
        if(value)copy.style.setProperty(key,localUrl(value));
      });
      if(elem.style.transform)copy.style.transform=css.transform;
    }
    clone.setAttribute('width',String(width));clone.setAttribute('height',String(height));
    const box=source.viewBox.baseVal;
    if(!box.width||!box.height)clone.setAttribute('viewBox','0 0 '+width+' '+height);
    if(source.matches('[data-card-chart-copy]')&&box.width>0){
      // Image decoding can use fallback glyphs. Reserve disjoint slots at SVG scale.
      const fit=(key,lo,hi)=>{
        const labels=[...clone.querySelectorAll(key)];
        if(!labels.length)return;
        const css=getComputedStyle(source.querySelector(key)),g=document.createElement('canvas').getContext('2d');
        g.font=[css.fontStyle,css.fontWeight,css.fontSize,css.fontFamily].join(' ');
        const gap=4;
        for(let i=0;i<labels.length;i++){
          const item=labels[i], x=t=>number(t.getAttribute('x'))+number(t.getAttribute('dx'));
          const at=x(item), prev=labels[i-1],next=labels[i+1];
          const left=prev?(x(prev)+at)/2+gap:lo, right=next?(at+x(next))/2-gap:hi;
          const anchor=item.getAttribute('text-anchor')||item.style.textAnchor||'start';
          const available=Math.max(0,anchor==='middle'?2*Math.min(at-left,right-at):anchor==='end'?at-left:right-at);
          const advance=Math.max(g.measureText(item.textContent).width,item.textContent.length*number(css.fontSize)*.62);
          if(available<9){item.remove();continue;}
          if(advance>available){item.setAttribute('textLength',String(available));item.setAttribute('lengthAdjust','spacingAndGlyphs');}
        }
      };
      fit('.cc-x',box.x+2,box.x+box.width-2);
    }
    return clone;
  }
  function transparent(color){return !color||color==='transparent'||/^(?:rgba\([^)]*,\s*0\s*\)|color\([^)]*\/\s*0\s*\))$/.test(color)}
  function number(value){return Number.parseFloat(value)||0}
  function dimensions(el){
    const rect=el.getBoundingClientRect();
    let w=Math.max(1,Math.ceil(rect.width)),h=Math.max(1,Math.ceil(rect.height));
    if(el instanceof SVGSVGElement&&el.viewBox.baseVal.width>0){
      const size=el.viewBox.baseVal;w=Math.ceil(Math.max(w,size.width));h=Math.ceil(w*size.height/size.width);
    }else if(!isolated(el)){
      w=Math.max(w,Math.ceil(el.scrollWidth));h=Math.max(h,Math.ceil(el.scrollHeight));
    }
    return {rect,w,h};
  }
  function fill(color,g){
    g.fillStyle='rgba(0,0,0,0)';g.fillStyle=color;
  }
  function rect(g,b,style){
    if(b.width<=0||b.height<=0)return;
    let color=style.backgroundColor;
    if(transparent(color)&&style.backgroundImage!=='none'){
      const colors=style.backgroundImage.match(/rgba?\([^()]*\)|color\([^()]*\)|#[\da-f]{3,8}(?![\da-f])/gi);
      if(colors?.length){
        const shade=g.createLinearGradient(0,b.y,0,b.y+b.height);
        for(let i=0;i<colors.length;i++){try{shade.addColorStop(i/Math.max(1,colors.length-1),colors[i]);}catch(_){}}
        color=shade;
      }
    }
    if(typeof color==='string'&&transparent(color))return;
    if(typeof color==='string')fill(color,g);else g.fillStyle=color;
    const r=Math.max(0,Math.min(number(style.borderTopLeftRadius),b.width/2,b.height/2));
    if(r>0&&g.roundRect){g.beginPath();g.roundRect(b.x,b.y,b.width,b.height,r);g.fill();}
    else g.fillRect(b.x,b.y,b.width,b.height);
  }
  function drawText(g,node,style,origin,fitText=false){
    const value=node.textContent;
    if(!value.trim()||style.fontSize==='0px')return;
    const range=document.createRange(), spans=[];
    const words=value.matchAll(/\S+/gu);
    for(const word of words){
      range.setStart(node,word.index);range.setEnd(node,word.index+word[0].length);
      const boxes=[...range.getClientRects()];
      if(!fitText){for(const b of boxes)if(b.width>0&&b.height>0)spans.push([b,word[0]]);continue;}
      if(boxes.length<=1){
        const b=boxes[0];if(b?.width>0&&b.height>0)spans.push([b,word[0]]);
        continue;
      }
      // A wrapped word produces one rect per line. Draw just its characters on that line.
      let part='',at=word.index,last=null;
      for(const char of word[0]){
        range.setStart(node,at);range.setEnd(node,at+=char.length);
        const b=range.getBoundingClientRect();
        if(!(b.width>0&&b.height>0))continue;
        if(last&&Math.abs(last.top-b.top)>1){spans.push([last,part]);part='';last=null;}
        last=last?{left:last.left,top:last.top,width:b.right-last.left,right:b.right,height:Math.max(last.height,b.height)}:b;
        part+=char;
      }
      if(last&&part)spans.push([last,part]);
    }
    const size=number(style.fontSize)||12;
    g.font=[style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
    g.textBaseline='alphabetic';fill(style.color,g);
    for(const [b,t] of spans){
      const m=g.measureText(t);
      const ascent=m.fontBoundingBoxAscent||size*.8, descent=m.fontBoundingBoxDescent||size*.2;
      const x=b.left-origin.left,y=b.top-origin.top+(b.height-ascent-descent)/2+ascent;
      if(fitText)g.fillText(t,x,y,b.width);else g.fillText(t,x,y);
    }
  }
  function vectorImage(svg,w,h){
    const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(vectorClone(svg,w,h)));
    return new Promise((resolve,reject)=>{
      const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('SVG'));im.src=src;
    });
  }
  async function paintHTML(element,g,origin,fitText=false){
    // Repaint visual primitives from the plot only, directly to Canvas. No foreignObject dependency on iOS.
    async function walk(el){
      if(el.matches(ignored)||el.hidden||fitText&&el.matches('.cc-sr,.sr-only,[data-cc-export]'))return;
      const css=getComputedStyle(el);
      if(css.visibility==='hidden'||css.display==='none'||number(css.opacity)===0)return;
      const r=el.getBoundingClientRect(),b={x:r.left-origin.left,y:r.top-origin.top,width:r.width,height:r.height};
      if(isolated(el)&&r.width>0&&r.height>0){
        const object=el instanceof SVGSVGElement?await vectorImage(el,Math.ceil(r.width),Math.ceil(r.height)):el;
        g.drawImage(object,b.x,b.y,b.width,b.height);return;
      }
      g.save();g.globalAlpha*=Number(css.opacity)||1;
      rect(g,b,css);
      if(fitText&&el.matches('.cc-key')){
        const dot=getComputedStyle(el,'::before'),w=number(dot.width),h=Math.max(number(dot.height),number(dot.borderTopWidth));
        const y=b.y+(b.height-h)/2;
        if(w>0&&h>0){
          if(dot.backgroundImage!=='none'||number(dot.borderTopWidth)>0){
            fill(css.getPropertyValue(el.matches('.cc-key-plan')?'--cc-plan-color':'--cc-trend-color'),g);
            for(let x=0;x<w;x+=5)g.fillRect(b.x+x,y,Math.min(3,w-x),h);
          }else if(!transparent(dot.backgroundColor)){fill(dot.backgroundColor,g);g.fillRect(b.x,y,w,h);}
        }
      }
      for(const [name,x,y,w,h] of [
        ['top',b.x,b.y,b.width,number(css.borderTopWidth)],['bottom',b.x,b.y+b.height-number(css.borderBottomWidth),b.width,number(css.borderBottomWidth)],
        ['left',b.x,b.y,number(css.borderLeftWidth),b.height],['right',b.x+b.width-number(css.borderRightWidth),b.y,number(css.borderRightWidth),b.height]
      ]){
        if(w>0&&h>0){fill(css.getPropertyValue('border-'+name+'-color'),g);g.fillRect(x,y,w,h);}
      }
      for(const node of el.childNodes){
        if(fitText&&el.matches('details:not([open])')&&node.nodeName!=='SUMMARY')continue;
        if(node.nodeType===Node.ELEMENT_NODE)await walk(node);
        else if(node.nodeType===Node.TEXT_NODE)drawText(g,node,css,origin,fitText);
      }
      g.restore();
    }
    await walk(element);
  }
  function backingColor(el,g,w,h){
    const page=getComputedStyle(document.body),base=page.colorScheme==='dark'?'#171a20':'#fff';
    g.fillStyle=base;g.fillRect(0,0,w,h);
    const layers=[];
    for(let it=el;it&&it!==document.body;it=it.parentElement){
      const color=getComputedStyle(it).backgroundColor;
      if(!transparent(color))layers.unshift(color);
      if(it.matches('.card,#workMain'))break;
    }
    layers.forEach(color=>{fill(color,g);g.fillRect(0,0,w,h);});
  }
  function staffRows(el){
    const table=el.querySelector('table.an4-people');
    return table?Array.from(table.querySelectorAll('tbody tr')).map(tr=>{
      const th=tr.querySelector('th[scope="row"]'),cell=tr.querySelector('.an4-share');
      const labels=th?Array.from(th.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join(' '):'';
      const bar=cell?.querySelector('i'),mark=cell?.querySelector('u');
      return {name:normalText(labels || th?.textContent),text:normalText(cell?.querySelector('b')?.textContent),bar,mark};
    }).filter(row=>row.name&&row.bar):null;
  }
  function paintStaff(el,list,g,w,h){
    const style=getComputedStyle(el), ink=style.getPropertyValue('--text')||'#202124', faint=style.getPropertyValue('--track')||'#e4e6ec';
    const nameWidth=Math.floor(w*.4), qty=52, first=40, rowHeight=26;
    g.font='700 14px '+style.fontFamily;g.fillStyle=ink;g.textBaseline='middle';
    g.fillText('Доля сотрудника в факте своего салона',6,11,w-12);
    g.font='12px '+style.fontFamily;g.fillText('Полоса: доля · отметка: равная доля',6,28,w-12);
    list.forEach((v,i)=>{
      const mid=first+i*rowHeight+rowHeight/2, bx=nameWidth+5, bw=w-bx-qty-5;
      g.font='13px '+style.fontFamily;g.fillStyle=ink;g.fillText(v.name,6,mid,nameWidth-4);
      fill(faint,g);g.fillRect(bx,mid-4,bw,8);
      fill(getComputedStyle(v.bar).backgroundColor,g);
      g.fillRect(bx,mid-4,bw*Math.max(0,Math.min(1,number(v.bar.style.width)/100)),8);
      if(v.mark){
        fill(getComputedStyle(v.mark).backgroundColor,g);
        g.fillRect(bx+bw*Math.max(0,Math.min(1,number(v.mark.style.left)/100))-1,mid-6,2,12);
      }
      g.fillStyle=ink;g.textAlign='right';g.fillText(v.text,w-4,mid,qty-4);g.textAlign='left';
    });
  }
  function graphContext(el){
    const group=el.closest('.card,.rp-mc,.fc2-dir,section,#workMain');
    const explicit=normalText(el.getAttribute('aria-label')||el.dataset.copyChartGraphic||el.querySelector(':scope > title')?.textContent);
    const heading=normalText(group?.querySelector('h2,h3,.rp-mh')?.textContent);
    const title=el.matches('#m-reports .sd-card .rp-sal')?'Разбивка по салонам':explicit||heading||label(el);
    const period=normalText(el.closest('[data-copy-chart-period]')?.dataset.copyChartPeriod);
    let recent=el.querySelector('[data-chart-last]:not(.chart-last-empty)');
    // The summary belongs to the graph only if it is directly before that plot,
    // with an optional legend or the copy control between them.
    for(let n=el;!recent&&n&&n!==group&&n!==document.body;n=n.parentElement){
      let prev=n.previousElementSibling;
      while(prev?.matches('.chart-copy-actions,.an-legend,.rp-cl,.legend,.chart-last-empty'))prev=prev.previousElementSibling;
      if(prev?.matches('[data-chart-last]:not(.chart-last-empty)'))recent=prev;
    }
    const rows=[];
    const pinned=globalThis.ChartPointer?.linesFor?.(el);
    if(pinned?.length){rows.push('Период: '+normalText(pinned[0]),...pinned.slice(1).map(normalText));}
    else if(el.matches('svg[data-card-chart-copy]')&&el.dataset.ccDate){
      rows.push('Дата: '+normalText(el.dataset.ccDate));
      rows.push((el.dataset.ccPlan?'План: '+normalText(el.dataset.ccPlan)+' · ':'')+'Факт: '+normalText(el.dataset.ccFact));
      if(el.querySelector('.cc-trend-line'))rows.push('Тренд: скользящее среднее до 3 известных дней');
    }else if(el.matches('#m-reports .sd-card .rp-sal')){
      const caption=normalText(el.closest('.cc-shops')?.querySelector('.cc-shop-caption,[data-cc-shop-date]')?.textContent);
      if(caption)rows.push(caption);
    }else if(recent&&seen(recent)){
      const date=normalText(recent.querySelector('.chart-last-date b')?.textContent);
      if(date)rows.push((normalText(recent.querySelector('[data-cc-caption]')?.textContent)||'Последний день')+': '+date);
      for(const row of recent.querySelectorAll('.chart-last-pair')){
        const name=row.querySelector('dt:not(.chart-last-sr)');
        const plan=normalText(row.querySelector('.chart-last-plan b')?.textContent);
        const fact=normalText(row.querySelector('.chart-last-fact b')?.textContent);
        if(plan||fact)rows.push((name?normalText(name.textContent)+' · ':'')+(!plan&&recent.matches('.cc-readout-solo')?'Факт: '+fact:'План: '+(plan||'—')+' · Факт: '+(fact||'—')));
      }
    }else if(period)rows.push(period);
    return {title,rows};
  }
  function contextLines(g,context,font,width){
    const out=[];
    const wrap=(text,style,step)=>{
      g.font=style;
      let part='';
      for(const word of text.split(' ')){
        if(!word)continue;
        if(part&&g.measureText(part+' '+word).width>width){
          out.push({text:part,style,step});part='';
        }
        part=part?part+' '+word:word;
      }
      if(part)out.push({text:part,style,step});
    };
    wrap(context.title,'700 16px '+font,21);
    context.rows.forEach(text=>wrap(text,'500 12px '+font,16));
    return out;
  }
  async function png(el){
    if(!seen(el))throw new Error('hidden');
    const native=dimensions(el),staff=staffRows(el);
    const w=staff?Math.max(420,native.w):native.w,h=staff?44+staff.length*26:native.h,origin=native.rect;
    const pad=8,tw=w+pad*2, style=getComputedStyle(el);
    // Keep typography at natural plot scale before setting pixel dimensions.
    const measure=document.createElement('canvas').getContext('2d');
    if(!measure)throw new Error('canvas');
    const lines=contextLines(measure,graphContext(el),style.fontFamily,w);
    const contextHeight=lines.reduce((n,line)=>n+line.step,0)+8;
    const th=h+pad*2+contextHeight;
    const scale=Math.min(2,Math.sqrt(maxArea/(tw*th)),maxSide/Math.max(tw,th));
    const cv=document.createElement('canvas');
    cv.width=Math.max(1,Math.floor(tw*scale));cv.height=Math.max(1,Math.floor(th*scale));
    const g=cv.getContext('2d');if(!g)throw new Error('canvas');
    g.scale(cv.width/tw,cv.height/th);
    backingColor(el,g,tw,th);g.translate(pad,pad);
    g.textBaseline='top';
    let lineY=0;
    for(const line of lines){
      g.font=line.style;fill(style.color,g);g.fillText(line.text,0,lineY,w);lineY+=line.step;
    }
    g.translate(0,contextHeight);
    if(staff)paintStaff(el,staff,g,w,h);
    else if(el instanceof SVGSVGElement)g.drawImage(await vectorImage(el,w,h),0,0,w,h);
    else if(el instanceof HTMLCanvasElement)g.drawImage(el,0,0,w,h);
    else await paintHTML(el,g,origin,el.matches('.cc-outlet-scroll'));
    return await new Promise((resolve,reject)=>cv.toBlob(b=>b&&b.size?resolve(b):reject(new Error('png')),'image/png'));
  }
  function superCardPng(card){
    // Use fixed canvas layers measured on the live card, never a cloned CSS grid reflow.
    const rect=card.getBoundingClientRect(), footer=card.querySelector(':scope > .xt')?.getBoundingClientRect();
    const outlet=card.querySelector('details[open] .cc-outlet-scroll');
    const over=outlet?Math.max(0,outlet.scrollWidth-outlet.clientWidth):0;
    const w=Math.ceil(rect.width+over),h=Math.ceil(Math.min(rect.height,footer?footer.top-rect.top+2:rect.height));
    const scale=Math.min(2,Math.sqrt(maxArea/(w*h)),maxSide/Math.max(w,h));
    const cv=document.createElement('canvas');cv.width=Math.max(1,Math.floor(w*scale));cv.height=Math.max(1,Math.floor(h*scale));
    const g=cv.getContext('2d');g.scale(cv.width/w,cv.height/h);
    const radius=Math.min(number(getComputedStyle(card).borderTopLeftRadius),w/2,h/2);
    if(radius>0&&g.roundRect){g.beginPath();g.roundRect(0,0,w,h,radius);g.clip();}
    backingColor(card,g,w,h);
    return paintHTML(card,g,rect,true).then(()=>new Promise((resolve,reject)=>cv.toBlob(b=>b?.size?resolve(b):reject(new Error('png')),'image/png')));
  }
  globalThis.SuperCardImage=Object.freeze({png:superCardPng});
  function feedback(message){
    if(typeof globalThis.xToast==='function'){globalThis.xToast(message);return;}
    let note=document.querySelector('#chartCopyStatus');
    if(!note){note=document.createElement('div');note.id='chartCopyStatus';note.setAttribute('role','status');document.body.append(note);}
    note.textContent=message;
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  function directKeyboardFocus(el,button,event){
    // Overflow has its own return target (ReportButtons), and pointer users keep
    // the original behavior. A disabled focused button may temporarily lose focus.
    if(event?.detail!==0||document.activeElement!==button||button.closest('.rb-overflow-panel'))return null;
    const app=document.getElementById('app'),bar=buttons.get(el)?.bar;
    if(!app||!bar||!app.contains(el)||!app.contains(button)||!bar.contains(button))return null;
    const route=app.querySelector('#wrap')||app,tab=route.getAttribute('data-tab'),version=routeVersion;
    const plotParent=el.parentElement,barParent=bar.parentElement;
    let moved=false;
    const cancel=()=>{moved=true;};
    const onFocus=event=>{
      if(event.target!==button&&event.target!==document.body&&event.target!==document.documentElement)cancel();
    };
    const onVisibility=()=>{if(document.visibilityState==='hidden')cancel();};
    document.addEventListener('focusin',onFocus,true);
    document.addEventListener('pointerdown',cancel,true);
    document.addEventListener('keydown',cancel,true);
    document.addEventListener('visibilitychange',onVisibility);
    addEventListener('blur',cancel);
    return ()=>{
      document.removeEventListener('focusin',onFocus,true);
      document.removeEventListener('pointerdown',cancel,true);
      document.removeEventListener('keydown',cancel,true);
      document.removeEventListener('visibilitychange',onVisibility);
      removeEventListener('blur',cancel);
      const active=document.activeElement;
      if(moved||active&&active!==document.body&&active!==document.documentElement)return;
      if(document.getElementById('app')!==app||route!==(app.querySelector('#wrap')||app)||routeVersion!==version||tab!==route.getAttribute('data-tab')||
        !app.contains(el)||!app.contains(button)||buttons.get(el)?.bar!==bar||!bar.contains(button)||
        el.parentElement!==plotParent||bar.parentElement!==barParent||button.disabled||
        button.closest('.rb-overflow-panel,[inert]')||el.closest('[inert]')||
        !seen(el)||!seen(button)||getComputedStyle(el).visibility!=='visible'||getComputedStyle(button).visibility!=='visible'||
        document.visibilityState==='hidden'||!document.hasFocus())return;
      try{button.focus({preventScroll:true});}catch(_){} // Accessibility cleanup cannot change the copy result.
    };
  }
  async function share(el,button,event){
    if(button.disabled||!seen(el))return;
    const restoreFocus=directKeyboardFocus(el,button,event);
    button.disabled=true;button.setAttribute('aria-busy','true');
    const result=png(el);
    result.catch(()=>{});
    // Keep write() on the click call stack; WebKit requires transient activation.
    try{
      if(navigator.clipboard?.write&&typeof ClipboardItem==='function'){
        await navigator.clipboard.write([new ClipboardItem({'image/png':result})]);
        feedback('Диаграмма скопирована');return;
      }
      const content=await result;
      download(content,(label(el).replace(/[\\/:*?"<>|]+/g,' ').slice(0,65)||'Диаграмма')+'.png');
      feedback('Диаграмма скачана как PNG');
    }catch{
      try{
        const content=await result;
        download(content,(label(el).replace(/[\\/:*?"<>|]+/g,' ').slice(0,65)||'Диаграмма')+'.png');
        feedback('Диаграмма скачана как PNG');
      }catch{feedback('Не удалось сохранить диаграмму');}
    }finally{button.disabled=false;button.removeAttribute('aria-busy');restoreFocus?.();}
  }
  function init(){
    const app=document.getElementById('app');if(!app)return;
    new MutationObserver(observeChanges).observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-tab','open']});
    document.addEventListener('app-chart-palette-change',refresh);
    addEventListener('resize',refresh,{passive:true});
    refresh();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
