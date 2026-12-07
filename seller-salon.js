/* Presentation only. Amounts and percentages are the existing pointRes fields. */
(() => {
  'use strict';
  function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);}
  const trimUnit=/(?:\s*[,(/·]\s*|\s+)(шт\s*\/\s*смартфон|руб(?:л(?:ей|я|ь))?\.?|₽|шт\.?|%|чел\.?)\s*\)?\s*$/iu;
  const groupName=s=>/^экономика$/i.test(s)?'Продажи':/^операторка/i.test(s)?'SIM и оператор':/^фокусное направление$/i.test(s)?'Приоритеты':s;
  function labelInfo(row){
    const raw=String(row.label??'').trim(), match=raw.match(trimUnit);
    const name=raw.replace(trimUnit,'').replace(/^АКС\+Услуги$/iu,'Аксессуары + услуги');
    const low=name.toLowerCase(), unitText=match?.[1].toLowerCase()||'';
    const share=row.unit==='pct'&&/доля/i.test(raw);
    const knownRub=['телефоны','аксессуары','услуги','аксессуары + услуги','страховки','кредитная выручка'];
    const knownCount=/^(сим|sim)(?:\s|$)|^м[н]п$|^шпд$|^актив\s+1[-–]15$|^кредитная заявка$|^комбо м$|^пл[её]нки$/iu;
    const unit=row.unit==='pct'?'%':row.unit==='ratio'?(/смартфон/i.test(raw)?'шт/смартфон':''):
      /^руб|₽/.test(unitText)||knownRub.includes(low)?'₽':/^шт/.test(unitText)||knownCount.test(low)?'шт':/^чел/.test(unitText)?'чел.':'';
    return {name:name||raw,unit,share};
  }
  function num(v){
    if(v===null||v===undefined||typeof v==='string'&&!v.trim())return null;
    if(typeof v==='number')return Number.isFinite(v)?v:null;
    const s=String(v).trim().replace(/[\s\u00a0\u202f]/g,'').replace(',','.');
    return /^-?\d+(?:\.\d+)?$/.test(s)?Number(s):null;
  }
  function render(r,fmt,warn,ok){
    const branch=r&&r.found;
    const shop=String(r?.label||r?.salon||'').replace(/^КЗН\s+/i,'').replace(/\s+(БЛН|МТС|Т2|МФ)$/i,'');
    if(!branch)return '<section class="card salon2-empty"><h1>Мой салон</h1><p>'+(shop?'Для салона «'+esc(shop)+'» не найден план в листе «План».':'Основной салон пока не определён. Проверьте график.')+'</p></section>';
    function cell(v,u,ratio){
      const n=num(v);
      if(v==null||v==='')return '—';
      if(n===null)return esc(v);
      const nfmt=fmt(n,ratio?2:u==='%'?1:0);
      return nfmt+(u==='%'?'%':u?'\u00a0'+u:'');
    }
    const pct=v=>{const n=num(v);if(n===null)return '—';const z=Math.round(n);return (n<warn&&z===warn?'менее '+warn:n<ok&&z===ok?'менее '+ok:fmt(n))+'%';};
    const pill=v=>{const n=num(v);return '<span class="salon2-status" data-level="'+(n===null?'na':n<warn?'low':n<ok?'near':'ok')+'">'+pct(v)+'</span>';};
    const labels=['План','Сделано','Остаток','План на день','Выполнено','Прогноз'];
    function metrics(row,extra){
      const {unit,share}=extra, ratio=row.unit==='ratio', tailUnit=share?'₽':unit;
      return [cell(row.plan,unit,ratio),cell(row.fact,unit,ratio),cell(row.rest,tailUnit,ratio),cell(row.perDay,tailUnit,ratio),pct(row.pct),pill(row.prog)];
    }
    const groups=(Array.isArray(r.blocks)?r.blocks:[]).filter(g=>Array.isArray(g.rows)&&g.rows.length);
    const tabs=groups.map((g,i)=>'<button role="tab" type="button" class="salon2-tab" id="salon2-tab-'+i+'" aria-controls="salon2-group-'+i+'" data-g="'+i+'" aria-selected="'+(i===0)+'" tabindex="'+(i===0?0:-1)+'">'+esc(groupName(g.title))+'</button>').join('');
    const sections=groups.map((g,i)=>{
      const entries=g.rows.map((row,j)=>{const a=labelInfo(row);return {row,key:i+'-'+j, name:esc(a.name), vals:metrics(row,a), prognosis:num(row.prog)};});
      const rank=entries.filter(v=>v.prognosis!==null&&v.prognosis<ok).sort((a,b)=>a.prognosis-b.prognosis);
      const attention=rank.map(x=>'<button type="button" data-focus-row="'+x.key+'"><span><b>'+x.name+'</b><small>До плана: '+x.vals[2]+'</small></span><span class="salon2-cue">'+x.vals[5]+'<i aria-hidden="true">→</i></span></button>').join('');
      const all=entries.map(x=>'<tr data-salon2-key="'+x.key+'"><th scope="row" tabindex="-1">'+x.name+'</th>'+x.vals.map((v,j)=>'<td>'+(j===1?'<b>'+v+'</b>':v)+'</td>').join('')+'</tr>').join('');
      const mobile=entries.map(x=>'<details data-salon2-key="'+x.key+'"><summary><b>'+x.name+'</b><span><small>Прогноз</small> '+x.vals[5]+' <i aria-hidden="true">›</i></span><span class="salon2-actual"><strong>'+x.vals[1]+'</strong> из '+x.vals[0]+'</span></summary><dl>'+x.vals.map((v,j)=>'<div><dt>'+labels[j]+'</dt><dd>'+v+'</dd></div>').join('')+'</dl></details>').join('');
      return '<section class="salon2-grid" role="tabpanel" id="salon2-group-'+i+'" aria-labelledby="salon2-tab-'+i+'" '+(i?'hidden':'')+'><aside class="card salon2-needs" aria-label="Что подтянуть"><h2>Что подтянуть</h2><p>Показатели с прогнозом ниже плана</p>'+(attention||'<p class="salon2-quiet">'+(entries.some(x=>x.prognosis!==null)?'Нет отстающих показателей с доступным прогнозом.':'Прогноз пока недоступен.')+'</p>')+'</aside><section class="card salon2-report"><header><h2>Показатели</h2><p>'+esc(String(g.title||'').startsWith('Операторка')?'Подключения · '+g.title:g.title==='Экономика'?'Продажи, услуги и кредитные заявки':g.title)+'</p></header><div class="tbl mtable salon2-table"><table class="pt-t"><thead><tr><th scope="col">Показатель</th>'+labels.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+all+'</tbody></table></div><div class="salon2-mobile">'+mobile+'</div></section></section>';
    }).join('');
    const date=r.date?String(r.date).slice(0,5):'—';
    return '<div class="salon2"><header class="card salon2-intro"><div><p>Рабочий стол / Мой салон</p><h1>'+esc(shop||'Мой салон')+'</h1><span>Ваш основной салон по графику</span></div><div><strong>'+esc(date)+'</strong><span>Данные на дату'+(r.daysPassed!=null&&r.daysTotal!=null?' · '+esc(fmt(r.daysPassed))+' из '+esc(fmt(r.daysTotal))+' дн.':'')+'</span></div></header>'
     +(r.noFact?'<p class="card salon2-alert" role="status">Факта по салону пока нет в KPI ОСС. Доступен только план.</p>':'')
     +(tabs?'<div role="tablist" class="salon2-tabs" aria-label="Блоки отчёта салона">'+tabs+'</div>'+sections:'<p class="card salon2-alert">Показатели пока не загружены.</p>')
     +'<details class="card salon2-help"><summary>Откуда данные</summary><p>Основной салон определяется по графику. План берётся из листа «План», факт — из KPI ОСС. Остаток, план на день, выполнение и прогноз берутся из действующего отчёта.</p></details></div>';
  }
  function syncTop(){
    const report=document.querySelector('#pointc .salon2'), header=document.querySelector('#app .top');
    if(report&&header)report.style.setProperty('--salon2-top',Math.ceil(header.getBoundingClientRect().height+5)+'px');
  }
  window.addEventListener('resize',syncTop,{passive:true});
  function bind(host,previous){
    if(!host||!host.querySelector('.salon2'))return;
    syncTop();
    const tabs=[...host.querySelectorAll('[data-g]')];
    const select=k=>tabs.forEach(t=>{const active=t.dataset.g===k;t.setAttribute('aria-selected',active);t.tabIndex=active?0:-1;host.querySelector('#'+t.getAttribute('aria-controls')).hidden=!active;});
    if(tabs.some(t=>t.dataset.g===previous))select(previous);
    tabs.forEach((t,i)=>{
      t.onclick=()=>select(t.dataset.g);
      t.onkeydown=e=>{
        const j=e.key==='Home'?0:e.key==='End'?tabs.length-1:e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:-1;
        if(j<0)return;e.preventDefault();select(tabs[j].dataset.g);tabs[j].focus();
      };
    });
    host.querySelectorAll('[data-focus-row]').forEach(b=>b.onclick=()=>{
      const key=b.dataset.focusRow;
      const row=[...host.querySelectorAll('[data-salon2-key]')].find(x=>x.dataset.salon2Key===key&&x.getClientRects().length);
      if(!row)return;
      if(row.tagName==='DETAILS')row.open=true;
      row.scrollIntoView({block:'start'});row.querySelector('summary,th')?.focus({preventScroll:true});
    });
  }
  window.ThemeSalon={render,bind,labelInfo};
})();
