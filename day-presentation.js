/* Approved "Итоги дня" presentation. A single direction at a time; no mixed units. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.DayPresentation=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
  'use strict';
  const G={
    critical:['Сильное отставание','↓'],watch:['Ниже плана','↓'],met:['План выполнен','✓'],
    'no-plan':['Нет плана','—'],'no-data':['Нет данных','—']
  };
  const n=(v,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(v);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const keys=['phones','acc','serv','sim','ins'];
  const labels={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки'};
  const raw=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
  const display=(v,unit)=>v===null?'—':n(v)+' '+unit;
  const delta=(v,unit)=>v===null?'—':(v<0?'−':v>0?'+':'')+n(Math.abs(v))+' '+unit;
  const stamp=/^\d{2}\.\d{2}\.\d{4}$/;
  function grade(f,p){
    if(raw(f)===null)return {key:'no-data',pct:null};
    if(raw(p)===null||p<=0)return {key:'no-plan',pct:null};
    const pct=f/p*100;
    return {key:pct<85?'critical':pct<100?'watch':'met',pct};
  }
  function showPct(r){
    if(r.pct===null)return '—';
    const limit=r.key==='critical'?85:r.key==='watch'?100:null;
    if(limit!==null&&Math.round(r.pct)>=limit){
      const fine=Math.round(r.pct*10)/10;
      return fine>=limit?'&lt;'+limit+'%':n(fine,1)+'%';
    }
    return n(r.pct)+'%';
  }
  const chip=r=>`<span class="dy-grade" data-grade="${r.key}"><span aria-hidden="true">${G[r.key][1]}</span> ${G[r.key][0]}</span>`;
  function options(sal,plan){
    const dates=[...new Set(sal.flatMap(s=>(s.dirs||[]).flatMap(x=>(x.days||[]).filter(z=>raw(z.v)!==null&&stamp.test(String(z.d))).map(z=>z.d))))];
    dates.sort((a,b)=>a.slice(6).localeCompare(b.slice(6))||a.slice(3,5).localeCompare(b.slice(3,5))||a.slice(0,2).localeCompare(b.slice(0,2)));
    if(!plan)return dates.slice(-12).reverse();
    if(!dates.length)return [];
    const last=dates.at(-1),d=Number(last.slice(0,2)),m=Number(last.slice(3,5)),y=Number(last.slice(6));
    const next=d<new Date(y,m,0).getDate()?String(d+1).padStart(2,'0')+last.slice(2):null;
    return dates.slice(-9).concat(next?[next]:[]).reverse();
  }
  function build(sal,state,planOf){
    const dirs=keys.filter(k=>sal.some(s=>(s.dirs||[]).some(x=>x.key===k)));
    const data=sal.filter(s=>!state.salon||s.name===state.salon), plan=state.mode==='plan', month=state.mode==='month', date=state.date;
    const metric=dirs.includes(state.metric)?state.metric:dirs[0];
    const get=(s,k)=>{
      const x=(s.dirs||[]).find(z=>z.key===k);
      if(!x||!month&&!date)return {plan:null,fact:null,rem:null,gap:null,rating:grade(null,null)};
      const calc=month?null:planOf(x,date);
      const target=month?raw(x.plan):raw(calc.day);
      const dayRows=(x.days||[]).filter(z=>z.d===date);
      const rawDay=dayRows.length===1?dayRows[0]:null;
      const rem=plan?raw(calc.rem):null;
      const actual=plan?null:month?raw(x.fact):raw(rawDay?.v);
      return {plan:target,fact:actual,rem,gap:actual===null||target===null||target<=0?null:actual-target,rating:grade(actual,target)};
    };
    const rows=data.map(s=>({name:s.name,values:Object.fromEntries(dirs.map(k=>[k,get(s,k)]))}));
    const totalFor=f=>{
      const vals=rows.map(r=>r.values[metric]?.[f]).filter(x=>x!==null&&x!==undefined);
      return vals.length?vals.reduce((a,b)=>a+b,0):null;
    };
    const total=Object.fromEntries(['plan','fact','rem'].map(f=>[f,totalFor(f)]));
    const missing=rows.filter(r=>r.values[metric]?.fact===null).length;
    const missingPlan=rows.some(r=>raw(r.values[metric]?.plan)===null);
    total.rating=grade(missing?null:total.fact,missingPlan?null:total.plan);
    total.gap=missing||missingPlan||total.fact===null||total.plan===null||total.plan<=0?null:total.fact-total.plan;
    const unplanned=rows.filter(r=>r.values[metric]?.rating.key==='no-plan').length;
    return {rows,dirs,metric,total,plan,month,missing,unplanned,unit:metric==='sim'?'шт.':'₽'};
  }
  function spark(points,observed,format,color){
    return `<div class="dy-spark" data-chart-pointer role="group" aria-label="Выполнение плана по дням">${points.map(({dt,s})=>{
      const has=observed.has(dt)&&Number.isFinite(s);
      const lines=[dt,'Факт: '+(has?format(s)+'%':'—'),'План: 100%'];
      const size=has?Math.min(100,Math.max(0,s/1.5)):0;
      const paint=`<i aria-hidden="true" style="height:${size}%;background:${has?esc(color(s)):'none'};pointer-events:none"></i>`;
      // Full-height target: hover/touch can reach a confirmed zero or an empty source day.
      return `<span tabindex="0" role="img" aria-label="${esc(lines.join(' · '))}" data-tip="${lines.map(esc).join('&#10;')}" style="display:flex;align-items:end;align-self:stretch;flex:1;min-width:4px">${paint}</span>`;
    }).join('')}<u aria-hidden="true" style="bottom:${100/1.5}%;pointer-events:none"></u></div>`;
  }
  function render(m,ui){
    const {plan,month,metric,total,rows,dirs,unit}=m;
    const text=labels[metric]||'—';
    const below=rows.filter(r=>['critical','watch'].includes(r.values[metric].rating.key));
    const f0=x=>display(x,unit), g0=x=>delta(x,unit);
    const sorted=rows.slice().sort((a,b)=>{
      const x=a.values[metric],y=b.values[metric];
      return plan?(y.plan??-Infinity)-(x.plan??-Infinity)||a.name.localeCompare(b.name,'ru'):
        (x.gap??Infinity)-(y.gap??Infinity)||a.name.localeCompare(b.name,'ru');
    });
    const shown=ui.under&&!plan?sorted.filter(r=>below.includes(r)):sorted;
    const compact=(title,value,key='',sm='')=>`<div class="dy-k"><span>${title}</span><b data-tone="${key}">${value}</b>${sm?`<small>${sm}</small>`:''}</div>`;
    const primary=(title,value,extra='')=>`<div class="dy-k dy-main-k"><span>${title}</span><div><b>${value}</b>${extra}</div></div>`;
    const kpis=plan?
      primary('План на выбранный день · '+text,f0(total.plan))+
      compact('Остаток до конца месяца',f0(total.rem))+compact('Салонов',n(rows.length)):
      primary('Выполнение плана · '+text,showPct(total.rating),chip(total.rating))+
      compact('Факт',f0(total.fact))+compact('План',f0(total.plan))+compact('Разница',g0(total.gap),total.rating.key);
    const note=!plan&&(m.missing||m.unplanned)?
      '<p class="dy-note">'+[m.missing?'Нет факта по '+n(m.missing)+' из '+n(rows.length)+' точек':null,m.unplanned?'Нет плана по '+n(m.unplanned)+' точкам':null].filter(Boolean).join(' · ')+'. Пустые значения не считаются подтверждённым нулём.</p>':'';
    const focusTone=below.some(r=>r.values[metric].rating.key==='critical')?'critical':below.length?'watch':'met';
    const detail=r=>dirs.map(k=>{
      const v=r.values[k],u=k==='sim'?'шт.':'₽';
      return `<div class="dy-detail-line"><b>${labels[k]}</b><span>${plan?'На день '+display(v.plan,u)+' · осталось '+display(v.rem,u):'Факт '+display(v.fact,u)+' / план '+display(v.plan,u)}</span></div>`;
    }).join('');
    const focus=plan||!below.length?'':`<section class="card dy-focus" data-grade="${focusTone}"><header><h2>Ниже плана: ${n(below.length)} из ${n(rows.length)}</h2><button type="button" class="dy-text" data-dy-under>Показать отстающие</button></header><div>${sorted.filter(r=>below.includes(r)).slice(0,2).map(r=>`<span>${esc(ui.short(r.name))} <b data-tone="${r.values[metric].rating.key}">${g0(r.values[metric].gap)}</b></span>`).join('')}</div></section>`;
    const tableRows=shown.map(r=>{
      const v=r.values[metric];
      return `<tr><th scope="row" title="${esc(r.name)}">${esc(ui.short(r.name))}</th>${plan?`<td>${f0(v.plan)}</td><td>${f0(v.rem)}</td>`:`<td>${f0(v.fact)}</td><td>${f0(v.plan)}</td><td><b data-tone="${v.rating.key}">${g0(v.gap)}</b></td><td>${showPct(v.rating)} ${chip(v.rating)}</td>`}<td class="dy-action"><button type="button" class="dy-text" data-dy-shop="${esc(r.name)}">Все направления</button></td></tr>`;
    }).join('');
    const mobile=shown.map(r=>{
      const v=r.values[metric];
      return `<details class="dy-row"><summary><span><b>${esc(ui.short(r.name))}</b><small>${plan?'На день '+f0(v.plan):'Факт '+f0(v.fact)+' / план '+f0(v.plan)}</small></span><span class="dy-tail"><b data-tone="${v.rating.key}">${plan?f0(v.rem):g0(v.gap)}</b><small data-tone="${v.rating.key}">${plan?'Остаток месяца':showPct(v.rating)+' · '+G[v.rating.key][0]}</small></span></summary><div class="dy-details">${detail(r)}</div></details>`;
    }).join('');
    const foot=!plan?'<details class="dy-legend"><summary>Правила выделения</summary><p><span data-tone="critical">Ниже 85%: сильное отставание.</span> <span data-tone="watch">От 85% до 100%, не включая 100%: ниже плана.</span> От 100%: план выполнен. Нет плана и нет данных помечаются отдельно. Сравнение идёт до округления.</p></details>':'';
    const list=`<section id="dyShops" tabindex="-1" class="card dy-shops"><header><div><h2>${plan?'План по салонам':'Салоны'}</h2><p class="dy-note">${text} · ${ui.under&&!plan?'только ниже плана':plan?'на выбранный день':'от большего отставания'}</p></div>${ui.under&&!plan?'<button type="button" class="dy-text" data-dy-all>Показать все</button>':''}</header>
      ${shown.length?`<div class="dy-desktop"><table class="dy-table"><thead><tr><th>Салон</th>${plan?'<th>На день</th><th>Осталось</th>':'<th>Факт</th><th>План</th><th>Разница</th><th>Выполнение</th>'}<th class="dy-action">Действие</th></tr></thead><tbody>${tableRows}</tbody></table></div><div class="dy-mobile">${mobile}</div>`:'<p class="dy-note">Нет строк для выбранных условий.</p>'}
      ${foot}</section>`;
    return {content:`<div class="dy-content"><section class="dy-kpis" aria-label="Главные показатели">${kpis}</section>${note}${!plan&&!month&&ui.live?'<p class="dy-note">День ещё идёт: факт неполный.</p>':''}${focus}${list}</div>`,detail};
  }
  // Calendar month of the report; a date from another month never affects the plan.
  const monthNames=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
  const dateParts=value=>{
    const a=stamp.test(String(value))&&String(value).split('.').map(Number);
    if(!a)return null;
    const [day,month,year]=a, dim=new Date(year,month,0).getDate();
    return year>=1900&&month>=1&&month<=12&&day>=1&&day<=dim?{day,month,year,dim}:null;
  };
  const sameMonth=(a,b)=>a&&b&&a.year===b.year&&a.month===b.month;
  const dateOrder=p=>p?p.year*10000+p.month*100+p.day:0;
  const fullDate=(p,day)=>String(day).padStart(2,'0')+'.'+String(p.month).padStart(2,'0')+'.'+p.year;
  function matrixScope(view){
    const dates=(view.salons||[]).flatMap(s=>(s.dirs||[]).flatMap(x=>(x.days||[]).map(w=>dateParts(w.d)).filter(Boolean)));
    const words=String(view.month||'').trim().toLowerCase().split(/\s+/);
    const match=monthNames.indexOf(words[0])+1, year=Number(words[1]);
    const period=match&&Number.isInteger(year)&&year>=1900?{month:match,year,dim:new Date(year,match,0).getDate()}:
      dates.reduce((a,b)=>!a||b.year*12+b.month>a.year*12+a.month?b:a,null);
    if(!period)return {period:null,through:0};
    const through=Math.max(0,...dates.filter(a=>sameMonth(a,period)).map(a=>a.day),Number.isInteger(view.daysPassed)?Math.min(period.dim,view.daysPassed):0);
    return {period,through};
  }
  function matrixCalendar(view,plan){
    const {period,through}=matrixScope(view);
    if(!period)return [];
    const max=Math.min(period.dim,through+(plan?1:0));
    return Array.from({length:max},(_,i)=>fullDate(period,max-i));
  }
  function workDates(now=new Date()){
    const fmtDate=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',year:'numeric'});
    const today=fmtDate.format(now);
    const p=dateParts(today);
    const yesterday=fmtDate.format(new Date(Date.UTC(p.year,p.month-1,p.day-1,12)));
    return {today,yesterday};
  }
  function matrixSelection(view,mode,manual,now=new Date(),demo=false){
    const plan=mode==='plan', dates=matrixCalendar(view,plan), clock=workDates(now);
    const target=demo&&dates.length?dates[0]:plan?clock.today:clock.yesterday;
    const {period,through}=matrixScope(view);
    const t=dateParts(target), max=t&&sameMonth(t,period)?t.day:0;
    for(let i=1;i<=max;i++){const day=fullDate(period,i);if(!dates.includes(day))dates.push(day);}
    if(!dates.includes(target))dates.push(target);
    dates.sort((a,b)=>{const lhs=dateParts(a),rhs=dateParts(b);return rhs.year-lhs.year||rhs.month-lhs.month||rhs.day-lhs.day;});
    const date=dates.includes(manual)?manual:target, current=dateParts(date);
    const hasMonth=!!sameMonth(current,period);
    const cutoff=dateParts(String(view.lastCheck||'').slice(0,10));
    const shops=view.salons||[];
    const priorKnown=current.day===1||(
      hasMonth&&through>=current.day-1&&shops.length>0&&
      shops.every(s=>(s.dirs||[]).some(x=>(x.days||[]).some(w=>w.d===fullDate(current,current.day-1)&&raw(w.v)!==null)))&&
      (!cutoff||!sameMonth(cutoff,current)||cutoff.day>=current.day-1)
    );
    // On a past date followed by a newer uploaded receipt, empty cells in the
    // sparse sales grid may be zero, but only for a salon with its own fact that day.
    const pastLoaded=hasMonth&&dateOrder(current)<dateOrder(dateParts(clock.today))&&dateOrder(current)<dateOrder(cutoff);
    return {date,dates,target,hasMonth,live:date===clock.today&&!demo,preliminary:!priorKnown,pastLoaded};
  }
  function matrix(sal,state){
    const date=state.date, selected=dateParts(date), isPlan=state.mode==='plan';
    const dirs=keys;
    const metrics=(shop,key,shopDaySeen)=>{
      const x=(shop.dirs||[]).find(d=>d.key===key);
      if(!selected||state.hasMonth===false)return {plan:null,fact:null,pct:null,tone:'no-data',provisional:false};
      const source=state.sheetPlan, keyName=value=>String(value||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
      const monthMatch=source?.period===String(date).slice(3);
      const norm=keyName(shop.name), entries=source?.shops||[];
      const matches=entries.filter(row=>keyName(row.name)===norm);
      const aliases=matches.length?matches:entries.filter(row=>keyName(row.label)===norm);
      const sheet=monthMatch&&aliases.length===1?aliases[0].directions?.[key]?.[selected.day-1]:null;
      const plan=raw(sheet?.value);
      const values=(x?.days||[]).filter(w=>w.d===date);
      const known=values.length===1?raw(values[0]?.v):null;
      // A malformed or ambiguous entry isn't evidence of zero sales.
      const sparse=values.length===0||(values.length===1&&values[0].v==null);
      const fact=known===null&&sparse&&shopDaySeen?0:known;
      const status=grade(fact,plan);
      return {plan,fact,pct:status.pct,tone:status.key,provisional:!!sheet&&!sheet.verified};
    };
    const layoutRows=sal.map(s=>{
      const shopDaySeen=state.pastLoaded===true&&(s.dirs||[]).some(dir=>(dir.days||[]).some(w=>w.d===date&&raw(w.v)!==null));
      return {name:s.name,values:Object.fromEntries(dirs.map(k=>[k,metrics(s,k,shopDaySeen)]))};
    });
    const rows=layoutRows.filter(r=>!state.salon||r.name===state.salon);
    const sumRows=items=>({name:'Итого',values:Object.fromEntries(dirs.map(k=>{
      const cells=items.map(r=>r.values[k]), sum=field=>{
        const values=cells.map(c=>c[field]).filter(v=>v!==null);
        return values.length?values.reduce((a,b)=>a+b,0):null;
      };
      const plan=sum('plan'),fact=sum('fact');
      const partialPlan=cells.some(c=>c.plan===null),partialFact=cells.some(c=>c.fact===null);
      const status=grade(partialFact?null:fact,partialPlan?null:plan);
      return [k,{plan,fact,pct:status.pct,tone:status.key,partialPlan,partialFact}];
    }))});
    const total=sumRows(rows), layoutTotal=sumRows(layoutRows);
    return {date,isPlan,dirs,rows,total,layoutRows,layoutTotal};
  }
  function renderMatrix({date,isPlan,dirs,rows,total,layoutRows=rows,layoutTotal=total},{live=false,hasMonth=true,preliminary=false,sourceLoading=false,sourceError=false}={}){
    if(!date||!rows.length)return null;
    const title=isPlan?'План на день':'Итоги за день', width=isPlan?1:3;
    const whole=v=>raw(v)===null?null:Math.sign(v)*Math.round(Math.abs(v))||0;
    const num=v=>whole(v)===null?'—':n(whole(v));
    // Use the same threshold-safe formatting as the daily summary cards.
    const pctText=(v,tone)=>showPct({pct:raw(v),key:tone}).replace(/&lt;/g,'<');
    const fields=isPlan?['plan']:['plan','fact','pct'];
    const headers=['План','Факт','%'];
    const group=(k,i)=>`<th scope="${isPlan?'col':'colgroup'}" class="dm-group" colspan="${width}" id="dm-g${i}" title="${k==='sim'?'Количество, шт.':'Сумма, ₽'}">${labels[k]}</th>`;
    const td=(c,f,i,j,rowId)=>{
      const v=c[f],partial=(f==='plan'?c.partialPlan:f==='fact'?c.partialFact:false)&&v!==null;
      const rounded=f==='pct'?raw(v):whole(v), crossing=c.tone==='critical'&&whole(v)>=85||c.tone==='watch'&&whole(v)>=100;
      const statusText=({critical:'Ниже 85%',watch:'От 85% до 100%',met:'План выполнен','no-data':'Нет полного факта','no-plan':'Нет положительного плана'})[c.tone]||'';
      const text=f==='pct'
        ?`<span class="dm-pct" data-tone="${c.tone}" title="${statusText}${crossing?' (оценка до округления)':''}">${esc(pctText(v,c.tone))}</span>`
        :num(v);
      return `<td class="${[j===0?'dm-start':'',f==='fact'?'dm-fact':'',rounded===null?'dm-unknown':''].filter(Boolean).join(' ')}" headers="${rowId} dm-g${i}${isPlan?'':' dm-c'+i+'-'+j}" data-xl-number="${rounded??''}">${text}${partial?'<sup title="Неполная сумма">*</sup>':''}</td>`;
    };
    const tr=(r,index=rows.length)=>{
      const rowId='dm-r'+index;
      return `<tr><th id="${rowId}" scope="row">${esc(r.name)}</th>${dirs.map((k,i)=>fields.map((f,j)=>td(r.values[k],f,i,j,rowId)).join('')).join('')}</tr>`;
    };
    const cols='<colgroup><col></colgroup>'+dirs.map(()=>`<colgroup>${fields.map(f=>`<col class="dm-col-${f}">`).join('')}</colgroup>`).join('');
    let valueCh=0, shareCh=0;
    // Geometry is based on all authorized rows, not the current salon filter.
    for(const row of [...layoutRows,layoutTotal])for(const key of dirs)for(const f of fields){
      const c=row.values[key], v=c[f];
      if(whole(v)===null)continue;
      if(f==='pct')shareCh=Math.max(shareCh,pctText(v,c.tone).length+1); // % can be wider than one digit
      else valueCh=Math.max(valueCh,num(v).length+Number(f==='plan'?!!c.partialPlan:!!c.partialFact));
    }
    const noFact=!isPlan&&!rows.some(r=>dirs.some(k=>r.values[k].fact!==null));
    const hasPlan=rows.some(r=>dirs.some(k=>r.values[k].plan!==null));
    const pending=dirs.map(k=>[k,rows.filter(r=>r.values[k].provisional).length]).filter(([,count])=>count);
    const uncertain=preliminary||pending.length>0;
    const pendingText=isPlan&&!preliminary&&pending.length===1
      ? 'Предварительно: '+labels[pending[0][0]]+' · '+pending[0][1]+' из '+rows.length
      : 'План предварительный';
    const badge=!hasMonth?'Нет данных за этот месяц':sourceLoading?'Загружаем план из таблицы…':sourceError?'Не удалось получить план из таблицы.':noFact?'Факт за эту дату ещё не загружен':isPlan&&!hasPlan?'Нет месячного плана':uncertain?pendingText:live&&!isPlan?'День ещё идёт: факт неполный':!isPlan&&dirs.some(k=>total.values[k].partialFact)?'Факт загружен не полностью':'';
    const copyable=hasMonth&&!sourceLoading&&!sourceError&&(isPlan?hasPlan:!noFact);
    const content=`<section class="card dm-card" data-day-matrix data-variant="${isPlan?'plan':'day'}"><header class="dm-capture-title"><h2>${title}</h2><p class="dy-note">${esc(date)}</p></header>
      ${badge?`<p class="dy-note dm-status" role="status">${badge}</p>`:''}
      <p class="dy-note dm-scrollhint" id="dmScrollHint" data-dm-hint data-nocap hidden><span aria-hidden="true">↔</span> Прокрутите таблицу по горизонтали.</p>
      <div class="dm-scroll" tabindex="0" role="region" aria-label="Таблица: ${title}">
      <table class="dm-table" style="--dm-value-ch:${valueCh};--dm-share-ch:${shareCh}">${cols}<thead><tr><th rowspan="${isPlan?1:2}" scope="col">Салон</th>${dirs.map(group).join('')}</tr>${isPlan?'':`<tr>${dirs.map((_,i)=>fields.map((f,j)=>`<th scope="col" class="${j===0?'dm-start':''}" id="dm-c${i}-${j}"${f==='pct'?' aria-label="Процент выполнения плана"':''}>${headers[j]}</th>`).join('')).join('')}</tr>`}</thead>
      <tbody>${rows.map(tr).join('')}</tbody><tfoot>${tr(total)}</tfoot></table></div>
      ${dirs.some(k=>total.values[k].partialPlan||(!isPlan&&total.values[k].partialFact))?'<p class="dy-note dm-note">* Неполные данные</p>':''}</section>`;
    const text=()=>[title+' · '+date+(badge?' · '+badge:''),
      ['Салон',...dirs.flatMap(k=>isPlan?[labels[k]]:fields.map((_,i)=>labels[k]+' · '+headers[i]))].join('\t'),
      ...[...rows,total].map(r=>[r.name,...dirs.flatMap(k=>fields.map(f=>{
        const c=r.values[k];
        return f==='pct'?pctText(c.pct,c.tone):num(c[f])+((f==='plan'?c.partialPlan:c.partialFact)&&c[f]!==null?'*':'');
      }))].join('\t'))
    ].join('\n');
    return {content,text,copyable};
  }
  return {grade,showPct,chip,options,build,spark,render,matrixCalendar,matrixSelection,workDates,matrix,renderMatrix,keys,labels,esc};
});
